import scripts from "./js/states/scripts.js";
import { fetchFaviconDataUrl, PENDING_TEMPLATE_CONTEXT_KEY } from "./js/script-template.js";
import { getUiSettings, isExtensionEnabled, observeExtensionEnabled, observeUiSettings, setExtensionEnabled } from "./js/states/settings.js";
import { initUiPreferences } from "./js/ui-preferences.js";
import { hasUserScriptsPermission, observeUserScriptsPermission, requestUserScriptsPermission } from "./js/user-scripts-permission.js";
import { classifyTabMatches } from "./js/userscript-runner.js";

const elements = {
    popup: document.querySelector("[data-popup]"),
    host: document.querySelector("[data-host]"),
    globalToggle: document.querySelector("[data-global-toggle]"),
    newScript: document.querySelector("[data-new-script]"),
    openDashboard: document.querySelector("[data-open-dashboard]"),
    permissionBar: document.querySelector("[data-permission-bar]"),
    permissionFix: document.querySelector("[data-permission-fix]"),
    pausedBanner: document.querySelector("[data-paused-banner]"),
    popupBody: document.querySelector(".popup-body"),
    pageCount: document.querySelector("[data-page-count]"),
    pageList: document.querySelector("[data-page-list]"),
    emptyState: document.querySelector("[data-empty-state]"),
    framesSection: document.querySelector("[data-frames-section]"),
    framesCount: document.querySelector("[data-frames-count]"),
    framesList: document.querySelector("[data-frames-list]"),
    rowTemplate: document.querySelector("[data-popup-row]"),
    commandTemplate: document.querySelector("[data-command-row]"),
};

const state = {
    tabId: undefined,
    topUrl: "",
    topTitle: "",
    topFavIconUrl: "",
    frameUrls: [],
    globalEnabled: true,
    blacklist: [],
    records: [],
    commandsByScript: new Map(),
};

function isInspectableUrl(url) {
    return typeof url === "string" && /^(https?|file|ftp):/i.test(url);
}

function formatHost(url) {
    if (!isInspectableUrl(url)) return "Restricted page";
    try {
        const parsed = new URL(url);
        return parsed.host || parsed.protocol.replace(":", "");
    } catch {
        return "Current tab";
    }
}

function closeAllMenus(exceptMenu) {
    for (const menu of document.querySelectorAll("[data-row-menu]")) {
        if (menu === exceptMenu) continue;
        menu.hidden = true;
        const trigger = menu.parentElement?.querySelector("[data-row-more]");
        if (trigger) trigger.setAttribute("aria-expanded", "false");
    }
}

function positionMenu(menu, anchor) {
    const gap = 4;
    const margin = 8;
    const anchorRect = anchor.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const spaceBelow = window.innerHeight - anchorRect.bottom - gap - margin;
    const spaceAbove = anchorRect.top - gap - margin;

    const top = spaceBelow < menuRect.height && spaceAbove >= menuRect.height
        ? anchorRect.top - menuRect.height - gap
        : Math.max(margin, Math.min(anchorRect.bottom + gap, window.innerHeight - menuRect.height - margin));

    const right = Math.max(margin, window.innerWidth - anchorRect.right);
    menu.style.top = `${Math.round(top)}px`;
    menu.style.right = `${Math.round(right)}px`;
}

async function openDashboard(hash = "") {
    const baseUrl = browser.runtime.getURL("dashboard.html");
    const targetUrl = hash ? `${baseUrl}#${hash}` : baseUrl;
    const tabs = await browser.tabs.query({ url: `${baseUrl}*` }).catch(() => []);

    if (tabs.length > 0) {
        const existing = tabs[0];
        await browser.tabs.update(existing.id, { url: targetUrl, active: true });
        if (existing.windowId !== undefined) {
            await browser.windows?.update?.(existing.windowId, { focused: true }).catch(() => {});
        }
    } else {
        await browser.tabs.create({ url: targetUrl });
    }

    window.close();
}

function renderGlobalState() {
    elements.globalToggle.checked = state.globalEnabled;
    elements.popup.classList.toggle("is-paused", !state.globalEnabled);
    elements.pausedBanner.hidden = state.globalEnabled;
}

function renderPermissionState(allowed) {
    if (!elements.permissionBar) return;
    elements.permissionBar.hidden = allowed;
}

