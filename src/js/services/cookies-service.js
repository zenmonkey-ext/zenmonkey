import { getUiSettings } from "../states/settings.js";

const LIST_FIELDS = ["url", "domain", "name", "path", "secure", "session", "storeId", "firstPartyDomain", "partitionKey"];
const SET_FIELDS = [
    "url", "name", "value", "domain", "path", "secure", "httpOnly",
    "sameSite", "expirationDate", "storeId", "firstPartyDomain", "partitionKey",
];
const DELETE_FIELDS = ["url", "name", "storeId", "firstPartyDomain", "partitionKey"];

function pickFields(source = {}, allowedFields) {
    const picked = {};
    for (const field of allowedFields) {
        if (source[field] !== undefined) picked[field] = source[field];
    }
    return picked;
}

async function resolveStoreId(details, sender) {
    if (details.storeId !== undefined) return details.storeId;
    if (sender?.tab?.cookieStoreId) return sender.tab.cookieStoreId;

    const tabId = sender?.tab?.id;
    if (tabId === undefined || !browser.cookies.getAllCookieStores) return;

    const stores = await browser.cookies.getAllCookieStores();
    return stores.find((store) => store.tabIds?.includes(tabId))?.id;
}

function errorResult(error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
}

async function isHttpOnlyAllowed() {
    const settings = await getUiSettings();
    return settings.allowHttpOnlyCookies === true;
}

export default {
    async list(details = {}, sender) {
        try {
            const query = pickFields(details, LIST_FIELDS);
            const storeId = await resolveStoreId(query, sender);
            if (storeId !== undefined) query.storeId = storeId;

            const [cookies, allowHttpOnly] = await Promise.all([
                browser.cookies.getAll(query),
                isHttpOnlyAllowed(),
            ]);
            const visibleCookies = allowHttpOnly ? cookies : cookies.filter((cookie) => !cookie.httpOnly);
            return { ok: true, cookies: visibleCookies };
        } catch (error) {
            return errorResult(error);
        }
    },

    async set(details = {}, sender) {
        try {
            const payload = pickFields(details, SET_FIELDS);
            if (payload.httpOnly && !await isHttpOnlyAllowed()) {
                return { ok: false, error: "httpOnly cookies are disabled in Zenmonkey settings." };
            }
            if (!payload.url && sender?.url) payload.url = sender.url;

            const storeId = await resolveStoreId(payload, sender);
            if (storeId !== undefined) payload.storeId = storeId;

            await browser.cookies.set(payload);
            return { ok: true };
        } catch (error) {
            return errorResult(error);
        }
    },

    async delete(details = {}, sender) {
        try {
            const payload = pickFields(details, DELETE_FIELDS);
            if (!payload.url && sender?.url) payload.url = sender.url;

            const storeId = await resolveStoreId(payload, sender);
            if (storeId !== undefined) payload.storeId = storeId;

            await browser.cookies.remove(payload);
            return { ok: true };
        } catch (error) {
            return errorResult(error);
        }
    },
};
