import { safeDefineProp, safeError, safeNullObject } from "./safe.js";
import * as utils from "./utils.js";

const VALID_ORIGINS = new Set(["AUTHOR", "USER"]);

export function createStyle({ win, messages }) {
    return {
        add(css, options) {
            if (options?.origin === undefined) {
                return utils.element(win, messages, undefined, "style", { textContent: css });
            }

            const { origin } = options;
            if (!VALID_ORIGINS.has(origin)) {
                throw new safeError(`Invalid GM_addStyle origin "${origin}". Expected "AUTHOR" or "USER".`);
            }

            const cssText = String(css ?? "");
            const pendingInsert = messages.send({ type: "insertCSS", css: cssText, origin });
            let removed = false;

            const handle = safeNullObject();
            safeDefineProp(handle, "remove", () => {
                if (removed) return;
                removed = true;
                return pendingInsert.then(() => messages.send({ type: "removeCSS", css: cssText, origin }));
            });

            return handle;
        },
    };
}
