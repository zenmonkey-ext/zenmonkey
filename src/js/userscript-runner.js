import scripts from "./states/scripts.js";
import { getUiSettings, isExtensionEnabled, isLoggingEnabled } from "./states/settings.js";
import logger from "./logger.js";
import { GM_API_SET, GM_DOT_PROPS } from "./gm-apis.js";
import { hasUserScriptsPermission } from "./user-scripts-permission.js";
import { buildBaseGMInfo, collectEnvironmentInfo } from "./gm-info.js";
import resourcesService from "./services/resources-service.js";
import requiresService from "./services/requires-service.js";
import { hasTldRule, includeMatches, matchHost, matchPattern, matchesScript, wildcard } from "./matcher.js";

export { matchesScript } from "./matcher.js";

const PREFIX = "zenmonkey-";

function resolveRuleList(baseList = [], customList = [], merge = true) {
    return merge ? [...baseList, ...customList] : [...customList];
}

export function resolveEffectiveMetadata(record, globalBlacklist = []) {
    const metadata = record.metadata ?? {};
    const options = record.options ?? {};
    const override = options.override ?? {};
    const excludeMatch = resolveRuleList(metadata.excludeMatch, override.use_exclude_matches, override.merge_exclude_matches ?? true);

    return {
        ...metadata,
        runAt: options.run_at ?? metadata.runAt,
        noframes: options.noframes ?? metadata.noframes,
        injectInto: options.inject_into ?? metadata.injectInto,
        match: resolveRuleList(metadata.match, override.use_matches, override.merge_matches ?? true),
        excludeMatch: globalBlacklist.length > 0 ? [...excludeMatch, ...globalBlacklist] : excludeMatch,
        include: resolveRuleList(metadata.include, override.use_includes, override.merge_includes ?? true),
        exclude: resolveRuleList(metadata.exclude, override.use_excludes, override.merge_excludes ?? true),
    };
}

function nativeMatchOptions(metadata) {
    if ((metadata.include?.length ?? 0) > 0 || (metadata.exclude?.length ?? 0) > 0) return false;
    const rules = [...metadata.match ?? [], ...metadata.excludeMatch ?? []];
    const isNativePattern = (rule) => {
        if (rule === "<all_urls>") return true;
        const match = /^(\*|https?|file|ftp):\/\/([^/]*)(\/.*)$/.exec(rule);
        if (!match) return false;
        const host = match[2];
        if (/\.tld$/i.test(host)) return false;
        return host === "" ? rule.startsWith("file:///")
            : host === "*" || host.startsWith("*.") && !host.slice(2).includes("*") || !host.includes("*");
    };
    if (rules.some((rule) => !isNativePattern(rule))) return false;
    return {
        matches: metadata.match?.length > 0 ? metadata.match : ["<all_urls>"],
        excludeMatches: metadata.excludeMatch ?? [],
    };
}

function requestPublicSuffix(bridgeId, token, hostname) {
    const _apply = Reflect.apply;
    const _parse = JSON.parse;
    const _stringify = JSON.stringify;
    const _CustomEvent = CustomEvent;
    const _dispatch = EventTarget.prototype.dispatchEvent;
    const _addListener = EventTarget.prototype.addEventListener;
    const _removeListener = EventTarget.prototype.removeEventListener;
    const _stopImmediate = Event.prototype.stopImmediatePropagation;
    const _stopProp = Event.prototype.stopPropagation;
    const _prevent = Event.prototype.preventDefault;
    const _detail = Object.getOwnPropertyDescriptor(CustomEvent.prototype, "detail")?.get;
    const id = crypto.randomUUID();
    const requestEvent = `${bridgeId}:request`;
    const replyEvent = `${bridgeId}:reply`;

    return new Promise((resolve) => {
        const onReply = (event) => {
            const raw = _detail ? _apply(_detail, event, []) : event.detail;
            if (typeof raw !== "string") return;
            const parsed = _parse(raw);
            if (parsed.id !== id) return;
            _apply(_prevent, event, []);
            _apply(_stopProp, event, []);
            _apply(_stopImmediate, event, []);
            _apply(_removeListener, window, [replyEvent, onReply, { capture: true }]);
            resolve(parsed.data);
        };

        _apply(_addListener, window, [replyEvent, onReply, { capture: true }]);
        _apply(_dispatch, window, [new _CustomEvent(requestEvent, {
            detail: _stringify({ id, message: { type: "getPublicSuffix", hostname, token } }),
        })]);
    });
}

