/* One check per feature of the app, driven through the real controls. Needs harness.js. Results land in window.__features. */
(async () => {
  const H = window.__H; const { $, wait, until, set, give, saves, text } = H;
  const R = []; window.__features = null;
  const te = new TextEncoder(); const td = new TextDecoder();
  const ok = (c, m) => { if (!c) throw new Error(m); };
  const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
  const only = window.__only; const shard = window.__shard; let seen = 0;
  async function T(id, name, fn) {
    if (only && !only.includes(id)) return; if (shard && seen++ % shard[1] !== shard[0]) return;
    const e0 = H.errors.length; const t0 = performance.now();
    try { const note = await fn(); const errs = H.errors.slice(e0); ok(!errs.length, 'page error: ' + errs.join(' | ')); R.push({ id, name, ok: true, ms: Math.round(performance.now() - t0), note: note || '' }); }
    catch (e) { R.push({ id, name, ok: false, ms: Math.round(performance.now() - t0), note: e.message }); }
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  }
  const head = (b, n = 8) => [...b.subarray(0, n)];
  const has = (b, s) => { const w = te.encode(s); outer: for (let i = 0; i <= b.length - w.length; i++) { for (let j = 0; j < w.length; j++) if (b[i + j] !== w[j]) continue outer; return true; } return false; };
  const unzip = async (b) => new Map((await ApkCore.readZip(b)).map((e) => [e.path, e.data]));
  const png = async (w, h, paint, type = 'image/png') => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); return new Uint8Array(await (await new Promise((r) => { c.toBlob(r, type, 0.95); })).arrayBuffer()); };
  const size = (b) => { const v = new DataView(b.buffer, b.byteOffset); return [v.getUint32(16), v.getUint32(20)]; };
  const noise = (g, w, h) => { const d = g.createImageData(w, h); let s = 1; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; d.data[i] = s; d.data[i + 1] = s >> 8; d.data[i + 2] = s >> 16; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); };
  const paths = () => [...$('entry').closest('section').querySelectorAll('.file')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
  const hasFile = (n) => paths().some((p) => p.includes(n));
  const btn = (label, root = document) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(label));
  const example = async () => { if (!hasFile('app.js') || !hasFile('index.html')) { $('clearBtn').click(); await wait(200); $('exampleBtn').click(); await until(() => hasFile('index.html')); await wait(200); } if (/^com\.example/.test($('pkg').value)) { set('appName', 'Real App'); set('pkg', 'com.acme.real'); await wait(150); } };
  const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Hi</title></head><body>';

  await T('F01', 'Theme, text size, guide', async () => {
    const r = document.documentElement; const a = r.getAttribute('data-theme') + getComputedStyle(document.body).color; $('themeBtn').click(); await wait(150);
    ok(a !== r.getAttribute('data-theme') + getComputedStyle(document.body).color, 'theme did not change'); $('themeBtn').click();
    $('guideBtn').click(); await wait(200); ok($('guideDlg').open, 'guide did not open');
  });
  await T('F03', 'Import files, a folder and a ZIP; clear', async () => {
    if (hasFile('')) { $('clearBtn').click(); await wait(300); }
    give('inFiles', [['index.html', PAGE + 'one</body></html>', 'text/html'], ['naïve file.css', 'body{color:red}', 'text/css']]);
    ok(await until(() => hasFile('index.html') && hasFile('naïve file.css'), 5000), 'files were not listed: ' + paths()); eq($('entry').value, 'index.html', 'start page');
    const zip = await ApkCore.makeZip([{ name: 'site/index.html', data: te.encode(PAGE + 'zip</body></html>') }, { name: 'site/js/zipped.js', data: te.encode('1') }, { name: '__MACOSX/x', data: te.encode('x') }]);
    $('clearBtn').click(); await wait(300); give('inZip', [['site.zip', zip, 'application/zip']]);
    ok(await until(() => hasFile('js/zipped.js'), 5000), 'ZIP was not read: ' + paths() + text('log').slice(-200)); eq($('entry').value, 'index.html', 'start page from ZIP'); ok(!hasFile('__MACOSX'), 'Mac junk was imported');
    $('clearBtn').click(); await wait(300); eq(paths().length, 0, 'files after Clear');
  });
  await T('F02', 'Start with an example', async () => { $('promoStart').click(); ok(await until(() => hasFile('index.html') && hasFile('style.css'), 5000), 'no example'); });
  await T('F04', 'Edit a file and add a new one', async () => {
    await example(); await wait(300); $('entryEdit').click(); ok(await until(() => $('fedit').open, 3000), 'editor did not open');
    const ta = $('fedit').querySelector('textarea'); ok(/<!doctype/i.test(ta.value), 'editor is empty'); ta.value = ta.value.replace('</body>', '<!--edited--></body>'); ta.dispatchEvent(new Event('input', { bubbles: true })); $('feSave').click(); await wait(300);
    $('entryEdit').click(); await wait(300); ok($('fedit').querySelector('textarea').value.includes('<!--edited-->'), 'the edit was lost'); $('feClose').click(); await wait(100);
    $('feNew').click(); await wait(200); const inp = [...document.querySelectorAll('input')].find((i) => i.offsetParent && /nf|new/i.test(i.id + i.placeholder)); if (inp) { inp.value = 'notes.html'; inp.dispatchEvent(new Event('input', { bubbles: true })); $('nfGo').click(); await wait(400); }
    if ($('fedit').open) { $('feSave').click(); await wait(200); if ($('fedit').open) $('feClose').click(); } ok(hasFile('notes.html'), 'new file was not added: ' + paths());
  });
  await T('F05', 'Secret and node_modules warnings', async () => {
    const at = te.encode('SECRET=1'); give('inFiles', [['index.html', PAGE + '</body></html>'], ['.env', at], ['private.pem', te.encode('-----BEGIN PRIVATE KEY-----')]]); await wait(500);
    ok($('secretDrop').offsetParent || !$('secretDrop').closest('[hidden]'), 'no warning about secret files'); $('secretDrop').click(); await wait(300); ok(!hasFile('.env') && !hasFile('private.pem'), 'secret files stayed: ' + paths());
    const dt = new DataTransfer(); for (const n of ['index.html', 'node_modules/a/b.js']) { const f = new File(['1'], n.split('/').pop()); Object.defineProperty(f, 'webkitRelativePath', { value: 'proj/' + n }); dt.items.add(f); }
    const z = await ApkCore.makeZip([{ name: 'index.html', data: te.encode(PAGE) }, { name: 'node_modules/a/b.js', data: te.encode('1') }]); give('inZip', [['n.zip', z]]); await wait(600);
    if (hasFile('node_modules')) { $('devDrop').click(); await wait(300); } ok(!hasFile('node_modules'), 'node_modules stayed');
  });
  await T('F06', 'Shrink pictures and convert to WebP', async () => {
    $('clearBtn').click(); await wait(200); const big = await png(2600, 1800, (g, w, h) => { const l = g.createLinearGradient(0, 0, w, h); l.addColorStop(0, '#f00'); l.addColorStop(1, '#00f'); g.fillStyle = l; g.fillRect(0, 0, w, h); noise(g, 900, 900); });
    give('inFiles', [['index.html', PAGE + '<img src="big.png" alt="b"></body></html>'], ['big.png', big, 'image/png']]); await until(() => hasFile('big.png'), 5000); $('webpBtn').click(); await until(() => hasFile('big.webp') || /cannot make WebP/.test(text('log')), 15000);
    // Safari's engine cannot write WebP; there the app has to say so and leave the picture alone
    const webp = hasFile('big.webp'); ok(webp || (/cannot make WebP/.test(text('log')) && hasFile('big.png')), 'no WebP and no reason: ' + text('log').slice(-250));
    if (webp) { $('entryEdit').click(); ok(await until(() => $('fedit').open && $('fedit').querySelector('textarea')?.value, 5000), 'editor did not open: ' + JSON.stringify({ entry: $('entry').value, off: $('entryEdit').disabled, inert: !!$('entryEdit').closest('[inert]'), rows: paths(), roles: document.querySelectorAll('#fileList .p[role=button]').length, open: [...document.querySelectorAll('dialog[open]')].map((d) => d.id), errors: H.errors.slice(-3), log: text('log').slice(-160) })); ok($('fedit').querySelector('textarea').value.includes('big.webp'), 'the page still points at the PNG'); $('feClose').click(); } $('clearBtn').click(); await wait(200); give('inFiles', [['index.html', PAGE + '<img src="big.png" alt="b"></body></html>'], ['big.png', big, 'image/png']]); await until(() => hasFile('big.png')); const l0 = text('log').length; $('shrinkBtn').click(); await until(() => /shr|smaller|saved|already/i.test(text('log').slice(l0)), 15000);
    const [z] = await saves(() => $('zipBtn').click()); const m = await unzip(z.data); const e = [...m.keys()].find((k) => k.includes('big')); ok(e, 'picture vanished'); return `${big.length} B in, ${text('log').slice(-120)}`;
  });
  await T('F07', 'Paste HTML and Markdown', async () => {
    $('clearBtn').click(); await wait(200); set('paste', PAGE + 'pasted-here</body></html>'); await wait(200); $('pasteBtn').click(); ok(await until(() => hasFile('index.html'), 4000), 'pasted page was not added');
    set('paste', '# Title\n\n- a\n- b\n\n**bold**'); if ([...$('pasteLang').options].some((o) => /md|markdown/i.test(o.value))) set('pasteLang', [...$('pasteLang').options].find((o) => /md|markdown/i.test(o.value)).value); await wait(200); $('pasteBtn').click(); await wait(600);
    $('entryEdit').click(); await wait(300); const v = $('fedit').querySelector('textarea').value; ok(/<h1[^>]*>Title/.test(v) && /<li>/.test(v), 'Markdown was not converted: ' + v.slice(0, 150));
  });
  // Downloads about 9 MB from the network, so it runs only when asked for: npm run test:browser -- F08
  if (only && only.includes('F08')) await T('F08', 'TypeScript and JSX: download, build, preview, errors, forget', async () => {
    const files = [['index.html', PAGE + '<p id="o">none</p><script type="module" src="main.ts"><\/script></body></html>'],
      ['main.ts', 'import { add } from "./util";\nimport { view } from "./view";\nimport { m } from "./mod.mjs";\ninterface P { a: number }\nenum Kind { One = 1, Two }\nconst p: P = { a: 2 };\ndocument.getElementById("o")!.textContent = `ts-${add(p.a, Kind.Two)}-${view("x")}-${m}`;\nsetTimeout(() => { throw new Error("ran " + document.getElementById("o")!.textContent) }, 50);\n'],
      ['util.ts', 'export const add = (a: number, b: number): number => a + b;'], ['view.tsx', 'const React = { createElement: (t: string, p: any, ...c: any[]) => `<${t}>${c.join("")}` };\nexport const view = (n: string) => <b>{n}</b>;'], ['mod.mts', 'export const m: string = "mts";']];
    $('clearBtn').click(); await wait(200); if (window.ts) { $('langClear').click(); await wait(200); }
    give('inFiles', files); ok(await until(() => hasFile('main.ts'), 5000), 'files missing'); await wait(500); ok(!window.ts, 'the compiler was already there');
    give('langFile', [['typescript.js', 'window.notTs = 1']]); await wait(800); ok(!window.ts && !/loaded\b(?! *yet)/i.test(text('langStat').replace('not loaded', '')), 'a wrong file was accepted: ' + text('langStat'));
    if (window.__tsCached) ok(false, 'unexpected'); $('langNet').click(); ok(await until(() => window.ts && !$('langNet').disabled, 60000), 'no compiler: ' + text('langStat')); const ver = window.ts.version; eq(ver, '5.7.2', 'version'); ok(!$('langTick').hidden && !$('langClear').hidden, 'page does not show it as loaded');
    set('appName', 'Typed App'); set('pkg', 'com.acme.typed'); $('doneDlg').close(); $('buildBtn').click(); ok(await until(() => $('doneDlg').open, 30000), 'build: ' + text('log').slice(-300)); const [a] = await saves(() => $('doneDl').click()); $('doneX').click();
    const m = await unzip(a.data); const g = (n) => { const b = m.get('assets/www/' + n); ok(b, n + ' is not in the app: ' + [...m.keys()].filter((k) => k.startsWith('assets'))); return td.decode(b); };
    ok(/src="main\.js"/.test(g('index.html')), 'the page still points at main.ts'); const js = g('main.js'); ok(!/interface P|: P\b/.test(js) && /\.\/util\.js/.test(js) && /\.\/view\.js/.test(js), 'main.js: ' + js.slice(0, 200)); ok(/createElement\("b"/.test(g('view.js')), 'JSX not converted'); ok(!/: string/.test(g('mod.mjs')), 'mts not converted');
    $('pvBtn').click(); ok(await until(() => /ran ts-4-<b>x-mts/.test($('pv').textContent + text('log')), 10000), 'preview did not run it: ' + $('pv').textContent.slice(-300)); $('pvClose').click();
    give('inFiles', [['util.ts', 'export const add = (a: number => ;']]); await wait(600); $('checkBtn').click(); await wait(2500); ok(/util\.ts/.test(text('log')), 'a broken .ts file was not reported: ' + text('log').slice(-300));
    if (!window.__keepTs) { $('langClear').click(); await wait(400); ok(!window.ts && $('langClear').hidden, 'Forget left it loaded'); } return `TypeScript ${ver}`;
  });
  await T('F09', 'Projects: new, copy, switch, backup, restore, remove', async () => {
    $('clearBtn').click(); await wait(150); $('exampleBtn').click(); await wait(400); set('appName', 'Alpha App'); await wait(700); const n0 = $('projSel').options.length;
    $('projNew').click(); await wait(500); eq($('projSel').options.length, n0 + 1, 'projects after New'); set('appName', 'Beta App'); await wait(700);
    const alpha = [...$('projSel').options].find((o) => /Alpha App/.test(o.textContent)); ok(alpha, 'Alpha is missing'); set('projSel', alpha.value); await wait(800); eq($('appName').value, 'Alpha App', 'name after switching');
    $('projDup').click(); await wait(500); eq($('projSel').options.length, n0 + 2, 'projects after Copy');
    const [b] = await saves(() => $('projBackup').click()); const j = JSON.parse(td.decode(b.data)); ok(JSON.stringify(j).includes('Beta App'), 'backup misses a project');
    const [f] = await saves(() => $('projFull').click()); ok([...(await unzip(f.data)).keys()].some((k) => k.endsWith('index.html')), 'full backup has no files');
    H.asked.length = 0; $('projDel').click(); await wait(500); const left = $('projSel').options.length; eq(left, n0 + 1, 'projects after Remove'); give('projRestore', [['apk-projects.json', b.data, 'application/json']]); await wait(1200); ok($('projSel').options.length > left, 'restore added nothing: ' + H.asked + text('log').slice(-200));
  });
  await T('F10', 'App details, package ID, versions', async () => {
    await example(); set('appName', 'My Great Café'); $('pkgFromName').click(); await wait(200); ok(/^[a-z][\w.]*\.[a-z]\w*$/.test($('pkg').value), 'bad ID from name: ' + $('pkg').value);
    set('pkg', 'Not An Id'); await wait(100); $('buildBtn').click(); await wait(500); ok(/^[a-z]\w*(\.[a-z]\w*)+$/i.test($('pkg').value) || $('pkg').matches('.bad,[aria-invalid=true]'), 'a wrong package ID was accepted: ' + $('pkg').value); await until(() => !$('buildBtn').disabled); $('doneDlg').close(); set('pkg', 'com.acme.cafe'); H.copied.length = 0; $('pkgCopy').click(); await wait(150); eq(H.copied[0], 'com.acme.cafe', 'copied ID');
    set('verName', '1.2.3'); set('verCode', '7'); $('codeBump').click(); await wait(100); eq($('verCode').value, '8', 'version code'); $('verBump').click(); await wait(100); ok($('verName').value !== '1.2.3', 'version name did not rise'); return $('verName').value;
  });
  await T('F11', 'Colours and orientation', async () => {
    await example(); set('bgColor', '#123456'); $('barSame').click(); btn('Use app background')?.click(); await wait(150); const v = $('orient').options[1].value; set('orient', v); await wait(100); $('bgFromIcon').click(); await wait(200); ok(/^#[0-9a-f]{6}$/i.test($('bgColor').value), 'background is ' + $('bgColor').value); return $('bgColor').value;
  });
  await T('F12', 'Presets and option files', async () => {
    const st = () => ['fullscreen', 'internet', 'camera', 'keepAwake', 'lockZoom', 'noSelect'].map((i) => $(i).checked); $('presetOff').click(); await wait(200); ok(st().every((x) => !x), 'All off left some on'); btn('Game').click(); await wait(250); const game = st(); ok(game.some(Boolean), 'the Game preset set nothing');
    const [f] = await saves(() => $('setExport').click()); $('presetOff').click(); await wait(200); give('setIn', [['app-options.json', f.data, 'application/json']]); await wait(500); eq(st(), game, 'options after import'); $('mySave').click(); await wait(100); $('presetOff').click(); await wait(100); $('myUse').click(); await wait(200); eq(st(), game, 'my preset');
  });
  await T('F14', 'Icon: upload, turn, letters, save all sizes', async () => {
    give('inIcon', [['i.png', await png(600, 600, (g, w, h) => { g.fillStyle = '#e00'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#00e'; g.fillRect(0, h / 2, w, h / 2); }), 'image/png']]); await wait(700);
    const px = async (d) => { const b = await createImageBitmap(new Blob([d])); const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.drawImage(b, 0, 0); return [...g.getImageData(b.width / 2, b.height / 4, 1, 1).data.slice(0, 3)]; };
    const [a] = await saves(() => $('iconSave').click()); eq(size(a.data), [512, 512], 'icon size'); const p = await px(a.data); ok(p[0] > 150 && p[2] < 90, 'the uploaded picture is not in the icon: ' + p);
    $('iconTurn').click(); await wait(500); $('iconTurn').click(); await wait(500); const [b] = await saves(() => $('iconSave').click()); const q = await px(b.data); ok(q[2] > 150 && q[0] < 90, 'turning twice did not flip it: ' + q);
    const [z] = await saves(() => $('iconAll').click()); const m = await unzip(z.data); ok(m.size >= 5, 'only ' + m.size + ' sizes'); $('iconReset').click(); await wait(300); return m.size + ' files';
  });
  await T('F15', 'Signing key: export, new key, import back', async () => {
    const fp = () => (/(?:[0-9A-F]{2}:){31}[0-9A-F]{2}/i.exec(H.copied.at(-1) || '') || [''])[0]; if (/No key yet/.test(text('keyBox'))) { await example(); const n = H.saved.length; document.querySelector('[data-build="apk"]').click(); await until(() => H.saved.length > n || $('doneDlg').open, 30000); if ($('doneDlg').open) $('doneDlg').close(); } $('keyCopy').click(); await until(() => fp(), 6000); const first = fp(); ok(first, 'no fingerprint: ' + H.copied.at(-1));
    const pw = async (v) => { ok(await until(() => $('pwDlg').open, 4000), 'no passphrase window'); set('pw1', v); if ($('pw2').offsetParent) set('pw2', v); await wait(80); btn('OK', $('pwDlg')).click(); };
    const [k] = await saves(async () => { $('keyExport').click(); await pw('correct horse battery'); }); ok(!has(k.data, '"pkcs8":"MII'), 'the key was saved unprotected');
    $('keyNew').click(); await wait(1500); $('keyCopy').click(); await wait(300); ok(fp() !== first, 'New key kept the old one'); give('keyImport', [[k.name, k.data, 'application/json']]); await pw('correct horse battery'); await wait(1200); H.copied.length = 0; $('keyCopy').click(); await until(() => fp(), 4000); eq(fp(), first, 'fingerprint after import');
    const [p] = await saves(() => $('keyPem').click()); ok(has(p.data, 'BEGIN CERTIFICATE'), 'not a certificate');
  });
  let apk = null;
  await T('F16', 'Build APK with permissions, then inspect it', async () => {
    await example(); set('appName', 'Real App'); set('pkg', 'com.acme.real'); set('camera', true); set('internet', true); await wait(200); $('buildBtn').click(); ok(await until(() => $('doneDlg').open, 20000), 'build did not finish: ' + text('log').slice(-250));
    [{ data: apk }] = await saves(() => $('doneDl').click()); eq(head(apk, 4), [80, 75, 3, 4], 'APK header'); const m = await unzip(apk); ok(m.has('classes.dex') && m.has('AndroidManifest.xml') && m.has('assets/www/index.html'), 'APK parts missing');
    $('doneX').click(); give('apkCheck', [['a.apk', apk]]); ok(await until(() => /com\.acme\.real/.test(text('apkInfo')), 6000), 'APK reader: ' + text('apkInfo')); ok(/CAMERA/.test(text('apkInfo')), 'camera permission not found: ' + text('apkInfo')); set('camera', false);
  });
  await T('F13', 'Every permission switch reaches the APK, and off means off', async () => {
    await example(); const want = { camera: 'CAMERA', mic: 'RECORD_AUDIO', geo: 'ACCESS_FINE_LOCATION', internet: 'INTERNET' }; const ids = Object.keys(want).filter((i) => $(i)); ok(ids.length === 4, 'switches found: ' + ids);
    const build = async (on) => { ids.forEach((i) => set(i, on)); await wait(150); $('doneDlg').close(); $('buildBtn').click(); await until(() => $('doneDlg').open, 20000); const [a] = await saves(() => $('doneDl').click()); $('doneX').click(); $('apkInfo').textContent = ''; give('apkCheck', [['p.apk', a.data]]); await until(() => /Permissions|com\./.test(text('apkInfo')), 6000); await wait(100); return text('apkInfo'); };
    const on = await build(true); for (const i of ids) ok(new RegExp('\\b' + want[i] + '\\b').test(on), i + ' is missing: ' + on); const off = await build(false); for (const i of ids) ok(!new RegExp('\\b' + want[i] + '\\b').test(off), i + ' stayed: ' + off); set('internet', true);
  });
  await T('F27', 'Finished window: summary, report, code', async () => {
    if ($('reopenDone').hidden) { await example(); $('buildBtn').click(); await until(() => $('doneDlg').open, 20000); $('doneX').click(); await wait(100); }
    $('reopenDone').click(); ok(await until(() => $('doneDlg').open, 3000), 'window did not open'); H.copied.length = 0; $('doneSummary').click(); await wait(150); ok(/com\.acme\.real/.test(H.copied[0] || ''), 'summary: ' + H.copied[0]); const [r] = await saves(() => $('doneReport').click()); const j = JSON.parse(td.decode(r.data)); ok(JSON.stringify(j).includes('com.acme.real'), 'report'); $('doneSdk').click(); await wait(100); ok(H.copied.length >= 2 && H.copied.at(-1).length > 100, 'no code copied');
  });
  await T('F17', 'AAB, Play project and Play check', async () => {
    await example(); set('pkg', 'com.acme.real'); const [a] = await saves(() => $('aabBtn').click()); ok((await unzip(a.data)).has('base/manifest/AndroidManifest.xml'), 'AAB'); const [p] = await saves(() => $('playBtn').click()); const m = await unzip(p.data); ok([...m.keys()].some((k) => /build\.gradle/.test(k)) && [...m.keys()].some((k) => /\.java$|\.kt$/.test(k)), 'Play project: ' + [...m.keys()].slice(0, 5)); $('playChkBtn').click(); ok(await until(() => text('playRep').length > 60, 10000), 'no Play report'); return m.size + ' files';
  });
  const LAUNCH = [['windows', 'exe', (b) => head(b, 2).join() === '77,90'], ['windows', 'zip', async (b) => [...(await unzip(b)).keys()].some((k) => /\.exe$/.test(k))], ['windows', 'msix', async (b) => (await unzip(b)).has('AppxManifest.xml')], ['macos', 'dmg', (b) => has(b.subarray(-512), 'koly')], ['macos', 'app', async (b) => [...(await unzip(b)).keys()].some((k) => /_CodeSignature/.test(k))], ['linux', 'deb', (b) => has(b.subarray(0, 8), '!<arch>')], ['linux', 'tar', (b) => b[0] === 31 && b[1] === 139], ['android', 'aab', async (b) => (await unzip(b)).has('BundleConfig.pb')], ['ios', 'kit', async (b) => [...(await unzip(b)).keys()].some((k) => k === 'project.yml' || k === 'WebApp.swift')], ['ios', 'pwa', async (b) => [...(await unzip(b)).keys()].some((k) => /webmanifest|manifest/.test(k))], ['web', 'pwa', async (b) => (await unzip(b)).has('sw.js')]];
  for (const [p, f, check] of LAUNCH) await T(`F18-22 ${p}:${f}`, 'Platform card button', async () => {
    await example(); const card = document.querySelector(`.bl-card[data-target=${p}]`); const [s] = await saves(() => card.querySelector(`[data-build=${f}]`).click()); ok(s, 'nothing saved: ' + card.querySelector('.bl-status').textContent); ok(await check(s.data), 'wrong contents'); await until(() => $('buildLauncher').getAttribute('aria-busy') === 'false'); ok(card.querySelector('.bl-status.good'), 'status: ' + card.querySelector('.bl-status').textContent); return `${s.name} ${s.data.length}`;
  });
  await T('F21b', 'Check a .dmg file', async () => { await example(); const [s] = await saves(() => $('dmgBtn').click()); await wait(500); give('dmgChk', [[s.name, s.data]]); ok(await until(() => /The \.dmg is sound/.test(text('log')), 6000), 'verdict: ' + text('log').slice(-250)); const bad = s.data.slice(); bad[bad.length >> 1] ^= 255; give('dmgChk', [[s.name, bad]]); ok(await until(() => /did not pass|Could not check/.test(text('log')), 6000), 'a damaged file passed'); });
  await T('F20b', 'Classic desktop buttons', async () => { await example(); const got = []; for (const b of ['exeBtn', 'linuxBtn', 'debBtn', 'macBtn', 'iosPwa', 'iosKit', 'msixBtn', 'exeZipBtn']) { const [s] = await saves(() => $(b).click(), 1, 12000); ok(s, b + ' saved nothing: ' + text('log').slice(-200)); got.push(s.name); await until(() => !$(b).disabled); await wait(150); } return got.length + ' files'; });
  await T('F20c', 'Home Screen app works in a subfolder', async () => {
    $('clearBtn').click(); await wait(200); give('inFiles', [['index.html', PAGE.replace('</head>', '<link rel="stylesheet" href="/s.css"></head>') + '<script src="/a.js"></script></body></html>'], ['s.css', 'p{color:red}'], ['a.js', '1']]); ok(await until(() => hasFile('s.css'), 5000), 'files were not listed'); set('appName', 'Sub'); set('pkg', 'com.acme.sub');
    const [s] = await saves(() => $('iosPwa').click()); const h = td.decode((await unzip(s.data)).get('index.html')); ok(h.includes('href="./s.css"') && h.includes('src="./a.js"'), 'paths still start with "/": ' + h.slice(0, 400)); await until(() => !$('iosPwa').disabled);
    give('inFiles', [['a.js', 'history.pushState({}, "", "/x")']]); await wait(500); const [r] = await saves(() => $('iosPwa').click()); ok(td.decode((await unzip(r.data)).get('README-iOS.txt')).includes('not a subfolder'), 'no note about the root'); await until(() => !$('iosPwa').disabled); $('clearBtn').click(); await wait(200);
  });
  await T('F23', 'Store assets, listing text, screenshots', async () => {
    await example(); const [s] = await saves(() => $('storeBtn').click()); const m = await unzip(s.data); const g = [...m.keys()].find((k) => /1024x500|feature/i.test(k)); ok(g, 'no feature graphic: ' + [...m.keys()].slice(0, 8)); $('storePv').click(); ok(await until(() => $('spDlg').open, 6000), 'store preview'); $('spClose').click();
    $('xsOpen').click(); await wait(300); ok($('xsDlg').open, 'store studio'); const [f] = await saves(() => $('xsFeat').click()); eq(size(f.data), [1024, 500], 'feature graphic'); const [i] = await saves(() => $('xsLetter').click()); eq(size(i.data), [512, 512], 'letter icon'); $('xsX').click();
    const inp = $('promoIn'); if (inp) { give('promoIn', [['s.png', await png(1080, 1920, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); }), 'image/png']]); await wait(500); const [z] = await saves(() => $('promoMake').click()); ok((await unzip(z.data)).size, 'no screenshots'); } return m.size + ' assets';
  });
  await T('F23b', 'Listing writer and listing ZIP', async () => {
    await example(); H.asked.length = 0; set('swWhat', 'Count taps for walks and reps'); set('swFeat', 'Remembers the number\nWorks offline'); $('swGo').click(); await wait(400); ok($('swTitle').value && $('swShort').value && $('swFull').value.length > 40, 'nothing written: ' + text('swMsg')); const [s] = await saves(() => $('swSave').click()); ok(s.data.length > 100, 'empty listing'); const [z] = await saves(() => $('swZip').click(), 1, 5000); ok(z, 'swZip: ' + text('swMsg')); return $('swTitle').value;
  });
  await T('F23c', 'Screenshots from my app', async () => { await example(); $('asOpen').click(); await wait(1500); ok($('asDlg').open, 'did not open'); $('asSnap').click(); ok(await until(() => !$('asZip').disabled, 10000), 'no screenshot: ' + $('asDlg').textContent.slice(-200)); const [z] = await saves(() => $('asZip').click()); const m = await unzip(z.data); ok([...m.keys()].some((k) => /\.png$/.test(k)), 'no PNG'); $('asClose').click(); return [...m.keys()].join(); });
  await T('F24', 'Live preview and its error list', async () => {
    $('clearBtn').click(); await wait(200); give('inFiles', [['index.html', PAGE + '<p id="x">0</p><script src="a.js"><\/script></body></html>'], ['a.js', 'document.getElementById("x").textContent="ran";setTimeout(()=>{throw new Error("boom-42")},50)']]); await wait(300); $('pvBtn').click();
    ok(await until(() => /boom-42/.test($('pv').textContent + text('log')), 8000), 'the page error was not reported'); set('pvSize', [...$('pvSize').options].find((o) => /\d/.test(o.textContent)).value); await wait(300); const f = $('pv').querySelector('iframe'); const w = f.style.width; $('pvRot').click(); await wait(400); ok(w && w !== $('pv').querySelector('iframe').style.width, 'did not turn'); $('pvReload').click(); await wait(300); $('pvClose').click(); await wait(150); ok($('pv').hidden || !$('pv').offsetParent, 'preview stayed open');
  });
  await T('F25', 'Check files, fix problems, undo, placeholders', async () => {
    $('clearBtn').click(); await wait(200); give('inFiles', [['index.html', PAGE + '<img src="/Img/Logo one.PNG"><a href="about.html">a</a><script src="/app.js"><\/script></body></html>'], ['app.js', 'let a = ;']]); await wait(300); window.h2aGo('build'); await wait(150); $('checkBtn').click(); ok(await until(() => /about\.html/.test(document.body.textContent) && /app\.js/.test(text('log') + document.body.innerText), 8000), 'problems not found');
    const l = document.body.innerText; ok(/syntax|unexpected|does not run|error/i.test(l), 'broken script not reported'); $('fixBtn').click(); await wait(1200); $('entryEdit').click(); await wait(300); ok(!/src="\/app\.js"/.test($('fedit').querySelector('textarea').value), 'root path not fixed'); $('feClose').click(); $('addPages').click(); await until(() => hasFile('about.html'), 5000); ok(hasFile('about.html'), 'placeholder page not added: ' + paths());
  });
  await T('F26', 'Log, retry, cancel and history', async () => {
    $('clearBtn').click(); await wait(200); $('exampleBtn').click(); await wait(400); set('pkg', 'com.acme.real'); $('buildBtn').click(); await wait(0); $('bcCancel').click(); await wait(1500); const cancelled = /cancel/i.test(text('log')); $('doneDlg').close(); $('bcRetry').click(); ok(await until(() => $('doneDlg').open, 20000), 'retry did not build'); $('doneX').click();
    H.copied.length = 0; $('logCopy').click(); await wait(100); ok((H.copied[0] || '').length > 40, 'log not copied'); const [s] = await saves(() => $('logSave').click()); ok(s.data.length > 40, 'log not saved'); return 'cancel seen: ' + cancelled;
  });
  await T('F28', 'Privacy policy generator and checklists', async () => {
    $('guideBtn').click(); await wait(200); set('gpApp', 'Real App'); set('gpDev', 'Acme'); set('gpMail', 'a@example.com'); $('gpMatch').click(); await wait(200); ok(/Acme/.test($('gpOut').value) && /Real App/.test($('gpOut').value), 'policy lacks the names'); const [p] = await saves(() => $('gpPage').click()); ok(has(p.data, '<html') && has(p.data, 'Acme'), 'policy page'); for (const t of $('gtabs')?.querySelectorAll('button') || []) { t.click(); await wait(30); ok([...$('guideDlg').querySelectorAll('article')].filter((a) => !a.hidden).length === 1, 'tab ' + t.textContent); }
  });
  await T('F29', 'Built-in self-test', async () => { $('testBtn').click(); ok(await until(() => /passed|failed/i.test(text('testRes')), 70000), 'did not finish'); ok(/All \d+ checks passed/.test(text('testRes')), text('testRes')); return text('testRes'); });
  await T('F29b', 'Test all outputs, option test', async () => { await example(); set('pkg', 'com.acme.real'); $('selfTestBtn').click(); ok(await until(() => /pass|fail|\d+ of \d+|ready/i.test(text('selfTestOut')) && !$('selfTestBtn').disabled, 45000), 'did not finish'); ok(!/FAIL|✗|failed: [1-9]/.test(text('selfTestOut')), text('selfTestOut')); return text('selfTestOut').slice(0, 160); });
  await T('F30', 'Agent kit holds a standalone builder', async () => { const [s] = await saves(() => $('kitBtn').click()); ok(s, 'nothing saved ' + H.asked.at(-1)); const m = await unzip(s.data); for (const n of ['html2apk_mcp.py', 'html-to-apk.html', 'setup.py', '.mcp.json', 'README.txt']) ok(m.has(n), n + ' is missing'); window.__kit = s.data; return m.size + ' files, ' + s.data.length + ' B'; });
  await T('F31', 'Check everything, duplicates, picks', async () => { await example(); $('dupBtn').click(); await wait(500); $('allCheckBtn').click(); await wait(2500); const [s] = await saves(() => $('allZipBtn').click(), 1, 30000); ok(s, 'Everything (.zip) saved nothing'); return s.name; });
  await T('F32', 'Studio: analyzer, builds, report, SBOM, history', async () => {
    await example(); const root = $('universalBuilderRoot'); const boxes = [...root.querySelectorAll('input[type=checkbox]')].slice(0, 6); boxes.forEach((b) => { if (!b.checked) b.click(); }); const n = H.saved.length; btn('Build selected', root).click(); await until(() => H.saved.length >= n + 6, 30000); await wait(500); eq(H.saved.length - n, 6, 'files from six platforms');
    const rep = await saves(() => btn('Build report', root).click(), 2); ok(rep.some((x) => JSON.parse.length && /report/.test(x.name)), 'report'); const [b] = await saves(() => btn('Parts list (SBOM)', root).click()); eq(JSON.parse(td.decode(b.data)).bomFormat, 'CycloneDX', 'SBOM'); const [d] = await saves(() => btn('Diagnostic file', root).click()); JSON.parse(td.decode(d.data)); btn('Inspect project', root).click(); await wait(200); btn('History', root).click(); await wait(300); ok(/success/i.test(root.innerText), 'history is empty');
  });
  await T('N01', 'Command palette and keyboard', async () => {
    const key = (o) => document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...o })); key({ key: 'k', code: 'KeyK', metaKey: true, ctrlKey: true }); key({ key: 'k', code: 'KeyK', ctrlKey: true }); await wait(150); if ($('uabCmdOverlay').hidden) $('uabCmdBtn').click(); await wait(100); ok(!$('uabCmdOverlay').hidden, 'palette did not open'); set('uabCmdInput', 'signing'); $('uabCmdInput').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(300); ok($('uabCmdOverlay').hidden, 'palette did not close'); key({ key: '¡', code: 'Digit1', altKey: true }); await wait(200); ok($('exampleBtn').offsetParent, 'Option+1 did not open Files'); key({ key: '¢', code: 'Digit4', altKey: true }); await wait(200); ok($('buildLauncher').offsetParent, 'Option+4 did not open Build');
  });
  await T('N02', 'Coming back after the window was hidden', async () => {
    let hidden = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden }); const flip = (v) => { hidden = v; document.dispatchEvent(new Event('visibilitychange')); };
    try {
      flip(true); let ticks = 0; let seen = 0; const d = document.createElement('div'); document.body.append(d); const mo = new MutationObserver((l) => { seen += l.length; }); mo.observe(d, { childList: true }); const iv = setInterval(() => { ticks++; }, 300);
      d.append('x'); await wait(500); eq([ticks, seen], [0, 0], 'work done while hidden'); flip(false); await wait(100); clearInterval(iv); mo.disconnect(); d.remove(); ok(ticks >= 1 && seen === 1, `${ticks} ticks, ${seen} changes 0.1 s after coming back`);
    } finally { const own = Object.getOwnPropertyDescriptor(document, "hidden"); if (own) Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); }
  });
  await T('N03', 'Steps: Next, Back and done marks', async () => {
    await example(); window.h2aGo('files'); await wait(150); const at = () => document.documentElement.dataset.uabView; for (const v of ['details', 'key', 'build']) { $('uabNext').click(); await wait(150); eq(at(), v, 'Next'); }
    ok(!$('uabNext').offsetParent, 'Next is still shown on the last step'); window.h2aGo('key'); await wait(150); btn('Back', $('uabNextBar')).click(); await wait(150); eq(at(), 'details', 'Back');
  });
  await T('N04', 'Settings has its own page', async () => {
    window.h2aGo('settings'); await wait(150); ok($('setCard').offsetParent, 'Settings is not shown'); ok(!$('drop').offsetParent && !$('buildLauncher').offsetParent && !$('universalBuilderRoot').offsetParent, 'other sections are shown too');
    ok(document.querySelector('#setCard .uab-plat-pill'), 'interface style is missing'); const row = [...document.querySelectorAll('#setCard .setRow')].find((x) => /^.?Features/.test(x.textContent)); row.click(); await wait(900); ok($('promo').offsetParent, 'Features opened nothing'); window.h2aGo('files');
  });
  await T('N05', 'Side panel shows the app and its checklist', async () => {
    await example(); window.h2aGo('details'); await wait(300); if (innerWidth < 1180) return 'window too narrow for the panel'; const p = $('uabInspector'); ok(p.offsetParent || p.getClientRects().length, 'panel hidden'); set('appName', 'Panel Test'); set('pkg', 'com.acme.panel'); await until(() => /Panel Test/.test(p.innerText) && /com\.acme\.panel/.test(p.innerText), 3000); ok(/Panel Test/.test(p.innerText), 'name not mirrored'); ok(/com\.acme\.panel/.test(p.innerText), 'package not mirrored');
    $('inspRun').click(); ok(await until(() => p.querySelector('iframe'), 8000), 'preview did not start in the panel');
  });
  await T('N06', 'Finished apps save files on Android and iPhone', async () => {
    // A page of its own plays the phone: the script must be there before anything else runs
    const phone = async (before) => {
      const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:-900px;width:400px;height:600px'; document.body.append(f); const w = f.contentWindow; w.got = [];
      const set2 = (o, k, value) => Object.defineProperty(o, k, { value, configurable: true, writable: true }); before(w, set2);
      const s = w.document.createElement('script'); s.textContent = SaveKit.SCRIPT; w.document.head.append(s);
      const link = (h, n) => { const a = w.document.createElement('a'); a.href = h; a.download = n; a.click(); };
      for (const n of ['one.txt', 'two.txt']) { const u = w.URL.createObjectURL(new w.Blob([n])); link(u, n); w.URL.revokeObjectURL(u); }
      link('data:text/csv;base64,YSwx', 'data.csv'); link('data:text/plain,%C3%A9', 'e.txt'); return { w, f };
    };
    const want = [['one.txt', 7], ['two.txt', 7], ['data.csv', 3], ['e.txt', 2]];
    const parts2 = {}; const a = await phone((w, set2) => {
      set2(w.navigator, 'share', undefined); set2(w.navigator, 'canShare', undefined);
      w.AndroidApp = { begin(id, name) { parts2[id] = [name, 0]; }, chunk(id, b) { parts2[id][1] += atob(b).length; }, end(id) { w.got.push(parts2[id]); }, fail() { w.got.push('failed'); }, share(t, x) { w.got.push(x); } };
    });
    ok(await until(() => a.w.got.length >= 4, 5000), `Android saved ${a.w.got.length} of 4`); eq(a.w.got, want, 'Android');
    await a.w.navigator.share({ files: [new a.w.File(['12'], 'shared.pdf')] }); await a.w.navigator.share({ text: 'hi', url: 'https://x.y' }); eq(a.w.got.slice(4), [['shared.pdf', 2], 'hi\nhttps://x.y'], 'Android share'); a.f.remove();
    let tapped = false; const i = await phone((w, set2) => {
      set2(w.navigator, 'standalone', true); set2(w.navigator, 'canShare', (d) => Boolean(d.files));
      set2(w.navigator, 'share', async (d) => { if (!tapped) throw new w.DOMException('needs a tap', 'NotAllowedError'); for (const x of d.files) w.got.push([x.name, x.size]); });
    });
    ok(await until(() => /e\.txt/.test(i.w.document.getElementById('uabSaved')?.textContent || ''), 4000), 'iPhone: no Save or share bar'); tapped = true;
    i.w.document.querySelector('#uabSaved button').click(); await wait(100); eq(i.w.got, want, 'iPhone'); ok(!i.w.document.getElementById('uabSaved'), 'iPhone: the bar stayed'); i.f.remove();
  });
  window.__features = R;
})();
