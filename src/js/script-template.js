export const PENDING_TEMPLATE_CONTEXT_KEY = "zenmonkey:pendingTemplateContext";

export const DEFAULT_SCRIPT_TEMPLATE = [
    "// ==UserScript==",
    "// @name         {{name}} - {{date:YYYY-MM-DD}}",
    "// @namespace    https://zenmonkey.dev",
    "// @version      1.0.0",
    "// @author       You",
    "// @description  Describe what this script does.",
    "// @icon         {{favicon}}",
    "//",
    "// @match        {{url}}",
    "// @grant        none",
    "// ==/UserScript==",
    "",
    "console.log(\"Hello World!\");",
    "",
].join("\n");

const pad2 = (value) => String(value).padStart(2, "0");

export function formatTemplateDate(dateInput = new Date(), format = "YYYY-MM-DD") {
    const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(date.getTime())) return "";

    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const hours = date.getHours();
    const minutes = date.getMinutes();
    const seconds = date.getSeconds();

    const tokens = {
        YYYY: String(year),
        YY: String(year).slice(-2),
        MM: pad2(month),
        M: String(month),
        DD: pad2(day),
        D: String(day),
        HH: pad2(hours),
        H: String(hours),
        mm: pad2(minutes),
        m: String(minutes),
        ss: pad2(seconds),
        s: String(seconds),
    };

    const pattern = format || "YYYY-MM-DD";
    return pattern.replaceAll(/YYYY|YY|MM|M|DD|D|HH|H|mm|m|ss|s/g, (token) => tokens[token] ?? token);
}

function deriveUrlParts(url) {
    if (typeof url !== "string" || url.length === 0) {
        return { host: "", origin: "" };
    }
    try {
        const parsed = new URL(url);
        if (!parsed.hostname || parsed.hostname.includes("*")) return { host: "", origin: "" };
        return {
            host: parsed.hostname,
            origin: parsed.origin === "null" ? "" : parsed.origin,
        };
    } catch {
        return { host: "", origin: "" };
    }
}

function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 32_768;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        binary += String.fromCodePoint(...bytes.subarray(offset, offset + chunkSize));
    }
    return btoa(binary);
}

export async function fetchFaviconDataUrl(favIconUrl, { fetchImpl = fetch, timeoutMs = 1500 } = {}) {
    if (typeof favIconUrl !== "string") return "";
    const trimmed = favIconUrl.trim();
    if (trimmed.length === 0) return "";
    if (/^data:[^,]*;base64,/i.test(trimmed)) return trimmed;

    const controller = typeof AbortController === "function" ? new AbortController() : undefined;
    const timer = controller && timeoutMs > 0
        ? setTimeout(() => controller.abort(), timeoutMs)
        : undefined;

    try {
        const response = await fetchImpl(trimmed, controller ? { signal: controller.signal } : undefined);
        if (!response.ok) return "";
        const contentTypeHeader = response.headers ? response.headers.get("content-type") ?? "" : "";
        const mimeType = contentTypeHeader.split(";", 1)[0].trim() || "image/png";
        const buffer = await response.arrayBuffer();
        if (buffer.byteLength === 0) return "";
        return `data:${mimeType};base64,${arrayBufferToBase64(buffer)}`;
    } catch {
        return "";
    } finally {
        if (timer !== undefined) clearTimeout(timer);
    }
}

export function renderScriptTemplate(template, context = {}) {
    const source = typeof template === "string" && template.length > 0 ? template : DEFAULT_SCRIPT_TEMPLATE;
    const name = context.name ?? "New Script";
    const url = context.url ?? "https://*/*";
    const derived = deriveUrlParts(url);
    const host = context.host ?? derived.host;
    const origin = context.origin ?? derived.origin;
    const title = context.title ?? "";
    const favicon = context.favicon ?? "";
    const date = context.date instanceof Date ? context.date : new Date(context.date ?? Date.now());

    const replacements = {
        name: String(name),
        url: String(url),
        host: String(host),
        origin: String(origin),
        title: String(title),
        favicon: String(favicon),
    };

    return source.replaceAll(/\{\{\s*(name|url|host|origin|title|favicon|date(?::([^}]+))?)\s*\}\}/g, (match, key, dateFormat) => {
        if (Object.hasOwn(replacements, key)) return replacements[key];
        if (key === "date" || key.startsWith("date:")) {
            return formatTemplateDate(date, dateFormat ? dateFormat.trim() : "YYYY-MM-DD");
        }
        return match;
    });
}
