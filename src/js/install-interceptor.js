import logger from "./logger.js";

const SUPPORTED_PROTOCOLS = new Set(["http:", "https:"]);
const recentRedirects = new Map();
const REDIRECT_DEDUP_MS = 1500;

export function isUserScriptUrl(rawUrl) {
    if (typeof rawUrl !== "string" || !rawUrl) return false;
    try {
        const parsed = new URL(rawUrl);
        return SUPPORTED_PROTOCOLS.has(parsed.protocol)
            && parsed.pathname.toLowerCase().endsWith(".user.js");
    } catch {
        return false;
    }
}

export function buildInstallUrl(scriptUrl, runtimeApi = browser.runtime) {
    return runtimeApi.getURL(`install.html?url=${encodeURIComponent(scriptUrl)}`);
}

function wasRecentlyRedirected(tabId, url) {
    const previous = recentRedirects.get(tabId);
    if (!previous) return false;
    return previous.url === url && (Date.now() - previous.at) < REDIRECT_DEDUP_MS;
}

export async function redirectToInstaller(tabId, url, tabsApi = browser.tabs, runtimeApi = browser.runtime) {
    if (typeof tabId !== "number" || tabId < 0 || !isUserScriptUrl(url)) return false;
    if (wasRecentlyRedirected(tabId, url)) return false;

    recentRedirects.set(tabId, { url, at: Date.now() });
    const installUrl = buildInstallUrl(url, runtimeApi);
    await tabsApi.update(tabId, { url: installUrl });
    logger.info("installer", "install.redirect", "Redirected .user.js URL to installer", { tabId, url }).catch(() => {});
    return true;
}

export async function handleBeforeNavigate(details, tabsApi = browser.tabs, runtimeApi = browser.runtime) {
    if (!details || details.frameId !== 0) return false;
    return redirectToInstaller(details.tabId, details.url, tabsApi, runtimeApi);
}

export async function handleTabUpdated(tabId, changeInfo, tab, tabsApi = browser.tabs, runtimeApi = browser.runtime) {
    const candidateUrl = changeInfo?.url ?? (changeInfo?.status === "loading" ? tab?.url : undefined);
    if (!candidateUrl) return false;
    return redirectToInstaller(tabId, candidateUrl, tabsApi, runtimeApi);
}

export function resetRedirectHistory() {
    recentRedirects.clear();
}
