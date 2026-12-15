import {
    hasUserScriptsPermission,
    observeUserScriptsPermission,
    requestUserScriptsPermission,
} from "./js/user-scripts-permission.js";
import {
    DEFAULT_SCRIPT_TEMPLATE,
    PENDING_TEMPLATE_CONTEXT_KEY,
    renderScriptTemplate,
} from "./js/script-template.js";
import { ALL_GM_APIS, GM_PERMISSION_ITEMS } from "./js/gm-apis.js";
import { parseBlacklistInput } from "./js/states/settings.js";

const RULE_KEYS = ["matches", "exclude_matches", "includes", "excludes"];

const VALUE_GRANTS = new Set([
    "GM_getValue", "GM_getValues", "GM_setValue", "GM_setValues",
    "GM_deleteValue", "GM_deleteValues", "GM_listValues",
    "GM_addValueChangeListener", "GM_removeValueChangeListener",
    "GM.getValue", "GM.getValues", "GM.setValue", "GM.setValues",
    "GM.deleteValue", "GM.deleteValues", "GM.listValues",
    "GM.addValueChangeListener", "GM.removeValueChangeListener",
]);

const state = {
    scripts: [],
    trash: [],
    logs: [],
    loggingEnabled: false,
    logFilter: "all",
    logQuery: "",
    filter: "all",
    query: "",
    view: "library",
    editingId: undefined,
    activeTab: "code",
    templateContext: undefined,
    editor: undefined,
    editorBundlePromise: undefined,
    editorPromise: undefined,
    valuesEditor: undefined,
    valuesEditorPromise: undefined,
    cmSettingsEditor: undefined,
    templateSettingsEditor: undefined,
    cssDashboardEditor: undefined,
    cssPopupEditor: undefined,
    uiSettings: undefined,
    uiSettingsActions: undefined,
    codeDirty: false,
    savedCode: "",
    valuesDirty: false,
    savedValuesText: "{}",
    loadedValuesForId: undefined,
    settingsTimer: undefined,
    store: undefined,
    valueStore: undefined,
    loggerActions: undefined,
};

const elements = {
    shell: document.querySelector("[data-shell]"),
    railToggle: document.querySelector("[data-rail-toggle]"),
    version: document.querySelector("[data-version]"),
    navCount: document.querySelector("[data-nav-count]"),
    trashCount: document.querySelector("[data-trash-count]"),
    logsCount: document.querySelector("[data-logs-count]"),
    globalToggle: document.querySelector("[data-global-toggle]"),
    railState: document.querySelector("[data-rail-state]"),
    viewLibrary: document.querySelector("[data-view=library]"),
    viewEditor: document.querySelector("[data-view=editor]"),
    viewSettings: document.querySelector("[data-view=settings]"),
    viewTrash: document.querySelector("[data-view=trash]"),
    viewLogs: document.querySelector("[data-view=logs]"),
    navLinks: [...document.querySelectorAll("[data-nav]")],
    themeButtons: [...document.querySelectorAll("[data-theme-choice]")],
    paletteButtons: [...document.querySelectorAll("[data-palette-choice]")],
    cmSettingsHost: document.querySelector("[data-cm-settings-host]"),
    cmSettingsStatus: document.querySelector("[data-cm-settings-status]"),
    permissionBanner: document.querySelector("[data-permission-banner]"),
    permissionBannerText: document.querySelector("[data-permission-banner-text]"),
    permissionGrant: document.querySelector("[data-permission-grant]"),
    saveCmSettings: document.querySelector("[data-save-cm-settings]"),
    resetCmSettings: document.querySelector("[data-reset-cm-settings]"),
    templateSettingsHost: document.querySelector("[data-template-settings-host]"),
    templateSettingsStatus: document.querySelector("[data-template-settings-status]"),
    saveTemplateSettings: document.querySelector("[data-save-template-settings]"),
    resetTemplateSettings: document.querySelector("[data-reset-template-settings]"),
    settingHttpOnly: document.querySelector("[data-setting-httponly]"),
    settingDownloadMode: document.querySelector("[data-setting-download-mode]"),
    gmEnableAll: document.querySelector("[data-gm-enable-all]"),
    gmDisableAll: document.querySelector("[data-gm-disable-all]"),
    gmPermissionsStatus: document.querySelector("[data-gm-permissions-status]"),
    gmPermissionsGrid: document.querySelector("[data-gm-permissions-grid]"),
    settingBlacklist: document.querySelector("[data-setting-blacklist]"),
    blacklistStatus: document.querySelector("[data-blacklist-status]"),
    saveBlacklist: document.querySelector("[data-save-blacklist]"),
    settingUpdateInterval: document.querySelector("[data-setting-update-interval]"),
    settingUpdateEnabledOnly: document.querySelector("[data-setting-update-enabled-only]"),
    checkUpdatesNow: document.querySelector("[data-check-updates-now]"),
    updatesStatus: document.querySelector("[data-updates-status]"),
    exportBackup: document.querySelector("[data-export-backup]"),
    importBackup: document.querySelector("[data-import-backup]"),
    importBackupInput: document.querySelector("[data-import-backup-input]"),
    backupStatus: document.querySelector("[data-backup-status]"),
    cssDashboardHost: document.querySelector("[data-css-dashboard-host]"),
    cssPopupHost: document.querySelector("[data-css-popup-host]"),
    cssSettingsStatus: document.querySelector("[data-css-settings-status]"),
    saveCssSettings: document.querySelector("[data-save-css-settings]"),
    resetCssSettings: document.querySelector("[data-reset-css-settings]"),
    summary: document.querySelector("[data-summary]"),
    newButton: document.querySelector("[data-new]"),
    search: document.querySelector("[data-search]"),
    filters: [...document.querySelectorAll("[data-filter]")],
    notice: document.querySelector("[data-notice]"),
    list: document.querySelector("[data-list]"),
    status: document.querySelector("[data-status]"),
    back: document.querySelector("[data-back]"),
    editorTitle: document.querySelector("[data-editor-title]"),
    editorVersion: document.querySelector("[data-editor-version]"),
    editorDirty: document.querySelector("[data-editor-dirty]"),
    editorSwitch: document.querySelector("[data-editor-switch]"),
    editorToggle: document.querySelector("[data-editor-toggle]"),
    editorSwitchText: document.querySelector("[data-editor-switch-text]"),
    editorTabs: document.querySelector("[data-editor-tabs]"),
    tabButtons: [...document.querySelectorAll("[data-tab]")],
    editorError: document.querySelector("[data-editor-error]"),
    panelCode: document.querySelector("[data-panel=code]"),
    panelValues: document.querySelector("[data-panel=values]"),
    panelSettings: document.querySelector("[data-panel=settings]"),
    cmHost: document.querySelector("[data-cm-host]"),
    valuesHost: document.querySelector("[data-values-host]"),
    codeStatus: document.querySelector("[data-code-status]"),
    checkScriptUpdate: document.querySelector("[data-check-script-update]"),
    saveCode: document.querySelector("[data-save-code]"),
    valuesStatus: document.querySelector("[data-values-status]"),
    formatValues: document.querySelector("[data-format-values]"),
    clearValues: document.querySelector("[data-clear-values]"),
    saveValues: document.querySelector("[data-save-values]"),
    settingsStatus: document.querySelector("[data-settings-status]"),
    resetOptions: document.querySelector("[data-reset-options]"),
    optRunAt: document.querySelector("[data-opt=run_at]"),
    optNoframes: document.querySelector("[data-opt=noframes]"),
    optInjectInto: document.querySelector("[data-opt=inject_into]"),
    rowTemplate: document.querySelector("[data-row-template]"),
    trashSummary: document.querySelector("[data-trash-summary]"),
    emptyTrash: document.querySelector("[data-empty-trash]"),
    trashList: document.querySelector("[data-trash-list]"),
    trashStatus: document.querySelector("[data-trash-status]"),
    trashRowTemplate: document.querySelector("[data-trash-row-template]"),
    logsSummary: document.querySelector("[data-logs-summary]"),
    logsToggle: document.querySelector("[data-logs-toggle]"),
    logsToggleText: document.querySelector("[data-logs-toggle-text]"),
    clearLogs: document.querySelector("[data-clear-logs]"),
    logsSearch: document.querySelector("[data-logs-search]"),
    logFilterButtons: [...document.querySelectorAll("[data-log-filter]")],
    logsList: document.querySelector("[data-logs-list]"),
};

