import portsService from "./ports-service.js";
import {
    base64ToBytes,
    bytesToBase64,
    formatResponseHeaders,
    prepareRequestConfig,
    removeSessionRule,
} from "./request-config.js";

const NO_BODY_METHODS = new Set(["GET", "HEAD"]);

const active = new Map();

function decodeBody(serialized) {
    if (!serialized) return;

    switch (serialized.kind) {
        case "text": {
            return serialized.value;
        }
        case "searchParams": {
            return new URLSearchParams(serialized.value);
        }
        case "bytes": {
            return base64ToBytes(serialized.base64);
        }
        case "blob": {
            return new Blob([base64ToBytes(serialized.base64)], { type: serialized.mimeType ?? "" });
        }
        case "formData": {
            const form = new FormData();
            for (const entry of serialized.entries) {
                if (entry.isBlob) {
                    const blob = new Blob([base64ToBytes(entry.base64)], { type: entry.type ?? "" });
                    if (entry.filename === undefined) form.append(entry.name, blob);
                    else form.append(entry.name, blob, entry.filename);
                } else {
                    form.append(entry.name, entry.value);
                }
            }
            return form;
        }
        default: {
            return;
        }
    }
}

function stripQuotes(value) {
    const isDoubleQuoted = value.startsWith(`"`) && value.endsWith(`"`);
    const isSingleQuoted = value.startsWith("'") && value.endsWith("'");
    return isDoubleQuoted || isSingleQuoted ? value.slice(1, -1) : value;
}

function extractCharset(contentType) {
    if (!contentType) return;

    for (const part of contentType.split(";")) {
        const eqIndex = part.indexOf("=");
        if (eqIndex === -1) continue;

        const key = part.slice(0, eqIndex).trim().toLowerCase();
        if (key !== "charset") continue;

        const value = stripQuotes(part.slice(eqIndex + 1).trim());
        if (value) return value;
    }
}

function createTextDecoder(charset) {
    if (!charset) return new TextDecoder("utf-8");

    try {
        return new TextDecoder(charset);
    } catch {
        return new TextDecoder("utf-8");
    }
}

function emitXhrEvent(item, eventName, payload = {}) {
    portsService.send(item.tabId, item.frameId, {
        type: "xhrEvent",
        requestId: item.requestId,
        eventName,
        ...payload,
    });
}

function emitUploadFinish(item, eventName, total) {
    if (!item.hasUploadListeners || item.uploadFinished) return;

    item.uploadFinished = true;
    const progress = {
        lengthComputable: total > 0,
        loaded: eventName === "load" ? total : 0,
        total,
    };

    if (eventName === "load" && total > 0) {
        emitXhrEvent(item, "upload:progress", progress);
    }

    emitXhrEvent(item, `upload:${eventName}`, progress);
    emitXhrEvent(item, "upload:loadend", progress);
}

async function streamResponseBody({ item, response, isBinary, charset, baseInfo }) {
    const reader = response.body?.getReader();
    if (!reader) {
        return { loaded: 0 };
    }

    const decoder = isBinary ? undefined : createTextDecoder(charset);
    let loaded = 0;

    while (true) {
        const { done, value } = await reader.read();

        if (done) {
            const tail = decoder?.decode();
            if (tail) {
                emitXhrEvent(item, "progress", {
                    ...baseInfo,
                    readyState: 3,
                    loaded,
                    textChunk: tail,
                });
            }
            break;
        }

        loaded += value.byteLength;

        if (isBinary) {
            emitXhrEvent(item, "progress", {
                ...baseInfo,
                readyState: 3,
                loaded,
                chunkBase64: bytesToBase64(value),
            });
        } else {
            const textChunk = decoder.decode(value, { stream: true });
            emitXhrEvent(item, "progress", {
                ...baseInfo,
                readyState: 3,
                loaded,
                textChunk,
            });
        }

        emitXhrEvent(item, "readystatechange", {
            ...baseInfo,
            readyState: 3,
            loaded,
        });
    }

    return { loaded };
}

