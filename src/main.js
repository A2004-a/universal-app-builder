/**
 * Browser ES module entrypoint for the modular Universal Cross-Platform App Builder.
 */

import { createUniversalApp } from './app.js';
import { mountUniversalPanel } from './components/universal-panel/universal-panel.js';
import { bindKeyboardShortcuts } from './hooks/lifecycle.js';
import { applyUiPlatform, getSavedUiPlatform } from './core/platform-ui.js';
import { mountNativeAppShell } from './core/app-shell.js';
import { mountBuildLauncher } from './components/build-launcher/build-launcher.js';

function boot() {
  const savedMode = getSavedUiPlatform();
  const uiState = applyUiPlatform(savedMode);

  const app = createUniversalApp();
  app.uiPlatform = uiState;
  globalThis.UniversalAppBuilder = app;

  const mountNode = document.getElementById('universalBuilderRoot');
  const panel = mountUniversalPanel(app, mountNode);
  app.panel = panel;
  const shell = mountNativeAppShell({ app });
  app.shell = shell;
  app.launcher = mountBuildLauncher(app);
  const look = document.querySelector('.uab-plat-bar');
  const firstBox = document.querySelector('#setCard .setBox');
  if (look && firstBox) firstBox.after(look); // how the builder looks is a setting, not a build tool
  if (globalThis.nativeHost) document.querySelector('body > header')?.setAttribute('data-window-drag', '');

  bindKeyboardShortcuts([
    { alt: true, key: 'u', run: () => { shell?.setView('studio', { focusTop: true }); panel?.focus(); } },
    { alt: true, key: 'a', run: () => { shell?.setView('studio', { focusTop: true }); panel?.runProjectAnalysis(); } },
  ]);

  app.events.emit('app:ready', { version: app.version, uiPlatform: uiState.resolved, view: shell?.getView() });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
