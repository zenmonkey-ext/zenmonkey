import { lintGutter, linter } from "@codemirror/lint";
import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin } from "@codemirror/view";

export const KNOWN_TAGS = new Set([
    "name", "namespace", "match", "exclude-match", "include", "exclude",
    "version", "description", "icon", "require", "resource", "run-at",
    "noframes", "grant", "inject-into", "downloadurl", "updateurl",
    "supporturl", "homepageurl", "homepage", "author", "connect",
    "antifeature", "compatible", "unwrap", "tag", "top-level-await",
]);

const URL_TAGS = new Set([
    "match", "exclude-match", "include", "exclude", "downloadurl",
    "updateurl", "supporturl", "homepageurl", "homepage", "icon", "require",
]);

const ENUM_TAGS = new Set(["run-at", "inject-into", "connect"]);

export const VALID_RUN_AT = new Set(["document-start", "document-end", "document-idle"]);
export const VALID_INJECT_INTO = new Set(["page", "auto", "content", "userscript"]);
export const FLAG_TAGS = new Set(["noframes", "unwrap", "top-level-await"]);

const lineMetaDeco = Decoration.line({ class: "cm-meta-line" });
const lineHeaderDeco = Decoration.line({ class: "cm-meta-line cm-meta-header-line" });
const delimiterMark = Decoration.mark({ class: "cm-meta-delimiter" });
const keyMark = Decoration.mark({ class: "cm-meta-key" });
const keyUnknownMark = Decoration.mark({ class: "cm-meta-key-unknown" });
const localeMark = Decoration.mark({ class: "cm-meta-locale" });
const valueMark = Decoration.mark({ class: "cm-meta-value" });
const valueStrongMark = Decoration.mark({ class: "cm-meta-value-strong" });
const urlMark = Decoration.mark({ class: "cm-meta-url" });
const grantMark = Decoration.mark({ class: "cm-meta-grant" });
const enumMark = Decoration.mark({ class: "cm-meta-enum" });
const numberMark = Decoration.mark({ class: "cm-meta-number" });
const invalidMark = Decoration.mark({ class: "cm-meta-invalid" });

export function findMetablockRange(doc) {
    let startLine;

    for (let index = 1; index <= doc.lines; index++) {
        const { text } = doc.line(index);
        if (startLine === undefined) {
            if (/^\s*\/\/\s*==userscript==\s*$/i.test(text)) startLine = index;
            continue;
        }
        if (/^\s*\/\/\s*==\/userscript==\s*$/i.test(text)) {
            return { startLine, endLine: index, closed: true };
        }
    }

    if (startLine !== undefined) {
        return { startLine, endLine: doc.lines, closed: false };
    }
}

export function parseDirectiveLine(line) {
    const prefixMatch = /^(\s*\/\/\s*)(@.*)$/.exec(line.text);
    if (!prefixMatch) return;

    const directiveOffset = line.from + prefixMatch[1].length;
    const content = prefixMatch[2];
    const parsed = /^(@([\w-]+))(?::([\w-]+))?(?:(\s+)(.*))?$/.exec(content);

    if (!parsed) {
        return { valid: false, from: directiveOffset, to: line.to };
    }

    const [, atTag, rawName, locale, gap = "", rawValue = ""] = parsed;
    const name = rawName.toLowerCase();
    const tagEnd = directiveOffset + atTag.length;
    const localeEnd = locale === undefined ? tagEnd : tagEnd + 1 + locale.length;
    const valueFrom = localeEnd + gap.length;
    const trimmedValue = rawValue.trimEnd();

    return {
        valid: true,
        directiveOffset,
        tagEnd,
        locale,
        localeEnd,
        name,
        valueFrom,
        trimmedValue,
    };
}

function addResourceMarks(builder, valueFrom, rawValue) {
    const match = /^(\S+)(\s+)(\S(?:.*\S)?)$/.exec(rawValue);
    if (!match) {
        builder.add(valueFrom, valueFrom + rawValue.length, invalidMark);
        return;
    }

    const [, resName, gap, resUrl] = match;
    const nameEnd = valueFrom + resName.length;
    const urlStart = nameEnd + gap.length;

    builder.add(valueFrom, nameEnd, valueStrongMark);
    builder.add(urlStart, urlStart + resUrl.length, urlMark);
}

