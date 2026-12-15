import { shortid } from "./utils.js";
import { buildResponseObject, serializeHeaders } from "./response.js";
import {
    safeArrayBufferIsView,
    safeBase64ToBytes,
    safeBlob,
    safeBytesToBase64,
    safeCharCodeAt,
    safeDefineProp,
    safeError,
    safeFile,
    safeFormData,
    safeGetBlobType,
    safeGetFileName,
    safeGetFormDataEntries,
    safeIsArrayBuffer,
    safeMap,
    safeNull,
    safeNullObject,
    safeReadableStream,
    safeReadBlobAsBytes,
    safeReadStreamAsBytes,
    safeUint8Array,
    safeURL,
    safeURLSearchParams,
    safeUrlSearchParamsToString,
    safeViewToUint8Array,
} from "./safe.js";

const UPLOAD_EVENTS = ["loadstart", "progress", "load", "loadend", "error", "abort", "timeout"];

function makeSerialized(kind, key, value) {
    const obj = safeNullObject();
    safeDefineProp(obj, "kind", kind);
    safeDefineProp(obj, key, value);
    return obj;
}

function serializeStringData(data, binary) {
    if (!binary) return makeSerialized("text", "value", data);

    const bytes = new safeUint8Array(data.length);
    for (let i = 0; i < data.length; i++) {
        bytes[i] = safeCharCodeAt(data, i) & 0xFF;
    }

    return makeSerialized("bytes", "base64", safeBytesToBase64(bytes));
}

async function serializeFormData(formData) {
    const entries = [];

    for (const [name, value] of safeGetFormDataEntries(formData)) {
        const item = safeNullObject();
        safeDefineProp(item, "name", name);

        if (value instanceof safeBlob) {
            const bytes = await safeReadBlobAsBytes(value);
            safeDefineProp(item, "isBlob", true);
            safeDefineProp(item, "base64", safeBytesToBase64(bytes));
            safeDefineProp(item, "type", safeGetBlobType(value));
            if (value instanceof safeFile) {
                safeDefineProp(item, "filename", safeGetFileName(value));
            }
        } else {
            safeDefineProp(item, "isBlob", false);
            safeDefineProp(item, "value", String(value));
        }

        entries.push(item);
    }

    return makeSerialized("formData", "entries", entries);
}

async function serializeData(data, binary) {
    if (data === undefined || data === safeNull) return;
    if (typeof data === "string") return serializeStringData(data, binary);
    if (data instanceof safeURLSearchParams) return makeSerialized("searchParams", "value", safeUrlSearchParamsToString(data));
    if (safeIsArrayBuffer(data)) return makeSerialized("bytes", "base64", safeBytesToBase64(new safeUint8Array(data)));
    if (safeArrayBufferIsView(data)) return makeSerialized("bytes", "base64", safeBytesToBase64(safeViewToUint8Array(data)));

    if (data instanceof safeBlob) {
        const bytes = await safeReadBlobAsBytes(data);
        const obj = makeSerialized("blob", "base64", safeBytesToBase64(bytes));
        safeDefineProp(obj, "mimeType", safeGetBlobType(data));
        return obj;
    }

    if (data instanceof safeFormData) return serializeFormData(data);

    if (safeReadableStream && data instanceof safeReadableStream) {
        const bytes = await safeReadStreamAsBytes(data);
        return makeSerialized("bytes", "base64", safeBytesToBase64(bytes));
    }

    return makeSerialized("text", "value", String(data));
}

function hasAnyUploadListener(upload) {
    if (!upload || typeof upload !== "object") return false;
    return UPLOAD_EVENTS.some((name) => typeof upload[`on${name}`] === "function");
}

export function createXHR({ messages, location }) {
    const pending = new safeMap();

    messages.onNotify((type, data) => {
        if (type !== "xhrEvent") return;

        const state = pending.get(data.requestId);
        if (!state || state.finished) return;

        if (data.readyState !== undefined) state.readyState = data.readyState;
        if (data.mimeType !== undefined && !state.overrideMimeType) state.mimeType = data.mimeType;
        if (data.textChunk) state.text += data.textChunk;
        if (data.chunkBase64) state.chunks.push(safeBase64ToBytes(data.chunkBase64));

        const { eventName } = data;

        if (eventName.startsWith("upload:")) {
            const uploadKey = `on${eventName.slice(7)}`;
            const resp = buildResponseObject(state, data);
            state.details.upload?.[uploadKey]?.(resp);
            return;
        }

        const resp = buildResponseObject(state, data);
        const handlerKey = `on${eventName}`;
        state.details[handlerKey]?.(resp);

        if (eventName === "loadend") {
            state.finished = true;
            pending.delete(data.requestId);
        }
    });

    return {
        request(details) {
            if (!details || typeof details.url !== "string") {
                throw new safeError("GM_xmlhttpRequest requires url");
            }

            const url = new safeURL(details.url, location.href).href;
            const requestId = shortid();
            const state = {
                requestId,
                url,
                details,
                context: details.context,
                responseType: details.responseType ?? "text",
                overrideMimeType: details.overrideMimeType,
                mimeType: details.overrideMimeType ?? "",
                readyState: 0,
                text: "",
                chunks: [],
                started: false,
                aborted: false,
                finished: false,
            };

            pending.set(requestId, state);

            (async () => {
                try {
                    const serializedData = await serializeData(details.data, details.binary);
                    if (state.aborted || state.finished) return;

                    state.started = true;

                    const payload = safeNullObject();
                    safeDefineProp(payload, "type", "xhrStart");
                    safeDefineProp(payload, "requestId", requestId);
                    safeDefineProp(payload, "url", url);
                    safeDefineProp(payload, "method", details.method ?? "GET");
                    safeDefineProp(payload, "headers", serializeHeaders(details.headers));
                    safeDefineProp(payload, "data", serializedData);
                    safeDefineProp(payload, "user", details.user);
                    safeDefineProp(payload, "password", details.password);
                    safeDefineProp(payload, "timeout", details.timeout);
                    safeDefineProp(payload, "anonymous", Boolean(details.anonymous));
                    safeDefineProp(payload, "overrideMimeType", details.overrideMimeType);
                    safeDefineProp(payload, "responseType", state.responseType);
                    safeDefineProp(payload, "hasUploadListeners", hasAnyUploadListener(details.upload));

                    await messages.send(payload);
                } catch {
                    if (state.finished) return;
                    state.finished = true;
                    pending.delete(requestId);

                    state.readyState = 4;
                    const errorResp = buildResponseObject(state, {
                        readyState: 4,
                        status: 0,
                        statusText: "",
                        responseHeaders: "",
                        finalUrl: url,
                    });
                    details.onreadystatechange?.(errorResp);
                    details.onerror?.(errorResp);
                    details.onloadend?.(errorResp);
                }
            })();

            return {
                abort() {
                    if (state.finished || state.aborted) return;
                    state.aborted = true;

                    if (!state.started) {
                        state.finished = true;
                        pending.delete(requestId);

                        state.readyState = 4;
                        const abortResp = buildResponseObject(state, {
                            readyState: 4,
                            status: 0,
                            statusText: "",
                            responseHeaders: "",
                            finalUrl: url,
                        });
                        details.onreadystatechange?.(abortResp);
                        details.onabort?.(abortResp);
                        details.onloadend?.(abortResp);
                        return;
                    }

                    const abortPayload = safeNullObject();
                    safeDefineProp(abortPayload, "type", "xhrAbort");
                    safeDefineProp(abortPayload, "requestId", requestId);
                    messages.send(abortPayload);
                },
            };
        },
    };
}