const ruleInputs = Object.fromEntries(
    RULE_KEYS.map((optKey) => [optKey, {
        overwrite: document.querySelector(`[data-overwrite=${CSS.escape(optKey)}]`),
        rules: document.querySelector(`[data-rules=${CSS.escape(optKey)}]`),
    }]),
);

function hasExtensionApi() {
    return typeof browser !== "undefined" && Boolean(browser.storage.local);
}

function displayName(record) {
    return record.metadata.name?.trim() || "Untitled script";
}

function plural(count, word) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function setStatus(message) {
    elements.status.textContent = message;
}

function setNotice(message) {
    elements.notice.textContent = message;
    elements.notice.hidden = !message;
}

const DEFAULT_PERMISSION_BANNER_TEXT = "Scripts cannot run until the browser grants the userScripts permission.";

function renderPermissionBanner(allowed, guidance = "") {
    if (!elements.permissionBanner) return;
    elements.permissionBanner.hidden = allowed;
    if (elements.permissionBannerText) {
        elements.permissionBannerText.textContent = allowed || !guidance
            ? DEFAULT_PERMISSION_BANNER_TEXT
            : guidance;
    }
}

function setControlsEnabled(enabled) {
    elements.newButton.disabled = !enabled;
    elements.search.disabled = !enabled;
}

function renderVersion() {
    const manifest = browser.runtime.getManifest();
    elements.version.textContent = `v${manifest.version}`;
}

const RAIL_COLLAPSED_KEY = "zenmonkey:railCollapsed";

function applyRailCollapsed(collapsed) {
    elements.shell.classList.toggle("is-rail-collapsed", collapsed);
    elements.railToggle.setAttribute("aria-expanded", String(!collapsed));
    const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
    elements.railToggle.setAttribute("aria-label", label);
    elements.railToggle.title = label;
}

function renderGlobalEnabled(enabled) {
    elements.globalToggle.checked = enabled;
    elements.railState.textContent = enabled ? "Active" : "Paused";
}

function renderSummary() {
    const total = state.scripts.length;
    elements.navCount.textContent = String(total);

    if (total === 0) {
        elements.summary.textContent = "No scripts yet.";
        return;
    }

    const active = state.scripts.filter((record) => record.enabled && record.errors.length === 0).length;
    const failed = state.scripts.filter((record) => record.errors.length > 0).length;
    const parts = [plural(total, "script"), `${active} active`];

    if (failed > 0) parts.push(`${failed} with error${failed === 1 ? "" : "s"}`);

    elements.summary.textContent = parts.join(" · ");
}

function hostRules(metadata) {
    return metadata.match?.length ? metadata.match : metadata.include ?? [];
}

function hostSummary(rules) {
    if (rules.length === 0) return "All sites";

    const visible = rules.slice(0, 2).join(" · ");
    return rules.length > 2 ? `${visible} · +${rules.length - 2}` : visible;
}

function errorSummary(errors) {
    const [first] = errors;
    const location = first.line > 0 ? `line ${first.line} · ` : "";
    const extra = errors.length > 1 ? ` · +${errors.length - 1} more` : "";
    return `Error · ${location}${first.code}${extra}`;
}

function matchesQuery(record) {
    if (!state.query) return true;

    const {
        name,
        description,
        namespace,
        match = [],
        include = [],
        excludeMatch = [],
        exclude = [],
    } = record.metadata;
    const terms = [name, description, namespace, ...match, ...include, ...excludeMatch, ...exclude];

    return terms.join("\n").toLowerCase().includes(state.query);
}

function filterRecords() {
    return state.scripts.filter((record) => {
        if (state.filter === "enabled" && !record.enabled) return false;
        if (state.filter === "disabled" && record.enabled) return false;
        if (state.filter === "errors" && record.errors.length === 0) return false;
        return matchesQuery(record);
    });
}

function byName(a, b) {
    return displayName(a).localeCompare(displayName(b), undefined, { sensitivity: "base" });
}

function emptyState(title, copy) {
    const item = document.createElement("li");
    item.className = "empty";

    const heading = document.createElement("h2");
    heading.className = "empty-title";
    heading.textContent = title;

    const paragraph = document.createElement("p");
    paragraph.className = "empty-copy";
    paragraph.textContent = copy;

    item.append(heading, paragraph);
    return item;
}

async function perform(action, message) {
    if (!state.store) return false;

    try {
        const result = await action();
        if (result === false || result === undefined) throw new Error("Script not found.");
        setNotice("");
        setStatus(message);
        return true;
    } catch (error) {
        console.error(error);
        setNotice("Could not save the change. Check the extension console.");
        return false;
    }
}

function configureSwitch(switchLabel, toggle, switchText, record) {
    const name = displayName(record);
    const blocked = record.errors.length > 0;

    toggle.checked = record.enabled;
    toggle.disabled = blocked;
    toggle.setAttribute("aria-label", name);
    switchLabel.classList.toggle("is-blocked", blocked);

    let switchState = record.enabled ? "On" : "Off";
    if (blocked) switchState = "Blocked";
    switchText.textContent = switchState;
    switchLabel.title = blocked ? "Fix the metadata errors to enable this script." : "";
}

function buildRow(record) {
    const node = elements.rowTemplate.content.firstElementChild.cloneNode(true);
    const name = displayName(record);
    node.dataset.id = record.id;

    node.querySelector(".script-name").textContent = name;

    const version = node.querySelector(".script-version");
    if (record.metadata.version) version.textContent = record.metadata.version;

    const description = node.querySelector(".script-description");
    if (record.metadata.description) description.textContent = record.metadata.description;

    const rules = hostRules(record.metadata);
    const hosts = node.querySelector(".script-hosts");
    hosts.textContent = hostSummary(rules);
    if (rules.length > 0) hosts.title = rules.join("\n");

    if (record.errors.length > 0) {
        const error = node.querySelector(".script-error");
        error.textContent = errorSummary(record.errors);
        error.title = record.errors.map((item) => `${item.code} · line ${item.line} · ${item.message}`).join("\n");
    }

    const blocked = record.errors.length > 0;
    node.classList.toggle("is-disabled", !record.enabled && !blocked);
    node.classList.toggle("is-error", blocked);

    const toggle = node.querySelector(".switch-input");
    const switchLabel = node.querySelector(".switch");
    const switchText = node.querySelector(".switch-text");
    configureSwitch(switchLabel, toggle, switchText, record);

    toggle.addEventListener("change", () => {
        perform(() => state.store.setEnabled(record.id, toggle.checked), toggle.checked ? "Script enabled." : "Script disabled.");
    });

    const editButton = node.querySelector("[data-action=edit]");
    editButton.addEventListener("click", () => {
        location.hash = `#script/${record.id}`;
    });

    const deleteButton = node.querySelector("[data-action=delete]");
    let armed = false;
    let timer;

    const reset = () => {
        armed = false;
        deleteButton.textContent = "Delete";
        deleteButton.classList.remove("is-danger");
        deleteButton.removeAttribute("aria-label");
        if (timer) clearTimeout(timer);
    };

    deleteButton.addEventListener("click", () => {
        if (!armed) {
            armed = true;
            deleteButton.textContent = "Delete?";
            deleteButton.classList.add("is-danger");
            deleteButton.setAttribute("aria-label", `Confirm delete ${name}`);
            setStatus(`Delete ${name}? Press Delete again to confirm.`);
            timer = setTimeout(reset, 4000);
            return;
        }

        reset();
        perform(() => state.store.remove(record.id), "Script moved to trash.");
    });

    deleteButton.addEventListener("blur", reset);
    return node;
}

