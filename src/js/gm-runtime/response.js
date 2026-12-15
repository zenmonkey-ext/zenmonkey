import {
    safeBlob,
    safeConcatBytes,
    safeDefineProp,
    safeJsonParse,
    safeNull,
    safeNullObject,
    safeObjectKeys,
    safeParseDocument,
} from "./safe.js";

const DOCUMENT_MIME_TYPES = new Set([
    "text/html",
    "text/xml",
    "application/xml",
    "application/xhtml+xml",
    "image/svg+xml",
]);

function normalizeDocumentMime(mimeType) {
    const [firstPart = ""] = (mimeType ?? "").split(";", 1);
    const raw = firstPart.trim().toLowerCase();
    return DOCUMENT_MIME_TYPES.has(raw) ? raw : "text/html";
}

function safeParseJsonOrNull(text) {
    try {
        return safeJsonParse(text);
    } catch {
        return safeNull;
    }
}

function safeParseDocOrNull(text, mimeType) {
    try {
        return safeParseDocument(text, normalizeDocumentMime(mimeType));
    } catch {
        return safeNull;
    }
}

export function serializeHeaders(headers) {
    if (!headers || typeof headers !== "object") return;

    const clean = safeNullObject();
    for (const key of safeObjectKeys(headers)) {
        const value = headers[key];
        if (value !== undefined && value !== safeNull) {
            safeDefineProp(clean, key, String(value));
        }
    }

    return clean;
}

function resolveBlobBody(state, isDone) {
    if (!isDone || state.skipBody) return safeNull;
    return state.blob ?? new safeBlob(state.chunks, safeNullObject({ type: state.mimeType }));
}

function assignResponseBody(resp, state, isDone) {
    switch (state.responseType) {
        case "json": {
            safeDefineProp(resp, "responseText");
            safeDefineProp(resp, "responseXML", safeNull);
            safeDefineProp(resp, "response", isDone ? safeParseJsonOrNull(state.text) : safeNull);
            break;
        }
        case "document": {
            const doc = isDone ? safeParseDocOrNull(state.text, state.mimeType) : safeNull;
            safeDefineProp(resp, "responseText");
            safeDefineProp(resp, "responseXML", doc);
            safeDefineProp(resp, "response", doc);
            break;
        }
        case "blob": {
            safeDefineProp(resp, "responseText");
            safeDefineProp(resp, "responseXML", safeNull);
            safeDefineProp(resp, "response", resolveBlobBody(state, isDone));
            break;
        }
        case "arraybuffer": {
            safeDefineProp(resp, "responseText");
            safeDefineProp(resp, "responseXML", safeNull);
            safeDefineProp(
                resp,
                "response",
                isDone ? safeConcatBytes(state.chunks).buffer : safeNull,
            );
            break;
        }
        default: {
            safeDefineProp(resp, "responseText", state.text);
            safeDefineProp(resp, "response", state.text);
            safeDefineProp(resp, "responseXML", safeNull);
        }
    }
}

export function buildResponseObject(state, eventData) {
    const readyState = eventData.readyState ?? state.readyState;

    const resp = {};
    safeDefineProp(resp, "status", eventData.status ?? 0);
    safeDefineProp(resp, "statusText", eventData.statusText ?? "");
    safeDefineProp(resp, "readyState", readyState);
    safeDefineProp(resp, "responseHeaders", eventData.responseHeaders ?? "");
    safeDefineProp(resp, "finalUrl", eventData.finalUrl ?? state.url);
    safeDefineProp(resp, "context", state.context);

    for (const key of ["lengthComputable", "loaded", "total"]) {
        if (eventData[key] !== undefined) safeDefineProp(resp, key, eventData[key]);
    }

    assignResponseBody(resp, state, readyState === 4);

    return resp;
}
