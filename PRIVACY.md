# Zenmonkey Privacy Policy

**Last updated:** 2026-12-14

Zenmonkey is a local-first Manifest V3 userscript manager. Your privacy is a core design principle: Zenmonkey does **not** collect, transmit, sell, or share any personal data, browsing history, or analytics.

## Data Storage
All data created or used by Zenmonkey is stored locally in your browser via `browser.storage.local` (and `localStorage` for UI theme preloading):
- Installed userscripts, metadata, and per-script settings
- Script storage values (`GM_getValue` / `GM_setValue`)
- Cached `@require` and `@resource` assets
- Extension preferences (theme, palette, editor options, GM API permissions)
- Optional diagnostic logs (disabled by default; capped at 250 entries locally)

## Network Requests
Zenmonkey only performs network requests when explicitly triggered by:
- Installing a userscript from a `.user.js` URL you visit
- Fetching `@require` or `@resource` dependencies declared by an installed userscript
- Checking for script updates (`@updateURL` / `@downloadURL`) when enabled by you
- Executing `GM_xmlhttpRequest` or `GM_download` calls initiated by a userscript you installed

## Permissions Justification
- **`<all_urls>` (host permissions):** Required to inject and run your userscripts on the websites you configure, and to support cross-origin `GM_xmlhttpRequest` / `GM_download`.
- **`userScripts`:** Required to register and execute userscripts in isolated `USER_SCRIPT` worlds.
- **`storage` / `unlimitedStorage`:** Required to store userscripts, settings, and script values locally.
- **`tabs` / `webNavigation`:** Required to detect `.user.js` installations, show matching scripts in the popup, and support `GM_openInTab`.
- **`cookies`:** Required only when a userscript explicitly declares `@grant GM_cookie`.
- **`clipboardWrite`:** Required only when a userscript explicitly declares `@grant GM_setClipboard`.
- **`downloads`:** Required only when a userscript explicitly declares `@grant GM_download`.
- **`notifications`:** Required only when a userscript explicitly declares `@grant GM_notification` or when update notifications are enabled.
- **`scripting`:** Required for `GM_addStyle` CSS injection/removal.
- **`declarativeNetRequestWithHostAccess`:** Required to apply custom headers requested by userscripts via `GM_xmlhttpRequest` / `GM_download`.
- **`alarms`:** Required for scheduled script update checks when enabled.
- **`contextualIdentities` / `publicSuffix` (Firefox):** Required for container tab support in `GM_openInTab` and domain suffix matching in `GM_cookie`.
- **`offscreen` (Chrome):** Required for Blob URL creation (`GM_download`) and clipboard writes (`GM_setClipboard`) from the Manifest V3 Service Worker.

## Contact
For questions or issues regarding this privacy policy, please open an issue on the [Zenmonkey repository](https://github.com/zenmonkey-ext/zenmonkey/issues).
