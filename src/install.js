import { parseMetadata } from "./js/metadata/parser.js";
import scripts from "./js/states/scripts.js";
import { initUiPreferences } from "./js/ui-preferences.js";

const DEFAULT_SPLIT = 58;
const MIN_SPLIT = 28;
const MAX_SPLIT = 78;

const elements = {
    layout: document.querySelector("[data-install-layout]"),
    splitter: document.querySelector("[data-install-splitter]"),
    codeHost: document.querySelector("[data-install-code-host]"),
    lines: document.querySelector("[data-install-lines]"),
    eyebrow: document.querySelector("[data-install-eyebrow]"),
    name: document.querySelector("[data-install-name]"),
    version: document.querySelector("[data-install-version]"),
    description: document.querySelector("[data-install-description]"),
    url: document.querySelector("[data-install-url]"),
    grants: document.querySelector("[data-install-grants]"),
    matches: document.querySelector("[data-install-matches]"),
    includes: document.querySelector("[data-install-includes]"),
    connects: document.querySelector("[data-install-connects]"),
    status: document.querySelector("[data-install-status]"),
    closeBtn: document.querySelector("[data-install-close]"),
    installOnlyBtn: document.querySelector("[data-install-only]"),
    installAndCloseBtn: document.querySelector("[data-install-and-close]"),
    installAndEditBtn: document.querySelector("[data-install-and-edit]"),
};

const state = {
    scriptUrl: "",
    code: "",
    metadata: undefined,
    existingId: undefined,
    installedRecord: undefined,
    editor: undefined,
    splitPercent: DEFAULT_SPLIT,
};

function clampSplit(value) {
    return Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, value));
}

function applySplit(percent) {
    const next = clampSplit(percent);
    state.splitPercent = next;
    elements.layout.style.setProperty("--install-split", `${next.toFixed(2)}%`);
    elements.splitter.setAttribute("aria-valuenow", String(Math.round(next)));
}

function bindSplitter() {
    let dragging = false;

    const updateFromClientX = (clientX) => {
        const rect = elements.layout.getBoundingClientRect();
        if (rect.width <= 0) return;
        const percent = (clientX - rect.left) / rect.width * 100;
        applySplit(percent);
    };

    elements.splitter.addEventListener("pointerdown", (event) => {
        dragging = true;
        elements.splitter.classList.add("is-dragging");
        elements.splitter.setPointerCapture(event.pointerId);
        updateFromClientX(event.clientX);
    });

    elements.splitter.addEventListener("pointermove", (event) => {
        if (!dragging) return;
        updateFromClientX(event.clientX);
    });

    const stopDrag = (event) => {
        if (!dragging) return;
        dragging = false;
        elements.splitter.classList.remove("is-dragging");
        if (elements.splitter.hasPointerCapture(event.pointerId)) {
            elements.splitter.releasePointerCapture(event.pointerId);
        }
    };

    elements.splitter.addEventListener("pointerup", stopDrag);
    elements.splitter.addEventListener("pointercancel", stopDrag);

    elements.splitter.addEventListener("keydown", (event) => {
        const step = event.shiftKey ? 5 : 2;
        if (event.key === "ArrowLeft") {
            event.preventDefault();
            applySplit(state.splitPercent - step);
        } else if (event.key === "ArrowRight") {
            event.preventDefault();
            applySplit(state.splitPercent + step);
        }
    });
}

function createTextareaFallback({ parent, doc }) {
    const textarea = document.createElement("textarea");
    textarea.className = "code-input mono";
    textarea.readOnly = true;
    textarea.spellcheck = false;
    textarea.value = doc;
    parent.replaceChildren(textarea);
    return {
        updateConfig() {},
        destroy: () => textarea.remove(),
    };
}

async function mountCodePreview(code, config) {
    let factory = createTextareaFallback;
    try {
        const module = await import("./js/generated/codemirror.bundle.js");
        if (module?.createCodeEditor) factory = module.createCodeEditor;
    } catch (error) {
        console.error("[install] failed to load CodeMirror bundle", error);
    }

    elements.codeHost.replaceChildren();
    state.editor = factory({
        parent: elements.codeHost,
        doc: code,
        config,
        readOnly: true,
    });
}

function createPill(text, { prefix, muted = false } = {}) {
    const pill = document.createElement("span");
    pill.className = muted ? "install-pill install-pill-muted" : "install-pill";
    if (prefix) {
        const tag = document.createElement("span");
        tag.className = "install-pill-prefix";
        tag.textContent = prefix;
        pill.append(tag);
    }
    pill.append(document.createTextNode(text));
    return pill;
}

function renderPills(container, items, emptyText) {
    if (!items || items.length === 0) {
        container.replaceChildren(createPill(emptyText, { muted: true }));
        return;
    }
    container.replaceChildren(...items.map((item) => (
        typeof item === "string"
            ? createPill(item)
            : createPill(item.value, { prefix: item.prefix })
    )));
}

