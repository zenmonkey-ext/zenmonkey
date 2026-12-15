export function defaultGetSuffix(hostname) {
    if (!hostname || typeof browser === "undefined") return;
    return browser.publicSuffix?.getKnownSuffix?.(hostname) || undefined;
}

export function hasTldRule(metadata = {}) {
    const groups = [
        metadata.match ?? [],
        metadata.excludeMatch ?? [],
        metadata.include ?? [],
        metadata.exclude ?? [],
    ];
    return groups.some((list) => list.some((rule) => /\.tld(?:[/:*]|$)/i.test(rule)));
}

export function wildcard(value, flags = "") {
    const special = new Set(".+?^${}()|[]\\");
    const escaped = value
        .split("*")
        .map((part) => [...part].map((character) => special.has(character) ? `\\${character}` : character).join(""))
        .join(".*");
    return new RegExp(`^${escaped}$`, flags);
}

export function matchHost(hostname, hostPattern, getSuffix) {
    if (hostPattern === "*") return true;

    let targetHost = hostname.toLowerCase();
    let targetPattern = hostPattern.toLowerCase();

    if (targetPattern.endsWith(".tld")) {
        const suffix = getSuffix?.(targetHost);
        if (!suffix || !targetHost.endsWith(`.${suffix}`)) return false;

        targetHost = targetHost.slice(0, -(suffix.length + 1));
        targetPattern = targetPattern.slice(0, -4);
    }

    if (targetPattern.startsWith("*.")) {
        const domain = targetPattern.slice(2);
        return targetHost === domain || targetHost.endsWith(`.${domain}`);
    }

    return wildcard(targetPattern).test(targetHost);
}

export function isValidMatchPattern(pattern) {
    if (typeof pattern !== "string") return false;
    if (pattern === "<all_urls>") return true;
    const networkPattern = /^(?:\*|http\*|https?|ftp):\/\/[^/]+\/.*$/;
    const localFilePattern = /^file:\/\/(?:[^/]+)?\/.*$/;
    return networkPattern.test(pattern) || localFilePattern.test(pattern);
}

export function matchPattern(url, pattern, getSuffix = defaultGetSuffix) {
    try {
        const target = new URL(url);
        if (pattern === "<all_urls>") return ["http:", "https:", "file:", "ftp:"].includes(target.protocol);

        const match = /^(\*|http\*|https?|file|ftp):\/\/([^/]*)(\/.*)$/.exec(pattern);
        if (!match) return false;

        const [, scheme, hostPattern, pathPattern] = match;
        const schemeOk = scheme === "*" || scheme === "http*"
            ? target.protocol === "http:" || target.protocol === "https:"
            : `${scheme}:` === target.protocol;
        if (!schemeOk) return false;

        if (!matchHost(target.hostname, hostPattern, getSuffix)) return false;

        return wildcard(pathPattern).test(`${target.pathname}${target.search}`);
    } catch {
        return false;
    }
}

export function includeMatches(url, rule, getSuffix = defaultGetSuffix) {
    if (rule.length >= 2 && rule.startsWith("/") && rule.endsWith("/")) {
        try {
            return new RegExp(rule.slice(1, -1)).test(url);
        } catch {
            return false;
        }
    }

    let resolvedRule = rule;
    if (/\.tld(?:[/:*]|$)/i.test(rule)) {
        try {
            const { hostname } = new URL(url);
            const suffix = getSuffix?.(hostname);
            if (!suffix || !hostname.toLowerCase().endsWith(`.${suffix.toLowerCase()}`)) return false;
            resolvedRule = rule.replaceAll(/\.tld(?=[/:*]|$)/gi, () => `.${suffix}`);
        } catch {
            return false;
        }
    }

    return wildcard(resolvedRule, "i").test(url);
}

export function matchesScript(metadata, url, getSuffix = defaultGetSuffix) {
    try {
        const matches = metadata.match ?? [];
        const includes = metadata.include ?? [];
        const hasPositives = matches.length > 0 || includes.length > 0;
        const positives = !hasPositives
            || matches.some((rule) => matchPattern(url, rule, getSuffix))
            || includes.some((rule) => includeMatches(url, rule, getSuffix));
        if (!positives) return false;

        return (metadata.excludeMatch ?? []).every((rule) => !matchPattern(url, rule, getSuffix))
            && (metadata.exclude ?? []).every((rule) => !includeMatches(url, rule, getSuffix));
    } catch {
        return false;
    }
}
