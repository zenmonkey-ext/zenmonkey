import { parseMetadata } from "../metadata/parser.js";

const STORE_KEY = "scripts";
export const TRASH_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

function isExpiredTrash(record, now = Date.now()) {
    return typeof record.deletedAt === "number" && now - record.deletedAt >= TRASH_RETENTION_MS;
}

function normalizeList(value) {
    return Array.isArray(value)
        ? value.map((item) => String(item).trim()).filter(Boolean)
        : [];
}

export function normalizeScriptOptions(options = {}) {
    const override = options.override ?? {};
    return {
        run_at: ["document-start", "document-end", "document-idle"].includes(options.run_at) ? options.run_at : undefined,
        noframes: typeof options.noframes === "boolean" ? options.noframes : undefined,
        inject_into: ["auto", "page", "content", "userscript"].includes(options.inject_into) ? options.inject_into : undefined,
        override: {
            merge_matches: override.merge_matches ?? true,
            merge_exclude_matches: override.merge_exclude_matches ?? true,
            merge_includes: override.merge_includes ?? true,
            merge_excludes: override.merge_excludes ?? true,
            use_matches: normalizeList(override.use_matches),
            use_exclude_matches: normalizeList(override.use_exclude_matches),
            use_includes: normalizeList(override.use_includes),
            use_excludes: normalizeList(override.use_excludes),
        },
        user_modified: typeof options.user_modified === "number" ? options.user_modified : Date.now(),
    };
}

export function createScriptStore(storage = browser.storage.local) {
    const tokens = new Map();
    let records;
    let onChange = () => {};

    function rebuildTokens() {
        tokens.clear();
        const currentRecords = records ?? [];
        for (const record of currentRecords) {
            if (!record.deletedAt && record.enabled && record.errors.length === 0) tokens.set(record.token, record);
        }
    }

    async function purgeExpiredTrash(notify = false) {
        const now = Date.now();
        const expiredIds = records.filter((record) => isExpiredTrash(record, now)).map((record) => record.id);
        if (expiredIds.length === 0) return 0;

        records = records.filter((record) => !isExpiredTrash(record, now));
        await Promise.all(expiredIds.map((id) => storage.remove?.(`store:${id}`)));
        if (notify) {
            await save();
        } else {
            await storage.set({ [STORE_KEY]: records });
            rebuildTokens();
        }
        return expiredIds.length;
    }

    async function load() {
        if (records) return records;
        const stored = await storage.get(STORE_KEY);
        const list = Array.isArray(stored[STORE_KEY]) ? stored[STORE_KEY] : [];
        records = list.map((record) => ({
            ...record,
            deletedAt: typeof record.deletedAt === "number" ? record.deletedAt : undefined,
            options: normalizeScriptOptions(record.options),
        }));
        rebuildTokens();
        await purgeExpiredTrash(false);
        return records;
    }

    async function save() {
        await storage.set({ [STORE_KEY]: records });
        rebuildTokens();
        await onChange();
    }

    function parse(code) {
        return parseMetadata(code);
    }

    const api = {
        observeChanges(callback) { onChange = callback; },

        async initialize() { await load(); return api.list(); },

        async add(source, options = {}) {
            await load();
            const code = typeof source === "string" ? source : source.code;
            const { metadata, errors } = parse(code);
            const record = {
                id: crypto.randomUUID(),
                token: crypto.randomUUID(),
                code,
                metadata,
                errors,
                enabled: options.enabled ?? true,
                options: normalizeScriptOptions(options.options),
            };
            records.push(record);
            await save();
            return api.getById(record.id);
        },

        async update(id, source) {
            await load();
            const record = records.find((item) => item.id === id && !item.deletedAt);
            if (!record) return;
            record.code = typeof source === "string" ? source : source.code;
            Object.assign(record, parse(record.code));
            record.options = normalizeScriptOptions({ ...record.options, user_modified: Date.now() });
            record.token = crypto.randomUUID();
            await save();
            return { ...record };
        },

        async updateOptions(id, nextOptions) {
            await load();
            const record = records.find((item) => item.id === id && !item.deletedAt);
            if (!record) return;
            record.options = normalizeScriptOptions({ ...nextOptions, user_modified: Date.now() });
            await save();
            return { ...record };
        },

        async remove(id) {
            await load();
            const record = records.find((item) => item.id === id && !item.deletedAt);
            if (!record) return false;
            record.deletedAt = Date.now();
            await save();
            return true;
        },

        async restore(id) {
            await load();
            const record = records.find((item) => item.id === id && Boolean(item.deletedAt));
            if (!record) return;
            delete record.deletedAt;
            record.options = normalizeScriptOptions({ ...record.options, user_modified: Date.now() });
            await save();
            return { ...record };
        },

        async removePermanent(id) {
            await load();
            const index = records.findIndex((item) => item.id === id);
            if (index === -1) return false;
            records.splice(index, 1);
            await storage.remove?.(`store:${id}`);
            await save();
            return true;
        },

        async emptyTrash() {
            await load();
            const trashedIds = records.filter((item) => item.deletedAt).map((item) => item.id);
            if (trashedIds.length === 0) return 0;
            records = records.filter((item) => !item.deletedAt);
            await Promise.all(trashedIds.map((id) => storage.remove?.(`store:${id}`)));
            await save();
            return trashedIds.length;
        },

        enable(id) { return api.setEnabled(id, true); },
        disable(id) { return api.setEnabled(id, false); },

        async setEnabled(id, enabled) {
            await load();
            const record = records.find((item) => item.id === id && !item.deletedAt);
            if (!record) return;
            record.enabled = Boolean(enabled);
            await save();
            return { ...record };
        },

        async list() {
            await load();
            return records.filter((record) => !record.deletedAt).map((record) => ({ ...record }));
        },

        async listTrash() {
            await load();
            await purgeExpiredTrash(true);
            return records
                .filter((record) => record.deletedAt)
                .toSorted((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0))
                .map((record) => ({ ...record }));
        },

        async getById(id, { includeTrash = false } = {}) {
            await load();
            const record = records.find((item) => item.id === id && (includeTrash || !item.deletedAt));
            return record ? { ...record } : undefined;
        },

        get(token) { return tokens.get(token); },
    };

    browser.storage.onChanged?.addListener((changes, areaName) => {
        if (records === undefined || areaName !== "local" || !Object.hasOwn(changes, STORE_KEY)) return;
        const next = changes[STORE_KEY].newValue;

        // Ignore the echo of this store's own save(); refresh only on external writes.
        if (JSON.stringify(next) === JSON.stringify(records)) return;

        records = Array.isArray(next) ? next : [];
        rebuildTokens();
        Promise.resolve(onChange()).catch((error) => console.error("[scripts] observer failed", error));
    });

    return api;
}

export default createScriptStore();
