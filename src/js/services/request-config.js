const FORBIDDEN_HEADERS = new Set(["cookie", "host", "origin", "referer", "user-agent"]);
const CHUNK_SIZE = 16_384;

const EXT_HOST = (() => {
    try {
        return new URL(browser.runtime.getURL("")).hostname;
    } catch {
        return;
    }
})();

const ruleCounter = { nextId: 1 };

export function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.codePointAt(i);
    }

    return bytes;
}

export function bytesToBase64(bytes) {
    let binary = "";

    for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
        const slice = bytes.subarray(i, i + CHUNK_SIZE);
        binary += String.fromCodePoint(...slice);
    }

    return btoa(binary);
}

function isForbiddenHeader(lowerName) {
    return FORBIDDEN_HEADERS.has(lowerName) || lowerName.startsWith("sec-") || lowerName.startsWith("proxy-");
}

function encodeBasicAuth(user = "", password = "") {
    const bytes = new TextEncoder().encode(`${user}:${password}`);
    return `Basic ${bytesToBase64(bytes)}`;
}

export function formatResponseHeaders(headers) {
    const lines = Array.from(headers.entries(), ([name, value]) => `${name}: ${value}`);
    return lines.length > 0 ? `${lines.join("\r\n")}\r\n` : "";
}

async function addSessionRule({ url, requestHeaders, responseHeaders }) {
    if (requestHeaders.length === 0 && responseHeaders.length === 0) return;
    if (!browser.declarativeNetRequest?.updateSessionRules) return;

    const ruleId = ruleCounter.nextId++;
    const action = { type: "modifyHeaders" };
    if (requestHeaders.length > 0) action.requestHeaders = requestHeaders;
    if (responseHeaders.length > 0) action.responseHeaders = responseHeaders;

    const [urlWithoutHash] = url.split("#", 1);
    const condition = {
        urlFilter: `|${urlWithoutHash}`,
        resourceTypes: ["xmlhttprequest"],
        tabIds: [browser.tabs?.TAB_ID_NONE ?? -1],
    };

    if (EXT_HOST) condition.initiatorDomains = [EXT_HOST];

    await browser.declarativeNetRequest.updateSessionRules({
        addRules: [{ id: ruleId, priority: 1, action, condition }],
    });

    return ruleId;
}

export function removeSessionRule(ruleId) {
    if (ruleId === undefined) return;
    browser.declarativeNetRequest?.updateSessionRules({ removeRuleIds: [ruleId] }).catch(() => {});
}

function buildHeaderMap(headers, user, password) {
    const headerMap = new Map();

    if (headers) {
        for (const [name, value] of Object.entries(headers)) {
            if (value === undefined) continue;
            headerMap.set(name.toLowerCase(), { name, value: String(value) });
        }
    }

    if ((user !== undefined || password !== undefined) && !headerMap.has("authorization")) {
        headerMap.set("authorization", {
            name: "Authorization",
            value: encodeBasicAuth(user, password),
        });
    }

    return headerMap;
}

function isCustomFirefoxContainer(cookieStoreId) {
    return typeof cookieStoreId === "string"
        && cookieStoreId.startsWith("firefox-")
        && cookieStoreId !== "firefox-default";
}

async function resolveContainerCookieHeader({ url, cookieStoreId, hasCookieHeader, anonymous }) {
    if (anonymous || hasCookieHeader || !isCustomFirefoxContainer(cookieStoreId)) {
        return { omitDefaultCookies: Boolean(anonymous), cookieHeader: undefined };
    }

    if (typeof browser.cookies?.getAll !== "function") {
        return { omitDefaultCookies: false, cookieHeader: undefined };
    }

    const containerCookies = await browser.cookies.getAll({ url, storeId: cookieStoreId });
    const cookieHeader = containerCookies.length > 0
        ? containerCookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; ")
        : undefined;

    return { omitDefaultCookies: true, cookieHeader };
}

export async function prepareRequestConfig({ url, headers, user, password, anonymous, cookieStoreId }) {
    const headerMap = buildHeaderMap(headers, user, password);
    const fetchHeaders = {};
    const dnrRequestHeaders = [];
    const dnrResponseHeaders = [];

    for (const [lowerName, entry] of headerMap) {
        if (anonymous && lowerName === "cookie") continue;

        if (isForbiddenHeader(lowerName)) {
            dnrRequestHeaders.push({ header: entry.name, operation: "set", value: entry.value });
        } else {
            fetchHeaders[entry.name] = entry.value;
        }
    }

    if (anonymous) {
        dnrRequestHeaders.push({ header: "cookie", operation: "remove" });
        dnrResponseHeaders.push({ header: "set-cookie", operation: "remove" });
    }

    const { omitDefaultCookies, cookieHeader } = await resolveContainerCookieHeader({
        url,
        cookieStoreId,
        hasCookieHeader: headerMap.has("cookie"),
        anonymous,
    });

    if (cookieHeader) {
        dnrRequestHeaders.push({ header: "cookie", operation: "set", value: cookieHeader });
    }

    const ruleId = await addSessionRule({
        url,
        requestHeaders: dnrRequestHeaders,
        responseHeaders: dnrResponseHeaders,
    });

    return {
        fetchHeaders,
        credentials: omitDefaultCookies ? "omit" : "include",
        ruleId,
    };
}
