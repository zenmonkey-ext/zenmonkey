import storage from "../states/storage.js";
import portsService from "./ports-service.js";

const listeners = new Map();
const internalWrites = new Map();

function markInternalWrite(scriptId) {
    internalWrites.set(scriptId, (internalWrites.get(scriptId) ?? 0) + 1);
}

function consumeInternalWrite(scriptId) {
    const count = internalWrites.get(scriptId) ?? 0;
    if (count <= 0) return false;
    if (count === 1) internalWrites.delete(scriptId);
    else internalWrites.set(scriptId, count - 1);
    return true;
}

function isSameStoredValue(a, b) {
    if (Object.is(a, b)) return true;
    if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
    return JSON.stringify(a) === JSON.stringify(b);
}

export function diffStoreChanges(oldStore = {}, newStore = {}) {
    const changes = {};
    const keys = new Set([...Object.keys(oldStore), ...Object.keys(newStore)]);

    for (const key of keys) {
        const hadOld = Object.hasOwn(oldStore, key);
        const hasNew = Object.hasOwn(newStore, key);

        if (hadOld && !hasNew) {
            changes[key] = { oldValue: oldStore[key] };
            continue;
        }

        if (!hadOld || !isSameStoredValue(oldStore[key], newStore[key])) {
            changes[key] = { oldValue: oldStore[key], newValue: newStore[key] };
        }
    }

    return changes;
}

export default {
    async subscribe(instance, { scriptId, tabId, frameId }) {
        listeners.set(instance, { scriptId, tabId, frameId });
        return storage.get("store", scriptId, {});
    },

    unsubscribeTab(tabId) {
        for (const [instance, subscriber] of listeners) {
            if (subscriber.tabId === tabId) listeners.delete(instance);
        }
    },

    async set(scriptId, entries, writerInstance) {
        const store = await storage.get("store", scriptId, {});
        const changes = {};

        for (const key in entries) {
            changes[key] = { oldValue: store[key], newValue: entries[key] };
        }

        markInternalWrite(scriptId);
        await storage.set("store", scriptId, { ...store, ...entries });
        this.notify(scriptId, changes, writerInstance);
    },

    async delete(scriptId, names, writerInstance) {
        const store = await storage.get("store", scriptId, {});
        const changes = {};

        for (const name of names) {
            if (!Object.hasOwn(store, name)) continue;

            changes[name] = { oldValue: store[name] };
            delete store[name];
        }

        markInternalWrite(scriptId);
        await storage.set("store", scriptId, store);
        this.notify(scriptId, changes, writerInstance);
    },

    syncExternalChange(scriptId, oldStore = {}, newStore = {}) {
        if (consumeInternalWrite(scriptId)) return false;

        const changes = diffStoreChanges(oldStore, newStore);
        if (Object.keys(changes).length === 0) return false;

        this.notify(scriptId, changes);
        return true;
    },

    notify(scriptId, changes, writerInstance) {
        for (const [instance, subscriber] of listeners) {
            if (subscriber.scriptId !== scriptId) continue;

            const sent = portsService.send(
                subscriber.tabId,
                subscriber.frameId ?? 0,
                { type: "valuesChange", changes, remote: instance !== writerInstance },
            );

            if (!sent) listeners.delete(instance);
        }
    },
};
