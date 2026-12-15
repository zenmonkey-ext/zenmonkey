import { isLoggingEnabled, observeLoggingEnabled } from "./states/settings.js";

export const LOGS_STORAGE_KEY = "zenmonkey:logs";
export const MAX_LOG_ENTRIES = 250;

const VALID_LEVELS = new Set(["debug", "info", "warn", "error"]);

function normalizeLevel(level) {
    return VALID_LEVELS.has(level) ? level : "info";
}

function createEntry({ level = "info", source = "worker", event = "log", message = "", details } = {}) {
    const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ts: new Date().toISOString(),
        level: normalizeLevel(level),
        source: String(source || "worker"),
        event: String(event || "log"),
        message: String(message ?? ""),
    };
    if (details !== undefined) {
        entry.details = details;
    }
    return entry;
}

function mirrorToConsole(entry) {
    const prefix = `[zenmonkey:${entry.source}] ${entry.event}: ${entry.message}`;
    if (entry.level === "error") {
        console.error(prefix, entry.details ?? "");
    } else if (entry.level === "warn") {
        console.warn(prefix, entry.details ?? "");
    } else {
        console.debug(prefix, entry.details ?? "");
    }
}

export function createLogger({ storage, getEnabled, maxEntries = MAX_LOG_ENTRIES } = {}) {
    let enabled = false;
    let initialized = false;
    let writeQueue = Promise.resolve();

    const resolveStorage = () => storage ?? browser.storage.local;

    const ensureEnabledLoaded = async () => {
        if (initialized) return enabled;
        enabled = getEnabled ? await getEnabled() : await isLoggingEnabled(resolveStorage());
        initialized = true;
        return enabled;
    };

    const setEnabledCache = (next) => {
        enabled = Boolean(next);
        initialized = true;
    };

    const getLogs = async () => {
        const data = await resolveStorage().get(LOGS_STORAGE_KEY);
        return Array.isArray(data[LOGS_STORAGE_KEY]) ? data[LOGS_STORAGE_KEY] : [];
    };

    const clearLogs = async () => {
        writeQueue = writeQueue.then(() => resolveStorage().set({ [LOGS_STORAGE_KEY]: [] }));
        await writeQueue;
    };

    const append = async (payload) => {
        const active = await ensureEnabledLoaded();
        if (!active) return;

        const entry = createEntry(payload);
        mirrorToConsole(entry);

        writeQueue = writeQueue.then(async () => {
            if (!enabled) return;
            const current = await getLogs();
            const next = [...current, entry].slice(-maxEntries);
            await resolveStorage().set({ [LOGS_STORAGE_KEY]: next });
        });

        await writeQueue;
        return entry;
    };

    return {
        async init() {
            await ensureEnabledLoaded();
            if (!getEnabled) {
                observeLoggingEnabled((next) => setEnabledCache(next));
            }
            return enabled;
        },
        setEnabledCache,
        isEnabled: () => enabled,
        getLogs,
        clearLogs,
        log: append,
        debug: (source, event, message, details) => append({ level: "debug", source, event, message, details }),
        info: (source, event, message, details) => append({ level: "info", source, event, message, details }),
        warn: (source, event, message, details) => append({ level: "warn", source, event, message, details }),
        error: (source, event, message, details) => append({ level: "error", source, event, message, details }),
    };
}

const logger = createLogger();

export function initLogger() {
    return logger.init();
}

export function getLogs(storage = browser.storage.local) {
    return storage.get(LOGS_STORAGE_KEY).then((data) => Array.isArray(data[LOGS_STORAGE_KEY]) ? data[LOGS_STORAGE_KEY] : []);
}

export function clearLogs(storage = browser.storage.local) {
    return storage.set({ [LOGS_STORAGE_KEY]: [] });
}

export function observeLogs(onChange) {
    browser.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local" || !Object.hasOwn(changes, LOGS_STORAGE_KEY)) return;
        const next = Array.isArray(changes[LOGS_STORAGE_KEY].newValue) ? changes[LOGS_STORAGE_KEY].newValue : [];
        Promise.resolve(onChange(next)).catch((error) => console.error("[logger] observer failed", error));
    });
}

export default logger;
