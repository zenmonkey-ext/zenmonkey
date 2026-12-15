import {
    safeDefineProp,
    safeError,
    safeNullObject,
    safePromise,
} from "./safe.js";

function runCookieRequest(messages, type, details, callback, onSuccess) {
    const request = messages.send({ type, details: safeNullObject(details) }).then((result) => {
        if (!result?.ok) {
            const errorMessage = result?.error || "Cookie operation failed.";
            if (typeof callback === "function") {
                onSuccess(undefined, errorMessage);
                return;
            }
            throw new safeError(errorMessage);
        }

        const value = onSuccess(result);
        return typeof callback === "function" ? undefined : value;
    });

    if (typeof callback === "function") {
        request.catch((error) => {
            const message = error instanceof Error ? error.message : String(error);
            onSuccess(undefined, message);
        });
        return;
    }

    return safePromise.resolve(request);
}

export function createCookie({ messages, location }) {
    const withDefaultUrl = (opts) => {
        const details = safeNullObject(opts);
        if (!details.url && location?.href) safeDefineProp(details, "url", location.href);
        return details;
    };

    const api = safeNullObject();

    safeDefineProp(api, "list", (opts = {}, callback) =>
        runCookieRequest(messages, "cookieList", opts, callback, (result, error) => {
            if (typeof callback === "function") {
                if (error) callback(undefined, error);
                else callback(result.cookies ?? []);
                return;
            }
            return result?.cookies ?? [];
        }),
    );

    safeDefineProp(api, "set", (opts = {}, callback) =>
        runCookieRequest(messages, "cookieSet", withDefaultUrl(opts), callback, (_result, error) => {
            if (typeof callback === "function") {
                if (error) callback(error);
                else callback();
            }
        }),
    );

    safeDefineProp(api, "delete", (opts = {}, callback) =>
        runCookieRequest(messages, "cookieDelete", withDefaultUrl(opts), callback, (_result, error) => {
            if (typeof callback === "function") {
                if (error) callback(error);
                else callback();
            }
        }),
    );

    return api;
}
