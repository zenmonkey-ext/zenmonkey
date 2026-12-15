import { describe, expect, test } from "bun:test";
import {
    fetchFaviconDataUrl,
    formatTemplateDate,
    renderScriptTemplate,
} from "./script-template.js";

describe("script template", () => {
    test("formats dates with default and custom patterns", () => {
        const sample = new Date(2026, 11, 9, 8, 5, 3);
        expect(formatTemplateDate(sample)).toBe("2026-12-09");
        expect(formatTemplateDate(sample, "YYYY-MM-DD")).toBe("2026-12-09");
        expect(formatTemplateDate(sample, "DD/MM/YY HH:mm:ss")).toBe("09/12/26 08:05:03");
    });

    test("renders {{name}}, {{url}}, {{date}}, and {{date:format}} placeholders", () => {
        const sample = new Date(2026, 3, 5, 14, 7, 9);
        const template = [
            "// @name {{name}}",
            "// @match {{url}}",
            "// @version {{date:YYYY.MM.DD}}",
            "// @description Created on {{date}}",
            "// @note {{unknown}}",
        ].join("\n");

        const rendered = renderScriptTemplate(template, {
            name: "My Custom Script",
            url: "https://example.com/*",
            date: sample,
        });

        expect(rendered).toBe([
            "// @name My Custom Script",
            "// @match https://example.com/*",
            "// @version 2026.04.05",
            "// @description Created on 2026-04-05",
            "// @note {{unknown}}",
        ].join("\n"));
    });

    test("falls back to DEFAULT_SCRIPT_TEMPLATE and renders its placeholders when template is empty", () => {
        const sample = new Date(2026, 11, 9);
        const rendered = renderScriptTemplate("", {
            name: "example.com",
            url: "https://example.com/*",
            favicon: "data:image/png;base64,AAAA",
            date: sample,
        });

        expect(rendered).toContain("// @name         example.com - 2026-12-09");
        expect(rendered).toContain("// @version      1.0.0");
        expect(rendered).toContain("// @icon         data:image/png;base64,AAAA");
        expect(rendered).toContain("// @match        https://example.com/*");
    });

    test("renders {{host}}, {{origin}}, {{title}}, and {{favicon}} with safe empty fallbacks", () => {
        const template = "{{host}}|{{origin}}|{{title}}|{{favicon}}";
        expect(renderScriptTemplate(template, {
            url: "https://sub.example.com:8443/path?a=1",
            title: "Example App",
            favicon: "data:image/png;base64,AAAA",
        })).toBe("sub.example.com|https://sub.example.com:8443|Example App|data:image/png;base64,AAAA");

        expect(renderScriptTemplate(template, {
            url: "https://*/*",
        })).toBe("|||");
    });

    test("fetchFaviconDataUrl converts favIconUrl to base64 and returns empty string when unavailable", async () => {
        expect(await fetchFaviconDataUrl("")).toBe("");
        expect(await fetchFaviconDataUrl()).toBe("");
        expect(await fetchFaviconDataUrl("data:image/png;base64,QUJD")).toBe("data:image/png;base64,QUJD");

        const bytes = new Uint8Array([1, 2, 3, 4]);
        const okFetch = async () => ({
            ok: true,
            headers: new Headers({ "content-type": "image/x-icon; charset=utf-8" }),
            arrayBuffer: async () => bytes.buffer,
        });
        expect(await fetchFaviconDataUrl("https://example.com/favicon.ico", { fetchImpl: okFetch }))
            .toBe("data:image/x-icon;base64,AQIDBA==");

        const failFetch = async () => {
            throw new Error("network");
        };
        expect(await fetchFaviconDataUrl("https://example.com/favicon.ico", { fetchImpl: failFetch }))
            .toBe("");
    });
});
