import { describe, expect, test } from "bun:test";

const sentMessages = [];
const backingStore = {};
const noop = () => {};

Object.defineProperty(globalThis, "browser", {
    configurable: true,
    value: {
        storage: {
            local: {
                async get(key) {
                    if (typeof key === "string") return { [key]: backingStore[key] };
                    return { ...backingStore };
                },
                async set(entries) {
                    Object.assign(backingStore, entries);
                },
                async remove(key) {
                    delete backingStore[key];
                },
            },
        },
    },
});

const { default: portsService } = await import("./ports-service.js");
const { default: valuesService, diffStoreChanges } = await import("./values-service.js");

portsService.attach({
    sender: { tab: { id: 7 }, frameId: 0 },
    postMessage(message) {
        sentMessages.push({ tabId: 7, options: { frameId: 0 }, message });
    },
    onDisconnect: { addListener: noop },
});

describe("valuesService", () => {
    test("diffStoreChanges detects added, updated, deleted, and unchanged keys", () => {
        const changes = diffStoreChanges(
            { keep: 1, update: "old", nested: { a: 1 }, remove: true },
            { keep: 1, update: "new", nested: { a: 2 }, add: "hello" },
        );

        expect(changes).toEqual({
            update: { oldValue: "old", newValue: "new" },
            nested: { oldValue: { a: 1 }, newValue: { a: 2 } },
            remove: { oldValue: true },
            add: { oldValue: undefined, newValue: "hello" },
        });
    });

    test("syncExternalChange notifies subscribed tabs and suppresses internal write echoes", async () => {
        sentMessages.length = 0;

        await valuesService.subscribe("inst-1", { scriptId: "script-a", tabId: 7, frameId: 0 });
        await valuesService.set("script-a", { count: 1 }, "inst-1");

        expect(sentMessages).toHaveLength(1);
        expect(sentMessages[0].message.remote).toBe(false);

        const echoHandled = valuesService.syncExternalChange("script-a", {}, { count: 1 });
        expect(echoHandled).toBe(false);
        expect(sentMessages).toHaveLength(1);

        const externalHandled = valuesService.syncExternalChange(
            "script-a",
            { count: 1, oldKey: "bye" },
            { count: 2, newKey: "hi" },
        );

        expect(externalHandled).toBe(true);
        expect(sentMessages).toHaveLength(2);
        expect(sentMessages[1]).toEqual({
            tabId: 7,
            options: { frameId: 0 },
            message: {
                type: "valuesChange",
                remote: true,
                changes: {
                    count: { oldValue: 1, newValue: 2 },
                    oldKey: { oldValue: "bye" },
                    newKey: { oldValue: undefined, newValue: "hi" },
                },
            },
        });
    });
});
