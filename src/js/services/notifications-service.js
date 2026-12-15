import portsService from "./ports-service.js";

const items = new Map();
const tags = new Map();

export default {
    async show(notificationId, info, options) {
        const tagKey = info.tag === undefined ? undefined : `${info.scriptId}:${info.tag}`;

        if (tagKey !== undefined && tags.has(tagKey)) {
            await this.remove(tags.get(tagKey));
        }

        await browser.notifications.create(notificationId, options);

        items.set(notificationId, { ...info, tagKey });
        if (tagKey !== undefined) tags.set(tagKey, notificationId);
    },

    async remove(notificationId) {
        await browser.notifications.clear(notificationId);
        this.done(notificationId);
    },

    done(notificationId) {
        const item = items.get(notificationId);
        if (!item) return;

        items.delete(notificationId);
        if (tags.get(item.tagKey) === notificationId) tags.delete(item.tagKey);
        if (item.zombie) return;

        portsService.send(item.opener.tabId, item.opener.frameId ?? 0, { type: "notificationDone", notificationId });
    },

    clicked(notificationId) {
        const item = items.get(notificationId);
        if (!item) return;

        if (!item.zombie) {
            portsService.send(item.opener.tabId, item.opener.frameId ?? 0, { type: "notificationClicked", notificationId });
        } else if (item.zombieUrl) {
            browser.tabs.create({ url: item.zombieUrl });
        }
    },

    release(isOpener) {
        for (const [notificationId, item] of items) {
            if (item.zombie || !isOpener(item)) continue;

            if (item.zombieTimeout > 0) {
                item.zombie = true;
                setTimeout(() => this.remove(notificationId), item.zombieTimeout);
            } else {
                this.remove(notificationId);
            }
        }
    },
};
