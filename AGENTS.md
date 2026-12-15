# Zenmonkey — Agent Guide

Zenmonkey is a Manifest V3 browser extension (Firefox & Chromium) that runs userscripts via `browser.userScripts` with a `GM_*` runtime split across page (`MAIN` / `USER_SCRIPT`), relay, and background worker worlds.

See [CONTEXT.md](CONTEXT.md) for domain terminology (`User Script`, `Script Token`, `GM Runtime`, `Relay Bridge`, `Message Dispatch`, `Bridge Envelope`).

## Commands

- **Build extension (`dist/`)**: `bun run build` (runs `bun scripts/build-gm-runtime.mjs` to bundle `gm-runtime.source.js`, `codemirror.bundle.js`, and copy `src/` into `dist/`)
- **Watch mode**: `bun run watch:gm-runtime` or `bun run dev`
- **Lint**: `bunx eslint src/`
- **Tests**: `bun test` (runs unit tests under `src/` and `dist/` with Bun's test runner)

Always run `bunx eslint src/`, `bun run build`, and `bun test` after modifying JavaScript files. Always load the built `dist/` directory in the browser (never `src/` directly, because `dist/js/generated/*` bundles are generated at build time).

## Architecture Overview

- **`src/manifest.json`**: MV3 manifest. Declares `permissions` (`alarms`, `storage`, `unlimitedStorage`, `tabs`, `cookies`, `contextualIdentities`, `notifications`, `clipboardWrite`, `declarativeNetRequestWithHostAccess`, `downloads`, `offscreen`, `publicSuffix`, `scripting`, `userScripts`, `webNavigation`), `optional_permissions: ["userScripts"]`, and module background worker (`js/worker.js`).
- **Background worker**:
  - `src/js/worker.js`: Initializes script store, reconciles `browser.userScripts` registrations, syncs auto-update alarms, and observes settings/permission changes.
  - `src/js/events.js`: Registers extension event listeners (`onUserScriptMessage`, `onMessage`, `onUserScriptConnect`, `tabs.onRemoved`, `tabs.onUpdated`, `downloads.onChanged`, `storage.onChanged`, `notifications`, `webNavigation`, `alarms.onAlarm`).
  - `src/js/userscript-runner.js`: Registers the relay script and each enabled, valid userscript (`resolveEffectiveMetadata`, native vs regex/glob/@include/@exclude/.tld matching, `GM_*` wrapper injection).
  - `src/js/message-handler.js` & `src/js/services/*`: Background services for values (`values-service.js`), tabs (`tabs-service.js`), XHR (`xhr-service.js`), downloads (`downloads-service.js`), cookies (`cookies-service.js`), notifications (`notifications-service.js`), menu commands (`menu-service.js`), ports (`ports-service.js`), and resources (`resources-service.js`).
  - `src/js/script-updater.js`: Semver comparison (`compareVersions`), `@updateURL`/`@downloadURL` update checks (`checkScriptUpdates`), and daily alarm scheduling (`syncUpdateAlarm`).
- **Page / Relay Runtime**:
  - `src/js/relay.js`: Runs in `USER_SCRIPT` world and bridges CustomEvents to background runtime messages/ports.
  - `src/js/gm-runtime/*`: Bundled into `dist/js/generated/gm-runtime.source.js` and injected into script wrappers (`GM_info`, `GM_cookie`, `GM_download`, `GM_xmlhttpRequest`, `GM_getValue`/`GM_setValue`, `GM_addStyle`, `GM_addElement`, `GM_openInTab`, `GM_notification`, `GM_registerMenuCommand`, `GM_getResourceText`/`URL`).
  - `src/js/gm-info.js`: Collects environment info (`version`, `downloadMode`, `platform`) and builds `GM_info`.
- **State & Storage**:
  - `src/js/states/scripts.js`: Script CRUD, options/overrides, token lookup, and soft-delete Trash with 7-day automatic purge (`TRASH_RETENTION_MS`).
  - `src/js/states/settings.js`: Global enabled flag (`zenmonkey:globalEnabled`) and UI/runtime settings (`zenmonkey:uiSettings`: `theme`, `palette`, `codemirror`, `customCss`, `defaultTemplate`, `allowHttpOnlyCookies`, `downloadMode`, `updateCheckInterval`, `updateOnlyEnabled`).
  - `src/js/script-template.js`: `DEFAULT_SCRIPT_TEMPLATE` and placeholder rendering (`{{name}}`, `{{url}}`, `{{date}}`, `{{date:format}}`).
  - `src/js/user-scripts-permission.js`: Checks, requests, and observes `userScripts` permission.
- **UI Pages**:
  - **Dashboard** (`src/dashboard.html`, `src/dashboard.css`, `src/dashboard.js`): Library (`#`), Trash (`#trash`), Script Editor/Settings/Values (`#script/<id>` or `#new`), Global Settings (`#settings`).
  - **Popup** (`src/popup.html`, `src/popup.css`, `src/popup.js`): Matched page/frame scripts, menu commands, global pause switch, `userScripts` permission bar, and new-script shortcut passing active tab `url` and domain `name`.
  - **Installer** (`src/install.html`, `src/install.css`, `src/install.js`) & `src/js/install-interceptor.js`: Intercepts `.user.js` navigations and renders a resizable split-pane code preview + metadata summary.
  - **Theming**: `src/js/ui-boot.js` (sync early theme/palette boot without transition flash) and `src/js/ui-preferences.js` (live theme, 5 color palettes: `moss`, `terracotta`, `amber`, `slate`, `teal`, and custom CSS injection for `dashboard` and `popup`).
- **CodeMirror 6 Editor (`src/js/editor/*`)**:
  - `src/js/editor/codemirror.js`: Exports `createCodeEditor`, `createJsonEditor`, `createCssEditor`, plus theme styling (`.cm-*` search/dialog/lint/bracket/fold classes).
  - `src/js/editor/metablock-highlight.js`, `metablock-autocomplete.js`, `gm-autocomplete.js`: Metadata block highlighting, linting, and autocompletion.

## Coding Conventions & Gotchas

- **No redundant `globalThis` or optional chaining (`?.`)**: Do not use `globalThis` or `?.` on required WebExtension/DOM APIs (`browser.storage.local`, `browser.runtime.getManifest()`, `browser.downloads`, `browser.alarms`, `localStorage`, `navigator`, etc.). Missing required APIs should fail loudly in the console rather than silently returning `undefined`.
- **WebIDL `this` binding on `browser.permissions.request`**: Always invoke `browser.permissions.request(...)` directly as a method on `browser.permissions` synchronously inside the user click handler; detaching the method loses `this` context and breaks Firefox user-gesture checks.
- **CodeMirror read-only selection & search**: Use `EditorState.readOnly.of(true)` without `EditorView.editable.of(false)` so read-only editors (like the installer preview) retain focus and `Ctrl+F` search.
- **ESLint rules (`eslint.config.mjs`)**: Uses `@eslint/js`, `eslint-plugin-sonarjs`, `eslint-plugin-unicorn`, and `@stylistic/eslint-plugin` (double quotes, semicolons, trailing commas on multiline, 4-space indentation in `src/`). Watch out for `unicorn/no-await-expression-member`, `unicorn/prefer-string-replace-all`, `unicorn/prefer-number-coercion`, `unicorn/no-array-sort` (use `toSorted()`), `sonarjs/no-nested-conditional`, and `sonarjs/cognitive-complexity` (<= 15).
- **UI styling**: Keep the interface clean and flat—avoid heavy borders or unnecessary nested cards; follow existing CSS custom properties in `src/dashboard.css` and `src/popup.css`.
