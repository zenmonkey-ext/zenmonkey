import { describe, expect, test } from "bun:test";

const calls = [];
const mockState = { shouldFail: false, allowHttpOnlyCookies: false };

Object.defineProperty(globalThis, "browser", {
    configurable: true,
    value: {
        storage: {
            local: {
                async get(key) {
                    return {
                        [key]: { allowHttpOnlyCookies: mockState.allowHttpOnlyCookies },
                    };
                },
            },
        },
        cookies: {
            async getAll(query) {
                calls.push({ method: "getAll", query });
                if (mockState.shouldFail) throw new Error("No host permission");
                return [
                    { name: "sid", value: "abc", storeId: query.storeId, httpOnly: false },
                    { name: "secret", value: "top", storeId: query.storeId, httpOnly: true },
                ];
            },
            async set(payload) {
                calls.push({ method: "set", payload });
                if (mockState.shouldFail) throw new Error("Invalid cookie");
                return payload;
            },
            async remove(payload) {
                calls.push({ method: "remove", payload });
                if (mockState.shouldFail) throw new Error("Cannot remove");
                return payload;
            },
            async getAllCookieStores() {
                return [
                    { id: "0", tabIds: [1, 2] },
                    { id: "1", tabIds: [99] },
                ];
            },
        },
    },
});

const { default: cookiesService } = await import("./cookies-service.js");

describe("cookiesService", () => {
    test("list resolves tab cookieStoreId and filters allowed query fields", async () => {
        calls.length = 0;
        mockState.shouldFail = false;

        const result = await cookiesService.list(
            { name: "sid", url: "https://example.com/", ignored: "nope" },
            { tab: { id: 99, cookieStoreId: "firefox-container-2" } },
        );

        expect(result).toEqual({
            ok: true,
            cookies: [{ name: "sid", value: "abc", storeId: "firefox-container-2", httpOnly: false }],
        });
        expect(calls[0]).toEqual({
            method: "getAll",
            query: { name: "sid", url: "https://example.com/", storeId: "firefox-container-2" },
        });
    });

    test("returns httpOnly cookies and allows setting them only when allowHttpOnlyCookies is enabled", async () => {
        calls.length = 0;
        mockState.shouldFail = false;
        mockState.allowHttpOnlyCookies = false;

        const blockedSet = await cookiesService.set(
            { name: "token", value: "xyz", httpOnly: true },
            { url: "https://example.com/app", tab: { id: 99 } },
        );
        expect(blockedSet).toEqual({ ok: false, error: "httpOnly cookies are disabled in Zenmonkey settings." });

        mockState.allowHttpOnlyCookies = true;
        const allowedList = await cookiesService.list(
            { url: "https://example.com/" },
            { tab: { id: 99, cookieStoreId: "firefox-container-2" } },
        );
        expect(allowedList.cookies).toHaveLength(2);
    });

    test("set and delete resolve Chrome storeId via getAllCookieStores and fallback to sender.url", async () => {
        calls.length = 0;
        mockState.shouldFail = false;
        mockState.allowHttpOnlyCookies = true;

        const setResult = await cookiesService.set(
            { name: "token", value: "xyz", httpOnly: true },
            { url: "https://example.com/app", tab: { id: 99 } },
        );
        const deleteResult = await cookiesService.delete(
            { name: "token" },
            { url: "https://example.com/app", tab: { id: 99 } },
        );

        expect(setResult).toEqual({ ok: true });
        expect(deleteResult).toEqual({ ok: true });
        expect(calls[0]).toEqual({
            method: "set",
            payload: {
                name: "token",
                value: "xyz",
                httpOnly: true,
                url: "https://example.com/app",
                storeId: "1",
            },
        });
        expect(calls[1]).toEqual({
            method: "remove",
            payload: {
                name: "token",
                url: "https://example.com/app",
                storeId: "1",
            },
        });
    });

    test("returns structured error on browser.cookies failure", async () => {
        mockState.shouldFail = true;

        const result = await cookiesService.list({ url: "https://example.com/" }, { tab: { id: 1 } });
        expect(result).toEqual({ ok: false, error: "No host permission" });
        mockState.shouldFail = false;
    });
});
