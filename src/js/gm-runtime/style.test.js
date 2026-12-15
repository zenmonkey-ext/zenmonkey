import { describe, expect, mock, test } from "bun:test";

mock.module("./safe.js", () => ({
    safeBase64ToBytes(base64) {
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) bytes[index] = binary.codePointAt(index);
        return bytes;
    },
    safeBlob: Blob,
    safeComposedPath(event) {
        return event?.composedPath?.() ?? [];
    },
    safeCreateObjectURL() {
        return `blob:mock/${crypto.randomUUID()}`;
    },
    safeDecodeText(bytes, charset) {
        return new TextDecoder(charset || "utf8").decode(bytes);
    },
    safeDefineProp(target, key, value) {
        Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
        return target;
    },
    safeError: Error,
    safeGetRandomValues: (array) => crypto.getRandomValues(array),
    safeMap: Map,
    safeNullObject(source) {
        return Object.assign(Object.create(null), source);
    },
    safeObjectHasOwn: Object.hasOwn,
    safeUint8Array: Uint8Array,
}));

const { createStyle } = await import("./style.js");

describe("createStyle (GM_addStyle)", () => {
    test("uses addElement synchronously when options.origin is omitted", () => {
        const fakeNode = { nodeType: 1, tagName: "STYLE" };
        let sentPayload;

        const style = createStyle({
            win: {},
            messages: {
                sendSync(_source, payload, onReply) {
                    sentPayload = payload;
                    onReply({}, { composedPath: () => [fakeNode] });
                },
            },
        });

        const result = style.add("body { color: red; }");
        expect(result).toBe(fakeNode);
        expect(sentPayload).toEqual({
            type: "addElement",
            tag: "style",
            attributes: { textContent: "body { color: red; }" },
        });
    });

    test("uses insertCSS and returns an idempotent remove() handle when origin is USER or AUTHOR", async () => {
        const calls = [];
        const { promise: insertPromise, resolve: resolveInsert } = Promise.withResolvers();

        const style = createStyle({
            win: {},
            messages: {
                send(payload) {
                    calls.push(payload);
                    if (payload.type === "insertCSS") return insertPromise;
                    return Promise.resolve();
                },
            },
        });

        const handle = style.add("body { background: black; }", { origin: "USER" });
        expect(typeof handle.remove).toBe("function");
        expect(calls).toEqual([{ type: "insertCSS", css: "body { background: black; }", origin: "USER" }]);

        const removePromise = handle.remove();
        expect(handle.remove()).toBeUndefined();
        expect(calls).toHaveLength(1);

        resolveInsert();
        await removePromise;
        expect(calls).toEqual([
            { type: "insertCSS", css: "body { background: black; }", origin: "USER" },
            { type: "removeCSS", css: "body { background: black; }", origin: "USER" },
        ]);

        const authorHandle = style.add("p { color: blue; }", { origin: "AUTHOR" });
        expect(typeof authorHandle.remove).toBe("function");
        expect(calls[2]).toEqual({ type: "insertCSS", css: "p { color: blue; }", origin: "AUTHOR" });
    });

    test("throws when options.origin is invalid", () => {
        const style = createStyle({
            win: {},
            messages: { send: async () => {} },
        });

        expect(() => style.add("body {}", { origin: "INVALID" })).toThrow(/Invalid GM_addStyle origin/);
    });
});
