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
  if (typeof globalThis.H2A_addFiles !== 'function') {
    return false;
  }
  const descriptors = files.map((f) => {
    const bytes = f.data instanceof Uint8Array
      ? f.data
      : f.data instanceof ArrayBuffer
        ? new Uint8Array(f.data)
        : toBytes(f.data || '');
    return {
      path: String(f.path || f.name || 'index.html').replace(/\\/g, '/'),
      size: bytes.length,
      get: async () => bytes,
    };
  });
  const added = globalThis.H2A_addFiles(descriptors);
  return added === undefined ? descriptors.length > 0 : added > 0;
}

export function readLegacyUiContext() {
  const doc = globalThis.document;
  const val = (id, fallback = '') => doc?.getElementById(id)?.value?.trim() || fallback;
  const checked = (id) => Boolean(doc?.getElementById(id)?.checked);
  const rawFiles = getLegacyFiles();
  const files = rawFiles.map((f) => ({
    path: f.path || f.name || 'index.html',
    data: f.data instanceof Uint8Array ? f.data : toBytes(f.data || ''),
    size: typeof f.size === 'number' ? f.size : f.data ? f.data.length : 0,
  }));
  return buildContext(doc, val, checked, files);
}

/**
 * Async variant that resolves lazy legacy file descriptors (`{ path, size, get() }`)
 * so Project Analyzer, SBOM export, and Studio builds always receive REAL file bytes.
 */
export async function readLegacyUiContextAsync() {
  const doc = globalThis.document;
  const val = (id, fallback = '') => doc?.getElementById(id)?.value?.trim() || fallback;
  const checked = (id) => Boolean(doc?.getElementById(id)?.checked);
  const rawFiles = getLegacyFiles();
  const files = await Promise.all(
    rawFiles.map(async (f) => {
      let bytes;
      if (f.data instanceof Uint8Array) bytes = f.data;
      else if (typeof f.get === 'function') {
        const loaded = await f.get();
        bytes = loaded instanceof Uint8Array ? loaded : loaded instanceof ArrayBuffer ? new Uint8Array(loaded) : toBytes(loaded || '');
      } else {
        bytes = toBytes(f.data || '');
      }
      return {
        path: f.path || f.name || 'index.html',
        data: bytes,
        size: bytes.length,
      };
    })
  );
  return buildContext(doc, val, checked, files);
}

function buildContext(doc, val, checked, files) {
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
