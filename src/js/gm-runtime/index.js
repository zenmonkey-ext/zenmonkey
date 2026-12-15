import { createMessages } from "./messages.js";
import { createValues } from "./values.js";
import { createTabs } from "./tabs.js";
import { createNotifications } from "./notifications.js";
import { createListeners } from "./listeners.js";
import { createXHR } from "./xhr.js";
import { createDownload } from "./download.js";
import { createCookie } from "./cookie.js";
import { createMenu } from "./menu.js";
import { createResources } from "./resources.js";
import { createStyle } from "./style.js";
import { createInfo } from "./info.js";
import { safePromise } from "./safe.js";
import * as utils from "./utils.js";

export default async function createGM({ token, bridgeId, info, grants = [], win = window, location = win.location }) {
    const messages = createMessages({ token, bridgeId, win });
    messages.listen();

    const [values, gmInfo, resources] = await safePromise.all([
        createValues({ messages }),
        createInfo({ messages, baseInfo: info, win }),
        createResources({ messages, resources: info?.script?.resources }),
    ]);
    const listeners = createListeners({ values });
    const tabs = createTabs({ messages, location });
    const notifications = createNotifications({ messages });
    const xhr = createXHR({ messages, location });
    const downloader = createDownload({ messages, xhr, win, location, downloadMode: info?.downloadMode });
    const cookie = createCookie({ messages, location });
    const menu = createMenu({ messages });
    const style = createStyle({ win, messages });

    const grantSet = new Set(grants);
    // eslint-disable-next-line unicorn/no-null
    let urlChangeHandler = null;
    let lastUrl = location.href;

    const notifyUrlChange = (nextUrl) => {
        if (!nextUrl || nextUrl === lastUrl || !grantSet.has("window.onurlchange")) return;
        lastUrl = nextUrl;
        const detail = { url: nextUrl };
        if (typeof urlChangeHandler === "function") urlChangeHandler(detail);
        const event = new Event("urlchange");
        event.url = nextUrl;
        win.dispatchEvent(event);
    };

    if (grantSet.has("window.onurlchange")) {
        win.addEventListener("popstate", () => notifyUrlChange(location.href));
        win.addEventListener("hashchange", () => notifyUrlChange(location.href));
    }

    messages.onNotify((type, data) => {
        listeners.dispatch(type, data);
        tabs.dispatch(type, data);
        notifications.dispatch(type, data);
        menu.dispatch(type, data);
        if (type === "urlChange") notifyUrlChange(data?.url);
    });

    const loggingEnabled = Boolean(info?.loggingEnabled);
    const emitLog = (level, eventName, message, details) => {
        if (!loggingEnabled) return;
        messages.send({ type: "log", level, source: "runtime", event: eventName, message, details });
    };

    const initialKeys = Object.keys(values.entries);
    emitLog("debug", "runtime.values", `Initial values loaded (${initialKeys.length} keys)`, { keys: initialKeys });

    const gmAddElement = (parentOrTag, tagOrAttributes, attributes) => {
        if (typeof parentOrTag === "string") return utils.element(win, messages, undefined, parentOrTag, tagOrAttributes);
        return utils.element(win, messages, parentOrTag, tagOrAttributes, attributes);
    };
    const gmSetClipboardAsync = (data, infoOrMimeType, cb) => {
        const isObject = infoOrMimeType && typeof infoOrMimeType === "object";
        const mimeType = isObject
            ? infoOrMimeType.mimetype ?? infoOrMimeType.type ?? "text/plain"
            : infoOrMimeType ?? "text/plain";
        const onSuccess = isObject ? infoOrMimeType.onSuccess : undefined;
        const onError = isObject ? infoOrMimeType.onError : undefined;

        return messages.send({ type: "setClipboard", data, mimeType })
            .then((result) => {
                if (result?.ok === false) {
                    throw new Error(result.error ?? "Clipboard write failed");
                }
                onSuccess?.();
                if (typeof cb === "function") cb();
            })
            .catch((error) => {
                onError?.(error);
                throw error;
            });
    };
    const gmSetClipboard = (data, infoOrMimeType, cb) => {
        gmSetClipboardAsync(data, infoOrMimeType, cb).catch(() => {});
    };
    const gmLog = (...args) => {
        console.log(...args);
        if (loggingEnabled) {
            const text = args.map((item) => typeof item === "string" ? item : JSON.stringify(item)).join(" ");
            emitLog("info", "GM_log", text);
        }
    };

    const GM = {
        info: gmInfo,
        cookie,
        log: async (...args) => gmLog(...args),
        getValue: async (key, defaultValue) => values.get(key, defaultValue),
        getValues: async (namesOrDefaults) => values.getAll(namesOrDefaults),
        setValue: async (key, value) => values.set(key, value),
        setValues: async (entries) => values.setAll(entries),
        deleteValue: async (name) => values.deleteValue(name),
        deleteValues: async (names) => values.deleteValues(names),
        listValues: async () => values.list(),
        addValueChangeListener: async (key, callback) => listeners.add(key, callback),
        removeValueChangeListener: async (listenerId) => listeners.remove(listenerId),
        addElement: async (parentOrTag, tagOrAttributes, attributes) => gmAddElement(parentOrTag, tagOrAttributes, attributes),
        addStyle: async (css, options) => style.add(css, options),
        openInTab: async (url, options) => tabs.open(url, options),
        registerMenuCommand: async (caption, onClick, options) => menu.register(caption, onClick, options),
        unregisterMenuCommand: async (idOrCaption) => menu.unregister(idOrCaption),
        getResourceText: async (name) => resources.getText(name),
        getResourceURL: async (name, isBlobUrl) => resources.getURL(name, isBlobUrl),
        notification: async (textOrOptions, title, image, onclick) => notifications.show(textOrOptions, title, image, onclick),
        setClipboard: (data, infoOrMimeType, cb) => gmSetClipboardAsync(data, infoOrMimeType, cb),
        xmlHttpRequest: (details) => xhr.request(details),
        download: (urlOrOptions, name) => downloader.downloadAsync(urlOrOptions, name),
    };

    const hasWindowGrant = grantSet.has("window.close") || grantSet.has("window.focus") || grantSet.has("window.onurlchange");
    const windowProxy = hasWindowGrant
        ? new Proxy(win, {
            get(target, prop) {
                if (prop === "close" && grantSet.has("window.close")) {
                    return () => messages.send({ type: "closeCurrentTab" });
                }
                if (prop === "focus" && grantSet.has("window.focus")) {
                    return () => messages.send({ type: "focusCurrentTab" });
                }
                if (prop === "onurlchange" && grantSet.has("window.onurlchange")) {
                    return urlChangeHandler;
                }
                const value = Reflect.get(target, prop, target);
                return typeof value === "function" ? value.bind(target) : value;
            },
            set(target, prop, value) {
                if (prop === "onurlchange" && grantSet.has("window.onurlchange")) {
                    // eslint-disable-next-line unicorn/no-null
                    urlChangeHandler = typeof value === "function" ? value : null;
                    return true;
                }
                return Reflect.set(target, prop, value, target);
            },
        })
        : win;

    return {
        GM,
        windowProxy,
        GM_info: gmInfo,
        GM_cookie: cookie,
        GM_log: gmLog,
        unsafeWindow: win.wrappedJSObject ?? win,
        GM_getValue: (key, defaultValue) => values.get(key, defaultValue),
        GM_getValues: (namesOrDefaults) => values.getAll(namesOrDefaults),
        GM_setValue: (key, value) => values.set(key, value),
        GM_setValues: (entries) => values.setAll(entries),
        GM_deleteValue: (name) => values.deleteValue(name),
        GM_deleteValues: (names) => values.deleteValues(names),
        GM_listValues: () => values.list(),
        GM_addValueChangeListener: (key, callback) => listeners.add(key, callback),
        GM_removeValueChangeListener: (listenerId) => listeners.remove(listenerId),
        GM_addElement: gmAddElement,
        GM_addStyle: (css, options) => style.add(css, options),
        GM_openInTab: (url, options) => tabs.open(url, options),
        GM_registerMenuCommand: (caption, onClick, options) => menu.register(caption, onClick, options),
        GM_unregisterMenuCommand: (idOrCaption) => menu.unregister(idOrCaption),
        GM_getResourceText: (name) => resources.getText(name),
        GM_getResourceURL: (name, isBlobUrl) => resources.getURL(name, isBlobUrl),
        GM_notification: (textOrOptions, title, image, onclick) => notifications.show(textOrOptions, title, image, onclick),
        GM_setClipboard: gmSetClipboard,
        GM_xmlhttpRequest: (details) => xhr.request(details),
        GM_download: (urlOrOptions, name) => downloader.download(urlOrOptions, name),
    };
}
