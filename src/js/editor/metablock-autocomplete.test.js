import { describe, expect, test } from "bun:test";
import { CompletionContext } from "@codemirror/autocomplete";
import { EditorState } from "@codemirror/state";
import { metablockCompletionSource } from "./metablock-autocomplete.js";

function completeAt(doc, marker = "|", explicit = false) {
    const pos = doc.indexOf(marker);
    const cleanDoc = doc.slice(0, pos) + doc.slice(pos + marker.length);
    const state = EditorState.create({ doc: cleanDoc });
    const context = new CompletionContext(state, pos, explicit);
    return metablockCompletionSource(context);
}

describe("metablockCompletionSource", () => {
    test("suggests UserScript header snippet outside a metablock", () => {
        const result = completeAt("// ==|");
        expect(result).toBeDefined();
        expect(result.options.map((item) => item.label)).toContain("// ==UserScript==");
    });

    test("suggests metadata @tags inside the metablock", () => {
        const result = completeAt([
            "// ==UserScript==",
            "// @gr|",
            "// ==/UserScript==",
        ].join("\n"));

        expect(result).toBeDefined();
        const labels = result.options.map((item) => item.label);
        expect(labels).toContain("@grant");
        expect(labels).toContain("@inject-into");
        expect(labels).toContain("@downloadURL");
    });

    test("suggests valid @run-at and @inject-into values", () => {
        const runAtResult = completeAt([
            "// ==UserScript==",
            "// @run-at doc|",
            "// ==/UserScript==",
        ].join("\n"));
        expect(runAtResult.options.map((item) => item.label)).toEqual([
            "document-start",
            "document-end",
            "document-idle",
        ]);

        const injectResult = completeAt([
            "// ==UserScript==",
            "// @inject-into |",
            "// ==/UserScript==",
        ].join("\n"));
        expect(injectResult.options.map((item) => item.label)).toEqual([
            "page",
            "auto",
            "content",
            "userscript",
        ]);
    });

    test("suggests supported GM_* grants and none for @grant", () => {
        const result = completeAt([
            "// ==UserScript==",
            "// @grant GM_|",
            "// ==/UserScript==",
        ].join("\n"));

        const labels = result.options.map((item) => item.label);
        expect(labels).toContain("none");
        expect(labels).toContain("GM_addStyle");
        expect(labels).toContain("GM_getResourceText");
        expect(labels).toContain("GM_getResourceURL");
    });

    test("does not trigger tag suggestions outside the metablock", () => {
        const result = completeAt([
            "// ==UserScript==",
            "// @name Test",
            "// ==/UserScript==",
            "// @grant |",
        ].join("\n"));

        expect(result).toBeUndefined();
    });
});
