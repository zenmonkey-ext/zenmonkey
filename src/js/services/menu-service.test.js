import { describe, expect, test } from "bun:test";

const runtimeMessages = [];
const portDeliveries = [];

Object.defineProperty(globalThis, "browser", {
    configurable: true,
    value: {
        runtime: {
            async sendMessage(message) {
                runtimeMessages.push(message);
            },
        },
    },
});

const { default: portsService } = await import("./ports-service.js");
const { default: menuService } = await import("./menu-service.js");

function attachMockPort(tabId, frameId = 0) {
    let disconnectListener;
    portsService.attach({
        sender: { tab: { id: tabId }, frameId },
        postMessage(message) {
            portDeliveries.push({ tabId, frameId, message });
        },
        onDisconnect: {
            addListener(listener) {
                disconnectListener = listener;
            },
        },
    });
    return () => disconnectListener?.();
}

describe("menuService", () => {
    test("registers, updates in place, and lists commands per tab", () => {
        runtimeMessages.length = 0;

        const firstId = menuService.register({
            scriptId: "script-1",
            tabId: 10,
            frameId: 0,
            instance: "inst-1",
            command: { caption: "Toggle mode" },
        });
        const secondId = menuService.register({
            scriptId: "script-1",
            tabId: 10,
            frameId: 0,
            instance: "inst-1",
            command: { id: "settings", caption: "Open settings", title: "Configure", autoClose: false },
        });

        expect(firstId).toBe("Toggle mode");
        expect(secondId).toBe("settings");

        menuService.register({
            scriptId: "script-1",
            tabId: 10,
            frameId: 0,
            instance: "inst-1",
            command: { id: "settings", caption: "Open settings (updated)", autoClose: false },
        });

        const list = menuService.listByTab(10);
        expect(list).toHaveLength(2);
        expect(list.map((item) => item.caption)).toEqual(["Toggle mode", "Open settings (updated)"]);
        expect(list[1].autoClose).toBe(false);
        expect(runtimeMessages.at(-1)).toEqual({ type: "menuCommandsUpdated", tabId: 10 });

        menuService.clearTab(10);
    });

    test("invokes command on the matching port and supports unregister and lifecycle cleanup", () => {
        portDeliveries.length = 0;
        const disconnect = attachMockPort(12, 2);

        menuService.register({
            scriptId: "script-2",
            tabId: 12,
            frameId: 2,
            instance: "inst-2",
            command: { id: "run", caption: "Run action" },
        });

        const [entry] = menuService.listByTab(12);
        const invoked = menuService.invoke(entry.key, { type: "click", button: 0, shiftKey: true });

        expect(invoked).toBe(true);
        expect(portDeliveries).toEqual([
            {
                tabId: 12,
                frameId: 2,
                message: {
                    type: "menuCommandClicked",
                    instance: "inst-2",
                    commandId: "run",
                    event: { type: "click", button: 0, shiftKey: true },
                },
            },
        ]);

        expect(menuService.unregister({ instance: "inst-2", id: "run" })).toBe(true);
        expect(menuService.listByTab(12)).toHaveLength(0);

        menuService.register({
            scriptId: "script-2",
            tabId: 12,
            frameId: 2,
            instance: "inst-2",
            command: { caption: "Temporary" },
        });
        menuService.clearInstance("inst-2");
        expect(menuService.listByTab(12)).toHaveLength(0);

        disconnect();
    });
});