function renderLibrary() {
    renderSummary();
    elements.trashCount.textContent = String(state.trash.length);

    const records = filterRecords().toSorted(byName);
    elements.list.replaceChildren();

    if (state.scripts.length === 0) {
        elements.list.append(emptyState(
            "No scripts yet.",
            "Add your first userscript with the New script button. Zenmonkey reads the ==UserScript== metadata block.",
        ));
        return;
    }

    if (records.length === 0) {
        elements.list.append(emptyState("No matches.", "Try a different search or filter."));
        return;
    }

    for (const record of records) elements.list.append(buildRow(record));
}

function createTextareaFallback({ parent, doc, onChange, onSave }) {
    const textarea = document.createElement("textarea");
    textarea.className = "code-input mono";
    textarea.spellcheck = false;
    textarea.value = doc;

    textarea.addEventListener("input", () => onChange?.(textarea.value));
    textarea.addEventListener("keydown", (event) => {
        if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") return;
        event.preventDefault();
        onSave?.();
    });

    parent.replaceChildren(textarea);

    return {
        getValue: () => textarea.value,
        setValue: (next = "") => { textarea.value = next; },
        focus: () => textarea.focus(),
        destroy: () => textarea.remove(),
    };
}

async function ensureEditor(initialDoc = "") {
    if (state.editor) return state.editor;

    if (!state.editorPromise) {
        state.editorPromise = import("./js/generated/codemirror.bundle.js")
            .then((module) => module.createCodeEditor)
            .catch(() => createTextareaFallback);
    }

    const factory = await state.editorPromise;
    if (state.editor) return state.editor;

    elements.cmHost.replaceChildren();
    state.editor = factory({
        parent: elements.cmHost,
        doc: initialDoc,
        config: state.uiSettings?.codemirror,
        onChange: (value) => {
            state.codeDirty = value !== state.savedCode;
            updateDirtyIndicator();
        },
        onSave: () => saveEditorCode(),
    });

    return state.editor;
}

function hasValueGrants(record) {
    const grants = record?.metadata?.grant ?? [];
    if (grants.includes("none")) return false;
    return grants.some((grant) => VALUE_GRANTS.has(grant));
}

function updateDirtyIndicator() {
    elements.editorDirty.hidden = !(state.codeDirty || state.valuesDirty);
}

function parseValuesObject(raw) {
    const text = raw.trim() || "{}";
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Root value must be a JSON object.");
    }
    return parsed;
}

async function ensureValuesEditor(initialDoc = "{}") {
    if (state.valuesEditor) return state.valuesEditor;

    if (!state.valuesEditorPromise) {
        state.valuesEditorPromise = import("./js/generated/codemirror.bundle.js")
            .then((module) => module.createJsonEditor)
            .catch(() => createTextareaFallback);
    }

    const factory = await state.valuesEditorPromise;
    if (state.valuesEditor) return state.valuesEditor;

    elements.valuesHost.replaceChildren();
    state.valuesEditor = factory({
        parent: elements.valuesHost,
        doc: initialDoc,
        config: state.uiSettings?.codemirror,
        onChange: (value) => {
            state.valuesDirty = value !== state.savedValuesText;
            updateDirtyIndicator();
        },
        onSave: () => saveScriptValues(),
    });

    return state.valuesEditor;
}

async function loadScriptValues(scriptId, force = false) {
    if (!scriptId || !state.valueStore) return;
    if (!force && state.valuesDirty && state.loadedValuesForId === scriptId) return;

    const stored = await state.valueStore.get("store", scriptId, {});
    const formatted = JSON.stringify(stored, undefined, 2);
    state.loadedValuesForId = scriptId;
    state.savedValuesText = formatted;
    state.valuesDirty = false;
    updateDirtyIndicator();

    const editor = await ensureValuesEditor(formatted);
    editor.setValue(formatted);
}

function formatScriptValues() {
    if (!state.valuesEditor) return;

    try {
        const parsed = parseValuesObject(state.valuesEditor.getValue());
        const formatted = JSON.stringify(parsed, undefined, 2);
        state.valuesEditor.setValue(formatted);
        elements.valuesStatus.textContent = "JSON formatted.";
    } catch (error) {
        elements.valuesStatus.textContent = `Invalid JSON: ${error.message}`;
    }
}

function clearScriptValues() {
    if (!state.valuesEditor) return;
    state.valuesEditor.setValue("{}");
    elements.valuesStatus.textContent = "Cleared in editor. Save values to apply.";
}

async function saveScriptValues() {
    if (!state.valueStore || !state.editingId || !state.valuesEditor || elements.saveValues.disabled) return;

    let parsed;
    try {
        parsed = parseValuesObject(state.valuesEditor.getValue());
    } catch (error) {
        elements.valuesStatus.textContent = `Invalid JSON: ${error.message}`;
        state.valuesEditor.focus();
        return;
    }

    const formatted = JSON.stringify(parsed, undefined, 2);
    elements.saveValues.disabled = true;
    elements.valuesStatus.textContent = "Saving…";

    try {
        if (Object.keys(parsed).length === 0) {
            await state.valueStore.remove("store", state.editingId);
        } else {
            await state.valueStore.set("store", state.editingId, parsed);
        }

        state.savedValuesText = formatted;
        state.valuesDirty = false;
        updateDirtyIndicator();
        state.valuesEditor.setValue(formatted);
        elements.valuesStatus.textContent = "Values saved.";
    } catch (error) {
        console.error(error);
        elements.valuesStatus.textContent = "Could not save values.";
    } finally {
        elements.saveValues.disabled = false;
    }
}

function updateEditorTabs(record) {
    const isNew = !state.editingId;
    const showValues = !isNew && hasValueGrants(record);
    elements.editorTabs.hidden = isNew;

    const valuesTab = elements.tabButtons.find((button) => button.dataset.tab === "values");
    if (valuesTab) valuesTab.hidden = !showValues;

    if (isNew || !showValues && state.activeTab === "values") {
        state.activeTab = "code";
    }

    for (const button of elements.tabButtons) {
        const active = button.dataset.tab === state.activeTab;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-selected", String(active));
    }

    elements.panelCode.hidden = state.activeTab !== "code";
    elements.panelValues.hidden = state.activeTab !== "values";
    elements.panelSettings.hidden = state.activeTab !== "settings";
}

function populateSettingsForm(record) {
    const options = record.options ?? {};
    const override = options.override ?? {};

    elements.optRunAt.value = options.run_at ?? "";
    elements.optNoframes.value = options.noframes === undefined ? "" : String(options.noframes);
    elements.optInjectInto.value = options.inject_into ?? "";

    for (const optKey of RULE_KEYS) {
        const { overwrite, rules } = ruleInputs[optKey];
        overwrite.checked = override[`merge_${optKey}`] === false;
        rules.value = (override[`use_${optKey}`] ?? []).join("\n");
    }
}

