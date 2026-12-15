const safeApply = Reflect.apply;

const _globalThis = globalThis;
const _Object = Object;
const _null = _Object.getPrototypeOf(Object.create(null));
const _objectDefineProperty = _Object.defineProperty;
const _objectCreate = _Object.create;
const _objectGetOwnPropertyDescriptor = _Object.getOwnPropertyDescriptor;

const _JSON = JSON;
const _crypto = crypto;
const _String = String;
const _Array = Array;
const _jsonStringify = _JSON.stringify;
const _jsonParse = _JSON.parse;
const _getRandomValues = _crypto.getRandomValues;
const _withResolvers = Promise.withResolvers;
const _btoa = btoa;
const _atob = atob;
const _fromCharCode = _String.fromCharCode;
const _charCodeAt = _String.prototype.charCodeAt;
const _arrayFrom = _Array.from;
const _uint8ArraySubarray = Uint8Array.prototype.subarray;
const _uint8ArraySet = Uint8Array.prototype.set;
const _uint8ArrayBufferGetter = _objectGetOwnPropertyDescriptor(ArrayBuffer.prototype, "byteLength")?.get;
const _typedArrayBufferGetter = _objectGetOwnPropertyDescriptor(_Object.getPrototypeOf(Uint8Array.prototype), "buffer")?.get;
const _typedArrayByteOffsetGetter = _objectGetOwnPropertyDescriptor(_Object.getPrototypeOf(Uint8Array.prototype), "byteOffset")?.get;
const _typedArrayByteLengthGetter = _objectGetOwnPropertyDescriptor(_Object.getPrototypeOf(Uint8Array.prototype), "byteLength")?.get;
const _dataViewBufferGetter = _objectGetOwnPropertyDescriptor(DataView.prototype, "buffer")?.get;
const _dataViewByteOffsetGetter = _objectGetOwnPropertyDescriptor(DataView.prototype, "byteOffset")?.get;
const _dataViewByteLengthGetter = _objectGetOwnPropertyDescriptor(DataView.prototype, "byteLength")?.get;
const _formDataEntries = FormData.prototype.entries;
const _fileReaderReadAsArrayBuffer = FileReader.prototype.readAsArrayBuffer;
const _fileReaderResultGetter = _objectGetOwnPropertyDescriptor(FileReader.prototype, "result")?.get;
const _domParserParseFromString = DOMParser.prototype.parseFromString;
const _textDecoder = TextDecoder;
const _textDecoderDecode = TextDecoder.prototype.decode;
const _urlSearchParamsToString = URLSearchParams.prototype.toString;
const _blobTypeGetter = _objectGetOwnPropertyDescriptor(Blob.prototype, "type")?.get;
const _fileNameGetter = _objectGetOwnPropertyDescriptor(File.prototype, "name")?.get;
const _createObjectURL = URL.createObjectURL;
const _revokeObjectURL = URL.revokeObjectURL;
const _setTimeout = setTimeout;
const _clearTimeout = clearTimeout;
const _fetch = fetch;
const _createElement = Document.prototype.createElement;
const _setAttribute = Element.prototype.setAttribute;
const _appendChild = Node.prototype.appendChild;
const _elementRemove = Element.prototype.remove;
const _htmlElementClick = HTMLElement.prototype.click;
const _responseBlob = Response.prototype.blob;
const _responseStatusGetter = _objectGetOwnPropertyDescriptor(Response.prototype, "status")?.get;
const _responseStatusTextGetter = _objectGetOwnPropertyDescriptor(Response.prototype, "statusText")?.get;
const _responseUrlGetter = _objectGetOwnPropertyDescriptor(Response.prototype, "url")?.get;
const _responseHeadersGetter = _objectGetOwnPropertyDescriptor(Response.prototype, "headers")?.get;
const _headersEntries = Headers.prototype.entries;
const _headersGet = Headers.prototype.get;

const _addEventListener = EventTarget.prototype.addEventListener;
const _removeEventListener = EventTarget.prototype.removeEventListener;
const _dispatchEvent = EventTarget.prototype.dispatchEvent;
const _stopImmediatePropagation = Event.prototype.stopImmediatePropagation;
const _stopPropagation = Event.prototype.stopPropagation;
const _preventDefault = Event.prototype.preventDefault;
const _composedPath = Event.prototype.composedPath;
const _eventDetail = _objectGetOwnPropertyDescriptor(CustomEvent.prototype, "detail")?.get;

