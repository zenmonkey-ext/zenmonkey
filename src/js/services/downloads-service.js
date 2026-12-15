import portsService from "./ports-service.js";
import { postToOffscreen } from "./offscreen-service.js";
import { getUiSettings } from "../states/settings.js";
import {
    base64ToBytes,
    bytesToBase64,
    formatResponseHeaders,
    prepareRequestConfig,
    removeSessionRule,
} from "./request-config.js";

const active = new Map();
const byDownloadId = new Map();
const platformState = { os: undefined };

async function isFirefoxAndroid() {
    if (!browser.runtime.getURL("").startsWith("moz-extension://")) return false;
    if (platformState.os === undefined && typeof browser.runtime.getPlatformInfo === "function") {
        const info = await browser.runtime.getPlatformInfo().catch(() => {});
        platformState.os = info?.os ?? "";
    }
    return platformState.os === "android";
}

function concatBytes(chunks) {
    let totalLength = 0;
    for (const chunk of chunks) totalLength += chunk.byteLength;

    const merged = new Uint8Array(totalLength);
    let offset = 0;

    for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
    }

    return merged;
}

async function createDownloadTargetUrl(chunks, mimeType) {
    if (typeof URL.createObjectURL === "function") {
        const blobUrl = URL.createObjectURL(new Blob(chunks, { type: mimeType }));
        return {
            url: blobUrl,
            revoke: () => URL.revokeObjectURL(blobUrl),
        };
    }

    const fullBytes = concatBytes(chunks);

    if (typeof browser.offscreen.createDocument === "function" && self.clients?.matchAll) {
        const buffer = fullBytes.byteOffset === 0 && fullBytes.byteLength === fullBytes.buffer.byteLength
            ? fullBytes.buffer
            : fullBytes.buffer.slice(fullBytes.byteOffset, fullBytes.byteOffset + fullBytes.byteLength);
        const { blobUrl } = await postToOffscreen({ type: "createBlobUrl", mimeType, buffer }, [buffer]);
        return {
            url: blobUrl,
            revoke: () => postToOffscreen({ type: "revokeBlobUrl", blobUrl }).catch(() => {}),
        };
    }

    return {
        url: `data:${mimeType || "application/octet-stream"};base64,${bytesToBase64(fullBytes)}`,
        revoke: () => {},
    };
}

function emitDownloadEvent(item, eventName, payload = {}) {
    portsService.send(item.tabId, item.frameId, {
        type: "downloadEvent",
        requestId: item.requestId,
        eventName,
        ...payload,
    });
}

function finishBrowserDownload(item, state, errorCode) {
    if (!item?.downloadWaiter) return;

    const waiter = item.downloadWaiter;
    item.downloadWaiter = undefined;

    if (state === "complete") {
        waiter.resolve();
        return;
    }

    if (errorCode === "USER_CANCELED") {
        item.reason ??= "abort";
    }
    waiter.reject(new Error(errorCode || "Download interrupted"));
}

async function saveWithBrowserDownloads({ item, downloadUrl, name, saveAs, conflictAction }) {
    const options = { url: downloadUrl, filename: name };
    if (saveAs !== undefined && !await isFirefoxAndroid()) options.saveAs = Boolean(saveAs);
    if (conflictAction !== undefined) options.conflictAction = conflictAction;

    const waiter = Promise.withResolvers();
    item.downloadWaiter = waiter;

    let downloadId;
    try {
        downloadId = await browser.downloads.download(options);
    } catch (error) {
        item.downloadWaiter = undefined;
        if (error?.message?.toLowerCase().includes("cancel")) {
            item.reason ??= "abort";
        }
        throw error;
    }

    if (downloadId === undefined) {
        item.downloadWaiter = undefined;
        item.reason ??= "abort";
        throw new Error("Download canceled");
    }

    item.downloadId = downloadId;
    byDownloadId.set(downloadId, item);

    if (item.controller.signal.aborted) {
        browser.downloads.cancel(downloadId).catch(() => {});
    }

    const [entry] = await browser.downloads.search({ id: downloadId });
    if (entry && (entry.state === "complete" || entry.state === "interrupted")) {
        finishBrowserDownload(item, entry.state, entry.error);
    }

    await waiter.promise;
}