function isInvalidTagValue(name, trimmed) {
    if (name === "run-at") return !VALID_RUN_AT.has(trimmed);
    if (name === "inject-into") return !VALID_INJECT_INTO.has(trimmed);
    return false;
}

function addValueMark(builder, name, valueFrom, trimmed) {
    if (!trimmed) return;

    if (name === "resource") {
        addResourceMarks(builder, valueFrom, trimmed);
        return;
    }

    if (isInvalidTagValue(name, trimmed)) {
        builder.add(valueFrom, valueFrom + trimmed.length, invalidMark);
        return;
    }

    let mark = valueMark;
    if (URL_TAGS.has(name)) mark = urlMark;
    else if (name === "grant") mark = grantMark;
    else if (ENUM_TAGS.has(name)) mark = enumMark;
    else if (name === "version") mark = numberMark;

    builder.add(valueFrom, valueFrom + trimmed.length, mark);
}

function addDirectiveMarks(builder, line) {
    const info = parseDirectiveLine(line);
    if (!info) return;

    if (!info.valid) {
        builder.add(info.from, info.to, invalidMark);
        return;
    }

    builder.add(
        info.directiveOffset,
        info.tagEnd,
        KNOWN_TAGS.has(info.name) ? keyMark : keyUnknownMark,
    );

    if (info.locale !== undefined) {
        builder.add(info.tagEnd, info.localeEnd, localeMark);
    }

    addValueMark(builder, info.name, info.valueFrom, info.trimmedValue);
}

function collectValueDiagnostic(info) {
    const { name, valueFrom, trimmedValue } = info;
    if (!trimmedValue) {
        if (KNOWN_TAGS.has(name) && !FLAG_TAGS.has(name)) {
            return {
                from: info.directiveOffset,
                to: info.tagEnd,
                severity: "warning",
                source: "metablock",
                message: `Missing value for @${name}.`,
            };
        }
        return;
    }

    const to = valueFrom + trimmedValue.length;
    if (name === "resource" && !/^(\S+)(\s+)(\S(?:.*\S)?)$/.test(trimmedValue)) {
        return {
            from: valueFrom,
            to,
            severity: "error",
            source: "metablock",
            message: "Invalid @resource directive. Expected: @resource <name> <url>.",
        };
    }

    if (name === "run-at" && !VALID_RUN_AT.has(trimmedValue)) {
        return {
            from: valueFrom,
            to,
            severity: "error",
            source: "metablock",
            message: `Invalid @run-at "${trimmedValue}". Expected: document-start, document-end, or document-idle.`,
        };
    }

    if (name === "inject-into" && !VALID_INJECT_INTO.has(trimmedValue)) {
        return {
            from: valueFrom,
            to,
            severity: "error",
            source: "metablock",
            message: `Invalid @inject-into "${trimmedValue}". Expected: page, auto, content, or userscript.`,
        };
    }
}

function createUnclosedDiagnostic(startLine) {
    const delimMatch = /==userscript==/i.exec(startLine.text);
    const from = delimMatch ? startLine.from + delimMatch.index : startLine.from;
    const to = delimMatch ? from + delimMatch[0].length : startLine.to;
    return {
        from,
        to,
        severity: "error",
        source: "metablock",
        message: "Unclosed metadata block: missing // ==/UserScript==.",
    };
}

function collectLineDiagnostic(line) {
    const info = parseDirectiveLine(line);
    if (!info) return;

    if (!info.valid) {
        return {
            from: info.from,
            to: info.to,
            severity: "error",
            source: "metablock",
            message: "Malformed metadata directive. Expected: // @key value.",
        };
    }

    if (!KNOWN_TAGS.has(info.name)) {
        return {
            from: info.directiveOffset,
            to: info.tagEnd,
            severity: "warning",
            source: "metablock",
            message: `Unknown metadata directive "@${info.name}".`,
        };
    }

    return collectValueDiagnostic(info);
}

