import portsService from "./ports-service.js";

const commands = new Map();

function notifyPopup(tabId) {
    browser.runtime?.sendMessage?.({ type: "menuCommandsUpdated", tabId })?.catch?.(() => {});
}

export default {
    register({ scriptId, tabId, frameId = 0, instance, command }) {
        if (tabId === undefined || !instance || !command?.caption) return;

        const id = String(command.id ?? command.caption);
        const key = `${instance}:${id}`;
        const previous = commands.get(key);

        commands.set(key, {
            key,
            scriptId,
            tabId,
            frameId,
            instance,
            id,
            caption: String(command.caption),
            title: command.title ? String(command.title) : "",
            icon: command.icon ? String(command.icon) : "",
            autoClose: command.autoClose ?? true,
            order: previous?.order ?? commands.size,
        });

        notifyPopup(tabId);
        return id;
    },

    unregister({ instance, id }) {
        if (!instance || id === undefined) return false;

        const key = `${instance}:${String(id)}`;
        const existing = commands.get(key);
        if (!existing) return false;

        commands.delete(key);
        notifyPopup(existing.tabId);
        return true;
    },

    listByTab(tabId) {
        if (tabId === undefined) return [];

        const result = [];
        for (const item of commands.values()) {
            if (item.tabId === tabId) result.push(item);
        }

        return result.toSorted((a, b) => a.order - b.order);
    },

    invoke(key, event = {}) {
        const item = commands.get(key);
        if (!item) return false;

        const sent = portsService.send(item.tabId, item.frameId, {
            type: "menuCommandClicked",
            instance: item.instance,
            commandId: item.id,
            event,
        });

        if (!sent) {
            this.clearInstance(item.instance);
            return false;
        }

        return true;
    },

    clearInstance(instance) {
        if (!instance) return;

        const affectedTabs = new Set();
        for (const [key, item] of commands) {
            if (item.instance !== instance) continue;
            commands.delete(key);
            affectedTabs.add(item.tabId);
        }

        for (const tabId of affectedTabs) notifyPopup(tabId);
    },

    clearTab(tabId) {
        if (tabId === undefined) return;

        let changed = false;
        for (const [key, item] of commands) {
            if (item.tabId !== tabId) continue;
            commands.delete(key);
            changed = true;
        }

        if (changed) notifyPopup(tabId);
    },
};
