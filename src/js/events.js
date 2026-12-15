import valuesService from "./services/values-service.js";
import tabsService from "./services/tabs-service.js";
import notificationsService from "./services/notifications-service.js";
import portsService from "./services/ports-service.js";
import xhrService from "./services/xhr-service.js";
import downloadsService from "./services/downloads-service.js";
import menuService from "./services/menu-service.js";
import messageHandler from "./message-handler.js";
import { handleBeforeNavigate, handleTabUpdated } from "./install-interceptor.js";
import { UPDATE_ALARM_NAME, checkScriptUpdates } from "./script-updater.js";
import logger from "./logger.js";

browser.runtime.onUserScriptMessage?.addListener((message, sender, sendResponse) => {
    messageHandler.handler(message, sender).then(sendResponse);
    return true;
});

browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "log") {
        logger.log({
            level: message.level,
            source: message.source || "relay",
            event: message.event || "log",
            message: message.message || "",
            details: message.details,
        }).catch(() => {});
        sendResponse({ ok: true });
        return false;
    }

    if (message?.type === "getMenuCommands") {
        sendResponse(menuService.listByTab(message.tabId));
        return false;
    }

    if (message?.type === "runMenuCommand") {
        sendResponse({ ok: menuService.invoke(message.key, message.event) });
        return false;
    }

    if (message?.type === "checkScriptUpdates") {
        checkScriptUpdates({
            scriptIds: message.scriptIds,
            onlyEnabled: message.onlyEnabled,
        })
            .then((result) => sendResponse({ ok: true, ...result }))
            .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }));
        return true;
    }

    return false;
});

browser.runtime.onUserScriptConnect?.addListener((port) => {
    if (port.name === "zenmonkey") portsService.attach(port);
});

browser.tabs.onRemoved.addListener((tabId) => {
    valuesService.unsubscribeTab(tabId);
    tabsService.handleTabRemoved(tabId);
    notificationsService.release((item) => item.opener.tabId === tabId);
    xhrService.abortTab(tabId);
    downloadsService.abortTab(tabId);
    menuService.clearTab(tabId);
});

browser.downloads.onChanged.addListener((delta) => downloadsService.handleChanged(delta));

browser.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;

    for (const [key, change] of Object.entries(changes)) {
        if (!key.startsWith("store:")) continue;
        valuesService.syncExternalChange(key.slice("store:".length), change.oldValue, change.newValue);
    }
});

browser.notifications.onClicked.addListener((id) => notificationsService.clicked(id));
browser.notifications.onClosed.addListener((id) => notificationsService.done(id));

browser.webNavigation.onBeforeNavigate.addListener((details) => {
    handleBeforeNavigate(details).catch((error) => console.error("[install] redirect failed", error));
});

browser.webNavigation.onCommitted.addListener((details) => {
    handleBeforeNavigate(details).catch((error) => console.error("[install] committed redirect failed", error));
});

browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.url) {
        portsService.send(tabId, 0, { type: "urlChange", url: changeInfo.url });
    }
    handleTabUpdated(tabId, changeInfo, tab).catch((error) => console.error("[install] tab redirect failed", error));
});

browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === UPDATE_ALARM_NAME) {
        checkScriptUpdates({ notify: true }).catch((error) => console.error("[updater] alarm check failed", error));
    }
});
