#!/usr/bin/env node
/**
 * Real Cross-Platform Binary Packager for Universal App Builder (v0.0.1).
 * Uses the project's actual pure-JS binary engines (ApkCore, DEX_B64, EXE_B64,
 * PE builder, MSIX packager, TAR/GZIP, macOS .app/.icns, UDIF HFS+ .dmg + verifier,
 * and Web/PWA exporter) with REAL multi-size PNG icons generated from app-icon.jpg.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { exportWebPwa } from '../src/platforms/web/web-exporter.js';
import { generateIosCapacitorConfig } from '../src/platforms/ios/adapter.js';
import { createZip, listZipEntries } from '../src/utils/zip-utils.js';
import { formatBytes } from '../src/utils/bytes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'releases');
const ICON_DIR = path.join(ROOT, 'public/icons/generated');

const APP_NAME = 'Universal App Builder';
const APP_SLUG = 'universal-app-builder';
const APP_ID = 'com.universal.appbuilder';
const VER_NAME = '0.0.1';
const VER_CODE = 1;

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function loadRealIcon(size) {
  const p = path.join(ICON_DIR, `icon-${size}.png`);
  if (!fs.existsSync(p)) {
    throw new Error(`Missing generated logo PNG: ${p}`);
  }
  return new Uint8Array(fs.readFileSync(p));
}

function winAppManifest(appName, version) {
  const fourPart = `${version}.0`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <assemblyIdentity version="${fourPart}" processorArchitecture="amd64" name="${APP_ID}" type="win32"/>
  <description>${appName}</description>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security><requestedPrivileges><requestedExecutionLevel level="asInvoker" uiAccess="false"/></requestedPrivileges></security>
  </trustInfo>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}"/>
    </application>
  </compatibility>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2</dpiAwareness>
    </windowsSettings>
  </application>
</assembly>`;
}

function collectAppFiles() {
  const files = [];
  const add = (rel) => {
    const full = path.join(ROOT, rel);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      files.push({ path: rel.replace(/\\/g, '/'), data: new Uint8Array(fs.readFileSync(full)) });
    }
  };
  add('index.html');
  add('package.json');
  const walk = (dirRel) => {
    const abs = path.join(ROOT, dirRel);
    if (!fs.existsSync(abs)) return;
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      const childRel = path.posix.join(dirRel.replace(/\\/g, '/'), ent.name);
      if (ent.isDirectory()) {
        // Avoid recursively bloating the app bundle with the 1MB generated PNG store icons folder
        if (childRel === 'public/icons/generated') continue;
        walk(childRel);
      } else {
        add(childRel);
      }
    }
  };
  walk('public');
  walk('src');
  return files;
}

function loadPureJsEngines() {
  const apkCoreSrc = fs.readFileSync(path.join(ROOT, 'src/platforms/android/apk-core.js'), 'utf8');
  const dexSrc = fs.readFileSync(path.join(ROOT, 'src/platforms/android/dex-payload.js'), 'utf8');
  const appLines = fs.readFileSync(path.join(ROOT, 'src/features/legacy-app/app-controller.js'), 'utf8').split(/\r?\n/);

  const winSlice = appLines.slice(2206, 2563).join('\n');
  const deskSlice = appLines.slice(2756, 3190).join('\n');
  const msixSlice = appLines.slice(3304, 3357).join('\n');

  const te = new TextEncoder();
  const sandbox = {
    TextEncoder,
    TextDecoder,
    Uint8Array,
    Uint16Array,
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
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    RegExp,
    Error,
    Promise,
    JSON,
    parseInt,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    te,
    enc: (s) => te.encode(String(s)),
    xe: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    b64: {
      enc: (u8) => Buffer.from(u8).toString('base64'),
      dec: (s) => new Uint8Array(Buffer.from(s, 'base64')),
    },
    plainName: (s) => String(s || 'App').replace(/[\\/:*?"<>|\r\n\t]+/g, ' ').trim() || 'App',
    urlPath: (p) => encodeURI(p).replace(/#/g, '%23').replace(/\?/g, '%3F'),
    sq: (s) => "'" + String(s).replace(/'/g, "'\\''") + "'",
    fmt: (n) => formatBytes(n),
    log: () => {},
    window: {},
  };

  vm.createContext(sandbox);
  vm.runInContext(
    `${apkCoreSrc}\n${dexSrc}\n${winSlice}\n${deskSlice}\n${msixSlice}\n` +
    `this.__ENG = { ApkCore, DEX_B64, EXE_B64, buildExe, parseExe, exeVersionNums, exeVersionInfo, exeAddResources, icnsFromPng, tarBytes, gzipBytes, desktopEntries, makeDmg, verifyDmg, msixVersion, msixIdentity, msixPackage };`,
    sandbox
  );
  return sandbox.__ENG;
}

async function main() {
  // Clean old release files so only fresh v0.0.1 artifacts remain
  if (fs.existsSync(OUT_DIR)) {
    fs.rmSync(OUT_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const eng = loadPureJsEngines();
  const appFiles = collectAppFiles();

  // Real multi-size PNG icons from public/icons/app-icon.jpg
  const iconSet = {
    16: loadRealIcon(16),
    32: loadRealIcon(32),
    44: loadRealIcon(44),
    50: loadRealIcon(50),
    64: loadRealIcon(64),
    128: loadRealIcon(128),
    150: loadRealIcon(150),
    180: loadRealIcon(180),
    192: loadRealIcon(192),
    256: loadRealIcon(256),
    512: loadRealIcon(512),
    1024: loadRealIcon(1024),
  };

  const key = await eng.ApkCore.generateKey(APP_NAME);
  const dexBytes = new Uint8Array(Buffer.from(eng.DEX_B64, 'base64'));
  const stubBytes = new Uint8Array(Buffer.from(eng.EXE_B64, 'base64'));

  console.log(`=== Universal App Builder v${VER_NAME} — Upgraded Multi-Platform Release Build ===`);
  console.log(`Bundling ${appFiles.length} app files with real multi-size brand icons (16–1024 px)...\n`);

  const results = [];
  const save = (name, bytes, platform, format, verified, verificationNote) => {
    const dest = path.join(OUT_DIR, name);
    fs.writeFileSync(dest, bytes);
    const digest = sha256(bytes);
    results.push({ name, platform, format, version: VER_NAME, size: bytes.length, sizeLabel: formatBytes(bytes.length), sha256: digest, verified, verificationNote });
    console.log(`[${verified ? 'VERIFIED' : 'CHECK   '}] ${platform.padEnd(10)} ${name} (${formatBytes(bytes.length)}) — ${verificationNote}`);
  };

  // 1. Android APK (Signed v2 + real 512px icon)
  const apkOpts = {
    packageName: APP_ID,
    appName: APP_NAME,
    versionCode: VER_CODE,
    versionName: VER_NAME,
    permissions: ['android.permission.INTERNET'],
    cleartext: false,
    fullscreen: false,
    screenOrientation: -1,
    dex: dexBytes,
    iconPng: iconSet[512],
    files: appFiles,
  };
  const apkBytes = await eng.ApkCore.buildApk(apkOpts, key);
  const vApk = await eng.ApkCore.verifyApk(apkBytes, key);
  const apkOk = Boolean(vApk === true || vApk?.ok || vApk?.valid);
  save(`${APP_SLUG}-v${VER_NAME}.apk`, apkBytes, 'android', 'APK (v2 signed)', apkOk, 'Real 512px logo; ApkCore.verifyApk v2 signature & digest PASS');

  // 2. Android AAB (JAR v1 signed + real 512px icon)
  const aabBytes = await eng.ApkCore.buildAab(apkOpts, key);
  const vAab = await eng.ApkCore.verifyJar(aabBytes, key);
  const aabOk = Boolean(vAab === true || vAab?.ok || vAab?.valid);
  save(`${APP_SLUG}-v${VER_NAME}.aab`, aabBytes, 'android', 'AAB (JAR v1 signed)', aabOk, 'Real 512px logo; ApkCore.verifyJar digest & signature PASS');

  // 3. Windows x64 .exe (multi-size real icons + DPI-aware manifest + PE version info)
  const exePatchedStub = eng.exeAddResources(stubBytes, {
    icons: [
      { size: 32, png: iconSet[32] },
      { size: 44, png: iconSet[44] },
      { size: 128, png: iconSet[128] },
      { size: 256, png: iconSet[256] },
    ],
    version: eng.exeVersionInfo({
      nums: [0, 0, 1, 1],
      verText: VER_NAME,
      product: APP_NAME,
      description: `${APP_NAME} Cross-Platform Desktop`,
      company: 'Universal App Builder',
      copyright: 'MIT License',
      original: `${APP_SLUG}-v${VER_NAME}-win-x64.exe`,
      internal: APP_SLUG,
    }),
    manifest: winAppManifest(APP_NAME, VER_NAME),
  });
  const exeBytes = eng.buildExe(
    appFiles,
    { title: `${APP_NAME} v${VER_NAME}`, entry: 'index.html', w: 1280, h: 820 },
    exePatchedStub
  );
  const isPe = exeBytes[0] === 0x4d && exeBytes[1] === 0x5a;
  const parsedExe = eng.parseExe(exeBytes);
  const exeFileCount = parsedExe?.files instanceof Map ? parsedExe.files.size : (parsedExe?.files?.length || 0);
  save(
    `${APP_SLUG}-v${VER_NAME}-win-x64.exe`,
    exeBytes,
    'windows',
    'Portable EXE (x64)',
    Boolean(isPe && exeFileCount >= appFiles.length),
    `Real 32/44/128/256px icons + PerMonitorV2 DPI manifest; parseExe verified ${exeFileCount} entries (unsigned)`
  );

  // 4. Microsoft Store .msix (real opaque RGB icons: 44, 50, 150)
  const msixVer = eng.msixVersion(VER_NAME, VER_CODE);
  const msixId = eng.msixIdentity({ msName: '', msPub: '', msPubName: 'Universal App Builder', pkg: APP_ID });
  const msixBytes = await eng.msixPackage({
    exe: exeBytes,
    appName: APP_NAME,
    identity: msixId,
    version: msixVer,
    icons: { 44: iconSet[44], 50: iconSet[50], 150: iconSet[150] },
  });
  const msixEntries = listZipEntries(msixBytes).map((e) => e.name);
  const msixOk = msixEntries.includes('AppxManifest.xml') && msixEntries.includes('AppxBlockMap.xml') && msixEntries.includes('App.exe');
  save(
    `${APP_SLUG}-v${VER_NAME}-win-x64.msix`,
    msixBytes,
    'windows',
    'MSIX (x64 Store)',
    msixOk,
    `Real opaque 44/50/150px icons; version ${msixVer}; ZIP verified (${msixEntries.length} entries, unsigned for Partner Center)`
  );

  // 5. macOS .app in .zip (full multi-size .icns 16–1024px)
  const macEntries = eng.desktopEntries('mac', {
    appName: APP_NAME,
    id: APP_ID,
    ver: VER_NAME,
    entry: 'index.html',
    files: appFiles,
    png: iconSet[512],
    icons: iconSet,
    slug: APP_SLUG,
    cat: 'developer-tools',
    copy: 'MIT License — Universal App Builder',
    win: [1280, 820],
  });
  const macAppZip = await eng.ApkCore.makeZip(macEntries.map((e) => ({ name: e.name, data: e.data, mode: e.mode })));
  const macZipNames = listZipEntries(macAppZip).map((e) => e.name);
  save(
    `${APP_SLUG}-v${VER_NAME}-macos-app.zip`,
    macAppZip,
    'macos',
    '.app bundle (.zip)',
    macZipNames.some((n) => n.endsWith('.app/Contents/Info.plist')),
    `Full 16–1024px .icns + developer-tools category + Info.plist v${VER_NAME} (${macZipNames.length} entries, unsigned)`
  );

  // 6. macOS .dmg (compressed UDIF HFS+ + full .icns inside .app + verifyDmg)
  const dmgBlob = await eng.makeDmg(macEntries, `${APP_NAME} v${VER_NAME}`, Math.floor(Date.now() / 1000));
  const dmgBytes = dmgBlob instanceof Uint8Array ? dmgBlob : new Uint8Array(await dmgBlob.arrayBuffer());
  const dmgMagic = Buffer.from(dmgBytes.subarray(dmgBytes.length - 512, dmgBytes.length - 508)).toString('ascii');
  const dmgProblems = await eng.verifyDmg(dmgBlob, macEntries, { volName: `${APP_NAME} v${VER_NAME}` });
  save(
    `${APP_SLUG}-v${VER_NAME}-macos.dmg`,
    dmgBytes,
    'macos',
    'DMG (UDIF HFS+)',
    dmgMagic === 'koly' && dmgProblems.length === 0,
    `Full 16–1024px .icns; UDIF koly valid; verifyDmg problems=${dmgProblems.length} (unsigned/unnotarized)`
  );

  // 7. Linux .tar.gz (real 512px icon + run.sh/install.sh/uninstall.sh)
  const linuxEntries = eng.desktopEntries('linux', {
    appName: APP_NAME,
    id: APP_ID,
    ver: VER_NAME,
    entry: 'index.html',
    files: appFiles,
    png: iconSet[512],
    slug: APP_SLUG,
    win: [1280, 820],
  });
  const linuxTar = eng.tarBytes(linuxEntries);
  const linuxGz = await eng.gzipBytes(linuxTar);
  const isGz = linuxGz && linuxGz[0] === 0x1f && linuxGz[1] === 0x8b;
  save(
    `${APP_SLUG}-v${VER_NAME}-linux-x64.tar.gz`,
    linuxGz,
    'linux',
    'tar.gz launcher',
    Boolean(isGz && linuxGz.length > 1000),
    `Real 512px icon.png; GZIP 1f 8b valid; ${linuxEntries.length} ustar entries (run.sh, install.sh, uninstall.sh)`
  );

  // 8. Web / PWA .zip (real 192px & 512px installable icons + maskable!)
  const pwaFiles = [
    ...appFiles,
    { path: 'icons/icon-192.png', data: iconSet[192] },
    { path: 'icons/icon-512.png', data: iconSet[512] },
  ];
  const pwa = await exportWebPwa(
    { name: APP_NAME, appId: APP_ID, versionName: VER_NAME, versionCode: VER_CODE, entry: 'index.html', files: pwaFiles },
    {
      themeColor: '#1c5fd0',
      backgroundColor: '#0f172a',
      orientation: '-1',
      icons: [
        { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
        { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    },
    { minify: false }
  );
  const pwaCheck = pwa.verify();
  const pwaNames = listZipEntries(pwa.zipBytes).map((e) => e.name);
  save(
    `${APP_SLUG}-v${VER_NAME}-pwa.zip`,
    pwa.zipBytes,
    'web',
    'Web / PWA (.zip)',
    pwaCheck.valid && pwaNames.includes('icons/icon-192.png') && pwaNames.includes('icons/icon-512.png'),
    `Installable PWA manifest w/ real 192/512px maskable icons + sw.js (${pwaNames.length} entries)`
  );

  // 9. iOS Web App / Capacitor Kit .zip (real 180px apple-touch-icon + 512px + config)
  const iosCap = generateIosCapacitorConfig({ name: APP_NAME, appId: APP_ID }, { backgroundColor: '#0f172a' });
  const iosNotice = `iOS Build Notice (v${VER_NAME})\n=========================\nFinal iOS .ipa compilation, device signing, provisioning profiles, and App Store uploads\nREQUIRE a macOS computer with Xcode and an Apple Developer Program account.\nThis kit includes real apple-touch-icon.png (180x180), icon-512.png, web bundle, and capacitor.config.json.\n`;
  const iosZip = await createZip([
    { path: 'capacitor.config.json', data: new TextEncoder().encode(JSON.stringify(iosCap, null, 2)) },
    { path: 'README-IOS-MACOS-REQUIRED.txt', data: new TextEncoder().encode(iosNotice) },
    { path: 'www/apple-touch-icon.png', data: iconSet[180] },
    { path: 'www/icon-512.png', data: iconSet[512] },
    ...appFiles.map((f) => ({ path: `www/${f.path}`, data: f.data })),
  ], { compress: true });
  const iosNames = listZipEntries(iosZip).map((e) => e.name);
  save(
    `${APP_SLUG}-v${VER_NAME}-ios-kit.zip`,
    iosZip,
    'ios',
    'iOS Kit (.zip)',
    iosNames.includes('capacitor.config.json') && iosNames.includes('www/apple-touch-icon.png'),
    `Real 180px apple-touch-icon.png + 512px + capacitor.config.json (${iosNames.length} entries; IPA requires macOS+Xcode)`
  );

  // Write fresh SHA256SUMS.txt & release-manifest.json
  const checksumText = results.map((r) => `${r.sha256}  ${r.name}`).join('\n') + '\n';
  fs.writeFileSync(path.join(OUT_DIR, 'SHA256SUMS.txt'), checksumText);
  fs.writeFileSync(path.join(OUT_DIR, 'release-manifest.json'), JSON.stringify({
    schema: 'universal-app-builder/release-manifest@1',
    appName: APP_NAME,
    appId: APP_ID,
    version: VER_NAME,
    generatedAt: new Date().toISOString(),
    artifacts: results,
    hostLimitations: [
      'Android APK/AAB signed with freshly generated dev/test RSA key (use upload keystore via env vars for Google Play).',
      'Windows EXE/MSIX unsigned (Authenticode / Partner Center signs for Store release). Note: MSIX Store uploads normally require major version >= 1.',
      'macOS DMG/.app unsigned and unnotarized (requires macOS + Apple Developer ID + notarytool).',
      'iOS IPA requires macOS + Xcode + Apple Developer Program account.',
    ],
  }, null, 2));

  console.log(`\nWrote ${results.length} upgraded v${VER_NAME} packages + SHA256SUMS.txt + release-manifest.json to ${OUT_DIR}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('PACKAGE BUILD FAILED:', err);
    process.exit(1);
  });
}
