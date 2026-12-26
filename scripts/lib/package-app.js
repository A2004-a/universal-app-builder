/**
 * Packages one web app for any mix of platforms and checks every file it makes.
 * Used by `scripts/uab.js` (your apps) and `scripts/build-packages.js` (releases of this builder).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { formatBytes } from '../../src/utils/bytes.js';
import { createZip, listZipEntries } from '../../src/utils/zip-utils.js';
import { exportWebPwa } from '../../src/platforms/web/web-exporter.js';
import { generateIosCapacitorConfig } from '../../src/platforms/ios/adapter.js';
import { ROOT, loadEngines, plainName } from './engines.js';
import { makeIcons } from './icons.js';

export const TARGETS = ['android', 'windows', 'macos', 'linux', 'web', 'ios'];
export const FORMATS = {
  android: ['apk', 'aab'], windows: ['exe', 'zip', 'msix'], macos: ['dmg', 'app'], linux: ['tar.gz', 'deb'], web: ['pwa'], ios: ['kit'],
};

const te = new TextEncoder();
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const own = (d) => new Uint8Array(d); // the packagers may rewrite pages, so each one gets its own copy
const names = (zip) => listZipEntries(zip).map((e) => e.name);
const crlf = (lines) => te.encode(lines.join('\r\n') + '\r\n');

/**
 * app: { name, id, version, code, entry, files: [{ path, data }], icon (PNG bytes), slug, width, height, background,
 *        category, copyright, fullscreen, http, permissions, mac: {…extra MacNative options}, web, onProgress }
 * wanted: ['macos', 'windows:exe', …]; a platform alone means all of its formats. key: an ApkCore signing key.
 * Returns [{ name, platform, format, data, sha256, size, sizeLabel, note }]; throws when any check fails.
 */
