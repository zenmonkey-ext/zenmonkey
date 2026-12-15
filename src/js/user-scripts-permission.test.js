import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
    hasUserScriptsPermission,
    observeUserScriptsPermission,
    requestUserScriptsPermission,
} from "./user-scripts-permission.js";

const saved = {
    hadBrowser: false,
    permissions: undefined,
    userScripts: undefined,
};

function createEventTarget() {
    const listeners = new Set();
    return {
        addListener(fn) {
            listeners.add(fn);
        },
        removeListener(fn) {
            listeners.delete(fn);
        },
        emit(payload) {
            for (const fn of listeners) fn(payload);
        },
        size() {
            return listeners.size;
        },
    };
}

describe("user-scripts-permission", () => {
    beforeEach(() => {
        saved.hadBrowser = Object.hasOwn(globalThis, "browser");
        if (!saved.hadBrowser) {
            Reflect.set(globalThis, "browser", {});
        }
        saved.permissions = browser.permissions;
        saved.userScripts = browser.userScripts;
        browser.permissions = undefined;
        browser.userScripts = undefined;
    });

    afterEach(() => {
        if (!saved.hadBrowser) {
            Reflect.deleteProperty(globalThis, "browser");
            return;
        }
        browser.permissions = saved.permissions;
        browser.userScripts = saved.userScripts;
    });

    it("returns false when permissions.contains returns false", async () => {
        browser.permissions = {
            contains: async () => false,
        };
        browser.userScripts = {
            getScripts: async () => [],
        };

        expect(await hasUserScriptsPermission()).toBe(false);
    });

    it("returns false when userScripts API is unavailable", async () => {
        browser.permissions = {
            contains: async () => true,
        };

        expect(await hasUserScriptsPermission()).toBe(false);
    });

    it("returns true when both permission and userScripts API are available", async () => {
        browser.permissions = {
            contains: async () => true,
        };
        browser.userScripts = {
            getScripts: async () => [],
        };

        expect(await hasUserScriptsPermission()).toBe(true);
    });

    it("requests userScripts permission and checks availability", async () => {
        let allowed = false;
        browser.permissions = {
            contains: async () => allowed,
            request: async ({ permissions }) => {
                expect(permissions).toEqual(["userScripts"]);
                allowed = true;
                browser.userScripts = { getScripts: async () => [] };
                return true;
            },
        };

        expect(await requestUserScriptsPermission()).toEqual({ granted: true, supported: true });
    });

    it("reports unsupported when permissions.request is missing or throws", async () => {
        browser.permissions = {
            contains: async () => false,
            request: async () => {
                throw new Error("Unsupported");
            },
        };

        expect(await requestUserScriptsPermission()).toEqual({ granted: false, supported: false });
    });

    it("notifies observers only when userScripts permission changes", () => {
        const onAdded = createEventTarget();
        const onRemoved = createEventTarget();
        browser.permissions = { onAdded, onRemoved };

        let calls = 0;
        const unsubscribe = observeUserScriptsPermission(() => {
            calls += 1;
        });

        onAdded.emit({ permissions: ["tabs"] });
        expect(calls).toBe(0);

        onAdded.emit({ permissions: ["userScripts"] });
        onRemoved.emit({ permissions: ["userScripts"] });
        expect(calls).toBe(2);

        unsubscribe();
        expect(onAdded.size()).toBe(0);
        expect(onRemoved.size()).toBe(0);
    });
});
