/**
 * Execution timing for a userscript (`@run-at`).
 */
export type ZMScriptRunAt =
    | "document-start"
    | "document-end"
    | "document-idle";

/**
 * Execution world for a userscript (`@inject-into`).
 */
export type ZMScriptInjectInto =
    | "page"
    | "auto"
    | "content"
    | "userscript";

/**
 * Download strategy configured for `GM_download`.
 */
export type ZMDownloadMode = "browser" | "native";

/**
 * Browser and operating system environment metadata exposed via `GM_info.platform`.
 */
export interface ZMPlatformInfo {
    arch: string;
    browserName: string;
    browserVersion: string;
    os: string;
    mobile?: boolean;
    fullVersionList?: Array<{ brand: string; version: string }>;
}

/**
 * Per-script rule overrides configured in the Zenmonkey editor.
 */
export interface ZMScriptOptions {
    check_for_updates: boolean;
    inject_into: ZMScriptInjectInto | null;
    noframes: boolean | null;
    run_at: ZMScriptRunAt | null;
    override: {
        merge_excludes: boolean;
        merge_includes: boolean;
        merge_matches: boolean;
        merge_exclude_matches: boolean;
        use_excludes: string[];
        use_includes: string[];
        use_matches: string[];
        use_exclude_matches: string[];
    };
}

/**
 * Parsed metadata of the running userscript (`GM_info.script`).
 */
export interface ZMScriptMeta {
    antifeature?: string[];
    author?: string;
    compatible?: string[];
    connect?: string[];
    description: string;
    downloadURL?: string;
    excludeMatches: string[];
    excludes: string[];
    grant: string[];
    homepage?: string;
    homepageURL?: string;
    icon?: string;
    includes: string[];
    matches: string[];
    name: string;
    namespace: string;
    noframes: boolean;
    options: ZMScriptOptions;
    require: string[];
    resources: Record<string, string>;
    "run-at": ZMScriptRunAt;
    supportURL?: string;
    unwrap: boolean;
    updateURL?: string;
    version: string;
}

/**
 * Runtime and script metadata exposed via `GM_info` and `GM.info`.
 */
export interface ZMInfo {
    downloadMode: ZMDownloadMode;
    isIncognito: boolean;
    platform: ZMPlatformInfo;
    script: ZMScriptMeta;
    scriptHandler: "Zenmonkey";
    scriptMetaStr: string;
    scriptUpdateURL?: string;
    scriptWillUpdate: boolean;
    userAgent: string;
    userAgentData?: {
        brands: Array<{ brand: string; version: string }>;
        mobile: boolean;
        platform: string;
        getHighEntropyValues: (hints: string[]) => Promise<Record<string, unknown>>;
    };
    uuid: string;
    version: string;
}

/**
 * JSON-serializable value supported by `GM_getValue` / `GM_setValue`.
 */
export type ZMValue = string | number | boolean | null | ZMValue[] | { [key: string]: ZMValue };

/**
 * Callback invoked when a stored value changes (`GM_addValueChangeListener`).
 */
export type ZMValueChangeCallback<T = unknown> = (
    name: string,
    oldValue: T | undefined,
    newValue: T | undefined,
    remote: boolean,
) => void;

/**
 * Options for `GM_addStyle` and `GM.addStyle`.
 */
export interface ZMStyleOptions {
    /** Inject via `browser.scripting.insertCSS` with `"USER"` or `"AUTHOR"` origin. */
    origin?: "USER" | "AUTHOR";
}

/**
 * Handle returned by `GM_addStyle` / `GM.addStyle` to remove injected styles.
 */
export interface ZMStyleHandle {
    remove: () => void | Promise<void>;
}

/**
 * Options for `GM_openInTab` and `GM.openInTab`.
 */
export interface ZMOpenInTabOptions {
    /** Focus the newly opened tab (default `true`). */
    active?: boolean;
    /** Insert next to the opener tab (default `true`). */
    insert?: boolean;
    /** Pin the opened tab. */
    pinned?: boolean;
    /** Firefox container index (`0` for default container). */
    container?: number;
}

