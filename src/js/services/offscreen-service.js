const OFFSCREEN_PATH = "offscreen.html";
const offscreenState = { pending: undefined };

/**
 * Ensure the shared MV3 offscreen document is open and return its Client handle.
 *
 * @returns {Promise<Client>}
 */
export async function ensureOffscreenClient() {
    const offscreenUrl = browser.runtime.getURL(OFFSCREEN_PATH);
    const findClient = async () => {
        const list = await self.clients.matchAll({ includeUncontrolled: true });
        return list.find((client) => client.url === offscreenUrl);
    };

    const existing = await findClient();
    if (existing) return existing;

    if (!offscreenState.pending) {
        offscreenState.pending = browser.offscreen.createDocument({
            url: OFFSCREEN_PATH,
            reasons: ["BLOBS", "CLIPBOARD"],
            justification: "Create Blob URLs for GM_download and write clipboard data for GM_setClipboard in Service Worker",
        }).catch((error) => {
            if (!error?.message?.includes("Only a single offscreen")) throw error;
        }).finally(() => {
            offscreenState.pending = undefined;
        });
    }

    await offscreenState.pending;
    const client = await findClient();
    if (!client) throw new Error("Offscreen document unavailable");
    return client;
}

/**
 * Send a request payload to the offscreen document over a dedicated MessageChannel.
 *
 * @param {object} payload
 * @param {Transferable[]} [transfer]
 * @returns {Promise<any>}
 */
export async function postToOffscreen(payload, transfer = []) {
    const client = await ensureOffscreenClient();
    const channel = new MessageChannel();

    return new Promise((resolve, reject) => {
        channel.port1.addEventListener("message", (event) => {
            if (event.data?.error) reject(new Error(event.data.error));
            else resolve(event.data);
        });
        channel.port1.start();
        client.postMessage(payload, [channel.port2, ...transfer]);
    });
}

export default {
    ensureOffscreenClient,
    postToOffscreen,
};
