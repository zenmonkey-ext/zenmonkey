import { shortid } from "./utils.js";
import { safeMap, safeURL } from "./safe.js";

export function createTabs({ messages, location }) {
    const controls = new safeMap();

    return {
        controls,

        open(url, options) {
            const controlId = shortid();
            const control = {
                closed: false,
                onclose: undefined,
                close: () => {
                    messages.send({ type: "closeTab", controlId });
                },
            };

            controls.set(controlId, control);
            messages.send({ type: "openInTab", controlId, url: new safeURL(url, location.href).href, options });

            return control;
        },

        closed({ controlId }) {
            const control = controls.get(controlId);
            if (!control) return;

            controls.delete(controlId);
            control.closed = true;
            control.onclose?.();
        },

        dispatch(type, data) {
            if (type === "tabClosed") this.closed(data);
        },
    };
}