function standaloneGMInfoSnippet(record, bridgeId, baseInfo) {
    return `const GM_info = await (async (base, token, bridgeId) => {
        const nil = JSON.parse("null");
        const _apply = Reflect.apply;
        const _parse = JSON.parse;
        const _stringify = JSON.stringify;
        const _CustomEvent = CustomEvent;
        const _dispatch = EventTarget.prototype.dispatchEvent;
        const _addListener = EventTarget.prototype.addEventListener;
        const _stopImmediate = Event.prototype.stopImmediatePropagation;
        const _stopProp = Event.prototype.stopPropagation;
        const _prevent = Event.prototype.preventDefault;
        const _detail = Object.getOwnPropertyDescriptor(CustomEvent.prototype, "detail")?.get;
        const _uuid = () => crypto.randomUUID();
        const requestEvent = bridgeId + ":request";
        const replyEvent = bridgeId + ":reply";
        const pending = new Map();

        _apply(_addListener, window, [replyEvent, (event) => {
            _apply(_prevent, event, []);
            _apply(_stopProp, event, []);
            _apply(_stopImmediate, event, []);
            const raw = _detail ? _apply(_detail, event, []) : event.detail;
            if (typeof raw !== "string") return;
            const { id, data } = _parse(raw);
            const handler = pending.get(id);
            if (!handler) return;
            pending.delete(id);
            handler(data);
        }, { capture: true }]);

        const send = (message) => {
            const { promise, resolve } = Promise.withResolvers();
            const id = _uuid();
            pending.set(id, resolve);
            _apply(_dispatch, window, [new _CustomEvent(requestEvent, {
                detail: _stringify({ id, message: { ...message, token } }),
            })]);
            return promise;
        };

        let envData;
        const syncId = _uuid();
        pending.set(syncId, (data) => { envData = data; });
        try {
            _apply(_dispatch, window, [new _CustomEvent(requestEvent, {
                bubbles: true,
                composed: true,
                detail: _stringify({ id: syncId, message: { type: "getEnvInfo" } }),
            })]);
        } finally {
            pending.delete(syncId);
        }

        const tabContext = await send({ type: "getTabContext" });
        const rawUaData = envData?.userAgentData;
        const info = {
            ...base,
            isIncognito: Boolean(tabContext?.isIncognito),
            userAgent: envData?.userAgent ?? navigator.userAgent,
            ...rawUaData && {
                userAgentData: Object.freeze({
                    brands: Array.from(rawUaData.brands ?? [], ({ brand, version }) => Object.freeze({ brand, version })),
                    mobile: Boolean(rawUaData.mobile),
                    platform: rawUaData.platform ?? "",
                    getHighEntropyValues: (hints) => send({
                        type: "getHighEntropyValues",
                        hints: Array.isArray(hints) ? [...hints] : [],
                    }),
                }),
            },
            script: Object.freeze({
                ...base.script,
                options: Object.freeze({
                    ...base.script.options,
                    inject_into: base.script.options?.inject_into ?? nil,
                    noframes: base.script.options?.noframes ?? nil,
                    run_at: base.script.options?.run_at ?? nil,
                }),
            }),
        };
        return Object.freeze(info);
    })(${JSON.stringify(baseInfo)}, ${JSON.stringify(record.token)}, ${JSON.stringify(bridgeId)});`;
}

function buildRequiresSnippet(requires = []) {
    if (requires.length === 0) return "";
    return requires
        .map((entry) => entry.failed
            ? `/* @require failed: ${entry.url} */`
            : `/* @require ${entry.url} */\n${entry.code}\n;`)
        .join("\n");
}

function buildGMScopeBindings(granted, disabledSet) {
    const directNames = granted.filter((name) => !name.startsWith("GM.") && !name.startsWith("window."));
    const dotProps = granted.filter((name) => name.startsWith("GM.")).map((name) => name.slice(3));
    const hasWindowGrant = granted.some((name) => name.startsWith("window."));
    const exposed = [...directNames];

    if (!disabledSet.has("GM_info") && !exposed.includes("GM_info")) {
        exposed.push("GM_info");
    }

    if (dotProps.length > 0 && !disabledSet.has("GM") && !exposed.includes("GM")) {
        exposed.push("GM");
    }

    if (hasWindowGrant) {
        exposed.push("window");
    }

    return { exposed, dotProps };
}

