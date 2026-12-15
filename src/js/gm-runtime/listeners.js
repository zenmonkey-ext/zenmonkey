import { shortid } from "./utils.js";
import { safeMap, safeObjectHasOwn } from "./safe.js";

export function createListeners({ values }) {
    const callbacks = new safeMap();

    return {
        callbacks,

        add(key, callback) {
            const listenerId = shortid();
            callbacks.set(listenerId, { key, callback });

            return listenerId;
        },

        remove(listenerId) {
            callbacks.delete(listenerId);
        },

        dispatch(type, data) {
            if (type !== "valuesChange") {
                return;
            }

            const { changes, remote } = data;
            values.applyRemoteChanges(changes, remote);

            for (const { key, callback } of callbacks.values()) {
                if (!safeObjectHasOwn(changes, key)) continue;
                callback(key, changes[key].oldValue, changes[key].newValue, remote);
            }
        },
    };
}