function buildCommandItem(command) {
    const fragment = elements.commandTemplate.content.cloneNode(true);
    const item = fragment.querySelector(".command-item");
    const button = fragment.querySelector("[data-command-btn]");
    const label = fragment.querySelector("[data-command-label]");

    label.textContent = command.caption;
    if (command.title) button.title = command.title;

    button.addEventListener("click", async (event) => {
        const eventData = {
            type: event.type,
            button: event.button,
            shiftKey: event.shiftKey,
            ctrlKey: event.ctrlKey,
            altKey: event.altKey,
            metaKey: event.metaKey,
        };
        await browser.runtime.sendMessage({ type: "runMenuCommand", key: command.key, event: eventData });
        if (command.autoClose !== false) window.close();
    });

    return item;
}

function buildRow(record) {
    const fragment = elements.rowTemplate.content.cloneNode(true);
    const item = fragment.querySelector(".script-item");
    const row = fragment.querySelector(".script-row");
    const toggle = fragment.querySelector("[data-row-toggle]");
    const name = fragment.querySelector("[data-row-name]");
    const meta = fragment.querySelector("[data-row-meta]");
    const codeButton = fragment.querySelector("[data-row-code]");
    const moreButton = fragment.querySelector("[data-row-more]");
    const menu = fragment.querySelector("[data-row-menu]");
    const removeButton = fragment.querySelector("[data-row-remove]");
    const commandsList = fragment.querySelector("[data-row-commands]");

    const title = record.metadata.name?.trim() || "Untitled script";
    row.classList.toggle("is-disabled", !record.enabled);
    toggle.checked = record.enabled;
    toggle.setAttribute("aria-label", `${record.enabled ? "Disable" : "Enable"} ${title}`);
    name.textContent = title;

    if (record.errors.length > 0) {
        meta.textContent = `${record.errors.length} metadata error${record.errors.length === 1 ? "" : "s"}`;
        meta.classList.add("is-error");
    } else {
        meta.textContent = record.metadata.version ? `v${record.metadata.version}` : "";
    }

    toggle.addEventListener("change", async () => {
        await scripts.setEnabled(record.id, toggle.checked);
    });

    row.addEventListener("click", (event) => {
        if (event.target.closest(".switch, .row-actions")) return;
        toggle.click();
    });

    codeButton.addEventListener("click", () => openDashboard(`script/${record.id}`));

    let armed = false;
    let resetTimer;
    const resetRemove = () => {
        armed = false;
        removeButton.textContent = "Remove";
        if (resetTimer) clearTimeout(resetTimer);
    };

    moreButton.addEventListener("click", (event) => {
        event.stopPropagation();
        const opening = menu.hidden;
        closeAllMenus(menu);
        resetRemove();
        menu.hidden = !opening;
        moreButton.setAttribute("aria-expanded", String(opening));
        if (opening) positionMenu(menu, moreButton);
    });

    removeButton.addEventListener("click", async (event) => {
        event.stopPropagation();
        if (!armed) {
            armed = true;
            removeButton.textContent = "Remove?";
            resetTimer = setTimeout(resetRemove, 3500);
            return;
        }
        resetRemove();
        menu.hidden = true;
        await scripts.remove(record.id);
    });

    const scriptCommands = state.commandsByScript.get(record.id) ?? [];
    if (scriptCommands.length > 0) {
        commandsList.hidden = false;
        commandsList.replaceChildren(...scriptCommands.map((command) => buildCommandItem(command)));
    }

    return item;
}

function renderLists() {
    const byName = (a, b) => (a.metadata.name ?? "").localeCompare(b.metadata.name ?? "");
    const { pageScripts, frameScripts } = classifyTabMatches(state.records, state.topUrl, state.frameUrls, state.blacklist);

    elements.host.textContent = formatHost(state.topUrl);
    elements.pageCount.textContent = String(pageScripts.length);
    elements.pageList.replaceChildren(...pageScripts.toSorted(byName).map((record) => buildRow(record)));

    if (!isInspectableUrl(state.topUrl)) {
        elements.emptyState.textContent = "Scripts do not run on browser pages.";
        elements.emptyState.hidden = false;
    } else if (pageScripts.length === 0) {
        elements.emptyState.textContent = "No scripts matched this page.";
        elements.emptyState.hidden = false;
    } else {
        elements.emptyState.hidden = true;
    }

    const sortedFrames = frameScripts.toSorted(byName);
    elements.framesSection.hidden = sortedFrames.length === 0;
    elements.framesCount.textContent = String(sortedFrames.length);
    elements.framesList.replaceChildren(...sortedFrames.map((record) => buildRow(record)));
}