function buildBodyInvocation(scriptBody, exposed, { isUnwrap, isTopLevelAwait }) {
    const params = exposed.length > 0 ? `{ ${exposed.join(", ")} }` : "";

    if (isUnwrap) {
        return exposed.length > 0 ? `const ${params} = apis;\n${scriptBody}` : scriptBody;
    }

    const arg = exposed.length > 0 ? "apis" : "";

    if (isTopLevelAwait) {
        return `await (async (${params}) => {\n${scriptBody}\n})(${arg});`;
    }

    return `((${params}) => {\n${scriptBody}\n})(${arg});`;
}

function buildRuntimeSection({ record, bridgeId, runtimeSource, baseInfo, granted, exposed, gmObjectBuilder, fallbackInfo, bodyInvocation }) {
    if (granted.length === 0) return `${fallbackInfo}\n${bodyInvocation}`;

    return `
        ${runtimeSource}
        const gm = await createGM({ token: ${JSON.stringify(record.token)}, bridgeId: ${JSON.stringify(bridgeId)}, info: ${JSON.stringify(baseInfo)}, grants: ${JSON.stringify(granted)}, win: window, location: window.location });
        ${gmObjectBuilder}
        const gmBindings = { ...gm, GM: gmApi, window: gm.windowProxy };
        const apis = Object.fromEntries(${JSON.stringify(exposed)}.map((name) => [name, gmBindings[name]]));
        ${bodyInvocation}
    `;
}

function resolveAllowedGmProps(granted, dotProps, disabledSet) {
    if (granted.includes("GM")) {
        return GM_DOT_PROPS.filter((prop) => !disabledSet.has(`GM.${prop}`));
    }

    return [...new Set([
        ...disabledSet.has("GM.info") ? [] : ["info"],
        ...dotProps,
    ])];
}

function createWrapper(record, bridgeId, runtimeSource, useNativeMatches, baseInfo, effectiveMeta, requires = [], disabledSet = new Set()) {
    const grants = record.metadata.grant ?? [];
    const granted = grants.includes("none")
        ? []
        : grants.filter((name) => GM_API_SET.has(name) && !disabledSet.has(name));
    const { exposed, dotProps } = buildGMScopeBindings(granted, disabledSet);
    const requiresCode = buildRequiresSnippet(requires);
    const scriptBody = requiresCode ? `${requiresCode}\n${record.code}` : record.code;
    const allowedGmProps = resolveAllowedGmProps(granted, dotProps, disabledSet);

    const gmObjectBuilder = exposed.includes("GM")
        ? `const gmApi = Object.fromEntries(${JSON.stringify(allowedGmProps)}.map((prop) => [prop, gm.GM[prop]]));`
        : "const gmApi = undefined;";

    const fallbackInfo = disabledSet.has("GM_info") ? "" : standaloneGMInfoSnippet(record, bridgeId, baseInfo);
    const isUnwrap = Boolean(record.metadata.unwrap);
    const isTopLevelAwait = Boolean(record.metadata.topLevelAwait);
    const bodyInvocation = buildBodyInvocation(scriptBody, granted.length > 0 ? exposed : [], { isUnwrap, isTopLevelAwait });
    const runtime = buildRuntimeSection({
        record,
        bridgeId,
        runtimeSource,
        baseInfo,
        granted,
        exposed,
        gmObjectBuilder,
        fallbackInfo,
        bodyInvocation,
    });
    const hasFallbackInfo = Boolean(fallbackInfo);
    const needsAsyncBody = isTopLevelAwait && !isUnwrap;
    const needsAsyncOuter = hasFallbackInfo || needsAsyncBody || granted.length > 0;

    if (useNativeMatches) {
        if (isUnwrap && !fallbackInfo && granted.length === 0) return runtime.trim();
        return needsAsyncOuter ? `(async () => { ${runtime} })();` : runtime.trim();
    }

    const matcher = `(() => {
        const wildcard = ${wildcard.toString()};
        const matchHost = ${matchHost.toString()};
        const matchPattern = ${matchPattern.toString()};
        const includeMatches = ${includeMatches.toString()};
        return ${matchesScript.toString()};
    })()`;

    if (hasTldRule(effectiveMeta)) {
        return `(async () => {
            const suffix = await (${requestPublicSuffix.toString()})(${JSON.stringify(bridgeId)}, ${JSON.stringify(record.token)}, location.hostname);
            if ((${matcher})(${JSON.stringify(effectiveMeta)}, location.href, () => suffix)) {
                ${runtime}
            }
        })();`;
    }

    const matchedExecution = needsAsyncOuter ? `(async () => { ${runtime} })();` : runtime.trim();
    return `if ((${matcher})(${JSON.stringify(effectiveMeta)}, location.href, () => undefined)) {
        ${matchedExecution}
    }`;
}

