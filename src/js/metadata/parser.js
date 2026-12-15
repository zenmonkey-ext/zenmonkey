const TAGS = {
  name: { output: "name", cardinality: "single" },
  namespace: { output: "namespace", cardinality: "single" },
  match: { output: "match", cardinality: "many" },
  "exclude-match": { output: "excludeMatch", cardinality: "many" },
  include: { output: "include", cardinality: "many" },
  exclude: { output: "exclude", cardinality: "many" },
  version: { output: "version", cardinality: "single" },
  description: { output: "description", cardinality: "single" },
  icon: { output: "icon", cardinality: "single" },
  require: { output: "require", cardinality: "many" },
  resource: { output: "resource", cardinality: "many", convert: parseResource },
  "run-at": { output: "runAt", cardinality: "single" },
  noframes: { output: "noframes", cardinality: "flag" },
  grant: { output: "grant", cardinality: "many" },
  "inject-into": { output: "injectInto", cardinality: "single" },
  downloadurl: { output: "downloadURL", cardinality: "single" },
  updateurl: { output: "updateURL", cardinality: "single" },
  supporturl: { output: "supportURL", cardinality: "single" },
  homepageurl: { output: "homepageURL", cardinality: "single" },
  homepage: { output: "homepage", cardinality: "single" },
  author: { output: "author", cardinality: "single" },
  connect: { output: "connect", cardinality: "many" },
  antifeature: { output: "antifeature", cardinality: "many" },
  compatible: { output: "compatible", cardinality: "many" },
  unwrap: { output: "unwrap", cardinality: "flag" },
  tag: { output: "tag", cardinality: "many" },
  "top-level-await": { output: "topLevelAwait", cardinality: "flag" },
};

function parseResource(value) {
  const match = /^(\S+)\s+(\S(?:.*\S)?)$/.exec(value);
  return match ? { name: match[1], url: match[2] } : undefined;
}

function diagnostic(errors, code, line, message) {
  errors.push({ code, line, message });
}

function localizedTarget(metadata, locale) {
  if (!locale) return metadata;
  if (!Object.hasOwn(metadata.localized, locale)) metadata.localized[locale] = {};
  return metadata.localized[locale];
}

function parseDirective(line, lineNumber, metadata, errors) {
  if (!/^\s*\/\//.test(line)) return;
  const content = line.replace(/^\s*\/\/\s*/, "");
  if (!content.startsWith("@")) return;
  const directive = /^@([\w-]+)(?::([\w-]+))?(?:\s+(.*))?$/.exec(content);
  if (!directive) {
    diagnostic(errors, "MALFORMED_DIRECTIVE", lineNumber, "Malformed metadata directive.");
    return;
  }

  const [, rawName, locale, rawValue] = directive;
  const name = rawName.toLowerCase();
  const value = rawValue?.trim() ?? "";
  if (!Object.hasOwn(TAGS, name)) {
    storeUnknown(metadata, locale, name, value);
    return;
  }

  storeKnown(metadata, errors, TAGS[name], rawName, locale, value, lineNumber);
}

function storeUnknown(metadata, locale, name, value) {
  const bucket = locale ? getLocalizedUnknown(metadata, locale) : metadata.unknown;
  if (!Object.hasOwn(bucket, name)) bucket[name] = [];
  bucket[name].push(value);
}

function getLocalizedUnknown(metadata, locale) {
  const target = localizedTarget(metadata, locale);
  if (!target.unknown) target.unknown = {};
  return target.unknown;
}

function validateValue(spec, rawName, value, lineNumber, errors) {
  if (spec.output === "runAt") {
    if (["document-start", "document-end", "document-idle"].includes(value)) return true;
    diagnostic(errors, "INVALID_VALUE", lineNumber, `@${rawName} must be document-start, document-end, or document-idle.`);
    return false;
  }

  if (["match", "excludeMatch"].includes(spec.output)) {
    const networkPattern = /^(?:\*|http\*|https?|ftp):\/\/[^/]+\/.*$/;
    const localFilePattern = /^file:\/\/(?:[^/]+)?\/.*$/;
    if (networkPattern.test(value) || localFilePattern.test(value)) return true;
    diagnostic(errors, "INVALID_VALUE", lineNumber, `@${rawName} must be a valid match pattern.`);
    return false;
  }

  if (["include", "exclude"].includes(spec.output) && value.startsWith("/") && value.endsWith("/")) {
    try { new RegExp(value.slice(1, -1)); } catch {
      diagnostic(errors, "INVALID_VALUE", lineNumber, `@${rawName} contains an invalid regular expression.`);
      return false;
    }
  }
  return true;
}

function storeKnown(metadata, errors, spec, rawName, locale, value, lineNumber) {
  const target = localizedTarget(metadata, locale);
  if (spec.cardinality === "flag") {
    if (value) {
      diagnostic(errors, "UNEXPECTED_VALUE", lineNumber, `@${rawName} does not accept a value.`);
      return;
    }
    target[spec.output] = true;
    return;
  }

  if (!value) {
    diagnostic(errors, "MISSING_VALUE", lineNumber, `@${rawName} requires a value.`);
    return;
  }

  if (!validateValue(spec, rawName, value, lineNumber, errors)) return;

  const converted = spec.convert ? spec.convert(value) : value;
  if (converted === undefined) {
    diagnostic(errors, "INVALID_VALUE", lineNumber, `@${rawName} must contain a name and URL.`);
    return;
  }

  if (spec.cardinality === "many") {
    if (!Object.hasOwn(target, spec.output)) target[spec.output] = [];
    target[spec.output].push(converted);
    return;
  }
  if (Object.hasOwn(target, spec.output)) {
    diagnostic(errors, "DUPLICATE_VALUE", lineNumber, `@${rawName} accepts one value; the last value is used.`);
  }
  target[spec.output] = converted;
}

/**
 * Parse the first UserScript metadata block from source code.
 */
export function parseMetadata(source) {
  const metadata = { unknown: {}, localized: {} };
  const errors = [];
  const lines = String(source ?? "").split(/\r?\n/);
  const start = lines.findIndex((line) => /^\s*\/\/\s*==userscript==\s*$/i.test(line));

  if (start === -1) {
    diagnostic(errors, "BLOCK_NOT_FOUND", 0, "UserScript metadata block was not found.");
    return { metadata, errors };
  }

  const end = lines.findIndex((line, index) => index > start && /^\s*\/\/\s*==\/userscript==\s*$/i.test(line));
  const last = end === -1 ? lines.length : end;

  for (let index = start + 1; index < last; index += 1) {
    parseDirective(lines[index], index + 1, metadata, errors);
  }

  if (end === -1) diagnostic(errors, "UNCLOSED_BLOCK", start + 1, "UserScript metadata block has no closing delimiter.");
  return { metadata, errors };
}

/**
 * Extract the raw UserScript metadata block string from source code.
 */
export function extractMetadataBlock(source) {
  const lines = String(source ?? "").split(/\r?\n/);
  const start = lines.findIndex((line) => /^\s*\/\/\s*==userscript==\s*$/i.test(line));
  if (start === -1) return "";

  const end = lines.findIndex((line, index) => index > start && /^\s*\/\/\s*==\/userscript==\s*$/i.test(line));
  if (end === -1) return "";

  return lines.slice(start, end + 1).join("\n");
}
