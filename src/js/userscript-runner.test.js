import { describe, expect, test } from "bun:test";

const data = {};
Object.defineProperty(globalThis, "browser", { configurable: true, value: {
    storage: { local: {
        async get(key) { return Object.hasOwn(data, key) ? { [key]: structuredClone(data[key]) } : {}; },
        async set(values) { Object.assign(data, structuredClone(values)); },
    } },
    runtime: {
        getManifest: () => ({ version: "0.0.1" }),
        getPlatformInfo: async () => ({ arch: "x86-64", os: "win" }),
    },
    downloads: { download: async () => 1 },
    publicSuffix: {
        getKnownSuffix(hostname) {
            if (hostname === "www.example.co.jp") return "co.jp";
            if (hostname === "example.com") return "com";
        },
    },
} });

const { default: scripts, createScriptStore, TRASH_RETENTION_MS } = await import("./states/scripts.js");
const { classifyTabMatches, matchesScript, reconcileScripts, resolveEffectiveMetadata } = await import("./userscript-runner.js");
const { setExtensionEnabled } = await import("./states/settings.js");
const { buildBaseGMInfo, collectEnvironmentInfo } = await import("./gm-info.js");
const source = (rules = "// @match https://example.com/*") => `// ==UserScript==\n${rules}\n// ==/UserScript==\nconsole.log('ok');`;

