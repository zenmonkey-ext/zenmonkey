import { describe, expect, test } from "bun:test";
import {
    UPDATE_ALARM_NAME,
    checkScriptUpdates,
    compareVersions,
    syncUpdateAlarm,
} from "./script-updater.js";

function createMemoryStorage(initial = {}) {
    const data = { ...initial };
    return {
        async get(key) {
            return { [key]: data[key] };
        },
        async set(entries) {
            Object.assign(data, entries);
        },
    };
}

describe("script updater", () => {
    test("compareVersions handles semver and pre-release versions", () => {
        expect(compareVersions("1.2.10", "1.2.2")).toBe(1);
        expect(compareVersions("1.2.0", "1.2.0")).toBe(0);
        expect(compareVersions("1.0.0", "1.0.0-beta")).toBe(1);
        expect(compareVersions("1.0.0-alpha", "1.0.0")).toBe(-1);
        expect(compareVersions("v2.0", "1.9.9")).toBe(1);
    });

    test("updates only enabled scripts when updateOnlyEnabled is true", async () => {
        const storage = createMemoryStorage({
            "zenmonkey:uiSettings": {
                updateCheckInterval: "daily",
                updateOnlyEnabled: true,
            },
        });
        const updates = [];
        const scriptsStore = {
            async list() {
                return [
                    {
                        id: "s1",
                        enabled: true,
                        metadata: { name: "Enabled", version: "1.0.0", updateURL: "https://example.com/s1.meta.js", downloadURL: "https://example.com/s1.user.js" },
                    },
                    {
                        id: "s2",
                        enabled: false,
                        metadata: { name: "Disabled", version: "1.0.0", updateURL: "https://example.com/s2.meta.js", downloadURL: "https://example.com/s2.user.js" },
                    },
                ];
            },
            async update(id, payload) {
                updates.push({ id, code: payload.code });
            },
        };

        const fetchImpl = async (url) => {
            if (url === "https://example.com/s1.meta.js") {
                return new Response("// ==UserScript==\n// @name Enabled\n// @version 1.1.0\n// ==/UserScript==\n", { status: 200 });
            }
            if (url === "https://example.com/s1.user.js") {
                return new Response("// ==UserScript==\n// @name Enabled\n// @version 1.1.0\n// ==/UserScript==\nconsole.log(2);\n", { status: 200 });
            }
            throw new Error(`Unexpected fetch: ${url}`);
        };

        const result = await checkScriptUpdates({ storage, scriptsStore, fetchImpl });
        expect(result.checked).toBe(1);
        expect(result.updated).toBe(1);
        expect(result.errors).toEqual([]);
        expect(updates).toHaveLength(1);
        expect(updates[0].id).toBe("s1");
    });

    test("syncUpdateAlarm creates daily alarm and clears when disabled", async () => {
        const calls = [];
        let existing;
        const alarms = {
            async get() {
                return existing;
            },
            create(name, info) {
                existing = { name, ...info };
                calls.push(["create", name, info]);
            },
            async clear(name) {
                existing = undefined;
                calls.push(["clear", name]);
            },
        };

        await syncUpdateAlarm({ updateCheckInterval: "daily" }, alarms);
        expect(calls).toEqual([["create", UPDATE_ALARM_NAME, { periodInMinutes: 1440 }]]);

        await syncUpdateAlarm({ updateCheckInterval: "disabled" }, alarms);
        expect(calls[1]).toEqual(["clear", UPDATE_ALARM_NAME]);
    });
});
