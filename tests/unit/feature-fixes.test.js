import test from 'node:test';
import assert from 'node:assert/strict';
import { getLegacyFiles, readLegacyUiContext, readLegacyUiContextAsync } from '../../src/services/build-service/build-service.js';
import {
  mapManifestOrientation,
  resolveEntryPath,
  buildServiceWorker,
  injectPwaTags,
  exportWebPwa,
} from '../../src/platforms/web/web-exporter.js';
import { toBytes } from '../../src/utils/bytes.js';

test('getLegacyFiles invokes H2A_files when it is a function and readLegacyUiContext reads #entry', () => {
  const prevFiles = globalThis.H2A_files;
  const prevDoc = globalThis.document;
  try {
    globalThis.H2A_files = () => [{ path: 'app.html', data: toBytes('<html>hi</html>') }];
    const byId = {
      appName: { value: 'Demo App' },
      pkg: { value: 'com.acme.demo' },
      verName: { value: '2.0.0' },
      verCode: { value: '5' },
      entry: { value: 'app.html' },
      orient: { value: '-1' },
    };
    globalThis.document = { getElementById: (id) => byId[id] || null };

    assert.equal(getLegacyFiles().length, 1);
    const ctx = readLegacyUiContext();
    assert.equal(ctx.project.files.length, 1);
    assert.equal(ctx.project.entry, 'app.html');
    assert.equal(ctx.project.name, 'Demo App');
    assert.equal(ctx.config.orientation, '-1');
  } finally {
    globalThis.H2A_files = prevFiles;
    globalThis.document = prevDoc;
  }
});

test('mapManifestOrientation accurately maps Android ActivityInfo codes', () => {
  assert.equal(mapManifestOrientation('-1'), 'any');
  assert.equal(mapManifestOrientation('auto'), 'any');
  assert.equal(mapManifestOrientation('0'), 'landscape');
  assert.equal(mapManifestOrientation('6'), 'landscape');
  assert.equal(mapManifestOrientation('1'), 'portrait');
  assert.equal(mapManifestOrientation('7'), 'portrait');
});

test('resolveEntryPath falls back safely and sw.js caches explicit ENTRY_URL for offline navigation', () => {
  const files = [{ path: 'style.css' }, { path: 'home.html' }];
  assert.equal(resolveEntryPath(files, 'missing.html'), 'home.html');
  const sw = buildServiceWorker(['style.css', 'home.html'], '1.0.0', 'home.html');
  assert.ok(sw.includes('const ENTRY_URL = "./home.html"'));
  assert.ok(sw.includes("event.request.mode === 'navigate'"));
});

test('injectPwaTags sanitizes invalid themeColor strings against attribute injection', () => {
  const out = injectPwaTags('<html><head></head><body></body></html>', 'manifest.webmanifest', 'red"><script>alert(1)</script>');
  assert.equal(out.includes('alert(1)'), false);
  assert.ok(out.includes('content="#1c5fd0"'));
});

test('exportWebPwa preserves CSS content strings containing /* and uses real resolved entry', async () => {
  const res = await exportWebPwa(
    {
      name: 'SafePWA',
      versionName: '1.0.0',
      entry: 'does-not-exist.html',
      files: [
        { path: 'style.css', data: toBytes('/* remove me */ a::before { content: "/* keep me */"; }') },
        { path: 'main.html', data: toBytes('<html><head></head><body>hi</body></html>') },
      ],
    },
    { orientation: '-1', themeColor: '#1c5fd0' },
    { minify: true }
  );
  assert.equal(res.entryPath, 'main.html');
  assert.equal(res.manifest.orientation, 'any');
  assert.equal(res.manifest.start_url, './main.html');
  const cssEntry = res.entries.find((e) => e.path === 'style.css');
  const cssText = new TextDecoder().decode(cssEntry.data);
  assert.ok(cssText.includes('/* keep me */'));
  assert.equal(cssText.includes('/* remove me */'), false);
  assert.equal(res.verify().valid, true);
});

test('readLegacyUiContextAsync resolves lazy H2A_files get() descriptors to real bytes', async () => {
  const prevFiles = globalThis.H2A_files;
  try {
    const html = new TextEncoder().encode('<!doctype html><meta name="viewport" content="width=device-width"><h1>Hi</h1>');
    globalThis.H2A_files = () => [{ path: 'index.html', size: html.length, get: async () => html }];
    const ctx = await readLegacyUiContextAsync();
    assert.equal(ctx.project.files.length, 1);
    assert.equal(ctx.project.files[0].size, html.length);
    assert.ok(new TextDecoder().decode(ctx.project.files[0].data).includes('viewport'));
  } finally {
    if (prevFiles === undefined) delete globalThis.H2A_files;
    else globalThis.H2A_files = prevFiles;
  }
});