/**
 * Control object returned by `GM_openInTab` and `GM.openInTab`.
 */
export interface ZMOpenedTab {
    closed: boolean;
    close: () => void;
    onclose?: (() => void) | null;
}

/**
 * Options for `GM_notification` and `GM.notification`.
 */
export interface ZMNotificationOptions {
    text: string;
    title?: string;
    image?: string;
    tag?: string;
    silent?: boolean;
    zombieTimeout?: number;
    zombieUrl?: string;
    onclick?: () => void;
    ondone?: () => void;
}

/**
 * Options for `GM_registerMenuCommand` and `GM.registerMenuCommand`.
 */
export interface ZMMenuCommandOptions {
    id?: string;
    title?: string;
    autoClose?: boolean;
    accessKey?: string;
}

/**
 * Response object passed to `GM_xmlhttpRequest` callbacks.
 */
export interface ZMRequestResponse<T = unknown> {
    finalUrl: string;
    readyState: number;
    status: number;
    statusText: string;
    responseHeaders: string;
    response: T;
    responseText: string;
    responseXML: Document | null;
    context?: unknown;
}

/**
 * Progress event object passed to `GM_xmlhttpRequest` and `GM_download`.
 */
export interface ZMProgressResponse<T = unknown> extends ZMRequestResponse<T> {
    lengthComputable: boolean;
    loaded: number;
    total: number;
}

/**
 * Request configuration for `GM_xmlhttpRequest` and `GM.xmlHttpRequest`.
 */
export interface ZMRequestDetails<T = unknown> {
    url: string;
    method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH" | "HEAD" | "OPTIONS" | string;
    headers?: Record<string, string>;
    data?: string | Blob | FormData | URLSearchParams | ArrayBuffer | ArrayBufferView;
    user?: string;
    password?: string;
    timeout?: number;
    responseType?: "text" | "json" | "blob" | "arraybuffer" | "document";
    overrideMimeType?: string;
    anonymous?: boolean;
    nocache?: boolean;
    context?: unknown;
    onload?: (response: ZMRequestResponse<T>) => void;
    onerror?: (response: ZMRequestResponse<T>) => void;
    onabort?: (response: ZMRequestResponse<T>) => void;
    ontimeout?: (response: ZMRequestResponse<T>) => void;
    onprogress?: (response: ZMProgressResponse<T>) => void;
    onloadstart?: (response: ZMRequestResponse<T>) => void;
    onloadend?: (response: ZMRequestResponse<T>) => void;
    onreadystatechange?: (response: ZMRequestResponse<T>) => void;
}

/**
 * Control handle returned by `GM_xmlhttpRequest` and `GM_download`.
 */
export interface ZMRequestHandle {
    abort: () => void;
}

/**
 * Options for `GM_setClipboard` and `GM.setClipboard`.
 */
export interface ZMClipboardOptions {
    type?: string;
    mimetype?: string;
    onSuccess?: () => void;
    onError?: (error: Error) => void;
}

/**
 * Options for `GM_download` and `GM.download`.
 */
export interface ZMDownloadDetails {
    url: string | Blob;
    name: string;
    headers?: Record<string, string>;
    saveAs?: boolean;
    timeout?: number;
    conflictAction?: "uniquify" | "overwrite" | "prompt";
    onload?: (response?: ZMRequestResponse) => void;
    onerror?: (error: { error?: string; statusText?: string; details?: unknown }) => void;
    onprogress?: (progress: ZMProgressResponse) => void;
    ontimeout?: () => void;
    onabort?: () => void;
}

/**
 * Handle returned by `GM_download` and `GM.download`, supporting both `abort()` and `Promise` awaiting.
 */
export interface ZMDownloadHandle extends ZMRequestHandle, PromiseLike<ZMRequestResponse | void> {}

/**
 * Cookie representation returned by `GM_cookie.list`.
 */
export interface ZMCookie {
    domain: string;
    expirationDate?: number;
    hostOnly: boolean;
    httpOnly: boolean;
    name: string;
    path: string;
    sameSite: "no_restriction" | "lax" | "strict" | "unspecified";
    secure: boolean;
    session: boolean;
    storeId: string;
    value: string;
}

