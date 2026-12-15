const blobUrls = new Map();

function handleCreateBlobUrl(data, replyPort) {
    const blob = new Blob([data.buffer], { type: data.mimeType ?? "" });
    const blobUrl = URL.createObjectURL(blob);
    blobUrls.set(blobUrl, true);
    replyPort.postMessage({ blobUrl });
}

function handleRevokeBlobUrl(data, replyPort) {
    if (blobUrls.has(data.blobUrl)) {
        URL.revokeObjectURL(data.blobUrl);
        blobUrls.delete(data.blobUrl);
    }
    replyPort?.postMessage({ ok: true });
}

function handleSetClipboard(data, replyPort) {
    const text = String(data.data ?? "");
    const mimeType = data.mimeType ?? "text/plain";

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.append(textarea);
    textarea.focus();
    textarea.select();

    const onCopy = (event) => {
        event.preventDefault();
        event.clipboardData.setData(mimeType, text);
    };

    document.addEventListener("copy", onCopy, { once: true });
    let copied;
    try {
        copied = document.execCommand("copy");
    } finally {
        document.removeEventListener("copy", onCopy);
        textarea.remove();
    }

    if (!copied) {
        replyPort?.postMessage({ error: "Clipboard write failed in offscreen document" });
        return;
    }

    replyPort?.postMessage({ ok: true });
}

navigator.serviceWorker?.addEventListener("message", (event) => {
    const { data, ports } = event;
    if (!data) return;
    const replyPort = ports?.[0];

    try {
        if (replyPort && data.type === "createBlobUrl") {
            handleCreateBlobUrl(data, replyPort);
        } else if (data.type === "revokeBlobUrl") {
            handleRevokeBlobUrl(data, replyPort);
        } else if (data.type === "setClipboard") {
            handleSetClipboard(data, replyPort);
        }
    } catch (error) {
        replyPort?.postMessage({ error: error?.message ?? "Offscreen error" });
    }
});

navigator.serviceWorker?.startMessages?.();