export const safeNull = _null;
export const safeCustomEvent = CustomEvent;
export const safeMap = Map;
export const safeSet = Set;
export const safePromise = Promise;
export const safeURL = URL;
export const safeError = Error;
export const safeUint8Array = Uint8Array;
export const safeArrayBuffer = ArrayBuffer;
export const safeDataView = DataView;
export const safeBlob = Blob;
export const safeFile = File;
export const safeFormData = FormData;
export const safeURLSearchParams = URLSearchParams;
export const safeDOMParser = DOMParser;
export const safeFileReader = FileReader;
export const safeReadableStream = typeof ReadableStream === "function" ? ReadableStream : undefined;
export const safeAbortController = typeof AbortController === "function" ? AbortController : undefined;
export const safeIsArray = _Array.isArray;
export const safeArrayBufferIsView = ArrayBuffer.isView;
export const safeObjectHasOwn = _Object.hasOwn;
export const safeObjectAssign = _Object.assign;
export const safeObjectKeys = _Object.keys;
export const safeObjectCreate = _objectCreate;
export const safeObjectDefineProperty = _objectDefineProperty;
export const safeObjectFreeze = _Object.freeze;

export function safeDefineProp(target, key, value) {
    const descriptor = safeObjectCreate(_null);
    descriptor.value = value;
    descriptor.enumerable = true;
    descriptor.writable = true;
    descriptor.configurable = true;

    return safeObjectDefineProperty(target, key, descriptor);
}

export function safeNullObject(source) {
    const obj = safeObjectCreate(_null);
    if (!source) return obj;

    for (const key of safeObjectKeys(source)) {
        safeDefineProp(obj, key, source[key]);
    }

    return obj;
}

export function safeJsonStringify(...args) {
    return safeApply(_jsonStringify, _JSON, args);
}

export function safeJsonParse(...args) {
    return safeApply(_jsonParse, _JSON, args);
}

export function safeGetRandomValues(array) {
    return safeApply(_getRandomValues, _crypto, [array]);
}

export function safePromiseWithResolvers() {
    return safeApply(_withResolvers, safePromise, []);
}

export function safeAddEventListener(target, type, listener, options) {
    return safeApply(_addEventListener, target, [type, listener, options]);
}

export function safeRemoveEventListener(target, type, listener, options) {
    return safeApply(_removeEventListener, target, [type, listener, options]);
}

export function safeDispatchEvent(target, event) {
    return safeApply(_dispatchEvent, target, [event]);
}

export function safeStopImmediatePropagation(event) {
    return safeApply(_stopImmediatePropagation, event, []);
}

export function safeStopPropagation(event) {
    return safeApply(_stopPropagation, event, []);
}

export function safePreventDefault(event) {
    return safeApply(_preventDefault, event, []);
}

export function safeComposedPath(event) {
    return safeApply(_composedPath, event, []);
}

export function safeEventDetail(event) {
    return _eventDetail ? safeApply(_eventDetail, event, []) : event.detail;
}

export function safeBtoa(str) {
    return safeApply(_btoa, _globalThis, [str]);
}

export function safeAtob(str) {
    return safeApply(_atob, _globalThis, [str]);
}

export function safeCharCodeAt(str, index) {
    return safeApply(_charCodeAt, str, [index]);
}

export function safeIsArrayBuffer(value) {
    if (!value || typeof value !== "object") return false;
    try {
        safeApply(_uint8ArrayBufferGetter, value, []);
        return true;
    } catch {
        return false;
    }
}

export function safeViewToUint8Array(view) {
    const isDataView = view instanceof safeDataView;
    const buffer = safeApply(isDataView ? _dataViewBufferGetter : _typedArrayBufferGetter, view, []);
    const byteOffset = safeApply(isDataView ? _dataViewByteOffsetGetter : _typedArrayByteOffsetGetter, view, []);
    const byteLength = safeApply(isDataView ? _dataViewByteLengthGetter : _typedArrayByteLengthGetter, view, []);
    return new safeUint8Array(buffer, byteOffset, byteLength);
}

