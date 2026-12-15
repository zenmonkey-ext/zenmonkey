import { DEFAULT_SCRIPT_TEMPLATE } from "../script-template.js";
import { GM_API_SET } from "../gm-apis.js";
import { isValidMatchPattern } from "../matcher.js";

const GLOBAL_ENABLED_KEY = "zenmonkey:globalEnabled";
const LOGGING_ENABLED_KEY = "zenmonkey:loggingEnabled";
const UI_SETTINGS_KEY = "zenmonkey:uiSettings";
const VALID_THEMES = new Set(["system", "light", "dark"]);
const VALID_PALETTES = new Set(["moss", "terracotta", "amber", "slate", "teal"]);
const VALID_DOWNLOAD_MODES = new Set(["browser", "native"]);
const VALID_UPDATE_INTERVALS = new Set(["disabled", "daily"]);

export const DEFAULT_CODEMIRROR_SETTINGS = Object.freeze({
    tabSize: 4,
    indentUnit: "\t",
    lineWrapping: false,
    lineNumbers: true,
    highlightActiveLine: true,
    fontSize: 13,
    lineHeight: 1.6,
});

export const DEFAULT_UI_SETTINGS = Object.freeze({
    theme: "system",
    palette: "moss",
    codemirror: DEFAULT_CODEMIRROR_SETTINGS,
    customCss: Object.freeze({
        dashboard: "",
        popup: "",
    }),
    defaultTemplate: DEFAULT_SCRIPT_TEMPLATE,
    allowHttpOnlyCookies: false,
    downloadMode: "browser",
    updateCheckInterval: "disabled",
    updateOnlyEnabled: true,
    disabledGmApis: Object.freeze([]),
    blacklist: Object.freeze([]),
});

export async function isExtensionEnabled(storage = browser.storage.local) {
    const data = await storage.get(GLOBAL_ENABLED_KEY);
    return data[GLOBAL_ENABLED_KEY] ?? true;
}

export async function setExtensionEnabled(enabled, storage = browser.storage.local) {
    await storage.set({ [GLOBAL_ENABLED_KEY]: Boolean(enabled) });
    return Boolean(enabled);
}

export function observeExtensionEnabled(onChange) {
    browser.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local" || !Object.hasOwn(changes, GLOBAL_ENABLED_KEY)) return;
        const next = changes[GLOBAL_ENABLED_KEY].newValue ?? true;
        Promise.resolve(onChange(next)).catch((error) => console.error("[settings] observer failed", error));
    });
}

function assertInRange(value, min, max, label) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
        throw new Error(`${label} must be a number between ${min} and ${max}.`);
    }
}

export function validateCodeMirrorSettings(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        throw new TypeError("CodeMirror settings must be a JSON object.");
    }

    const next = { ...DEFAULT_CODEMIRROR_SETTINGS, ...raw };

    assertInRange(next.tabSize, 1, 8, "tabSize");
    if (!Number.isSafeInteger(next.tabSize)) {
        throw new TypeError("tabSize must be an integer.");
    }
    if (typeof next.indentUnit !== "string" || next.indentUnit.length === 0 || next.indentUnit.length > 8) {
        throw new TypeError("indentUnit must be a non-empty string (max 8 chars).");
    }
    for (const flag of ["lineWrapping", "lineNumbers", "highlightActiveLine"]) {
        if (typeof next[flag] !== "boolean") {
            throw new TypeError(`${flag} must be a boolean.`);
        }
    }
    assertInRange(next.fontSize, 10, 24, "fontSize");
    assertInRange(next.lineHeight, 1.1, 2.4, "lineHeight");

    return {
        tabSize: next.tabSize,
        indentUnit: next.indentUnit,
        lineWrapping: next.lineWrapping,
        lineNumbers: next.lineNumbers,
        highlightActiveLine: next.highlightActiveLine,
        fontSize: next.fontSize,
        lineHeight: next.lineHeight,
    };
}

function normalizeCodeMirror(raw) {
    if (!raw) return { ...DEFAULT_CODEMIRROR_SETTINGS };
    try {
        return validateCodeMirrorSettings(raw);
    } catch {
        return { ...DEFAULT_CODEMIRROR_SETTINGS };
    }
}

function normalizeBoolean(value, fallback) {
    return typeof value === "boolean" ? value : fallback;
}

function normalizeDisabledGmApis(raw) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const list = [];
    for (const item of raw) {
        if (typeof item !== "string" || !GM_API_SET.has(item) || seen.has(item)) continue;
        seen.add(item);
        list.push(item);
    }
    return list;
}

