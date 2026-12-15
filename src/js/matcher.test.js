import { describe, expect, test } from "bun:test";
import { hasTldRule, includeMatches, matchPattern, matchesScript } from "./matcher.js";

const SUFFIXES = new Map([
    ["www.google.com", "com"],
    ["google.com", "com"],
    ["www.google.co.uk", "co.uk"],
    ["maps.google.com.br", "com.br"],
    ["www.example.co.jp", "co.jp"],
    ["co.uk", "co.uk"],
]);

const getSuffix = (hostname) => SUFFIXES.get(hostname.toLowerCase());

describe("matcher (Violentmonkey rules & publicSuffix .tld)", () => {
    test("matches @match with subdomains, apex domain, query strings, and <all_urls>", () => {
        expect(matchPattern("https://example.com/path", "https://*.example.com/*", getSuffix)).toBe(true);
        expect(matchPattern("https://sub.example.com/path", "https://*.example.com/*", getSuffix)).toBe(true);
        expect(matchPattern("https://a.b.example.com/path", "https://*.example.com/*", getSuffix)).toBe(true);
        expect(matchPattern("https://badexample.com/path", "https://*.example.com/*", getSuffix)).toBe(false);

        expect(matchPattern("https://example.com/search?q=zen&lang=pt", "https://example.com/search?q=*", getSuffix)).toBe(true);
        expect(matchPattern("https://example.com/search", "https://example.com/search?q=*", getSuffix)).toBe(false);

        expect(matchPattern("https://any.site/a", "<all_urls>", getSuffix)).toBe(true);
        expect(matchPattern("file:///C:/test.html", "<all_urls>", getSuffix)).toBe(true);
        expect(matchPattern("about:blank", "<all_urls>", getSuffix)).toBe(false);
    });

    test("resolves .tld using publicSuffix in @match, @exclude-match, @include, and @exclude", () => {
        expect(matchPattern("https://www.google.com/search", "https://www.google.tld/*", getSuffix)).toBe(true);
        expect(matchPattern("https://www.google.co.uk/search", "https://www.google.tld/*", getSuffix)).toBe(true);
        expect(matchPattern("https://maps.google.com.br/", "https://*.google.tld/*", getSuffix)).toBe(true);
        expect(matchPattern("https://google.com/", "https://*.google.tld/*", getSuffix)).toBe(true);
        expect(matchPattern("https://co.uk/", "https://*.google.tld/*", getSuffix)).toBe(false);
        expect(matchPattern("https://www.google.invalidtld/", "https://www.google.tld/*", getSuffix)).toBe(false);

        expect(includeMatches("https://www.google.co.uk/search", "http*://www.google.tld/*", getSuffix)).toBe(true);
        expect(includeMatches(["http", "://www.google.com/search"].join(""), "http*://www.google.tld/*", getSuffix)).toBe(true);
        expect(includeMatches("https://www.google.invalidtld/search", "http*://www.google.tld/*", getSuffix)).toBe(false);
    });

    test("combines @match OR @include and applies @exclude-match and @exclude", () => {
        const meta = {
            match: ["https://www.google.tld/*"],
            include: ["https://duckduckgo.com/*"],
            excludeMatch: ["https://www.google.tld/sorry/*"],
            exclude: [String.raw`/\?.*debug=1/`],
        };

        expect(matchesScript(meta, "https://www.google.co.uk/search?q=1", getSuffix)).toBe(true);
        expect(matchesScript(meta, "https://duckduckgo.com/?q=1", getSuffix)).toBe(true);
        expect(matchesScript(meta, "https://www.google.co.uk/sorry/index", getSuffix)).toBe(false);
        expect(matchesScript(meta, "https://duckduckgo.com/?q=1&debug=1", getSuffix)).toBe(false);
        expect(matchesScript(meta, "https://bing.com/", getSuffix)).toBe(false);
    });

    test("detects .tld rules across metadata groups", () => {
        expect(hasTldRule({ match: ["https://example.com/*"] })).toBe(false);
        expect(hasTldRule({ match: ["https://example.tld/*"] })).toBe(true);
        expect(hasTldRule({ exclude: ["https://*.example.tld/*"] })).toBe(true);
    });
});
