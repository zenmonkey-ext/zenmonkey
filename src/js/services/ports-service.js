const ports = new Map();

function getKey(tabId, frameId) {
    return `${tabId}:${frameId ?? 0}`;
}

export default {
    attach(port) {
        const tabId = port.sender?.tab?.id;
        if (tabId === undefined) return;

        const frameId = port.sender?.frameId ?? 0;
        const key = getKey(tabId, frameId);

        let group = ports.get(key);
        if (!group) {
            group = new Set();
            ports.set(key, group);
        }

        group.add(port);

        port.onDisconnect.addListener(() => {
            group.delete(port);
            if (group.size === 0) ports.delete(key);
        });
    },

    send(tabId, frameId, message) {
        const group = ports.get(getKey(tabId, frameId));
        if (!group) return false;

        let sent = false;

        for (const port of group) {
            try {
                port.postMessage(message);
                sent = true;
            } catch {
                group.delete(port);
            }
        }

        if (group.size === 0) ports.delete(getKey(tabId, frameId));

        return sent;
    },

    broadcast(message) {
        for (const [key, group] of ports) {
            for (const port of group) {
                try {
                    port.postMessage(message);
                } catch {
                    group.delete(port);
                }
            }
            if (group.size === 0) ports.delete(key);
        }
    },
};
