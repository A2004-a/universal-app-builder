#!/usr/bin/env node
/**
 * Real Cross-Platform Binary Packager for Universal App Builder (v0.0.1).
 *
 * Root-cause fixes applied for cross-platform runtime reliability:
 * 1. Windows .exe uses the EXACT stub __cfg contract: { name, id, stamp, entry, w, h, full }.
 * 2. Windows .exe runs exeFileFix() (file:// path shim), uses official EXE_MANIFEST
 *    (Win 7-11 + PerMonitorV2 + longPathAware), [256, 48, 32, 16] PNG icons, and
 *    calls exeSetChecksum(exe) with full PE checksum self-verification.
 * 3. Builds a classic IIFE bundle (`src/universal-bundle.js`) from `src/main.js` for
 *    packaged outputs so the Universal Cross-Platform panel runs cleanly over BOTH
 *    file:// (Windows .exe / desktop fallback) AND http(s):// (Android appassets, macOS/Linux
 *    local server, Web/PWA). The source repository remains clean modular ES6.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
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

/**
 * Generate all platform-specific derived icons & DMG background on the fly into a temp
 * directory from the single master `public/icons/generated/icon-1024.png`.
 * Keeps the repository free of 20+ redundant derived/duplicate PNG files.
 */
function generateDerivedBuildAssets(tmpDir) {
  const py = `
import os, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

master_path, out_dir = sys.argv[1], sys.argv[2]
src = Image.open(master_path).convert('RGB')
w, h = src.size

# Standard opaque RGB sizes (EXE, MSIX, Android, Linux, PWA, iOS)
for sz in (16, 32, 44, 48, 50, 64, 120, 128, 150, 152, 167, 180, 192, 256, 512, 1024):
    im = src if sz == 1024 else src.resize((sz, sz), Image.LANCZOS)
    im.save(os.path.join(out_dir, f'icon-{sz}.png'), 'PNG', optimize=True)

# Android adaptive safe-zone layer (512x512 opaque RGB, 66% centered cube)
edge = [src.getpixel((i, 4)) for i in range(0, w, 16)] + [src.getpixel((i, h - 5)) for i in range(0, w, 16)]
bg = tuple(round(sum(c[k] for c in edge) / len(edge)) for k in range(3))
layer_size, inner_size = 512, int(round(512 * 0.66))
android_bg = Image.new('RGB', (layer_size, layer_size), bg)
inner = src.resize((inner_size, inner_size), Image.LANCZOS)
feathered = Image.new('L', (inner_size, inner_size), 0)
ImageDraw.Draw(feathered).rounded_rectangle([12, 12, inner_size - 13, inner_size - 13], radius=int(inner_size * 0.16), fill=255)
feathered = feathered.filter(ImageFilter.GaussianBlur(radius=9))
off = (layer_size - inner_size) // 2
android_bg.paste(inner, (off, off), feathered)
android_bg.save(os.path.join(out_dir, 'android-icon-layer.png'), 'PNG', optimize=True)

# macOS HIG squircle RGBA icon set (824x824 r=185 inside 1024x1024 + soft shadow)
mac_dir = os.path.join(out_dir, 'mac-icns')
os.makedirs(mac_dir, exist_ok=True)
canvas = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
tx, ty, tw, tr, ss = 100, 100, 824, 185, 2
mask_hi = Image.new('L', (1024 * ss, 1024 * ss), 0)
ImageDraw.Draw(mask_hi).rounded_rectangle([tx * ss, ty * ss, (tx + tw) * ss - 1, (ty + tw) * ss - 1], radius=tr * ss, fill=255)
sq_mask = mask_hi.resize((1024, 1024), Image.LANCZOS)
sh = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
sh.paste(Image.new('RGBA', (1024, 1024), (0, 0, 0, 105)), (0, 12), sq_mask)
canvas = Image.alpha_composite(canvas, sh.filter(ImageFilter.GaussianBlur(radius=22)))
tc = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
tc.paste(src.resize((tw, tw), Image.LANCZOS).convert('RGBA'), (tx, ty))
rim = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
ImageDraw.Draw(rim).rounded_rectangle([tx + 1, ty + 1, tx + tw - 2, ty + tw - 2], radius=tr - 1, outline=(255, 255, 255, 42), width=2)
canvas.paste(Image.alpha_composite(tc, rim), (0, 0), sq_mask)
cur = canvas
for sz in (1024, 512, 256, 128, 64, 32, 16):
    if sz < 1024:
        cur = cur.resize((sz, sz), Image.LANCZOS)
    cur.save(os.path.join(mac_dir, f'icon-{sz}.png'), 'PNG', optimize=True)

# macOS DMG Finder background (1200x800 @ 144 dpi)
W, H = 1200, 800
bg_im = Image.new('RGB', (W, H), (24, 31, 48))
px = bg_im.load()
for y in range(H):
    t = y / (H - 1)
    col = (int(20 + 14 * (1 - t)), int(25 + 17 * (1 - t)), int(38 + 28 * (1 - t)))
    for x in range(W):
        px[x, y] = col
d = ImageDraw.Draw(bg_im)
for i in range(6):
    d.line([(240 + i * 20, 0), (W - 240 - i * 20, 0)], fill=(99, 102, 241), width=1)
def load_font(paths, size):
    for fp in paths:
        if os.path.exists(fp):
            return ImageFont.truetype(fp, size)
    return ImageFont.load_default()
ft = load_font(['C:/Windows/Fonts/segoeuib.ttf', 'C:/Windows/Fonts/arialbd.ttf'], 40)
fs = load_font(['C:/Windows/Fonts/segoeui.ttf', 'C:/Windows/Fonts/arial.ttf'], 24)
for text, fnt, y, fill in [
    ('Drag Universal App Builder to Applications', ft, 108, (241, 245, 249)),
    ('Then open it from Launchpad or the Applications folder', fs, 166, (148, 163, 184)),
    ('Universal App Builder  ·  v0.0.1  ·  First launch: Privacy & Security > Open Anyway', fs, 718, (100, 116, 139)),
]:
    tb = d.textbbox((0, 0), text, font=fnt)
    d.text(((W - (tb[2] - tb[0])) // 2, y), text, fill=fill, font=fnt)
d.line([(484, 340), (696, 340)], fill=(165, 180, 252), width=14)
d.ellipse([477, 333, 491, 347], fill=(165, 180, 252))
d.polygon([(678, 298), (736, 340), (678, 382)], fill=(165, 180, 252))
bg_im.save(os.path.join(out_dir, 'dmg-bg.png'), 'PNG', dpi=(144, 144), optimize=True)
`;
  const master = path.join(ICON_DIR, 'icon-1024.png');
  execFileSync('python', ['-c', py, master, tmpDir], { stdio: 'inherit' });
}

