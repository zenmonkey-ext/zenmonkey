import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { syntaxHighlighting } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { EditorView, lineNumbers } from "@codemirror/view";
import { zenmonkeyHighlightStyle } from "../../src/js/editor/highlight-theme.js";
import { metablockHighlight } from "../../src/js/editor/metablock-highlight.js";

const THEME_STORAGE_KEY = "zenmonkey-docs-theme";

const SEARCH_INDEX = [
    { title: "Getting Started", group: "Guide", path: "guide/getting-started.html", keywords: "install firefox chrome bun build permissions userscripts" },
    { title: "Creating Your First Script", group: "Guide", path: "guide/getting-started.html#first-script", keywords: "new script template popup" },
    { title: "Automatic .user.js Installer", group: "Guide", path: "guide/getting-started.html#installer", keywords: "install greasyfork url interceptor" },
    { title: "Metadata Block (==UserScript==)", group: "Guide", path: "guide/metadata.html", keywords: "header directives tags localized" },
    { title: "Identity Tags (@name, @version, @icon)", group: "Guide", path: "guide/metadata.html#identity", keywords: "namespace description author" },
    { title: "Execution (@run-at, @inject-into, @noframes)", group: "Guide", path: "guide/metadata.html#execution", keywords: "document-start document-end document-idle page userscript" },
    { title: "Wrapper Directives (@unwrap, @top-level-await)", group: "Guide", path: "guide/metadata.html#wrapper", keywords: "async await closure" },
    { title: "External Assets (@require, @resource)", group: "Guide", path: "guide/metadata.html#assets", keywords: "library cache cdn" },
    { title: "Updates & Links (@updateURL, @downloadURL)", group: "Guide", path: "guide/metadata.html#updates", keywords: "supportURL homepageURL connect" },
    { title: "Match Patterns Syntax", group: "Guide", path: "guide/matching.html#match-patterns", keywords: "@match @exclude-match <all_urls> .tld scheme host path" },
    { title: "@include & @exclude (Globs & Regex)", group: "Guide", path: "guide/matching.html#include-exclude", keywords: "wildcard regex pattern" },
    { title: "Global URL Blacklist", group: "Guide", path: "guide/matching.html#blacklist", keywords: "block disable excludeMatch settings" },
    { title: "Template Placeholders", group: "Guide", path: "guide/templates.html", keywords: "{{name}} {{url}} {{host}} {{origin}} {{title}} {{favicon}} {{date}}" },
    { title: "Settings & Permissions", group: "Guide", path: "guide/settings.html", keywords: "gm api permissions blacklist logs backup restore codemirror custom css" },
    { title: "GM_info & GM_log", group: "API", path: "api/gm-apis.html#info-log", keywords: "GM.info GM.log metadata version logs" },
    { title: "Storage (GM_getValue / GM_setValue)", group: "API", path: "api/gm-apis.html#storage", keywords: "GM_getValues GM_setValues GM_deleteValue GM_listValues GM_addValueChangeListener GM.getValue" },
    { title: "Network (GM_xmlhttpRequest / GM_download)", group: "API", path: "api/gm-apis.html#network", keywords: "GM.xmlHttpRequest GM.download xhr cors headers abort" },
    { title: "DOM & Styles (GM_addStyle / GM_addElement)", group: "API", path: "api/gm-apis.html#dom", keywords: "GM.addStyle GM.addElement insertCSS csp" },
    { title: "Tabs & Notifications (GM_openInTab / GM_notification)", group: "API", path: "api/gm-apis.html#tabs-notifications", keywords: "GM.openInTab GM.notification onclose onclick ondone" },
    { title: "Cookies (GM_cookie)", group: "API", path: "api/gm-apis.html#cookies", keywords: "GM.cookie list set delete httpOnly" },
    { title: "Menu & Clipboard", group: "API", path: "api/gm-apis.html#menu-clipboard", keywords: "GM_registerMenuCommand GM_unregisterMenuCommand GM_setClipboard" },
    { title: "Resources (GM_getResourceText / URL)", group: "API", path: "api/gm-apis.html#resources", keywords: "GM.getResourceText GM.getResourceURL @resource blob data" },
    { title: "unsafeWindow", group: "API", path: "api/window-grants.html#unsafe-window", keywords: "wrappedJSObject MAIN world page window" },
    { title: "window.close & window.focus", group: "API", path: "api/window-grants.html#close-focus", keywords: "tab close focus activate" },
    { title: "window.onurlchange", group: "API", path: "api/window-grants.html#onurlchange", keywords: "spa navigation urlchange popstate hashchange" },
];