function splitRuleLines(text) {
    return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function collectOptionsFromForm() {
    const override = {};

    for (const optKey of RULE_KEYS) {
        const { overwrite, rules } = ruleInputs[optKey];
        override[`merge_${optKey}`] = !overwrite.checked;
        override[`use_${optKey}`] = splitRuleLines(rules.value);
    }

    return {
        run_at: elements.optRunAt.value || undefined,
        noframes: elements.optNoframes.value === "" ? undefined : elements.optNoframes.value === "true",
        inject_into: elements.optInjectInto.value || undefined,
        override,
    };
}

async function saveSettingsNow() {
    if (!state.store || !state.editingId) return;
    clearTimeout(state.settingsTimer);
    state.settingsTimer = undefined;

    try {
        await state.store.updateOptions(state.editingId, collectOptionsFromForm());
        elements.settingsStatus.textContent = "Settings saved.";
    } catch (error) {
        console.error(error);
        elements.settingsStatus.textContent = "Could not save settings.";
    }
}

function scheduleSettingsSave() {
    clearTimeout(state.settingsTimer);
    elements.settingsStatus.textContent = "Saving…";
    state.settingsTimer = setTimeout(() => {
        saveSettingsNow();
    }, 350);
}

function renderEditorMeta(record) {
    if (!record) {
        elements.editorTitle.textContent = "New script";
        elements.editorVersion.textContent = "";
        elements.editorSwitch.hidden = true;
        elements.editorError.hidden = true;
        elements.checkScriptUpdate.hidden = true;
        elements.saveCode.textContent = "Create script";
        return;
    }

    elements.editorTitle.textContent = displayName(record);
    elements.editorVersion.textContent = record.metadata.version ?? "";
    elements.editorSwitch.hidden = false;
    configureSwitch(elements.editorSwitch, elements.editorToggle, elements.editorSwitchText, record);
    elements.checkScriptUpdate.hidden = !(record.metadata?.updateURL || record.metadata?.downloadURL);
    elements.saveCode.textContent = "Save code";

    if (record.errors.length > 0) {
        elements.editorError.textContent = errorSummary(record.errors);
        elements.editorError.title = record.errors.map((item) => `${item.code} · line ${item.line} · ${item.message}`).join("\n");
        elements.editorError.hidden = false;
    } else {
        elements.editorError.hidden = true;
        elements.editorError.textContent = "";
    }
}

async function consumePendingTemplateContext() {
    const stored = await browser.storage.local.get(PENDING_TEMPLATE_CONTEXT_KEY);
    const pending = stored[PENDING_TEMPLATE_CONTEXT_KEY];
    if (!pending || typeof pending !== "object") return;
    await browser.storage.local.remove(PENDING_TEMPLATE_CONTEXT_KEY);
    if (state.templateContext) {
        state.templateContext = {
            ...pending,
            ...state.templateContext,
            favicon: pending.favicon ?? "",
        };
    }
}

async function renderEditor() {
    const record = state.editingId ? state.scripts.find((item) => item.id === state.editingId) : undefined;

    if (!record && state.editingId) {
        location.hash = "";
        return;
    }

    renderEditorMeta(record);
    updateEditorTabs(record);

    if (!record && !state.codeDirty) {
        await consumePendingTemplateContext();
    }

    const targetCode = record
        ? record.code
        : renderScriptTemplate(state.uiSettings?.defaultTemplate ?? DEFAULT_SCRIPT_TEMPLATE, {
            name: state.templateContext?.name ?? "New Script",
            url: state.templateContext?.url ?? "https://*/*",
            host: state.templateContext?.host,
            origin: state.templateContext?.origin,
            title: state.templateContext?.title,
            favicon: state.templateContext?.favicon,
            date: new Date(),
        });
    const shouldSyncDoc = targetCode === state.savedCode || !state.codeDirty;

    if (shouldSyncDoc) {
        state.savedCode = targetCode;
        state.codeDirty = false;
        updateDirtyIndicator();
    }

    if (record) populateSettingsForm(record);
    if (record && hasValueGrants(record) && state.activeTab === "values") {
        await loadScriptValues(record.id);
    }

    const editor = await ensureEditor(state.savedCode);
    if (shouldSyncDoc) editor.setValue(state.savedCode);
}

async function saveEditorCode() {
    if (!state.store || elements.saveCode.disabled || !state.editor) return;

    const code = state.editor.getValue().trim();
    if (!code) {
        elements.codeStatus.textContent = "Paste a userscript first.";
        state.editor.focus();
        return;
    }

    const { editingId } = state;
    elements.saveCode.disabled = true;
    elements.codeStatus.textContent = "Saving…";

    try {
        const saved = editingId ? await state.store.update(editingId, code) : await state.store.add(code);
        state.savedCode = saved.code;
        state.codeDirty = false;
        updateDirtyIndicator();

        let message = editingId ? "Code saved." : "Script created.";
        if (saved?.errors?.length > 0) message = "Saved with metadata errors.";
        elements.codeStatus.textContent = message;

        if (!editingId && saved?.id) {
            location.hash = `#script/${saved.id}`;
        }
    } catch (error) {
        console.error(error);
        elements.codeStatus.textContent = "Could not save the script.";
    } finally {
        elements.saveCode.disabled = false;
    }
}

const TRASH_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

function formatDeletedAt(timestamp) {
    if (!timestamp) return "Deleted recently";
    const remainingMs = Math.max(0, TRASH_RETENTION_MS - (Date.now() - timestamp));
    const remainingDays = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
    const leftText = remainingDays <= 1 ? "<1d left" : `${remainingDays}d left`;
    return `Deleted ${new Date(timestamp).toLocaleString()} · ${leftText}`;
}

function createTrashRow(record) {
    const node = elements.trashRowTemplate.content.firstElementChild.cloneNode(true);
    const name = displayName(record);

    node.querySelector(".script-name").textContent = name;
    node.querySelector(".script-version").textContent = record.metadata.version ?? "";

    const description = node.querySelector(".script-description");
    if (record.metadata.description) {
        description.textContent = record.metadata.description;
    } else {
        description.hidden = true;
    }

    node.querySelector(".script-hosts").textContent = `${formatDeletedAt(record.deletedAt)} · ${hostSummary(hostRules(record.metadata))}`;

    const restoreButton = node.querySelector("[data-trash-restore]");
    restoreButton.addEventListener("click", async () => {
        if (!state.store) return;
        const restored = await state.store.restore(record.id);
        if (restored) elements.trashStatus.textContent = `Restored ${name}.`;
    });

    const deleteButton = node.querySelector("[data-trash-delete]");
    let armed = false;
    let timer;

    const reset = () => {
        armed = false;
        deleteButton.textContent = "Delete forever";
        deleteButton.classList.remove("is-danger");
        if (timer) clearTimeout(timer);
    };

    deleteButton.addEventListener("click", async () => {
        if (!state.store) return;
        if (!armed) {
            armed = true;
            deleteButton.textContent = "Confirm delete?";
            deleteButton.classList.add("is-danger");
            elements.trashStatus.textContent = `Delete ${name} forever? Click again to confirm.`;
            timer = setTimeout(reset, 4000);
            return;
        }
        reset();
        const removed = await state.store.removePermanent(record.id);
        if (removed) elements.trashStatus.textContent = `Deleted ${name} permanently.`;
    });

    deleteButton.addEventListener("blur", reset);
    return node;
}

function renderTrash() {
    const total = state.trash.length;
    elements.trashCount.textContent = String(total);
    elements.navCount.textContent = String(state.scripts.length);
    elements.emptyTrash.disabled = total === 0;
    elements.trashSummary.textContent = total === 0
        ? "Trash is empty · Deleted scripts are kept for up to 7 days."
        : `${plural(total, "deleted script")} · Automatically purged after 7 days.`;

    elements.trashList.replaceChildren();
    if (total === 0) {
        elements.trashList.append(emptyState(
            "Trash is empty.",
            "Deleted scripts are kept for up to 7 days before being permanently removed.",
        ));
        return;
    }

    const fragment = document.createDocumentFragment();
    for (const record of state.trash) fragment.append(createTrashRow(record));
    elements.trashList.append(fragment);
}

function formatLogTime(ts) {
    const date = new Date(ts);
    if (Number.isNaN(date.getTime())) return "--:--:--.---";
    const pad2 = (value) => String(value).padStart(2, "0");
    const pad3 = (value) => String(value).padStart(3, "0");
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}.${pad3(date.getMilliseconds())}`;
}

function buildLogRow(entry) {
    const row = document.createElement("li");
    row.className = "log-row";

    const main = document.createElement("div");
    main.className = "log-row-main";

    const timeEl = document.createElement("span");
    timeEl.className = "log-time mono";
    timeEl.textContent = formatLogTime(entry.ts);

    const levelEl = document.createElement("span");
    levelEl.className = "log-level mono";
    levelEl.dataset.level = entry.level || "info";
    levelEl.textContent = entry.level || "info";

    const sourceEl = document.createElement("span");
    sourceEl.className = "log-source mono";
    sourceEl.textContent = `${entry.source || "worker"} · ${entry.event || "log"}`;

    const msgEl = document.createElement("span");
    msgEl.className = "log-message";
    msgEl.textContent = entry.message || "";

    main.append(timeEl, levelEl, sourceEl, msgEl);
    row.append(main);

    if (entry.details !== undefined) {
        const detailsEl = document.createElement("details");
        detailsEl.className = "log-details";
        const summaryEl = document.createElement("summary");
        summaryEl.className = "mono";
        summaryEl.textContent = "Details";
        const preEl = document.createElement("pre");
        preEl.textContent = typeof entry.details === "string"
            ? entry.details
            : JSON.stringify(entry.details, undefined, 2);
        detailsEl.append(summaryEl, preEl);
        row.append(detailsEl);
    }

    return row;
}

function renderLogs() {
    elements.logsCount.textContent = String(state.logs.length);
    elements.logsToggle.checked = state.loggingEnabled;
    elements.logsToggleText.textContent = state.loggingEnabled ? "Active" : "Paused";
    elements.clearLogs.disabled = state.logs.length === 0;

    const statusText = state.loggingEnabled ? "Capturing live logs" : "Logging is disabled";
    const entryLabel = state.logs.length === 1 ? "entry" : "entries";
    elements.logsSummary.textContent = `${statusText} · ${state.logs.length} ${entryLabel}.`;

    if (state.view !== "logs") return;

    const query = state.logQuery.trim().toLowerCase();
    const filtered = state.logs
        .filter((entry) => {
            if (state.logFilter !== "all" && entry.level !== state.logFilter) return false;
            if (!query) return true;
            const hay = `${entry.source} ${entry.event} ${entry.message} ${JSON.stringify(entry.details ?? "")}`.toLowerCase();
            return hay.includes(query);
        })
        .toReversed();

    elements.logsList.replaceChildren();
    if (filtered.length === 0) {
        const empty = document.createElement("li");
        empty.className = "empty-state";
        let emptyMessage = "No logs match the current filter.";
        if (state.logs.length === 0) {
            emptyMessage = state.loggingEnabled ? "Waiting for events…" : "Enable logging to capture events.";
        }
        empty.textContent = emptyMessage;
        elements.logsList.append(empty);
        return;
    }

    const fragment = document.createDocumentFragment();
    for (const entry of filtered) fragment.append(buildLogRow(entry));
    elements.logsList.append(fragment);
}

function parseHash() {
    const raw = location.hash.replace(/^#/, "");
    if (raw === "settings") return { view: "settings", editingId: undefined, activeTab: "code" };
    if (raw === "trash") return { view: "trash", editingId: undefined, activeTab: "code" };
    if (raw === "logs") return { view: "logs", editingId: undefined, activeTab: "code" };
    if (raw === "new" || raw.startsWith("new?")) {
        const queryIndex = raw.indexOf("?");
        const params = new URLSearchParams(queryIndex === -1 ? "" : raw.slice(queryIndex + 1));
        const name = params.get("name") || undefined;
        const url = params.get("url") || undefined;
        const host = params.get("host") || undefined;
        const origin = params.get("origin") || undefined;
        const title = params.get("title") || undefined;
        const hasContext = Boolean(name || url || host || origin || title);
        return {
            view: "editor",
            editingId: undefined,
            activeTab: "code",
            templateContext: hasContext ? { name, url, host, origin, title } : undefined,
        };
    }

    const match = /^script\/([^/]+)(?:\/(settings|values))?$/.exec(raw);
    if (match) {
        return {
            view: "editor",
            editingId: match[1],
            activeTab: match[2] ?? "code",
        };
    }

    return { view: "library", editingId: undefined, activeTab: "code" };
}

function syncNavState() {
    let activeSection = "library";
    switch (state.view) {
        case "settings": {
            activeSection = "settings";
            break;
        }
        case "trash": {
            activeSection = "trash";
            break;
        }
        case "logs": {
            activeSection = "logs";
            break;
        }
        default: {
            break;
        }
    }
    for (const link of elements.navLinks) {
        const active = link.dataset.nav === activeSection;
        link.classList.toggle("is-active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.setAttribute("aria-current", "false");
    }
}

function syncThemeButtons() {
    const currentTheme = state.uiSettings?.theme ?? "system";
    for (const button of elements.themeButtons) {
        const active = button.dataset.themeChoice === currentTheme;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
    }

    const currentPalette = state.uiSettings?.palette ?? "moss";
    for (const button of elements.paletteButtons) {
        const active = button.dataset.paletteChoice === currentPalette;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
    }
}

function applyEditorConfigToAll(config) {
    for (const editor of [
        state.editor,
        state.valuesEditor,
        state.cmSettingsEditor,
        state.templateSettingsEditor,
        state.cssDashboardEditor,
        state.cssPopupEditor,
    ]) {
        editor?.updateConfig?.(config);
    }
}

async function loadEditorBundle() {
    if (!state.editorBundlePromise) {
        state.editorBundlePromise = import("./js/generated/codemirror.bundle.js").catch((error) => {
            console.error("[dashboard] failed to load CodeMirror bundle", error);
            state.editorBundlePromise = undefined;
        });
    }
    return state.editorBundlePromise;
}

async function ensureGlobalSettingsEditors() {
    const bundle = await loadEditorBundle();
    const scriptFactory = bundle?.createCodeEditor ?? createTextareaFallback;
    const jsonFactory = bundle?.createJsonEditor ?? createTextareaFallback;
    const cssFactory = bundle?.createCssEditor ?? createTextareaFallback;
    const config = state.uiSettings?.codemirror;

    if (!state.templateSettingsEditor) {
        elements.templateSettingsHost.replaceChildren();
        state.templateSettingsEditor = scriptFactory({
            parent: elements.templateSettingsHost,
            doc: state.uiSettings?.defaultTemplate ?? DEFAULT_SCRIPT_TEMPLATE,
            config,
            onSave: () => saveTemplateConfig(),
        });
    }

    if (!state.cmSettingsEditor) {
        elements.cmSettingsHost.replaceChildren();
        state.cmSettingsEditor = jsonFactory({
            parent: elements.cmSettingsHost,
            doc: JSON.stringify(config ?? {}, undefined, 2),
            config,
            onSave: () => saveCodeMirrorConfig(),
        });
    }

    if (!state.cssDashboardEditor) {
        elements.cssDashboardHost.replaceChildren();
        state.cssDashboardEditor = cssFactory({
            parent: elements.cssDashboardHost,
            doc: state.uiSettings?.customCss?.dashboard ?? "",
            config,
            onSave: () => saveCustomCss(),
        });
    }

    if (!state.cssPopupEditor) {
        elements.cssPopupHost.replaceChildren();
        state.cssPopupEditor = cssFactory({
            parent: elements.cssPopupHost,
            doc: state.uiSettings?.customCss?.popup ?? "",
            config,
            onSave: () => saveCustomCss(),
        });
    }
}

function renderGmPermissions() {
    const disabledSet = new Set(state.uiSettings?.disabledGmApis);
    const disabledItemsCount = GM_PERMISSION_ITEMS.filter((item) => item.grants.some((grant) => disabledSet.has(grant))).length;
    elements.gmPermissionsStatus.textContent = disabledItemsCount === 0
        ? `All ${GM_PERMISSION_ITEMS.length} GM APIs enabled.`
        : `${disabledItemsCount} of ${GM_PERMISSION_ITEMS.length} GM APIs disabled.`;

    const fragment = document.createDocumentFragment();
    for (const item of GM_PERMISSION_ITEMS) {
        const enabled = item.grants.every((grant) => !disabledSet.has(grant));
        const row = document.createElement("label");
        row.className = "gm-permission-row";
        row.title = item.grants.length > 1
            ? `Covers ${item.grants.join(" & ")}`
            : item.label;

        const name = document.createElement("span");
        name.className = "gm-permission-name";
        name.textContent = item.label;

        const switchWrap = document.createElement("span");
        switchWrap.className = "switch";

        const input = document.createElement("input");
        input.className = "switch-input";
        input.type = "checkbox";
        input.dataset.gmApiId = item.id;
        input.checked = enabled;

        const track = document.createElement("span");
        track.className = "switch-track";
        track.setAttribute("aria-hidden", "true");

        switchWrap.append(input, track);
        row.append(name, switchWrap);
        fragment.append(row);
    }

    elements.gmPermissionsGrid.replaceChildren(fragment);
}

async function saveDisabledGmApis(disabledList) {
    if (!state.uiSettingsActions) return;
    state.uiSettings = await state.uiSettingsActions.saveUiSettings({
        disabledGmApis: disabledList,
    });
    renderGmPermissions();
}

async function saveBlacklistConfig() {
    if (!state.uiSettingsActions) return;
    const { patterns, invalidLines } = parseBlacklistInput(elements.settingBlacklist.value);
    if (invalidLines.length > 0) {
        const [{ line, value }] = invalidLines;
        elements.blacklistStatus.textContent = `Invalid match pattern on line ${line}: ${value}`;
        return;
    }

    state.uiSettings = await state.uiSettingsActions.saveUiSettings({
        blacklist: patterns,
    });
    elements.settingBlacklist.value = patterns.join("\n");
    elements.blacklistStatus.textContent = patterns.length > 0
        ? `Saved ${plural(patterns.length, "rule")}.`
        : "Blacklist cleared.";
}

async function renderGlobalSettingsView() {
    syncThemeButtons();
    if (state.uiSettings) {
        elements.settingHttpOnly.checked = Boolean(state.uiSettings.allowHttpOnlyCookies);
        elements.settingDownloadMode.value = state.uiSettings.downloadMode ?? "browser";
        elements.settingUpdateInterval.value = state.uiSettings.updateCheckInterval ?? "disabled";
        elements.settingUpdateEnabledOnly.checked = state.uiSettings.updateOnlyEnabled !== false;
        elements.settingBlacklist.value = (state.uiSettings.blacklist ?? []).join("\n");
        elements.blacklistStatus.textContent = "";
    }
    renderGmPermissions();
    await ensureGlobalSettingsEditors();

    if (state.templateSettingsEditor) {
        state.templateSettingsEditor.setValue(state.uiSettings?.defaultTemplate ?? DEFAULT_SCRIPT_TEMPLATE);
    }
    if (state.cmSettingsEditor && state.uiSettings?.codemirror) {
        state.cmSettingsEditor.setValue(JSON.stringify(state.uiSettings.codemirror, undefined, 2));
    }
    if (state.cssDashboardEditor) {
        state.cssDashboardEditor.setValue(state.uiSettings?.customCss?.dashboard ?? "");
    }
    if (state.cssPopupEditor) {
        state.cssPopupEditor.setValue(state.uiSettings?.customCss?.popup ?? "");
    }
}

async function saveTemplateConfig() {
    if (!state.uiSettingsActions || !state.templateSettingsEditor) return;
    const template = state.templateSettingsEditor.getValue();
    const next = await state.uiSettingsActions.saveUiSettings({
        defaultTemplate: template.trim().length > 0 ? template : DEFAULT_SCRIPT_TEMPLATE,
    });
    state.uiSettings = next;
    state.templateSettingsEditor.setValue(next.defaultTemplate);
    elements.templateSettingsStatus.textContent = "Default template saved.";
}

async function resetTemplateConfig() {
    if (!state.uiSettingsActions) return;
    const next = await state.uiSettingsActions.resetDefaultTemplate();
    state.uiSettings = next;
    state.templateSettingsEditor?.setValue(next.defaultTemplate);
    elements.templateSettingsStatus.textContent = "Default template restored.";
}

async function checkCurrentScriptUpdate() {
    if (!state.editingId) return;
    elements.checkScriptUpdate.disabled = true;
    elements.codeStatus.textContent = "Checking for update…";
    try {
        const result = await browser.runtime.sendMessage({
            type: "checkScriptUpdates",
            scriptIds: [state.editingId],
        });
        if (!result?.ok) {
            elements.codeStatus.textContent = result?.error || "Update check failed.";
            return;
        }
        if ((result.errors?.length ?? 0) > 0) {
            elements.codeStatus.textContent = `Update failed: ${result.errors[0].error}`;
            return;
        }
        if ((result.updatedScripts?.length ?? 0) > 0) {
            const [{ toVersion }] = result.updatedScripts;
            elements.codeStatus.textContent = `Updated to v${toVersion}.`;
            await refresh();
            return;
        }
        elements.codeStatus.textContent = "Already up to date.";
    } catch (error) {
        elements.codeStatus.textContent = error instanceof Error ? error.message : String(error);
    } finally {
        elements.checkScriptUpdate.disabled = false;
    }
}

async function exportBackup() {
    if (!state.store) return;
    const allScripts = await state.store.list();
    const payload = {
        format: "zenmonkey-backup",
        version: 1,
        exportedAt: new Date().toISOString(),
        scripts: allScripts.map(({ code, enabled, options }) => ({ code, enabled, options })),
        uiSettings: state.uiSettings,
    };

    const blob = new Blob([JSON.stringify(payload, undefined, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `zenmonkey-backup-${stamp}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    elements.backupStatus.textContent = `Exported ${plural(allScripts.length, "script")}.`;
}