function normalizeBlacklist(raw) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const list = [];
    for (const item of raw) {
        if (typeof item !== "string") continue;
        const trimmed = item.trim();
        if (!trimmed || !isValidMatchPattern(trimmed) || seen.has(trimmed)) continue;
        seen.add(trimmed);
        list.push(trimmed);
    }
    return list;
}

export function parseBlacklistInput(text) {
    const lines = String(text ?? "").split(/\r?\n/);
    const seen = new Set();
    const patterns = [];
    const invalidLines = [];

    for (const [index, rawLine] of lines.entries()) {
        const trimmed = rawLine.trim();
        if (!trimmed) continue;
        if (!isValidMatchPattern(trimmed)) {
            invalidLines.push({ line: index + 1, value: trimmed });
            continue;
        }
        if (!seen.has(trimmed)) {
            seen.add(trimmed);
            patterns.push(trimmed);
        }
    }

    return { patterns, invalidLines };
}

export function normalizeUiSettings(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const theme = VALID_THEMES.has(source.theme) ? source.theme : DEFAULT_UI_SETTINGS.theme;
    const palette = VALID_PALETTES.has(source.palette) ? source.palette : DEFAULT_UI_SETTINGS.palette;
    const css = source.customCss && typeof source.customCss === "object" ? source.customCss : {};
    const defaultTemplate = typeof source.defaultTemplate === "string" && source.defaultTemplate.trim().length > 0
        ? source.defaultTemplate
        : DEFAULT_SCRIPT_TEMPLATE;

    return {
        theme,
        palette,
        codemirror: normalizeCodeMirror(source.codemirror),
        customCss: {
            dashboard: typeof css.dashboard === "string" ? css.dashboard : "",
            popup: typeof css.popup === "string" ? css.popup : "",
        },
        defaultTemplate,
        allowHttpOnlyCookies: normalizeBoolean(source.allowHttpOnlyCookies, DEFAULT_UI_SETTINGS.allowHttpOnlyCookies),
        downloadMode: VALID_DOWNLOAD_MODES.has(source.downloadMode) ? source.downloadMode : DEFAULT_UI_SETTINGS.downloadMode,
        updateCheckInterval: VALID_UPDATE_INTERVALS.has(source.updateCheckInterval) ? source.updateCheckInterval : DEFAULT_UI_SETTINGS.updateCheckInterval,
        updateOnlyEnabled: normalizeBoolean(source.updateOnlyEnabled, DEFAULT_UI_SETTINGS.updateOnlyEnabled),
        disabledGmApis: normalizeDisabledGmApis(source.disabledGmApis),
        blacklist: normalizeBlacklist(source.blacklist),
    };
}

export async function getUiSettings(storage = browser.storage.local) {
    const data = await storage.get(UI_SETTINGS_KEY);
    return normalizeUiSettings(data[UI_SETTINGS_KEY]);
}

export async function saveUiSettings(patch, storage = browser.storage.local) {
    const current = await getUiSettings(storage);
    const next = normalizeUiSettings({
        ...current,
        ...patch,
        codemirror: patch?.codemirror ? validateCodeMirrorSettings(patch.codemirror) : current.codemirror,
        customCss: {
            ...current.customCss,
            ...patch?.customCss,
        },
    });
    await storage.set({ [UI_SETTINGS_KEY]: next });
    return next;
}

export async function resetCodeMirrorSettings(storage = browser.storage.local) {
    return saveUiSettings({ codemirror: { ...DEFAULT_CODEMIRROR_SETTINGS } }, storage);
}

export async function resetDefaultTemplate(storage = browser.storage.local) {
    return saveUiSettings({ defaultTemplate: DEFAULT_SCRIPT_TEMPLATE }, storage);
}

export function observeUiSettings(onChange) {
    browser.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local" || !Object.hasOwn(changes, UI_SETTINGS_KEY)) return;
        const next = normalizeUiSettings(changes[UI_SETTINGS_KEY].newValue);
        Promise.resolve(onChange(next)).catch((error) => console.error("[settings] ui observer failed", error));
    });
}

export async function isLoggingEnabled(storage = browser.storage.local) {
    const data = await storage.get(LOGGING_ENABLED_KEY);
    return data[LOGGING_ENABLED_KEY] === true;
}

export async function setLoggingEnabled(enabled, storage = browser.storage.local) {
    const next = Boolean(enabled);
    await storage.set({ [LOGGING_ENABLED_KEY]: next });
    return next;
}

export function observeLoggingEnabled(onChange) {
    browser.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local" || !Object.hasOwn(changes, LOGGING_ENABLED_KEY)) return;
        const next = changes[LOGGING_ENABLED_KEY].newValue === true;
        Promise.resolve(onChange(next)).catch((error) => console.error("[settings] logging observer failed", error));
    });
}
