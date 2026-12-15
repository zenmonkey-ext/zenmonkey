import storage from "../states/storage.js";

const STORE_PREFIX = "req";
const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "data:"]);
const inFlight = new Map();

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

        const code = await response.text();
        const entry = { code };
        await store.set(STORE_PREFIX, url, entry);
        return entry;
    } catch {
        return;
    }
}

async function resolveRequire(url, fetcher, store) {
    const cached = await store.get(STORE_PREFIX, url);
    if (cached?.code !== undefined) return cached;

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
    const requires = record?.metadata?.require ?? [];
    const isActive = record.enabled && (record.errors?.length ?? 0) === 0;

    for (const url of requires) {
        if (!url) continue;
        allUrls.add(url);
        if (isActive) enabledUrls.add(url);
    }
}

export function createRequiresService({ fetcher = (url, init) => fetch(url, init), store = storage } = {}) {
    return {
        async getForScript(script) {
            const list = script?.metadata?.require ?? [];
            if (list.length === 0) return [];

            const uniqueUrls = [...new Set(list.filter(Boolean))];
            const resolved = await Promise.all(uniqueUrls.map(async (url) => [url, await resolveRequire(url, fetcher, store)]));
            const byUrl = new Map(resolved);

            return list
                .filter(Boolean)
                .map((url) => {
                    const entry = byUrl.get(url);
                    return entry?.code === undefined ? { url, failed: true } : { url, code: entry.code };
                });
        },

        async syncScripts(records = []) {
            const allUrls = new Set();
            const enabledUrls = new Set();

            for (const record of records) {
                collectRecordUrls(record, allUrls, enabledUrls);
            }

            await Promise.allSettled([...enabledUrls].map((url) => resolveRequire(url, fetcher, store)));
            await pruneUnused(allUrls, store);
        },
    };
}

export default createRequiresService();
