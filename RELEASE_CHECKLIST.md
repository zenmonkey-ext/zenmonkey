# Zenmonkey — Checklist Pré-Lançamento (v1.0)

Levantamento dos pontos identificados antes da primeira publicação no **Firefox Add-ons (AMO)** e **Chrome Web Store (CWS)**.

---

## 1. Obrigatórios antes de publicar (Bloqueadores)

### Manifesto (`src/manifest.json`)
- [x] **Ícones da extensão**: adicionar `icons` (16, 48, 128) no `src/manifest.json` e os respectivos arquivos em `src/icons/`.
- [x] **Metadados definitivos**: atualizar `"version"` (atualmente `"0.0.1"`), `"description"` (atualmente `"zenmonkey"`) e alinhar `"default_title"` (atualmente `"Abrir extensão"` em português, enquanto o restante da UI está em inglês).
- [x] **Permissões conflitantes**:
  - Remover a duplicação de `"userScripts"` entre `"permissions"` e `"optional_permissions"`.
  - Remover `"<all_urls>"` de `"permissions"` (manter apenas em `"host_permissions"`, pois `"<all_urls>"` em `"permissions"` é inválido no Chrome MV3).
- [x] **Separação por navegador no build (Firefox vs Chrome)**:
  - Tratar permissões específicas (`"contextualIdentities"` e `"publicSuffix"` no Firefox; `"offscreen"` no Chrome) e `"background.scripts"` vs `"background.service_worker"`.
- [x] **Requisitos do Firefox Gecko**: adicionar `strict_min_version` (ex.: `"136.0"`+ para `browser.userScripts`) e `data_collection_permissions` em `browser_specific_settings.gecko`.

### Compatibilidade Chrome MV3
- [x] **Polyfill de `browser.*`**: adicionar polyfill (`webextension-polyfill` ou `globalThis.browser ??= chrome`) nos entrypoints da extensão, incluindo o mundo `USER_SCRIPT` em `src/js/relay.js`, evitando `ReferenceError: browser is not defined` no Chrome.
- [x] **`GM_setClipboard` no Service Worker**: substituir o uso direto de `navigator.clipboard` em `src/js/message-handler.js` (que não existe em `ServiceWorkerGlobalScope` no Chrome MV3) por documento `offscreen` ou delegação para a página.

### Entrega de eventos background → script
- [x] **Canal único via `portsService` / `relay.js`**: `src/js/services/values-service.js` (`valuesChange`), `src/js/services/tabs-service.js` (`tabClosed`) e `src/js/services/notifications-service.js` (`notificationClicked`, `notificationDone`) enviam mensagens via `browser.tabs.sendMessage(...)`, mas `src/js/relay.js` no mundo `USER_SCRIPT` só escuta `port.onMessage` (`portsService`). Unificar o envio pela porta conectada para que callbacks remotos (`GM_addValueChangeListener`, `GM_openInTab` `onclose`, `GM_notification` `onclick`/`ondone`) funcionem.

### Empacotamento e Políticas de Loja
- [x] **Política de privacidade e licença**: criar `PRIVACY.md` (exigido ao solicitar `<all_urls>`, `cookies`, `tabs`, `webNavigation` e `clipboardWrite`) e `LICENSE` (GPL-3.0 declarada no `package.json`).
- [x] **Excluir testes do `dist/`**: ajustar `scripts/build-gm-runtime.mjs` para não copiar arquivos `*.test.js` para `dist/`.
- [x] **Corrigir `package.json`**: atualizar URLs de `repository`, `homepage` e `bugs` (atualmente apontam para `auto-continue-shortlinks`) e remover `isolated-vm` não utilizado de `dependencies`.

---

## 2. Altamente recomendados antes da v1

- [x] **Suporte a `@require`**: `src/js/metadata/parser.js` já faz o parse e `src/js/gm-info.js` já expõe `GM_info.script.require`, mas `src/js/userscript-runner.js` ainda não baixa, faz cache nem injeta bibliotecas `@require`.
- [x] **Namespace `GM.*` (Promise API), `unsafeWindow` e `GM_log`**: complementar as 22 APIs `GM_*` atuais (`src/js/gm-runtime/index.js`) para maior compatibilidade com userscripts modernos.
- [x] **Backup e importação no Dashboard**: adicionar **Importar / Exportar** (scripts e configurações) e instalação por URL ou arquivo `.user.js` local em `src/dashboard.html` / `src/dashboard.js`.
- [x] **UX de atualização de scripts**: adicionar ação por script para checar atualização, aviso/notificação de update em `src/js/script-updater.js` e corrigir `GM_info.scriptWillUpdate` / `options.check_for_updates` em `src/js/gm-info.js` (atualmente fixos em `false`).
- [x] **Limpeza de logs de debug**: remover `console.log` de depuração em `src/js/gm-runtime/index.js`, `src/js/message-handler.js` e `src/js/relay.js`.

---

## 3. Pós-lançamento (Futuro)

- [ ] **Aplicar restrição de `@connect`**: validar domínios declarados em `@connect` dentro de `src/js/services/xhr-service.js` e `src/js/services/downloads-service.js` (atualmente apenas exibido no instalador).
- [x] **Suporte a `@unwrap` e `@top-level-await`**: respeitar essas diretivas no wrapper gerado por `src/js/userscript-runner.js`.
- [ ] **Ações em lote e grants extras**: seleção múltipla na Library do Dashboard (ativar/desativar/excluir) e suporte a `window.close`, `window.focus` e `window.onurlchange` *(grants `window.close`, `window.focus` e `window.onurlchange` implementados; falta apenas seleção múltipla na Library)*.
- [x] **Script de empacotamento**: adicionar comando no `package.json` para gerar `.zip` limpos separados para CWS e AMO (sem `*.test.js`).
