import {
    safeBase64ToBytes,
    safeBlob,
    safeCreateObjectURL,
    safeDecodeText,
    safeMap,
    safeNullObject,
    safeObjectHasOwn,
} from "./safe.js";

export async function createResources({ messages, resources = [] }) {
    const entries = resources.length > 0
        ? safeNullObject(await messages.send({ type: "getResources" }))
        : safeNullObject();

    const bytesCache = new safeMap();
    const textCache = new safeMap();
    const blobUrlCache = new safeMap();

    function getBytes(name, entry) {
        if (bytesCache.has(name)) return bytesCache.get(name);
        const bytes = safeBase64ToBytes(entry.base64);
        bytesCache.set(name, bytes);
        return bytes;
    }

    return {
        getText(name) {
            if (!safeObjectHasOwn(entries, name)) return;
            if (textCache.has(name)) return textCache.get(name);

            const entry = entries[name];
            const text = safeDecodeText(getBytes(name, entry), entry.charset);
            textCache.set(name, text);
            return text;
        },

        getURL(name, isBlobUrl = true) {
            if (!safeObjectHasOwn(entries, name)) return;

            const entry = entries[name];
            const mimeType = entry.mimeType || "application/octet-stream";

            if (!isBlobUrl) return `data:${mimeType};base64,${entry.base64}`;
            if (blobUrlCache.has(name)) return blobUrlCache.get(name);

            const blob = new safeBlob([getBytes(name, entry)], { type: mimeType });
            const url = safeCreateObjectURL(blob);
            blobUrlCache.set(name, url);
            return url;
        },
    };
}
