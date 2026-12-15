import { basicSetup } from "codemirror";
import { css } from "@codemirror/lang-css";
import { javascript, javascriptLanguage, scopeCompletionSource } from "@codemirror/lang-javascript";
import { json, jsonParseLinter } from "@codemirror/lang-json";
import { indentLess, insertTab } from "@codemirror/commands";
import { indentUnit, syntaxHighlighting } from "@codemirror/language";
import { lintGutter, linter } from "@codemirror/lint";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { gmCompletionSource } from "./gm-autocomplete.js";
import { zenmonkeyHighlightStyle } from "./highlight-theme.js";
import { metablockCompletionSource } from "./metablock-autocomplete.js";
import { metablockHighlight, metablockLinter } from "./metablock-highlight.js";

const editorTheme = EditorView.theme({
    "&": {
        height: "100%",
        backgroundColor: "var(--bg)",
        color: "var(--ink)",
        fontFamily: "var(--mono)",
        fontSize: "13px",
    },
    ".cm-scroller": {
        overflow: "auto",
        fontFamily: "var(--mono)",
        lineHeight: "1.6",
    },
    ".cm-content": {
        padding: "14px 0",
        caretColor: "var(--accent)",
    },
    ".cm-gutters": {
        backgroundColor: "var(--bg-rail)",
        color: "var(--ink-faint)",
        borderRight: "1px solid var(--border)",
        userSelect: "none",
    },
    ".cm-lineNumbers .cm-gutterElement": {
        padding: "0 12px 0 14px",
        minWidth: "44px",
    },
    ".cm-activeLine": {
        backgroundColor: "color-mix(in srgb, var(--accent-soft) 48%, transparent)",
    },
    ".cm-activeLineGutter": {
        backgroundColor: "var(--muted)",
        color: "var(--ink)",
    },
    ".cm-selectionBackground, .cm-selectionLayer .cm-selectionBackground, .cm-content ::selection": {
        backgroundColor: "color-mix(in srgb, var(--accent) 22%, transparent)",
    },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
        backgroundColor: "color-mix(in srgb, var(--accent) 28%, transparent)",
    },
    ".cm-selectionMatch": {
        backgroundColor: "color-mix(in srgb, var(--accent) 16%, transparent)",
    },
    ".cm-searchMatch": {
        backgroundColor: "color-mix(in srgb, var(--accent) 22%, transparent)",
        outline: "1px solid color-mix(in srgb, var(--accent) 42%, transparent)",
        borderRadius: "2px",
    },
    ".cm-searchMatch.cm-searchMatch-selected": {
        backgroundColor: "color-mix(in srgb, var(--accent) 36%, transparent)",
        outline: "1px solid var(--accent)",
    },
    "&.cm-focused .cm-matchingBracket": {
        backgroundColor: "color-mix(in srgb, var(--accent) 20%, transparent)",
        outline: "1px solid color-mix(in srgb, var(--accent) 45%, transparent)",
        color: "inherit",
    },
    "&.cm-focused .cm-nonmatchingBracket": {
        backgroundColor: "var(--danger-soft)",
        outline: "1px solid var(--danger)",
    },
    ".cm-foldGutter .cm-gutterElement": {
        color: "var(--ink-faint)",
    },
    ".cm-foldGutter .cm-gutterElement:hover": {
        color: "var(--ink)",
    },
    ".cm-foldPlaceholder": {
        backgroundColor: "var(--muted)",
        border: "1px solid var(--border)",
        color: "var(--ink-soft)",
        borderRadius: "var(--radius-sm)",
        padding: "0 5px",
        margin: "0 2px",
    },
    ".cm-placeholder": {
        color: "var(--ink-faint)",
    },
    ".cm-snippetField": {
        backgroundColor: "var(--accent-soft)",
        borderRadius: "3px",
        outline: "1px solid color-mix(in srgb, var(--accent) 40%, transparent)",
    },
    ".cm-specialChar": {
        color: "var(--danger)",
    },
    ".cm-cursor, .cm-dropCursor": {
        borderLeftColor: "var(--accent)",
    },
    ".cm-panels": {
        backgroundColor: "var(--bg-rail)",
        color: "var(--ink)",
        borderTop: "1px solid var(--border)",
    },
    ".cm-panels-top": {
        borderTop: "none",
        borderBottom: "1px solid var(--border)",
    },
    ".cm-panel.cm-search, .cm-panel.cm-dialog": {
        padding: "8px 12px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: "6px",
        fontFamily: "var(--sans)",
        fontSize: "12.5px",
        backgroundColor: "var(--bg-rail)",
        color: "var(--ink)",
    },
    ".cm-panel input, .cm-panel button, .cm-panel label": {
        margin: "0",
    },
    ".cm-panel .cm-textfield": {
        backgroundColor: "var(--card)",
        color: "var(--ink)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-sm)",
        padding: "4px 8px",
        fontFamily: "var(--mono)",
        fontSize: "12px",
        outline: "none",
    },
    ".cm-panel .cm-textfield::placeholder": {
        color: "var(--ink-faint)",
    },
    ".cm-panel .cm-textfield:focus": {
        borderColor: "var(--accent)",
        boxShadow: "0 0 0 2px var(--ring)",
    },
    ".cm-panel .cm-button": {
        backgroundImage: "none",
        backgroundColor: "var(--card)",
        color: "var(--ink)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-sm)",
        padding: "4px 9px",
        fontFamily: "inherit",
        fontSize: "12px",
        cursor: "pointer",
    },
    ".cm-panel .cm-button:hover": {
        backgroundColor: "var(--muted)",
        borderColor: "var(--border-hover)",
    },
    ".cm-panel.cm-search label": {
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        color: "var(--ink-soft)",
        fontSize: "12px",
    },
    ".cm-panel.cm-search input[type=\"checkbox\"]": {
        accentColor: "var(--accent)",
    },
    ".cm-panel button[name=\"close\"], .cm-dialog-close": {
        color: "var(--ink-faint)",
        backgroundColor: "transparent",
        border: "1px solid transparent",
        borderRadius: "var(--radius-sm)",
        fontSize: "16px",
        lineHeight: "1",
        padding: "2px 6px",
        marginLeft: "auto",
        cursor: "pointer",
    },
    ".cm-panel button[name=\"close\"]:hover, .cm-dialog-close:hover": {
        backgroundColor: "var(--muted)",
        color: "var(--ink)",
    },
    ".cm-tooltip": {
        backgroundColor: "var(--card)",
        color: "var(--ink)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-md)",
        boxShadow: "var(--shadow-lg)",
        fontFamily: "inherit",
        fontSize: "12.5px",
    },
    ".cm-tooltip .cm-tooltip-arrow:before": {
        borderTopColor: "var(--border)",
        borderBottomColor: "var(--border)",
    },
    ".cm-tooltip .cm-tooltip-arrow:after": {
        borderTopColor: "var(--card)",
        borderBottomColor: "var(--card)",
    },
    ".cm-tooltip-section:not(:first-child)": {
        borderTop: "1px solid var(--border)",
    },
    ".cm-tooltip-lint": {
        maxWidth: "420px",
        padding: "4px",
    },
    ".cm-diagnostic": {
        padding: "6px 10px",
        borderRadius: "var(--radius-sm)",
        lineHeight: "1.45",
    },
    ".cm-diagnostic-error": {
        borderLeft: "3px solid var(--danger)",
    },
    ".cm-diagnostic-warning": {
        borderLeft: "3px solid var(--warn-ink)",
    },
    ".cm-diagnostic-info": {
        borderLeft: "3px solid var(--accent)",
    },
    ".cm-diagnostic-hint": {
        borderLeft: "3px solid var(--ink-faint)",
    },
    ".cm-diagnosticAction": {
        backgroundImage: "none",
        backgroundColor: "var(--card)",
        color: "var(--ink)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-sm)",
        padding: "2px 7px",
        fontSize: "11.5px",
        cursor: "pointer",
    },
    ".cm-diagnosticSource": {
        color: "var(--ink-faint)",
        fontSize: "11px",
        marginTop: "2px",
    },
    ".cm-panel.cm-panel-lint": {
        backgroundColor: "var(--bg-rail)",
        color: "var(--ink)",
        fontFamily: "var(--sans)",
        fontSize: "12.5px",
    },
    ".cm-panel.cm-panel-lint ul li": {
        padding: "4px 10px",
    },
    ".cm-panel.cm-panel-lint ul [aria-selected]": {
        backgroundColor: "var(--accent-soft)",
        color: "var(--ink)",
    },
    ".cm-tooltip.cm-tooltip-autocomplete": {
        padding: "4px",
        minWidth: "260px",
        maxHeight: "280px",
    },
    ".cm-tooltip-autocomplete > ul": {
        fontFamily: "var(--mono)",
        fontSize: "12.5px",
    },
    ".cm-tooltip-autocomplete ul li": {
        padding: "4px 8px",
        borderRadius: "var(--radius-sm)",
        display: "flex",
        alignItems: "center",
        gap: "8px",
    },
    ".cm-tooltip-autocomplete ul li[aria-selected]": {
        backgroundColor: "var(--accent-soft)",
        color: "var(--ink)",
    },
    ".cm-completionMatchedText": {
        textDecoration: "none",
        fontWeight: "600",
        color: "var(--accent)",
    },
    ".cm-completionDetail": {
        color: "var(--ink-faint)",
        fontStyle: "normal",
        fontSize: "11.5px",
        marginLeft: "auto",
        maxWidth: "220px",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
    },
    ".cm-tooltip.cm-completionInfo": {
        padding: "8px 10px",
        maxWidth: "360px",
        lineHeight: "1.45",
        color: "var(--ink-soft)",
        fontSize: "12px",
    },
});

