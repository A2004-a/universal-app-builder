import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadApkCore() {
  const coreSrc = fs.readFileSync(path.join(ROOT, 'src/platforms/android/apk-core.js'), 'utf8');
  const dexSrc = fs.readFileSync(path.join(ROOT, 'src/platforms/android/dex-payload.js'), 'utf8');
  const sandbox = {
    TextEncoder,
    TextDecoder,
    Uint8Array,
    Uint32Array,
    Int32Array,
    ArrayBuffer,
    DataView,
    CompressionStream,
    DecompressionStream,
    Response,
    Blob,
    crypto: globalThis.crypto,
    atob: globalThis.atob,
    btoa: globalThis.btoa,
    setTimeout,
    clearTimeout,
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(`${coreSrc}\n${dexSrc}\nthis.__ApkCore = ApkCore; this.__DEX_B64 = DEX_B64;`, sandbox);
  return { ApkCore: sandbox.__ApkCore, DEX_B64: sandbox.__DEX_B64 };
}

test('Extracted ApkCore builds & cryptographically verifies a signed Android APK and AAB', async () => {
  const { ApkCore, DEX_B64 } = loadApkCore();
  assert.ok(ApkCore && typeof ApkCore.buildApk === 'function');
  assert.ok(DEX_B64 && DEX_B64.length > 1000);

  const key = await ApkCore.generateKey('Universal App Builder Test');
  assert.ok(key.cert.length > 100 && key.pkcs8.length > 100);

  const dexBytes = Uint8Array.from(atob(DEX_B64), (c) => c.charCodeAt(0));
  const iconPng = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 10, 73, 68, 65, 84, 120, 156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);

  const opts = {
    packageName: 'com.universal.testapp',
    appName: 'Test App',
    versionCode: 1,
    versionName: '1.0.0',
    permissions: [],
    cleartext: false,
    fullscreen: false,
    screenOrientation: -1,
    dex: dexBytes,
    iconPng,
    files: [{ path: 'index.html', data: new TextEncoder().encode('<!doctype html><html><body>Hello Android</body></html>') }],
  };

  const apk = await ApkCore.buildApk(opts, key);
  assert.ok(apk.length > 5000);
  const vApk = await ApkCore.verifyApk(apk, key);
  assert.ok(vApk && (vApk.ok === true || vApk.valid === true || vApk === true), `APK verification failed: ${JSON.stringify(vApk)}`);

  const aab = await ApkCore.buildAab(opts, key);
  assert.ok(aab.length > 5000);
  const vAab = await ApkCore.verifyJar(aab, key);
  assert.ok(vAab && (vAab.ok === true || vAab.valid === true || vAab === true), `AAB JAR verification failed: ${JSON.stringify(vAab)}`);
});
