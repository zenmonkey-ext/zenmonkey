export default {
    async get(store, key, defautValue) {
        const name = `${store}:${key}`;
        const data = await browser.storage.local.get(name);

        return data[name] ?? defautValue;
    },

    set(store, key, value) {
        return browser.storage.local.set({ [`${store}:${key}`]: value });
    },

    remove(store, key) {
        return browser.storage.local.remove(`${store}:${key}`);
    },

    async getAll(store) {
        // eslint-disable-next-line unicorn/no-null
        const data = await browser.storage.local.get(null);
        const result = {};

        for (const name in data) {
            if (!name.startsWith(`${store}:`)) continue;

            result[name.slice(store.length + 1)] = data[name];
        }

        return result;
    },
};