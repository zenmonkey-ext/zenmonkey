import { getUiSettings, observeUiSettings } from "./states/settings.js";

const CUSTOM_CSS_ID = "zenmonkey-custom-css";
const UI_BOOT_STORAGE_KEY = "zenmonkey:uiBoot";

export function applyTheme(theme, doc = document) {
    const root = doc.documentElement;
    if (!root) return;

    if (theme === "light" || theme === "dark") {
        root.dataset.theme = theme;
        root.style.colorScheme = theme;
        return;
    }

    delete root.dataset.theme;
    root.style.colorScheme = "light dark";
}

export function applyPalette(palette, doc = document) {
    const root = doc.documentElement;
    if (!root) return;

    if (!palette || palette === "moss") {
        delete root.dataset.palette;
        return;
    }

    root.dataset.palette = palette;
}

export function applyCustomCss(css, doc = document) {
    const head = doc.head ?? doc.documentElement;
    if (!head) return;

    let style = doc.querySelector(`#${CUSTOM_CSS_ID}`);
    const text = typeof css === "string" ? css : "";

    if (!text.trim()) {
        style?.remove();
        return;
    }

    if (!style) {
        style = doc.createElement("style");
        style.id = CUSTOM_CSS_ID;
        head.append(style);
    }

    if (style.textContent !== text) {
        style.textContent = text;
    }
}

export function applyUiPreferences(settings, { page = "dashboard", doc = document } = {}) {
    applyTheme(settings.theme, doc);
    applyPalette(settings.palette, doc);
    applyCustomCss(settings.customCss?.[page] ?? "", doc);
    try {
        localStorage.setItem(
            UI_BOOT_STORAGE_KEY,
            JSON.stringify({ theme: settings.theme, palette: settings.palette }),
        );
    } catch {
        // Ignore storage errors in restricted contexts.
    }
}

function finishUiBoot(doc = document) {
    const root = doc.documentElement;
    if (!root || !Object.hasOwn(root.dataset, "uiBooting")) return;

    const clear = () => {
        delete root.dataset.uiBooting;
    };

    if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => requestAnimationFrame(clear));
        return;
    }

    clear();
}

export async function initUiPreferences({ page = "dashboard", onUpdate } = {}) {
    const initial = await getUiSettings();
    applyUiPreferences(initial, { page });
    finishUiBoot();
    onUpdate?.(initial);

    observeUiSettings((next) => {
        applyUiPreferences(next, { page });
        onUpdate?.(next);
    });

    return initial;
}
