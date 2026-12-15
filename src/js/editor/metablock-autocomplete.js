import { snippetCompletion } from "@codemirror/autocomplete";
import {
    FLAG_TAGS,
    KNOWN_TAGS,
    VALID_INJECT_INTO,
    VALID_RUN_AT,
    findMetablockRange,
} from "./metablock-highlight.js";

const TAG_DETAILS = {
    name: { label: "@name", detail: "Script name", info: "Display name of the userscript." },
    namespace: { label: "@namespace", detail: "Unique namespace", info: "Combined with @name to uniquely identify the script." },
    version: { label: "@version", detail: "Script version", info: "Semantic version string (e.g. 1.0.0) used for update checks." },
    description: { label: "@description", detail: "Short summary", info: "Brief description shown in the dashboard and popup." },
    author: { label: "@author", detail: "Author name", info: "Script author or maintainer." },
    match: { label: "@match", detail: "URL match pattern", info: "Match pattern where the script should run (e.g. https://*/*)." },
    "exclude-match": { label: "@exclude-match", detail: "Exclude match pattern", info: "Match pattern where the script must not run." },
    include: { label: "@include", detail: "Include rule / regex", info: "Glob or /regex/ URL rule where the script should run." },
    exclude: { label: "@exclude", detail: "Exclude rule / regex", info: "Glob or /regex/ URL rule where the script must not run." },
    "run-at": { label: "@run-at", detail: "Injection timing", info: "When to execute: document-start, document-end, or document-idle." },
    "inject-into": { label: "@inject-into", detail: "Execution world", info: "Target world: page, auto, content, or userscript." },
    grant: { label: "@grant", detail: "GM_* permission", info: "Grants access to GM_* APIs or \"none\" for direct page execution." },
    require: { label: "@require", detail: "External JS library", info: "URL of an external script loaded before the userscript." },
    resource: { label: "@resource", detail: "Named resource", info: "Preloads an external asset: @resource <name> <url>." },
    icon: { label: "@icon", detail: "Script icon URL", info: "Icon URL displayed in the dashboard and popup." },
    connect: { label: "@connect", detail: "Allowed XHR host", info: "Domain allowed for GM_xmlhttpRequest requests (or *)." },
    noframes: { label: "@noframes", detail: "Top frame only", info: "Prevents the script from running inside iframes." },
    unwrap: { label: "@unwrap", detail: "No wrapper closure", info: "Injects the script without the wrapper function." },
    "top-level-await": { label: "@top-level-await", detail: "Async wrapper", info: "Wraps the script in an async function for top-level await." },
    downloadurl: { label: "@downloadURL", detail: "Download URL", info: "URL used to download script updates." },
    updateurl: { label: "@updateURL", detail: "Update check URL", info: "URL checked for metadata/version updates." },
    supporturl: { label: "@supportURL", detail: "Support URL", info: "Issue tracker or support page for the script." },
    homepageurl: { label: "@homepageURL", detail: "Homepage URL", info: "Project homepage URL." },
    homepage: { label: "@homepage", detail: "Homepage URL", info: "Alias for @homepageURL." },
    antifeature: { label: "@antifeature", detail: "Disclosure tag", info: "Declares monetization, ads, or tracking behavior." },
    compatible: { label: "@compatible", detail: "Browser compatibility", info: "Documents compatible browsers or script managers." },
    tag: { label: "@tag", detail: "Category tag", info: "Optional tag for organizing scripts." },
};

const RUN_AT_OPTIONS = [...VALID_RUN_AT].map((value) => ({
    label: value,
    type: "constant",
    detail: "run-at",
}));

const INJECT_INTO_INFO = {
    page: "Inject into the page (MAIN world).",
    auto: "Defaults to page (MAIN world) in Zenmonkey.",
    content: "Mapped to USER_SCRIPT world.",
    userscript: "Inject into the isolated USER_SCRIPT world.",
};

const INJECT_INTO_OPTIONS = [...VALID_INJECT_INTO].map((value) => ({
    label: value,
    type: "constant",
    detail: "inject-into",
    info: INJECT_INTO_INFO[value],
}));

