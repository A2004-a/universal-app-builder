/**
 * Turns packaged web files into a real, native macOS .app — in plain JavaScript, on any system.
 *
 * MacNative.bundle() returns the files of "<Name>.app/Contents/…": the native host (host-payload.js), an
 * Info.plist, an icon, the web files and a complete ad-hoc code signature. Apple Silicon refuses to start
 * native code without a signature, and Gatekeeper calls an app with a broken one "damaged", so the seal is
 * written exactly as Apple's codesign writes it (checked with `codesign --verify --deep --strict` in the tests).
 *
 * Ad-hoc means "intact", not "from a known developer": people still confirm the first launch once, until the app
 * is signed with an Apple Developer ID and notarized.
 */
const MacNative = (() => {
  const te = new TextEncoder();
  const EXEC = 'launcher', PAGE = 4096;
  const xml = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 24576) s += String.fromCharCode(...u8.subarray(i, i + 24576)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const digest = async (alg, d) => new Uint8Array(await crypto.subtle.digest(alg, d));
  const concat = (parts) => { const o = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };
  const be32 = (...v) => { const o = new Uint8Array(v.length * 4), d = new DataView(o.buffer); v.forEach((x, i) => d.setUint32(i * 4, x)); return o; };
  const align = (n, a) => Math.ceil(n / a) * a;
  // Mac OS Extended disks store names decomposed (é = e + accent); the seal must list them the way the disk does.
  const diskName = (s) => s.replace(/[^\u2000-\u2fff\uf900-\ufaff]+/g, (p) => p.normalize('NFD'));

  let hostCache = null;
  async function host() {
    if (!hostCache) {
      const stream = new Blob([unb64(MAC_HOST_GZ_B64)]).stream().pipeThrough(new DecompressionStream('gzip'));
      hostCache = new Uint8Array(await new Response(stream).arrayBuffer());
      if (hostCache.length !== MAC_HOST_INFO.size) { hostCache = null; throw new Error('The built-in Mac program is damaged. Reload the page and try again.'); }
    }
    return hostCache;
  }

  // ---------- signature ----------

  const RULES = `<key>rules</key><dict><key>^Resources/</key><true/><key>^Resources/.*\\.lproj/</key><dict><key>optional</key><true/><key>weight</key><real>1000</real></dict><key>^Resources/.*\\.lproj/locversion.plist$</key><dict><key>omit</key><true/><key>weight</key><real>1100</real></dict><key>^Resources/Base\\.lproj/</key><dict><key>weight</key><real>1010</real></dict><key>^version.plist$</key><true/></dict>`
    + `<key>rules2</key><dict><key>.*\\.dSYM($|/)</key><dict><key>weight</key><real>11</real></dict><key>^(.*/)?\\.DS_Store$</key><dict><key>omit</key><true/><key>weight</key><real>2000</real></dict><key>^.*</key><true/><key>^Info\\.plist$</key><dict><key>omit</key><true/><key>weight</key><real>20</real></dict><key>^PkgInfo$</key><dict><key>omit</key><true/><key>weight</key><real>20</real></dict><key>^Resources/</key><dict><key>weight</key><real>20</real></dict><key>^Resources/.*\\.lproj/</key><dict><key>optional</key><true/><key>weight</key><real>1000</real></dict><key>^Resources/.*\\.lproj/locversion.plist$</key><dict><key>omit</key><true/><key>weight</key><real>1100</real></dict><key>^Resources/Base\\.lproj/</key><dict><key>weight</key><real>1010</real></dict><key>^[^/]+$</key><dict><key>nested</key><true/><key>weight</key><real>10</real></dict><key>^embedded\\.provisionprofile$</key><dict><key>weight</key><real>20</real></dict><key>^version\\.plist$</key><dict><key>weight</key><real>20</real></dict></dict>`;

  /** The resource seal: a hash of every file under Contents/Resources. files: [{ path (from Contents/), data }] */
  async function codeResources(files) {
    let one = '', two = '';
    for (const f of files.slice().sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
      if (/(^|\/)\.DS_Store$/.test(f.path) || /\.lproj\/locversion.plist$/.test(f.path)) continue;
      const optional = /^Resources\/(?!Base\.lproj\/).*\.lproj\//.test(f.path) ? '<key>optional</key><true/>' : '';
      const [h1, h2] = await Promise.all([digest('SHA-1', f.data), digest('SHA-256', f.data)]);
      const k = `<key>${xml(f.path)}</key>`;
      one += k + (optional ? `<dict><key>hash</key><data>${b64(h1)}</data>${optional}</dict>` : `<data>${b64(h1)}</data>`);
      two += k + `<dict><key>hash2</key><data>${b64(h2)}</data>${optional}</dict>`;
    }
    return te.encode(`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>files</key><dict>${one}</dict><key>files2</key><dict>${two}</dict>${RULES}</dict></plist>\n`);
  }

  function loadCommands(slice) {
    const v = new DataView(slice.buffer, slice.byteOffset, slice.length);
    if (v.getUint32(0, true) !== 0xfeedfacf) throw new Error('Not a 64-bit Mach-O program');
    const r = {}; let at = 32;
    for (let i = 0, n = v.getUint32(16, true); i < n; i++) {
      const cmd = v.getUint32(at, true), size = v.getUint32(at + 4, true);
      if (cmd === 0x19) { // LC_SEGMENT_64
        const name = String.fromCharCode(...slice.subarray(at + 8, at + 24)).replace(/\0+$/, '');
        r[name] = { at, fileoff: Number(v.getBigUint64(at + 40, true)), filesize: Number(v.getBigUint64(at + 48, true)) };
      } else if (cmd === 0x1d) r.signature = { at, off: v.getUint32(at + 8, true), size: v.getUint32(at + 12, true) };
      at += size;
    }
    if (!r.signature || !r.__TEXT || !r.__LINKEDIT) throw new Error('The Mac program has no room for a signature');
    return { v, ...r };
  }

  /** Signs one architecture. seals: { info, resources } = SHA-256 of Info.plist and CodeResources. */
  async function signSlice(src, id, seals) {
    const lc = loadCommands(src), limit = lc.signature.off, ident = te.encode(id + '\0');
    const requirements = be32(0xfade0c01, 12, 0), cms = be32(0xfade0b01, 8);
    const special = 3, pages = Math.ceil(limit / PAGE), headLen = 88, hashAt = headLen + ident.length + special * 32;
    const cdLen = hashAt + pages * 32, indexLen = 12 + 3 * 8, total = indexLen + cdLen + requirements.length + cms.length, room = align(total, 16);
    const out = new Uint8Array(limit + room);
    out.set(src.subarray(0, limit));
    const d = new DataView(out.buffer), le = lc.__LINKEDIT, size = limit + room - le.fileoff;
    d.setUint32(lc.signature.at + 12, room, true);
    d.setBigUint64(le.at + 48, BigInt(size), true);
    d.setBigUint64(le.at + 32, BigInt(align(size, 16384)), true);

    const cd = new Uint8Array(cdLen), c = new DataView(cd.buffer);
    [0xfade0c02, cdLen, 0x20400, 0x2 /* ad-hoc */, hashAt, headLen, special, pages, limit].forEach((x, i) => c.setUint32(i * 4, x));
    cd.set([32, 2 /* SHA-256 */, 0, 12 /* 4 KB pages */], 36);
    c.setBigUint64(64, BigInt(lc.__TEXT.fileoff)); c.setBigUint64(72, BigInt(lc.__TEXT.filesize)); c.setBigUint64(80, 1n /* main program */);
    cd.set(ident, headLen);
    cd.set(seals.resources, hashAt - 3 * 32); cd.set(await digest('SHA-256', requirements), hashAt - 2 * 32); cd.set(seals.info, hashAt - 32);
    const hashes = await Promise.all(Array.from({ length: pages }, (_, i) => digest('SHA-256', out.subarray(i * PAGE, Math.min(limit, (i + 1) * PAGE)))));
    hashes.forEach((h, i) => cd.set(h, hashAt + i * 32));
    out.set(concat([be32(0xfade0cc0, total, 3, 0, indexLen, 2, indexLen + cdLen, 0x10000, indexLen + cdLen + requirements.length), cd, requirements, cms]), limit);
    return out;
  }

  /** Signs a universal (or single-architecture) program for one bundle. */
  async function signProgram(program, id, infoPlist, resources) {
    const seals = { info: await digest('SHA-256', infoPlist), resources: await digest('SHA-256', resources) };
    const v = new DataView(program.buffer, program.byteOffset, program.length);
    if (v.getUint32(0) !== 0xcafebabe) return signSlice(program, id, seals);
    const n = v.getUint32(4), slices = [];
    for (let i = 0; i < n; i++) {
      const a = 8 + i * 20, off = v.getUint32(a + 8), len = v.getUint32(a + 12);
      slices.push({ cpu: v.getUint32(a), sub: v.getUint32(a + 4), pow: v.getUint32(a + 16), data: await signSlice(program.slice(off, off + len), id, seals) });
    }
    let at = 8 + n * 20; for (const s of slices) { at = align(at, 2 ** s.pow); s.off = at; at += s.data.length; }
    const out = new Uint8Array(at);
    out.set(be32(0xcafebabe, n, ...slices.flatMap((s) => [s.cpu, s.sub, s.off, s.data.length, s.pow])));
    for (const s of slices) out.set(s.data, s.off);
    return out;
  }

  // ---------- bundle ----------

  function infoPlist(o) {
    const nums = (/^\d+(\.\d+){0,2}/.exec(String(o.version || '').trim()) || ['1.0'])[0];
    const pairs = [['CFBundleInfoDictionaryVersion', '6.0'], ['CFBundleDevelopmentRegion', 'en'], ['CFBundleName', o.name], ['CFBundleDisplayName', o.name], ['CFBundleIdentifier', o.id],
      ['CFBundleExecutable', EXEC], ['CFBundleIconFile', 'icon'], ['CFBundlePackageType', 'APPL'], ['CFBundleShortVersionString', o.version || '1.0'], ['CFBundleVersion', nums],
      ['LSMinimumSystemVersion', MAC_HOST_INFO.minSystem], ['NSPrincipalClass', 'NSApplication'],
      ['NSCameraUsageDescription', `${o.name} uses the camera for features you turn on.`], ['NSMicrophoneUsageDescription', `${o.name} uses the microphone for features you turn on.`]];
    if (/^[a-z-]+$/.test(o.category || '')) pairs.push(['LSApplicationCategoryType', 'public.app-category.' + o.category]);
    if (String(o.copyright || '').trim()) pairs.push(['NSHumanReadableCopyright', String(o.copyright).trim().slice(0, 120)]);
    const flags = ['NSHighResolutionCapable', 'NSSupportsAutomaticGraphicsSwitching'].map((k) => `  <key>${k}</key>\n  <true/>\n`).join('');
    const http = o.http ? '  <key>NSAppTransportSecurity</key>\n  <dict><key>NSAllowsArbitraryLoadsInWebContent</key><true/></dict>\n' : '';
    return te.encode('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n'
      + pairs.map(([k, v]) => `  <key>${k}</key>\n  <string>${xml(v)}</string>\n`).join('') + flags + http + '</dict>\n</plist>\n');
  }

  /**
   * o: { name, id, version, entry, files: [{ path, data }], icns, category, copyright, width, height, background,
   *      fullscreen, http, titlebar, downloads, inspectable, control (only for the builder itself), disk (true for a .dmg) }
   * Returns [{ name, data, mode }] with names that start with "<Name>.app/".
   */
  async function bundle(o) {
    const id = String(o.id || 'com.example.app').replace(/[^A-Za-z0-9.-]/g, '-'), root = o.name + '.app/Contents/', fix = o.disk ? diskName : (s) => s;
    const settings = { entry: o.entry || 'index.html' };
    for (const k of ['width', 'height', 'background', 'fullscreen', 'titlebar', 'downloads', 'inspectable', 'control']) if (o[k]) settings[k] = o[k];
    const plist = infoPlist({ ...o, id });
    const sealed = [{ path: 'Resources/app.json', data: te.encode(JSON.stringify(settings, null, 2) + '\n') }, { path: 'Resources/icon.icns', data: o.icns },
      ...o.files.map((f) => ({ path: 'Resources/app/' + f.path, data: f.data }))].filter((f) => f.data);
    const seal = await codeResources(sealed.map((f) => ({ path: fix(f.path), data: f.data })));
    const program = await signProgram(await host(), id, plist, seal);
    return [{ name: root + 'Info.plist', data: plist }, { name: root + 'MacOS/' + EXEC, data: program, mode: 0o755 },
      { name: root + '_CodeSignature/CodeResources', data: seal }, ...sealed.map((f) => ({ name: root + f.path, data: f.data }))];
  }

  function readme(o) {
    const app = o.name + '.app';
    return te.encode([`${o.name} for Mac`, '', 'To open it', `1. Drag "${app}" into your Applications folder.`,
      '2. Open it. The first time, macOS asks you to confirm, because the app is not registered with Apple:',
      '   press Done, open System Settings > Privacy & Security, scroll down, press Open Anyway, then Open.',
      '   (macOS 14 and earlier: right-click the app, choose Open, then Open again.)',
      '   To skip these steps, paste this line into Terminal and press Return:', `   xattr -dr com.apple.quarantine "/Applications/${app}"`, '',
      'About this app', `A native Mac app for Apple Silicon and Intel, macOS ${MAC_HOST_INFO.minSystem} or later. It needs no browser and no other software.`,
      `Its saved data is in ~/Library/WebKit/${o.id}. Delete that folder and the app to remove everything.`, '', 'Made with Universal App Builder.', ''].join('\n'));
  }

  return { bundle, readme, signProgram, codeResources, infoPlist, host, info: MAC_HOST_INFO, EXEC };
})();