const docsTheme = EditorView.theme({
    "&": {
        backgroundColor: "var(--cm-bg)",
        color: "var(--ink)",
        fontFamily: "var(--mono)",
        fontSize: "13px",
        lineHeight: "1.6",
    },
    ".cm-scroller": {
        overflow: "auto",
        fontFamily: "var(--mono)",
    },
    ".cm-content": {
        padding: "12px 0",
    },
    ".cm-line": {
        padding: "0 16px 0 12px",
    },
    ".cm-gutters": {
        backgroundColor: "var(--cm-gutter)",
        color: "var(--ink-faint)",
        borderRight: "1px solid var(--border)",
        paddingLeft: "4px",
        paddingRight: "4px",
        userSelect: "none",
    },
    ".cm-activeLine, .cm-activeLineGutter": {
        backgroundColor: "transparent",
    },
    "&.cm-focused": {
        outline: "none",
    },
});

function resolveDocsRoot() {
    const rootAttr = document.documentElement.dataset.docsRoot;
    return rootAttr ?? "./";
}

function getEffectiveTheme(preference) {
    if (preference === "light" || preference === "dark") return preference;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(preference) {
    const resolved = getEffectiveTheme(preference);
    document.documentElement.dataset.theme = resolved;
    document.documentElement.dataset.themePref = preference;

    for (const button of document.querySelectorAll("[data-theme-toggle]")) {
        button.textContent = resolved === "dark" ? "Light" : "Dark";
        button.setAttribute("aria-label", `Switch to ${resolved === "dark" ? "light" : "dark"} theme`);
    }
}

function initTheme() {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) ?? "system";
    applyTheme(saved);

    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        if ((localStorage.getItem(THEME_STORAGE_KEY) ?? "system") === "system") {
            applyTheme("system");
        }
    });

    for (const button of document.querySelectorAll("[data-theme-toggle]")) {
        button.addEventListener("click", () => {
            const current = getEffectiveTheme(localStorage.getItem(THEME_STORAGE_KEY) ?? "system");
            const next = current === "dark" ? "light" : "dark";
            localStorage.setItem(THEME_STORAGE_KEY, next);
            applyTheme(next);
        });
    }
}

function mountCodeMirrorExamples() {
    const blocks = [...document.querySelectorAll("pre[data-cm-example]")];
    for (const pre of blocks) {
        const rawCode = (pre.textContent ?? "").replace(/^\n/, "").replace(/\n\s*$/, "");
        const lang = pre.dataset.lang ?? "js";
        const title = pre.dataset.title ?? (lang === "json" ? "config.json" : "userscript.user.js");

        const card = document.createElement("div");
        card.className = "cm-card";

        const header = document.createElement("div");
        header.className = "cm-card-head";

        const label = document.createElement("span");
        label.className = "cm-card-title";
        label.textContent = title;

        const copyButton = document.createElement("button");
        copyButton.type = "button";
        copyButton.className = "cm-copy-btn";
        copyButton.textContent = "Copy";
        copyButton.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(rawCode);
                copyButton.textContent = "Copied";
                setTimeout(() => {
                    copyButton.textContent = "Copy";
                }, 1500);
            } catch {
                copyButton.textContent = "Failed";
            }
        });

        const host = document.createElement("div");
        host.className = "cm-card-body";

        header.append(label, copyButton);
        card.append(header, host);
        pre.replaceWith(card);

        const langExt = lang === "json" ? json() : javascript();
        const view = new EditorView({
            state: EditorState.create({
                doc: rawCode,
                extensions: [
                    EditorState.readOnly.of(true),
                    lineNumbers(),
                    langExt,
                    syntaxHighlighting(zenmonkeyHighlightStyle),
                    ...metablockHighlight,
                    docsTheme,
                ],
            }),
            parent: host,
        });
        host.dataset.cmLines = String(view.state.doc.lines);
    }
}

