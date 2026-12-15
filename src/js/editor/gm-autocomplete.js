import { completionPath } from "@codemirror/lang-javascript";

const IDENTIFIER_PATTERN = /^[\w$]*$/;

const GM_ROOT_COMPLETIONS = [
    {
        label: "GM_info",
        type: "variable",
        detail: "GMInfo",
        info: "Metadata and runtime environment information for the current userscript.",
        boost: 2,
    },
    {
        label: "GM_getValue",
        type: "function",
        detail: "(name: string, defaultValue?: T) => T",
        info: "Reads a persisted value from script storage, or returns defaultValue if unset.",
        boost: 2,
    },
    {
        label: "GM_getValues",
        type: "function",
        detail: "(keysOrDefaults: string[] | Record<string, any>) => Record<string, any>",
        info: "Reads multiple values from script storage at once.",
        boost: 2,
    },
    {
        label: "GM_setValue",
        type: "function",
        detail: "(name: string, value: any) => void",
        info: "Writes a JSON-serializable value to script storage.",
        boost: 2,
    },
    {
        label: "GM_setValues",
        type: "function",
        detail: "(values: Record<string, any>) => void",
        info: "Writes multiple key/value pairs to script storage at once.",
        boost: 2,
    },
    {
        label: "GM_deleteValue",
        type: "function",
        detail: "(name: string) => void",
        info: "Deletes a key from script storage.",
        boost: 2,
    },
    {
        label: "GM_deleteValues",
        type: "function",
        detail: "(names: string[]) => void",
        info: "Deletes multiple keys from script storage.",
        boost: 2,
    },
    {
        label: "GM_listValues",
        type: "function",
        detail: "() => string[]",
        info: "Returns all keys currently stored for this userscript.",
        boost: 2,
    },
    {
        label: "GM_addValueChangeListener",
        type: "function",
        detail: "(name: string, callback: (name, oldVal, newVal, remote) => void) => string",
        info: "Subscribes to changes on a storage key and returns a listener ID.",
        boost: 2,
    },
    {
        label: "GM_removeValueChangeListener",
        type: "function",
        detail: "(listenerId: string) => void",
        info: "Unsubscribes a storage change listener by its ID.",
        boost: 2,
    },
    {
        label: "GM_addElement",
        type: "function",
        detail: "(parentOrTag: Node | string, tagOrAttrs?: string | object, attrs?: object) => HTMLElement",
        info: "Creates and appends a DOM element (bypassing page CSP via the extension bridge).",
        boost: 2,
    },
    {
        label: "GM_addStyle",
        type: "function",
        detail: "(css: string, options?: { origin: \"AUTHOR\" | \"USER\" }) => HTMLStyleElement | { remove(): Promise<void> }",
        info: "Injects CSS into the page. When options.origin is provided, uses scripting.insertCSS and returns a { remove() } handle.",
        boost: 2,
    },
    {
        label: "GM_openInTab",
        type: "function",
        detail: "(url: string, options?: { active?: boolean; insert?: boolean; setParent?: boolean } | boolean) => GMTabControl",
        info: "Opens a URL in a new browser tab and returns a tab control handle.",
        boost: 2,
    },
    {
        label: "GM_notification",
        type: "function",
        detail: "(details: GMNotificationOptions | string, ondone?: () => void) => void",
        info: "Displays a desktop notification.",
        boost: 2,
    },
    {
        label: "GM_setClipboard",
        type: "function",
        detail: "(data: string, mimeType?: string) => void",
        info: "Copies text data to the system clipboard.",
        boost: 2,
    },
    {
        label: "GM_xmlhttpRequest",
        type: "function",
        detail: "(details: GMXMLHttpRequestOptions) => { abort(): void }",
        info: "Performs a cross-origin HTTP request bypassing page CORS restrictions.",
        boost: 2,
    },
    {
        label: "GM_download",
        type: "function",
        detail: "(optionsOrUrl: GMDownloadOptions | string, name?: string) => { abort(): void }",
        info: "Downloads a remote resource to the user's downloads folder.",
        boost: 2,
    },
    {
        label: "GM_cookie",
        type: "variable",
        detail: "{ list, set, delete }",
        info: "Reads, sets, or deletes browser cookies (supports callbacks and Promises).",
        boost: 2,
    },
    {
        label: "GM_registerMenuCommand",
        type: "function",
        detail: "(caption: string, onClick: (event?: Event) => void, options?: { id?: string; accessKey?: string; autoClose?: boolean; title?: string }) => string",
        info: "Registers an interactive command in the Zenmonkey popup menu.",
        boost: 2,
    },
    {
        label: "GM_unregisterMenuCommand",
        type: "function",
        detail: "(idOrCaption: string) => void",
        info: "Removes a previously registered popup menu command.",
        boost: 2,
    },
    {
        label: "GM_getResourceText",
        type: "function",
        detail: "(name: string) => string",
        info: "Returns the decoded text content of a preloaded @resource entry.",
        boost: 2,
    },
    {
        label: "GM_getResourceURL",
        type: "function",
        detail: "(name: string, isBlobUrl?: boolean) => string",
        info: "Returns a blob: URL (default) or data: URL (when isBlobUrl is false) for a preloaded @resource entry.",
        boost: 2,
    },
];

