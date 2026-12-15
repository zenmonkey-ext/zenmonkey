import portsService from "./ports-service.js";

const opened = new Map();

export default {
    async open(controlId, opener, properties) {
        const tab = await browser.tabs.create(properties);
        opened.set(controlId, { tabId: tab.id, opener });
    },

    close(controlId) {
        const item = opened.get(controlId);
        if (item) browser.tabs.remove(item.tabId);
    },

    handleTabRemoved(tabId) {
        for (const [controlId, item] of opened) {
            if (item.opener.tabId === tabId) {
                opened.delete(controlId);
            } else if (item.tabId === tabId) {
                opened.delete(controlId);

                portsService.send(item.opener.tabId, item.opener.frameId ?? 0, { type: "tabClosed", controlId });
            }
        }
    },
};