function initTocHighlight() {
    const tocLinks = [...document.querySelectorAll(".toc a[href^='#']")];
    if (tocLinks.length === 0) return;

    const pairs = tocLinks
        .map((link) => {
            const id = link.getAttribute("href").slice(1);
            const heading = document.querySelector(`#${CSS.escape(id)}`);
            return heading ? { link, heading } : undefined;
        })
        .filter(Boolean);

    if (pairs.length === 0) return;

    const linkByHeading = new Map(pairs.map(({ heading, link }) => [heading, link]));
    const setActive = (activeLink) => {
        for (const { link } of pairs) {
            link.classList.toggle("is-active", link === activeLink);
        }
    };

    setActive(pairs[0].link);

    const observer = new IntersectionObserver((entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (!visible) return;
        const link = linkByHeading.get(visible.target);
        if (link) setActive(link);
    }, { rootMargin: "-70px 0px -70% 0px", threshold: 0 });

    for (const { heading } of pairs) observer.observe(heading);
}

function initMobileDrawer() {
    const toggle = document.querySelector("[data-drawer-toggle]");
    const sidebar = document.querySelector("[data-docs-sidebar]");
    if (!toggle || !sidebar) return;

    toggle.addEventListener("click", () => {
        const open = sidebar.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", String(open));
    });

    sidebar.addEventListener("click", (event) => {
        if (!(event.target instanceof HTMLAnchorElement)) return;
        sidebar.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
    });
}

function initSearchModal() {
    const triggers = [...document.querySelectorAll("[data-search-open]")];
    if (triggers.length === 0) return;

    const root = resolveDocsRoot();
    const backdrop = document.createElement("div");
    backdrop.className = "search-backdrop";
    backdrop.hidden = true;
    backdrop.innerHTML = `
        <div class="search-modal" role="dialog" aria-modal="true" aria-label="Search documentation">
            <div class="search-head">
                <input class="search-input" type="search" placeholder="Search APIs, @directives, match patterns..." autocomplete="off" data-search-field>
                <button class="search-esc" type="button" data-search-close>Esc</button>
            </div>
            <ul class="search-results" data-search-results></ul>
        </div>
    `;
    document.body.append(backdrop);

    const input = backdrop.querySelector("[data-search-field]");
    const resultsList = backdrop.querySelector("[data-search-results]");
    const closeBtn = backdrop.querySelector("[data-search-close]");

    const renderResults = (query) => {
        const q = query.trim().toLowerCase();
        const matches = q.length === 0
            ? SEARCH_INDEX.slice(0, 8)
            : SEARCH_INDEX.filter((item) =>
                `${item.title} ${item.group} ${item.keywords}`.toLowerCase().includes(q),
            ).slice(0, 12);

        if (matches.length === 0) {
            resultsList.innerHTML = `<li class="search-empty">No matching documentation entries.</li>`;
            return;
        }

        resultsList.replaceChildren(...matches.map((item) => {
            const li = document.createElement("li");
            const link = document.createElement("a");
            link.className = "search-item";
            link.href = `${root}${item.path}`;

            const group = document.createElement("span");
            group.className = "search-item-group";
            group.textContent = item.group;

            const title = document.createElement("span");
            title.className = "search-item-title";
            title.textContent = item.title;

            link.append(group, title);
            link.addEventListener("click", () => {
                backdrop.hidden = true;
            });
            li.append(link);
            return li;
        }));
    };

    const open = () => {
        backdrop.hidden = false;
        input.value = "";
        renderResults("");
        requestAnimationFrame(() => input.focus());
    };

    const close = () => {
        backdrop.hidden = true;
    };

    for (const btn of triggers) btn.addEventListener("click", open);
    closeBtn.addEventListener("click", close);
    backdrop.addEventListener("click", (event) => {
        if (event.target === backdrop) close();
    });
    input.addEventListener("input", () => renderResults(input.value));

    document.addEventListener("keydown", (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            if (backdrop.hidden) open();
            else close();
        } else if (event.key === "Escape" && !backdrop.hidden) {
            close();
        }
    });
}

initTheme();
mountCodeMirrorExamples();
initTocHighlight();
initMobileDrawer();
initSearchModal();