function loadDerived(dir, rel) {
  const p = path.join(dir, rel);
  if (!fs.existsSync(p)) {
    throw new Error(`Missing derived build asset: ${p}`);
  }
  return new Uint8Array(fs.readFileSync(p));
}

/**
 * Deterministic zero-dependency ES module graph flattener for our local src/ modules.
 * Converts src/main.js + all local imports into one classic IIFE compatible with file://.
 */
function buildClassicUniversalBundle() {
  const visited = new Set();
  const ordered = [];

  function visit(absPath) {
    const real = path.resolve(absPath);
    if (visited.has(real)) return;
    visited.add(real);
    const code = fs.readFileSync(real, 'utf8');
    const dir = path.dirname(real);
    // Find static imports (both single-line and multiline `{ ... } from '...'`)
    const importRe = /^\s*import\s+[\s\S]*?\s+from\s+['"](\.[^'"]+)['"]\s*;?/gm;
    let m;
    while ((m = importRe.exec(code)) !== null) {
      const target = path.resolve(dir, m[1]);
      visit(target);
    }
    ordered.push({ file: real, code });
  }

  visit(path.join(ROOT, 'src/main.js'));

  const chunks = ordered.map(({ file, code }) => {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    let stripped = code
      // Remove import statements (single or multi-line)
      .replace(/^\s*import\s+[\s\S]*?\s+from\s+['"]\.[^'"]+['"]\s*;?\s*$/gm, '')
      // Remove export keywords cleanly so identifiers stay in shared IIFE scope
      .replace(/^\s*export\s+default\s+/gm, '')
      .replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '')
      .replace(/^\s*export\s*\{[^}]*\}\s*;?\s*$/gm, '');
    return `/* === bundled: ${rel} === */\n${stripped}`;
  });

  // Verify zero leftover top-level import/export syntax by compiling with vm.Script
  const bundle = `/* Universal App Builder — file:// & http:// compatible classic bundle */\n(() => {\n${chunks.join('\n\n')}\n})();\n`;
  new vm.Script(bundle, { filename: 'src/universal-bundle.js' });
  return bundle;
}