/**
 * Filter criteria for `GM_cookie.list`.
 */
export interface ZMCookieListDetails {
    url?: string;
    domain?: string;
    name?: string;
    path?: string;
    secure?: boolean;
    session?: boolean;
    storeId?: string;
}

/**
 * Parameters for `GM_cookie.set`.
 */
export interface ZMCookieSetDetails {
    url?: string;
    name: string;
    value: string;
    domain?: string;
    path?: string;
    secure?: boolean;
    httpOnly?: boolean;
    sameSite?: "no_restriction" | "lax" | "strict" | "unspecified";
    expirationDate?: number;
    storeId?: string;
}

/**
 * Parameters for `GM_cookie.delete`.
 */
export interface ZMCookieDeleteDetails {
    url?: string;
    name: string;
    storeId?: string;
}

/**
 * Cookie API exposed on `GM_cookie` and `GM.cookie`.
 */
export interface ZMCookieNamespace {
    list: (details?: ZMCookieListDetails, callback?: (cookies: ZMCookie[], error?: string) => void) => Promise<ZMCookie[]>;
    set: (details: ZMCookieSetDetails, callback?: (error?: string) => void) => Promise<void>;
    delete: (details: ZMCookieDeleteDetails, callback?: (error?: string) => void) => Promise<void>;
}

/**
 * Event payload dispatched when `@grant window.onurlchange` is active.
 */
export interface ZMUrlChangeEvent extends Event {
    url: string;
}

/**
 * Modern Promise-based `GM.*` API namespace (`@grant GM` or individual `GM.<method>`).
 */
export interface ZMNamespace {
    readonly info: ZMInfo;
    readonly cookie: ZMCookieNamespace;
    log: (...args: unknown[]) => Promise<void>;
    getValue: <T = unknown>(key: string, defaultValue?: T) => Promise<T>;
    getValues: <T extends Record<string, unknown> = Record<string, unknown>>(keysOrDefaults?: string[] | T) => Promise<T>;
    setValue: (key: string, value: unknown) => Promise<void>;
    setValues: (entries: Record<string, unknown>) => Promise<void>;
    deleteValue: (key: string) => Promise<void>;
    deleteValues: (keys: string[]) => Promise<void>;
    listValues: () => Promise<string[]>;
    addValueChangeListener: <T = unknown>(key: string, callback: ZMValueChangeCallback<T>) => Promise<string>;
    removeValueChangeListener: (listenerId: string) => Promise<void>;
    addElement: <K extends keyof HTMLElementTagNameMap>(
        parentOrTag: Element | K | string,
        tagOrAttributes?: K | string | Record<string, unknown>,
        attributes?: Record<string, unknown>,
    ) => Promise<HTMLElement>;
    addStyle: (css: string, options?: ZMStyleOptions) => Promise<ZMStyleHandle>;
    openInTab: (url: string, options?: ZMOpenInTabOptions | boolean) => Promise<ZMOpenedTab>;
    registerMenuCommand: (title: string, onClick?: (event?: Event) => void, options?: ZMMenuCommandOptions) => Promise<string>;
    unregisterMenuCommand: (idOrTitle: string) => Promise<void>;
    getResourceText: (name: string) => Promise<string>;
    getResourceURL: (name: string, isBlobUrl?: boolean) => Promise<string>;
    notification: (
        textOrOptions: string | ZMNotificationOptions,
        title?: string,
        image?: string,
        onclick?: () => void,
    ) => Promise<{ remove: () => void }>;
    setClipboard: (data: string, infoOrMimeType?: string | ZMClipboardOptions, cb?: () => void) => Promise<void>;
    xmlHttpRequest: <T = unknown>(details: ZMRequestDetails<T>) => ZMRequestHandle;
    download: (urlOrDetails: string | Blob | ZMDownloadDetails, name?: string) => ZMDownloadHandle;
}

