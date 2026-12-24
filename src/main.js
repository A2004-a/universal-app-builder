/**
 * Browser ES module entrypoint for the modular Universal Cross-Platform App Builder.
 */

import { createUniversalApp } from './app.js';
import { mountUniversalPanel } from './components/universal-panel/universal-panel.js';
import { bindKeyboardShortcuts } from './hooks/lifecycle.js';
import { applyUiPlatform, getSavedUiPlatform } from './core/platform-ui.js';

function boot() {
  const savedMode = getSavedUiPlatform();
  const uiState = applyUiPlatform(savedMode);

  const app = createUniversalApp();
  app.uiPlatform = uiState;
  globalThis.UniversalAppBuilder = app;

  const mountNode = document.getElementById('universalBuilderRoot');
  const panel = mountUniversalPanel(app, mountNode);

  bindKeyboardShortcuts([
    { alt: true, key: 'u', run: () => panel?.focus() },
    { alt: true, key: 'a', run: () => panel?.runProjectAnalysis() },
  ]);

  app.events.emit('app:ready', { version: app.version, uiPlatform: uiState.resolved });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
