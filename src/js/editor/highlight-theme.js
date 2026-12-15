import { HighlightStyle } from "@codemirror/language";
import { tags } from "@lezer/highlight";

export const zenmonkeyHighlightStyle = HighlightStyle.define([
    // Comments (4)
    { tag: tags.comment, color: "var(--syn-comment)", fontStyle: "italic" },
    { tag: tags.lineComment, color: "var(--syn-comment)", fontStyle: "italic" },
    { tag: tags.blockComment, color: "var(--syn-comment)", fontStyle: "italic" },
    { tag: tags.docComment, color: "var(--syn-comment-doc)", fontStyle: "italic" },

    // Names & Identifiers (10)
    { tag: tags.name, color: "var(--syn-name)" },
    { tag: tags.variableName, color: "var(--syn-var)" },
    { tag: tags.typeName, color: "var(--syn-type)" },
    { tag: tags.tagName, color: "var(--syn-tag)" },
    { tag: tags.propertyName, color: "var(--syn-prop)" },
    { tag: tags.attributeName, color: "var(--syn-attr)" },
    { tag: tags.className, color: "var(--syn-class)", fontWeight: "500" },
    { tag: tags.labelName, color: "var(--syn-label)" },
    { tag: tags.namespace, color: "var(--syn-namespace)" },
    { tag: tags.macroName, color: "var(--syn-macro)", fontWeight: "500" },

    // Literals (13)
    { tag: tags.literal, color: "var(--syn-literal)" },
    { tag: tags.string, color: "var(--syn-string)" },
    { tag: tags.docString, color: "var(--syn-string-doc)", fontStyle: "italic" },
    { tag: tags.character, color: "var(--syn-string)" },
    { tag: tags.attributeValue, color: "var(--syn-string)" },
    { tag: tags.number, color: "var(--syn-number)" },
    { tag: tags.integer, color: "var(--syn-number)" },
    { tag: tags.float, color: "var(--syn-number)" },
    { tag: tags.bool, color: "var(--syn-bool)", fontWeight: "500" },
    { tag: tags.regexp, color: "var(--syn-regexp)" },
    { tag: tags.escape, color: "var(--syn-escape)", fontWeight: "500" },
    { tag: tags.color, color: "var(--syn-color)" },
    { tag: tags.url, color: "var(--syn-url)", textDecoration: "underline" },

    // Keywords (10)
    { tag: tags.keyword, color: "var(--syn-keyword)", fontWeight: "500" },
    { tag: tags.self, color: "var(--syn-keyword-atom)", fontStyle: "italic" },
    { tag: tags.null, color: "var(--syn-keyword-atom)", fontWeight: "500" },
    { tag: tags.atom, color: "var(--syn-keyword-atom)" },
    { tag: tags.unit, color: "var(--syn-keyword-unit)" },
    { tag: tags.modifier, color: "var(--syn-keyword-mod)", fontStyle: "italic" },
    { tag: tags.operatorKeyword, color: "var(--syn-keyword-op)", fontWeight: "500" },
    { tag: tags.controlKeyword, color: "var(--syn-keyword-control)", fontWeight: "600" },
    { tag: tags.definitionKeyword, color: "var(--syn-keyword-def)", fontWeight: "600" },
    { tag: tags.moduleKeyword, color: "var(--syn-keyword-module)", fontWeight: "500" },

    // Operators (10)
    { tag: tags.operator, color: "var(--syn-operator)" },
    { tag: tags.derefOperator, color: "var(--syn-operator-deref)" },
    { tag: tags.arithmeticOperator, color: "var(--syn-operator-arith)" },
    { tag: tags.logicOperator, color: "var(--syn-operator-logic)", fontWeight: "500" },
    { tag: tags.bitwiseOperator, color: "var(--syn-operator-bit)" },
    { tag: tags.compareOperator, color: "var(--syn-operator-cmp)" },
    { tag: tags.updateOperator, color: "var(--syn-operator-arith)" },
    { tag: tags.definitionOperator, color: "var(--syn-keyword-def)" },
    { tag: tags.typeOperator, color: "var(--syn-type)" },
    { tag: tags.controlOperator, color: "var(--syn-keyword-control)" },

    // Punctuation & Brackets (7)
    { tag: tags.punctuation, color: "var(--syn-punctuation)" },
    { tag: tags.separator, color: "var(--syn-punctuation)" },
    { tag: tags.bracket, color: "var(--syn-bracket)" },
    { tag: tags.angleBracket, color: "var(--syn-bracket)" },
    { tag: tags.squareBracket, color: "var(--syn-bracket)" },
    { tag: tags.paren, color: "var(--syn-bracket)" },
    { tag: tags.brace, color: "var(--syn-bracket)" },

    // Content & Markup (16)
    { tag: tags.content, color: "var(--syn-content)" },
    { tag: tags.heading, color: "var(--syn-heading)", fontWeight: "600" },
    { tag: tags.heading1, color: "var(--syn-heading)", fontWeight: "700", fontSize: "1.2em" },
    { tag: tags.heading2, color: "var(--syn-heading)", fontWeight: "700", fontSize: "1.12em" },
    { tag: tags.heading3, color: "var(--syn-heading)", fontWeight: "600", fontSize: "1.06em" },
    { tag: tags.heading4, color: "var(--syn-heading)", fontWeight: "600" },
    { tag: tags.heading5, color: "var(--syn-heading)", fontWeight: "600" },
    { tag: tags.heading6, color: "var(--syn-heading)", fontWeight: "500" },
    { tag: tags.contentSeparator, color: "var(--syn-punctuation)" },
    { tag: tags.list, color: "var(--syn-keyword)" },
    { tag: tags.quote, color: "var(--syn-comment-doc)", fontStyle: "italic" },
    { tag: tags.emphasis, fontStyle: "italic" },
    { tag: tags.strong, fontWeight: "700" },
    { tag: tags.link, color: "var(--syn-link)", textDecoration: "underline" },
    { tag: tags.monospace, fontFamily: "var(--mono)" },
    { tag: tags.strikethrough, textDecoration: "line-through" },

    // Diff & Diagnostics (4)
    { tag: tags.inserted, color: "var(--syn-inserted)" },
    { tag: tags.deleted, color: "var(--syn-deleted)" },
    { tag: tags.changed, color: "var(--syn-changed)" },
    { tag: tags.invalid, color: "var(--syn-invalid)", textDecoration: "underline wavy" },

    // Meta & Annotations (4)
    { tag: tags.meta, color: "var(--syn-meta)" },
    { tag: tags.documentMeta, color: "var(--syn-meta)", fontStyle: "italic" },
    { tag: tags.annotation, color: "var(--syn-annotation)" },
    { tag: tags.processingInstruction, color: "var(--syn-meta)", fontWeight: "500" },

    // 6 Modifiers & Combinations (definition, constant, function, standard, local, special)
    { tag: tags.definition(tags.variableName), color: "var(--syn-var-def)", fontWeight: "500" },
    { tag: tags.definition(tags.propertyName), color: "var(--syn-prop-def)", fontWeight: "500" },
    { tag: tags.definition(tags.className), color: "var(--syn-class)", fontWeight: "600" },
    { tag: tags.definition(tags.typeName), color: "var(--syn-type)", fontWeight: "600" },
    { tag: tags.constant(tags.variableName), color: "var(--syn-var-const)" },
    { tag: tags.constant(tags.propertyName), color: "var(--syn-var-const)" },
    { tag: tags.function(tags.variableName), color: "var(--syn-fn)" },
    { tag: tags.function(tags.propertyName), color: "var(--syn-fn)" },
    { tag: tags.definition(tags.function(tags.variableName)), color: "var(--syn-fn-def)", fontWeight: "600" },
    { tag: tags.definition(tags.function(tags.propertyName)), color: "var(--syn-fn-def)", fontWeight: "600" },
    { tag: tags.standard(tags.variableName), color: "var(--syn-var-std)" },
    { tag: tags.standard(tags.propertyName), color: "var(--syn-var-std)" },
    { tag: tags.standard(tags.function(tags.variableName)), color: "var(--syn-var-std)", fontWeight: "500" },
    { tag: tags.local(tags.variableName), color: "var(--syn-var-local)" },
    { tag: tags.special(tags.variableName), color: "var(--syn-var-special)" },
    { tag: tags.special(tags.propertyName), color: "var(--syn-var-special)" },
    { tag: tags.special(tags.string), color: "var(--syn-string-special)" },
]);