async function readResponseChunks({ item, response, baseInfo, sendBodyToPage }) {
    const reader = response.body?.getReader();
    if (!reader) return { chunks: [], loaded: 0 };

    const chunks = [];
    let loaded = 0;

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        chunks.push(value);
        loaded += value.byteLength;

        const progressPayload = {
            ...baseInfo,
            readyState: 3,
            loaded,
        };
        if (sendBodyToPage) progressPayload.chunkBase64 = bytesToBase64(value);

        emitDownloadEvent(item, "progress", progressPayload);
        emitDownloadEvent(item, "readystatechange", {
            ...baseInfo,
            readyState: 3,
            loaded,
        });
    }

    return { chunks, loaded };
}

function buildErrorOutcome(item, baseInfo, url) {
    const eventName = item.reason === "abort" || item.reason === "timeout"
        ? item.reason
        : "error";

    const info = {
        readyState: 4,
        status: baseInfo?.status ?? 0,
        statusText: baseInfo?.statusText ?? "",
        responseHeaders: baseInfo?.responseHeaders ?? "",
        finalUrl: baseInfo?.finalUrl ?? url,
        loaded: 0,
        total: 0,
        lengthComputable: false,
    };

    emitDownloadEvent(item, "readystatechange", info);
    emitDownloadEvent(item, eventName, info);
    emitDownloadEvent(item, "loadend", info);
}

function createTrackingItem(message, sender) {
    return {
        requestId: message.requestId,
        instance: message.instance,
        tabId: sender.tab.id,
        frameId: sender.frameId ?? 0,
        controller: new AbortController(),
        reason: undefined,
        ruleId: undefined,
        timer: undefined,
        downloadId: undefined,
        downloadWaiter: undefined,
    };
}

