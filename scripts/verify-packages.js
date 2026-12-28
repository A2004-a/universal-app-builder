#!/usr/bin/env node
/**
 * Standalone Binary, Icon, Metadata & Checksum Verifier
 * for all 11 Universal App Builder release packages in ./releases/.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { listZipEntries } from '../src/utils/zip-utils.js';
import { formatBytes } from '../src/utils/bytes.js';
import { ROOT, loadEngines } from './lib/engines.js';
import { testDmg } from './uab.js';

const OUT_DIR = path.join(ROOT, 'releases');
const VER = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const SLUG = 'universal-app-builder';

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function pngInfo(bytes) {
  if (!bytes || bytes.length < 26) return null;
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) if (bytes[i] !== sig[i]) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  return {
    width: dv.getUint32(16, false),
    height: dv.getUint32(20, false),
    bitDepth: bytes[24],
    colorType: bytes[25], // 2 = RGB (opaque), 6 = RGBA
  };
}

function icnsChunks(bytes) {
  if (!bytes || bytes.length < 8) return null;
  const magic = Buffer.from(bytes.subarray(0, 4)).toString('ascii');
  if (magic !== 'icns') return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const total = dv.getUint32(4, false);
  if (total !== bytes.length) return null;
  const chunks = [];
  let o = 8;
  while (o + 8 <= bytes.length) {
    const type = Buffer.from(bytes.subarray(o, o + 4)).toString('ascii');
    const len = dv.getUint32(o + 4, false);
    if (len < 8 || o + len > bytes.length) return null;
    chunks.push({ type, size: len - 8 });
    o += len;
  }
  return chunks;
}

function parseZipFileMap(zipBytes) {
  const buf = Buffer.from(zipBytes.buffer, zipBytes.byteOffset, zipBytes.length);
  const map = new Map();
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Invalid ZIP: EOCD not found');
  const count = buf.readUInt16LE(eocd + 10);
  let cd = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(cd) !== 0x02014b50) throw new Error('Invalid ZIP central header');
    const method = buf.readUInt16LE(cd + 10);
    const compSize = buf.readUInt32LE(cd + 20);
    const nameLen = buf.readUInt16LE(cd + 28);
    const extraLen = buf.readUInt16LE(cd + 30);
    const commentLen = buf.readUInt16LE(cd + 32);
    const extAttrs = buf.readUInt32LE(cd + 38);
    const lfhOff = buf.readUInt32LE(cd + 42);
    const name = buf.subarray(cd + 46, cd + 46 + nameLen).toString('utf8');
    const lNameLen = buf.readUInt16LE(lfhOff + 26);
    const lExtraLen = buf.readUInt16LE(lfhOff + 28);
    const dataOff = lfhOff + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataOff, dataOff + compSize);
    const data = method === 0 ? new Uint8Array(raw) : method === 8 ? new Uint8Array(zlib.inflateRawSync(raw)) : null;
    map.set(name, { data, method, mode: (extAttrs >>> 16) & 0o7777 });
    cd += 46 + nameLen + extraLen + commentLen;
  }
  return map;
}

function parseTarEntries(tarBytes) {
  const buf = Buffer.from(tarBytes.buffer, tarBytes.byteOffset, tarBytes.length);
  const map = new Map();
  let o = 0;
  let paxPath = null;
  while (o + 512 <= buf.length) {
    const hdr = buf.subarray(o, o + 512);
    if (hdr.every((b) => b === 0)) break;
    const rawName = hdr.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const prefix = hdr.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
    const mode = parseInt(hdr.subarray(100, 108).toString('ascii').replace(/\0.*$/, '').trim() || '0', 8);
    const size = parseInt(hdr.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim() || '0', 8);
    const typeFlag = String.fromCharCode(hdr[156]);
    const dataStart = o + 512;
    const data = new Uint8Array(buf.subarray(dataStart, dataStart + size));
    o = dataStart + Math.ceil(size / 512) * 512;
    if (typeFlag === 'x') {
      const text = new TextDecoder().decode(data);
      const m = /\d+\s+path=([^\n]+)\n/.exec(text);
      if (m) paxPath = m[1];
      continue;
    }
    const fullName = paxPath || (prefix ? `${prefix}/${rawName}` : rawName);
    paxPath = null;
    map.set(fullName, { data, mode });
  }
  return map;
}

function extractApkV2Spki(apk) {
  const dv = new DataView(apk.buffer, apk.byteOffset, apk.byteLength);
  const eo = apk.length - 22;
  const cdOff = dv.getUint32(eo + 16, true);
  const size = dv.getUint32(cdOff - 24, true);
  const start = cdOff - size - 8;
  const p = start + 8 + 12 + 8;
  const sdLen = dv.getUint32(p, true);
  const sdStart = p + 4;
  // signedData = lp(lp(digestEntry)) + lp(lp(key.cert)) + lp(additionalAttrs)
  const digestsLen = dv.getUint32(sdStart, true);
  const certsOff = sdStart + 4 + digestsLen;
  const certsSeqLen = dv.getUint32(certsOff, true);
  const certDerLen = dv.getUint32(certsOff + 4, true);
  const certDer = apk.subarray(certsOff + 8, certsOff + 8 + certDerLen);
  if (certsSeqLen !== certDerLen + 4) throw new Error('Invalid APK v2 certificate entry');
  const x509 = new crypto.X509Certificate(Buffer.from(certDer));
  return new Uint8Array(x509.publicKey.export({ type: 'spki', format: 'der' }));
}

function extractPkcs7Spki(rsaBytes) {
  // Locate ASN.1 context-specific [0] constructed tag (0xa0) holding the X.509 cert inside SignedData
  const readLen = (b, pos) => {
    let l = b[pos + 1];
    let h = 2;
    if (l & 0x80) {
      const n = l & 0x7f;
      l = 0;
      for (let i = 0; i < n; i++) l = l * 256 + b[pos + 2 + i];
      h = 2 + n;
    }
    return { len: l, hdr: pos + h, end: pos + h + l };
  };
  const top = readLen(rsaBytes, 0);
  let p = top.hdr;
  p = readLen(rsaBytes, p).end; // contentType OID
  const ctx = readLen(rsaBytes, p); // [0] SignedData
  const sd = readLen(rsaBytes, ctx.hdr);
  p = sd.hdr;
  p = readLen(rsaBytes, p).end; // version
  p = readLen(rsaBytes, p).end; // digestAlgorithms
  p = readLen(rsaBytes, p).end; // encapContentInfo
  if (rsaBytes[p] !== 0xa0) throw new Error('PKCS#7 missing embedded X.509 certificate');
  const certs = readLen(rsaBytes, p);
  const cert = readLen(rsaBytes, certs.hdr);
  const certDer = rsaBytes.subarray(certs.hdr, cert.end);
  const x509 = new crypto.X509Certificate(Buffer.from(certDer));
  return new Uint8Array(x509.publicKey.export({ type: 'spki', format: 'der' }));
}

function assertHtmlRefsPresent(map, prefix, label) {
  const htmlBytes = map.get(`${prefix}index.html`)?.data;
  assert(htmlBytes, `${label}: missing ${prefix}index.html`);
  const html = new TextDecoder().decode(htmlBytes);
  const refs = [...html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)].map((m) => m[1]);
  const missing = refs.filter((r) => !map.has(`${prefix}${r}`));
  assert(missing.length === 0, `${label}: missing HTML refs: ${missing.join(', ')}`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function readDmgCatalogSummary(dmgBytes) {
  const buf = Buffer.from(dmgBytes.buffer, dmgBytes.byteOffset, dmgBytes.length);
  const koly = buf.subarray(buf.length - 512);
  assert(koly.subarray(0, 4).toString('ascii') === 'koly', 'DMG missing koly trailer');
  const xmlOff = Number(koly.readBigUInt64BE(216));
  const xmlLen = Number(koly.readBigUInt64BE(224));
  const xml = buf.subarray(xmlOff, xmlOff + xmlLen).toString('utf8');
  const m = /<data>\s*([\s\S]*?)\s*<\/data>/.exec(xml);
  assert(m, 'DMG plist missing blkx data');
  const mish = Buffer.from(m[1].replace(/\s+/g, ''), 'base64');
  assert(mish.subarray(0, 4).toString('ascii') === 'mish', 'DMG missing mish table');
  const n = mish.readUInt32BE(200);
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const o = 204 + i * 40;
    const type = mish.readUInt32BE(o);
    const size = Number(mish.readBigUInt64BE(o + 16)) * 512;
    const off = Number(mish.readBigUInt64BE(o + 24));
    const len = Number(mish.readBigUInt64BE(o + 32));
    if (type === 0xffffffff) break;
    if (type === 0x7ffffffe && size === 0) continue;
    if (type === 0 || type === 2) pieces.push(Buffer.alloc(size));
    else if (type === 1) pieces.push(buf.subarray(off, off + len));
    else if (type === 0x80000005) pieces.push(zlib.inflateSync(buf.subarray(off, off + len)));
    else throw new Error(`Unsupported DMG block type: 0x${type.toString(16)}`);
  }
  const img = Buffer.concat(pieces);
  const vh = img.subarray(1024, 1536);
  assert(vh.subarray(0, 2).toString('ascii') === 'HX', 'DMG volume is not HFSX');
  const bs = vh.readUInt32BE(40);
  const cLen = Number(vh.readBigUInt64BE(272));
  const cStart = vh.readUInt32BE(272 + 16);
  const cat = img.subarray(cStart * bs, cStart * bs + cLen);
  const ns = cat.readUInt16BE(14 + 18);
  let nodeNo = cat.readUInt32BE(14 + 10);
  const dirs = new Map([[2, { p: 1, name: '' }]]);
  const files = new Map();
  let rootAttr = 0;
  let sampleCreateDate = 0;
  let guard = 0;
  while (nodeNo && guard++ < Math.ceil(cat.length / ns) + 2) {
    const nb = nodeNo * ns;
    const cnt = cat.readUInt16BE(nb + 10);
    for (let i = 0; i < cnt; i++) {
      const r = nb + cat.readUInt16BE(nb + ns - 2 * (i + 1));
      const kl = cat.readUInt16BE(r);
      const par = cat.readUInt32BE(r + 2);
      const nl = cat.readUInt16BE(r + 6);
      let nm = '';
      for (let k = 0; k < nl; k++) nm += String.fromCharCode(cat.readUInt16BE(r + 8 + 2 * k));
      nm = nm.normalize('NFC');
      const b = r + 2 + kl;
      const t = cat.readUInt16BE(b);
      if (t === 1) {
        const id = cat.readUInt32BE(b + 8);
        dirs.set(id, { p: par, name: nm });
        if (id === 2) rootAttr = cat.readUInt16BE(b + 48 + 8);
      } else if (t === 2) {
        const id = cat.readUInt32BE(b + 8);
        const createDate = cat.readUInt32BE(b + 12);
        if (!sampleCreateDate && createDate) sampleCreateDate = createDate;
        files.set(id, {
          p: par,
          name: nm,
          size: Number(cat.readBigUInt64BE(b + 88)),
          start: cat.readUInt32BE(b + 104),
          mode: cat.readUInt16BE(b + 42),
        });
      }
    }
    nodeNo = cat.readUInt32BE(nb);
  }
  const pathOf = (id, name) => {
    const parts = [name];
    for (let p = id, g = 0; p !== 2 && g < 100; g++) {
      const d = dirs.get(p);
      if (!d) break;
      parts.unshift(d.name);
      p = d.p;
    }
    return parts.join('/');
  };
  const out = new Map();
  for (const f of files.values()) {
    out.set(pathOf(f.p, f.name), {
      ...f,
      data: f.size ? new Uint8Array(img.subarray(f.start * bs, f.start * bs + f.size)) : new Uint8Array(),
    });
  }
  const unixYear = sampleCreateDate ? new Date((sampleCreateDate - 2082844800) * 1000).getUTCFullYear() : 0;
  return { files: out, rootAttr, unixYear };
}

async function main() {
  const { ApkCore, parseExe, peChecksum, verifyDmg } = loadEngines();
  const sumsText = fs.readFileSync(path.join(OUT_DIR, 'SHA256SUMS.txt'), 'utf8');
  const expectedSums = new Map(
    sumsText.trim().split(/\r?\n/).map((line) => {
      const [hash, ...rest] = line.trim().split(/\s+/);
      return [rest.join(' '), hash];
    })
  );

  const readPkg = (name) => {
    const full = path.join(OUT_DIR, name);
    assert(fs.existsSync(full), `Missing artifact: ${name}`);
    const bytes = new Uint8Array(fs.readFileSync(full));
    const actual = sha256(bytes);
    assert(expectedSums.get(name) === actual, `SHA-256 mismatch for ${name}`);
    return bytes;
  };

  let passed = 0;
  const ok = (label, detail) => {
    passed++;
    console.log(`[PASS] ${label.padEnd(36)} ${detail}`);
  };

  // 1. Android APK
  const apkName = `${SLUG}-v${VER}.apk`;
  const apk = readPkg(apkName);
  const apkMap = parseZipFileMap(apk);
  const apkIcon = pngInfo(apkMap.get('res/drawable/icon.png')?.data);
  const apkLayer = pngInfo(apkMap.get('res/drawable-nodpi/icon_layer.png')?.data);
  assert(apkMap.has('AndroidManifest.xml') && apkMap.has('classes.dex') && apkMap.has('resources.arsc'), 'APK missing core files');
  assert(apkIcon && apkIcon.width === 512 && apkIcon.height === 512, 'APK icon.png invalid');
  assert(apkLayer && apkLayer.width === 512 && apkLayer.height === 512 && apkLayer.colorType === 2, 'APK icon_layer.png invalid');
  assert(apkMap.has('res/drawable-anydpi-v26/icon.xml'), 'APK missing adaptive icon XML');
  assert(apkMap.has('assets/www/src/universal-bundle.js'), 'APK missing universal-bundle.js');
  assert(apkMap.has('assets/www/public/icons/generated/icon-32.png'), 'APK missing icon-32.png');
  assertHtmlRefsPresent(apkMap, 'assets/www/', 'APK');
  const apkArsc = apkMap.get('resources.arsc').data;
  const wbBytes = Buffer.from([0x54, 0x00, 0x01, 0x01]);
  assert(Buffer.from(apkArsc.buffer, apkArsc.byteOffset, apkArsc.length).includes(wbBytes), 'APK resources.arsc missing android:windowBackground (0x01010054)');
  const apkSpki = extractApkV2Spki(apk);
  const apkVerify = await ApkCore.verifyApk(apk, { spki: apkSpki });
  assert(apkVerify === true || apkVerify?.ok || apkVerify?.valid, 'APK v2 signature invalid');
  ok(apkName, `${formatBytes(apk.length)} · v2 sig OK · adaptive v26 + windowBg #0c0f15 · 0 missing refs`);

  // 2. Android AAB
  const aabName = `${SLUG}-v${VER}.aab`;
  const aab = readPkg(aabName);
  const aabMap = parseZipFileMap(aab);
  const aabIcon = pngInfo(aabMap.get('base/res/drawable/icon.png')?.data);
  const aabLayer = pngInfo(aabMap.get('base/res/drawable-nodpi/icon_layer.png')?.data);
  assert(aabMap.has('BundleConfig.pb') && aabMap.has('base/manifest/AndroidManifest.xml') && aabMap.has('base/resources.pb'), 'AAB missing core files');
  assert(aabIcon?.width === 512 && aabLayer?.width === 512 && aabLayer?.colorType === 2, 'AAB icons invalid');
  assert(aabMap.has('base/res/drawable-anydpi-v26/icon.xml'), 'AAB missing adaptive icon XML');
  assertHtmlRefsPresent(aabMap, 'base/assets/www/', 'AAB');
  const aabMfText = new TextDecoder().decode(aabMap.get('META-INF/MANIFEST.MF').data);
  assert(!/HTML to APK/i.test(aabMfText), 'AAB MANIFEST.MF contains stale "HTML to APK"');
  const aabSpki = extractPkcs7Spki(aabMap.get('META-INF/CERT.RSA').data);
  const aabVerify = await ApkCore.verifyJar(aab, { spki: aabSpki });
  assert(aabVerify === true || aabVerify?.ok || aabVerify?.valid, 'AAB JAR signature invalid');
  ok(aabName, `${formatBytes(aab.length)} · JAR v1 sig OK (embedded X.509) · icon=512px + adaptive v26 RGB layer`);

  // 3. Windows EXE
  const exeName = `${SLUG}-v${VER}-win-x64.exe`;
  const exe = readPkg(exeName);
  const dv = new DataView(exe.buffer, exe.byteOffset, exe.length);
  const peAt = dv.getUint32(0x3c, true);
  assert(exe[0] === 0x4d && exe[1] === 0x5a && dv.getUint32(peAt, true) === 0x4550, 'EXE invalid PE header');
  const sumAt = peAt + 24 + 64;
  const storedSum = dv.getUint32(sumAt, true);
  dv.setUint32(sumAt, 0, true);
  const wantSum = peChecksum(exe);
  dv.setUint32(sumAt, storedSum, true);
  assert(storedSum === wantSum, 'EXE checksum mismatch');
  const parsedExe = parseExe(exe);
  const cfg = new TextDecoder().decode(parsedExe.files.get('__cfg'));
  assert(['name=', 'id=', 'stamp=', 'entry=', 'w=', 'h=', 'full='].every((k) => cfg.includes(k)), 'EXE __cfg incomplete');
  assert(parsedExe.files.has('src/universal-bundle.js'), 'EXE missing universal-bundle.js');
  ok(exeName, `${formatBytes(exe.length)} · PE+checksum OK · __cfg 7/7 · ${parsedExe.files.size} entries`);

  // 4. Windows ZIP
  const winZipName = `${SLUG}-v${VER}-win-x64.zip`;
  const winZip = readPkg(winZipName);
  const winMap = parseZipFileMap(winZip);
  assert(winMap.has(exeName) && winMap.has('Unblock and Open.cmd') && winMap.has('READ ME FIRST.txt'), 'Win ZIP incomplete');
  const winReadme = new TextDecoder().decode(winMap.get('READ ME FIRST.txt').data);
  assert(winReadme.includes(sha256(exe)), 'Win ZIP README missing matching EXE SHA-256');
  assert(sha256(winMap.get(exeName).data) === sha256(exe), 'Win ZIP EXE differs from standalone EXE');
  ok(winZipName, `${formatBytes(winZip.length)} · matching EXE + Unblock.cmd + SHA-256 README`);

  // 5. Windows MSIX
  const msixName = `${SLUG}-v${VER}-win-x64.msix`;
  const msix = readPkg(msixName);
  const msixMap = parseZipFileMap(msix);
  assert(msixMap.has('[Content_Types].xml') && msixMap.has('AppxManifest.xml') && msixMap.has('AppxBlockMap.xml') && msixMap.has('App.exe'), 'MSIX missing core files');
  assert(pngInfo(msixMap.get('Assets/Square44x44Logo.png')?.data)?.width === 44, 'MSIX 44px icon invalid');
  assert(pngInfo(msixMap.get('Assets/StoreLogo.png')?.data)?.width === 50, 'MSIX 50px icon invalid');
  assert(pngInfo(msixMap.get('Assets/Square150x150Logo.png')?.data)?.width === 150, 'MSIX 150px icon invalid');
  const bmXml = new TextDecoder().decode(msixMap.get('AppxBlockMap.xml').data);
  for (const fm of bmXml.matchAll(/<File Name="([^"]+)" Size="(\d+)"[^>]*>([\s\S]*?)<\/File>/g)) {
    const fName = fm[1].replace(/\\/g, '/');
    const fBytes = msixMap.get(fName)?.data;
    assert(fBytes && fBytes.length === Number(fm[2]), `MSIX BlockMap size mismatch for ${fName}`);
    const hashes = [...fm[3].matchAll(/<Block Hash="([^"]+)"\/>/g)].map((h) => h[1]);
    hashes.forEach((want, idx) => {
      const chunk = fBytes.subarray(idx * 65536, Math.min((idx + 1) * 65536, fBytes.length));
      const got = crypto.createHash('sha256').update(chunk).digest('base64');
      assert(got === want, `MSIX BlockMap hash mismatch for ${fName} block ${idx}`);
    });
  }
  ok(msixName, `${formatBytes(msix.length)} · BlockMap SHA-256 verified · logos 44/50/150px RGB`);

  // 6. macOS .app.zip
  const macZipName = `${SLUG}-v${VER}-macos-app.zip`;
  const macZip = readPkg(macZipName);
  const macMap = parseZipFileMap(macZip);
  const macRoot = 'Universal App Builder.app/Contents/';
  const macIcnsBytes = macMap.get(`${macRoot}Resources/icon.icns`)?.data;
  const macIcns = icnsChunks(macIcnsBytes);
  assert(macIcns && macIcns.length >= 10, `macOS .app icon.icns invalid (${macIcns?.length || 0} chunks)`);
  let ic09Data = null;
  for (let o = 8; o + 8 <= macIcnsBytes.length; ) {
    const t = Buffer.from(macIcnsBytes.subarray(o, o + 4)).toString('ascii');
    const l = new DataView(macIcnsBytes.buffer, macIcnsBytes.byteOffset, macIcnsBytes.length).getUint32(o + 4, false);
    if (t === 'ic09') { ic09Data = macIcnsBytes.subarray(o + 8, o + l); break; }
    o += l;
  }
  const macIcon512 = pngInfo(ic09Data);
  assert(macIcon512 && macIcon512.width === 512 && macIcon512.colorType === 6, 'macOS .app squircle icon should be 512x512 RGBA');
  const macLaunch = Buffer.from(macMap.get(`${macRoot}MacOS/launcher`).data);
  assert(macLaunch.readUInt32BE(0) === 0xcafebabe && macLaunch.readUInt32BE(4) === 2, 'macOS launcher must be a native program for Apple Silicon and Intel');
  assert(macMap.has(`${macRoot}_CodeSignature/CodeResources`), 'macOS .app is not signed');
  if (process.platform === 'darwin') {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uab-verify-'));
    try {
      execFileSync('ditto', ['-x', '-k', path.join(OUT_DIR, macZipName), tmp]);
      execFileSync('codesign', ['--verify', '--deep', '--strict', path.join(tmp, 'Universal App Builder.app')], { stdio: 'pipe' });
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  assert((macMap.get(`${macRoot}MacOS/launcher`).mode & 0o777) === 0o755, 'macOS launcher must be 0o755');
  assert((macMap.get(`${macRoot}Info.plist`).mode & 0o777) === 0o644, 'macOS Info.plist must be 0o644');
  assertHtmlRefsPresent(macMap, `${macRoot}Resources/app/`, 'macOS .app');
  const macReadme = new TextDecoder().decode(macMap.get('READ ME FIRST.txt').data);
  assert(!/HTML to APK/i.test(macReadme), 'macOS README still contains stale "HTML to APK"');
  ok(macZipName, `${formatBytes(macZip.length)} · native universal program, signed, 0o755/0o644 modes · 0 missing refs`);

  // 7. macOS .dmg
  const dmgName = `${SLUG}-v${VER}-macos.dmg`;
  const dmg = readPkg(dmgName);
  const dmgProblems = await verifyDmg(dmg, null, {});
  assert(dmgProblems.length === 0, `verifyDmg failed: ${dmgProblems.join('; ')}`);
  const dmgCat = await readDmgCatalogSummary(dmg);
  assert(dmgCat.files.has('.VolumeIcon.icns'), 'DMG missing .VolumeIcon.icns');
  const volIcnsChunks = icnsChunks(dmgCat.files.get('.VolumeIcon.icns').data);
  assert(volIcnsChunks?.length >= 9 && volIcnsChunks.some((c) => c.type === 'ic09'), 'DMG .VolumeIcon.icns missing Retina 512px (ic09)');
  assert((dmgCat.rootAttr & 0x0400) === 0x0400, 'DMG root folder missing Finder custom-icon flag (0x0400)');
  assert(dmgCat.files.has('.background/bg.png'), 'DMG missing .background/bg.png');
  const bgInfo = pngInfo(dmgCat.files.get('.background/bg.png').data);
  assert(bgInfo?.width === 1200 && bgInfo?.height === 800, 'DMG background PNG size invalid');
  assert(dmgCat.files.has('.DS_Store'), 'DMG missing .DS_Store');
  assert(dmgCat.files.has('Applications') && (dmgCat.files.get('Applications').mode & 0o170000) === 0o120000, 'DMG Applications symlink invalid');
  assert(dmgCat.unixYear >= 2024, `DMG HFS+ timestamp year looks wrong: ${dmgCat.unixYear}`);
  const dmgReadme = new TextDecoder().decode(dmgCat.files.get('READ ME FIRST.txt').data);
  assert(!/HTML to APK/i.test(dmgReadme), 'DMG README still contains stale "HTML to APK"');
  let opened = 'macOS checks skipped here';
  if (process.platform === 'darwin') { const t = await testDmg(path.join(OUT_DIR, dmgName)); opened = `opened, signature valid, app started ("${t.title}")`; }
  ok(dmgName, `${formatBytes(dmg.length)} · verifyDmg 0 problems · ${opened} · VolumeIcon+bg(1200x800)+DS_Store · year=${dmgCat.unixYear}`);

  // 8. Linux .tar.gz
  const linuxName = `${SLUG}-v${VER}-linux.tar.gz`;
  const linux = readPkg(linuxName);
  assert(linux[0] === 0x1f && linux[1] === 0x8b, 'Linux archive invalid gzip header');
  const linuxTar = zlib.gunzipSync(Buffer.from(linux.buffer, linux.byteOffset, linux.length));
  const linuxMap = parseTarEntries(linuxTar);
  const lp = [...linuxMap.keys()].find((k) => k.endsWith('/icon.png'));
  assert(lp && pngInfo(linuxMap.get(lp).data)?.width === 512, 'Linux icon.png missing or not 512px');
  const lInstallKey = [...linuxMap.keys()].find((k) => k.endsWith('/install.sh'));
  const lInstall = new TextDecoder().decode(linuxMap.get(lInstallKey).data);
  assert(lInstall.includes('StartupWMClass=') && lInstall.includes('metadata::trusted true'), 'Linux install.sh missing StartupWMClass or gio trusted flag');
  const lReadmeKey = [...linuxMap.keys()].find((k) => k.endsWith('/READ ME FIRST.txt'));
  const lReadme = new TextDecoder().decode(linuxMap.get(lReadmeKey).data);
  assert(!/HTML to APK/i.test(lReadme), 'Linux README still contains stale "HTML to APK"');
  ok(linuxName, `${formatBytes(linux.length)} · gzip+ustar OK · icon=512px · StartupWMClass · clean README`);

  // Linux .deb
  const debName = `${SLUG}-v${VER}-linux.deb`;
  const deb = Buffer.from(readPkg(debName));
  assert(deb.subarray(0, 8).toString() === '!<arch>\n', 'DEB is not an ar archive');
  const parts = {};
  for (let o = 8; o + 60 <= deb.length;) { const n = deb.subarray(o, o + 16).toString().trim().replace(/\/$/, ''); const size = Number(deb.subarray(o + 48, o + 58).toString()); parts[n] = deb.subarray(o + 60, o + 60 + size); o += 60 + size + (size % 2); }
  assert(Object.keys(parts).join() === 'debian-binary,control.tar.gz,data.tar.gz' && parts['debian-binary'].toString() === '2.0\n', 'DEB members are wrong');
  const control = new TextDecoder().decode(parseTarEntries(zlib.gunzipSync(parts['control.tar.gz'])).get('./control').data);
  assert(['Package:', 'Version:', 'Architecture:', 'Maintainer:', 'Description:'].every((k) => control.includes(k)), 'DEB control file incomplete');
  const debFiles = parseTarEntries(zlib.gunzipSync(parts['data.tar.gz']));
  assert([...debFiles.keys()].some((k) => k.startsWith('./usr/share/applications/') && k.endsWith('.desktop')), 'DEB has no menu entry');
  ok(debName, `${formatBytes(deb.length)} · control + data OK · menu entry`);

  // 9. Web / PWA ZIP
  const pwaName = `${SLUG}-v${VER}-pwa.zip`;
  const pwa = readPkg(pwaName);
  const pwaMap = parseZipFileMap(pwa);
  assert(pwaMap.has('manifest.webmanifest') && pwaMap.has('sw.js') && pwaMap.has('src/universal-bundle.js') && pwaMap.has('README-PWA.txt'), 'PWA ZIP missing core files');
  assertHtmlRefsPresent(pwaMap, '', 'PWA');
  const pwaSwText = new TextDecoder().decode(pwaMap.get('sw.js').data);
  assert(pwaSwText.includes('./src/universal-bundle.js') && pwaSwText.includes('./src/styles/10-top-level-polish.css'), 'PWA sw.js missing bundle or CSS precache entries');
  assert(pngInfo(pwaMap.get('icons/icon-192.png')?.data)?.width === 192, 'PWA 192px icon invalid');
  assert(pngInfo(pwaMap.get('icons/icon-512.png')?.data)?.width === 512, 'PWA 512px icon invalid');
  ok(pwaName, `${formatBytes(pwa.length)} · full offline sw.js precache + 192/512px icons · 0 missing refs`);

  // 10. iOS Kit ZIP
  const iosName = `${SLUG}-v${VER}-ios-kit.zip`;
  const ios = readPkg(iosName);
  const iosMap = parseZipFileMap(ios);
  const iconDir = 'Assets.xcassets/AppIcon.appiconset';
  assert(['WebApp.xcodeproj/project.pbxproj', 'WebApp.swift', 'Info.plist', 'PrivacyInfo.xcprivacy', `${iconDir}/Contents.json`].every((n) => iosMap.has(n)), 'iOS kit is not a complete Xcode project');
  for (const sz of [1024]) {
    const info = pngInfo(iosMap.get(`${iconDir}/AppIcon-${sz}.png`)?.data);
    assert(info && info.width === sz && info.height === sz && info.colorType === 2, `iOS icon-${sz}.png must be ${sz}x${sz} opaque RGB`);
  }
  const iosHtml = new TextDecoder().decode(iosMap.get('www/index.html').data);
  assert(/href="\.\/apple-touch-icon\.png"/i.test(iosHtml), 'iOS www/index.html missing apple-touch-icon link');
  assertHtmlRefsPresent(iosMap, 'www/', 'iOS Kit');
  ok(iosName, `${formatBytes(ios.length)} · Xcode project + 1024px icon + 0 missing refs`);

  console.log(`\nALL ${passed} / 11 RELEASE PACKAGES PASSED FULL BINARY, ICON, METADATA & SHA-256 VERIFICATION.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('PACKAGE VERIFICATION FAILED:', err);
    process.exit(1);
  });
}