export default {
    async start(message, sender) {
        const {
            requestId,
            instance,
            url,
            method = "GET",
            headers,
            data,
            user,
            password,
            timeout,
            anonymous = false,
            overrideMimeType,
            responseType = "text",
            hasUploadListeners = false,
        } = message;

        const upperMethod = String(method).toUpperCase();
        const controller = new AbortController();
        const item = {
            requestId,
            instance,
            tabId: sender.tab.id,
            frameId: sender.frameId ?? 0,
            controller,
            reason: undefined,
            ruleId: undefined,
            timer: undefined,
            hasUploadListeners,
            uploadFinished: false,
            uploadTotal: 0,
        };

        active.set(requestId, item);

        const initial = {
            readyState: 1,
            status: 0,
            statusText: "",
            responseHeaders: "",
            finalUrl: url,
        };

        emitXhrEvent(item, "loadstart", initial);
        emitXhrEvent(item, "readystatechange", initial);

        try {
            const body = NO_BODY_METHODS.has(upperMethod) ? undefined : decodeBody(data);

            if (body !== undefined && hasUploadListeners) {
                if (typeof body === "string") item.uploadTotal = new TextEncoder().encode(body).byteLength;
                else if (body instanceof Uint8Array) item.uploadTotal = body.byteLength;
                else if (body instanceof Blob) item.uploadTotal = body.size;

                emitXhrEvent(item, "upload:loadstart", {
                    lengthComputable: item.uploadTotal > 0,
                    loaded: 0,
                    total: item.uploadTotal,
                });
            }

            if (timeout > 0) {
                item.timer = setTimeout(() => {
                    this.abort(requestId, "timeout");
                }, timeout);
            }

            const config = await prepareRequestConfig({
                url,
                headers,
                user,
                password,
                anonymous,
                cookieStoreId: sender.tab.cookieStoreId,
            });
            item.ruleId = config.ruleId;

            if (controller.signal.aborted) {
                throw new DOMException("Aborted", "AbortError");
            }

            const response = await fetch(url, {
                method: upperMethod,
                headers: config.fetchHeaders,
                body,
                credentials: config.credentials,
                signal: controller.signal,
            });

            removeSessionRule(item.ruleId);
            item.ruleId = undefined;

            emitUploadFinish(item, "load", item.uploadTotal);

            const { status, statusText: rawStatusText, url: rawFinalUrl } = response;
            const statusText = rawStatusText ?? "";
            const finalUrl = rawFinalUrl || url;
            const responseHeaders = formatResponseHeaders(response.headers);
            const mimeType = overrideMimeType ?? response.headers.get("content-type") ?? "";
            const total = Number(response.headers.get("content-length")) || 0;
            const lengthComputable = total > 0;

            const baseInfo = {
                status,
                statusText,
                responseHeaders,
                finalUrl,
                mimeType,
                total,
                lengthComputable,
            };

            emitXhrEvent(item, "readystatechange", {
                ...baseInfo,
                readyState: 2,
                loaded: 0,
            });

            const isBinary = responseType === "blob" || responseType === "arraybuffer";
            const charset = extractCharset(mimeType);
            const { loaded } = await streamResponseBody({
                item,
                response,
                isBinary,
                charset,
                baseInfo,
            });

            const doneInfo = {
                ...baseInfo,
                readyState: 4,
                loaded,
            };

            emitXhrEvent(item, "readystatechange", doneInfo);
            emitXhrEvent(item, "load", doneInfo);
            emitXhrEvent(item, "loadend", doneInfo);
        } catch {
            const eventName = item.reason === "abort" || item.reason === "timeout"
                ? item.reason
                : "error";

            emitUploadFinish(item, eventName, item.uploadTotal);

            const errorInfo = {
                readyState: 4,
                status: 0,
                statusText: "",
                responseHeaders: "",
                finalUrl: url,
                loaded: 0,
                total: 0,
                lengthComputable: false,
            };

            emitXhrEvent(item, "readystatechange", errorInfo);
            emitXhrEvent(item, eventName, errorInfo);
            emitXhrEvent(item, "loadend", errorInfo);
        } finally {
            if (item.timer !== undefined) clearTimeout(item.timer);
            removeSessionRule(item.ruleId);
            active.delete(requestId);
        }
    },

    abort(requestId, reason = "abort") {
        const item = active.get(requestId);
        if (!item) return;

        item.reason ??= reason;
        item.controller.abort();
    },

    abortTab(tabId) {
        for (const [requestId, item] of active) {
            if (item.tabId === tabId) this.abort(requestId, "abort");
        }
    },

    abortInstance(instance) {
        for (const [requestId, item] of active) {
            if (item.instance === instance) this.abort(requestId, "abort");
        }
    },
};