async function importBackup(file) {
    if (!file || !state.store) return;
    try {
        const parsed = JSON.parse(await file.text());
        const entries = Array.isArray(parsed?.scripts) ? parsed.scripts : [];
        let importedCount = 0;

        for (const entry of entries) {
            if (typeof entry?.code !== "string" || entry.code.trim().length === 0) continue;
            await state.store.create({
                code: entry.code,
                enabled: entry.enabled !== false,
                options: entry.options && typeof entry.options === "object" ? entry.options : {},
            });
            importedCount += 1;
        }

        if (parsed?.uiSettings && typeof parsed.uiSettings === "object" && state.uiSettingsActions) {
            const next = await state.uiSettingsActions.saveUiSettings(parsed.uiSettings);
            state.uiSettings = next;
            await renderGlobalSettingsView();
        }

        elements.backupStatus.textContent = `Imported ${plural(importedCount, "script")}.`;
    } catch (error) {
        elements.backupStatus.textContent = `Backup import failed: ${error instanceof Error ? error.message : String(error)}`;
    }
}

async function triggerManualUpdateCheck() {
    elements.checkUpdatesNow.disabled = true;
    elements.updatesStatus.textContent = "Checking for updates…";
    try {
        const result = await browser.runtime.sendMessage({ type: "checkScriptUpdates" });
        if (!result?.ok) {
            elements.updatesStatus.textContent = result?.error || "Update check failed.";
            return;
        }
        const { checked = 0, updated = 0, errors = [] } = result;
        let suffix = "";
        if (errors.length === 1) suffix = " (1 error)";
        else if (errors.length > 1) suffix = ` (${errors.length} errors)`;
        elements.updatesStatus.textContent = `Checked ${checked} script${checked === 1 ? "" : "s"}, updated ${updated}${suffix}.`;
    } catch (error) {
        elements.updatesStatus.textContent = error instanceof Error ? error.message : String(error);
    } finally {
        elements.checkUpdatesNow.disabled = false;
    }
}

