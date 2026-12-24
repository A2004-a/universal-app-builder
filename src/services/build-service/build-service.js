/**
 * Build Service bridging the existing browser UI state (files, metadata, build buttons)
 * into the modular Universal Build Engine without breaking any legacy workflow.
 */

import { toBytes } from '../../utils/bytes.js';

export function getLegacyFiles() {
  const src = globalThis.H2A_files;
  if (typeof src === 'function') {
    const res = src();
    return Array.isArray(res) ? res : [];
  }
  return Array.isArray(src) ? src : [];
}

export function loadFilesIntoLegacyApp(files = []) {
  if (typeof globalThis.H2A_addFiles !== 'function' || typeof File === 'undefined') {
    return false;
  }
  const fileObjs = files.map((f) => new File([f.data], f.path, { type: f.type || '' }));
  globalThis.H2A_addFiles(fileObjs);
  return true;
}

export function readLegacyUiContext() {
  const doc = globalThis.document;
  const val = (id, fallback = '') => doc?.getElementById(id)?.value?.trim() || fallback;
  const checked = (id) => Boolean(doc?.getElementById(id)?.checked);
  const rawFiles = getLegacyFiles();
  const files = rawFiles.map((f) => ({
    path: f.path || f.name || 'index.html',
    data: f.data instanceof Uint8Array ? f.data : toBytes(f.data || ''),
    size: f.data ? f.data.length : 0,
  }));
  const appName = val('appName', 'My App');
  const appId = val('pkg', 'com.example.myapp');
  const versionName = val('verName', '1.0.0');
  const versionCode = Number(val('verCode', '1')) || 1;
  const themeColor = val('statusColor', '#1c5fd0');
  const backgroundColor = val('bgColor', '#0f1412');
  const orientation = val('orient', '-1');
  // Real DOM ID in index.html is #entry (not #entrySelect)
  const selectedEntry = val('entry', '') || val('entrySelect', '');
  const entry = selectedEntry
    || files.find((f) => /^index\.html?$/i.test(f.path))?.path
    || files.find((f) => /\.html?$/i.test(f.path))?.path
    || 'index.html';

  return {
    project: {
      id: 'active-legacy-project',
      name: appName,
      appId,
      versionName,
      versionCode,
      entry,
      projectType: files.length === 1 ? 'single-file-html' : files.length > 1 ? 'multi-file-web' : 'unknown',
      files,
    },
    config: {
      appName,
      appId,
      versionName,
      versionCode,
      themeColor,
      backgroundColor,
      orientation,
      fullscreen: checked('fullscreen'),
      internet: checked('internet'),
      cleartext: checked('cleartext'),
    },
  };
}
