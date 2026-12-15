import {
    safeDefineProp,
    safeIsArray,
    safeNullObject,
    safeObjectHasOwn,
    safeObjectKeys,
} from "./safe.js";

export async function createValues({ messages }) {
    const entries = safeNullObject(await messages.send({ type: "syncValues" }));

    return {
        entries,

        get(name, defaultValue) {
            return safeObjectHasOwn(entries, name) ? entries[name] : defaultValue;
        },

        getAll(namesOrDefaults) {
            const result = {};

            if (safeIsArray(namesOrDefaults)) {
                for (const name of namesOrDefaults) {
                    if (safeObjectHasOwn(entries, name)) safeDefineProp(result, name, entries[name]);
                }

                return result;
            }

            for (const name of safeObjectKeys(namesOrDefaults)) {
                safeDefineProp(result, name, this.get(name, namesOrDefaults[name]));
            }

            return result;
        },

        set(name, value) {
            const newEntries = safeNullObject();
            safeDefineProp(newEntries, name, value);
            this.setAll(newEntries);
        },

        setAll(newEntries) {
            const safeEntries = safeNullObject(newEntries);
            for (const key of safeObjectKeys(safeEntries)) {
                safeDefineProp(entries, key, safeEntries[key]);
            }
            messages.send({ type: "setValues", entries: safeEntries });
        },

        deleteValue(name) {
            this.deleteValues([name]);
        },

        deleteValues(names) {
            for (const name of names) delete entries[name];
            messages.send({ type: "deleteValues", names });
        },

        list() {
            return safeObjectKeys(entries);
        },

        applyRemoteChanges(changes, remote) {
            if (remote) {
                for (const key of safeObjectKeys(changes)) {
                    if (changes[key].newValue === undefined) delete entries[key];
                    else safeDefineProp(entries, key, changes[key].newValue);
                }
            }

            return changes;
        },
    };
}
