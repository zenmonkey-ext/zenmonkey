import { describe, expect, test } from "bun:test";
import {
    DEFAULT_CODEMIRROR_SETTINGS,
    DEFAULT_UI_SETTINGS,
    getUiSettings,
    resetCodeMirrorSettings,
    resetDefaultTemplate,
    saveUiSettings,
    parseBlacklistInput,
    validateCodeMirrorSettings,
} from "./settings.js";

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

describe("ui settings state", () => {
    test("returns default UI settings when storage is empty", async () => {
        const storage = createMemoryStorage();
        const settings = await getUiSettings(storage);
        expect(settings).toEqual(DEFAULT_UI_SETTINGS);
    });

    test("persists theme, palette, codemirror config, and customCss and resets only codemirror", async () => {
        const storage = createMemoryStorage();
        const saved = await saveUiSettings({
            theme: "dark",
            palette: "terracotta",
            codemirror: { tabSize: 2, indentUnit: "  ", lineWrapping: true },
            customCss: { dashboard: "body { color: red; }", popup: ".popup { width: 400px; }" },
        }, storage);

        expect(saved.theme).toBe("dark");
        expect(saved.palette).toBe("terracotta");
        expect(saved.codemirror.tabSize).toBe(2);
        expect(saved.codemirror.indentUnit).toBe("  ");
        expect(saved.codemirror.lineWrapping).toBe(true);
        expect(saved.customCss).toEqual({
            dashboard: "body { color: red; }",
            popup: ".popup { width: 400px; }",
        });

        const afterReset = await resetCodeMirrorSettings(storage);
        expect(afterReset.codemirror).toEqual(DEFAULT_CODEMIRROR_SETTINGS);
        expect(afterReset.theme).toBe("dark");
        expect(afterReset.palette).toBe("terracotta");
        expect(afterReset.customCss.dashboard).toBe("body { color: red; }");
    });

    test("falls back to moss when palette is invalid", async () => {
        const storage = createMemoryStorage();
        const saved = await saveUiSettings({ palette: "neon-pink" }, storage);
        expect(saved.palette).toBe("moss");
    });

    test("validates CodeMirror settings bounds and types", () => {
        expect(() => validateCodeMirrorSettings([])).toThrow(/JSON object/);
        expect(() => validateCodeMirrorSettings({ tabSize: 12 })).toThrow(/tabSize/);
        expect(() => validateCodeMirrorSettings({ tabSize: 2.5 })).toThrow(/integer/);
        expect(() => validateCodeMirrorSettings({ indentUnit: "" })).toThrow(/indentUnit/);
        expect(() => validateCodeMirrorSettings({ lineWrapping: "yes" })).toThrow(/lineWrapping/);
        expect(() => validateCodeMirrorSettings({ fontSize: 6 })).toThrow(/fontSize/);
        expect(() => validateCodeMirrorSettings({ lineHeight: 4 })).toThrow(/lineHeight/);
    });

    test("persists and normalizes template, httpOnly cookie, downloadMode, and update settings", async () => {
        const storage = createMemoryStorage();
        const saved = await saveUiSettings({
            defaultTemplate: "// ==UserScript==\n// @name {{name}}\n// ==/UserScript==\n",
            allowHttpOnlyCookies: true,
            downloadMode: "native",
            updateCheckInterval: "daily",
            updateOnlyEnabled: false,
        }, storage);

        expect(saved.allowHttpOnlyCookies).toBe(true);
        expect(saved.downloadMode).toBe("native");
        expect(saved.updateCheckInterval).toBe("daily");
        expect(saved.updateOnlyEnabled).toBe(false);
        expect(saved.defaultTemplate).toContain("{{name}}");

        const invalid = await saveUiSettings({
            downloadMode: "invalid-mode",
            updateCheckInterval: "hourly",
        }, storage);
        expect(invalid.downloadMode).toBe("browser");
        expect(invalid.updateCheckInterval).toBe("disabled");

        const reset = await resetDefaultTemplate(storage);
        expect(reset.defaultTemplate).toBe(DEFAULT_UI_SETTINGS.defaultTemplate);
    });

    test("normalizes and persists disabledGmApis list", async () => {
        const storage = createMemoryStorage();
        const saved = await saveUiSettings({
            disabledGmApis: ["GM_setValue", "GM_setValue", "GM_notReal", 123, "GM.xmlHttpRequest"],
        }, storage);

        expect(saved.disabledGmApis).toEqual(["GM_setValue", "GM.xmlHttpRequest"]);
    });

    test("normalizes, validates, and persists blacklist match patterns", async () => {
        const storage = createMemoryStorage();
        const parsed = parseBlacklistInput("  *://*.example.com/* \n\nnot-a-pattern\nhttps://bank.example/login*\n*://*.example.com/*");
        expect(parsed.patterns).toEqual(["*://*.example.com/*", "https://bank.example/login*"]);
        expect(parsed.invalidLines).toEqual([{ line: 3, value: "not-a-pattern" }]);

        const saved = await saveUiSettings({
            blacklist: [" *://*.example.com/* ", "bad-url", "<all_urls>", "*://*.example.com/*"],
        }, storage);
        expect(saved.blacklist).toEqual(["*://*.example.com/*", "<all_urls>"]);
    });
});
