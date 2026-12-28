/** Builds real packages with the real packagers and opens them again. The macOS-only checks use Apple's own tools. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import zlib from 'node:zlib';
import { listZipEntries } from '../../src/utils/zip-utils.js';
import { loadEngines } from '../../scripts/lib/engines.js';
import { nameFromTitle, projectIcon, projectName } from '../../scripts/lib/project-details.js';
import { blank, encodePng } from '../../scripts/lib/png.js';
import { findPages, packagesFolder, readProject } from '../../scripts/lib/project-source.js';
import { build, parseArgs, testDmg } from '../../scripts/uab.js';

const MAC = process.platform === 'darwin';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uab-packages-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const site = path.join(tmp, 'site'); const out = path.join(tmp, 'out');
fs.mkdirSync(path.join(site, 'js'), { recursive: true });
fs.writeFileSync(path.join(site, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><title>Café & Notes</title></head><body><script type="module" src="js/a.js"></script></body></html>');
fs.writeFileSync(path.join(site, 'js/a.js'), "document.body.append('ready')");
fs.writeFileSync(path.join(site, '.env'), 'SECRET=1');
fs.writeFileSync(path.join(site, 'release.keystore'), 'private');
const made = build([site, '--name', 'Café Notes', '--id', 'com.test.cafe', '--out', out, '--key', path.join(tmp, 'key.json')], () => {});
const file = async (format) => { const r = (await made).find((x) => x.format === format); return { ...r, file: path.join(out, r.name) }; };

test('one command makes a checked package for every platform', async () => {
  assert.deepEqual((await made).map((r) => r.format), ['APK', 'AAB', 'Portable EXE', 'ZIP bundle', 'MSIX', '.app (.zip)', 'DMG', 'tar.gz', 'DEB', 'PWA (.zip)', 'Xcode kit (.zip)']);
});

test('hidden files and signing keys are never packed', () => {
  assert.deepEqual(readProject(site).files.map((f) => f.path), ['index.html', 'js/a.js']);
});

const tree = (name, files) => { const dir = path.join(tmp, name); for (const [p, t] of Object.entries(files)) { const f = path.join(dir, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); } return fs.realpathSync(dir); };
const web = async (dir, ...more) => { const log = []; const r = await build([dir, '--targets', 'web', '--out', path.join(tmp, 'web-out'), ...more], (l) => log.push(l)); return { log: log.join('\n'), names: listZipEntries(r[0].data).map((e) => e.name) }; };

test('a React or Vite project is built from its finished pages, never from its source', async () => {
  const src = { 'package.json': '{"version":"2.3.4","scripts":{"build":"vite build"}}', 'index.html': '<title>Src</title><script type="module" src="/src/main.jsx"></script>', 'src/main.jsx': 'x' };
  await assert.rejects(web(tree('unbuilt', src)), /npm run build/);
  await assert.rejects(web(tree('unbuilt-ts', { 'index.html': '<script src="app.ts"></script>', 'app.ts': 'x' })), /cannot run yet/);
  const vite = tree('vite', { ...src, 'dist/index.html': '<title>Built</title><script src="/assets/a.js"></script>', 'dist/assets/a.js': '1' });
  const r = await web(vite); assert.match(r.log, /finished pages in dist\//); assert.ok(r.names.includes('assets/a.js') && !r.names.some((n) => /jsx|package\.json/.test(n)), r.names.join());
  assert.equal(packagesFolder(vite), path.join(vite, 'apps')); await assert.rejects(web(vite, '--out', path.join(vite, 'dist')), /Choose another/);
  assert.ok(findPages(tree('ng', { 'package.json': src['package.json'], 'dist/shop/browser/index.html': 'x' })).root.endsWith(path.join('ng', 'dist', 'shop', 'browser')));
});

test('a plain site with its own dist folder keeps it, and finished packages are left out', async () => {
  const dir = tree('plain', { 'index.html': '<title>P</title><link rel="stylesheet" href="lib/dist/x.css"><script src="src/main.js"></script>', 'src/main.js': '1', 'lib/dist/x.css': 'a{}', 'apps/SHA256SUMS.txt': '', 'apps/old.dmg': 'x', 'releases/Setup.exe': 'x', 'downloads/tool.exe': 'x' });
  assert.deepEqual(readProject(dir).files.map((f) => f.path), ['downloads/tool.exe', 'index.html', 'lib/dist/x.css', 'src/main.js']);
  assert.equal(packagesFolder(dir), path.join(dir, 'dist')); assert.doesNotMatch((await web(dir)).log, /Warning/);
});

test('pages in a subfolder are found, and several are never guessed between', async () => {
  assert.match((await web(tree('sub', { 'readme.md': 'x', 'site/index.html': '<title>S</title>' }))).log, /pages are in site\//);
  await assert.rejects(web(tree('two', { 'a/index.html': 'x', 'b/index.html': 'x' })), /a, b/);
});

test('missing files and wrong capital letters are reported before the app is handed out', async () => {
  const { log } = await web(tree('refs', { 'index.html': '<title>R</title><!-- <img src="old.png"> --><img src="Logo.PNG"><img alt=x src=gone.png><img src="my%20pic.svg?v=2"><a href="help/">h</a><a href="/">home</a><script>el.innerHTML = \'<img src="made-up.png">\'</script>', 'logo.png': 'x', 'my pic.svg': 'x', 'help/index.html': 'x' }));
  assert.match(log, /"Logo\.PNG", but the file is called "logo\.png"/); assert.match(log, /"gone\.png", which is not in the folder/); assert.equal(log.match(/Warning/g).length, 2, log);
});

test('a wrong target is refused with the list, before a signing key is made', async () => {
  const key = path.join(tmp, 'never.json'); await assert.rejects(build([site, '--targets', 'android,foo', '--key', key], () => {}), /Unknown target "foo".*macos:dmg/); assert.ok(!fs.existsSync(key));
});

test('the Android key is private and is reused for updates', async () => {
  await made; const key = path.join(tmp, 'key.json'); const before = fs.readFileSync(key, 'utf8');
  if (process.platform !== 'win32') assert.equal(fs.statSync(key).mode & 0o777, 0o600);
  await build([site, '--id', 'com.test.cafe', '--targets', 'android:apk', '--out', path.join(tmp, 'out2'), '--key', key], () => {});
  assert.equal(fs.readFileSync(key, 'utf8'), before);
});

test('every ZIP extra field is well formed (macOS refuses the archive otherwise)', async () => {
  for (const f of ['APK', '.app (.zip)', 'MSIX']) {
    const buf = Buffer.from((await file(f)).data); let seen = 0;
    for (let o = 0; o + 30 < buf.length && buf.readUInt32LE(o) === 0x04034b50;) {
      const n = buf.readUInt16LE(o + 26); const x = buf.readUInt16LE(o + 28); const at = o + 30 + n; let p = at;
      while (p < at + x) { assert.ok(p + 4 <= at + x, `${f}: bad extra field`); p += 4 + buf.readUInt16LE(p + 2); }
      assert.equal(p, at + x);
      if (buf.readUInt16LE(o + 8) === 0) assert.equal((at + x) % 4, 0, `${f}: stored file is not aligned`);
      seen++; o = at + x + buf.readUInt32LE(o + 18);
    }
    assert.ok(seen > 3);
  }
});

test('the disk image uses the volume type macOS can open, and the checker rejects the old one', async () => {
  const { data } = await file('DMG'); const { verifyDmg } = loadEngines();
  const at = data.length - 512 + 488 + 3; // koly ImageVariant, big-endian
  assert.equal(data[at], 2);
  const old = new Uint8Array(data); old[at] = 1;
  assert.ok((await verifyDmg(old, null)).length > 0);
});

test('the install window has every record Finder needs to show its size, icons and picture', () => {
  const { dsStoreFile, macAlias } = loadEngines();
  const text = Buffer.from(dsStoreFile('A.app', 'READ ME FIRST.txt', macAlias({ vol: 'A', when: 1, parentId: 16, fileId: 17, parent: '.background', file: 'bg.png' }))).toString('latin1');
  for (const k of ['bwspblob', 'icvltypeicnv', 'icvpblob', 'vSrnlong', 'backgroundColorBlue', 'backgroundColorGreen', 'backgroundColorRed', 'backgroundImageAlias']) assert.ok(text.includes(k), k);
});

test('the Mac program runs on Apple Silicon and Intel and is signed', async () => {
  const names = listZipEntries((await file('.app (.zip)')).data).map((e) => e.name);
  assert.ok(names.includes('Café Notes.app/Contents/_CodeSignature/CodeResources'), names.join());
  assert.equal((await loadEngines().MacNative.host()).slice(0, 8).toString(), '202,254,186,190,0,0,0,2');
});

test('macOS itself accepts the disk image, the file system and the signature, and the app starts', { skip: !MAC && 'needs macOS' }, async () => {
  const dmg = (await file('DMG')).file;
  const r = await testDmg(dmg);
  assert.equal(r.title, 'Café & Notes'); assert.equal(r.text, 'ready'.length); assert.deepEqual(r.errors, []);
  const dev = execFileSync('hdiutil', ['attach', '-nomount', '-readonly', dmg], { encoding: 'utf8' }).match(/^\/dev\/\S+/m)[0];
  try { execFileSync('fsck_hfs', ['-n', '-f', dev], { stdio: 'pipe' }); } finally { execFileSync('hdiutil', ['detach', '-quiet', dev]); }
});

test('macOS unzips the app with its signature intact', { skip: !MAC && 'needs macOS' }, async () => {
  const dir = path.join(tmp, 'unzipped'); execFileSync('ditto', ['-x', '-k', (await file('.app (.zip)')).file, dir]);
  execFileSync('codesign', ['--verify', '--deep', '--strict', path.join(dir, 'Café Notes.app')], { stdio: 'pipe' });
});

test('the .deb has the three members dpkg needs, in order', async () => {
  const b = Buffer.from((await file('DEB')).data); const parts = [];
  assert.equal(b.subarray(0, 8).toString(), '!<arch>\n');
  for (let o = 8; o + 60 <= b.length;) { const size = Number(b.subarray(o + 48, o + 58).toString()); parts.push([b.subarray(o, o + 16).toString().trim().replace(/\/$/, ''), b.subarray(o + 60, o + 60 + size)]); o += 60 + size + (size % 2); }
  assert.deepEqual(parts.map((p) => p[0]), ['debian-binary', 'control.tar.gz', 'data.tar.gz']);
  const control = zlib.gunzipSync(parts[1][1]).toString();
  assert.match(control, /Package: com\.test\.cafe\n/); assert.match(control, /\nArchitecture: all\n/);
});

const zipText = async (data) => { const e = await loadEngines().ApkCore.readZip(new Uint8Array(data)); return new Map(e.map((x) => [x.path, new TextDecoder().decode(x.data)])); };

test('the app gets its own name, not the whole page title', () => {
  const names = { 'PlotStudio — Scientific Graphing Workbench': 'PlotStudio', 'SlideBeta v0.1.1 – Studio': 'SlideBeta', 'Home | My Shop': 'My Shop', 'Q&amp;A: ask us': 'Q&A', 'Café & Notes': 'Café & Notes', 'E-Mail 2': 'E-Mail 2', 'Vite + React + TS': null, Document: null, '': null };
  for (const [t, n] of Object.entries(names)) assert.equal(nameFromTitle(t), n, t);
  const dir = tree('named', { 'index.html': '<title>Vite App</title>', 'package.json': '{"build":{"productName":"Real Name"}}' }); assert.equal(projectName(readProject(dir), '<title>Vite App</title>'), 'Real Name');
  fs.writeFileSync(path.join(dir, 'package.json'), '{}'); assert.equal(projectName(readProject(dir), '<title>Vite App</title>'), 'named');
});

test('the icon of the project is found, and a small, wide or outside one is not used', () => {
  const png = (w, h = w) => encodePng(blank(w, h, [200, 30, 30, 255])); const put = (dir, n, d) => { fs.mkdirSync(path.dirname(path.join(dir, n)), { recursive: true }); fs.writeFileSync(path.join(dir, n), d); };
  const dir = tree('icons', { 'index.html': '<link rel="icon" href="/img/brand.png"><title>I</title>' }); const icon = () => { const f = projectIcon(readProject(dir)); return f && path.relative(dir, f).split(path.sep).join('/'); };
  put(dir, 'img/brand.png', png(64)); put(dir, 'img/wide-icon.png', png(512, 300)); assert.equal(icon(), null);
  put(dir, 'desktop/icon.png', png(512)); assert.equal(icon(), 'desktop/icon.png'); put(dir, 'img/brand.png', png(256)); assert.equal(icon(), 'img/brand.png'); put(dir, 'icon.png', png(256)); assert.equal(icon(), 'icon.png');
});

test('support folders are left out only when no page reaches them', async () => {
  const dir = tree('support', { 'index.html': '<title>S</title><script src="js/a.js"></script><a href="docs/help.html">Help</a>', 'js/a.js': '// see tests/ and https://x.org/android/\nfetch("./platforms/list.json")', 'docs/help.html': 'x', 'platforms/list.json': '[]', 'tests/t.js': '1', 'android/app/x.txt': '1', 'tools/build.js': 'copy("tests/")', 'package.json': '{"scripts":{"t":"node tests/t.js"}}', 'README.md': 'x', 'robots.txt': '' });
  const list = (keep) => readProject(dir, null, keep && { keep }).files.map((f) => f.path); const web1 = ['docs/help.html', 'index.html', 'js/a.js', 'platforms/list.json', 'robots.txt', 'tools/build.js'];
  assert.deepEqual(list(), web1); assert.match(readProject(dir).note, /README\.md, android\/, package\.json, tests\//);
  assert.ok(list('tests').includes('tests/t.js') && !list('tests').includes('README.md')); assert.equal(list('all').length, 10);
  fs.writeFileSync(path.join(dir, 'uab.json'), '{"keep":["android"]}'); assert.ok(list().includes('android/app/x.txt'));
  assert.match((await web(dir)).log, /Left out/);
});

test('the iPhone kit is a finished Xcode project that asks only for what the code uses', async () => {
  const kit = await zipText((await file('Xcode kit (.zip)')).data); const plist = kit.get('Info.plist'); const pbx = kit.get('WebApp.xcodeproj/project.pbxproj');
  for (const n of ['WebApp.swift', 'PrivacyInfo.xcprivacy', 'www/index.html', 'www/js/a.js', 'Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png']) assert.ok(kit.has(n), n);
  assert.match(pbx, /PRODUCT_BUNDLE_IDENTIFIER = "com\.test\.cafe"/); assert.match(plist, /Café Notes/); assert.doesNotMatch(plist, /UsageDescription/); assert.doesNotMatch(kit.get('WebApp.swift'), /__[A-Z]+__/);
  const ids = [...pbx.matchAll(/^\t\t([0-9A-F]{24}) = /gm)].map((m) => m[1]); assert.equal(new Set(ids).size, ids.length); for (const [id] of pbx.matchAll(/\b0AB[0-9A-F]{21}\b/g)) assert.ok(ids.includes(id), `${id} is not defined`);
  const cam = tree('cam', { 'index.html': '<title>C</title><script>navigator.mediaDevices.getUserMedia({ video: true }); navigator.geolocation.getCurrentPosition(f)</script>' });
  const r = await build([cam, '--targets', 'ios,android:apk', '--id', 'com.test.my_cam', '--key', path.join(tmp, 'key.json'), '--out', path.join(tmp, 'cam-out')], () => {});
  const k2 = await zipText(r.find((x) => x.platform === 'ios').data); assert.match(k2.get('Info.plist'), /NSCameraUsageDescription/); assert.match(k2.get('Info.plist'), /NSLocationWhenInUse/); assert.doesNotMatch(k2.get('Info.plist'), /NSMicrophone/); assert.match(k2.get('WebApp.xcodeproj/project.pbxproj'), /com\.test\.my-cam/);
  const manifest = Buffer.from((await loadEngines().ApkCore.readZip(new Uint8Array(r.find((x) => x.platform === 'android').data))).find((x) => x.path === 'AndroidManifest.xml').data); const holds = (s) => manifest.includes(Buffer.from(s, 'utf16le')) || manifest.includes(Buffer.from(s));
  assert.ok(holds('android.permission.CAMERA')); assert.ok(holds('android.permission.ACCESS_FINE_LOCATION')); assert.ok(!holds('android.permission.RECORD_AUDIO'));
});

test('Linux apps are listed with the utilities and always show the newest files', async () => {
  const tar = zlib.gunzipSync((await file('tar.gz')).data).toString('latin1'); assert.match(tar, /Categories=Utility;/); assert.doesNotMatch(tar, /Development/); assert.match(tar, /'Cache-Control', 'no-cache'/);
});

test('the command line explains mistakes', async () => {
  assert.throws(() => parseArgs(['--nope']), /Unknown option/);
  await assert.rejects(build([site, '--id', 'bad id', '--out', out], () => {}), /not a valid package ID/);
  await assert.rejects(build([site, '--id', 'com.a.b', '--targets', 'amiga', '--out', out], () => {}), /Unknown target/);
  await assert.rejects(build([path.join(tmp, 'missing')], () => {}), /does not exist/);
});

/** An app that saves files in the ways real pages do. */
const EXPORTS = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="connect-src 'self'"><title>Exports</title></head><body>x<a id="s" href="files/list.csv" download>list</a><script>
window.__selftest='pending';const link=(h,n)=>{const a=document.createElement('a');a.href=h;a.download=n;a.click();return a};
addEventListener('load',()=>{for(const n of['one.txt','two.txt']){const u=URL.createObjectURL(new Blob([n]));link(u,n);URL.revokeObjectURL(u)}
link('data:text/csv;charset=utf-8,%C3%A9,3','data.csv');document.getElementById('s').click();
const no=document.createElement('a');no.href='data:,x';no.download='cancelled.txt';no.onclick=e=>e.preventDefault();document.body.append(no);no.click();
setTimeout(()=>{window.__selftest='done'},4500)});</script></body></html>`;

test('apps that save files get the saving script first in every page, other apps stay unchanged', async () => {
  const { SaveKit } = loadEngines(); const enc = (s) => new TextEncoder().encode(s); const text = (f) => new TextDecoder().decode(f.data);
  const r = SaveKit.add([{ path: 'index.html', data: enc(EXPORTS) }, { path: 'a/b/c.html', data: enc('<!doctype html><title>x</title>') }]);
  assert.deepEqual(Array.from(r, (f) => f.path), ['index.html', 'a/b/c.html', SaveKit.FILE]);
  assert.ok(text(r[0]).startsWith(`<!doctype html><html><head><script src="${SaveKit.FILE}"></script><meta charset`), 'before the security policy of the page');
  assert.equal(text(r[1]), `<!doctype html><script src="../../${SaveKit.FILE}"></script><title>x</title>`);
  assert.equal(SaveKit.add(r).length, 3, 'never twice');
  const plain = [{ path: 'index.html', data: enc('<p>hello</p>') }]; assert.equal(SaveKit.add(plain), plain);
  for (const f of await made) if (f.format === 'APK') assert.ok(!listZipEntries(f.data).some((x) => (x.path || x.name || x).toString().endsWith(SaveKit.FILE)));
});

test('a Mac app saves every file: two at once, freed at once, data addresses and packed files', { skip: !MAC && 'needs macOS' }, async () => {
  const src = path.join(tmp, 'exports'); const to = path.join(tmp, 'exports-out'); const app = path.join(tmp, 'exports-app'); const saved = path.join(tmp, 'exports-saved');
  fs.mkdirSync(path.join(src, 'files'), { recursive: true }); fs.mkdirSync(saved); fs.writeFileSync(path.join(src, 'index.html'), EXPORTS); fs.writeFileSync(path.join(src, 'files/list.csv'), 'a,b\n');
  const r = await build([src, '--id', 'com.test.exports', '--targets', 'macos:app', '--out', to], () => {});
  execFileSync('ditto', ['-x', '-k', path.join(to, r[0].name), app]);
  const bundle = fs.readdirSync(app).find((n) => n.endsWith('.app'));
  execFileSync(path.join(app, bundle, 'Contents/MacOS/launcher'), ['--selftest', saved], { timeout: 40000, stdio: 'pipe' });
  assert.deepEqual(fs.readdirSync(saved).sort(), ['data.csv', 'list.csv', 'one.txt', 'two.txt']);
  assert.equal(fs.readFileSync(path.join(saved, 'one.txt'), 'utf8'), 'one.txt'); assert.equal(fs.readFileSync(path.join(saved, 'data.csv'), 'utf8'), 'é,3');
});
