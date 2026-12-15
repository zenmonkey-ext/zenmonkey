<p align="center">
  <img src="src/icons/icon-128.png" alt="Zenmonkey icon" width="88" height="88">
</p>

<h1 align="center">Zenmonkey</h1>

<p align="center">
  A clean, local-first <strong>Manifest V3</strong> userscript manager for <strong>Firefox</strong> and <strong>Chrome</strong>.
</p>

<p align="center">
  <a href="https://zenmonkey-ext.github.io/">Documentation (GitHub Pages)</a> ·
  <a href="https://zenmonkey-ext.github.io/docs.html">API &amp; Metadata Reference</a> ·
  <a href="./PRIVACY.md">Privacy Policy</a> ·
  <a href="./LICENSE">GPL-3.0 License</a>
</p>

---

## Features

- **Manifest V3 `browser.userScripts` runtime**: Isolated `MAIN` and `USER_SCRIPT` worlds with message/port relay.
- **27+ Userscript APIs**: `GM_*` and `GM.*` Promise APIs, `unsafeWindow`, `GM_log`, `GM_cookie` (with optional `httpOnly`), `GM_xmlhttpRequest`, `GM_download`, `GM_notification`, `GM_openInTab`, `GM_registerMenuCommand`, `GM_setClipboard`, `@require`, `@resource`, plus `window.close`, `window.focus`, and `window.onurlchange`.
- **CodeMirror 6 Editor**: Metadata block highlighting, linting, `GM_*` autocompletion, JSON settings editor, and custom CSS support for Dashboard & Popup.
- **Safety & Control**:
  - **Global URL Blacklist** using match patterns (`Settings → Blacklist`).
  - **Per-API GM Permissions** to disable individual `GM_*` / `GM.*` / `window.*` APIs globally.
  - **7-day Trash** soft delete, **Backup & Restore** (JSON), and optional **Logs** viewer.
- **`.user.js` Installer**: Automatic interception of `.user.js` navigations with a resizable split-pane preview, metadata/grants summary, and one-click install.

## Quick Start

### Prerequisites

- [Bun](https://bun.sh/) (v1.2+)

### Install & Build

```bash
bun install

# Build for Firefox (outputs to dist/)
bun run build:firefox

# Build for Chrome (outputs to dist/)
bun run build:chrome
```

> Always load the generated `dist/` directory in your browser (never `src/` directly, as `dist/js/generated/*` bundles are built at compile time).

### Load in Browser

- **Firefox**: Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on...** → select `dist/manifest.json`.
- **Chrome / Chromium**: Open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select the `dist/` folder (and enable **Allow User Scripts** in extension details if prompted).

### Package Release Zips

```bash
# Generates release/zenmonkey-<version>-firefox.zip and release/zenmonkey-<version>-chrome.zip
bun run package
```

### Lint & Test

```bash
bunx eslint src/
bun test
```

## Documentation

Full documentation for metadata directives, match patterns, global blacklist, `GM_*` / `GM.*` APIs, and template placeholders is available at [`https://zenmonkey-ext.github.io/`](https://zenmonkey-ext.github.io/) ([docs repository](https://github.com/zenmonkey-ext/zenmonkey-ext.github.io)).

## License

Licensed under the [GNU General Public License v3.0](./LICENSE).
