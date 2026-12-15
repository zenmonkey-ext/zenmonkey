import { describe, expect, test } from "bun:test";
import { extractMetadataBlock, parseMetadata } from "./parser.js";

const block = (body, newline = "\n") => `// ==UserScript==${newline}${body}${newline}// ==/UserScript==`;

describe("parseMetadata", () => {
  test("parses supported values, repeated tags, resources, flags, and unknown tags", () => {
    const { metadata, errors } = parseMetadata(block([
      "// @name Example",
      "// @match https://example.com/*",
      "// @match https://other.com/*",
      "// @resource logo https://example.com/logo.png",
      "// @noframes",
      "// @unwrap",
      "// @top-level-await",
      "// @FutureTag keep this",
      "// @FutureTag keep that",
    ].join("\n")));

    expect(metadata.name).toBe("Example");
    expect(metadata.match).toEqual(["https://example.com/*", "https://other.com/*"]);
    expect(metadata.resource).toEqual([{ name: "logo", url: "https://example.com/logo.png" }]);
    expect(metadata.noframes).toBe(true);
    expect(metadata.unwrap).toBe(true);
    expect(metadata.topLevelAwait).toBe(true);
    expect(metadata.unknown.futuretag).toEqual(["keep this", "keep that"]);
    expect(errors).toEqual([]);
  });

  test("accepts case variants, localized names, and LF or CRLF", () => {
    for (const newline of ["\n", "\r\n"]) {
      const result = parseMetadata(block(["// @NAME Default", "// @name:pt-BR Nome", "// @DOWNLOADURL https://example.com/script.js"].join(newline), newline));
      expect(result.metadata.name).toBe("Default");
      expect(result.metadata.localized["pt-BR"].name).toBe("Nome");
      expect(result.metadata.downloadURL).toBe("https://example.com/script.js");
      expect(result.errors).toEqual([]);
    }
  });

  test("ignores regular comments inside the metadata block", () => {
    const { metadata, errors } = parseMetadata(block([
      "// Normal comment",
      "//   Another comment without @meta",
      "// @name Commented Script",
      "//   @version 1.0",
    ].join("\n")));

    expect(metadata.name).toBe("Commented Script");
    expect(metadata.version).toBe("1.0");
    expect(errors).toEqual([]);
  });

  test("reports missing blocks, missing values, malformed lines, and unclosed blocks while retaining valid values", () => {
    expect(parseMetadata("const x = 1").errors[0]).toMatchObject({ code: "BLOCK_NOT_FOUND", line: 0 });
    const { metadata, errors } = parseMetadata("// ==UserScript==\n// @name Recovered\n// @version\n// @bad!\n// @resource invalid\n");
    expect(metadata.name).toBe("Recovered");
    expect(errors.map(({ code }) => code)).toEqual(["MISSING_VALUE", "MALFORMED_DIRECTIVE", "INVALID_VALUE", "UNCLOSED_BLOCK"]);
    expect(errors.every(({ line, message }) => line > 0 && message.length > 0)).toBe(true);
  });

  test("parses GM_info metadata tags and extracts raw metadata block", () => {
    const code = [
      "// ==UserScript==",
      "// @name Info Test",
      "// @author Jane Doe",
      "// @homepage https://example.com/home",
      "// @updateURL https://example.com/meta.js",
      "// @connect api.example.com",
      "// @connect cdn.example.com",
      "// @antifeature tracking",
      "// @compatible firefox",
      "// ==/UserScript==",
      "console.log('hi');",
    ].join("\n");

    const { metadata, errors } = parseMetadata(code);
    expect(errors).toEqual([]);
    expect(metadata.author).toBe("Jane Doe");
    expect(metadata.homepage).toBe("https://example.com/home");
    expect(metadata.updateURL).toBe("https://example.com/meta.js");
    expect(metadata.connect).toEqual(["api.example.com", "cdn.example.com"]);
    expect(metadata.antifeature).toEqual(["tracking"]);
    expect(metadata.compatible).toEqual(["firefox"]);
    expect(extractMetadataBlock(code)).toBe(code.replace("\nconsole.log('hi');", ""));
    expect(extractMetadataBlock("console.log('no meta');")).toBe("");
  });
});