async function saveCodeMirrorConfig() {
    if (!state.uiSettingsActions || !state.cmSettingsEditor) return;
    try {
        const parsed = JSON.parse(state.cmSettingsEditor.getValue() || "{}");
        const next = await state.uiSettingsActions.saveUiSettings({ codemirror: parsed });
        state.uiSettings = next;
        state.cmSettingsEditor.setValue(JSON.stringify(next.codemirror, undefined, 2));
        applyEditorConfigToAll(next.codemirror);
        elements.cmSettingsStatus.textContent = "CodeMirror settings saved.";
    } catch (error) {
        elements.cmSettingsStatus.textContent = `Invalid settings: ${error.message}`;
    }
}

async function resetCodeMirrorConfig() {
    if (!state.uiSettingsActions) return;
    const next = await state.uiSettingsActions.resetCodeMirrorSettings();
    state.uiSettings = next;
    state.cmSettingsEditor?.setValue(JSON.stringify(next.codemirror, undefined, 2));
    applyEditorConfigToAll(next.codemirror);
    elements.cmSettingsStatus.textContent = "CodeMirror settings reset to defaults.";
}

async function saveCustomCss() {
    if (!state.uiSettingsActions || !state.cssDashboardEditor || !state.cssPopupEditor) return;
    const next = await state.uiSettingsActions.saveUiSettings({
        customCss: {
            dashboard: state.cssDashboardEditor.getValue(),
            popup: state.cssPopupEditor.getValue(),
        },
    });
    state.uiSettings = next;
    elements.cssSettingsStatus.textContent = "Custom CSS saved.";
}