function validRunAt(metadata) {
    return { "document-start": "document_start", "document-end": "document_end", "document-idle": "document_idle" }[metadata.runAt] ?? "document_end";
}

export function classifyTabMatches(records, topUrl, frameUrls = [], globalBlacklist = []) {
    const pageScripts = [];
    const frameScripts = [];

    for (const record of records) {
        const effectiveMeta = resolveEffectiveMetadata(record, globalBlacklist);
        if (topUrl && matchesScript(effectiveMeta, topUrl)) {
            pageScripts.push(record);
            continue;
        }

        if (!effectiveMeta.noframes && frameUrls.some((url) => matchesScript(effectiveMeta, url))) {
            frameScripts.push(record);
        }
    }

    return { pageScripts, frameScripts };
}

export async function reconcileScripts(runtimeSource = "") {
    if (!await hasUserScriptsPermission()) return;
    await browser.userScripts.configureWorld({ messaging: true });
    const installed = await browser.userScripts.getScripts();
    const stale = installed.filter(({ id }) => id.startsWith(PREFIX)).map(({ id }) => id);
    if (stale.length > 0) await browser.userScripts.unregister({ ids: stale });
    if (!await isExtensionEnabled()) return;

    const bridgeId = "zenmonkey-relay";
    const loggingEnabled = await isLoggingEnabled().catch(() => false);
    const uiSettings = await getUiSettings().catch(() => ({ disabledGmApis: [], blacklist: [] }));
    const disabledGmSet = new Set(uiSettings.disabledGmApis);
    const globalBlacklist = uiSettings.blacklist ?? [];

    await browser.userScripts.register([{
        id: `${PREFIX}relay`,
        js: [{
            code: `globalThis.__zenmonkeyBridgeId = ${JSON.stringify(bridgeId)}; globalThis.__zenmonkeyLogging = ${JSON.stringify(loggingEnabled)};`,
        }, { file: "js/relay.js" }],
        matches: ["<all_urls>"], runAt: "document_start", allFrames: true, world: "USER_SCRIPT",
    }]);

    const envInfo = await collectEnvironmentInfo();
    const records = await scripts.list();
    resourcesService.syncScripts(records).catch((error) => console.error("[resources] sync failed", error));
    await requiresService.syncScripts(records).catch((error) => console.error("[requires] sync failed", error));
    let registeredCount = 0;
    for (const record of records) {
        if (!record.enabled || record.errors.length > 0) continue;
        const effectiveMeta = resolveEffectiveMetadata(record, globalBlacklist);
        const nativeMatches = nativeMatchOptions(effectiveMeta);
        const injectMode = effectiveMeta.injectInto === "content" || effectiveMeta.injectInto === "userscript"
            ? effectiveMeta.injectInto
            : "page";
        const baseInfo = { ...buildBaseGMInfo(record, envInfo, injectMode), loggingEnabled };
        const requires = await requiresService.getForScript(record);
        await browser.userScripts.register([{
            id: `${PREFIX}${record.id}`,
            js: [{ code: createWrapper(record, bridgeId, runtimeSource, nativeMatches !== false, baseInfo, effectiveMeta, requires, disabledGmSet) }],
            matches: nativeMatches?.matches ?? ["<all_urls>"],
            ...nativeMatches && { excludeMatches: nativeMatches.excludeMatches },
            runAt: validRunAt(effectiveMeta),
            allFrames: !effectiveMeta.noframes,
            world: injectMode === "page" ? "MAIN" : "USER_SCRIPT",
        }]);
        registeredCount += 1;
    }
    logger.info("worker", "runner.reconcile", `Reconciled ${registeredCount} active script(s)`, {
        total: records.length,
        active: registeredCount,
    });
}
