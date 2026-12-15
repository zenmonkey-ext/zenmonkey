const REQUIRED_PERMISSION = { permissions: ["userScripts"] };

export async function hasUserScriptsPermission() {
    if (typeof browser.permissions?.contains === "function") {
        try {
            const granted = await browser.permissions.contains(REQUIRED_PERMISSION);
            if (!granted) return false;
        } catch {
            return false;
        }
    }

    return typeof browser.userScripts?.getScripts === "function";
}

export async function requestUserScriptsPermission() {
    if (typeof browser.permissions?.request !== "function") {
        return { granted: await hasUserScriptsPermission(), supported: false };
    }

    try {
        const granted = Boolean(await browser.permissions.request(REQUIRED_PERMISSION));
        return { granted: granted && await hasUserScriptsPermission(), supported: true };
    } catch (error) {
        console.warn("[permissions] userScripts request failed", error);
        return { granted: false, supported: false };
    }
}

export function observeUserScriptsPermission(listener) {
    if (!browser.permissions?.onAdded || !browser.permissions?.onRemoved) {
        return () => {};
    }

    const handleChange = (change) => {
        if (change?.permissions && !change.permissions.includes("userScripts")) return;
        listener();
    };

    browser.permissions.onAdded.addListener(handleChange);
    browser.permissions.onRemoved.addListener(handleChange);

    return () => {
        browser.permissions.onAdded.removeListener(handleChange);
        browser.permissions.onRemoved.removeListener(handleChange);
    };
}