async function loadMenuCommands() {
    if (state.tabId === undefined) {
        state.commandsByScript = new Map();
        return;
    }

    const list = await browser.runtime.sendMessage({ type: "getMenuCommands", tabId: state.tabId }).catch(() => []);
    const commands = list ?? [];
    const grouped = new Map();
    for (const command of commands) {
        const bucket = grouped.get(command.scriptId) ?? [];
        bucket.push(command);
        grouped.set(command.scriptId, bucket);
    }
    state.commandsByScript = grouped;
}

async function loadTabContext() {
    const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
    state.tabId = activeTab?.id;
    state.topUrl = activeTab?.url ?? "";
    state.topTitle = activeTab?.title ?? "";
    state.topFavIconUrl = activeTab?.favIconUrl ?? "";

    if (!activeTab?.id || !browser.webNavigation?.getAllFrames) {
        state.frameUrls = [];
        return;
    }

    try {
        const frames = await browser.webNavigation.getAllFrames({ tabId: activeTab.id });
        state.frameUrls = [...new Set(
            (frames ?? [])
                .filter((frame) => frame.frameId > 0 && isInspectableUrl(frame.url))
                .map((frame) => frame.url),
        )];
    } catch {
        state.frameUrls = [];
    }
}

function bindEvents() {
    elements.globalToggle.addEventListener("change", async () => {
        state.globalEnabled = await setExtensionEnabled(elements.globalToggle.checked);
        renderGlobalState();
    });

    elements.newScript.addEventListener("click", async () => {
        if (!state.topUrl) {
            await browser.storage.local.remove(PENDING_TEMPLATE_CONTEXT_KEY);
            await openDashboard("new");
            return;
        }
        const params = new URLSearchParams({ url: state.topUrl });
        let hostname = "";
        let origin = "";
        try {
            const parsed = new URL(state.topUrl);
            ({ hostname } = parsed);
            origin = parsed.origin === "null" ? "" : parsed.origin;
        } catch {
            // Keep url param only if hostname/origin cannot be parsed.
        }
        if (hostname) {
            params.set("name", hostname);
            params.set("host", hostname);
        }
        if (origin) params.set("origin", origin);
        if (state.topTitle) params.set("title", state.topTitle);

        const favicon = await fetchFaviconDataUrl(state.topFavIconUrl);
        await browser.storage.local.set({
            [PENDING_TEMPLATE_CONTEXT_KEY]: {
                url: state.topUrl,
                name: hostname || undefined,
                host: hostname,
                origin,
                title: state.topTitle,
                favicon,
            },
        });
        await openDashboard(`new?${params.toString()}`);
    });
    elements.openDashboard.addEventListener("click", () => openDashboard());
    elements.permissionFix.addEventListener("click", async () => {
        const result = await requestUserScriptsPermission();
        if (result.granted) {
            renderPermissionState(true);
            return;
        }
        await openDashboard();
    });
    elements.popupBody.addEventListener("scroll", () => closeAllMenus());
    document.addEventListener("click", () => closeAllMenus());

    for (const button of document.querySelectorAll("[data-section-toggle]")) {
        button.addEventListener("click", () => {
            const body = button.closest(".popup-section")?.querySelector("[data-section-body]");
            if (!body) return;
            const expanded = button.getAttribute("aria-expanded") !== "true";
            button.setAttribute("aria-expanded", String(expanded));
            body.hidden = !expanded;
            closeAllMenus();
        });
    }
}

async function initialize() {
    bindEvents();
    await scripts.initialize();

    const [globalEnabled, records, permissionAllowed, uiSettings] = await Promise.all([
        isExtensionEnabled(),
        scripts.list(),
        hasUserScriptsPermission(),
        getUiSettings(),
        loadTabContext().then(() => loadMenuCommands()),
        initUiPreferences({ page: "popup" }),
    ]);

    state.globalEnabled = globalEnabled;
    state.blacklist = uiSettings.blacklist ?? [];
    state.records = records;
    renderPermissionState(permissionAllowed);
    renderGlobalState();
    renderLists();
    requestAnimationFrame(() => elements.popup.classList.add("is-ready"));

    scripts.observeChanges(async () => {
        state.records = await scripts.list();
        renderLists();
    });

    browser.runtime.onMessage.addListener((message) => {
        if (message?.type !== "menuCommandsUpdated" || message.tabId !== state.tabId) return;
        loadMenuCommands().then(() => renderLists());
    });

    observeExtensionEnabled((next) => {
        state.globalEnabled = next;
        renderGlobalState();
    });

    observeUserScriptsPermission(async () => {
        renderPermissionState(await hasUserScriptsPermission());
    });

    observeUiSettings((next) => {
        state.blacklist = next.blacklist ?? [];
        renderLists();
    });
}

initialize().catch((error) => console.error("[popup] initialization failed", error));
