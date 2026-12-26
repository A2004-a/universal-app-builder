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
import { build, parseArgs, readProject, testDmg } from '../../scripts/uab.js';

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

test('the command line explains mistakes', async () => {
  assert.throws(() => parseArgs(['--nope']), /Unknown option/);
  await assert.rejects(build([site, '--id', 'bad id', '--out', out], () => {}), /not a valid package ID/);
  await assert.rejects(build([site, '--id', 'com.a.b', '--targets', 'amiga', '--out', out], () => {}), /Unknown target/);
  await assert.rejects(build([path.join(tmp, 'missing')], () => {}), /does not exist/);
});