function buildDynamicTheme(config) {
    const fontSize = Number.isFinite(config?.fontSize) ? config.fontSize : 13;
    const lineHeight = Number.isFinite(config?.lineHeight) ? config.lineHeight : 1.6;
    const rules = {
        "&": { fontSize: `${fontSize}px` },
        ".cm-scroller": { lineHeight: String(lineHeight) },
    };

    if (config?.lineNumbers === false) {
        rules[".cm-lineNumbers"] = { display: "none" };
    }
    if (config?.highlightActiveLine === false) {
        rules[".cm-activeLine"] = { backgroundColor: "transparent" };
        rules[".cm-activeLineGutter"] = { backgroundColor: "transparent", color: "var(--ink-faint)" };
    }

    return EditorView.theme(rules);
}

function createEditorView({ parent, doc = "", config = {}, readOnly = false, extensions = [], onChange, onSave }) {
    const tabSizeCompartment = new Compartment();
    const indentUnitCompartment = new Compartment();
    const lineWrappingCompartment = new Compartment();
    const dynamicThemeCompartment = new Compartment();

    const tabBindings = [
        { key: "Tab", run: insertTab },
        { key: "Shift-Tab", run: indentLess },
    ];

    const saveBinding = {
        key: "Mod-s",
        run() {
            onSave?.();
            return true;
        },
    };

    const updateListener = EditorView.updateListener.of((update) => {
        if (update.docChanged) onChange?.(update.state.doc.toString());
    });

    const tabSize = Number.isSafeInteger(config?.tabSize) ? config.tabSize : 4;
    const indent = typeof config?.indentUnit === "string" && config.indentUnit.length > 0 ? config.indentUnit : "\t";
    const viewExtensions = [
        basicSetup,
        syntaxHighlighting(zenmonkeyHighlightStyle),
        ...extensions,
        editorTheme,
        tabSizeCompartment.of(EditorState.tabSize.of(tabSize)),
        indentUnitCompartment.of(indentUnit.of(indent)),
        lineWrappingCompartment.of(config?.lineWrapping ? EditorView.lineWrapping : []),
        dynamicThemeCompartment.of(buildDynamicTheme(config)),
        ...readOnly ? [EditorState.readOnly.of(true)] : [],
        keymap.of([saveBinding, ...tabBindings]),
        updateListener,
    ];

    const view = new EditorView({
        parent,
        state: EditorState.create({
            doc,
            extensions: viewExtensions,
        }),
    });

    return {
        getValue() {
            return view.state.doc.toString();
        },
        setValue(next = "") {
            const current = view.state.doc.toString();
            if (current === next) return;
            view.dispatch({
                changes: { from: 0, to: current.length, insert: next },
            });
        },
        updateConfig(nextConfig = {}) {
            const nextTabSize = Number.isSafeInteger(nextConfig.tabSize) ? nextConfig.tabSize : 4;
            const nextIndent = typeof nextConfig.indentUnit === "string" && nextConfig.indentUnit.length > 0 ? nextConfig.indentUnit : "\t";
            view.dispatch({
                effects: [
                    tabSizeCompartment.reconfigure(EditorState.tabSize.of(nextTabSize)),
                    indentUnitCompartment.reconfigure(indentUnit.of(nextIndent)),
                    lineWrappingCompartment.reconfigure(nextConfig.lineWrapping ? EditorView.lineWrapping : []),
                    dynamicThemeCompartment.reconfigure(buildDynamicTheme(nextConfig)),
                ],
            });
        },
        focus() {
            view.focus();
        },
        destroy() {
            view.destroy();
        },
    };
}

export function createCodeEditor({ parent, doc = "", config, readOnly = false, onChange, onSave }) {
    return createEditorView({
        parent,
        doc,
        config,
        readOnly,
        extensions: [
            javascript(),
            javascriptLanguage.data.of({ autocomplete: metablockCompletionSource }),
            javascriptLanguage.data.of({ autocomplete: gmCompletionSource }),
            javascriptLanguage.data.of({ autocomplete: scopeCompletionSource(window) }),
            metablockHighlight,
            metablockLinter,
        ],
        onChange,
        onSave,
    });
}

export function createJsonEditor({ parent, doc = "", config, onChange, onSave }) {
    return createEditorView({
        parent,
        doc,
        config,
        extensions: [json(), lintGutter(), linter(jsonParseLinter(), { delay: 200 })],
        onChange,
        onSave,
    });
}

export function createCssEditor({ parent, doc = "", config, onChange, onSave }) {
    return createEditorView({
        parent,
        doc,
        config,
        extensions: [css()],
        onChange,
        onSave,
    });
}
