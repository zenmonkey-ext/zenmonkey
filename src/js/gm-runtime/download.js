import { shortid } from "./utils.js";
import { buildResponseObject } from "./response.js";
import {
    safeBlob,
    safeBase64ToBytes,
    safeBytesToBase64,
    safeCreateElement,
    safeCreateObjectURL,
    safeClickElement,
    safeFetch,
    safeReadBlobAsBytes,
    safeAppendChild,
    safeRemoveElement,
    safeRevokeObjectURL,
    safeSetAttribute,
    safeSetTimeout,
    safeURL,
} from "./safe.js";

const CALLBACKS = ["loadstart", "progress", "readystatechange", "load", "error", "abort", "timeout", "loadend"];

function hasCallbacks(details) {
    return CALLBACKS.some((name) => typeof details[`on${name}`] === "function");
}

function saveBlobWithAnchor(blob, name, win) {
    const url = safeCreateObjectURL(blob);
    const anchor = safeCreateElement(win.document, "a");
    safeSetAttribute(anchor, "href", url);
    safeSetAttribute(anchor, "download", name);
    safeSetAttribute(anchor, "style", "display:none");
    const parent = win.document.body ?? win.document.documentElement;
    if (parent) safeAppendChild(parent, anchor);
    safeClickElement(anchor);
    safeRemoveElement(anchor);
    safeSetTimeout(() => safeRevokeObjectURL(url), 1000);
}

export function createDownload({ messages, xhr, win, location, downloadMode = "browser" }) {
    const pending = new Map();

    messages.onNotify((type, data) => {
        if (type !== "downloadEvent") return;
        const state = pending.get(data.requestId);
        if (!state || state.finished) return;
        if (data.chunkBase64) state.chunks.push(safeBase64ToBytes(data.chunkBase64));
        if (data.readyState !== undefined) state.readyState = data.readyState;

        const { eventName } = data;
        const responseState = {
            ...state,
            responseType: "blob",
            mimeType: data.mimeType ?? state.mimeType ?? "",
            blob: new safeBlob(state.chunks, { type: data.mimeType ?? state.mimeType ?? "" }),
            url: state.url,
        };
        const response = buildResponseObject(responseState, data);

        try { state.details[`on${eventName}`]?.(response); } catch { /* userscript callback */ }
        if (eventName === "loadend") {
            state.finished = true;
            pending.delete(data.requestId);
        }
    });

    function download(urlOrOptions, nameArg) {
        const details = typeof urlOrOptions === "string"
            ? { url: urlOrOptions, name: nameArg }
            : { ...urlOrOptions };
        if (typeof details.url !== "string" || !details.url) throw new Error("GM_download requires a url");
        if (typeof details.name !== "string" || !details.name) throw new Error("GM_download requires a name");

        const url = new safeURL(details.url, location.href).href;
        const parsed = new safeURL(url);
        const local = parsed.protocol === "blob:" || parsed.protocol === "data:";
        const advanced = details.saveAs !== undefined || details.conflictAction !== undefined || details.name.includes("/") || details.name.includes("\\");
        const browserMode = downloadMode !== "native" && (!local || advanced);

        if (!browserMode) {
            if (!local) {
                return xhr.request({
                    ...details,
                    url,
                    responseType: "blob",
                    onload: (resp) => {
                        if (resp.status >= 200 && resp.status < 300) {
                            saveBlobWithAnchor(resp.response, details.name, win);
                            details.onload?.(resp);
                        } else {
                            details.onerror?.(resp);
                        }
                    },
                });
            }
            const control = { aborted: false };
            (async () => {
                try {
                    const response = await safeFetch(url);
                    const blob = await response.blob();
                    const info = { status: response.status, statusText: response.statusText, readyState: 4, finalUrl: url, responseHeaders: "", context: details.context };
                    if (!response.ok) {
                        details.onerror?.({ ...info, response: blob });
                        details.onloadend?.({ ...info, response: blob });
                    } else if (!control.aborted) {
                        saveBlobWithAnchor(blob, details.name, win);
                        details.onload?.({ ...info, response: blob });
                        details.onloadend?.({ ...info, response: blob });
                    }
                } catch (error) {
                    details.onerror?.({ status: 0, statusText: String(error), readyState: 4, context: details.context });
                    details.onloadend?.({ status: 0, statusText: String(error), readyState: 4, context: details.context });
                }
            })();
            return {
                abort() {
                    if (control.aborted) return;
                    control.aborted = true;
                    const response = { status: 0, readyState: 4, context: details.context };
                    details.onreadystatechange?.(response);
                    details.onabort?.(response);
                    details.onloadend?.(response);
                },
            };
        }

        const requestId = shortid();
        const responseCallbacks = hasCallbacks(details);
        const state = { requestId, url, name: details.name, details, chunks: [], finished: false };
        pending.set(requestId, state);
        const send = async (type, body = {}) => messages.send({
            type, requestId, url, name: details.name, instance: messages.instance,
            headers: details.headers, user: details.user, password: details.password,
            timeout: details.timeout, anonymous: details.anonymous, context: details.context,
            saveAs: details.saveAs, conflictAction: details.conflictAction,
            sendBodyToPage: responseCallbacks, ...body,
        });
        const start = local
            ? safeFetch(url).then(async (response) => {
                const blob = await response.blob();
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                state.localBlob = blob;
                const bytes = await safeReadBlobAsBytes(blob);
                return send("downloadBlobSave", { mimeType: blob.type, base64: safeBytesToBase64(bytes) });
            })
            : send("downloadStart");
        start.then((result) => {
            if (!result?.fallbackNative) return;
            pending.delete(requestId);
            if (local) {
                saveBlobWithAnchor(state.localBlob, details.name, win);
                details.onload?.({ status: 200, statusText: "OK", readyState: 4, response: state.localBlob, context: details.context });
                details.onloadend?.({ status: 200, statusText: "OK", readyState: 4, response: state.localBlob, context: details.context });
                return;
            }
            const control = xhr.request({ ...details, url, responseType: "blob", onload: (resp) => {
                if (resp.status >= 200 && resp.status < 300) {
                    saveBlobWithAnchor(resp.response, details.name, win);
                    details.onload?.(resp);
                } else details.onerror?.(resp);
            } });
            state.nativeControl = control;
        }).catch(() => {
            pending.delete(requestId);
            details.onerror?.({ status: 0, readyState: 4, context: details.context });
            details.onloadend?.({ status: 0, readyState: 4, context: details.context });
        });
        return {
            abort() {
                if (state.finished) return;
                if (state.nativeControl) state.nativeControl.abort();
                else send("downloadAbort").catch(() => {});
            },
        };
    }

    return { download };
}