function renderMetadata(metadata, scriptUrl) {
    const isUpdate = Boolean(state.existingId);
    elements.eyebrow.textContent = isUpdate ? "Update Userscript" : "Install Userscript";
    elements.name.textContent = metadata.name || "Untitled script";

    if (metadata.version) {
        elements.version.textContent = `v${metadata.version}`;
        elements.version.hidden = false;
    } else {
        elements.version.hidden = true;
    }

    if (metadata.description) {
        elements.description.textContent = metadata.description;
        elements.description.title = metadata.description;
        elements.description.hidden = false;
    } else {
        elements.description.hidden = true;
    }

    elements.url.textContent = scriptUrl;
    renderPills(elements.grants, metadata.grant, "none");
    renderPills(elements.matches, metadata.match, "None declared");
    renderPills(elements.includes, metadata.include, "None declared");
    renderPills(elements.connects, metadata.connect, "None declared");

    const verb = isUpdate ? "Update" : "Install";
    elements.installOnlyBtn.textContent = verb;
    elements.installAndCloseBtn.textContent = `${verb} & Close`;
    elements.installAndEditBtn.textContent = `${verb} & Edit`;
}

function setActionButtonsDisabled(disabled) {
    elements.installOnlyBtn.disabled = disabled;
    elements.installAndCloseBtn.disabled = disabled;
    elements.installAndEditBtn.disabled = disabled;
}

async function performInstall() {
    if (state.installedRecord) return state.installedRecord;
    if (!state.code) throw new Error("No script code loaded.");

    setActionButtonsDisabled(true);
    elements.status.textContent = "Installing…";

    try {
        const targetId = state.existingId;
        const record = targetId
            ? await scripts.update(targetId, state.code)
            : await scripts.add(state.code);

        state.installedRecord = record;
        state.existingId = record?.id;
        elements.status.textContent = targetId ? "Script updated." : "Script installed.";
        elements.installOnlyBtn.textContent = "Installed";
        return record;
    } catch (error) {
        setActionButtonsDisabled(false);
        elements.status.textContent = "Installation failed.";
        throw error;
    } finally {
        elements.installAndCloseBtn.disabled = false;
        elements.installAndEditBtn.disabled = false;
        elements.installOnlyBtn.disabled = Boolean(state.installedRecord);
    }
}

async function closeCurrentTab() {
    const current = await browser.tabs.getCurrent().catch(() => {});
    if (current?.id !== undefined) {
        await browser.tabs.remove(current.id);
        return;
    }
    window.close();
}

function bindActions() {
    elements.closeBtn.addEventListener("click", () => {
        closeCurrentTab().catch((error) => console.error("[install] close failed", error));
    });

    elements.installOnlyBtn.addEventListener("click", () => {
        performInstall().catch((error) => console.error("[install] install failed", error));
    });

    elements.installAndCloseBtn.addEventListener("click", async () => {
        try {
            await performInstall();
            await closeCurrentTab();
        } catch (error) {
            console.error("[install] install & close failed", error);
        }
    });

    elements.installAndEditBtn.addEventListener("click", async () => {
        try {
            const record = await performInstall();
            if (!record?.id) return;
            location.assign(browser.runtime.getURL(`dashboard.html#script/${record.id}`));
        } catch (error) {
            console.error("[install] install & edit failed", error);
        }
    });
}

function findMatchingScript(existingList, metadata) {
    const name = metadata?.name ?? "";
    if (!name) return;
    const namespace = metadata?.namespace ?? "";
    return existingList.find((item) => (item.metadata?.name ?? "") === name
        && (item.metadata?.namespace ?? "") === namespace);
}

async function initialize() {
    applySplit(DEFAULT_SPLIT);
    bindSplitter();
    bindActions();

    const uiSettings = await initUiPreferences({
        page: "dashboard",
        onUpdate: (next) => state.editor?.updateConfig(next.codemirror),
    });

    const params = new URLSearchParams(location.search);
    const scriptUrl = params.get("url") ?? "";
    state.scriptUrl = scriptUrl;
    elements.url.textContent = scriptUrl || "—";

    if (!scriptUrl) {
        elements.name.textContent = "Missing script URL";
        elements.lines.textContent = "Error";
        elements.status.textContent = "No .user.js URL was provided.";
        return;
    }

    try {
        elements.status.textContent = "Fetching script…";
        const response = await fetch(scriptUrl);
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        const code = await response.text();
        state.code = code;

        const lineCount = code.split(/\r?\n/).length;
        elements.lines.textContent = `${lineCount} lines`;

        const { metadata } = parseMetadata(code);
        state.metadata = metadata;

        const existingList = await scripts.initialize();
        state.existingId = findMatchingScript(existingList, metadata)?.id;

        renderMetadata(metadata, scriptUrl);
        await mountCodePreview(code, uiSettings.codemirror);

        setActionButtonsDisabled(false);
        elements.status.textContent = "Ready to install.";
    } catch (error) {
        console.error("[install] failed to fetch script", error);
        elements.name.textContent = "Could not load script";
        elements.lines.textContent = "Error";
        elements.status.textContent = `Failed to load ${scriptUrl} (${error.message}).`;
    }
}

initialize();
