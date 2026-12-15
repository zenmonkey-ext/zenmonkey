import {
    safeComposedPath,
    safeError,
    safeGetRandomValues,
    safeUint8Array,
} from "./safe.js";

export const ALPHABET = "_-0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function element(win, messages, parent, tag, attributes = {}) {
    const id = `el_${shortid()}`;
    const source = parent ?? win;
    let node;

    messages.sendSync(source, { type: "addElement", tag, attributes }, (_data, event) => {
        const target = safeComposedPath(event)[0];
        if (target?.nodeType) node = target;
    }, id);

    if (!node) throw new safeError("GM_addElement failed");

    return node;
}

export function shortid(size = 21) {
    if (size <= 0) return "";

    const bytes = safeGetRandomValues(new safeUint8Array(size));

    let firstByte = bytes[0] & 63;
    while (firstByte >= 52) {
        firstByte = safeGetRandomValues(new safeUint8Array(1))[0] & 63;
    }

    let id = LETTERS[firstByte];

    for (let i = 1; i < size; i++) {
        id += ALPHABET[bytes[i] & 63];
    }

    return id;
}
