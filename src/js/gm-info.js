import { extractMetadataBlock } from "./metadata/parser.js";
import { getUiSettings } from "./states/settings.js";

const KNOWN_BRANDS = [
    ["Microsoft Edge", "edge"],
    ["Google Chrome", "chrome"],
    ["Chromium", "chromium"],
];

const UA_PATTERNS = [
    ["edge", /\bEdg\/([\d.]+)/],
    ["chrome", /\bChrome\/([\d.]+)/],
    ["firefox", /\bFirefox\/([\d.]+)/],
];

function detectFromBrands(list) {
    if (!Array.isArray(list)) return;

    for (const [brand, name] of KNOWN_BRANDS) {
        const entry = list.find((item) => item.brand === brand);
        if (entry) return { browserName: name, browserVersion: entry.version ?? "" };
    }
}

function detectFromUserAgent(ua) {
    for (const [name, pattern] of UA_PATTERNS) {
        const match = pattern.exec(ua);
        if (match) return { browserName: name, browserVersion: match[1] };
    }

    return { browserName: "unknown", browserVersion: "" };
}

async function collectBrowserInfo() {
    if (typeof browser.runtime.getBrowserInfo === "function") {
        const info = await browser.runtime.getBrowserInfo();
        return {
            browserName: (info?.name ?? "firefox").toLowerCase(),
            browserVersion: info?.version ?? "",
        };
    }

    const uaData = navigator.userAgentData;
    const ua = navigator.userAgent ?? "";

    if (typeof uaData?.getHighEntropyValues === "function") {
        try {
            const highEntropy = await uaData.getHighEntropyValues(["fullVersionList", "uaFullVersion"]);
            const fullVersionList = Array.isArray(highEntropy?.fullVersionList)
                ? highEntropy.fullVersionList.map(({ brand, version }) => ({ brand, version }))
                : undefined;
            const fromBrands = detectFromBrands(fullVersionList) ?? detectFromBrands(uaData.brands);
            const fallback = detectFromUserAgent(ua);
            return {
                browserName: fromBrands?.browserName ?? fallback.browserName,
                browserVersion: highEntropy?.uaFullVersion || fromBrands?.browserVersion || fallback.browserVersion,
                ...fullVersionList && { fullVersionList },
                mobile: Boolean(uaData.mobile),
            };
        } catch {
            // Fall back to UA string parsing if getHighEntropyValues rejects.
        }
    }

    return detectFromUserAgent(ua);
}

export async function collectEnvironmentInfo() {
    const [platformInfo, browserInfo, uiSettings] = await Promise.all([
        typeof browser.runtime.getPlatformInfo === "function"
            ? browser.runtime.getPlatformInfo().catch(() => ({}))
            : {},
        collectBrowserInfo().catch(() => ({ browserName: "unknown", browserVersion: "" })),
        getUiSettings(),
    ]);

    const manifest = browser.runtime.getManifest();

    const hasBrowserDownloads = typeof browser.downloads.download === "function";
    const downloadMode = !hasBrowserDownloads || uiSettings.downloadMode === "native"
        ? "native"
        : "browser";

    return {
        version: manifest.version ?? "0.0.0",
        downloadMode,
        platform: {
            arch: platformInfo?.arch ?? "unknown",
            os: platformInfo?.os ?? "unknown",
            ...browserInfo,
        },
    };
}

function resolveLocalized(metadata, key) {
    const localized = metadata.localized ?? {};
    const lang = navigator.language;

    if (lang) {
        if (Object.hasOwn(localized, lang) && localized[lang][key] !== undefined) {
            return localized[lang][key];
        }

        const [baseLang] = lang.split("-", 1);
        if (baseLang && Object.hasOwn(localized, baseLang) && localized[baseLang][key] !== undefined) {
            return localized[baseLang][key];
        }
    }

    return metadata[key];
}

export function buildScriptMeta(record) {
    const metadata = record.metadata ?? {};
    const rawOptions = record.options ?? {};
    const rawOverride = rawOptions.override ?? {};
    const script = {
        name: resolveLocalized(metadata, "name") ?? "",
        namespace: metadata.namespace ?? "",
        version: metadata.version ?? "",
        description: resolveLocalized(metadata, "description") ?? "",
        runAt: metadata.runAt ?? "",
        matches: [...metadata.match ?? []],
        excludeMatches: [...metadata.excludeMatch ?? []],
        includes: [...metadata.include ?? []],
        excludes: [...metadata.exclude ?? []],
        grant: [...metadata.grant ?? []],
        require: [...metadata.require ?? []],
        resources: (metadata.resource ?? []).map(({ name, url }) => ({ name, url })),
        options: {
            check_for_updates: rawOptions.check_for_updates ?? Boolean(metadata.updateURL || metadata.downloadURL),
            ...rawOptions.inject_into !== undefined && { inject_into: rawOptions.inject_into },
            ...rawOptions.noframes !== undefined && { noframes: rawOptions.noframes },
            override: {
                merge_excludes: rawOverride.merge_excludes ?? true,
                merge_includes: rawOverride.merge_includes ?? true,
                merge_matches: rawOverride.merge_matches ?? true,
                merge_exclude_matches: rawOverride.merge_exclude_matches ?? true,
                merge_tags: true,
                use_excludes: [...rawOverride.use_excludes ?? []],
                use_includes: [...rawOverride.use_includes ?? []],
                use_matches: [...rawOverride.use_matches ?? []],
                use_exclude_matches: [...rawOverride.use_exclude_matches ?? []],
            },
            ...rawOptions.run_at !== undefined && { run_at: rawOptions.run_at },
            tags: [],
            user_modified: rawOptions.user_modified ?? 0,
        },
    };

    const optionalKeys = [
        "author",
        "icon",
        "downloadURL",
        "updateURL",
        "supportURL",
        "homepageURL",
        "homepage",
        "noframes",
        "unwrap",
        "connect",
        "antifeature",
        "compatible",
    ];

    for (const key of optionalKeys) {
        const value = metadata[key];
        if (value !== undefined) {
            script[key] = Array.isArray(value) ? [...value] : value;
        }
    }

    if (metadata.tag !== undefined) {
        script.tags = [...metadata.tag];
    }

    return script;
}

export function buildBaseGMInfo(record, envInfo, injectInto = "page") {
    const script = buildScriptMeta(record);
    return {
        uuid: record.id,
        injectInto,
        scriptHandler: "Zenmonkey",
        version: envInfo.version,
        downloadMode: envInfo.downloadMode,
        scriptWillUpdate: Boolean(script.updateURL || script.downloadURL),
        scriptMetaStr: extractMetadataBlock(record.code),
        platform: envInfo.platform,
        script,
    };
}
