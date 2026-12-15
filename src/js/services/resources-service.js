import storage from "../states/storage.js";

const STORE_PREFIX = "res";
const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "data:"]);
const inFlight = new Map();

function bytesToBase64(bytes) {
    let binary = "";
    const chunkSize = 16_384;

    for (let index = 0; index < bytes.length; index += chunkSize) {
        const slice = bytes.subarray(index, index + chunkSize);
        binary += String.fromCodePoint(...slice);
    }

    return btoa(binary);
}

function stripQuotes(value) {
    const isDouble = value.startsWith(`"`) && value.endsWith(`"`);
    const isSingle = value.startsWith("'") && value.endsWith("'");
    return isDouble || isSingle ? value.slice(1, -1) : value;
}

function parseContentType(headerValue) {
    if (!headerValue) return { mimeType: "application/octet-stream" };

    const parts = headerValue.split(";");
    const mimeType = parts[0].trim().toLowerCase() || "application/octet-stream";
    let charset;

    for (const part of parts.slice(1)) {
        const eqIndex = part.indexOf("=");
        if (eqIndex === -1) continue;

        const key = part.slice(0, eqIndex).trim().toLowerCase();
        if (key !== "charset") continue;

        const value = stripQuotes(part.slice(eqIndex + 1).trim());
        if (value) {
            charset = value;
            break;
        }
    }

    return { mimeType, ...charset && { charset } };
}

function isSupportedUrl(rawUrl) {
    try {
        const parsed = new URL(rawUrl);
        return ALLOWED_PROTOCOLS.has(parsed.protocol);
    } catch {
        return false;
    }
}

async function fetchAndCache(url, fetcher, store) {
    if (!isSupportedUrl(url)) return;

    try {
        const response = await fetcher(url);
        if (!response.ok) return;

        const buffer = await response.arrayBuffer();
        const { mimeType, charset } = parseContentType(response.headers.get("content-type"));
        const entry = {
            base64: bytesToBase64(new Uint8Array(buffer)),
            mimeType,
            ...charset && { charset },
        };

        await store.set(STORE_PREFIX, url, entry);
        return entry;
    } catch {
        return;
    }
}

async function resolveResource(url, fetcher, store) {
    const cached = await store.get(STORE_PREFIX, url);
    if (cached?.base64 !== undefined) return cached;

    if (inFlight.has(url)) return inFlight.get(url);

    const pending = fetchAndCache(url, fetcher, store).finally(() => inFlight.delete(url));
    inFlight.set(url, pending);
    return pending;
}

async function pruneUnused(activeUrls, store) {
    const stored = await store.getAll(STORE_PREFIX);
    const keys = Object.keys(stored);
    await Promise.all(keys.filter((url) => !activeUrls.has(url)).map((url) => store.remove(STORE_PREFIX, url)));
}

function collectRecordUrls(record, allUrls, enabledUrls) {
    const resources = record?.metadata?.resource ?? [];
    const isActive = record.enabled && (record.errors?.length ?? 0) === 0;

    for (const { url } of resources) {
        if (!url) continue;
        allUrls.add(url);
        if (isActive) enabledUrls.add(url);
    }
}

export function createResourcesService({ fetcher = (url, init) => fetch(url, init), store = storage } = {}) {
    return {
        async getForScript(script) {
            const list = script?.metadata?.resource ?? [];
            if (list.length === 0) return {};

            const uniqueUrls = [...new Set(list.map(({ url }) => url).filter(Boolean))];
            const resolved = await Promise.all(uniqueUrls.map(async (url) => [url, await resolveResource(url, fetcher, store)]));
            const byUrl = new Map(resolved);
            const result = {};

            for (const { name, url } of list) {
                const entry = byUrl.get(url);
                if (name && entry) result[name] = entry;
            }

            return result;
        },

        async syncScripts(records = []) {
            const allUrls = new Set();
            const enabledUrls = new Set();

            for (const record of records) {
                collectRecordUrls(record, allUrls, enabledUrls);
            }

            await Promise.allSettled([...enabledUrls].map((url) => resolveResource(url, fetcher, store)));
            await pruneUnused(allUrls, store);
        },
    };
}

export default createResourcesService();
