import valuesService from "./services/values-service.js";
import tabsService from "./services/tabs-service.js";
import notificationsService from "./services/notifications-service.js";
import xhrService from "./services/xhr-service.js";
import downloadsService from "./services/downloads-service.js";
import cookiesService from "./services/cookies-service.js";
import menuService from "./services/menu-service.js";
import resourcesService from "./services/resources-service.js";
import { postToOffscreen } from "./services/offscreen-service.js";
import scripts from "./states/scripts.js";
import { getUiSettings, observeUiSettings } from "./states/settings.js";
import { MESSAGE_REQUIRED_GRANTS } from "./gm-apis.js";
import logger from "./logger.js";

const permissionState = {
    disabledSet: undefined,
    observing: false,
};

async function getDisabledGmSet() {
    if (!permissionState.disabledSet) {
        const settings = await getUiSettings().catch(() => ({ disabledGmApis: [] }));
        permissionState.disabledSet = new Set(settings.disabledGmApis);
    }
    if (typeof browser !== "undefined" && !permissionState.observing && browser.storage?.onChanged) {
        permissionState.observing = true;
        observeUiSettings((settings) => {
            permissionState.disabledSet = new Set(settings.disabledGmApis);
        });
    }
    return permissionState.disabledSet;
}

const handlers = {
    syncValues(message, sender, script) {
        return valuesService.subscribe(message.instance, {
            scriptId: script.id,
            tabId: sender.tab.id,
            frameId: sender.frameId,
        });
    },

    setValues(message, _sender, script) {
        return valuesService.set(script.id, message.entries, message.instance);
    },

    deleteValues(message, _sender, script) {
        return valuesService.delete(script.id, message.names, message.instance);
    },

    async openInTab(message, sender) {
        const { controlId, url, options } = message;
        const { active = true, container, insert = true, pinned = false } =
            typeof options === "boolean" ? { active: !options } : options ?? {};

        const properties = { url, active, pinned };

        if (insert) {
            properties.index = sender.tab.index + 1;
            properties.openerTabId = sender.tab.id;
        }

        if (container === undefined) {
            properties.cookieStoreId = sender.tab.cookieStoreId;
        } else if (container === 0) {
            properties.cookieStoreId = "firefox-default";
        } else {
            const identities = await browser.contextualIdentities.query({});
            properties.cookieStoreId = identities[container - 1]?.cookieStoreId;
        }

        await tabsService.open(controlId, { tabId: sender.tab.id, frameId: sender.frameId }, properties);
    },

    closeTab(message) {
        return tabsService.close(message.controlId);
    },

    closeCurrentTab(_message, sender) {
        if (sender?.tab?.id === undefined) return;
        return browser.tabs.remove(sender.tab.id);
    },

    async focusCurrentTab(_message, sender) {
        if (sender?.tab?.id === undefined) return;
        await browser.tabs.update(sender.tab.id, { active: true });
        if (sender.tab.windowId !== undefined) {
            await browser.windows.update(sender.tab.windowId, { focused: true });
        }
    },

    notification(message, sender, script) {
        const { notificationId, instance, options } = message;
        const { text, title, image, tag, zombieTimeout, zombieUrl } = options;

        return notificationsService.show(
            notificationId,
            { opener: { tabId: sender.tab.id, frameId: sender.frameId }, instance, scriptId: script.id, tag, zombieTimeout, zombieUrl },
            { type: "basic", title: title ?? "Zenmonkey", message: text, iconUrl: image },
        );
    },

    removeNotification(message) {
        return notificationsService.remove(message.notificationId);
    },

    getTabContext(_message, sender) {
        return { isIncognito: Boolean(sender.tab?.incognito) };
    },

    getResources(_message, _sender, script) {
        return resourcesService.getForScript(script);
    },

    getPublicSuffix(message) {
        return browser.publicSuffix?.getKnownSuffix?.(String(message.hostname ?? "")) ?? undefined;
    },

    insertCSS(message, sender) {
        if (!sender.tab?.id) return;
        return browser.scripting.insertCSS({
            target: { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] },
            css: String(message.css ?? ""),
            origin: message.origin,
        });
    },

    removeCSS(message, sender) {
        if (!sender.tab?.id) return;
        return browser.scripting.removeCSS({
            target: { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] },
            css: String(message.css ?? ""),
            origin: message.origin,
        });
    },

    pageHide(message) {
        notificationsService.release((item) => item.instance === message.instance);
        xhrService.abortInstance(message.instance);
        downloadsService.abortInstance(message.instance);
        menuService.clearInstance(message.instance);
    },

    registerMenuCommand(message, sender, script) {
        return menuService.register({
            scriptId: script.id,
            tabId: sender.tab?.id,
            frameId: sender.frameId ?? 0,
            instance: message.instance,
            command: message.command,
        });
    },

    unregisterMenuCommand(message) {
        return menuService.unregister({
            instance: message.instance,
            id: message.id,
        });
    },

    xhrStart(message, sender) {
        xhrService.start(message, sender);
    },

    xhrAbort(message) {
        xhrService.abort(message.requestId);
    },

    downloadStart(message, sender) {
        return downloadsService.start(message, sender);
    },

    downloadBlobSave(message, sender) {
        return downloadsService.saveBlob(message, sender);
    },

    downloadAbort(message) {
        downloadsService.abort(message.requestId);
    },

    cookieList(message, sender) {
        return cookiesService.list(message.details, sender);
    },

    cookieSet(message, sender) {
        return cookiesService.set(message.details, sender);
    },

    cookieDelete(message, sender) {
        return cookiesService.delete(message.details, sender);
    },

    async setClipboard(message) {
        const { data } = message;
        const mimeType = message.mimeType ?? "text/plain";

        try {
            if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
                if (mimeType === "text/plain") {
                    await navigator.clipboard.writeText(data);
                } else {
                    await navigator.clipboard.write([
                        new ClipboardItem({ [mimeType]: new Blob([data], { type: mimeType }) }),
                    ]);
                }
                return { ok: true };
            }

            await postToOffscreen({ type: "setClipboard", data, mimeType });
            return { ok: true };
        } catch (error) {
            return { ok: false, error: error instanceof Error ? error.message : String(error) };
        }
    },
};

export default {
    async handler(message, sender) {
        const script = scripts.get(message.token);
        if (!script) return;

        const required = MESSAGE_REQUIRED_GRANTS[message.type];
        if (required) {
            const disabled = await getDisabledGmSet();
            if (required.every((grant) => disabled.has(grant))) {
                logger.warn("worker", "message.blocked", `Blocked ${message.type}: disabled in GM API permissions`, {
                    token: message.token,
                    type: message.type,
                }).catch(() => {});
                return { error: "GM API disabled in settings" };
            }
        }

        logger.debug("worker", "message.dispatch", `${script.metadata?.name || script.token} -> ${message.type}`, {
            token: message.token,
            type: message.type,
            tabId: sender?.tab?.id,
            url: sender?.url,
        }).catch(() => {});

        return handlers[message.type]?.(message, sender, script);
    },
};