async function runHttpDownload(message, sender) {
    const {
        requestId,
        url,
        name,
        saveAs,
        conflictAction,
        headers,
        user,
        password,
        timeout,
        anonymous = false,
        sendBodyToPage = false,
    } = message;

    const item = createTrackingItem(message, sender);
    active.set(requestId, item);

    const initial = {
        readyState: 1,
        status: 0,
        statusText: "",
        responseHeaders: "",
        finalUrl: url,
    };

    emitDownloadEvent(item, "loadstart", initial);
    emitDownloadEvent(item, "readystatechange", initial);

    let baseInfo;
    let target;

    try {
        if (timeout > 0) {
            item.timer = setTimeout(() => {
                api.abort(requestId, "timeout");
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

        if (item.controller.signal.aborted) {
            throw new DOMException("Aborted", "AbortError");
        }

        const response = await fetch(url, {
            method: "GET",
            headers: config.fetchHeaders,
            credentials: config.credentials,
            signal: item.controller.signal,
        });

        removeSessionRule(item.ruleId);
        item.ruleId = undefined;

        const { status, statusText: rawStatusText, url: rawFinalUrl } = response;
        const mimeType = response.headers.get("content-type") ?? "";
        const total = Number(response.headers.get("content-length")) || 0;

        baseInfo = {
            status,
            statusText: rawStatusText ?? "",
            responseHeaders: formatResponseHeaders(response.headers),
            finalUrl: rawFinalUrl || url,
            mimeType,
            total,
            lengthComputable: total > 0,
        };

        emitDownloadEvent(item, "readystatechange", {
            ...baseInfo,
            readyState: 2,
            loaded: 0,
        });

        if (status < 200 || status >= 300) {
            if (sendBodyToPage) {
                await readResponseChunks({ item, response, baseInfo, sendBodyToPage: true });
            } else {
                await response.body?.cancel().catch(() => {});
            }
            throw new Error(`HTTP ${status}`);
        }

        const { chunks, loaded } = await readResponseChunks({ item, response, baseInfo, sendBodyToPage });

        if (item.controller.signal.aborted) {
            throw new DOMException("Aborted", "AbortError");
        }

        target = await createDownloadTargetUrl(chunks, mimeType);

        await saveWithBrowserDownloads({
            item,
            downloadUrl: target.url,
            name,
            saveAs,
            conflictAction,
        });

        const doneInfo = {
            ...baseInfo,
            readyState: 4,
            loaded,
        };

        emitDownloadEvent(item, "readystatechange", doneInfo);
        emitDownloadEvent(item, "load", doneInfo);
        emitDownloadEvent(item, "loadend", doneInfo);
    } catch {
        buildErrorOutcome(item, baseInfo, url);
    } finally {
        if (item.timer !== undefined) clearTimeout(item.timer);
        removeSessionRule(item.ruleId);
        target?.revoke();
        if (item.downloadId !== undefined) byDownloadId.delete(item.downloadId);
        active.delete(requestId);
    }
}

async function runBlobSave(message, sender) {
    const { requestId, url, name, saveAs, conflictAction, mimeType = "", base64 = "", sendBodyToPage = false } = message;
    const item = createTrackingItem(message, sender);
    active.set(requestId, item);

    let target;
    try {
        const bytes = base64ToBytes(base64);
        const baseInfo = {
            status: 200,
            statusText: "OK",
            responseHeaders: mimeType ? `content-type: ${mimeType}\r\n` : "",
            finalUrl: url,
            mimeType,
            total: bytes.byteLength,
            lengthComputable: true,
        };
        emitDownloadEvent(item, "loadstart", { ...baseInfo, readyState: 1, loaded: 0 });
        emitDownloadEvent(item, "readystatechange", { ...baseInfo, readyState: 1, loaded: 0 });
        emitDownloadEvent(item, "readystatechange", { ...baseInfo, readyState: 2, loaded: 0 });
        if (sendBodyToPage) {
            emitDownloadEvent(item, "progress", {
                ...baseInfo,
                readyState: 3,
                loaded: bytes.byteLength,
                chunkBase64: bytesToBase64(bytes),
            });
            emitDownloadEvent(item, "readystatechange", { ...baseInfo, readyState: 3, loaded: bytes.byteLength });
        }
        target = await createDownloadTargetUrl([bytes], mimeType);

        if (item.controller.signal.aborted) {
            throw new DOMException("Aborted", "AbortError");
        }

        await saveWithBrowserDownloads({
            item,
            downloadUrl: target.url,
            name,
            saveAs,
            conflictAction,
        });

        const doneInfo = {
            ...baseInfo,
            readyState: 4,
            loaded: bytes.byteLength,
            total: bytes.byteLength,
            lengthComputable: true,
        };

        emitDownloadEvent(item, "readystatechange", doneInfo);
        emitDownloadEvent(item, "load", doneInfo);
        emitDownloadEvent(item, "loadend", doneInfo);
    } catch {
        buildErrorOutcome(item, undefined, url);
    } finally {
        target?.revoke();
        if (item.downloadId !== undefined) byDownloadId.delete(item.downloadId);
        active.delete(requestId);
    }
}

const api = {
    async start(message, sender) {
        if (typeof browser.downloads.download !== "function") {
            return { fallbackNative: true };
        }
        const settings = await getUiSettings();
        if (settings.downloadMode === "native") return { fallbackNative: true };

        runHttpDownload(message, sender);
        return { ok: true };
    },

    async saveBlob(message, sender) {
        if (typeof browser.downloads.download !== "function") {
            return { fallbackNative: true };
        }
        const settings = await getUiSettings();
        if (settings.downloadMode === "native") return { fallbackNative: true };

        runBlobSave(message, sender);
        return { ok: true };
    },

    abort(requestId, reason = "abort") {
        const item = active.get(requestId);
        if (!item) return;

        item.reason ??= reason;
        item.controller.abort();

        if (item.downloadId !== undefined) {
            browser.downloads.cancel(item.downloadId).catch(() => {});
        }
    },

    abortTab(tabId) {
        for (const [requestId, item] of active) {
            if (item.tabId === tabId && item.downloadId === undefined) {
                this.abort(requestId, "abort");
            }
        }
    },

    abortInstance(instance) {
        for (const [requestId, item] of active) {
            if (item.instance === instance && item.downloadId === undefined) {
                this.abort(requestId, "abort");
            }
        }
    },

    handleChanged(delta) {
        const item = byDownloadId.get(delta.id);
        if (!item) return;

        const state = delta.state?.current;
        if (state === "complete" || state === "interrupted") {
            finishBrowserDownload(item, state, delta.error?.current);
        }
    },
};

export default api;
