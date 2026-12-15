import { parseMetadata } from "./metadata/parser.js";
import { getUiSettings } from "./states/settings.js";
import logger from "./logger.js";

export const UPDATE_ALARM_NAME = "zenmonkey:autoUpdate";
const LAST_UPDATE_CHECK_KEY = "zenmonkey:lastUpdateCheckAt";
const DAILY_INTERVAL_MINUTES = 24 * 60;
const DAILY_INTERVAL_MS = DAILY_INTERVAL_MINUTES * 60 * 1000;

function toVersionPart(part) {
    return /^\d+$/.test(part) ? Number(part) : part;
}

function parseVersionTokens(version) {
    if (typeof version !== "string") return;
    const trimmed = version.trim().replace(/^v/i, "");
    if (!trimmed) return;
    const [core, pre = ""] = trimmed.split("-", 2);
    return {
        coreParts: core.split(".").map(toVersionPart),
        preParts: pre ? pre.split(".").map(toVersionPart) : [],
    };
}

function compareToken(a, b) {
    if (typeof a === "number" && typeof b === "number") return Math.sign(a - b);
    if (typeof a === "number") return 1;
    if (typeof b === "number") return -1;
    return String(a).localeCompare(String(b));
}

function comparePartArrays(remoteParts, localParts, fallbackValue) {
    const maxLength = Math.max(remoteParts.length, localParts.length);
    for (let i = 0; i < maxLength; i += 1) {
        const r = remoteParts[i] ?? fallbackValue;
        const l = localParts[i] ?? fallbackValue;
        if (r === undefined && l !== undefined) return -1;
        if (l === undefined && r !== undefined) return 1;
        const diff = compareToken(r, l);
        if (diff !== 0) return diff;
    }
    return 0;
}

export function compareVersions(remoteVersion, localVersion) {
    const remote = parseVersionTokens(remoteVersion);
    if (!remote) return 0;
    const local = parseVersionTokens(localVersion);
    if (!local) return 1;

    const coreDiff = comparePartArrays(remote.coreParts, local.coreParts, 0);
    if (coreDiff !== 0) return coreDiff;

    if (remote.preParts.length === 0 && local.preParts.length > 0) return 1;
    if (remote.preParts.length > 0 && local.preParts.length === 0) return -1;
    return comparePartArrays(remote.preParts, local.preParts);
}

async function fetchText(url, fetchImpl) {
    const response = await fetchImpl(url, { cache: "no-store" });
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} fetching ${url}`);
    }
    return response.text();
}

function notifyUpdatedScripts(updatedScripts) {
    if (typeof browser === "undefined" || updatedScripts.length === 0 || !browser.notifications) return;
    const summary = updatedScripts
        .map((item) => `${item.name} (${item.toVersion})`)
        .join(", ");
    browser.notifications.create({
        type: "basic",
        title: `Zenmonkey updated ${updatedScripts.length} script${updatedScripts.length === 1 ? "" : "s"}`,
        message: summary,
    }).catch(() => {});
}

async function updateSingleScript(record, store, fetchImpl) {
    const checkUrl = record.metadata.updateURL || record.metadata.downloadURL;
    const downloadUrl = record.metadata.downloadURL || record.metadata.updateURL;
    const checkSource = await fetchText(checkUrl, fetchImpl);
    const { metadata: remoteMeta } = parseMetadata(checkSource);

    if (!remoteMeta.version || compareVersions(remoteMeta.version, record.metadata.version ?? "") <= 0) {
        return;
    }

    const nextCode = downloadUrl === checkUrl
        ? checkSource
        : await fetchText(downloadUrl, fetchImpl);

    const parsedDownload = parseMetadata(nextCode);
    if (parsedDownload.errors.length > 0) {
        return { error: parsedDownload.errors[0] };
    }

    await store.update(record.id, { code: nextCode });
    return {
        updated: {
            id: record.id,
            name: parsedDownload.metadata.name || record.metadata.name || record.id,
            fromVersion: record.metadata.version ?? "",
            toVersion: parsedDownload.metadata.version ?? remoteMeta.version,
        },
    };
}

export async function checkScriptUpdates({
    scriptIds,
    onlyEnabled,
    notify = false,
    storage = browser.storage.local,
    scriptsStore,
    fetchImpl = fetch,
} = {}) {
    let store = scriptsStore;
    if (!store) {
        const mod = await import("./states/scripts.js");
        store = mod.default;
    }
    const settings = await getUiSettings(storage);
    const idFilter = Array.isArray(scriptIds) ? new Set(scriptIds) : undefined;
    const filterEnabled = onlyEnabled ?? (idFilter ? false : settings.updateOnlyEnabled);
    const allScripts = await store.list();

    const candidates = allScripts.filter((record) => {
        if (idFilter && !idFilter.has(record.id)) return false;
        if (filterEnabled && !record.enabled) return false;
        return Boolean(record.metadata?.updateURL || record.metadata?.downloadURL);
    });

    let checked = 0;
    const updatedScripts = [];
    const errors = [];

    for (const record of candidates) {
        checked += 1;
        try {
            const outcome = await updateSingleScript(record, store, fetchImpl);
            if (outcome?.error) {
                errors.push({ id: record.id, name: record.metadata.name, error: outcome.error });
            } else if (outcome?.updated) {
                updatedScripts.push(outcome.updated);
            }
        } catch (error) {
            errors.push({
                id: record.id,
                name: record.metadata?.name ?? record.id,
                error: error instanceof Error ? error.message : String(error),
            });
        }
    }

    const updated = updatedScripts.length;
    const checkedAt = Date.now();
    await storage.set({ [LAST_UPDATE_CHECK_KEY]: checkedAt });
    if (notify) notifyUpdatedScripts(updatedScripts);
    logger.info("updater", "updater.check", `Checked ${checked} script(s): ${updated} updated, ${errors.length} error(s)`, {
        updatedScripts,
        errors,
    }).catch(() => {});
    return { checked, updated, updatedScripts, errors, checkedAt };
}

export async function syncUpdateAlarm(settings, alarms = browser.alarms) {
    if (!alarms) return;
    if (settings.updateCheckInterval === "daily") {
        const existing = await alarms.get(UPDATE_ALARM_NAME);
        if (!existing || existing.periodInMinutes !== DAILY_INTERVAL_MINUTES) {
            alarms.create(UPDATE_ALARM_NAME, { periodInMinutes: DAILY_INTERVAL_MINUTES });
        }
        return;
    }
    await alarms.clear(UPDATE_ALARM_NAME);
}

export async function runScheduledUpdateIfDue(storage = browser.storage.local) {
    const settings = await getUiSettings(storage);
    if (settings.updateCheckInterval !== "daily") return false;
    const stored = await storage.get(LAST_UPDATE_CHECK_KEY);
    const lastCheck = stored[LAST_UPDATE_CHECK_KEY] ?? 0;
    if (Date.now() - lastCheck < DAILY_INTERVAL_MS) return false;
    await checkScriptUpdates({ storage, notify: true });
    return true;
}
