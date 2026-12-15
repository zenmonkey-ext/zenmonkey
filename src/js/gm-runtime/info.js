import {
    safeDefineProp,
    safeIsArray,
    safeNull,
    safeNullObject,
    safeObjectFreeze,
    safeObjectKeys,
} from "./safe.js";

function cloneSafeValue(value) {
    if (safeIsArray(value)) {
        return safeObjectFreeze(Array.from(value, (item) => cloneSafeValue(item)));
    }

    if (value && typeof value === "object") {
        const obj = {};
        for (const key of safeObjectKeys(value)) {
            safeDefineProp(obj, key, cloneSafeValue(value[key]));
        }
        return safeObjectFreeze(obj);
    }

    return value;
}

function buildScriptOptions(rawOptions = {}) {
    const options = {};
    safeDefineProp(options, "check_for_updates", Boolean(rawOptions.check_for_updates));
    safeDefineProp(options, "inject_into", rawOptions.inject_into ?? safeNull);
    safeDefineProp(options, "noframes", rawOptions.noframes ?? safeNull);
    safeDefineProp(options, "override", cloneSafeValue(rawOptions.override ?? {}));
    safeDefineProp(options, "run_at", rawOptions.run_at ?? safeNull);
    safeDefineProp(options, "tags", cloneSafeValue(rawOptions.tags ?? []));
    safeDefineProp(options, "user_modified", rawOptions.user_modified ?? 0);
    return safeObjectFreeze(options);
}

function buildScriptObject(rawScript = {}) {
    const script = {};
    for (const key of safeObjectKeys(rawScript)) {
        if (key === "options") continue;
        safeDefineProp(script, key, cloneSafeValue(rawScript[key]));
    }
    safeDefineProp(script, "options", buildScriptOptions(rawScript.options));
    return safeObjectFreeze(script);
}

function buildUserAgentData(rawUaData, messages) {
    if (!rawUaData) return;

    const uaData = {};
    safeDefineProp(uaData, "brands", cloneSafeValue(rawUaData.brands ?? []));
    safeDefineProp(uaData, "mobile", Boolean(rawUaData.mobile));
    safeDefineProp(uaData, "platform", rawUaData.platform ?? "");
    safeDefineProp(uaData, "getHighEntropyValues", (hints) => {
        const payload = safeNullObject();
        safeDefineProp(payload, "type", "getHighEntropyValues");
        safeDefineProp(payload, "hints", safeIsArray(hints) ? [...hints] : []);
        return messages.send(payload);
    });
    return safeObjectFreeze(uaData);
}

export async function createInfo({ messages, baseInfo = {}, win }) {
    let envData;
    messages.sendSync(win, { type: "getEnvInfo" }, (data) => {
        envData = data;
    });

    const tabContext = await messages.send({ type: "getTabContext" });

    const info = {};
    for (const key of safeObjectKeys(baseInfo)) {
        if (key === "script") continue;
        safeDefineProp(info, key, cloneSafeValue(baseInfo[key]));
    }

    safeDefineProp(info, "script", buildScriptObject(baseInfo.script));
    safeDefineProp(info, "isIncognito", Boolean(tabContext?.isIncognito));
    safeDefineProp(info, "userAgent", envData?.userAgent ?? win.navigator?.userAgent ?? "");

    const userAgentData = buildUserAgentData(envData?.userAgentData, messages);
    if (userAgentData) safeDefineProp(info, "userAgentData", userAgentData);

    return safeObjectFreeze(info);
}
