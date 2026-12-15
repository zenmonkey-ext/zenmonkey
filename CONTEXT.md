# Zenmonkey

Zenmonkey is a browser extension that runs userscripts through a GM-style runtime split across page, relay, and background worlds.

## Language

**User Script**:
A script registered through `browser.userScripts` and associated with a **Script Token**.
_Avoid_: Userscript, plugin, content script.

**Script Token**:
The opaque token that authorizes a page-side **GM Runtime** instance to act for a **User Script**.
_Avoid_: Session id, auth token.

**GM Runtime**:
The page-side module that exposes `GM_*` functions to a **User Script**.
_Avoid_: GM API, userscript engine.

**Relay Bridge**:
The USER_SCRIPT-world transport that connects page events to the background worker.
_Avoid_: Relay, bridge.

**Message Dispatch**:
The worker-side routing layer that maps a message kind to a handler.
_Avoid_: Router, message handler.

**Message Bridge**:
The seam that carries typed messages between the **GM Runtime**, the **Relay Bridge**, and **Message Dispatch**.
_Avoid_: Message bus, RPC layer.

**Bridge Envelope**:
The versioned request/reply/notify shape exchanged across the **Message Bridge**.
_Avoid_: Message, packet.

**Local Kind**:
A message kind handled inside the **Relay Bridge** instead of being forwarded to the worker.
_Avoid_: Special case, shortcut.

**Element Injection**:
The synchronous handshake that creates and appends a DOM element for `GM_addElement`.
_Avoid_: addElement, GM_addElement.

**Values Store**:
The per-**User Script** key/value store synchronized across tabs.
_Avoid_: Storage, settings.

**Tab Control**:
The handle returned by `GM_openInTab` that tracks the opened tab and its close lifecycle.
_Avoid_: Tab handle, opener.

**Notification Lifecycle**:
The state machine for showing, tagging, clicking, closing, and zombifying a notification.
_Avoid_: Notification state, notification manager.

## Relationships

- A **User Script** is identified to the background by a **Script Token**.
- A **GM Runtime** instance belongs to exactly one **User Script** and one page instance.
- A **Relay Bridge** forwards **Bridge Envelope**s between the **GM Runtime** and **Message Dispatch**.
- A **Message Bridge** has two main adapters: page-side **GM Runtime** and worker-side **Message Dispatch**; the **Relay Bridge** is the transport adapter.
- A **Values Store** emits change notifications through the **Message Bridge**.
- **Tab Control** and **Notification Lifecycle** exchange **Bridge Envelope**s.
- `GM_addElement` uses **Element Injection** through the **Relay Bridge**; the relay creates the node, appends it, and acknowledges by dispatching a reply from the created node, which the **GM Runtime** reads via `composedPath()[0]`.

## Example dialogue

> **Dev:** "Quando o GM Runtime chama `GM_setValue`, o pedido vai direto pro Values Store?"
> **Domain expert:** "Não. O GM Runtime manda um **Bridge Envelope** pelo **Message Bridge**; o **Relay Bridge** encaminha pro **Message Dispatch**, que chama o **Values Store**. A mudança volta como notify."

## Flagged ambiguities

- "relay" was used to mean both the **Relay Bridge** and the whole messaging seam — resolved: the relay is only the USER_SCRIPT transport adapter; the seam is the **Message Bridge**.
- "message" was used for both a payload and the envelope — resolved: use **Bridge Envelope** for the typed request/reply/notify shape.
- "type" was used as the operation discriminator — resolved: use **kind** for that role in the **Bridge Envelope**.
- "addElement" was used for both the public API and the internal handshake — resolved: the API is `GM_addElement`; the handshake is **Element Injection**.
