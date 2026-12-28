import test from 'node:test';
import assert from 'node:assert/strict';
import { getLegacyFiles, loadFilesIntoLegacyApp, readLegacyUiContext, readLegacyUiContextAsync } from '../../src/services/build-service/build-service.js';
import {
  mapManifestOrientation,
  resolveEntryPath,
  buildServiceWorker,
  contentStamp,
  relativePaths,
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
  assert.ok(sw.includes("request.mode === 'navigate'"));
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

test('androidBridgeSave streams 815 KB APK in <= 180 KB base64 chunks with unique names', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const src = fs.readFileSync('src/features/legacy-app/app-controller.js', 'utf8');
  const start = src.indexOf('function androidSafeFilename(');
  const end = src.indexOf('function saveBytes(');
  assert.ok(start > 0 && end > start);
  const snippet = src.slice(start, end);

  const calls = [];
  const kv = new Map();
  const sandbox = {
    Uint8Array, Blob, Math, Date, JSON, Promise, setTimeout,
    store: { get: (k) => kv.get(k) || null, set: (k, v) => kv.set(k, v) },
    b64: { enc: (u) => Buffer.from(u).toString('base64') },
    fmt: (n) => `${n} B`,
    log: () => {},
    globalThis: {
      AndroidApp: {
        begin: (id, name, mime) => calls.push({ op: 'begin', id, name, mime }),
        chunk: (id, data) => calls.push({ op: 'chunk', id, data }),
        end: (id) => calls.push({ op: 'end', id }),
        fail: (id) => calls.push({ op: 'fail', id }),
      },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(snippet, sandbox);

  const payload = new Uint8Array(815000);
  for (let i = 0; i < payload.length; i++) payload[i] = i & 255;

  assert.equal(sandbox.androidBridgeSave(payload, 'HTML-to-APK-v0.0.1.apk', 'application/vnd.android.package-archive'), true);
  assert.equal(sandbox.androidBridgeSave(payload.subarray(0, 1024), 'HTML-to-APK-v0.0.1.apk', 'application/vnd.android.package-archive'), true);
  await new Promise((r) => setTimeout(r, 120));

  const begins = calls.filter((c) => c.op === 'begin');
  assert.equal(begins.length, 2);
  assert.equal(begins[0].name, 'HTML-to-APK-v0.0.1.apk');
  assert.equal(begins[1].name, 'HTML-to-APK-v0.0.1-2.apk');
  assert.equal(begins[0].mime, 'application/vnd.android.package-archive');

  const firstChunks = calls.filter((c) => c.op === 'chunk' && c.id === begins[0].id);
  assert.ok(firstChunks.length >= 6);
  for (const ch of firstChunks) assert.ok(ch.data.length <= 180000, `Chunk too large: ${ch.data.length}`);
  const rebuilt = Buffer.concat(firstChunks.map((c) => Buffer.from(c.data, 'base64')));
  assert.equal(rebuilt.length, payload.length);
  assert.ok(Buffer.from(payload).equals(rebuilt));
  assert.equal(calls.filter((c) => c.op === 'end').length, 2);
  assert.equal(calls.filter((c) => c.op === 'fail').length, 0);
});

test('loadFilesIntoLegacyApp passes {path, size, get()} descriptors preserving nested folders', async () => {
  const prevAdd = globalThis.H2A_addFiles;
  let captured = null;
  try {
    globalThis.H2A_addFiles = (list) => { captured = list; return list.length; };
    const ok = loadFilesIntoLegacyApp([
      { path: 'index.html', data: toBytes('<h1>hi</h1>') },
      { path: 'css/app.css', data: toBytes('body{}') },
      { path: 'js/app.js', data: toBytes('console.log(1)') },
    ]);
    assert.equal(ok, true);
    assert.equal(captured.length, 3);
    assert.deepEqual(captured.map((f) => f.path), ['index.html', 'css/app.css', 'js/app.js']);
    assert.equal(typeof captured[1].get, 'function');
    assert.equal(new TextDecoder().decode(await captured[1].get()), 'body{}');
    assert.equal(captured[1].size, 6);
  } finally {
    if (prevAdd === undefined) delete globalThis.H2A_addFiles;
    else globalThis.H2A_addFiles = prevAdd;
  }
});

const page = (path, text) => ({ path, data: new TextEncoder().encode(text) });
test('the offline copy is renewed when any file changes, and holds every file', async () => {
  const sw = async (js) => new TextDecoder().decode((await exportWebPwa({ name: 'T', appId: 'a.b.c', versionName: '1.0.0', entry: 'index.html', files: [page('index.html', '<title>T</title>'), page('news.js', js), page('a#b.js', '1')] }, {}, { minify: false })).entries.find((e) => e.path === 'sw.js').data);
  const [one, two, same] = await Promise.all([sw('1'), sw('2'), sw('1')]); const name = (t) => /CACHE_NAME = PREFIX \+ (".*?")/.exec(t)[1];
  assert.notEqual(name(one), name(two)); assert.equal(name(one), name(same)); assert.ok(one.includes('"./news.js"')); assert.ok(one.includes('"./a%23b.js"'));
  assert.notEqual(contentStamp([page('a', 'b')]), contentStamp([page('b', 'a')])); assert.doesNotThrow(() => new Function(one));
});

test('paths that start with "/" work in a subfolder, or the root is asked for', () => {
  const run = (...files) => { const r = relativePaths(files.map(([p, t]) => page(p, t))); return [r.needsRoot, new TextDecoder().decode(r.files[0].data)]; };
  assert.deepEqual(run(['sub/a.html', '<!-- <a href="/x.css"> --><a title="a > b" href="/x.css"><a href="//cdn/x.css"><a href="/none"><img srcset="/x.css 1x, /x.css 2x"><style>p{background:url(/x.css)}</style>'], ['x.css', '']),
    [false, '<!-- <a href="/x.css"> --><a title="a > b" href="../x.css"><a href="//cdn/x.css"><a href="/none"><img srcset="../x.css 1x, ../x.css 2x"><style>p{background:url(../x.css)}</style>']);
  assert.deepEqual(run(['a/index.html', '<base href="/"><a href="/x.css">'], ['x.css', '']), [false, '<base href="../"><a href="./x.css">']);
  assert.deepEqual(run(['index.html', '<script src="/x.js"></script>'], ['x.js', 'history.pushState({}, "", "/a")']), [true, '<script src="/x.js"></script>']);
  assert.equal(run(['index.html', '<script src="/x.js"></script>'], ['x.js', 'fetch("/d.json")'], ['d.json', ''])[0], true);
  assert.equal(run(['index.html', '<p>'], ['x.js', 'jsx("img",{src:"/logo.svg"})'], ['logo.svg', ''])[0], true);
  assert.equal(run(['index.html', '<p>'], ['x.js', 'const sample = "/d.json"'], ['d.json', ''])[0], false);
});