function collectPackagedAppFiles() {
  const files = [];
  const bundleJs = buildClassicUniversalBundle();
  const bundleBytes = new TextEncoder().encode(bundleJs);

  const add = (rel) => {
    const full = path.join(ROOT, rel);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      let data = new Uint8Array(fs.readFileSync(full));
      if (rel === 'index.html') {
        // Swap ES module entry for classic file://-safe universal-bundle.js inside packaged builds
        const html = new TextDecoder().decode(data).replace(
          /<script\s+type="module"\s+src="\.\/src\/main\.js"><\/script>/i,
          '<script defer src="./src/universal-bundle.js"></script>'
        );
        data = new TextEncoder().encode(html);
      }
      files.push({ path: rel.replace(/\\/g, '/'), data });
    }
  };

  add('index.html');
  add('manifest.webmanifest');
  add('sw.js');
  add('package.json');
  add('public/icons/generated/icon-32.png');
  add('public/icons/generated/icon-180.png');
  add('public/icons/generated/icon-192.png');
  add('public/icons/generated/icon-512.png');
  files.push({ path: 'src/universal-bundle.js', data: bundleBytes });

  const walk = (dirRel) => {
    const abs = path.join(ROOT, dirRel);
    if (!fs.existsSync(abs)) return;
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      const childRel = path.posix.join(dirRel.replace(/\\/g, '/'), ent.name);
      if (ent.isDirectory()) {
        if (childRel === 'public/icons/generated' || childRel === 'public/screenshots') continue;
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

  const injectStart = appLines.findIndex((l) => /^function injectHead\(/.test(l));
  const winStart = appLines.findIndex((l) => /^const EXE_B64\s*=/.test(l));
  const winEnd = appLines.findIndex((l) => /^function exeReadme\(/.test(l));
  const icnsIdx = appLines.findIndex((l) => /^function icnsFromPng\(/.test(l));
  const msixStart = appLines.findIndex((l) => /^function msixVersion\(/.test(l));
  const msixEnd = appLines.findIndex((l) => /^\$\('msixBtn'\)\.onclick/.test(l));
  const deskEnd = appLines.findIndex((l) => /^async function desktopBuildAndSave\(/.test(l));

  const injectHeadSlice = appLines.slice(injectStart, injectStart + 8).join('\n'); // injectHead
  const winSlice = appLines.slice(winStart, winEnd).join('\n'); // EXE_B64 .. exeFileFix
  const deskSlice = appLines.slice(icnsIdx, deskEnd).join('\n'); // icnsFromPng .. verifyDmg
  const msixSlice = appLines.slice(msixStart, msixEnd).join('\n'); // msixVersion .. msixPackage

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
    `${apkCoreSrc}\n${dexSrc}\n${injectHeadSlice}\n${winSlice}\n${deskSlice}\n${msixSlice}\n` +
    `this.__ENG = { ApkCore, DEX_B64, EXE_B64, EXE_MANIFEST, buildExe, parseExe, exeVersionNums, exeVersionInfo, exeAddResources, peChecksum, exeSetChecksum, exeFileFix, icnsFromPng, tarBytes, gzipBytes, desktopEntries, macAlias, dsStoreFile, makeDmg, verifyDmg, msixVersion, msixIdentity, msixPackage };`,
    sandbox
  );
  return sandbox.__ENG;
}

function makeUnblockCmd(exeName) {
  return [
    '@echo off',
    'setlocal',
    'cd /d "%~dp0"',
    `set "TARGET=%~dp0${exeName}"`,
    `if not exist "%TARGET%" (echo Could not find ${exeName} in this folder. Extract the ZIP first. & pause & exit /b 1)`,
    'powershell -NoProfile -Command "Unblock-File -LiteralPath $env:TARGET"',
    `if errorlevel 1 (echo Could not unblock automatically. Right-click ${exeName}, choose Properties, tick Unblock, then OK. & pause & exit /b 1)`,
    'start "" "%TARGET%"',
    '',
  ].join('\r\n');
}

function makeWinReadme(exeName, ver, exeSha256) {
  return [
    `${APP_NAME} v${ver} for Windows 10 and 11 (64-bit)`,
    '==================================================',
    '',
    'HOW TO RUN',
    '1. Extract this ZIP completely first (right-click -> Extract All). Do NOT run inside the ZIP viewer.',
    `2. Double-click "Unblock and Open.cmd" (recommended) or "${exeName}".`,
    '3. The app opens in its own dedicated window using Microsoft Edge or Google Chrome.',
    '',
    'IF WINDOWS SHOWS "These files can\'t be opened" / "Your Internet security settings prevented..."',
    'Windows adds a Mark-of-the-Web tag to files downloaded from a browser.',
    `Fix 1 (GUI): Right-click "${exeName}" -> Properties -> tick "Unblock" -> OK.`,
    `Fix 2 (PowerShell): Unblock-File -LiteralPath ".\\${exeName}"`,
    'Tip: Extract the ZIP with 7-Zip or PowerShell Expand-Archive to avoid propagating the tag.',
    '',
    'IF WINDOWS SHOWS "SmartScreen" OR "Unrecognized app"',
    'This .exe is unsigned (no paid Authenticode cert). Click "More info" -> "Run anyway".',
    'To remove Windows warnings permanently for users, sign the .exe with Authenticode (signtool) or publish the .msix to Microsoft Store.',
    '',
    'VERIFY INTEGRITY (PowerShell)',
    `Get-FileHash .\\${exeName} -Algorithm SHA256`,
    `Expected SHA-256: ${exeSha256}`,
    '',
    `Version: ${ver}`,
    `Package ID: ${APP_ID}`,
    '',
  ].join('\r\n');
}

async function main() {
  if (fs.existsSync(OUT_DIR)) {
    fs.rmSync(OUT_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const tmpIconsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uab-icons-'));
  try {
    generateDerivedBuildAssets(tmpIconsDir);
    const loadRealIcon = (sz) => loadDerived(tmpIconsDir, `icon-${sz}.png`);
    const loadAsset = (rel) => loadDerived(tmpIconsDir, rel);

    const eng = loadPureJsEngines();
    const appFiles = collectPackagedAppFiles();

    const iconSet = {
      16: loadRealIcon(16),
      32: loadRealIcon(32),
      44: loadRealIcon(44),
      48: loadRealIcon(48),
      50: loadRealIcon(50),
      64: loadRealIcon(64),
      120: loadRealIcon(120),
      128: loadRealIcon(128),
      150: loadRealIcon(150),
      152: loadRealIcon(152),
      167: loadRealIcon(167),
      180: loadRealIcon(180),
      192: loadRealIcon(192),
      256: loadRealIcon(256),
      512: loadRealIcon(512),
      1024: loadRealIcon(1024),
    };

  const key = await eng.ApkCore.generateKey(APP_NAME);
  const dexBytes = new Uint8Array(Buffer.from(eng.DEX_B64, 'base64'));
  const stubBytes = new Uint8Array(Buffer.from(eng.EXE_B64, 'base64'));

  console.log(`=== Universal App Builder v${VER_NAME} — Fixed Cross-Platform Release Build ===`);
  console.log(`Bundling ${appFiles.length} app files (incl. classic file://-safe universal-bundle.js)...\n`);

  const results = [];
  const save = (name, bytes, platform, format, verified, verificationNote) => {
    const dest = path.join(OUT_DIR, name);
    fs.writeFileSync(dest, bytes);
    const digest = sha256(bytes);
    results.push({ name, platform, format, version: VER_NAME, size: bytes.length, sizeLabel: formatBytes(bytes.length), sha256: digest, verified, verificationNote });
    console.log(`[${verified ? 'VERIFIED' : 'FAIL    '}] ${platform.padEnd(10)} ${name} (${formatBytes(bytes.length)}) — ${verificationNote}`);
    if (!verified) throw new Error(`Verification failed for ${name}: ${verificationNote}`);
  };

  // 1. Android APK (Signed v2 + adaptive icon + dark system bars + classic universal-bundle.js)
  const androidIconLayer = loadAsset('android-icon-layer.png');
  const apkOpts = {
    packageName: APP_ID,
    appName: APP_NAME,
    versionCode: VER_CODE,
    versionName: VER_NAME,
    permissions: ['android.permission.INTERNET'],
    cleartext: false,
    fullscreen: false,
    screenOrientation: -1,
    bars: { status: '#0c0f15', nav: '#0c0f15', bg: '#0c0f15' },
    dex: dexBytes,
    iconPng: iconSet[512],
    iconLayer: androidIconLayer,
    files: appFiles,
  };
  const apkBytes = await eng.ApkCore.buildApk(apkOpts, key);
  const vApk = await eng.ApkCore.verifyApk(apkBytes, key);
  save(`${APP_SLUG}-v${VER_NAME}.apk`, apkBytes, 'android', 'APK (v2 signed)', Boolean(vApk === true || vApk?.ok || vApk?.valid), '512px + adaptive icon (v26) + dark system bars; verifyApk v2 PASS');

  // 2. Android AAB (JAR v1 signed + adaptive icon + targetSdk 36)
  const aabBytes = await eng.ApkCore.buildAab(apkOpts, key);
  const vAab = await eng.ApkCore.verifyJar(aabBytes, key);
  save(`${APP_SLUG}-v${VER_NAME}.aab`, aabBytes, 'android', 'AAB (JAR v1 signed)', Boolean(vAab === true || vAab?.ok || vAab?.valid), '512px + adaptive icon (v26) + targetSdk 36; verifyJar PASS');

  // 3. Windows x64 .exe — EXACT exeBundle() contract!
  const winFiles = appFiles.map((f) => ({ path: f.path, data: new Uint8Array(f.data) }));
  eng.exeFileFix(winFiles); // Injects file:// shim & rewrites root-relative paths

  // Deterministic SHA-256 stamp required by EXE_B64 stub to unpack into AppData\Local\<id>\www_<stamp>\
  const stampParts = [];
  for (const f of winFiles) {
    stampParts.push(new TextEncoder().encode(f.path), Uint8Array.of(0), new Uint8Array(await crypto.subtle.digest('SHA-256', f.data)));
  }
  const stampHash = new Uint8Array(await crypto.subtle.digest('SHA-256', eng.ApkCore.concat(stampParts)));
  const stamp = [...stampHash].slice(0, 6).map((x) => x.toString(16).padStart(2, '0')).join('');

  const exeFileName = `${APP_SLUG}-v${VER_NAME}-win-x64.exe`;
  const exePatchedStub = eng.exeAddResources(stubBytes, {
    icons: [
      { size: 256, png: iconSet[256] },
      { size: 48, png: iconSet[48] },
      { size: 32, png: iconSet[32] },
      { size: 16, png: iconSet[16] },
    ],
    version: eng.exeVersionInfo({
      nums: eng.exeVersionNums(VER_NAME, VER_CODE),
      verText: VER_NAME,
      product: APP_NAME,
      description: APP_NAME,
      company: APP_NAME,
      copyright: 'MIT License — Universal App Builder',
      original: exeFileName,
      internal: APP_ID,
    }),
    manifest: eng.EXE_MANIFEST,
  });

  const exeCfg = {
    name: APP_NAME,
    id: APP_ID,
    stamp,
    entry: 'index.html',
    w: 1280,
    h: 820,
    full: 0,
  };
  const exeBytes = eng.exeSetChecksum(eng.buildExe(winFiles, exeCfg, exePatchedStub));

  // Full exeBundle()-grade self-verification!
  const dvx = new DataView(exeBytes.buffer, exeBytes.byteOffset, exeBytes.length);
  const peAt = dvx.getUint32(0x3c, true);
  const peOk = exeBytes[0] === 0x4d && exeBytes[1] === 0x5a && dvx.getUint32(peAt, true) === 0x4550;
  const sumAt = peAt + 24 + 64;
  const storedSum = dvx.getUint32(sumAt, true);
  dvx.setUint32(sumAt, 0, true);
  const wantSum = eng.peChecksum(exeBytes);
  dvx.setUint32(sumAt, storedSum, true);
  const back = eng.parseExe(exeBytes);
  const cfgText = new TextDecoder().decode(back.files.get('__cfg') || new Uint8Array());
  const cfgValid = ['name=', 'id=', 'stamp=', 'entry=', 'w=', 'h=', 'full='].every((k) => cfgText.includes(k));
  const filesValid = winFiles.every((f) => back.files.has(f.path) && back.files.get(f.path).length === f.data.length);

  save(
    exeFileName,
    exeBytes,
    'windows',
    'Portable EXE (x64)',
    Boolean(peOk && storedSum === wantSum && cfgValid && filesValid && back.files.has('src/universal-bundle.js')),
    `PE+checksum PASS; __cfg complete (stamp=${stamp}); ${back.files.size} entries incl. EXE_SHIM + universal-bundle.js (unsigned)`
  );

  // 4. Windows shareable .zip (EXE + Unblock helper + README with SHA-256)
  const exeSha256 = sha256(exeBytes);
  const winZip = await createZip([
    { path: exeFileName, data: exeBytes },
    { path: 'Unblock and Open.cmd', data: new TextEncoder().encode(makeUnblockCmd(exeFileName)) },
    { path: 'READ ME FIRST.txt', data: new TextEncoder().encode(makeWinReadme(exeFileName, VER_NAME, exeSha256)) },
  ], { compress: true });
  const winZipNames = listZipEntries(winZip).map((e) => e.name);
  save(
    `${APP_SLUG}-v${VER_NAME}-win-x64.zip`,
    winZip,
    'windows',
    'Windows ZIP Bundle',
    winZipNames.includes(exeFileName) && winZipNames.includes('Unblock and Open.cmd'),
    `Includes .exe + Unblock and Open.cmd + READ ME FIRST.txt (${winZipNames.length} entries)`
  );

  // 5. Microsoft Store .msix
  const msixVer = eng.msixVersion(VER_NAME, VER_CODE);
  const msixId = eng.msixIdentity({ msName: '', msPub: '', msPubName: APP_NAME, pkg: APP_ID });
  const msixBytes = await eng.msixPackage({
    exe: exeBytes,
    appName: APP_NAME,
    identity: msixId,
    version: msixVer,
    icons: { 44: iconSet[44], 50: iconSet[50], 150: iconSet[150] },
  });
  const msixEntries = listZipEntries(msixBytes).map((e) => e.name);
  save(
    `${APP_SLUG}-v${VER_NAME}-win-x64.msix`,
    msixBytes,
    'windows',
    'MSIX (x64 Store)',
    msixEntries.includes('AppxManifest.xml') && msixEntries.includes('AppxBlockMap.xml') && msixEntries.includes('App.exe'),
    `Fixed App.exe + real opaque 44/50/150px icons; v${msixVer} (unsigned for Partner Center)`
  );

  // 6. macOS .app in .zip (Apple HIG squircle RGBA .icns 16–1024px + file://-safe universal-bundle.js)
  const macIconSet = {
    16: loadAsset('mac-icns/icon-16.png'),
    32: loadAsset('mac-icns/icon-32.png'),
    64: loadAsset('mac-icns/icon-64.png'),
    128: loadAsset('mac-icns/icon-128.png'),
    256: loadAsset('mac-icns/icon-256.png'),
    512: loadAsset('mac-icns/icon-512.png'),
    1024: loadAsset('mac-icns/icon-1024.png'),
  };
  const macEntries = eng.desktopEntries('mac', {
    appName: APP_NAME,
    id: APP_ID,
    ver: VER_NAME,
    entry: 'index.html',
    files: appFiles,
    png: macIconSet[512],
    icons: macIconSet,
    slug: APP_SLUG,
    cat: 'developer-tools',
    copy: 'MIT License — Universal App Builder',
    win: [1280, 820],
  });
  const macAppZip = await eng.ApkCore.makeZip(macEntries.map((e) => ({ name: e.name, data: e.data, mode: e.mode || 0o644 })));
  const macZipNames = listZipEntries(macAppZip).map((e) => e.name);
  save(
    `${APP_SLUG}-v${VER_NAME}-macos-app.zip`,
    macAppZip,
    'macos',
    '.app bundle (.zip)',
    macZipNames.some((n) => n.endsWith('.app/Contents/Info.plist')) && macZipNames.some((n) => n.endsWith('src/universal-bundle.js')),
    `HIG squircle 16–1024px .icns + universal-bundle.js (${macZipNames.length} entries, unsigned)`
  );

  // 7. macOS .dmg (compressed UDIF HFS+ with .background/bg.png, .VolumeIcon.icns, .DS_Store & real HFS+ epoch!)
  const dmgVolName = `${APP_NAME} v${VER_NAME}`;
  const hfsWhen = (Math.floor(Date.now() / 1000) + 2082844800) >>> 0;
  const dmgBg = loadAsset('dmg-bg.png');
  const volIconSet = Object.fromEntries(Object.entries(macIconSet).filter(([k]) => Number(k) <= 512));
  const volIconIcns = eng.icnsFromPng(null, volIconSet);
  const bgAlias = eng.macAlias({ vol: dmgVolName, when: hfsWhen, parentId: 16, fileId: 17, parent: '.background', file: 'bg.png' });
  const dmgDsStore = eng.dsStoreFile(`${APP_NAME}.app`, 'READ ME FIRST.txt', bgAlias);
  const dmgEntries = [
    { name: '.background/bg.png', data: dmgBg },
    ...macEntries,
    { name: '.VolumeIcon.icns', data: volIconIcns },
    { name: '.DS_Store', data: dmgDsStore },
  ];
  const dmgBlob = await eng.makeDmg(dmgEntries, dmgVolName, hfsWhen);
  const dmgBytes = dmgBlob instanceof Uint8Array ? dmgBlob : new Uint8Array(await dmgBlob.arrayBuffer());
  const dmgMagic = Buffer.from(dmgBytes.subarray(dmgBytes.length - 512, dmgBytes.length - 508)).toString('ascii');
  const dmgProblems = await eng.verifyDmg(dmgBlob, dmgEntries, { volName: dmgVolName });
  save(
    `${APP_SLUG}-v${VER_NAME}-macos.dmg`,
    dmgBytes,
    'macos',
    'DMG (UDIF HFS+)',
    dmgMagic === 'koly' && dmgProblems.length === 0,
    `Squircle .icns + .VolumeIcon.icns + bg + .DS_Store; HFS+ epoch fixed; verifyDmg problems=${dmgProblems.length}`
  );

  // 8. Linux .tar.gz (real 512px icon + file://-safe universal-bundle.js)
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
    `Real 512px icon.png + universal-bundle.js; GZIP 1f 8b valid (${linuxEntries.length} ustar entries)`
  );

  // 9. Web / PWA .zip (ensure sw.js precaches universal-bundle.js + all 10 stylesheets for cold offline boot)
  const pwaAppFiles = appFiles.map((f) => {
    if (f.path !== 'sw.js') return f;
    let swText = new TextDecoder().decode(f.data);
    if (!swText.includes('./src/universal-bundle.js')) {
      swText = swText.replace(
        "'./public/icons/generated/icon-512.png',",
        "'./public/icons/generated/icon-512.png',\n  './src/universal-bundle.js',"
      );
    }
    return { path: f.path, data: new TextEncoder().encode(swText) };
  });
  const pwaReadme = [
    `${APP_NAME} — Web / PWA Bundle (v${VER_NAME})`,
    '================================================',
    '',
    'HOW TO RUN',
    'Do NOT double-click index.html directly via file:// — browsers block',
    'manifest.webmanifest and offline Service Workers (sw.js) over file://.',
    '',
    'Serve this folder over http://localhost or HTTPS:',
    '  Python:  python -m http.server 8000    (open http://localhost:8000)',
    '  Node:    npx serve .',
    '',
    'Or deploy this folder to any static HTTPS host (GitHub Pages, Netlify, Cloudflare Pages, Vercel).',
    '',
  ].join('\n');
  const pwaFiles = [
    ...pwaAppFiles,
    { path: 'READ-ME-FIRST-WEB.txt', data: new TextEncoder().encode(pwaReadme) },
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
    `Installable PWA + universal-bundle.js + 192/512px maskable icons (${pwaNames.length} entries)`
  );

  // 10. iOS Web App / Capacitor Kit .zip (complete AppIcon.appiconset + Contents.json + touch icon link)
  const iosCap = generateIosCapacitorConfig({ name: APP_NAME, appId: APP_ID }, { backgroundColor: '#0f172a' });
  const iosIconContents = {
    images: [
      { size: '60x60', idiom: 'iphone', filename: 'icon-120.png', scale: '2x' },
      { size: '60x60', idiom: 'iphone', filename: 'icon-180.png', scale: '3x' },
      { size: '76x76', idiom: 'ipad', filename: 'icon-152.png', scale: '2x' },
      { size: '83.5x83.5', idiom: 'ipad', filename: 'icon-167.png', scale: '2x' },
      { size: '1024x1024', idiom: 'ios-marketing', filename: 'icon-1024.png', scale: '1x' },
    ],
    info: { version: 1, author: 'universal-app-builder' },
  };
  const iosWebFiles = appFiles.map((f) => {
    if (f.path !== 'index.html') return f;
    let html = new TextDecoder().decode(f.data);
    if (!/rel="apple-touch-icon"\s+href="\.\/apple-touch-icon\.png"/i.test(html)) {
      html = html.replace(
        /<\/head>/i,
        '  <link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png">\n</head>'
      );
    }
    return { path: f.path, data: new TextEncoder().encode(html) };
  });
  const iosNotice = [
    `${APP_NAME} — iOS Capacitor Kit (v${VER_NAME})`,
    '=================================================',
    '',
    'IMPORTANT PLATFORM REQUIREMENT',
    'Final iOS .ipa compilation, code signing, provisioning profiles, and App Store / TestFlight',
    'uploads REQUIRE a macOS computer with Xcode and an Apple Developer Program account.',
    '',
    'INCLUDED IN THIS KIT',
    '- capacitor.config.json (configured for com.universal.appbuilder)',
    '- www/ (complete offline web bundle with classic universal-bundle.js)',
    '- www/apple-touch-icon.png (180x180 opaque RGB) + www/icon-512.png',
    '- ios/App/App/Assets.xcassets/AppIcon.appiconset/ (120, 152, 167, 180, 1024 opaque RGB + Contents.json)',
    '',
    'SETUP ON MACOS',
    '1. npm init -y && npm install @capacitor/core @capacitor/cli @capacitor/ios',
    '2. npx cap add ios',
    '3. Copy ios/App/App/Assets.xcassets/AppIcon.appiconset/ into the generated Xcode project',
    '4. npx cap sync ios && npx cap open ios',
    '5. In Xcode: Signing & Capabilities -> select your Team -> Archive / Run on Simulator or Device.',
    '6. If iPhone says "Untrusted Developer" after Xcode sideloading: Settings -> General -> VPN & Device Management -> Trust.',
    '',
    'FREE NO-XCODE OPTION (iPhone / iPad Web App)',
    'Host the www/ folder on any HTTPS server -> open in Safari -> Share -> Add to Home Screen.',
    'It runs full-screen with the bundled 180x180 apple-touch-icon.png.',
    '',
  ].join('\n');
  const appIconDir = 'ios/App/App/Assets.xcassets/AppIcon.appiconset';
  const iosZip = await createZip([
    { path: 'capacitor.config.json', data: new TextEncoder().encode(JSON.stringify(iosCap, null, 2)) },
    { path: 'README-IOS-MACOS-REQUIRED.txt', data: new TextEncoder().encode(iosNotice) },
    { path: `${appIconDir}/Contents.json`, data: new TextEncoder().encode(JSON.stringify(iosIconContents, null, 2)) },
    { path: `${appIconDir}/icon-120.png`, data: iconSet[120] },
    { path: `${appIconDir}/icon-152.png`, data: iconSet[152] },
    { path: `${appIconDir}/icon-167.png`, data: iconSet[167] },
    { path: `${appIconDir}/icon-180.png`, data: iconSet[180] },
    { path: `${appIconDir}/icon-1024.png`, data: iconSet[1024] },
    { path: 'www/apple-touch-icon.png', data: iconSet[180] },
    { path: 'www/icon-512.png', data: iconSet[512] },
    ...iosWebFiles.map((f) => ({ path: `www/${f.path}`, data: f.data })),
  ], { compress: true });
  const iosNames = listZipEntries(iosZip).map((e) => e.name);
  save(
    `${APP_SLUG}-v${VER_NAME}-ios-kit.zip`,
    iosZip,
    'ios',
    'iOS Kit (.zip)',
    iosNames.includes('capacitor.config.json') && iosNames.includes(`${appIconDir}/Contents.json`) && iosNames.includes('www/apple-touch-icon.png'),
    `Full AppIcon.appiconset (120–1024 opaque RGB) + universal-bundle.js (${iosNames.length} entries; .ipa requires macOS+Xcode)`
  );

  const checksumText = results.map((r) => `${r.sha256}  ${r.name}`).join('\n') + '\n';
  fs.writeFileSync(path.join(OUT_DIR, 'SHA256SUMS.txt'), checksumText);
  fs.writeFileSync(path.join(OUT_DIR, 'release-manifest.json'), JSON.stringify({
    schema: 'universal-app-builder/release-manifest@1',
    appName: APP_NAME,
    appId: APP_ID,
    version: VER_NAME,
    generatedAt: new Date().toISOString(),
    artifacts: results,
    fixes: [
      'Windows .exe __cfg now includes exact stub contract: name, id, stamp, entry, w, h, full.',
      'Windows .exe now runs exeFileFix(), uses full EXE_MANIFEST (Win 7-11 + PerMonitorV2 + longPathAware), [256,48,32,16] icons, and verifies PE checksum.',
      'Added classic IIFE src/universal-bundle.js inside all packaged builds so the Universal Cross-Platform panel runs cleanly over file:// as well as http(s)://.',
      'Added Windows shareable ZIP bundle with Unblock and Open.cmd helper.',
    ],
  }, null, 2));

    console.log(`\nWrote ${results.length} fixed & verified v${VER_NAME} packages + SHA256SUMS.txt + release-manifest.json to ${OUT_DIR}`);
  } finally {
    fs.rmSync(tmpIconsDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('PACKAGE BUILD FAILED:', err);
    process.exit(1);
  });
}
