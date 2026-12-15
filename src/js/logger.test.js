import { describe, expect, test } from "bun:test";
import { createLogger, LOGS_STORAGE_KEY } from "./logger.js";

function createMemoryStorage() {
    const store = new Map();
    return {
        async get(key) {
            return { [key]: store.get(key) };
        },
        async set(values) {
            for (const [key, value] of Object.entries(values)) {
                store.set(key, value);
            }
        },
    };
}

describe("logger", () => {
    test("ignores logs when logging is disabled", async () => {
        const storage = createMemoryStorage();
        const logger = createLogger({
            storage,
            getEnabled: async () => false,
        });

        const entry = await logger.info("worker", "runner.reconcile", "Ignored message");
        expect(entry).toBeUndefined();
        expect(await logger.getLogs()).toEqual([]);
    });

    test("records structured logs and trims to maxEntries when enabled", async () => {
        const storage = createMemoryStorage();
        const logger = createLogger({
            storage,
            getEnabled: async () => true,
            maxEntries: 2,
        });

        await logger.info("worker", "runner.reconcile", "First");
        await logger.warn("relay", "relay.request", "Second", { type: "getValue" });
        await logger.error("updater", "updater.check", "Third");

        const logs = await logger.getLogs();
        expect(logs).toHaveLength(2);
        expect(logs[0].event).toBe("relay.request");
        expect(logs[0].details).toEqual({ type: "getValue" });
        expect(logs[1].event).toBe("updater.check");
        expect(logs[1].level).toBe("error");

        await logger.clearLogs();
        expect(await storage.get(LOGS_STORAGE_KEY)).toEqual({ [LOGS_STORAGE_KEY]: [] });
    });
});
