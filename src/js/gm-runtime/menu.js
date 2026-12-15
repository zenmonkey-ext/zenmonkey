import { safeMap, safeNullObject } from "./safe.js";

export function createMenu({ messages }) {
    const callbacks = new safeMap();

    return {
        callbacks,

        register(caption, onClick, options) {
            const label = String(caption ?? "");
            const id = options?.id === undefined ? label : String(options.id);
            const hasCallback = typeof onClick === "function";

            if (hasCallback) {
                callbacks.set(id, onClick);
            } else if (!callbacks.has(id)) {
                callbacks.set(id, undefined);
            }

            const command = safeNullObject({
                id,
                caption: label,
                title: options?.title ? String(options.title) : "",
                icon: options?.icon ? String(options.icon) : "",
                autoClose: options?.autoClose ?? true,
            });

            messages.send({ type: "registerMenuCommand", command });

            return id;
        },

        unregister(idOrCaption) {
            const id = String(idOrCaption ?? "");
            callbacks.delete(id);
            messages.send({ type: "unregisterMenuCommand", id });
        },

        dispatch(type, data) {
            if (type !== "menuCommandClicked") return;
            if (data.instance !== messages.instance) return;
            callbacks.get(data.commandId)?.(data.event);
        },
    };
}
