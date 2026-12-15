import { describe, expect, test } from "bun:test";
import { CompletionContext } from "@codemirror/autocomplete";
import { javascript } from "@codemirror/lang-javascript";
import { EditorState } from "@codemirror/state";
import { gmCompletionSource } from "./gm-autocomplete.js";

function completeJS(doc, marker = "|", explicit = false) {
    const pos = doc.indexOf(marker);
    const cleanDoc = doc.slice(0, pos) + doc.slice(pos + marker.length);
    const state = EditorState.create({
        doc: cleanDoc,
        extensions: [javascript()],
    });
    const context = new CompletionContext(state, pos, explicit);
    return gmCompletionSource(context);
}

describe("gmCompletionSource", () => {
    test("suggests typed GM_* APIs at identifier positions", () => {
        const result = completeJS("GM_|");
        expect(result).toBeDefined();

        const addStyle = result.options.find((item) => item.label === "GM_addStyle");
        expect(addStyle).toBeDefined();
        expect(addStyle.detail).toContain("origin");
        expect(addStyle.info).toContain("insertCSS");

        const labels = result.options.map((item) => item.label);
        expect(labels).toContain("GM_getResourceText");
        expect(labels).toContain("GM_getResourceURL");
        expect(labels).toContain("GM_xmlhttpRequest");
    });

    test("suggests nested properties on GM_info, GM_info.script, and GM_cookie", () => {
        const infoResult = completeJS("GM_info.|");
        expect(infoResult.options.map((item) => item.label)).toContain("injectInto");
        expect(infoResult.options.map((item) => item.label)).toContain("script");

        const scriptResult = completeJS("GM_info.script.|");
        expect(scriptResult.options.map((item) => item.label)).toContain("matches");
        expect(scriptResult.options.map((item) => item.label)).toContain("resources");

        const cookieResult = completeJS("GM_cookie.|");
        expect(cookieResult.options.map((item) => item.label)).toEqual(["list", "set", "delete"]);
    });

    test("does not suggest GM_* APIs inside comments or strings", () => {
        expect(completeJS("// GM_|")).toBeUndefined();
        expect(completeJS("const s = \"GM_|\";")).toBeUndefined();
    });
});