export async function packageApp(app, wanted, { key = null } = {}) {
  const e = loadEngines();
  const name = plainName(app.name); const base = `${app.slug}-v${app.version}`;
  const width = app.width || 1100; const height = app.height || 750;
  const want = new Set(wanted.flatMap((t) => { const [p, f] = t.split(':'); if (!FORMATS[p] || (f && !FORMATS[p].includes(f))) throw new Error(`Unknown target "${t}"`); return f ? [t] : FORMATS[p].map((x) => `${p}:${x}`); }));
  const has = (...list) => list.some((x) => want.has(x));
  const icons = makeIcons(app.icon);
  const out = [];
  const save = (file, platform, format, data, ok, note) => {
    if (!ok) throw new Error(`${file} did not pass its check (${note})`);
    const r = { name: file, platform, format, data, size: data.length, sizeLabel: formatBytes(data.length), sha256: sha256(data), verified: true, note };
    out.push(r); app.onProgress?.(r);
  };

  if (!app.files.some((f) => f.path === app.entry)) throw new Error(`The start page "${app.entry}" is not in the project.`);
  // Every packager opens index.html, so a start page with another name gets a small page that forwards to it.
  const files = app.files.map((f) => ({ path: f.path, data: f.data }));
  if (app.entry !== 'index.html') {
    if (files.some((f) => f.path === 'index.html')) throw new Error('The project has an index.html that is not the start page. Rename it, or use it as the start page.');
    const to = encodeURI(app.entry).replace(/#/g, '%23').replace(/\?/g, '%3F').replace(/"/g, '%22').replace(/&/g, '&amp;');
    files.push({ path: 'index.html', data: te.encode(`<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${to}"><title></title>`) });
  }

  if (has('android:apk', 'android:aab')) {
    if (!key) throw new Error('Android builds need a signing key.');
    const bg = app.background || '#ffffff';
    const opts = { packageName: app.id, appName: name, versionCode: app.code, versionName: app.version, permissions: app.permissions || ['android.permission.INTERNET'], cleartext: Boolean(app.http), fullscreen: Boolean(app.fullscreen), screenOrientation: -1,
      bars: { status: bg, nav: bg, bg }, dex: own(Buffer.from(e.DEX_B64, 'base64')), iconPng: icons.flat[512], iconLayer: icons.androidLayer, files };
    const good = (v) => v === true || Boolean(v?.ok || v?.valid);
    if (has('android:apk')) { const b = await e.ApkCore.buildApk(opts, key); save(`${base}.apk`, 'android', 'APK', b, good(await e.ApkCore.verifyApk(b, key)), 'signature v2 checked'); }
    if (has('android:aab')) { const b = await e.ApkCore.buildAab(opts, key); save(`${base}.aab`, 'android', 'AAB', b, good(await e.ApkCore.verifyJar(b, key)), 'JAR signature checked'); }
  }

  if (has('windows:exe', 'windows:zip', 'windows:msix')) {
    const w = files.map((f) => ({ path: f.path, data: own(f.data) }));
    const seen = new Map();
    for (const f of w) { const k = f.path.toLowerCase(); if (seen.has(k)) throw new Error(`Windows treats "${seen.get(k)}" and "${f.path}" as the same file. Rename one of them.`); seen.set(k, f.path); }
    const bad = e.exePathProblems(w.map((f) => f.path), app.id).bad;
    if (bad.length) throw new Error(`Windows cannot create these files: ${bad.slice(0, 3).join(', ')}`);
    e.exeAddPageIcon(w, icons.flat[192], name);
    e.exeFileFix(w);
    const h = crypto.createHash('sha256'); for (const f of w) h.update(f.path).update('\0').update(crypto.createHash('sha256').update(f.data).digest());
    const stamp = h.digest('hex').slice(0, 12); const file = `${base}-win-x64.exe`;
    const stub = e.exeAddResources(own(Buffer.from(e.EXE_B64, 'base64')), {
      icons: [256, 48, 32, 16].map((size) => ({ size, png: icons.clear[size] })), manifest: e.EXE_MANIFEST,
      version: e.exeVersionInfo({ nums: e.exeVersionNums(app.version, app.code), verText: app.version, product: name, description: name, company: app.company || name, copyright: app.copyright || '', original: file, internal: app.id }),
    });
    const exe = e.exeSetChecksum(e.buildExe(w, { name, id: app.id, stamp, entry: 'index.html', w: width, h: height, full: app.fullscreen ? 1 : 0 }, stub));
    const v = new DataView(exe.buffer, exe.byteOffset, exe.length); const pe = v.getUint32(0x3c, true); const at = pe + 88; const sum = v.getUint32(at, true);
    v.setUint32(at, 0, true); const right = e.peChecksum(exe); v.setUint32(at, sum, true);
    const back = e.parseExe(exe).files;
    const ok = v.getUint32(pe, true) === 0x4550 && sum === right && back.has('__cfg') && w.every((f) => back.get(f.path)?.length === f.data.length);
    if (!ok) throw new Error(`${file} did not pass its check`);
    if (has('windows:exe')) save(file, 'windows', 'Portable EXE', exe, ok, 'checksum and contents checked; not code-signed');
    if (has('windows:zip')) {
      const zip = await createZip([{ path: file, data: exe },
        { path: 'Unblock and Open.cmd', data: crlf(['@echo off', 'setlocal', 'cd /d "%~dp0"', `set "TARGET=%~dp0${file}"`, `if not exist "%TARGET%" (echo Could not find ${file} in this folder. Extract the ZIP first. & pause & exit /b 1)`, 'powershell -NoProfile -Command "Unblock-File -LiteralPath $env:TARGET"', `if errorlevel 1 (echo Right-click ${file}, choose Properties, tick Unblock, then OK. & pause & exit /b 1)`, 'start "" "%TARGET%"']) },
        { path: 'READ ME FIRST.txt', data: crlf([`${name} ${app.version} for Windows 10 and 11 (64-bit)`, '', '1. Extract this ZIP completely (right-click > Extract All).', `2. Double-click "Unblock and Open.cmd" or "${file}".`, '', 'If Windows says "These files can\'t be opened": right-click the .exe > Properties > tick Unblock > OK.', 'If SmartScreen appears: More info > Run anyway. The app is not code-signed.', '', `SHA-256: ${sha256(exe)}`]) }], { compress: true });
      save(`${base}-win-x64.zip`, 'windows', 'ZIP bundle', zip, names(zip).includes(file), 'EXE, unblock helper and read-me');
    }
    if (has('windows:msix')) {
      const msix = await e.msixPackage({ exe, appName: name, identity: e.msixIdentity({ msName: '', msPub: '', msPubName: app.company || name, pkg: app.id }), version: e.msixVersion(app.version, app.code), icons: { 44: icons.flat[44], 50: icons.flat[50], 150: icons.flat[150] } });
      save(`${base}-win-x64.msix`, 'windows', 'MSIX', msix, ['AppxManifest.xml', 'AppxBlockMap.xml', 'App.exe'].every((n) => names(msix).includes(n)), 'for Partner Center, which signs it');
    }
  }

  if (has('macos:dmg', 'macos:app')) {
    const icns = e.icnsFromPng(null, icons.mac);
    const make = async (disk) => [...await e.MacNative.bundle({ name, id: app.id, version: app.version, entry: app.entry, files, icns, width, height, background: app.background, category: app.category, copyright: app.copyright, fullscreen: app.fullscreen, http: app.http, ...app.mac, disk }),
      { name: 'READ ME FIRST.txt', data: e.MacNative.readme({ name, id: app.id.replace(/[^A-Za-z0-9.-]/g, '-') }) }];
    if (has('macos:app')) {
      const list = await make(false); const zip = await e.ApkCore.makeZip(list.map((f) => ({ name: f.name, data: f.data, mode: f.mode || 0o644 })));
      save(`${base}-macos-app.zip`, 'macos', '.app (.zip)', zip, names(zip).includes(`${name}.app/Contents/_CodeSignature/CodeResources`), 'native, Apple Silicon + Intel, ad-hoc signed');
    }
    if (has('macos:dmg')) {
      const list = await make(true); const when = (Math.floor(Date.now() / 1000) + 2082844800) >>> 0;
      const alias = e.macAlias({ vol: name, when, parentId: 16, fileId: 17, parent: '.background', file: 'bg.png' }); // the picture is added first, so it is item 17
      const disk = [{ name: '.background/bg.png', data: own(fs.readFileSync(path.join(ROOT, 'public/packaging/dmg-background.png'))) }, ...list,
        { name: '.VolumeIcon.icns', data: icns }, { name: '.DS_Store', data: e.dsStoreFile(`${name}.app`, 'READ ME FIRST.txt', alias) }];
      const blob = await e.makeDmg(disk, name, when); const problems = await e.verifyDmg(blob, disk);
      save(`${base}-macos.dmg`, 'macos', 'DMG', own(await blob.arrayBuffer()), !problems.length, problems.join('; ') || 'native, Apple Silicon + Intel, ad-hoc signed; disk image checked');
    }
  }

  if (has('linux:tar.gz', 'linux:deb')) {
    const list = e.desktopEntries('linux', { appName: name, id: app.id, ver: app.version, entry: app.entry, files, png: icons.clear[512], slug: app.slug, win: [width, height] });
    if (has('linux:tar.gz')) { const gz = await e.gzipBytes(e.tarBytes(list)); save(`${base}-linux.tar.gz`, 'linux', 'tar.gz', gz, gz[0] === 0x1f && gz[1] === 0x8b, 'any distribution; opens in Chrome, Chromium, Edge or Brave'); }
    if (has('linux:deb')) { const deb = await e.debPackage({ id: app.id, name, version: app.version, entries: list, maintainer: app.company }); save(`${base}-linux.deb`, 'linux', 'DEB', deb, Buffer.from(deb.subarray(0, 8)).toString() === '!<arch>\n', 'Debian, Ubuntu, Mint; opens in Chrome, Chromium, Edge or Brave'); }
  }

  if (has('web:pwa')) {
    const icon = (n) => ({ src: `./icons/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' });
    const mine = app.web?.files || files; const extra = [192, 512].filter((n) => !mine.some((f) => f.path === `icons/icon-${n}.png`)).map((n) => ({ path: `icons/icon-${n}.png`, data: icons.flat[n] }));
    const r = await exportWebPwa({ name, appId: app.id, versionName: app.version, versionCode: app.code, entry: app.entry, files: [...mine, ...extra] },
      { themeColor: app.background || '#1c5fd0', backgroundColor: app.background || '#ffffff', orientation: '-1', icons: [icon(192), icon(512)] }, { minify: false });
    save(`${base}-pwa.zip`, 'web', 'PWA (.zip)', r.zipBytes, r.verify().valid, 'installable, works offline once hosted on HTTPS');
  }

  if (has('ios:kit')) {
    const dir = 'ios/App/App/Assets.xcassets/AppIcon.appiconset'; const sizes = [['60x60', 'iphone', 120, '2x'], ['60x60', 'iphone', 180, '3x'], ['76x76', 'ipad', 152, '2x'], ['83.5x83.5', 'ipad', 167, '2x'], ['1024x1024', 'ios-marketing', 1024, '1x']];
    const www = files.map((f) => { if (f.path !== 'index.html') return f; const t = new TextDecoder().decode(f.data); return /apple-touch-icon\.png/.test(t) || !/<\/head>/i.test(t) ? f : { path: f.path, data: te.encode(t.replace(/<\/head>/i, '  <link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png">\n</head>')) }; });
    const zip = await createZip([{ path: 'capacitor.config.json', data: te.encode(JSON.stringify(generateIosCapacitorConfig({ name, appId: app.id }, { backgroundColor: app.background || '#ffffff' }), null, 2)) },
      { path: 'READ ME FIRST.txt', data: te.encode([`${name} for iPhone and iPad`, '', 'An .ipa can only be made on a Mac with Xcode and an Apple Developer account:', '1. npm init -y && npm install @capacitor/core @capacitor/cli @capacitor/ios', '2. npx cap add ios', `3. Copy ${dir}/ from this kit over the one in the new project.`, '4. npx cap sync ios && npx cap open ios', '5. In Xcode choose your team under Signing & Capabilities, then Run or Archive.', '', 'Without Xcode: put www/ on any HTTPS site, open it in Safari, then Share > Add to Home Screen.', ''].join('\n')) },
      { path: `${dir}/Contents.json`, data: te.encode(JSON.stringify({ images: sizes.map(([size, idiom, px, scale]) => ({ size, idiom, filename: `icon-${px}.png`, scale })), info: { version: 1, author: 'universal-app-builder' } }, null, 2)) },
      ...sizes.map(([, , px]) => ({ path: `${dir}/icon-${px}.png`, data: icons.flat[px] })), { path: 'www/apple-touch-icon.png', data: icons.flat[180] },
      ...www.filter((f) => f.path !== 'apple-touch-icon.png').map((f) => ({ path: `www/${f.path}`, data: f.data }))], { compress: true });
    save(`${base}-ios-kit.zip`, 'ios', 'Xcode kit (.zip)', zip, names(zip).includes('capacitor.config.json'), 'the .ipa itself needs Xcode and an Apple account');
  }
  return out;
}