const GM_MEMBER_COMPLETIONS = new Map([
    ["GM_info", [
        { label: "script", type: "property", detail: "GMScriptMeta", info: "Parsed metadata of the current userscript." },
        { label: "scriptMetaStr", type: "property", detail: "string", info: "Raw ==UserScript== metadata block text." },
        { label: "scriptHandler", type: "property", detail: "string", info: "Name of the userscript manager (\"Zenmonkey\")." },
        { label: "version", type: "property", detail: "string", info: "Extension version string." },
        { label: "injectInto", type: "property", detail: "\"page\" | \"content\" | \"userscript\"", info: "Effective injection mode used for this script." },
        { label: "platform", type: "property", detail: "GMPlatform", info: "OS, architecture, and browser info." },
        { label: "userAgentData", type: "property", detail: "NavigatorUAData | undefined", info: "User-Agent Client Hints snapshot when available." },
        { label: "isIncognito", type: "property", detail: "boolean", info: "Whether the current tab is in incognito/private mode." },
        { label: "downloadMode", type: "property", detail: "string", info: "Download handling mode used by GM_download." },
        { label: "uuid", type: "property", detail: "string", info: "Unique runtime identifier for this script." },
    ]],
    ["GM_info.script", [
        { label: "name", type: "property", detail: "string" },
        { label: "namespace", type: "property", detail: "string" },
        { label: "version", type: "property", detail: "string" },
        { label: "description", type: "property", detail: "string" },
        { label: "author", type: "property", detail: "string" },
        { label: "homepage", type: "property", detail: "string" },
        { label: "homepageURL", type: "property", detail: "string" },
        { label: "supportURL", type: "property", detail: "string" },
        { label: "downloadURL", type: "property", detail: "string" },
        { label: "updateURL", type: "property", detail: "string" },
        { label: "icon", type: "property", detail: "string" },
        { label: "matches", type: "property", detail: "string[]" },
        { label: "excludeMatches", type: "property", detail: "string[]" },
        { label: "includes", type: "property", detail: "string[]" },
        { label: "excludes", type: "property", detail: "string[]" },
        { label: "resources", type: "property", detail: "Record<string, string>" },
        { label: "runAt", type: "property", detail: "string" },
        { label: "noframes", type: "property", detail: "boolean" },
        { label: "grant", type: "property", detail: "string[]" },
        { label: "injectInto", type: "property", detail: "string" },
        { label: "unwrap", type: "property", detail: "boolean" },
    ]],
    ["GM_info.platform", [
        { label: "os", type: "property", detail: "string" },
        { label: "arch", type: "property", detail: "string" },
        { label: "browserName", type: "property", detail: "string" },
        { label: "browserVersion", type: "property", detail: "string" },
    ]],
    ["GM_cookie", [
        {
            label: "list",
            type: "method",
            detail: "(details: GMCookieListDetails, callback?: (cookies, error) => void) => Promise<GMCookie[]>",
            info: "Lists cookies matching the given filter details.",
        },
        {
            label: "set",
            type: "method",
            detail: "(details: GMCookieSetDetails, callback?: (error) => void) => Promise<void>",
            info: "Sets a cookie with the specified attributes.",
        },
        {
            label: "delete",
            type: "method",
            detail: "(details: GMCookieDeleteDetails, callback?: (error) => void) => Promise<void>",
            info: "Deletes a cookie matching name and url/domain.",
        },
    ]],
]);

export function gmCompletionSource(context) {
    const pathInfo = completionPath(context);
    if (!pathInfo) return;

    if (pathInfo.path.length === 0) {
        if (!context.explicit && pathInfo.name.length === 0) return;
        return {
            from: context.pos - pathInfo.name.length,
            options: GM_ROOT_COMPLETIONS,
            validFor: IDENTIFIER_PATTERN,
        };
    }

    const memberKey = pathInfo.path.join(".");
    const memberOptions = GM_MEMBER_COMPLETIONS.get(memberKey);
    if (!memberOptions) return;

    return {
        from: context.pos - pathInfo.name.length,
        options: memberOptions,
        validFor: IDENTIFIER_PATTERN,
    };
}
