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

const { createResources } = await import("./resources.js");

describe("createResources", () => {
    test("skips IPC when script has no declared resources", async () => {
        let called = false;
        const resources = await createResources({
            messages: {
                send() {
                    called = true;
                    return Promise.resolve({});
                },
            },
            resources: [],
        });

        expect(called).toBe(false);
        expect(resources.getText("missing")).toBeUndefined();
        expect(resources.getURL("missing")).toBeUndefined();
    });

    test("returns decoded text, cached blob URLs, and data URLs", async () => {
        const cssText = "body { color: #fff; }";
        const resources = await createResources({
            messages: {
                async send(payload) {
                    expect(payload).toEqual({ type: "getResources" });
                    return {
                        styles: {
                            base64: btoa(cssText),
                            mimeType: "text/css",
                            charset: "utf8",
                        },
                    };
                },
            },
            resources: [{ name: "styles", url: "https://example.com/styles.css" }],
        });

        expect(resources.getText("styles")).toBe(cssText);
        expect(resources.getText("unknown")).toBeUndefined();

        const dataUrl = resources.getURL("styles", false);
        expect(dataUrl).toBe(`data:text/css;base64,${btoa(cssText)}`);

        const blobUrl1 = resources.getURL("styles");
        const blobUrl2 = resources.getURL("styles", true);
        expect(blobUrl1).toStartWith("blob:");
        expect(blobUrl2).toBe(blobUrl1);
    });
});
