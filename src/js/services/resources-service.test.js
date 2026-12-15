import { describe, expect, test } from "bun:test";
import { createResourcesService } from "./resources-service.js";

function createStoreMock(initial = {}) {
    const data = { ...initial };
    return {
        data,
        async get(prefix, key) {
            const fullKey = `${prefix}:${key}`;
            return Object.hasOwn(data, fullKey) ? data[fullKey] : undefined;
        },
        async set(prefix, key, value) {
            data[`${prefix}:${key}`] = value;
        },
        async remove(prefix, key) {
            delete data[`${prefix}:${key}`];
        },
        async getAll(prefix) {
            const result = {};
            for (const [fullKey, value] of Object.entries(data)) {
                if (fullKey.startsWith(`${prefix}:`)) result[fullKey.slice(prefix.length + 1)] = value;
            }
            return result;
        },
    };
}

describe("resourcesService", () => {
    test("fetches, caches, and deduplicates concurrent resource requests", async () => {
        let fetchCount = 0;
        const store = createStoreMock();
        const service = createResourcesService({
            store,
            fetcher: async () => {
                fetchCount += 1;
                return new Response("body { color: red; }", {
                    status: 200,
                    headers: { "content-type": `text/css; charset="utf8"` },
                });
            },
        });

        const script = {
            metadata: {
                resource: [
                    { name: "mainCss", url: "https://example.com/app.css" },
                    { name: "aliasCss", url: "https://example.com/app.css" },
                ],
            },
        };

        const [first, second] = await Promise.all([
            service.getForScript(script),
            service.getForScript(script),
        ]);

        expect(fetchCount).toBe(1);
        expect(first.mainCss.mimeType).toBe("text/css");
        expect(first.mainCss.charset).toBe("utf8");
        expect(atob(first.mainCss.base64)).toBe("body { color: red; }");
        expect(second.aliasCss).toEqual(first.mainCss);
    });

    test("returns cached resources without fetching again", async () => {
        const store = createStoreMock({
            "res:https://example.com/data.json": {
                base64: btoa(`{"ok":true}`),
                mimeType: "application/json",
            },
        });
        let fetchCalled = false;
        const service = createResourcesService({
            store,
            fetcher: async () => {
                fetchCalled = true;
                return new Response("");
            },
        });

        const result = await service.getForScript({
            metadata: {
                resource: [{ name: "cfg", url: "https://example.com/data.json" }],
            },
        });

        expect(fetchCalled).toBe(false);
        expect(result.cfg).toEqual({
            base64: btoa(`{"ok":true}`),
            mimeType: "application/json",
        });
    });

    test("ignores failed HTTP responses and does not cache them", async () => {
        const store = createStoreMock();
        const service = createResourcesService({
            store,
            fetcher: async () => new Response("Not Found", { status: 404 }),
        });

        const result = await service.getForScript({
            metadata: {
                resource: [{ name: "missing", url: "https://example.com/missing.txt" }],
            },
        });

        expect(result).toEqual({});
        expect(Object.keys(store.data)).toEqual([]);
    });

    test("syncScripts pre-fetches enabled script resources and prunes unused cache entries", async () => {
        const store = createStoreMock({
            "res:https://example.com/stale.css": { base64: btoa("old"), mimeType: "text/css" },
            "res:https://example.com/disabled.css": { base64: btoa("keep"), mimeType: "text/css" },
        });
        const fetchedUrls = [];
        const service = createResourcesService({
            store,
            fetcher: async (url) => {
                fetchedUrls.push(url);
                return new Response("fresh", { status: 200, headers: { "content-type": "text/plain" } });
            },
        });

        await service.syncScripts([
            {
                enabled: true,
                errors: [],
                metadata: { resource: [{ name: "fresh", url: "https://example.com/fresh.txt" }] },
            },
            {
                enabled: false,
                errors: [],
                metadata: { resource: [{ name: "disabled", url: "https://example.com/disabled.css" }] },
            },
        ]);

        expect(fetchedUrls).toEqual(["https://example.com/fresh.txt"]);
        expect(Object.hasOwn(store.data, "res:https://example.com/fresh.txt")).toBe(true);
        expect(Object.hasOwn(store.data, "res:https://example.com/disabled.css")).toBe(true);
        expect(Object.hasOwn(store.data, "res:https://example.com/stale.css")).toBe(false);
    });
});