export function safeBytesToBase64(bytes) {
    let binary = "";
    const chunkSize = 16_384;

    for (let i = 0; i < bytes.length; i += chunkSize) {
        const slice = safeApply(_uint8ArraySubarray, bytes, [i, i + chunkSize]);
        binary += safeApply(_fromCharCode, _String, slice);
    }

    return safeBtoa(binary);
}

export function safeBase64ToBytes(base64) {
    const binary = safeAtob(base64);
    const bytes = new safeUint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = safeCharCodeAt(binary, i);
    }

    return bytes;
}

export function safeConcatBytes(chunks) {
    let totalLength = 0;
    for (const chunk of chunks) totalLength += chunk.byteLength;

    const merged = new safeUint8Array(totalLength);
    let offset = 0;

    for (const chunk of chunks) {
        safeApply(_uint8ArraySet, merged, [chunk, offset]);
        offset += chunk.byteLength;
    }

    return merged;
}

export function safeReadBlobAsBytes(blob) {
    const { promise, resolve, reject } = safePromiseWithResolvers();
    const reader = new safeFileReader();

    safeAddEventListener(reader, "load", () => {
        const result = safeApply(_fileReaderResultGetter, reader, []);
        resolve(new safeUint8Array(result));
    });
    safeAddEventListener(reader, "error", () => reject(new safeError("Failed to read Blob")));

    safeApply(_fileReaderReadAsArrayBuffer, reader, [blob]);
    return promise;
}

export async function safeReadStreamAsBytes(stream) {
    const reader = stream.getReader();
    const chunks = [];

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) chunks.push(value instanceof safeUint8Array ? value : new safeUint8Array(value));
    }

    return safeConcatBytes(chunks);
}

export function safeGetFormDataEntries(formData) {
    return safeApply(_arrayFrom, _Array, [safeApply(_formDataEntries, formData, [])]);
}

export function safeGetBlobType(blob) {
    return safeApply(_blobTypeGetter, blob, []);
}

export function safeGetFileName(file) {
    return safeApply(_fileNameGetter, file, []);
}

export function safeUrlSearchParamsToString(params) {
    return safeApply(_urlSearchParamsToString, params, []);
}

export function safeParseDocument(text, mimeType) {
    const parser = new safeDOMParser();
    return safeApply(_domParserParseFromString, parser, [text, mimeType]);
}

export function safeCreateObjectURL(blob) {
    return safeApply(_createObjectURL, safeURL, [blob]);
}

export function safeRevokeObjectURL(url) {
    return safeApply(_revokeObjectURL, safeURL, [url]);
}

export function safeDecodeText(bytes, charset) {
    try {
        const decoder = new _textDecoder(charset || "utf8");
        return safeApply(_textDecoderDecode, decoder, [bytes]);
    } catch {
        const fallback = new _textDecoder("utf8");
        return safeApply(_textDecoderDecode, fallback, [bytes]);
    }
}

export function safeSetTimeout(callback, delay) {
    return safeApply(_setTimeout, _globalThis, [callback, delay]);
}

export function safeClearTimeout(id) {
    return safeApply(_clearTimeout, _globalThis, [id]);
}

export function safeFetch(input, init) {
    return safeApply(_fetch, _globalThis, [input, init]);
}

export function safeCreateElement(doc, tagName) {
    return safeApply(_createElement, doc, [tagName]);
}

export function safeSetAttribute(element, name, value) {
    return safeApply(_setAttribute, element, [name, value]);
}

export function safeAppendChild(parent, child) {
    return safeApply(_appendChild, parent, [child]);
}

export function safeRemoveElement(element) {
    return safeApply(_elementRemove, element, []);
}

export function safeClickElement(element) {
    return safeApply(_htmlElementClick, element, []);
}

export function safeResponseBlob(response) {
    return safeApply(_responseBlob, response, []);
}

export function safeResponseInfo(response) {
    const headers = safeApply(_responseHeadersGetter, response, []);
    let responseHeaders = "";

    const entries = safeApply(_headersEntries, headers, []);
    for (const [name, value] of entries) {
        responseHeaders += `${name}: ${value}\r\n`;
    }

    return {
        status: safeApply(_responseStatusGetter, response, []),
        statusText: safeApply(_responseStatusTextGetter, response, []) ?? "",
        finalUrl: safeApply(_responseUrlGetter, response, []) ?? "",
        mimeType: safeApply(_headersGet, headers, ["content-type"]) ?? "",
        responseHeaders,
    };
}