const GRANT_OPTIONS = [
    { label: "none", type: "constant", detail: "No GM_* APIs", info: "Run without GM API isolation." },
    "GM_info",
    "GM_getValue",
    "GM_getValues",
    "GM_setValue",
    "GM_setValues",
    "GM_deleteValue",
    "GM_deleteValues",
    "GM_listValues",
    "GM_addValueChangeListener",
    "GM_removeValueChangeListener",
    "GM_addElement",
    "GM_addStyle",
    "GM_openInTab",
    "GM_notification",
    "GM_setClipboard",
    "GM_xmlhttpRequest",
    "GM_download",
    "GM_cookie",
    "GM_registerMenuCommand",
    "GM_unregisterMenuCommand",
    "GM_getResourceText",
    "GM_getResourceURL",
    "GM_log",
    "unsafeWindow",
    "window.close",
    "window.focus",
    "window.onurlchange",
    "GM.info",
    "GM.log",
    "GM.cookie",
    "GM.getValue",
    "GM.getValues",
    "GM.setValue",
    "GM.setValues",
    "GM.deleteValue",
    "GM.deleteValues",
    "GM.listValues",
    "GM.addValueChangeListener",
    "GM.removeValueChangeListener",
    "GM.addElement",
    "GM.addStyle",
    "GM.openInTab",
    "GM.registerMenuCommand",
    "GM.unregisterMenuCommand",
    "GM.getResourceText",
    "GM.getResourceURL",
    "GM.notification",
    "GM.setClipboard",
    "GM.xmlHttpRequest",
    "GM.download",
].map((item) => typeof item === "string"
    ? { label: item, type: "function", detail: "GM API" }
    : item);

const MATCH_PATTERN_OPTIONS = [
    { label: "https://*/*", type: "text", detail: "All HTTPS sites" },
    { label: "*://*/*", type: "text", detail: "HTTP and HTTPS sites" },
    { label: "<all_urls>", type: "constant", detail: "Every URL" },
    { label: "https://*.example.com/*", type: "text", detail: "Domain + subdomains" },
];

const URL_PATTERN_TAGS = new Set(["match", "exclude-match", "include", "exclude"]);

/* eslint-disable no-template-curly-in-string */
const METABLOCK_SNIPPET = snippetCompletion([
    "// ==UserScript==",
    "// @name         ${New Script}",
    "// @namespace    ${https://zenmonkey.local/}",
    "// @version      ${0.1.0}",
    "// @description  ${}",
    "// @match        ${https://*/*}",
    "// @grant        ${none}",
    "// ==/UserScript==",
].join("\n"), {
    label: "// ==UserScript==",
    detail: "Userscript metadata block",
    type: "keyword",
});
/* eslint-enable no-template-curly-in-string */

const TAG_OPTIONS = [...KNOWN_TAGS].map((tagName) => {
    const meta = TAG_DETAILS[tagName] ?? { label: `@${tagName}`, detail: "Metadata directive" };
    const suffix = FLAG_TAGS.has(tagName) ? "" : " ";
    return {
        label: meta.label,
        type: "keyword",
        detail: meta.detail,
        info: meta.info,
        apply: `${meta.label}${suffix}`,
    };
});

function isInsideMetablockBody(doc, lineNumber) {
    const range = findMetablockRange(doc);
    if (!range) return false;
    const endBodyLine = range.closed ? range.endLine - 1 : range.endLine;
    return lineNumber > range.startLine && lineNumber <= endBodyLine;
}

function getValueOptions(tagName) {
    if (tagName === "run-at") return RUN_AT_OPTIONS;
    if (tagName === "inject-into") return INJECT_INTO_OPTIONS;
    if (tagName === "grant") return GRANT_OPTIONS;
    if (URL_PATTERN_TAGS.has(tagName)) return MATCH_PATTERN_OPTIONS;
}

export function metablockCompletionSource(context) {
    const { state, pos } = context;
    const line = state.doc.lineAt(pos);
    const beforeCursor = line.text.slice(0, pos - line.from);

    if (!isInsideMetablockBody(state.doc, line.number)) {
        const headerMatch = /^\s*\/\/\s*==[\w/]*$/.exec(beforeCursor);
        if (!headerMatch) return;
        return {
            from: line.from + beforeCursor.indexOf("//"),
            options: [METABLOCK_SNIPPET],
            validFor: /^\/\/\s*==[\w/]*$/,
        };
    }

    const tagMatch = /^\s*\/\/\s*(@[\w-]*)$/.exec(beforeCursor);
    if (tagMatch) {
        return {
            from: pos - tagMatch[1].length,
            options: TAG_OPTIONS,
            validFor: /^@[\w-]*$/,
        };
    }

    const valueMatch = /^\s*\/\/\s*@([\w-]+)(?::[\w-]+)?\s+(\S*)$/.exec(beforeCursor);
    if (!valueMatch) return;

    const tagName = valueMatch[1].toLowerCase();
    const typedValue = valueMatch[2];
    const options = getValueOptions(tagName);
    if (!options) return;

    return {
        from: pos - typedValue.length,
        options,
        validFor: /^\S*$/,
    };
}