async function resetCustomCss() {
    if (!state.uiSettingsActions) return;
    const next = await state.uiSettingsActions.saveUiSettings({
        customCss: { dashboard: "", popup: "" },
    });
    state.uiSettings = next;
    state.cssDashboardEditor?.setValue("");
    state.cssPopupEditor?.setValue("");
    elements.cssSettingsStatus.textContent = "Custom CSS cleared.";
}

function syncView() {
    const isEditor = state.view === "editor";
    const isSettings = state.view === "settings";
    const isTrash = state.view === "trash";
    const isLogs = state.view === "logs";
    elements.viewLibrary.hidden = isEditor || isSettings || isTrash || isLogs;
    elements.viewEditor.hidden = !isEditor;
    elements.viewSettings.hidden = !isSettings;
    elements.viewTrash.hidden = !isTrash;
    elements.viewLogs.hidden = !isLogs;
    syncNavState();

    if (isEditor) {
        renderEditor();
    } else if (isSettings) {
        renderGlobalSettingsView();
    } else if (isTrash) {
        renderTrash();
    } else if (isLogs) {
        renderLogs();
    } else {
        renderLibrary();
    }
}

function syncFromHash() {
    const next = parseHash();
    const changedScript = next.editingId !== state.editingId || next.view !== state.view;

    if (changedScript) {
        state.codeDirty = false;
        state.savedCode = "";
        state.valuesDirty = false;
        state.savedValuesText = "{}";
        state.loadedValuesForId = undefined;
        elements.codeStatus.textContent = "";
        elements.valuesStatus.textContent = "";
        elements.settingsStatus.textContent = "";
        clearTimeout(state.settingsTimer);
    }

    state.view = next.view;
    state.editingId = next.editingId;
    state.activeTab = next.activeTab;
    state.templateContext = next.templateContext;
    syncView();
}

async function refresh() {
    if (!state.store) return;
    const [activeScripts, trashedScripts] = await Promise.all([
        state.store.list(),
        state.store.listTrash(),
    ]);
    state.scripts = activeScripts;
    state.trash = trashedScripts;
    syncView();
}

function bindSettingsEvents() {
    for (const select of [elements.optRunAt, elements.optNoframes, elements.optInjectInto]) {
        select.addEventListener("change", () => saveSettingsNow());
    }

    for (const optKey of RULE_KEYS) {
        const { overwrite, rules } = ruleInputs[optKey];
        overwrite.addEventListener("change", () => saveSettingsNow());
        rules.addEventListener("input", () => scheduleSettingsSave());
        rules.addEventListener("blur", () => {
            if (state.settingsTimer !== undefined) saveSettingsNow();
        });
    }

    elements.resetOptions.addEventListener("click", async () => {
        if (!state.store || !state.editingId) return;
        clearTimeout(state.settingsTimer);
        await state.store.updateOptions(state.editingId, {});
        elements.settingsStatus.textContent = "Overrides reset.";
    });
}

