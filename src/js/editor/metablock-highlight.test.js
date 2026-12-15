import { describe, expect, test } from "bun:test";
import { Text } from "@codemirror/state";
import { collectMetablockDiagnostics, collectMetablockItems } from "./metablock-highlight.js";

describe("metablockHighlight", () => {
    test("highlights delimiters, localized keys, URLs, grants, resources, and invalid directives", () => {
        const doc = Text.of([
            "// ==UserScript==",
            "// @name:pt-BR   Meu Script",
            "// @version      1.2.3",
            "// @match        https://example.com/*",
            "// @grant        GM_xmlhttpRequest",
            "// @inject-into  userscript",
            "// @resource     css https://example.com/app.css",
            "// @run-at       invalid-timing",
            "// @customTag    abc",
            "// regular comment",
            "// @bad!",
            "// ==/UserScript==",
            "console.log(1);",
        ]);

        const marks = collectMetablockItems(doc).map(({ from, to, deco }) => ({
            text: doc.sliceString(from, to),
            className: deco.spec.class,
        }));

        expect(marks).toContainEqual({ text: "==UserScript==", className: "cm-meta-delimiter" });
        expect(marks).toContainEqual({ text: "==/UserScript==", className: "cm-meta-delimiter" });
        expect(marks).toContainEqual({ text: "@name", className: "cm-meta-key" });
        expect(marks).toContainEqual({ text: ":pt-BR", className: "cm-meta-locale" });
        expect(marks).toContainEqual({ text: "Meu Script", className: "cm-meta-value" });
        expect(marks).toContainEqual({ text: "1.2.3", className: "cm-meta-number" });
        expect(marks).toContainEqual({ text: "https://example.com/*", className: "cm-meta-url" });
        expect(marks).toContainEqual({ text: "GM_xmlhttpRequest", className: "cm-meta-grant" });
        expect(marks).toContainEqual({ text: "userscript", className: "cm-meta-enum" });
        expect(marks).toContainEqual({ text: "css", className: "cm-meta-value-strong" });
        expect(marks).toContainEqual({ text: "https://example.com/app.css", className: "cm-meta-url" });
        expect(marks).toContainEqual({ text: "invalid-timing", className: "cm-meta-invalid" });
        expect(marks).toContainEqual({ text: "@customTag", className: "cm-meta-key-unknown" });
        expect(marks).toContainEqual({ text: "@bad!", className: "cm-meta-invalid" });
        expect(marks.some((item) => item.text.includes("regular comment") && item.className !== "cm-meta-line")).toBe(false);
    });

    test("returns empty list when no metablock is present", () => {
        const doc = Text.of(["const a = 1;"]);
        expect(collectMetablockItems(doc)).toEqual([]);
        expect(collectMetablockDiagnostics(doc)).toEqual([]);
    });

    test("reports lint diagnostics for malformed directives, unknown tags, invalid values, and unclosed blocks", () => {
        const doc = Text.of([
            "// ==UserScript==",
            "// @name",
            "// @run-at       invalid-timing",
            "// @inject-into  invalid-world",
            "// @resource     only-name",
            "// @customTag    abc",
            "// @bad!",
        ]);

        const diagnostics = collectMetablockDiagnostics(doc).map(({ from, to, severity, message }) => ({
            text: doc.sliceString(from, to),
            severity,
            message,
        }));

        expect(diagnostics).toContainEqual({
            text: "==UserScript==",
            severity: "error",
            message: "Unclosed metadata block: missing // ==/UserScript==.",
        });
        expect(diagnostics).toContainEqual({
            text: "@name",
            severity: "warning",
            message: "Missing value for @name.",
        });
        expect(diagnostics).toContainEqual({
            text: "invalid-timing",
            severity: "error",
            message: "Invalid @run-at \"invalid-timing\". Expected: document-start, document-end, or document-idle.",
        });
        expect(diagnostics).toContainEqual({
            text: "invalid-world",
            severity: "error",
            message: "Invalid @inject-into \"invalid-world\". Expected: page, auto, content, or userscript.",
        });
        expect(diagnostics).toContainEqual({
            text: "only-name",
            severity: "error",
            message: "Invalid @resource directive. Expected: @resource <name> <url>.",
        });
        expect(diagnostics).toContainEqual({
            text: "@customTag",
            severity: "warning",
            message: "Unknown metadata directive \"@customtag\".",
        });
        expect(diagnostics).toContainEqual({
            text: "@bad!",
            severity: "error",
            message: "Malformed metadata directive. Expected: // @key value.",
        });
    });
});