describe("script registry", () => {
    test("persists CRUD, enable state, diagnostics, and rebuilds tokens after restart", async () => {
        const store = createScriptStore(browser.storage.local);
        const added = await store.add(source(), { enabled: false });
        expect(added.id).toBeTruthy();
        expect(added.enabled).toBe(false);
        expect(store.get(added.token)).toBeUndefined();
        const storedRecords = await store.list();
        expect(storedRecords).toHaveLength(1);

        const restarted = createScriptStore(browser.storage.local);
        await restarted.initialize();
        expect(restarted.get(added.token)).toBeUndefined();
        await restarted.enable(added.id);
        const enabled = await restarted.getById(added.id);
        expect(enabled.enabled).toBe(true);
        expect(restarted.get(added.token).id).toBe(added.id);
        const updated = await restarted.update(added.id, source("// @run-at sometime"));
        expect(updated.errors[0].code).toBe("INVALID_VALUE");
        expect(restarted.get(added.token)).toBeUndefined();
        expect(await restarted.remove(added.id)).toBe(true);
        expect(await restarted.list()).toEqual([]);
    });

    test("matches positive rules, exclusions, include globs and regex, and default-all", () => {
        expect(matchesScript({ match: ["https://example.com/*"] }, "https://example.com/a?x=1")).toBe(true);
        expect(matchesScript({ match: ["https://example.com/*"], excludeMatch: ["https://example.com/private/*"] }, "https://example.com/private/a")).toBe(false);
        expect(matchesScript({ include: ["https://*.example.com/*"], exclude: ["/private/"] }, "https://a.example.com/private/page")).toBe(false);
        expect(matchesScript({ match: ["http*://www.example.*/*"] }, "https://www.example.org/page")).toBe(true);
        expect(matchesScript({ match: ["https://www.example.tld/*"] }, "https://www.example.co.jp/page")).toBe(true);
        expect(matchesScript({ include: ["https://www.example.tld/*"] }, "https://www.example.co.jp/page")).toBe(true);
        expect(matchesScript({}, "https://other.test/page")).toBe(true);
    });

    test("reconciles browser registrations, frames, run-at and grants", async () => {
        const registrations = new Map();
        const api = {
            async configureWorld() {},
            async getScripts() { return Array.from(registrations.values(), ({ id }) => ({ id })); },
            async unregister({ ids }) { for (const id of ids) registrations.delete(id); },
            async register(entries) { for (const entry of entries) registrations.set(entry.id, entry); },
        };
        browser.userScripts = api;
        scripts.observeChanges(reconcileScripts);
        const valid = await scripts.add(source([
            "// @match https://example.com/*",
            "// @run-at document-idle",
            "// @grant GM_getValue",
            "// @grant GM_download",
            "// @grant GM_cookie",
        ].join("\n")));
        const invalid = await scripts.add(source("// @run-at unknown"));
        const disabled = await scripts.add(source(), { enabled: false });
        const frameLimited = await scripts.add(source("// @noframes\n// @grant none"));
        const nativeExcluded = await scripts.add(source("// @match https://example.com/*\n// @exclude-match https://example.com/private/*\n// @grant none"));
        const includeFallback = await scripts.add(source("// @include https://example.com/*\n// @grant none"));
        const tldFallback = await scripts.add(source("// @match https://www.example.tld/*\n// @grant none"));
        const contentWorld = await scripts.add(source("// @match https://example.com/*\n// @inject-into content\n// @grant none"));
        const userscriptWorld = await scripts.add(source("// @match https://example.com/*\n// @inject-into userscript\n// @grant none"));
        await reconcileScripts();
        expect(registrations.has(`zenmonkey-${valid.id}`)).toBe(true);
        expect(registrations.has(`zenmonkey-${invalid.id}`)).toBe(false);
        expect(registrations.has(`zenmonkey-${disabled.id}`)).toBe(false);
        expect(registrations.has(`zenmonkey-${frameLimited.id}`)).toBe(true);
        const entry = registrations.get(`zenmonkey-${valid.id}`);
        expect(entry.runAt).toBe("document_idle");
        expect(entry.allFrames).toBe(true);
        expect(entry.world).toBe("MAIN");
        expect(entry.js[0].code).toContain("GM_getValue, GM_download, GM_cookie, GM_info");
        const frameLimitedEntry = registrations.get(`zenmonkey-${frameLimited.id}`);
        expect(frameLimitedEntry.runAt).toBe("document_end");
        expect(frameLimitedEntry.allFrames).toBe(false);
        expect(frameLimitedEntry.js[0].code).not.toContain("const gm = await createGM");
        expect(frameLimitedEntry.js[0].code).toContain("const GM_info = await");
        expect(frameLimitedEntry.js[0].code).toContain("getTabContext");
        expect(frameLimitedEntry.js[0].code).toContain("getEnvInfo");
        const nativeEntry = registrations.get(`zenmonkey-${nativeExcluded.id}`);
        expect(nativeEntry.matches).toEqual(["https://example.com/*"]);
        expect(nativeEntry.excludeMatches).toEqual(["https://example.com/private/*"]);
        expect(nativeEntry.js[0].code).not.toContain("const wildcard =");
        const includeEntry = registrations.get(`zenmonkey-${includeFallback.id}`);
        expect(includeEntry.matches).toEqual(["<all_urls>"]);
        expect(includeEntry.js[0].code).toContain("const wildcard =");
        expect(includeEntry.js[0].code).not.toContain("getPublicSuffix");
        const tldEntry = registrations.get(`zenmonkey-${tldFallback.id}`);
        expect(tldEntry.matches).toEqual(["<all_urls>"]);
        expect(tldEntry.js[0].code).toContain("getPublicSuffix");
        const contentEntry = registrations.get(`zenmonkey-${contentWorld.id}`);
        expect(contentEntry.world).toBe("USER_SCRIPT");
        expect(contentEntry.js[0].code).toContain(`"injectInto":"content"`);
        const userscriptEntry = registrations.get(`zenmonkey-${userscriptWorld.id}`);
        expect(userscriptEntry.world).toBe("USER_SCRIPT");
        expect(userscriptEntry.js[0].code).toContain(`"injectInto":"userscript"`);

        await scripts.disable(valid.id);
        expect(registrations.has(`zenmonkey-${valid.id}`)).toBe(false);
    });

    test("builds GM_info metadata, platform info, and scriptMetaStr", async () => {
        browser.runtime = {
            getManifest: () => ({ version: "1.2.3" }),
            getPlatformInfo: async () => ({ arch: "x86-64", os: "win" }),
            getBrowserInfo: async () => ({ name: "Firefox", version: "135.0" }),
        };
        browser.downloads = { download: async () => 1 };

        const envInfo = await collectEnvironmentInfo();
        expect(envInfo).toEqual({
            version: "1.2.3",
            downloadMode: "browser",
            platform: {
                arch: "x86-64",
                os: "win",
                browserName: "firefox",
                browserVersion: "135.0",
            },
        });

        const record = {
            id: "script-uuid-1",
            code: [
                "// ==UserScript==",
                "// @name My Script",
                "// @namespace https://example.com",
                "// @version 2.0",
                "// @author Alice",
                "// @match https://example.com/*",
                "// @exclude-match https://example.com/admin/*",
                "// @resource css https://example.com/app.css",
                "// @tag utility",
                "// @grant GM_info",
                "// ==/UserScript==",
                "console.log(GM_info);",
            ].join("\n"),
            metadata: {
                name: "My Script",
                namespace: "https://example.com",
                version: "2.0",
                author: "Alice",
                match: ["https://example.com/*"],
                excludeMatch: ["https://example.com/admin/*"],
                resource: [{ name: "css", url: "https://example.com/app.css" }],
                tag: ["utility"],
                grant: ["GM_info"],
                localized: {},
            },
        };

        const baseInfo = buildBaseGMInfo(record, envInfo);
        expect(baseInfo.uuid).toBe("script-uuid-1");
        expect(baseInfo.scriptHandler).toBe("Zenmonkey");
        expect(baseInfo.injectInto).toBe("page");
        expect(baseInfo.version).toBe("1.2.3");
        expect(baseInfo.downloadMode).toBe("browser");
        expect(baseInfo.scriptWillUpdate).toBe(false);
        expect(baseInfo.scriptMetaStr).toContain("// @author Alice");
        expect(baseInfo.script).toMatchObject({
            name: "My Script",
            namespace: "https://example.com",
            version: "2.0",
            description: "",
            author: "Alice",
            runAt: "",
            matches: ["https://example.com/*"],
            excludeMatches: ["https://example.com/admin/*"],
            includes: [],
            excludes: [],
            resources: [{ name: "css", url: "https://example.com/app.css" }],
            tags: ["utility"],
            grant: ["GM_info"],
        });
    });

    test("persists script options, merges or overwrites URL rules, and applies effective metadata", async () => {
        const store = createScriptStore(browser.storage.local);
        const added = await store.add(source([
            "// @match https://a.example/*",
            "// @exclude https://a.example/skip/*",
            "// @run-at document-end",
        ].join("\n")));

        const updatedOpts = await store.updateOptions(added.id, {
            run_at: "document-start",
            noframes: true,
            inject_into: "userscript",
            override: {
                merge_matches: true,
                use_matches: ["https://b.example/*"],
                merge_excludes: false,
                use_excludes: ["https://b.example/private/*"],
            },
        });

        expect(updatedOpts.options.run_at).toBe("document-start");
        expect(updatedOpts.options.noframes).toBe(true);
        expect(updatedOpts.options.inject_into).toBe("userscript");

        const effective = resolveEffectiveMetadata(updatedOpts);
        expect(effective.runAt).toBe("document-start");
        expect(effective.noframes).toBe(true);
        expect(effective.injectInto).toBe("userscript");
        expect(effective.match).toEqual(["https://a.example/*", "https://b.example/*"]);
        expect(effective.exclude).toEqual(["https://b.example/private/*"]);

        const afterCodeEdit = await store.update(added.id, source("// @match https://c.example/*"));
        expect(afterCodeEdit.options.run_at).toBe("document-start");
        expect(afterCodeEdit.options.override.use_matches).toEqual(["https://b.example/*"]);

        const info = buildBaseGMInfo(afterCodeEdit, { version: "1.0.0", downloadMode: "browser", platform: {} });
        expect(info.script.options).toMatchObject({
            run_at: "document-start",
            noframes: true,
            inject_into: "userscript",
            override: {
                merge_matches: true,
                use_matches: ["https://b.example/*"],
                merge_excludes: false,
                use_excludes: ["https://b.example/private/*"],
            },
        });

        await store.remove(added.id);
    });

    test("classifyTabMatches separates page and iframe scripts, respecting @noframes and deduplicating", () => {
        const pageAndFrame = {
            id: "1",
            metadata: { match: ["https://*/*"], noframes: false },
            options: {},
        };
        const iframeOnly = {
            id: "2",
            metadata: { match: ["https://embed.example/*"], noframes: false },
            options: {},
        };
        const iframeNoframes = {
            id: "3",
            metadata: { match: ["https://embed.example/*"], noframes: true },
            options: {},
        };

        const { pageScripts, frameScripts } = classifyTabMatches(
            [pageAndFrame, iframeOnly, iframeNoframes],
            "https://app.example/home",
            ["https://embed.example/widget"],
        );

        expect(pageScripts.map((item) => item.id)).toEqual(["1"]);
        expect(frameScripts.map((item) => item.id)).toEqual(["2"]);
    });

    test("reconcileScripts unregisters all scripts when extension is globally paused", async () => {
        await scripts.add(source("// @match https://example.com/*"));
        await setExtensionEnabled(false);
        await reconcileScripts();
        expect(await browser.userScripts.getScripts()).toHaveLength(0);

        await setExtensionEnabled(true);
        await reconcileScripts();
        const registered = await browser.userScripts.getScripts();
        expect(registered.some((entry) => entry.id === "zenmonkey-relay")).toBe(true);
    });

    test("supports soft-delete to trash, restore, permanent delete, and emptyTrash", async () => {
        await scripts.emptyTrash();
        const first = await scripts.add(source("// @name First\n// @match https://a.example/*"));
        const second = await scripts.add(source("// @name Second\n// @match https://b.example/*"));

        expect(await scripts.remove(first.id)).toBe(true);
        const activeAfterRemove = await scripts.list();
        const trashedAfterRemove = await scripts.listTrash();
        const trashLookup = await scripts.getById(first.id, { includeTrash: true });
        expect(activeAfterRemove.map((item) => item.id)).not.toContain(first.id);
        expect(activeAfterRemove.map((item) => item.id)).toContain(second.id);
        expect(trashedAfterRemove.map((item) => item.id)).toEqual([first.id]);
        expect(scripts.get(first.token)).toBeUndefined();
        expect(await scripts.getById(first.id)).toBeUndefined();
        expect(trashLookup?.id).toBe(first.id);

        const restored = await scripts.restore(first.id);
        expect(restored?.deletedAt).toBeUndefined();
        expect(await scripts.listTrash()).toHaveLength(0);
        const activeAfterRestore = await scripts.list();
        expect(activeAfterRestore.map((item) => item.id)).toContain(first.id);
        expect(activeAfterRestore.map((item) => item.id)).toContain(second.id);

        await scripts.remove(first.id);
        await scripts.remove(second.id);
        expect(await scripts.listTrash()).toHaveLength(2);

        expect(await scripts.removePermanent(first.id)).toBe(true);
        const trashedAfterPerm = await scripts.listTrash();
        expect(trashedAfterPerm.map((item) => item.id)).toEqual([second.id]);

        expect(await scripts.emptyTrash()).toBe(1);
        expect(await scripts.listTrash()).toHaveLength(0);
    });

    test("purges trashed scripts older than 7 days", async () => {
        let current = [
            {
                id: "expired-1",
                token: "tok-1",
                code: source("// @name Expired"),
                metadata: { name: "Expired" },
                errors: [],
                enabled: true,
                deletedAt: Date.now() - TRASH_RETENTION_MS - 1000,
                options: {},
            },
            {
                id: "recent-2",
                token: "tok-2",
                code: source("// @name Recent"),
                metadata: { name: "Recent" },
                errors: [],
                enabled: true,
                deletedAt: Date.now() - 2 * 24 * 60 * 60 * 1000,
                options: {},
            },
        ];
        const removedKeys = [];
        const customStore = createScriptStore({
            async get() { return { scripts: current }; },
            async set(nextData) { current = nextData.scripts; },
            async remove(key) { removedKeys.push(key); },
        });

        await customStore.initialize();
        const trash = await customStore.listTrash();
        expect(trash.map((item) => item.id)).toEqual(["recent-2"]);
        expect(removedKeys).toEqual(["store:expired-1"]);
    });

    test("excludes disabledGmApis from registered script wrapper", async () => {
        const captured = new Map();
        const originalRegister = browser.userScripts.register;
        browser.userScripts.register = async (items) => {
            for (const item of items) captured.set(item.id, item);
            return originalRegister(items);
        };

        const record = await scripts.add(source([
            "// @name Grant Filter",
            "// @match https://example.com/*",
            "// @grant GM_getValue",
            "// @grant GM_xmlhttpRequest",
        ].join("\n")));

        await browser.storage.local.set({
            "zenmonkey:uiSettings": { disabledGmApis: ["GM_xmlhttpRequest"] },
        });
        await reconcileScripts();

        const entry = captured.get(`zenmonkey-${record.id}`);
        expect(entry).toBeDefined();
        expect(entry.js[0].code).toContain("({ GM_getValue, GM_info }) =>");

        browser.userScripts.register = originalRegister;
        await browser.storage.local.set({ "zenmonkey:uiSettings": { disabledGmApis: [] } });
    });

    test("respects @unwrap, @top-level-await, and window.* grants in registered wrapper", async () => {
        const captured = new Map();
        const originalRegister = browser.userScripts.register;
        browser.userScripts.register = async (items) => {
            for (const item of items) captured.set(item.id, item);
            return originalRegister(items);
        };

        const unwrapped = await scripts.add(source([
            "// @name Unwrapped Script",
            "// @match https://example.com/*",
            "// @grant none",
            "// @unwrap",
        ].join("\n")));

        const topLevelAwait = await scripts.add(source([
            "// @name Async Script",
            "// @match https://example.com/*",
            "// @grant window.close",
            "// @grant window.focus",
            "// @grant window.onurlchange",
            "// @top-level-await",
        ].join("\n")));

        await reconcileScripts();

        const unwrappedCode = captured.get(`zenmonkey-${unwrapped.id}`).js[0].code;
        expect(unwrappedCode).toContain("console.log('ok');");
        expect(unwrappedCode).not.toContain("(() => {");

        const asyncCode = captured.get(`zenmonkey-${topLevelAwait.id}`).js[0].code;
        expect(asyncCode).toContain("await (async ({ GM_info, window }) =>");
        expect(asyncCode).toContain("grants: [\"window.close\",\"window.focus\",\"window.onurlchange\"]");

        browser.userScripts.register = originalRegister;
    });

    test("applies global blacklist match patterns in reconcileScripts and classifyTabMatches", async () => {
        const captured = new Map();
        const originalRegister = browser.userScripts.register;
        browser.userScripts.register = async (items) => {
            for (const item of items) captured.set(item.id, item);
            return originalRegister(items);
        };

        const record = await scripts.add(source([
            "// @name Blacklist Test",
            "// @match https://*/*",
        ].join("\n")));

        await browser.storage.local.set({
            "zenmonkey:uiSettings": { blacklist: ["https://blocked.example/*"] },
        });
        await reconcileScripts();

        const entry = captured.get(`zenmonkey-${record.id}`);
        expect(entry.excludeMatches).toContain("https://blocked.example/*");

        const blockedTab = classifyTabMatches([record], "https://blocked.example/page", [], ["https://blocked.example/*"]);
        expect(blockedTab.pageScripts).toHaveLength(0);

        const allowedTab = classifyTabMatches([record], "https://allowed.example/page", [], ["https://blocked.example/*"]);
        expect(allowedTab.pageScripts).toHaveLength(1);

        browser.userScripts.register = originalRegister;
        await browser.storage.local.set({ "zenmonkey:uiSettings": { blacklist: [] } });
    });

    test("handles scripts ending with a single-line comment without trailing newline", async () => {
        const captured = new Map();
        const originalRegister = browser.userScripts.register;
        browser.userScripts.register = async (items) => {
            for (const item of items) captured.set(item.id, item);
            return originalRegister(items);
        };

        const record = await scripts.add([
            "// ==UserScript==",
            "// @name Trailing Comment",
            "// @match https://example.com/*",
            "// @grant GM_download",
            "// ==/UserScript==",
            "const x = 1;",
            "// trailing comment",
        ].join("\n"));

        await reconcileScripts();
        const [{ code }] = captured.get(`zenmonkey-${record.id}`).js;
        expect(code).toContain("// trailing comment\n})(");

        browser.userScripts.register = originalRegister;
    });
});
