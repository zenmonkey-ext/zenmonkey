{
    if (typeof browser === "undefined" && typeof chrome !== "undefined") {
        Object.defineProperty(globalThis, "browser", {
            configurable: true,
            writable: true,
            value: chrome,
        });
    }

    const bridgeId = globalThis.__zenmonkeyBridgeId;
    let loggingEnabled = Boolean(globalThis.__zenmonkeyLogging);
    delete globalThis.__zenmonkeyBridgeId;
    delete globalThis.__zenmonkeyLogging;

    if (!bridgeId) throw new Error("Missing Zenmonkey bridgeId");

    const emitLog = (level, eventName, message, details) => {
        if (!loggingEnabled) return;
        browser.runtime.sendMessage({
            type: "log",
            level,
            source: "relay",
            event: eventName,
            message,
            details,
        }).catch(() => {});
    };

    const REQUEST_EVENT = `${bridgeId}:request`;
    const REPLY_EVENT = `${bridgeId}:reply`;
    const NOTIFY_EVENT = `${bridgeId}:notify`;

    const HEAD_TAGS = new Set(["script", "link", "style", "meta"]);

    const summarizeReplyData = (data) => {
        if (typeof data === "string" && data.length > 500) {
            return `${data.slice(0, 500)}… (${data.length} chars)`;
        }
        return data;
    };

    const reply = (id, data, target = window, meta) => {
        if (meta?.type !== "log") {
            emitLog("debug", "relay.reply", `Bridge reply: ${meta?.type ?? "unknown"}`, {
                id,
                type: meta?.type,
                data: summarizeReplyData(data),
            });
        }
        target.dispatchEvent(new CustomEvent(REPLY_EVENT, {
            bubbles: true,
            composed: true,
            detail: JSON.stringify({ id, data }),
        }));
    };

    const addElement = (event, id, message) => {
        const { tag, attributes } = message;
        const node = document.createElement(tag);

        for (const name in attributes) {
            if (name === "textContent") node.textContent = attributes[name];
            else node.setAttribute(name, attributes[name]);
        }

        let parent = event.composedPath()[0];

        if (!parent.nodeType) {
            parent = HEAD_TAGS.has(tag.toLowerCase()) ? document.head : document.body;
            parent ??= document.documentElement;
        }

        parent.append(node);

        reply(id, { ok: true }, node, message);
    };

    const getEnvInfo = (id, message) => {
        const uaData = navigator.userAgentData;
        const userAgentData = uaData ? {
            brands: Array.from(uaData.brands ?? [], ({ brand, version }) => ({ brand, version })),
            mobile: Boolean(uaData.mobile),
            platform: uaData.platform ?? "",
        } : undefined;

        reply(id, {
            userAgent: navigator.userAgent,
            userAgentData,
        }, window, message);
    };

    const getHighEntropyValues = async (id, message) => {
        const hints = Array.isArray(message.hints) ? message.hints : [];
        const data = await navigator.userAgentData?.getHighEntropyValues?.(hints);
        reply(id, data, window, message);
    };

    const connectMain = () => {
        window.addEventListener(REQUEST_EVENT, async (event) => {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();

            if (typeof event.detail !== "string") return;

            const { id, message } = JSON.parse(event.detail);

            if (message.type !== "log") {
                emitLog("debug", "relay.request", `Bridge request: ${message.type}`, {
                    token: message.token,
                    type: message.type,
                });
            }

            if (message.type === "addElement") {
                addElement(event, id, message);
                return;
            }

            if (message.type === "getEnvInfo") {
                getEnvInfo(id, message);
                return;
            }

            if (message.type === "getHighEntropyValues") {
                await getHighEntropyValues(id, message);
                return;
            }

            const data = await browser.runtime.sendMessage(message);

            reply(id, data, window, message);
        }, { capture: true });
    };

    const connectWorker = () => {
        const port = browser.runtime.connect({
            name: "zenmonkey",
        });

        port.onMessage.addListener((message) => {
            if (message?.type === "loggingState") {
                loggingEnabled = Boolean(message.enabled);
                return;
            }
            window.dispatchEvent(new CustomEvent(NOTIFY_EVENT, {
                detail: JSON.stringify(message),
            }));
        });

        port.onDisconnect.addListener(() => {
            emitLog("debug", "relay.disconnect", "Relay port disconnected", { url: location.href });
        });
    };

    connectMain();
    connectWorker();
    emitLog("debug", "relay.init", "USER_SCRIPT relay attached", { bridgeId, url: location.href });
}
