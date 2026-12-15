import "./browser-polyfill.js";
import "./events.js";
import scripts from "./states/scripts.js";
import { getUiSettings, observeExtensionEnabled, observeLoggingEnabled, observeUiSettings } from "./states/settings.js";
import { observeUserScriptsPermission } from "./user-scripts-permission.js";
import { reconcileScripts } from "./userscript-runner.js";
import { runScheduledUpdateIfDue, syncUpdateAlarm } from "./script-updater.js";
import { initLogger } from "./logger.js";
import portsService from "./services/ports-service.js";
import { GM_RUNTIME_SOURCE } from "./generated/gm-runtime.source.js";

async function initialize() {
    await initLogger();
    scripts.observeChanges(() => reconcileScripts(GM_RUNTIME_SOURCE));
    observeExtensionEnabled(() => reconcileScripts(GM_RUNTIME_SOURCE));
    observeLoggingEnabled((enabled) => {
        portsService.broadcast({ type: "loggingState", enabled });
        reconcileScripts(GM_RUNTIME_SOURCE).catch((error) => console.error("[worker] reconcile failed", error));
    });
    observeUserScriptsPermission(() => reconcileScripts(GM_RUNTIME_SOURCE));
    observeUiSettings((settings) => {
        syncUpdateAlarm(settings).catch((error) => console.error("[updater] alarm sync failed", error));
        reconcileScripts(GM_RUNTIME_SOURCE).catch((error) => console.error("[worker] reconcile failed", error));
    });
    await scripts.initialize();
    const settings = await getUiSettings();
    await syncUpdateAlarm(settings);
    await reconcileScripts(GM_RUNTIME_SOURCE);
    runScheduledUpdateIfDue().catch((error) => console.error("[updater] scheduled check failed", error));
}

initialize().catch((error) => console.error("[worker] initialization failed", error));