declare global {
    /** Direct reference to the page `window` (`wrappedJSObject` on Firefox). */
    const unsafeWindow: Window;

    /** Script metadata and Zenmonkey environment information. */
    const GM_info: ZMInfo;

    /** Promise-based `GM.*` API namespace. */
    const GM: ZMNamespace;

    /** Cookie management API (`@grant GM_cookie`). */
    const GM_cookie: ZMCookieNamespace;

    /** Log messages to console and Zenmonkey's Logs viewer when enabled. */
    function GM_log(...args: unknown[]): void;

    /** Read a persisted value for the current script. */
    function GM_getValue<T = unknown>(key: string, defaultValue?: T): T;

    /** Read multiple persisted values for the current script. */
    function GM_getValues<T extends Record<string, unknown> = Record<string, unknown>>(keysOrDefaults?: string[] | T): T;

    /** Persist a value for the current script. */
    function GM_setValue(key: string, value: unknown): void;

    /** Persist multiple key/value pairs for the current script. */
    function GM_setValues(entries: Record<string, unknown>): void;

    /** Delete a persisted value by key. */
    function GM_deleteValue(key: string): void;

    /** Delete multiple persisted values by key. */
    function GM_deleteValues(keys: string[]): void;

    /** List all stored keys for the current script. */
    function GM_listValues(): string[];

    /** Subscribe to changes on a stored key and return a listener ID. */
    function GM_addValueChangeListener<T = unknown>(key: string, callback: ZMValueChangeCallback<T>): string;

    /** Unsubscribe a value change listener by ID. */
    function GM_removeValueChangeListener(listenerId: string): void;

    /** Inject CSS into the page or via `browser.scripting.insertCSS`. */
    function GM_addStyle(css: string, options?: ZMStyleOptions): ZMStyleHandle;

    /** Create and append a DOM element, bypassing page CSP when needed. */
    function GM_addElement<K extends keyof HTMLElementTagNameMap>(
        parentOrTag: Element | K | string,
        tagOrAttributes?: K | string | Record<string, unknown>,
        attributes?: Record<string, unknown>,
    ): HTMLElement;

    /** Open a URL in a new tab and return a control handle. */
    function GM_openInTab(url: string, options?: ZMOpenInTabOptions | boolean): ZMOpenedTab;

    /** Display a desktop notification. */
    function GM_notification(
        textOrOptions: string | ZMNotificationOptions,
        title?: string,
        image?: string,
        onclick?: () => void,
    ): { remove: () => void };

    /** Write text or typed data to the clipboard (uses callbacks; use `GM.setClipboard` for a Promise). */
    function GM_setClipboard(data: string, infoOrMimeType?: string | ZMClipboardOptions, cb?: () => void): void;

    /** Perform a cross-origin HTTP request. */
    function GM_xmlhttpRequest<T = unknown>(details: ZMRequestDetails<T>): ZMRequestHandle;

    /** Download a URL or `Blob` to the user's Downloads folder (uses callbacks; use `GM.download` for a Promise). */
    function GM_download(urlOrDetails: string | Blob | ZMDownloadDetails, name?: string): ZMRequestHandle;

    /** Register or dynamically update a command in the Zenmonkey popup menu. */
    function GM_registerMenuCommand(
        title: string,
        onClick?: (event?: Event) => void,
        options?: ZMMenuCommandOptions,
    ): string;

    /** Unregister a popup menu command by ID or title. */
    function GM_unregisterMenuCommand(idOrTitle: string): void;

    /** Read a pre-fetched `@resource` as decoded text. */
    function GM_getResourceText(name: string): string;

    /** Get a Data URL or Blob URL for a pre-fetched `@resource`. */
    function GM_getResourceURL(name: string, isBlobUrl?: boolean): string;

    interface Window {
        /** Assigned or initialized to `null` when `@grant window.onurlchange` is active. */
        onurlchange?: ((info: { url: string }) => void) | null;
        addEventListener(
            type: "urlchange",
            listener: (event: ZMUrlChangeEvent) => void,
            options?: boolean | AddEventListenerOptions,
        ): void;
    }
}
