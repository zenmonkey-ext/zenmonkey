import { beforeEach, describe, expect, test } from "bun:test";
import {
    buildInstallUrl,
    handleBeforeNavigate,
    handleTabUpdated,
    isUserScriptUrl,
    resetRedirectHistory,
} from "./install-interceptor.js";

describe("install-interceptor", () => {
    beforeEach(() => {
        resetRedirectHistory();
    });
    test("detects http and https .user.js URLs", () => {
        expect(isUserScriptUrl("https://example.com/test.user.js")).toBe(true);
        expect(isUserScriptUrl("https://example.com/path/SCRIPT.USER.JS?raw=1#top")).toBe(true);
        expect(isUserScriptUrl("https://example.com/app.js")).toBe(false);
        expect(isUserScriptUrl("https://example.com/user.js/readme")).toBe(false);
        expect(isUserScriptUrl("moz-extension://abc/install.html?url=https://x/a.user.js")).toBe(false);
        expect(isUserScriptUrl("not a url")).toBe(false);
    });

    test("redirects main-frame .user.js navigations to install.html", async () => {
        const updates = [];
        const tabsApi = {
            async update(tabId, props) {
                updates.push({ tabId, props });
            },
        };
        const runtimeApi = {
            getURL(path) {
                return `moz-extension://ext-id/${path}`;
            },
        };

        const targetUrl = "https://greasyfork.org/scripts/123/code/example.user.js";
        const redirected = await handleBeforeNavigate(
            { tabId: 7, frameId: 0, url: targetUrl },
            tabsApi,
            runtimeApi,
        );

        expect(redirected).toBe(true);
        expect(updates).toEqual([
            {
                tabId: 7,
                props: { url: buildInstallUrl(targetUrl, runtimeApi) },
            },
        ]);
    });

    test("ignores subframes and non-.user.js URLs", async () => {
        const updates = [];
        const tabsApi = {
            async update(tabId, props) {
                updates.push({ tabId, props });
            },
        };
        const runtimeApi = { getURL: (path) => path };

        expect(await handleBeforeNavigate({ tabId: 7, frameId: 1, url: "https://a.com/x.user.js" }, tabsApi, runtimeApi)).toBe(false);
        expect(await handleBeforeNavigate({ tabId: 7, frameId: 0, url: "https://a.com/x.js" }, tabsApi, runtimeApi)).toBe(false);
        expect(updates).toEqual([]);
    });

    test("handles tabs.onUpdated fallback and deduplicates rapid redirects", async () => {
        const updates = [];
        const tabsApi = {
            async update(tabId, props) {
                updates.push({ tabId, props });
            },
        };
        const runtimeApi = { getURL: (path) => `moz-extension://ext/${path}` };
        const url = "https://update.greasyfork.org/scripts/593212/Pahe%20-%20Auto%20continue%20links.user.js";

        expect(await handleBeforeNavigate({ tabId: 9, frameId: 0, url }, tabsApi, runtimeApi)).toBe(true);
        expect(await handleTabUpdated(9, { url }, { url }, tabsApi, runtimeApi)).toBe(false);
        expect(updates).toHaveLength(1);
    });
});
