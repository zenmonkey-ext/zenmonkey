import { shortid } from "./utils.js";
import {
    safeAddEventListener,
    safeCustomEvent,
    safeDefineProp,
    safeDispatchEvent,
    safeError,
    safeEventDetail,
    safeJsonParse,
    safeJsonStringify,
    safeMap,
    safeNullObject,
    safePreventDefault,
    safePromiseWithResolvers,
    safeSet,
    safeStopImmediatePropagation,
    safeStopPropagation,
} from "./safe.js";

export function createMessages({ token, bridgeId, win }) {
    if (!bridgeId) throw new safeError("Missing Zenmonkey bridgeId");

    const requestEvent = `${bridgeId}:request`;
    const replyEvent = `${bridgeId}:reply`;
    const notifyEvent = `${bridgeId}:notify`;

    const queue = new safeMap();
    const instance = shortid();
    const notifyHandlers = new safeSet();

    return {
        instance,

        onNotify(handler) {
            notifyHandlers.add(handler);
            return () => notifyHandlers.delete(handler);
        },

        listen() {
            const captureOptions = safeNullObject({ capture: true });

            safeAddEventListener(win, replyEvent, (event) => {
                safePreventDefault(event);
                safeStopPropagation(event);
                safeStopImmediatePropagation(event);

                const detail = safeEventDetail(event);
                if (typeof detail !== "string") return;

                console.log("[reply]", detail);

                const { id, data } = safeJsonParse(detail);
                const handler = queue.get(id);
                if (!handler) return;

                queue.delete(id);
                handler(data, event);
            }, captureOptions);

            safeAddEventListener(win, notifyEvent, (event) => {
                safePreventDefault(event);
                safeStopPropagation(event);
                safeStopImmediatePropagation(event);

                const detail = safeEventDetail(event);
                if (typeof detail !== "string") return;

                const { type, ...data } = safeJsonParse(detail);
                for (const handler of notifyHandlers) handler(type, data);
            }, captureOptions);

            safeAddEventListener(win, "pagehide", () => this.send({ type: "pageHide" }));
        },

        send(message) {
            const { promise, resolve } = safePromiseWithResolvers();
            const id = shortid();
            queue.set(id, (data) => resolve(data));

            const envelope = safeNullObject(message);
            safeDefineProp(envelope, "instance", instance);
            safeDefineProp(envelope, "token", token);

            const payload = safeNullObject();
            safeDefineProp(payload, "id", id);
            safeDefineProp(payload, "message", envelope);

            const eventInit = safeNullObject();
            safeDefineProp(eventInit, "detail", safeJsonStringify(payload));

            safeDispatchEvent(win, new safeCustomEvent(requestEvent, eventInit));

            return promise;
        },

        sendSync(source, message, onReply, id = shortid()) {
            queue.set(id, onReply);

            const payload = safeNullObject();
            safeDefineProp(payload, "id", id);
            safeDefineProp(payload, "message", safeNullObject(message));

            const eventInit = safeNullObject();
            safeDefineProp(eventInit, "bubbles", true);
            safeDefineProp(eventInit, "composed", true);
            safeDefineProp(eventInit, "detail", safeJsonStringify(payload));

            try {
                safeDispatchEvent(source, new safeCustomEvent(requestEvent, eventInit));
            } finally {
                queue.delete(id);
            }
        },
    };
}