export function collectMetablockDiagnostics(doc) {
    const range = findMetablockRange(doc);
    if (!range) return [];

    const diagnostics = [];
    if (!range.closed) {
        diagnostics.push(createUnclosedDiagnostic(doc.line(range.startLine)));
    }

    const endBodyLine = range.closed ? range.endLine - 1 : range.endLine;
    for (let lineNumber = range.startLine + 1; lineNumber <= endBodyLine; lineNumber++) {
        const diagnostic = collectLineDiagnostic(doc.line(lineNumber));
        if (diagnostic) diagnostics.push(diagnostic);
    }

    return diagnostics;
}

export function collectMetablockItems(doc) {
    const range = findMetablockRange(doc);
    if (!range) return [];

    const items = [];
    const builder = {
        add(from, to, deco) {
            items.push({ from, to, deco });
        },
    };

    for (let lineNumber = range.startLine; lineNumber <= range.endLine; lineNumber++) {
        const line = doc.line(lineNumber);
        const isStart = lineNumber === range.startLine;
        const isEnd = range.closed && lineNumber === range.endLine;

        if (isStart || isEnd) {
            builder.add(line.from, line.from, lineHeaderDeco);
            const delimMatch = /==\/?userscript==/i.exec(line.text);
            if (delimMatch) {
                const start = line.from + delimMatch.index;
                builder.add(start, start + delimMatch[0].length, delimiterMark);
            }
            continue;
        }

        builder.add(line.from, line.from, lineMetaDeco);
        addDirectiveMarks(builder, line);
    }

    return items;
}

function buildDecorations(doc) {
    const builder = new RangeSetBuilder();
    for (const { from, to, deco } of collectMetablockItems(doc)) {
        builder.add(from, to, deco);
    }
    return builder.finish();
}

const metablockPlugin = ViewPlugin.fromClass(class {
    constructor(view) {
        this.decorations = buildDecorations(view.state.doc);
    }

    update(update) {
        if (update.docChanged) {
            this.decorations = buildDecorations(update.state.doc);
        }
    }
}, {
    decorations: (plugin) => plugin.decorations,
});

const metablockTheme = EditorView.theme({
    ".cm-meta-line": {
        backgroundColor: "color-mix(in srgb, var(--accent-soft) 24%, transparent)",
        boxShadow: "inset 2px 0 0 var(--accent)",
    },
    ".cm-meta-header-line": {
        backgroundColor: "color-mix(in srgb, var(--accent-soft) 45%, transparent)",
    },
    ".cm-meta-delimiter, .cm-meta-delimiter span": {
        color: "var(--accent)",
        fontStyle: "normal",
        fontWeight: "600",
    },
    ".cm-meta-key, .cm-meta-key span": {
        color: "var(--syn-macro)",
        fontStyle: "normal",
        fontWeight: "600",
    },
    ".cm-meta-key-unknown, .cm-meta-key-unknown span": {
        color: "var(--syn-meta)",
        fontStyle: "normal",
        fontWeight: "500",
    },
    ".cm-meta-locale, .cm-meta-locale span": {
        color: "var(--syn-label)",
        fontStyle: "normal",
    },
    ".cm-meta-value, .cm-meta-value span": {
        color: "var(--syn-string)",
        fontStyle: "normal",
    },
    ".cm-meta-value-strong, .cm-meta-value-strong span": {
        color: "var(--syn-type)",
        fontStyle: "normal",
        fontWeight: "500",
    },
    ".cm-meta-url, .cm-meta-url span": {
        color: "var(--syn-url)",
        fontStyle: "normal",
        textDecoration: "underline",
        textUnderlineOffset: "2px",
    },
    ".cm-meta-grant, .cm-meta-grant span": {
        color: "var(--syn-var-std)",
        fontStyle: "normal",
        fontWeight: "500",
    },
    ".cm-meta-enum, .cm-meta-enum span": {
        color: "var(--syn-var-const)",
        fontStyle: "normal",
        fontWeight: "500",
    },
    ".cm-meta-number, .cm-meta-number span": {
        color: "var(--syn-number)",
        fontStyle: "normal",
        fontWeight: "500",
    },
    ".cm-meta-invalid, .cm-meta-invalid span": {
        color: "var(--syn-invalid)",
        fontStyle: "normal",
        textDecoration: "underline wavy var(--syn-invalid)",
    },
});

export const metablockHighlight = [metablockPlugin, metablockTheme];

export const metablockLinter = [
    lintGutter(),
    linter((view) => collectMetablockDiagnostics(view.state.doc), { delay: 250 }),
];
