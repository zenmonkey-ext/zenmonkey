if (typeof browser === "undefined" && typeof chrome !== "undefined") {
    Object.defineProperty(globalThis, "browser", {
        configurable: true,
        writable: true,
        value: chrome,
    });
}