function bindEvents() {
    elements.newButton.addEventListener("click", () => {
        location.hash = "#new";
    });

    elements.back.addEventListener("click", () => {
        location.hash = "";
    });

    elements.saveCode.addEventListener("click", () => saveEditorCode());
    elements.formatValues.addEventListener("click", () => formatScriptValues());
    elements.clearValues.addEventListener("click", () => clearScriptValues());
    elements.saveValues.addEventListener("click", () => saveScriptValues());

    elements.editorToggle.addEventListener("change", async () => {
        if (!state.store || !state.editingId) return;
        await state.store.setEnabled(state.editingId, elements.editorToggle.checked);
    });

    for (const button of elements.tabButtons) {
        button.addEventListener("click", () => {
            if (!state.editingId) return;
            const { tab } = button.dataset;
            location.hash = tab === "code" ? `#script/${state.editingId}` : `#script/${state.editingId}/${tab}`;
        });
    }

    elements.search.addEventListener("input", () => {
        state.query = elements.search.value.trim().toLowerCase();
        renderLibrary();
    });

    for (const button of elements.filters) {
        button.addEventListener("click", () => {
            state.filter = button.dataset.filter;
            for (const other of elements.filters) {
                const active = other === button;
                other.classList.toggle("is-active", active);
                other.setAttribute("aria-pressed", String(active));
            }
            renderLibrary();
        });
    }

    document.addEventListener("keydown", (event) => {
        if (state.view !== "library") return;
        if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
        if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
        event.preventDefault();
        elements.search.focus();
    });

    window.addEventListener("hashchange", syncFromHash);
    bindSettingsEvents();

    for (const button of elements.themeButtons) {
        button.addEventListener("click", async () => {
            if (!state.uiSettingsActions) return;
            const theme = button.dataset.themeChoice;
            state.uiSettings = await state.uiSettingsActions.saveUiSettings({ theme });
            syncThemeButtons();
        });
    }

    for (const button of elements.paletteButtons) {
        button.addEventListener("click", async () => {
            if (!state.uiSettingsActions) return;
            const palette = button.dataset.paletteChoice;
            state.uiSettings = await state.uiSettingsActions.saveUiSettings({ palette });
            syncThemeButtons();
        });
    }

    elements.saveTemplateSettings.addEventListener("click", () => saveTemplateConfig());
    elements.resetTemplateSettings.addEventListener("click", () => resetTemplateConfig());
    elements.settingHttpOnly.addEventListener("change", async () => {
        if (!state.uiSettingsActions) return;
        state.uiSettings = await state.uiSettingsActions.saveUiSettings({
            allowHttpOnlyCookies: elements.settingHttpOnly.checked,
        });
    });
    elements.settingDownloadMode.addEventListener("change", async () => {
        if (!state.uiSettingsActions) return;
        state.uiSettings = await state.uiSettingsActions.saveUiSettings({
            downloadMode: elements.settingDownloadMode.value,
        });
    });
    elements.gmPermissionsGrid.addEventListener("change", async (event) => {
        const { target } = event;
        if (!(target instanceof HTMLInputElement) || !target.dataset.gmApiId) return;
        const item = GM_PERMISSION_ITEMS.find((entry) => entry.id === target.dataset.gmApiId);
        if (!item) return;

        const current = new Set(state.uiSettings?.disabledGmApis);
        for (const grant of item.grants) {
            if (target.checked) current.delete(grant);
            else current.add(grant);
        }
        await saveDisabledGmApis([...current]);
    });
    elements.gmEnableAll.addEventListener("click", () => saveDisabledGmApis([]));
    elements.gmDisableAll.addEventListener("click", () => saveDisabledGmApis([...ALL_GM_APIS]));
    elements.saveBlacklist.addEventListener("click", () => saveBlacklistConfig());
    elements.settingUpdateInterval.addEventListener("change", async () => {
        if (!state.uiSettingsActions) return;
        state.uiSettings = await state.uiSettingsActions.saveUiSettings({
            updateCheckInterval: elements.settingUpdateInterval.value,
        });
    });
    elements.settingUpdateEnabledOnly.addEventListener("change", async () => {
        if (!state.uiSettingsActions) return;
        state.uiSettings = await state.uiSettingsActions.saveUiSettings({
            updateOnlyEnabled: elements.settingUpdateEnabledOnly.checked,
        });
    });
    elements.checkUpdatesNow.addEventListener("click", () => triggerManualUpdateCheck());
    elements.checkScriptUpdate.addEventListener("click", () => checkCurrentScriptUpdate());
    elements.exportBackup.addEventListener("click", () => exportBackup());
    elements.importBackup.addEventListener("click", () => {
        elements.importBackupInput.value = "";
        elements.importBackupInput.click();
    });
    elements.importBackupInput.addEventListener("change", () => {
        importBackup(elements.importBackupInput.files?.[0]);
    });

    elements.saveCmSettings.addEventListener("click", () => saveCodeMirrorConfig());
    elements.resetCmSettings.addEventListener("click", () => resetCodeMirrorConfig());
    elements.saveCssSettings.addEventListener("click", () => saveCustomCss());
    elements.resetCssSettings.addEventListener("click", () => resetCustomCss());
    elements.permissionGrant.addEventListener("click", async () => {
        const result = await requestUserScriptsPermission();
        if (result.granted) {
            renderPermissionBanner(true);
            return;
        }
        renderPermissionBanner(
            false,
            "Permission was not granted automatically. Open your browser's extension settings (about:addons -> Permissions in Firefox, or chrome://extensions -> Allow user scripts in Chrome) to enable it.",
        );
    });
    elements.railToggle.addEventListener("click", () => {
        const next = !elements.shell.classList.contains("is-rail-collapsed");
        applyRailCollapsed(next);
        try {
            localStorage.setItem(RAIL_COLLAPSED_KEY, String(next));
        } catch {
            // Ignore storage errors in restricted contexts.
        }
    });
    elements.globalToggle.addEventListener("change", async () => {
        if (!state.uiSettingsActions) return;
        const enabled = await state.uiSettingsActions.setExtensionEnabled(elements.globalToggle.checked);
        renderGlobalEnabled(enabled);
    });

    let emptyArmed = false;
    let emptyTimer;
    const resetEmptyTrash = () => {
        emptyArmed = false;
        elements.emptyTrash.textContent = "Empty trash";
        if (emptyTimer) clearTimeout(emptyTimer);
    };
    elements.emptyTrash.addEventListener("click", async () => {
        if (!state.store || state.trash.length === 0) return;
        if (!emptyArmed) {
            emptyArmed = true;
            elements.emptyTrash.textContent = "Confirm empty?";
            elements.trashStatus.textContent = "Empty trash permanently? Click again to confirm.";
            emptyTimer = setTimeout(resetEmptyTrash, 4000);
            return;
        }
        resetEmptyTrash();
        const count = await state.store.emptyTrash();
        elements.trashStatus.textContent = count > 0 ? `Emptied ${plural(count, "script")}.` : "";
    });
    elements.emptyTrash.addEventListener("blur", resetEmptyTrash);

    elements.logsToggle.addEventListener("change", async () => {
        if (!state.uiSettingsActions) return;
        state.loggingEnabled = await state.uiSettingsActions.setLoggingEnabled(elements.logsToggle.checked);
        renderLogs();
    });
    elements.clearLogs.addEventListener("click", async () => {
        if (!state.loggerActions) return;
        await state.loggerActions.clearLogs();
        state.logs = [];
        renderLogs();
    });
    elements.logsSearch.addEventListener("input", () => {
        state.logQuery = elements.logsSearch.value;
        renderLogs();
    });
    for (const button of elements.logFilterButtons) {
        button.addEventListener("click", () => {
            state.logFilter = button.dataset.logFilter || "all";
            for (const btn of elements.logFilterButtons) {
                const active = btn === button;
                btn.classList.toggle("is-active", active);
                btn.setAttribute("aria-pressed", String(active));
            }
            renderLogs();
        });
    }
}

async function initialize() {
    try {
        applyRailCollapsed(localStorage.getItem(RAIL_COLLAPSED_KEY) === "true");
    } catch {
        applyRailCollapsed(false);
    }
    bindEvents();
    renderVersion();

    if (!hasExtensionApi()) {
        elements.summary.textContent = "Extension API unavailable.";
        setNotice("Open this page from the Zenmonkey extension to manage your scripts.");
        return;
    }

    try {
        const [scriptsModule, storageModule, settingsModule, uiPrefsModule, loggerModule] = await Promise.all([
            import("./js/states/scripts.js"),
            import("./js/states/storage.js"),
            import("./js/states/settings.js"),
            import("./js/ui-preferences.js"),
            import("./js/logger.js"),
        ]);
        renderPermissionBanner(await hasUserScriptsPermission());
        observeUserScriptsPermission(async () => {
            renderPermissionBanner(await hasUserScriptsPermission());
        });
        state.uiSettingsActions = settingsModule;
        state.loggerActions = loggerModule;
        state.loggingEnabled = await settingsModule.isLoggingEnabled();
        state.logs = await loggerModule.getLogs();
        renderLogs();
        settingsModule.observeLoggingEnabled((enabled) => {
            state.loggingEnabled = enabled;
            renderLogs();
        });
        loggerModule.observeLogs((logs) => {
            state.logs = logs;
            renderLogs();
        });
        renderGlobalEnabled(await settingsModule.isExtensionEnabled());
        settingsModule.observeExtensionEnabled((enabled) => renderGlobalEnabled(enabled));
        state.uiSettings = await uiPrefsModule.initUiPreferences({
            page: "dashboard",
            onUpdate: (next) => {
                state.uiSettings = next;
                syncThemeButtons();
                applyEditorConfigToAll(next.codemirror);
            },
        });
        state.store = scriptsModule.default;
        state.valueStore = storageModule.default;
        state.store.observeChanges(refresh);
        browser.storage.onChanged.addListener((changes, areaName) => {
            if (areaName !== "local" || !state.editingId) return;
            if (!Object.hasOwn(changes, `store:${state.editingId}`)) return;
            if (state.activeTab === "values" && !state.valuesDirty) {
                loadScriptValues(state.editingId, true);
            }
        });
        await state.store.initialize();
        const [activeScripts, trashedScripts] = await Promise.all([
            state.store.list(),
            state.store.listTrash(),
        ]);
        state.scripts = activeScripts;
        state.trash = trashedScripts;
        setControlsEnabled(true);
        syncFromHash();
    } catch (error) {
        console.error(error);
        elements.summary.textContent = "Library unavailable.";
        setNotice("Could not read the script library. Check the extension console.");
    }
}

initialize();
