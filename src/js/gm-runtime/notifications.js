import { shortid } from "./utils.js";
import { safeMap } from "./safe.js";

export function createNotifications({ messages }) {
    const callbacks = new safeMap();

    return {
        callbacks,

        show(textOrOptions, title, image, onclick) {
            const options = typeof textOrOptions === "string"
                ? { text: textOrOptions, title, image, onclick }
                : textOrOptions;
            const { onclick: handleClick, ondone, ...data } = options;
            const notificationId = shortid();

            callbacks.set(notificationId, { onclick: handleClick, ondone });
            messages.send({ type: "notification", notificationId, options: data });

            return {
                remove: () => messages.send({ type: "removeNotification", notificationId }),
            };
        },

        clicked({ notificationId }) {
            callbacks.get(notificationId)?.onclick?.();
        },

        done({ notificationId }) {
            const entry = callbacks.get(notificationId);
            if (!entry) return;

            callbacks.delete(notificationId);
            entry.ondone?.();
        },

        dispatch(type, data) {
            if (type === "notificationClicked") this.clicked(data);
            else if (type === "notificationDone") this.done(data);
        },
    };
}
