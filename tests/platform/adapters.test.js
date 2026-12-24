import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { createUniversalApp } from '../../src/app.js';
import { listZipEntries } from '../../src/utils/zip-utils.js';
import { detectEnvironment } from '../../scripts/environment-check.js';
import { toBytes } from '../../src/utils/bytes.js';

test('All 6 platform adapters are registered and export valid metadata', () => {
  const app = createUniversalApp({ storage: null });
  const ids = app.buildEngine.listAdapters().map((a) => a.id).sort();
  assert.deepEqual(ids, ['android', 'ios', 'linux', 'macos', 'web', 'windows']);
});

test('Web/PWA adapter builds and verifies real ZIP with index.html, manifest.webmanifest, and sw.js', async () => {
  const app = createUniversalApp({ storage: null });
  const project = app.projects.createProject(
    { name: 'My PWA', appId: 'com.acme.pwa', versionName: '2.1.0', versionCode: 3 },
    [
      { path: 'index.html', data: toBytes('<!doctype html><html><head><title>PWA</title></head><body>Hello PWA</body></html>') },
      { path: 'style.css', data: toBytes('/* comment */ body { color: #111; }') },
    ]
  );

  const { results } = await app.buildEngine.buildTargets({ platforms: ['web'], project, config: app.config.getAll() });
  assert.equal(results[0].status, 'success');
  const art = results[0].artifacts[0];
  assert.equal(art.verified, true);
  assert.ok(art.name.endsWith('.zip'));
  const names = listZipEntries(art.data).map((e) => e.name);
  assert.ok(names.includes('index.html'));
  assert.ok(names.includes('style.css'));
  assert.ok(names.includes('manifest.webmanifest'));
  assert.ok(names.includes('sw.js'));
});

test('Native config generators succeed for Android, Windows, macOS, Linux, and iOS without secrets', async () => {
  const app = createUniversalApp({ storage: null });
  const project = app.projects.createProject(
    { name: 'CrossApp', appId: 'com.acme.cross', versionName: '1.0.0', versionCode: 1 },
    [{ path: 'index.html', data: toBytes('<html><body>Cross</body></html>') }]
  );

  for (const pid of ['android', 'windows', 'macos', 'linux', 'ios']) {
    const job = app.buildEngine.enqueue({ platformId: pid, project, config: app.config.getAll(), mode: 'config' });
    assert.ok(job.id);
  }
  const results = await app.buildEngine.runQueue();
  for (const r of results) {
    assert.equal(r.status, 'success', `Config generation failed for ${r.platformId}: ${r.error}`);
    const jsonText = new TextDecoder().decode(r.artifacts[0].data);
    JSON.parse(jsonText); // must be valid JSON
  }
});

test('iOS & macOS adapters honestly report macOS/Xcode requirement on non-macOS hosts', async () => {
  const app = createUniversalApp({ storage: null });
  const envReport = detectEnvironment();
  assert.equal(envReport.tools.node.available, true);
  if (os.platform() !== 'darwin') {
    const iosStatus = await app.buildEngine.getAdapter('ios').checkEnvironment({ platform: os.platform() });
    assert.equal(iosStatus.mode, 'config-only');
    assert.ok(iosStatus.missing.some((m) => /macOS|Xcode/i.test(m)));
    assert.equal(envReport.tools.xcodebuild.available, false);
  }
});
