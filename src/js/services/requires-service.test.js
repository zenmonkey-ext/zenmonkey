import { describe, expect, test } from "bun:test";
import { createRequiresService } from "./requires-service.js";

function createMemoryStore() {
    const data = new Map();
    return {
        async get(prefix, key) {
            return data.get(`${prefix}:${key}`);
        },
        async set(prefix, key, value) {
            data.set(`${prefix}:${key}`, value);
        },
        async remove(prefix, key) {
            data.delete(`${prefix}:${key}`);
        },
        async getAll(prefix) {
            const result = {};
            for (const [fullKey, value] of data) {
                if (fullKey.startsWith(`${prefix}:`)) {
                    result[fullKey.slice(prefix.length + 1)] = value;
                }
            }
            return result;
        },
    };
}

describe("requiresService", () => {
    test("fetches, caches, and deduplicates concurrent @require requests", async () => {
        const store = createMemoryStore();
        let calls = 0;
        const service = createRequiresService({
            store,
            fetcher: async (url) => {
                calls += 1;
                return new Response(`window.__lib = "${url}";`, { status: 200 });
            },
        });

        const script = { metadata: { require: ["https://cdn.example.com/lib.js"] } };
        const [first, second] = await Promise.all([
            service.getForScript(script),
            service.getForScript(script),
        ]);

        expect(calls).toBe(1);
        expect(first).toEqual([{ url: "https://cdn.example.com/lib.js", code: `window.__lib = "https://cdn.example.com/lib.js";` }]);
        expect(second).toEqual(first);

        const third = await service.getForScript(script);
        expect(calls).toBe(1);
        expect(third).toEqual(first);
    });

    test("marks failed HTTP responses without caching them", async () => {
        const store = createMemoryStore();
        const service = createRequiresService({
            store,
            fetcher: async () => new Response("Not Found", { status: 404 }),
        });

        const result = await service.getForScript({
            metadata: { require: ["https://cdn.example.com/missing.js"] },
        });

        expect(result).toEqual([{ url: "https://cdn.example.com/missing.js", failed: true }]);
        expect(await store.get("req", "https://cdn.example.com/missing.js")).toBeUndefined();
    });

    test("syncScripts pre-fetches enabled script requires and prunes unused entries", async () => {
        const store = createMemoryStore();
        await store.set("req", "https://cdn.example.com/stale.js", { code: "stale" });

        const fetched = [];
        const service = createRequiresService({
            store,
            fetcher: async (url) => {
                fetched.push(url);
                return new Response(`/* ${url} */`, { status: 200 });
            },
        });

        await service.syncScripts([
            { enabled: true, errors: [], metadata: { require: ["https://cdn.example.com/active.js"] } },
            { enabled: false, errors: [], metadata: { require: ["https://cdn.example.com/disabled.js"] } },
        ]);

        expect(fetched).toEqual(["https://cdn.example.com/active.js"]);
        expect(await store.get("req", "https://cdn.example.com/active.js")).toEqual({ code: "/* https://cdn.example.com/active.js */" });
        expect(await store.get("req", "https://cdn.example.com/stale.js")).toBeUndefined();
    });
});
