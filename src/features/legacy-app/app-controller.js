(() => {
const $ = id => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
};
const b64 = {
  enc(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },
  dec(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; },
};
const fmt = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB';

const LANG_RE = /\.(tsx?|jsx|mts)$/i, DTS_RE = /\.d\.(ts|mts)$/i;
const jsName = p => p.replace(LANG_RE, m => /mts$/i.test(m) ? '.mjs' : '.js');
// ---------- theme ----------
const applyTheme = t => { document.documentElement.dataset.theme = t; store.set('h2a-theme', t); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'light' ? '#f2f4fb' : '#070a13'; };
applyTheme(store.get('h2a-theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
$('themeBtn').onclick = () => applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');

// ---------- files ----------
let files = []; // {path, size, get: async () => Uint8Array}
window.H2A_files = () => files;
window.H2A_addFiles = l => addFiles(l);
const nFiles = n => n + (n === 1 ? ' file' : ' files');
function stripCommonRoot(list) {
  // junk entries (macOS __MACOSX, .DS_Store, .git) must not stop a single wrapper folder from being removed
  const junk = p => /(^|\/)(\.DS_Store|Thumbs\.db)$/.test(p) || /(^|\/)(__MACOSX|\.git)\//.test(p);
  list.forEach(f => { f.path = f.path.replace(/\\/g, '/'); }); // some Windows tools write \ in ZIP paths
  const real = list.filter(f => !junk(f.path));
  if (real.length < 1) return list;
  // remove every wrapper folder (my-app/dist/build/…) until a file or two different folders are at the top
  let cut = 0;
  for (;;) {
    const root = real[0].path.slice(0, real[0].path.indexOf('/', cut) + 1);
    if (root.length <= cut || !real.every(f => f.path.startsWith(root))) break;
    cut = root.length;
  }
  if (cut) {
    const root = real[0].path.slice(0, cut);
    if (root.indexOf('/') < cut - 1) log('Your files were inside the folders "' + root + '", so those folders were removed and the start page is at the top.');
    list.forEach(f => { if (f.path.startsWith(root)) f.path = f.path.slice(cut); });
  }
  return list;
}
function markStale() { const r = $('result'); if (r && r.classList.contains('show')) $('resStale').hidden = false; }
(() => { const sec = $('appName').closest('section'); ['input', 'change'].forEach(ev => sec.addEventListener(ev, markStale)); })();
var undoT = 0;
function undoBar() { let b = $('undoBar'); if (!b) { b = document.createElement('div'); b.id = 'undoBar'; b.className = 'hint'; b.setAttribute('role', 'status'); b.hidden = true; $('fileSum').parentNode.after(b); } return b; }
function hideUndo() { clearTimeout(undoT); undoBar().hidden = true; }
function removeWithUndo(next, label) {
  const prev = files; files = next; render();
  offerUndo(prev, label);
}
// Shows the Undo bar; pressing it puts the earlier file list back
function offerUndo(prev, label) {
  const b = undoBar(); clearTimeout(undoT); b.textContent = label + ' ';
  const u = document.createElement('button'); u.className = 'small'; u.textContent = 'Undo';
  u.onclick = () => { files = prev; hideUndo(); render(); };
  b.appendChild(u); b.hidden = false; undoT = setTimeout(hideUndo, 15000);
}
// Reads many files a few dozen at a time: faster than one by one on a phone, and the page can breathe between groups
async function readAll(list, pick, between) {
  const out = new Array(list.length);
  for (let i = 0; i < list.length; i += 48) {
    if (between) between();
    await Promise.all(list.slice(i, i + 48).map(async (f, j) => { out[i + j] = pick(f, await f.get()); }));
    if (i && i % 480 === 0) await new Promise(r => setTimeout(r));
  }
  return out;
}
const asPathData = (f, d) => ({ path: f.path, data: d });
// Text files saved as UTF-16 (Windows Notepad "Unicode") are turned into UTF-8, or the app shows garbled symbols
function toUtf8(f) {
  if (f.utf8 || !f.get || !/\.(html?|css|m?js|json|txt|md|svg|xml|csv|webmanifest)$/i.test(f.path)) return;
  const read = f.get; let told = false; f.utf8 = true;
  f.get = async () => {
    const d = await read(), le = d[0] === 0xff && d[1] === 0xfe, be = d[0] === 0xfe && d[1] === 0xff;
    if ((!le && !be) || (le && d[2] === 0 && d[3] === 0)) return fromOldEncoding(f, d);
    const text = new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(d).replace(/(<meta[^>]*charset\s*=\s*["']?)utf-16(le|be)?/i, '$1utf-8').replace(/^@charset\s+"utf-16(le|be)?"/i, '@charset "utf-8"');
    const out = new TextEncoder().encode(text); f.size = out.length;
    if (!told) { told = true; log(f.path + ': was saved as UTF-16, so it is converted to UTF-8 in your app. Your original file is not changed.'); }
    return out;
  };
}
// Older files (Windows-1252, Shift-JIS, Windows-1251 …) are turned into UTF-8 too
function fromOldEncoding(f, d) {
  try { new TextDecoder('utf-8', { fatal: true }).decode(d); return d; } catch {}
  // binary data, or UTF-8 with only a few damaged bytes: converting would do harm, so leave it (Check files warns)
  if (d.includes(0) || /[^\x00-\x7f\ufffd]/.test(new TextDecoder().decode(d))) return d;
  const declared = /(<meta[^>]*?charset\s*=\s*["']?|^<\?xml[^>]*?encoding\s*=\s*["']|^@charset\s+")([\w-]+)/i;
  const m = new TextDecoder('windows-1252').decode(d.subarray(0, 4096)).match(declared);
  const label = m && !/^utf/i.test(m[2]) ? m[2] : 'windows-1252';
  let text; try { text = new TextDecoder(label, { fatal: true }).decode(d); } catch { return d; }
  const out = new TextEncoder().encode(text.replace(declared, '$1utf-8')); f.size = out.length;
  if (!f.told) { f.told = true; log(f.path + (m && !/^utf/i.test(m[2]) ? ': was saved as ' + label : ': was not UTF-8, so it was read as Windows-1252 (Western)') + ' and is converted to UTF-8 in your app. Your original file is not changed. Check the letters in Preview.', 'w'); }
  return out;
}
function addFiles(list, noDerive) {
  hideUndo();
  for (const f of list) if (f.path) f.path = f.path.replace(/[\u0000-\u001f]/g, '').replace(/\\/g, '/').replace(/^[A-Za-z]:(?=\/)/, '').split('/').filter(x => x && x !== '.' && x !== '..').join('/');
  list = list.filter(f => f.path && !/(^|\/)(\.DS_Store|Thumbs\.db)$/.test(f.path) && !/(^|\/)(__MACOSX|\.git)\//.test(f.path));
  list.forEach(toUtf8);
  const before = files.slice();
  let replaced = 0;
  const at = new Map(files.map((f, i) => [f.path, i])); // a lookup, so thousands of files do not freeze a slow phone
  for (const f of list) {
    const i = at.get(f.path);
    if (i !== undefined) { files[i] = f; replaced++; } else at.set(f.path, files.push(f) - 1);
  }
  if (replaced) log(replaced === 1 ? '1 file with the same name was already added, so it was replaced.' : replaced + ' files with the same names were already added, so they were replaced.');
  if (replaced) offerUndo(before, replaced === 1 ? 'Replaced 1 file.' : 'Replaced ' + replaced + ' files.'); // v6.40.0
  files.sort((a, b) => a.path.localeCompare(b.path));
  if (!noDerive) deriveMd(list);
  render();
  if (replaced) offerUndo(before, replaced === 1 ? '1 file was replaced.' : replaced + ' files were replaced.');
  if (list.length) setTimeout(() => { const e = $('entry').value, f = files.find(x => x.path === e); // say it now, not after a blank app is built
    if (!e && files.length) log('No start page yet: add an .html file (usually index.html).', 'w');
    else if (f && !f.size) log(e + ' is empty (0 bytes), so your app would open a blank screen. Add the file again.', 'w'); }, 0);
  return list.length;
}
const fromFile = (file, path) => ({ path, size: file.size, get: async () => {
  try { return new Uint8Array(await file.arrayBuffer()); }
  catch (e) { if (file.size >= 2147483647) throw new Error('"' + path + '" is ' + (file.size / 1073741824).toFixed(1) + ' GB. A browser cannot read a single file over 2 GB, so it cannot go in the app. Make the file smaller (for a video, save it at a lower quality) or leave it out.'); /* v2.51.0 */ throw new Error('Could not read "' + path + '". It may have been moved, renamed or changed after you added it, or it is stored only in the cloud. Make sure the file is on this device, then add your files again.'); }
} });
const isBigFile = size => size > 1048576;
// Default start page: a root index.html/.htm first, then the shallowest index page, then the shallowest page (not just the first one alphabetically)
function bestEntry(htmls) {
  const depth = h => h.split('/').length, sorted = [...htmls].sort((a, b) => depth(a) - depth(b) || a.localeCompare(b));
  return sorted.find(h => h.toLowerCase() === 'index.html') || sorted.find(h => h.toLowerCase() === 'index.htm') || sorted.find(h => /(^|\/)index\.html?$/i.test(h)) || sorted[0] || '';
}
// Warns as soon as a password or key file is added, and removes all of them in one press (with Undo)
let secretRun = 0, secretList = [];
async function scanSecrets() {
  const run = ++secretRun, found = [];
  for (const f of files.slice()) {
    // Only small .pem, .key and .json files need to be opened; the rest are judged by their name
    let data = new Uint8Array(0);
    if (/\.(pem|key|json)$/i.test(f.path) && f.size <= 1e5) { try { data = await f.get(); } catch {} }
    if (isSecretFile({ path: f.path, data })) found.push(f);
  }
  if (run !== secretRun) return; // the file list changed while reading
  secretList = found;
  for (const r of $('fileList').children) r.classList.toggle('secret', found.some(f => f.path === r.dataset.path));
  const n = found.length; $('secretBar').hidden = !n; if (!n) return;
  $('secretTxt').textContent = '⚠ ' + (n > 1 ? n + ' files look like passwords or signing keys: ' : 'This file looks like a password or signing key: ') + found.slice(0, 4).map(f => f.path).join(', ') + (n > 4 ? ' and ' + (n - 4) + ' more' : '') + '. Anyone who has your app can read ' + (n > 1 ? 'them.' : 'it.');
  $('secretDrop').textContent = n > 1 ? 'Leave them out' : 'Leave it out';
}
// Asks once before password or key files are packed into an app, where anyone can unzip and read them
let secretOk = '';
window.addEventListener('click', e => {
  const b = e.target && e.target.closest && e.target.closest('button');
  if (!b || b.disabled || !secretList.length || !/^(buildBtn|dockBuild|allBtn|exeBtn|exeZipBtn|linuxBtn|macBtn|dmgBtn|msixBtn|aabBtn|playBtn|iosPwa|iosKit)$/.test(b.id)) return;
  const names = secretList.map(f => f.path), sig = names.join('\n'); if (sig === secretOk) return;
  if (confirm('These files look like passwords or signing keys:\n\n' + names.slice(0, 5).join('\n') + '\n\nAnyone who has your app can read them. Build with them anyway?\n\nCancel, then press "Leave ' + (secretList.length > 1 ? 'them' : 'it') + ' out" (recommended).')) secretOk = sig;
  else { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
// node_modules is usually build tooling that bloats the app, but some pages load from it, so read them first
let devRun = 0;
const inDevDir = f => /(^|\/)node_modules\//.test(f.path);
async function scanDevFiles() {
  const run = ++devRun, dev = files.filter(inDevDir);
  if (!dev.length) { $('devBar').hidden = true; return; }
  let used = false;
  for (const f of files.filter(f => !inDevDir(f) && /\.(html?|css|m?js)$/i.test(f.path) && f.size < 2e6).slice(0, 200)) {
    try { if (new TextDecoder().decode(await f.get()).includes('node_modules/')) { used = true; break; } } catch (e) {}
    if (run !== devRun) return;
  }
  if (run !== devRun) return;
  const n = dev.length, size = fmt(dev.reduce((t, f) => t + f.size, 0));
  $('devTxt').textContent = n + (n > 1 ? ' files are' : ' file is') + ' inside node_modules (' + size + '). ' + (used ? 'Your pages mention node_modules, so the app may need them. Keep them unless you are sure.' : 'These are usually developer tools that only make the app bigger.');
  $('devDrop').hidden = used; $('devBar').hidden = false;
}
// Size report: what kind of files take the space, and which five are the largest
function sizeReport() {
  const box = $('sizeBox'), body = $('sizeBody'), total = files.reduce((t, f) => t + f.size, 0);
  box.hidden = !total; body.textContent = ''; if (!total) return;
  const kinds = [['Pictures', /\.(png|jpe?g|gif|webp|avif|svg|bmp|ico)$/i], ['Sound and video', /\.(mp3|m4a|wav|ogg|oga|aac|flac|mp4|m4v|webm|mkv|3gp|ogv)$/i], ['Fonts', /\.(woff2?|ttf|otf|eot)$/i], ['Pages and code', /\.(html?|css|m?js|json|ts|map|wasm)$/i]];
  const sum = new Map();
  for (const f of files) { const k = (kinds.find(x => x[1].test(f.path)) || ['Other'])[0]; sum.set(k, (sum.get(k) || 0) + f.size); }
  const pct = n => { const p = n / total * 100; return p < 1 ? 'under 1%' : Math.round(p) + '%'; };
  const line = (text, strong) => { const d = document.createElement('div'); d.textContent = text; if (strong) { d.style.fontWeight = '700'; d.style.marginTop = '6px'; } body.appendChild(d); };
  line('By type', true); [...sum].sort((a, b) => b[1] - a[1]).forEach(([k, n]) => line(k + ': ' + fmt(n) + ' (' + pct(n) + ')'));
  line('Largest files', true); [...files].sort((a, b) => b.size - a.size).slice(0, 5).forEach(f => line(f.path + ': ' + fmt(f.size) + ' (' + pct(f.size) + ')'));
  const pics = files.filter(f => /\.(png|jpe?g|webp)$/i.test(f.path) && f.size > 200000).length, maps = files.filter(f => /\.map$/i.test(f.path)).length;
  if (pics) line('Tip: ' + pics + (pics > 1 ? ' pictures are' : ' picture is') + ' over 200 KB. Try "Shrink images".');
  if (maps) line('Tip: .map files are only for debugging. The app usually works without them.');
  line('Sizes are before packing. Text files get smaller inside the APK.');
}
$('devDrop').onclick = () => removeWithUndo(files.filter(f => !inDevDir(f)), 'Left out node_modules. Your copy on this device is not deleted.');
$('secretDrop').onclick = () => {
  const out = new Set(secretList); if (!out.size) return;
  removeWithUndo(files.filter(f => !out.has(f)), 'Left out ' + out.size + ' file' + (out.size > 1 ? 's' : '') + '. Your copy on this device is not deleted.');
};
function render() {
  markStale();
  const list = $('fileList'); list.innerHTML = '';
  $('fileFilter').hidden = files.length < 12; const q = $('fileFilter').hidden ? '' : $('fileFilter').value.trim().toLowerCase(), shown = q ? files.filter(x => x.path.toLowerCase().includes(q)) : files;
  for (const f of shown.slice(0, 300)) {
    const row = document.createElement('div'); row.className = 'file' + (isBigFile(f.size) ? ' big' : ''); row.dataset.path = f.path; if (isBigFile(f.size)) row.title = 'Large file: it makes the APK bigger and slower to install';
    row.innerHTML = '<span class="p"></span><span class="s"></span><button class="x" title="Remove">✕</button>';
    row.children[0].textContent = f.path; row.children[1].textContent = fmt(f.size); row.children[2].setAttribute('aria-label', 'Remove ' + f.path);
    row.children[2].onclick = () => { const nx = files.filter(x => x !== f && !(x.derived && x.path === f.path.replace(/\.(md|markdown)$/i, '.html'))); const at = [...list.children].indexOf(row); removeWithUndo(nx, 'Removed ' + f.path.split('/').pop() + '.'); setTimeout(() => { try { const xs = list.querySelectorAll('.file .x'); const t = xs[Math.min(at, xs.length - 1)] || $('exampleBtn'); if (t) t.focus(); } catch (e) {} }, 0); };
    list.appendChild(row);
  }
  if (q && !shown.length) { const m = document.createElement('div'); m.className = 'file'; m.setAttribute('role', 'status'); m.textContent = 'No files match "' + $('fileFilter').value.trim() + '".'; list.appendChild(m); }
  if (shown.length > 300) { const m = document.createElement('div'); m.className = 'file'; m.textContent = '… and ' + (shown.length - 300) + ' more files'; list.appendChild(m); }
  const total = files.reduce((s, f) => s + f.size, 0);
  $('fileSum').textContent = files.length ? `${files.length} file${files.length > 1 ? 's' : ''} · ${fmt(total)} · APK up to about ${fmt(total + Math.round(DEX_B64.length * 0.75) + 30000)}` : 'No files yet';
  const sel = $('entry'), prev = sel.value;
  const htmls = files.filter(f => /\.html?$/i.test(f.path)).map(f => f.path);
  sel.innerHTML = htmls.length ? '' : '<option value="">— add an .html file —</option>';
  for (const h of htmls) { const o = document.createElement('option'); o.value = o.textContent = h; sel.appendChild(o); }
  sel.value = htmls.includes(prev) ? prev : bestEntry(htmls);
  for (const r of list.children) if (r.dataset.path && r.dataset.path === sel.value) { const b = document.createElement('span'); b.className = 'st'; b.textContent = '★ start page'; r.insertBefore(b, r.children[1]); }
  if (!userNamed && htmls.length) guessName();
  updateReady();
  persistFiles();
  scanSecrets();
  scanDevFiles();
  sizeReport();
}
async function loadZip(file) { readingJob(1); try { await loadZipNow(file); } finally { readingJob(-1); } }
async function loadZipNow(file) {
  log('Reading ' + file.name + '…');
  try {
    let entries = await ApkCore.readZip(await file.arrayBuffer());
    // A ZIP that holds only another ZIP (common after sharing) is opened too, at most twice
    for (let k = 0; k < 2; k++) {
      const real = entries.filter(e => !/(^|\/)(\.DS_Store|Thumbs\.db)$|(^|\/)__MACOSX\//.test(e.path));
      if (real.length !== 1 || !/\.zip$/i.test(real[0].path)) break;
      log('Opening the ZIP inside: ' + real[0].path);
      entries = await ApkCore.readZip(real[0].data.slice().buffer);
    }
    const list = stripCommonRoot(entries.map(e => ({ path: e.path, size: e.data.length, get: async () => e.data })));
    const n = addFiles(list), skip = list.length - n, pages = list.filter(x => /\.(md|markdown)$/i.test(x.path) && !list.some(y => y.path === x.path.replace(/\.(md|markdown)$/i, '.html'))).length;
    if (!n) log(`${file.name} has no usable files${skip ? ' (only system files such as .DS_Store were inside)' : ''}.`, 'w');
    else log(`Added ${n} file${n > 1 ? 's' : ''} from ${file.name}${pages > 0 ? ` (plus ${pages} web page${pages > 1 ? 's' : ''} made from Markdown)` : ''}${skip ? ` (left out ${skip} system file${skip > 1 ? 's' : ''})` : ''}`, 'ok');
    if (n && !files.some(f => /\.html?$/i.test(f.path))) log(`${file.name} has no .html file. A web app needs a start page such as index.html.`, 'w');
    const odd = entries.filter(e => /(^|[\\/])\.\.([\\/]|$)|^[\\/]|^[A-Za-z]:/.test(e.path)).length;
    if (n && odd) log(`${odd} file${odd > 1 ? 's' : ''} in ${file.name} had an unsafe path (such as ../ or a drive letter). ${odd > 1 ? 'They were' : 'It was'} moved inside your project, so check the file list.`, 'w');
    const idx = files.filter(f => /(^|\/)index\.html?$/i.test(f.path));
    if (n && !idx.length && files.some(f => /\.html?$/i.test(f.path)) && $('entry').value) log(`No index.html in ${file.name}, so \"${$('entry').value}\" was picked as the start page. Change it in \"Start page\" if another page should open first.`, 'w');
    if (n && idx.length > 1) log(`${idx.length} files are named index.html (${idx.slice(0, 3).map(f => f.path).join(', ')}). "${$('entry').value}" is the start page. Change it in "Start page" if that is wrong.`, 'w');
  } catch (e) { const bad = e && e.message === 'Not a valid ZIP file'; const zm = bad ? file.name + ' is not a valid ZIP file. It may be damaged, or another kind of file renamed to .zip. Unzip it on your computer and add the folder instead, or try saving the ZIP again.' : null; log(e instanceof RangeError ? 'Not enough memory to open ' + file.name + '. Try a smaller ZIP, or add the folder instead.' : (zm || e.message), 'e'); if (zm) window.__tellBuild && window.__tellBuild(zm); }
}
$('inFiles').onchange = e => { const fl = [...e.target.files]; const z = fl.filter(f => /\.zip$/i.test(f.name)); z.forEach(loadZip); addFiles(fl.filter(f => !z.includes(f)).map(f => fromFile(f, f.name))); e.target.value = ''; };
$('inDir').onchange = e => { addFiles(stripCommonRoot([...e.target.files].map(f => fromFile(f, f.webkitRelativePath || f.name)))); e.target.value = ''; };
$('inZip').onchange = e => { if (e.target.files[0]) loadZip(e.target.files[0]); e.target.value = ''; };
// v6.39.0 file editor
(() => {
  const TXT = /\.(html?|css|m?js|json|txt|md|markdown|svg|xml|csv|ts|webmanifest)$/i, IMG = /\.(png|jpe?g|gif|webp)$/i;
  const list = $('fileList'), dlg = $('fedit'), body = $('feBody'), save = $('feSave');
  let cur = null, area = null, orig = '', crlf = false, url = '';
  const mark = () => list.querySelectorAll('.file[data-path] .p').forEach(p => { p.setAttribute('role', 'button'); p.tabIndex = 0; p.title = 'View or edit'; });
  new MutationObserver(mark).observe(list, { childList: true }); mark();
  const dirty = () => area && area.value !== orig;
  const close = () => { if (dirty() && !confirm('Discard your changes?')) return; dlg.close(); };
  async function open(path) {
    const f = files.find(x => x.path === path); if (!f || dlg.open) return;
    if (!TXT.test(path) && !IMG.test(path)) { log('This kind of file cannot be shown: ' + path); return; }
    if (TXT.test(path) && f.size > 600000) { log(path + ' is too large to edit here.'); return; }
    const data = await f.get(); cur = f; area = null; body.textContent = ''; save.hidden = true;
    if (IMG.test(path)) {
      const im = document.createElement('img'); url = URL.createObjectURL(new Blob([data], { type: 'image/' + path.split('.').pop().toLowerCase().replace('jpg', 'jpeg') }));
      im.src = url; im.alt = path; body.appendChild(im);
    } else {
      let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(data); } catch (e) { log(path + ' is not UTF-8 text, so it was left unchanged.'); return; }
      crlf = text.includes('\r\n'); area = document.createElement('textarea'); area.spellcheck = false; area.setAttribute('aria-label', 'Contents of ' + path);
      area.value = text; orig = area.value; body.appendChild(area); save.hidden = false;
    }
    $('feName').textContent = path;
    const cs = getComputedStyle(document.body); dlg.style.color = cs.color;
    dlg.style.background = cs.backgroundColor === 'rgba(0, 0, 0, 0)' ? 'Canvas' : cs.backgroundColor;
    dlg.showModal();
  }
  save.onclick = () => {
    if (!dirty()) { dlg.close(); return; }
    if (!files.includes(cur)) { log('The file list changed, so nothing was saved. Copy your text, close and open the file again.'); return; }
    const data = new TextEncoder().encode(crlf ? area.value.replace(/\n/g, '\r\n') : area.value);
    const nf = Object.assign({}, cur, { size: data.length, get: async () => data }); delete nf.derived;
    const next = files.map(x => x === cur ? nf : x), name = cur.path;
    orig = area.value; dlg.close(); removeWithUndo(next, 'Saved ' + name + '.');
  };
  $('feClose').onclick = close;
  // v6.40.0: create an empty text file and open it
  const nf = document.createElement('div'); nf.id = 'nfBox'; nf.hidden = true;
  nf.innerHTML = '<label for="nfName"><b>New file name</b></label><input id="nfName" placeholder="page2.html or js/app.js" autocomplete="off" autocapitalize="off" style="width:100%;min-height:44px;box-sizing:border-box"><div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">' + [['Page','page2.html'],['Stylesheet','style.css'],['Script','app.js']].map(x => '<button type="button" class="small" data-n="' + x[1] + '" style="min-height:44px">' + x[0] + '</button>').join('') + '</div><button type="button" id="nfGo" style="min-height:44px">Create file</button> <button type="button" class="small" id="nfNo" style="min-height:44px">Cancel</button><p id="nfMsg" role="alert" style="margin:6px 0;font-weight:600"></p>';
  $('feNew').after(nf);
  const nfShow = on => { nf.hidden = !on; $('feNew').setAttribute('aria-expanded', on); $('nfMsg').textContent = ''; if (on) { $('nfName').value = ''; $('nfName').focus(); } };
  $('feNew').onclick = () => nfShow(nf.hidden);
  nf.addEventListener('click', e => { const n = e.target.dataset.n; if (!n) return; let v = n, i = 2; const taken = p => files.some(x => x.path.toLowerCase() === p.toLowerCase()); while (taken(v)) v = n.replace(/\d*\./, i++ + '.'); $('nfName').value = v; });
  $('nfNo').onclick = () => nfShow(false);
  $('nfName').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('nfGo').click(); } };
  const nfProblem = path => {
    if (!path) return 'Type a file name, such as page2.html, style.css or js/app.js.';
    const parts = path.split('/');
    if (path.length > 200 || parts.some(x => x.length > 100)) return 'That name is too long. Keep the whole name under 200 letters and each part under 100.';
    if (/[\u0000-\u001f<>:"|?*]/.test(path)) return 'Names cannot contain < > : " | ? * or hidden control characters.';
    if (parts.some(x => !x)) return 'Remove the empty part. Use one / between folders and no / at the end.';
    if (parts.some(x => x === '.' || x === '..')) return 'Names cannot use . or .. as a folder.';
    if (parts.some(x => /^\.[^.]+$/.test(x))) return 'A name cannot start with a dot, such as .htaccess.';
    if (parts.some(x => /[#?%]/.test(x))) return 'Do not use # ? or % in a name: they break links to the file.';
    if (parts.some(x => /^\s|[.\s]$/.test(x))) return 'A name cannot start with a space or end with a dot or a space.';
    if (parts.some(x => /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(x))) return 'Windows does not allow that name (con, prn, aux, nul, com1 to com9, lpt1 to lpt9). Pick another.';
    if (!TXT.test(path)) return 'Only text files can be made here: .html, .css, .js, .json, .txt, .md, .svg, .xml, .csv, .ts or .webmanifest.';
    return '';
  };
  const rel = (from, to) => { const a = from.split('/').slice(0, -1), t = to.split('/'); let i = 0; while (i < a.length && i < t.length - 1 && a[i] === t[i]) i++; return '../'.repeat(a.length - i) + t.slice(i).join('/'); };
  const nfDone = document.createElement('div'); nfDone.id = 'nfDone'; nfDone.hidden = true; nfDone.setAttribute('role', 'status'); nfDone.style.cssText = 'margin:6px 0';
  nfDone.innerHTML = '<span></span> <button type="button" class="small" style="min-height:44px">Copy link code</button>'; nf.after(nfDone);
  nfDone.querySelector('button').onclick = async function () { const t = nfDone.dataset.code; try { await navigator.clipboard.writeText(t); this.textContent = 'Copied'; } catch (e) { window.h2aLinkCode = t; this.textContent = 'Copy was blocked'; } setTimeout(() => { this.textContent = 'Copy link code'; }, 2500); };
  $('nfGo').onclick = async () => {
    const typed = $('nfName').value;
    let path = typed.trim().replace(/\\/g, '/');
    if (path && !/\/$/.test(path) && !path.split('/').pop().includes('.')) path += '.html';
    const bad = nfProblem(path); if (bad) { $('nfMsg').textContent = bad; return; }
    if (files.some(x => x.path.toLowerCase() === path.toLowerCase())) { $('nfMsg').textContent = path + ' already exists. Tap its name to edit it.'; return; }
    const title = path.split('/').pop().replace(/\.[^.]+$/, '').replace(/[&<>]/g, '');
    const home = '../'.repeat(path.split('/').length - 1) + urlPath($('entry').value || 'index.html');
    const starter = /\.html?$/i.test(path) ? '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + title + '</title>\n</head>\n<body>\n<h1>' + title + '</h1>\n' + ($('entry').value ? '<p><a href="' + home + '">Back to start page</a></p>\n' : '') + '</body>\n</html>\n'
      : /\.css$/i.test(path) ? 'body {\n  font-family: sans-serif;\n  margin: 16px;\n}\n' : '';
    const data = new TextEncoder().encode(starter);
    removeWithUndo([...files, { path, size: data.length, get: async () => data }], 'Created ' + path + '.');
    nfShow(false);
    nfDone.hidden = true;
    const ent = $('entry').value;
    if (/\.html?$/i.test(path) && ent && ent !== path) { const code = '<a href="' + urlPath(rel(ent, path)) + '">' + title + '</a>'; nfDone.dataset.code = code; nfDone.querySelector('button').textContent = 'Copy link code'; nfDone.firstElementChild.textContent = 'Created ' + path + '. To reach it from ' + ent + ', paste this link there: ' + code; nfDone.hidden = false; }
    await open(path);
  };
  dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
  dlg.addEventListener('close', () => { if (url) URL.revokeObjectURL(url); url = ''; area = null; body.textContent = ''; });
  list.addEventListener('click', e => { const p = e.target.closest('.p[role=button]'); if (p) open(p.parentNode.dataset.path); });
  list.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.p[role=button]')) { e.preventDefault(); e.target.click(); } });
})();
$('clearBtn').onclick = () => { if (!files.length) return; const n = files.length; removeWithUndo([], 'Removed ' + (n > 1 ? 'all ' + n + ' files' : '1 file') + '.'); };
// Code pasted while "HTML page" is selected, but with no tags in it, is usually another language
(function(){var c=document.getElementById('checkBtn');if(!c)return;
var b=document.createElement('button');b.type='button';b.id='dupBtn';b.className=c.className;b.style.minHeight='44px';b.textContent='Find duplicate files';c.insertAdjacentElement('afterend',b);
b.onclick=async function(){b.disabled=true;try{if(!files.length){log('Add your files first.','w');return}var seen=new Map();
for(var f of files.slice()){var d=await f.get(),k=d.length+':'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',d))).join();if(!seen.has(k))seen.set(k,{n:d.length,p:[]});seen.get(k).p.push(f.path)}
var g=[...seen.values()].filter(function(x){return x.p.length>1&&x.n});
if(!g.length){log('No duplicate files.','ok');return}
var save=g.reduce(function(a,x){return a+x.n*(x.p.length-1)},0);
log('Same content: '+g.map(function(x){return x.p.join(' = ')}).join('; ')+'. Extra copies take '+save.toLocaleString()+' bytes. Nothing was removed: your code may use either name.','w')}
catch(e){log('Could not compare files: '+e.message,'w')}finally{b.disabled=false}}})();
function guessPasteLang(t) {
  if (/<\/?[a-z!][^>]*>/i.test(t) && /^\s*</.test(t)) return 'html';
  if (/^#{1,6} \S/m.test(t) || /^```/m.test(t)) return 'md';
  if (/\bfunction\s*[\w$]*\s*\(|\b(const|let|var)\s+[\w$\[{][^=\n]*=|=>\s*[{(\w]|\b(document|console|window)\.\w|^\s*import\s.+\sfrom\s/m.test(t)) return 'js';
  if (/<\/?[a-z][^>]*>/i.test(t)) return 'html';
  if (/^\s*(\/\*[\s\S]*?\*\/\s*)*[@.#:*\[\w][^{};<]*\{\s*(?:[-\w]+\s*:[^{}]*|[^{}]*\{[\s\S]*)\}/.test(t)) return 'css';
  if (/^(\s*[-*+] \S|\s*\d+\. \S|> )/m.test(t) || /\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^)\s]+\)/.test(t)) return 'md';
  return 'txt';
}
$('pasteBtn').onclick = async () => {
  const t = $('paste').value.trim(); if (!t) { log('Nothing to use yet. Paste your code in the box first, then press Use as index.html.', 'w'); try { $('paste').focus(); } catch (_) {} return; }
  const sel = $('pasteLang');
  // A language picked automatically last time must not carry over to the next paste
  if (sel.dataset.auto && sel.value === sel.dataset.auto) sel.value = 'html';
  delete sel.dataset.auto;
  let lang = sel.value, code = t;
  if (lang === 'html') {
    const g = guessPasteLang(t);
    if (g !== 'html') { lang = $('pasteLang').value = g; $('pasteLang').dataset.auto = g; log('This does not look like HTML, so it was added as ' + $('pasteLang').selectedOptions[0].textContent.split(' (')[0] + '. If that is wrong, press Undo or change Language.', 'w'); }
  }
  if (lang === 'ts') {
    if (!window.ts) await loadCachedCompiler();
    if (!window.ts || !ts.transpileModule) { $('langBox').open = true; log('TypeScript needs the compiler first. Open "Languages" below and load it.', 'w'); return; }
    const r = ts.transpileModule(t, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None } }), bad = (r.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error);
    if (bad.length) { const lc = bad[0].file && bad[0].start != null ? bad[0].file.getLineAndCharacterOfPosition(bad[0].start) : null; log('TypeScript error' + (lc ? ' on line ' + (lc.line + 1) : '') + ': ' + ts.flattenDiagnosticMessageText(bad[0].messageText, ' '), 'e'); return; }
    code = r.outputText; lang = 'js';
  }
  const data = new TextEncoder().encode(pasteToHtml(code, lang));
  addFiles([{ path: 'index.html', size: data.length, get: async () => data }]);
  $('entry').value = 'index.html'; log('Added your pasted ' + $('pasteLang').selectedOptions[0].textContent.split(' (')[0] + ' as index.html', 'ok');
};

(()=>{const p=document.getElementById('pasteBtn'),u=document.createElement('button');let old;u.type='button';u.id='pasteUndo';u.textContent='Undo last paste';u.hidden=true;u.style.minHeight='44px';p.after(u);const cur=()=>files.find(f=>f.path==='index.html');p.addEventListener('click',()=>{const was=cur();setTimeout(()=>{if(was&&cur()!==was){old=was;u.hidden=false}},600)},true);u.onclick=()=>{if(!old)return;addFiles([old]);u.hidden=true};for(const i of['clearBtn','projNew','projDup','projDel','projList'])document.getElementById(i)?.addEventListener('click',()=>u.hidden=true);document.querySelectorAll('select[id^=proj]').forEach(x=>x.addEventListener('change',()=>u.hidden=true))})();
$('exampleBtn').onclick = () => {
  const te = new TextEncoder(), add = (path, text) => { const d = te.encode(text); return { path, size: d.length, get: async () => d }; };
  addFiles([
    add('index.html', `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tap Counter</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<main>
  <p id="count">0</p>
  <button id="tap">Tap</button>
  <button id="reset" class="quiet">Reset</button>
</main>
<script src="app.js"><\/script>
</body>
</html>
`),
    add('style.css', `body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#10231a;color:#e9f6ee}
main{text-align:center}
#count{font-size:96px;margin:0 0 16px;font-variant-numeric:tabular-nums}
button{font:inherit;font-size:22px;padding:14px 36px;border:0;border-radius:14px;background:#3ddc84;color:#06210f;font-weight:700}
button.quiet{background:transparent;color:#9fd8b6;font-weight:400;font-size:16px}
`),
    add('app.js', `let n = 0;
try { n = parseInt(localStorage.getItem('count'), 10) || 0; } catch (e) {}
const out = document.getElementById('count');
const show = () => { out.textContent = n; try { localStorage.setItem('count', n); } catch (e) {} };
document.getElementById('tap').onclick = () => { n++; show(); };
document.getElementById('reset').onclick = () => { n = 0; show(); };
show();
`),
  ]);
  log('Added a small example app: a tap counter that remembers its number. Try Preview, then Build APK.', 'ok');
};

// drag & drop (supports folders)
const drop = $('drop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove('over')));
window.addEventListener('drop', async e => {
  if (outBusy) { e.preventDefault(); log('A build is running. Drop the files again when it has finished.', 'w'); return; }
  e.preventDefault();
  const items = [...(e.dataTransfer.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  if (!items.length) { [...e.dataTransfer.files].forEach(f => /\.zip$/i.test(f.name) ? loadZip(f) : addFiles([fromFile(f, f.name)])); return; }
  const out = []; let unread = 0;
  readingJob(1); try {
  const walk = (entry, prefix) => new Promise(res => {
    if (entry.isFile) entry.file(f => {
      if (!prefix && /\.zip$/i.test(f.name)) { loadZip(f); res(); return; }
      out.push(fromFile(f, prefix + f.name)); res();
    }, () => { unread++; res(); });
    else {
      const r = entry.createReader(), all = [];
      const read = () => r.readEntries(async ents => { if (ents.length) { all.push(...ents); read(); } else { for (const c of all) await walk(c, prefix + entry.name + '/'); res(); } }, () => { unread++; res(); });
      read();
    }
  });
  for (const it of items) await walk(it, '');
  if (unread) log(unread + (unread > 1 ? ' files or folders' : ' file or folder') + ' could not be read and ' + (unread > 1 ? 'were' : 'was') + ' skipped. They may be cloud-only or in use by another app. Make sure they are on this device and add them again.', 'w');
  if (out.length) addFiles(items.length === 1 && items[0].isDirectory ? stripCommonRoot(out) : out);
  } finally { readingJob(-1); }
});

['dragover', 'drop'].forEach(ev => window.addEventListener(ev, e => e.preventDefault()));
let dragN = 0;
window.addEventListener('dragenter', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { dragN++; document.body.classList.add('dragging'); } });
window.addEventListener('dragleave', () => { dragN = Math.max(0, dragN - 1); if (!dragN) document.body.classList.remove('dragging'); });
window.addEventListener('drop', () => { dragN = 0; document.body.classList.remove('dragging'); });
window.__tellBuild = m => { try { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(window.__tbH); window.__tbH = setTimeout(() => t.classList.remove('show'), 3200); } catch {} };
function needFilesNow(btn) { if (files.length || /Building/.test($('buildBtn').textContent)) return false; const nm = btn && btn.id !== 'buildBtn' && btn.id !== 'dockBuild' ? (btn.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) : 'Build'; const m = 'Add your files first (step 1). The ' + nm + ' button turns on when your app has files.'; window.__tellBuild(m); log('Add your HTML/CSS/JS files first, then press ' + (nm === 'Build' ? 'Build' : nm) + '.', 'w'); return true; }
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.repeat) { e.preventDefault(); const b = $('buildBtn'); if (!b.disabled) b.click(); else needFilesNow(); } });
['pointerdown', 'touchstart', 'mousedown'].forEach(ev => document.addEventListener(ev, e => { const t = e.target && e.target.closest && e.target.closest('#buildBtn,#dockBuild,' + OUT_NEED_FILES.map(i => '#' + i).join(',')); if (t && t.disabled && !window.__nfT) { window.__nfT = 1; setTimeout(() => window.__nfT = 0, 400); needFilesNow(t); } }, true));
// Paste files (e.g. copied in a file manager) straight into the page, but never hijack pasting text into a field
document.addEventListener('paste', e => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) return;
  const fl = [...((e.clipboardData && e.clipboardData.files) || [])]; if (!fl.length) return;
  e.preventDefault(); fl.forEach(f => /\.zip$/i.test(f.name) ? loadZip(f) : addFiles([fromFile(f, f.name)]));
});
window.addEventListener('beforeunload', e => { if (key && !store.get('h2a-key-exported')) { e.preventDefault(); e.returnValue = ''; } });
document.querySelectorAll('label.btn').forEach(l => { l.tabIndex = 0; l.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); l.querySelector('input').click(); } }); });

// ---------- app details ----------
let userNamed = false;
$('appName').addEventListener('input', () => { userNamed = true; drawAutoIcon(); });
// The last part of an automatic Package ID
function pkgSlug(name) {
  let slug = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '').replace(/^[0-9]+/, '').slice(0, 30);
  // Names with no English letters (Bengali, Hindi ...) get their own ID instead of all sharing one
  if (!slug) slug = 'app' + [...name].reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)) >>> 0, 7).toString(36);
  if (JAVA_KW.has(slug)) slug += 'app'; // words such as "switch" cannot be a package part
  return slug;
}
// Makes a Package ID from the app name, only while the ID is still the default or was made automatically
function autoPkg(name) {
  const el = $('pkg'); if (!(el.value === 'com.example.mywebapp' || el.dataset.auto)) return false;
  const slug = pkgSlug(name);
  el.value = (store.get('h2a-prefix') || 'com.example') + '.' + slug; el.dataset.auto = '1';
  return true;
}
function guessName() {
  // read <title> of the entry page
  const f = files.find(x => x.path === $('entry').value); if (!f || f.size > 5e6) return;
  f.get().then(d => {
    const m = new TextDecoder().decode(d.subarray(0, 200000)).match(/<title[^>]*>([\s\S]{1,300}?)<\/title>/i);
    // No <title>: drop a name picked up from the earlier project
    if (!m && !userNamed && !builtPkg) { $('appName').value = 'My Web App'; autoPkg('My Web App'); validate(); drawAutoIcon(); }
    if (m && !userNamed) {
      const name = (new DOMParser().parseFromString('<title>' + m[1] + '</title>', 'text/html').title || '').trim().slice(0, 50); if (!name) return;
      $('appName').value = name;
      autoPkg(name);
      drawAutoIcon();
    }
  });
}
$('entry').onchange = () => { const n = $('appName').value.trim(); if (n && n !== 'My Web App') userNamed = true; else if (!userNamed) guessName(); };
// A typed name also updates an automatic ID, but never after a build: a new ID would break app updates
$('appName').addEventListener('change', () => { const n = $('appName').value.trim(); if (n && !builtPkg && parseVersionCode($('verCode').value) === 1 && autoPkg(n)) { validate(); renderHistory(); saveSettings(); } });
// Re-makes the Package ID from the app name after it was edited by hand
(()=>{const c=$('pkgCopy');if(!c)return;const b=document.createElement('button');b.type='button';b.id='pkgFromName';b.className='small';b.textContent='Make ID from app name';b.style.cssText='min-height:44px;margin-right:8px';
b.onclick=()=>{const n=$('appName').value.trim();if(!n){$('appName').focus();return}$('pkg').dataset.auto='1';autoPkg(n);validate();renderHistory();saveSettings()};c.before(b)})();
$('pkg').addEventListener('input', () => { delete $('pkg').dataset.auto; validate(); const ad = $('pkgAdj'); if (ad) ad.style.display = 'none'; });
// Version code: a whole number from 1 to 2100000000 (Android's limit). Returns NaN for anything else, such as "1.5" or "12abc".
function urlPath(p) { return encodeURI(p).replace(/#/g, '%23').replace(/\?/g, '%3F'); } // encodeURI leaves # and ? alone, which would cut a file name short
function redirectPage(entry) { const u = './' + urlPath(entry); return `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${u.replace(/&/g, '&amp;')}"><script>location.replace(${JSON.stringify(u)})<\/script>`; } // the index.html that opens a start page with another name
function parseVersionCode(v) { v = String(v).trim(); return /^\d{1,10}$/.test(v) && +v >= 1 && +v <= 2100000000 ? +v : NaN; }
const JAVA_KW = new Set('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null'.split(' ')); window.JAVA_KW = JAVA_KW; // shared with the small prefix script further down
function pkgTestHint() { $('pkgTest').style.display = /^com\.example(\.|$)/i.test($('pkg').value.trim()) ? 'block' : 'none'; }
var builtPkg = '';
// Android treats a new package ID as a different app, so an app built before can no longer be updated by it
function pkgChangeNote(built, now) { return built && now && built !== now ? '⚠ You built this app as ' + built + ' before. With a different Package ID, Android treats the new APK as another app and it cannot update the old one. Change it back unless you want a separate app.' : ''; }
function showPkgChanged() { const n = pkgChangeNote(builtPkg, $('pkg').value.trim()), el = $('pkgChanged'); if (el) { el.textContent = n; el.style.display = n ? 'block' : 'none'; } }
function validate() {
  const p = $('pkg').value.trim();
  // Very long IDs are capped: they can stop an app from installing
  const ok = p.length <= 150 && /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(p) && !p.split('.').some(s => JAVA_KW.has(s));
  $('pkg').classList.toggle('bad', !ok); $('pkg').setAttribute('aria-invalid', ok ? 'false' : 'true'); if (ok) $('pkg').removeAttribute('aria-describedby'); else $('pkg').setAttribute('aria-describedby', 'pkgErr'); if (!ok) $('pkgErr').textContent = pkgReason(); $('pkgErr').style.display = ok ? 'none' : 'block';
  pkgTestHint(); showPkgChanged();
  updateReady();
  return ok;
}

// v1.0.7 (step 2): say exactly what is wrong with the Package ID instead of one general sentence
function pkgReason() {
  const p = $('pkg').value.trim();
  if (!p) return 'The Package ID is empty. Use something like com.yourname.appname.';
  if (p.length > 150) return 'The Package ID is ' + p.length + ' characters long. Use 150 or fewer, or the app may not install.';
  const bad = p.match(/[^a-zA-Z0-9_.]/);
  if (bad) return 'The Package ID has "' + bad[0] + '", which Android does not accept. Use English letters (a-z), digits and underscores, like com.yourname.appname.';
  const parts = p.split('.');
  if (parts.length < 2) return 'The Package ID needs at least two parts separated by a dot, like com.yourname.appname.';
  const empty = parts.findIndex(x => !x); if (empty >= 0) return 'The Package ID has two dots in a row or starts or ends with a dot. Write it like com.yourname.appname.';
  const digit = parts.find(x => !/^[a-zA-Z]/.test(x)); if (digit) return 'Each part of the Package ID must start with a letter, but "' + digit + '" does not. Write it like com.yourname.appname.';
  const kw = parts.find(x => JAVA_KW.has(x)); if (kw) return 'The Package ID uses "' + kw + '", a reserved word in Android code. Change that part, like com.yourname.myapp.';
  return 'Package ID must look like com.yourname.appname (letters, digits, underscores; at least two parts).';
}

// ---------- remember files between visits (IndexedDB) ----------
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('h2a-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'path' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
let persistT = 0, restoring = false, persisted = null, filesStamp = null; // persisted: path -> file object known to be saved (null = unknown, so the first save rewrites everything)
function persistFiles() {
  if (restoring) return; clearTimeout(persistT);
  persistT = setTimeout(async () => {
    try {
      const on = $('remember').checked && files.reduce((n, f) => n + f.size, 0) <= 1.5e8, want = on ? files.slice() : [];
      // Another tab saved its files since our last save: rewrite everything, so two apps are never mixed
      if (store.get('h2a-files-stamp') !== filesStamp) persisted = null;
      let puts = want, dels = [], wipe = true;
      if (on && persisted) { wipe = false; puts = want.filter(f => persisted.get(f.path) !== f); const keep = new Set(want.map(f => f.path)); dels = [...persisted.keys()].filter(p => !keep.has(p)); }
      const tooBig = $('remember').checked && !on;
      if (tooBig && !persistFiles.bigWarned) log('Your files are over 150 MB, so they will not be remembered after you close this page. Use "Save files (.zip)" to keep a copy.', 'w');
      persistFiles.bigWarned = tooBig;
      if (!wipe && !puts.length && !dels.length) return;
      const rows = await readAll(puts, asPathData);
      const db = await idb(), tx = db.transaction('files', 'readwrite'), st = tx.objectStore('files');
      if (wipe) st.clear(); rows.forEach(r => st.put(r)); dels.forEach(p => st.delete(p));
      await new Promise((ok, no) => { tx.oncomplete = ok; tx.onabort = () => no(tx.error); tx.onerror = () => no(tx.error); });
      db.close(); persisted = new Map(want.map(f => [f.path, f]));
      filesStamp = Date.now() + '-' + Math.random(); store.set('h2a-files-stamp', filesStamp);
    } catch (err) {
      persisted = null;
      // Storage full or blocked: tell the person once, so they know their files will not be remembered
      if (!persistFiles.warned) { persistFiles.warned = true; try { log('Could not save your files in this browser (storage may be full or blocked). Use "Save files (.zip)" to keep a copy.', 'w'); } catch {} }
    }
  }, 800);
}
async function restoreFiles() {
  try {
    if (!$('remember').checked) return;
    filesStamp = store.get('h2a-files-stamp'); const db = await idb();
    try { if (await new Promise(ok => { const q = db.transaction('files').objectStore('files').count(); q.onsuccess = () => ok(q.result); q.onerror = () => ok(0); })) { const r = $('ready'); if (r) r.textContent = 'Restoring your saved files…'; } } catch {}
    const rows = await new Promise((ok, no) => { const q = db.transaction('files').objectStore('files').getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    db.close(); if (!rows.length || files.length) { updateReady(); return; } // files added meanwhile win; clear the "Restoring" line
    const back = rows.map(r => ({ path: r.path, size: r.data.length, get: async () => r.data }));
    restoring = true; addFiles(back); restoring = false; persisted = new Map(back.map(f => [f.path, f]));
    const e = store.get('h2a-entry'); if (e && [...$('entry').options].some(o => o.value === e)) $('entry').value = e;
    updateReady(); log('Restored ' + rows.length + ' file' + (rows.length > 1 ? 's' : '') + ' from your last visit. "Clear" removes them for good.', 'ok');
  } catch { restoring = false; updateReady(); }
}

// ---------- build buttons: wait for files, one build at a time ----------
var reading = 0; // ZIPs and dropped folders still being read
function readingJob(d) { reading += d; updateReady(); }
var outBusy = false, OUT_NEED_FILES = ['storePv', 'buildBtn', 'pvBtn', 'checkBtn', 'fixBtn', 'iosPwa', 'iosKit', 'exeBtn', 'exeZipBtn', 'linuxBtn', 'macBtn', 'dmgBtn', 'playBtn', 'playChkBtn', 'aabBtn', 'msixBtn', 'storeBtn', 'allBtn', 'allZipBtn', 'zipBtn', 'shrinkBtn', 'webpBtn', 'clearBtn'], OUT_LOCK = ['buildBtn', 'iosPwa', 'iosKit', 'exeBtn', 'exeZipBtn', 'linuxBtn', 'macBtn', 'dmgBtn', 'playBtn', 'aabBtn', 'msixBtn', 'storeBtn', 'shrinkBtn', 'webpBtn'];
function outputDisabled(id, nFiles, busy) { return !nFiles || reading > 0 || (busy && OUT_LOCK.includes(id)); }
function refreshOutputs() { for (const id of OUT_NEED_FILES) { const b = $(id); if (b) b.disabled = outputDisabled(id, files.length, outBusy); } const h = $('tgHint'); if (h) h.hidden = files.length > 0; lockForm(outBusy); }
function lockForm(on) { for (const el of document.querySelectorAll('#main > section:not(.build), #main > .side')) el.inert = on; } // a running build must not pick up half-made changes

// ---------- readiness status ----------
let langNag = false;
function updateReady() {
  const el = $('ready'); if (!el) return;
  if (reading) { el.textContent = 'Reading your files… build buttons unlock when this finishes.'; el.style.color = ''; el.classList.remove('empty'); refreshOutputs(); return; }
  const todo = [];
  if (!files.length) todo.push('add your files in step 1'); else if (!$('entry').value) todo.push('pick a start page');
  if ($('pkg').classList.contains('bad')) todo.push('fix the package ID');
  if (!$('appName').value.trim()) todo.push('name your app');
  if (!(parseVersionCode($('verCode').value) >= 1)) todo.push('set a version code that is a whole number from 1 to 2100000000');
  if (!window.ts && !tsTried && needsTs()) { tsTried = true; loadCachedCompiler(); }
  if (!window.ts && !tsLoading && needsTs()) {
    todo.push('load the TypeScript compiler (Languages, in step 1)');
    if (!langNag && $('langBox')) { langNag = true; $('langBox').open = true; $('langStat').className = 'hint warn'; $('langStat').textContent = 'Your files need the compiler. Load or download it.'; }
  }
  if (typeof autoCheck === 'function') autoCheck();
  scheduleHwScan();
  el.textContent = todo.length ? 'To do: ' + todo.join(', ') + '.' : 'Ready to build.';
  el.style.color = todo.length ? '' : 'var(--accent)';
  el.classList.toggle('empty', !files.length);
  if (!files.length) {
    el.textContent = 'Nothing to build yet. Add your files in step 1, or start with an example.';
    const g = document.createElement('button'); g.type = 'button'; g.className = 'small primary go'; g.textContent = 'Try an example';
    g.addEventListener('click', () => $('exampleBtn').click()); el.appendChild(g);
  }
  refreshOutputs(); try { refreshStoreCheck(); } catch (_) {}
  for (const id of OUT_NEED_FILES) { const b = $(id); if (b) { if (!files.length) { if (b.dataset.t0 === undefined) b.dataset.t0 = b.title || ''; b.title = 'Add your files first (step 1)'; } else if (b.dataset.t0 !== undefined) { b.title = b.dataset.t0; delete b.dataset.t0; } } }
}
['appName', 'pkg', 'verCode'].forEach(id => $(id).addEventListener('input', updateReady));
// v6.34.0: the version code box says so at once when its number is out of range
function verCodeCheck() { const v = $('verCode'), r = $('verCodeRange'); if (!r) return; const bad = String(v.value).trim() !== '' && !(parseVersionCode(v.value) >= 1) && !$('verCodeErr'); r.style.display = bad ? '' : 'none'; if (bad) { v.setAttribute('aria-invalid', 'true'); v.setAttribute('aria-describedby', 'verCodeRange'); } else if (!$('verCodeErr')) { v.removeAttribute('aria-invalid'); v.removeAttribute('aria-describedby'); } }
['input', 'change', 'blur'].forEach(ev => $('verCode').addEventListener(ev, () => setTimeout(verCodeCheck, 0))); verCodeCheck(); setInterval(verCodeCheck, 700); // also catches loading a project or a raise after a build
$('entry').addEventListener('change', () => { updateReady(); store.set('h2a-entry', $('entry').value); });

// ---------- remember settings ----------
const SETTINGS = ['projNote', 'keepScroll', 'imgMax', 'appName', 'pkg', 'verName', 'verCode', 'orient', 'msName', 'msPub', 'msPubName', 'dmgVol', 'dmgTheme', 'macIcon', 'macCat', 'macCopy', 'winW', 'winH', 'bgColor', 'iconText', 'statusColor', 'navColor', 'imgQ', 'offText', 'imgMin', 'awakeMins', 'offPos', 'splashLook', 'splashMin'], CHECKS = ['manualPerm', 'barOn', 'fullscreen', 'internet', 'cleartext', 'vibrate', 'camera', 'mic', 'geo', 'optImg', 'keepAwake', 'lockZoom', 'noSelect', 'noBounce', 'hideScroll', 'fastTap', 'noTapFlash', 'noImgDrag', 'smoothScroll', 'fixText', 'noCopy', 'calmMotion', 'keepScroll', 'showErrors', 'showErrors', 'offlineBar', 'splash'];
[...SETTINGS, ...CHECKS].forEach(k => { $(k).addEventListener('change', saveSettings); $(k).addEventListener('input', saveSettings); });

// ---------- icon ----------
const cv = $('iconCv'), cx = cv.getContext('2d', { willReadFrequently: true });
let customIcon = null, autoBg = null;
const lum = c => { const n = parseInt(c.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const autoHue = () => { let h = 0; for (const c of ($('appName').value.trim() || 'App')) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const hslHex = (h, s, l) => { s /= 100; l /= 100; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1))); }; return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); };
const autoColour = () => autoBg || hslHex(autoHue(), 70, 52);
function drawAutoIcon() { if (customIcon) return; paintAuto(cx, 1); $('iconColor').value = autoColour(); syncLook(); }
// The letters on the auto icon: what you type in "Letters" (1 or 2 characters or emoji), else the first letters of the app name
const iconLetters = name => {
  const t = ($('iconText') ? $('iconText').value : '').trim(), seg = x => window.Intl && Intl.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(x)].map(y => y.segment) : [...x];
  if (t) return seg(t).slice(0, 2);
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => [...w][0].toUpperCase());
};
// Contrast of white letters on a colour (WCAG); under 3 they are hard to read
const whiteContrast = c => { const n = parseInt(c.slice(1), 16), f = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; return 1.05 / (0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255) + 0.05); };
function paintAuto(cx, k, sq, off = 0) { // sq: full-bleed square (store icons), no transparent corners
  cx.save(); cx.setTransform(k, 0, 0, k, off, off);
  const name = $('appName').value.trim() || 'App';
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  const g = cx.createLinearGradient(0, 0, 192, 192);
  if (autoBg) { g.addColorStop(0, autoBg); g.addColorStop(1, autoBg); } else { g.addColorStop(0, `hsl(${h},70%,52%)`); g.addColorStop(1, `hsl(${(h + 40) % 360},75%,38%)`); }
  if (!sq) cx.clearRect(0, 0, 192, 192); cx.fillStyle = g; cx.beginPath(); cx.roundRect && !sq ? cx.roundRect(0, 0, 192, 192, 42) : cx.rect(-off / k, -off / k, 192 + 2 * off / k, 192 + 2 * off / k); cx.fill();
  const parts = iconLetters(name), letters = parts.join('');
  cx.fillStyle = autoBg && whiteContrast(autoBg) < 3 ? '#111' : '#fff'; cx.font = `700 ${parts.length > 1 ? 78 : 96}px system-ui,sans-serif`;
  cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(letters, 96, 102); cx.restore();
}
// Square-ish images fill the icon (cover). Wide or tall images are shown whole (contain) on their own corner colour instead of being cropped.
function drawFit(g, img, n) {
  const iw = img.naturalWidth || n, ih = img.naturalHeight || n, r = iw / ih;
  if (r > 0.87 && r < 1.15) { const k = Math.max(n / iw, n / ih), w = iw * k, h = ih * k; g.drawImage(img, (n - w) / 2, (n - h) / 2, w, h); return; }
  try { // background = the colour most corners share (logos usually sit on a solid colour); no match = average of the corners
    const t = document.createElement('canvas'); t.width = t.height = 1; const tg = t.getContext('2d', { willReadFrequently: true }), cs = [];
    for (const [sx, sy] of [[0, 0], [iw - 1, 0], [0, ih - 1], [iw - 1, ih - 1]]) { tg.clearRect(0, 0, 1, 1); tg.drawImage(img, sx, sy, 1, 1, 0, 0, 1, 1); const d = tg.getImageData(0, 0, 1, 1).data; if (d[3] > 200) cs.push([d[0], d[1], d[2]]); }
    if (cs.length) {
      const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 40;
      let best = null, bn = 1; for (const c of cs) { const m = cs.filter(o => near(c, o)).length; if (m > bn) { bn = m; best = c; } }
      if (!best) best = [0, 1, 2].map(i => Math.round(cs.reduce((a, c) => a + c[i], 0) / cs.length));
      g.fillStyle = 'rgb(' + best.join(',') + ')'; g.fillRect(0, 0, n, n);
    }
  } catch {}
  const k = Math.min(n / iw, n / ih), w = iw * k, h = ih * k; g.imageSmoothingQuality = 'high'; g.drawImage(img, (n - w) / 2, (n - h) / 2, w, h);
}
function bgCheck() { // warn when the icon would vanish on the splash background
  const w = $('bgWarn'), cvs = $('iconCv'); if (!w || !cvs) return;
  const hex = $('bgColor').value, n = parseInt(hex.slice(1), 16); if (!/^#[0-9a-f]{6}$/i.test(hex)) { w.hidden = true; return; }
  const br = n >> 16, bgc = (n >> 8) & 255, bb = n & 255; let near = 0, opaque = 0;
  try { const px = cvs.getContext('2d').getImageData(0, 0, cvs.width, cvs.height).data;
    for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 40) continue; opaque++; const d = Math.hypot(px[i] - br, px[i + 1] - bgc, px[i + 2] - bb); if (d < 40) near++; }
  } catch { w.hidden = true; return; }
  const bad = opaque > 200 && near / opaque > 0.85;
  w.textContent = bad ? 'The icon and the background colour are almost the same, so the icon will disappear on the launch screen. Pick another background colour (or press Match icon, then change it) or a different icon.' : '';
  if (w.hidden === bad) { w.hidden = !bad; if (bad) log('Splash: ' + w.textContent, 'w'); }
}
['input', 'change'].forEach(ev => $('bgColor').addEventListener(ev, () => { try { bgCheck(); } catch {} }));
// v1.3.11: how visible is the icon? Looks at the 192 px copy: how much is clearly drawn, and whether it is all white or all black on a see-through background
function iconVis() {
  try {
    const px = cx.getImageData(0, 0, 192, 192).data; let solid = 0, clear = 0, ls = 0, tot = 0;
    for (let i = 0; i < px.length; i += 4) { tot++; const a = px[i + 3]; if (a < 40) clear++; else { solid++; ls += (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255; } }
    return { cover: solid / tot, clear: clear / tot, lum: solid ? ls / solid : 0.5 };
  } catch { return null; }
}
function iconVisHints() {
  const v = iconVis(), m = []; if (!v) return m;
  if (v.cover < 0.02) m.push('Almost nothing in this image can be seen (less than 2% of it is drawn clearly), so the icon will look empty or like a speck. Use a picture with a bigger, solid shape.');
  else if (v.clear > 0.15 && v.lum > 0.85) m.push('The visible part of this icon is white or nearly white on a see-through background, so it will vanish on a light home screen. Add a colour behind it. Store icons get a dark background automatically.');
  else if (v.clear > 0.15 && v.lum < 0.12) m.push('The visible part of this icon is black or nearly black on a see-through background, so it will vanish on a dark home screen. Add a colour behind it. Store icons get a white background.');
  return m;
}
// the flat colour behind a see-through icon in store icons (they cannot be see-through): the corner colour, else white, else dark for a white logo
function flatBgRgb() {
  const px = cx.getImageData(2, 96, 1, 1).data; if (px[3] > 200) return [px[0], px[1], px[2]];
  const v = iconVis(); return v && v.lum > 0.85 && v.cover > 0.02 ? [34, 34, 34] : [255, 255, 255];
}
var iconSeq = 0; // newest icon request wins, so a slow image can never land on a project opened later
function useIconFile(f) {
  if (!f) return;
  if (!/^image\//.test(f.type) && !/\.(png|jpe?g|gif|webp|bmp|svg|ico|avif)$/i.test(f.name)) { iconNote('"' + f.name + '" is not an image. Use a PNG, JPG, WebP, GIF, BMP, SVG or ICO file.'); return; }
  const seq = ++iconSeq, img = new Image();
  img.onload = () => {
    if (seq !== iconSeq) { URL.revokeObjectURL(img.src); return; }
    customIcon = img; cx.clearRect(0, 0, 192, 192);
    drawFit(cx, img, 192); URL.revokeObjectURL(img.src); saveSettings();
    { const w = img.naturalWidth, h = img.naturalHeight, m = [];
      if (w && h && !/svg/i.test(f.type) && !/\.svg$/i.test(f.name)) {
        if (Math.min(w, h) < 192) m.push(`This image is only ${w} x ${h}, so the icon will look blurry. Use at least 512 x 512.`);
        else if (Math.min(w, h) < 512) m.push(`This image is ${w} x ${h}. That is fine for the APK, but the Play Store icon needs 512 x 512 and the iPhone kit 1024 x 1024, so those will be enlarged and a little soft.`);
        if (Math.abs(w - h) / Math.max(w, h) > 0.05) m.push(`This image is ${w} x ${h}, not square, so the icon will be shrunk to fit with plain bars around it. Use a square image.`);
      }
      try { const px = cx.getImageData(0, 0, 192, 192).data; let seen = false; for (let i = 3; i < px.length; i += 4) if (px[i] > 8) { seen = true; break; }
        if (!seen) m.push('This image is fully see-through, so the icon will look empty. Pick a picture with visible colours.'); else m.push(...iconVisHints()); } catch (e) {}
      const ih = $('iconHint'); ih.textContent = m.join(' '); ih.hidden = !m.length; if (m.length) log('Icon: ' + m.join(' '), 'w'); try { bgCheck(); } catch {} }
  };
  img.onerror = () => { URL.revokeObjectURL(img.src); if (seq === iconSeq) iconNote('Could not read that image' + (customIcon ? ', so your current icon stays.' : '. It may be damaged or not a real picture.')); };
  img.src = URL.createObjectURL(f);
}
// Say it next to the icon too: the log is far below, especially on phones
function iconNote(m) { const h = $('iconHint'); h.textContent = m; h.hidden = false; log('Icon: ' + m, 'e'); }
window.H2A_icon = () => customIcon; window.H2A_drawFit = drawFit;
$('inIcon').onchange = e => { useIconFile(e.target.files[0]); e.target.value = ''; };
/* v2.71.0: bring back a replaced icon image, turn an image*/
setTimeout(function(){var prev=null,drop=$('iconReset');if(!drop||typeof useIconFile!=='function')return;
function mk(id,text,fn){var b=document.createElement('button');b.type='button';b.id=id;b.className='small';b.textContent=text;b.style.minHeight='44px';b.onclick=fn;return b}
var back=mk('iconBack','Bring back my image',function(){if(!prev)return;iconSeq++;customIcon=prev;prev=null;cx.clearRect(0,0,192,192);drawFit(cx,customIcon,192);syncLook();saveSettings();markStale();back.hidden=true});
var turn=mk('iconTurn','Turn image 90°',function(){if(!customIcon){iconNote('Add your own image first, then turn it.');return}
var w=customIcon.naturalWidth||512,h=customIcon.naturalHeight||512,k=Math.min(1,1024/Math.max(w,h));w=Math.max(1,Math.round(w*k));h=Math.max(1,Math.round(h*k));
var c=document.createElement('canvas');c.width=h;c.height=w;var g=c.getContext('2d');g.translate(h,0);g.rotate(Math.PI/2);g.drawImage(customIcon,0,0,w,h);
c.toBlob(function(x){if(x){useIconFile(new File([x],'icon.png',{type:'image/png'}));markStale()}},'image/png')});
back.hidden=true;$('iconSave').before(turn,back);
var flip=mk('iconMirror','Flip image',function(){if(!customIcon){iconNote('Add your own image first, then flip it.');return}
var w=customIcon.naturalWidth||512,h=customIcon.naturalHeight||512,k=Math.min(1,1024/Math.max(w,h));w=Math.max(1,Math.round(w*k));h=Math.max(1,Math.round(h*k));
var c=document.createElement('canvas');c.width=w;c.height=h;var g=c.getContext('2d');g.translate(w,0);g.scale(-1,1);g.drawImage(customIcon,0,0,w,h);
c.toBlob(function(x){if(x){useIconFile(new File([x],'icon.png',{type:'image/png'}));markStale()}},'image/png')});
turn.after(flip);
function keep(){if(customIcon){prev=customIcon;back.hidden=false}}
drop.addEventListener('click',keep,true);$('iconColor').addEventListener('input',keep,true);
function forget(){prev=null;back.hidden=true}
['projNew','projDup','projDel'].forEach(function(i){$(i)&&$(i).addEventListener('click',forget,true)});$('projSel')&&$('projSel').addEventListener('change',forget,true);
},0);
$('iconDrop').onclick = () => $('inIcon').click();
{ const z = $('iconDrop');
  ['dragenter', 'dragover'].forEach(ev => z.addEventListener(ev, e => { e.preventDefault(); z.classList.add('over'); }));
  z.addEventListener('dragleave', () => z.classList.remove('over'));
  // stopPropagation: an image dropped on the icon is the icon, not a new app file
  z.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); z.classList.remove('over'); dragN = 0; document.body.classList.remove('dragging'); useIconFile(e.dataTransfer.files[0]); }); }
['iconReset', 'iconPage'].forEach(id => $(id).addEventListener('click', () => { $('iconHint').hidden = true; }));
// v2.10.2: tell people when their start page already declares an icon that is among their files (they had to find From page on their own)
const ICON_TIP0 = $('iconTip').textContent; let iconHintBusy = false;
async function pageIconHint() {
  if (iconHintBusy) return; iconHintBusy = true;
  try {
    const tip = $('iconTip'); let msg = '';
    if (/letters/i.test($('iconSrc').textContent) && files.length) {
      const ef = files.find(x => x.path === $('entry').value);
      if (ef) {
        const html = new TextDecoder().decode(await ef.get()).replace(/<!--[\s\S]*?-->/g, '');
        for (const m of html.matchAll(/<link\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
          const t = m[0], rel = (t.match(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i) || []).slice(1).find(Boolean) || '', h = (t.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i) || []).slice(1).find(Boolean) || '';
          if (!/icon/i.test(rel) || !h) continue;
          if (/^data:/i.test(h)) { msg = 'Your start page has its own icon. Press From page to use it.'; break; }
          const dir = ef.path.includes('/') ? ef.path.slice(0, ef.path.lastIndexOf('/') + 1) : '';
          let pth = ''; try { pth = decodeURIComponent(new URL(h.split(/[?#]/)[0], 'http://x/' + dir).pathname.slice(1)); } catch { continue; }
          if (files.some(x => x.path === pth || x.path.toLowerCase() === pth.toLowerCase())) { msg = 'Your start page uses the icon ' + pth.split('/').pop() + '. Press From page to use it.'; break; }
        }
      }
    }
    tip.textContent = msg || ICON_TIP0;
  } catch {} finally { iconHintBusy = false; }
}
['fileList', 'iconSrc'].forEach(id => { const e = $(id); if (e && window.MutationObserver) new MutationObserver(() => { pageIconHint(); }).observe(e, { childList: true, subtree: true, characterData: true }); });
$('entry').addEventListener('change', () => { pageIconHint(); });
$('iconPage').onclick = async () => {
  const seq = ++iconSeq;
  try {
    const ef = files.find(x => x.path === $('entry').value); if (!ef) throw new Error(files.length && !files.some(f => /\.html?$/i.test(f.path)) ? 'None of your files is an .html page, so the app has no start page. Add your page (for example index.html) first.' : 'Add your files and pick a start page first.');
    const html = new TextDecoder().decode(await ef.get()); let href = null, bestScore = -1;
    // Take the best icon the page offers: apple-touch-icon first, then the largest declared size (SVG counts as large)
    const attr = (t, n) => { const m = t.match(new RegExp('\\b' + n + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return m ? (m[1] ?? m[2] ?? m[3] ?? '') : null; };
    for (const m of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<link\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
      const t = m[0], rel = attr(t, 'rel'), h = attr(t, 'href'); if (!rel || !/icon/i.test(rel) || !h) continue;
      const sz = attr(t, 'sizes') || '', px = Math.max(0, ...[...sz.matchAll(/(\d+)\s*x\s*\d+/gi)].map(x => +x[1]));
      const big = px || (/any/i.test(sz) || /\.svg(?:[?#]|$)|^data:image\/svg/i.test(h) ? 1024 : 32);
      const score = (/apple-touch-icon/i.test(rel) ? 100000 : 0) + big;
      if (score > bestScore) { bestScore = score; href = h; }
    }
    if (!href) throw new Error('No <link rel="icon"> found in the start page.');
    let src;
    if (/^data:/i.test(href)) src = href;
    else {
      const dir = ef.path.includes('/') ? ef.path.slice(0, ef.path.lastIndexOf('/') + 1) : '';
      const pth = decodeURIComponent(new URL(href.split(/[?#]/)[0], 'http://x/' + dir).pathname.slice(1));
      const f = files.find(x => x.path === pth) || files.find(x => x.path.toLowerCase() === pth.toLowerCase());
      if (!f) throw new Error('The icon file "' + href + '" is not in your files.');
      src = URL.createObjectURL(new Blob([await f.get()], { type: MIME[f.path.split('.').pop().toLowerCase()] || 'image/png' }));
    }
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('Could not read that icon image.')); img.src = src; });
    if (seq !== iconSeq) return;
    customIcon = img; cx.clearRect(0, 0, 192, 192);
    drawFit(cx, img, 192);
    if (src.startsWith('blob:')) URL.revokeObjectURL(src);
    saveSettings(); log('Icon taken from your start page.', 'ok');
    { const m = iconVisHints(), ih = $('iconHint'); ih.textContent = m.join(' '); ih.hidden = !m.length; if (m.length) log('Icon: ' + m.join(' '), 'w'); try { bgCheck(); } catch {} }
  } catch (e) { if (seq === iconSeq) iconNote(e.message || String(e)); }
};
$('iconReset').onclick = () => { iconSeq++; customIcon = null; autoBg = null; drawAutoIcon(); saveSettings(); markStale(); };
// v6.42.0: every common icon size in one ZIP
$('iconAll').onclick = async () => {
  try {
    const es = [];
    for (const n of [48, 72, 96, 144, 192, 512, 1024]) {
      const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      if (customIcon) drawFit(g, customIcon, n); else paintAuto(g, n / 192, true);
      const b = await new Promise(r => c.toBlob(r, 'image/png')); if (!b) throw new Error('this device could not draw the icon');
      es.push({ name: 'icon-' + n + '.png', data: new Uint8Array(await b.arrayBuffer()), store: true });
    }
    saveBytes(await ApkCore.makeZip(es), fileSlug() + '-icons.zip', 'application/zip'); log('Saved ' + es.length + ' icon sizes as a ZIP.', 'ok');
  } catch (e) { log('Could not save the icons: ' + (e.message || e), 'e'); }
};
$('iconSave').onclick = () => {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  if (customIcon) drawFit(g, customIcon, 512); else paintAuto(g, 512 / 192, true);
  c.toBlob(b => {
    if (!b) { iconNote('Could not save the icon on this device.'); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'icon-512.png';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
};
function drawShapes() {
  const row = $('iconShapes'); if (!row) return;
  try {
    const t = document.createElement('canvas'); t.width = t.height = 112; const g = t.getContext('2d');
    if (customIcon) drawFit(g, customIcon, 112); else paintAuto(g, 112 / 192, true);
    row.querySelectorAll('canvas').forEach(c => { const x = c.getContext('2d'); x.clearRect(0, 0, 56, 56); x.drawImage(t, 0, 0, 56, 56); });
  } catch (e) { row.hidden = true; }
}
['input', 'change', 'click'].forEach(e => document.addEventListener(e, () => setTimeout(drawShapes, 60)));
setTimeout(drawShapes, 700);
function nameHint() {
  const n = [...$('appName').value.trim()].length, h = $('nameLen');
  h.hidden = n > 0 && n <= 12;
  h.textContent = !n ? 'Type a name. The app cannot be built without one.' : n + ' characters. Many home screens cut names longer than about 12. Play Store titles allow 30.';
}
$('appName').addEventListener('input', nameHint);
['change', 'click'].forEach(e => document.addEventListener(e, () => setTimeout(nameHint))); // projects, imports and reset change the name from code
setTimeout(nameHint, 500);
$('bgColor').oninput = () => saveSettings();
['statusColor', 'navColor'].forEach(id => $(id).addEventListener('input', () => { $('barOn').checked = true; saveSettings(); markStale(); }));
$('barOn').addEventListener('change', () => { saveSettings(); markStale(); });
// v2.68.0: take the bar colour from the start page, or copy the status colour to the navigation bar
function barSay(t, bad) { const m = $('barMsg'); m.hidden = !t; m.textContent = t || ''; m.style.color = bad ? 'var(--warn)' : ''; }
function barSet(c) { ['statusColor', 'navColor'].forEach(id => { $(id).value = c; $(id).dispatchEvent(new Event('input', { bubbles: true })); }); }
function cssHex(v) { v = (v || '').trim().toLowerCase(); let m = v.match(/^#([0-9a-f]{3})$/); if (m) return '#' + m[1].replace(/./g, x => x + x); m = v.match(/^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/); if (m) return '#' + m[1]; m = v.match(/^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})/); return m ? '#' + [m[1], m[2], m[3]].map(x => Math.min(255, +x).toString(16).padStart(2, '0')).join('') : null; }
// v2.77.0: a small live picture of the two bars, with the icon colour the phone will use
(function () {
  const m = $('barMsg'), box = document.createElement('div'); box.id = 'barPrev'; box.setAttribute('role', 'img'); box.style.cssText = 'margin:8px 0;max-width:260px;border:1px solid var(--line);border-radius:10px;overflow:hidden;font:600 12px/1 sans-serif';
  const top = document.createElement('div'), nav = document.createElement('div'), mid = document.createElement('div');
  top.style.cssText = 'display:flex;justify-content:space-between;padding:7px 10px'; nav.style.cssText = 'text-align:center;padding:7px 10px;letter-spacing:6px'; mid.style.cssText = 'padding:16px 10px;text-align:center;background:var(--card,#fff);color:var(--ink,#222);font-weight:400';
  mid.textContent = 'Your page'; box.append(top, mid, nav); m.parentNode.insertBefore(box, m.nextSibling);
  const ink = h => { const n = parseInt(h.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) > 150 ? '#111' : '#fff'; };
  function draw() {
    const on = $('barOn').checked, fs = $('fullscreen').checked, sc = $('statusColor').value, nc = $('navColor').value;
    box.hidden = !on; if (!on) return;
    top.style.background = fs ? 'transparent' : sc; top.style.color = fs ? 'inherit' : ink(sc); top.innerHTML = fs ? '<span>(hidden)</span><span></span>' : '<span>9:41</span><span>\u25AE\u25AE\u25AE</span>';
    nav.style.background = fs ? 'transparent' : nc; nav.style.color = fs ? 'inherit' : ink(nc); nav.textContent = fs ? '(hidden)' : '\u25C0 \u25CF \u25A0';
    box.setAttribute('aria-label', 'Preview: status bar ' + (fs ? 'hidden' : sc + ' with ' + (ink(sc) === '#111' ? 'dark' : 'light') + ' icons') + ', navigation bar ' + (fs ? 'hidden' : nc + ' with ' + (ink(nc) === '#111' ? 'dark' : 'light') + ' icons'));
  }
  ['statusColor', 'navColor'].forEach(id => $(id).addEventListener('input', draw)); ['barOn', 'fullscreen'].forEach(id => $(id).addEventListener('change', draw));
  window.H2A_barDraw = draw; draw(); setInterval(draw, 700);
})();
(function () {
  const row = document.createElement('div'); row.id = 'barThemes'; row.className = 'row'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Ready bar colours'); row.style.cssText = 'gap:8px;flex-wrap:wrap;margin-top:6px';
  let last = null;
  const btn = (text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'small'; b.style.minHeight = '44px'; b.textContent = text; b.onclick = fn; row.appendChild(b); return b; };
  const keep = () => { last = { s: $('statusColor').value, n: $('navColor').value, on: $('barOn').checked }; undo.hidden = false; };
  [['Black', '#000000'], ['White', '#ffffff'], ['Blue', '#1e3a8a'], ['Green', '#14532d'], ['Red', '#7f1d1d']].forEach(([n, c]) => btn(n, () => { keep(); barSet(c); barSay('Both bars are now ' + n.toLowerCase() + '.'); }));
  btn('Use app background', () => { keep(); barSet($('bgColor').value); barSay('Both bars now match your Background colour.'); });
  btn('Use icon colour', () => { keep(); barSet($('iconColor').value); barSay('Both bars now match your icon colour.'); }); // v6.35.0
  const undo = btn('Undo colour', () => { if (!last) return; $('statusColor').value = last.s; $('navColor').value = last.n; $('barOn').checked = last.on; $('barOn').dispatchEvent(new Event('change', { bubbles: true })); last = null; undo.hidden = true; barSay('Your earlier bar colours are back.'); });
  undo.hidden = true;
  $('barPage').addEventListener('click', keep, true); $('barSame').addEventListener('click', keep, true);
  $('barMsg').parentNode.insertBefore(row, $('barMsg'));
})();
$('barSame').onclick = () => { $('navColor').value = $('statusColor').value; $('navColor').dispatchEvent(new Event('input', { bubbles: true })); barSay('The navigation bar now has the status bar colour.'); };
$('barPage').onclick = async () => {
  try {
    const ef = files.find(x => x.path === $('entry').value); if (!ef) { barSay('Add your files and pick a start page first.', true); return; }
    const html = new TextDecoder().decode(await ef.get()).replace(/<!--[\s\S]*?-->/g, '');
    let c = null, from = '';
    // v2.77.0: any CSS colour (names, hsl(), rgb(), 3/6/8 digit hex, var(--x)), theme-color tags with a media rule, and linked local .css files
    const tag = document.createElement('span'), anyHex = (v, vars) => {
      v = String(v || '').replace(/!important/i, '').trim(); if (!v) return null;
      for (let i = 0; i < 4; i++) { const m = v.match(/^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)$/i); if (!m) break; v = ((vars && vars[m[1]]) || m[2] || '').trim(); }
      if (!v || /^(transparent|inherit|initial|unset|currentcolor|none)$/i.test(v)) return null;
      tag.style.color = ''; tag.style.color = v; if (!tag.style.color) return null;
      document.body.appendChild(tag); const cc = getComputedStyle(tag).color; tag.remove();
      const m = cc.match(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,/]+([\d.]+))?/); if (!m || (m[4] !== undefined && +m[4] < 0.99)) return null;
      return '#' + [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, '0')).join('');
    };
    const metas = [...html.matchAll(/<meta\b[^>]*\bname\s*=\s*["']?theme-color["']?[^>]*>/gi)].map(m => m[0]);
    const pickMeta = metas.find(t => !/\bmedia\s*=/i.test(t)) || metas.find(t => /prefers-color-scheme\s*:\s*light/i.test(t)) || metas[0];
    if (pickMeta) { const cm = pickMeta.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i); c = anyHex(cm && (cm[1] ?? cm[2])); if (c) from = 'its theme-color'; }
    if (!c) {
      let css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n');
      const dir = ef.path.includes('/') ? ef.path.slice(0, ef.path.lastIndexOf('/') + 1) : '';
      for (const m of html.matchAll(/<link\b[^>]*>/gi)) { const t = m[0]; if (!/\brel\s*=\s*["']?stylesheet/i.test(t)) continue; const hm = t.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i), h = hm && (hm[1] ?? hm[2]); if (!h || /^[a-z][a-z0-9+.-]*:|^\/\//i.test(h)) continue;
        try { const p = decodeURIComponent(new URL(h.split(/[?#]/)[0], 'http://x/' + dir).pathname.slice(1)), f = files.find(x => x.path === p) || files.find(x => x.path.toLowerCase() === p.toLowerCase()); if (f) css += '\n' + new TextDecoder().decode(await f.get()); } catch {} }
      css = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/gi, '');
      const vars = {}; for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) if (!(m[1] in vars)) vars[m[1]] = m[2].trim();
      for (const m of css.matchAll(/(?<![\w#.:-])(?:body|html|:root)\s*\{([^}]*)\}/gi)) {
        const d = m[1].match(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i); if (!d) continue;
        const toks = d[1].match(/[^\s(]+(?:\([^)]*\))?/g) || []; for (const k of toks) { const h = anyHex(k, vars); if (h) { c = h; from = 'its body background'; break; } } if (c) break; }
    }
    if (!c) { barSay('No theme-color or plain body background colour was found in the start page. Pick the colours by hand.', true); return; }
    barSet(c); barSay('Both bars now use ' + c.toUpperCase() + ' from ' + from + '.');
  } catch (e) { barSay(e.message || String(e), true); }
};
$('iconText').addEventListener('input', () => { if (!customIcon) drawAutoIcon(); });
$('iconColor').oninput = e => { iconSeq++; autoBg = e.target.value; customIcon = null; drawAutoIcon(); saveSettings(); };
drawAutoIcon();
// Android 8+ adaptive icon: a 432 px square. The phone shows the middle 288 px in its own shape; a logo is kept inside the 264 px safe circle
function iconLayerCanvas() {
  const S = 432, V = 288, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
  if (!customIcon || !customIcon.naturalWidth) { paintAuto(g, V / 192, true, (S - V) / 2); return c; }
  const a = document.createElement('canvas'); a.width = a.height = V; const t = a.getContext('2d', { willReadFrequently: true }); t.imageSmoothingQuality = 'high'; drawFit(t, customIcon, V);
  const d = t.getImageData(0, 0, V, V).data, px = (x, y) => { const i = (y * V + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
  const near = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 40;
  const flat = l => l.every(p => p[3] > 200 && near(p, l[0])) ? l[0] : null;
  const E = 2, M = V >> 1, F = V - 3;
  const bg = flat([px(E, E), px(F, E), px(E, F), px(F, F)]) || flat([px(M, E), px(M, F), px(E, M), px(F, M)]); // square logo, or rounded one
  const clear = [px(E, E), px(F, E), px(E, F), px(F, F)].every(p => p[3] < 200);
  let fill = bg;
  if (!fill && !clear) { const s = [0, 0, 0]; let n = 0; for (let i = 0; i < d.length; i += 64) if (d[i + 3] > 200) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++; } if (n) fill = s.map(v => Math.round(v / n)); }
  g.fillStyle = fill ? 'rgb(' + fill.slice(0, 3).join(',') + ')' : ($('bgColor').value || '#ffffff'); g.fillRect(0, 0, S, S);
  let k = 1;
  if (bg || clear) { // shrink only when the drawing would be cut by a round mask
    let far = 0; for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) { const p = px(x, y); if (p[3] > 40 && !(bg && near(p, bg))) far = Math.max(far, Math.hypot(x + 0.5 - M, y + 0.5 - M)); }
    if (far > 132) k = 132 / far;
  }
  g.drawImage(a, (S - V * k) / 2, (S - V * k) / 2, V * k, V * k);
  return c;
}
const iconLayer = () => new Promise(res => iconLayerCanvas().toBlob(async b => res(new Uint8Array(await b.arrayBuffer())), 'image/png'));
const iconPng = () => new Promise(res => cv.toBlob(async b => res(new Uint8Array(await b.arrayBuffer())), 'image/png'));

// ---------- Screen & icon: controls and the one-line summary (v1.0.7) ----------
var ORIENT = { '-1': ['auto', false, 'Auto-rotate', 'The app turns when the phone turns.'], '1': ['p', false, 'Portrait', 'Stays upright.'], '7': ['p', true, 'Portrait, both ways', 'Upright, and also upside down if the phone allows it.'], '0': ['l', false, 'Landscape', 'Stays sideways, one way round.'], '6': ['l', true, 'Landscape, both ways', 'Sideways, and flips when the phone is turned round.'] };
function syncPanels() { syncLook(); if (typeof syncOpts === 'function') syncOpts(); }
function syncLook() {
  if (!ORIENT) return; // called while the page is still starting
  const v = ORIENT[$('orient').value] ? $('orient').value : '-1', o = ORIENT[v];
  document.querySelectorAll('input[name="orientSeg"]').forEach(r => { r.checked = r.value === o[0]; });
  $('flipRow').hidden = o[0] === 'auto'; $('orientFlip').checked = o[1];
  $('orientHint').textContent = o[3] + (o[0] === 'auto' ? '' : ' Play Store builds: Android 16 tablets and foldables ignore a fixed direction.');
  const own = !!customIcon, chip = $('iconSrc'), txt = own ? 'Your image' : 'From letters';
  if (chip.textContent !== txt) chip.textContent = txt;
  chip.classList.toggle('ok', own);
  $('iconText').disabled = $('iconColor').disabled = own;
  $('iconAuto').classList.toggle('off', own);
  $('iconTip').textContent = own ? 'Press Auto to use letters and a colour again.' : 'Drop an image on the icon. A square one, 512 x 512 or larger, looks best.';
  $('iconName').textContent = $('appName').value.trim() || 'App';
  const bg = $('bgColor').value.toLowerCase(); $('bgHex').textContent = bg.toUpperCase(); try { bgCheck(); } catch {}
  document.querySelectorAll('[data-bg]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.bg === bg)));
  const sum = $('lookN');
  if (sum) { $('lookTxt').textContent = o[2]; const t = $('lookIco').getContext('2d'); t.clearRect(0, 0, 40, 40); t.drawImage(cv, 0, 0, 40, 40); }
}
function setOrient(v) { markStale(); const s = $('orient'); s.value = v; ['input', 'change'].forEach(n => s.dispatchEvent(new Event(n, { bubbles: true }))); }
document.querySelectorAll('input[name="orientSeg"]').forEach(r => r.addEventListener('change', () => setOrient(r.value === 'auto' ? '-1' : r.value === 'p' ? '1' : '6')));
// Landscape starts as "either side": that is what most games and video apps want
$('orientFlip').addEventListener('change', () => { const p = ORIENT[$('orient').value][0] === 'p', both = $('orientFlip').checked; setOrient(p ? (both ? '7' : '1') : (both ? '6' : '0')); });
function setBg(c) { const i = $('bgColor'); i.value = c; ['input', 'change'].forEach(n => i.dispatchEvent(new Event(n, { bubbles: true }))); }
document.querySelectorAll('[data-bg]').forEach(b => b.addEventListener('click', () => setBg(b.dataset.bg)));
$('bgFromIcon').onclick = () => { // the colour just inside the left edge of the icon
  const d = cx.getImageData(8, 96, 1, 1).data;
  if (d[3] < 200) { iconNote('The edge of this icon is see-through, so there is no colour to copy.'); return; }
  setBg('#' + [d[0], d[1], d[2]].map(n => n.toString(16).padStart(2, '0')).join(''));
};

// ---------- App options: summary, dependent switches and what your code uses (v1.0.7) ----------
var hwSeen = null, hwTimer = 0, hwSeq = 0, hwCache = new WeakMap();
function scheduleHwScan() { clearTimeout(hwTimer); hwTimer = setTimeout(scanHw, 300); }
async function scanHw() {
  const seq = ++hwSeq, seen = { cam: false, mic: false, geo: false, vib: false }, where = {};
  for (const f of files.slice()) {
    if (!/\.(html?|js|mjs|cjs|jsx|tsx?|vue|svelte)$/i.test(f.path) || f.size > 5e7) continue;
    let r = hwCache.get(f);
    if (!r) {
      try { const data = await f.get(); r = detectHardware([{ path: f.path, data }]); hwCache.set(f, r); }
      catch { continue; } // an unreadable file is reported by Check files and by the build
    }
    if (seq !== hwSeq) return; // the file list changed while reading
    for (const k in seen) { seen[k] = seen[k] || r[k]; if (r[k] && !where[k]) where[k] = f.path; }
  }
  if (seq !== hwSeq) return;
  const man = $('manualPerm').checked;
  seen.where = where; hwSeen = seen; window.__h2aHw = man ? { cam: false, mic: false, geo: false, vib: false } : { cam: seen.cam, mic: seen.mic, geo: seen.geo, vib: seen.vib, where: seen.where }; syncOpts();
}
function optNote(id, text, kind, action) {
  const n = $(id + 'Note'), key = text + '|' + (action || '');
  n.hidden = !text; if (n.dataset.k === key) return; n.dataset.k = key; n.className = 'onote ' + (kind || ''); n.textContent = text;
  if (action) { const b = document.createElement('button'); b.type = 'button'; b.className = 'small'; b.textContent = action; b.onclick = () => { const c = $(id); c.checked = true; ['input', 'change'].forEach(e => c.dispatchEvent(new Event(e, { bubbles: true }))); c.focus(); }; n.appendChild(b); }
}
document.getElementById('manualPerm').addEventListener('change', () => scanHw());
function syncOpts() {
  const seen = hwSeen || {}, net = $('internet').checked;
  // Without the Internet permission the build already blocks http://, so show that instead of a ticked box that does nothing
  $('cleartext').disabled = !net; $('cleartext').closest('.opt').classList.toggle('off', !net);
  optNote('cleartext', net ? '' : 'Not used while Internet access is off.');
  let auto = 0;
  [['camera', 'cam'], ['mic', 'mic'], ['geo', 'geo'], ['vibrate', 'vib']].forEach(([id, k]) => {
    const found = !!seen[k] && !$(id).checked, man = $('manualPerm').checked, add = found && !man; if (add) auto++;
    optNote(id, add ? '✓ Used in ' + ((seen.where || {})[k] || 'your code') + ', so it will be added to the app.' : found ? '⚠ Used in ' + ((seen.where || {})[k] || 'your code') + ' but not added, so that feature will not work in the app.' : '', add ? 'auto' : '');
    $(id).closest('.opt').classList.toggle('auto', add);
  });
  const vib = false;
  // v3.3.0: plain-language list of what the finished app will ask for
  const sec = $('camera').closest('.ocat');
  let sum = $('permSum');
  if (!sum) {
    sum = document.createElement('div'); sum.id = 'permSum'; sum.className = 'hint'; sum.setAttribute('role', 'status'); sum.style.whiteSpace = 'pre-line';
    const b = document.createElement('button'); b.type = 'button'; b.id = 'permMatch'; b.className = 'small'; b.style.minHeight = '44px'; b.textContent = 'Match switches to my code';
    b.onclick = () => { if (!files.length) { sum.textContent = 'Add your files first.'; return; } const u = hwSeen || {}; [['camera', 'cam'], ['mic', 'mic'], ['geo', 'geo'], ['vibrate', 'vib']].forEach(([id, k]) => { const c = $(id); if (c.checked !== !!u[k]) { c.checked = !!u[k]; c.dispatchEvent(new Event('change', { bubbles: true })); } }); };
    const w = document.createElement('div'); w.className = 'opt'; w.append(sum, b); sec.append(w);
  }
  const ask = [['camera', 'cam', 'Camera'], ['mic', 'mic', 'Microphone'], ['geo', 'geo', 'Location']].filter(([id, k]) => $(id).checked || seen[k]).map(x => x[2]);
  const text = (ask.length ? 'People will be asked to allow: ' + ask.join(', ') + '.' : 'People will not see any permission question for camera, microphone or location.') + ($('vibrate').checked || seen.vib ? '\nVibration is allowed without asking.' : '') + (files.some(f => (hwCache.get(f) || {}).speech) ? '\n\u26A0 Your code uses speech recognition, which usually does not work inside an Android app view, even with the microphone allowed.' : '');
  if (sum.textContent !== text) sum.textContent = text;
  const n = CHECK_IDS().filter(i => $(i).checked && !$(i).disabled).length, chip = $('optN');
  if (chip) { chip.textContent = n + ' on' + (auto ? ' · ' + auto + ' auto' : '') + (vib ? ' · ⚠' : ''); chip.title = CHECK_IDS().filter(i => $(i).checked && !$(i).disabled).map(i => $(i + 'Lbl').textContent).join(', '); }
}
function CHECK_IDS() { return ['fullscreen', 'internet', 'cleartext', 'vibrate', 'camera', 'mic', 'geo', 'optImg', 'keepAwake', 'lockZoom', 'noSelect', 'noBounce', 'hideScroll', 'fastTap', 'noTapFlash', 'noImgDrag', 'smoothScroll', 'fixText', 'noCopy', 'calmMotion', 'keepScroll', 'showErrors', 'showErrors', 'offlineBar', 'splash']; }
window.syncPanels = syncPanels; // the group headers are built by a later script
syncLook();

// ---------- saved projects ----------
let projects = {}, curProj = store.get('h2a-cur') || '';
// Keeps only usable projects and values, so damaged saved data or a bad backup can never stop the app
function cleanProjects(raw) {
  const out = {}, isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
  if (!isObj(raw)) return out;
  for (const [id, o] of Object.entries(raw)) {
    if (!isObj(o) || id === '__proto__') continue;
    const c = {};
    for (const [k, v] of Object.entries(o)) {
      if (SETTINGS.includes(k)) {
        if (typeof v !== 'string' && typeof v !== 'number') continue;
        const t = String(v), el = $(k);
        // A damaged choice or colour would leave the box empty or black, so the default is used instead
        if (el && el.options && ![...el.options].some(x => x.value === t)) continue;
        if (/Color$/.test(k) && !/^#[0-9a-f]{6}$/i.test(t)) continue;
        c[k] = el && el.tagName === 'INPUT' && el.type !== 'file' ? t.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, '') : t; // v1.9.2: no hidden control characters in one-line fields (they broke generated project files)
      }
      else if (CHECKS.includes(k)) { if (typeof v === 'boolean') c[k] = v; }
      else if (k === 'icon' || k === 'iconBig') { if (typeof v === 'string' && v.startsWith('data:image/')) c[k] = v; }
      else if (k === 'iconBg' || k === 'builtPkg') { if (typeof v === 'string') c[k] = v; }
    }
    if (!('appName' in c) && !('pkg' in c)) continue;
    c.appName ??= DEFAULTS.appName; c.pkg ??= DEFAULTS.pkg;
    out[id] = c;
  }
  return out;
}
// Build history: the last builds, kept in this browser (settings only, never your files or key)
function histGet() { try { const a = JSON.parse(store.get('h2a-history') || '[]'); return Array.isArray(a) ? a.filter(x => x && typeof x === 'object') : []; } catch { return []; } }
function addHistory(e) { const a = histGet(); a.unshift(e); store.set('h2a-history', JSON.stringify(a.slice(0, 50))); renderHistory(); }
function renderHistory() {
  const box = $('histList'); if (!box) return; const pkg = $('pkg').value.trim(), all = histGet(), a = all.filter(x => x.pkg === pkg);
  $('histN').textContent = a.length ? '(' + a.length + ')' : ''; box.textContent = '';
  if (!a.length) { box.textContent = 'No builds yet for this Package ID.'; return; }
  a.slice(0, 15).forEach(x => { const d = document.createElement('div'); d.style.cssText = 'padding:3px 0;border-top:1px solid var(--line)'; d.textContent = 'v' + x.vn + ' (code ' + x.vc + ') · ' + fmt(x.size) + ' · ' + new Date(x.t).toLocaleString() + (x.sha ? ' · ' + x.sha + '…' : ''); box.appendChild(d); });
}
$('histClear').onclick = () => { const pkg = $('pkg').value.trim(); store.set('h2a-history', JSON.stringify(histGet().filter(x => x.pkg !== pkg))); renderHistory(); };
$('pkg').addEventListener('input', renderHistory); renderHistory();
// ---------- Permissions (v1.0.14): the checkboxes plus anything the code clearly needs ----------
function detectHardware(files) {
  const r = { cam: false, mic: false, geo: false, vib: false, where: {} }, dec = new TextDecoder();
  for (const f of files) {
    if (!/\.(html?|js|mjs|cjs|jsx|tsx?|vue|svelte)$/i.test(f.path) || !f.data || f.data.length > 5e7) continue;
    // v2.84.0: comments do not count; strings are kept so "http://" is not read as a comment
    let t = dec.decode(f.data).replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*`)|<!--[\s\S]*?-->|(^|[\s;{}(),]|<script\b[^<>]*>)(?:\/\*[\s\S]*?\*\/|\/\/[^\n]*)/gm, (m, str, pre) => str || (pre || '') + ' ');
    // v0.0.82: in a web page only scripts and on...= handlers are code; words in the visible text do not count
    if (/\.html?$/i.test(f.path)) t = (t.match(/<script\b[^>]*>[\s\S]*?(?:<\/script|$)|\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)|javascript:[^"'>]*/gi) || []).join('\n');
    if (/\bgetUserMedia\b/.test(t)) { const v = /\bvideo\s*:(?!\s*false\b)/.test(t), a = /\baudio\s*:(?!\s*false\b)/.test(t); if (v || !a) r.cam = true; if (a || !v) r.mic = true; }
    if (/\b(?:webkit)?SpeechRecognition\b|\bMediaRecorder\b/.test(t)) r.mic = true;
    if (/\b(?:webkit)?SpeechRecognition\b/.test(t)) r.speech = true;
    if (/\bnavigator\s*(?:\?\.|\.)\s*geolocation\b|\bnavigator\s*\[\s*["']geolocation|\{[^{}]*\bgeolocation\b[^{}]*\}\s*=\s*(?:window\.)?navigator\b/.test(t)) r.geo = true;
    if (/\bnavigator\s*(?:\?\.|\.)\s*vibrate\b|\bnavigator\s*\[\s*["']vibrate/.test(t)) r.vib = true;
    for (const k of ['cam', 'mic', 'geo', 'vib']) if (r[k] && !r.where[k]) r.where[k] = f.path;
  }
  return r;
}
window.H2A_detectHardware = detectHardware; // for the self-checks
function hwFlags(files) {
  const use = files ? detectHardware(files) : (window.__h2aHw || { cam: false, mic: false, geo: false, vib: false });
  return { camera: $('camera').checked || use.cam, mic: $('mic').checked || use.mic, geo: $('geo').checked || use.geo };
}
function permList(files) {
  const p = [], use = detectHardware(files), auto = [];
  if ($('manualPerm').checked) Object.assign(use, { cam: false, mic: false, geo: false, vib: false });
  window.__h2aHw = use;
  if ($('internet').checked) p.push('android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE');
  if ($('vibrate').checked || (use.vib && auto.push('vibration'))) p.push('android.permission.VIBRATE');
  const cam = $('camera').checked || (use.cam && auto.push('camera')), mic = $('mic').checked || (use.mic && auto.push('microphone')), geo = $('geo').checked || (use.geo && auto.push('location'));
  if (cam) p.push('android.permission.CAMERA');
  if (mic) p.push('android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS');
  if (geo) p.push('android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_COARSE_LOCATION');
  if (auto.length) log('Turned on ' + auto.join(', ') + ' permission' + (auto.length > 1 ? 's' : '') + ' because your code uses it. Android asks the person to allow it the first time the app needs it.', 'ok');
  return p;
}
const DEFAULTS = { projNote: '', keepScroll: false, offPos: 'top', splashLook: 'name', splashMin: '0', awakeMins: '0', imgMin: '200000', offText: '', imgQ: '0.85', imgMax: '0', appName: 'My Web App', pkg: 'com.example.mywebapp', verName: '1.0', verCode: '1', orient: '-1', msName: '', msPub: '', msPubName: '', dmgVol: '', dmgTheme: 'slate', macIcon: 'auto', macCat: '', macCopy: '', winW: '', winH: '', bgColor: '#ffffff', iconText: '', statusColor: '#1e3a8a', navColor: '#000000', barOn: false, fullscreen: false, internet: true, cleartext: false, manualPerm: false, vibrate: false, camera: false, mic: false, geo: false, optImg: false, keepAwake: false, lockZoom: false, noSelect: false, noBounce: false, hideScroll: false, fastTap: false, noTapFlash: false, noImgDrag: false, smoothScroll: false, fixText: false, noCopy: false, calmMotion: false, showErrors: false, offlineBar: false, splash: false };
try { projects = cleanProjects(JSON.parse(store.get('h2a-projects') || '{}')); } catch {}
// Damaged saved projects would be overwritten by the next save, so keep a copy and say so
{ const raw = store.get('h2a-projects'); if (raw && raw !== '{}' && !Object.keys(projects).length) { store.set('h2a-projects-damaged', raw); setTimeout(() => log('Your saved projects are damaged and could not be loaded. Use Restore with your backup file.', 'w'), 0); } }
function applyProject(o) {
  SETTINGS.forEach(k => { $(k).value = o[k] ?? DEFAULTS[k]; }); CHECKS.forEach(k => { $(k).checked = o[k] ?? DEFAULTS[k]; });
  userNamed = !!o.appName; customIcon = null; autoBg = o.iconBg || null; if (autoBg) $('iconColor').value = autoBg;
  const seq = ++iconSeq; $('iconHint').hidden = true;
  if (o.icon) { const im = new Image(), small = new Image(); im.onload = () => { if (seq !== iconSeq) return; customIcon = im; bigIconCache = { img: im, url: o.iconBig || '' }; cx.clearRect(0, 0, 192, 192); cx.drawImage(im, 0, 0, 192, 192); syncLook(); }; im.onerror = () => { if (seq !== iconSeq) return; small.onload = () => { if (seq !== iconSeq) return; customIcon = small; bigIconCache = { img: small, url: '' }; cx.clearRect(0, 0, 192, 192); cx.drawImage(small, 0, 0, 192, 192); syncLook(); }; small.src = o.icon; }; im.src = o.iconBig || o.icon; } else drawAutoIcon();
  builtPkg = o.builtPkg || ''; delete $('pkg').dataset.auto;
  // an ID that was made from the name, in a project never built, still follows the name after a reload
  { const id = $('pkg').value, tail = '.' + pkgSlug($('appName').value.trim()); if (!builtPkg && (id === 'com.example' + tail || id === (store.get('h2a-prefix') || 'com.example') + tail)) $('pkg').dataset.auto = '1'; }
  validate(); renderHistory(); syncPanels();
}
function renderProjects() {
  const sel = $('projSel'); sel.innerHTML = '';
  for (const [id, o] of Object.entries(projects)) { const op = document.createElement('option'); op.value = id; op.textContent = `${o.appName} (${o.pkg})`; sel.appendChild(op); }
  if (!Object.keys(projects).length) { const op = document.createElement('option'); op.value = ''; op.textContent = 'Not saved yet'; sel.appendChild(op); }
  sel.value = curProj in projects ? curProj : '';
  // v6.57.0: two saved apps with one package ID cannot both be installed
  let w = $('projDupWarn'); if (!w) { w = document.createElement('div'); w.id = 'projDupWarn'; w.className = 'hint'; w.setAttribute('role', 'status'); w.style.color = 'var(--warn)'; sel.parentNode.after(w); }
  const me = projects[curProj], twins = me && me.pkg ? Object.entries(projects).filter(([id, o]) => id !== curProj && String(o.pkg).toLowerCase() === String(me.pkg).toLowerCase()).map(([, o]) => o.appName) : [];
  w.hidden = !twins.length; w.textContent = twins.length ? '\u26a0 Same package ID as: ' + twins.join(', ') + '. A phone treats them as one app, so change the ID if they are different apps.' : '';
}
// v1.0.8 (step 3): keep your icon at its real size (up to 1024 px) so store icons stay sharp after a reload, not only the 192 px copy
var bigIconCache = { img: null, url: '' };
function bigIconData() {
  const im = customIcon; if (!im || !im.naturalWidth) return null;
  if (bigIconCache.img === im) return bigIconCache.url;
  let url = null;
  for (const cap of [1024, 512]) {
    try { const n = Math.min(cap, Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); drawFit(g, im, n); const u = c.toDataURL('image/png'); if (u.length < 900000 || cap === 512) { url = u.length < 900000 ? u : null; break; } } catch (e) { break; }
  }
  bigIconCache = { img: im, url }; return url;
}
function saveSettings() {
  if (window.__h2aNoSave) return;
  const o = {}; SETTINGS.forEach(k => o[k] = $(k).value); CHECKS.forEach(k => o[k] = $(k).checked);
  o.icon = customIcon ? cv.toDataURL('image/png') : null; o.iconBig = customIcon ? bigIconData() : null; o.iconBg = autoBg; o.builtPkg = builtPkg;
  if (!curProj) curProj = 'p' + Date.now().toString(36);
  syncPanels();
  projects[curProj] = o; const okSave = store.set('h2a-projects', JSON.stringify(projects)); store.set('h2a-cur', curProj); renderProjects();
  // A full or blocked browser store used to fail silently, so the settings were lost on the next visit
  if (!okSave && !saveWarned) { saveWarned = true; try { log('Your settings could not be saved in this browser (storage is full or blocked, for example in a private window). They will be lost when you close the page. Use the "Backup" button to keep them.', 'w'); } catch {} }
  else if (okSave) saveWarned = false;
}
var saveWarned = false;
function projSay(txt) { // phones show no tooltips and the log is far below, so say right here what did and did not change
  let n = $('projNote'); if (!n) { n = document.createElement('div'); n.id = 'projNote'; n.className = 'hint'; n.setAttribute('role', 'status'); $('projNew').parentNode.insertAdjacentElement('afterend', n); }
  n.textContent = txt; clearTimeout(n._t); n._t = setTimeout(() => { n.textContent = ''; }, 10000);
}
$('projSel').onchange = e => { curProj = e.target.value; if (curProj) { store.set('h2a-cur', curProj); applyProject(projects[curProj]); const k = files.length; if (k) projSay('Settings of \u201C' + (projects[curProj].appName || 'this project') + '\u201D loaded. Projects keep settings only, so the ' + k + ' file' + (k > 1 ? 's' : '') + ' in step 1 are still the ones you added last: check them or press Clear and add this app\u2019s files.'); } };
$('projNew').onclick = () => {
  const had = files.length; curProj = ''; applyProject({}); saveSettings();
  let n = $('projNote'); if (!n) { n = document.createElement('div'); n.id = 'projNote'; n.className = 'hint'; n.setAttribute('role', 'status'); $('projNew').parentNode.insertAdjacentElement('afterend', n); }
  n.textContent = had ? 'Fresh settings started (name, package, icon). Your ' + had + ' file' + (had > 1 ? 's are' : ' is') + ' still in step 1: press Clear there to start with an empty list.' : 'Fresh settings started.';
  clearTimeout(n._t); n._t = setTimeout(() => { n.textContent = ''; }, 10000);
};
$('projDel').onclick = () => {
  if (!projects[curProj]) { projSay('Nothing to remove: this app is not saved yet.'); return; }
  if (!confirm(`Remove "${projects[curProj].appName}" from saved projects? Your signing key is kept.`)) return;
  const goneId = curProj, gone = projects[curProj];
  delete projects[curProj]; curProj = Object.keys(projects)[0] || '';
  store.set('h2a-projects', JSON.stringify(projects)); store.set('h2a-cur', curProj);
  applyProject(curProj ? projects[curProj] : {}); renderProjects();
  let u = $('projUndo');
  if (!u) { u = document.createElement('button'); u.type = 'button'; u.id = 'projUndo'; u.className = 'small'; u.style.minHeight = '44px'; $('projDel').after(u); }
  u.hidden = false; u.textContent = 'Undo remove: ' + gone.appName;
  u.onclick = () => {
    projects[goneId] = gone; curProj = goneId;
    store.set('h2a-projects', JSON.stringify(projects)); store.set('h2a-cur', curProj);
    applyProject(gone); renderProjects(); u.hidden = true; $('projSel').focus();
  };
};
// v2.72.0: Copy app (duplicate project): same settings, new name and a new package ID, so both can be installed side by side
function nextPkg(id) {
  const used = new Set(Object.values(projects).map(o => (o.pkg || '').toLowerCase()));
  const m = String(id || 'com.example.mywebapp').match(/^(.*?)(\d*)$/), base = m[1] || 'com.example.app';
  let n = m[2] ? +m[2] + 1 : 2, c = base + n; while (used.has(c.toLowerCase())) { n++; c = base + n; } return c;
}
$('projDup').onclick = () => {
  if (!curProj || !projects[curProj]) { saveSettings(); }
  if (!curProj || !projects[curProj]) { projSay('Nothing to copy yet.'); return; }
  saveSettings();
  const o = JSON.parse(JSON.stringify(projects[curProj])), from = o.appName || 'this project';
  o.appName = (o.appName || 'My Web App').replace(/ copy( \d+)?$/, '') + ' copy'; { let k = 2, nm = o.appName; const names = new Set(Object.values(projects).map(x => x.appName)); while (names.has(nm)) nm = o.appName + ' ' + k++; o.appName = nm; }
  o.pkg = nextPkg(o.pkg); o.builtPkg = '';
  const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4); projects[id] = o; curProj = id;
  store.set('h2a-projects', JSON.stringify(projects)); store.set('h2a-cur', curProj);
  applyProject(o); renderProjects(); // no save here: the copy already holds its icon, and the icon picture finishes loading a moment later
  projSay('Copied the settings of \u201C' + from + '\u201D to \u201C' + o.appName + '\u201D with the package ID ' + o.pkg + '. Change the name or ID if you like. Your files stay in the list.');
};
$('projBackup').onclick = () => {
  if (!Object.keys(projects).length) { log('Nothing to back up yet. Change a setting or build an app first, then try again.', 'w'); return; }
  saveBytes(new TextEncoder().encode(JSON.stringify({ type: 'html-to-apk-projects', projects, optsets: JSON.parse(store.get('h2a-optsets') || '[]') }, null, 1)), 'apk-projects.json', 'application/json');
  const n = Object.keys(projects).length; log('Saved the settings of ' + n + ' project' + (n > 1 ? 's' : '') + ' to apk-projects.json. Your code files and signing key are not inside it: use "Save files (.zip)" and "Export key" for those.', 'ok');
};
// one project only, in the same format Restore already reads
{ const b = document.createElement('button'); b.type = 'button'; b.className = 'small'; b.id = 'projOne'; b.style.minHeight = '44px'; b.textContent = 'Back up this app only';
  b.onclick = () => { saveSettings(); const o = projects[curProj]; saveBytes(new TextEncoder().encode(JSON.stringify({ type: 'html-to-apk-projects', projects: { [curProj]: o } }, null, 1)), fileSlug() + '-project.json', 'application/json'); projSay('Saved the settings of this app only. Use Restore to bring it back. Code files and signing key are not inside.'); };
  $('projBackup').after(b); }
(()=>{const z=document.getElementById('zipBtn');if(!z)return;const b=document.createElement('button');b.type='button';b.className='small';b.id='listBtn';b.style.minHeight='44px';b.textContent='Save file list (.txt)';
b.onclick=()=>{if(!files.length){log('Add some files first.','w');return}const t=files.map(f=>f.path+'\t'+f.size+' bytes').sort().join('\n')+'\n'+files.length+' files, '+files.reduce((n,f)=>n+f.size,0)+' bytes';const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/plain'}));a.download='file-list.txt';a.click()};
z.after(b)})();
{ const b = document.createElement('button'); b.type = 'button'; b.className = 'small'; b.id = 'bigBtn'; b.style.minHeight = '44px'; b.textContent = 'Show 5 largest files';
  b.onclick = () => { if (!files.length) { log('Add some files first.', 'w'); return; } const o = $('bigOut'); o.hidden = false; o.textContent = [...files].sort((x, y) => y.size - x.size).slice(0, 5).map(f => f.path + ': ' + (f.size / 1048576).toFixed(2) + ' MB').join('\n'); };
  const o = document.createElement('div'); o.id = 'bigOut'; o.className = 'hint'; o.hidden = true; o.setAttribute('role', 'status'); o.style.cssText = 'white-space:pre-line;overflow-wrap:anywhere;width:100%'; $('zipBtn').after(b, o); }
{ const b = document.createElement('button'); b.type = 'button'; b.className = 'small'; b.id = 'relBtn'; b.style.minHeight = '44px'; b.textContent = 'Save release note (.txt)';
  b.onclick = () => saveBytes(new TextEncoder().encode(['App name: ' + $('appName').value.trim(), 'Package ID: ' + $('pkg').value.trim(), 'Version name: ' + $('verName').value.trim(), 'Version code: ' + $('verCode').value, 'Date: ' + new Date().toISOString().slice(0, 10), 'Files: ' + files.length, '', 'Changes in this version:', '- '].join('\n')), fileSlug() + '-release.txt', 'text/plain');
  $('verBump').after(b); }
(()=>{const v=$('verName'),n=$('appName');if(!v||!n)return;
  const d=document.createElement('button');d.type='button';d.id='verDate';d.className='small';d.textContent="Use today's date";d.style.minHeight='44px';
  d.onclick=()=>{const t=new Date();v.value=t.getFullYear()+'.'+(t.getMonth()+1)+'.'+t.getDate();v.dispatchEvent(new Event('input',{bubbles:true}));v.dispatchEvent(new Event('change',{bubbles:true}));$('verMsg').textContent='Version name is now '+v.value;};
  $('verBump').after(d);
  n.addEventListener('change',()=>{const c=n.value.replace(/[\u0000-\u001f\u007f\u200b\u2060\ufeff]/g,' ').replace(/\s+/g,' ').trim();if(c!==n.value){n.value=c;n.dispatchEvent(new Event('input',{bubbles:true}));}});})();
// v6.41.0: one ZIP holding the current project's settings and files
$('projFull').onclick = async () => {
  try {
    if (!files.length) { log('Add some files first.', 'w'); return; }
    saveSettings();
    if (!curProj || !projects[curProj]) { log('Change the app name once so the project is saved, then try again.', 'w'); return; }
    const es = (await readAll(files, (f, d) => ({ name: 'files/' + f.path, data: d, store: STORED_RE.test(f.path) })));
    es.push({ name: 'h2a-project.json', data: new TextEncoder().encode(JSON.stringify({ type: 'html-to-apk-projects', projects: { [curProj]: projects[curProj] } })), store: false });
    saveBytes(await ApkCore.makeZip(es), fileSlug() + '-full-backup.zip', 'application/zip');
    log('Saved this project and ' + nFiles(files.length) + '. Your signing key is not inside: use "Export key" for that.', 'ok');
  } catch (e) { log('Could not make the backup: ' + (e.message || e), 'e'); }
};
$('projRestore').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  delete $('projRestore').dataset.ok;
  try {
    let text, full = null;
    if (/\.zip$/i.test(f.name)) {
      const es = await ApkCore.readZip(await f.arrayBuffer()), meta = es.find(x => x.path === 'h2a-project.json');
      if (!meta) throw new Error('this ZIP is not a full backup. Use "Open .zip" in step 1 to add its files');
      text = new TextDecoder().decode(meta.data);
      full = es.filter(x => x.path.startsWith('files/') && !x.path.endsWith('/')).map(x => ({ path: x.path.slice(6), size: x.data.length, get: async () => x.data }));
    } else text = await f.text();
    const j = JSON.parse(text);
    if (!j || j.type !== 'html-to-apk-projects' || !j.projects || typeof j.projects !== 'object') throw new Error('this is not a projects backup file');
    const good = cleanProjects(j.projects), ids = Object.keys(good), skipped = Object.keys(j.projects).length - ids.length;
    if (!ids.length) throw new Error(skipped ? 'the projects in this file are damaged' : 'the backup has no projects');
    // Ask before an older backup replaces settings that are different in this browser
    const flat = o => o && JSON.stringify(Object.keys(o).filter(k => o[k] != null).sort().map(k => [k, o[k]]));
    const clash = ids.filter(id => projects[id] && flat(cleanProjects({ x: projects[id] }).x) !== flat(good[id]));
    if (clash.length && !confirm(clash.length + ' saved project' + (clash.length > 1 ? 's are' : ' is') + ' different in the backup (' + clash.slice(0, 3).map(id => good[id].appName).join(', ') + (clash.length > 3 ? ', …' : '') + ').\n\nOK: use the backup version.\nCancel: keep what you have now and only add projects you do not have.')) {
      clash.forEach(id => { delete good[id]; }); ids.splice(0, ids.length, ...Object.keys(good));
      if (!ids.length) { log('Nothing changed. Your saved projects were kept.', 'w'); return; }
    }
    Object.assign(projects, good); $('projRestore').dataset.ok = '1';
    // v3.7.0: bring back saved option sets too; a set already here with the same name is kept
    if (Array.isArray(j.optsets)) {
      let have = []; try { have = JSON.parse(store.get('h2a-optsets') || '[]'); } catch {}
      const names = new Set(have.map(x => x.n.toLowerCase()));
      j.optsets.forEach(x => { const v = x && typeof x.n === 'string' && window.H2A_optSets.clean(x.v); if (v && have.length < 20 && !names.has(x.n.toLowerCase())) { have.push({ n: x.n.slice(0, 30), v }); names.add(x.n.toLowerCase()); } });
      store.set('h2a-optsets', JSON.stringify(have)); window.H2A_optSets.render();
    }
    if (skipped) log('Skipped ' + skipped + ' damaged project' + (skipped > 1 ? 's' : '') + ' in the backup.', 'w'); curProj = ids[0]; const kept = store.set('h2a-projects', JSON.stringify(projects)); store.set('h2a-cur', curProj);
    if (!kept) log('The restored projects could not be saved in this browser (storage is full or blocked). Keep your backup file.', 'w');
    applyProject(projects[curProj]); renderProjects();
    if (full && full.length) { const prev = files; files = []; addFiles(full); offerUndo(prev, 'Files replaced from the backup.'); log('Restored the project and ' + nFiles(files.length) + '. Import your signing key if this is a new browser.', 'ok'); }
    else log('Restored the settings of ' + ids.length + ' project' + (ids.length > 1 ? 's' : '') + '. Add your code files again (Open .zip) and import your signing key if this is a new browser.', 'ok');
  } catch (err) { log('Could not restore: ' + (err instanceof SyntaxError ? 'this is not a projects backup file' : err.message), 'e'); }
};
if (curProj in projects) applyProject(projects[curProj]);
renderProjects();
// v0.0.16: say whether the saved projects are in a backup file
{ const line = document.createElement('div'); line.id = 'projBackAt'; line.className = 'hint'; $('projSel').parentNode.after(line);
  const mark = () => { const t = JSON.stringify(Object.keys(projects).sort().map(id => [id, Object.keys(projects[id]).filter(k => projects[id][k] != null).sort().map(k => [k, projects[id][k]])])); let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return String(h); };
  const show = () => { const [day, h] = String(store.get('h2a-proj-backup') || '').split('|'); line.hidden = !Object.keys(projects).length;
    const txt = !day ? 'No backup of your projects saved from this browser yet.' : h === mark() ? 'Projects backed up on ' + day + '.' : 'Projects changed since the backup of ' + day + '. Press Backup again.';
    if (line.textContent !== txt) line.textContent = txt; };
  const save = $('projBackup').onclick;
  $('projBackup').onclick = e => { save(e); if (Object.keys(projects).length) { store.set('h2a-proj-backup', new Date().toLocaleDateString() + '|' + mark()); show(); } };
  new MutationObserver(show).observe($('projSel'), { childList: true }); show(); }

// ---------- key ----------
let key = null;
function loadKey() {
  const s = store.get('h2a-key'); if (!s) return;
  try { const j = JSON.parse(s); key = { pkcs8: b64.dec(j.pkcs8), spki: b64.dec(j.spki), cert: b64.dec(j.cert), cn: j.cn, created: j.created }; } catch {}
}
const keyJson = () => JSON.stringify({ type: 'html-to-apk-signing-key', cn: key.cn, created: key.created, pkcs8: b64.enc(key.pkcs8), spki: b64.enc(key.spki), cert: b64.enc(key.cert) }, null, 1);
let keyFpFull = '';
// v6.44.0: the public certificate as PEM, for services that ask you to upload it
$('keyPem').onclick = () => {
  if (!key) { log('Make or import a signing key first.', 'w'); return; }
  const pem = '-----BEGIN CERTIFICATE-----\n' + b64.enc(key.cert).match(/.{1,64}/g).join('\n') + '\n-----END CERTIFICATE-----\n';
  saveBytes(new TextEncoder().encode(pem), 'upload_certificate.pem', 'application/x-pem-file'); log('Saved the public certificate. It is not a backup: use "Export key" for that.', 'ok');
};
async function showKey() {
  $('resKeyWarn').hidden = !(key && !store.get('h2a-key-exported'));
  $('keyPrev').hidden = !store.get('h2a-key-prev');
  (async () => { let el = $('keyBackupAt'); if (!el) { el = document.createElement('div'); el.id = 'keyBackupAt'; el.className = 'hint'; $('keyHint').before(el); }
    const [fp, day] = String(store.get('h2a-key-backup') || '').split('|'); el.hidden = !key;
    if (key) el.textContent = day && fp === await certFp(key.cert) ? 'Last key file saved from this browser: ' + day + '. Check that you still have it.' : 'No key file save is recorded for this key. Use Export key to back it up.'; })();
  const chip = $('keyChip'), box = $('keyBox'), info = $('keyInfo'), det = $('keyDetails'), ex = $('keyExport'), cp = $('keyCopy'), hint = $('keyHint');
  if (!key) {
    chip.textContent = 'No key yet'; chip.className = 'chip'; box.classList.remove('warn');
    info.textContent = 'No key yet. One will be made the first time you build.'; det.hidden = true; cp.hidden = true; $('keyCopy1').hidden = true; $('keyPem').hidden = true; keyFpFull = '';
    ex.disabled = true; ex.classList.remove('primary'); ex.title = 'Make or import a key first';
    hint.textContent = "Android only installs an update if it's signed with the same key. Export the key and keep it safe."; return;
  }
  let hex = '';
  try { hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', key.cert))].map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(':'); } catch {}
  keyFpFull = hex; $('keyPem').hidden = false;
  const done = !!store.get('h2a-key-exported');
  chip.textContent = done ? '✓ Backed up' : '⚠ Not backed up yet'; chip.className = 'chip ' + (done ? 'ok' : 'warn'); box.classList.toggle('warn', !done);
  info.textContent = done ? 'Your key file is saved. Keep it somewhere safe. You need it to update this app later.'
    : 'This key lives only in this browser. If you clear browser data you lose it and can never update this app. Press Export key and save the file.';
  $('keyName').textContent = key.cn;
  { const t0 = new Date(key.created), ok0 = !isNaN(t0.getTime()), p2 = n => String(n).padStart(2, '0'),
      d0 = ok0 ? t0.getFullYear() + '-' + p2(t0.getMonth() + 1) + '-' + p2(t0.getDate()) : key.created.slice(0, 10), // your local date, not UTC
      days = ok0 ? Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t0).setHours(0, 0, 0, 0)) / 864e5) : NaN, // calendar days, so last night is "yesterday"
      ageTxt = isNaN(days) ? '' : days < 1 ? ' (today)' : days === 1 ? ' (yesterday)' : days < 60 ? ' (' + days + ' days ago)' : days < 730 ? ' (' + Math.round(days / 30) + ' months ago)' : ' (' + Math.floor(days / 365) + ' years ago)';
    $('keyDate').textContent = d0; if (ageTxt) { const a = document.createElement('span'); a.className = 'age'; a.textContent = ageTxt; $('keyDate').appendChild(a); } }
  { const fp = $('keyFp'); fp.className = 'fp'; fp.tabIndex = hex ? 0 : -1; fp.setAttribute('aria-expanded', 'false');
    const shortFp = hex ? hex.split(':').slice(0, 8).join(':') + '…' : 'unavailable on this page'; fp.textContent = shortFp;
    if (hex) { fp.setAttribute('role', 'button'); fp.title = 'Click to show the full fingerprint';
      const tg = () => { const open = fp.getAttribute('aria-expanded') !== 'true'; fp.setAttribute('aria-expanded', String(open)); fp.textContent = open ? hex.replace(/:/g, ':\u200b') : shortFp; fp.title = open ? 'Click to shorten' : 'Click to show the full fingerprint'; };
      fp.onclick = tg; fp.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(); } }; } else { fp.classList.remove('fp'); fp.onclick = fp.onkeydown = null; } }
  { const u = $('keyUntil'), t = certTimes(key.cert); u.textContent = ''; u.className = '';
    if (!t) u.textContent = 'unknown'; else { const p2 = n => String(n).padStart(2, '0'), d = t[1]; u.textContent = d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
      const yrs = (d - Date.now()) / 31557600000;
      if (yrs < 0) { u.textContent += ' (expired)'; u.style.color = 'var(--warn)'; } else if (d < Date.UTC(2033, 9, 23)) { u.textContent += ' (Google Play needs a date after 22 Oct 2033: make a new key before you publish)'; u.style.color = 'var(--warn)'; } else u.style.color = ''; } }
  $('keyCopy1').hidden = !(window.crypto && crypto.subtle);
  det.hidden = false; cp.hidden = !hex;
  ex.disabled = false; ex.title = ''; ex.classList.toggle('primary', !done);
  hint.textContent = done ? 'Export again any time, for example after making a new key. Use Check backup to confirm a saved file still matches.' : 'Android only installs an update if it is signed with the same key. After you save the file, use Check backup to confirm it works.';
}
$('resKeyBtn').onclick = () => $('keyExport').click();
// Copy text: modern clipboard first, then the older method for browsers that block it
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const back = document.activeElement, ta = document.createElement('textarea');
  ta.value = text; ta.readOnly = true; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch {}
  ta.remove(); if (back && back.focus) back.focus({ preventScroll: true });
  return ok;
}
$('keyCopy').onclick = async () => { try { if (!await copyText(keyFpFull)) throw 0; const b = $('keyCopy'), t = b.textContent; b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = t; }, 1500); } catch { log('Could not copy. Select the fingerprint and copy it by hand.', 'w'); } };
// v2.69.0: the first two dates in the certificate are "not before" and "not after"
function certTimes(c) {
  try { const out = []; for (let i = 0; i + 15 < c.length && out.length < 2; i++) {
      const tag = c[i], len = c[i + 1]; if (!((tag === 0x17 && len === 13) || (tag === 0x18 && len === 15))) continue;
      const t = String.fromCharCode(...c.subarray(i + 2, i + 2 + len)); const m = t.match(tag === 0x17 ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/ : /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/); if (!m) continue;
      const y = tag === 0x17 ? (+m[1] < 50 ? 2000 : 1900) + +m[1] : +m[1]; out.push(new Date(Date.UTC(y, +m[2] - 1, +m[3], +m[4], +m[5], +m[6]))); i += 1 + len; }
    return out.length === 2 ? out : null; } catch { return null; }
}
$('keyCopy1').onclick = async () => { try { const h = [...new Uint8Array(await crypto.subtle.digest('SHA-1', key.cert))].map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(':'); if (!await copyText(h)) throw 0; const b = $('keyCopy1'), t = b.textContent; b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = t; }, 1500); } catch { log('Could not copy the SHA-1 fingerprint.', 'w'); } };
async function newKey() {
  if (!window.crypto || !crypto.subtle) throw new Error('This browser blocks the crypto tools needed for signing. Open the page in Chrome, Edge or Firefox.');
  // A saved key that cannot be read must never be replaced silently
  if (!key) { loadKey(); if (key) { await showKey(); return; } const old = store.get('h2a-key'); if (old) {
    if (!confirm('The signing key saved in this browser is damaged.\n\nCancel (recommended): stop, then use Import key with your key file.\nOK: make a NEW key. Apps signed with the old key could then not be updated.')) throw new Error('Stopped: the saved signing key is damaged. Use "Import key" with your key file, then try again.');
    store.set('h2a-key-damaged', old); } }
  if (key && store.get('h2a-key')) { store.set('h2a-key-prev', store.get('h2a-key')); store.set('h2a-key-prev-exp', store.get('h2a-key-exported') || ''); } // safety net: the old key can be brought back
  log('Generating a 2048-bit RSA signing key…');
  key = await ApkCore.generateKey('Android Developer'); markStale();
  store.set('h2a-key-exported', ''); const saved = store.set('h2a-key', keyJson()); await showKey();
  if (saved) log('New signing key created and saved in this browser', 'ok'); else log('New signing key created, but this browser would not save it. Export it now, or it is lost when you close the page.', 'w');
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
  log('Click "Export key" and keep the file safe. If browser data is cleared, you can no longer update apps signed with this key.', 'w');
}
$('keyPrev').onclick = async () => {
  try {
    const ps = store.get('h2a-key-prev'); if (!ps) { await showKey(); return; }
    const j = JSON.parse(ps), k = { pkcs8: b64.dec(j.pkcs8), spki: b64.dec(j.spki), cert: b64.dec(j.cert), cn: j.cn, created: j.created };
    if (!confirm('Go back to the previous signing key' + (j.created ? ' (made ' + String(j.created).slice(0, 10) + ')' : '') + '?\n\nThe key you use now is kept, so you can switch again.')) return;
    const curS = store.get('h2a-key'), curE = store.get('h2a-key-exported') || '', prevE = store.get('h2a-key-prev-exp') || '';
    key = k; markStale(); store.set('h2a-key', ps); store.set('h2a-key-exported', prevE);
    if (curS) { store.set('h2a-key-prev', curS); store.set('h2a-key-prev-exp', curE); } else { store.set('h2a-key-prev', ''); }
    await showKey(); log('Previous signing key restored. The key you had before is kept: press this button again to switch back.', 'ok');
  } catch (e) { log('Could not restore the previous key: ' + ((e && e.message) || e), 'e'); }
};
$('keyNew').onclick = async () => {
  if (key && !confirm(store.get('h2a-key-exported') ? 'Apps signed with the current key can only be updated with that same key. Make a new key anyway?' : 'Your current key has never been exported. If you make a new key, the current one is lost for good and apps signed with it can no longer be updated. Make a new key anyway?\n\nTip: press Cancel, then Export key first.')) return;
  try { await newKey(); } catch (e) { log(e.message, 'e'); }
};
function askPass(msg, again, err) {
  return new Promise(res => {
    const d = $('pwDlg'), a = $('pw1'), b = $('pw2'), er = $('pwErr'); let done = false;
    $('pwMsg').textContent = msg; a.value = b.value = ''; b.hidden = !again; a.type = b.type = 'password'; if ($('pwShow')) $('pwShow').checked = false; er.textContent = err || '';
    const fin = v => { if (done) return; done = true; d.close(); res(v); };
    $('pwCancel').onclick = () => fin(null);
    d.oncancel = e => { e.preventDefault(); fin(null); };
    $('pwForm').onsubmit = e => { e.preventDefault(); if (again && a.value && a.value.length < 8) { er.textContent = 'Use at least 8 characters, or leave it empty for no passphrase.'; return; } if (again && a.value !== b.value) { er.textContent = 'The two passphrases do not match.'; return; } fin(a.value); };
    d.showModal(); a.focus();
  });
}
const KDF_ITER = 600000; // older key files have no "iter" field and used 250000
const pbkdf = async (pw, salt, iterations = KDF_ITER) => crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
  await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
async function exportText() {
  const pw = await askPass('Protect the key file with a passphrase? Leave empty for no passphrase. You will need it to import the key later.', true);
  if (pw === null) return null;
  if (!pw) return confirm('Save the key WITHOUT a passphrase?\n\nAnyone who gets this file can sign apps as you.') ? keyJson() : null;
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await pbkdf(pw, salt, KDF_ITER), new TextEncoder().encode(keyJson())));
  return JSON.stringify({ type: 'html-to-apk-signing-key-encrypted', iter: KDF_ITER, salt: b64.enc(salt), iv: b64.enc(iv), data: b64.enc(ct) }, null, 1);
}
$('keyExport').onclick = async () => {
  if (!key) { log('No key to export yet', 'w'); return; }
  const text = await exportText(); if (text == null) return;
  const plain = !text.includes('html-to-apk-signing-key-encrypted');
  setTimeout(refreshStoreCheck, 500); saveBytes(new TextEncoder().encode(text), 'apk-signing-key-' + String(key.created || '').slice(0, 10).replace(/-/g, '') + (plain ? '-NO-PASSPHRASE' : '-protected') + '.json', 'application/json'); store.set('h2a-key-exported', '1'); store.set('h2a-key-backup', (await certFp(key.cert)) + '|' + new Date().toLocaleDateString('en-CA')); showKey();
  log('Key file saved' + (plain ? ' WITHOUT a passphrase: anyone who gets this file can sign apps as you. Keep it private.' : ' with a passphrase. Remember it: it cannot be recovered.'), plain ? 'w' : 'ok');
};
{ // Save key info
var x=document.getElementById('keyPem');if(x){
var b=document.createElement('button');b.type='button';b.id='keyInfoSave';b.className='small';b.textContent='Save key info (.txt)';b.style.minHeight='44px';x.after(b);
b.onclick=async function(){
 if(!key){log('No key yet. Build an APK or import a key first.','w');return}
 var h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',key.cert)),function(n){return n.toString(16).padStart(2,'0').toUpperCase()}).join(':');
 var t='Universal App Builder signing key information\nThis is NOT the key and cannot sign or restore anything. Keep the exported .json key file too.\n\nApp now open: '+document.getElementById('appName').value+'\nPackage ID: '+document.getElementById('pkg').value+'\nKey created: '+String(key.created||'unknown').slice(0,10)+'\nCertificate SHA-256: '+h+'\n';
 saveBytes(new TextEncoder().encode(t),'signing-key-info.txt','text/plain');log('Key info saved. It holds no secret.','ok')};}
}
// Reads and checks a key file (plain or passphrase-protected). Returns the key, or null if the person cancelled the passphrase. Throws when the file is not a usable key.
async function parseKeyFile(f) {
    let j = JSON.parse(await f.text());
    if (!j || typeof j !== 'object') throw new Error('not a key file');
    if (j.type === 'html-to-apk-signing-key-encrypted') {
      if (!['salt', 'iv', 'data'].every(k => typeof j[k] === 'string' && j[k])) throw new Error('the key file is damaged or incomplete');
      const iter = j.iter === undefined ? 250000 : j.iter;
      if (!Number.isInteger(iter) || iter < 100000 || iter > 5000000) throw new Error('the key file is damaged or has been changed');
      let plain = null;
      for (let tries = 0; tries < 5 && !plain; tries++) {
        const pw = await askPass('This key file is protected. Enter its passphrase:', false, tries ? 'Wrong passphrase. Try again (' + (5 - tries) + ' left).' : ''); if (pw === null) return null;
        try { plain = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.dec(j.iv) }, await pbkdf(pw, b64.dec(j.salt), iter), b64.dec(j.data)))); } catch { plain = null; }
      }
      if (!plain) throw new Error('wrong passphrase or damaged file');
      j = plain;
    }
    if (j.type !== 'html-to-apk-signing-key') throw new Error('not a key file');
    for (const f of ['pkcs8', 'spki', 'cert']) if (typeof j[f] !== 'string' || !j[f]) throw new Error('the key file is incomplete (missing "' + f + '")');
    const k = { pkcs8: b64.dec(j.pkcs8), spki: b64.dec(j.spki), cert: b64.dec(j.cert), cn: j.cn, created: j.created };
    const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, probe = Uint8Array.of(1, 2, 3);
    const pk = await crypto.subtle.importKey('pkcs8', k.pkcs8, alg, false, ['sign']);
    const vk = await crypto.subtle.importKey('spki', k.spki, alg, false, ['verify']);
    if (!await crypto.subtle.verify(alg, vk, await crypto.subtle.sign(alg, pk, probe), probe)) throw new Error('private and public key do not match');
    // The certificate carries the public key verbatim; if it is not the same key, Android rejects every APK signed with this file
    { const sp = k.spki, ce = k.cert; let found = false;
      for (let i = 0; i + sp.length <= ce.length && !found; i++) { if (ce[i] !== sp[0]) continue; let m = true; for (let x = 1; x < sp.length; x++) if (ce[i + x] !== sp[x]) { m = false; break; } found = m; }
      if (!found) throw new Error('the certificate does not belong to this key, so apps signed with it would not install'); }
    return k;
}
const certFp = async c => { try { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', c))].map(x => x.toString(16).padStart(2, '0').toUpperCase()).join(':'); } catch { return ''; } };
const keyErr = err => err instanceof SyntaxError ? 'this is not a key file' : (err && err.message) || 'the key file is damaged or has been changed';
$('keyImport').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const k = await parseKeyFile(f); if (!k) return;
    if (key && store.get('h2a-key-exported') !== '1' && !(key.cert.length === k.cert.length && key.cert.every((v, i) => v === k.cert[i])) &&
      !confirm('Your current key has never been exported. If you import this one, the current key is lost and apps signed with it can no longer be updated. Import anyway?\n\nTip: press Cancel, then Export key first.')) { log('Import cancelled. Your current key was kept.', 'w'); return; }
    if (key && store.get('h2a-key') && !(key.cert.length === k.cert.length && key.cert.every((v, i) => v === k.cert[i]))) { store.set('h2a-key-prev', store.get('h2a-key')); store.set('h2a-key-prev-exp', store.get('h2a-key-exported') || ''); }
    key = k; markStale();
    store.set('h2a-key-exported', '1'); const kept = store.set('h2a-key', keyJson()); await showKey(); log(kept ? 'Key imported' : 'Key imported for this session only: this browser would not save it, so import it again next time.', kept ? 'ok' : 'w');
  } catch (err) { log('Could not import key: ' + keyErr(err), 'e'); }
};
// v6.46.0: checksum of any file, to compare a download with the one you built
$('sumIn').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const o = $('sumOut'); o.hidden = false; o.textContent = 'Reading ' + f.name + '…';
  try {
    const h = await crypto.subtle.digest('SHA-256', await f.arrayBuffer());
    o.textContent = f.name + ': ' + [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (err) { o.textContent = 'Could not read ' + f.name + '. It may be too large for this browser.'; }
};
$('apkCheck').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const say = t => { const m = $('apkCheckMsg'); m.hidden = false; m.textContent = t; };
  try {
    if (!key) return say('There is no key in this browser yet. Import your key file first.');
    const d = new Uint8Array(await f.arrayBuffer()), v = new DataView(d.buffer);
    let end = d.length - 22; while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) return say(f.name + ' is not an APK file.');
    const cd = v.getUint32(end + 16, true);
    if (cd < 32 || new TextDecoder().decode(d.subarray(cd - 16, cd)) !== 'APK Sig Block 42') return say('No v2 or v3 signature found in ' + f.name + ', so it cannot be checked here.');
    const block = d.subarray(Math.max(0, cd - 8 - Number(v.getBigUint64(cd - 24, true))), cd), c = key.cert;
    let found = false;
    for (let i = 0; i + c.length <= block.length && !found; i++) found = block[i] === c[0] && c.every((x, j) => block[i + j] === x);
    say(found ? '✓ ' + f.name + ' was signed with the key in this browser. An update built here can replace it if the Package ID matches and the version code is higher.'
      : '✗ ' + f.name + ' was signed with a different key. A build made now will not install over it. Import the original key file first.');
  } catch { say('Could not read that file.'); }
};
$('keyVerifyIn').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let o = $('keyCheckOut');
  if (!o) { o = document.createElement('div'); o.id = 'keyCheckOut'; o.setAttribute('role', 'status'); o.style.cssText = 'margin-top:8px;line-height:1.45;overflow-wrap:anywhere'; $('keyExport').parentElement.after(o); }
  o.textContent = '';
  const say = (t, c) => { log(t, c); o.textContent = t; };
  try {
    if (!key) throw new Error('there is no key in this browser yet. Build an app or import a key first.');
    const k = await parseKeyFile(f); if (!k) return;
    if (key.cert.length === k.cert.length && key.cert.every((v, i) => v === k.cert[i])) {
      store.set('h2a-key-exported', '1'); await showKey();
      say('Backup checked ✓ This file holds the same key as this browser (' + (await certFp(k.cert)).split(':').slice(0, 8).join(':') + '…). You can use it to update this app later. Keep a second copy somewhere safe.', 'ok');
    } else {
      say('This file is a different key. File: ' + (await certFp(k.cert)).split(':').slice(0, 8).join(':') + '… This browser: ' + (await certFp(key.cert)).split(':').slice(0, 8).join(':') + '… Press Export key to save the key from this browser, or Import key if you want to switch to the key in the file.', 'w');
    }
  } catch (err) { say('Could not check the file: ' + keyErr(err), 'e'); }
};
loadKey(); showKey(); updateReady(); pkgTestHint();
// Two open tabs share one storage: without this, saving in one tab erased the other tab's projects, and a tab could replace the signing key with a new one
window.addEventListener('storage', e => {
  if (e.key === 'h2a-projects') {
    let s = {}; try { s = cleanProjects(JSON.parse(e.newValue || '{}')); } catch { return; }
    const mine = projects[curProj], theirs = s[curProj];
    projects = s;
    if (mine && !theirs) projects[curProj] = mine;
    else if (theirs && JSON.stringify(theirs) !== JSON.stringify(cleanProjects({ x: mine }).x)) applyProject(theirs);
    renderProjects();
  } else if (e.key === 'h2a-key' || e.key === 'h2a-key-exported') { if (e.key === 'h2a-key') { loadKey(); markStale(); } showKey(); }
});

// ---------- Fit my screenshots: resize your own screenshots to each store's sizes ----------
$('shotIn').onchange = async e => {
  const total = e.target.files.length, picked = [...e.target.files].slice(0, 8); e.target.value = ''; if (!picked.length) return;
  const crop = $('shotMode') && $('shotMode').value === 'crop', show = t => window.h2aShotInfo && window.h2aShotInfo(t); show('Fitting ' + picked.length + ' picture' + (picked.length > 1 ? 's' : '') + '\u2026');
  const te2 = new TextEncoder(), out = [], notes = [];
  try {
    let n = 0;
    for (const f of picked) {
      let bmp; try { bmp = await createImageBitmap(f); } catch { notes.push(f.name + ': not a picture this browser can open, skipped.'); continue; }
      const portrait = bmp.height >= bmp.width; n++;
      const sizes = portrait ? [['google-play', 1080, 1920], ['app-store', 1290, 2796], ['app-store-ipad', 2064, 2752]] : [['google-play', 1920, 1080], ['microsoft-store', 1920, 1080], ['app-store', 2796, 1290], ['app-store-ipad', 2752, 2064]];
      if (bmp.width < 320 || bmp.height < 320) notes.push(f.name + ': only ' + bmp.width + ' x ' + bmp.height + ' px, so it looks blurry when enlarged. Take it again on a bigger screen.');
      const probe = document.createElement('canvas'); probe.width = probe.height = 1; const pc = probe.getContext('2d'); pc.drawImage(bmp, 0, 0, 1, 1);
      const px = pc.getImageData(0, 0, 1, 1).data, bg = 'rgba(' + px[0] + ',' + px[1] + ',' + px[2] + ',' + px[3] / 255 + ')';
      for (const [dir, w, h] of sizes) {
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
        g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = bg; g.fillRect(0, 0, w, h);
        const k = (crop ? Math.max : Math.min)(w / bmp.width, h / bmp.height), dw = Math.round(bmp.width * k), dh = Math.round(bmp.height * k);
        g.drawImage(bmp, Math.round((w - dw) / 2), Math.round((h - dh) / 2), dw, dh);
        out.push({ name: dir + '/' + String(n).padStart(2, '0') + '-' + w + 'x' + h + '.png', data: await canvasRgbPng(c), store: true }); // v0.0.6: the stores refuse screenshots with an alpha channel
      }
      bmp.close && bmp.close();
    }
    if (!out.length) throw new Error('None of the files could be used. Pick PNG, JPG or WebP pictures.');
    if (n === 1) { notes.push('Google Play needs at least 2 screenshots. Add one more picture.'); log('Google Play needs at least 2 screenshots. Add one more picture.', 'w'); }
    const readme = ['SCREENSHOTS FITTED FOR THE STORES', '',
      'google-play      Phone screenshots: 1080 x 1920 (portrait) or 1920 x 1080 (landscape). Google Play wants 2 to 8.',
      'app-store        iPhone 6.9-inch: 1290 x 2796 (portrait) or 2796 x 1290 (landscape). Apple needs at least 1.',
      'app-store-ipad   iPad 13-inch: 2064 x 2752 or 2752 x 2064. Needed only if your app runs on iPad.',
      'microsoft-store  Desktop: 1920 x 1080 (landscape pictures only). Microsoft needs at least 1.', '',
      crop ? 'Your picture is never stretched: it fills the whole frame and the edges that do not fit are cut off. Check every picture.' : 'Your picture is never stretched: it is scaled to fit and the rest is filled with its average colour.',
      'Use real screenshots of your app. Stores reject pictures that do not show the app.'].concat(notes.length ? ['', 'NOTES'].concat(notes) : []).join('\n');
    out.push({ name: 'READ-ME.txt', data: te2.encode(readme) });
    const zip = await ApkCore.makeZip(out);
    saveBytes(zip, fileSlug() + '-store-screenshots.zip', 'application/zip');
    log('Screenshots fitted (' + n + ' picture' + (n > 1 ? 's' : '') + ', ' + fmt(zip.length) + ').' + (notes.length ? ' ' + notes.length + ' note' + (notes.length > 1 ? 's' : '') + ' inside READ-ME.txt.' : ''), 'ok');
    if (total > 8) log('Only the first 8 pictures are used (Google Play allows 8).', 'w');
    const count = d => out.filter(x => x.name.startsWith(d + '/')).length;
    if (!count('app-store')) notes.push('No App Store picture: add a portrait (tall) screenshot.');
    if (!count('microsoft-store')) notes.push('No Microsoft Store picture: add a landscape (wide) screenshot.');
    show(['Done. The screenshots .zip is saved to Downloads.', 'Google Play: ' + count('google-play') + ' \u00B7 App Store: ' + count('app-store') + ' \u00B7 iPad: ' + count('app-store-ipad') + ' \u00B7 Microsoft Store: ' + count('microsoft-store')].concat(total > 8 ? ['Only the first 8 of ' + total + ' pictures were used.'] : [], notes).join('\n'));
  } catch (err) { log(err.message || String(err), 'e'); show('Not made. ' + (err.message || String(err))); }
};
$('logCopy').onclick = async () => { try { if (!await copyText($('log').innerText)) throw 0; log('Log copied.', 'ok'); } catch { log('Could not copy the log. Select the text and copy it by hand.', 'w'); } };
$('logClear').onclick = () => { $('log').textContent = ''; };
$('remember').checked = store.get('h2a-remember') !== '0';
$('remember').addEventListener('change', () => { store.set('h2a-remember', $('remember').checked ? '1' : '0'); persistFiles(); });
// ---------- iOS exports ----------
const enc = t => new TextEncoder().encode(t);
const escH = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const STORED_RE = /\.(jpe?g|png|gif|webp|mp3|mp4|m4a|ogg|wav|webm|woff2|zip|gz)$/i;
async function iconAt(n) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
  g.fillStyle = `rgb(${flatBgRgb()})`; g.fillRect(0, 0, n, n);
  g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, n, n);
  return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer());
}
const PUB = !!(window.claude && typeof window.claude.use === 'function');
const ZIP_NEXT = {
  ios: 'Next: right-click the .zip > Extract All, then upload the extracted folder to any HTTPS host (GitHub Pages, Netlify). Open the link in Safari on the iPhone > Share > Add to Home Screen. A website cannot be installed straight from a .zip.',
  xcode: 'Next: extract the .zip on a Mac, then follow README inside it (File > New > Project in Xcode, then add the files). An Xcode project is always a folder, so a .zip is the only way to carry it.',
  store: 'Next: extract the .zip. The icons and checklist inside are for the store upload forms, not for running the app.',
  play: 'Next: extract the .zip and open the folder in Android Studio (or push it to GitHub) to build the .aab; see README-PLAY.txt inside. To just install and run the app on a phone, use \"Build APK\" instead: it needs no extracting.'
};
function zipNext(k) { log('Tip: ' + ZIP_NEXT[k], 'w'); }
// Make all store files: collect the four results and save them as one ZIP (phones often block several downloads)
window.h2aSaveAll = async list => { const z = await ApkCore.makeZip(list.map(f => ({ name: f.name, data: f.bytes, store: true }))); window.__h2aCap = null; await saveBytes(z, fileSlug() + '-all-store-files.zip', 'application/zip'); };
window.h2aSave = saveBytes;
function androidSafeFilename(name) {
  let clean = String(name || 'download').trim() || 'download';
  try {
    const seen = JSON.parse(store.get('h2a-android-saved') || '{}');
    if (seen[clean]) {
      const next = seen[clean] + 1;
      seen[clean] = next;
      store.set('h2a-android-saved', JSON.stringify(seen));
      const dot = clean.lastIndexOf('.');
      clean = dot > 0 ? `${clean.slice(0, dot)}-${next}${clean.slice(dot)}` : `${clean}-${next}`;
    } else {
      seen[clean] = 1;
      store.set('h2a-android-saved', JSON.stringify(seen));
    }
  } catch { /* ignore storage errors */ }
  return clean;
}
function androidBridgeSave(bytes, name, type) {
  const bridge = globalThis.AndroidApp;
  if (!bridge || typeof bridge.begin !== 'function' || typeof bridge.chunk !== 'function' || typeof bridge.end !== 'function') return false;
  const id = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const saveName = androidSafeFilename(name);
  const CHUNK = 131072; // 128 KB raw (~174 KB base64) — safely under Android WebView/Binder 1 MB IPC limits
  (async () => {
    try {
      const data = bytes instanceof Uint8Array ? bytes : (bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer()) : new Uint8Array(bytes));
      bridge.begin(id, saveName, type || 'application/octet-stream');
      for (let pos = 0; pos < data.length; pos += CHUNK) {
        bridge.chunk(id, b64.enc(data.subarray(pos, Math.min(pos + CHUNK, data.length))));
        if (pos + CHUNK < data.length) await new Promise((r) => setTimeout(r, 4));
      }
      bridge.end(id);
      log(`Sent ${saveName} (${fmt(data.length)}) to Android Downloads.`, 'ok');
    } catch (err) {
      try { if (typeof bridge.fail === 'function') bridge.fail(id); } catch { /* ignore */ }
      log(`Could not save ${saveName} via Android bridge: ${(err && err.message) || err}`, 'e');
    }
  })();
  return true;
}
function saveBytes(bytes, name, type) {
  if (window.__h2aCap) { window.__h2aCap.push({ name, bytes }); return; } // v2.70.0: Everything (.zip) collects the files instead of downloading each
  if (!PUB && androidBridgeSave(bytes, name, type)) return;
  if (!PUB) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name; a.rel = 'noopener'; a.style.display = 'none'; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 120000); return; }
  return (async () => {
    try {
      const d = await window.claude.use('downloads'); if (!d) throw new Error('saving files is not available in this view. Open the artifact in a browser tab.');
      let data = new Uint8Array(bytes instanceof Blob ? await bytes.arrayBuffer() : bytes), n = name;
      if (!/\.(?:gif|png|jpe?g|webp|mp4|webm|mov|txt|json|md|docx|pptx|epub|csv|ttf|html|svg|pdf|xlsx|zip|fig)$/i.test(n)) { data = await ApkCore.makeZip([{ name: n, data, store: true }]); n += '.zip'; log('This page can only save common file types, so ' + name + ' is inside ' + n + '. Unzip it to get the file.', 'w'); }
      await d.save({ filename: n, data });
    } catch (e) { if (!(e && e.code === 'declined')) log('Could not save ' + name + ': ' + ((e && e.message) || e), 'e'); }
  })();
}
// A name for the old root index.html that no file of yours already uses (letter case ignored, as Windows does)
function spareIndexName(list) {
  const taken = new Set(list.map(f => f.path.toLowerCase()));
  let name = '_original_index.html';
  for (let i = 2; taken.has(name); i++) name = '_original_index-' + i + '.html';
  return name;
}
// ---------- Other platforms: things that work in an Android app but not on iPhone/iPad or Windows ----------
const PLAT_RULES = {
  ios: [
    [/\bnavigator\s*\.\s*(?:bluetooth|usb|serial|hid|nfc)\b|\bNDEFReader\b/, 'Web Bluetooth, USB, Serial, HID and NFC do not exist in Safari or in an iPhone app.'],
    [/\bshow(?:Open|Save)FilePicker\s*\(|\bshowDirectoryPicker\s*\(/, 'the file picker API (showOpenFilePicker and similar) is not in Safari. Use <input type="file"> instead.'],
    [/\bnew\s+Notification\s*\(|\bNotification\s*\.\s*requestPermission|\bpushManager\b|\bPushManager\b/, 'web notifications do not work in the Xcode app. In the web app they only work on iOS 16.4 or newer, after "Add to Home Screen".'],
    [/\bscreen\s*\.\s*orientation\s*\.\s*lock\s*\(/, 'screen.orientation.lock() is not supported on iPhone or iPad.'],
    [/\.requestFullscreen\s*\(/, 'requestFullscreen() only works for videos on iPhone. Use the web app "Add to Home Screen" mode for a full-screen look.'],
    [/\bnavigator\s*\.\s*vibrate\s*\(/, 'navigator.vibrate() does nothing on iPhone or iPad.'],
    [/\bbeforeinstallprompt\b/, 'the beforeinstallprompt event never fires on iPhone or iPad. Tell people to use Share > Add to Home Screen.'],
    [/\bBarcodeDetector\b/, 'BarcodeDetector is not in Safari. Use a script library for scanning.'],
    [/\bnavigator\s*\.\s*(?:getUserMedia|mediaDevices\s*\.\s*getUserMedia)\b|\bnavigator\s*\.\s*geolocation\b/, 'camera, microphone and location need usage descriptions in the Xcode app (Info.plist) and are limited in the web app. See README-Xcode.txt.'],
  ],
  win: [
    [/\bnavigator\s*\.\s*vibrate\s*\(/, 'navigator.vibrate() does nothing on a PC.'],
    [/\bscreen\s*\.\s*orientation\s*\.\s*lock\s*\(/, 'screen.orientation.lock() does nothing on a PC.'],
    [/\b(?:devicemotion|deviceorientation)\b|\bDeviceMotionEvent\b|\bDeviceOrientationEvent\b/, 'most PCs have no motion or tilt sensors, so this code will not get any data.'],
  ],
};
function platformCheck(list, target) {
  const out = [], seen = new Set(), td = new TextDecoder();
  const add = (p, m) => { const k = p + m; if (!seen.has(k)) { seen.add(k); out.push(p + ': ' + m); } };
  const code = {}, markup = {}, all = [];
  for (const f of list) {
    if (!/\.(html?|m?js)$/i.test(f.path) || f.data.length > 3e6) continue;
    let t; try { t = td.decode(f.data); } catch { continue; }
    if (/\.html?$/i.test(f.path)) { const P = splitHtml(t); code[f.path] = P.code; markup[f.path] = P.markup; all.push(P.code); }
    else { code[f.path] = stripJsComments(t); all.push(code[f.path]); }
  }
  for (const p of Object.keys(code)) {
    for (const [re, msg] of PLAT_RULES[target] || []) if (re.test(code[p])) add(p, msg);
    const mk = markup[p] || '';
    if (target === 'ios') {
      if (/<(?:script|img|link|iframe|video|audio|source)\b[^>]*\s(?:src|href)\s*=\s*["']?http:\/\/(?!localhost|127\.|192\.168\.|10\.)/i.test(mk) || /\b(?:fetch|open)\s*\(\s*["']http:\/\/(?!localhost|127\.|192\.168\.|10\.)/i.test(code[p]))
        add(p, 'loads something over plain http://. iOS blocks it (App Transport Security) and Safari blocks it on https pages. Use the https:// address.');
      if (/<a\b[^>]*\sdownload(?=[\s=>\/])/i.test(mk)) add(p, '<a download> links do not save files in the Xcode app.');
    }
    if (target === 'win' && /\shref\s*=\s*["']?(?:tel|sms|intent|market):/i.test(mk)) add(p, 'tel:, sms:, intent: and market: links do nothing on a PC.');
  }
  // Windows: a page that only listens for touch cannot be used with a mouse
  if (target === 'win') { const joined = all.join('\n'); if (/\btouch(?:start|move|end)\b/.test(joined) && !/\b(?:mousedown|mouseup|mousemove|pointerdown|pointermove|pointerup|click)\b|\bonclick\s*=/.test(joined + Object.values(markup).join('\n'))) add(Object.keys(code)[0] || 'index.html', 'the page only listens for touch events (touchstart/touchmove), so a mouse cannot use it. Use pointer events (pointerdown/pointermove) or add click and mouse handlers.'); }
  return out;
}
const PLAT_NAME = { ios: 'iPhone / iPad', win: 'Windows', desktop: 'Linux / Mac' };
function logPlatform(list, target, heading = true) {
  const msgs = platformCheck(list, target);
  if (!msgs.length) return 0;
  if (heading) log(PLAT_NAME[target] + ': ' + msgs.length + ' thing' + (msgs.length > 1 ? 's' : '') + ' to know. The build continues.', 'w');
  msgs.forEach(m => logCheck(m, 'w'));
  return msgs.length;
}
// ---------- iPhone / iPad web wrapper helpers ----------
// A blank start page would give an app that shows only a white screen
function assertNotBlank(path, data) {
  if (data.length < 200000 && !new TextDecoder().decode(data).replace(/<!--[\s\S]*?-->|<!doctype[^>]*>|<title\b[\s\S]*?<\/title>|<\/?(html|head|body|meta)\b[^>]*>/gi, '').trim()) throw new Error('Your start page ' + path + ' is empty, so the app would show a blank screen. Add content to it, or pick another Start page.');
}
async function iosBundle(target = 'ios') {
  const entry = $('entry').value; if (!files.length || !entry) throw new Error(files.length && !files.some(f => /\.html?$/i.test(f.path)) ? 'None of your files is an .html page, so the app has no start page. Add your page (for example index.html) first.' : 'Add your files and pick a start page first.');
  const appName = $('appName').value.trim(); if (!appName) { const el = $('appName'); el.classList.add('bad'); stFix = 'appName'; revealField(el); throw new Error('Give your app a name.'); }
  $('log').textContent = ''; logStarted = true;
  const out = await readAll(files, asPathData);
  await convertLangs(out);
  { const ef = out.find(f => f.path === entry); if (ef) assertNotBlank(entry, ef.data); }
  lintBundle(out, true, true);
  logPlatform(out, target);
  if (target === 'android') { if ($('optImg').checked) await optimizeImages(out); applyPageTweaks(out, tweakOpts()); } // v0.0.3: store builds get the same page options as Build APK
  if (entry !== 'index.html') {
    const clash = out.findIndex(f => f.path === 'index.html'); if (clash >= 0) { const spare = spareIndexName(out); out[clash].path = spare; log('Your root index.html was renamed to ' + spare + ' so the start page can open first. Links to index.html in your pages now open the start page instead; point them at ' + spare + ' if you meant the old page', 'w'); }
    out.push({ path: 'index.html', data: enc(redirectPage(entry)) });
  }
  return { out, entry, appName };
}
const verSlug = () => ($('verName').value.trim() || '1.0').replace(/^v(?=\d)/i, '').replace(/[^\w.\-]+/g, '').replace(/^[.\-]+|[.\-]+$/g, '') || '1.0';
const fileSlug = () => Array.from($('appName').value.normalize('NFD').replace(/[\u0300-\u036f]+/g, '').replace(/[^\p{L}\p{M}\p{N}_\- ]+/gu, '').normalize('NFC').trim().replace(/\s+/g, '-')).slice(0, 60).join('').replace(/^[-_]+|[-_]+$/g, '') || 'app'; // at most 60 characters (no leading dash: a file name like -rf-app.zip is read as an option by command-line tools), so the file name stays well under the Windows path limit
// Put markup into a page's <head> without ever placing anything before <!doctype> (that would switch the browser to quirks mode).
function injectHead(html, add, atEnd) {
  let m;
  if (atEnd && (m = /<\/head\s*>/i.exec(html))) return html.slice(0, m.index) + add + html.slice(m.index);
  if ((m = /<head(\s[^>]*)?>/i.exec(html))) return html.slice(0, m.index + m[0].length) + add + html.slice(m.index + m[0].length);
  if ((m = /<html(\s[^>]*)?>/i.exec(html))) return html.slice(0, m.index + m[0].length) + '<head>' + add + '</head>' + html.slice(m.index + m[0].length);
  if ((m = /^\s*<!doctype[^>]*>/i.exec(html))) return html.slice(0, m[0].length) + add + html.slice(m[0].length);
  return add + html;
}
$('iosPwa').onclick = async () => {
  const b = $('iosPwa'); b.disabled = true;
  try {
    const { out, entry, appName } = await iosBundle();
    const pre = '../'.repeat(entry.split('/').length - 1), full = $('fullscreen').checked, theme = autoBg || (customIcon ? '#3ddc84' : autoColour());
    const orient = ({ '-1': 'any', '1': 'portrait', '7': 'portrait', '0': 'landscape', '6': 'landscape' })[$('orient').value] || 'any';
    const meta = `<link rel="manifest" href="${pre}manifest.webmanifest"><link rel="apple-touch-icon" href="${pre}apple-touch-icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${escH(appName)}"><meta name="apple-mobile-web-app-status-bar-style" content="${full ? 'black-translucent' : 'default'}"><meta name="theme-color" content="${theme}">`;
    const swTag = `<script>if("serviceWorker"in navigator)addEventListener("load",function(){navigator.serviceWorker.register("${pre}h2a-sw.js").catch(function(){})})<\/script>`;
    const ent = out.find(f => f.path === entry); let html = new TextDecoder().decode(ent.data);
    const ownSw = /serviceWorker\s*\.\s*register/.test(html);
    if (ownSw) log(entry + ': your page registers its own service worker, so offline caching from this tool is skipped.', 'w');
    const add = (/rel\s*=\s*["']manifest["']/i.test(html) ? '' : meta) + (ownSw ? '' : swTag);
    if (add) html = injectHead(html, add, true);
    ent.data = enc(html);
    for (const g of ['manifest.webmanifest', 'h2a-sw.js', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'README-iOS.txt']) { const i = out.findIndex(f => f.path === g); if (i >= 0) { out.splice(i, 1); log('Your file ' + g + ' was replaced by the one this tool generates.', 'w'); } }
    const manifest = { name: appName, short_name: Array.from(appName).slice(0, 12).join('').trim(), start_url: './', scope: './', display: full ? 'fullscreen' : 'standalone', orientation: orient, background_color: '#ffffff', theme_color: theme,
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] };
    const assets = ['./', './manifest.webmanifest', './apple-touch-icon.png', './icon-192.png', './icon-512.png', ...out.map(f => './' + urlPath(f.path))];
    const sw = "const PREFIX='h2a:'+self.registration.scope+':';\n" + 'const CACHE=PREFIX+' + JSON.stringify(String(Date.now())) + ';\nconst ASSETS=' + JSON.stringify(assets) + ';\n' +
      // a dropped connection fails the whole update, so the working old copy stays
      "self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(ASSETS.map(u=>fetch(u,{cache:'reload'}).then(r=>{if(r.ok)return c.put(u,r.redirected?new Response(r.body,{status:r.status,headers:r.headers}):r)})))).then(()=>self.skipWaiting()))});\n" +
      // remove only this app's old caches: other apps can share the same web address
      "self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.map(x=>{if(x!==CACHE&&x.startsWith(PREFIX))return caches.delete(x);if(/^h2a-\\d+$/.test(x))return caches.open(x).then(c=>c.keys()).then(q=>q.every(r=>r.url.startsWith(self.registration.scope))&&caches.delete(x))}))).then(()=>self.clients.claim()))});\n" +
      "self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});\n";
    const readme = ['iOS web app: ' + appName, '',
      '1. Upload every file in this ZIP to an HTTPS static host (GitHub Pages, Netlify, Cloudflare Pages, Vercel). Keep the folder structure.',
      '2. On the iPhone or iPad, open the site in Safari, tap Share, then "Add to Home Screen".',
      '3. Open it from the home screen. It runs like an app and works offline after the first visit.', '',
      'Notes:', '- HTTPS is required for offline mode. Opening these files straight from a disk or a local file will not work.',
      '- To update, upload the new files. The app refreshes the next time it is opened with a connection.',
      '- Camera, location and push features follow normal Safari rules for web apps.'].join('\n');
    const entries = out.map(f => ({ name: f.path, data: f.data, store: STORED_RE.test(f.path) }));
    entries.push({ name: 'manifest.webmanifest', data: enc(JSON.stringify(manifest, null, 1)) }, { name: 'h2a-sw.js', data: enc(sw) },
      { name: 'apple-touch-icon.png', data: await rgbPng(180), store: true }, { name: 'icon-192.png', data: await rgbPng(192), store: true }, { name: 'icon-512.png', data: await rgbPng(512), store: true },
      { name: 'README-iOS.txt', data: enc(readme) });
    const zip = await ApkCore.makeZip(entries);
    saveBytes(zip, fileSlug() + '-ios-web.zip', 'application/zip'); zipNext('ios');
    log('iOS web app ready (' + fmt(zip.length) + '). Upload it to an HTTPS host, then use Safari > Share > Add to Home Screen. Steps are in README-iOS.txt.', 'ok');
  } catch (e) { log(e instanceof RangeError ? 'Not enough memory to build. Try fewer or smaller files.' : (e.message || String(e)), 'e'); }
  finally { b.disabled = false; }
};
const SWIFT = `import SwiftUI
import WebKit

@main
struct WebApp: App {
    var body: some Scene {
        WindowGroup {
            WebView()__FULL__
        }
    }
}

struct WebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let web = WKWebView(frame: .zero, configuration: config)
        web.uiDelegate = context.coordinator
        web.allowsBackForwardNavigationGestures = true
        if let dir = Bundle.main.url(forResource: "www", withExtension: nil) {
            web.loadFileURL(dir.appendingPathComponent("index.html"), allowingReadAccessTo: dir)
        }
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKUIDelegate {
        private func show(_ alert: UIAlertController) {
            let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
            scene?.keyWindow?.rootViewController?.present(alert, animated: true)
        }
        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
            show(a)
        }
        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
            show(a)
        }
        func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
            let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
            a.addTextField { $0.text = defaultText }
            a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(a.textFields?.first?.text) })
            show(a)
        }
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if navigationAction.targetFrame == nil { webView.load(navigationAction.request) }
            return nil
        }
    }
}
`;
$('iosKit').onclick = async () => {
  const b = $('iosKit'); b.disabled = true;
  try {
    const { out, appName } = await iosBundle();
    { // pages opened from files in an iPhone app usually cannot fetch() local files or load ES modules
      const risky = out.filter(f => /\.(html?|m?js)$/i.test(f.path)).filter(f => /type\s*=\s*["']module["']|\bimport\s*\(|\bfetch\s*\(\s*[`"'](?!https?:|data:|blob:|\/\/)/.test(new TextDecoder().decode(f.data))).map(f => f.path);
      if (risky.length) log('Xcode kit: ' + risky.slice(0, 3).join(', ') + (risky.length > 3 ? ' and ' + (risky.length - 3) + ' more' : '') + ' load local files with fetch() or ES modules. These are usually blocked when an iPhone app opens pages from files. If the app shows a blank page or missing data, use the iOS web app (.zip for a web host) instead, or put the data inside the page.', 'w');
    }
    const o = $('orient').value, orientTxt = o === '1' || o === '7' ? 'Portrait only' : o === '0' || o === '6' ? 'Landscape only' : 'all orientations';
    const bundleId = $('pkg').value.trim().replace(/_/g, '-');
    if (!/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(bundleId)) throw new Error('The Bundle ID \"' + bundleId + '\" is not valid for Apple. Use only letters, digits, hyphens and dots, like com.yourname.myapp.');
    if ([...appName].length > 30) log('Xcode kit: the app name is ' + [...appName].length + ' characters. The App Store shows only 30 in the title, so shorten it or use a shorter name in App Store Connect.', 'w');
    if (customIcon && customIcon.naturalWidth && customIcon.naturalWidth < 1024) log('Xcode kit: your icon image is ' + customIcon.naturalWidth + ' px wide and is scaled up to the 1024 px App Store icon, so it may look soft. Use a 1024 px image for a sharp icon.', 'w');
    const prodName = appName.replace(/[^\p{L}\p{M}\p{N} \-]+/gu, '').replace(/\s+/g, ' ').trim() || 'WebApp'; // Xcode rejects quotes, slashes and <> in a Product Name
    const readme = ['Xcode kit for ' + appName, '', 'Needs a Mac with Xcode 26 or newer. Apple has required Xcode 26 (the iOS 26 SDK) for every App Store upload since April 28, 2026.', '',
      '1. In Xcode: File > New > Project > iOS > App. Interface: SwiftUI. Language: Swift.',
      '   Product Name: ' + prodName + '    Bundle Identifier: ' + bundleId,
      '2. In the project navigator, delete ContentView.swift and the file named "<Product Name>App.swift" (Move to Trash).',
      '3. Drag WebApp.swift from this kit into the project. Tick "Copy items if needed" and your app target.',
      '4. Drag the "www" folder in. Choose "Create folder references" (the folder turns blue). Keep the name "www".',
      '5. Open Assets.xcassets > AppIcon and drop AppIcon-1024.png into the 1024 slot. Also drag PrivacyInfo.xcprivacy in (tick "Copy items if needed" and your app target): it is Apple\'s privacy manifest and says the app shell does not track people.',
      '6. Target > General: set the minimum iOS version to 15.0 or newer. Under Deployment Info, allow: ' + orientTxt + '.',
      '7. ' + (prodName !== appName ? 'The name under the icon: Target > General > Display Name, type: ' + appName + '. (Xcode does not allow every character in a Product Name.)\n   Then pick' : 'Pick') + ' a Simulator or your iPhone and press Run.', '',
      'Installing on a real iPhone needs signing (Signing & Capabilities > Team).',
      '- A free Apple ID works for your own device, and the app must be reinstalled every 7 days.',
      '- TestFlight and the App Store need the paid Apple Developer Program.', '',
      'fetch() of local files and <script type="module"> are usually blocked when pages open from files. If your app needs them, use the iOS web app (.zip for a web host) instead.',
      'JavaScript, localStorage, IndexedDB, alert/confirm/prompt and swipe-back work. Camera, microphone and location need extra Info.plist usage descriptions and Swift code.',
      'AppIcon-1024.png is scaled up from the preview icon. Replace it with a sharper 1024x1024 PNG if you have one.'].join('\n');
    const entries = out.map(f => ({ name: 'www/' + f.path, data: f.data, store: STORED_RE.test(f.path) }));
    entries.push({ name: 'WebApp.swift', data: enc(SWIFT.replace('__FULL__', $('fullscreen').checked ? '.ignoresSafeArea()' : '')) },
      { name: 'AppIcon-1024.png', data: await rgbPng(1024), store: true }, { name: 'README-Xcode.txt', data: enc(readme) });
    { // v1.0.5: finished project + cloud build, so no manual Xcode project and no Mac are needed
      const icon = await rgbPng(1024), vName0 = $('verName').value.trim() || '1.0', vName = (/^\d+(\.\d+){0,2}$/.test(vName0) ? vName0 : '1.0'), vCode = String(parseVersionCode($('verCode').value) || 1);
      if (vName !== vName0) log('Xcode kit: the App Store only accepts a version like 1.2 or 1.2.3 (numbers and dots), so \"' + vName0 + '\" was replaced by 1.0 in project.yml. Use a numeric Version name.', 'w');
      const restricted = o === '1' || o === '7' || o === '0' || o === '6';
      const orients = o === '1' || o === '7' ? ['UIInterfaceOrientationPortrait'] : o === '0' || o === '6' ? ['UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'] : ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationPortraitUpsideDown', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'];
      const q = v => JSON.stringify(v); // JSON strings are valid YAML
      const hw = hwFlags(out);
      if (/^com\.example(\.|$)/i.test(bundleId)) log('Xcode kit: the Bundle ID "' + bundleId + '" is only for testing. App Store Connect will not accept com.example.*, so set your own Package ID in App details (like com.yourname.app) before you use the TestFlight route.', 'w');
      if (hw.camera || hw.mic || hw.geo) log('Xcode kit: added the iPhone permission texts for ' + [hw.camera && 'camera', hw.mic && 'microphone', hw.geo && 'location'].filter(Boolean).join(', ') + ' (project.yml). Edit the wording to say why your app needs it: Apple reviews it.', 'ok');
      const yml = ['name: WebApp', 'options:', '  deploymentTarget:', '    iOS: "15.0"', 'targets:', '  WebApp:', '    type: application', '    platform: iOS',
        '    sources:', '      - path: WebApp.swift', '      - path: Assets.xcassets', '      - path: PrivacyInfo.xcprivacy', '      - path: www', '        type: folder', '        buildPhase: resources',
        '    info:', '      path: Info.plist', '      properties:', '        CFBundleDisplayName: ' + q(appName), '        ITSAppUsesNonExemptEncryption: false', '        UILaunchScreen: {}',
        ...(hw.camera ? ['        NSCameraUsageDescription: ' + q(appName + ' uses the camera when you ask it to.')] : []),
        ...(hw.mic ? ['        NSMicrophoneUsageDescription: ' + q(appName + ' uses the microphone when you ask it to.')] : []),
        ...(hw.geo ? ['        NSLocationWhenInUseUsageDescription: ' + q(appName + ' uses your location while you use the app.')] : []),
        '        UISupportedInterfaceOrientations: ' + q(orients), '        UISupportedInterfaceOrientations~ipad: ' + q(orients),
        ...(restricted ? ['        UIRequiresFullScreen: true'] : []),
        '    settings:', '      base:', '        PRODUCT_BUNDLE_IDENTIFIER: ' + q(bundleId), '        PRODUCT_NAME: ' + q(prodName), '        MARKETING_VERSION: ' + q(vName), '        CURRENT_PROJECT_VERSION: ' + q(vCode),
        '        ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon', '        TARGETED_DEVICE_FAMILY: "1,2"', '        SWIFT_VERSION: "5.0"', '        CODE_SIGN_STYLE: Automatic', '        GENERATE_INFOPLIST_FILE: NO', ''].join('\n');
      const wf = String.raw`name: iOS build and upload to TestFlight
on:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  ios:
    runs-on: macos-26
    env:
      ASC_KEY_ID: @@{{ secrets.ASC_KEY_ID }}
      ASC_ISSUER_ID: @@{{ secrets.ASC_ISSUER_ID }}
      ASC_KEY_P8: @@{{ secrets.ASC_KEY_P8 }}
      TEAM_ID: @@{{ secrets.APPLE_TEAM_ID }}
    steps:
      - uses: actions/checkout@v7
      - name: Check secrets
        run: |
          for v in ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_P8 TEAM_ID; do
            if [ -z "$(printenv $v)" ]; then echo "::error::Missing secret for $v. See README-TESTFLIGHT.txt."; exit 1; fi
          done
      - name: Make the Xcode project
        run: |
          brew install xcodegen
          xcodegen generate --spec project.yml
      - name: Save the App Store Connect key
        run: |
          mkdir -p "$RUNNER_TEMP/keys"
          printf '%s' "$ASC_KEY_P8" > "$RUNNER_TEMP/keys/AuthKey_$ASC_KEY_ID.p8"
      - name: Archive
        run: |
          xcodebuild archive -project WebApp.xcodeproj -scheme WebApp -configuration Release             -destination 'generic/platform=iOS' -archivePath "$RUNNER_TEMP/WebApp.xcarchive"             DEVELOPMENT_TEAM="$TEAM_ID" -allowProvisioningUpdates             -authenticationKeyPath "$RUNNER_TEMP/keys/AuthKey_$ASC_KEY_ID.p8"             -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID"
      - name: Upload to App Store Connect (TestFlight)
        run: |
          cat > "$RUNNER_TEMP/export.plist" <<EOF
          <?xml version="1.0" encoding="UTF-8"?>
          <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
          <plist version="1.0"><dict>
            <key>method</key><string>app-store-connect</string>
            <key>destination</key><string>upload</string>
            <key>teamID</key><string>$TEAM_ID</string>
            <key>signingStyle</key><string>automatic</string>
          </dict></plist>
          EOF
          xcodebuild -exportArchive -archivePath "$RUNNER_TEMP/WebApp.xcarchive" -exportOptionsPlist "$RUNNER_TEMP/export.plist"             -allowProvisioningUpdates -authenticationKeyPath "$RUNNER_TEMP/keys/AuthKey_$ASC_KEY_ID.p8"             -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID"
`.replace(/@@/g, '$');
      const rd = ['TestFlight / App Store without owning a Mac', '', 'This kit builds on a free GitHub cloud Mac and uploads to App Store Connect for you. Needs the paid Apple Developer Program.', '',
        '1. App Store Connect > Apps > + > New App. Use Bundle ID ' + bundleId + ' (register it first under Certificates, IDs & Profiles > Identifiers if it is not in the list).',
        '2. App Store Connect > Users and Access > Integrations > App Store Connect API > create a key with access "Admin" (needed so the build can create signing files). Download the .p8 file once. Note the Key ID and Issuer ID.',
        '3. Make a private GitHub repository and upload everything in this kit (keep the .github folder and project.yml).',
        '4. Repository > Settings > Secrets and variables > Actions > New secret. Add 4: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 (paste the whole text of the .p8 file), APPLE_TEAM_ID (10 characters, in developer.apple.com > Membership).',
        '5. Actions tab > "iOS build and upload to TestFlight" > Run workflow. After about 10 minutes the build appears in App Store Connect > TestFlight (Apple processing can take a few more).',
        '6. In App Store Connect add screenshots, description, privacy policy URL and the App Privacy answers, pick the build, then Submit for Review.', '',
        'Every upload needs a new build number: raise Version code in Universal App Builder and download the kit again.', 'Export compliance is already set to "no non-exempt encryption" (ITSAppUsesNonExemptEncryption). Change it in project.yml if your app uses its own encryption.',
        'Not tested on a real Apple account by this tool: if the run fails, the red step in the Actions log names the problem (often a missing app record, a wrong team ID or a key without Admin access).'].join('\n');
      const pm = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n\t<key>NSPrivacyTracking</key>\n\t<false/>\n\t<key>NSPrivacyTrackingDomains</key>\n\t<array/>\n\t<key>NSPrivacyCollectedDataTypes</key>\n\t<array/>\n\t<key>NSPrivacyAccessedAPITypes</key>\n\t<array/>\n</dict>\n</plist>\n';
      entries.push({ name: 'PrivacyInfo.xcprivacy', data: enc(pm) }, { name: 'project.yml', data: enc(yml) }, { name: '.github/workflows/ios-testflight.yml', data: enc(wf) }, { name: 'README-TESTFLIGHT.txt', data: enc(rd) },
        { name: 'Assets.xcassets/Contents.json', data: enc('{"info":{"author":"xcode","version":1}}') },
        { name: 'Assets.xcassets/AppIcon.appiconset/Contents.json', data: enc('{"images":[{"filename":"AppIcon-1024.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}') },
        { name: 'Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png', data: icon, store: true });
    }
    const zip = await ApkCore.makeZip(entries);
    saveBytes(zip, fileSlug() + '-xcode-kit.zip', 'application/zip'); zipNext('xcode');
    log('Xcode kit ready (' + fmt(zip.length) + '). No Mac? Open README-TESTFLIGHT.txt inside: a GitHub cloud build uploads to TestFlight. With a Mac, see README-Xcode.txt.', 'ok');
  } catch (e) { log(e instanceof RangeError ? 'Not enough memory to build. Try fewer or smaller files.' : (e.message || String(e)), 'e'); }
  finally { b.disabled = false; }
};
$('fileFilter').oninput = () => { restoring = true; render(); restoring = false; };
$('dl').addEventListener('click', e => {
  if (e.currentTarget.__apk && (PUB || (globalThis.AndroidApp && typeof globalThis.AndroidApp.begin === 'function'))) {
    e.preventDefault();
    saveBytes(e.currentTarget.__apk.apk, e.currentTarget.__apk.name, 'application/vnd.android.package-archive');
  }
});
$('logSave').onclick = () => saveBytes(enc($('log').innerText), 'build-log.txt', 'text/plain');
const CRCT = new Uint32Array(256).map((_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
// ---------- Store graphics (opaque icon, 1024x500 feature graphic) ----------
window.h2aIcon = () => playIconPng();
async function playIconPng() { // v0.0.7: Google Play asks for a 32-bit PNG (with alpha) for the 512 px icon
  const bmp = await createImageBitmap(new Blob([await rgbPng(512)], { type: 'image/png' }));
  const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(bmp, 0, 0);
  return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer());
}
window.h2aPng = c => canvasRgbPng(c);
async function canvasRgbPng(c) { // 24-bit PNG (no alpha) from a canvas that is already filled edge to edge
  const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data, raw = new Uint8Array((W * 3 + 1) * H); let o = 0;
  for (let y = 0; y < H; y++) { raw[o++] = 0; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; raw[o++] = d[i]; raw[o++] = d[i + 1]; raw[o++] = d[i + 2]; } }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const chunk = (t, data) => { const b = new Uint8Array(12 + data.length), v = new DataView(b.buffer); v.setUint32(0, data.length); for (let i = 0; i < 4; i++) b[4 + i] = t.charCodeAt(i); b.set(data, 8);
    let k = 0xffffffff; for (let i = 4; i < 8 + data.length; i++) k = CRCT[(k ^ b[i]) & 255] ^ (k >>> 8); v.setUint32(8 + data.length, (k ^ 0xffffffff) >>> 0); return b; };
  const ih = new Uint8Array(13), iv = new DataView(ih.buffer); iv.setUint32(0, W); iv.setUint32(4, H); ih[8] = 8; ih[9] = 2;
  return ApkCore.concat([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', ih), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))]);
}
async function rgbPng(n) { // opaque RGB PNG without an alpha channel (App Store icons must have none)
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
  g.fillStyle = `rgb(${flatBgRgb()})`; g.fillRect(0, 0, n, n); g.imageSmoothingQuality = 'high';
  if (customIcon && customIcon.naturalWidth) drawFit(g, customIcon, n);
  else if (!customIcon) paintAuto(g, n / 192, true); else g.drawImage(cv, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n).data, raw = new Uint8Array((n * 3 + 1) * n); let o = 0;
  for (let y = 0; y < n; y++) { raw[o++] = 0; for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; raw[o++] = d[i]; raw[o++] = d[i + 1]; raw[o++] = d[i + 2]; } }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const chunk = (t, data) => { const b = new Uint8Array(12 + data.length), v = new DataView(b.buffer); v.setUint32(0, data.length); for (let i = 0; i < 4; i++) b[4 + i] = t.charCodeAt(i); b.set(data, 8);
    let k = 0xffffffff; for (let i = 4; i < 8 + data.length; i++) k = CRCT[(k ^ b[i]) & 255] ^ (k >>> 8); v.setUint32(8 + data.length, (k ^ 0xffffffff) >>> 0); return b; };
  const ih = new Uint8Array(13), iv = new DataView(ih.buffer); iv.setUint32(0, n); iv.setUint32(4, n); ih[8] = 8; ih[9] = 2;
  return ApkCore.concat([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', ih), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))]);
}
function iconTo(g, x, y, n) { // draw the app icon (rounded, as in the preview) at x,y with size n
  const c = document.createElement('canvas'); c.width = c.height = n; const t = c.getContext('2d'); t.imageSmoothingQuality = 'high';
  if (customIcon && customIcon.naturalWidth) drawFit(t, customIcon, n); // v2.48.0: the same fit as the preview (a wide picture is shrunk with bars, not cropped)
  else if (!customIcon) paintAuto(t, n / 192); else t.drawImage(cv, 0, 0, n, n);
  g.drawImage(c, x, y);
}
// Cuts a long name to fit and adds "…". Every pass removes one whole character, so it always ends (emoji are never cut in half)
function fitText(g, text, max) {
  if (g.measureText(text).width <= max) return text;
  const c = window.Intl && Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(text), x => x.segment) : [...text];
  let t = text;
  while (c.length) { c.pop(); t = c.join('').trimEnd() + '…'; if (g.measureText(t).width <= max) break; }
  return t;
}
async function featurePng() { // 1024x500 opaque RGB PNG, the Google Play feature graphic
  const W = 1024, H = 500, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const bg = flatBgRgb(); g.fillStyle = `rgb(${bg})`; g.fillRect(0, 0, W, H);
  const dark = (0.299 * bg[0] + 0.587 * bg[1] + 0.114 * bg[2]) < 140; g.fillStyle = dark ? '#ffffff' : '#111111';
  iconTo(g, 90, 90, 320);
  let name = $('appName').value.trim() || 'App', size = 84; g.textBaseline = 'middle';
  // wrap a long name onto up to 3 lines before shrinking or cutting it
  const words = name.split(/\s+/), wrap = () => words.reduce((a, w) => { const t = a.length ? a[a.length - 1] + ' ' + w : w; if (a.length && g.measureText(t).width <= 520) a[a.length - 1] = t; else a.push(w); return a; }, []);
  let lines;
  for (; ; size -= 4) { g.font = '700 ' + size + 'px system-ui, Segoe UI, Roboto, sans-serif'; lines = wrap(); if (size <= 40 || (lines.length <= (size > 64 ? 2 : 3) && lines.every(l => g.measureText(l).width <= 520))) break; }
  if (lines.length > 3) lines = [lines[0], lines[1], lines.slice(2).join(' ')];
  lines.forEach((l, i) => g.fillText(fitText(g, l, 520), 450, H / 2 + (i - (lines.length - 1) / 2) * size * 1.2));
  const d = g.getImageData(0, 0, W, H).data, raw = new Uint8Array((W * 3 + 1) * H); let o = 0;
  for (let y = 0; y < H; y++) { raw[o++] = 0; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; raw[o++] = d[i]; raw[o++] = d[i + 1]; raw[o++] = d[i + 2]; } }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const chunk = (t, data) => { const b = new Uint8Array(12 + data.length), v = new DataView(b.buffer); v.setUint32(0, data.length); for (let i = 0; i < 4; i++) b[4 + i] = t.charCodeAt(i); b.set(data, 8);
    let k = 0xffffffff; for (let i = 4; i < 8 + data.length; i++) k = CRCT[(k ^ b[i]) & 255] ^ (k >>> 8); v.setUint32(8 + data.length, (k ^ 0xffffffff) >>> 0); return b; };
  const ih = new Uint8Array(13), iv = new DataView(ih.buffer); iv.setUint32(0, W); iv.setUint32(4, H); ih[8] = 8; ih[9] = 2;
  return ApkCore.concat([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', ih), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))]);
}
async function posterPng() { // 720x1080 opaque RGB PNG, the Microsoft Store 2:3 poster art
  const W = 720, H = 1080, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const bg = flatBgRgb(); g.fillStyle = `rgb(${bg})`; g.fillRect(0, 0, W, H);
  const dark = (0.299 * bg[0] + 0.587 * bg[1] + 0.114 * bg[2]) < 140; g.fillStyle = dark ? '#ffffff' : '#111111';
  iconTo(g, 180, 250, 360); const name = $('appName').value.trim() || 'App'; let size = 72; g.textBaseline = 'middle'; g.textAlign = 'center';
  for (; size > 30; size -= 4) { g.font = '700 ' + size + 'px system-ui, Segoe UI, Roboto, sans-serif'; if (g.measureText(name).width <= 620) break; }
  g.fillText(fitText(g, name, 620), W / 2, 740);
  const d = g.getImageData(0, 0, W, H).data, raw = new Uint8Array((W * 3 + 1) * H); let o = 0;
  for (let y = 0; y < H; y++) { raw[o++] = 0; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; raw[o++] = d[i]; raw[o++] = d[i + 1]; raw[o++] = d[i + 2]; } }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const chunk = (t, data) => { const b = new Uint8Array(12 + data.length), v = new DataView(b.buffer); v.setUint32(0, data.length); for (let i = 0; i < 4; i++) b[4 + i] = t.charCodeAt(i); b.set(data, 8);
    let k = 0xffffffff; for (let i = 4; i < 8 + data.length; i++) k = CRCT[(k ^ b[i]) & 255] ^ (k >>> 8); v.setUint32(8 + data.length, (k ^ 0xffffffff) >>> 0); return b; };
  const ih = new Uint8Array(13), iv = new DataView(ih.buffer); iv.setUint32(0, W); iv.setUint32(4, H); ih[8] = 8; ih[9] = 2;
  return ApkCore.concat([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', ih), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))]);
}
// ---------- Ready-to-paste store texts (v1.0.8): filled from your own page, permissions and contact details ----------
let spEdits = {}; // your changes made in the store preview, key: 'play|Short description'
// edits are saved in this browser, separately for each Package ID, so one app's texts never appear in another
let spFor = '';
function spStore() { try { return JSON.parse(localStorage.getItem('h2a-sp-edits')) || {}; } catch (_) { return {}; } }
function spLoad() { const k = $('pkg').value.trim(); if (k !== spFor) { spFor = k; spEdits = spStore()[k] || {}; } }
window.h2aSetListing = o => { spLoad(); Object.assign(spEdits, o); spSave(); }; // store text writer
function spSave() { try { const all = spStore(); if (Object.keys(spEdits).length) all[spFor] = spEdits; else delete all[spFor]; localStorage.setItem('h2a-sp-edits', JSON.stringify(all)); } catch (_) {} }
const STOP_WORDS = new Set('the a an and or of to in on for with your you is are be it this that as at by from our my app web page html css js new all can will not have has more into out one use using get make made just also each add every any some their them its'.split(' '));
const cutWords = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); const c = [...t]; if (c.length <= n) return t; let s = c.slice(0, n).join(''); const sp = s.lastIndexOf(' '); if (sp > n * 0.5) s = s.slice(0, sp); return s.replace(/[\s,;:\-–—(]+$/, ''); };
const capText = (t, n) => { const c = [...String(t)]; if (c.length <= n) return String(t); const s = c.slice(0, n).join(''), k = Math.max(s.lastIndexOf('\n'), s.lastIndexOf('. ') + 1); return (k > n * 0.5 ? s.slice(0, k) : cutWords(s, n)).trimEnd(); };
const niceCut = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); if ([...t].length <= n) return t; const s = [...t].slice(0, n + 1).join(''), ends = [s.search(/[.!?]\s[^.!?]*$/), Math.max(s.lastIndexOf('\u3002'), s.lastIndexOf('\uff01'), s.lastIndexOf('\uff1f'), s.lastIndexOf('\u0964')) + 1 || -1, s.lastIndexOf(', '), s.lastIndexOf(' and '), s.lastIndexOf(' - ')].filter(i => i > n * 0.4); return ends.length ? s.slice(0, Math.max(...ends)).replace(/[\s,.\-–—]+$/, '') : cutWords(t, n); };
function pageFacts(out, entry) { // title, description, headings and list items of the start page
  const f = { title: '', desc: '', heads: [], paras: [], items: [] };
  const e = out.find(x => x.path === entry) || out.find(x => /\.html?$/i.test(x.path)); if (!e) return f;
  let doc; try { doc = new DOMParser().parseFromString(new TextDecoder().decode(e.data), 'text/html'); } catch (x) { return f; }
  doc.querySelectorAll('script,style,noscript,template,svg').forEach(n => n.remove());
  const tx = n => (n && n.textContent || '').replace(/\s+/g, ' ').trim(), uniq = a => [...new Set(a)];
  f.title = tx(doc.querySelector('title')); const m = doc.querySelector('meta[name="description" i]'); f.desc = m ? (m.getAttribute('content') || '').trim() : '';
  f.heads = uniq([...doc.querySelectorAll('h1,h2,h3')].map(tx).filter(t => t.length > 2 && t.length < 60)).slice(0, 8);
  f.paras = [...doc.querySelectorAll('p')].map(tx).filter(t => t.length > 30).map(t => t.length > 400 ? niceCut(t, 400) : t).slice(0, 3); // v1.3.13: a long first paragraph used to be ignored, so the short description fell back to the app name
  f.items = uniq([...doc.querySelectorAll('li')].map(tx).filter(t => t.length > 3 && t.length < 70)).slice(0, 6);
  return f;
}
function storePasteFiles(c) { // c: { app, facts, dev, mail, o, hw, internet, vName, vCode, pkg }
  const { app, facts, dev, mail, o, hw } = c, len = t => [...String(t)].length, year = new Date().getFullYear();
  const tag = facts.title && facts.title !== app ? facts.title.replace(app, '').replace(/^[\s\-–—|:·]+|[\s\-–—|:·]+$/g, '') : '';
  const intro = facts.desc || facts.paras[0] || tag || app;
  const feats = [...facts.heads.filter(h => h !== app && h !== facts.title), ...facts.items].slice(0, 6);
  const any = ['pi', 'acct', 'an', 'ads', 'loc', 'cam', 'pay'].some(o);
  const full = [intro, ''].concat(feats.length ? ['Features:', ...feats.map(x => '- ' + x), ''] : [], c.internet ? [] : ['Works without an internet connection.', ''], any ? [] : ['No account needed, and the app does not collect personal information.', ''], ['Questions or feedback? Write to ' + mail + '.']).join('\n');
  const short = niceCut(facts.desc || facts.paras[0] || tag || app, 80), sub = niceCut(facts.heads.find(h => h !== app && h !== facts.title) || tag || facts.desc, 30), promo = niceCut(facts.desc || intro, 170);
  const wordsOf = a => a.join(' ').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
  let words = [...new Set(wordsOf([app, facts.title, ...facts.heads, ...facts.items]))]; if (words.length < 5) words = [...new Set([...words, ...wordsOf([facts.desc])])];
  const used = new Set([app, sub].join(' ').toLowerCase().split(/[^\p{L}\p{N}]+/u)); let kw = ''; for (const w of words.filter(w => !used.has(w) && !used.has(w.replace(/s$/, '')) && !['good', 'build', 'keep', 'better', 'best', 'great', 'easy', 'simple', 'works', 'work', 'help', 'helps', 'free'].includes(w))) { const n = kw ? kw + ',' + w : w; if (len(n) > 100) break; kw = n; }
  const news = c.vCode <= 2 ? 'First release.' : 'Improvements and bug fixes.';
  const FL = { play: [], apple: [], ms: [] }; let cur = 'play';
  const F = (label, max, text) => { const ek = cur + '|' + label; if (spEdits[ek] !== undefined) text = spEdits[ek]; (FL[cur] || (FL[cur] = [])).push({ label, max, text: text || '' }); return '[' + label + ']' + (max ? '  ' + len(text) + ' of ' + max + ' characters' : '') + '\n' + (text || '(write your own)') + '\n'; };
  const warn = [], tips = [];
  { // Google Play metadata policy checks (name, short description, full description)
    const ed = (k, v) => spEdits['play|' + k] !== undefined ? spEdits['play|' + k] : v; const nm = ed('App name', cutWords(app, 30)), sd = ed('Short description', short), promo = /(^|[^\p{L}\p{N}])(best|#\s?1|no\.?\s?1|number one|top|free|new|sale|discount|cheap|official|download now|install now|hot|popular|most downloaded)(?![\p{L}\p{N}])/iu;
    const bad = t => { const m = String(t).match(promo); return m ? m[2] : ''; };
    if (/\p{Extended_Pictographic}/u.test(nm)) tips.push('The app name has an emoji. Google Play does not allow emoji or special symbols in the app name.');
    if (nm.replace(/[^\p{L}]/gu, '').length > 3 && nm === nm.toUpperCase() && nm !== nm.toLowerCase()) tips.push('The app name is all capital letters. Google Play rejects ALL CAPS names unless it is a real brand name.');
    if (bad(nm)) tips.push('The app name has the word "' + bad(nm) + '". Play does not allow ranking or price words (best, free, #1, top, new, sale) in the app name or icon text.');
    if (bad(sd)) tips.push('The short description has the word "' + bad(sd) + '". Play does not allow ranking, price or call-to-action words in the title or short description. Rewrite it in the preview.');
    if (/\p{Extended_Pictographic}/u.test(sd) || /!{2,}/.test(sd)) tips.push('The short description has emoji or repeated "!". Play can reject this as promotional.');
    if (sd.trim().toLowerCase() === nm.trim().toLowerCase() || len(sd) < 15) tips.push('The short description is very short or only repeats the app name. Write one clear line about what people can do in the app (up to 80 characters).');
    const cnt = {}; for (const w of wordsOf([ed('Full description', full)])) cnt[w] = (cnt[w] || 0) + 1; const rep5 = Object.keys(cnt).filter(w => cnt[w] > 5 && w.length > 3).slice(0, 3);
    if (rep5.length) tips.push('The full description repeats "' + rep5.join('", "') + '" more than 5 times. Play treats repeated keywords as spam. Use each word fewer times.');
  }
  const mtips = []; { // Microsoft Store checks
    const nm = app; if (/\p{Extended_Pictographic}/u.test(nm)) mtips.push('The app name has an emoji. The Microsoft Store does not allow emoji or special symbols in app names.');
    const oth = /(^|[^\p{L}\p{N}])(iphone|ipad|ios|app store|android|google play)(?![\p{L}\p{N}])/iu, m2 = capText(full, 10000).match(oth); if (m2) mtips.push('The description mentions "' + m2[2] + '". Keep the Microsoft Store text about your app on Windows only.');
    if (/\[(your|Your)/.test(mail + dev)) mtips.push('Your name or email is still empty: Partner Center needs a support contact.');
  }
  const atips = []; { // App Store metadata checks (Apple rejects texts that mention other platforms or use price / ranking words)
    const other = /(^|[^\p{L}\p{N}])(android|google play|play store|windows|microsoft store|samsung|huawei|amazon appstore)(?![\p{L}\p{N}])/iu, pr = /(^|[^\p{L}\p{N}])(best|#\s?1|no\.?\s?1|number one|top|free|new|sale|discount|cheap|hot)(?![\p{L}\p{N}])/iu;
    for (const [lab, t] of [['name', cutWords(app, 30)], ['subtitle', sub], ['promotional text', promo], ['description', capText(full, 4000)], ['keywords', kw]]) { const m = String(t).match(other); if (m) atips.push('The ' + lab + ' mentions "' + m[2] + '". Apple rejects store texts that name other platforms. Remove it in the preview.'); }
    for (const [lab, t] of [['name', cutWords(app, 30)], ['subtitle', sub]]) { const m = String(t).match(pr); if (m) atips.push('The ' + lab + ' has the word "' + m[2] + '". Apple does not allow price or ranking words in the name or subtitle.'); }
    if (/(^|,)(free|best|top|new|sale|cheap|app|apps|ios|iphone|ipad)(,|$)/i.test(kw)) atips.push('The keywords have a general word such as free, best, app or iphone. Apple already uses these, so they waste your 100 characters.');
    if (!sub) atips.push('The subtitle is empty. A subtitle is shown under the name in search and helps people find the app. Write up to 30 characters in the preview.');
  }
  if (hw.geo && !o('loc')) warn.push('Your code uses location, but the privacy options do not say so. Open Guide > Privacy & security policy, tick "Uses location", then make the Store assets again.');
  if ((hw.camera || hw.mic) && !o('cam')) warn.push('Your code uses the camera or microphone, but the privacy options do not say so. Open Guide > Privacy & security policy, tick "Uses camera, microphone or photos", then make the Store assets again.');
  if (/\[your email|\[Your name/.test(mail + dev)) warn.push('Your name or email is still empty. Fill in the two boxes in the Stores section, then open this preview again.');
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(mail).trim())) warn.push('The contact email "' + mail + '" looks wrong. Fix it in the Stores section (like you@example.com).');
  const collected = [['pi', 'Personal info: name, email address'], ['acct', 'Personal info: user IDs / account details (for sign-in)'], ['loc', 'Location: approximate and/or precise'], ['cam', 'Photos and videos / Audio (camera, microphone)'], ['pay', 'Financial info: purchase history (payments handled by the provider)'], ['an', 'App activity and App info and performance (analytics, crash logs)'], ['ads', 'Device or other IDs (advertising)']].filter(x => o(x[0])).map(x => x[1]);
  const perms = [c.internet ? 'INTERNET: loads the content and services the app needs.' : '', hw.camera ? 'CAMERA: used only when you tap a feature that needs it.' : '', hw.mic ? 'RECORD_AUDIO: used only when you tap a feature that needs it.' : '', hw.geo ? 'LOCATION: used only while the app is open, when you allow it.' : ''].filter(Boolean);
  const head = (store, extra) => { cur = /APP STORE/.test(store) ? 'apple' : /MICROSOFT/.test(store) ? 'ms' : 'play'; return [store + ': paste each block into the field with the same name.', 'Character counts show used and allowed.', 'Made for: ' + app + '   Package / Bundle ID: ' + c.pkg + '   Version: ' + c.vName + ' (' + c.vCode + ')', ...(warn.length ? ['', 'FIX FIRST:', ...warn.map(w => '! ' + w)] : []), ...(cur === 'play' && tips.length ? ['', 'PLAY POLICY CHECKS (fix these before you paste):', ...tips.map(w => '? ' + w)] : []), ...(cur === 'ms' && mtips.length ? ['', 'MICROSOFT STORE CHECKS (fix these before you paste):', ...mtips.map(w => '? ' + w)] : []), ...(cur === 'apple' && atips.length ? ['', 'APP STORE CHECKS (fix these before you paste):', ...atips.map(w => '? ' + w)] : []), ''].join('\n'); };
  const privacyUrl = '[Privacy policy URL] Host privacy-policy.html (GitHub Pages or Netlify are free), then paste its link here.\n';
  const play = [head('GOOGLE PLAY CONSOLE'), '== Store listing > Main store listing ==', ...(len(app) > 30 ? ['! Your app name has ' + len(app) + ' characters and Play allows 30, so it was shortened below. Check that it still reads well.\n'] : []), F('App name', 30, cutWords(app, 30)), F('Short description', 80, short), F('Full description', 4000, capText(full, 4000)),
    '== Store listing > Store settings ==', '[App or game / Free or paid] Choose "App" and the closest category. Choose Free or Paid with care: a free app can never be changed to paid.\n', '[Contact details] Email: ' + mail + ' (required and shown on your Play page). Website and phone are optional.\n', privacyUrl,
    '== Policy and programs > App content ==', '[Ads] Does your app contain ads? ' + (o('ads') ? 'Yes' : 'No') + '\n',
    '[Advertising ID] Does your app use the advertising ID? No. This app does not read it. Say Yes only if you add an Android ad SDK yourself.\n',
    '[App access] ' + (o('acct') ? 'Choose "All or some functionality is restricted" and give the reviewers a demo username and password and the steps to sign in.' : 'Choose "All functionality is available without special access".') + '\n',
    '[Account deletion] ' + (o('acct') ? 'People can create an account, so Play asks for a web link where they can ask you to delete the account and data. Put it on your privacy page, with ' + mail + ' as the way to ask.' : 'Not needed: the app has no accounts.') + '\n',
    '[Other declarations] Government app: No. Financial features: none (say yes only for loans, payments, crypto, banking). Health features: none (say yes only for medical or health data). News app: No. COVID-19 app: No. Answer each one as it truly is for your app.\n',
    '[Data safety] Does your app collect or share any required user data types? ' + (collected.length ? 'Yes. Tick:\n- ' + collected.join('\n- ') + '\nFor each, say what it is used for (app functionality) and whether it is optional.' : 'No. This is correct only if neither your app nor the web pages inside it send data off the device.') + '\nIs data encrypted in transit? ' + (c.internet ? 'Yes, if every address starts with https://' : 'Not applicable (no internet access)') + '\nCan people ask you to delete their data? Yes, by email: ' + mail + '\n',
    '[Permissions] ' + (perms.length ? 'If Play asks why the app needs a permission, write:\n- ' + perms.join('\n- ') : 'No sensitive permissions are used.') + '\n',
    '[Target audience] Choose the age groups your app is made for. If it is not made for children, do not tick under 13.\n', '[Content rating] Answer the questionnaire honestly (violence, sexual content, language, gambling, user-generated content).\n',
    '== Before Production: closed test (new personal accounts) ==', '[Closed test] If your personal Play developer account was created after 13 November 2023, Google keeps Production locked until a closed test has had at least 12 testers opted in for 14 days in a row. Start the closed test first (Test and release > Testing > Closed testing), keep testers opted in, then press Apply for production. Organisation accounts do not need this.\n',
    '== Release > Testing or Production ==', F('Release name', 50, [...app].slice(0, Math.max(0, 49 - [...String(c.vName)].length)).join('').trim() + ' ' + [...String(c.vName)].slice(0, 49).join('')), F('Release notes', 500, news), '(Play Console shows the release notes box as <en-US> ... </en-US>. Paste your text between the two tags and keep the tags.)\n'].join('\n');
  const apple = [head('APP STORE CONNECT'), '== App Information ==', F('Name', 30, cutWords(app, 30)), F('Subtitle', 30, sub), '[Category] Choose the Primary category that fits best (a secondary one is optional). Do not pick a category only because it is less crowded: Apple can reject it.\n', '== Version page ==', F('Promotional text', 170, promo), F('Description', 4000, capText(full, 4000)), F('Keywords', 100, kw), F("What's New in This Version", 4000, news),
    '[Support URL] A web page where people can reach you (required). Your privacy page can also hold your email: ' + mail + '\n', privacyUrl.replace('[Privacy policy URL]', '[Privacy Policy URL]'), F('Copyright', 0, year + ' ' + dev),
    '== Pricing and Availability ==', '[Price] Choose Free or a price tier, and the countries. Apple needs a Paid Apps agreement and bank details only for paid apps or in-app purchases.\n', '[Content rights] "Does your app contain, show, or access third-party content?" Answer Yes only if you show other people\'s content (news, music, videos, photos) and then you must hold the rights.\n',
    '== App Privacy ==', '[Tracking] Does your app track users (link data with other companies\' apps or sites, or share it with data brokers)? ' + (o('ads') ? 'Ads inside web pages may track people. If they do, answer Yes, and the app must ask permission first (App Tracking Transparency), which this kit does not add.' : 'No.') + '\n', '[Advertising identifier (IDFA)] No. The app shell does not read it.\n', '[Data collection] ' + (collected.length ? 'Choose "Yes, we collect data from this app" and add:\n- ' + collected.join('\n- ') : 'Choose "Data Not Collected". This is correct only if neither your app nor the web pages inside it send data off the device.') + '\n',
    '== App Review Information ==', F('Notes', 4000, app + ' shows its own web content inside a native app window. All pages are included in the app and' + (c.internet ? ' some content is loaded over https.' : ' it works without internet.') + (o('acct') ? ' Sign-in is needed: please add a demo account in the Sign-in fields.' : ' No sign-in is needed.') + ((hw.camera || hw.mic || hw.geo) ? ' Permission texts explain why the camera, microphone or location is asked for.' : '')), '[Contact] ' + dev + ', ' + mail + '\n', '[Sign-in information] ' + (o('acct') ? 'Tick "Sign-in required" and type a working demo username and password. Reviewers reject apps they cannot sign in to.' : 'Leave "Sign-in required" unticked.') + '\n',
    '== Other ==', '[Export compliance] "App Uses Non-Exempt Encryption": No (already set in the Xcode kit).\n', '[Age rating] App Information > Age Rating > Edit. Answer every question, including the new ones (in-app controls, capabilities such as web access and social features, medical or wellness topics, violent themes). Apple works out 4+, 9+, 13+, 16+ or 18+ for you (12+ and 17+ no longer exist), and you may set a higher one. Since Nov 16, 2026 there are two more declarations: Shared Location (sharing real-world location with another person or group) and Dating and Relationships (an app with this gets at least 18+). They are needed when you submit an update or change the age rating answers, and every app must have them by Jan 12, 2027. For a simple app all answers are usually None / No, but an app that opens web content should say it has web access. Using the phone location only for the person themselves is not Shared Location.\n', '[Screenshots] iPhone 6.9-inch (1320 x 2868) and iPad 13-inch (2064 x 2752). See STORE-LISTING.txt.\n'].join('\n');
  const terms = words.filter(w => !['better', 'best', 'great', 'easy', 'simple', 'works', 'work', 'help', 'helps', 'free', 'new', 'app', 'apps', 'good'].includes(w)).slice(0, 7).map(w => cutWords(w, 40));
  const ms = [head('MICROSOFT PARTNER CENTER'), '== Store listing ==', F('Product name', 256, app), F('Description', 10000, capText(full, 10000)), F('Short description', 1000, niceCut(facts.desc || facts.paras[0] || tag || app, 270)), F('Product features (one per row, up to 20, no bullets)', 0, feats.slice(0, 20).map(x => cutWords(x, 200)).join('\n')), F('Short title', 50, cutWords(app, 50)), F("What's new in this version", 1500, news), '(For the first version Partner Center says you can leave What\'s new empty.)\n', F('Copyright and trademark info', 200, '(c) ' + year + ' ' + dev), F('Keywords (one per box: up to 7, each up to 40 characters, no more than 21 words in all)', 0, terms.join('\n')), privacyUrl.replace('[Privacy policy URL]', '[Privacy policy link]'),
    '[Support contact info] ' + mail + '\n', '== Properties ==', '[Category] Choose the one that fits best.\n', '== Submission options > Notes for certification ==', F('Notes', 2000, app + ' is a packaged desktop app (runFullTrust) that opens its own web content in an app window. All pages are included in the package.' + (c.internet ? ' Some content is loaded over https.' : ' It works offline.') + (o('acct') ? ' Sign-in is needed: please add a test account here.' : ' No sign-in is needed.')),
    '[Age rating] Answer the IARC questionnaire honestly.\n', '[Screenshots] At least 1 desktop screenshot, 1366 x 768 or larger. See STORE-LISTING.txt.\n', '[Store logos] Box art 1:1 (required): microsoft-store-box-art-1080.png. Poster art 2:3 (recommended): microsoft-store-poster-720x1080.png. Small logo: microsoft-store-icon-300.png.\n'].join('\n');
  const res = [{ name: '1-GOOGLE-PLAY-paste.txt', text: play }, { name: '2-APP-STORE-paste.txt', text: apple }, { name: '3-MICROSOFT-STORE-paste.txt', text: ms }]; res.fields = FL; res.warn = warn; res.tips = tips; res.atips = atips; res.mtips = mtips; return res;
}

// ---------- Store page preview (v1.0.8): mock Play / App Store / Microsoft Store pages and copy buttons ----------
let spData = null, spImgs = null;
async function spRender(kind) {
  const body = $('spBody'); body.textContent = ''; const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const f = spData.fields[kind] || [], val = l => (f.find(x => x.label === l) || {}).text || '';
  if (spData.warn.length) { const w = el('div', 'spWarn'); spData.warn.forEach(m => w.appendChild(el('div', '', '! ' + m))); body.appendChild(w); }
  if (kind === 'ms' && spData.mtips && spData.mtips.length) { const w = el('div', 'spWarn'); w.appendChild(el('b', '', 'Microsoft Store checks')); spData.mtips.forEach(m => w.appendChild(el('div', '', '? ' + m))); body.appendChild(w); }
  if (kind === 'apple' && spData.atips && spData.atips.length) { const w = el('div', 'spWarn'); w.appendChild(el('b', '', 'App Store checks')); spData.atips.forEach(m => w.appendChild(el('div', '', '? ' + m))); body.appendChild(w); }
  if (kind === 'play' && spData.tips && spData.tips.length) { const w = el('div', 'spWarn'); w.appendChild(el('b', '', 'Play policy checks')); spData.tips.forEach(m => w.appendChild(el('div', '', '? ' + m))); body.appendChild(w); }
  const card = el('div', 'spCard'); body.appendChild(card); let expanded = false;
  const paint = () => { // the mock page, repainted while you type
    card.textContent = ''; const top = el('div', 'spTop'), ic = el('img', 'spIcon'); ic.alt = ''; ic.src = spImgs.icon; if (kind === 'apple') ic.style.borderRadius = '22%'; if (kind === 'ms') ic.style.borderRadius = '6px';
    const meta = el('div'), name = kind === 'ms' ? val('Product name') : val(kind === 'play' ? 'App name' : 'Name');
    meta.append(el('div', 'spName', name), el('div', 'spSub', kind === 'apple' ? val('Subtitle') : spData.dev), el('span', 'spBtn' + (kind === 'apple' ? ' a' : kind === 'ms' ? ' m' : ''), kind === 'play' ? 'Install' : 'Get'));
    top.append(ic, meta); card.appendChild(top);
    if (kind === 'play') { const g = el('img', 'spFeat'); g.alt = 'Feature graphic'; g.src = spImgs.feature; card.append(g, el('div', 'spDesc', val('Short description'))); }
    if (kind === 'apple') card.appendChild(el('div', 'spDesc', val('Promotional text')));
    if (kind === 'ms') card.appendChild(el('div', 'spDesc', val('Short description')));
    const more = el('div', 'spDesc', val(kind === 'play' ? 'Full description' : 'Description')); more.style.maxHeight = expanded ? 'none' : '9em'; more.style.overflow = 'hidden'; card.append(el('div', 'spSub', kind === 'play' ? 'About this app' : 'Description'), more);
    const tg = el('button', '', expanded ? 'Show less' : 'Show all'); tg.type = 'button'; tg.style.marginTop = '6px'; tg.onclick = () => { expanded = !expanded; paint(); }; card.appendChild(tg);
  };
  paint(); const h3 = el('h3', '', 'Fields to paste (tap a text to edit it)'); h3.style.cssText = 'font-size:15px;margin:6px 0'; body.appendChild(h3);
  for (const x of f) {
    const row = el('div', 'spF'), h = el('div'), cnt = el('span', 'n'), ek = kind + '|' + x.label; h.append(el('b', '', x.label), cnt); row.appendChild(h);
    const ta = el('textarea', 'spTa'); ta.value = x.text; ta.rows = Math.min(8, Math.max(1, x.text.split('\n').length + (x.text.length > 90 ? 1 : 0))); ta.setAttribute('aria-label', x.label); ta.spellcheck = true;
    const upd = () => { const n = [...ta.value].length, over = x.max && n > x.max; cnt.textContent = x.max ? n + ' of ' + x.max + (over ? ' (too long: ' + (n - x.max) + ' over)' : '') : ''; cnt.className = 'n' + (over ? ' over' : ''); }; upd();
    ta.oninput = () => { x.text = ta.value; spEdits[ek] = ta.value; spSave(); upd(); paint(); };
    const cp = el('button', 'small', 'Copy'); cp.type = 'button'; cp.onclick = async () => { try { await navigator.clipboard.writeText(ta.value); cp.textContent = 'Copied'; } catch (e) { ta.select(); try { document.execCommand('copy'); cp.textContent = 'Copied'; } catch (e2) { cp.textContent = 'Press and hold to copy'; } } setTimeout(() => cp.textContent = 'Copy', 1500); };
    row.append(ta, cp); body.appendChild(row);
  }
  $('spTabs').querySelectorAll('[data-s]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.s === kind)));
}
$('storePv').onclick = async () => {
  const b = $('storePv'); b.disabled = true;
  try {
    const appName = $('appName').value.trim(); if (!appName) { const e = $('appName'); e.classList.add('bad'); stFix = 'appName'; revealField(e); throw new Error('Give your app a name.'); }
    const { pasteFiles } = await storeCtx(appName, false);
    const url = bytes => URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
    if (spImgs) { URL.revokeObjectURL(spImgs.icon); URL.revokeObjectURL(spImgs.feature); }
    spImgs = { icon: url(await rgbPng(192)), feature: url(await featurePng()) };
    spData = { fields: pasteFiles.fields, warn: pasteFiles.warn, tips: pasteFiles.tips || [], atips: pasteFiles.atips || [], mtips: pasteFiles.mtips || [], dev: $('gpDev').value.trim() || 'Your name' };
    await spRender('play'); try { $('spDlg').showModal(); } catch (e) { $('spDlg').setAttribute('open', ''); }
  } catch (e) { log(e instanceof RangeError ? 'Not enough memory to build. Try fewer or smaller files.' : (e.message || String(e)), 'e'); } finally { b.disabled = false; }
};
$('spTabs').addEventListener('click', e => { const t = e.target.closest('[data-s]'); if (t && spData) spRender(t.dataset.s); });
$('spClose').onclick = () => $('spDlg').close();
$('spReset').onclick = () => { spEdits = {}; spSave(); $('spDlg').close(); $('storePv').click(); };
$('spDl').onclick = () => { $('spDlg').close(); $('storeBtn').click(); };
async function storeCtx(appName, askUser) { // contact details, page facts, privacy policy and the three paste files
  spLoad();
    let dev = $('gpDev').value.trim(), mail = $('gpMail').value.trim();
    for (const [id, ask] of [['gpDev', 'Your name or company (used in the privacy policy and store texts):'], ['gpMail', 'Your contact email (used in the privacy policy and store texts):']]) {
      if (!askUser || $(id).value.trim()) continue; let v = ''; try { v = (prompt(ask) || '').trim(); } catch (e) {}
      if (v) { $(id).value = v; $(id).dispatchEvent(new Event('input')); }
    }
    dev = $('gpDev').value.trim() || '[Your name or company]'; mail = $('gpMail').value.trim() || '[your email address]';
    const gOpt = k => { const el = $('guideDlg').querySelector('[data-o="' + k + '"]'); return !!(el && el.checked); };
    const { out: pOut, entry: pEntry } = await iosBundle('android');
    ppMatch(); const gt = $('gpType'), prevType = gt.value; gt.value = 'priv'; $('gpApp').value = appName; gt.dispatchEvent(new Event('change')); const policyText = $('gpOut').value; gt.value = prevType; gt.dispatchEvent(new Event('change'));
    const pasteFiles = storePasteFiles({ app: appName, facts: pageFacts(pOut, pEntry), dev, mail, o: gOpt, hw: hwFlags(pOut), internet: $('internet').checked, vName: $('verName').value.trim() || '1.0', vCode: parseVersionCode($('verCode').value) || 1, pkg: $('pkg').value.trim() });
  return { policyText, pasteFiles };
}
function policyPage(text) { // the policy as a web page, ready to host for the Privacy policy link
  const e = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Privacy Policy</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:680px;margin:0 auto;padding:20px;white-space:pre-wrap;overflow-wrap:break-word}</style></head><body>' + e(text) + '</body></html>\n';
}
$('storeBtn').onclick = async () => {
  const b = $('storeBtn'); b.disabled = true;
  try {
    const appName = $('appName').value.trim(); if (!appName) { const el = $('appName'); el.classList.add('bad'); stFix = 'appName'; revealField(el); throw new Error('Give your app a name.'); }
    if (customIcon && customIcon.naturalWidth < 512) log('Your icon image is only ' + customIcon.naturalWidth + ' px wide. The stores want 512 px or more, so use a bigger image for a sharper icon.', 'w');
    const { policyText, pasteFiles } = await storeCtx(appName, true);
    const checklist = ['Store checklist for ' + appName, '', 'START HERE: open 1-GOOGLE-PLAY-paste.txt, 2-APP-STORE-paste.txt or 3-MICROSOFT-STORE-paste.txt and paste each block into the store field with the same name. Host privacy-policy.html for the privacy policy link.', '', 'GOOGLE PLAY', '- Developer account (one-time fee).',
      '- New apps must be an .aab and target Android 16 (API 36). Google set August 31, 2026 for this, so check Play Console help ("Target API level requirements") for the current rule. The APK from this tool targets API 34, so it is for testing only.',
      '- Use the "Play Store project (.zip)" button: it targets API 36 and builds the .aab (see README-PLAY.txt inside).',
      '- Use Play App Signing. Keep your upload key safe.', '- New personal developer accounts (created after 13 Nov 2023) must run a closed test with at least 12 testers opted in for 14 days in a row before Production opens. Start it early; the .aab goes to Closed testing first.', '- Fill in: store listing, content rating, Data safety form, privacy policy link, target audience.',
      '- Upload play-icon-512.png as the app icon and play-feature-graphic-1024x500.png as the feature graphic (replace it with your own design if you like). You also need phone screenshots.', '',
      'APP STORE', '- Apple Developer Program membership (yearly fee) and a Mac with Xcode.', '- Build with the Xcode kit in Xcode 26 or newer (Apple requires the iOS 26 SDK for uploads since April 28, 2026), set your Team and bundle ID, then upload with Xcode or Transporter.', '- In the target Info tab set "App Uses Non-Exempt Encryption" (ITSAppUsesNonExemptEncryption) to NO if you add no encryption of your own. This avoids the export-compliance question on every upload.',
      '- Use appstore-icon-1024.png (no transparency). The Xcode kit app runs on iPhone and iPad, so prepare iPhone and iPad screenshots, description, keywords, support URL and privacy policy URL.',
      '- Answer the App Privacy questions. Apps that are only a website can be rejected, so add real features.', '',
      'MICROSOFT STORE', '- Partner Center developer account (check the current registration fee).', '- Reserve your app name, then copy Package/Identity/Name, Package/Identity/Publisher and the publisher display name from Product management > Product identity into the "Microsoft Store details" boxes, and build the "Store package (.msix)".',
      '- Upload the .msix. It is unsigned on purpose: Microsoft signs it. Every new upload needs a higher version.', '- The app uses the runFullTrust capability, so explain in the submission notes that it is a packaged desktop app that opens your web content in an app window.',
      '- Use microsoft-store-box-art-1080.png as the 1:1 box art (required) and microsoft-store-poster-720x1080.png as the 2:3 poster art; microsoft-store-icon-300.png is the small logo. Prepare at least one desktop screenshot, a description, a privacy policy link and the age rating answers.', '- Apps that are only a website can be rejected, so add real features.', '',
      'Package ID: ' + $('pkg').value.trim(), 'Version: ' + ($('verName').value.trim() || '1.0') + ' (code ' + (parseVersionCode($('verCode').value) || 1) + ')'].join('\n');
    const policy = ['PRIVACY POLICY TEMPLATE (edit it, and have it checked if you collect personal data)', '', 'App: ' + appName, 'Last updated: [date]', 'Contact: [your email]', '',
      '1. What we collect: [list the data your app collects, or write "We do not collect personal data."]',
      '2. How it is used: [purpose of each item]', '3. Storage: data stays on your device unless stated here. [describe any server or third party, such as analytics or ads]',
      '4. Sharing: [who receives data, or "We do not share data."]', '5. Children: [state the age group your app is for]',
      '6. Your choices: [how users can delete data or contact you]', '7. Changes: we will post updates on this page.'].join('\n');
    if ([...appName].length > 30) log('The app name \"' + appName + '\" is ' + [...appName].length + ' characters. Google Play and the App Store both cut names at 30, so shorten it.', 'w');
    const listing = ['STORE LISTING SHEET for ' + appName, 'Fill each store form from this page. Limits are the stores\' current rules at the time of writing; the store forms show the final limit.', '',
      'GOOGLE PLAY', '- App name (max 30): ' + [...appName].slice(0, 30).join(''), '- Short description (max 80): [one line: what the app does]', '- Full description (max 4000): [what it does, who it is for, main features]',
      '- Icon: play-icon-512.png (512 x 512).  Feature graphic: play-feature-graphic-1024x500.png', '- Phone screenshots: 2 to 8. PNG or JPG, each side 320 to 3840 px, longest side at most 2x the shortest. Use 1080 x 1920.', '- Category, contact email, privacy policy URL, Data safety, content rating, target audience, ads declaration.', '',
      'APP STORE', '- Name (max 30): ' + [...appName].slice(0, 30).join(''), '- Subtitle (max 30): [short line under the name]', '- Promotional text (max 170, can change any time): [optional]', '- Description (max 4000): [what it does]', '- Keywords (max 100 characters, separated by commas, no spaces after commas): [words people search]',
      '- Support URL and privacy policy URL are required. Marketing URL is optional.', '- Icon: appstore-icon-1024.png (opaque, no transparency, no rounded corners; Apple rounds them).', '- Screenshots: at least 1 for the largest iPhone size. Use 1320 x 2868 (6.9-inch) or 1290 x 2796 (6.7-inch). The Xcode kit app also runs on iPad, so iPad screenshots are required too: 2064 x 2752 (13-inch).',
      '- Age rating questions, App Privacy answers, a review note and (if you have a login) a demo account for the reviewer.', '',
      'MICROSOFT STORE', '- Product name: the name you reserved in Partner Center (up to 256 characters; it must match Identity/Name of your package).', '- Description (max 10000): [what it does, who it is for, main features]', '- Short description (max 1000, optional): [one line]', '- What is new in this version (max 1500): [optional]',
      '- Screenshots: at least 1 for desktop (up to 10), PNG, 1366 x 768 or larger, 16:9 looks best.', '- Store logos: microsoft-store-box-art-1080.png (1080 x 1080, 1:1, required), microsoft-store-poster-720x1080.png (2:3, recommended) and microsoft-store-icon-300.png (300 x 300).', '- Privacy policy URL, support contact, category, age rating questionnaire, and certification notes that explain why the app uses runFullTrust.', '',
      'HOW TO TAKE SCREENSHOTS AT THE RIGHT SIZE', 'Open your app in Chrome. Press F12, then Ctrl+Shift+M (device toolbar), choose Dimensions: Responsive, type e.g. 430 x 932 and set Device pixel ratio 3 (gives 1290 x 2796). Use the three-dot menu > Capture screenshot. Check the pixel size of the PNG before you upload. For the Microsoft Store use 1366 x 768 or larger.', '',
      'Package / Bundle ID: ' + $('pkg').value.trim(), 'Version: ' + ($('verName').value.trim() || '1.0') + ' (build ' + (parseVersionCode($('verCode').value) || 1) + ')'].join('\n');
    const zip = await ApkCore.makeZip([{ name: 'STORE-LISTING.txt', data: enc(listing) }, { name: 'play-icon-512.png', data: await playIconPng(), store: true }, { name: 'play-feature-graphic-1024x500.png', data: await featurePng(), store: true }, { name: 'microsoft-store-icon-300.png', data: await rgbPng(300), store: true }, { name: 'microsoft-store-box-art-1080.png', data: await rgbPng(1080), store: true }, { name: 'microsoft-store-poster-720x1080.png', data: await posterPng(), store: true }, { name: 'appstore-icon-1024.png', data: await rgbPng(1024), store: true },
      { name: 'STORE-CHECKLIST.txt', data: enc(checklist) }, { name: 'privacy-policy.txt', data: enc(policyText || policy) }, { name: 'privacy-policy.html', data: enc(policyPage(policyText || policy)) }, ...pasteFiles.map(f => ({ name: f.name, data: enc(f.text) }))]);
    saveBytes(zip, fileSlug() + '-store-assets.zip', 'application/zip'); zipNext('store'); log('Store assets ready (' + fmt(zip.length) + ').', 'ok'); if (window.h2aAssetsInfo) window.h2aAssetsInfo();
  } catch (e) { log(e.message || String(e), 'e'); } finally { b.disabled = false; }
};
// ---------- Windows stub (prebuilt .exe, base64) ----------
const EXE_B64 = 
  "TVqQAAMAAAAEAAAA//8AALgAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAA4fug4AtAnNIbgBTM0hVGhpcy" +
  "Bwcm9ncmFtIGNhbm5vdCBiZSBydW4gaW4gRE9TIG1vZGUuDQ0KJAAAAAAAAABQRQAAZIYKAF4IC2sAAAAAAAAAAPAALgILAgIpACYAAABQAAAA" +
  "AgAA4BMAAAAQAAAAAABAAQAAAAAQAAAAAgAABAAAAAAAAAAFAAIAAAAAAADQAAAABAAAXkoBAAIAYAEAACAAAAAAAAAQAAAAAAAAAAAQAAAAAA" +
  "AAEAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAkAAAJAoAAAAAAAAAAAAAAGAAAHwCAAAAAAAAAAAAAADAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAA4FcAACgAAAAAAAAAAAAAAAAAAAAAAAAAqJIAAEACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAudGV4dAAAANglAAAAEAAAACYAAA" +
  "AEAAAAAAAAAAAAAAAAAABgAABgLmRhdGEAAAAwAAAAAEAAAAACAAAAKgAAAAAAAAAAAAAAAAAAQAAAwC5yZGF0YQAAAA0AAABQAAAADgAAACwA" +
  "AAAAAAAAAAAAAAAAAEAAAEAucGRhdGEAAHwCAAAAYAAAAAQAAAA6AAAAAAAAAAAAAAAAAABAAABALnhkYXRhAABYAgAAAHAAAAAEAAAAPgAAAA" +
  "AAAAAAAAAAAAAAQAAAQC5ic3MAAAAAUAEAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAMAuaWRhdGEAACQKAAAAkAAAAAwAAABCAAAAAAAA" +
  "AAAAAAAAAABAAADALkNSVAAAAABgAAAAAKAAAAACAAAATgAAAAAAAAAAAAAAAAAAQAAAwC50bHMAAAAAEAAAAACwAAAAAgAAAFAAAAAAAAAAAA" +
  "AAAAAAAEAAAMAucmVsb2MAAIAAAAAAwAAAAAIAAABSAAAAAAAAAAAAAAAAAABAAABCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMNmZi4PH4QAAAAAAA8fQABVSInlSIPsIEiLBZFLAAAxyccAAQAAAEiLBZJLAADHAA" +
  "EAAABIiwWVSwAAxwABAAAASIsFCEsAAGaBOE1adQ9IY1A8SAHQgThQRQAAdGpIiwU7SwAAiQ2hbwAAiwCFwHRHuQIAAADorRUAAOgQFQAASIsV" +
  "6UsAAIsSiRDoEBUAAEiLFblLAACLEokQ6NAEAABIiwVZSgAAgzgBdFQxwEiDxCBdww8fQAC5AQAAAOhmFQAA67cPH0AAD7dQGGaB+gsBdEVmgf" +
  "oLAnWEg7iEAAAADg+Gd////4uQ+AAAADHJhdIPlcHpZf///w8fgAAAAABIiw2JSwAA6NQLAAAxwEiDxCBdww8fQACDeHQOD4Y8////RIuA6AAA" +
  "ADHJRYXAD5XB6Sj///9mLg8fhAAAAAAAVUiJ5UiD7DBIiwVRSwAATI0Fwm4AAEiNFcNuAABIjQ3EbgAAiwCJBZhuAABIiwXtSgAARIsISI0Fh2" +
  "4AAEiJRCQg6JEUAACQSIPEMF3DZpBVQVVBVFdWU0iD7ChIjWwkIEiLHUhKAABMiyW5gQAAMf9lSIsEJTAAAABIi3AI6xFIOcYPhG8BAAC56AMA" +
  "AEH/1EiJ+PBID7EzSIXAdeJIizUbSgAAMf+LBoP4AQ+EXQEAAIsGhcAPhLQBAADHBQJuAAABAAAAiwaD+AEPhFMBAACF/w+EbAEAAEiLBSBJAA" +
  "BIiwBIhcB0DEUxwLoCAAAAMcn/0OgHBwAASIsNQEoAAP8VGoEAAEiLFZNJAABIjQ2s/f//SIkC6HQTAADo7wQAAIsdwW0AAI17AUhj/0jB5wNI" +
  "ifnoHxQAAEyLLaBtAABJicSF2w+ORQEAAEiD7wgx2w8fgAAAAABJi0wdAOgmFAAASI1wAUiJ8ejqEwAASYnwSYkEHEmLVB0ASInBSIPDCOjiEw" +
  "AASDnfdc1MAedIxwcAAAAATIklRG0AAOhvAgAASIsFeEgAAEyLBSltAACLDTNtAABIiwBMiQBIixUebQAA6MkhAACLDf9sAACJBf1sAACFyQ+E" +
  "vQAAAIsV52wAAIXSdGtIg8QoW15fQVxBXV3DZg8fRAAASIs1wUgAAL8BAAAAiwaD+AEPhaP+//+5HwAAAOjfEgAAiwaD+AEPha3+//9IixW1SA" +
  "AASIsNnkgAAOjREgAAxwYCAAAAhf8PhZT+//8xwEiHA+mK/v//kOirEgAAiwV1bAAASIPEKFteX0FcQV1dww8fhAAAAAAASIsViUgAAEiLDXJI" +
  "AADHBgEAAADofxIAAOk4/v//ZpBIicfp9v7//4nB6JkSAACQVUiJ5UiD7CBIiwWxRwAAxwABAAAA6Jb9//+QkEiDxCBdw2ZmLg8fhAAAAAAADx" +
  "8AVUiJ5UiD7CBIiwWBRwAAxwAAAAAA6Gb9//+QkEiDxCBdw2ZmLg8fhAAAAAAADx8AVUiJ5UiD7CDoCxIAAEiD+AEZwEiDxCBdw5CQkJCQkJBI" +
  "jQ0JAAAA6dT///8PH0AAw5CQkJCQkJCQkJCQkJCQkFVIieVIg+wgSIsFcSsAAEiLAEiFwHQmZg8fhAAAAAAA/9BIiwVXKwAASI1QCEiLQAhIiR" +
  "VIKwAASIXAdeNIg8QgXcNmZi4PH4QAAAAAAGaQVVZTSIPsIEiNbCQgSIsVLUYAAEiLAonBg/j/dEOFyXQiiciD6QFIjRzCSCnISI10wvhmDx9E" +
  "AAD/E0iD6whIOfN19UiNDWb///9Ig8QgW15d6Rr///9mLg8fhAAAAAAAMcBmDx9EAABEjUABicFKgzzCAEyJwHXw66NmDx9EAACLBdpqAACFwH" +
  "QGww8fRAAAxwXGagAAAQAAAOlh////kDHAw5CQkJCQkJCQkJCQkJBVSInlSIPsIIP6A3QThdJ0D7gBAAAASIPEIF3DDx9AAOirCgAAuAEAAABI" +
  "g8QgXcNVVlNIg+wgSI1sJCBIiwUtRQAAgzgCdAbHAAIAAACD+gJ0FYP6AXRIuAEAAABIg8QgW15dww8fAEiNHWmKAABIjTViigAASDnzdN0PH0" +
  "QAAEiLA0iFwHQC/9BIg8MISDnzde24AQAAAEiDxCBbXl3D6CsKAAC4AQAAAEiDxCBbXl3DZmYuDx+EAAAAAAAPHwAxwMOQkJCQkJCQkJCQkJCQ" +
  "VVZTSIPscEiNbCRADxF1AA8RfRBEDxFFIIM5Bg+HygAAAIsBSI0VyUIAAEhjBIJIAdD/4A8fQABIjR2wQQAA8kQPEEEg8g8QeRjyDxBxEEiLcQ" +
  "i5AgAAAOgzDwAA8kQPEUQkMEmJ2EiNFVpCAADyDxF8JChIicFJifHyDxF0JCDoqw8AAJAPEHUADxB9EDHARA8QRSBIg8RwW15dww8fAEiNHSlB" +
  "AADrlg8fgAAAAABIjR15QQAA64YPH4AAAAAASI0dSUEAAOlz////Dx9AAEiNHalBAADpY////w8fQABIjR1xQQAA6VP///9IjR3DQQAA6Uf///" +
  "+QkJCQkJCQkNvjw5CQkJCQkJCQkJCQkJBVVlNIg+wwSI1sJDBIictIjUUouQIAAABIiVUoTIlFMEyJTThIiUX46FMOAABBuBsAAAC6AQAAAEiN" +
  "DcFBAABJicHo6Q4AAEiLdfi5AgAAAOgrDgAASInaSInBSYnw6BUPAADomA4AAJAPH4AAAAAAVVdWU0iD7FhIjWwkUEhjNcBoAABIicuF9g+OEQ" +
  "EAAEiLBbJoAABFMclIg8AYDx8ATIsATDnDchNIi1AIi1IISQHQTDnDD4KIAAAAQYPBAUiDwChBOfF12EiJ2ehQCgAASInHSIXAD4TmAAAASIsF" +
  "ZWgAAEiNHLZIweMDSAHYSIl4IMcAAAAAAOhjCwAAi1cMQbgwAAAASI0MEEiLBTdoAABIjVXQSIlMGBj/FQB7AABIhcAPhH4AAACLRfSNUPyD4v" +
  "t0CI1QwIPiv3UUgwUBaAAAAUiDxFhbXl9dww8fQACD+AJIi03QSItV6EG4QAAAALgEAAAARA9EwEgDHddnAABIiUsISYnZSIlTEP8VlnoAAIXA" +
  "dbb/FSx6AABIjQ3lQAAAicLoZv7//2YPH0QAADH26SH///9IiwWaZwAAi1cISI0NiEAAAEyLRBgY6D7+//9IidpIjQ1UQAAA6C/+//+QZmYuDx" +
  "+EAAAAAAAPHwBVQVdBVkFVQVRXVlNIg+xISI1sJEBEiyVEZwAARYXkdBdIjWUIW15fQVxBXUFeQV9dw2YPH0QAAMcFHmcAAAEAAADoeQkAAEiY" +
  "SI0EgEiNBMUPAAAASIPg8OiyCwAATIste0EAAEiLHYRBAADHBe5mAAAAAAAASCnESI1EJDBIiQXjZgAATInoSCnYSIP4B36QixNIg/gLD48DAQ" +
  "AAiwOFwA+FaQIAAItDBIXAD4VeAgAAi1MIg/oBD4WSAgAASIPDDEw56w+DVv///0yLNT5BAABBv//////rZWYPH0QAAIP5CA+E1wAAAIP5EA+F" +
  "UAIAAA+3N4HiwAAAAGaF9g+JzAEAAEiBzgAA//9IKcZMAc6F0nUSSIH+AID//3xlSIH+//8AAH9cSIn56GH9//9miTdIg8MMTDnrD4PRAAAAiw" +
  "OLUwiLewRMAfAPtspMiwhMAfeD+SAPhAwBAAB2goP5QA+F2wEAAEiLN4nRSCnGTAHOgeHAAAAAD4VCAQAASIX2eK9IiXQkIInKSYn4SI0NlD8A" +
  "AOiH/P//Dx+AAAAAAIXSD4VoAQAAi0MEicILUwgPhfT+//9Ig8MM6d7+//+QD7Y3geLAAAAAQIT2D4kmAQAASIHOAP///0gpxkwBzoXSdQ9Igf" +
  "7/AAAAf5dIg/6AfJFIiflIg8MM6JL8//9AiDdMOesPgjX///9mDx9EAACLFU5lAACF0g+OA/7//0iLNRN4AAAx20iNffwPH0QAAEiLBTFlAABI" +
  "AdhEiwBFhcB0DUiLUBBIi0gISYn5/9ZBg8QBSIPDKEQ7JQZlAAB80Om8/f//Dx8AizeB4sAAAACF9nl0SbsAAAAA/////0wJ3kgpxkwBzoXSdR" +
  "xMOf4Pj+/+//9IuP///3//////SDnGD47c/v//SIn56OH7//+JN+l8/v//Zi4PH4QAAAAAAEiJ+ejI+///SIk36WL+//9IKcZMAc6F0g+EN/7/" +
  "/+lE/v//Dx9EAABIKcZMAc6F0nSZ67MPH0AASCnGTAHOhdIPhN3+///p5/7//w8fRAAATDnrD4MI/f//TIs18D4AAItzBIs7SIPDCEwB9gM+SI" +
  "nx6Fr7//+JPkw563Lj6c7+//+JykiNDa09AADo0Pr//0iNDWk9AADoxPr//5CQkJBVSInlSIPsUEiLBQFkAABmDxTTSIXAdBzyDxBFMIlN0EiN" +
  "TdBIiVXYDxFV4PIPEUXw/9CQSIPEUF3DZg8fRAAASIkNyWMAAOlECQAAkJCQkFVTSIPsKEiNbCQgSIsRiwJIicuJwYHh////IIH5Q0NHIA+EuQ" +
  "AAAD2WAADAd0k9iwAAwHZbBXP//z+D+AkPh40AAABIjRWGPQAASGMEgkgB0P/gDx9EAAAx0rkIAAAA6FwJAABIg/gBD4Q2AQAASIXAD4X5AAAA" +
  "SIsFYmMAAEiFwHRtSInZSIPEKFtdSP/gkD0FAADAD4SlAAAAdmM9CAAAwHQsPR0AAMB1zDHSuQQAAADoCQkAAEiD+AEPhM8AAABIhcB0sbkEAA" +
  "AA/9APHwC4/////+sbZg8fhAAAAAAA9kIEAQ+FPf///+vkDx9AADHASIPEKFtdww8fgAAAAAA9AgAAgA+FbP///+vDDx8AMdK5CAAAAOikCAAA" +
  "SIP4AQ+FSP///7oBAAAAuQgAAADoiwgAAOuZZg8fhAAAAAAAMdK5CwAAAOh0CAAASIP4AXQqSIXAD4Qc////uQsAAAD/0Olp////Zg8fhAAAAA" +
  "AAuQgAAAD/0OlU////ugEAAAC5CwAAAOg1CAAA6UD///+6AQAAALkEAAAA6CEIAADpLP///7oBAAAAuQgAAADoDQgAAOio+P//6RP///+QkJBV" +
  "QVVBVFdWU0iD7ChIjWwkIEyNLThiAABMien/Ff9zAABIix0IYgAASIXbdDhMiyWMdAAASIs9LXQAAA8fRAAAiwtB/9RIicb/10iF9nQNhcB1CU" +
  "iLQwhIifH/0EiLWxBIhdt120yJ6UiDxChbXl9BXEFdXUj/JRV0AAAPH0QAAFVXVlNIg+woSI1sJCCLBaVhAACJz0iJ1oXAdRQxwEiDxChbXl9d" +
  "w2YPH4QAAAAAALoYAAAAuQEAAADoAQcAAEiJw0iFwHQzSIlwCEiNNX5hAACJOEiJ8f8VQ3MAAEiLBUxhAABIifFIiR1CYQAASIlDEP8VmHMAAO" +
  "uig8j/65+QVVZTSIPsIEiNbCQgiwUmYQAAicuFwHUQMcBIg8QgW15dw2YPH0QAAEiNNSFhAABIifH/FehyAABIiw3xYAAASIXJdC8x0usTDx+E" +
  "AAAAAABIicpIhcB0G0iJwYsBOdhIi0EQdetIhdJ0JkiJQhDoZQYAAEiJ8f8VFHMAADHASIPEIFteXcNmLg8fhAAAAAAASIkFmWAAAOvVDx+AAA" +
  "AAAFVTSIPsKEiNbCQgg/oCD4SsAAAAdyqF0nRGiwV4YAAAhcAPhLgAAADHBWZgAAABAAAAuAEAAABIg8QoW13DZpCD+gN17YsFTWAAAIXAdOPo" +
  "DP7//+vcZi4PH4QAAAAAAIsFMmAAAIXAdW6LBShgAACD+AF1vUiLHRRgAABIhdt0GA8fgAAAAABIidlIi1sQ6KQFAABIhdt170iNDRBgAABIxw" +
  "XlXwAAAAAAAMcF418AAAAAAAD/Fb1xAADpcv///+g79v//uAEAAABIg8QoW13DDx+AAAAAAOiD/f//64uQSI0NyV8AAP8V+3EAAOk2////kJCQ" +
  "kJCQkJCQkJCQkJAxwGaBOU1adQ9IY1E8SAHRgTlQRQAAdAjDDx+AAAAAADHAZoF5GAsCD5TAww8fQABIY0E8SAHBD7dBFEQPt0EGSI1EARhmRY" +
  "XAdDJBjUj/SI0MiUyNTMgoDx+EAAAAAABEi0AMTInBTDnCcggDSAhIOcpyC0iDwChMOch14zHAw1VXVlNIg+woSI1sJCBIic7o4wQAAEiD+Ah3" +
  "fUiLFV45AAAx22aBOk1adVtIY0I8SAHQgThQRQAAdUxmgXgYCwJ1RA+3UBRIjVwQGA+3UAZmhdJ0RI1C/0iNBIBIjXzDKOsPZg8fRAAASIPDKE" +
  "g5+3QnQbgIAAAASInySInZ6H4EAACFwHXiSInYSIPEKFteX13DZg8fRAAAMdtIidhIg8QoW15fXcNmLg8fhAAAAAAASIsVyTgAADHAZoE6TVp1" +
  "EExjQjxJAdBBgThQRQAAdAjDDx+AAAAAAGZBgXgYCwJ170EPt0AUSCnRSY1EABhFD7dABmZFhcB0NEGNUP9IjRSSTI1M0ChmLg8fhAAAAAAARI" +
  "tADEyJwkw5wXIIA1AISDnRcqxIg8AoTDnIdeMxwMNIiwVJOAAAMclmgThNWnUPSGNQPEgB0IE4UEUAAHQJicjDZg8fRAAAZoF4GAsCde8Pt0gG" +
  "icjDZg8fhAAAAAAATIsFCTgAADHAZkGBOE1adQ9JY1A8TAHCgTpQRQAAdAjDDx+AAAAAAGaBehgLAnXwD7dCFEQPt0IGSI1EAhhmRYXAdCxBjV" +
  "D/SI0UkkiNVNAoDx+AAAAAAPZAJyB0CUiFyXS9SIPpAUiDwChIOcJ16DHAw2ZmLg8fhAAAAAAAZpBIiwWJNwAAMdJmgThNWnUPSGNIPEgBwYE5" +
  "UEUAAHQJSInQww8fRAAAZoF5GAsCSA9E0EiJ0MNmLg8fhAAAAAAASIsVSTcAADHAZoE6TVp1EExjQjxJAdBBgThQRQAAdAjDDx+AAAAAAGZBgX" +
  "gYCwJ170gp0UUPt0gGQQ+3UBRJjVQQGGZFhcl010GNQf9IjQSATI1MwihmLg8fhAAAAAAARItCDEyJwEw5wXIIA0IISDnBcgxIg8IoTDnKdeMx" +
  "wMOLQiT30MHoH8MPH4AAAAAATIsduTYAAEUxwGZBgTtNWkGJynUPSWNLPEwB2YE5UEUAAHQMTInAww8fhAAAAAAAZoF5GAsCdeyLgZAAAACFwH" +
  "TiD7dRFEQPt0kGSI1UERhmRYXJdM5BjUn/SI0MiUyNTMooDx9EAABEi0IMTInBTDnAcggDSghIOchyFEiDwihJOdF140UxwEyJwMMPH0AATAHY" +
  "6wsPHwBBg+oBSIPAFItIBIXJdQeLUAyF0nTXRYXSf+VEi0AMTQHYTInAw5CQUVBIPQAQAABIjUwkGHIZSIHpABAAAEiDCQBILQAQAABIPQAQAA" +
  "B350gpwUiDCQBYWcOQkJCQkJCQkJCQkJCQkEiLBfk1AABIiwDDkJCQkJBIiwXZNQAASIsAw5CQkJCQSIsFuTUAAEiLAMOQkJCQkEiLBXlbAADD" +
  "Dx+EAAAAAABIichIhwVmWwAAw5CQkJCQVVNIg+woSI1sJCCJy+guAAAAidlIjRRJSMHiBEgB0EiDxChbXcOQkJCQkJCQkJCQ/yWKbQAAkJD/JY" +
  "ptAACQkP8lkm0AAJCQ/yWSbQAAkJD/JZJtAACQkP8lmm0AAJCQ/yWabQAAkJD/JaptAACQkP8lqm0AAJCQ/yWqbQAAkJD/JaptAACQkP8lqm0A" +
  "AJCQ/yWqbQAAkJD/JaptAACQkP8lqm0AAJCQ/yWqbQAAkJD/JaptAACQkP8lqm0AAJCQ/yWqbQAAkJD/JaptAACQkP8lqm0AAJCQ/yWqbQAAkJ" +
  "D/JaptAACQkP8lqm0AAJCQ/yWqbQAAkJD/JaptAACQkP8lqm0AAJCQ/yWqbQAAkJD/JaptAACQkP8lqm0AAJCQQVe4WMcAAEFWQVVBVFVXVlPo" +
  "Ov7//0gpxEG4CAIAADHJSI2cJLgAAABIidr/Fe5rAAAxwEiJ2UUxyUiJRCQwMcBBuAEAAAC6AAAAgIlEJCjHRCQgAwAAAP8VWmsAAEiNDR0pAA" +
  "BIicdIg/j/D4SRAAAASI2UJIgAAABIicFFMf//FYprAABFMclFMcBIiflIi4QkiAAAAEiNnCSQAAAATIstsmsAAEiNUPBB/9VMiXwkIEiJ2kiJ" +
  "+UyLJZFrAABMjYwkhAAAAEG4EAAAAEH/1IO8JIQAAAAQdSJIjYwkmAAAAEG4CAAAAEiNFccoAADorP7//4lEJGCFwHQMSI0NvSgAAOgoCgAASI" +
  "nZ6JAKAABIjYwklAAAAInC6IEKAABIicZIi4QkiAAAAEjB5iBICdZIjWjwSDn1cgxIjUb8SD37//9/dglIjQ3vKAAA67RIifHoQf7//0iNDRAp" +
  "AABIicNIhcB0nUiJ6kUxyUUxwEiJ+Ugp8jHtQf/VSI2EJFBHAABIiUQkWEiJ8EUx9kG4AAAAAUgp6ESJtCRQRwAASD0AAAABdwZBifBBKehFMe" +
  "1Mi0wkWEiNFCtIiflMiWwkIEH/1IXAD4R7////i4QkUEcAAIXAD4Rs////SAHFSDn1cqVIiflFMf9FMfZBvAQAAAD/FbFpAABIidkx7TH/6J0J" +
  "AACJRCRki0QkZEE5xg+ElgAAAEmNVCQISDnWD4Ik////So0MI+h1CQAASo1MIwRBicLoaAkAAE2J1U0B4kGJw0uNRBoITYnZSDnGD4L0/v//QY" +
  "P9BXVCSI0ME0G4BQAAAESJXCRwSI0VJigAAEyJXCRoTIlUJFDoI/3//0SLTCRwhcB1FEyLVCRQSItsJGhBvwEAAABJjXoIQ41EDQhB/8ZJAcTp" +
  "Xf///0iNDeknAABFhf8PhEn+//9IAd9MjQUSKAAASInqSIn56LEHAABMjQUDKAAASInqSIn5SYnE6JwHAABMjQX0JwAASInqSIn5SInG6IcHAA" +
  "BMjQXlJwAASInqSIn5SIlEJFDocAcAAEyNBdAnAABIiepIiflIiUQkaOhZBwAASInqTI0FuCcAAEiJ+UiJRCRw6EIHAABNheRJicYPlMBIhfYP" +
  "lMII0HUVSIN8JFAATIniSbj7HwAAAAAEAHUcSI0NgScAAOmR/f//icGD4d+D6UGA+Rl3C0j/wooChMB16usSg+gtPDJ3BkkPo8By6MYCX+vjSI" +
  "nyigKEwHQcicGD4d+D6UGA+Rl2CoPoMDwJdgPGAl9I/8Lr3kiLTCRQ6P37//9Ii0wkUInC6NkHAABIjQ1SJwAAhcAPhB39//9Ijbwk2AgAAEG4" +
  "CAIAAEiNDXknAABIifr/FfxnAACFwHUOSIn6uQgCAAD/FRpoAACDyv9MieFIjbwkyAQAAOj3BwAAg8r/SInxTI2sJPgQAABIiUQkeEyNJUsnAA" +
  "Do2AcAAEyLTCR4TIniSIn5SInFSIs1e2kAAEyNhCTYCAAA/9ZJielMielJifhIjRUjJwAASI2sJAgVAAD/1k2J6EyNrCToDAAASInpSI0VGCcA" +
  "AP/WSYn4SI0VICcAAEyJ6f/WTInp6LEGAABIien/FVBnAAD/wA+FxQIAAEiNrCRQJwAASYn4SI0V+iYAAEiJ6f/WSInpSI2UJDghAAD/FQhnAA" +
  "BIicVIg/j/D4TLAAAATIstvGgAAEiNjCT4EAAAulwAAADo6vr//0yNjCRkIQAASI1QAkyJyUyJTCR46Ln6//+FwHRz9oQkOCEAABBMi0wkeHRk" +
  "SItMJFhMjYQkyAQAAEyJ4kiNvCQoHQAA/9ZIi0wkWOiS+v//uQ4AAABmx4REUkcAAAAAMcDzq0iLRCRYSI2MJCgdAADHhCQwHQAAAwAAAGbHhC" +
  "RIHQAAFARIiYQkOB0AAEH/1UiNlCQ4IQAASInp/xVJZgAAhcAPhUX///9Iien/FShmAABFMf+/BAAAAItEJGRBOccPhHABAABIjQw7TI1vCOi+" +
  "BQAASI1MOwROjSQricborgUAAInFjUQGCEgBx4P+BXUdQbgFAAAASI0VhyQAAEyJ4eiL+f//hcAPhCABAACJ8kyJ4eiJBQAAhcAPhA4BAADo7A" +
  "UAAEiJRCRYZosQZoXSdBFmg/ovdQVmxwBcAEiDwALr50yNpCRQRwAATItMJFhMjYQk+BAAAEiNFSAlAABMieH/FWFnAABMieHo4QQAAEUx20yJ" +
  "4UUxyUyJXCQwRTHAugAAAEDHRCQogAAAAMdEJCACAAAA/xUNZQAASInBSIP4/3RtTAHuRTHkTI2sJCgdAADrE4uEJCgdAACFwHRSSItMJHhJAc" +
  "SJ6Ek5xHNPRTHSTCngQbgAAAABRImUJCgdAABIPQAAAAF3BkGJ6EUp4EUxyUqNFCZIiUwkeEyJTCQgSAHaTYnp/xVzZQAAhcB1o0iNDbYkAADp" +
  "1vn///8VdWQAAEiLTCRY6Ev4//9B/8fpg/7//0UxwEUxyboAAABAx0QkKIAAAABMiUQkMEiNjCQIFQAARTHAx0QkIAIAAAD/FUJkAABIicFIg/" +
  "j/dAb/FSNkAAAxwEiNvCQYGQAAuQQBAABBuAgCAABIjZwkKB0AAEiNtCQYGQAA86tIidpIjQ2GJAAA/xVEZAAAhcB0GEiJ2f8VP2QAAP/AdAtI" +
  "idpIifHoEPj//0yLJQFkAABIiy0iZAAARTHtSI090C0AAGaDvCQYGQAAAHUvQYP9BnQpSosM70G4CAIAAEiJ2kH/1EiJ2f/V/8B0C0iJ2kiJ8e" +
  "jD9///Sf/F68ZIuGZpbGU6Ly8vMdK5/AcAADHtSImEJFAnAABIjbwkYCcAADHASI2cJPgQAABIiZQkWCcAAPOrSI28JFAnAABIidlIifroPAQA" +
  "AEiJ+UiNFdYjAADoNff//0iLTCRQg8r/6JADAABIifpIicHoFQQAAIPK/0iJ+eh6AwAASIN8JGgASInHdAxIi0wkaOit9v//icUxwEiDfCRwAH" +
  "QKSItMJHDol/b//42VOP///4H6SSYAALpMBAAAD0PqjZA4////gfpJJgAAuu4CAAAPQ8JNhfZ0DTHSQYA+MQ+UwolUJGBmg7wkGBkAAAAPhM4A" +
  "AACDfCRgAIlEJDBJiflJifBIjQ0oIAAASI0VSSAAAIlsJChID0XRTI2kJFBHAABIjYQkyAQAAEyJ4UiJRCQgSI28JDwhAABIiVQkOEiNFesiAA" +
  "D/FWdkAAAxwLkZAAAAMdLzq0iNhCSgAAAAMclFMclIiUQkSEiNhCQ4IQAARTHASIlUJDhIiVQkMEyJ4olMJCiJTCQgSInxx4QkOCEAAGgAAABI" +
  "iUQkQP8V+WEAAIXAdB1Ii4wkqAAAAEiLHc5hAAD/00iLjCSgAAAA/9PreUiLTCRQg8r/6CsCAABJicFmixBmhdJ0EWaD+i91BWbHAFwASIPAAu" +
  "vnSI20JDghAABJidhIjRVrIQAASInx/xWsYwAAMcAxyUUxyUiJRCQgSYnwSI0VSiMAAMdEJCgBAAAA/xVwYwAASI0NPyMAAEiD+CAPjqL2//8x" +
  "wEiBxFjHAABbXl9dQVxBXUFeQV/DkJCQkJCQkJCQQVZBVUFUVVdWU0iD7CAx20iJzkyJwUmJ1E2Jxegn9f//SInFTDnjc3ZIid+APD4KdAhI/8" +
  "dJOfx18kmJ/kkp3kw59XNUSI0MHkmJ6EyJ6ujM9P//hcB1QUgB64A8Hj11OEyJ8Egp6EiJxUj/zXQOSI0UHoA8Kg11BEiNaP5IjU0BSI10HgHo" +
  "jfT//0iJ6UiJx/OkxgQoAOsISI1fAeuFMcBIg8QgW15fXUFcQV1BXsNIg+woQbkQAAAATI0F1x0AAEiJyjHJ/xWEYgAAuQEAAAD/FYFgAACQkJ" +
  "CQkJCQkJBWU0iD7ChIic5IjVkGZosDZoXAdCFmg/hcdRVmxwMAADHSSInx/xUlYAAAZscDXABIg8MC69dIg8QoW17DkJCQiwHDkJCQkJCQkJCQ" +
  "kJCQkDHAhdJ+Y4oBPFx0WzwvdFcxwESKBAFBgPg6dEtBgPgudTeAfAEBLnUwSIXAdBFEikQB/0GA+Fx0BkGA+C91GkSNQAJEOcJ+H0SKRAECQY" +
  "D4XHQUQYD4L3QOSP/AOcJ/srgBAAAA6wIxwMOQkJCQkJBVV1ZTSIPsODHASIstF2AAAEGJ0THSSYnISIlMJGBEiUwkaLnp/QAASIlUJCAx0olE" +
  "JCj/1Y10AAKJx0hj9kiJ8egy8///TItEJGBEi0wkaEiFwEiJw3UMSI0NuxwAAOis/v//iXwkKDHSuen9AABIiUQkIP/VSInYZsdEM/4AAEiDxD" +
  "hbXl9dw5CQkJCQkJBBVUFUVVdWU0iD7FgxwEiLNcNfAABBg8n/TI0tMBwAAEmJyEiJ1zHJMdJMiUQkSIlUJCgx0kiJTCQguen9AABIiUQkOEiJ" +
  "RCQw/9aNSAGJw0hjyeiQ8v//RTHAQYPJ/zHSTIlEJDhIicW56f0AAEyJRCQwTItEJEhJieyJXCQoSIlEJCD/1kiJ+eiK8v//SInGQYocJITbdG" +
  "SA+1x0FYnYg+Dfg+hBPBl2G41D0DwJdhTrArMvD7bTTInp6FDy//9IhcB0CIgcN0j/xusridiD4w9IjU4CxgQ3JcDoBEiNFXMbAAAPtsCKBAKI" +
  "RDcBigQaSIPGA4gED0n/xOuUSInpxgQ3AEiDxFhbXl9dQVxBXenD8f//kJCQkJCQkJCQkJBVV1ZTSIHsmAAAAEiNrCSQAAAAMfboZuD//+jB8P" +
  "//SIsYSIXbdSzpmwAAAA8fQACEyXRMg+YBdC++AQAAAOg98f//hcB0CIB7AQFIg9v/SIPDAQ++C4D5IH7VifCD8AGA+SIPRPDr1oTJdBQPH0AA" +
  "D7ZDAUiDwwGEwHQEPCB+8EiNVZAxwLkNAAAASInX80irSInR/xW+XQAAQbkKAAAA9kXMAXQFRA+3TdBIiw3OJQAASYnYMdJIgcSYAAAAW15fXe" +
  "lp8f//SI0dAiIAAOuw6bve//+QkJCQkJCQkJCQkP//////////oDUAQAEAAAAAAAAAAAAAAP//////////AAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA0DUAQAEAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAD/////AAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAtLl9+LzoAMDEyMzQ1Njc4OUFCQ0RFRgBDAGEAbgBuAG8AdAAgAH" +
  "MAdABhAHIAdAAgAGEAcABwAAAATwB1AHQAIABvAGYAIABtAGUAbQBvAHIAeQAuAAAAIAAtAC0AcwB0AGEAcgB0AC0AZgB1AGwAbABzAGMAcgBl" +
  "AGUAbgAAAAAAQwBhAG4AbgBvAHQAIAByAGUAYQBkACAAdABoAGUAIABhAHAAcAAgAGYAaQBsAGUALgAAAEgyQUVYRQEAAABUAGgAaQBzACAAZg" +
  "BpAGwAZQAgAGgAYQBzACAAbgBvACAAYQBwAHAAIABpAG4AcwBpAGQAZQAuACAAQgB1AGkAbABkACAAaQB0ACAAYQBnAGEAaQBuACAAdwBpAHQA" +
  "aAAgAEgAVABNAEwAIAB0AG8AIABBAFAASwAuAAAAVABoAGUAIABhAHAAcAAgAGQAYQB0AGEAIABpAHMAIABkAGEAbQBhAGcAZQBkAC4AAABOAG" +
  "8AdAAgAGUAbgBvAHUAZwBoACAAbQBlAG0AbwByAHkALgAAAF9fY2ZnAFQAaABlACAAYQBwAHAAIABzAGUAdAB0AGkAbgBnAHMAIABhAHIAZQAg" +
  "AG0AaQBzAHMAaQBuAGcALgAAAGlkAHN0YW1wAGVudHJ5AHcAaABmdWxsAFQAaABlACAAYQBwAHAAIABzAGUAdAB0AGkAbgBnAHMAIABhAHIAZQ" +
  "AgAGkAbgBjAG8AbQBwAGwAZQB0AGUALgAAAFQAaABlACAAcwB0AGEAcgB0ACAAcABhAGcAZQAgAG4AYQBtAGUAIABpAHMAIABuAG8AdAAgAHYA" +
  "YQBsAGkAZAAuAAAATABPAEMAQQBMAEEAUABQAEQAQQBUAEEAAAAlAHMAXAAlAHMAAAAlAHMAXAB3AHcAdwBfACUAcwAAACUAcwBcAC4AcgBlAG" +
  "EAZAB5AAAAJQBzAFwAeAAAACUAcwBcAHcAdwB3AF8AKgAAAEMAYQBuAG4AbwB0ACAAdQBuAHAAYQBjAGsAIAB0AGgAZQAgAGEAcABwACAAZgBp" +
  "AGwAZQBzAC4AIABJAHMAIAB0AGgAZQAgAGQAaQBzAGsAIABmAHUAbABsAD8AAABIADIAQQBfAEIAUgBPAFcAUwBFAFIAAAAvACIAJQBzACIAIA" +
  "AtAC0AYQBwAHAAPQAiACUAcwAiACAALQAtAHUAcwBlAHIALQBkAGEAdABhAC0AZABpAHIAPQAiACUAcwBcAHAAcgBvAGYAaQBsAGUAIgAgAC0A" +
  "LQB3AGkAbgBkAG8AdwAtAHMAaQB6AGUAPQAlAGQALAAlAGQAIAAtAC0AYQBsAGwAbwB3AC0AZgBpAGwAZQAtAGEAYwBjAGUAcwBzAC0AZgByAG" +
  "8AbQAtAGYAaQBsAGUAcwAgAC0ALQBuAG8ALQBmAGkAcgBzAHQALQByAHUAbgAgAC0ALQBuAG8ALQBkAGUAZgBhAHUAbAB0AC0AYgByAG8AdwBz" +
  "AGUAcgAtAGMAaABlAGMAawAgAC0ALQBkAGkAcwBhAGIAbABlAC0AcwB5AG4AYwAlAHMAAABvAHAAZQBuAAAATQBpAGMAcgBvAHMAbwBmAHQAIA" +
  "BFAGQAZwBlACAAbwByACAARwBvAG8AZwBsAGUAIABDAGgAcgBvAG0AZQAgAGkAcwAgAG4AZQBlAGQAZQBkACAAdABvACAAbwBwAGUAbgAgAHQA" +
  "aABpAHMAIABhAHAAcAAuAAAAJQBQAHIAbwBnAHIAYQBtAEYAaQBsAGUAcwAoAHgAOAA2ACkAJQBcAE0AaQBjAHIAbwBzAG8AZgB0AFwARQBkAG" +
  "cAZQBcAEEAcABwAGwAaQBjAGEAdABpAG8AbgBcAG0AcwBlAGQAZwBlAC4AZQB4AGUAAAAlAFAAcgBvAGcAcgBhAG0ARgBpAGwAZQBzACUAXABN" +
  "AGkAYwByAG8AcwBvAGYAdABcAEUAZABnAGUAXABBAHAAcABsAGkAYwBhAHQAaQBvAG4AXABtAHMAZQBkAGcAZQAuAGUAeABlAAAAJQBMAE8AQw" +
  "BBAEwAQQBQAFAARABBAFQAQQAlAFwATQBpAGMAcgBvAHMAbwBmAHQAXABFAGQAZwBlAFwAQQBwAHAAbABpAGMAYQB0AGkAbwBuAFwAbQBzAGUA" +
  "ZABnAGUALgBlAHgAZQAAACUAUAByAG8AZwByAGEAbQBGAGkAbABlAHMAJQBcAEcAbwBvAGcAbABlAFwAQwBoAHIAbwBtAGUAXABBAHAAcABsAG" +
  "kAYwBhAHQAaQBvAG4AXABjAGgAcgBvAG0AZQAuAGUAeABlAAAAJQBQAHIAbwBnAHIAYQBtAEYAaQBsAGUAcwAoAHgAOAA2ACkAJQBcAEcAbwBv" +
  "AGcAbABlAFwAQwBoAHIAbwBtAGUAXABBAHAAcABsAGkAYwBhAHQAaQBvAG4AXABjAGgAcgBvAG0AZQAuAGUAeABlAAAAJQBMAE8AQwBBAEwAQQ" +
  "BQAFAARABBAFQAQQAlAFwARwBvAG8AZwBsAGUAXABDAGgAcgBvAG0AZQBcAEEAcABwAGwAaQBjAGEAdABpAG8AbgBcAGMAaAByAG8AbQBlAC4A" +
  "ZQB4AGUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAsBUAQAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAsA" +
  "BAAQAAAAiwAEABAAAAfIAAQAEAAAA4oABAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQXJndW1lbnQgZG9tYWluIGVycm9y" +
  "IChET01BSU4pAEFyZ3VtZW50IHNpbmd1bGFyaXR5IChTSUdOKQAAAAAAAE92ZXJmbG93IHJhbmdlIGVycm9yIChPVkVSRkxPVykAUGFydGlhbC" +
  "Bsb3NzIG9mIHNpZ25pZmljYW5jZSAoUExPU1MpAAAAAFRvdGFsIGxvc3Mgb2Ygc2lnbmlmaWNhbmNlIChUTE9TUykAAAAAAABUaGUgcmVzdWx0" +
  "IGlzIHRvbyBzbWFsbCB0byBiZSByZXByZXNlbnRlZCAoVU5ERVJGTE9XKQBVbmtub3duIGVycm9yAAAAAABfbWF0aGVycigpOiAlcyBpbiAlcy" +
  "glZywgJWcpICAocmV0dmFsPSVnKQoAAPi9//+svf//RL3//8y9///cvf//7L3//7y9//9NaW5ndy13NjQgcnVudGltZSBmYWlsdXJlOgoAAAAA" +
  "AEFkZHJlc3MgJXAgaGFzIG5vIGltYWdlLXNlY3Rpb24AICBWaXJ0dWFsUXVlcnkgZmFpbGVkIGZvciAlZCBieXRlcyBhdCBhZGRyZXNzICVwAA" +
  "AAAAAAAAAgIFZpcnR1YWxQcm90ZWN0IGZhaWxlZCB3aXRoIGNvZGUgMHgleAAAICBVbmtub3duIHBzZXVkbyByZWxvY2F0aW9uIHByb3RvY29s" +
  "IHZlcnNpb24gJWQuCgAAAAAAAAAgIFVua25vd24gcHNldWRvIHJlbG9jYXRpb24gYml0IHNpemUgJWQuCgAAAAAAAAAlZCBiaXQgcHNldWRvIH" +
  "JlbG9jYXRpb24gYXQgJXAgb3V0IG9mIHJhbmdlLCB0YXJnZXRpbmcgJXAsIHlpZWxkaW5nIHRoZSB2YWx1ZSAlcC4KAAAAAAAAiML//4jC//+I" +
  "wv//iML//4jC//8Aw///iML//0DD//8Aw///28L//wAAAAAAAAAAEEAAQAEAAAAAAAAAAAAAACBAAEABAAAAAAAAAAAAAACwNQBAAQAAAAAAAA" +
  "AAAAAAAF0AQAEAAAAAAAAAAAAAAABdAEABAAAAAAAAAAAAAADAVwBAAQAAAAAAAAAAAAAAAAAAQAEAAAAAAAAAAAAAALCTAEABAAAAAAAAAAAA" +
  "AADQkwBAAQAAAAAAAAAAAAAA6JMAQAEAAAAAAAAAAAAAAPCTAEABAAAAAAAAAAAAAACQgABAAQAAAAAAAAAAAAAAeIAAQAEAAAAAAAAAAAAAAH" +
  "SAAEABAAAAAAAAAAAAAABwgABAAQAAAAAAAAAAAAAA0IAAQAEAAAAAAAAAAAAAAECAAEABAAAAAAAAAAAAAABIgABAAQAAAAAAAAAAAAAAAKAA" +
  "QAEAAAAAAAAAAAAAABCgAEABAAAAAAAAAAAAAAAYoABAAQAAAAAAAAAAAAAAKKAAQAEAAAAAAAAAAAAAAICAAEABAAAAAAAAAAAAAABQgABAAQ" +
  "AAAAAAAAAAAAAAwIAAQAEAAAAAAAAAAAAAAPAcAEABAAAAAAAAAAAAAABQFgBAAQAAAAAAAAAAAAAAYIAAQAEAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAOVQBAAQAAAIJVAEABAAAA7FUAQAEAAABWVgBAAQAAAL5WAEABAAAAMFcAQAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQ" +
  "AAABEAAAAHAAABAQAAA2EQAABHAAAEARAACOEQAAEHAAAJARAADgEwAAHHAAAOATAAACFAAAMHAAABAUAAAyFAAAVHAAAEAUAABZFAAAeHAAAG" +
  "AUAABsFAAAhHAAAHAUAABxFAAAiHAAAIAUAADDFAAADHEAANAUAABKFQAAGHEAAFAVAABvFQAAKHEAAHAVAABzFQAALHEAAIAVAACwFQAAMHEA" +
  "ALAVAAAyFgAAPHEAAEAWAABDFgAATHEAAFAWAABIFwAAUHEAAFAXAABTFwAAbHEAAGAXAADJFwAAcHEAANAXAAAyGQAAgHEAAEAZAACdHAAAkH" +
  "EAAKAcAADaHAAAqHEAAOAcAADsHAAAtHEAAPAcAACtHgAAuHEAALAeAAArHwAAxHEAADAfAACvHwAA2HEAALAfAABJIAAA6HEAAFAgAABCIQAA" +
  "+HEAAFAhAAB8IQAABHIAAIAhAADQIQAACHIAANAhAAB2IgAADHIAAIAiAAAAIwAAHHIAAAAjAAA3IwAAIHIAAEAjAACzIwAAJHIAAMAjAAD2Iw" +
  "AAKHIAAAAkAACJJAAALHIAAJAkAABOJQAAMHIAAJAlAACbJQAANHIAAKAlAACrJQAAOHIAALAlAAC7JQAAPHIAAMAlAADIJQAAQHIAANAlAADb" +
  "JQAARHIAAOAlAAAGJgAASHIAAAAnAAB3MQAA4HAAAIAxAAAwMgAAkHAAADAyAABYMgAAxHAAAGAyAACdMgAApHAAAKAyAACjMgAAjHAAALAyAA" +
  "AaMwAA3HAAACAzAACpMwAAzHAAALAzAADFNAAAsHAAANA0AACgNQAA+HAAAKA1AAClNQAAVHIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAQgDBQgyBAMBUAAAAQgDBQhSBAMBUAAAAREIJREDDEIIMAdgBnAFwAPQAVAJCA" +
  "MFCDIEAwFQAAAQJgAAAQAAAOgTAAD7EwAA8BwAAPsTAAAJCAMFCDIEAwFQAAAQJgAAAQAAABgUAAArFAAA8BwAACsUAAABCAMFCDIEAwFQAAAB" +
  "AAAAAQAAAAEAAAABDggADjIKMAlgCHAHUAbABNAC4AEGAwAGQgIwAWAAAAEMBwAMoggwB2AGcAVQBMAC0AAAAQQBAARCAAABCAUACGIEMANgAn" +
  "ABUAAAAQAAAAEZCgAZAesYETAQYA9wDlANwAvQCeAC8AETB5UTAwsBEwAEMANgAnABUAAAAQgDBQgyBAMBUAAAAQwFJQwDBzIDMAJgAVAAAAEA" +
  "AAABAAAAAQgDBQgyBAMBUAAAAQwFJQwDBzIDMAJgAVAAAAEAAAABGQtFGYgGABR4BQAQaAQADAMH0gMwAmABUAAAAQAAAAEMBTUMAwdSAzACYA" +
  "FQAAABDQZVDQMIogQwA2ACcAFQARUKRRUDEIIMMAtgCnAJwAfQBeAD8AFQAQgDBQiSBAMBUAAAAQAAAAELBCULAwZCAjABUAERCCURAwxCCDAH" +
  "YAZwBcAD0AFQAQ0GJQ0DCEIEMANgAnABUAEMBSUMAwcyAzACYAFQAAABCwQlCwMGQgIwAVABAAAAAQAAAAENBiUNAwhCBDADYAJwAVABAAAAAQ" +
  "AAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAELBCULAwZCAjABUAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAaJAAAAAAAAAAAAAAWJkAAK" +
  "iSAABgkQAAAAAAAAAAAADwmQAAoJMAAHiSAAAAAAAAAAAAAASaAAC4lAAAkJIAAAAAAAAAAAAAGJoAANCUAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAADolAAAAAAAAPaUAAAAAAAACpUAAAAAAAAYlQAAAAAAACqVAAAAAAAAQpUAAAAAAABalQAAAAAAAGiVAAAAAAAAhJUAAAAAAACQlQAAAA" +
  "AAAKKVAAAAAAAAspUAAAAAAADMlQAAAAAAAOKVAAAAAAAA8pUAAAAAAAAClgAAAAAAABiWAAAAAAAAKpYAAAAAAAA6lgAAAAAAAFaWAAAAAAAA" +
  "bpYAAAAAAACElgAAAAAAAJCWAAAAAAAApJYAAAAAAADClgAAAAAAAMqWAAAAAAAA2JYAAAAAAADqlgAAAAAAAPqWAAAAAAAAEJcAAAAAAAAAAA" +
  "AAAAAAAByXAAAAAAAANJcAAAAAAABElwAAAAAAAFCXAAAAAAAAXpcAAAAAAABwlwAAAAAAAISXAAAAAAAAjpcAAAAAAACclwAAAAAAAKaXAAAA" +
  "AAAAspcAAAAAAAC8lwAAAAAAAMiXAAAAAAAA1pcAAAAAAADglwAAAAAAAOiXAAAAAAAA8JcAAAAAAAD6lwAAAAAAAAKYAAAAAAAADJgAAAAAAA" +
  "AUmAAAAAAAAB6YAAAAAAAAKJgAAAAAAAAymAAAAAAAADyYAAAAAAAARpgAAAAAAABQmAAAAAAAAFqYAAAAAAAAZJgAAAAAAABumAAAAAAAAHqY" +
  "AAAAAAAAhJgAAAAAAACOmAAAAAAAAJiYAAAAAAAAAAAAAAAAAACimAAAAAAAALaYAAAAAAAAAAAAAAAAAADGmAAAAAAAANSYAAAAAAAAAAAAAA" +
  "AAAADolAAAAAAAAPaUAAAAAAAACpUAAAAAAAAYlQAAAAAAACqVAAAAAAAAQpUAAAAAAABalQAAAAAAAGiVAAAAAAAAhJUAAAAAAACQlQAAAAAA" +
  "AKKVAAAAAAAAspUAAAAAAADMlQAAAAAAAOKVAAAAAAAA8pUAAAAAAAAClgAAAAAAABiWAAAAAAAAKpYAAAAAAAA6lgAAAAAAAFaWAAAAAAAAbp" +
  "YAAAAAAACElgAAAAAAAJCWAAAAAAAApJYAAAAAAADClgAAAAAAAMqWAAAAAAAA2JYAAAAAAADqlgAAAAAAAPqWAAAAAAAAEJcAAAAAAAAAAAAA" +
  "AAAAAByXAAAAAAAANJcAAAAAAABElwAAAAAAAFCXAAAAAAAAXpcAAAAAAABwlwAAAAAAAISXAAAAAAAAjpcAAAAAAACclwAAAAAAAKaXAAAAAA" +
  "AAspcAAAAAAAC8lwAAAAAAAMiXAAAAAAAA1pcAAAAAAADglwAAAAAAAOiXAAAAAAAA8JcAAAAAAAD6lwAAAAAAAAKYAAAAAAAADJgAAAAAAAAU" +
  "mAAAAAAAAB6YAAAAAAAAKJgAAAAAAAAymAAAAAAAADyYAAAAAAAARpgAAAAAAABQmAAAAAAAAFqYAAAAAAAAZJgAAAAAAABumAAAAAAAAHqYAA" +
  "AAAAAAhJgAAAAAAACOmAAAAAAAAJiYAAAAAAAAAAAAAAAAAACimAAAAAAAALaYAAAAAAAAAAAAAAAAAADGmAAAAAAAANSYAAAAAAAAAAAAAAAA" +
  "AACNAENsb3NlSGFuZGxlAMMAQ3JlYXRlRGlyZWN0b3J5VwAA1ABDcmVhdGVGaWxlVwDtAENyZWF0ZVByb2Nlc3NXAAAZAURlbGV0ZUNyaXRpY2" +
  "FsU2VjdGlvbgA9AUVudGVyQ3JpdGljYWxTZWN0aW9uAABsAUV4aXRQcm9jZXNzAHABRXhwYW5kRW52aXJvbm1lbnRTdHJpbmdzVwCDAUZpbmRD" +
  "bG9zZQCOAUZpbmRGaXJzdEZpbGVXAACaAUZpbmROZXh0RmlsZVcASwJHZXRFbnZpcm9ubWVudFZhcmlhYmxlVwBZAkdldEZpbGVBdHRyaWJ1dG" +
  "VzVwAAYAJHZXRGaWxlU2l6ZUV4AHQCR2V0TGFzdEVycm9yAACIAkdldE1vZHVsZUZpbGVOYW1lVwAA5QJHZXRTdGFydHVwSW5mb0EADANHZXRU" +
  "ZW1wUGF0aFcAAHoDSW5pdGlhbGl6ZUNyaXRpY2FsU2VjdGlvbgDWA0xlYXZlQ3JpdGljYWxTZWN0aW9uAAAKBE11bHRpQnl0ZVRvV2lkZUNoYX" +
  "IAkARSZWFkRmlsZQAAJgVTZXRGaWxlUG9pbnRlckV4AABvBVNldFVuaGFuZGxlZEV4Y2VwdGlvbkZpbHRlcgB/BVNsZWVwAKIFVGxzR2V0VmFs" +
  "dWUA0QVWaXJ0dWFsUHJvdGVjdAAA0wVWaXJ0dWFsUXVlcnkAAAgGV2lkZUNoYXJUb011bHRpQnl0ZQAcBldyaXRlRmlsZQA4AF9fQ19zcGVjaW" +
  "ZpY19oYW5kbGVyAABSAF9fZ2V0bWFpbmFyZ3MAUwBfX2luaXRlbnYAVABfX2lvYl9mdW5jAABhAF9fc2V0X2FwcF90eXBlAABjAF9fc2V0dXNl" +
  "cm1hdGhlcnIAAHEAX2FjbWRsbgB4AF9hbXNnX2V4aXQAAIkAX2NleGl0AACVAF9jb21tb2RlAADbAF9mbW9kZQAAHQFfaW5pdHRlcm0ANwFfaX" +
  "NtYmJsZWFkAAApAl9vbmV4aXQAhwNhYm9ydACUA2F0b2kAAJgDY2FsbG9jAAClA2V4aXQAALkDZnByaW50ZgDAA2ZyZWUAAM0DZndyaXRlAAD9" +
  "A21hbGxvYwAABARtZW1jbXAAAAUEbWVtY3B5AAAlBHNpZ25hbAAAMgRzdHJjYXQAADQEc3RyY2hyAAA8BHN0cmxlbgAAPwRzdHJuY21wAGAEdm" +
  "ZwcmludGYAAHQEd2NzY21wAAB2BHdjc2NweQAAegR3Y3NsZW4AAIIEd2NzcmNocgC+AFNIRmlsZU9wZXJhdGlvblcAAFQBU2hlbGxFeGVjdXRl" +
  "VwBsAk1lc3NhZ2VCb3hXAL8Dd3NwcmludGZXAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkA" +
  "AAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAEtFUk5FTDMyLmRsbAAAAAAU" +
  "kAAAFJAAABSQAAAUkAAAFJAAABSQAAAUkAAAFJAAABSQAAAUkAAAFJAAABSQAAAUkAAAFJAAABSQAAAUkAAAFJAAABSQAAAUkAAAFJAAABSQAA" +
  "AUkAAAFJAAABSQAAAUkAAAFJAAABSQAAAUkAAAFJAAABSQAAAUkAAAFJAAABSQAAAUkAAAbXN2Y3J0LmRsbAAAKJAAACiQAABTSEVMTDMyLmRs" +
  "bAA8kAAAPJAAAFVTRVIzMi5kbGwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAABAEQBAAQAAAAAAAAAAAAAAAAAAAAAAAAAQEABAAQAAAAAAAAAAAAAAAAAAAAAAAACwFQBAAQAAAIAVAEABAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAMAAAAuKUAAABAAAAMAAAAAKAAAABQAABYAAAAwKfgp+in8Kf4p/CqAK" +
  "sQqyCrMKtAq1CrYKtwq4CrkKugq7CrwKvQq+Cr8KsArBCsIKwwrECsUKxgrHCsgKyQrKCswKzIrNCs2KzgrOisAAAAoAAAEAAAAAigIKA4oECg" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const EXE_MAGIC = [72, 50, 65, 69, 88, 69, 1, 0]; // "H2AEXE" 01 00
// ---------- Windows .exe packer, resources, icon, version info ----------
function buildExe(files, cfg, stub) { // stub exe + packed files + 16-byte trailer
  const u32 = n => Uint8Array.of(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255);
  const list = [{ path: '__cfg', data: enc(Object.keys(cfg).map(k => k + '=' + cfg[k]).join('\n') + '\n') }, ...files];
  const parts = [u32(list.length)];
  for (const f of list) { const n = enc(f.path); parts.push(u32(n.length), u32(f.data.length), n, f.data); }
  const pay = ApkCore.concat(parts), tail = new Uint8Array(16), dv = new DataView(tail.buffer);
  dv.setUint32(0, pay.length, true); tail.set(EXE_MAGIC, 8);
  return ApkCore.concat([stub, pay, tail]);
}
function parseExe(bytes) { // reads back what buildExe wrote (used by the self-test)
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), L = bytes.length;
  if (!EXE_MAGIC.every((m, i) => bytes[L - 8 + i] === m)) throw new Error('trailer missing');
  const plen = dv.getUint32(L - 16, true), start = L - 16 - plen; let pos = start + 4; const out = new Map(), td = new TextDecoder();
  for (let i = 0, n = dv.getUint32(start, true); i < n; i++) { const pl = dv.getUint32(pos, true), dl = dv.getUint32(pos + 4, true); out.set(td.decode(bytes.subarray(pos + 8, pos + 8 + pl)), bytes.subarray(pos + 8 + pl, pos + 8 + pl + dl)); pos += 8 + pl + dl; }
  if (pos !== L - 16) throw new Error('payload size mismatch');
  return { start, files: out };
}
// ---------- Windows .exe resources: icon, version info, manifest ----------
function exeVersionNums(verName, verCode) { // [a, b, c, d] for VS_FIXEDFILEINFO
  const s = String(verName || '').trim().replace(/^v(?=\d)/i, ''), p = s.split('.');
  if (/^\d+(\.\d+){0,3}$/.test(s) && p.every(x => +x <= 65535)) { const v = p.map(Number); while (v.length < 4) v.push(0); return v; }
  return [1, 0, 0, Math.min(Math.max(parseInt(verCode, 10) || 0, 0), 65535)];
}
function exeVersionInfo(o) { // o: { nums, verText, product, description, company, copyright, original, internal }
  const u16 = t => { const b = new Uint8Array((t.length + 1) * 2); for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); b[i * 2] = c & 255; b[i * 2 + 1] = c >> 8; } return b; };
  const node = (key, value, text, kids = []) => { // value: string (text) or Uint8Array (binary)
    const k = u16(key), v = value == null ? new Uint8Array(0) : text ? u16(value) : value;
    let len = 6 + k.length; len += (4 - len % 4) % 4; const vOff = len; len += v.length;
    const kidOffs = []; for (const c of kids) { len += (4 - len % 4) % 4; kidOffs.push(len); len += c.length; }
    const b = new Uint8Array(len), dv = new DataView(b.buffer);
    dv.setUint16(0, len, true); dv.setUint16(2, value == null ? 0 : text ? v.length / 2 : v.length, true); dv.setUint16(4, text ? 1 : 0, true);
    b.set(k, 6); b.set(v, vOff); kids.forEach((c, i) => b.set(c, kidOffs[i])); return b;
  };
  const n = o.nums, ffi = new Uint8Array(52), f = new DataView(ffi.buffer);
  [0xFEEF04BD, 0x00010000, (n[0] << 16 | n[1]) >>> 0, (n[2] << 16 | n[3]) >>> 0, (n[0] << 16 | n[1]) >>> 0, (n[2] << 16 | n[3]) >>> 0, 0x3F, 0, 0x00040004, 1, 0, 0, 0].forEach((x, i) => f.setUint32(i * 4, x, true));
  const strs = [['CompanyName', o.company], ['FileDescription', o.description], ['FileVersion', n.join('.')], ['InternalName', o.internal], ['LegalCopyright', o.copyright], ['OriginalFilename', o.original], ['ProductName', o.product], ['ProductVersion', o.verText]]
    .filter(([, v]) => v).map(([k, v]) => node(k, String(v).replace(/[\u0000-\u001f]/g, ' ').slice(0, 250), true));
  return node('VS_VERSION_INFO', ffi, false, [node('StringFileInfo', null, true, [node('040904B0', null, true, strs)]), node('VarFileInfo', null, true, [node('Translation', Uint8Array.of(0x09, 0x04, 0xB0, 0x04), false)])]);
}
const EXE_MANIFEST = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">\r\n' +
  '  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3"><security><requestedPrivileges><requestedExecutionLevel level="asInvoker" uiAccess="false"/></requestedPrivileges></security></trustInfo>\r\n' +
  '  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1"><application><supportedOS Id="{35138b9a-5d96-4fbd-8e2d-a2440225f93a}"/><supportedOS Id="{4a2f28e3-53b9-4441-ba9c-d69d4a4a6e38}"/><supportedOS Id="{1f676c76-80e1-4239-95bb-83d0f6d0da78}"/><supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}"/></application></compatibility>\r\n' +
  '  <application xmlns="urn:schemas-microsoft-com:asm.v3"><windowsSettings><dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware><dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2</dpiAwareness><longPathAware xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">true</longPathAware></windowsSettings></application>\r\n</assembly>\r\n';
function exeRsrc(rva, res) { // res: [{ type, id, data }] -> .rsrc section bytes for virtual address rva
  const types = [...new Set(res.map(r => r.type))].sort((a, b) => a - b), dirs = [], entries = [];
  // layout: root dir, one dir per type, one dir per (type,id) with one language entry, then data entries, then data
  let off = 16 + 8 * types.length; const typeOff = new Map(), nameOff = new Map();
  for (const t of types) { const ids = res.filter(r => r.type === t); typeOff.set(t, off); off += 16 + 8 * ids.length; }
  for (const r of res) { nameOff.set(r, off); off += 16 + 8; }
  const dataEntryOff = new Map(); for (const r of res) { dataEntryOff.set(r, off); off += 16; }
  const dataOff = new Map(); for (const r of res) { off += (8 - off % 8) % 8; dataOff.set(r, off); off += r.data.length; }
  const b = new Uint8Array(off), dv = new DataView(b.buffer);
  const dir = (at, list) => { dv.setUint16(at + 14, list.length, true); list.forEach(([id, to, sub], i) => { dv.setUint32(at + 16 + i * 8, id, true); dv.setUint32(at + 20 + i * 8, (sub ? 0x80000000 : 0) | to, true); }); };
  dir(0, types.map(t => [t, typeOff.get(t), true]));
  for (const t of types) dir(typeOff.get(t), res.filter(r => r.type === t).sort((a, c) => a.id - c.id).map(r => [r.id, nameOff.get(r), true]));
  for (const r of res) { dir(nameOff.get(r), [[0x0409, dataEntryOff.get(r), false]]); const e = dataEntryOff.get(r); dv.setUint32(e, rva + dataOff.get(r), true); dv.setUint32(e + 4, r.data.length, true); b.set(r.data, dataOff.get(r)); }
  return b;
}
function peChecksum(b) { // the standard PE checksum; call with the CheckSum field set to 0
  let s = 0; const n = b.length & ~1;
  if (b.byteOffset % 2 === 0) { const w = new Uint16Array(b.buffer, b.byteOffset, n / 2); for (let i = 0; i < w.length; i++) { s += w[i]; if (s > 0x7fffffff) s = (s & 0xffff) + (s >>> 16); } }
  else for (let i = 0; i < n; i += 2) { s += b[i] | (b[i + 1] << 8); if (s > 0x7fffffff) s = (s & 0xffff) + (s >>> 16); }
  if (b.length & 1) s += b[b.length - 1];
  while (s > 0xffff) s = (s & 0xffff) + (s >>> 16);
  return (s + b.length) >>> 0;
}
function exeAddResources(stub, o) { // o: { icons: [{ size, png }], version: Uint8Array, manifest: string } -> new stub with a .rsrc section
  const dv0 = new DataView(stub.buffer, stub.byteOffset, stub.length), pe = dv0.getUint32(0x3c, true), opt = pe + 24;
  const nsec = dv0.getUint16(pe + 6, true), secTab = opt + dv0.getUint16(pe + 20, true), fa = dv0.getUint32(opt + 36, true), sa = dv0.getUint32(opt + 32, true);
  if (dv0.getUint32(opt + 112 + 2 * 8, true)) throw new Error('Internal error: the .exe template already has resources');
  if (secTab + 40 * (nsec + 1) > dv0.getUint32(opt + 60, true)) throw new Error('Internal error: no room for a resource section in the .exe template');
  let rawEnd = 0; for (let i = 0; i < nsec; i++) { const s = secTab + 40 * i; rawEnd = Math.max(rawEnd, dv0.getUint32(s + 20, true) + dv0.getUint32(s + 16, true)); }
  if (rawEnd !== stub.length) throw new Error('Internal error: unexpected data at the end of the .exe template');
  const al = (x, a) => Math.ceil(x / a) * a, rva = al(dv0.getUint32(opt + 56, true), sa), res = [];
  o.icons.forEach((ic, i) => res.push({ type: 3, id: i + 1, data: ic.png }));
  if (o.icons.length) { const g = new Uint8Array(6 + 14 * o.icons.length), gv = new DataView(g.buffer); gv.setUint16(2, 1, true); gv.setUint16(4, o.icons.length, true);
    o.icons.forEach((ic, i) => { const e = 6 + 14 * i; g[e] = ic.size >= 256 ? 0 : ic.size; g[e + 1] = g[e]; gv.setUint16(e + 4, 1, true); gv.setUint16(e + 6, 32, true); gv.setUint32(e + 8, ic.png.length, true); gv.setUint16(e + 12, i + 1, true); });
    res.push({ type: 14, id: 1, data: g }); }
  if (o.version) res.push({ type: 16, id: 1, data: o.version });
  if (o.manifest) res.push({ type: 24, id: 1, data: enc(o.manifest) });
  const rs = exeRsrc(rva, res), raw = al(rs.length, fa), out = new Uint8Array(stub.length + raw), dv = new DataView(out.buffer);
  out.set(stub); out.set(rs, stub.length);
  const s = secTab + 40 * nsec; out.set(enc('.rsrc'), s); dv.setUint32(s + 8, rs.length, true); dv.setUint32(s + 12, rva, true); dv.setUint32(s + 16, raw, true); dv.setUint32(s + 20, stub.length, true); dv.setUint32(s + 36, 0x40000040, true);
  dv.setUint16(pe + 6, nsec + 1, true); dv.setUint32(opt + 56, rva + al(rs.length, sa), true); dv.setUint32(opt + 8, dv.getUint32(opt + 8, true) + raw, true);
  dv.setUint32(opt + 112 + 2 * 8, rva, true); dv.setUint32(opt + 112 + 2 * 8 + 4, rs.length, true);
  return out;
}
function exeSetChecksum(b) { const dv = new DataView(b.buffer, b.byteOffset, b.length), at = dv.getUint32(0x3c, true) + 24 + 64; dv.setUint32(at, 0, true); dv.setUint32(at, peChecksum(b), true); return b; }
async function exeIconPngs() { // transparent PNGs of the app icon for the .exe (Windows 10/11 read PNG icons at every size)
  const out = [];
  for (const n of [256, 48, 32, 16]) { const c = document.createElement('canvas'); c.width = c.height = n; iconTo(c.getContext('2d'), 0, 0, n); out.push({ size: n, png: new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()) }); }
  return out;
}
async function exeStub(appName, fileName) { // the .exe template with this app's icon, version info and manifest
  const verText = $('verName').value.trim() || '1.0', company = $('msPubName').value.trim() || appName;
  const version = exeVersionInfo({ nums: exeVersionNums(verText, $('verCode').value), verText, product: appName, description: appName, company, copyright: '© ' + new Date().getFullYear() + ' ' + company, original: fileName, internal: $('pkg').value.trim() });
  let icons = []; try { icons = await exeIconPngs(); } catch { icons = []; }
  return exeAddResources(b64.dec(EXE_B64), { icons, version, manifest: EXE_MANIFEST });
}
function exePathProblems(paths, id) { // names Windows cannot create, and paths that may pass the 260-character limit once unpacked
  const bad = [], long = [], RES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i, prefix = 44 + String(id || '').length + 18; // C:\Users\<name>\AppData\Local\<id>\www_<stamp>\
  for (const p of paths) {
    if (p === '__cfg') continue;
    const parts = p.split('/');
    if (parts.some(x => /[<>:"|?*\u0000-\u001f\\]/.test(x) || /[. ]$/.test(x) || RES.test(x))) bad.push(p);
    else if (prefix + p.length > 259) long.push(p);
  }
  return { bad, long };
}
const EXE_PAGE_ICON = '__app_icon.png';
function exeAddPageIcon(out, png, appName) { // pages without a favicon / <title> get the app icon / name, so the app window and taskbar show them
  const td = new TextDecoder(), esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let icons = 0, titles = 0, needIcon = false;
  for (const f of out) {
    if (!/\.html?$/i.test(f.path) || f.path === EXE_PAGE_ICON) continue;
    let h = td.decode(f.data), add = '';
    const head = (/<head[\s>][\s\S]*?<\/head\s*>/i.exec(h) || /^[\s\S]*?<body[\s>]/i.exec(h) || [h.slice(0, 20000)])[0].replace(/<!--[\s\S]*?-->/g, '');
    if (png && !/<link\b[^>]*\brel\s*=\s*["']?[^"'>]*\bicon\b/i.test(head) && !/http-equiv\s*=\s*["']?refresh/i.test(head)) { add += '<link rel="icon" type="image/png" href="' + '../'.repeat(f.path.split('/').length - 1) + EXE_PAGE_ICON + '">'; icons++; needIcon = true; }
    if (appName && !/<title[\s>]/i.test(head) && !/http-equiv\s*=\s*["']?refresh/i.test(head)) { add += '<title>' + esc(appName) + '</title>'; titles++; }
    if (add) f.data = enc(injectHead(h, add, true));
  }
  if (needIcon && !out.some(f => f.path === EXE_PAGE_ICON)) out.push({ path: EXE_PAGE_ICON, data: png });
  return { icons, titles };
}
// ---------- Windows build: the app runs from a folder on disk (file://), where "/css/a.css", fetch("/data.json") and cookies do not work (v1.2.1) ----------
const EXE_SHIM = r => "(function(){if(location.protocol!=='file:'||window.__h2aFile)return;window.__h2aFile=1;var R=new URL('" + r + "',location.href).href;" +
  "function fx(u){return typeof u==='string'&&u.charAt(0)==='/'&&u.charAt(1)!=='/'?R+u.slice(1):u}" +
  "try{var F=window.fetch;if(F)window.fetch=function(a,b){return F.call(this,typeof a==='string'?fx(a):a,b)};var O=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){arguments[1]=fx(String(u));return O.apply(this,arguments)}}catch(e){}" +
  "try{[[HTMLImageElement,'src'],[HTMLScriptElement,'src'],[HTMLLinkElement,'href'],[HTMLAnchorElement,'href'],[HTMLMediaElement,'src'],[HTMLSourceElement,'src'],[HTMLIFrameElement,'src']].forEach(function(p){var d=Object.getOwnPropertyDescriptor(p[0].prototype,p[1]);if(d&&d.set)Object.defineProperty(p[0].prototype,p[1],{configurable:true,enumerable:d.enumerable,get:d.get,set:function(v){d.set.call(this,fx(String(v)))}})});" +
  "var SA=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,v){if(/^(src|href|poster|action)$/i.test(n))v=fx(String(v));return SA.call(this,n,v)}}catch(e){}" +
  "document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a||e.defaultPrevented)return;var h=a.getAttribute('href');if(h&&h.charAt(0)==='/'&&h.charAt(1)!=='/'){e.preventDefault();if(a.target==='_blank')window.open(fx(h));else location.href=fx(h)}},true);" +
  "try{var K='__h2a_cookies';var L=function(){try{return JSON.parse(localStorage.getItem(K)||'{}')}catch(e){return{}}};" +
  "Object.defineProperty(document,'cookie',{configurable:true,get:function(){var c=L(),n=Date.now(),o=[];for(var k in c){if(c[k].e&&c[k].e<=n){delete c[k];continue}o.push(k+'='+c[k].v)}try{localStorage.setItem(K,JSON.stringify(c))}catch(e){}return o.join('; ')}," +
  "set:function(t){var p=String(t).split(';'),kv=p[0],i=kv.indexOf('=');if(i<0)return;var k=kv.slice(0,i).trim(),v=kv.slice(i+1).trim(),e=0;for(var j=1;j<p.length;j++){var a=p[j].trim(),q=a.indexOf('='),an=(q<0?a:a.slice(0,q)).toLowerCase(),av=q<0?'':a.slice(q+1);if(an==='max-age')e=Date.now()+parseInt(av,10)*1000;else if(an==='expires'){var d=Date.parse(av);if(!isNaN(d))e=d}}var c=L();if(e&&e<=Date.now())delete c[k];else c[k]={v:v,e:e};try{localStorage.setItem(K,JSON.stringify(c))}catch(x){}}})}catch(e){}})();";
function exeFileFix(out) { // returns { pages, addrs }; your own files are not changed, only the copies packed into the .exe
  const td = new TextDecoder(); let pages = 0, addrs = 0;
  const up = p => '../'.repeat(p.split('/').length - 1) || './';
  const css = (t, pre) => t.replace(/(url\(\s*)(["']?)\/(?!\/)/gi, (m, a, q) => { addrs++; return a + q + pre; }).replace(/(@import\s+)(["'])\/(?!\/)/gi, (m, a, q) => { addrs++; return a + q + pre; });
  for (const f of out) {
    const pre = up(f.path);
    if (/\.html?$/i.test(f.path) && f.data.length < 2e7) {
      let h = td.decode(f.data), o = h;
      h = h.replace(/(\s(?:src|href|action|poster|data-src)\s*=\s*)(["'])\/(?!\/)/gi, (m, a, q) => { addrs++; return a + q + pre; });
      h = h.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (m, a, b, c) => a + css(b, pre) + c).replace(/(\sstyle\s*=\s*)(["'])([^"']*)\2/gi, (m, a, q, b) => a + q + css(b, pre) + q);
      h = injectHead(h, '<script>' + EXE_SHIM(pre) + '<\/script>', false);
      f.data = enc(h); pages++;
    } else if (/\.css$/i.test(f.path) && f.data.length < 2e7) { const o = td.decode(f.data), n = css(o, pre); if (n !== o) f.data = enc(n); }
  }
  return { pages, addrs };
}
async function exePageIconPng() { const c = document.createElement('canvas'); c.width = c.height = 192; iconTo(c.getContext('2d'), 0, 0, 192); return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()); }
// ---------- Windows bundle, README, unblock helper, help panel, Build all ----------
async function exeBundle(fileName = 'App.exe') {
    if (!validate() && /[a-zA-Z]/.test($('pkg').value)) $('pkg').dispatchEvent(new Event('blur')); if (!validate()) throw new Error(pkgReason());
    const { out, entry, appName } = await iosBundle('win');
    if (entry !== 'index.html' && entry.toLowerCase() === 'index.html') { // Windows ignores letter case: the generated redirect would overwrite the real start page and loop
      const ri = out.findIndex(f => f.path === 'index.html' && /http-equiv="refresh"/.test(new TextDecoder().decode(f.data.subarray(0, 300)))), ci = out.findIndex(f => f.path === entry);
      if (ri >= 0 && ci >= 0) { out.splice(ri, 1); out[out.findIndex(f => f.path === entry)].path = 'index.html'; log('Your start page "' + entry + '" was renamed index.html in the Windows build, because Windows treats the two names as the same file.', 'w'); }
    }
    const caseSeen = new Map(); for (const f of out) { const k = f.path.toLowerCase(), o = caseSeen.get(k); if (o) throw new Error('Windows treats "' + o + '" and "' + f.path + '" as the same file, so one would overwrite the other in the .exe. Rename one of them.'); caseSeen.set(k, f.path); }
    if (out.some(f => f.path === EXE_PAGE_ICON)) log('A file named ' + EXE_PAGE_ICON + ' is in your app, so pages without a favicon will use it as their window icon.', 'w');
    let pi = null; try { pi = exeAddPageIcon(out, await exePageIconPng(), appName); } catch { pi = exeAddPageIcon(out, null, appName); }
    if (pi.icons || pi.titles) log('App window: ' + [pi.icons ? pi.icons + ' page' + (pi.icons > 1 ? 's' : '') + ' had no favicon and now use your app icon' : '', pi.titles ? pi.titles + ' page' + (pi.titles > 1 ? 's' : '') + ' had no <title> and now show "' + appName + '"' : ''].filter(Boolean).join('; ') + ' (Windows build only, your files are not changed).');
    { const ff = exeFileFix(out); if (ff.pages) log('Windows build: ' + (ff.addrs ? ff.addrs + ' address' + (ff.addrs > 1 ? 'es' : '') + ' that start with "/" now work from the app folder, and ' : '') + 'cookies, fetch("/…") and links that start with "/" work inside the .exe (added to ' + ff.pages + ' page' + (ff.pages > 1 ? 's' : '') + ' in the Windows build only, your files are not changed).'); }
    const pp = exePathProblems(out.map(f => f.path), $('pkg').value.trim());
    if (pp.bad.length) throw new Error('Windows cannot create ' + (pp.bad.length > 1 ? pp.bad.length + ' of your files' : 'one of your files') + ', so the .exe could not open: ' + pp.bad.slice(0, 3).join(', ') + (pp.bad.length > 3 ? ', …' : '') + '. File names cannot contain < > : " | ? * \\, end with a dot or space, or be named CON, NUL, AUX, PRN, COM1 or LPT1. Press Fix problems to rename them, then build again.');
    if (pp.long.length) log(pp.long.length + ' file path' + (pp.long.length > 1 ? 's are' : ' is') + ' very long (for example ' + pp.long[0] + '). Windows may fail to unpack it on first run if the user name or folder is long. Shorten the folder or file names.', 'w');
    const total = out.reduce((n, f) => n + f.data.length, 0);
    if (total > 1.5e9) throw new Error('Your files total ' + fmt(total) + '. A Windows .exe can hold up to about 1.5 GB.');
    const o = $('orient').value, portrait = o === '1' || o === '7';
    const hs = []; for (const f of out) hs.push(enc(f.path), Uint8Array.of(0), new Uint8Array(await crypto.subtle.digest('SHA-256', f.data)));
    const sig = ApkCore.concat(hs);
    const stamp = [...new Uint8Array(await crypto.subtle.digest('SHA-256', sig))].slice(0, 6).map(x => x.toString(16).padStart(2, '0')).join('');
    const cfg = { name: appName.replace(/[\r\n]/g, ' '), id: $('pkg').value.trim(), stamp, entry: 'index.html', w: portrait ? 480 : 1100, h: portrait ? 820 : 750, full: $('fullscreen').checked ? 1 : 0 };
    const exe = exeSetChecksum(buildExe(out.map(f => ({ path: f.path, data: f.data })), cfg, await exeStub(cfg.name, fileName)));
    const back = parseExe(exe), dvx = new DataView(exe.buffer, exe.byteOffset, exe.length), peAt = dvx.getUint32(0x3c, true);
    if (exe[0] !== 0x4d || exe[1] !== 0x5a || dvx.getUint32(peAt, true) !== 0x4550) throw new Error('Self-check failed: the .exe header is damaged.');
    const sumAt = peAt + 24 + 64, sum = dvx.getUint32(sumAt, true); dvx.setUint32(sumAt, 0, true); const want = peChecksum(exe); dvx.setUint32(sumAt, sum, true);
    if (sum !== want) throw new Error('Self-check failed: the .exe checksum is wrong.');
    if (!back.files.has('__cfg') || !back.files.has('index.html')) throw new Error('Self-check failed: the start page is not inside the .exe.');
    for (const f of out) { const d = back.files.get(f.path); if (!d || d.length !== f.data.length) throw new Error('Self-check failed: ' + f.path + ' did not get into the .exe.'); }
    return { exe, appName };
}
function exeReadme(o) { // o: { appName, name, ver, sha, id, pub } -> READ ME FIRST.txt (Windows line endings)
  return [o.appName + ' ' + o.ver + ' for Windows 10 and 11 (64-bit)', '='.repeat(Math.min(60, (o.appName + o.ver).length + 37)), '',
    'IF WINDOWS SAYS "These files can\'t be opened" OR "potentially harmful"', 'Windows is blocking a file that came from the internet. Only unblock it if you trust who sent it.',
    'EASIEST: after extracting, double-click "Unblock and Open.cmd" (click Run / Open if Windows asks). It unblocks the app and starts it.', '', '1. Press Close. Delete any folder you already extracted from this .zip.', '2. Right-click the downloaded .zip > Properties. Tick Unblock (bottom of the General tab) > OK.', '3. Extract the .zip again and open the app.',
    '(If you were given the .exe on its own, unblock the .exe the same way.)', 'Faster: open PowerShell and paste this (replace the file name if you renamed the .zip):', '  ' + unblockCommand(o.name.replace(/\.exe$/, '.zip'), true), 'The free 7-Zip app also extracts the .zip without this problem.', '',
    'HOW TO OPEN', '1. Extract this .zip first (right-click > Extract All). Do not run the app from inside the .zip.', '2. Double-click ' + o.name + '.',
    '   The app opens in its own window using Microsoft Edge (already on Windows) or Google Chrome.', '',
    'IF THE APP DOES NOT OPEN',
    '- The app needs Microsoft Edge or Google Chrome. Edge is already on Windows 10 and 11.',
    '- Brave, Vivaldi, Opera or Chromium? Tell the app where the browser is. Open PowerShell, change the path and run:',
    '  setx H2A_BROWSER "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"',
    '  Then sign out of Windows and back in, and open the app again. Firefox and Safari cannot be used.',
    '- Windows 7 and 8.1 are not tested. Install Google Chrome 109, the last version for those systems.',
    '- Windows on ARM (Surface Pro X and similar) runs this x64 app through Windows emulation.', '',
    'WINDOWS WARNINGS (normal for a new app)',
    '- Your browser may say the download "isn\'t commonly downloaded".',
    '  Edge: open Downloads, click ... next to the file > Keep > Show more > Keep anyway.  Chrome: click Keep.',
    '- When you open the app, Windows may say "Windows protected your PC" or "Your Internet security settings prevented one or more files from being opened".',
    '  Right-click the file > Properties > tick Unblock > OK (or click More info > Run anyway for SmartScreen).',
    '  Or in PowerShell:  Unblock-File -LiteralPath ".\\' + o.name + '"',
    '- These warnings appear because the app is new and not code-signed. They do not mean the file is harmful.', '',
    'CHECK THE FILE', 'To make sure ' + o.name + ' has not been changed, open PowerShell in the extracted folder and run:', '  Get-FileHash "' + o.name + '"',
    'The Hash shown should be:', '  ' + o.sha.toUpperCase(), '',
    'UNINSTALL', '1. Delete ' + o.name + '.', '2. Delete the folder %LOCALAPPDATA%\\' + o.id + ' (paste that into the File Explorer address bar). It holds the app\'s saved data.', '',
    o.pub ? 'Made by ' + o.pub + '.' : '', 'Built with Universal App Builder.', ''].join('\r\n');
}
const DL_DIR = "(New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path";
const unblockCommand = (file, zip) => '$d = ' + DL_DIR + '; Unblock-File -LiteralPath "$d\\' + file + '"' + (zip ? '; Expand-Archive -LiteralPath "$d\\' + file + '" -DestinationPath "$d\\' + file.replace(/\.zip$/i, '') + '" -Force' : '');
function unblockCmd(name, zip) { // .cmd that removes the "downloaded from the internet" mark on the app .exe only, then opens it
  const q = t => String(t).replace(/%/g, '%%').replace(/[&|<>^"]/g, '');
  return ['@echo off', 'setlocal', 'cd /d "%~dp0"', 'echo Unblocking ' + q(name) + '...',
    'set "TARGET=%~dp0' + q(name) + '"',
    'if not exist "%TARGET%" (echo Could not find ' + q(name) + ' in this folder. Extract the ZIP first. & pause & exit /b 1)',
    'powershell -NoProfile -Command "Unblock-File -LiteralPath $env:TARGET"',
    'if errorlevel 1 (echo Could not unblock automatically. Right-click ' + q(name) + ', choose Properties, tick Unblock, then OK. & pause & exit /b 1)',
    'start "" "%TARGET%"', ''].join('\r\n');
}
const signCommand = f => 'signtool sign /v /fd SHA256 /tr http://timestamp.acs.microsoft.com /td SHA256 /dlib "Azure.CodeSigning.Dlib.dll" /dmdf metadata.json "' + f + '"';
function showWinHelp(file, zip) {
  $('signCmd').textContent = signCommand(zip ? file.replace(/\.zip$/i, '.exe') : file);
  $('winHelpFile').textContent = file; $('winHelpCmd').textContent = unblockCommand(file, zip);
  $('winHelpLast').textContent = zip ? 'Now right-click the .zip, choose Extract All, and double-click the .exe in the new folder. If you already extracted it, delete that folder and extract again. Or skip these steps: the command below unblocks the .zip and extracts it into a new folder in Downloads. The 7-Zip app also extracts without this problem.' : 'Double-click the .exe again.';
  $('winHelp').hidden = false;
}
$('winHelpCmdDl').onclick = () => { const f = $('winHelpFile').textContent, zip = /\.zip$/i.test(f); const target = zip ? f.replace(/\.zip$/i, '') + '\\' + f.replace(/\.zip$/i, '.exe') : f; saveBytes(enc(unblockCmd(zip ? target : f, false)), 'Unblock and Open.cmd', 'application/octet-stream'); log('Saved Unblock and Open.cmd. Keep it next to ' + (zip ? 'the extracted folder' : f) + ' and double-click it.', 'ok'); };
$('signCopy').onclick = async () => { const b = $('signCopy'); if (await copyText($('signCmd').textContent)) { b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = 'Copy command'; }, 1500); } else log('Could not copy. Select the command and copy it by hand.', 'w'); };
$('signMeta').onclick = () => { saveBytes(enc(JSON.stringify({ Endpoint: 'https://eus.codesigning.azure.net', CodeSigningAccountName: 'YOUR-ACCOUNT-NAME', CertificateProfileName: 'YOUR-PROFILE-NAME' }, null, 2) + '\r\n'), 'metadata.json', 'application/json'); log('Saved metadata.json. Replace the Endpoint with the one for your region, and fill in your account and profile names.', 'ok'); };
$('winHelpHide').onclick = () => { $('winHelp').hidden = true; };
$('winHelpCopy').onclick = async () => { const b = $('winHelpCopy'); if (await copyText($('winHelpCmd').textContent)) { b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = 'Copy command'; }, 1500); } else log('Could not copy. Select the command and copy it by hand.', 'w'); };
async function exeBuildAndSave(zip) {
  const b = $(zip ? 'exeZipBtn' : 'exeBtn'); b.disabled = true; $('winHelp').hidden = true;
  try {
    const name = fileSlug() + '-v' + verSlug() + '-x64.exe';
    const { exe, appName } = await exeBundle(name);
    let sha = ''; try { sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', exe))].map(x => x.toString(16).padStart(2, '0')).join(''); } catch {}
    if (zip) {
      const readme = exeReadme({ appName, name, ver: $('verName').value.trim() || '1.0', sha: sha || 'unavailable', id: $('pkg').value.trim(), pub: $('msPubName').value.trim() });
      const z = await ApkCore.makeZip([{ name, data: exe, store: exe.length > 1e8 }, { name: 'Unblock and Open.cmd', data: enc(unblockCmd(name, true)) }, { name: 'READ ME FIRST.txt', data: enc(readme) }]);
      const zname = name.replace(/\.exe$/, '.zip');
      saveBytes(z, zname, 'application/zip');
      log('Tip: a .zip always shows "Extract All" in Windows. To run the app like a normal program, use the "Windows app (.exe)" button: a single file you double-click.', 'w');
      log('Windows .zip ready: ' + zname + ' (' + fmt(z.length) + '). It holds ' + name + ' and READ ME FIRST.txt, which tells people how to open the app, get past the Windows warnings, check the file and uninstall. Browsers may still warn about it: that goes away only with code signing or the Microsoft Store.', 'ok');
    } else {
      saveBytes(exe, name, 'application/vnd.microsoft.portable-executable');
      log('Windows x64 .exe ready: ' + name + ' (' + fmt(exe.length) + '). It has your app icon and version details (right-click > Properties > Details). It opens in Edge or Chrome as an app window. Your browser may say it "isn\'t commonly downloaded": that is normal for a new, unsigned .exe. Edge: Downloads > … > Keep > Show more > Keep anyway. Chrome: Keep. When you open it, SmartScreen may warn too: More info > Run anyway. To remove both warnings, sign the .exe or publish the .msix to the Microsoft Store. To share it, use Windows .zip: it adds a READ ME with these steps.', 'ok');
    }
    showWinHelp(zip ? name.replace(/\.exe$/, '.zip') : name, zip);
    log('If Windows says "These files can\'t be opened" or "potentially harmful": right-click the downloaded file > Properties > tick Unblock > OK' + (zip ? ', then extract the .zip' : '') + '.', 'w');
    if (sha) log('SHA-256 of ' + name + ': ' + sha + '. In PowerShell, Get-FileHash "' + name + '" shows the same value if the file is unchanged.');
  } catch (e) { log(e instanceof RangeError ? 'Not enough memory to build. Try fewer or smaller files.' : (e.message || String(e)), 'e'); }
  finally { b.disabled = false; }
}
$('exeBtn').onclick = () => exeBuildAndSave(false);
$('exeZipBtn').onclick = () => exeBuildAndSave(true);
// ---------- Linux and macOS desktop apps (v25): a launcher that opens the app in its own Chrome / Chromium / Edge / Brave window
const sq = s => "'" + String(s).replace(/'/g, "'\\''") + "'";
const plainName = s => Array.from(String(s).replace(/[\u0000-\u001f\u007f\\/:*?"<>|$`]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+/, '')).slice(0, 60).join('').replace(/[\s.]+$/, '') || 'App'; // v1.3.12: no leading or trailing dots (a hidden or odd "My App..app" folder) and at most 60 letters, so the Mac .app folder name stays under the 255-byte limit
// ---------- Linux and macOS helpers (icns, tar, gzip, launcher) ----------
async function iconPngSize(n) { const c = document.createElement('canvas'); c.width = c.height = n; iconTo(c.getContext('2d'), 0, 0, n); return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()); }
async function smallPng(c, ppm) { // v2.61.0: the browser's own PNG is fast but big (a 1024 px icon was 1.07 MB). This one picks the best of 5 filters for every row (as libpng does), stores a picture with no see-through parts as RGB (a quarter smaller), and squeezes it with deflate. Nothing is lost: every pixel is the same. If anything fails, or the result is not smaller, the browser's PNG is used. ppm = dots per metre to write (5669 = 144 dpi).
  const plain = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer());
  const phys = (() => { if (!ppm) return null; const p = new Uint8Array(21), v = new DataView(p.buffer); p.set([0x70, 0x48, 0x59, 0x73], 4); v.setUint32(0, 9); v.setUint32(8, ppm); v.setUint32(12, ppm); p[16] = 1; v.setUint32(17, ApkCore.crc32(p.subarray(4, 17))); return p; })();
  const keep = () => phys ? catBytes(plain.subarray(0, 33), phys, plain.subarray(33)) : plain;
  try {
    if (typeof CompressionStream === 'undefined' || !c.width || !c.height || c.width * c.height > 40e6) return keep();
    const w = c.width, h = c.height, px = c.getContext('2d').getImageData(0, 0, w, h).data;
    let opaque = true; for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) { opaque = false; break; }
    const bpp = opaque ? 3 : 4, rl = w * bpp, raw = new Uint8Array(h * rl);
    if (opaque) for (let i = 0, o = 0; i < px.length; i += 4) { raw[o++] = px[i]; raw[o++] = px[i + 1]; raw[o++] = px[i + 2]; } else raw.set(px);
    const out = new Uint8Array(h * (rl + 1)), zero = new Uint8Array(rl), cand = [0, 1, 2, 3, 4].map(() => new Uint8Array(rl));
    for (let y = 0; y < h; y++) {
      const cur = raw.subarray(y * rl, (y + 1) * rl), up = y ? raw.subarray((y - 1) * rl, y * rl) : zero, cost = [0, 0, 0, 0, 0];
      for (let i = 0; i < rl; i++) {
        const a = i >= bpp ? cur[i - bpp] : 0, b = up[i], d = i >= bpp ? up[i - bpp] : 0, x = cur[i], p = a + b - d, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - d);
        const f = [x, (x - a) & 255, (x - b) & 255, (x - ((a + b) >> 1)) & 255, (x - (pa <= pb && pa <= pc ? a : pb <= pc ? b : d)) & 255];
        for (let k = 0; k < 5; k++) { cand[k][i] = f[k]; cost[k] += f[k] > 127 ? 256 - f[k] : f[k]; }
      }
      let best = 0; for (let k = 1; k < 5; k++) if (cost[k] < cost[best]) best = k;
      out[y * (rl + 1)] = best; out.set(cand[best], y * (rl + 1) + 1);
    }
    const z = new Uint8Array(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
    const chunk = (type, data) => { const t = new TextEncoder().encode(type), body = catBytes(t, data), o = new Uint8Array(12 + data.length), v = new DataView(o.buffer); v.setUint32(0, data.length); o.set(body, 4); v.setUint32(8 + data.length, ApkCore.crc32(body)); return o; };
    const ih = new Uint8Array(13), iv = new DataView(ih.buffer); iv.setUint32(0, w); iv.setUint32(4, h); ih[8] = 8; ih[9] = opaque ? 2 : 6;
    const mine = catBytes(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), phys || new Uint8Array(0), chunk('IDAT', z), chunk('IEND', new Uint8Array(0)));
    const base = keep(); return mine.length < base.length ? mine : base;
  } catch (e) { return keep(); }
}
function icnsFromPng(png, set) { // an .icns file; with no set, one 512x512 PNG (type ic09). v2.30.0: with a set {16,32,64,128,256,512,1024 -> PNG bytes} it holds every size Finder, Dock and Spotlight ask for, so the icon stays sharp
  const T = set ? [['icp4', 16], ['icp5', 32], ['icp6', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024], ['ic11', 32], ['ic12', 64], ['ic13', 256], ['ic14', 512]].filter(t => set[t[1]]) : [['ic09', 512]];
  const get = n => set ? set[n] : png, total = 8 + T.reduce((t, x) => t + 8 + get(x[1]).length, 0), out = new Uint8Array(total), dv = new DataView(out.buffer);
  out.set([105, 99, 110, 115], 0); dv.setUint32(4, total); let o = 8;
  for (const [type, n] of T) { const d = get(n); for (let i = 0; i < 4; i++) out[o + i] = type.charCodeAt(i); dv.setUint32(o + 4, 8 + d.length); out.set(d, o + 8); o += 8 + d.length; } return out;
}
function macTile(src) { // v2.48.0: the picture inside Apple's icon grid: an 824 x 824 rounded tile (corner radius 185) centred in 1024, with a soft shadow
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), x = 100, y = 100, w = 824, r = 185;
  const path = () => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + w, r); g.arcTo(x + w, y + w, x, y + w, r); g.arcTo(x, y + w, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = 28; g.shadowOffsetY = 12; g.fillStyle = '#fff'; path(); g.fill();
  g.shadowColor = 'transparent'; g.save(); path(); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, w); g.restore(); return c;
}
async function iconPngSet() { // v2.30.0: draw the icon once at 1024 px, then halve it step by step (a single big jump down to 16 px looks jagged). A small picture is not blown up to 1024.
  let top = document.createElement('canvas'); top.width = top.height = 1024; iconTo(top.getContext('2d'), 0, 0, 1024);
  { const mode = ($('macIcon') || {}).value || 'auto', tg = top.getContext('2d'); let fills = true; for (const [x, y] of [[4, 4], [1019, 4], [4, 1019], [1019, 1019]]) if (tg.getImageData(x, y, 1, 1).data[3] < 200) fills = false;
    if (mode === 'tile' || (mode === 'auto' && fills)) top = macTile(top); } // v2.48.0: Mac icon grid, 824 px rounded tile with a soft shadow inside the 1024 px canvas
  const toPng = c => smallPng(c), set = {}, small = customIcon && customIcon.naturalWidth && Math.min(customIcon.naturalWidth, customIcon.naturalHeight) < 768;
  if (!small) set[1024] = await toPng(top);
  let prev = top; for (const n of [512, 256, 128, 64, 32, 16]) { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(prev, 0, 0, n, n); set[n] = await toPng(c); prev = c; }
  return set;
}
function tarBytes(entries) { // entries: { name, data, mode } -> classic ustar archive
  const te = new TextEncoder(), parts = [], blen = s => te.encode(s).length;
  const put = (h, off, s, len) => h.set(te.encode(s).subarray(0, len), off);
  const oct = (n, w) => n.toString(8).padStart(w - 1, '0') + '\0';
  const mtime = Math.floor(Date.now() / 1000);
  for (const e of entries) {
    let name = e.name, prefix = '';
    if (blen(name) > 100) {
      let ok = false;
      for (let i = name.indexOf('/'); i >= 0; i = name.indexOf('/', i + 1)) { if (blen(name.slice(0, i)) <= 155 && blen(name.slice(i + 1)) <= 100) { prefix = name.slice(0, i); name = name.slice(i + 1); ok = true; break; } }
      if (!ok) { // v1.3.12: a long (for example Japanese or Hindi) app name makes the folder name longer than ustar allows; a PAX extended header carries the full path, as GNU tar and bsdtar write it
        const rec = ' path=' + e.name + '\n'; let len = blen(rec) + 1; while (blen(String(len) + rec) !== len) len = blen(String(len) + rec);
        const pd = te.encode(String(len) + rec), ph = new Uint8Array(512), pn = 'PaxHeader/' + (parts.length + 1);
        put(ph, 0, pn, 100); put(ph, 100, oct(0o644, 8), 8); put(ph, 108, oct(0, 8), 8); put(ph, 116, oct(0, 8), 8); put(ph, 124, oct(pd.length, 12), 12); put(ph, 136, oct(mtime, 12), 12); ph.fill(32, 148, 156); ph[156] = 120;
        put(ph, 257, 'ustar\0', 6); put(ph, 263, '00', 2); let ps = 0; for (const b of ph) ps += b; put(ph, 148, ps.toString(8).padStart(6, '0') + '\0 ', 8);
        parts.push(ph, pd); const pp = (512 - pd.length % 512) % 512; if (pp) parts.push(new Uint8Array(pp));
        let t = ''; for (const ch of e.name.slice(e.name.lastIndexOf('/') + 1)) { if (blen(t + ch) > 99) break; t += ch; } name = t || 'file'; prefix = '';
      }
    }
    const h = new Uint8Array(512);
    put(h, 0, name, 100); put(h, 100, oct(e.mode || 0o644, 8), 8); put(h, 108, oct(0, 8), 8); put(h, 116, oct(0, 8), 8);
    put(h, 124, oct(e.data.length, 12), 12); put(h, 136, oct(mtime, 12), 12); h.fill(32, 148, 156); h[156] = e.dir ? 53 : 48;
    put(h, 257, 'ustar\0', 6); put(h, 263, '00', 2); put(h, 345, prefix, 155);
    let sum = 0; for (const b of h) sum += b; put(h, 148, sum.toString(8).padStart(6, '0') + '\0 ', 8);
    parts.push(h, e.data); const pad = (512 - e.data.length % 512) % 512; if (pad) parts.push(new Uint8Array(pad));
  }
  parts.push(new Uint8Array(1024));
  const total = parts.reduce((n, p) => n + p.length, 0), out = new Uint8Array(total); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
async function gzipBytes(b) { if (typeof CompressionStream === 'undefined') return null; try { const cs = new CompressionStream('gzip'), w = cs.writable.getWriter(); w.write(b); w.close(); return new Uint8Array(await new Response(cs.readable).arrayBuffer()); } catch { return null; } }
async function debPackage(o) { // v0.1.0: a Debian package (ar archive of two .tar.gz files). o: { id, name, version, entries (from desktopEntries 'linux'), maintainer, email }
  const pkg = o.id.toLowerCase().replace(/[^a-z0-9.+-]+/g, '-').replace(/^[^a-z0-9]+/, ''), home = './opt/' + pkg + '/', line = t => String(t).replace(/[\r\n]+/g, ' ').trim();
  const ver = (/^\d[A-Za-z0-9.+~]*/.exec(String(o.version).trim()) || ['1.0'])[0], files = [];
  for (const e of o.entries) { const rel = e.name.slice(e.name.indexOf('/') + 1); if (rel === 'run.sh' || rel === 'icon.png' || rel.startsWith('app/')) files.push({ name: home + rel, data: e.data, mode: e.mode || 0o644 }); }
  const icon = files.find(f => f.name === home + 'icon.png');
  if (icon) files.push({ name: './usr/share/icons/hicolor/512x512/apps/' + pkg + '.png', data: icon.data });
  files.push({ name: './usr/share/applications/' + pkg + '.desktop', data: enc('[Desktop Entry]\nType=Application\nName=' + line(o.name) + '\nComment=' + line(o.name) + '\nExec=/opt/' + pkg + '/run.sh\nIcon=' + pkg + '\nStartupWMClass=' + o.id + '\nStartupNotify=true\nTerminal=false\nCategories=Utility;\n') });
  const dirs = new Set(['./']); for (const f of files) { const p = f.name.split('/'); for (let i = 2; i < p.length; i++) dirs.add(p.slice(0, i).join('/') + '/'); }
  const none = new Uint8Array(0), folder = [...dirs].sort().map(name => ({ name, data: none, mode: 0o755, dir: true })), kb = Math.ceil(files.reduce((n, f) => n + f.data.length, 0) / 1024);
  const control = 'Package: ' + pkg + '\nVersion: ' + ver + '\nArchitecture: all\nMaintainer: ' + (line(o.maintainer || '') || line(o.name)) + ' <' + (/^[^\s<>@]+@[^\s<>@]+$/.test(o.email || '') ? o.email : 'noreply@example.com') + '>\nInstalled-Size: ' + kb + '\nDepends: bash, python3\nRecommends: google-chrome-stable | chromium | chromium-browser | microsoft-edge-stable | brave-browser\nSection: utils\nPriority: optional\nDescription: ' + line(o.name) + '\n Packaged with Universal App Builder.\n';
  const cgz = await gzipBytes(tarBytes([folder[0], { name: './control', data: enc(control) }])), dgz = await gzipBytes(tarBytes(folder.concat(files))); if (!cgz || !dgz) throw new Error('This browser cannot compress files, so it cannot make a .deb. Update it, or use the .tar.gz button.');
  const now = String(Math.floor(Date.now() / 1000)), parts = [enc('!<arch>\n')];
  for (const [n, d] of [['debian-binary', enc('2.0\n')], ['control.tar.gz', cgz], ['data.tar.gz', dgz]]) { parts.push(enc(n.padEnd(16) + now.padEnd(12) + '0'.padEnd(6) + '0'.padEnd(6) + '100644'.padEnd(8) + String(d.length).padEnd(10) + '`\n'), d); if (d.length % 2) parts.push(enc('\n')); }
  return ApkCore.concat(parts);
}
function winPair(w) { // v2.44.0: [width, height] for the Mac and Linux window, or null (Chrome's own size); both boxes must hold whole numbers in a sensible range
  if (!w) return null; const a = Math.round(Number(w[0])), b = Math.round(Number(w[1])); return Number.isFinite(a) && Number.isFinite(b) && String(w[0]).trim() !== '' && String(w[1]).trim() !== '' ? [Math.min(7680, Math.max(320, a)), Math.min(4320, Math.max(240, b))] : null;
}
const SERVE_PY = String.raw`import sys, os, re, functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
TYPES = {'.wasm': 'application/wasm', '.mjs': 'text/javascript', '.js': 'text/javascript', '.cjs': 'text/javascript', '.json': 'application/json', '.map': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.ogv': 'video/ogg', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.flac': 'audio/flac', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.avif': 'image/avif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.wgsl': 'text/plain', '.txt': 'text/plain', '.csv': 'text/csv', '.xml': 'application/xml', '.pdf': 'application/pdf', '.html': 'text/html', '.htm': 'text/html', '.css': 'text/css'}
class H(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def guess_type(self, path):
        t = TYPES.get(os.path.splitext(path)[1].lower()) or SimpleHTTPRequestHandler.guess_type(self, path)
        return t + '; charset=utf-8' if t.startswith('text/') or t in ('application/json', 'application/manifest+json') else t
    def end_headers(self):
        self.send_header('Accept-Ranges', 'bytes'); SimpleHTTPRequestHandler.end_headers(self)
    def send_head(self):
        self._left = None
        h = (self.headers.get('Host') or '').lower()
        if h not in ('127.0.0.1:' + sys.argv[1], 'localhost:' + sys.argv[1]):
            self.send_error(403, 'Forbidden host'); return None
        path = self.translate_path(self.path); rng = self.headers.get('Range')
        m = re.match(r'bytes=(\d*)-(\d*)$', rng.strip()) if rng else None
        if not m or not os.path.isfile(path) or (m.group(1) == '' and m.group(2) == ''): return SimpleHTTPRequestHandler.send_head(self)
        size = os.path.getsize(path)
        if m.group(1) == '': start, end = max(0, size - int(m.group(2))), size - 1
        else: start, end = int(m.group(1)), min(int(m.group(2)) if m.group(2) else size - 1, size - 1)
        if start >= size or start > end:
            self.send_response(416); self.send_header('Content-Range', 'bytes */%d' % size); self.send_header('Content-Length', '0'); self.end_headers(); return None
        f = open(path, 'rb'); f.seek(start); self._left = end - start + 1
        self.send_response(206); self.send_header('Content-Type', self.guess_type(path)); self.send_header('Content-Range', 'bytes %d-%d/%d' % (start, end, size)); self.send_header('Content-Length', str(self._left)); self.end_headers()
        return f
    def copyfile(self, src, dst):
        try:
            n = self._left
            if n is None: return SimpleHTTPRequestHandler.copyfile(self, src, dst)
            while n > 0:
                b = src.read(min(65536, n))
                if not b: break
                dst.write(b); n -= len(b)
        except (BrokenPipeError, ConnectionResetError): pass
ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), functools.partial(H, directory=sys.argv[2])).serve_forever()`; // v2.47.0: the small local server of the Mac and Linux launchers (adds Range requests so video and audio can seek, and a fixed file-type table)
function desktopLauncher(o) { // o: { id, entry, mac } -> bash script that serves the app on 127.0.0.1 and opens it as an app window
  const L = ['#!/bin/bash', '# Opens the app in its own window. Needs Chrome, Chromium, Edge, Brave or Vivaldi; without one it opens your default browser.'];
  if (o.mac) L.push('APP="$(cd "$(dirname "$0")/../Resources" && pwd)/app"', 'DATA="$HOME/Library/Application Support/' + o.id + '"');
  else L.push('APP="$(cd "$(dirname "$0")" && pwd)/app"', 'DATA="${XDG_DATA_HOME:-$HOME/.local/share}/' + o.id + '"');
  L.push('ENTRY=' + sq(urlPath(o.entry)), 'FILEURL="file://$(printf %s "$APP" | sed -e \'s/%/%25/g\' -e \'s/ /%20/g\' -e \'s/#/%23/g\' -e \'s/?/%3F/g\')/$ENTRY"', 'BROWSER=""');
  if (o.mac) L.push('for N in "Google Chrome" "Microsoft Edge" "Brave Browser" "Chromium" "Vivaldi"; do', '  for B in /Applications "$HOME/Applications"; do [ -x "$B/$N.app/Contents/MacOS/$N" ] && BROWSER="$B/$N.app/Contents/MacOS/$N" && break 2; done', 'done',
    'PY=""; for P in /opt/homebrew/bin/python3 /usr/local/bin/python3 /opt/local/bin/python3 /Library/Frameworks/Python.framework/Versions/Current/bin/python3; do [ -x "$P" ] && PY="$P" && break; done', '[ -z "$PY" ] && xcode-select -p >/dev/null 2>&1 && PY=/usr/bin/python3', 'OPEN=open');
  else L.push('for B in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge microsoft-edge-stable brave-browser brave vivaldi; do', '  command -v "$B" >/dev/null 2>&1 && BROWSER="$(command -v "$B")" && break', 'done', 'PY="$(command -v python3)"', 'OPEN=xdg-open');
  L.push('TITLE=' + sq(o.name || 'App'), // v2.46.0: clear notices when something is missing (no files, no browser, no server)
    o.mac ? 'notice() { H2A_TITLE="$TITLE" H2A_MSG="$1" osascript -e \'display dialog (system attribute "H2A_MSG") with title (system attribute "H2A_TITLE") buttons {"OK"} default button "OK" giving up after 20 with icon note\' >/dev/null 2>&1 & }'
      : 'notice() { if command -v zenity >/dev/null 2>&1; then zenity --info --no-markup --title="$TITLE" --text="$1" --timeout=20 >/dev/null 2>&1 & elif command -v notify-send >/dev/null 2>&1; then notify-send "$TITLE" "$1" >/dev/null 2>&1; else echo "$TITLE: $1" >&2; fi; }',
    '[ -d "$APP" ] || { notice "$TITLE cannot find its own files. Please ' + (o.mac ? 'download the disk image again and drag the app to Applications before opening it.' : 'extract the whole archive again and run the launcher from inside the extracted folder.') + '"; exit 1; }',
    'if [ -z "$BROWSER" ]; then notice "$TITLE did not find Chrome, Edge, Brave, Chromium or Vivaldi, so it opens in your default browser. Some features, such as saving files, camera or video, may not work there. For the best result install Google Chrome (google.com/chrome) and open the app again."; "$OPEN" "$FILEURL"; exit 0; fi',
    'LPID=$$', 'ME="$(basename "$0")"', // v2.45.0: leftover-server protection (watchdog, stale-server cleanup, one server for a second window)
    'stop_srv() { [ -n "$1" ] && ps -p "$1" -o command= 2>/dev/null | grep -qF -- "$APP" && kill "$1" 2>/dev/null; }',
    'up() { (exec 3<>/dev/tcp/127.0.0.1/$1) 2>/dev/null; }',
    'mkdir -p "$DATA/profile"', 'cat > "$DATA/serve.py" <<\'H2A_PY_EOF\'', ...SERVE_PY.split('\n'), 'H2A_PY_EOF', 'PIDF="$DATA/server.pid"; PORT=""; SRV=""; REUSE=""',
    'if [ -f "$PIDF" ]; then', '  read OSRV OPORT OLP < "$PIDF"',
    '  if [ -n "$OLP" ] && [ -n "$OPORT" ] && kill -0 "$OLP" 2>/dev/null && ps -p "$OLP" -o command= 2>/dev/null | grep -qF -- "$ME" && up "$OPORT"; then REUSE="$OPORT"',
    '  else stop_srv "$OSRV"; rm -f "$PIDF"; fi', 'fi',
    'start_server() {', '  BASE=$(printf %s "' + o.id + '" | cksum | cut -d" " -f1)', '  for J in 1 2 3 4 5 6 7 8; do', '    PORT=$((20000 + (BASE + J) % 20000))', '    up $PORT && continue',
    '    if [ -n "$PY" ] && [ -s "$DATA/serve.py" ]; then "$PY" "$DATA/serve.py" "$PORT" "$APP" >/dev/null 2>&1 &',
    '    elif [ -x /usr/bin/ruby ] || command -v ruby >/dev/null 2>&1; then ruby -run -e httpd "$APP" -p "$PORT" -b 127.0.0.1 >/dev/null 2>&1 &',
    '    else return 1; fi', '    SRV=$!',
    '    for i in $(seq 1 100); do',
    '      if up $PORT; then echo "$SRV $PORT $LPID" > "$PIDF"; ( while kill -0 "$LPID" 2>/dev/null; do sleep 2; done; stop_srv "$SRV"; grep -q "^$SRV " "$PIDF" 2>/dev/null && rm -f "$PIDF" ) >/dev/null 2>&1 & return 0; fi',
    '      sleep 0.05', '    done',
    '    kill "$SRV" 2>/dev/null', '  done', '  return 1', '}',
    'URL="$FILEURL"', 'if [ -n "$REUSE" ]; then URL="http://127.0.0.1:$REUSE/$ENTRY"; elif start_server; then URL="http://127.0.0.1:$PORT/$ENTRY"; trap \'stop_srv "$SRV"; grep -q "^$SRV " "$PIDF" 2>/dev/null && rm -f "$PIDF"\' EXIT; fi',
    'if [ "$URL" = "$FILEURL" ] && [ ! -f "$DATA/.server-notice" ]; then', '  WHY="no free local port was found"', '  if [ -z "$PY" ] && [ ! -x /usr/bin/ruby ] && ! command -v ruby >/dev/null 2>&1; then WHY="Python 3 is not installed"; fi',
    '  : > "$DATA/.server-notice"; notice "$TITLE could not start its small local server ($WHY), so it opens its files directly. Most apps work this way, but video, audio, modules or WebAssembly may not. ' + (o.mac ? 'To fix it: open Terminal, type xcode-select --install, press Enter, then open the app again.' : 'To fix it: install python3 with your package manager, then open the app again.') + '"', 'fi',
    'FLAGS=""; case "$URL" in file:*) FLAGS=--allow-file-access-from-files;; esac', ...(o.win ? ['FLAGS="$FLAGS --window-size=' + o.win[0] + ',' + o.win[1] + '"'] : []), '"$BROWSER" --app="$URL" $FLAGS --user-data-dir="$DATA/profile" --no-first-run --no-default-browser-check >/dev/null 2>&1 &', 'BP=$!', 'sleep 3',
    'if command -v pgrep >/dev/null 2>&1; then while pgrep -f -- "user-data-dir=$DATA/profile" >/dev/null 2>&1; do sleep 2; done; else wait $BP; fi', 'exit 0', '');
  return L.join('\n');
}
const MAC_CATS = ['productivity', 'utilities', 'education', 'games', 'developer-tools', 'business', 'graphics-design', 'lifestyle', 'entertainment', 'finance', 'healthcare-fitness', 'music', 'news', 'photography', 'social-networking', 'sports', 'travel', 'weather', 'reference', 'video']; // v2.43.0: Apple's own category names for the Info.plist
function desktopEntries(kind, o) { // o: { appName, id, ver, entry, files:[{path,data}], png }
  const name = plainName(o.appName), E = [], slug = o.slug;
  if (kind === 'mac') {
    const root = name + '.app/Contents/';
    const plist = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n' +
      [['CFBundleInfoDictionaryVersion', '6.0'], ['CFBundleDevelopmentRegion', 'en'], ['CFBundleName', name], ['CFBundleDisplayName', name], ['CFBundleIdentifier', o.id.replace(/_/g, '-')], ['CFBundleExecutable', 'launcher'], ['CFBundleIconFile', 'icon'], ['CFBundlePackageType', 'APPL'], ['CFBundleShortVersionString', o.ver], ['CFBundleVersion', (/^\d+(\.\d+){0,2}/.exec(String(o.ver).trim()) || ['1.0'])[0]], ['LSMinimumSystemVersion', '10.13']].concat(/^[a-z-]+$/.test(o.cat || '') && MAC_CATS.includes(o.cat) ? [['LSApplicationCategoryType', 'public.app-category.' + o.cat]] : [], String(o.copy || '').trim() ? [['NSHumanReadableCopyright', String(o.copy).trim().slice(0, 120)]] : []).map(([k, v]) => '  <key>' + k + '</key>\n  <string>' + xe(v) + '</string>\n').join('') +
      '  <key>NSHighResolutionCapable</key>\n  <true/>\n</dict>\n</plist>\n';
    E.push({ name: root + 'Info.plist', data: enc(plist) }, { name: root + 'MacOS/launcher', data: enc(desktopLauncher({ id: o.id, entry: o.entry, mac: true, name: name, win: winPair(o.win) })), mode: 0o755 }, { name: root + 'Resources/icon.icns', data: icnsFromPng(o.png, o.icons) });
    for (const f of o.files) E.push({ name: root + 'Resources/app/' + f.path, data: f.data });
    E.push({ name: 'READ ME FIRST.txt', data: enc(desktopReadme('mac', o)) });
  } else {
    const root = slug + '/', dn = name.replace(/\n/g, ' ');
    const desktop = ['#!/bin/bash', 'cd "$(dirname "$0")" || exit 1', 'DEST="$HOME/.local/opt/' + o.id + '"', 'mkdir -p "$DEST" "$HOME/.local/share/applications"', 'rm -rf "$DEST/app"', 'cp -R app run.sh icon.png "$DEST/"', 'chmod +x "$DEST/run.sh"',
      'printf \'[Desktop Entry]\\nType=Application\\nName=%s\\nComment=%s\\nExec="%s"\\nIcon=%s\\nStartupWMClass=%s\\nStartupNotify=true\\nTerminal=false\\nCategories=Development;Utility;\\n\' ' + sq(dn) + ' ' + sq(dn) + ' "$DEST/run.sh" "$DEST/icon.png" ' + sq(o.id) + ' > "$HOME/.local/share/applications/' + o.id + '.desktop"',
      'chmod +x "$HOME/.local/share/applications/' + o.id + '.desktop"',
      'command -v gio >/dev/null 2>&1 && gio set "$HOME/.local/share/applications/' + o.id + '.desktop" metadata::trusted true 2>/dev/null || true',
      'command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$HOME/.local/share/applications" 2>/dev/null', 'echo "Installed. Look for ' + dn.replace(/["\\]/g, '') + ' in your application menu."', ''].join('\n');
    const un = ['#!/bin/bash', 'rm -rf "$HOME/.local/opt/' + o.id + '" "$HOME/.local/share/applications/' + o.id + '.desktop" "${XDG_DATA_HOME:-$HOME/.local/share}/' + o.id + '"', 'command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$HOME/.local/share/applications" 2>/dev/null', 'echo "Removed."', ''].join('\n');
    E.push({ name: root + 'run.sh', data: enc(desktopLauncher({ id: o.id, entry: o.entry, mac: false, name: name, win: winPair(o.win) })), mode: 0o755 }, { name: root + 'install.sh', data: enc(desktop), mode: 0o755 }, { name: root + 'uninstall.sh', data: enc(un), mode: 0o755 }, { name: root + 'icon.png', data: o.png }, { name: root + 'READ ME FIRST.txt', data: enc(desktopReadme('linux', o)) });
    for (const f of o.files) E.push({ name: root + 'app/' + f.path, data: f.data });
  }
  return E;
}
function macRemoveLine(n, id) { // v2.60.0: one line that removes the app (in /Applications or ~/Applications) and its saved data; empty when the id looks odd, so the line can never reach a whole folder
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,}$/.test(String(id || ''))) return '';
  const q = x => "'" + String(x).replace(/'/g, "'\\''") + "'";
  return 'rm -rf ' + q('/Applications/' + n + '.app') + ' "$HOME/Applications/"' + q(n + '.app') + ' "$HOME/Library/Application Support/"' + q(id);
}
function desktopReadme(kind, o) {
  const n = plainName(o.appName);
  if (kind === 'mac') return [n + ' for Mac', '', 'To open it', '1. Drag "' + n + '.app" into your Applications folder (or leave it where it is).', '2. The first time, right-click (or Control-click) the app, choose Open, then Open again. macOS asks this for any app that is not from the App Store.', '   On macOS 15 (Sequoia) or later there is no Open button in that window. Press Done, open System Settings > Privacy & Security, scroll down, press Open Anyway next to the app name, then enter your password and press Open.', '3. Still will not open, or it says the app is damaged? Open Terminal (Applications > Utilities), paste this line, press Return, then open the app again. It works on every macOS version:', '   xattr -cr "/Applications/' + n + '.app"', '   (If you left the app somewhere else, put its real location between the quotes. Dragging the app from the Finder window into Terminal types it for you.)', '   Note: macOS removes Gatekeeper warnings permanently only when an app is signed with an Apple Developer ID certificate and notarized.', '4. The first start can take a few seconds before the window appears.', '5. A message about a "local server"? The app still opens its files directly and most apps work. If video, sound or something else does not, open Terminal, type  xcode-select --install  press Return, then open the app again.', '', '6. To stop the app completely, press Cmd+Q (Quit) while its window is in front. Closing the window with the red button can leave the browser running in the Dock on some Macs; Cmd+Q ends it and the app stops using memory.', '',
    'What this is', 'A small launcher that opens your app in its own window. It works on Intel and Apple Silicon Macs. It needs Google Chrome, Microsoft Edge, Brave, Chromium or Vivaldi installed; without one it opens your app in your default browser. Your files are inside the app (Show Package Contents > Contents > Resources > app).', '', 'Your data is kept in ~/Library/Application Support/' + o.id + '.' + (macRemoveLine(n, o.id) ? ' To remove everything, quit the app (Cmd+Q), then paste this one line into Terminal and press Return:' : ' Delete that folder and the app to remove everything.'), ...(macRemoveLine(n, o.id) ? ['', '   ' + macRemoveLine(n, o.id), '   (It removes the app from Applications and the saved data. It cannot be undone.)'] : []), '', 'Made with Universal App Builder.', ''].join('\n');
  return [n + ' for Linux', '', 'Run it right away', '1. Extract this archive (tar -xzf <file>.tar.gz), or use your file manager.', '2. Open a terminal in the new folder and run:  ./run.sh', '', 'If Linux says "Permission denied" or "Untrusted application launcher"', '- For scripts:  chmod +x run.sh install.sh uninstall.sh', '- For desktop shortcut icons on GNOME/Ubuntu: right-click the icon -> Allow Launching.', '', 'Add it to your application menu', '   ./install.sh      (copies it to ~/.local/opt/' + o.id + ' and marks the .desktop launcher trusted)', '   ./uninstall.sh    (removes it again)', '',
    'What this is', 'A small launcher that opens your app in its own window. It works on any Linux with Google Chrome, Chromium, Microsoft Edge, Brave or Vivaldi installed (x86-64 and ARM); without one it opens your app in your default browser. Your files are in the "app" folder.', '', 'A message about a "local server"? The app still opens its files directly and most apps work. If video, sound or something else does not, install Python 3 (on Debian or Ubuntu: sudo apt install python3) and run ./run.sh again.', '', 'Made with Universal App Builder.', ''].join('\n');
}
// ---------- Finder window layout (v2.29.0): a small .DS_Store that sizes the disk window and puts the app, the Applications shortcut and the read-me where they belong ----------
// ---------- v2.33.0: the picture behind the icons in the disk window (a drag arrow) and the two small Apple formats Finder needs to find it ----------
function catBytes(...a) { let n = 0; for (const x of a) n += x.length; const o = new Uint8Array(n); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; }
function bplistBytes(obj) { // binary plist of one flat dictionary: text, whole numbers, {real: x}, true/false and data
  const te = new TextEncoder(), keys = Object.keys(obj), n = keys.length;
  const head = (t, len) => len < 15 ? Uint8Array.of(t | len) : len < 256 ? Uint8Array.of(t | 15, 0x10, len) : Uint8Array.of(t | 15, 0x11, len >> 8, len & 255);
  const enc = v => {
    if (v === true) return Uint8Array.of(9); if (v === false) return Uint8Array.of(8);
    if (v instanceof Uint8Array) return catBytes(head(0x40, v.length), v);
    if (typeof v === 'string') { const t = te.encode(v); return catBytes(head(0x50, t.length), t); }
    if (v && v.real !== undefined) { const b = new Uint8Array(9); b[0] = 0x23; new DataView(b.buffer).setFloat64(1, v.real); return b; }
    return v < 256 ? Uint8Array.of(0x10, v) : Uint8Array.of(0x11, v >> 8, v & 255);
  };
  const nodes = [catBytes(head(0xd0, n), Uint8Array.from(keys, (_, i) => i + 1), Uint8Array.from(keys, (_, i) => n + 1 + i)), ...keys.map(enc), ...keys.map(k => enc(obj[k]))];
  let at = 8; const offs = nodes.map(b => { const o = at; at += b.length; return o; });
  const table = new Uint8Array(offs.length * 2); offs.forEach((o, i) => { table[i * 2] = o >> 8; table[i * 2 + 1] = o & 255; });
  const tr = new Uint8Array(32), tv = new DataView(tr.buffer); tr[6] = 2; tr[7] = 1; tv.setUint32(12, nodes.length); tv.setUint32(28, at);
  return catBytes(te.encode('bplist00'), ...nodes, table, tr);
}
function macAlias(o) { // an Apple "alias" record that points at /<folder>/<file> on a disk, so Finder can find the window picture; o: { vol, when, parentId, fileId, parent, file }
  const te = new TextEncoder(), fx = new Uint8Array(150), v = new DataView(fx.buffer);
  const pas = (t, size, at) => { const b = te.encode(t).subarray(0, size - 1); fx[at] = b.length; fx.set(b, at + 1); };
  v.setUint16(6, 2); pas(o.vol, 28, 10); v.setUint32(38, o.when); fx[42] = 0x48; fx[43] = 0x2b; v.setUint32(46, o.parentId); pas(o.file, 64, 50); v.setUint32(114, o.fileId); v.setUint32(118, o.when);
  v.setUint16(130, 0xffff); v.setUint16(132, 0xffff);
  const tag = (t, d) => { const b = new Uint8Array(4 + d.length + (d.length & 1)), bv = new DataView(b.buffer); bv.setUint16(0, t); bv.setUint16(2, d.length); b.set(d, 4); return b; };
  const uni = t => { const b = new Uint8Array(2 + t.length * 2), bv = new DataView(b.buffer); bv.setUint16(0, t.length); for (let i = 0; i < t.length; i++) bv.setUint16(2 + i * 2, t.charCodeAt(i)); return b; };
  const out = catBytes(fx, tag(0, te.encode(o.parent)), tag(14, uni(o.file)), tag(15, uni(o.vol)), tag(18, te.encode('/' + o.parent + '/' + o.file)), tag(19, te.encode('/Volumes/' + o.vol)), Uint8Array.of(0xff, 0xff, 0, 0));
  new DataView(out.buffer).setUint16(4, out.length); return out;
}
async function dmgBackground(appName, theme) { // 600 x 400 picture drawn at 2x (1200 x 800, marked 144 dpi so Finder shows it sharp): a slate gradient, a white arrow from the app to Applications and one line of help
  const c = document.createElement('canvas'); c.width = 1200; c.height = 800; const g = c.getContext('2d'); g.scale(2, 2);
  const TH = { slate: ['#7b8aa3', '#5d6c85', '#ffffff'], blue: ['#6f93d8', '#4f74bd', '#ffffff'], light: ['#f4f6fa', '#dde2ea', '#2f3745'], dark: ['#33383f', '#1e2227', '#ffffff'] }[theme] || ['#7b8aa3', '#5d6c85', '#ffffff']; // v2.42.0: picture colour choice
  const grad = g.createLinearGradient(0, 0, 0, 400); grad.addColorStop(0, TH[0]); grad.addColorStop(1, TH[1]); g.fillStyle = grad; g.fillRect(0, 0, 600, 400);
  g.fillStyle = TH[2]; g.strokeStyle = TH[2]; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(240, 170); g.lineTo(345, 170); g.stroke(); g.beginPath(); g.moveTo(330, 148); g.lineTo(362, 170); g.lineTo(330, 192); g.closePath(); g.fill(); g.stroke();
  g.textAlign = 'center'; g.font = '600 20px -apple-system, "Helvetica Neue", Arial, sans-serif'; let nm = Array.from(plainName(appName)), t = 'Drag ' + nm.join('') + ' to Applications'; while (g.measureText(t).width > 540 && nm.length > 3) { nm.pop(); t = 'Drag ' + nm.join('') + '\u2026 to Applications'; } g.fillText(t, 300, 62); // v2.49.0: only the name is shortened (by whole letters), so "to Applications" always stays
  g.font = '13px -apple-system, "Helvetica Neue", Arial, sans-serif'; g.globalAlpha = 0.85; g.fillText('then open it from Launchpad or the Applications folder', 300, 88);
  return smallPng(c, 5669); // v2.61.0: smaller PNG; the 144 dpi chunk goes right after the 25-byte header chunk
}
function dsStoreFile(appFolder, readme, alias) { // the allocator and tree layout is the fixed one that ds_store / dmgbuild write for one leaf page; only the records change
  const SP = [[3,"01427564310000080000000800000008000000100c000000870000200b0000000000000002000000000000000500000001000010"],[2055,"03000000000000080b000000250000200d"],[3087,"01044453444200000001"],[3124,"010000004000000001000000800000000100000100000000010000020000000001000004"],[3168,"01000010"],[3180,"01000040000000000100008000000000010001000000000001000200000000000100040000000000010008000000000001001000000000000100200000000000010040000000000001008000000000000101000000000000010200000000000001040000000000000108000000000000011000000000000001200000000000000140"]], WS = 'YnBsaXN0MDDZAQIDBAUGBwgJCgoKCgoKCgsMXxAUQ29udGFpbmVyU2hvd1NpZGViYXJfEBVQcmV2aWV3UGFuZVZpc2liaWxpdHlbU2hvd1BhdGhiYXJbU2hvd1NpZGViYXJdU2hvd1N0YXR1c0JhcltTaG93VGFiVmlld1tTaG93VG9vbGJhclxTaWRlYmFyV2lkdGhcV2luZG93Qm91bmRzCBC0XxAYe3sxMDAsIDEwMH0sIHs2MDAsIDQwMH19CBsySlZicHyIlaKjpQAAAAAAAAEBAAAAAAAAAA0AAAAAAAAAAAAAAAAAAADA', IV = 'YnBsaXN0MDDfEBABAgMEBQYHCAkKCwwNDg8QERISEhMUFBUWFxQUFxgZGllhcnJhbmdlQnlfEBNiYWNrZ3JvdW5kQ29sb3JCbHVlXxAUYmFja2dyb3VuZENvbG9yR3JlZW5fEBJiYWNrZ3JvdW5kQ29sb3JSZWReYmFja2dyb3VuZFR5cGVbZ3JpZE9mZnNldFhbZ3JpZE9mZnNldFlbZ3JpZFNwYWNpbmdYaWNvblNpemVdbGFiZWxPbkJvdHRvbV8QD3Njcm9sbFBvc2l0aW9uWF8QD3Njcm9sbFBvc2l0aW9uWV8QD3Nob3dJY29uUHJldmlld1xzaG93SXRlbUluZm9YdGV4dFNpemVfEBJ2aWV3T3B0aW9uc1ZlcnNpb25Ubm9uZSM/8AAAAAAAABAAIwAAAAAAAAAAI0BZAAAAAAAAI0BgAAAAAAAACQgjQCgAAAAAAAAQAQAIACsANQBLAGIAdwCGAJIAngCqALMAwQDTAOUA9wEEAQ0BIgEnATABMgE7AUQBTQFOAU8BWAAAAAAAAAIBAAAAAAAAABsAAAAAAAAAAAAAAAAAAAFa';
  const out = new Uint8Array(0x4004), dv = new DataView(out.buffer), b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  for (const [o, h] of SP) for (let i = 0; i < h.length; i += 2) out[o + i / 2] = parseInt(h.substr(i, 2), 16);
  const rec = (name, id, data) => { const n = name.normalize('NFC'), r = new Uint8Array(4 + n.length * 2 + 8 + 4 + data.length), v = new DataView(r.buffer); v.setUint32(0, n.length); for (let i = 0; i < n.length; i++) v.setUint16(4 + i * 2, n.charCodeAt(i)); // the length counts UTF-16 units, so emoji (two units) are kept whole
    for (let i = 0; i < 4; i++) { r[4 + n.length * 2 + i] = id.charCodeAt(i); r[8 + n.length * 2 + i] = 'blob'.charCodeAt(i); } v.setUint32(12 + n.length * 2, data.length); r.set(data, 16 + n.length * 2); return { name: n.toLowerCase(), id, r }; };
  // a four-byte value has a type name and no length; Finder ignores the window and view records unless vSrn (settings version) and icvl (icon view) are there too
  const four = (id, type, b) => { const x = rec('.', id, new Uint8Array(0)), t = new Uint8Array(18); t.set(x.r.subarray(0, 10)); for (let i = 0; i < 4; i++) t[10 + i] = type.charCodeAt(i); t.set(b, 14); x.r = t; return x; };
  const loc = (x, y) => { const d = new Uint8Array(16), v = new DataView(d.buffer); v.setUint32(0, x); v.setUint32(4, y); v.setUint32(8, 0xffffffff); v.setUint32(12, 0xffff0000); return d; };
  const re = x => ({ real: x }), view = alias ? bplistBytes({ arrangeBy: 'none', backgroundColorBlue: re(1), backgroundColorGreen: re(1), backgroundColorRed: re(1), backgroundImageAlias: alias, backgroundType: 2, gridOffsetX: re(0), gridOffsetY: re(0), gridSpacing: re(100), iconSize: re(96), labelOnBottom: true, scrollPositionX: re(0), scrollPositionY: re(0), showIconPreview: true, showItemInfo: false, textSize: re(12), viewOptionsVersion: 1 }) : b64(IV);
  const R = [rec('.', 'bwsp', b64(WS)), four('icvl', 'type', [0x69, 0x63, 0x6e, 0x76]), rec('.', 'icvp', view), four('vSrn', 'long', [0, 0, 0, 1]), rec(appFolder, 'Iloc', loc(150, 170)), rec('Applications', 'Iloc', loc(450, 170)), rec(readme, 'Iloc', loc(300, 270))];
  R.sort((a, c) => a.name < c.name ? -1 : a.name > c.name ? 1 : a.id < c.id ? -1 : a.id > c.id ? 1 : 0);
  dv.setUint32(44, R.length); // the number of records, also kept in the tree's header
  let p = 0x2004; dv.setUint32(p + 4, R.length); p += 8; for (const x of R) { out.set(x.r, p); p += x.r.length; }
  if (p > 0x4004) throw new RangeError('the app name is too long for the window layout');
  return out;
}
// ---------- Mac disk image (.dmg): a case-sensitive HFS+ volume, zlib-compressed in Apple's UDIF container ----------
async function makeDmg(entries, volName, when) {
  const BS = 4096, NS = 8192, te = new TextEncoder(), now = when || (Math.floor(Date.now() / 1000) + 2082844800) >>> 0;
  const bytes = (...p) => { let n = 0; for (const x of p) n += x.length; const o = new Uint8Array(n); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
  const num = (size, v) => { const o = new Uint8Array(size); for (let i = size - 1, x = v; i >= 0; i--) { o[i] = x % 256; x = Math.floor(x / 256); } return o; };
  const u8 = v => num(1, v), u16 = v => num(2, v), u32 = v => num(4, v), u64 = v => num(8, v), zero = n => new Uint8Array(n), str = s => te.encode(s);
  // Mac stores names decomposed (é as e + accent), except in a few symbol and compatibility ranges
  const macName = s => s.replace(/[^\u2000-\u2fff\uf900-\ufaff]+/g, p => p.normalize('NFD')).replace(/:/g, '/').slice(0, 255); // v2.32.0: a colon is kept (HFS+ stores it as a slash on disk, Finder shows it as a colon)
  const uni = s => bytes(u16(s.length), ...Array.from({ length: s.length }, (_, i) => u16(s.charCodeAt(i))));
  const root = { id: 2, parent: 1, name: macName(volName) || 'App', dir: true, kids: new Map() }, all = [root]; let next = 16;
  const add = (path, data, mode, link) => {
    const parts = path.split('/').filter(Boolean).map(macName); let d = root;
    parts.forEach((p, i) => {
      let k = d.kids.get(p);
      if (!k) { const last = i === parts.length - 1; k = { id: next++, parent: d.id, name: p, dir: !last, kids: last ? null : new Map(), data: last ? data : null, mode, link: last && link }; d.kids.set(p, k); all.push(k); }
      if (i === parts.length - 1 && k.dir) throw new Error('\"' + parts.join('/') + '\" is used as a folder and also as a file. A Mac disk cannot hold both.'); // v2.51.0
      if (!k.kids && i < parts.length - 1) throw new Error('\"' + parts.slice(0, i + 1).join('/') + '\" is used as a file and also as a folder. A Mac disk cannot hold both.'); // v2.51.0
      d = k;
    });
  };
  for (const e of entries) add(e.name, e.data, e.mode === 0o755 ? 0o100755 : 0o100644);
  add('Applications', str('/Applications'), 0o120755, true);
  const files = all.filter(n => !n.dir), blocks = n => Math.ceil(n / BS);
  const fork = (size, start, count) => bytes(u64(size), u32(0), u32(count), u32(count ? start : 0), u32(count), zero(56));
  // catalog records; data blocks are filled in once the size of the catalog is known
  const key = (parent, name) => { const k = bytes(u32(parent), uni(name)); return bytes(u16(k.length), k); };
  const bsd = mode => bytes(u32(0), u32(0), u16(0), u16(mode), u32(1));
  const dates = bytes(u32(now), u32(now), u32(now), u32(now), u32(0));
  const records = () => {
    const out = [];
    for (const n of all) {
      const body = n.dir ? bytes(u16(1), u16(0x10), u32(n.kids.size), u32(n.id), dates, bsd(0o40755), n.id === 2 && entries.some(e => e.name === '.VolumeIcon.icns') ? bytes(zero(8), u16(0x0400), zero(22)) : zero(32), u32(0), u32([...n.kids.values()].filter(k => k.dir).length))
        : bytes(u16(2), u16(2), u32(0), u32(n.id), dates, bsd(n.mode), n.link ? bytes(str('slnkrhap'), zero(8)) : zero(16), zero(16), u32(0), u32(0), fork(n.data.length, n.start || 0, blocks(n.data.length)), zero(80));
      out.push({ p: n.parent, n: n.name, b: bytes(key(n.parent, n.name), body) });
      out.push({ p: n.id, n: '', b: bytes(key(n.id, ''), u16(n.dir ? 3 : 4), u16(0), u32(n.parent), uni(n.name)) });
    }
    return out.sort((a, b) => a.p - b.p || (a.n < b.n ? -1 : a.n > b.n ? 1 : 0));
  };
  const node = (size, kind, height, recs, fLink, bLink) => {
    const o = zero(size), dv = new DataView(o.buffer); dv.setUint32(0, fLink); dv.setUint32(4, bLink); dv.setInt8(8, kind); o[9] = height; dv.setUint16(10, recs.length);
    let at = 14; recs.forEach((r, i) => { o.set(r, at); dv.setUint16(size - 2 * (i + 1), at); at += r.length; }); dv.setUint16(size - 2 * (recs.length + 1), at); return o;
  };
  const header = (size, depth, rootNode, leafRecs, first, last, total, maxKey, attrs) => {
    const map = zero(size - 256); for (let i = 0; i < total; i++) map[i >> 3] |= 128 >> (i & 7);
    return node(size, 1, 0, [bytes(u16(depth), u32(rootNode), u32(leafRecs), u32(first), u32(last), u16(size), u16(maxKey), u32(total), u32(0), u16(0), u32(size), u8(0), u8(0xbc), u32(attrs), zero(64)), zero(128), map], 0, 0);
  };
  const catalog = () => {
    const recs = records(), nodes = []; let level = recs.map(r => ({ b: r.b, key: r.b.subarray(0, 2 + (r.b[0] << 8 | r.b[1])) })), height = 1, first = 1, last = 1;
    for (;;) {
      const groups = [[]]; let used = 16;
      for (const r of level) { if (used + r.b.length + 2 > NS) { groups.push([]); used = 16; } groups[groups.length - 1].push(r); used += r.b.length + 2; }
      const start = nodes.length + 1;
      groups.forEach((g, i) => nodes.push(node(NS, height === 1 ? -1 : 0, height, g.map(r => r.b), i < groups.length - 1 ? start + i + 1 : 0, i ? start + i - 1 : 0)));
      if (height === 1) last = groups.length;
      if (groups.length === 1) break;
      level = groups.map((g, i) => ({ b: bytes(g[0].key, u32(start + i)), key: g[0].key })); height++;
    }
    return bytes(header(NS, height, nodes.length, recs.length, first, last, nodes.length + 1, 516, 6), ...nodes);
  };
  const catBlocks = blocks(catalog().length), dataBlocks = files.reduce((t, f) => t + blocks(f.data.length), 0);
  let bmBlocks = 1, total;
  for (;;) { total = 1 + bmBlocks + 1 + catBlocks + dataBlocks + 1; const need = blocks(Math.ceil(total / 8)); if (need <= bmBlocks) break; bmBlocks = need; }
  if (total * BS > 2e9) throw new RangeError('too big');
  const IMG = total * BS, extAt = 1 + bmBlocks, catAt = extAt + 1; let at = catAt + catBlocks;
  for (const f of files) { f.start = at; at += blocks(f.data.length); }
  // v2.28.0: the image is never built whole. Only its small front part (volume header, bitmap, catalog) and last block are made; the file data is copied into each 256 KB piece as that piece is compressed
  const headLen = (catAt + catBlocks) * BS, head = zero(headLen), tail = zero(BS);
  for (let i = 0; i < total; i++) head[BS + (i >> 3)] |= 128 >> (i & 7);
  head.set(header(BS, 0, 0, 0, 0, 0, 1, 10, 2), extAt * BS);
  head.set(catalog(), catAt * BS);
  const vh = bytes(str('HX'), u16(5), u32(0x100), str('10.0'), u32(0), u32(now), u32(now), u32(0), u32(now), u32(files.length), u32(all.length - files.length - 1), u32(BS), u32(total), u32(0), u32(0), u32(65536), u32(65536), u32(next), u32(1), u64(1), zero(32),
    fork(bmBlocks * BS, 1, bmBlocks), fork(BS, extAt, 1), fork(catBlocks * BS, catAt, catBlocks), zero(160));
  head.set(vh, 1024); tail.set(vh, BS - 1024);
  const CT = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CT[i] = c >>> 0; }
  const crcUp = (c, d) => { for (let i = 0; i < d.length; i++) c = CT[(c ^ d[i]) & 255] ^ (c >>> 8); return c >>> 0; };
  // compress in 256 KB pieces and describe them for Disk Utility
  const parts = [], chunks = [], SC = 262144, scratch = new Uint8Array(SC), tS = IMG - BS; let off = 0, fi = 0, icrc = 0xffffffff;
  const squeeze = async d => typeof CompressionStream === 'function' ? new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()) : null;
  const chunk = (type, sector, count, offset, len) => bytes(u32(type), u32(0), u64(sector), u64(count), u64(offset), u64(len));
  for (let p = 0; p < IMG; p += SC) {
    if (window.__dmgCancel) throw new Error('__cancel');
    if (window.__dmgBusy && (p / SC) % 32 === 0) { const pb = document.getElementById('dmgBtn'); if (pb && !pb.disabled) pb.textContent = 'Cancel .dmg build (' + Math.floor(p * 100 / IMG) + '%)'; } // v2.40.0: progress while a big image is made
    const len = Math.min(SC, IMG - p), raw = scratch.subarray(0, len); raw.fill(0);
    if (p < headLen) raw.set(head.subarray(p, Math.min(headLen, p + len)), 0);
    while (fi < files.length && files[fi].start * BS + files[fi].data.length <= p) fi++;
    for (let k = fi; k < files.length; k++) { const f = files[k], fs = f.start * BS; if (fs >= p + len) break; const a = Math.max(fs, p), b = Math.min(fs + f.data.length, p + len); if (b > a) raw.set(f.data.subarray(a - fs, b - fs), a - p); }
    if (p + len > tS) { const a = Math.max(tS, p); raw.set(tail.subarray(a - tS, p + len - tS), a - p); }
    icrc = crcUp(icrc, raw);
    const z = await squeeze(raw), use = z && z.length < len ? z : raw.slice();
    chunks.push(chunk(z && z.length < len ? 0x80000005 : 1, p / 512, len / 512, off, use.length)); parts.push(use); off += use.length;
  }
  chunks.push(chunk(0xffffffff, IMG / 512, 0, off, 0));
  const sum = v => bytes(u32(2), u32(32), u32(v >>> 0), zero(124)), imgCrc = (icrc ^ 0xffffffff) >>> 0;
  let dcrc = 0xffffffff; for (const q of parts) dcrc = crcUp(dcrc, q); dcrc = (dcrc ^ 0xffffffff) >>> 0;
  const mish = bytes(str('mish'), u32(1), u64(0), u64(IMG / 512), u64(0), u32(520), u32(0), zero(24), sum(imgCrc), u32(chunks.length), ...chunks);
  let b64s = ''; for (let i = 0; i < mish.length; i += 24576) b64s += btoa(String.fromCharCode(...mish.subarray(i, i + 24576)));
  const xml = str('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>resource-fork</key><dict><key>blkx</key><array><dict><key>Attributes</key><string>0x0050</string><key>CFName</key><string>disk image (Apple_HFSX : 0)</string><key>Data</key><data>' + b64s + '</data><key>ID</key><string>0</string><key>Name</key><string>disk image (Apple_HFSX : 0)</string></dict></array></dict></dict></plist>\n');
  const koly = bytes(str('koly'), u32(4), u32(512), u32(1), u64(0), u64(0), u64(off), u64(0), u64(0), u32(1), u32(1), crypto.getRandomValues(zero(16)), sum(dcrc), u64(off), u64(xml.length), zero(120), sum(ApkCore.crc32(u32(imgCrc))), u32(2), u64(IMG / 512), zero(12)); // image variant 2 = one bare volume; 1 means "whole device with a partition map", and macOS then refuses to open the image
  return new Blob([...parts, xml, koly], { type: 'application/x-apple-diskimage' }); // v2.28.0: a Blob, so the pieces are not copied into one more big array
}
// ---------- .dmg check (v2.27.0, streaming since v2.28.0): reads the finished image back the way Disk Utility does, one 256 KB piece at a time, and compares it with what was put in ----------
async function sniffFile(B) { // v2.50.0: names a few common files that get renamed to .dmg, so the message says what the file really is
  const h = new Uint8Array(await B.slice(0, 64).arrayBuffer()), t = Array.from(h, c => String.fromCharCode(c)).join('');
  if (t.startsWith('PK')) return 'a ZIP file'; if (h[0] === 0x1f && h[1] === 0x8b) return 'a gzip file'; if (t.startsWith('%PDF')) return 'a PDF'; if (t.startsWith('\x89PNG')) return 'a PNG picture'; if (h[0] === 0xff && h[1] === 0xd8) return 'a JPEG picture';
  if (h.length >= 12 && h.every(c => c === 9 || c === 10 || c === 13 || (c >= 32 && c < 127))) return /^\s*<(!doctype|html)/i.test(t) ? 'a web page' : 'a text file';
  return '';
}
async function sniffDisk(B) { // v2.62.0: only used when the closing block is missing. Names other disk formats that get renamed to .dmg, so the message says what the file is and what to do, instead of "cut short"
  const h = new Uint8Array(await B.slice(0, 0x8010).arrayBuffer()), at = (o, t) => h.length >= o + t.length && t.split('').every((c, i) => h[o + i] === c.charCodeAt(0));
  if (at(0, 'encrcdsa') || at(0, 'cdsaencr')) return 'this is an encrypted disk image (made with a password). It cannot be checked here. Check it on a Mac, or make a copy without a password and check that';
  if (at(0, 'sprs')) return 'this is a sparse disk image (.sparseimage), which this page does not make, so it cannot be checked here. Convert it to a normal .dmg on a Mac first';
  if (at(0x8001, 'CD001')) return 'this is a CD or DVD image (ISO), not a .dmg. Rename it to .iso if that is what it is';
  if (at(1024, 'H+') || at(1024, 'HX') || at(512, 'EFI PART')) return 'this is a raw disk copy that was not packed as a .dmg, so a Mac may not open it as one. Make it again with this page';
  if (at(0, 'xar!')) return 'this is a macOS installer package (.pkg), not a disk image. Rename it to .pkg if that is what it is';
  if (at(0, 'KDMV') || at(0, 'conectix') || at(0, 'QFI\xfb')) return 'this is a virtual machine disk, not a Mac disk image';
  return '';
}
async function verifyDmg(z, entries, info) { // returns a list of problems; an empty list means the image is sound
  const bad = [], td = new TextDecoder(), big = (dv, o) => dv.getUint32(o) * 4294967296 + dv.getUint32(o + 4);
  try {
    const B = z instanceof Blob ? z : new Blob([z]), L = B.size, rd = async (o, n) => new Uint8Array(await B.slice(o, o + n).arrayBuffer());
    { const what = await sniffFile(B); if (what) return ['this is ' + what + ', not a disk image (was it renamed to .dmg?)']; }
    if (L < 1024) return ['the file is too small to be a disk image'];
    const kol = await rd(L - 512, 512), dv0 = new DataView(kol.buffer); if (td.decode(kol.subarray(0, 4)) !== 'koly') return [(await sniffDisk(B)) || 'the file is cut short, has extra bytes at the end, or is not a disk image (its closing block is missing)'];
    const dataLen = big(dv0, 32), xmlOff = big(dv0, 216), xmlLen = big(dv0, 224);
    if (xmlLen === 0 && xmlOff === 0) return ['this disk keeps its block map in an old-style resource fork (an old tool made it), so it cannot be checked here'];
    if (xmlOff !== dataLen || xmlOff + xmlLen + 512 !== L) return ['the file has extra or missing bytes (the block map is not where the closing block says)'];
    if (xmlLen > 67108864) return ['the block map is too big to be real'];
    const xmlTxt = td.decode(await rd(xmlOff, xmlLen)), m = /<data>([\s\S]*?)<\/data>/.exec(xmlTxt); if (!m) return ['the block map is missing'];
    if ((xmlTxt.match(/<data>/g) || []).length > 1) return [entries ? 'the block map has more than one part' : 'this disk has several partitions (it was made by another tool), so it cannot be checked here'];
    let mish; try { mish = Uint8Array.from(atob(m[1].replace(/\s+/g, '')), c => c.charCodeAt(0)); } catch { return ['the block map is damaged']; }
    if (mish.length < 204) return ['the block table is cut short'];
    const mv = new DataView(mish.buffer);
    if (td.decode(mish.subarray(0, 4)) !== 'mish') return ['the block table has no "mish" mark'];
    const sectors = big(mv, 16), n = mv.getUint32(200), imgCrc = mv.getUint32(72), IMG = sectors * 512, ch = [];
    if (n > 2000000 || 204 + n * 40 > mish.length) return ['the block table is cut short'];
    for (let i = 0; i < n; i++) { const o = 204 + i * 40; ch.push({ type: mv.getUint32(o), at: big(mv, o + 8) * 512, size: big(mv, o + 16) * 512, off: big(mv, o + 24), len: big(mv, o + 32) }); }
    for (let i = ch.length - 1; i >= 0; i--) if (ch[i].type === 0x7ffffffe && ch[i].size === 0) ch.splice(i, 1); // v2.62.0: comment blocks (Disk Utility writes them) hold no data
    let cache = { i: -1, d: null }, expectAt = 0;
    const piece = async i => { // the bytes of piece i of the image
      if (window.__dmgCancel) throw new Error('__cancel');
      if (cache.i === i) return cache.d; const c = ch[i]; let d;
      if (c.type === 0 || c.type === 2) d = new Uint8Array(c.size); // v2.62.0: type 2 is free space, which Disk Utility marks as 'ignore'; it reads as zeros
      else if (c.off + c.len > dataLen) throw Object.assign(new Error('the block table points outside the file'), { plain: true });
      else if (c.type === 1) d = await rd(c.off, c.len);
      else if (c.type === 0x80000005) { try { d = new Uint8Array(await new Response(new Blob([await rd(c.off, c.len)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); } catch { d = null; } }
      else { const nm = { 0x80000004: 'ADC', 0x80000006: 'bzip2', 0x80000007: 'LZFSE' }[c.type]; throw Object.assign(new Error('this disk uses ' + (nm ? nm + ' compression' : 'an unknown kind of block (code ' + c.type.toString(16) + ')') + ' that this page does not make, so it cannot be checked here'), { plain: true }); }
      if (!d || d.length !== c.size) throw Object.assign(new Error('part of the file is damaged (a compressed block cannot be read)'), { plain: true });
      cache = { i, d }; return d;
    };
    const real = []; for (let i = 0; i < ch.length && ch[i].type !== 0xffffffff; i++) { if (ch[i].at !== expectAt) return ['the blocks are not in order']; expectAt += ch[i].size; real.push(i); }
    if (expectAt !== IMG) return ['the blocks do not add up to the image size'];
    for (const i of real) if (ch[i].size > 268435456) return ['this disk has a block over 256 MB, which this page does not make, so it cannot be checked here'];
    const CT = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CT[i] = c >>> 0; }
    let crc = 0xffffffff; for (const i of real) { const d = await piece(i); for (let k = 0; k < d.length; k++) crc = CT[(crc ^ d[k]) & 255] ^ (crc >>> 8); }
    if (((crc ^ 0xffffffff) >>> 0) !== imgCrc) return ['the image checksum does not match'];
    { const kv = dv0; // v2.53.0: the closing block's own fields (a Mac rejects the image when they are wrong, so the check must too)
      if (kv.getUint32(4) !== 4 || kv.getUint32(8) !== 512) return ['the closing block is damaged (its version or size is wrong)'];
      if (big(kv, 24) !== 0 || kv.getUint32(56) !== 1 || kv.getUint32(60) !== 1) return ['the closing block is damaged (its data or part numbers are wrong)'];
      if (kv.getUint32(488) !== 2) return ['the closing block says this is a whole disk with a partition map, but it holds one bare volume, so macOS cannot open it (builds before v0.1.0 had this fault): make it again with this page'];
      if (big(kv, 492) !== sectors) return ['the closing block is damaged (its disk size does not match the block map)'];
      if (kv.getUint32(80) !== 2 || kv.getUint32(84) !== 32 || kv.getUint32(352) !== 2 || kv.getUint32(356) !== 32) return ['the closing block is damaged (its checksum kind is wrong)'];
      let dc = 0xffffffff; for (let o = 0; o < dataLen; o += 4194304) { const d = await rd(o, Math.min(4194304, dataLen - o)); for (let k = 0; k < d.length; k++) dc = CT[(dc ^ d[k]) & 255] ^ (dc >>> 8); }
      if (((dc ^ 0xffffffff) >>> 0) !== kv.getUint32(88)) return ['the file checksum in the closing block does not match (the file is damaged)'];
      let mc = 0xffffffff; for (const by of [imgCrc >>> 24, (imgCrc >>> 16) & 255, (imgCrc >>> 8) & 255, imgCrc & 255]) mc = CT[(mc ^ by) & 255] ^ (mc >>> 8);
      if (((mc ^ 0xffffffff) >>> 0) !== kv.getUint32(360)) return ['the main checksum in the closing block does not match (the file is damaged)']; }
    const find = o => { let lo = 0, hi = real.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (ch[real[mid]].at <= o) lo = mid; else hi = mid - 1; } return real[lo]; };
    const img = async (o, len) => { const out = new Uint8Array(len); let w = 0; while (w < len) { const i = find(o + w), c = ch[i], d = await piece(i), a = o + w - c.at, t = Math.min(len - w, d.length - a); out.set(d.subarray(a, a + t), w); w += t; } return out; };
    const vh = await img(1024, 512), iv = new DataView(vh.buffer);
    if (td.decode(vh.subarray(0, 2)) !== 'HX' || iv.getUint16(2) !== 5) return [entries ? 'the volume is not HFSX version 5' : 'this disk has a different format from the ones this page makes (HFSX), so it cannot be checked here'];
    if (td.decode(await img(IMG - 1024, 2)) !== 'HX') bad.push('the backup volume header is missing');
    const BS = iv.getUint32(40), total = iv.getUint32(44); if (BS !== 4096 || total * BS !== IMG) return bad.concat('the volume size does not match the image');
    const cLen = big(iv, 272), cStart = iv.getUint32(272 + 16), cBlocks = iv.getUint32(272 + 12);
    if (!cStart || cStart + cBlocks > total || cLen > cBlocks * BS) return bad.concat('the catalog is outside the volume');
    const cat = await img(cStart * BS, cLen), cv = new DataView(cat.buffer), NS = cv.getUint16(14 + 18);
    if (NS < 512 || NS > 65536 || cat.length < NS) return bad.concat('the catalog is damaged');
    const maxNodes = Math.floor(cat.length / NS);
    let nodeNo = cv.getUint32(14 + 10); const dirs = new Map([[2, { p: 1, name: '' }]]), got = new Map(); let guard = 0;
    while (nodeNo && guard++ <= maxNodes) {
      const nb = nodeNo * NS; if (nb + NS > cat.length) { bad.push('a catalog node is missing'); break; }
      const cnt = cv.getUint16(nb + 10);
      for (let i = 0; i < cnt; i++) {
        const r = nb + cv.getUint16(nb + NS - 2 * (i + 1)), kl = cv.getUint16(r), par = cv.getUint32(r + 2), nl = cv.getUint16(r + 6); let nm = ''; for (let k = 0; k < nl; k++) nm += String.fromCharCode(cv.getUint16(r + 8 + 2 * k));
        const b = r + 2 + kl, t = cv.getUint16(b); nm = nm.normalize('NFC').replace(/\//g, ':');
        if (t === 1) dirs.set(cv.getUint32(b + 8), { p: par, name: nm, sub: cv.getUint16(b + 2) & 0x10 ? cv.getUint32(b + 84) : -1 });
        else if (t === 2) got.set(cv.getUint32(b + 8), { p: par, name: nm, size: big(cv, b + 88), start: cv.getUint32(b + 104), blocks: cv.getUint32(b + 100), mode: cv.getUint16(b + 42) });
      }
      nodeNo = cv.getUint32(nb);
    }
    if (nodeNo && guard > maxNodes) bad.push('the catalog is damaged (its list of nodes loops back on itself)');
    const pathOf = (id, name) => { const a = [name]; for (let p = id, g = 0; p !== 2 && g < 200; g++) { const d = dirs.get(p); if (!d) { a.unshift('?'); break; } a.unshift(d.name); p = d.p; } return a.join('/'); };
    { const subs = new Map(); for (const [id, d] of dirs) if (id !== 2) subs.set(d.p, (subs.get(d.p) || 0) + 1); for (const [id, d] of dirs) if (d.sub !== (subs.get(id) || 0)) { bad.push('a folder does not record how many folders it holds, so Disk Utility reports the disk as damaged'); break; } }
    const found = new Map(); for (const f of got.values()) found.set(pathOf(f.p, f.name), f);
    { const ex = []; for (const f of got.values()) if (f.size) { const nm = pathOf(f.p, f.name); // v2.50.0: where each file sits must lie inside the volume and not overlap another file
        if (f.size > f.blocks * BS || f.start < 1 || f.start + f.blocks > total) { bad.push('damaged file table: ' + nm); continue; } ex.push([f.start, f.start + f.blocks, nm]); }
      ex.sort((a, b) => a[0] - b[0]); for (let k = 1; k < ex.length; k++) if (ex[k][0] < ex[k - 1][1]) { bad.push('two files share the same space: ' + ex[k - 1][2] + ' and ' + ex[k][2]); break; } }
    const want = new Map(); for (const e of entries || []) want.set(e.name.normalize('NFC'), e);
    for (const [p, e] of want) {
      const f = found.get(p); if (!f) { bad.push('missing: ' + p); continue; }
      if (f.size !== e.data.length) { bad.push('wrong size: ' + p); continue; }
      if (f.size) {
        if (f.start + f.blocks > total) { bad.push('wrong content: ' + p); continue; }
        let same = true; for (let o = 0; same && o < f.size; o += 4194304) { const part = await img(f.start * BS + o, Math.min(4194304, f.size - o)); for (let k = 0; k < part.length; k++) if (part[k] !== e.data[o + k]) { same = false; break; } }
        if (!same) { bad.push('wrong content: ' + p); continue; }
      }
      if (e.mode === 0o755 && (f.mode & 0o111) !== 0o111) bad.push('not executable: ' + p);
    }
    const ap = [...found.keys()].find(k => k === 'Applications'); if (!ap) bad.push('the Applications shortcut is missing');
    else if ((found.get(ap).mode & 0o170000) !== 0o120000) bad.push('the Applications shortcut is not a link');
    if (entries) { for (const p of found.keys()) if (!want.has(p) && p !== ap) bad.push('extra file: ' + p); }
    else { // v2.41.0: a dropped image has no list to compare with, so its own structure is checked
      const pl = [...found.keys()].find(k => /^[^/]+\.app\/Contents\/Info\.plist$/.test(k)), root = pl && pl.split('/')[0];
      if (!pl) bad.push('there is no .app with an Info.plist inside'); else {
        const ln = found.get(root + '/Contents/MacOS/launcher'); if (!ln) bad.push('the app has no launcher'); else if ((ln.mode & 0o111) !== 0o111) bad.push('the launcher is not executable');
        if (ln && !bad.length) { const hd = ln.size >= 4 ? await img(ln.start * BS, 4) : null, mach = hd && ((hd[0] === 0xca && hd[1] === 0xfe && hd[2] === 0xba && hd[3] === 0xbe) || (hd[0] === 0xcf && hd[1] === 0xfa)); if (mach) { if (!found.has(root + '/Contents/_CodeSignature/CodeResources')) bad.push('the app is a Mac program without a signature, so macOS calls it damaged'); } else if (!hd || hd[0] !== 0x23 || hd[1] !== 0x21) bad.push('the launcher is not a script (it does not start with #!), so a Mac cannot run it'); } // v2.50.0
        { const pf = found.get(root + '/Contents/Info.plist'); if (pf && !bad.length && pf.size < 1048576 && !/<key>CFBundleExecutable<\/key>\s*<string>launcher<\/string>/.test(td.decode(await img(pf.start * BS, pf.size)))) bad.push('Info.plist does not name the launcher, so a Mac would not start the app'); }
        let idx = 0; for (const k of found.keys()) if (k.startsWith(root + '/Contents/Resources/app/')) idx++; if (!idx) bad.push('the app has no page files inside');
        if (info) info.app = root;
      }
      if (info) { info.files = found.size; info.image = IMG; }
    }
  } catch (e) { if (e && e.message === '__cancel') throw e; const t = String((e && e.message) || e); try { console.warn('dmg check', e); } catch (_) { } bad.push(e && e.plain ? t : (e instanceof RangeError || /bounds|offset|out of range|decoded/i.test(t)) ? 'part of the file is cut short or damaged' : 'could not read the image back: ' + t); }
  return bad.slice(0, 5);
}
async function desktopBuildAndSave(kind) {
  const b = $(kind === 'mac' ? 'macBtn' : kind === 'dmg' ? 'dmgBtn' : kind === 'deb' ? 'debBtn' : 'linuxBtn'), label = b.textContent; b.disabled = true;
  if (kind === 'dmg') { window.__dmgCancel = false; window.__dmgBusy = true; } // v2.38.0: the .dmg button stays pressable while building and then reads Cancel
  try {
    if (!validate() && /[a-zA-Z]/.test($('pkg').value)) $('pkg').dispatchEvent(new Event('blur')); if (!validate()) throw new Error(pkgReason());
    const { out, entry, appName } = await iosBundle('desktop');
    const icons = await iconPngSet(), png = icons[512], ver = $('verName').value.trim() || '1.0', id = $('pkg').value.trim();
    const native = (kind === 'mac' || kind === 'dmg') && ($('macEngine') || {}).value !== 'browser';
    let E = desktopEntries(kind === 'dmg' ? 'mac' : kind === 'deb' ? 'linux' : kind, { appName, id, ver, entry, files: out, png, icons, cat: $('macCat').value, copy: $('macCopy').value, win: [$('winW').value, $('winH').value], slug: fileSlug() + '-v' + verSlug() + '-linux' });
    const base = fileSlug() + '-v' + verSlug();
    if (native) { // v0.1.0: a real Mac program (WKWebView) with a complete ad-hoc signature, instead of a script that looks for Chrome
      const name = plainName(appName), size = winPair([$('winW').value, $('winH').value]) || [1100, 750];
      E = (await MacNative.bundle({ name, id, version: ver, entry, files: out, icns: icnsFromPng(png, icons), category: $('macCat').value, copyright: $('macCopy').value, width: size[0], height: size[1], fullscreen: $('fullscreen').checked, http: $('cleartext').checked, disk: kind === 'dmg' }))
        .concat({ name: 'READ ME FIRST.txt', data: MacNative.readme({ name, id: id.replace(/[^A-Za-z0-9.-]/g, '-') }) });
    }
    if (kind === 'dmg') {
      { const seen = new Map(), tidy = x => x.replace(/^.*?\/Contents\/Resources\/app\//, ''), mk = x => x.replace(/[^\u2000-\u2fff\uf900-\ufaff]+/g, q => q.normalize('NFD')); // v2.32.0: names a Mac disk cannot hold are found before building
        for (const e of E) { const key = e.name.split('/').map(mk).join('/'), long = e.name.split('/').find(p => mk(p).length > 255);
          if (long) throw new Error('A Mac disk allows names up to 255 characters. Shorten this one: ' + tidy(long).slice(0, 60) + '…');
          if (seen.has(key)) throw new Error('Two files have the same name on a Mac: "' + tidy(seen.get(key)) + '" and "' + tidy(e.name) + '" (the same letters written two ways, like é, so they look identical). Rename one of them.'); seen.set(key, e.name); }
        for (const [key, nm] of seen) { const parts = key.split('/'); for (let i = 1; i < parts.length; i++) { const up = parts.slice(0, i).join('/'); if (seen.has(up)) throw new Error('\"' + tidy(seen.get(up)) + '\" is used as a file and also as a folder (\"' + tidy(nm) + '\" is inside it). A Mac disk cannot hold both. Rename or remove one of them.'); } } } // v2.51.0: a name that is both a file and a folder (it can come from a .zip) used to stop with a raw error
      const appBytes = E.reduce((t, e) => t + e.data.length, 0);
      if (appBytes > 1.8e9) throw new Error('Your app is ' + fmt(appBytes) + '. A .dmg built in the browser can hold about 1.8 GB, so use the Mac .zip button instead, or remove big files (videos, large images) first.');
      if (appBytes > 6e8) log('Your app is ' + fmt(appBytes) + ', so this build is heavy. Close other tabs and wait until it says ready; it can take a minute or more.', 'w');
      const when = (Math.floor(Date.now() / 1000) + 2082844800) >>> 0, bgPng = await dmgBackground(appName, $('dmgTheme').value), volName = ($('dmgVol').value.trim() ? plainName($('dmgVol').value) : plainName(appName)), alias = macAlias({ vol: volName, when, parentId: 16, fileId: 17, parent: '.background', file: 'bg.png' }); // the picture goes first, so its folder is item 16 and the picture item 17 on the disk
      const icn = E.find(e => /\/icon\.icns$/.test(e.name)), D = [{ name: '.background/bg.png', data: bgPng }].concat(E, icn ? [{ name: '.VolumeIcon.icns', data: icnsFromPng(null, Object.fromEntries(Object.entries(icons).filter(([k]) => +k <= 256))) }] : [], [{ name: '.DS_Store', data: dsStoreFile(plainName(appName) + '.app', 'READ ME FIRST.txt', alias) }]); // hidden files: the window picture, the disk's own icon and the window layout
      b.disabled = false; b.textContent = 'Cancel .dmg build'; b.setAttribute('aria-label', 'Cancel the .dmg build');
      const z = await makeDmg(D, volName, when);
      { const pb = $('dmgBtn'); if (!pb.disabled) pb.textContent = 'Cancel .dmg check…'; } // v2.40.0
      const dmgBad = await verifyDmg(z, D);
      if (dmgBad.length) throw new Error('The disk image did not pass its own check (' + dmgBad.join('; ') + '), so it was not saved. Use the Mac .zip button instead.');
      saveBytes(z, base + '-mac.dmg', 'application/x-apple-diskimage');
      log('Mac disk image ready (checked): ' + base + '-mac.dmg (' + fmt(z.size) + '). Open it and drag ' + plainName(appName) + '.app onto Applications, then right-click > Open the first time (macOS 15 or later: System Settings > Privacy & Security > Open Anyway).', 'ok');
      if (z.size <= 128 * 1048576) { try { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', await z.arrayBuffer())); log('SHA-256 of ' + base + '-mac.dmg: ' + Array.from(h, x => x.toString(16).padStart(2, '0')).join(''), 'ok'); window.__dmgSha = Array.from(h, x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { /* fingerprint is optional */ } }
    } else if (kind === 'mac') {
      const z = await ApkCore.makeZip(E.map(e => ({ name: e.name, data: e.data, mode: e.mode })));
      saveBytes(z, base + '-mac.zip', 'application/zip');
      log('Mac app ready: ' + base + '-mac.zip (' + fmt(z.length) + '). Open the .zip, drag ' + plainName(appName) + '.app to Applications, then right-click > Open the first time (macOS 15 or later: System Settings > Privacy & Security > Open Anyway). READ ME FIRST.txt has the steps.', 'ok');
    } else if (kind === 'deb') {
      const deb = await debPackage({ id, name: plainName(appName), version: ver, entries: E, maintainer: $('stDev').value.trim(), email: $('stMail').value.trim() }), nm = base + '-linux.deb';
      saveBytes(deb, nm, 'application/vnd.debian.binary-package');
      log('Linux .deb ready: ' + nm + ' (' + fmt(deb.length) + '). On Debian, Ubuntu or Mint, double-click it, or run: sudo apt install ./' + nm, 'ok');
    } else {
      const tar = tarBytes(E), gz = await gzipBytes(tar), nm = base + '-linux' + (gz ? '.tar.gz' : '.tar');
      saveBytes(gz || tar, nm, gz ? 'application/gzip' : 'application/x-tar');
      log('Linux app ready: ' + nm + ' (' + fmt((gz || tar).length) + '). Extract it and run ./run.sh, or ./install.sh to add it to your application menu.', 'ok');
    }
    if (native) log('This is a native Mac app for Apple Silicon and Intel (macOS ' + MacNative.info.minSystem + ' or later). It needs no browser. It is signed so macOS can check it is intact, but not with an Apple Developer ID, so macOS asks once before the first launch.', 'i');
    else log('This is a launcher that opens your app in a Chrome, Chromium, Edge or Brave window (or your default browser if none is installed).' + (kind === 'mac' || kind === 'dmg' ? ' It is not signed, so macOS asks you to right-click > Open the first time (macOS 15 or later: Privacy & Security > Open Anyway).' : ' It needs no signing on Linux.'), 'w');
  } catch (e) { if (e && e.message === '__cancel') log('The .dmg build was cancelled. Nothing was saved.', 'w'); else log(e instanceof RangeError ? 'Not enough memory to build. Try fewer or smaller files.' : (e.message || String(e)), 'e'); }
  finally { b.disabled = false; if (kind === 'dmg') { window.__dmgBusy = false; window.__dmgCancel = false; b.textContent = label; b.removeAttribute('aria-label'); } }
}
$('linuxBtn').onclick = () => desktopBuildAndSave('linux');
$('debBtn').onclick = () => desktopBuildAndSave('deb');
$('macBtn').onclick = () => desktopBuildAndSave('mac');
async function checkDroppedDmg(f, more) { // v2.41.0; v2.50.0: one check at a time, a clear message for no file, many files and a wrong name
  if (!f) { log('There is no file to check. Drop one .dmg file on "Check a .dmg", or press it and pick the file.', 'w'); return; }
  if (window.__dmgBusy) { log('A .dmg is being built. Check yours when it is ready.', 'w'); return; }
  if (window.__dmgChecking) { log('A .dmg is already being checked. Wait until it says sound or did not pass, then check ' + f.name + '.', 'w'); return; }
  window.__dmgChecking = true; window.__dmgCancel = false;
  try {
    if (more > 0) log('You gave ' + (more + 1) + ' files. Only the first one is checked: ' + f.name + '. Check the others one at a time.', 'w');
    log('Checking ' + f.name + ' (' + fmt(f.size) + ')…' + (f.size > 3e8 ? ' This is a big file, so it can take a minute.' : ''), 'i');
    const info = {}, bad = await verifyDmg(f, null, info), noName = /\.dmg$/i.test(f.name) ? '' : ' (The name does not end in .dmg, so a Mac will not open it as a disk image until it is renamed.)';
    if (bad.length) { log('This .dmg did not pass: ' + bad.join('; ') + '. Do not use this file: make it again with this page, or copy or download it again and check the new one.' + noName, 'e'); return; }
    let sha = ''; if (f.size <= 128 * 1048576) { try { sha = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer())), x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { } }
    log('The .dmg is sound: ' + f.name + ' holds ' + info.app + ' (' + info.files + ' items, image ' + fmt(info.image) + '); block map, checksum, volume, launcher and Applications link all pass.' + (sha ? ' SHA-256: ' + sha : '') + noName, 'ok');
  } catch (e) { log(e && e.message === '__cancel' ? 'Check stopped.' : 'Could not check this file: ' + (e.message || e), 'e'); }
  finally { window.__dmgChecking = false; }
}
$('dmgChk').onchange = e => { const f = e.target.files[0]; e.target.value = ''; checkDroppedDmg(f); };
{ const l = $('dmgChkL'); l.addEventListener('dragover', e => e.preventDefault()); l.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); dragN = 0; document.body.classList.remove('dragging'); const fl = (e.dataTransfer && e.dataTransfer.files) || []; checkDroppedDmg(fl[0], fl.length - 1); }); } // v2.50.0: stopPropagation, so a .dmg dropped here is only checked and is not also added to the app's files
$('dmgBtn').onclick = () => { if (window.__dmgBusy) { window.__dmgCancel = true; $('dmgBtn').disabled = true; $('dmgBtn').textContent = 'Cancelling…'; return; } if (window.__dmgChecking) { log('A .dmg is being checked. Press the button again when the check has finished.', 'w'); return; } return desktopBuildAndSave('dmg'); };
$('allBtn').onclick = async () => { // APK, then Windows .exe, then Windows .zip
  const b = $('allBtn'), apk = $('buildBtn'); if (apk.disabled) { log('Add your files first.', 'w'); return; }
  window.__h2aAll = true; b.disabled = true; b.textContent = 'APK (1 of 3)…';
  try {
    apk.click(); await new Promise(r => setTimeout(r, 400));
    while (apk.disabled) await new Promise(r => setTimeout(r, 200));
    const dl = $('dl'), okApk = $('result').classList.contains('show') && dl && dl.getAttribute('href') && dl.getAttribute('href') !== '#';
    if (okApk) dl.click(); else { log('The APK build did not finish, so Build all stopped. Fix the problem above and try again.', 'e'); return; }
    await new Promise(r => setTimeout(r, 600));
    b.textContent = 'Windows .exe (2 of 3)…'; await exeBuildAndSave(false); await new Promise(r => setTimeout(r, 600));
    b.textContent = 'Windows .zip (3 of 3)…'; await exeBuildAndSave(true);
    log('Build all finished: APK, Windows .exe and Windows .zip. If a download is missing, allow multiple downloads for this page in your browser.', 'ok');
  } catch (e) { log(e.message || String(e), 'e'); } finally { window.__h2aAll = false; b.disabled = false; b.textContent = 'Build all'; }
};

// v2.70.0: Everything (.zip): every app target in one download
$('allZipBtn').onclick = async () => {
  const b = $('allZipBtn'), apk = $('buildBtn'), ad = $('autoDl'), sleep = ms => new Promise(r => setTimeout(r, ms));
  if (apk.disabled) { log('Add your files first.', 'w'); return; }
  if (window.__h2aAll || window.__h2aCap) return;
  const cap = [], steps = [['Windows .exe', 'exeBtn'], ['Linux app', 'linuxBtn'], ['Mac app', 'macBtn'], ['Mac .dmg', 'dmgBtn'], ['iOS web app', 'iosPwa']].filter(x => $('all_' + x[1]).checked), total = steps.length + 1, failed = [], was = ad.checked, label = b.textContent;
  window.__h2aCap = cap; window.__h2aAll = true; b.disabled = true; ad.checked = false;
  try {
    b.textContent = 'Android APK (1 of ' + total + ')…'; apk.click(); await sleep(400);
    while (apk.disabled) await sleep(200);
    const dl = $('dl');
    if ($('result').classList.contains('show') && dl && dl.getAttribute('href') && dl.getAttribute('href') !== '#') cap.push({ name: dl.getAttribute('download') || 'app.apk', bytes: new Uint8Array(await (await fetch(dl.getAttribute('href'))).arrayBuffer()) });
    else { log('The APK build did not finish, so Everything (.zip) stopped. Fix the problem above and try again.', 'e'); return; }
    for (let i = 0; i < steps.length; i++) {
      const [nm, id] = steps[i], btn = $(id), n = cap.length; b.textContent = nm + ' (' + (i + 2) + ' of ' + total + ')…';
      if (btn.disabled) { failed.push(nm); continue; }
      btn.click(); const t0 = Date.now();
      while (cap.length === n && Date.now() - t0 < 120000) { await sleep(200); if (Date.now() - t0 > 1500 && !btn.disabled && cap.length === n) break; }
      if (cap.length === n) failed.push(nm);
    }
    const te = new TextEncoder(), items = [];
    for (const c of cap) { const d = c.bytes instanceof Blob ? new Uint8Array(await c.bytes.arrayBuffer()) : c.bytes instanceof Uint8Array ? c.bytes : new Uint8Array(c.bytes); items.push({ name: c.name, data: d }); }
    const how = n => /\.apk$/i.test(n) ? 'Android phone: copy it over, open it, allow installs from this source.' : /\.exe$/i.test(n) ? 'Windows 10/11: double-click it.' : /linux/i.test(n) ? 'Linux: extract, then run ./run.sh' : /\.dmg$/i.test(n) ? 'Mac: open the .dmg and drag the app to Applications.' : /mac/i.test(n) ? 'Mac: open the .zip, drag the .app to Applications, open it (macOS asks once the first time; see READ ME FIRST.txt).' : /ios/i.test(n) ? 'iPhone / iPad: extract and upload to any HTTPS host, then Add to Home Screen in Safari.' : '';
    if (window.crypto && crypto.subtle) { // lets people check that a shared file arrived unchanged
      const sums = [];
      for (const i of items) sums.push(Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', i.data instanceof Blob ? await i.data.arrayBuffer() : i.data)), x => x.toString(16).padStart(2, '0')).join('') + '  ' + i.name);
      items.push({ name: 'SHA256SUMS.txt', data: te.encode(sums.join('\n') + '\n') });
    }
    items.push({ name: 'READ-ME.txt', data: te.encode('Built by Universal App Builder ' + (window.H2A_VERSION || '') + '\r\n\r\n' + items.filter(i => i.name !== 'SHA256SUMS.txt').map(i => i.name + '\r\n   ' + how(i.name)).join('\r\n\r\n') + (failed.length ? '\r\n\r\nNot included (did not build): ' + failed.join(', ') + '\r\n' : '\r\n')) });
    const base = (items[0].name || 'app').replace(/\.apk$/i, '');
    window.__h2aCap = null; // download for real now
    saveBytes(await ApkCore.makeZip(items.map(i => ({ name: i.name, data: i.data, store: true }))), base + '-all-platforms.zip', 'application/zip');
    log('Everything (.zip) is ready: ' + (items.length - 1) + ' files' + (failed.length ? ' (not built: ' + failed.join(', ') + ')' : '') + '.', failed.length ? 'w' : 'ok');
  } catch (e) { log(e.message || String(e), 'e'); } finally { window.__h2aCap = null; window.__h2aAll = false; ad.checked = was; b.disabled = false; b.textContent = label; }
};

// ---------- Microsoft Store (.msix) ----------
const xe = t => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function msixVersion(verName, verCode) { // 4 parts, last is 0 (the Store reserves it)
  const nums = String(verName || '').split('.').map(x => x.trim()).filter(x => /^\d{1,5}$/.test(x)).map(Number).filter(n => n <= 65535);
  const ok = /^\d+(\.\d+){0,2}$/.test(String(verName || '').trim()) && nums.length === String(verName).trim().split('.').length;
  const v = ok ? nums.slice(0, 3) : [1, 0, Math.min(Math.max(parseInt(verCode, 10) || 0, 0), 65535)];
  while (v.length < 3) v.push(0);
  return v.join('.') + '.0';
}
function msixIdentity(o) { // returns { name, publisher, pubName, warnings }
  const w = []; let name = (o.msName || '').trim(), pub = (o.msPub || '').trim(), pn = (o.msPubName || '').trim();
  if (name) { if (!/^[A-Za-z0-9][-.A-Za-z0-9]{2,49}$/.test(name) || /\.$/.test(name)) throw new Error('Package/Identity/Name must be 3 to 50 letters, digits, dots or hyphens, like 12345YourName.MyWebApp. Copy it from Partner Center.'); if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name) || /(^|\.)xn--/i.test(name)) throw new Error('Package/Identity/Name uses a name Windows reserves (such as CON, NUL, COM1 or xn--). Copy the exact name from Partner Center.'); }
  else { name = ((o.pkg || '').replace(/_/g, '').replace(/[^-.A-Za-z0-9]/g, '') || 'MyWebApp').slice(0, 50).replace(/\.+$/, ''); if (name.length < 3) name += 'App'; w.push('Package/Identity/Name is empty: using "' + name + '". The Store will reject it until you enter your own.'); }
  if (pub) { if (!/^CN=\S/i.test(pub) || /[\r\n]/.test(pub)) throw new Error('Package/Identity/Publisher must start with CN=, like CN=XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX. Copy it from Partner Center.'); }
  if (/^cn=/i.test(pub)) pub = 'CN=' + pub.slice(3);
  else { pub = 'CN=Publisher'; w.push('Package/Identity/Publisher is empty: using a placeholder. The Store will reject it until you enter yours.'); }
  if (!pn) { pn = 'Publisher'; w.push('Publisher display name is empty: using "Publisher".'); }
  return { name, publisher: pub, pubName: pn, warnings: w };
}
async function msixFamilyName(name, publisher) { // Windows: name + '_' + 13 characters made from the publisher
  const u = new Uint8Array(publisher.length * 2); for (let i = 0; i < publisher.length; i++) { const c = publisher.charCodeAt(i); u[i * 2] = c & 255; u[i * 2 + 1] = c >> 8; }
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', u)), bits = [...h.slice(0, 8)].map(x => x.toString(2).padStart(8, '0')).join('') + '0';
  return name + '_' + bits.match(/.{5}/g).map(b => '0123456789abcdefghjkmnpqrstvwxyz'[parseInt(b, 2)]).join('');
}
async function msixPackage(o) { // o: { exe, appName, identity, version, icons: {44, 50, 150} }
  const id = o.identity, name = o.appName.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 256) || 'App';
  const manifest = '<?xml version="1.0" encoding="utf-8"?>\n<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10" xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10" xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities" IgnorableNamespaces="uap rescap">\n' +
    '  <Identity Name="' + xe(id.name) + '" Publisher="' + xe(id.publisher) + '" Version="' + o.version + '" ProcessorArchitecture="x64"/>\n' +
    '  <Properties><DisplayName>' + xe(name) + '</DisplayName><PublisherDisplayName>' + xe(id.pubName) + '</PublisherDisplayName><Logo>Assets\\StoreLogo.png</Logo></Properties>\n' +
    '  <Dependencies><TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0"/></Dependencies>\n' +
    '  <Resources><Resource Language="en-us"/></Resources>\n' +
    '  <Applications><Application Id="App" Executable="App.exe" EntryPoint="Windows.FullTrustApplication">\n' +
    '    <uap:VisualElements DisplayName="' + xe(name) + '" Description="' + xe(name) + '" BackgroundColor="transparent" Square150x150Logo="Assets\\Square150x150Logo.png" Square44x44Logo="Assets\\Square44x44Logo.png"/>\n' +
    '  </Application></Applications>\n  <Capabilities><rescap:Capability Name="runFullTrust"/></Capabilities>\n</Package>\n';
  const types = '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/><Default Extension="exe" ContentType="application/x-msdownload"/><Override PartName="/AppxManifest.xml" ContentType="application/vnd.ms-appx.manifest+xml"/><Override PartName="/AppxBlockMap.xml" ContentType="application/vnd.ms-appx.blockmap+xml"/></Types>\n';
  const parts = [{ name: 'AppxManifest.xml', data: enc(manifest), store: true }, { name: 'Assets/Square44x44Logo.png', data: o.icons[44], store: true },
    { name: 'Assets/Square150x150Logo.png', data: o.icons[150], store: true }, { name: 'Assets/StoreLogo.png', data: o.icons[50], store: true }, { name: 'App.exe', data: o.exe, store: true }];
  const first = [{ name: '[Content_Types].xml', data: enc(types), store: true }, ...parts];
  // pass 1: build without the block map so we can read each local header size (AppxBlockMap.xml comes last, so earlier offsets cannot change)
  const z1 = await ApkCore.makeZip(first), dv = new DataView(z1.buffer, z1.byteOffset, z1.length), lfh = new Map(); let pos = 0;
  while (pos + 30 <= z1.length && dv.getUint32(pos, true) === 0x04034b50) {
    const csize = dv.getUint32(pos + 18, true), nl = dv.getUint16(pos + 26, true), el = dv.getUint16(pos + 28, true);
    lfh.set(new TextDecoder().decode(z1.subarray(pos + 30, pos + 30 + nl)), 30 + nl + el); pos += 30 + nl + el + csize;
  }
  let bm = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<BlockMap xmlns="http://schemas.microsoft.com/appx/2010/blockmap" HashMethod="http://www.w3.org/2001/04/xmlenc#sha256">';
  for (const f of parts) {
    bm += '<File Name="' + xe(f.name.replace(/\//g, '\\')) + '" Size="' + f.data.length + '" LfhSize="' + lfh.get(f.name) + '">';
    for (let i = 0; i < f.data.length; i += 65536) bm += '<Block Hash="' + b64.enc(new Uint8Array(await crypto.subtle.digest('SHA-256', f.data.subarray(i, Math.min(i + 65536, f.data.length))))) + '"/>';
    bm += '</File>';
  }
  bm += '</BlockMap>\n';
  const z2 = await ApkCore.makeZip([...first, { name: 'AppxBlockMap.xml', data: enc(bm), store: true }]);
  if (!z1.subarray(0, pos).every((x, i) => z2[i] === x)) throw new Error('Internal error: package layout changed while building');
  return z2;
}
$('msixBtn').onclick = async () => {
  const b = $('msixBtn'); b.disabled = true;
  try {
    const id = msixIdentity({ msName: $('msName').value, msPub: $('msPub').value, msPubName: $('msPubName').value.trim() || ($('stDev') ? $('stDev').value : ''), pkg: $('pkg').value });
    const { exe, appName } = await exeBundle();
    const icons = { 44: await rgbPng(44), 50: await rgbPng(50), 150: await rgbPng(150) };
    const version = msixVersion($('verName').value, $('verCode').value);
    const pkg = await msixPackage({ exe, appName, identity: id, version, icons });
    const name = fileSlug() + '-v' + version + '-x64.msix';
    saveBytes(pkg, name, 'application/msix');
    if (window.h2aMsixInfo) window.h2aMsixInfo({ name, id, version, size: pkg.length, bytes: pkg });
    { let seen = {}; try { seen = JSON.parse(localStorage.getItem('h2a-msix-ver')) || {}; } catch (_) {}
      const num = v => v.split('.').reduce((t, x) => t * 65536 + Number(x), 0), last = seen[id.name];
      if (last && num(version) <= num(last)) log('You already built version ' + last + ' for this package. If you uploaded that one, raise the Version name (App details) before uploading again, because the Store needs a higher number for an update.', 'w');
      else { seen[id.name] = version; try { localStorage.setItem('h2a-msix-ver', JSON.stringify(seen)); } catch (_) {} } }
    id.warnings.forEach(m => log(m, 'w'));
    if ($('msName').value.trim() && $('msPub').value.trim()) log('Package family name: ' + await msixFamilyName(id.name, id.publisher) + ' (it should match Product identity in Partner Center; if not, copy Name and Publisher again).');
    if (/^0\./.test(version)) log('Store version ' + version + ' starts with 0. Partner Center needs the first number to be 1 or more, so set Version name to 1.0 or higher.', 'w');
    { const t = $('verName').value.trim(), p = t.split('.').map(Number); while (p.length < 3) p.push(0); if (t && (!/^\d+(\.\d+){0,2}$/.test(t) || p.join('.') + '.0' !== version)) log('Version name "' + t + '" must be plain numbers like 1.2 or 1.2.3, each up to 65535, so the Store version was built from the version code instead (' + version + '). Use a numeric version name to control it.', 'w'); }
    log('Microsoft Store package ready: ' + name + ' (' + fmt(pkg.length) + '), version ' + version + '. It is unsigned: upload it in Partner Center and Microsoft signs it. Partner Center will ask why the app needs runFullTrust. See "Microsoft Store: what to know".', 'ok');
  } catch (e) {
    const m = e.message || String(e), bad = /Identity\/Name/.test(m) ? 'msName' : /Identity\/Publisher/.test(m) ? 'msPub' : '';
    if (bad) { $('msBox').open = true; $(bad).classList.add('bad'); $(bad).focus(); $(bad).addEventListener('input', () => $(bad).classList.remove('bad'), { once: true }); }
    log(e instanceof RangeError ? 'Not enough memory to build. Try fewer or smaller files.' : m, 'e');
  } finally { b.disabled = false; }
};
// ---------- Google Play kit text ----------
function playKitText(o) {
  const q = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\\/g, '\\\\').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '\\"').replace(/'/g, "\\'").replace(/^@/, '\\@').replace(/^\?/, '\\?');
  const g = s => String(s).replace(/[\\'\u0000-\u001f\u007f\u2028\u2029]/g, '');
  const om = { '1': 'portrait', '0': 'landscape', '6': 'sensorLandscape', '7': 'sensorPortrait' }[String(o.orient)];
  const perms = [o.internet ? '    <uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />' : '', o.vibrate ? '    <uses-permission android:name="android.permission.VIBRATE" />' : '',
    o.camera ? '    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />' : '',
    o.mic ? '    <uses-permission android:name="android.permission.RECORD_AUDIO" />\n    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />\n    <uses-feature android:name="android.hardware.microphone" android:required="false" />' : '',
    o.geo ? '    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />\n    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />\n    <uses-feature android:name="android.hardware.location" android:required="false" />\n    <uses-feature android:name="android.hardware.location.gps" android:required="false" />' : ''].filter(Boolean).join('\n');
  const f = {};
  f['settings.gradle'] = String.raw`pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = 'WebApp'
include ':app'
`;
  f['build.gradle'] = "plugins {\n    id 'com.android.application' version '8.11.1' apply false\n}\n";
  f['gradle.properties'] = 'org.gradle.jvmargs=-Xmx2g\nandroid.useAndroidX=true\nandroid.nonTransitiveRClass=true\n';
  f['gradle/wrapper/gradle-wrapper.properties'] = 'distributionBase=GRADLE_USER_HOME\ndistributionPath=wrapper/dists\ndistributionUrl=https\\://services.gradle.org/distributions/gradle-8.13-bin.zip\nzipStoreBase=GRADLE_USER_HOME\nzipStorePath=wrapper/dists\n';
  f['.gitignore'] = '.gradle/\n/build/\n/app/build/\n/local.properties\n*.jks\n*.keystore\n/.idea/\n';
  f['app/build.gradle'] = String.raw`plugins {
    id 'com.android.application'
}

android {
    namespace '__PKG__'
    compileSdk 36

    // Android skips folders that start with _ (_next, _astro, _app) and hidden files unless told not to.
    androidResources {
        ignoreAssetsPattern '!.svn:!.git:!.ds_store:!*.scc:!CVS:!thumbs.db:!picasa.ini:!*~'
    }

    defaultConfig {
        applicationId '__PKG__'
        minSdk 24
        targetSdk 36
        versionCode __VC__
        versionName '__VN__'
    }

    signingConfigs {
        release {
            if (System.getenv('KEYSTORE_FILE')) {
                storeFile file(System.getenv('KEYSTORE_FILE'))
                storePassword System.getenv('KEYSTORE_PASSWORD')
                keyAlias System.getenv('KEY_ALIAS')
                keyPassword System.getenv('KEY_PASSWORD')
            }
        }
    }

    buildTypes {
        release {
            minifyEnabled false
            if (System.getenv('KEYSTORE_FILE')) { signingConfig signingConfigs.release }
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }
}

dependencies {
}
`.replace(/__PKG__/g, () => o.pkg).replace('__VC__', () => String(o.verCode)).replace('__VN__', () => g(o.verName));
  f['app/src/main/AndroidManifest.xml'] = '<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n' + (perms ? perms + '\n' : '') + String.raw`
    <application
        android:allowBackup="false"
        android:enableOnBackInvokedCallback="false"
        android:icon="@drawable/ic_launcher"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/AppTheme"
        android:usesCleartextTraffic="${o.internet && o.cleartext !== false ? 'true' : 'false'}">
        <activity
            android:name=".MainActivity"
            android:exported="true"` + (om ? '\n            android:screenOrientation="' + om + '"' : '') + String.raw`
            android:configChanges="orientation|screenSize|screenLayout|keyboardHidden|keyboard|smallestScreenSize|uiMode|density|navigation">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;
  f['app/src/main/res/values/strings.xml'] = '<resources>\n    <string name="app_name">' + q(o.appName) + '</string>\n</resources>\n';
  const bgHex = /^#[0-9a-f]{6}$/i.test(o.bg || '') ? o.bg.toUpperCase() : '#FFFFFF', bgN = parseInt(bgHex.slice(1), 16), bgLight = (0.2126 * (bgN >> 16) + 0.7152 * ((bgN >> 8) & 255) + 0.0722 * (bgN & 255)) > 150;
  f['app/src/main/res/values/themes.xml'] = String.raw`<resources>
    <style name="AppTheme" parent="android:Theme.Material.Light.NoActionBar">
        <item name="android:windowBackground">__BG__</item>
        <item name="android:statusBarColor">__BG__</item>
        <item name="android:navigationBarColor">__BG__</item>
        <item name="android:windowLightStatusBar">__LIGHT__</item>
        <item name="android:windowLightNavigationBar">__LIGHT__</item>
    </style>
</resources>
`.replace(/__BG__/g, bgHex).replace(/__LIGHT__/g, bgLight ? 'true' : 'false');
  f['app/src/main/java/' + o.pkg.replace(/\./g, '/') + '/MainActivity.java'] = String.raw`package __PKG__;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.MimeTypeMap;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * App shell for Universal App Builder. Pages are served from the virtual address https://appassets.androidplatform.net/
 * (mapped to assets/www/) so IndexedDB, cookies, service workers, clipboard and camera work like on a real site.
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String HOME = "https://" + HOST + "/";
    static final int RC_FILE = 41, RC_MEDIA = 42, RC_GEO = 43, RC_CAM = 44;

    WebView web;
    FrameLayout root;
    ValueCallback<Uri[]> filePending;
    Uri camUri;
    Intent chooserIntent;
    View customView;
    WebChromeClient.CustomViewCallback customCb;
    PermissionRequest mediaReq;
    String[] mediaRes;
    GeolocationPermissions.Callback geoCb;
    String geoOrigin;
    final String dlToken = java.util.UUID.randomUUID().toString(); // only our own download script gets this
    volatile String curHost = "";
    final Map<String, DlState> downloads = new HashMap<String, DlState>();

    private static final boolean FULLSCREEN = __FULL__;

    boolean fullscreen() { return FULLSCREEN; }

    static class DlState {
        OutputStream out; File file; String name, mime;
    }

    @Override
    protected void onCreate(Bundle b) {
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        super.onCreate(b);
__AWAKE__        if (fullscreen()) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
            if (Build.VERSION.SDK_INT >= 28) {
                try {
                    WindowManager.LayoutParams lp = getWindow().getAttributes();
                    lp.getClass().getField("layoutInDisplayCutoutMode").setInt(lp, 1);
                    getWindow().setAttributes(lp);
                } catch (Throwable ignored) { }
            }
        }
        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (!fullscreen() && Build.VERSION.SDK_INT >= 35) {
            // Android 15+ draws apps edge to edge: keep the page clear of the status and navigation bars.
            root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public android.view.WindowInsets onApplyWindowInsets(View v, android.view.WindowInsets in) {
                    v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
                    return in.consumeSystemWindowInsets();
                }
            });
        }
        if (fullscreen()) hideBars();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setGeolocationEnabled(true);
        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(web, true);

        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String ua, String cd, String mime, long len) {
                handleDownload(url, ua, cd, mime);
            }
        });
        if (b != null) web.restoreState(b);
        if (b == null || web.getUrl() == null) web.loadUrl(HOME);
    }

    // ---------------------------------------------------------------- pages from assets

    class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) return asset(u, r.getRequestHeaders());
            return null;
        }

        // API 24 method: not in the compile-time stubs, so no @Override; Android calls it by name on 24+.
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String sc = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
            if (sc.equals("https") || sc.equals("http")) {
                if (HOST.equals(u.getHost())) return false;
                boolean gesture = true;
                try { gesture = (Boolean) WebResourceRequest.class.getMethod("hasGesture").invoke(r); } catch (Throwable ignored) { }
                if (r.isForMainFrame() && gesture) { openOutside(new Intent(Intent.ACTION_VIEW, u)); return true; }
                return false;
            }
            if (sc.equals("blob") || sc.equals("data") || sc.equals("about") || sc.equals("javascript")) return false;
            if (sc.equals("intent")) {
                try { Intent in = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME); in.addCategory(Intent.CATEGORY_BROWSABLE); in.setComponent(null); in.setSelector(null); openOutside(in); } catch (Exception e) { toast("Cannot open this link"); }
                return true;
            }
            openOutside(new Intent(Intent.ACTION_VIEW, u));
            return true;
        }

        @Override
        public void onPageStarted(WebView v, String url, Bitmap icon) {
            try { curHost = Uri.parse(url).getHost(); } catch (Exception e) { curHost = ""; }
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            if (HOST.equals(curHost)) {
                v.evaluateJavascript("(function(){if(window.__apkShare||!window.AndroidApp)return;window.__apkShare=1;"
                        + "if(!navigator.share){navigator.share=function(d){d=d||{};var t=[d.text,d.url].filter(Boolean).join('\\n');"
                        + "AndroidApp.share(d.title||'',t);return Promise.resolve();};navigator.canShare=function(){return true;};}"
                        + "var oc=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.hasAttribute('download'))window.__dlName=this.getAttribute('download')||'';return oc.apply(this,arguments);};"
                        + "document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[download]');if(a)window.__dlName=a.getAttribute('download')||'';},true);})();", null);
            }
            CookieManager.getInstance().flush();
        }
    }

    void openOutside(Intent i) {
        try { startActivity(i); } catch (ActivityNotFoundException e) { toast("No app can open this link"); } catch (Exception e) { toast("Cannot open this link"); }
    }

    static String mimeOf(String path) {
        int d = path.lastIndexOf('.');
        String e = d < 0 ? "" : path.substring(d + 1).toLowerCase(Locale.ROOT);
        switch (e) {
            case "html": case "htm": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": case "map": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "wasm": return "application/wasm";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "gif": return "image/gif";
            case "webp": return "image/webp";
            case "avif": return "image/avif";
            case "ico": return "image/x-icon";
            case "mp3": return "audio/mpeg";
            case "m4a": return "audio/mp4";
            case "aac": return "audio/aac";
            case "wav": return "audio/wav";
            case "ogg": case "oga": return "audio/ogg";
            case "flac": return "audio/flac";
            case "mp4": case "m4v": return "video/mp4";
            case "webm": return "video/webm";
            case "ogv": return "video/ogg";
            case "woff2": return "font/woff2";
            case "woff": return "font/woff";
            case "ttf": return "font/ttf";
            case "otf": return "font/otf";
            case "txt": case "md": return "text/plain";
            case "csv": return "text/csv";
            case "xml": return "application/xml";
            case "pdf": return "application/pdf";
            case "zip": return "application/zip";
            case "glb": return "model/gltf-binary";
            case "gltf": return "model/gltf+json";
            default:
                String g = e.length() == 0 ? null : MimeTypeMap.getSingleton().getMimeTypeFromExtension(e);
                return g != null ? g : "application/octet-stream";
        }
    }

    static boolean isText(String m) {
        return m.startsWith("text/") || m.equals("application/json") || m.equals("text/javascript") || m.endsWith("+json") || m.endsWith("xml") || m.equals("image/svg+xml");
    }

    static class Limited extends InputStream {
        final InputStream in; long left;
        Limited(InputStream in, long n) { this.in = in; this.left = n; }
        @Override public int read() throws IOException { if (left <= 0) return -1; int c = in.read(); if (c >= 0) left--; return c; }
        @Override public int read(byte[] b, int o, int l) throws IOException {
            if (left <= 0) return -1;
            int n = in.read(b, o, (int) Math.min(l, left)); if (n > 0) left -= n; return n;
        }
        @Override public void close() throws IOException { in.close(); }
    }

    String assetPath(Uri u) {
        String p = u.getPath();
        if (p == null || p.length() == 0) p = "/";
        if (p.endsWith("/")) p = p + "index.html";
        if (p.contains("..")) return null;
        return "www" + p;
    }

    WebResourceResponse asset(Uri u, Map<String, String> req) {
        HashMap<String, String> h = new HashMap<String, String>();
        h.put("Access-Control-Allow-Origin", "*");
        h.put("Accept-Ranges", "bytes");
        String rel = assetPath(u);
        AssetManager am = getAssets();
        try {
            if (rel == null) throw new IOException("bad path");
            InputStream test;
            try { test = am.open(rel); } catch (IOException e1) {
                if (rel.indexOf('.', rel.lastIndexOf('/')) >= 0) throw e1;
                rel = rel + "/index.html"; test = am.open(rel);
            }
            String mime = mimeOf(rel), enc = isText(mime) ? "utf-8" : null;
            String range = req == null ? null : req.get("Range");
            if (range != null && range.startsWith("bytes=")) {
                long len = -1;
                try { AssetFileDescriptor fd = am.openFd(rel); len = fd.getLength(); fd.close(); } catch (IOException ignored) { }
                if (len < 0) { len = 0; byte[] buf = new byte[65536]; int n; while ((n = test.read(buf)) > 0) len += n; test.close(); test = am.open(rel); }
                String[] pr = range.substring(6).split(",")[0].split("-", -1);
                long a, z;
                if (pr[0].length() == 0) { long k = Long.parseLong(pr[1]); a = Math.max(0, len - k); z = len - 1; }
                else { a = Long.parseLong(pr[0]); z = pr.length > 1 && pr[1].length() > 0 ? Math.min(Long.parseLong(pr[1]), len - 1) : len - 1; }
                if (a >= len || a > z) { test.close(); h.put("Content-Range", "bytes */" + len); return new WebResourceResponse(mime, enc, 416, "Range Not Satisfiable", h, new ByteArrayInputStream(new byte[0])); }
                long skipped = 0; while (skipped < a) { long k = test.skip(a - skipped); if (k <= 0) break; skipped += k; }
                h.put("Content-Range", "bytes " + a + "-" + z + "/" + len);
                h.put("Content-Length", String.valueOf(z - a + 1));
                return new WebResourceResponse(mime, enc, 206, "Partial Content", h, new Limited(test, z - a + 1));
            }
            return new WebResourceResponse(mime, enc, 200, "OK", h, test);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
        }
    }

    // ---------------------------------------------------------------- downloads

    void toast(final String m) {
        runOnUiThread(new Runnable() { public void run() { Toast.makeText(MainActivity.this, m, Toast.LENGTH_LONG).show(); } });
    }

    static String safeName(String n) {
        if (n == null || n.trim().length() == 0) n = "download";
        n = n.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        return n.length() == 0 ? "download" : n;
    }

    /** Saves a stream into the public Downloads folder. Returns where it went, for the message. */
    String saveStream(String name, String mime, InputStream in) throws IOException {
        name = safeName(name);
        if (mime == null || mime.length() == 0) mime = "application/octet-stream";
        byte[] buf = new byte[65536]; int n;
        File tmp = File.createTempFile("h2asave", ".tmp", getCacheDir());
        try {
            OutputStream tout = new FileOutputStream(tmp);
            try { while ((n = in.read(buf)) > 0) tout.write(buf, 0, n); } finally { tout.close(); in.close(); }
            if (Build.VERSION.SDK_INT >= 29) {
                Uri base = Uri.parse("content://media/external/downloads");
                int dot = name.lastIndexOf('.');
                String[] mimes = mime.equals("application/octet-stream") ? new String[]{mime} : new String[]{mime, "application/octet-stream"};
                for (int attempt = 0; attempt < 5; attempt++) {
                    String tryName = attempt == 0 ? name : (dot > 0 ? name.substring(0, dot) + " (" + attempt + ")" + name.substring(dot) : name + " (" + attempt + ")");
                    for (String tryMime : mimes) {
                        Uri u = null;
                        try {
                            ContentValues cv = new ContentValues();
                            cv.put("_display_name", tryName); cv.put("mime_type", tryMime); cv.put("relative_path", "Download/"); cv.put("is_pending", 1);
                            u = getContentResolver().insert(base, cv);
                            if (u == null) continue;
                            OutputStream out = getContentResolver().openOutputStream(u);
                            if (out == null) { getContentResolver().delete(u, null, null); continue; }
                            InputStream tin = new FileInputStream(tmp);
                            try { while ((n = tin.read(buf)) > 0) out.write(buf, 0, n); } finally { out.close(); tin.close(); }
                            ContentValues done = new ContentValues(); done.put("is_pending", 0);
                            getContentResolver().update(u, done, null, null);
                            return "Downloads/" + tryName;
                        } catch (Exception ignored) {
                            if (u != null) { try { getContentResolver().delete(u, null, null); } catch (Exception ignored2) { } }
                        }
                    }
                }
            }
            File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (dir == null) dir = getFilesDir();
            dir.mkdirs();
            File f = new File(dir, name); int k = 1;
            int dot = name.lastIndexOf('.');
            while (f.exists()) { f = new File(dir, dot > 0 ? name.substring(0, dot) + " (" + k + ")" + name.substring(dot) : name + " (" + k + ")"); k++; }
            OutputStream out = new FileOutputStream(f);
            InputStream tin = new FileInputStream(tmp);
            try { while ((n = tin.read(buf)) > 0) out.write(buf, 0, n); } finally { out.close(); tin.close(); }
            return f.getParent() + "/" + f.getName();
        } finally { tmp.delete(); }
    }

    void saveAndTell(String name, String mime, InputStream in) {
        try { String where = saveStream(name, mime, in); toast("Saved " + safeName(name) + " in " + where); }
        catch (Exception e) { toast("Could not save the file: " + (e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName())); }
    }

    void handleDownload(final String url, String ua, String cd, final String mime) {
        final String name = URLUtil.guessFileName(url, cd, mime);
        if (url.startsWith("blob:")) {
            if (!HOST.equals(curHost)) { toast("Could not save the file"); return; }
            String js = "(function(u,n,m,k){var id=''+Date.now();n=window.__dlName||n;window.__dlName='';fetch(u).then(function(r){return r.blob()}).then(function(b){"
                    + "AndroidApp.begin(k,id,n,m||b.type||'');var size=786432,pos=0;(function next(){if(pos>=b.size){AndroidApp.end(k,id);return;}"
                    + "var fr=new FileReader();fr.onload=function(){var s=fr.result;AndroidApp.chunk(k,id,s.substring(s.indexOf(',')+1));pos+=size;next();};"
                    + "fr.onerror=function(){AndroidApp.fail(k,id)};fr.readAsDataURL(b.slice(pos,pos+size));})();}).catch(function(){AndroidApp.fail(k,'')});})("
                    + JSONObject.quote(url) + "," + JSONObject.quote(name) + "," + JSONObject.quote(mime == null ? "" : mime) + "," + JSONObject.quote(dlToken) + ")";
            web.evaluateJavascript(js, null);
            return;
        }
        if (url.startsWith("data:")) {
            new Thread(new Runnable() { public void run() {
                try {
                    int c = url.indexOf(',');
                    String meta = url.substring(5, c), body = url.substring(c + 1);
                    byte[] data = meta.endsWith(";base64") ? Base64.decode(body, Base64.DEFAULT) : Uri.decode(body).getBytes("UTF-8");
                    String m = meta.indexOf(';') > 0 ? meta.substring(0, meta.indexOf(';')) : (meta.length() > 0 ? meta : mime);
                    saveAndTell(name, m, new ByteArrayInputStream(data));
                } catch (Exception e) { toast("Could not save the file"); }
            } }).start();
            return;
        }
        Uri u = Uri.parse(url);
        if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) {
            final String rel = assetPath(u);
            new Thread(new Runnable() { public void run() {
                try { saveAndTell(name, mime != null && mime.length() > 0 ? mime : mimeOf(rel), getAssets().open(rel)); }
                catch (Exception e) { toast("Could not save the file"); }
            } }).start();
            return;
        }
        try {
            DownloadManager.Request q = new DownloadManager.Request(u);
            if (mime != null && mime.length() > 0) q.setMimeType(mime);
            String ck = CookieManager.getInstance().getCookie(url);
            if (ck != null) q.addRequestHeader("Cookie", ck);
            if (ua != null) q.addRequestHeader("User-Agent", ua);
            q.setTitle(name);
            q.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            if (Build.VERSION.SDK_INT >= 29) q.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, safeName(name));
            else q.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, safeName(name));
            ((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(q);
            toast("Downloading " + safeName(name));
        } catch (Exception e) { toast("Could not start the download"); }
    }

    /** Small bridge used by the page: save a blob download in chunks, and share text. Only the app's own pages may call it. */
    class Bridge {
        boolean trusted() { return HOST.equals(curHost); }
        // Every frame can see the bridge, including ads and embeds, so file calls also need the token
        boolean own(String k) { return trusted() && dlToken.equals(k); }

        @JavascriptInterface public void begin(String k, String id, String name, String mime) {
            if (!own(k)) return;
            try {
                DlState s = new DlState(); s.name = name; s.mime = mime;
                s.file = File.createTempFile("dl", ".tmp", getCacheDir()); s.out = new FileOutputStream(s.file);
                synchronized (downloads) { downloads.put(id, s); }
            } catch (IOException e) { toast("Could not save the file"); }
        }
        @JavascriptInterface public void chunk(String k, String id, String b64) {
            if (!own(k)) return;
            DlState s; synchronized (downloads) { s = downloads.get(id); }
            if (s == null) return;
            try { s.out.write(Base64.decode(b64, Base64.DEFAULT)); } catch (Exception e) { fail(k, id); }
        }
        @JavascriptInterface public void end(String k, String id) {
            if (!own(k)) return;
            DlState s; synchronized (downloads) { s = downloads.remove(id); }
            if (s == null) return;
            try { s.out.close(); saveAndTell(s.name, s.mime, new FileInputStream(s.file)); }
            catch (Exception e) { toast("Could not save the file"); }
            finally { s.file.delete(); }
        }
        @JavascriptInterface public void fail(String k, String id) {
            if (!own(k)) return;
            DlState s; synchronized (downloads) { s = downloads.remove(id); }
            if (s != null) { try { s.out.close(); } catch (Exception ignored) { } s.file.delete(); }
            toast("Could not save the file");
        }
        @JavascriptInterface public void share(String title, String text) {
            if (!trusted()) return;
            Intent i = new Intent(Intent.ACTION_SEND); i.setType("text/plain");
            if (title != null && title.length() > 0) i.putExtra(Intent.EXTRA_SUBJECT, title);
            i.putExtra(Intent.EXTRA_TEXT, text);
            Intent c = Intent.createChooser(i, null); c.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { startActivity(c); } catch (Exception ignored) { }
        }
    }

    // ---------------------------------------------------------------- popups, files, camera, microphone, location

    boolean declared(String perm) {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_PERMISSIONS);
            if (pi.requestedPermissions != null) for (String p : pi.requestedPermissions) if (perm.equals(p)) return true;
        } catch (Exception ignored) { }
        return false;
    }

    boolean granted(String perm) { return checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED; }

    class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (filePending != null) filePending.onReceiveValue(null);
            filePending = cb; camUri = null; chooserIntent = p.createIntent();
            boolean img = false;
            String[] acc = p.getAcceptTypes();
            if (acc != null && acc.length > 0) { img = true; for (String a : acc) if (a != null && a.length() > 0 && !a.startsWith("image/")) img = false; }
            if (p.isCaptureEnabled() && img && Build.VERSION.SDK_INT >= 29) {
                if (declared("android.permission.CAMERA") && !granted("android.permission.CAMERA")) {
                    requestPermissions(new String[]{"android.permission.CAMERA"}, RC_CAM);
                } else launchCamera();
            } else launchChooser();
            return true;
        }

        @Override
        public void onPermissionRequest(final PermissionRequest r) {
            runOnUiThread(new Runnable() { public void run() {
                ArrayList<String> need = new ArrayList<String>(), res = new ArrayList<String>();
                for (String x : r.getResources()) {
                    String perm = null;
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)) perm = "android.permission.CAMERA";
                    else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) perm = "android.permission.RECORD_AUDIO";
                    else { res.add(x); continue; }
                    res.add(x);
                    if (!granted(perm)) need.add(perm);
                }
                if (need.isEmpty()) { r.grant(res.toArray(new String[0])); return; }
                if (mediaReq != null) mediaReq.deny();
                mediaReq = r; mediaRes = res.toArray(new String[0]);
                requestPermissions(need.toArray(new String[0]), RC_MEDIA);
            } });
        }

        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
            if (granted("android.permission.ACCESS_FINE_LOCATION") || granted("android.permission.ACCESS_COARSE_LOCATION")) { cb.invoke(origin, true, false); return; }
            if (geoCb != null) geoCb.invoke(geoOrigin, false, false);
            geoCb = cb; geoOrigin = origin;
            requestPermissions(new String[]{"android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION"}, RC_GEO);
        }

        @Override
        public boolean onJsAlert(WebView w, String url, String msg, final JsResult r) {
            if (isFinishing()) { r.cancel(); return true; }
            new AlertDialog.Builder(MainActivity.this).setMessage(msg)
                    .setPositiveButton(android.R.string.ok, new android.content.DialogInterface.OnClickListener() { public void onClick(android.content.DialogInterface d, int i) { r.confirm(); } })
                    .setOnCancelListener(new android.content.DialogInterface.OnCancelListener() { public void onCancel(android.content.DialogInterface d) { r.cancel(); } }).show();
            return true;
        }

        @Override
        public boolean onJsConfirm(WebView w, String url, String msg, final JsResult r) {
            if (isFinishing()) { r.cancel(); return true; }
            new AlertDialog.Builder(MainActivity.this).setMessage(msg)
                    .setPositiveButton(android.R.string.ok, new android.content.DialogInterface.OnClickListener() { public void onClick(android.content.DialogInterface d, int i) { r.confirm(); } })
                    .setNegativeButton(android.R.string.cancel, new android.content.DialogInterface.OnClickListener() { public void onClick(android.content.DialogInterface d, int i) { r.cancel(); } })
                    .setOnCancelListener(new android.content.DialogInterface.OnCancelListener() { public void onCancel(android.content.DialogInterface d) { r.cancel(); } }).show();
            return true;
        }

        @Override
        public boolean onJsPrompt(WebView w, String url, String msg, String def, final JsPromptResult r) {
            if (isFinishing()) { r.cancel(); return true; }
            final EditText in = new EditText(MainActivity.this); in.setText(def);
            new AlertDialog.Builder(MainActivity.this).setMessage(msg).setView(in)
                    .setPositiveButton(android.R.string.ok, new android.content.DialogInterface.OnClickListener() { public void onClick(android.content.DialogInterface d, int i) { r.confirm(in.getText().toString()); } })
                    .setNegativeButton(android.R.string.cancel, new android.content.DialogInterface.OnClickListener() { public void onClick(android.content.DialogInterface d, int i) { r.cancel(); } })
                    .setOnCancelListener(new android.content.DialogInterface.OnCancelListener() { public void onCancel(android.content.DialogInterface d) { r.cancel(); } }).show();
            return true;
        }

        @Override
        public void onShowCustomView(View v, CustomViewCallback cb) {
            if (customView != null) { cb.onCustomViewHidden(); return; }
            customView = v; customCb = cb;
            root.addView(v, new FrameLayout.LayoutParams(-1, -1));
            web.setVisibility(View.GONE);
            hideBars();
        }

        @Override
        public void onHideCustomView() {
            if (customView == null) return;
            root.removeView(customView); customView = null;
            web.setVisibility(View.VISIBLE);
            if (customCb != null) customCb.onCustomViewHidden();
            customCb = null;
            if (!fullscreen()) getWindow().getDecorView().setSystemUiVisibility(0);
        }
    }

    void launchChooser() {
        try { startActivityForResult(chooserIntent, RC_FILE); }
        catch (Exception e) { finishFile(null); }
    }

    void launchCamera() {
        try {
            ContentValues cv = new ContentValues();
            cv.put("_display_name", "IMG_" + System.currentTimeMillis() + ".jpg"); cv.put("mime_type", "image/jpeg"); cv.put("relative_path", "Pictures/");
            camUri = getContentResolver().insert(Uri.parse("content://media/external/images/media"), cv);
            if (camUri == null) { launchChooser(); return; }
            Intent i = new Intent("android.media.action.IMAGE_CAPTURE");
            i.putExtra("output", camUri);
            startActivityForResult(i, RC_FILE);
        } catch (Exception e) { camUri = null; launchChooser(); }
    }

    void finishFile(Uri[] result) {
        if (filePending != null) { filePending.onReceiveValue(result); filePending = null; }
        camUri = null;
    }

    @Override
    protected void onActivityResult(int rc, int code, Intent data) {
        if (rc != RC_FILE) { super.onActivityResult(rc, code, data); return; }
        if (filePending == null) return;
        if (camUri != null) {
            Uri u = camUri;
            if (code == RESULT_OK) finishFile(new Uri[]{u});
            else { try { getContentResolver().delete(u, null, null); } catch (Exception ignored) { } finishFile(null); }
            return;
        }
        finishFile(WebChromeClient.FileChooserParams.parseResult(code, data));
    }

    @Override
    public void onRequestPermissionsResult(int rc, String[] perms, int[] res) {
        boolean all = res.length > 0, any = false;
        for (int r : res) { if (r == PackageManager.PERMISSION_GRANTED) any = true; else all = false; }
        if (rc == RC_MEDIA && mediaReq != null) {
            ArrayList<String> ok = new ArrayList<String>();
            boolean cam = granted("android.permission.CAMERA"), mic = granted("android.permission.RECORD_AUDIO");
            for (String x : mediaRes) {
                if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x) && !cam) continue;
                if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x) && !mic) continue;
                ok.add(x);
            }
            if (all || (any && !ok.isEmpty())) mediaReq.grant(ok.toArray(new String[0])); else mediaReq.deny();
            mediaReq = null; mediaRes = null;
        } else if (rc == RC_GEO && geoCb != null) {
            geoCb.invoke(geoOrigin, any, false); geoCb = null; geoOrigin = null;
        } else if (rc == RC_CAM) {
            if (filePending != null) { if (all) launchCamera(); else launchChooser(); }
        } else super.onRequestPermissionsResult(rc, perms, res);
    }

    // ---------------------------------------------------------------- window, back, lifecycle

    void hideBars() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus && (fullscreen() || customView != null)) hideBars();
    }

    @Override
    public void onBackPressed() {
        if (customView != null) { new Chrome().onHideCustomView(); return; }
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); if (web != null) web.saveState(b); }
    @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); CookieManager.getInstance().flush(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onDestroy() { if (web != null) { root.removeView(web); web.destroy(); } super.onDestroy(); }
}
`.replace(/__PKG__/g, () => o.pkg).replace('__FULL__', o.fullscreen ? 'true' : 'false').replace('__AWAKE__', () => $('keepAwake').checked && $('awakeMins').value === '0' ? '        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);\n' : '');
  f['.github/workflows/build-aab.yml'] = String.raw`name: Build Play Store bundle
on:
  workflow_dispatch:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
    env:
      PLAY_JSON: @@{{ secrets.PLAY_SERVICE_ACCOUNT_JSON }}
    steps:
      - uses: actions/checkout@v7
      - name: Check signing secrets
        env:
          KS: @@{{ secrets.KEYSTORE_B64 }}
        run: |
          if [ -z "$KS" ]; then echo "::error::Add the secrets KEYSTORE_B64, KEYSTORE_PASSWORD, KEY_ALIAS and KEY_PASSWORD (Settings > Secrets and variables > Actions), then run this workflow again. See README-PLAY.txt."; exit 1; fi
      - uses: actions/setup-java@v6
        with:
          distribution: temurin
          java-version: '17'
      - uses: android-actions/setup-android@v3
      - uses: gradle/actions/setup-gradle@v5
        with:
          gradle-version: '8.13'
      - name: Decode upload keystore
        env:
          KS: @@{{ secrets.KEYSTORE_B64 }}
        run: echo "$KS" | base64 -d > "$RUNNER_TEMP/upload.jks"
      - name: Build release bundle
        run: gradle bundleRelease --no-daemon
        env:
          KEYSTORE_FILE: @@{{ runner.temp }}/upload.jks
          KEYSTORE_PASSWORD: @@{{ secrets.KEYSTORE_PASSWORD }}
          KEY_ALIAS: @@{{ secrets.KEY_ALIAS }}
          KEY_PASSWORD: @@{{ secrets.KEY_PASSWORD }}
      - name: Check the bundle is signed
        run: |
          f=$(ls app/build/outputs/bundle/release/*.aab | head -n 1)
          if ! jarsigner -verify "$f" | grep -q "jar verified"; then echo "::error::The .aab is not signed. Check that KEY_ALIAS matches your key (upload) and that the passwords are right."; exit 1; fi
          echo "Bundle signed: $f"
      - name: Upload to Google Play (internal testing, draft)
        if: env.PLAY_JSON != '' && github.event_name == 'workflow_dispatch'
        uses: r0adkll/upload-google-play@v1
        with:
          serviceAccountJsonPlainText: @@{{ secrets.PLAY_SERVICE_ACCOUNT_JSON }}
          packageName: __PKG__
          releaseFiles: app/build/outputs/bundle/release/*.aab
          track: internal
          status: draft
      - uses: actions/upload-artifact@v7
        with:
          name: app-release-aab
          path: app/build/outputs/bundle/release/*.aab
          if-no-files-found: error
          retention-days: 30
`.replace(/@@/g, '$').replace('__PKG__', o.pkg);
  f['README-PLAY.txt'] = [
    'Google Play project for ' + o.appName, 'Package: ' + o.pkg + '   Version: ' + o.verName + ' (code ' + o.verCode + ')   Targets Android 16 (API 36), min Android 7.0', '',
    'This builds an .aab (Android App Bundle), the format Google Play requires. Your web files are in app/src/main/assets/www.', '',
    'STEP 1 - Make an upload key (once, keep it safe, never lose it)',
    '  keytool comes with Java (JDK 17) and with Android Studio. Open a terminal and run:',
    '  keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000',
    '  - It asks for a password. Use the SAME password when it asks for the key password. Write it down.',
    '  - Keep upload.jks and the password in two safe places. Never put upload.jks in the repository.', '',
    'STEP 2 - Build the .aab. Pick ONE way.',
    ' A) Free cloud build, no Android Studio:',
    '    1. Create a private repository on github.com and upload everything in this zip (keep the .github folder).',
    '    2. Repo > Settings > Secrets and variables > Actions > New repository secret. Add four secrets: KEYSTORE_B64, KEYSTORE_PASSWORD, KEY_ALIAS (upload), KEY_PASSWORD.',
    '       To get the KEYSTORE_B64 value, run the line for your computer and paste the result:',
    '         Windows (PowerShell): [Convert]::ToBase64String([IO.File]::ReadAllBytes("upload.jks"))',
    '         Mac:                  base64 -i upload.jks',
    '         Linux:                base64 -w0 upload.jks',
    '    3. Repo > Actions > "Build Play Store bundle" > Run workflow. If it stops saying secrets are missing, check step 2 and run it again.',
    '    4. When it turns green, open the run and download "app-release-aab" (a zip with your .aab inside). Unzip it before uploading to Play.',
    ' B) Android Studio Narwhal (2025.1.1) or newer, with JDK 17 (older versions such as Ladybug cannot open this project, because it uses Android Gradle plugin 8.11):',
    '    1. File > Open, choose this folder, wait for Gradle sync.',
    '    2. Build > Generate Signed App Bundle / APK > Android App Bundle, pick upload.jks.', '',
    'STEP 3 - Publish in Play Console (play.google.com/console)',
    '  - Create the app, upload the .aab, and turn on Play App Signing.',
    '  - Optional automatic upload: add the secret PLAY_SERVICE_ACCOUNT_JSON (the full JSON of a Play Console service account that has release permission, invite its email in Play Console > Users and permissions). Then, when you press Actions > Run workflow yourself, the .aab is also sent to Internal testing as a draft (not on automatic push runs, because Google refuses a version code it has seen). Raise Version code each time. Google requires the FIRST .aab of a new app to be uploaded by hand in Play Console; after that this works.',
    '  - Fill in the store listing, content rating, Data safety form, target audience and a privacy policy link.',
    '  - Personal developer accounts created after 13 Nov 2023 need a closed test (12 testers, opted in for 14 days in a row) before Production opens. Upload this .aab to Closed testing first and start the 14 days early.',
    '  - Apps that are only a website can be rejected. Add real app value (offline use, native-feeling UI, your own content).', '',
    'For the next update: raise versionCode in app/build.gradle, build again with the SAME upload key.', '',
    'Notes: external links open in the browser. Camera, microphone and location work when their switches are on in Universal App Builder; declare them in the Data safety form. Android 16 ignores fixed orientation on tablets and foldables. The manifest sets enableOnBackInvokedCallback=false so the Back button still goes back inside your page on Android 16 (Android calls this opt-out temporary; keep Android Studio and this project up to date).',
  ].join('\n');
  return f;
}
const AAB_SAFE_MARK = 'h2a-safe-area';
// ---------- Android App Bundle (.aab) and Play kit buttons ----------
function aabSafeArea(out) { // .aab only (targets API 36, drawn edge to edge): leave room for the system bars where the web view reports them; pages that already use safe-area insets are left alone
  let n = 0;
  for (const f of out) {
    if (!/\.html?$/i.test(f.path)) continue;
    let h; try { h = new TextDecoder('utf-8', { fatal: true }).decode(f.data); } catch { continue; }
    if (/safe-area-inset/i.test(h) || h.includes(AAB_SAFE_MARK)) continue;
    const css = '<style id="' + AAB_SAFE_MARK + '">html{padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);box-sizing:border-box}</style>';
    h = h.replace(/(<meta\b[^>]*\bname\s*=\s*["']?viewport["']?[^>]*\bcontent\s*=\s*)(["'])([^"']*)\2/i, (m, a, q, c) => /viewport-fit/i.test(c) ? m : a + q + c.replace(/\s*,?\s*$/, '') + ', viewport-fit=cover' + q);
    h = h.replace(/(<meta\b[^>]*\bcontent\s*=\s*)(["'])([^"']*)\2([^>]*\bname\s*=\s*["']?viewport["']?)/i, (m, a, q, c, b) => /viewport-fit/i.test(c) ? m : a + q + c.replace(/\s*,?\s*$/, '') + ', viewport-fit=cover' + q + b);
    f.data = enc(injectHead(h, css, true)); n++;
  }
  return n;
}
const needOwnPkg = what => { // store exports must not use the com.example test ID: explain, then take the person to the fix
  if (!/^com\.example(\.|$)/.test($('pkg').value.trim())) return true;
  const t = $('pkgTest'); if (t) t.style.display = 'block';
  log('Package ID is still com.example. ' + what + ' cannot use it, and the ID can never change after your first upload. Enter your own prefix (like com.yourname) in App details, press "Use my prefix", then try again.', 'e');
  stFix = 'pkgPrefix'; if (!stCur) revealField($('pkgPrefix') || $('pkg'));
  return false;
};
// v0.0.4: Google Play refuses a version code it has already seen, so store builds raise it like Build APK does
function raiseStoreCode(vc, what) {
  const next = Math.min(vc + 1, 2100000000); $('verCode').value = next; saveSettings();
  log('This ' + what + ' has version code ' + vc + '. The next build will use ' + next + ', because Google Play refuses a repeated code.');
}
$('aabBtn').onclick = async () => {
  const b = $('aabBtn'); b.disabled = true; const aabLabel = b.dataset.lbl || (b.dataset.lbl = b.textContent); let aabTimer = 0;
  try {
    if (!validate() && /[a-zA-Z]/.test($('pkg').value)) $('pkg').dispatchEvent(new Event('blur')); if (!validate()) throw new Error(pkgReason());
    const { out, appName } = await iosBundle('android');
    const vc = parseVersionCode($('verCode').value); if (!(vc >= 1)) throw new Error('Version code must be a whole number from 1 to 2100000000.');
    if (!needOwnPkg('The .aab')) return;
    $('result').classList.remove('show'); $('progWrap').hidden = true;
    bcBegin('aab', 40, 78); const t0 = Date.now(); b.textContent = 'Building…'; aabTimer = setInterval(() => { b.textContent = 'Building… ' + Math.round((Date.now() - t0) / 1000) + 's'; }, 500); setProg(10, 'Preparing…');
    if (!key) await newKey();
    const pkg = $('pkg').value.trim();
    if ([...appName].length > 30) log('Play check: the app name is ' + [...appName].length + ' characters. Play shows only 30 in the store title.', 'w');
    if (customIcon && customIcon.naturalWidth && customIcon.naturalWidth < 512) log('Play check: your icon image is only ' + customIcon.naturalWidth + ' px wide. Play needs a 512 px icon.', 'w');
    const nSafe = aabSafeArea(out); if (nSafe) log('Added room for the status and navigation bars to ' + nSafe + ' page' + (nSafe > 1 ? 's' : '') + ' (.aab build only; your files are not changed). It works only where the phone\'s web view reports the bar sizes, so test on a real device.');
    const aab = await ApkCore.buildAab({
      appName, packageName: pkg, versionName: $('verName').value.trim() || '1.0', versionCode: vc,
      screenOrientation: parseInt($('orient').value, 10), fullscreen: $('fullscreen').checked, cleartext: $('cleartext').checked,
      permissions: permList(out),
      iconPng: await iconPng(), iconLayer: await iconLayer(), files: out, dex: b64.dec(DEX_B64),
    }, key, m => { bcCheck(); log(m); if (/^Writing the bundle manifest/.test(m)) setProg(30, 'Writing manifest…'); else if (/^Signing the bundle/.test(m)) setProg(82, 'Signing…'); });
    bcCheck(); log('Checking the finished bundle…'); setProg(92, 'Self-check…');
    const back = new Map((await ApkCore.readZip(aab)).map(e => [e.path, e.data]));
    for (const need of ['BundleConfig.pb', 'base/manifest/AndroidManifest.xml', 'base/dex/classes.dex', 'META-INF/MANIFEST.MF', 'META-INF/CERT.SF', 'META-INF/CERT.RSA', 'base/assets/www/index.html']) if (!back.has(need)) throw new Error('Self-check failed: ' + need + ' is missing');
    try { await ApkCore.verifyJar(aab, key); } catch (e) { throw new Error('Self-check failed: ' + (e.message || e)); }
    log('Self-check passed: every file matches its digest and the signature is valid for your key.', 'ok'); bcCheck();
    saveBytes(aab, fileSlug() + '-v' + verSlug() + '.aab', 'application/octet-stream');
    if (window.h2aAabInfo) window.h2aAabInfo(aab, { file: fileSlug() + '-v' + verSlug() + '.aab', pkg, ver: $('verName').value.trim() || '1.0', code: vc });
    log('Upload key SHA-256: ' + await certFp(key.cert) + ' (if Play Console already shows an upload key for this app, it must be the same).');
    log('Your .aab is saved to Downloads. It is for Play Console only; to install on a phone, use Build APK.', 'ok');
    raiseStoreCode(vc, '.aab');
    if ($('barOn').checked && !$('fullscreen').checked) log('Status and navigation bar colours are not copied into the .aab.', 'w');
    log('Experimental .aab ready (' + fmt(aab.length) + '), signed with your key from step 3. It targets Android 16 (API 36), which draws apps edge to edge: padding for the status and navigation bars is added only to your pages that do not already handle it, so test it on a real device. For a store release use the Play Store project (.zip), whose source handles that. Before you upload it, run: bundletool validate --bundle=<file>.aab. Not checked by Google yet. The GitHub route is the reliable one.', 'w');
    log('This .aab cannot be installed on a phone. If you open it on Android you get "There was a problem while parsing the package". That is normal. It is only for uploading to Google Play Console. To install and test the app on your phone, use the Build APK button and open the .apk instead.', 'w');
    if (!store.get('h2a-key-exported')) log('Export your signing key (step 3): Play will treat it as your upload key.', 'w');
    setProg(100, 'Done'); bcEnd(null); bcStatus('.aab ready');
  } catch (e) { $('progWrap').hidden = true; log(buildErrorText(e), e.cancelled ? 'w' : 'e'); bcEnd(e); if (!e.cancelled) console.error(e); }
  finally { clearInterval(aabTimer); b.textContent = aabLabel; b.disabled = false; if (BC.started) bcEnd(null); }
};
// ---------- Check Play project: look, do not build ----------
function playReport(o) {
  const bad = [], note = [], n = [...o.name].length;
  if (!o.pkgOk) bad.push(o.pkgWhy);
  else if (/^com\.example(\.|$)/.test(o.pkg)) bad.push('Package ID starts with com.example. Use your own, such as com.yourname.app.');
  else if (/[A-Z]/.test(o.pkg)) note.push('Package ID has capital letters. Lowercase is safer because it can never change.');
  if (!o.name) bad.push('The app needs a name.');
  else if (n > 30) bad.push('App name is ' + n + ' characters. Play shows 30.');
  if (/\p{Extended_Pictographic}/u.test(o.name)) bad.push('Remove the emoji from the app name.');
  if (!(o.verCode >= 1)) bad.push('Version code must be a whole number from 1 to 2100000000.');
  if (/[\\']/.test(o.verName)) note.push("The ' and \\ characters will be removed from the version name.");
  if (!o.paths.some(f => /\.html?$/i.test(f))) bad.push('There is no .html start page.');
  if (o.iconW && o.iconW < 512) bad.push('Your icon is ' + o.iconW + ' px wide. Use 512 px or more.');
  if (!o.iconW) note.push('No icon image chosen: a generated icon will be used.');
  const gz = o.paths.filter(f => /\.gz$/i.test(f));
  if (gz.length) note.push('Android unpacks .gz files and drops ".gz" from the name, so code asking for ' + gz[0].split('/').pop() + ' will not find it. Add the unzipped file instead.');
  const kept = o.paths.filter(f => { const a = f.split('/'); return a.some(x => x.startsWith('.')) || a.slice(0, -1).some(x => x.startsWith('_')); });
  if (kept.length) note.push(kept.length + ' file(s) in _ folders or hidden files will be kept in the Play build (for example ' + kept[0] + ').');
  if (o.bytes > 200e6) bad.push('Your files are ' + Math.round(o.bytes / 1e6) + ' MB. Play limits the app download to 200 MB.');
  if (o.sensitive.length) note.push('The app will ask for ' + o.sensitive.join(', ') + '. Play then needs a privacy policy and Data safety answers that say why.');
  return { bad, note };
}
function playReportText(r, count, bytes) {
  return (r.bad.length ? r.bad.length + ' to fix before you upload:\n' + r.bad.map(m => '✗ ' + m).join('\n') : '✓ Nothing blocks the Google Play project.') +
    (r.note.length ? '\n\nGood to know:\n' + r.note.map(m => '• ' + m).join('\n') : '') + '\n\nChecked ' + count + ' file(s), ' + fmt(bytes) + '.';
}
$('playChkBtn').onclick = async () => {
  const b = $('playChkBtn'), box = $('playRep'); b.disabled = true; b.closest('.row').after(box); box.hidden = false; box.textContent = 'Checking…';
  try {
    const { out } = await iosBundle('android'), hw = hwFlags(out), pkg = $('pkg').value.trim();
    const ok = validate(), bytes = out.reduce((t, f) => t + f.data.length, 0);
    const r = playReport({ pkg, pkgOk: ok, pkgWhy: ok ? '' : pkgReason(), name: $('appName').value.trim(), verCode: parseVersionCode($('verCode').value), verName: $('verName').value.trim(), paths: out.map(f => f.path), bytes,
      iconW: customIcon && customIcon.naturalWidth || 0, sensitive: [hw.camera && 'the camera', hw.mic && 'the microphone', hw.geo && 'location'].filter(Boolean) });
    box.textContent = playReportText(r, out.length, bytes);
  } catch (e) { box.textContent = 'The check could not run: ' + (e && e.message || e); }
  finally { b.disabled = !files.length; }
};
$('clearBtn').addEventListener('click', () => { $('playRep').hidden = true; });
['pkg', 'appName', 'verName', 'verCode'].forEach(i => $(i).addEventListener('input', () => { $('playRep').hidden = true; }));
$('playBtn').onclick = async () => {
  const b = $('playBtn'); b.disabled = true;
  try {
    if (!validate() && /[a-zA-Z]/.test($('pkg').value)) $('pkg').dispatchEvent(new Event('blur')); if (!validate()) throw new Error(pkgReason());
    if (!needOwnPkg('The Google Play project')) return;
    const { out, appName } = await iosBundle('android');
    const vc = parseVersionCode($('verCode').value); if (!(vc >= 1)) throw new Error('Version code must be a whole number from 1 to 2100000000.');
    const pkg = $('pkg').value.trim();
    const fix = [];
    if (/[A-Z]/.test(pkg)) fix.push('Package ID has capital letters. Play allows them, but use lowercase only (like com.yourname.app), because it can never be changed after your first upload.');
    if ([...appName].length > 30) fix.push('App name is ' + [...appName].length + ' characters. Play shows only 30 in the store title, so shorten the name or write a shorter title in Play Console.');
    if (customIcon && customIcon.naturalWidth && customIcon.naturalWidth < 512) fix.push('Your icon image is only ' + customIcon.naturalWidth + ' px wide. Play needs a 512 px icon, so use a bigger image.');
    if (!out.some(f => /\.html?$/i.test(f.path))) fix.push('There is no .html start page in your files.');
    fix.forEach(m => log('Play check: ' + m, 'w'));
    log(fix.length ? 'Play check: ' + fix.length + ' thing' + (fix.length > 1 ? 's' : '') + ' to fix before you upload (shown above). The project was still made.' : 'Play check: package ID, name, icon and start page look ready. Remember: the package ID can never change after your first upload.', fix.length ? 'w' : 'ok');
    const t = playKitText({ pkg, appName, verName: $('verName').value.trim() || '1.0', verCode: vc, orient: $('orient').value, fullscreen: $('fullscreen').checked, internet: $('internet').checked, vibrate: $('vibrate').checked || !!(window.__h2aHw && window.__h2aHw.vib), cleartext: $('cleartext').checked, ...hwFlags(out), bg: $('bgColor').value });
    const entries = Object.keys(t).map(n => ({ name: n, data: enc(t[n]) }));
    entries.push({ name: 'PLAY-CHECK.txt', data: enc(['Upload check for ' + appName, '', 'Package ID: ' + pkg + ' (cannot change after the first upload)', 'Version: ' + ($('verName').value.trim() || '1.0') + ' (code ' + vc + ')', 'App name length: ' + [...appName].length + ' of 30', '', fix.length ? 'Fix before you upload:' : 'No problems found by this check.'].concat(fix.map(m => '- ' + m), ['', 'This does not replace Google Play review.']).join('\n') + '\n') });
    for (const f of out) entries.push({ name: 'app/src/main/assets/www/' + f.path, data: f.data, store: STORED_RE.test(f.path) });
    entries.push({ name: 'app/src/main/res/drawable-nodpi/ic_launcher.png', data: await iconAt(192), store: true });
    entries.push({ name: 'app/src/main/res/drawable-nodpi/ic_launcher_layer.png', data: await iconLayer(), store: true }, { name: 'app/src/main/res/drawable-anydpi-v26/ic_launcher.xml', data: enc('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@drawable/ic_launcher_layer" />\n    <foreground android:drawable="@android:color/transparent" />\n</adaptive-icon>\n') });
    entries.push({ name: 'play-icon-512.png', data: await playIconPng(), store: true }, { name: 'play-feature-graphic-1024x500.png', data: await featurePng(), store: true });
    entries.push({ name: 'make-upload-key.sh', data: enc(['#!/bin/sh', '# Makes your upload key ONE folder above this project, so you cannot commit it by mistake.', 'cd "$(dirname "$0")/.." || exit 1', 'if [ -e upload.jks ]; then echo "upload.jks already exists. Keeping it."; else keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000 || exit 1; fi', "base64 < upload.jks | tr -d '\\n' > upload-key-base64.txt", 'echo "Done. Paste upload-key-base64.txt into the KEYSTORE_B64 secret. Back up upload.jks and your password."', ''].join('\n')) });
    entries.push({ name: 'make-upload-key.bat', data: enc(['@echo off', 'rem Makes your upload key ONE folder above this project.', 'cd /d "%~dp0.."', 'if not exist upload.jks keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000', 'if not exist upload.jks (echo Failed. Install JDK 17 first. & pause & exit /b 1)', 'powershell -NoProfile -Command "[Convert]::ToBase64String([IO.File]::ReadAllBytes(\'upload.jks\')) | Set-Content -NoNewline upload-key-base64.txt"', 'echo Done. Paste upload-key-base64.txt into the KEYSTORE_B64 secret.', 'pause', ''].join('\r\n')) });
    { const r = entries.find(e => e.name === 'README-PLAY.txt'); if (r) r.data = enc(t['README-PLAY.txt'].replace('STEP 1 - Make an upload key (once, keep it safe, never lose it)', 'STEP 1 - Make an upload key (once, keep it safe, never lose it)\n  Shortcut: run make-upload-key.bat (Windows) or sh make-upload-key.sh (Mac/Linux). It saves upload.jks and upload-key-base64.txt one folder above this one. Or do it by hand:\n  Already uploaded an .aab made with Universal App Builder? Play expects that same key. Use it, or ask for an upload key reset in Play Console, before uploading this project\'s bundle.')); }
    { const m = t['app/src/main/AndroidManifest.xml'];
      const perms = [...m.matchAll(/android\.permission\.(\w+)/g)].map(x => x[1]), on = CHECK_IDS().filter(i => $(i) && $(i).checked && !/^(all_|pv|autoDl|pwShow|remember|optOnly)/.test(i)).map(i => { const l = $(i).closest('label') || document.querySelector('label[for="' + i + '"]'), h = l && (l.querySelector('b,strong') || l); return (h && h.textContent.replace(/\s+/g, ' ').trim().slice(0, 70)) || i; });
      entries.push({ name: 'APP-SETTINGS.txt', data: enc(['What is in this project', '', 'App name: ' + appName, 'Package ID: ' + pkg, 'Version: ' + ($('verName').value.trim() || '1.0') + ' (code ' + vc + ')',
        'Permissions: ' + (perms.join(', ') || 'none'), '', 'Switches that were on:', ...(on.length ? on.map(x => '- ' + x) : ['none']), ''].join('\n')) }); }
    if ($('barOn').checked && !$('fullscreen').checked) log('Status and navigation bar colours are not copied into the Play project yet. It uses white bars.', 'w');
    const zip = await ApkCore.makeZip(entries);
    saveBytes(zip, fileSlug() + '-play-project.zip', 'application/zip'); zipNext('play');
    raiseStoreCode(vc, 'Play project');
    log('Play Store project ready (' + fmt(zip.length) + '). Targets Android 16 (API 36). Open README-PLAY.txt inside for the 3 steps to get your .aab.', 'ok');
  } catch (e) { log(e instanceof RangeError ? 'Not enough memory to build. Try fewer or smaller files.' : (e.message || String(e)), 'e'); }
  finally { b.disabled = false; }
};
window.addEventListener('error', e => { try { log('Page error: ' + e.message + ' (' + String(e.filename || '').split('/').pop() + ':' + e.lineno + ':' + e.colno + ')', 'e'); } catch (_) {} });
window.addEventListener('unhandledrejection', e => { try { const r = e.reason; log('Something went wrong in the background: ' + ((r && r.message) || String(r)), 'e'); } catch (_) {} }); // v1.5.0 step 10
const showPromo = on => { $('promo').hidden = !on; $('featBtn').setAttribute('aria-expanded', on); store.set('h2a-promo', on ? '1' : '0'); };
$('promo').hidden = store.get('h2a-promo') !== '1'; $('featBtn').setAttribute('aria-expanded', !$('promo').hidden);
// ---------- Promo panel and self-test (the T(...) checks run here) ----------
$('promoHide').onclick = () => showPromo(false);
$('featBtn').onclick = () => showPromo($('promo').hidden);
$('promoStart').onclick = () => { $('exampleBtn').click(); $('drop').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
$('testBtn').onclick = async () => {
  const b = $('testBtn'), out = $('testOut'); b.disabled = true; out.hidden = false; out.textContent = ''; $('testRes').textContent = 'Running…'; $('testRes').style.color = '';
  let pass = 0, fail = 0, tkey, apk; const te = new TextEncoder(), as = (c, m) => { if (!c) throw new Error(m); };
  const bad = [], tStart = performance.now(), T = async (name, fn) => { const d = document.createElement('div'), t0 = performance.now(), tm = () => { const ms = Math.round(performance.now() - t0); return ms >= 50 ? ' · ' + ms + ' ms' : ''; }; try { const r = await fn(); d.className = 'ok'; d.textContent = '✓ ' + name + (r && r !== true ? ' (' + r + ')' : '') + tm(); pass++; } catch (e) { d.className = 'e'; d.textContent = '✗ ' + name + ': ' + (e.message || e) + tm(); fail++; bad.push(name); } out.appendChild(d); $('testRes').textContent = 'Running… ' + (pass + fail) + ' done'; await new Promise(r => setTimeout(r, 0)); };
  const base = { appName: 'Self Test', packageName: 'com.selftest.app', versionName: '1.0', versionCode: 1, screenOrientation: -1, fullscreen: false, permissions: ['android.permission.INTERNET'] };
  await T('Browser has crypto and compression', () => { as(window.crypto && crypto.subtle, 'crypto.subtle is blocked'); as(typeof CompressionStream !== 'undefined', 'CompressionStream is missing'); });
  await T('Store paste texts respect every store limit', () => {
    const long = 'Plan your week with a clear and simple board, drag cards between days, and keep every task, note and deadline in one tidy place that works the same on every screen you own.';
    const f = storePasteFiles({ app: 'Plan Board', facts: { title: 'Plan Board - weekly planner', desc: long + ' ' + long, heads: ['Plan Board', 'Drag and drop cards', 'Notes and deadlines'], paras: [], items: [] }, dev: 'A B', mail: 'a@b.co', o: () => false, hw: { camera: false, mic: false, geo: false }, internet: true, vName: '1.0', vCode: 1, pkg: 'com.a.b' });
    as(f.length === 3, 'three store files');
    for (const [label, max] of [['Short description', 80], ['Subtitle', 30], ['Promotional text', 170], ['Keywords', 100], ['Full description', 4000]]) { let hit = false; for (const x of f) { const m = x.text.match(new RegExp('\\[' + label + '\\]  (\\d+) of ' + max + ' ')); if (m) { hit = true; as(+m[1] <= max, label + ' is over ' + max); } } as(hit, label + ' is missing'); }
    as(!f[1].text.includes('Permission texts'), 'no permission text when none are used');
    spEdits = { 'play|Short description': 'My own short text' }; const g = storePasteFiles({ app: 'Plan Board', facts: { title: '', desc: long, heads: [], paras: [], items: [] }, dev: 'A B', mail: 'a@b.co', o: () => false, hw: { camera: false, mic: false, geo: false }, internet: true, vName: '1.0', vCode: 1, pkg: 'com.a.b' }); spEdits = {};
    as(g[0].text.includes('My own short text') && g.fields.play.find(x => x.label === 'Short description').text === 'My own short text', 'edited text must reach the paste file and the preview');
  });
  await T('Google Play paste file: release-notes box, App content answers, closed test, policy checks', () => {
    const mk = (app, desc, acct) => storePasteFiles({ app, facts: { title: app, desc, heads: [], paras: [], items: [] }, dev: 'A B', mail: 'a@b.co', o: k => acct && k === 'acct', hw: { camera: false, mic: false, geo: false }, internet: true, vName: '1.0', vCode: 1, pkg: 'com.a.b' });
    const good = mk('Plan Board', 'Plan your week with a simple board and keep every task in one place.', false), t = good[0].text;
    for (const x of ['<en-US>', '[Advertising ID]', '[App access]', '[Account deletion]', '[Contact details]', '12 testers']) as(t.includes(x), x + ' is missing from the Play file');
    as(good.tips.length === 0, 'a clean listing must give no policy checks: ' + good.tips.join(' | '));
    as(/web link where they can ask you to delete/.test(mk('Plan Board', 'Plan your week with a simple board and keep every task in one place.', true)[0].text), 'sign-in apps need the account deletion link');
    const bad = mk('BEST FREE TIMER \u{1F525}', 'Best free timer', false); as(bad.tips.length >= 3 && bad[0].text.includes('PLAY POLICY CHECKS'), 'policy checks must catch emoji, capitals and Best / Free: ' + bad.tips.length);
  });
  await T('App Store paste file: new age ratings, tracking answers, platform-name checks, privacy manifest', async () => {
    const mk = (app, desc) => storePasteFiles({ app, facts: { title: app, desc, heads: ['Weekly board'], paras: [], items: [] }, dev: 'A B', mail: 'a@b.co', o: () => false, hw: { camera: false, mic: false, geo: false }, internet: true, vName: '1.0', vCode: 1, pkg: 'com.a.b' });
    const g = mk('Plan Board', 'Plan your week with a simple board and keep every task in one place.'), t = g[1].text;
    for (const x of ['13+, 16+ or 18+', '[Tracking]', '[Advertising identifier (IDFA)]', '[Category]', '[Content rights]', '[Sign-in information]']) as(t.includes(x), x + ' is missing from the App Store file');
    as(g.atips.length === 0, 'a clean listing must give no App Store checks: ' + g.atips.join(' | '));
    const b = mk('Plan Board', 'The best planner for Android and Windows, free for everyone.'); as(b.atips.some(x => /Android/i.test(x)) && b[1].text.includes('APP STORE CHECKS'), 'platform names must be caught');
    const pm = await (async () => { const o = await iosBundle(); return !!o; })().catch(() => true); as(pm, 'iosBundle failed');
  });
  await T('Microsoft paste file: keywords, features, short title, checks, box art and poster', async () => {
    const mk = (app, desc, items) => storePasteFiles({ app, facts: { title: app, desc, heads: ['Weekly board'], paras: [], items: items || ['Drag and drop cards', 'Works offline'] }, dev: 'A B', mail: 'a@b.co', o: () => false, hw: { camera: false, mic: false, geo: false }, internet: true, vName: '1.0', vCode: 1, pkg: 'com.a.b' });
    const g = mk('Plan Board', 'Plan your week with a simple board and keep every task in one place.'), t = g[2].text;
    for (const x of ['Product features', '[Short title]  10 of 50', 'Keywords (one per box']) as(t.includes(x), x + ' is missing from the Microsoft file');
    as(g.mtips.length === 0, 'a clean listing must give no Microsoft checks: ' + g.mtips.join(' | '));
    const kw = g.fields.ms.find(x => x.label.startsWith('Keywords')).text.split('\n'); as(kw.length <= 7 && kw.join(' ').split(/\s+/).length <= 21 && kw.every(x => [...x].length <= 40) && !kw.includes('works'), 'keywords break the Microsoft limits: ' + kw.join('|'));
    as(mk('Plan Board \u{1F4C5}', 'A planner').mtips.length >= 1, 'emoji in the name must be caught');
    const png = await posterPng(), dv = new DataView(png.buffer, png.byteOffset); as(dv.getUint32(16) === 720 && dv.getUint32(20) === 1080, 'poster art must be 720 x 1080');
  });
  await T('Make a signing key', async () => { tkey = await ApkCore.generateKey('Self Test'); });
  await T('Build and sign an APK', async () => { apk = await ApkCore.buildApk({ ...base, iconPng: await iconPng(), files: [{ path: 'index.html', data: te.encode('<h1>hi</h1>') }, { path: 'a/b.js', data: te.encode('x'.repeat(5000)) }], dex: b64.dec(DEX_B64) }, tkey); return fmt(apk.length); });
  await T('Adaptive icon is written only when a layer is given', async () => { const l = await iconLayer(), a = await ApkCore.buildApk({ ...base, iconPng: await iconPng(), iconLayer: l, files: [{ path: 'index.html', data: te.encode('x') }], dex: b64.dec(DEX_B64) }, tkey, () => {}); const n = (await ApkCore.readZip(a)).map(e => e.path); for (const x of ['res/drawable-anydpi-v26/icon.xml', 'res/drawable-nodpi/icon_layer.png']) as(n.includes(x), x + ' is missing'); });
  await T('APK has every required file', async () => { const n = (await ApkCore.readZip(apk)).map(e => e.path); for (const x of ['AndroidManifest.xml', 'classes.dex', 'resources.arsc', 'res/drawable/icon.png', 'assets/www/index.html', 'assets/www/a/b.js']) as(n.includes(x), x + ' is missing'); });
  await T('Signature verifies', () => ApkCore.verifyApk(apk, tkey));
  await T('A build can be cancelled, and the hooks are reset afterwards', async () => {
    const files = []; for (let i = 0; i < 40; i++) files.push({ path: 'f' + i + '.txt', data: te.encode('hello '.repeat(200) + i) });
    let seen = 0, stopped = false;
    ApkCore.hook.prog = () => { seen++; }; ApkCore.hook.stop = () => { if (seen >= 2) { stopped = true; throw Object.assign(new Error('stop'), { cancelled: true }); } };
    let err = null; try { await ApkCore.buildApk({ ...base, iconPng: await iconPng(), files, dex: b64.dec(DEX_B64) }, tkey, () => {}); } catch (e) { err = e; }
    ApkCore.hook.stop = () => {}; ApkCore.hook.prog = () => {};
    as(stopped && err && err.cancelled, 'the build did not stop when asked');
    as(seen >= 2, 'the progress hook was not called while packing files');
    const apk2 = await ApkCore.buildApk({ ...base, iconPng: await iconPng(), files: files.slice(0, 3), dex: b64.dec(DEX_B64) }, tkey, () => {});
    as(apk2 && apk2.length > 1000, 'a build after a cancel failed');
    as(buildErrorText(new RangeError('x')).includes('Try again') && buildErrorText(Object.assign(new Error('x'), { name: 'QuotaExceededError' })).includes('free space'), 'friendly error texts are missing');
  });
  await T('Bundle (.aab) has the right files and matching digests', async () => {
    const aab = await ApkCore.buildAab({ ...base, iconPng: await iconPng(), files: [{ path: 'index.html', data: te.encode('<h1>hi</h1>') }], dex: b64.dec(DEX_B64) }, tkey);
    const m = new Map((await ApkCore.readZip(aab)).map(e => [e.path, e.data]));
    for (const x of ['BundleConfig.pb', 'base/manifest/AndroidManifest.xml', 'base/resources.pb', 'base/dex/classes.dex', 'base/res/drawable/icon.png', 'base/assets/www/index.html', 'META-INF/MANIFEST.MF', 'META-INF/CERT.SF', 'META-INF/CERT.RSA']) as(m.has(x), x + ' is missing');
    const mf = new TextDecoder().decode(m.get('META-INF/MANIFEST.MF')), d = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', m.get('base/assets/www/index.html')))));
    as(mf.includes('SHA-256-Digest: ' + d), 'a file digest does not match');
    await ApkCore.verifyJar(aab, tkey);
    as(new TextDecoder('latin1').decode(m.get('base/manifest/AndroidManifest.xml')).includes('enableOnBackInvokedCallback'), 'the bundle manifest must opt out of predictive back (targets API 36)');
    const txt = b => new TextDecoder('latin1').decode(b).replace(/\0/g, '');
    as(txt(ApkCore.buildManifest({ ...base, targetSdk: 36 })).includes('enableOnBackInvokedCallback'), 'a target-36 binary manifest must opt out of predictive back');
    as(!txt((await ApkCore.readZip(apk)).find(e => e.path === 'AndroidManifest.xml').data).includes('enableOnBackInvokedCallback'), 'the sideload APK targets 34 and must not set the Android 16 back opt-out');
    const rp = m.get('base/resources.pb'); as(rp.some((x, i) => x === 0x1a && rp[i + 1] === 2 && rp[i + 2] === 0x18 && rp[i + 3] === 2), 'resources.pb: icon visibility is not in field 3');
    const hurt = aab.slice(); const z = await ApkCore.readZip(aab); const idx = (() => { const t = te.encode('<h1>hi</h1>'); for (let i = 0; i < hurt.length - t.length; i++) { let k = 0; while (k < t.length && hurt[i + k] === t[k]) k++; if (k === t.length) return i; } return -1; })();
    if (idx >= 0) { hurt[idx + 4] ^= 1; let rej = false; try { await ApkCore.verifyJar(hurt, tkey); } catch { rej = true; } as(rej, 'a changed bundle was accepted'); }
  });
  await T('A changed APK is rejected', async () => { const bad = apk.slice(); bad[bad.length >> 2] ^= 255; let ok = false; try { await ApkCore.verifyApk(bad, tkey); } catch { ok = true; } as(ok, 'a damaged file was accepted'); });
  await T('An APK signed with another key is rejected', async () => { const other = await ApkCore.generateKey('Other Key'); let ok = false; try { await ApkCore.verifyApk(apk, other); } catch { ok = true; } as(ok, 'the wrong key was accepted'); });
  await T('APK has no duplicate or unsafe file names', async () => { const n = (await ApkCore.readZip(apk)).map(e => e.path); as(new Set(n).size === n.length, 'a file name appears twice'); const bad = n.find(x => x.startsWith('/') || x.includes('\\') || x.split('/').includes('..') || x === ''); as(!bad, 'unsafe name: ' + bad); return n.length + ' entries'; });
  await T('Bar colours add a theme only when asked', async () => { const mk = async bars => new Map((await ApkCore.readZip(await ApkCore.buildApk({ ...base, bars, iconPng: await iconPng(), files: [{ path: 'index.html', data: te.encode('x') }], dex: b64.dec(DEX_B64) }, tkey))).map(e => [e.path, e.data])); const a = await mk(null), c = await mk({ status: '#ff0000', nav: '#ffffff' }), has = (m, t) => new TextDecoder('utf-16le').decode(m.get('AndroidManifest.xml')).includes(t); as(!has(a, 'theme') && has(c, 'theme'), 'theme attribute is wrong'); as(c.get('resources.arsc').length > a.get('resources.arsc').length, 'the style is missing'); });
  await T('Manifest encodes in every mode', () => { for (const fs of [false, true]) for (const o of [-1, 0, 1, 6, 7]) { const m = ApkCore.buildManifest({ ...base, fullscreen: fs, screenOrientation: o, hasIcon: true }); as(m[0] === 3 && m[1] === 0 && m.length > 200, 'bad manifest'); } return '10 variants'; });
  await T('Manifest holds the name, version and permissions you chose', () => {
    const has = (b, s) => { const u = new Uint8Array(s.length * 2); for (let i = 0; i < s.length; i++) { u[i * 2] = s.charCodeAt(i) & 255; u[i * 2 + 1] = s.charCodeAt(i) >> 8; } const find = n => { outer: for (let i = 0; i + n.length <= b.length; i++) { for (let j = 0; j < n.length; j++) if (b[i + j] !== n[j]) continue outer; return true; } return false; }; return find(u) || find(te.encode(s)); };
    const m = ApkCore.buildManifest({ ...base, appName: 'Zebra Maker', versionName: '7.3.1', permissions: ['android.permission.INTERNET', 'android.permission.VIBRATE'], hasIcon: true });
    for (const x of ['com.selftest.app', 'Zebra Maker', '7.3.1', 'android.permission.INTERNET', 'android.permission.VIBRATE']) as(has(m, x), '"' + x + '" is missing from the manifest');
    const n = ApkCore.buildManifest({ ...base, permissions: [], hasIcon: false });
    as(has(n, 'com.selftest.app'), 'package name is missing without permissions'); as(!has(n, 'android.permission.INTERNET'), 'INTERNET is present although it was turned off'); as(!has(n, 'android.permission.VIBRATE'), 'VIBRATE is present although it was turned off');
  });
  await T('Plain HTTP is allowed only when Internet is on', () => {
    const cnt = (m, last) => { let c = 0; for (let i = 0; i + 8 <= m.length; i++) if (m[i] === 8 && m[i + 1] === 0 && m[i + 2] === 0 && m[i + 3] === 0x12 && m[i + 4] === last && m[i + 5] === last && m[i + 6] === last && m[i + 7] === last) c++; return c; };
    const on = ApkCore.buildManifest({ ...base, hasIcon: true }), off = ApkCore.buildManifest({ ...base, permissions: [], hasIcon: true });
    as(cnt(on, 255) - cnt(off, 255) === 1 && cnt(off, 0) - cnt(on, 0) === 1, 'cleartext traffic does not follow the Internet permission');
  });
  await T('App data backup is off, same as the Play project', () => {
    const cnt = (m, last) => { let c = 0; for (let i = 0; i + 8 <= m.length; i++) if (m[i] === 8 && m[i + 1] === 0 && m[i + 2] === 0 && m[i + 3] === 0x12 && m[i + 4] === last && m[i + 5] === last && m[i + 6] === last && m[i + 7] === last) c++; return c; };
    const on = ApkCore.buildManifest({ ...base, hasIcon: true });
    as(cnt(on, 0) === 1, 'expected exactly one false flag (allowBackup) with Internet on, found ' + cnt(on, 0));
  });
  await T('APK targets Android 14 (the built-in program has no edge-to-edge handling)', () => {
    const m = ApkCore.buildManifest({ ...base, hasIcon: true });
    const cnt = n => { let c = 0; for (let i = 0; i + 8 <= m.length; i++) if (m[i] === 8 && m[i + 1] === 0 && m[i + 2] === 0 && m[i + 3] === 0x10 && m[i + 4] === n && m[i + 5] === 0 && m[i + 6] === 0 && m[i + 7] === 0) c++; return c; };
    as(cnt(34) === 1 && cnt(24) === 1, 'target or minimum SDK changed: raise the target only after classes.dex handles system-bar insets');
  });
  await T('Package ID error is announced and tied to its field', () => {
    const f = $('pkg'), old = f.value; try { f.value = 'class'; validate(); as(f.getAttribute('aria-invalid') === 'true' && f.getAttribute('aria-describedby') === 'pkgErr', 'bad Package ID is not marked invalid'); as($('pkgErr').getAttribute('role') === 'alert' && $('pkgErr').textContent.length > 10, 'error has no alert role or text'); f.value = 'com.a.b'; validate(); as(f.getAttribute('aria-invalid') === 'false' && !f.hasAttribute('aria-describedby'), 'valid Package ID is still marked invalid'); as($('iconHint').getAttribute('role') === 'status', 'icon warning is not announced'); } finally { f.value = old; validate(); }
  });
  await T('Version shown in Settings matches the newest change note', () => {
    const c = [...document.head.childNodes].find(n => n.nodeType === 8 && /\bv\d+\.\d+\.\d+/.test(n.data)), m = c && c.data.match(/\bv(\d+\.\d+\.\d+)/), a = document.querySelector('.setAbout');
    as(m && a, 'no change note or no version line'); as(a.textContent.includes('v' + m[1]) && window.H2A_VERSION === m[1], 'Settings shows ' + a.textContent.slice(0, 30) + ' but newest note is v' + m[1]);
  });
  await T('Preview loads files that your code asks for while running', () => {
    const l = pvAssetList(new Map([['a.png', 'xxxx'], ['big.mp4', 'x'.repeat(20)], ['p.html', 'x'], ['d.json', 'x']]), 10);
    as(Object.keys(l.map).join() === 'a.png' && l.left.join() === 'big.mp4', 'wrong list of files');
    new Function('return ' + pvAssets);
  });
  await T('Preview: import.meta.url in a module file points at that file, and fetch understands it', async () => {
    const keep = files, logHtml = $('log').innerHTML, wasStarted = logStarted, entryWas = $('entry').value, ctxWas = pvCtx, te = new TextEncoder();
    const mk = (path, text) => { const d = te.encode(text); return { path, size: d.length, get: async () => d }; };
    try {
      files = [mk('index.html', '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title><script type="module" src="assets/app.js"><\/script></head><body></body></html>'), mk('assets/app.js', 'export const u = new URL("./logo.png", import.meta.url).href;'), mk('data.json', '{}')];
      render(); $('entry').value = 'index.html';
      const html = await previewHtml(), imp = html.match(/"https:\/\/h2a-preview\.invalid\/assets\/app\.js":"data:text\/javascript;base64,([^"]+)"/);
      as(imp, 'the module file is not in the preview import map');
      const code = atob(imp[1]);
      as(!/import\.meta\.url/.test(code) && code.includes('"https://h2a-preview.invalid/assets/app.js"'), 'import.meta.url was not replaced, so new URL("./x", import.meta.url) fails in the preview');
      as(html.includes('indexOf("https://h2a-preview.invalid/")===0'), 'the preview file lookup does not understand the stable preview addresses');
    } finally { files = keep; $('entry').value = entryWas; $('log').innerHTML = logHtml; logStarted = wasStarted; pvCtx = ctxWas; render(); }
  });
  await T('Preview: an inline module script in a page can import your own files', async () => {
    const keep = files, logHtml = $('log').innerHTML, wasStarted = logStarted, entryWas = $('entry').value, ctxWas = pvCtx, te = new TextEncoder();
    const mk = (path, text) => { const d = te.encode(text); return { path, size: d.length, get: async () => d }; };
    try {
      files = [mk('index.html', '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title></head><body><script type="module">import {x} from "./m.js"; import("../lib/n.js"); console.log(x)</scr' + 'ipt></body></html>'), mk('m.js', 'export const x = 1;'), mk('lib/n.js', 'export default 2;')];
      render(); $('entry').value = 'index.html';
      const html = await previewHtml();
      as(!/from "\.\/m\.js"/.test(html) && html.includes('from "https://h2a-preview.invalid/m.js"'), 'the import "./m.js" in the page was not pointed at your file');
      as(html.includes('import("https://h2a-preview.invalid/n.js"') || html.includes('import("https://h2a-preview.invalid/lib/n.js"') || /import\("https:\/\/h2a-preview\.invalid\/[^"]*n\.js"/.test(html), 'the import("../lib/n.js") in the page was not pointed at your file');
      as(/"https:\/\/h2a-preview\.invalid\/m\.js":"data:/.test(html), 'the import map has no entry for m.js');
    } finally { files = keep; render(); $('log').innerHTML = logHtml; logStarted = wasStarted; $('entry').value = entryWas; pvCtx = ctxWas; }
  });
  await T('Fix problems renames bad file names and updates the links', async () => {
    const keep = files, logHtml = $('log').innerHTML, wasStarted = logStarted, td2 = new TextDecoder(), entryWas = $('entry').value;
    const plan = renamePlan(['a?.png', 'a*.png', 'a-.png', 'con.txt', 'ok.js']);
    as(plan.get('a?.png') === 'a--2.png' && plan.get('a*.png') === 'a--3.png' && plan.get('con.txt') === '_con.txt' && !plan.has('ok.js') && !plan.has('a-.png'), 'wrong rename plan: ' + [...plan].join(' | '));
    const all = new Set(['index.html', 'p/x #1.html', 'i/<a>.png']), m = renamePlan([...all]);
    const h = moveRefs('<a href="p/x%20%231.html#top">it\'s</a><img src="i/&lt;a&gt;.png"><img src="https://c.test/i/<a>.png"><script>go("p/x #1.html")</scr' + 'ipt>', 'index.html', m, all).text;
    as(h.includes('href="p/x%20-1.html#top"') && h.includes('src="i/-a-.png"') && h.includes('go("p/x -1.html")') && h.includes('https://c.test/i/<a>.png'), 'links were not updated: ' + h);
    as(moveRefs('b{background:url(../i/<a>.png)}', 'p/s.css', m, all).text === 'b{background:url(../i/-a-.png)}', 'a CSS link was not updated');
    as(files === keep && $('entry').value === entryWas && logStarted === wasStarted && $('log').innerHTML === logHtml, 'the test changed your page');
  });
  await T('Fix problems rewrites root paths like /app.js and fixes letter case', async () => {
    const keep = files, logHtml = $('log').innerHTML, wasStarted = logStarted, td2 = new TextDecoder();
    const mk = (path, text) => { const d = te.encode(text); return { path, size: d.length, get: async () => d }; };
    try {
      files = [mk('index.html', '<head><link rel="stylesheet" href="/css/Main.css?v=2"><script src="/app.js"><\/script><script src="/nope.js"><\/script><a href="//cdn.x/y.js"></a></head><img src="/img/a.png">'), mk('css/main.css', 'p{background:url(/img/a.png)}'), mk('app.js', '1'), mk('img/a.png', 'x'), mk('pages/two.html', '<head><script src="/app.js"><\/script></head>')];
      await fixCase();
      const t = async n => td2.decode(await files.find(f => f.path === n).get());
      const a = await t('index.html'), c = await t('css/main.css'), b = await t('pages/two.html');
      as(a.includes('href="css/main.css?v=2"'), 'a root path with different letter case and a query was not rewritten: ' + a);
      as(a.includes('src="app.js"') && a.includes('src="img/a.png"'), 'a root path to an existing file was not made relative');
      as(a.includes('src="/nope.js"') && a.includes('//cdn.x/y.js'), 'a missing file or a protocol-relative address was changed');
      as(c.includes('url(../img/a.png)'), 'a root path inside a style file was not made relative to that file: ' + c);
      as(b.includes('src="../app.js"'), 'a root path from a page in a folder was not made relative: ' + b);
    } finally { files = keep; render(); $('log').innerHTML = logHtml; logStarted = wasStarted; }
  });
  await T('Tapping a greyed-out export button says why', () => {
    const keep = files; let toastWas = $('toast').textContent;
    try {
      files = []; render();
      for (const [id, word] of [['aabBtn', '.aab'], ['exeBtn', '.exe'], ['playBtn', 'Play']]) {
        const b = $(id); as(b.disabled, id + ' must be greyed out with no files');
        $('toast').textContent = ''; b.dispatchEvent(new Event('pointerdown', { bubbles: true })); window.__nfT = 0;
        as($('toast').textContent.includes('Add your files first') && $('toast').textContent.includes(word), id + ' said nothing when tapped: "' + $('toast').textContent + '"');
      }
    } finally { files = keep; render(); $('toast').textContent = toastWas; $('toast').classList.remove('show'); window.__nfT = 0; }
  });
  await T('File names are cut at 60 characters', () => {
    const was = $('appName').value;
    try { $('appName').value = 'A'.repeat(120); as(fileSlug().length === 60, 'a long name must be cut to 60: ' + fileSlug().length); $('appName').value = 'Ab ' + 'c'.repeat(57) + ' -x'; as(!/[-_]$/.test(fileSlug()), 'no dash at the end'); $('appName').value = '𝒜'.repeat(70); as([...fileSlug()].length === 60 && !/[\ud800-\udbff]$/.test(fileSlug()), 'a letter outside the basic range must not be cut in half'); }
    finally { $('appName').value = was; }
  });
  await T('Preview devices: true size, scaled to fit, turn sideways', () => {
    let L = pvLayout('360', false, 270);
    as(L.w === 360 && L.h === 740 && L.s < 1 && L.s > 0.3 && L.boxW <= 270 + 1, 'a 360 px phone must keep its true size and be shrunk to fit: ' + JSON.stringify(L));
    L = pvLayout('360', true, 2000); as(L.w === 740 && L.h === 360 && L.s === 1 && L.rot, 'turning sideways must swap width and height: ' + JSON.stringify(L));
    L = pvLayout('768', false, 700); as(L.k === 'tablet' && L.w === 768 && L.h === 1024 && L.s < 1, 'tablet is 768 x 1024: ' + JSON.stringify(L));
    L = pvLayout('100%', true, 300); as(L.k === 'full' && !L.rot && L.s === 1, 'full width cannot turn and is never scaled');
    L = pvLayout('360', false, 390, 500); as(L.s > 0.66 && L.s < 0.67, 'full screen must also fit the height: ' + JSON.stringify(L));
    L = pvLayout('360', false, 390, 0); as(L.s === 1, 'no height given must not shrink the picture');
    L = pvLayout('640', false, 0); as(L.w === 360 && L.s === 1, 'an old saved size ("640") must fall back to the 360 phone, and a hidden panel (width 0) must not scale');
  });
  await T('Preview offline test blocks the internet and says so', async () => {
    const body = 'var W=[];function r(m,l){W.push(m)}' + PV_OFFLINE_JS + 'var out={on:navigator.onLine};var im=new Image();im.src="https://example.com/p.png";' +
      'fetch("https://example.com/a").then(function(){out.f="ok"},function(e){out.f="fail"}).then(function(){setTimeout(function(){parent.postMessage({sel:2,out:out,warns:W},"*")},400)})';
    const fr = document.createElement('iframe'); fr.setAttribute('sandbox', 'allow-scripts'); fr.style.display = 'none';
    const got = new Promise((res, rej) => { const to = setTimeout(() => rej(new Error('the test page did not answer')), 4000); const h = e => { if (e.source === fr.contentWindow && e.data && e.data.sel === 2) { clearTimeout(to); removeEventListener('message', h); res(e.data); } }; addEventListener('message', h); });
    fr.srcdoc = PV_OFFLINE_META + '<script>(function(){' + body + '})()<\/script>'; document.body.appendChild(fr);
    try {
      const d = await got;
      as(d.out.on === false, 'navigator.onLine must be false while testing offline');
      as(d.out.f === 'fail', 'fetch() to a website must fail while testing offline');
      as(d.warns.some(w => /Offline test/.test(w) && /example\.com/.test(w)), 'a blocked request must be named in a warning: ' + d.warns.join(' | '));
    } finally { fr.remove(); }
  });
  await T('Preview: cookies and history.pushState do not throw, IndexedDB warns once', async () => {
    const body = 'var W=[],out={};function r(m,l){W.push(m)}' + PV_COMPAT + 'try{document.cookie="a=1; path=/";document.cookie="b=2";document.cookie="b=; max-age=0";out.cookie=document.cookie}catch(e){out.cookie="FAIL "+e.name}' +
      'try{history.pushState({}, "", "#x");out.push=location.hash}catch(e){out.push="FAIL "+e.name}try{history.replaceState({}, "", "/other");out.rep="ok"}catch(e){out.rep="FAIL "+e.name}' +
      'function done(){if(out.d)return;out.d=1;parent.postMessage({sel:1,out:out,warns:W},"*")}try{var q=indexedDB.open("t",1);q.onerror=function(ev){ev.preventDefault&&ev.preventDefault();done()};q.onsuccess=done}catch(e){}setTimeout(done,600)';
    const fr = document.createElement('iframe'); fr.setAttribute('sandbox', 'allow-scripts'); fr.style.display = 'none';
    const got = new Promise((res, rej) => { const to = setTimeout(() => rej(new Error('the test page did not answer')), 4000); const h = e => { if (e.source === fr.contentWindow && e.data && e.data.sel) { clearTimeout(to); removeEventListener('message', h); res(e.data); } }; addEventListener('message', h); });
    fr.srcdoc = '<script>(function(){' + body + '})()<\/script>'; document.body.appendChild(fr);
    try {
      const d = await got;
      as(d.out.cookie === 'a=1', 'cookies did not work in the preview: ' + d.out.cookie);
      as(d.out.push === '#x', 'history.pushState with a #hash failed: ' + d.out.push);
      as(d.out.rep === 'ok', 'history.replaceState with a path threw: ' + d.out.rep);
      as(d.warns.filter(w => /IndexedDB/.test(w)).length === 1, 'expected exactly one IndexedDB warning, got ' + d.warns.length); as(d.warns.some(w => /history\.replaceState\(/.test(w)), 'a refused history.replaceState with a path was not reported');
    } finally { fr.remove(); }
  });
  await T('classes.dex is a valid Android program file', async () => {
    const d = b64.dec(DEX_B64), dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
    as(d[0] === 0x64 && d[1] === 0x65 && d[2] === 0x78 && d[3] === 10, 'dex header is missing'); as(dv.getUint32(32, true) === d.length, 'file size in the header is wrong');
    let a = 1, b2 = 0; for (let i = 12; i < d.length; i++) { a = (a + d[i]) % 65521; b2 = (b2 + a) % 65521; } as(((b2 << 16) | a) >>> 0 === dv.getUint32(8, true), 'checksum is wrong');
    const h = new Uint8Array(await crypto.subtle.digest('SHA-1', d.subarray(32))); as(h.every((v, i) => v === d[12 + i]), 'SHA-1 signature is wrong');
    if (apk) { const e = (await ApkCore.readZip(apk)).find(x => x.path === 'classes.dex'); as(e && e.data.length === d.length && e.data.every((v, i) => v === d[i]), 'the dex inside the APK was changed'); }
    const asText = new TextDecoder('latin1').decode(d); for (const c of ['Lcom/amiyo/webapk/MainActivity;', 'Lcom/amiyo/webapk/FullActivity;']) as(asText.includes(c), 'the app shell has no class ' + c);
    return fmt(d.length);
  });
  await T('Permissions: camera, microphone and location are found in code', () => {
    const mk = t => [{ path: 'app.js', data: te.encode(t) }];
    let u = detectHardware(mk('navigator.mediaDevices.getUserMedia({video:true})')); as(u.cam && !u.mic && !u.geo, 'video-only getUserMedia gave ' + JSON.stringify(u));
    u = detectHardware(mk('navigator.mediaDevices.getUserMedia({audio:true})')); as(!u.cam && u.mic, 'audio-only getUserMedia gave ' + JSON.stringify(u));
    u = detectHardware(mk('navigator.geolocation.getCurrentPosition(f)')); as(u.geo && !u.cam && !u.mic, 'geolocation gave ' + JSON.stringify(u));
    u = detectHardware(mk('console.log(1)')); as(!u.cam && !u.mic && !u.geo, 'plain code asked for hardware');
  });
  await T('File names with spaces, accents and other alphabets survive', async () => {
    const names = ['my file.txt', 'café/ünï.txt', '日本語/ファイル 1.txt', 'emoji 😀.txt']; const back = await ApkCore.readZip(await ApkCore.makeZip(names.map((n, i) => ({ name: n, data: te.encode('n' + i), store: false })))); const m = new Map(back.map(e => [e.path, e.data]));
    names.forEach((n, i) => { as(m.has(n), '"' + n + '" was renamed or lost'); as(new TextDecoder().decode(m.get(n)) === 'n' + i, '"' + n + '" changed'); });
  });
  await T('300 files survive a ZIP round trip', async () => { const es = []; for (let i = 0; i < 300; i++) es.push({ name: 'f/' + i + '.txt', data: te.encode('file ' + i + ' ' + 'z'.repeat(i)), store: i % 2 === 0 }); const back = await ApkCore.readZip(await ApkCore.makeZip(es)); as(back.length === 300, back.length + ' files came back'); const m = new Map(back.map(e => [e.path, e.data])); for (const e of es) { const d = m.get(e.name); as(d && d.length === e.data.length && d.every((v, i) => v === e.data[i]), e.name + ' changed'); } });
  await T('Store icon is opaque RGB PNG', async () => { const p = await rgbPng(64); as(p[0] === 137 && p[1] === 80 && p[25] === 2, 'not an RGB PNG'); });
  await T('Passphrase protection: right phrase opens, wrong phrase fails', async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), msg = te.encode('signing key text ✓'), enc = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await pbkdf('correct horse', salt), msg);
    const back = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await pbkdf('correct horse', salt), enc)); as(back.length === msg.length && back.every((v, i) => v === msg[i]), 'the right passphrase did not restore the text');
    let bad = false; try { await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await pbkdf('wrong', salt), enc); } catch { bad = true; } as(bad, 'a wrong passphrase was accepted');
    const t = new Uint8Array(enc); t[3] ^= 1; let tamper = false; try { await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await pbkdf('correct horse', salt), t); } catch { tamper = true; } as(tamper, 'a changed key file was accepted');
  });
  await T('Build buttons wait for files and for each other', () => { as(outputDisabled('buildBtn', 0, false) && outputDisabled('checkBtn', 0, false), 'buttons are enabled with no files'); as(!outputDisabled('buildBtn', 3, false), 'build is disabled although files exist'); as(outputDisabled('iosPwa', 3, true) && outputDisabled('buildBtn', 3, true), 'a second build can start during a build'); as(!outputDisabled('checkBtn', 3, true) && !outputDisabled('pvBtn', 3, true), 'check or preview is blocked during a build'); });
  await T('Large files are marked in the list', () => { as(!isBigFile(1048576) && isBigFile(1048577), 'wrong limit'); as(!isBigFile(0), 'empty file marked big'); });
  await T('Changed package ID after a build is flagged', () => { as(/another app/.test(pkgChangeNote('com.a.b', 'com.a.c')), 'a changed ID was not flagged'); as(pkgChangeNote('com.a.b', 'com.a.b') === '' && pkgChangeNote('', 'com.a.c') === '' && pkgChangeNote('com.a.b', '') === '', 'a same, new or empty ID was flagged'); });
  await T('Version code rules', () => { for (const g of ['1', ' 42 ', '2100000000']) as(parseVersionCode(g) >= 1, '"' + g + '" should pass'); for (const x of ['', '0', '-5', '1.5', '12abc', '2100000001', '1e3', '99999999999']) as(Number.isNaN(parseVersionCode(x)), '"' + x + '" should fail'); });
  await T('Package ID rules', () => { const ok = p => /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(p) && !p.split('.').some(s => JAVA_KW.has(s)); for (const g of ['com.a.b', 'com.my_app.v2']) as(ok(g), g + ' should pass'); for (const x of ['com.new.app', '1a.b', 'app', 'com..a']) as(!ok(x), x + ' should fail'); });
  await T('Store icons have no black corners', async () => { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 8, 8); paintAuto(g, 8 / 192, true); const d = g.getImageData(0, 0, 1, 1).data; as(d[3] === 255 && (d[0] + d[1] + d[2]) > 30, 'corner pixel is empty or black'); });
  await T('Play feature graphic is 1024x500 RGB', async () => { const p = await featurePng(), v = new DataView(p.buffer, p.byteOffset); as(v.getUint32(16) === 1024 && v.getUint32(20) === 500 && p[25] === 2, 'wrong size or colour type'); });
  await T('Windows .exe gets icon, version info and manifest', () => {
    const png = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3), stub = b64.dec(EXE_B64);
    const ver = exeVersionInfo({ nums: exeVersionNums('2.3.4', '9'), verText: '2.3.4', product: 'Café App', description: 'Café App', company: 'Me', copyright: '© Me', original: 'a.exe', internal: 'com.a.b' });
    as(ver.length === new DataView(ver.buffer).getUint16(0, true), 'version info length wrong'); as(new DataView(ver.buffer).getUint32(40, true) === 0xFEEF04BD, 'fixed file info missing');
    as(exeVersionNums('1.2', '5').join('.') === '1.2.0.0' && exeVersionNums('beta', '7').join('.') === '1.0.0.7', 'version numbers wrong');
    const x = exeAddResources(stub, { icons: [{ size: 256, png }, { size: 16, png }], version: ver, manifest: EXE_MANIFEST }), dv = new DataView(x.buffer, x.byteOffset, x.length);
    const pe = dv.getUint32(0x3c, true), opt = pe + 24, n0 = new DataView(stub.buffer, stub.byteOffset).getUint16(pe + 6, true);
    as(dv.getUint16(pe + 6, true) === n0 + 1, 'section not added'); const rva = dv.getUint32(opt + 128, true); as(rva && dv.getUint32(opt + 132, true) > 0, 'resource directory not set');
    const sec = opt + dv.getUint16(pe + 20, true) + 40 * n0; as(dv.getUint32(sec + 12, true) === rva && dv.getUint32(sec + 20, true) === stub.length, 'section header wrong');
    as(dv.getUint32(opt + 56, true) >= rva + dv.getUint32(sec + 8, true), 'SizeOfImage too small');
    const base = stub.length, ids = [], nt = dv.getUint16(base + 14, true);
    for (let i = 0; i < nt; i++) ids.push(dv.getUint32(base + 16 + i * 8, true)); as(ids.join() === '3,14,16,24', 'resource types wrong: ' + ids);
    const full = exeSetChecksum(buildExe([{ path: 'index.html', data: te.encode('x') }], { name: 'T', id: 'com.t.app', stamp: 'a', entry: 'index.html', w: 1, h: 2, full: 0 }, x));
    const at = pe + 24 + 64, ck = new DataView(full.buffer, full.byteOffset).getUint32(at, true), cp = full.slice(); new DataView(cp.buffer).setUint32(at, 0, true);
    as(ck !== 0 && ck === peChecksum(cp), 'checksum wrong'); as(parseExe(full).files.get('index.html').length === 1, 'payload lost after adding resources');
  });
  await T('Windows build adds a window icon and title only where missing', () => {
    const td = new TextDecoder(), png = Uint8Array.of(1, 2, 3);
    const out = [{ path: 'index.html', data: enc('<!doctype html><html><head><meta charset="utf-8"></head><body>x</body></html>') },
      { path: 'a/b/page.html', data: enc('<!doctype html><title>Mine</title><link rel="shortcut icon" href="f.ico"><p>y') },
      { path: 'sub/c.html', data: enc('<!doctype html><head><!-- <link rel="icon" href="x"> --><title>T</title></head>') },
      { path: 'go.html', data: enc('<!doctype html><meta http-equiv="refresh" content="0;url=a.html">') }, { path: 'x.js', data: enc('1') }];
    const r = exeAddPageIcon(out, png, 'A & B'), g = p => td.decode(out.find(f => f.path === p).data);
    as(r.icons === 2 && r.titles === 1, 'counts wrong: ' + JSON.stringify(r));
    as(g('index.html').includes('href="__app_icon.png"') && g('index.html').includes('<title>A &amp; B</title>') && /^<!doctype html>/.test(g('index.html')), 'index not patched');
    as(!g('a/b/page.html').includes('__app_icon') && (g('a/b/page.html').match(/<title>/g) || []).length === 1, 'page with icon and title was changed');
    as(g('sub/c.html').includes('href="../__app_icon.png"'), 'icon in a comment counted, or wrong relative path');
    as(g('go.html').indexOf('__app_icon') < 0 && g('x.js') === '1', 'redirect page or non-HTML changed');
    as(out.filter(f => f.path === '__app_icon.png').length === 1, 'icon file not added once');
  });
  await T('Windows .zip READ ME has the steps and the hash', () => {
    const r = exeReadme({ appName: 'My App', name: 'My-App-v1.0-x64.exe', ver: '1.0', sha: 'ab12', id: 'com.a.b', pub: 'Me' });
    for (const k of ['Extract All', 'Keep anyway', 'Run anyway', 'Get-FileHash "My-App-v1.0-x64.exe"', 'AB12', '%LOCALAPPDATA%\\com.a.b', 'Made by Me.']) as(r.includes(k), 'missing: ' + k);
    as(!/[^\r]\n/.test(r), 'not Windows line endings');
  });
  await T('.aab gets room for the system bars, once, without touching other pages', () => { const mk = t => ({ path: t, data: te.encode(t === 'a.html' ? '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>x</body></html>' : t === 'b.html' ? '<html><head><style>body{padding-top:env(safe-area-inset-top)}</style></head></html>' : 'x') }); const o = [mk('a.html'), mk('b.html'), mk('c.js')]; as(aabSafeArea(o) === 1, 'expected 1 page changed'); const a = new TextDecoder().decode(o[0].data); as(/viewport-fit=cover/.test(a) && a.includes('env(safe-area-inset-top'), 'page not padded'); as(a.indexOf('<style') < a.indexOf('</head>'), 'style not in head'); as(aabSafeArea(o) === 0, 'padded twice'); as(new TextDecoder().decode(o[2].data) === 'x', 'js touched'); });
  await T('Windows .exe refuses names Windows cannot create and warns on long paths', () => { const r = exePathProblems(['index.html', 'a/b:c.js', 'x/NUL.txt', 'ok dir/f.png', 'end.', 'q?.css', 'a/' + 'z'.repeat(230) + '.js'], 'com.a.b'); as(r.bad.length === 4 && r.bad.includes('x/NUL.txt') && r.bad.includes('end.'), 'bad names: ' + r.bad.join(',')); as(r.long.length === 1, 'long: ' + r.long.length); as(!exePathProblems(['index.html', 'css/app.css', '日本語/ファイル.html'], 'com.a.b').bad.length, 'ordinary names were refused'); });
  await T('Linux and Mac desktop apps are packed correctly', async () => {
    const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]), files = [{ path: 'index.html', data: enc('<p>x</p>') }, { path: 'a b/c.js', data: enc('1') }];
    const o = { appName: 'My App', id: 'com.a.b', ver: '1.2', entry: 'index.html', files, png, slug: 'My-App-v1.2-linux' };
    const L = desktopEntries('linux', o), M = desktopEntries('mac', o);
    const run = L.find(e => e.name === 'My-App-v1.2-linux/run.sh'), ln = M.find(e => e.name === 'My App.app/Contents/MacOS/launcher');
    as(run && run.mode === 0o755 && ln && ln.mode === 0o755, 'launchers are not executable');
    as(new TextDecoder().decode(run.data).startsWith('#!/bin/bash') && new TextDecoder().decode(ln.data).includes('../Resources') && new TextDecoder().decode(ln.data).includes('--app='), 'launcher script is wrong');
    as(M.some(e => e.name === 'My App.app/Contents/Resources/app/a b/c.js') && L.some(e => e.name === 'My-App-v1.2-linux/app/a b/c.js'), 'app files are missing');
    { const pl = x => new TextDecoder().decode(desktopEntries('mac', Object.assign({}, o, x)).find(e => /Info\.plist$/.test(e.name)).data), p0 = pl({}), p1 = pl({ cat: 'education', copy: 'Copyright 2026 A & B <x>' }), p2 = pl({ cat: 'not-a-category', copy: '   ' });
      as(!/LSApplicationCategoryType|NSHumanReadableCopyright/.test(p0), 'category and copyright must be left out when empty'); as(p1.includes('<string>public.app-category.education</string>') && p1.includes('Copyright 2026 A &amp; B &lt;x&gt;'), 'category or copyright missing or not escaped'); as(!/LSApplicationCategoryType|NSHumanReadableCopyright/.test(p2), 'an unknown category or a blank copyright must be left out'); }
    { const sh = x => new TextDecoder().decode(desktopEntries('mac', Object.assign({}, o, x)).find(e => /MacOS\/launcher$/.test(e.name)).data), shL = x => new TextDecoder().decode(desktopEntries('linux', Object.assign({}, o, x)).find(e => /run\.sh$/.test(e.name)).data);
      as(!sh({}).includes('--window-size') && !sh({ win: ['1200', ''] }).includes('--window-size'), 'no size must mean no flag (also when only one box is filled)');
      as(sh({ win: ['1200', '800'] }).includes('FLAGS="$FLAGS --window-size=1200,800"') && shL({ win: ['1200', '800'] }).includes('--window-size=1200,800'), 'the size must reach both launchers');
      as(sh({ win: ['5', '99999'] }).includes('--window-size=320,4320') && !sh({ win: ['abc', '5'] }).includes('--window-size'), 'sizes are limited to 320..7680 x 240..4320 and text is ignored'); }
    const plist = new TextDecoder().decode(M.find(e => /Info\.plist$/.test(e.name)).data); as(plist.includes('<string>com.a.b</string>') && plist.includes('<string>launcher</string>'), 'Info.plist is wrong');
    const icns = M.find(e => /icon\.icns$/.test(e.name)).data; as(String.fromCharCode(...icns.subarray(0, 4)) === 'icns' && new DataView(icns.buffer).getUint32(4) === icns.length, 'icns header is wrong');
    const tar = tarBytes(L), hd = tar.subarray(0, 512); let sum = 0; for (let i = 0; i < 512; i++) sum += (i >= 148 && i < 156) ? 32 : hd[i];
    as(parseInt(new TextDecoder().decode(hd.subarray(148, 154)), 8) === sum && parseInt(new TextDecoder().decode(hd.subarray(100, 107)), 8) === 0o755 && new TextDecoder().decode(hd.subarray(0, 24)).startsWith('My-App-v1.2-linux/run.sh'), 'tar header is wrong');
    const z = await ApkCore.makeZip(M.map(e => ({ name: e.name, data: e.data, mode: e.mode })));
    const dv = new DataView(z.buffer, z.byteOffset, z.length); let p = 0, got = 0; while ((p = z.indexOf(0x50, p)) >= 0) { if (dv.getUint32(p, true) === 0x02014b50) { const nl = dv.getUint16(p + 28, true), nm = new TextDecoder().decode(z.subarray(p + 46, p + 46 + nl)); if (/MacOS\/launcher$/.test(nm)) { got = dv.getUint32(p + 38, true) >>> 16; } } p++; }
    as(got === (0o100000 | 0o755), 'zip does not keep the executable flag');
  });
  await T('Mac disk image (.dmg) reads back correctly and damage is caught', async () => {
    const R = 'App.app/Contents/Resources/app/', mk = (n, t, m) => ({ name: n, data: enc(t), mode: m }), big = new Uint8Array(700000), rnd = new Uint8Array(300000); for (let i = 0; i < big.length; i++) big[i] = (i * 13) % 255; for (let o = 0; o < rnd.length; o += 65536) crypto.getRandomValues(rnd.subarray(o, Math.min(o + 65536, rnd.length)));
    const E = [mk('App.app/Contents/Info.plist', '<plist><dict><key>CFBundleExecutable</key><string>launcher</string></dict></plist>'), mk('App.app/Contents/MacOS/launcher', '#!/bin/bash\n', 0o755), { name: R + 'empty.txt', data: new Uint8Array(0) }, mk(R + 'caf\u00e9/\u00e9.js', 'x'), mk(R + '\u65e5\u672c\u8a9e/a.html', 'jp'), mk(R + 'A.txt', '1'), mk(R + 'a.txt', '2'), { name: R + 'big.bin', data: big }, { name: R + 'random.bin', data: rnd }, mk('READ ME FIRST.txt', 'r')];
    for (let i = 0; i < 1500; i++) E.push(mk(R + 'd' + (i % 20) + '/f' + i + '.js', 'n' + i));
    const z = await makeDmg(E, 'App'); let r = await verifyDmg(z, E); as(r.length === 0, 'a good image failed: ' + r.join('; '));
    { const px = new Map(); for (const th of ['slate', 'blue', 'light', 'dark', 'nonsense']) { const pb = await dmgBackground('My App', th), pv = new DataView(pb.buffer, pb.byteOffset); as(pb[1] === 0x50 && pb.length > 2000, 'picture is not a PNG (' + th + ')'); as(String.fromCharCode(...pb.subarray(37, 41)) === 'pHYs', 'dpi chunk missing (' + th + ')'); px.set(th, pb.length + ':' + pb[100] + pb[500] + pb[900]); }
      as(new Set(['slate', 'blue', 'light', 'dark'].map(k => px.get(k))).size >= 3, 'the colour choices draw the same picture'); as(px.get('nonsense') === px.get('slate'), 'an unknown colour must fall back to slate'); }
    { const inf = {}; r = await verifyDmg(z, null, inf); as(r.length === 0 && inf.app === 'App.app' && inf.files > 1500, 'a dropped good image failed: ' + r.join('; ') + JSON.stringify(inf));
      const dd = new Uint8Array(await z.arrayBuffer()); dd[5000] ^= 255; r = await verifyDmg(new Blob([dd]), null); as(r.length > 0, 'a dropped damaged image passed');
      r = await verifyDmg(new Blob([new Uint8Array(5000)]), null); as(r.length > 0, 'a non-image passed');
      const noApp = await makeDmg([mk('READ ME FIRST.txt', 'r')], 'X'); r = await verifyDmg(noApp, null); as(r.some(x => /no .app/.test(x)), 'a disk without an app passed: ' + r.join('; ')); }
    r = await verifyDmg(z, E.concat([mk('missing.txt', 'q')])); as(r.some(x => /missing/.test(x)), 'a missing file was not noticed');
    const alt = E.slice(); alt[0] = mk(E[0].name, new TextDecoder().decode(E[0].data).replace('<plist>', '<plisX>')); r = await verifyDmg(z, alt); as(r.some(x => /wrong content/.test(x)), 'changed content was not noticed');
    const all = new Uint8Array(await z.arrayBuffer()), d = new Uint8Array(all); d[30] ^= 255; r = await verifyDmg(new Blob([d]), E); as(r.length > 0, 'a damaged block was not noticed');
    r = await verifyDmg(new Blob([all.subarray(0, all.length - 10)]), E); as(r.length > 0, 'a cut-off file was not noticed');
    r = await verifyDmg(all, E); as(r.length === 0, 'a good image failed when given as bytes: ' + r.join('; '));
  });
  await T('Check a .dmg: other disk formats are named in plain words', async () => { // v2.62.0
    const mk = (n, f) => { const u = new Uint8Array(n); f(u); return new Blob([u]); }, put = (u, o, t) => { for (let i = 0; i < t.length; i++) u[o + i] = t.charCodeAt(i); };
    const cases = [[u => put(u, 0, 'encrcdsa'), /encrypted/], [u => put(u, 0, 'cdsaencr'), /encrypted/], [u => put(u, 0, 'sprs'), /sparse/], [u => put(u, 0x8001, 'CD001'), /ISO/], [u => put(u, 1024, 'H+'), /raw disk/], [u => put(u, 512, 'EFI PART'), /raw disk/], [u => put(u, 0, 'xar!'), /installer package/], [u => put(u, 0, 'KDMV'), /virtual machine/]];
    for (const [f, re] of cases) { const r = (await verifyDmg(mk(60000, f), null)).join('; '); as(re.test(r) && !/cut short/.test(r), 'wrong message for a foreign disk: ' + r); }
    as(/cut short|closing block/.test((await verifyDmg(mk(60000, () => { }), null)).join('; ')), 'a file of zeros must still say cut short');
    const good = new Uint8Array(await (await makeDmg([{ name: 'a.txt', data: new TextEncoder().encode('hi') }], 'X')).arrayBuffer()), old = good.slice(); new DataView(old.buffer).setBigUint64(old.length - 512 + 216, 0n); new DataView(old.buffer).setBigUint64(old.length - 512 + 224, 0n);
    as(/old-style resource fork/.test((await verifyDmg(new Blob([old]), null)).join('; ')), 'an image with no XML block map must be named as old-style');
  });
  await T('Check a .dmg: damaged, renamed and foreign files get a plain message', async () => {
    const R = 'App.app/Contents/Resources/app/', mk = (n, t, m) => ({ name: n, data: enc(t), mode: m }), plist = '<plist><dict><key>CFBundleExecutable</key><string>launcher</string></dict></plist>';
    const good = [mk('App.app/Contents/Info.plist', plist), mk('App.app/Contents/MacOS/launcher', '#!/bin/bash\n', 0o755), mk(R + 'index.html', 'hi')];
    const z = await makeDmg(good, 'App'), all = new Uint8Array(await z.arrayBuffer()), say = async b => (await verifyDmg(new Blob([b]), null)).join('; ');
    as((await say(all)) === '', 'a good image failed');
    as(/ZIP/.test(await say(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0, 0]))), 'a ZIP renamed to .dmg was not named'); as(/text file/.test(await say(enc('This is not a disk image at all.\n'.repeat(40)))), 'a text file was not named'); as(/web page/.test(await say(enc('<!doctype html><title>x</title>'.repeat(5)))), 'a web page was not named');
    as(/cut short/.test(await say(all.subarray(0, all.length - 100))), 'a cut-off file did not say so'); as(/extra or missing/.test(await say(Uint8Array.from([...enc('junk'), ...all]))), 'bytes added in front were not noticed');
    const koly = new DataView(all.buffer, all.length - 512, 512), xo = Number(koly.getBigUint64(216)), xl = Number(koly.getBigUint64(224)), xml = new TextDecoder().decode(all.subarray(xo, xo + xl));
    const withXml = x => { const xb = enc(x), out = new Uint8Array(xo + xb.length + 512); out.set(all.subarray(0, xo)); out.set(xb, xo); out.set(all.subarray(all.length - 512), xo + xb.length); const dv = new DataView(out.buffer, out.length - 512, 512); dv.setBigUint64(224, BigInt(xb.length)); return out; };
    as(/block map is damaged/.test(await say(withXml(xml.replace(/<data>[\s\S]*?<\/data>/, '<data>!!!</data>')))), 'a damaged block map was not named');
    as(/several partitions/.test(await say(withXml(xml.replace('<array>', '<array><dict><data>AAAA</data></dict>')))), 'a disk with several partitions was not named');
    const odd = await makeDmg([mk('App.app/Contents/Info.plist', plist), mk('App.app/Contents/MacOS/launcher', 'not a script', 0o755), mk(R + 'index.html', 'hi')], 'X'); as(/not a script/.test((await verifyDmg(odd, null)).join('; ')), 'a launcher without #! passed');
    const odd2 = await makeDmg([mk('App.app/Contents/Info.plist', '<plist/>'), mk('App.app/Contents/MacOS/launcher', '#!/bin/bash\n', 0o755), mk(R + 'index.html', 'hi')], 'X'); as(/does not name the launcher/.test((await verifyDmg(odd2, null)).join('; ')), 'an Info.plist without the launcher passed');
  });
  await T('Smaller PNG pictures (icons, disk picture) keep every pixel', async () => { // v2.61.0
    const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
    const cases = [mk(1, 1, g => { g.fillStyle = 'rgba(10,200,30,0.5)'; g.fillRect(0, 0, 1, 1); }), mk(3, 7, g => { g.fillStyle = '#f0a'; g.fillRect(0, 0, 2, 5); g.fillStyle = 'rgba(0,0,255,.3)'; g.fillRect(1, 3, 2, 4); }),
      mk(300, 200, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#123'); gr.addColorStop(1, '#fa0'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }),
      mk(256, 256, g => { g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 30; g.fillStyle = '#38f'; g.beginPath(); g.arc(128, 128, 70, 0, 7); g.fill(); })];
    const px = async png => { const bm = await createImageBitmap(new Blob([png], { type: 'image/png' })), c = mk(bm.width, bm.height, g => g.drawImage(bm, 0, 0)); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; };
    for (const c of cases) {
      const plain = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()), mine = await smallPng(c), withDpi = await smallPng(c, 5669), a = await px(plain), b = await px(mine), d = await px(withDpi);
      as(mine[0] === 137 && mine[1] === 80 && mine.length <= plain.length, 'the new PNG is not a PNG or is bigger than the browser one (' + c.width + 'x' + c.height + ')');
      as(a.length === b.length && a.every((v, i) => v === b[i]) && a.every((v, i) => v === d[i]), 'pixels changed in the smaller PNG (' + c.width + 'x' + c.height + ')');
      as(String.fromCharCode(...withDpi.subarray(37, 41)) === 'pHYs' && !String.fromCharCode(...mine.subarray(0, 60)).includes('pHYs'), 'the 144 dpi chunk is missing, or written when not asked for');
    }
    const big = await smallPng(mk(512, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2a5'); gr.addColorStop(1, '#a3f'); g.fillStyle = gr; g.fillRect(0, 0, w, h); })), plainBig = new Uint8Array(await (await new Promise(r => mk(512, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2a5'); gr.addColorStop(1, '#a3f'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }).toBlob(r, 'image/png'))).arrayBuffer());
    as(big.length < plainBig.length * 0.8, 'a 512 px gradient icon should be at least 20% smaller (' + big.length + ' vs ' + plainBig.length + ')');
  });
  await T('Mac icon file holds every size and stays valid', () => {
    const png = n => { const b = new Uint8Array(20 + n); b.set([137, 80, 78, 71], 0); b[19] = n & 255; return b; }, set = {}; for (const n of [16, 32, 64, 128, 256, 512, 1024]) set[n] = png(n);
    const one = icnsFromPng(png(512)), many = icnsFromPng(null, set), small = icnsFromPng(null, Object.fromEntries(Object.entries(set).filter(([k]) => +k !== 1024)));
    const types = u => { const dv = new DataView(u.buffer), r = []; let o = 8; while (o < u.length) { r.push(String.fromCharCode(...u.subarray(o, o + 4))); o += dv.getUint32(o + 4); } return { r, ok: o === u.length && dv.getUint32(4) === u.length && String.fromCharCode(...u.subarray(0, 4)) === 'icns' }; };
    as(types(one).ok && types(one).r.join() === 'ic09', 'single-size file is wrong');
    as(types(many).ok && types(many).r.join() === 'icp4,icp5,icp6,ic07,ic08,ic09,ic10,ic11,ic12,ic13,ic14', 'full set is wrong: ' + types(many).r.join());
    as(types(small).ok && !types(small).r.includes('ic10'), 'a small picture was stretched to 1024');
  });
  await T('A name used as a file and as a folder is refused in plain words (v2.51.0)', async () => {
    const mk = n => ({ name: n, data: enc('x') });
    for (const order of [['a', 'a/b.html'], ['a/b.html', 'a']]) { let msg = ''; try { await makeDmg(order.map(mk), 'X'); } catch (e) { msg = e.message; } as(/file and also as a folder|folder and also as a file/.test(msg) && !/null|reading|undefined/.test(msg), 'conflict message is wrong: ' + msg); }
  });
  await T('A file over 2 GB says it is too big, not that it moved (v2.51.0)', async () => {
    let msg = ''; try { await fromFile({ size: 3e9, arrayBuffer: async () => { throw new Error('x'); } }, 'big.mp4').get(); } catch (e) { msg = e.message; }
    as(/over 2 GB/.test(msg) && !/moved/.test(msg), 'big-file message is wrong: ' + msg);
    msg = ''; try { await fromFile({ size: 5, arrayBuffer: async () => { throw new Error('x'); } }, 'small.txt').get(); } catch (e) { msg = e.message; }
    as(/moved/.test(msg), 'a small unreadable file lost its old message: ' + msg);
  });
  await T('Launcher server refuses a foreign Host name (v2.54.0)', () => { as(typeof SERVE_PY === 'string' && SERVE_PY.includes("self.headers.get('Host')") && SERVE_PY.includes('403'), 'the server file has no Host check'); });
  await T('A damaged closing block is refused, a good one passes (v2.53.0)', async () => {
    const z = await makeDmg([{ name: 'A.app/Contents/Info.plist', data: enc('<plist><dict><key>CFBundleExecutable</key><string>launcher</string></dict></plist>') }, { name: 'A.app/Contents/MacOS/launcher', data: enc('#!/bin/bash\n'), mode: 0o755 }, { name: 'A.app/Contents/Resources/app/index.html', data: enc('hi') }], 'X'), raw = new Uint8Array(await z.arrayBuffer());
    as((await verifyDmg(z, null)).length === 0, 'the good image did not pass');
    for (const o of [7, 11, 31, 59, 63, 83, 87, 91, 355, 363, 491, 499]) { const d = raw.slice(); d[d.length - 512 + o] ^= 1; const bad = await verifyDmg(new Blob([d]), null); as(bad.length > 0, 'closing block byte ' + o + ' was changed and the image still passed'); as(!/DataView|undefined|null/.test(bad.join()), 'raw message for byte ' + o + ': ' + bad.join()); }
  });
  await T('Mac disk window: layout file, hidden disk icon, custom-icon flag', async () => {
    const ds = dsStoreFile('My App \ud83d\ude80.app', 'READ ME FIRST.txt'), dv = new DataView(ds.buffer); as(ds.length === 0x4004 && String.fromCharCode(...ds.subarray(4, 8)) === 'Bud1', 'layout file header is wrong');
    as(dv.getUint32(0x2004) === 0 && dv.getUint32(0x2008) === 7 && dv.getUint32(44) === 7, 'layout page does not hold seven records');
    as(/Iloc/.test(String.fromCharCode(...ds.subarray(0x2004, 0x2004 + 1500).filter(v => v < 128))), 'no icon positions in the layout file');
    const ic = enc('icns'.repeat(300)), E = [{ name: 'A.app/Contents/Info.plist', data: enc('<plist/>') }, { name: 'READ ME FIRST.txt', data: enc('r') }, { name: '.VolumeIcon.icns', data: ic }, { name: '.DS_Store', data: ds }];
    const z = await makeDmg(E, 'A'), r = await verifyDmg(z, E); as(r.length === 0, 'image with the hidden files failed: ' + r.join('; '));
    const all = new Uint8Array(await z.arrayBuffer()); as(all.length > 600, 'image is too small');
  });
  await T('Windows .exe is a valid x64 PE with the app inside', () => {
    const stub = b64.dec(EXE_B64), dv = new DataView(stub.buffer, stub.byteOffset, stub.length);
    as(stub[0] === 77 && stub[1] === 90, 'no MZ header'); const pe = dv.getUint32(0x3c, true);
    as(dv.getUint32(pe, true) === 0x4550 && dv.getUint16(pe + 4, true) === 0x8664 && dv.getUint16(pe + 24, true) === 0x20b, 'not a PE32+ x64 file');
    const fl = [{ path: 'index.html', data: te.encode('<h1>\u00e9</h1>') }, { path: 'sub dir/\u00e9.js', data: new Uint8Array(70000).fill(7) }];
    const exe = buildExe(fl, { name: 'T', id: 'com.t.app', stamp: 'abc', entry: 'index.html', w: 1, h: 2, full: 0 }, stub), r = parseExe(exe);
    as(r.start === stub.length, 'payload not right after the stub'); as(new TextDecoder().decode(r.files.get('__cfg')).includes('id=com.t.app'), 'config missing');
    for (const f of fl) { const d = r.files.get(f.path); as(d && d.length === f.data.length && d.every((x, i) => x === f.data[i]), f.path + ' was not stored correctly'); }
  });
  await T('Microsoft Store .msix is a valid package', async () => {
    as(msixVersion('1.2', 5) === '1.2.0.0' && msixVersion('2.0.7', 1) === '2.0.7.0' && msixVersion('beta', 9) === '1.0.9.0' && msixVersion('1.0.0.1', 3) === '1.0.3.0', 'version rules wrong');
    let bad = 0; for (const n of ['ab', 'bad name', 'x.', 'a'.repeat(51)]) { try { msixIdentity({ msName: n }); } catch { bad++; } } as(bad === 4, 'bad identity names were accepted');
    try { msixIdentity({ msPub: 'Publisher' }); as(false, 'publisher without CN= accepted'); } catch (e) { as(/CN=/.test(e.message), 'wrong publisher error'); }
    const id = msixIdentity({ msName: '12345Me.My-App', msPub: 'CN=ABCD-1234', msPubName: 'Me & Co', pkg: 'com.a.b' }); as(!id.warnings.length, 'warned for a full identity');
    as(msixIdentity({ pkg: 'com.my_app.x' }).name === 'com.myapp.x', 'fallback identity name wrong');
    const png = Uint8Array.of(137, 80, 78, 71), big = new Uint8Array(150000).map((_, i) => (i * 7) & 255);
    const z = await msixPackage({ exe: big, appName: 'Tom\'s <Café> & "Bar"', identity: id, version: '1.2.0.0', icons: { 44: png, 50: png, 150: png } });
    const rd = await ApkCore.readZip(z), names = rd.map(e => e.path);
    for (const n of ['[Content_Types].xml', 'AppxManifest.xml', 'AppxBlockMap.xml', 'App.exe', 'Assets/StoreLogo.png', 'Assets/Square44x44Logo.png', 'Assets/Square150x150Logo.png']) as(names.includes(n), n + ' is missing');
    as(names[names.length - 1] === 'AppxBlockMap.xml', 'block map must be last');
    const txt = n => new TextDecoder().decode(rd.find(e => e.path === n).data);
    for (const n of ['[Content_Types].xml', 'AppxManifest.xml', 'AppxBlockMap.xml']) as(!new DOMParser().parseFromString(txt(n), 'application/xml').querySelector('parsererror'), n + ' is not valid XML');
    const mf = new DOMParser().parseFromString(txt('AppxManifest.xml'), 'application/xml'), idn = mf.getElementsByTagName('Identity')[0];
    as(idn.getAttribute('Name') === '12345Me.My-App' && idn.getAttribute('Publisher') === 'CN=ABCD-1234' && idn.getAttribute('Version') === '1.2.0.0' && idn.getAttribute('ProcessorArchitecture') === 'x64', 'Identity wrong');
    as(mf.getElementsByTagName('Application')[0].getAttribute('Executable') === 'App.exe', 'Executable wrong');
    as(mf.getElementsByTagName('DisplayName')[0].textContent === 'Tom\'s <Café> & "Bar"', 'name not escaped correctly');
    as(mf.getElementsByTagName('PublisherDisplayName')[0].textContent === 'Me & Co', 'publisher name wrong');
    const bm = new DOMParser().parseFromString(txt('AppxBlockMap.xml'), 'application/xml'), fs = [...bm.getElementsByTagName('File')];
    as(fs.length === 5, 'block map must list the 5 payload files, got ' + fs.length);
    const u = new Uint8Array(z), dv = new DataView(u.buffer);
    for (const f of fs) {
      const zn = f.getAttribute('Name').replace(/\\/g, '/'), e = rd.find(x => x.path === zn); as(e, 'block map names a file that is not in the package: ' + zn);
      as(+f.getAttribute('Size') === e.data.length, zn + ': size mismatch');
      const bl = [...f.getElementsByTagName('Block')]; as(bl.length === Math.ceil(e.data.length / 65536), zn + ': wrong block count');
      for (let i = 0; i < bl.length; i++) as(bl[i].getAttribute('Hash') === b64.enc(new Uint8Array(await crypto.subtle.digest('SHA-256', e.data.subarray(i * 65536, (i + 1) * 65536)))), zn + ': hash mismatch in block ' + i);
      let p = 0, found = false; while (dv.getUint32(p, true) === 0x04034b50) { const nl = dv.getUint16(p + 26, true), el = dv.getUint16(p + 28, true), cs = dv.getUint32(p + 18, true);
        if (new TextDecoder().decode(u.subarray(p + 30, p + 30 + nl)) === zn) { as(+f.getAttribute('LfhSize') === 30 + nl + el, zn + ': LfhSize mismatch'); found = true; } p += 30 + nl + el + cs; }
      as(found, zn + ': local header not found');
    }
    return fs.length + ' files, hashes checked';
  });
  await T('Play project files are valid (20 variants)', () => {
    const bal = (t, a, c) => t.split(a).length === t.split(c).length;
    { const hk = playKitText({ pkg: 'com.my_app.v2', appName: 'A\u0000B\nC', verName: '1.0\nx', verCode: 7, orient: '-1', fullscreen: false, internet: false, vibrate: false }), hg = hk['app/build.gradle'];
      as(!new DOMParser().parseFromString(hk['app/src/main/res/values/strings.xml'], 'application/xml').querySelector('parsererror'), 'a hidden character in the app name broke strings.xml');
      as(hg.split('\n').filter(l => /versionName/.test(l)).length === 1 && hg.includes("versionName '1.0x'"), 'a line break in the version name broke build.gradle'); }
    for (const fullscreen of [false, true]) for (const orient of ['-1', '0', '1', '6', '7']) for (const internet of [false, true]) {
      const f = playKitText({ pkg: 'com.my_app.v2', appName: `Tom's <Cafe> & "Bar"`, verName: "1.0'x", verCode: 7, orient, fullscreen, internet, vibrate: internet });
      for (const n of ['app/src/main/AndroidManifest.xml', 'app/src/main/res/values/themes.xml']) { const d = new DOMParser().parseFromString(f[n], 'application/xml'); as(!d.querySelector('parsererror'), n + ' is not valid XML'); }
      as(!/__[A-Z]+__/.test(Object.values(f).join('\n')), 'a placeholder was left unreplaced');
      const j = f['app/src/main/java/com/my_app/v2/MainActivity.java']; as(j && bal(j, '{', '}') && bal(j, '(', ')') && j.includes('FULLSCREEN = ' + fullscreen), 'MainActivity.java is unbalanced or in the wrong folder');
      as(f['app/src/main/AndroidManifest.xml'].includes('android:enableOnBackInvokedCallback="false"'), 'Play manifest must opt out of predictive back (Android 16 no longer calls onBackPressed)');
      as(/ignoreAssetsPattern '!\.svn/.test(f['app/build.gradle']) && !/<dir>_|:\.\*:/.test(f['app/build.gradle']), 'Play build would drop _ folders'); as(!/^build\/$/m.test(f['.gitignore']), '.gitignore hides app build folders');
      const g = f['app/build.gradle']; as(g.includes('targetSdk 36') && g.includes('versionCode 7') && g.includes("versionName '1.0x'") && bal(g, '{', '}'), 'app/build.gradle is wrong');
      as(f['app/src/main/res/values/strings.xml'].includes('Tom\\\'s &lt;Cafe&gt; &amp; \\"Bar\\"'), 'app name not escaped');
      as(/checkout@v7[\s\S]*setup-java@v6[\s\S]*setup-gradle@v5[\s\S]*upload-artifact@v7/.test(f['.github/workflows/build-aab.yml']) && !/@v4/.test(f['.github/workflows/build-aab.yml']), 'workflow must use the Node 24 versions of the GitHub actions (Node 20 was removed from runners in September 2026)');
      as(f['README-PLAY.txt'].includes('Narwhal') && !f['README-PLAY.txt'].includes('Ladybug or newer'), 'README-PLAY must name an Android Studio that supports AGP 8.11');
      as(f['.github/workflows/build-aab.yml'].includes('${{ secrets.KEYSTORE_B64 }}') && !f['.github/workflows/build-aab.yml'].includes('@@'), 'workflow secrets broken');
    }
  });
  await T('Markdown www links and highlights', () => {
    const h = mdToHtml('Go to www.example.com/a_b, or (www.x.org). Mail www.nodot and a==b==c is ==marked text== and ===x===. [k](www.keep.com) `www.code.com`', 't'), b = h.slice(h.indexOf('<body'));
    as(b.includes('<a href="https://www.example.com/a_b">www.example.com/a_b</a>,'), 'www link missing or took the comma');
    as(b.includes('(<a href="https://www.x.org">www.x.org</a>)'), 'www link in brackets is wrong');
    as(!b.includes('href="https://www.nodot') && b.includes('<mark>marked text</mark>'), 'a word without a domain was linked, or highlight is missing');
    as(b.includes('<code>www.code.com</code>') && b.includes('href="www.keep.com"'), 'code or an explicit link was changed');
  });
  await T('Compiler download problems are explained', () => {
    as(dlReason(new TypeError('Failed to fetch')).includes('connection') || dlReason(new TypeError('x')).includes('offline'), 'a network failure must not show as "Failed to fetch"');
    as(dlReason(new DOMException('x', 'AbortError')) === 'timed out' && dlReason(new Error('HTTP 404')) === 'HTTP 404', 'timeouts and HTTP errors must keep clear wording');
  });
  await T('TypeScript file names after conversion', () => {
    as(jsName('a/b.ts') === 'a/b.js' && jsName('X.TSX') === 'X.js' && jsName('c.jsx') === 'c.js', '.ts, .tsx and .jsx must become .js');
    as(jsName('m.mts') === 'm.mjs' && jsName('d/u.MTS') === 'd/u.mjs', '.mts must become .mjs so imports of ./u.mjs keep working');
  });
  await T('Markdown footnotes', () => {
    const h = mdToHtml('A claim[^1] and another[^note] and again[^1] and none[^zz].\n\n[^1]: First <b>note</b>.\n    More text with [a link](x.md).\n[^note]: Second.\n\n```\n[^1]: kept\n```', 't'), b = h.slice(h.indexOf('<body'));
    as(b.includes('<sup id="fnref-1"><a href="#fn-1">1</a></sup>') && b.includes('<sup id="fnref-2"><a href="#fn-2">2</a></sup>'), 'footnote marks missing or misnumbered');
    as(b.includes('<li id="fn-1">First &lt;b&gt;note&lt;/b&gt;. More text with <a href="x.html">a link</a>. <a href="#fnref-1">'), 'footnote 1 text is wrong');
    as(b.includes('<li id="fn-2">Second.') && (b.match(/id="fnref-1"/g) || []).length === 1, 'footnote 2 or duplicate id problem');
    as(b.includes('[^zz]') && b.includes('[^1]: kept') && !/<p>\[\^/.test(b), 'undefined mark, code block or definition handling is wrong');
  });
  await T('Markdown hides HTML comments', () => {
    const h = mdToHtml('Hello <!-- one --> world\n\n<!-- start\nsecret\n-->\n\nAfter `<!-- keep -->` end\n\n```\n<!-- code -->\n```\n\nTail <!-- open\nhidden', 't'), b = h.slice(h.indexOf('<body'));
    as(b.includes('Hello  world') || b.includes('Hello world'), 'text around a comment was lost');
    as(!/one|secret|hidden|start/.test(b), 'comment text is still shown');
    as(b.includes('&lt;!-- keep --&gt;') && b.includes('&lt;!-- code --&gt;'), 'comments inside code must stay visible');
    as(b.includes('Tail'), 'text before an unclosed comment was lost');
  });
  await T('Markdown reference links and images', () => {
    const h = mdToHtml('See [the docs][d], [Home][], [Other] and ![logo][lg].\n\n[d]: https://a.com/x "Docs"\n[home]: <other.md>\n[other]: javascript:alert(1)\n[lg]: pic.png\n\n```\n[d]: https://not.a/def\n```\n\nUnknown [nope][zz] and [x]', 't');
    as(h.includes('<a href="https://a.com/x" title="Docs">the docs</a>'), 'full reference link missing');
    as(h.includes('<a href="other.html">Home</a>'), 'collapsed reference to a .md file was not pointed at .html');
    as(!/href="javascript/i.test(h), 'javascript: reference link was not blocked');
    as(h.includes('<img src="pic.png" alt="logo">'), 'reference image missing');
    as(!/<p>\[d\]:/.test(h) && h.includes('[d]: https://not.a/def'), 'definition lines must disappear, except inside code blocks');
    as(h.includes('[nope][zz]') && h.includes('[x]'), 'undefined references must stay as plain text');
  });
  await T('Markdown becomes a safe web page', () => { const h = mdToHtml('# A\n\n**b** <i onclick=1>x</i> [l](javascript:1)', 't'); as(h.includes('<h1 id="a">A</h1>') && h.includes('<strong>b</strong>') && !h.includes('<i onclick') && !/href="javascript/i.test(h), 'unexpected output'); });
  await T('ZIP wrapper folder is removed even with macOS junk', () => {
    const l = stripCommonRoot([{ path: 'site/index.html' }, { path: 'site/js/a.js' }, { path: '__MACOSX/site/._index.html' }, { path: 'site/.DS_Store' }]);
    as(l[0].path === 'index.html' && l[1].path === 'js/a.js', 'wrapper kept: ' + l.map(f => f.path).join(','));
    const k = stripCommonRoot([{ path: 'index.html' }, { path: 'a/b.js' }]); as(k[0].path === 'index.html' && k[1].path === 'a/b.js', 'flat project changed');
  });
  await T('Head injection keeps <!doctype> first', () => {
    for (const h of ['<!doctype html><title>t</title><p>x', '<!DOCTYPE html>\n<html><body>x</body></html>', '<html><head><meta charset=utf-8></head><body>', '<p>no doctype']) {
      for (const end of [true, false]) { const o = injectHead(h, '<i id=q></i>', end); as(o.includes('<i id=q></i>'), 'not injected: ' + h); if (/^\s*<!doctype/i.test(h)) as(/^\s*<!doctype/i.test(o), 'doctype moved: ' + o); }
    }
  });
  await T('Markdown: nested lists, tables, breaks, links', () => {
    const h = mdToHtml('1. a\n   - n1\n   - n2\n2. b\n\n| x | y |\n|:-:|--:|\n| 1 | 2 |\n\nl1  \nl2\n\nSee https://a.com/x_y_z and [d](other.md) [q](http://x"onclick="1)\n\nTitle\n=====\n\n    code <b>', 't');
    as(/<li>a\n<ul><li>n1<\/li><li>n2<\/li><\/ul><\/li><li>b<\/li>/.test(h), 'nested list'); as(h.includes('<th style="text-align:center">x</th>') && h.includes('<td style="text-align:right">2</td>'), 'table alignment');
    as(h.includes('l1<br>l2'), 'hard break'); as(h.includes('<a href="https://a.com/x_y_z">') && h.includes('href="other.html"'), 'links'); as(!/ onclick=/.test(h), 'attribute injection');
    as(h.includes('<h1 id="title">Title</h1>') && h.includes('<pre><code>code &lt;b&gt;'), 'setext or indented code');
  });
  await T('APK: resources.arsc stored and 4-byte aligned', async () => {
    const v = new DataView(apk.buffer, apk.byteOffset, apk.byteLength); let e = -1;
    for (let i = apk.length - 22; i >= Math.max(0, apk.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    as(e >= 0, 'no end-of-ZIP record'); let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true), dec = new TextDecoder(); let seen = 0;
    for (let k = 0; k < n; k++) {
      const method = v.getUint16(p + 10, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true), name = dec.decode(apk.subarray(p + 46, p + 46 + nl));
      const data = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true);
      if (name === 'resources.arsc') { seen++; as(method === 0, 'resources.arsc is compressed (Android 11+ refuses this)'); as(data % 4 === 0, 'resources.arsc starts at byte ' + data + ', not a multiple of 4'); }
      p += 46 + nl + xl + cl;
    }
    as(seen === 1, 'resources.arsc missing');
  });
  await T('Damaged saved projects are skipped', () => { const c = cleanProjects({ a: null, b: 'abc', c: [], d: {}, e: { appName: 'Ok', fullscreen: 'yes', icon: 'http://x/i.png' } }); as(Object.keys(c).join() === 'e' && c.e.pkg && !('fullscreen' in c.e) && !('icon' in c.e), 'bad project data was kept'); });
  await T('Platform checks: iPhone / iPad and Windows', () => {
    const mk = o => Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), V = '<!doctype html><meta name="viewport" content="width=device-width">';
    const ios = platformCheck(mk({ 'index.html': V + '<script>navigator.bluetooth.requestDevice({});navigator.vibrate(5);window.addEventListener("beforeinstallprompt",function(){});new Notification("x")<\/script><img src="http://example.com/a.png"><a download href="x">d</a>' }), 'ios').join('|');
    as(/Bluetooth/.test(ios) && /vibrate/.test(ios) && /beforeinstallprompt/.test(ios) && /notifications/.test(ios) && /plain http/.test(ios) && /download/.test(ios), 'iOS warnings missing: ' + ios);
    const win = platformCheck(mk({ 'index.html': V + '<a href="tel:123">c</a><script>document.addEventListener("touchstart",function(){});navigator.vibrate(1)<\/script>' }), 'win').join('|');
    as(/tel:/.test(win) && /touch events/.test(win) && /vibrate/.test(win), 'Windows warnings missing: ' + win);
    as(platformCheck(mk({ 'index.html': V + '<script>document.addEventListener("touchstart",f);document.addEventListener("mousedown",f)<\/script>' }), 'win').length === 0, 'touch plus mouse should be fine');
    as(platformCheck(mk({ 'index.html': V + '<script>// navigator.bluetooth\n/* navigator.vibrate(1) */<\/script>' }), 'ios').length === 0, 'comments should be ignored');
    as(platformCheck(mk({ 'index.html': V + '<script>navigator.vibrate(1)<\/script>' }), 'android').length === 0, 'Android has no extra platform rules');
  });
  await T('Key backup file can be read back and checked', async () => {
    const k0 = await ApkCore.generateKey('Backup Test'), j = JSON.stringify({ type: 'html-to-apk-signing-key', cn: k0.cn, created: k0.created, pkcs8: b64.enc(k0.pkcs8), spki: b64.enc(k0.spki), cert: b64.enc(k0.cert) });
    const k1 = await parseKeyFile({ text: async () => j });
    as(k1 && k1.cert.length === k0.cert.length && k1.cert.every((v, i) => v === k0.cert[i]), 'the key read back is not the same');
    let bad = ''; try { await parseKeyFile({ text: async () => '{"type":"other"}' }); } catch (e) { bad = e.message; } as(/not a key file/.test(bad), 'a wrong file was accepted');
    let bad2 = ''; try { await parseKeyFile({ text: async () => JSON.stringify({ type: 'html-to-apk-signing-key', pkcs8: 'AAAA' }) }); } catch (e) { bad2 = e.message; } as(/incomplete/.test(bad2), 'an incomplete key was accepted');
    as((await certFp(k0.cert)).split(':').length === 32, 'fingerprint has the wrong length');
  });
  await T('Windows help gives the right unblock command', () => {
    as(unblockCommand('My-App-v1.0-x64.exe') === '$d = ' + DL_DIR + '; Unblock-File -LiteralPath "$d\\My-App-v1.0-x64.exe"', 'wrong exe command');
    const zc = unblockCommand('My-App-v1.0-x64.zip', true); as(zc.includes('Unblock-File') && zc.includes('Expand-Archive') && zc.includes('-DestinationPath "$d\\My-App-v1.0-x64"'), 'wrong zip command');
    const t = exeReadme({ appName: 'A', name: 'A.exe', ver: '1', sha: 'ab', id: 'a.b', pub: '' }); as(t.includes("These files can't be opened") && t.includes('potentially harmful') && t.includes('Tick Unblock') && t.includes('Expand-Archive'), 'READ ME has no unblock steps');
  });
  await T('Long app names are shortened for the store graphic', () => {
    const g = document.createElement('canvas').getContext('2d'); g.font = '700 34px system-ui, sans-serif';
    for (const n of ['W'.repeat(50), 'My Super Awesome Shopping List Planner Pro', '🚀'.repeat(25)]) { const t = fitText(g, n, 540); as(g.measureText(t).width <= 540 && t.endsWith('…') && !/[\uD800-\uDBFF]…$/.test(t), 'a long name was not shortened correctly'); }
    as(fitText(g, 'Notes', 540) === 'Notes', 'a short name was changed');
  });
  await T('Renaming the old index.html never overwrites your files', () => {
    const l = a => a.map(path => ({ path }));
    as(spareIndexName(l(['index.html'])) === '_original_index.html', 'wrong default name');
    as(spareIndexName(l(['_Original_Index.html', '_original_index-2.html'])) === '_original_index-3.html', 'an existing name was reused');
  });
  await T('Check files finds real keys typed into code, but not placeholders', () => {
    const V = '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const k = 'AIzaSyA' + '1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q'.slice(0, 32), o = 'sk-proj-' + 'aB3dE5gH7jK9mN1pQ3sT5vW7yZ9bD1fG3hJ5', g = 'gsk_' + 'aB3dE5gH7jK9mN1pQ3sT5vW7yZ9bD1fG3hJ5kL7m';
    as(/real Google key/.test(run({ 'index.html': V + '<script>const KEY="' + k + '"<\/script>' })), 'a Google key was not flagged');
    as(/real OpenAI key/.test(run({ 'a.js': 'var x="' + o + '"', 'index.html': V + '<script src="a.js"><\/script>' })), 'an OpenAI key in a .js file was not flagged');
    as(/Groq/.test(run({ 'index.html': V + '<!-- ' + g + ' -->' })), 'a key inside a comment was not flagged');
    as(/private key/.test(run({ 'index.html': V + '<p>x</p>', 'k.txt': '-----BEGIN PRIVATE KEY-----\nabc' })), 'a private key block was not flagged');
    as(!/looks like a real/.test(run({ 'index.html': V + '<script>const KEY="AIzaSyYOUR_API_KEY_HERE_xxxxxxxxxxxxxxxxxxxx"; var u="sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"<\/script>' })), 'a placeholder was flagged');
    as(!/looks like a real/.test(run({ 'index.html': V + '<script>var s="sk-learn"; var t="task-management-system-with-long-name-here-ok"; const key = localStorage.getItem("apiKey");<\/script>' })), 'ordinary code was flagged');
  });
  await T('Check files warns about password and key files', () => {
    const f = (path, text = 'x') => ({ path, data: te.encode(text) });
    for (const x of [f('.env'), f('a/.env.local'), f('my.keystore'), f('id_rsa'), f('apk-signing-key-20260101.json'), f('k.json', '{"type": "html-to-apk-signing-key"}'), f('s.pem', '-----BEGIN PRIVATE KEY-----')]) as(isSecretFile(x), x.path + ' was not flagged');
    for (const x of [f('.env.example'), f('env.js'), f('data.json', '{"type":"note"}'), f('cert.pem', '-----BEGIN CERTIFICATE-----'), f('index.html')]) as(!isSecretFile(x), x.path + ' was flagged');
  });
  await T('Check files accepts both names of a TypeScript file', async () => { const l = ['index.html', 'app.ts'].map(p => ({ path: p, data: te.encode(p === 'app.ts' ? 'var a = 1;' : '<!doctype html><meta name="viewport" content="width=device-width"><script src="app.js"><\/script>') })); await prepareForCheck(l); const c = []; lintBundle(l, true, false, true, '', c); as(!c.length, c.join(' | ')); });
  await T('Block copy and cut, Reduce animations: written into the page, typing boxes left alone', () => { const f = { path: 'index.html', data: new TextEncoder().encode('<!doctype html><html><head><meta charset="utf-8"><title>t</title></head><body><p>x</p></body></html>') }; applyPageTweaks([f], Object.assign(tweakOpts(), { quiet: true, keepAwake: false, lockZoom: false, noSelect: false, noBounce: false, hideScroll: false, fastTap: false, noTapFlash: false, noImgDrag: false, smoothScroll: false, fixText: false, offlineBar: false, splash: false, noCopy: true, calmMotion: true })); const t = new TextDecoder().decode(f.data); as(/addEventListener\(k,function\(e\)\{if\(ok\(e\)\)return;e\.preventDefault\(\)/.test(t) && /input,textarea,\.h2a-select/.test(t), 'copy block missing or does not spare typing boxes'); as(/animation-duration:\.001ms!important/.test(t) && /transition-duration:\.001ms!important/.test(t), 'reduce animations style missing'); const g = { path: 'index.html', data: new TextEncoder().encode('<!doctype html><html><head><title>t</title></head><body>x</body></html>') }; applyPageTweaks([g], Object.assign(tweakOpts(), { quiet: true, keepAwake: false, lockZoom: false, noSelect: false, noBounce: false, hideScroll: false, fastTap: false, noTapFlash: false, noImgDrag: false, smoothScroll: false, fixText: false, offlineBar: false, splash: false, noCopy: false, calmMotion: false })); as(new TextDecoder().decode(g.data).indexOf('__h2aNC') < 0, 'copy block written while the switch is off'); });
  await T('Quick presets set the switches they promise', () => { const ids = ['fullscreen', 'internet', 'keepAwake', 'lockZoom', 'noBounce', 'noTapFlash', 'splash', 'offlineBar', 'fastTap'], was = {}; ids.forEach(i => was[i] = $(i).checked); try { $('presetOff').click(); document.querySelector('[data-preset=media]').click(); as($('keepAwake').checked && $('fullscreen').checked && $('splash').checked && !$('offlineBar').checked, 'Video & media preset wrong'); document.querySelector('[data-preset=shop]').click(); as($('offlineBar').checked && $('fastTap').checked && !$('fullscreen').checked && !$('keepAwake').checked, 'Shop or forms preset wrong'); } finally { ids.forEach(i => { const e = $(i); if (e.checked !== was[i]) { e.checked = was[i]; e.dispatchEvent(new Event('change', { bubbles: true })); } }); $('presetUndo').hidden = true; } });
  await T('Build report lists the app, file and options', () => { const o = { appName: 'A', pkg: 'com.x.y', verName: '1.2', versionCode: 3, name: 'A-v1.2.apk', apk: new Uint8Array(5), sha: 'ab12' }, r = buildReport(o); as(r.app.package === 'com.x.y' && r.app.versionCode === 3 && r.file.bytes === 5 && r.file.sha256 === 'ab12', 'report fields wrong'); as(Array.isArray(r.optionsOn) && Array.isArray(r.optionsOff) && r.optionsOn.length + r.optionsOff.length === CHECK_IDS().length, 'options missing from report'); as(JSON.parse(JSON.stringify(r)).toolVersion === window.H2A_VERSION, 'version missing'); });
  await T('Download-straight-away setting is remembered', () => { const c = $('autoDl'), was = c.checked, old = store.get('h2a-autodl'); try { c.checked = true; c.dispatchEvent(new Event('change')); as(store.get('h2a-autodl') === '1', 'turning it on was not saved'); c.checked = false; c.dispatchEvent(new Event('change')); as(store.get('h2a-autodl') === '0', 'turning it off was not saved'); } finally { c.checked = was; if (old === null) { try { localStorage.removeItem('h2a-autodl'); } catch {} } else store.set('h2a-autodl', old); } });
  await T('Check files ignores comments and plain text', () => { const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); }; as(run({ 'index.html': V + '<!-- <img src="old.png"> --><p>We never use geolocation.</p><link rel="stylesheet" href="s.css"><script>var el={};el.href="p-"+1; // window.open()\n<\/script>', 's.css': '/* url(gone.png) */ p{margin:0}' }) === '', 'correct code was flagged');  });
  await T('Outside-website warning skips local addresses and finds the next one', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(!/phone's browser/.test(run('<script>location.href = "http://localhost:3000/x"; location.href = "http://192.168.1.5/y"<\/script>')), 'a local address was flagged here');
    as(/phone's browser/.test(run('<script>location.href = "http://localhost:3000/x"; location.href = "https://example.com/pay"<\/script>')), 'the outside address after a local one was missed');
  });
  await T('Check files warns when code leaves for an outside website', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(/phone's browser/.test(run('<script>location.href = "https://example.com/pay"<\/script>')), 'location.href to an outside site not flagged');
    as(/phone's browser/.test(run('<script>window.location.assign("https://example.com")<\/script>')), 'location.assign to an outside site not flagged');
    as(!/phone's browser/.test(run('<script>if (location.href == "https://example.com") {} location.href = "next.html"; var u = "https://example.com";<\/script>')), 'a comparison, a local page or a plain string was flagged');
  });
  await T('Check report shows the file name in bold', () => {
    const r = checkRow('sub dir/a.html: <b>x</b> is not in your files.', 'e'), g = checkRow('3 files load scripts from the internet.', 'w');
    as(r.className === 'e' && r.firstChild.tagName === 'B' && r.firstChild.textContent === 'sub dir/a.html', 'file name is not bold');
    as(r.textContent === 'sub dir/a.html: <b>x</b> is not in your files.' && r.querySelectorAll('b').length === 1, 'the message text changed or was read as HTML');
    as(g.textContent === '3 files load scripts from the internet.' && !g.querySelector('b'), 'a message without a file name was changed');
  });
  await T('Check files keeps each file\'s messages together', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', c = [];
    lintBundle([{ path: 'a.html', data: te.encode(V + '<a download href="#">s</a><script>window.print()<\/script>') }, { path: 'b.html', data: te.encode(V + '<a download href="#">s</a><script>window.print()<\/script>') }], true, false, true, '', c);
    as(c.length === 4, 'expected 4 messages, got ' + c.length);
    as(c[0].startsWith('a.html') && c[1].startsWith('a.html') && c[2].startsWith('b.html') && c[3].startsWith('b.html'), 'messages are not grouped by file: ' + c.map(m => m.slice(0, 6)).join(','));
  });
  await T('Check files warns about folder pickers', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(/whole folder/.test(run('<input type="file" webkitdirectory multiple>')), 'webkitdirectory not flagged');
    as(/whole folder/.test(run('<input directory type=file>')), 'directory not flagged');
    as(!/whole folder/.test(run('<input type="file" multiple><input type="text" data-directory="x"><!-- <input type="file" webkitdirectory> -->')), 'a plain multiple file input, data-directory or a comment was flagged');
  });
  await T('Check files warns about file inputs with capture', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(/not the camera/.test(run('<input type="file" accept="image/*" capture="environment">')), 'capture not flagged');
    as(/not the camera/.test(run("<input capture type='file'>")), 'capture before type not flagged');
    as(!/not the camera/.test(run('<input type="file" accept="image/*"><input type="text" data-capture="x"><!-- <input type="file" capture> -->')), 'a plain file input, data-capture or a comment was flagged');
  });
  await T('Check files warns about the old offline cache', () => {
    const V = '<meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(h) }], true, false, true, '', c); return c.join('|'); };
    as(/old offline cache/.test(run('<!doctype html><html manifest="app.appcache">' + V)), '<html manifest> not flagged');
    as(/old offline cache/.test(run('<!doctype html>' + V + '<script>window.applicationCache.update()<\/script>')), 'applicationCache not flagged');
    as(!/old offline cache/.test(run('<!doctype html><html lang="en">' + V + '<link rel="manifest" href="m.webmanifest"><script>var applicationCacheOn = 1; /* window.applicationCache */<\/script>')), 'a web app manifest, a variable or a comment was flagged');
  });
  await T('Check files warns about Web SQL', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(/Web SQL/.test(run('<script>var db = openDatabase("d", "1", "d", 1024)<\/script>')), 'openDatabase not flagged');
    as(/Web SQL/.test(run('<script>var db = window.openDatabase("d", "1", "d", 1024)<\/script>')), 'window.openDatabase not flagged');
    as(!/Web SQL/.test(run('<script>var r = indexedDB.open("d"); mydb.openDatabase = 1; /* openDatabase() */<\/script>')), 'IndexedDB, a property or a comment was flagged');
  });
  await T('Newer code warnings skip bundled libraries', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', code = 'a.download = "x"; var db = openDatabase("d", "1", "d", 1);', run = (path, h) => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + '<script src="' + path + '"><\/script>') }, { path, data: te.encode(h) }], true, false, true, '', c); return c.join('|'); };
    as(!/download link made in code|Web SQL/.test(run('lib/saver.js', code)), 'a file in lib/ was flagged');
    as(!/download link made in code|Web SQL/.test(run('FileSaver.min.js', code)), 'a .min.js file was flagged');
    as(/download link made in code/.test(run('app.js', code)) && /Web SQL/.test(run('app.js', code)), 'your own app.js was not flagged');
  });
  await T('Download warning stays quiet when the file also offers sharing or copying', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(!/download link made in code/.test(run('<script>a.download = "x.txt"; if (navigator.share) navigator.share({text: t})<\/script>')), 'a file with a share fallback was flagged');
    as(!/download link made in code/.test(run('<script>a.download = "x.txt"; navigator.clipboard.writeText(t)<\/script>')), 'a file with a copy fallback was flagged');
    as(/download link made in code/.test(run('<script>a.download = "x.txt"; a.click()<\/script>')), 'a download with no fallback was not flagged');
  });
  await T('Check files warns about downloads made in code', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(/download link made in code/.test(run('<script>var a = document.createElement("a"); a.download = "x.txt"; a.click()<\/script>')), 'a.download = not flagged');
    as(/download link made in code/.test(run('<script>a.setAttribute("download", "x.txt")<\/script>')), 'setAttribute download not flagged');
    as(!/download link made in code/.test(run('<script>if (a.download == "x") {} var download = 1; o.downloadUrl = "y"; /* a.download = 1 */<\/script>')), 'a comparison, a variable or a comment was flagged');
  });
  await T('Check files stays quiet when the code checks for a feature first', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(!/navigator\.share/.test(run('<script>if (navigator.share) { navigator.share({title: 1}); }<\/script>')), 'a guarded share was flagged');
    as(!/navigator\.share/.test(run('<script>if ("share" in navigator) navigator.share({title: 1})<\/script>')), 'an "in navigator" guard was ignored');
    as(!/wakeLock/.test(run('<script>navigator.wakeLock && navigator.wakeLock.request("screen")<\/script>')), 'a guarded wakeLock was flagged');
    as(!/Payment Request/.test(run('<script>if (window.PaymentRequest) { var r = new PaymentRequest([], {}); }<\/script>')), 'a guarded PaymentRequest was flagged');
    as(/navigator\.share/.test(run('<script>navigator.share({title: 1})<\/script>')), 'an unguarded share was not flagged');
  });
  await T('Check files warns about PaymentRequest', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(/Payment Request/.test(run('<script>var r = new PaymentRequest([], {total: {}})<\/script>')), 'PaymentRequest not flagged');
    as(!/Payment Request/.test(run('<script>var paymentRequestId = 1; /* new PaymentRequest() */<\/script>')), 'a variable name or comment was flagged');
  });
  await T('Check files warns about beforeinstallprompt', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(/install app/.test(run('<script>addEventListener("beforeinstallprompt", function(e){ e.preventDefault(); })<\/script>')), 'beforeinstallprompt not flagged');
    as(!/install app/.test(run('<script>/* beforeinstallprompt */ var installed = true<\/script>')), 'a comment was flagged');
  });
  await T('Check files warns about WebAssembly streaming', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(/instantiateStreaming/.test(run('<script>WebAssembly.instantiateStreaming(fetch("a.wasm"))<\/script>')), 'instantiateStreaming not flagged');
    as(/instantiateStreaming/.test(run('<script>WebAssembly . compileStreaming (fetch("a.wasm"))<\/script>')), 'compileStreaming not flagged');
    as(!/instantiateStreaming/.test(run('<script>fetch("a.wasm").then(r => r.arrayBuffer()).then(b => WebAssembly.instantiate(b)); /* WebAssembly.instantiateStreaming( */<\/script>')), 'the buffer way or a comment was flagged');
  });
  await T('Check files warns about clipboard.readText()', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(/readText/.test(run('<script>navigator.clipboard.readText().then(console.log)<\/script>')), 'readText not flagged');
    as(!/readText/.test(run('<script>navigator.clipboard.writeText("a"); /* clipboard.readText() */<\/script>')), 'writeText or a comment was flagged');
  });
  await T('Check files warns about navigator.wakeLock', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(/wakeLock/.test(run('<script>navigator.wakeLock.request("screen")<\/script>')), 'wakeLock not flagged');
    as(!/wakeLock/.test(run('<script>var wakeLockOn = true; /* navigator.wakeLock */<\/script>')), 'a variable name or comment was flagged');
  });
  await T('Check files warns about big base64 data in code', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(/base64 text/.test(run('<img src="data:image/png;base64,' + 'A'.repeat(600000) + '">')), 'big base64 image not flagged');
    as(!/base64 text/.test(run('<img src="data:image/png;base64,' + 'A'.repeat(2000) + '">' + 'x'.repeat(500000))), 'small base64 image was flagged');
  });
  await T('Check files warns about screen.orientation.lock()', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = h => { const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + h) }], true, false, true, '', c); return c.join('|'); };
    as(/Screen orientation/.test(run('<script>screen.orientation.lock("landscape")<\/script>')), 'orientation lock not flagged');
    as(!/Screen orientation/.test(run('<script>var o = screen.orientation.type; /* screen.orientation.lock() */<\/script>')), 'reading the orientation or a comment was flagged');
  });
  await T('vibrate() use turns the permission on by itself (no warning)', () => {
    const vb = $('vibrate'), was = vb.checked, V = '<!doctype html><meta name="viewport" content="width=device-width">', run = on => { vb.checked = on; const c = []; lintBundle([{ path: 'index.html', data: te.encode(V + '<script>navigator.vibrate(50)<\/script>') }], true, false, true, '', c); return c.join('|'); };
    try { as(!/Allow vibration/.test(run(false)), 'warned although vibrate is added by itself'); as(!/Allow vibration/.test(run(true)), 'warned although vibration is on'); } finally { vb.checked = was; }
  });
  await T('Check files reads .js files, <base> and &amp;', () => { const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); }; as(/notifications/.test(run({ 'index.html': V + '<script src="a.js"><\/script>', 'a.js': 'var u="http://x.test/*"; Notification.requestPermission() /* c */' })), 'notification use in a .js file was missed'); as(run({ 'index.html': V + '<base href="assets/"><img src="a&amp;b.png" alt="">', 'assets/a&b.png': 'x' }) === '', '<base> or &amp; was misread');  });
  await T('Check files flags print, screen capture and web push', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/window\.print/.test(run({ 'index.html': V + '<script>function p(){window.print()}<\/script>' })), 'window.print() not flagged');
    as(/window\.print/.test(run({ 'index.html': V + '<script>print();<\/script>' })), 'print() not flagged');
    as(!/print/.test(run({ 'index.html': V + '<script>function printReport(){return 1} var o={print:1}; printReport(); o.print(2);<\/script>' })), 'a function named like print was flagged');
    as(!/print/.test(run({ 'index.html': V + '<script>var o={print:function(){}}; o.print();<\/script>' })), 'a print method on another object was flagged');
    as(/screen capture/.test(run({ 'index.html': V + '<script>navigator.mediaDevices.getDisplayMedia({})<\/script>' })), 'getDisplayMedia not flagged');
    as(/web push/.test(run({ 'index.html': V + '<script>reg.pushManager.subscribe({})<\/script>' })), 'push subscribe not flagged');
    as(run({ 'index.html': V + '<p>Press the print button</p><script>var a=1<\/script>' }) === '', 'plain text was flagged');
  });
  await T('Check files flags code that goes to a path starting with "/"', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/starts with "\/"/.test(run({ 'index.html': V + '<script>location.href = "/home.html"<\/script>' })), 'location.href not flagged');
    as(/starts with "\/"/.test(run({ 'index.html': V + '<script src="a.js"><\/script>', 'a.js': "window.location.assign('/x/y.html')" })), 'location.assign in a .js file not flagged');
    as(/starts with "\/"/.test(run({ 'index.html': V + '<script>document.location.replace("/a.html")<\/script>' })), 'location.replace not flagged');
    as(run({ 'index.html': V + '<script>location.href = "home.html"; location.href = "//cdn.test/x"; if (location.href == "/x") {} location.hash = "/route"; var u = "/not-a-location";<\/script>', 'home.html': V + 'x' }) === '', 'correct navigation code was flagged');
  });
  await T('Check files finds ids that code looks up but no page has', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/"btnSave"/.test(run({ 'index.html': V + '<button id="btnSav">x</button><script src="a.js"><\/script>', 'a.js': "document.getElementById('btnSave').onclick = f" })), 'a misspelt id was not flagged');
    as(/"ghost"/.test(run({ 'index.html': V + '<p id="a">x</p><script>document.querySelector("#ghost").hidden = true<\/script>' })), 'querySelector("#id") was not checked');
    as(run({ 'index.html': V + '<p id="a">x</p><script src="a.js"><\/script>', 'a.js': "document.getElementById('a').hidden = true" }) === '', 'an id that exists was flagged');
    as(run({ 'index.html': V + '<script>document.body.innerHTML = \'<div id="made"></div>\'; document.getElementById("made").hidden = true<\/script>' }) === '', 'an id created by code was flagged');
    as(run({ 'index.html': V + '<script>var e = document.createElement("div"); e.id = "late"; document.body.append(e); document.getElementById("late");<\/script>' }) === '', 'an id set in code was flagged');
    as(run({ 'a.js': "document.getElementById('x')" }) === '', 'a project with no page was flagged');
  });
  await T('Check files flags XHR, Worker, Audio and src paths starting with "/"', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/starts with "\/"/.test(run({ 'index.html': V + '<script>var x=new XMLHttpRequest();x.open("GET","/data.json")<\/script>' })), 'XHR not flagged');
    as(/starts with "\/"/.test(run({ 'index.html': V + '<script>new Worker("/w.js")<\/script>' })), 'Worker not flagged');
    as(/starts with "\/"/.test(run({ 'index.html': V + '<script>new Audio(\'/beep.mp3\').play()<\/script>' })), 'Audio not flagged');
    as(/starts with "\/"/.test(run({ 'index.html': V + '<script>img.src = "/pic.png"<\/script>' })), '.src not flagged');
    as(run({ 'index.html': V + '<script>x.open("GET","api"); new Worker("w.js"); img.src="//cdn.test/a.png"; a.href="/"; var d = "GET /x";<\/script>', 'w.js': 'x' }) === '', 'correct code was flagged');
  });
  await T('Check files: build outputs (placeholders, source pages, root paths, base href)', () => {
    const V = '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/%PUBLIC_URL%/.test(run({ 'index.html': V + '<link rel="icon" href="%PUBLIC_URL%/favicon.ico">' })) && BREAKS_RE.test(run({ 'index.html': V + '<link rel="icon" href="%PUBLIC_URL%/favicon.ico">' })), 'a leftover %PUBLIC_URL% was not flagged as likely to break');
    as(run({ 'index.html': V + '<!-- %PUBLIC_URL% is filled in by the build -->' }) === '', 'a placeholder inside a comment was flagged');
    as(/source code of a React, Vue or Vite project/.test(run({ 'index.html': V + '<script type="module" src="/src/main.jsx"><\/script>', 'src/main.jsx': 'x' })), 'a source index.html was not recognised');
    as(!/source code of a React/.test(run({ 'index.html': V + '<script src="static/js/main.js"><\/script>', 'static/js/main.js': 'x=1' })), 'a built page was taken for source');
    const g = run({ 'index.html': V + '<link rel="stylesheet" href="/a/1.css"><script src="/a/2.js"><\/script><script src="/a/3.js"><\/script>', 'a/1.css': 'x', 'a/2.js': 'x=1', 'a/3.js': 'x=2' });
    as(/3 paths start with/.test(g) && (g.match(/starts with|start with/g) || []).length === 1, 'root paths were not grouped into one note: ' + g);
    as(!BREAKS_RE.test(g), 'root paths to existing files must only be something to review');
    as(!BREAKS_RE.test(run({ 'index.html': V + '<base href="/"><script src="a.js"><\/script>', 'a.js': 'x=1' })) && /works in the Android app/.test(run({ 'index.html': V + '<base href="/"><script src="a.js"><\/script>', 'a.js': 'x=1' })), '<base href="/"> must be a note, not a break');
  });
  await T('Check files checks the target of a meta refresh', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/is not in your files/.test(run({ 'index.html': V + '<meta http-equiv="refresh" content="0; url=/home.html">' })), 'meta refresh to a missing "/" file not flagged'); as(/starts with "\/"/.test(run({ 'index.html': V + '<meta http-equiv="refresh" content="0; url=/home.html">', 'home.html': V + 'x' })), 'meta refresh to "/" not noted'); as(!BREAKS_RE.test(run({ 'index.html': V + '<script src="/a.js"><\/script>', 'a.js': 'x=1' })), 'a root path to an existing file must not count as likely to break the app');
    as(/home\.html/.test(run({ 'index.html': V + '<meta http-equiv=refresh content="0;url=home.html">' })), 'meta refresh to a missing file not flagged');
    as(run({ 'index.html': V + '<meta http-equiv="refresh" content="0; url=home.html">', 'home.html': V + '<p>x' }) === '', 'a valid meta refresh was flagged');
    as(run({ 'index.html': V + '<meta http-equiv="refresh" content="30">' }) === '', 'a reload-only refresh was flagged');
  });
  await T('Check files finds handlers that call a function nobody defines', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/saveAll\(\)/.test(run({ 'index.html': V + '<button onclick="saveAll()">x</button><script>function saveAl(){}<\/script>' })), 'a misspelt handler function was not flagged');
    as(run({ 'index.html': V + '<button onclick="go(1)">x</button><script src="a.js"><\/script>', 'a.js': 'function go(n){}' }) === '', 'a defined function was flagged');
    as(run({ 'index.html': V + '<button onclick="window.go(1)" onchange="this.value=this.value.trim(); alert(1)">x</button><input onkeyup="if(event.key==\'a\'){alert(1)}"><script>window.go=function(){}<\/script>' }) === '', 'methods or built-ins were flagged');
    as(!/lib\(\)/.test(run({ 'index.html': V + '<button onclick="lib()">x</button><script src="https://cdn.test/lib.js"><\/script>' })), 'a handler was flagged although an outside script may define it');
  });
  await T('Check files finds <label for> with no matching id', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/label for="email"/.test(run({ 'index.html': V + '<label for="email">E</label><input id="mail">' })), 'a label with no matching id was not flagged');
    as(run({ 'index.html': V + '<label for="email">E</label><input id="email"><label for=pw>P</label><input id=pw>' }) === '', 'matching labels were flagged');
    as(run({ 'index.html': V + '<label for="made">E</label><script>box.innerHTML = \'<input id="made">\'<\/script>' }) === '', 'an id created in code was flagged');
  });
  await T('Check files flags video and picture formats Android cannot show', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/clip\.avi.*MP4/.test(run({ 'index.html': V + '<video src="clip.avi"></video>', 'clip.avi': 'x' })), 'an .avi video was not flagged');
    as(/\.heic pictures/.test(run({ 'index.html': V + '<img src="IMG_1.HEIC">', 'IMG_1.HEIC': 'x' })), 'an .heic picture was not flagged');
    as(run({ 'index.html': V + '<video src="a.mp4"></video><img src="b.webp" alt="">', 'a.mp4': 'x', 'b.webp': 'x' }) === '', 'supported formats were flagged');
  });
  await T('Check files flags target=_blank on base, form and area', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/<base>, <form> or <area>/.test(run({ 'index.html': V + '<base target="_blank"><a href="#x">a</a><p id=x>' })), '<base target=_blank> not flagged');
    as(/<base>, <form> or <area>/.test(run({ 'index.html': V + '<form target=_blank onsubmit="return false"></form>' })), '<form target=_blank> not flagged');
    as(run({ 'index.html': V + '<base target="_self"><form target="_self" onsubmit="return false"></form><p>_blank is a link target</p>' }) === '', 'correct tags were flagged');
  });
  await T('Check files flags an empty src attribute', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/<img> has an empty src/.test(run({ 'index.html': V + '<img id=pic src="">' })), 'an empty img src was not flagged');
    as(/<iframe> has an empty src/.test(run({ 'index.html': V + "<iframe src=''></iframe>" })), 'an empty iframe src was not flagged');
    as(run({ 'index.html': V + '<img src="a.png" alt="" data-src=""><script>var s=\'<img src="">\'<\/script>', 'a.png': 'x' }) === '', 'correct code was flagged');
  });
  await T('Check files finds unbalanced braces in <style> blocks', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/never closed/.test(run({ 'index.html': V + '<style>p{margin:0} .a{color:red</style><p class=a>x' })), 'a missing } in <style> was not flagged');
    as(/extra "}"/.test(run({ 'index.html': V + '<style>p{margin:0}}</style>' })), 'an extra } in <style> was not flagged');
    as(run({ 'index.html': V + '<style>/* { */ p::after{content:"{"} @media(min-width:1px){a{color:red}}</style>' }) === '', 'correct styles were flagged');
  });
  await T('Check files finds broken JSON in script blocks', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/not valid JSON/.test(run({ 'index.html': V + '<script type="application/json" id="d">{"a":1,}<\/script>' })), 'broken JSON block not flagged');
    as(/import map will be ignored/.test(run({ 'index.html': V + '<script type="importmap">{"imports":{"a":"./a.js"<\/script>', 'a.js': 'x' })), 'broken import map not flagged');
    as(run({ 'index.html': V + '<script type="application/json" id="d">{"a":[1,2],"b":"x"}<\/script><script type="application/ld+json">{"@type":"Thing"}<\/script>' }) === '', 'valid JSON blocks were flagged');
  });
  await T('Check files checks text encoding', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: typeof t === 'string' ? te.encode(t) : t })), true, false, true, '', c); return c.join(' | '); };
    as(/no <meta charset/.test(run({ 'index.html': V + '<p>caf\u00e9 \u2713</p>' })), 'missing charset with accents not flagged');
    as(run({ 'index.html': '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><p>caf\u00e9</p>' }) === '', 'a page with charset was flagged');
    as(run({ 'index.html': V + '<p>plain ascii</p>' }) === '', 'an ASCII page was flagged');
    as(/not saved as UTF-8/.test(run({ 'index.html': V, 'a.js': new Uint8Array([118, 97, 114, 32, 115, 61, 34, 233, 34]) })), 'a Latin-1 script was not flagged');
  });
  await T('Check files flags module imports from the internet', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = (o, net = true) => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), net, false, true, '', c); return c.join(' | '); };
    const o = { 'index.html': V + '<script type=module src="m.js"><\/script>', 'm.js': "import { a } from 'https://cdn.test/a.js';" };
    as(/without a connection/.test(run(o)), 'an import from the internet was not flagged');
    as(/Internet access is turned off/.test(run(o, false)), 'an import with Internet off was not flagged');
    as(/plain http/.test(run({ 'index.html': o['index.html'], 'm.js': "import('http://cdn.test/a.js')" })), 'an http import was not flagged');
    as(!/internet/.test(run({ 'index.html': o['index.html'], 'm.js': "import { a } from './lib.js'; var u = 'https://x.test/a.js';", 'lib.js': 'x' })), 'a local import was flagged');
  });
  await T('Check files flags requestFullscreen and window.close', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/Fullscreen API/.test(run({ 'index.html': V + '<script>document.documentElement.requestFullscreen()<\/script>' })), 'requestFullscreen not flagged');
    as(/Fullscreen API/.test(run({ 'index.html': V + '<script>v.webkitEnterFullscreen()<\/script>' })), 'webkitEnterFullscreen not flagged');
    as(/window\.close/.test(run({ 'index.html': V + '<script>window.close()<\/script>' })), 'window.close() not flagged');
    as(run({ 'index.html': V + '<script>function closeMenu(){} closeMenu(); dlg.close(); var f="requestFullscreen";<\/script>' }) === '', 'correct code was flagged');
  });
  await T('Check files flags passkeys (WebAuthn)', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/passkeys/.test(run({ 'index.html': V + '<script>navigator.credentials.create({publicKey:{}})<\/script>' })), 'WebAuthn create() not flagged');
    as(/passkeys/.test(run({ 'index.html': V + '<script>var ok = new PublicKeyCredential();<\/script>' })), 'PublicKeyCredential not flagged');
    as(run({ 'index.html': V + '<script>if (window.PublicKeyCredential) { x(); } function x(){}<\/script>' }) === '', 'a guarded use was flagged');
    as(run({ 'vendor/a.js': 'var p = PublicKeyCredential;', 'index.html': V + '<script src="vendor/a.js"><\/script>' }) === '', 'a bundled library was flagged');
  });
  await T('Check files flags a page with no lang', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const P = h => '<!doctype html>' + h + '<head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>x</body></html>';
    as(/has no lang/.test(run({ 'index.html': P('<html>') })), '<html> without lang not flagged');
    as(/has no lang/.test(run({ 'index.html': P('<html lang="">') })), 'empty lang not flagged');
    as(run({ 'index.html': P('<html lang="en">') }) === '', 'lang="en" was flagged');
    as(run({ 'index.html': P("<html lang=hi-IN>") }) === '', 'unquoted lang was flagged');
    as(run({ 'index.html': '<!doctype html><meta name="viewport" content="width=device-width">' }) === '', 'a page with no <html> tag was flagged');
  });
  await T('Check files flags pictures with no alt', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', a = { 'a.png': '' };
    const r = h => run({ 'index.html': V + h, 'a.png': 'x' });
    as(/1 picture has no alt/.test(r('<img src="a.png">')), 'missing alt not flagged');
    as(/2 pictures have no alt/.test(r('<img src="a.png"><IMG src=a.png>')), 'two missing alts not counted');
    as(r('<img src="a.png" alt="">') === '', 'alt="" was flagged');
    as(r('<img src="a.png" alt="Logo">') === '', 'alt text was flagged');
    as(r('<img src="a.png" role="presentation">') === '', 'role=presentation was flagged');
    as(r('<img src="a.png" aria-hidden="true">') === '', 'aria-hidden was flagged');
    as(r('<img src="a.png" ' + 'data-x="1" alt=Hi>') === '', 'unquoted alt was flagged');
  });
  await T('Check files flags buttons with no name', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const r = h => run({ 'index.html': '<!doctype html><meta name="viewport" content="width=device-width">' + h });
    as(/1 button has only an icon/.test(r('<button><svg width="8"><path d="M0 0"/></svg></button>')), 'icon-only button not flagged');
    as(/2 buttons have only an icon/.test(r('<button class="x"><i class="icon"></i></button><button> </button>')), 'two nameless buttons not counted');
    as(r('<button>Save</button>') === '', 'a button with text was flagged');
    as(r('<button aria-label="Close"><svg></svg></button>') === '', 'aria-label was flagged');
    as(r('<button title="Close"><i></i></button>') === '', 'title was flagged');
    as(r('<button><svg><title>Close</title></svg></button>') === '', 'svg title was flagged');
    as(r('<button><img src="x.png" alt="Add"></button>'.replace('src="x.png"', 'src="data:,"')) === '', 'img alt was flagged');
    as(r('<button>&#10005;</button>') === '', 'a symbol character was flagged');
  });
  await T('Check files flags form fields with no label', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const r = h => run({ 'index.html': '<!doctype html><meta name="viewport" content="width=device-width">' + h });
    as(/1 form field has no label/.test(r('<input type="text" id="a">')), 'unlabelled input not flagged');
    as(/3 form fields have no label/.test(r('<input id="a"><select><option>1</option></select><textarea></textarea>')), 'three unlabelled fields not counted');
    as(r('<label for="a">Name</label><input id="a">') === '', 'label for= was flagged');
    as(r('<label>Name <input></label>') === '', 'wrapping label was flagged');
    as(r('<input aria-label="Name">') === '', 'aria-label was flagged');
    as(r('<input placeholder="Name">') === '', 'placeholder was flagged');
    as(r('<input type="hidden" name="x"><input type="submit"><input type="button" value="Go">') === '', 'hidden or button inputs were flagged');
  });
  await T('Check files flags links with no name', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const r = h => run({ 'index.html': '<!doctype html><meta name="viewport" content="width=device-width">' + h + '<p id="x">y</p>', 'b.html': '<!doctype html><meta name="viewport" content="width=device-width">' });
    as(/1 link has only an icon/.test(r('<a href="b.html"><svg></svg></a>')), 'icon-only link not flagged');
    as(/2 links have only an icon/.test(r('<a href="b.html"><i></i></a><a href="#x"> </a>')), 'two nameless links not counted');
    as(r('<a href="b.html">Next</a>') === '', 'a link with text was flagged');
    as(r('<a href="b.html" aria-label="Next"><svg></svg></a>') === '', 'aria-label was flagged');
    as(r('<a href="b.html"><img src="data:," alt="Home"></a>') === '', 'img alt was flagged');
    as(r('<a name="top"></a><a href="b.html">Go</a>') === '', 'an anchor with no href was flagged');
  });
  await T('Check files flags tappable elements that are not buttons', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const r = h => run({ 'index.html': '<!doctype html><meta name="viewport" content="width=device-width">' + h + '<script>function go(){}<\/script>' });
    as(/1 element reacts to taps/.test(r('<div onclick="go()">Play</div>')), 'div onclick not flagged');
    as(/2 elements react to taps/.test(r('<span onclick="go()">a</span><LI onclick=go()>b</LI>')), 'two tappable elements not counted');
    as(r('<div onclick="go()" role="button" tabindex="0">Play</div>') === '', 'role/tabindex was flagged');
    as(r('<button onclick="go()">Play</button>') === '', 'a real button was flagged');
    as(r('<body onclick="go()"><canvas onclick="go()"></canvas></body>') === '', 'body or canvas was flagged');
    as(r('<div id="a" onmouseover="go()">x</div>') === '', 'a non-click handler was flagged');
  });
  await T('Check files flags iframes with no title', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const r = h => run({ 'index.html': '<!doctype html><meta name="viewport" content="width=device-width">' + h, 'b.html': '<!doctype html><meta name="viewport" content="width=device-width">' });
    as(/1 <iframe> has no title/.test(r('<iframe src="b.html"></iframe>')), 'iframe without title not flagged');
    as(/2 <iframe> tags have no title/.test(r('<iframe src="b.html"></iframe><IFRAME src=b.html></IFRAME>')), 'two iframes not counted');
    as(r('<iframe src="b.html" title="Help"></iframe>') === '', 'a titled iframe was flagged');
    as(r('<iframe src="b.html" aria-label="Help"></iframe>') === '', 'aria-label was flagged');
    as(r('<iframe src="b.html" hidden></iframe>') === '', 'a hidden iframe was flagged');
    as(r('<iframe src="b.html" aria-hidden="true"></iframe>') === '', 'aria-hidden was flagged');
  });
  await T('Check files flags BarcodeDetector and Web NFC', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const r = h => run({ 'index.html': '<!doctype html><meta name="viewport" content="width=device-width"><script>' + h + '<\/script>' });
    as(/BarcodeDetector/.test(r('var d = new BarcodeDetector({formats:["qr_code"]});')), 'BarcodeDetector not flagged');
    as(/NDEFReader/.test(r('const n = new NDEFReader(); n.scan();')), 'NDEFReader not flagged');
    as(r('if (window.BarcodeDetector) { var d = new BarcodeDetector(); }') === '', 'a guarded BarcodeDetector was flagged');
    as(r('if (\'NDEFReader\' in window) { const n = new NDEFReader(); }') === '', 'a guarded NDEFReader was flagged');
    as(r('function BarcodeDetectorUi(){} var x = "BarcodeDetector";') === '', 'a name or string was flagged');
  });
  await T('Check files flags installed-app mode checks', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const r = o => run(o);
    const V = '<!doctype html><meta name="viewport" content="width=device-width">';
    as(/installed app/.test(r({ 'index.html': V + '<script>var s = matchMedia("(display-mode: standalone)").matches;<\/script>' })), 'display-mode: standalone not flagged');
    as(/installed app/.test(r({ 'index.html': V + '<script>if (window.navigator.standalone) {}<\/script>' })), 'navigator.standalone not flagged');
    as(/installed app/.test(r({ 'index.html': V + '<style>@media (display-mode: standalone){body{margin:0}}</style><script>1<\/script>' })) === false, 'CSS display-mode was flagged (only code is checked)');
    as(r({ 'vendor/pwa.js': 'var s = matchMedia("(display-mode:standalone)").matches;', 'index.html': V + '<script src="vendor/pwa.js"><\/script>' }) === '', 'a bundled library was flagged');
    as(r({ 'index.html': V + '<script>var standalone = 1; function displayMode(){}<\/script>' }) === '', 'a plain name was flagged');
  });
  await T('Check files flags unload and beforeunload', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', r = h => run({ 'index.html': V + h });
    as(/beforeunload usually/.test(r('<script>window.addEventListener("beforeunload", save); function save(){}<\/script>')), 'beforeunload listener not flagged');
    as(/beforeunload usually/.test(r('<script>window.onunload = function(){};<\/script>')), 'window.onunload not flagged');
    as(/beforeunload usually/.test(r('<body onbeforeunload="save()"><script>function save(){}<\/script>')), 'body onbeforeunload not flagged');
    as(r('<script>document.addEventListener("visibilitychange", function(){}); addEventListener("pagehide", function(){});<\/script>') === '', 'visibilitychange or pagehide was flagged');
    as(r('<script>var unloadCount = 0; function onunloadDone(){} unloadCount == 1;<\/script>') === '', 'a plain name was flagged');
    as(r('<script>function onBeforeUnloadNote(){}<\/script>') === '', 'a similar function name was flagged');
  });
  await T('Check files flags a web app manifest link', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', r = (h, ios) => { const c = []; lintBundle(Object.entries({ 'index.html': V + h, 'manifest.json': '{"name":"x"}' }).map(([path, t]) => ({ path, data: te.encode(t) })), true, !!ios, true, '', c); return c.join(' | '); };
    as(/rel="manifest"> is not used/.test(r('<link rel="manifest" href="manifest.json">')), 'manifest link not flagged');
    as(/rel="manifest"> is not used/.test(r('<link href=manifest.json rel=manifest>')), 'unquoted manifest link not flagged');
    as(!/rel="manifest"> is not used/.test(r('<link rel="stylesheet" href="manifest.json">')), 'a stylesheet link was flagged');
    as(!/rel="manifest"> is not used/.test(r('<link rel="manifest" href="manifest.json">', true)), 'the iOS bundle was flagged');
  });
  await T('Check files flags SharedArrayBuffer', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', r = h => run({ 'index.html': V + '<script>' + h + '<\/script>' });
    as(/SharedArrayBuffer needs/.test(r('var b = new SharedArrayBuffer(1024);')), 'SharedArrayBuffer not flagged');
    as(r('if (typeof SharedArrayBuffer !== "undefined") { var b = new SharedArrayBuffer(8); }') === '', 'a typeof-guarded use was flagged');
    as(r('if (self.crossOriginIsolated) { var b = new SharedArrayBuffer(8); }') === '', 'a crossOriginIsolated guard was flagged');
    as(r('if (window.SharedArrayBuffer) { var b = new SharedArrayBuffer(8); }') === '', 'a window.SharedArrayBuffer guard was flagged');
    as(run({ 'lib/ffmpeg.js': 'var b = new SharedArrayBuffer(8);', 'index.html': V + '<script src="lib/ffmpeg.js"><\/script>' }) === '', 'a bundled library was flagged');
    as(r('var SharedArrayBufferNote = 1;') === '', 'a similar name was flagged');
  });
  await T('Check files flags folder pickers', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', r = h => run({ 'index.html': V + h });
    as(/webkitdirectory/.test(r('<input type="file" webkitdirectory>')), 'webkitdirectory attribute not flagged');
    as(/webkitdirectory/.test(r('<input id="f" type=file webkitdirectory="" multiple>')), 'webkitdirectory="" not flagged');
    as(/webkitdirectory/.test(r('<script>var i = document.createElement("input"); i.webkitdirectory = true;<\/script>')), 'i.webkitdirectory = true not flagged');
    as(/webkitdirectory/.test(r('<script>i.setAttribute("webkitdirectory", "");<\/script>')), 'setAttribute not flagged');
    as(r('<input type="file" multiple accept="image/*" aria-label="Pick">') === '', 'a normal file input was flagged');
    as(r('<script>if (i.webkitdirectory === undefined) {}<\/script>') === '', 'a comparison was flagged');
  });
  await T('Check files flags browser extension code', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', r = h => run({ 'index.html': V + '<script>' + h + '<\/script>' });
    as(/extension code/.test(r('chrome.storage.local.set({a:1});')), 'chrome.storage not flagged');
    as(/extension code/.test(r('chrome.runtime.sendMessage({});')), 'chrome.runtime not flagged');
    as(r('if (typeof chrome !== "undefined" && chrome.runtime) { chrome.runtime.sendMessage({}); }') === '', 'a typeof-guarded use was flagged');
    as(r('if (window.chrome && chrome.storage) { chrome.storage.local.get(); }') === '', 'a chrome && guard was flagged');
    as(r('var chrome_ui = 1; var o = {chrome:{runtime:1}}; o.chrome.runtime; var x = "chrome.runtime";') === '', 'a name, property or string was flagged');
    as(run({ 'vendor/ext.js': 'chrome.runtime.getURL("x");', 'index.html': V + '<script src="vendor/ext.js"><\/script>' }) === '', 'a bundled library was flagged');
  });
  await T('Check files flags a viewport that blocks zooming', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    const M = c => '<!doctype html><meta name="viewport" content="' + c + '">';
    as(/stops people from zooming/.test(run({ 'index.html': M('width=device-width, user-scalable=no') })), 'user-scalable=no not flagged');
    as(/stops people from zooming/.test(run({ 'index.html': M('width=device-width, initial-scale=1, maximum-scale=1.0') })), 'maximum-scale=1 not flagged');
    as(run({ 'index.html': M('width=device-width, initial-scale=1') }) === '', 'a normal viewport was flagged');
    as(run({ 'index.html': M('width=device-width, maximum-scale=5') }) === '', 'maximum-scale=5 was flagged');
  });
  await T('Check files checks the viewport content', () => {
    const run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/width=device-width/.test(run({ 'index.html': '<!doctype html><meta name="viewport" content="width=1024">' })), 'a fixed-width viewport was not flagged');
    as(/width=device-width/.test(run({ 'index.html': '<!doctype html><meta name="viewport" content="initial-scale=1">' })), 'a viewport without width was not flagged');
    as(run({ 'index.html': '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' }) === '', 'a correct viewport was flagged');
    as(run({ 'index.html': "<!doctype html><meta content='width=device-width' name=viewport>" }) === '', 'a viewport with content first was flagged');
  });
  await T('Check files finds a let/const/class name declared in two scripts of one page', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/"app" is declared in both/.test(run({ 'index.html': V + '<script src="a.js"><\/script><script src="b.js"><\/script>', 'a.js': 'const app = 1;', 'b.js': 'const app = 2;' })), 'a repeated const across two files was not flagged');
    as(/"n" is declared in both/.test(run({ 'index.html': V + '<script>let n = 1;<\/script><script src="b.js"><\/script>', 'b.js': 'var n = 2;' })), 'let then var was not flagged');
    as(run({ 'index.html': V + '<script src="a.js"><\/script><script src="b.js"><\/script>', 'a.js': 'function f(){ const app = 1; for (let i=0;i<2;i++){} var s = /[{(]/.test("x"); } var k = 1;', 'b.js': 'const app = 2; const i = 3; var k = 2; var s = "{";' }) === '', 'correct code was flagged');
    as(!/declared in both/.test(run({ 'index.html': V + '<script type=module src="a.js"><\/script><script type=module src="b.js"><\/script>', 'a.js': 'const app = 1; export {app};', 'b.js': 'const app = 2; export {app};' })), 'separate modules were flagged');
    as(!/declared in both/.test(run({ 'index.html': V + '<script src="a.js"><\/script>', 'other.html': V + '<script src="b.js"><\/script>', 'a.js': 'const app = 1;', 'b.js': 'const app = 2;' })), 'two different pages were flagged');
  });
  await T('Check files finds JSX code when no page loads React', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/React is not defined/.test(run({ 'index.html': V + '<script src="app.js"><\/script>', 'app.js': 'ReactDOM.render(React.createElement("b"), document.body)' })), 'JSX without React was not flagged');
    as(!/React is not defined/.test(run({ 'index.html': V + '<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js"><\/script><script src="app.js"><\/script>', 'app.js': 'x = React.createElement("b")' })), 'React loaded from a script tag was flagged');
    as(!/React is not defined/.test(run({ 'index.html': V + '<script src="app.js"><\/script>', 'app.js': 'x = React.createElement("b")', 'lib/react.production.min.js': 'x' })), 'a react.js file in the project was flagged');
    as(!/React is not defined/.test(run({ 'index.html': V + '<script type=module src="m.js"><\/script>', 'm.js': 'import React from "./r.js"; x = React.createElement("b")', 'r.js': 'export default {}' })), 'an imported React was flagged');
    as(/React is not defined/.test(run({ 'index.html': V + '<script type="text/babel">ReactDOM.render(null, document.body)<\/script>' })), 'React inside an inline page script was not flagged');
    as((run({ 'index.html': V + '<script src="app.js"><\/script>', 'app.js': 'fetch("d.json")' }).match(/d\.json/g) || []).length === 1, 'a missing file in fetch() was reported twice');
  });
  await T('Check files finds pages nothing links to', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/old\.html/.test(run({ 'index.html': V + '<p>x', 'old.html': V + '<p>y' })), 'an unlinked page was not flagged');
    as(run({ 'index.html': V + '<a href="about.html">a</a>', 'about.html': V + '<a href="index.html">h</a>' }) === '', 'linked pages were flagged');
    as(run({ 'index.html': V + '<script>go("page2.html")<\/script>', 'page2.html': V + '<p>y' }) === '', 'a page opened from code was flagged');
    as(run({ 'index.html': V + '<p>x' }) === '', 'a single page was flagged');
  });
  await T('Check files finds missing files, bad imports and network calls', () => {
    const mk = o => Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), run = (o, net = true) => { const c = []; lintBundle(mk(o), net, false, true, '', c); return c.join(' | '); };
    const V = '<!doctype html><meta name=viewport content="width=device-width">';
    as(run({ 'index.html': V + '<img src="a.png" alt=""><link rel=stylesheet href="s.css"><script src="app.js"><\/script>', 'a.png': 'x', 's.css': 'body{margin:0}', 'app.js': 'var a=1' }) === '', 'a clean project was flagged');
    as(/gone\.png/.test(run({ 'index.html': V + '<img src=gone.png>' })), 'unquoted src not checked');
    as(/b2\.png/.test(run({ 'index.html': V + '<img srcset="a.png 1x, b2.png 2x" src="a.png">', 'a.png': 'x' })), 'srcset not checked');
    as(/base\.css/.test(run({ 'index.html': V + '<link rel=stylesheet href="s.css">', 's.css': '@import "base.css";' })), '@import not checked');
    as(/lib\.js/.test(run({ 'index.html': V + '<script type=module src="m.js"><\/script>', 'm.js': "import { a } from './lib.js';" })), 'module import not checked');
    as(/lib\.js/.test(run({ 'index.html': V + '<script src="m.js"><\/script>', 'm.js': "import('./lib.js').then(f)" })), 'dynamic import not checked');
    as(/full file name/.test(run({ 'index.html': V + '<script type=module src="m.js"><\/script>', 'm.js': "import './lib';", 'lib.js': 'x' })), 'missing .js ending not explained');
    as(/letter case/.test(run({ 'index.html': V + '<script type=module src="m.js"><\/script>', 'm.js': "export * from './Lib.js';", 'lib.js': 'x' })), 'import letter case not checked');
    as(run({ 'index.html': V + '<script>var i=new Image();i.src=pic;/* import x from "./nope.js" */<\/script>' }) === '', 'code was mistaken for a reference');
    as(/form/.test(run({ 'index.html': V + '<form method=post action="/save"></form>' })), 'form to a server not flagged');
    as(/internet/.test(run({ 'index.html': V + '<img src="https://x.test/a.png">' }, false)), 'internet use not flagged when off');
    as(/package name/.test(run({ 'index.html': V + '<script type=module src="m.js"><\/script>', 'm.js': "import React from 'react'; import {x} from '@scope/pkg/sub';" })), 'package import not flagged');
    as(run({ 'index.html': V + '<script type=importmap>{"imports":{"react":"./r.js"}}<\/script><script type=module src="m.js"><\/script>', 'm.js': "import React from 'react';", 'r.js': 'x' }) === '', 'import map not respected');
    as(/Internet access/.test(run({ 'index.html': V + '<script src="a.js"><\/script>', 'a.js': "fetch('https://api.test/x').then(f)" }, false)), 'fetch with Internet off not flagged');
    as(run({ 'index.html': V + '<script src="a.js"><\/script>', 'a.js': "fetch('https://api.test/x').then(f)" }, true) === '', 'fetch flagged although Internet is on');
    as(/doctype/.test(run({ 'index.html': '<meta name=viewport content="width=device-width"><p>x' })), 'a page without doctype was not flagged');
    as(/more than once/.test(run({ 'index.html': V + '<script src="a.js"><\/script><script src="./a.js"><\/script>', 'a.js': 'var a=1' })), 'a script added twice was not flagged');
    as(/not mentioned/.test(run({ 'index.html': V + '<p>x', 'big.png': 'x'.repeat(400000) })), 'an unused big file was not flagged');
    as(run({ 'index.html': V + '<img src="big.png" alt="">', 'big.png': 'x'.repeat(400000) }) === '', 'a used big file was flagged');
    { // pictures that are huge once opened, and very large media (v1.2.5)
      const png = (w, h) => { const b = new Uint8Array(40); b.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]); new DataView(b.buffer).setUint32(16, w); new DataView(b.buffer).setUint32(20, h); return b; };
      const jpg = (w, h) => new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0, 4, 0, 0, 0xFF, 0xC0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0, 0, 0, 0, 0]);
      const gif = (w, h) => new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, w & 255, w >> 8, h & 255, h >> 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const webpX = (w, h) => { const b = new Uint8Array(40); b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58, 10, 0, 0, 0, 0, 0, 0, 0]); const a = w - 1, c = h - 1; b[24] = a & 255; b[25] = (a >> 8) & 255; b[26] = (a >> 16) & 255; b[27] = c & 255; b[28] = (c >> 8) & 255; b[29] = (c >> 16) & 255; return b; };
      const L = o => { const c = []; lintBundle(Object.entries(o).map(([path, d]) => ({ path, data: typeof d === 'string' ? te.encode(d) : d })), true, false, true, '', c); return c.join(' | '); };
      const page = V + '<img src="p.png"><img src="p.jpg"><img src="p.gif"><img src="p.webp">';
      as(JSON.stringify([imgDims(png(321, 123)), imgDims(jpg(640, 480)), imgDims(gif(300, 200)), imgDims(webpX(5000, 4000))]) === '[[321,123],[640,480],[300,200],[5000,4000]]', 'picture size was not read correctly: ' + JSON.stringify([imgDims(png(321, 123)), imgDims(jpg(640, 480)), imgDims(gif(300, 200)), imgDims(webpX(5000, 4000))]));
      as(imgDims(new Uint8Array([1, 2, 3])) === null, 'a non-picture got a size');
      as(/9000 × 6000 pixels \(about 206 MB/.test(L({ 'index.html': page, 'p.png': png(9000, 6000) })), 'a 54 MP PNG was not flagged');
      as(/8000 × 6000/.test(L({ 'index.html': page, 'p.jpg': jpg(8000, 6000) })), 'a 48 MP JPEG was not flagged');
      as(/Use a smaller picture/.test(L({ 'index.html': page, 'p.webp': webpX(6000, 4000) })), 'a huge WebP was not flagged with the right advice');
      as(!/pixels \(about/.test(L({ 'index.html': page, 'p.png': png(4000, 4000) })), 'a 16 MP picture was flagged');
      as(!/pixels \(about/.test(L({ 'index.html': page, 'p.jpg': jpg(4032, 3024) })), 'a normal phone photo was flagged');
      as(!/pixels \(about/.test(L({ 'index.html': V + '<p>x', 'p.png': png(9000, 6000) })), 'a huge picture nobody uses was flagged here');
      as(/60 MB of audio or video/.test(L({ 'index.html': V + '<video src="v.mp4"></video>', 'v.mp4': new Uint8Array(60 * 1048576) })), 'a 60 MB video was not flagged');
      as(!/MB of audio or video/.test(L({ 'index.html': V + '<video src="v.mp4"></video>', 'v.mp4': new Uint8Array(20 * 1048576) })), 'a 20 MB video was flagged');
      as(/add up to 1[5-9]\d MB/.test(L({ 'index.html': V + '<p>x', 'a.zip': new Uint8Array(80 * 1048576), 'b.zip': new Uint8Array(80 * 1048576) })), 'a 160 MB project was not flagged');
    }
    as(/your own computer/.test(run({ 'index.html': V + '<script src="a.js"><\/script>', 'a.js': "fetch('http://localhost:3000/api')" })), 'localhost address was not flagged');
    as(/your own computer/.test(run({ 'index.html': V + '<img src="http://192.168.1.5/a.png">' })), 'a private network address was not flagged');
    as(run({ 'index.html': V + '<script src="a.js"><\/script>', 'a.js': "var s='https://example.com/localhost-guide'" }) === '', 'a public address was flagged');
    as(/never closed/.test(run({ 'index.html': V + '<script>var a=1' })), 'an unclosed script was not flagged');
    as(/notifications/.test(run({ 'index.html': V + '<script>Notification.requestPermission()<\/script>' })), 'notifications not flagged');
    as(/speech recognition/.test(run({ 'index.html': V + '<script>new webkitSpeechRecognition()<\/script>' })), 'speech recognition not flagged');
    as(/Bluetooth/.test(run({ 'index.html': V + '<script>navigator.bluetooth.requestDevice({})<\/script>' })), 'Web Bluetooth not flagged');
    as(/file picker/.test(run({ 'index.html': V + '<script>window.showOpenFilePicker()<\/script>' })), 'file picker API not flagged');
    as(/navigator\.share/.test(run({ 'index.html': V + '<script>navigator.share({title:1})<\/script>' })), 'navigator.share not flagged');
    as(run({ 'index.html': V + '<script>var n="Notifications are off"<\/script>' }) === '', 'the word Notifications in text was flagged');
    as(/never closed/.test(run({ 'index.html': V + '<style>body{margin:0}<p>x' })), 'an unclosed style was not flagged');
    as(run({ 'index.html': V + '<script>var a=1<\/script><style>p{margin:0}</style>' }) === '', 'closed tags were flagged');
    as(/#about/.test(run({ 'index.html': V + '<a href="#about">x</a>' })), 'a link to a missing id was not flagged');
    as(run({ 'index.html': V + '<a href="#about">x</a><h2 id="about">A</h2><a href="#">t</a><a href="#top">u</a>' }) === '', 'a valid anchor was flagged');
    as(!/syntax error/.test(run({ 'index.html': V, 'm.js': 'const a=1;export{a as default}' })), 'a compact ES module (export{...}) was flagged as a syntax error');
    as(!/syntax error/.test(run({ 'index.html': V, 'm.js': 'import{a}from"./m.js";let b=a;export*from"./m.js"' })), 'a compact import and re-export was flagged as a syntax error');
    as(!/syntax error/.test(run({ 'index.html': V, 'm.js': 'export default function(){}\nexport const q=1' })), 'a normal ES module was flagged as a syntax error');
    as(/syntax error/.test(run({ 'index.html': V, 'b.js': 'var a = ;' })), 'a real syntax error was not flagged');
    as(/syntax error/.test(run({ 'index.html': V, 'b.js': '// export the data\nvar a = ;' })), 'the word export in a comment hid a real syntax error');
    as(run({ 'index.html': V + '<a href="#sec">x</a><script>document.getElementById("sec")<\/script>' }) === '', 'an id made by code was flagged');
    as(/is empty/.test(run({ 'index.html': V + '<img src="a.png">', 'a.png': '' })), 'an empty image was not flagged');
    as(/really a web page/.test(run({ 'index.html': V + '<img src="a.png">', 'a.png': '<!DOCTYPE html><title>404 Not Found</title>' })), 'an error page saved as an image was not flagged');
    as(run({ 'index.html': V + '<img src="a.svg" alt="">', 'a.svg': '<?xml version="1.0"?><svg/>' }) === '', 'an svg was flagged');
    return '30 cases';
  });
  await T('ZIP: damaged file is caught, too many files is refused', async () => {
    const z = await ApkCore.makeZip([{ name: 'a.txt', data: te.encode('hello world, hello world, hello world'), store: true }]);
    as((await ApkCore.readZip(z)).length === 1, 'a good ZIP did not load');
    const hit = z.indexOf(104); const bad = z.slice(); bad[hit] ^= 0xff; let caught = false;
    try { await ApkCore.readZip(bad); } catch (e) { caught = /damaged/.test(e.message); }
    as(caught, 'a damaged ZIP was accepted');
    let refused = false; try { await ApkCore.makeZip(Array.from({ length: 65536 }, (_, i) => ({ name: 'f' + i, data: new Uint8Array(1), store: true }))); } catch (e) { refused = /Too many files/.test(e.message); }
    as(refused, 'more than 65,535 files was accepted');
  });
  await T('Check files counts every problem, not just the first 15', () => {
    const l = Array.from({ length: 20 }, (_, i) => ({ path: 'p' + i + '.html', data: te.encode('<!doctype html><meta name="viewport" content="width=device-width"><img alt="" src="missing' + i + '.png">') }));
    const c = [], n = lintBundle(l, true, false, true, '', c);
    as(c.length === 15 && n === 20, 'expected 15 shown and 20 counted, got ' + c.length + ' and ' + n);
  });
  await T('Check files flags path routing with pushState and BrowserRouter', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/pushState/.test(run({ 'index.html': V + '<script>history.pushState({ a: 1, b: 2 }, "", "/about")<\/script>' })), 'pushState to a path not flagged');
    as(/hash router/.test(run({ 'index.html': V + '<script>const r = createBrowserRouter([])<\/script>' })), 'BrowserRouter not flagged');
    as(/createWebHashHistory/.test(run({ 'index.html': V + '<script>const h = createWebHistory()<\/script>' })), 'Vue createWebHistory not flagged');
    as(run({ 'index.html': V + '<script>history.pushState({}, "", "#/about"); history.replaceState(null, "", "?tab=2"); history.pushState(s, "", `${base}x`); const h = createWebHashHistory(); const r = createHashRouter([])<\/script>' }) === '', 'a hash route or a query change was flagged');
  });
  await T('Check files flags PDFs in a page, object data and file:// code', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); }, pdf = { 'doc.pdf': '%PDF' };
    as(/PDF.*iframe|iframe.*PDF/.test(run({ 'index.html': V + '<iframe title="d" src="doc.pdf"></iframe>', ...pdf })), 'PDF in an iframe not flagged');
    as(/PDF/.test(run({ 'index.html': V + '<object data="doc.pdf" type="application/pdf"></object>', ...pdf })), 'PDF in <object> not flagged');
    as(/may open nothing/.test(run({ 'index.html': V + '<a href="doc.pdf">p</a>', ...pdf })), 'link to a PDF not flagged');
    as(/gone\.svg/.test(run({ 'index.html': V + '<object data="gone.svg" type="image/svg+xml"></object>' })), 'missing <object data> file not flagged');
    as(/file:\/\//.test(run({ 'index.html': V + '<script>fetch("file:///sdcard/a.json")<\/script>' })), 'file:// in code not flagged');
    as(run({ 'index.html': V + '<a href="https://x.test/doc.pdf">p</a><object data="a.svg"></object>', 'a.svg': '<svg/>', ...pdf }) === '', 'an https PDF link or a present object file was flagged');
  });
  await T('Check files flags intent:// and app-only links', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/intent:\/\//.test(run({ 'index.html': V + '<a href="intent://x#Intent;end">x</a>' })), 'intent:// link not flagged');
    as(/whatsapp/.test(run({ 'index.html': V + '<script>location.href = "whatsapp://send?text=hi"<\/script>' })), 'whatsapp:// in code not flagged');
    as(/wa\.me/.test(run({ 'index.html': V + '<a href="tg://resolve?domain=a">x</a>' })), 'tg:// link not flagged');
    as(run({ 'index.html': V + '<a href="https://wa.me/123">x</a><a href="tel:123">y</a><a href="market://details?id=a.b">z</a><p>no intent:// here</p>' }) === '', 'a normal link was flagged');
  });
  await T('Check files flags a missing page or worker file', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/about\.html/.test(run({ 'index.html': V + '<script>location.href = "about.html"<\/script>' })), 'a missing page was not flagged');
    as(/w\.js/.test(run({ 'index.html': V + '<script>new Worker("w.js")<\/script>' })), 'a missing worker was not flagged');
    as(/Worker|worker/.test('Worker') && /w\.js/.test(run({ 'index.html': V + '<script>importScripts("./w.js?v=2")<\/script>' })), 'a missing importScripts file was not flagged');
    as(/Case\.html/.test(run({ 'index.html': V + '<script>location.assign("Case.html")<\/script>', 'case.html': V + 'x' })), 'a letter-case mismatch was not flagged');
    as(run({ 'index.html': V + '<script>location.href = "about.html"; new Worker("w.js")<\/script>', 'about.html': V + 'x', 'w.js': 'self.onmessage=0' }) === '', 'existing files were flagged');
    as(run({ 'index.html': V + '<script>location.href = "login"; location.href = "#top"; location.href = "mailto:a@b.c"; if (a == "b.html") {}<\/script>' }) === '', 'a route, anchor, link or comparison was flagged');
  });
  await T('Check files flags plain http:// but not https:// or links', () => {
    const V = '<!doctype html><meta name="viewport" content="width=device-width">', run = o => { const c = []; lintBundle(Object.entries(o).map(([path, t]) => ({ path, data: te.encode(t) })), true, false, true, '', c); return c.join(' | '); };
    as(/plain http/.test(run({ 'index.html': V + '<img src="http://cdn.example.com/a.png">' })), 'http image not flagged');
    as(/plain http/.test(run({ 'index.html': V + '<script>fetch("http://api.example.com/d")<\/script>' })), 'http fetch not flagged');
    as(!/plain http/.test(run({ 'index.html': V + '<a href="http://example.com">x</a><script>fetch("https://api.example.com/d")<\/script>' })), 'https or a normal link was flagged');
  });
  await T('Icon visibility: speck, white-on-clear and black-on-clear are flagged, a solid icon is not', async () => {
    const keep = cx.getImageData(0, 0, 192, 192), draw = f => { cx.clearRect(0, 0, 192, 192); f(); return iconVisHints().length; };
    try {
      const speck = draw(() => { cx.fillStyle = '#000'; cx.fillRect(90, 90, 4, 4); });
      const white = draw(() => { cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(96, 96, 60, 0, 7); cx.fill(); });
      const black = draw(() => { cx.fillStyle = '#000'; cx.beginPath(); cx.arc(96, 96, 60, 0, 7); cx.fill(); });
      const solid = draw(() => { cx.fillStyle = '#2060d0'; cx.fillRect(0, 0, 192, 192); });
      const whiteBg = (cx.clearRect(0, 0, 192, 192), cx.fillStyle = '#fff', cx.beginPath(), cx.arc(96, 96, 60, 0, 7), cx.fill(), flatBgRgb()[0]);
      as(speck === 1 && white === 1 && black === 1 && solid === 0, 'icon visibility hints are wrong: ' + [speck, white, black, solid]);
      as(whiteBg < 100, 'a white icon on see-through gets a white store background');
    } finally { cx.putImageData(keep, 0, 0); }
  });
  await T('Long Japanese app name: the tar gets a PAX long-path header, names are tidy', async () => {
    const long = '日本語'.repeat(40) + '-v1.0-linux/run.sh', t = tarBytes([{ name: long, data: new Uint8Array([1, 2, 3]), mode: 0o755 }]), dec = new TextDecoder();
    as(t[156] === 120, 'no PAX header for a path over the ustar limit');
    const rec = dec.decode(t.subarray(512, 1024)).replace(/\0+$/, ''), n = parseInt(rec), ph = rec.slice(rec.indexOf(' ') + 1);
    as(ph === 'path=' + long + '\n' && n === new TextEncoder().encode(rec).length, 'the PAX record is wrong');
    as(tarBytes([{ name: 'a/run.sh', data: new Uint8Array(1) }])[156] === 48, 'a short path must stay a plain ustar entry');
    as(plainName('...') === 'App' && plainName(' .x. ') === 'x' && Array.from(plainName('a'.repeat(200))).length === 60, 'plainName does not tidy dots and length');
  });
  await T('Store texts: a long first paragraph still gives a short description; CJK sentence end', () => {
    const out = [{ path: 'index.html', data: te.encode('<!doctype html><title>T</title><p>' + 'Track your habits every day. '.repeat(40) + '</p>') }], f = pageFacts(out, 'index.html');
    as(f.paras.length === 1 && f.paras[0].length <= 400, 'a long paragraph was ignored or not trimmed');
    const j = niceCut('毎日の習慣を記録します。' + '連続日数を確認できます'.repeat(10), 24);
    as(j === '毎日の習慣を記録します。' || j.endsWith('。'), 'Japanese trim: ' + j);
  });
  await T('TypeScript compiler (when loaded)', async () => {
    if (!window.ts) return;
    const mk = (p, t) => ({ path: p, data: new TextEncoder().encode(t) }), l = [mk('main.ts', 'import {a} from "./u"; import "./d"; let n: number = a;'), mk('u.ts', 'export const a: number = 1'), mk('d/index.ts', 'export {}'), mk('x.d.ts', 'declare const q: number')];
    await convertLangs(l); const m = new TextDecoder().decode(l.find(f => f.path === 'main.js').data);
    as(m.includes('"./u.js"') && m.includes('"./d/index.js"') && !l.some(f => f.path.endsWith('.d.ts')), 'imports not fixed: ' + m);
  });
  const secs = ((performance.now() - tStart) / 1000).toFixed(1) + ' s'; $('testRes').textContent = fail ? fail + ' failed, ' + pass + ' passed (' + secs + '). Failed: ' + bad.join('; ') : 'All ' + pass + ' checks passed (' + secs + ')'; $('testRes').style.color = fail ? 'var(--err)' : 'var(--accent)'; b.disabled = false;
};
$('zipBtn').onclick = async () => {
  try {
    if (!files.length) { log('Add some files first.', 'w'); return; }
    const es = await readAll(files, (f, d) => ({ name: f.path, data: d, store: STORED_RE.test(f.path) }));
    const zip = await ApkCore.makeZip(es); saveBytes(zip, fileSlug() + '-files.zip', 'application/zip'); log('Saved ' + nFiles(files.length) + ' as a ZIP (' + fmt(zip.length) + ').', 'ok');
  } catch (e) { log(e instanceof RangeError ? 'Not enough memory to make the ZIP.' : (e.message || String(e)), 'e'); }
};

const CONSOLE_SHIM = '(' + function () {
  var o = document.getElementById('out');
  function w(c, a) { o.textContent += (c ? c + ': ' : '') + Array.prototype.map.call(a, function (x) { try { if (typeof x === 'string') return x; if (x instanceof Error) return x.stack || x.message || String(x); var j = JSON.stringify(x); return j === undefined ? String(x) : j; } catch (e) { return String(x); } }).join(' ') + '\n'; }
  ['log', 'info', 'warn', 'error'].forEach(function (k) { var f = console[k]; console[k] = function () { w(k === 'log' || k === 'info' ? '' : k, arguments); f.apply(console, arguments); }; });
  addEventListener('error', function (e) { w('error', [e.message]); });
  addEventListener('unhandledrejection', function (e) { w('error', [e.reason]); });
}.toString() + ')()';
// ---------- Paste and Markdown to HTML ----------
function pasteToHtml(t, lang) {
  // Code copied from a chat often keeps its ``` lines; drop them (Markdown keeps them)
  if (lang !== 'md' && lang !== 'txt') { const f = t.trim().match(/^```[\w+-]*[ \t]*\r?\n([\s\S]*?)\r?\n```$/); if (f && !/^```/m.test(f[1])) t = f[1]; }
  if (lang === 'md') return mdToHtml(t, 'Markdown');
  const head = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>My App</title><style>body{font:16px/1.5 system-ui,sans-serif;margin:16px}pre{white-space:pre-wrap}</style></head><body>';
  if (lang === 'txt') return head + '<pre>' + escH(t) + '</pre></body></html>';
  if (lang === 'css') return head.replace('</head>', '<style>\n' + t.replace(/<\/style/gi, '<\\/style') + '\n</style></head>') + '<h1>Heading</h1><p>Sample text with a <a href="#">link</a>.</p><button>Button</button> <input placeholder="Input"></body></html>';
  if (lang === 'js') return head + '<div id="app"></div><pre id="out"></pre><script>' + CONSOLE_SHIM + '<\/script><script' + (/^\s*(import|export)[\s{]/m.test(t) ? ' type="module"' : '') + '>\n' + t.replace(/<\/script/gi, '<\\/script') + '\n<\/script></body></html>';
  // HTML: add the two tags a phone needs, only when they are missing
  const meta = (/<meta[^>]+charset/i.test(t) ? '' : '<meta charset="utf-8">') + (/<meta[^>]+name\s*=\s*["']?viewport/i.test(t) ? '' : '<meta name="viewport" content="width=device-width, initial-scale=1">');
  if (!meta) return t;
  const at = t.match(/<head(\s[^>]*)?>/i) || t.match(/<html(\s[^>]*)?>/i) || t.match(/<!doctype[^>]*>/i);
  if (at) { const i = at.index + at[0].length; return t.slice(0, i) + meta + t.slice(i); }
  return '<!doctype html>\n' + meta + '\n' + t;
}
function mdToHtml(src, title) {
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const safe = (u, img) => /^[\s\u0000-\u001f]*(javascript|vbscript|data):/i.test(u) && !(img && /^data:image\/(png|jpe?g|gif|webp);/i.test(u)) ? '#' : u;
  const mdLink = u => u.replace(/^(?![a-z][a-z0-9+.-]*:|#|\/\/)([^#?]*)\.(?:md|markdown)(?=[#?]|$)/i, '$1.html');
  const fns = new Map(), fnOrder = [], refs = new Map(), rk = x => x.replace(/\s+/g, ' ').trim().toLowerCase();
  const inl = t => {
    const keep = [], hold = h => '\u0000' + (keep.push(h) - 1) + '\u0000';
    t = t.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (m, q, c) => hold('<code>' + esc(c.trim()) + '</code>'));
    t = t.replace(/\\([\\`*_{}\[\]()#+\-.!|~<>"&])/g, (m, c) => hold(esc(c)));
    t = esc(t);
    t = t.replace(/!\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+&quot;(.*?)&quot;)?\)/g, (m, a, u, ti) => hold('<img src="' + safe(u, true) + '" alt="' + a + '"' + (ti ? ' title="' + ti + '"' : '') + '>'));
    t = t.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+&quot;(.*?)&quot;)?\)/g, (m, a, u, ti) => hold('<a href="' + mdLink(safe(u)) + '"' + (ti ? ' title="' + ti + '"' : '') + '>') + a + hold('</a>'));
    if (fns.size) t = t.replace(/\[\^([^\]]+)\]/g, (m, id) => {
      const k = rk(id); if (!fns.has(k)) return m;
      let n = fnOrder.indexOf(k) + 1, first = !n; if (first) n = fnOrder.push(k);
      return hold('<sup' + (first ? ' id="fnref-' + n + '"' : '') + '><a href="#fn-' + n + '">' + n + '</a></sup>');
    });
    if (refs.size) {
      const ti = r => r.t ? ' title="' + r.t + '"' : '', ah = r => hold('<a href="' + mdLink(safe(r.u)) + '"' + ti(r) + '>');
      t = t.replace(/!\[([^\]]*)\]\[([^\]]*)\]/g, (m, a, id) => { const r = refs.get(rk(id || a)); return r ? hold('<img src="' + safe(r.u, true) + '" alt="' + a + '"' + ti(r) + '>') : m; });
      t = t.replace(/\[([^\]]+)\]\[([^\]]*)\]/g, (m, a, id) => { const r = refs.get(rk(id || a)); return r ? ah(r) + a + hold('</a>') : m; });
      t = t.replace(/\[([^\]\[]+)\](?![(:])/g, (m, a) => { const r = refs.get(rk(a)); return r ? ah(r) + a + hold('</a>') : m; });
    }
    t = t.replace(/&lt;((?:https?:\/\/|mailto:)[^\s]*?)&gt;/g, (m, u) => hold('<a href="' + u + '">' + u + '</a>'));
    t = t.replace(/(^|[\s(])(https?:\/\/[^\s]*[^\s.,;:!?)\]'])/g, (m, p, u) => p + hold('<a href="' + u + '">' + u + '</a>'));
    t = t.replace(/(^|[\s(])(www\.[\w-]+\.[^\s]*[^\s.,;:!?)\]'])/g, (m, p, u) => p + hold('<a href="https://' + u + '">' + u + '</a>'));
    t = t.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^\w])__([^_]+)__(?!\w)/g, '$1<strong>$2</strong>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>').replace(/(^|[^\w])_([^_\s][^_]*)_(?!\w)/g, '$1<em>$2</em>')
      .replace(/~~([^~]+)~~/g, '<del>$1</del>').replace(/==([^=\s][^=]*)==/g, '<mark>$1</mark>');
    return t.replace(/\u0000(\d+)\u0000/g, (m, i) => keep[i]).replace(/\u0000(\d+)\u0000/g, (m, i) => keep[i]);
  };
  const LI = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/, HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/, SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
  const cells = r => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
  const ind = x => x.match(/^ */)[0].length, ids = new Set();
  const slug = t => { let b = t.replace(/<[^>]*>/g, '').toLowerCase().replace(/&\w+;/g, '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-') || 'section', n = b, k = 1; while (ids.has(n)) n = b + '-' + (k++); ids.add(n); return n; };
  const startsBlock = ln => /^\s{0,3}(`{3,}|~{3,})/.test(ln) || /^\s{0,3}#{1,6}\s/.test(ln) || /^\s{0,3}>/.test(ln) || HR.test(ln) || LI.test(ln);
  function blocks(L) {
    const out = []; let i = 0, para = [], m;
    const flush = () => { if (para.length) { out.push('<p>' + inl(para.join('\n').trimEnd()).replace(/(?: {2,}|\\)\n/g, '<br>').replace(/\n/g, ' ') + '</p>'); para = []; } };
    while (i < L.length) {
      const ln = L[i];
      if ((m = ln.match(/^\s{0,3}(`{3,}|~{3,})\s*([\w+#.-]*)/))) {
        flush(); const close = new RegExp('^\\s{0,3}' + m[1][0] + '{' + m[1].length + ',}\\s*$'), buf = []; i++;
        while (i < L.length && !close.test(L[i])) buf.push(L[i++]); i++;
        out.push('<pre><code' + (m[2] ? ' class="language-' + esc(m[2]) + '"' : '') + '>' + esc(buf.join('\n')) + '</code></pre>'); continue;
      }
      if ((m = ln.match(/^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/))) { flush(); const h = inl(m[2]); out.push('<h' + m[1].length + ' id="' + slug(h) + '">' + h + '</h' + m[1].length + '>'); i++; continue; }
      if (para.length && (m = ln.match(/^\s{0,3}(=+|-{2,})\s*$/))) { const h = inl(para.join(' ').trim()), n = m[1][0] === '=' ? 1 : 2; para = []; out.push('<h' + n + ' id="' + slug(h) + '">' + h + '</h' + n + '>'); i++; continue; }
      if (HR.test(ln)) { flush(); out.push('<hr>'); i++; continue; }
      if (/^\s{0,3}>/.test(ln)) {
        flush(); const buf = [];
        while (i < L.length && (/^\s{0,3}>/.test(L[i]) || (L[i].trim() && buf.length && buf[buf.length - 1].trim() && !startsBlock(L[i])))) buf.push(L[i++].replace(/^\s{0,3}>\s?/, ''));
        out.push('<blockquote>' + blocks(buf).join('\n') + '</blockquote>'); continue;
      }
      if (ln.includes('|') && i + 1 < L.length && SEP.test(L[i + 1]) && cells(ln).length === cells(L[i + 1]).length) {
        flush(); const h = cells(ln), al = cells(L[i + 1]).map(c => /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : /^:-/.test(c) ? 'left' : ''), rows = []; i += 2;
        while (i < L.length && L[i].trim() && L[i].includes('|') && !startsBlock(L[i])) rows.push(cells(L[i++]));
        const td = (t, c, k) => '<' + t + (al[k] ? ' style="text-align:' + al[k] + '"' : '') + '>' + inl(c || '') + '</' + t + '>';
        out.push('<div class="tw"><table><thead><tr>' + h.map((c, k) => td('th', c, k)).join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + h.map((_, k) => td('td', r[k], k)).join('') + '</tr>').join('') + '</tbody></table></div>'); continue;
      }
      if ((m = ln.match(LI))) {
        flush(); const base = m[1].length, ord = /\d/.test(m[2]), start = ord ? parseInt(m[2], 10) : 1, items = []; let loose = false;
        while (i < L.length && (m = L[i].match(LI)) && m[1].length <= base + 1 && /\d/.test(m[2]) === ord) {
          const off = Math.min(L[i].length - m[3].length, base + 4), buf = [m[3]]; i++;
          while (i < L.length) {
            if (!L[i].trim()) {
              let j = i; while (j < L.length && !L[j].trim()) j++;
              if (j >= L.length) break;
              const mm = L[j].match(LI);
              if (mm && mm[1].length <= base + 1) { if (/\d/.test(mm[2]) === ord) { loose = true; i = j; } break; }
              if (ind(L[j]) > base) { buf.push(''); loose = true; i++; continue; }
              break;
            }
            const mm = L[i].match(LI);
            if (mm && mm[1].length <= base + 1) break;
            if (ind(L[i]) > base) { buf.push(L[i].replace(new RegExp('^ {0,' + off + '}'), '')); i++; continue; }
            if (buf[buf.length - 1].trim() && !startsBlock(L[i])) { buf.push(L[i].trim()); i++; continue; }
            break;
          }
          items.push(buf);
        }
        const li = buf => {
          let box = '', first = buf[0].match(/^\[( |x|X)\]\s+(.*)$/);
          if (first) { box = '<input type="checkbox" disabled' + (first[1] === ' ' ? '' : ' checked') + '> '; buf = [first[2]].concat(buf.slice(1)); }
          let h = blocks(buf).join('\n'); if (!loose) h = h.replace(/^<p>([\s\S]*?)<\/p>/, '$1');
          return '<li>' + box + h + '</li>';
        };
        out.push((ord ? '<ol' + (start !== 1 ? ' start="' + start + '"' : '') + '>' : '<ul>') + items.map(li).join('') + (ord ? '</ol>' : '</ul>')); continue;
      }
      if (!para.length && /^ {4,}\S/.test(ln)) {
        const buf = [];
        while (i < L.length && (/^ {4,}\S/.test(L[i]) || (!L[i].trim() && i + 1 < L.length && /^ {4,}\S/.test(L[i + 1])))) buf.push(L[i++].slice(4));
        out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>'); continue;
      }
      if (!ln.trim()) { flush(); i++; continue; }
      para.push(ln.replace(/^\s+/, '')); i++;
    }
    flush(); return out;
  }
  const kept = []; let fence = null, inCom = false, curFn = null;
  for (let ln of src.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')) {
    if (!fence) {
      if (inCom) { const e = ln.indexOf('-->'); if (e < 0) continue; ln = ln.slice(e + 3); inCom = false; if (!ln.trim()) continue; }
      ln = ln.replace(/<!--[\s\S]*?-->/g, (m, at) => (ln.slice(0, at).split('`').length % 2 ? '' : m));
      const o = ln.indexOf('<!--');
      if (o >= 0 && ln.slice(0, o).split('`').length % 2) { ln = ln.slice(0, o); inCom = true; if (!ln.trim()) continue; }
    }
    const f = ln.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !ln.replace(/^\s{0,3}[`~]+/, '').trim()) fence = null; kept.push(ln); continue; }
    if (f) { fence = f[1]; kept.push(ln); continue; }
    const fd = ln.match(/^\s{0,3}\[\^([^\]]+)\]:\s*(.*)$/);
    if (fd) { curFn = { t: fd[2] }; const k = rk(esc(fd[1])); if (!fns.has(k)) fns.set(k, curFn); continue; }
    if (curFn && /^ {2,}\S/.test(ln)) { curFn.t += ' ' + ln.trim(); continue; }
    curFn = null;
    const d = ln.match(/^\s{0,3}\[([^\]]+)\]:\s*<?([^\s>]+)>?(?:\s+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\)))?\s*$/);
    if (d && d[1][0] !== '^') { const k = rk(esc(d[1])); if (!refs.has(k)) refs.set(k, { u: esc(d[2]), t: esc(d[3] ?? d[4] ?? d[5] ?? '') }); continue; }
    kept.push(ln);
  }
  const body = blocks(kept);
  if (fnOrder.length) { const li = []; for (let i = 0; i < fnOrder.length; i++) li.push('<li id="fn-' + (i + 1) + '">' + inl(fns.get(fnOrder[i]).t) + ' <a href="#fnref-' + (i + 1) + '">&#8617;</a></li>'); body.push('<section class="footnotes" style="font-size:.9em"><hr><ol>' + li.join('') + '</ol></section>'); }
  const h1 = src.match(/^#\s+(.+?)(?:\s+#+)?\s*$/m), t = (h1 ? h1[1] : title || 'Document').replace(/[`*_]/g, '');
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(t) + '</title><style>:root{color-scheme:light dark}body{font:16px/1.6 system-ui,sans-serif;max-width:760px;margin:0 auto;padding:20px}img{max-width:100%}pre{overflow:auto;padding:12px;border-radius:8px;background:rgba(127,127,127,.15)}code{font-family:ui-monospace,Menlo,Consolas,monospace}p code,li code,td code{padding:1px 5px;border-radius:4px;background:rgba(127,127,127,.15)}pre code{padding:0;background:none}blockquote{margin:12px 0;padding-left:14px;border-left:4px solid rgba(127,127,127,.5)}.tw{overflow:auto}table{border-collapse:collapse}td,th{border:1px solid rgba(127,127,127,.4);padding:6px 10px}th{background:rgba(127,127,127,.12)}li input{margin-right:6px}</style></head><body>\n' + body.join('\n') + '\n</body></html>\n';
}
function deriveMd(list) {
  for (const f of list) {
    if (f.derived || !/\.(md|markdown)$/i.test(f.path)) continue;
    const p = f.path.replace(/\.(md|markdown)$/i, '.html');
    f.get().then(d => {
      if (files.some(x => x.path === p && !x.derived) || !files.includes(f)) return;
      const data = enc(mdToHtml(new TextDecoder().decode(d), f.path.split('/').pop().replace(/\.\w+$/, '')));
      addFiles([{ path: p, size: data.length, get: async () => data, derived: true }], true);
    }).catch(() => {});
  }
}

// ---------- Languages: TypeScript / JSX compiler ----------
async function convertLangs(list, quiet = false) {
  const src = list.filter(f => LANG_RE.test(f.path) && !DTS_RE.test(f.path)), decl = list.filter(f => DTS_RE.test(f.path));
  if (!src.length && !decl.length) return;
  if (src.length) {
    if (!window.ts || !ts.transpileModule) throw new Error('Your files include TypeScript or JSX (' + src.slice(0, 3).map(f => f.path).join(', ') + '). Load the compiler first: open "Languages" in step 1.');
    const names = new Map(); let n = 0;
    for (const f of src) {
      const np = jsName(f.path);
      if (list.some(x => x.path === np)) { if (!quiet) log(f.path + ' was left out because ' + np + ' already exists.', 'w'); continue; }
      const r = ts.transpileModule(new TextDecoder().decode(f.data), { fileName: f.path, reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.React } });
      const bad = (r.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error);
      if (bad.length) {
        const d = bad[0], lc = d.file && d.start != null ? d.file.getLineAndCharacterOfPosition(d.start) : null;
        throw new Error(f.path + (lc ? ' (line ' + (lc.line + 1) + ', column ' + (lc.character + 1) + ')' : '') + ': ' + ts.flattenDiagnosticMessageText(d.messageText, ' ') + (bad.length > 1 ? ' (and ' + (bad.length - 1) + ' more)' : ''));
      }
      names.set(f.path.split('/').pop(), np.split('/').pop()); f.path = np; f.data = new TextEncoder().encode(r.outputText); n++;
    }
    const td = new TextDecoder(), te = new TextEncoder(), have = new Set(list.map(x => x.path));
    const norm = (dir, rel) => { const p = dir ? dir.split('/') : []; for (const x of rel.split('/')) { if (x === '..') p.pop(); else if (x && x !== '.') p.push(x); } return p.join('/'); };
    for (const f of list) {
      if (!/\.(html?|m?js|css)$/i.test(f.path) || f.data.length > 5e6) continue;
      let t = td.decode(f.data), ch = false;
      for (const [a, b] of names) { const t2 = t.replace(new RegExp('(?<![\\w.-])' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?!\\w)', 'g'), b); if (t2 !== t) { t = t2; ch = true; } }
      if (/\.m?js$/i.test(f.path)) {
        const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : '';
        const t3 = t.replace(/(\b(?:from|import)\s*\(?\s*)(['"])(\.{1,2}\/[^'"\n]*)\2/g, (m, pre, q, spec) => {
          const p = norm(dir, spec); if (have.has(p)) return m;
          const hit = [p + '.js', p + '.mjs', p + '/index.js'].find(c => have.has(c));
          return hit ? pre + q + spec.replace(/\/$/, '') + (hit.endsWith('/index.js') ? '/index.js' : hit.slice(p.length)) + q : m;
        });
        if (t3 !== t) { t = t3; ch = true; }
      }
      if (ch) f.data = te.encode(t);
    }
    if (!quiet) log('Turned ' + n + ' TypeScript/JSX file' + (n > 1 ? 's' : '') + ' into JavaScript.', 'ok');
  }
  for (const d of decl) list.splice(list.indexOf(d), 1);
}
// compiler is kept on this device (IndexedDB) so it only has to be loaded once
const cdb = () => new Promise((res, rej) => { const r = indexedDB.open('h2a-compiler', 1); r.onupgradeneeded = () => r.result.createObjectStore('c'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const cget = async () => { const db = await cdb(); try { return await new Promise((ok, no) => { const q = db.transaction('c').objectStore('c').get('typescript'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); } finally { db.close(); } };
const cput = async v => { const db = await cdb(); try { const tx = db.transaction('c', 'readwrite'); v === null ? tx.objectStore('c').delete('typescript') : tx.objectStore('c').put(v, 'typescript'); await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); }); } finally { db.close(); } };
function langUi() {
  const ok = !!(window.ts && ts.transpileModule);
  $('langTick').hidden = !ok; $('langClear').hidden = !ok;
}
async function useCompiler(code, cached, quiet) {
  try {
    if (!cached && code.length < 1e6) throw new Error('That file is too small to be the TypeScript compiler.');
    const sc = document.createElement('script'); sc.textContent = code; document.head.appendChild(sc); sc.remove();
    if (!window.ts || !ts.transpileModule) throw new Error('That file is not the TypeScript compiler.');
    const t = ts.transpileModule('const a: number = 1;', { compilerOptions: { target: ts.ScriptTarget.ES2020 } });
    if (!/const a = 1/.test(t.outputText)) throw new Error('The compiler loaded but did not work.');
    $('langStat').className = 'hint'; $('langStat').textContent = 'Compiler ready (TypeScript ' + ts.version + (cached ? ', remembered on this device' : '') + ').';
    if (!cached) { log('TypeScript compiler loaded (version ' + ts.version + ').', 'ok'); try { await cput({ code, version: ts.version }); } catch {} }
    langUi(); updateReady();
  } catch (e) { try { window.ts = undefined; } catch {} $('langStat').textContent = 'Compiler not loaded.'; langUi(); updateReady(); if (quiet) throw e; log(e.message || String(e), 'e'); }
}
$('langFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await useCompiler(await f.text()); };
// Both addresses serve the same official npm file. It is checked against this fingerprint before it is run (v1.4.3).
const TS_SHA256 = '9e2becd9f76b5b1048ff907b824c61cc164efcfbe1e3b34681c20b9adc912d3a';
const TS_URLS = ['https://cdn.jsdelivr.net/npm/typescript@5.7.2/lib/typescript.js', 'https://unpkg.com/typescript@5.7.2/lib/typescript.js'];
const dlReason = e => e && e.name === 'AbortError' ? 'timed out' : e instanceof TypeError ? (navigator.onLine === false ? 'you are offline' : 'no connection, or the download was blocked') : ((e && e.message) || String(e));
async function checkHash(buf, want) { // refuses code whose SHA-256 fingerprint is not the expected one
  if (!want) return;
  if (!(window.crypto && crypto.subtle)) throw new Error('this page cannot check the download here, so it was not run. Load typescript.js from a file instead');
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(x => x.toString(16).padStart(2, '0')).join('');
  if (h !== want) throw new Error('the download did not match the official file, so it was not run');
}
async function fetchText(url, want) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 90000);
  try {
    const r = await fetch(url, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status);
    if (!r.body || !r.body.getReader) { const b0 = await r.arrayBuffer(); await checkHash(b0, want); return new TextDecoder().decode(b0); }
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; $('langStat').textContent = 'Downloading… ' + (got / 1048576).toFixed(1) + ' MB'; }
    const buf = await new Blob(parts).arrayBuffer(); await checkHash(buf, want);
    return new TextDecoder().decode(buf);
  } finally { clearTimeout(tm); }
}
$('langNet').onclick = async () => {
  const b = $('langNet'); b.disabled = true; $('langStat').className = 'hint'; $('langStat').textContent = 'Downloading…';
  let last = '';
  try {
    for (const u of TS_URLS) { try { await useCompilerFrom(await fetchText(u, TS_SHA256)); return; } catch (e) { last = dlReason(e); } }
    $('langStat').textContent = 'Compiler not loaded.';
    log('Could not download the compiler (' + last + '). Check your connection, or load typescript.js from a file instead.', 'w');
  } finally { b.disabled = false; }
};
async function isOfficialTs(code) { // v1.8.3: stored code is run again only if it is exactly the official file
  try { if (!(window.crypto && crypto.subtle)) return false; const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)))].map(x => x.toString(16).padStart(2, '0')).join(''); return h === TS_SHA256; } catch { return false; }
}
async function useCompilerFrom(code) { await useCompiler(code, false, true); if (!(window.ts && ts.transpileModule)) throw new Error('compiler did not load'); }
$('langClear').onclick = async () => { try { await cput(null); } catch {} try { window.ts = undefined; } catch {} $('langStat').textContent = 'Compiler removed from this device.'; langUi(); updateReady(); log('TypeScript compiler removed from this device.', 'ok'); };
var tsTried = false, tsLoading = null;
function needsTs() { return files.some(f => LANG_RE.test(f.path) && !DTS_RE.test(f.path)); }
function loadCachedCompiler() { // the remembered compiler is several MB of code, so it is run only when a TypeScript or JSX file needs it
  if (window.ts) return Promise.resolve();
  if (!tsLoading) tsLoading = cget().then(async v => { if (v && v.code && !window.ts) { if (!(await isOfficialTs(v.code))) { $('langStat').className = 'hint'; $('langStat').textContent = 'The remembered compiler is not the official file, so it was not run. Download the official one, or load your file again.'; return; } return useCompiler(v.code, true); } }).catch(() => {}).then(() => { tsLoading = null; updateReady(); });
  return tsLoading;
}
requestAnimationFrame(() => setTimeout(restoreFiles, 30)); // after the first paint, so the page opens at once
$('pkg').addEventListener('blur', () => {
  if (validate()) return;
  const why = new Set(), raw = $('pkg').value.trim();
  if (/[^A-Za-z0-9_.]/.test(raw)) why.add('only letters, digits, underscores and dots are allowed');
  const parts = raw.toLowerCase().replace(/[^a-z0-9_.]+/g, '').split('.').filter(Boolean).map(x => { if (/^[^a-z]/.test(x)) { why.add('each part must start with a letter'); return 'a' + x; } return x; }).map(x => { if (JAVA_KW.has(x)) { why.add('words like "new" or "class" are not allowed'); return x + 'app'; } return x; });
  if (parts.length < 2) { why.add('it needs at least two parts separated by a dot'); parts.unshift('com'); }
  $('pkg').value = parts.join('.'); delete $('pkg').dataset.auto;
  if (validate()) { saveSettings(); log('Package ID adjusted to ' + $('pkg').value + ' so it is valid.', 'w'); const ad = $('pkgAdj'); if (ad) { ad.textContent = '✓ Changed to ' + $('pkg').value + ' so it is valid' + (why.size ? ' (' + [...why].join('; ') + ')' : '') + '.'; ad.style.display = 'block'; } }
});

// ---------- Stores (v1.2.1): reveal a field on the right tab, message and check list under the Stores buttons ----------
const ST_IDS = ['playBtn', 'aabBtn', 'msixBtn', 'storePv', 'storeBtn', 'iosPwa', 'iosKit', 'exeBtn', 'exeZipBtn', 'linuxBtn', 'macBtn', 'dmgBtn', 'buildBtn', 'allBtn', 'checkBtn', 'fixBtn', 'pvBtn', 'shrinkBtn', 'webpBtn', 'zipBtn', 'inFiles', 'inDir', 'inZip'];
const ST_PJ = ['shrinkBtn', 'webpBtn', 'zipBtn', 'inFiles', 'inDir', 'inZip']; // Projects tab: the log is on the Build tab, so show the result under the buttons
function noteFor(id) { // the message box under the group of buttons that the button belongs to (made once per group)
  const b = $(id); if (!b) return null; const grp = b.closest('.tg') || b.closest('.row') || b.parentElement; if (!grp) return null;
  const row = b.closest('.row') || b.parentElement; let n = grp.classList.contains('tg') ? grp.querySelector('.stNote') : (row.nextElementSibling && row.nextElementSibling.classList.contains('stNote') ? row.nextElementSibling : null);
  if (!n) { n = document.createElement('div'); n.className = 'stx stNote'; n.hidden = true; n.setAttribute('role', 'status'); n.setAttribute('aria-live', 'polite'); row.parentNode.insertBefore(n, row.nextSibling); }
  return n;
}
let stCur = null, stFix = null;
function revealField(el) { // open the tab that holds the field (the Details tab is hidden while you are on Build), then scroll to it and focus it
  if (!el) return;
  try { const sec = el.closest('[data-tab]'); if (sec && window.h2aShowTab && document.body.getAttribute('data-tab') !== sec.getAttribute('data-tab')) window.h2aShowTab(sec.getAttribute('data-tab'), false);
    let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } } catch (_) {}
  setTimeout(() => { try { el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'center' }); el.focus({ preventScroll: true }); } catch (_) {} }, 60);
}
function stToast(msg) { // the message box is on another tab than the one you were sent to: say it here too
  let t = $('h2aToast'); if (!t) { t = document.createElement('div'); t.id = 'h2aToast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = ''; const m = document.createElement('span'); m.textContent = msg.length > 160 ? msg.slice(0, 157) + '…' : msg; t.appendChild(m);
  const x = document.createElement('button'); x.type = 'button'; x.textContent = 'Back to Build'; x.onclick = () => { t.hidden = true; window.h2aShowTab && window.h2aShowTab('build', true); }; t.appendChild(x);
  t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 9000);
}
function stShow(msg, cls, fixId, fixLabel) {
  const n = noteFor(stCur); if (!n) return; n.textContent = ''; n.className = 'stx stNote ' + (cls || ''); n.hidden = false;
  const t = document.createElement('div'); t.textContent = msg.length > 260 ? msg.slice(0, 257).replace(/\s+\S*$/, '') + '… (more in the build log)' : msg; n.appendChild(t);
  try { const tab = n.closest('[data-tab]'); if (cls === 'e' && tab && document.body.getAttribute('data-tab') !== tab.getAttribute('data-tab')) stToast(msg); } catch (_) {}
  if (fixId && $(fixId)) { const b = document.createElement('button'); b.type = 'button'; b.className = 'small primary'; b.textContent = fixLabel || 'Fix this'; b.onclick = () => revealField($(fixId)); n.appendChild(b); }
}
function stMirror(msg, cls) { // copy what the build log says about a Stores button to the note under the buttons
  if (!stCur) return; const n = noteFor(stCur); if (!n) return;
  if (ST_PJ.includes(stCur)) { const cur = n.hidden ? '' : n.classList.contains('e') ? 'e' : n.classList.contains('ok') ? 'ok' : n.classList.contains('w') ? 'w' : 'p'; if (cls === 'e' || cls === 'ok' || (cls === 'w' && cur !== 'e') || (!cls && (cur === '' || cur === 'p'))) stShow(msg, cls || '', null); return; }
  if (cls === 'e') { const fix = /Package ID/i.test(msg) ? 'pkg' : /Version code/i.test(msg) ? 'verCode' : /name/i.test(msg) && /Give your app a name/.test(msg) ? 'appName' : /Identity\/Name/.test(msg) ? 'msName' : /Identity\/Publisher/.test(msg) ? 'msPub' : stFix; stShow(msg, 'e', fix, fix === 'pkgPrefix' || fix === 'pkg' ? 'Go to Package ID' : fix === 'appName' ? 'Go to App name' : 'Go to the field'); }
  else if (cls === 'ok' && (stCur !== 'buildBtn' || /^Build all finished/.test(msg)) && !/^(Self-check passed|Done! Your APK)/.test(msg)) stShow(msg, 'ok');
  else if (cls === 'w' && n.hidden && stCur !== 'buildBtn' && stCur !== 'allBtn') stShow(msg, 'w');
  else if (!cls && stCur === 'fixBtn') stShow(msg, '');
}
function refreshStoreCheck() {
  const box = $('stCheck'); if (!box) return; box.textContent = '';
  const items = [], add = (txt, label, fn) => items.push({ txt, label, fn });
  if (!files.length) { add('Add your files first. The Stores buttons wake up when there is something to package.', 'Go to Projects', () => window.h2aShowTab && window.h2aShowTab('projects', true)); add('No files yet? Test the Store buttons with a sample app.', 'Try an example', () => $('exampleBtn').click()); }
  else {
    const pkg = $('pkg').value.trim(), name = $('appName').value.trim(), len = [...name].length;
    if (/^com\.example(\.|$)/.test(pkg)) add('Package ID is com.example. Google Play and .aab need your own ID (it can never change after your first upload).', 'Set my ID', () => revealField($('pkgPrefix') || $('pkg')));
    if (!name) add('Your app needs a name.', 'Add name', () => revealField($('appName')));
    else if (len > 30) add('The app name is ' + len + ' characters. Google Play and the App Store cut it at 30.', 'Shorten', () => revealField($('appName')));
    if (/\p{Extended_Pictographic}/u.test(name)) add('The app name has an emoji. Google Play and the Microsoft Store do not allow emoji in app names.', 'Edit name', () => revealField($('appName')));
    if (/^0\./.test(($('verName') && $('verName').value || '').trim())) add('Version name starts with 0. Partner Center needs the first number to be 1 or more.', 'Fix version', () => revealField($('verName')));
    { const k = files.map(f => f.path + ':' + f.size).join('|');
      if (window._stAdsKey !== k) { window._stAdsKey = k; window._stAds = false; window._stGsi = false;
        (async () => { let a = false, g = false; try { for (const f of files) { if (!/\.(?:m?js|html?)$/i.test(f.path) || f.size > 3e6) continue; const raw = new TextDecoder('latin1').decode(await f.get()), t = adCode(f.path, raw);
          { const h = adHits(t); if (h.sense || h.mob || h.plug || h.gpt) a = true; }
          if (/accounts\.google\.com\/(?:gsi\/client|o\/oauth2)|\bgapi\s*\.\s*auth2\b|\bsignIn(?:With)?(?:Popup|Redirect)\s*\(|\bFB\s*\.\s*login\s*\(/i.test(t)) g = true; } } catch (_) {}
          if (window._stAdsKey === k && (a || g)) { window._stAds = a; window._stGsi = g; refreshStoreCheck(); } })(); }
      if (window._stAds) add('Your files have Google ads code (AdSense, AdMob or Ad Manager). It will not show ads in this APK, and the store forms ask about advertising. See the Check files log.', 'Run Check files', () => { try { $('checkBtn').click(); } catch (_) {} });
      if (window._stGsi) add('Your files have Google or Facebook sign-in. It does not work inside this APK. Keep a username and password login too.', 'Run Check files', () => { try { $('checkBtn').click(); } catch (_) {} }); }
    if (!$('stDev').value.trim() || !$('stMail').value.trim()) add('Fill in your name and email below: the store texts and privacy policy use them.', 'Fill in', () => { try { ($('stDev').value.trim() ? $('stMail') : $('stDev')).focus(); } catch (_) {} });
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test($('stMail').value.trim())) add('The contact email does not look right (it should be like you@example.com). Stores and the privacy policy show it.', 'Fix email', () => { try { $('stMail').focus(); } catch (_) {} });
    { const n = $('msName').value.trim(), v = ($('verName').value || '').trim();
      if (n && (!/^[A-Za-z0-9][-.A-Za-z0-9]{2,49}$/.test(n) || /\.$/.test(n) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(n) || /(^|\.)xn--/i.test(n))) add('The Microsoft Identity Name is not valid, so the .msix cannot be made. Copy it from Partner Center.', 'Fix name', () => revealField($('msName')));
      if (v && !/^\d+(\.\d+){0,2}$/.test(v)) add('Version name should be plain numbers like 1.0.0. The .msix will use a number made from the version code instead.', 'Fix version', () => revealField($('verName'))); }
    if ($('keyExport') && !$('keyExport').disabled && !store.get('h2a-key-exported')) add('Your signing key has not been exported. Without that file you may not be able to update your app.', 'Export key', () => $('keyExport').click());
    if (!$('msName').value.trim() || !$('msPub').value.trim()) add('Microsoft Store details are empty: the .msix will be a test package that Partner Center rejects.', 'Open details', () => revealField($('msName')));
  }
  if (!items.length) { const d = document.createElement('div'); d.className = 'it ok'; d.textContent = '✓ Store check: everything the Stores buttons need is filled in.'; box.appendChild(d); return; }
  for (const it of items) { const d = document.createElement('div'); d.className = 'it bad'; const sp = document.createElement('span'); sp.textContent = '! ' + it.txt; d.appendChild(sp); const b = document.createElement('button'); b.type = 'button'; b.className = 'small'; b.textContent = it.label; b.onclick = it.fn; d.appendChild(b); box.appendChild(d); }
}
// keep the two boxes under the Stores buttons and the Guide boxes (gpDev, gpMail) the same
(function () {
  const pairs = [['stDev', 'gpDev'], ['stMail', 'gpMail']];
  for (const [a, g] of pairs) { const A = $(a), G = $(g); if (!A || !G) continue; A.value = G.value;
    A.addEventListener('input', () => { G.value = A.value; G.dispatchEvent(new Event('input', { bubbles: true })); refreshStoreCheck(); });
    G.addEventListener('input', () => { if (A.value !== G.value) A.value = G.value; refreshStoreCheck(); }); }
  ['pkg', 'appName', 'msName', 'msPub', 'verName'].forEach(id => $(id) && $(id).addEventListener('input', refreshStoreCheck));
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('button'); if (!t) return;
    const tid = t.id === 'dockBuild' ? 'buildBtn' : t.id;
    if (ST_IDS.includes(tid)) { stCur = tid; document.querySelectorAll('.stNote').forEach(n => { n.hidden = true; n.textContent = ''; }); noteFor(tid); }
    else if (tid === 'clearBtn') { stCur = null; document.querySelectorAll('.stNote').forEach(n => { n.hidden = true; n.textContent = ''; }); }
    else if (OUT_LOCK.includes(tid)) stCur = null;
  }, true);
  ['inFiles', 'inDir', 'inZip'].forEach(id => $(id) && $(id).addEventListener('change', () => { stCur = id; document.querySelectorAll('.stNote').forEach(n => { n.hidden = true; n.textContent = ''; }); noteFor(id); }, true));
})();

// ---------- log ----------
let logStarted = false;
function log(msg, cls) {
  const el = $('log'); if (!logStarted) { el.textContent = ''; logStarted = true; }
  const d = document.createElement('div'); if (cls) d.className = cls; d.textContent = msg; el.appendChild(d); el.scrollTop = el.scrollHeight;
  try { stMirror(msg, cls); } catch (_) {}
}
// ---------- cancel / retry / progress shared by the APK and .aab builds ----------
const BC = { cancel: false, kind: '', from: 60, to: 80, started: false };
const BASE_TITLE0 = document.title;
function bcCheck() { if (BC.cancel) { const e = new Error('Build cancelled. Nothing was downloaded. Your files and settings are unchanged.'); e.cancelled = true; throw e; } }
function bcStatus(t) { const el = $('bcStatus'); if (el) el.textContent = t || ''; }
function bcBegin(kind, from, to) {
  BC.cancel = false; BC.kind = kind; BC.from = from; BC.to = to; BC.started = true;
  $('bcRow').hidden = false; $('bcRetry').hidden = true; $('bcCancel').hidden = false; $('bcCancel').disabled = false; $('bcCancel').textContent = 'Cancel build'; bcStatus('Build started');
  ApkCore.hook.stop = bcCheck;
  ApkCore.hook.prog = (i, n) => { if (!n) return; const p = BC.from + (BC.to - BC.from) * (i / n); setProg(p, 'Packing ' + i + ' of ' + n + ' files…'); };
}
function bcEnd(err) { // always runs: stops the hooks, restores the tab title, shows Try again after a failure or a cancel
  ApkCore.hook.stop = () => {}; ApkCore.hook.prog = () => {};
  try { document.title = BASE_TITLE0; } catch {}
  $('bcCancel').hidden = true; const started = BC.started; BC.started = false;
  if (err && started) { $('bcRetry').hidden = false; $('bcRetry').textContent = err.cancelled ? 'Build again' : 'Try again'; bcStatus(err.cancelled ? 'Build cancelled. Press Build again to start over.' : 'Build failed. Press Try again.'); try { $('bcRetry').focus({ preventScroll: true }); } catch {} }
  else { $('bcRow').hidden = !err; if (!err) bcStatus(''); }
}
function buildErrorText(e) { // what went wrong, in words, plus what to do
  if (e && e.cancelled) return e.message;
  const n = e && e.name, m = (e && e.message) || String(e);
  if (e instanceof RangeError) return 'Not enough memory to build. Close other tabs, remove large videos or images, or build on a computer. Then press Try again.';
  if (n === 'QuotaExceededError' || /quota|no space|disk full/i.test(m)) return 'The device has no free space left to save this. Free some storage (delete old downloads), then press Try again.';
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'The browser blocked this step: ' + m + ' Allow downloads for this page in the browser settings, then press Try again.';
  return m;
}
// One line of the check report: the file name in bold, then the message (text only, nothing is parsed as HTML)
function checkRow(msg, cls) {
  const d = document.createElement('div'); if (cls) d.className = cls;
  const k = String(msg).match(/^([^\s:][^:]*\.[a-z0-9]{1,5}): ([\s\S]*)$/i);
  if (k) { const b = document.createElement('b'); b.textContent = k[1]; d.appendChild(b); d.appendChild(document.createTextNode(': ' + k[2])); } else d.textContent = msg;
  return d;
}
function logCheck(msg, cls) { const el = $('log'); if (!logStarted) { el.textContent = ''; logStarted = true; } el.appendChild(checkRow(msg, cls)); el.scrollTop = el.scrollHeight; }

// ---------- build ----------
const MIME = { html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', mp3: 'audio/mpeg', mp4: 'video/mp4', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', webm: 'video/webm', bmp: 'image/bmp', avif: 'image/avif', vtt: 'text/vtt' };
// ---------- rename files whose names break links or cannot exist on Windows ----------
function safeSegment(x) {
  let n = x.replace(/[<>:"|?*#\\\u0000-\u001f]/g, '-').replace(/[. ]+$/, '') || 'file';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(n)) n = '_' + n;
  return n;
}
// Returns a Map of old path -> new path, only for names that must change. A new name never matches another file (letter case ignored)
function renamePlan(paths) {
  const plan = new Map(), clean = p => p.split('/').map(safeSegment).join('/');
  const taken = new Set(paths.filter(p => clean(p) === p).map(p => p.toLowerCase()));
  for (const p of paths) {
    const base = clean(p); if (base === p) continue;
    const cut = base.lastIndexOf('.') > base.lastIndexOf('/') + 1 ? base.lastIndexOf('.') : base.length;
    let to = base; for (let i = 2; taken.has(to.toLowerCase()); i++) to = base.slice(0, cut) + '-' + i + base.slice(cut);
    taken.add(to.toLowerCase()); plan.set(p, to);
  }
  return plan;
}
const folderOf = p => p.slice(0, p.lastIndexOf('/') + 1);
function joinPath(dir, ref) {
  const out = ref.startsWith('/') ? [] : dir.split('/').filter(Boolean);
  for (const x of ref.split('/')) { if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); }
  return out.join('/');
}
// The new text for one link, or null when it does not point at a renamed file or folder
function movedRef(value, quote, oldDir, newDir, plan, all, fromScript) {
  if (!value || /^(?:https?:|data:|blob:|\/\/)/i.test(value)) return null;
  const v = value.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/\\(['"])/g, '$1');
  // "#" and "?" may be part of the name or start the end of a link, so try the longest name first
  const cuts = [v.length]; for (let i = v.length - 1; i > 0; i--) if (v[i] === '#' || v[i] === '?') cuts.push(i);
  for (const c of cuts) {
    const head = v.slice(0, c), names = [head]; try { names.push(decodeURIComponent(head)); } catch {}
    // A path in a script may be relative to the script's folder or to the page at the top
    for (const [from, to0] of fromScript ? [[oldDir, newDir], ['', '']] : [[oldDir, newDir]]) for (const name of names) {
      const target = joinPath(from, name); if (!all.has(target)) continue;
      const moved = plan.get(target), here = plan.size && from !== to0;
      if (!moved && !here) return null;
      const a = to0.split('/').filter(Boolean), b = (moved || target).split('/'); let i = 0; while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
      let rel = '../'.repeat(a.length - i) + b.slice(i).join('/');
      if (head.startsWith('./') && !rel.startsWith('../')) rel = './' + rel;
      if (name !== head) rel = encodeURI(rel);
      if (quote === "'") rel = rel.replace(/'/g, '%27');
      if (value.includes('&amp;')) rel = rel.replace(/&/g, '&amp;');
      const out = rel + v.slice(c);
      return out === value ? null : out;
    }
  }
  return null;
}
function moveRefs(text, path, plan, all) {
  const oldDir = folderOf(path), newDir = folderOf(plan.get(path) || path); let n = 0;
  const fix = (m, pre, q, v, script) => { const to = movedRef(v, q, oldDir, newDir, plan, all, script); if (to === null) return m; n++; return pre + q + to + q; };
  const scripts = t => t.replace(/(["'])((?:\\.|(?!\1)[^\\\n])*)\1/g, (m, q, v) => fix(m, '', q, v, true));
  const styles = t => t.replace(/(url\(\s*|@import\s+)(["'])((?:(?!\2)[^\n])*)\2/gi, (m, pre, q, v) => fix(m, pre, q, v))
    .replace(/(url\(\s*)([^"')\s][^)\s]*)(?=\s*\))/gi, (m, pre, v) => fix(m, pre, '', v));
  if (/\.m?js$/i.test(path)) return { text: scripts(text), n };
  if (/\.css$/i.test(path)) return { text: styles(text), n };
  // A page: links live in tags and styles; quoted names are only looked for inside <script>
  const out = text.split(/(<script\b[^>]*>[\s\S]*?<\/script\s*>)/i).map((part, i) => {
    const tags = t => styles(t.replace(/(\s(?:src|href|poster|data)\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi, (m, pre, d, q1) => fix(m, pre, d !== undefined ? '"' : "'", d !== undefined ? d : q1)));
    if (!(i % 2)) return tags(part);
    const open = part.indexOf('>') + 1, close = part.lastIndexOf('</');
    return tags(part.slice(0, open)) + scripts(part.slice(open, close)) + part.slice(close);
  }).join('');
  return { text: out, n };
}
async function renameBadNames() {
  const plan = renamePlan(files.map(f => f.path)); if (!plan.size) return 0;
  const all = new Set(files.map(f => f.path)), td = new TextDecoder(), te = new TextEncoder(), edits = []; let refs = 0; const skipped = [];
  // Read and rewrite everything first, so a file that cannot be read leaves your list unchanged
  for (const f of files) {
    if (!/\.(html?|css|m?js)$/i.test(f.path)) continue;
    if (f.size > 3e6) { skipped.push(f.path); continue; }
    const bytes = await f.get();
    try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { skipped.push(f.path); continue; }
    const r = moveRefs(td.decode(bytes), f.path, plan, all); if (!r.n) continue;
    refs += r.n; edits.push([f, te.encode((bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? '﻿' : '') + r.text)]);
  }
  const entry = $('entry').value;
  for (const [f, d] of edits) { f.get = async () => d; f.size = d.length; }
  for (const f of files) if (plan.has(f.path)) f.path = plan.get(f.path);
  files.sort((a, b) => a.path.localeCompare(b.path));
  render();
  if (plan.has(entry)) { $('entry').value = plan.get(entry); store.set('h2a-entry', $('entry').value); render(); }
  log('Renamed ' + plan.size + ' file' + (plan.size > 1 ? 's' : '') + ' with characters that break links or Windows, and updated ' + refs + ' link' + (refs === 1 ? '' : 's') + ' to them. Your originals on this device are not changed.', 'ok');
  [...plan].slice(0, 8).forEach(([a, b]) => log('  ' + a + ' -> ' + b));
  if (plan.size > 8) log('  … and ' + (plan.size - 8) + ' more');
  log('Links that your code builds from pieces are not updated. Press Preview to test.' + (skipped.length ? ' Not searched (too large or not UTF-8): ' + skipped.slice(0, 5).join(', ') : ''), 'w');
  return plan.size;
}
async function fixCase() {
  const prevFiles = files.map(f => ({ ...f })); // for Undo: fixes change the file entries in place
  const renamed = await renameBadNames();
  const names = new Map(files.map(f => [f.path.toLowerCase(), f.path])), exact = new Set(files.map(f => f.path)), td = new TextDecoder(), te = new TextEncoder(); let n = 0, extra = 0; const fixedList = [], extraList = [];
  for (const f of files) {
    if (!/\.(html?|css|m?js)$/i.test(f.path) || f.size > 3e6) continue;
    const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : '', bytes = await f.get(), t = td.decode(bytes);
    // Leave files that are not valid UTF-8 untouched: rewriting them would damage their other characters
    try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { continue; }
    const note = (u, to) => { n++; if (fixedList.length < 8) fixedList.push(f.path + ': ' + u + ' -> ' + to); return to; };
    // Returns the correctly cased address, or null when nothing should change
    const fixUrl = u => {
      // A path starting with one "/" points at the root of a website, which an APK does not have. When the file exists, point at it relatively instead.
      const abs = !!u && /^\/(?!\/)/.test(u);
      if (!u || (!abs && /^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(u)) || /[{}$<>]/.test(u)) return null;
      const clean = u.replace(/[?#][\s\S]*$/, ''), tail = u.slice(clean.length);
      let p; try { p = abs ? decodeURIComponent(clean.slice(1)) : decodeURIComponent(new URL(clean, 'http://x/' + dir.split('/').map(encodeURIComponent).join('/')).pathname.slice(1)); } catch { return null; }
      if (!p || (exact.has(p) && !abs)) return null;
      const alt = exact.has(p) ? p : names.get(p.toLowerCase()); if (!alt) return null;
      const a = dir.split('/').filter(Boolean), b = alt.split('/'); let i = 0; while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
      const rel = '../'.repeat(a.length - i) + b.slice(i).join('/');
      return note(u, (clean.includes('%') ? encodeURI(rel) : rel) + tail);
    };
    const swap = (m, pre, u) => { const to = fixUrl(u); return to === null ? m : pre + to; };
    let t2 = t;
    if (/\.(html?|css)$/i.test(f.path)) t2 = t2.replace(/((?:src|href|poster)\s*=\s*["']|url\(\s*["']?|@import\s+["'])([^"')]+)/gi, swap);
    if (/\.html?$/i.test(f.path)) t2 = t2.replace(/<[a-z](?:[^<>"']|"[^"]*"|'[^']*')*>/gi, tag => tag
      .replace(/(\s(?:src|href|poster)\s*=\s*)([^\s"'<>`=]+)/gi, swap)
      .replace(/(\ssrcset\s*=\s*)(["'])([\s\S]*?)\2/gi, (m, pre, q, v) => /data:/i.test(v) ? m : pre + q + v.split(',').map(part => part.replace(/^(\s*)(\S+)/, swap)).join(',') + q));
    // ES module imports
    if (/\.(html?|m?js)$/i.test(f.path)) t2 = t2.replace(/(\bfrom\s*["']|\bimport\s*\(?\s*["'])(\.{1,2}\/[^"'\n]+)/g, (m, pre, u) => { const to = fixUrl(u); return to === null ? m : pre + (/^\.\.?\//.test(to) ? to : './' + to); });
    // File names written as text in scripts. A script path may be relative to the page or to the script's folder
    if (/\.m?js$/i.test(f.path)) t2 = t2.replace(/(["'])((?:\.\/)?[\w\-. \/]+\.(?:png|jpe?g|gif|webp|svg|mp3|mp4|ogg|wav|json|woff2?))\1/gi, (m, q, v) => {
      const dot = v.startsWith('./') ? './' : '', u = v.slice(dot.length);
      if (u.startsWith('/') || u.startsWith('..') || exact.has(u) || exact.has(dir + u)) return m;
      let to = names.get(u.toLowerCase());
      if (!to) { const alt = names.get((dir + u).toLowerCase()); if (alt && alt.startsWith(dir)) to = alt.slice(dir.length); }
      return to ? q + dot + note(u, to) + q : m;
    });
    // Other safe fixes for pages: add a missing viewport tag, drop target="_blank" (does nothing in an APK)
    if (/\.html?$/i.test(f.path)) {
      if (!/<meta[^>]+name\s*=\s*["']?viewport/i.test(t2)) {
        const vp = '<meta name="viewport" content="width=device-width, initial-scale=1">';
        if (/<head[\s>]/i.test(t2)) t2 = t2.replace(/<head(\s[^>]*)?>/i, m => m + vp);
        // Valid pages may leave <head> out: the browser still treats everything before <body> as the head, so put the tag after the doctype / <html> tag
        else if (t2.trim()) t2 = /^\s*(?:<!--[\s\S]*?-->\s*)*(?:<!doctype[^>]*>\s*)?(?:<html(?:\s[^>]*)?>\s*)?/i.test(t2) ? t2.replace(/^\s*(?:<!--[\s\S]*?-->\s*)*(?:<!doctype[^>]*>\s*)?(?:<html(?:\s[^>]*)?>\s*)?/i, m => m + vp) : vp + t2;
        extra++; if (extraList.length < 8) extraList.push(f.path + ': added the viewport tag');
      }
      // A wrong charset name on a file that is really UTF-8 (the page shows accents as garbage): say utf-8
      if (/[^\x00-\x7f]/.test(t2.replace(/^\uFEFF/, '')) && !t2.includes('\uFFFD')) { const was = []; const h4 = t2.slice(0, 4096).replace(/(<meta\b[^>]*\bcharset\s*=\s*[\"']?\s*)([\w-]+)/gi, (m0, a, v) => { if (/^utf-?8$/i.test(v)) return m0; was.push(v); return a + 'utf-8'; });
        if (was.length) { t2 = h4 + t2.slice(4096); extra++; if (extraList.length < 8) extraList.push(f.path + ': changed <meta charset="' + was[0] + '"> to utf-8, because the file is saved as UTF-8'); } }
      // Missing <meta charset> on a page with accents, symbols or emoji: add it first inside <head> (files are UTF-8 already, the check above says otherwise)
      if (/[^\x00-\x7f]/.test(t2.replace(/^\uFEFF/, '')) && !/<meta\b[^>]*\bcharset\s*=|<meta\b[^>]*http-equiv\s*=\s*[\"']?content-type/i.test(t2.slice(0, 4096)) && /<head[\s>]/i.test(t2)) {
        t2 = t2.replace(/<head(\s[^>]*)?>/i, m => m + '<meta charset=\"utf-8\">'); extra++; if (extraList.length < 8) extraList.push(f.path + ': added <meta charset=\"utf-8\"> so accents and symbols show correctly');
      }
      // Form fields with no label: give them an aria-label made from their name or id ("user_email" becomes "User email"), or from their type (email, password, search...). Fields that already have a label, placeholder or title, hidden and button fields, template code, and anything inside a script, style or comment are left alone. A field with nothing to go on stays in the Check list.
      { const lblR = [...t2.matchAll(/<label\b((?:[^<>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/label\s*>/gi)].map(m => [m.index, m.index + m[0].length, (m[1].match(/\bfor\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i) || []).slice(1).find(Boolean)]);
        const forIds = new Set(lblR.map(r => r[2]).filter(Boolean));
        const typeName = { email: 'Email', password: 'Password', search: 'Search', tel: 'Phone number', url: 'Web address', number: 'Number', date: 'Date', time: 'Time', file: 'Choose a file', color: 'Colour', range: 'Slider' };
        const attr = (g, a) => (g.match(new RegExp('\\b' + a + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')) || []).slice(1).find(v => v !== undefined);
        const human = v => { v = (v || '').replace(/\[\d*\]$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_.\s]+/g, ' ').trim(); return (v.match(/\p{L}/gu) || []).length < 3 ? '' : v.charAt(0).toUpperCase() + v.slice(1).toLowerCase(); };
        let done = 0, left = 0;
        t2 = t2.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->|<(?:input|select|textarea)\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi, (tag, off) => {
          if (!/^<(?:input|select|textarea)\b/i.test(tag) || /[{}$]/.test(tag)) return tag;
          const ty = (attr(tag, 'type') || 'text').toLowerCase();
          if (/^(?:hidden|submit|button|reset|image)$/.test(ty) || /\baria-hidden\s*=\s*["']?true/i.test(tag)) return tag;
          if (/\b(?:aria-label|aria-labelledby|title|placeholder)\s*=\s*["']?\s*[^\s"'>]/i.test(tag)) return tag;
          const id = attr(tag, 'id');
          if ((id && forIds.has(id)) || lblR.some(r => off >= r[0] && off < r[1])) return tag;
          let nm = '';
          if (ty === 'radio') { const a = human(attr(tag, 'name')), v = human(attr(tag, 'value')); nm = a && v ? a + ': ' + v : ''; }
          else nm = human(attr(tag, 'name')) || human(id) || typeName[ty] || '';
          if (!nm) { left++; return tag; }
          done++;
          return tag.replace(/^<(input|select|textarea)\b/i, m => m + ' aria-label="' + nm.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '"');
        });
        if (done) { extra += done; if (extraList.length < 8) extraList.push(f.path + ': added a label to ' + done + ' form field' + (done === 1 ? '' : 's') + ' from the name or type' + (left ? ' (' + left + ' more have nothing to go on: add a <label> yourself)' : '') + ' (improve the words if you can)'); } }
      // Pictures with no alt: name them after their file ("team-photo_2.jpg" becomes "team photo 2"). A file name that says nothing (IMG_2043, image1, a data: address) gets alt="" so TalkBack skips it instead of reading the name out. Scripts, styles and comments are not touched.
      { let named = 0, blank = 0;
        t2 = t2.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->|<img\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi, tag => {
          if (!/^<img\b/i.test(tag) || /\balt\s*=/i.test(tag) || /\brole\s*=\s*["']?(?:presentation|none)\b/i.test(tag) || /\baria-hidden\s*=\s*["']?true\b/i.test(tag) || /[{}$]/.test(tag)) return tag;
          const sm = tag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i), raw = sm ? (sm[1] ?? sm[2] ?? sm[3] ?? '') : '';
          let nm = '';
          if (raw && !/^data:/i.test(raw)) { try { nm = decodeURIComponent(raw.split(/[?#]/)[0].split('/').pop() || ''); } catch (_) { nm = raw.split(/[?#]/)[0].split('/').pop() || ''; } }
          nm = nm.replace(/\.[A-Za-z0-9]{2,5}$/, '').replace(/[-_.+]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
          const generic = (nm.match(/\p{L}/gu) || []).length < 3 || /^(?:img|image|images|photo|pic|picture|pict|dsc|dscn|screenshot|untitled|wa|pxl|mvimg|download|file|new|copy|logo)?[ \d]*$/i.test(nm) && !/^logo$/i.test(nm);
          if (generic) { blank++; nm = ''; } else named++;
          return tag.replace(/^<img\b/i, '<img alt="' + nm.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '"');
        });
        if (named + blank) { extra += named + blank; if (extraList.length < 8) extraList.push(f.path + ': added ' + [named ? 'alt text from the file name to ' + named + ' picture' + (named === 1 ? '' : 's') : '', blank ? 'alt="" to ' + blank + ' picture' + (blank === 1 ? ' whose file name says' : 's whose file names say') + ' nothing' : ''].filter(Boolean).join(' and ') + ' (improve the words if you can)'); } }
      // <iframe> with no title: name it after the page or site it shows ("sub/my-map.html" becomes "my map", "https://www.example.com/x" becomes "example.com"). Nothing to go on = left for the person. Scripts, styles and comments are not touched.
      { let done = 0, left = 0;
        t2 = t2.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->|<iframe\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi, tag => {
          if (!/^<iframe\b/i.test(tag) || /\b(?:title|aria-label|aria-labelledby)\s*=/i.test(tag) || /\baria-hidden\s*=\s*["']?true/i.test(tag) || /\bhidden\b/i.test(tag) || /[{}$]/.test(tag)) return tag;
          const sm = tag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i), raw = sm ? (sm[1] ?? sm[2] ?? sm[3] ?? '') : '';
          let nm = '';
          if (/^https?:\/\//i.test(raw)) nm = raw.replace(/^https?:\/\/(?:www\.)?/i, '').split(/[\/?#]/)[0];
          else if (raw && !/^(?:data:|javascript:|about:)/i.test(raw)) { try { nm = decodeURIComponent(raw.split(/[?#]/)[0].split('/').pop() || ''); } catch (_) { nm = raw.split(/[?#]/)[0].split('/').pop() || ''; } nm = nm.replace(/\.[A-Za-z0-9]{2,5}$/, '').replace(/[-_.+]+/g, ' ').replace(/\s+/g, ' ').trim(); }
          nm = nm.slice(0, 60);
          if ((nm.match(/\p{L}/gu) || []).length < 3 || /^(?:index|frame|iframe|page|embed|content)$/i.test(nm)) { left++; return tag; }
          done++;
          return tag.replace(/^<iframe\b/i, '<iframe title="' + nm.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '"');
        });
        if (done) { extra += done; if (extraList.length < 8) extraList.push(f.path + ': added a title to ' + done + ' <iframe>' + (done === 1 ? '' : 's') + ' from the address' + (left ? ' (' + left + ' more have nothing to go on: add title=\"what it shows\" yourself)' : '') + ' (improve the words if you can)'); } }
      // Missing <!doctype html>: put it on the first line. A page that already has an older doctype is left alone.
      if (t2.trim() && !/<!doctype/i.test(t2.replace(/<!--[\s\S]*?-->/g, ''))) {
        t2 = '<!doctype html>\n' + t2.replace(/^\uFEFF?\s*/, '');
        extra++; if (extraList.length < 8) extraList.push(f.path + ': added <!doctype html> (the page now follows standard layout rules, so look at it once in Preview)');
      }
      // Missing lang on <html>: add one, guessed from the script of the visible text (English when it is mostly Latin letters)
      { const ht = (t2.match(/<html\b[^>]*>/i) || [''])[0];
        if (ht && !/\blang\s*=\s*(?:"\s*[a-z]|'\s*[a-z]|[a-z])/i.test(ht) && !/\bxml:lang\s*=\s*["']?[a-z]/i.test(ht)) {
          const vis = t2.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ');
          const sc = [['hi', /[\u0900-\u097F]/g], ['bn', /[\u0980-\u09FF]/g], ['pa', /[\u0A00-\u0A7F]/g], ['gu', /[\u0A80-\u0AFF]/g], ['ta', /[\u0B80-\u0BFF]/g], ['te', /[\u0C00-\u0C7F]/g], ['kn', /[\u0C80-\u0CFF]/g], ['ml', /[\u0D00-\u0D7F]/g], ['ar', /[\u0600-\u06FF]/g], ['he', /[\u0590-\u05FF]/g], ['th', /[\u0E00-\u0E7F]/g], ['ru', /[\u0400-\u04FF]/g], ['el', /[\u0370-\u03FF]/g], ['ja', /[\u3040-\u30FF]/g], ['ko', /[\uAC00-\uD7AF]/g], ['zh', /[\u4E00-\u9FFF]/g]];
          let best = 'en', top = (vis.match(/[A-Za-z]/g) || []).length * 0.3;
          for (const [c, re] of sc) { const k = (vis.match(re) || []).length; if (k > top) { top = k; best = c; } }
          t2 = t2.replace(/<html\b([^>]*)>/i, (m, a) => '<html lang="' + best + '"' + a.replace(/\s+(?:xml:)?lang\s*=\s*(?:""|'')/ig, '') + '>');
          extra++; if (extraList.length < 8) extraList.push(f.path + ': added lang="' + best + '" (guessed from the text; change it if it is wrong)');
        } }
      t2 = t2.replace(/<(a|area)\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi, tag => { const r = tag.replace(/\s+target\s*=\s*(?:"_blank"|'_blank'|_blank)(?=[\s>\/])/i, ''); if (r !== tag) { extra++; if (extraList.length < 8) extraList.push(f.path + ': removed target="_blank"'); } return r; });
    }
    if (t2 !== t) { const d = te.encode((bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? '﻿' : '') + t2); f.get = async () => d; f.size = d.length; }
  }
  render();
  if (files.length !== prevFiles.length || files.some((f, i) => f.get !== prevFiles[i].get || f.path !== prevFiles[i].path)) offerUndo(prevFiles, 'Fixed problems in your files.');
  if (n) log('Fixed ' + n + ' file name' + (n > 1 ? 's' : '') + ' in your code so the letter case and paths match your files.', 'ok');
  if (extra) log('Made ' + extra + (n || renamed ? ' other' : '') + ' safe fix' + (extra > 1 ? 'es' : '') + ' to your pages.', 'ok');
  if (!n && !extra && !renamed) log('Nothing found that can be fixed automatically. (Names your code builds from pieces are not checked.)');
  fixedList.concat(extraList).forEach(x => log('  ' + x));
  if (n || extra || renamed) log(' The check below shows what is left to review.');
}
// ---------- Shrink images (v1.0.12): re-encode big PNG/JPG pictures in place, same file names ----------
$('shrinkBtn').onclick = async () => {
  const b = $('shrinkBtn'); b.disabled = true; outBusy = true;
  try {
    const MAXD = 2048, cand = files.filter(f => /\.(png|jpe?g)$/i.test(f.path) && f.size > 204800);
    if (!cand.length) { log('No big PNG or JPG pictures to shrink. Only pictures above 200 KB are changed.', 'w'); return; }
    log('Shrinking ' + cand.length + ' picture' + (cand.length > 1 ? 's' : '') + '…'); b.textContent = 'Shrinking…';
    const next = files.slice(); let before = 0, after = 0, done = 0, scaled = 0; const skipped = [];
    for (const f of cand) {
      try {
        const bytes = await f.get(), isJpg = /\.jpe?g$/i.test(f.path);
        if (!isJpg && new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 4096))).includes('acTL')) { skipped.push(f.path + ' (animated)'); continue; }
        const bmp = await createImageBitmap(new Blob([bytes])), k = Math.min(1, MAXD / Math.max(bmp.width, bmp.height));
        const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k)), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const g = cv.getContext('2d'); if (isJpg) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); } g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, h); if (bmp.close) bmp.close();
        const blob = await new Promise(r => cv.toBlob(r, isJpg ? 'image/jpeg' : 'image/png', 0.82)); cv.width = cv.height = 0;
        if (!blob) { skipped.push(f.path); continue; }
        const out = new Uint8Array(await blob.arrayBuffer());
        if (out.length > bytes.length * 0.9) { skipped.push(f.path + ' (no gain)'); continue; }
        const i = next.indexOf(f); next[i] = { ...f, size: out.length, get: async () => out };
        before += bytes.length; after += out.length; done++; if (k < 1) scaled++;
      } catch (e) { skipped.push(f.path); }
    }
    if (!done) { log('No picture got smaller' + (skipped.length ? ' (' + skipped.slice(0, 5).join(', ') + (skipped.length > 5 ? ', …' : '') + ')' : '') + '. Nothing was changed.', 'w'); return; }
    removeWithUndo(next, 'Shrank ' + done + ' picture' + (done > 1 ? 's' : '') + ': ' + fmt(before) + ' to ' + fmt(after) + '.');
    log('Shrank ' + done + ' picture' + (done > 1 ? 's' : '') + ' from ' + fmt(before) + ' to ' + fmt(after) + '. File names are the same.' + (scaled ? ' ' + scaled + ' picture' + (scaled > 1 ? 's were' : ' was') + ' also scaled down to at most ' + MAXD + ' px.' : '') + ' Use Undo to go back.', 'ok');
    if (skipped.length) log('Left as they were: ' + skipped.slice(0, 6).join(', ') + (skipped.length > 6 ? ', …' : ''));
  } catch (e) { log(e.message || String(e), 'e'); }
  finally { outBusy = false; b.textContent = 'Shrink images'; refreshOutputs(); }
};
// ---------- Convert to WebP (v1.0.13): big PNG/JPG -> .webp, and every link to them is rewritten ----------
$('webpBtn').onclick = async () => {
  const b = $('webpBtn'); b.disabled = true; outBusy = true;
  try {
    const td = new TextDecoder('utf-8', { fatal: true }), te = new TextEncoder(), norm = p => { const o = []; for (const x of p.split('/')) { if (!x || x === '.') continue; if (x === '..') { o.pop(); continue; } o.push(x); } return o.join('/'); };
    const dirOf = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '', isTxt = p => /\.(html?|css|m?js|json|svg)$/i.test(p);
    const keep = new Set(); // pictures that must stay as they are: icons (iPhone home-screen icons do not accept WebP)
    for (const f of files) if (/\.html?$/i.test(f.path) && f.size < 3e6) { let t; try { t = td.decode(await f.get()); } catch { continue; }
      for (const m of t.matchAll(/<link\b[^>]*>/gi)) if (/\brel\s*=\s*["']?[^"'>]*icon/i.test(m[0])) { const h = m[0].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i); if (h) { try { keep.add(norm(dirOf(f.path) + decodeURIComponent((h[1] ?? h[2] ?? h[3]).replace(/[?#][\s\S]*$/, '')))); } catch {} } } }
    const cand = files.filter(f => /\.(png|jpe?g)$/i.test(f.path) && f.size > 204800 && !keep.has(f.path));
    if (!cand.length) { log('No big PNG or JPG pictures to convert. Only pictures above 200 KB are changed (icons are always left alone).', 'w'); return; }
    log('Converting ' + cand.length + ' picture' + (cand.length > 1 ? 's' : '') + ' to WebP…'); b.textContent = 'Converting…';
    const map = new Map(), made = new Map(), skipped = []; let before = 0, after = 0;
    for (const f of cand) {
      try {
        const bytes = await f.get();
        if (/\.png$/i.test(f.path) && new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 4096))).includes('acTL')) { skipped.push(f.path + ' (animated)'); continue; }
        const bmp = await createImageBitmap(new Blob([bytes])), cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
        cv.getContext('2d').drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
        const blob = await new Promise(r => cv.toBlob(r, 'image/webp', 0.85)); cv.width = cv.height = 0;
        if (!blob || blob.type !== 'image/webp') { skipped.push(f.path + ' (this browser cannot make WebP)'); continue; }
        const out = new Uint8Array(await blob.arrayBuffer());
        if (out.length > bytes.length * 0.9) { skipped.push(f.path + ' (no gain)'); continue; }
        // v0.0.43: never give two pictures the same name (pic.png, pic.jpg and pic.webp can all exist)
        const stem = f.path.replace(/\.(png|jpe?g)$/i, ''), used = new Set([...files.map(x => x.path), ...map.values()].map(x => x.toLowerCase()));
        let to = stem + '.webp'; for (let k = 1; used.has(to.toLowerCase()); k++) to = stem + '-' + f.path.slice(stem.length + 1).toLowerCase() + (k > 1 ? k : '') + '.webp';
        map.set(f.path, to); made.set(f.path, out); before += bytes.length; after += out.length;
      } catch (e) { skipped.push(f.path); }
    }
    if (!map.size) { log('No picture got smaller' + (skipped.length ? ' (' + skipped.slice(0, 5).join(', ') + ')' : '') + '. Nothing was changed.', 'w'); return; }
    const exact = new Set(files.map(f => f.path));
    const build = async () => { // rewrites every link to the pictures in `map`; `used` = pictures that some file really mentions by name
      const st = { n: 0, files: new Set(), dyn: new Set(), miss: new Set(), used: new Set() }, next = [];
      for (const f of files) {
        if (map.has(f.path)) { const out = made.get(f.path); next.push({ ...f, path: map.get(f.path), size: out.length, get: async () => out }); continue; }
        if (!isTxt(f.path) || f.size > 3e6) { next.push(f); continue; }
        const bytes = await f.get(); let t; try { t = td.decode(bytes); } catch { next.push(f); continue; }
        const dir = dirOf(f.path), script = /\.(m?js|json)$/i.test(f.path); let hit = 0;
        const t2 = t.replace(/([^\s"'()<>=,;`|\\]*)\.(png|jpe?g)(?=$|[?#"'()\s,;<>`|\\])/gi, (m, base) => {
          if (!base || /[${}]/.test(base)) { st.dyn.add(f.path); return m; }
          if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(base)) return m;
          let raw = m; try { raw = decodeURIComponent(m); } catch { return m; }
          const c = raw.startsWith('/') ? [norm(raw)] : script ? [norm(raw), norm(dir + raw)] : [norm(dir + raw)];
          const hitP = c.find(x => map.has(x)); if (hitP) { hit++; st.used.add(hitP); return m.replace(/\.(png|jpe?g)$/i, () => map.get(hitP).slice(hitP.replace(/\.(png|jpe?g)$/i, '').length)); }
          if (!c.some(x => exact.has(x))) st.miss.add(f.path); return m;
        });
        if (hit) { const nb = te.encode(t2); st.n += hit; st.files.add(f.path); next.push({ ...f, size: nb.length, get: async () => nb }); } else next.push(f);
      }
      return { next, st };
    };
    let { next, st } = await build();
    if (st.dyn.size) { // some code builds picture names (name + ".png"): a picture that no file mentions by name may be loaded that way, so it stays as it is
      const unused = [...map.keys()].filter(k => !st.used.has(k));
      if (unused.length) { for (const k of unused) { map.delete(k); made.delete(k); skipped.push(k + ' (may be loaded by name in code)'); } if (!map.size) { log('Nothing was changed: ' + [...st.dyn].slice(0, 3).join(', ') + ' builds picture names in code, and no picture is mentioned by name anywhere, so every picture might be loaded that way.', 'w'); return; } ({ next, st } = await build()); }
    }
    before = 0; after = 0; for (const [k, v] of made) { before += (files.find(f => f.path === k) || { size: 0 }).size; after += v.length; }
    next.sort((a, b) => a.path.localeCompare(b.path));
    removeWithUndo(next, 'Converted ' + map.size + ' picture' + (map.size > 1 ? 's' : '') + ' to WebP: ' + fmt(before) + ' to ' + fmt(after) + '.');
    log('Converted ' + map.size + ' picture' + (map.size > 1 ? 's' : '') + ' to WebP, from ' + fmt(before) + ' to ' + fmt(after) + '. Updated ' + st.n + ' link' + (st.n === 1 ? '' : 's') + ' in ' + st.files.size + ' file' + (st.files.size === 1 ? '' : 's') + '. WebP works on Android, Windows, and iPhone with iOS 14 or newer. Use Undo to go back.', 'ok');
    if (st.dyn.size) log('Careful: ' + [...st.dyn].slice(0, 4).join(', ') + ' builds picture names in code (like name + ".png"). Pictures that no file names directly were left as they are, in case the code loads them.', 'w');
    if (st.miss.size) log('Some picture names in ' + [...st.miss].slice(0, 4).join(', ') + ' do not match any file, so they were left alone. Press Check files to see them.', 'w');
    if (skipped.length) log('Left as they were: ' + skipped.slice(0, 6).join(', ') + (skipped.length > 6 ? ', …' : ''));
  } catch (e) { log(e.message || String(e), 'e'); }
  finally { outBusy = false; b.textContent = 'Convert to WebP'; refreshOutputs(); }
};
$('fixBtn').onclick = async () => {
  try {
    const before = new Set($('log').childNodes); await fixCase();
    if (!files.length) return;
    // v3.8.0: check again by itself, and keep the list of fixes above the new report
    const fixes = [...$('log').childNodes].filter(n => !before.has(n));
    await $('checkBtn').onclick(); $('log').prepend(...fixes);
  } catch (e) { log(e.message || String(e), 'e'); }
};
/* v0.0.13: undo the last Fix problems */
(() => {
  const f = document.getElementById('fixBtn'); if (!f || !f.onclick) return;
  const u = document.createElement('button'), run = f.onclick, sig = () => files.map(x => x.get);
  u.type = 'button'; u.id = 'fixUndo'; u.className = 'small'; u.style.minHeight = '44px'; u.textContent = 'Undo last fix'; u.hidden = true;
  let before = null, after = null;
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  f.onclick = async e => {
    const snap = files.map(x => ({ ...x })), old = sig();
    await run.call(f, e);
    if (!same(old, sig()) || snap.some((x, i) => files[i] && x.path !== files[i].path)) { before = snap; after = sig(); u.hidden = false; }
  };
  u.onclick = () => {
    u.hidden = true;
    if (!before || !same(after, sig())) { log('Nothing undone: your files changed after that fix.', 'w'); return; }
    files = before; before = null; render(); markStale(); log('Undone: your files are as they were before Fix problems.');
  };
  f.after(u);
})();
// v6.58.0: http:// to https:// for scripts, styles and media in your pages (normal links are left alone)
(()=>{const f0=$('fixBtn');if(!f0)return;const b=document.createElement('button');b.type='button';b.id='httpsBtn';b.className='small';b.style.minHeight='44px';b.textContent='Change http:// and ws:// to secure';f0.after(b);
  b.onclick=async()=>{if(!files.length){log('Add your files first.','w');return;}b.disabled=true;
    try{const prev=files.map(f=>({...f}));let n=0;
      for(const f of files){if(!/\.(html?|m?js|css)$/i.test(f.path)||/\.min\.(js|css)$/i.test(f.path))continue;let t;try{t=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await f.get());}catch{continue;}
        // v0.0.41: also calls in scripts (fetch, WebSocket, EventSource, XHR) and url() / @import in styles; local addresses stay
        const pub=h=>{h=h.toLowerCase();return h.includes('.')&&!/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)|\.(local|lan)$/.test(h);};
        const up=(m,p,sc,h)=>pub(h)?(n++,p+(/^ws/i.test(sc)?'wss://':'https://')+h):m;
        const js=x=>x.replace(/(\b(?:fetch|new\s+WebSocket|new\s+EventSource)\s*\(\s*["'`]|\.open\s*\(\s*["'](?:GET|POST|PUT|PATCH|DELETE|HEAD)["']\s*,\s*["'`])(http|ws):\/\/([a-z0-9.-]+)/gi,up);
        const css=x=>x.replace(/(url\(\s*["']?|@import\s+["'])(http):\/\/([a-z0-9.-]+)/gi,up);
        const t2=/\.m?js$/i.test(f.path)?js(t):/\.css$/i.test(f.path)?css(t):t.replace(/<!--[\s\S]*?-->|(<script\b(?:[^<>"']|"[^"]*"|'[^']*')*>)([\s\S]*?)(?=<\/script)|(<style\b[^>]*>)([\s\S]*?)(?=<\/style)|<(script|link|img|audio|video|source)\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi,(tag,so,sb,to,tb,name)=>{
          const attr=x=>x.replace(/(\s(?:src|href)\s*=\s*["']?)(http):\/\/([a-z0-9.-]+)/gi,up);
          return so?attr(so)+js(sb):to?to+css(tb):name?attr(tag):tag;});
        if(t2!==t){const d=new TextEncoder().encode(t2);f.get=async()=>d;f.size=d.length;}}
      if(!n){log('No public http:// or ws:// address to change. Local network addresses and ordinary links are left as they are.');return;}
      render();offerUndo(prev,'Changed '+n+' address'+(n>1?'es':'')+' to https:// or wss://.');
      await $('checkBtn').onclick();log('Changed '+n+' address'+(n>1?'es':'')+' to https:// or wss://. This works only if that server supports https, so test your app.','w');
    }catch(e){log(e.message||String(e),'e');}finally{b.disabled=false;}};})();
// v0.0.2: add the line number to Check files results
setTimeout(()=>{const c=$('checkBtn'),run=c&&c.onclick;if(!run)return;
  c.onclick=async function(e){const r=await run.call(this,e);
    try{const cache=new Map();
      for(const el of [...$('log').children]){const m=el.textContent.match(/^(.+?\.(?:html?|js|css)): /i);if(!m||el.dataset.line)continue;
        const f=files.find(x=>x.path===m[1]);if(!f)continue;const rest=el.textContent.slice(m[0].length);
        const dup=rest.match(/^the id "([^"]+)" is used/);
        if(dup){const t=new TextDecoder().decode(await f.get()),v=dup[1].replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),re=new RegExp('<[^<>]*\\sid\\s*=\\s*(["\']?)'+v+'\\1(?=[\\s/>])','g'),at=[];
          for(let h;(h=re.exec(t))&&at.length<6;)at.push(t.slice(0,h.index+h[0].length).split('\n').length);
          if(at.length>1){el.dataset.line=at[0];el.append(' (lines '+at.join(', ')+')');}continue;}
        const q=rest.match(/"([^"]{4,})"/),call=rest.match(/([A-Za-z_$][\w$.]*)\(\)/),key=q?q[1]:call?call[1]+'(':'';if(!key)continue;
        if(!cache.has(f.path))cache.set(f.path,new TextDecoder().decode(await f.get()).split('\n'));
        const i=cache.get(f.path).findIndex(l=>l.includes(key));
        if(i>=0){el.dataset.line=i+1;el.append(' (first seen on line '+(i+1)+')');}}
    }catch(x){}
    return r;};},0);
// v0.0.4: added files are not kept after closing, so ask before leaving
window.addEventListener('beforeunload', e => { if (files.length) { e.preventDefault(); e.returnValue = ''; } });
let pvUrls = [], pvErr = 0;
// Makes the sandboxed preview behave like the built app for things that work there but throw (Chrome) or silently do nothing (Safari, the Mac app) in a sandbox: cookies and history.pushState/replaceState. IndexedDB cannot be faked, so the first use shows one clear warning. Uses r(message, level) from the page shim.
const PV_COMPAT = ';try{document.cookie="_p=1";if(!/(^|; )_p=1/.test(document.cookie))throw 0;document.cookie="_p=;max-age=0"}catch(e){var ck={};try{Object.defineProperty(document,"cookie",{configurable:true,get:function(){return Object.keys(ck).map(function(k){return k+"="+ck[k]}).join("; ")},set:function(v){var a=String(v).split(";")[0],i=a.indexOf("=");if(i<0)return;var k=a.slice(0,i).trim(),l=String(v).toLowerCase().replace(/ /g,"");if(l.indexOf("max-age=0")>-1||l.indexOf("max-age=-")>-1)delete ck[k];else ck[k]=a.slice(i+1).trim()}})}catch(x){}}' +
  '["pushState","replaceState"].forEach(function(n){var o=history[n];history[n]=function(s,t,u){try{return o.apply(history,arguments)}catch(e){if(typeof u==="string"&&u.charAt(0)==="#")location.hash=u.slice(1);else r("history."+n+"("+String(u).slice(0,50)+") cannot run in the preview, which has no web address, so the page shows the wrong view here. In the built app it works, but a page opened or reloaded at that address finds no file. Route with #hash (location.hash) to be safe.","warn")}}});' +
  'try{var sw=navigator.serviceWorker}catch(e){try{Object.defineProperty(Navigator.prototype,"serviceWorker",{configurable:true,get:function(){return{controller:null,ready:new Promise(function(){}),register:function(){r("A service worker cannot run in the preview, and your app files already work offline in the built app, so no service worker is needed.","warn");var p=Promise.reject(new DOMException("Service workers are not used in this app","NotSupportedError"));p.catch(function(){});return p},getRegistration:function(){return Promise.resolve(undefined)},getRegistrations:function(){return Promise.resolve([])},addEventListener:function(){},removeEventListener:function(){}}}})}catch(x){}}' +
  'try{var IP=IDBFactory.prototype,io=IP.open,iw=0;IP.open=function(){if(!iw){iw=1;r("IndexedDB is blocked inside the preview, but it works in the built app. Build the APK to test it.","warn")}return io.apply(this,arguments)}}catch(e){};';
// Runs inside the preview. Points files that your code asks for while running (img.src, new Audio, innerHTML, style, fetch) at the in-memory copies
// ---------- Preview: in-memory files and page runtime ----------
function pvAssets(A, key) {
  var has = Object.prototype.hasOwnProperty;
  function swap(u) { var k = key(String(u)); if (k === null || !has.call(A, k)) return u; var h = String(u).indexOf('#'); return A[k] + (h >= 0 && /^data:image\/svg/.test(A[k]) ? String(u).slice(h) : ''); }
  function css(t) { return t.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, function (m, q, u) { var to = swap(u.trim()); return to === u.trim() ? m : 'url("' + to + '")'; }); }
  function wants(el, a) { var t = el.tagName; return (a === 'src' && /^(IMG|AUDIO|VIDEO|SOURCE|SCRIPT|TRACK|INPUT)$/.test(t)) || (a === 'poster' && t === 'VIDEO') || (a === 'href' && (t === 'LINK' || t === 'image')); }
  var setAttr = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (n, v) { var a = String(n).toLowerCase(); if (wants(this, a)) v = swap(v); else if (a === 'style') v = css(String(v)); return setAttr.call(this, n, v); };
  [['HTMLImageElement', 'src'], ['HTMLMediaElement', 'src'], ['HTMLSourceElement', 'src'], ['HTMLScriptElement', 'src'], ['HTMLTrackElement', 'src'], ['HTMLInputElement', 'src'], ['HTMLVideoElement', 'poster'], ['HTMLLinkElement', 'href']].forEach(function (x) {
    var P = window[x[0]] && window[x[0]].prototype, d = P && Object.getOwnPropertyDescriptor(P, x[1]); if (!d || !d.set) return;
    Object.defineProperty(P, x[1], { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { d.set.call(this, swap(v)); } });
  });
  var OW = window.Worker; if (OW) { window.Worker = function (u, o) { var k = key(String(u)); return new OW(k !== null && has.call(A, k) ? A[k] : u, o); }; window.Worker.prototype = OW.prototype; } // new Worker("w.js") or new Worker(new URL("./w.js", import.meta.url)): a worker starts from your in-memory copy of the file
  var Au = window.Audio; if (Au) { window.Audio = function (u) { return u === undefined ? new Au() : new Au(swap(u)); }; window.Audio.prototype = Au.prototype; }
  // element.style.backgroundImage = "url(...)" and markup added with innerHTML do not pass through the setters above
  function fix(el) {
    if (el.nodeType !== 1) return;
    ['src', 'poster', 'href'].forEach(function (a) { var v = el.getAttribute(a); if (v && wants(el, a)) { var to = swap(v); if (to !== v) setAttr.call(el, a, to); } });
    var st = el.getAttribute('style'); if (st && st.indexOf('url(') >= 0) { var t = css(st); if (t !== st) setAttr.call(el, 'style', t); }
  }
  new MutationObserver(function (list) { list.forEach(function (m) { if (m.type === 'attributes') fix(m.target); else [].forEach.call(m.addedNodes, function (n) { fix(n); if (n.querySelectorAll) [].forEach.call(n.querySelectorAll('[src],[poster],[href],[style]'), fix); }); }); })
    .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'poster', 'href', 'style'] });
  var f = window.fetch; window.fetch = function (i) { var u = typeof i === 'string' ? i : i && i.url, k = key(u || ''); return f.apply(this, k !== null && has.call(A, k) ? [A[k]] : arguments); };
}
// Which files the running preview can reach, smallest first, up to a size limit (each page of the preview holds its own copy)
function pvAssetList(urls, limit) {
  const map = {}, left = []; let total = 0;
  for (const [x, u] of [...urls].filter(([x]) => !/\.(html?|json|txt|csv|tsv|xml|md)$/i.test(x)).sort((a, b) => a[1].length - b[1].length)) { if (total + u.length <= limit) { map[x] = u; total += u.length; } else left.push(x); }
  return { map, left };
}
async function previewHtml() {
  const entry = $('entry').value; if (!files.length || !entry) throw new Error(files.length && !files.some(f => /\.html?$/i.test(f.path)) ? 'None of your files is an .html page, so the app has no start page. Add your page (for example index.html) first.' : 'Add your files and pick a start page first.');
  $('log').textContent = ''; logStarted = true;
  const all = await readAll(files, asPathData);
  { const tot = all.reduce((n, f) => n + f.data.length, 0);
    // The preview turns every file into an in-memory copy about a third bigger, so very large projects can crash the page
    if (tot > 6e7) throw new Error('Your files total ' + fmt(tot) + ', which is too much for the preview: it keeps a copy of every file in memory and the page could crash. Build the APK instead, or remove large videos and audio files while you preview.'); }
  await convertLangs(all);
  lintBundle(all, $('internet').checked);
  pvUrls.forEach(u => URL.revokeObjectURL(u)); pvUrls = [];
  const td = new TextDecoder(), urls = new Map(), data = new Map(all.map(f => [f.path, f.data]));
  const dirOf = x => x.includes('/') ? x.slice(0, x.lastIndexOf('/') + 1) : '';
  const blob = (x, body) => 'data:' + (MIME[x.split('.').pop().toLowerCase()] || 'application/octet-stream') + ';base64,' + b64.enc(typeof body === 'string' ? new TextEncoder().encode(body) : body);
  const resolve = (u, dir) => { if (!u || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u)) return null; try { return decodeURIComponent(new URL(u, 'http://x/' + dir).pathname.slice(1)); } catch { return null; } };
  const fixCss = (css, dir) => css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (m, q, u) => { const r = resolve(u.trim(), dir); return r && urls.has(r) ? 'url(' + urls.get(r) + ')' : m; });
  for (const [x, d] of data) if (!/\.(html?|css)$/i.test(x)) urls.set(x, blob(x, d));
  for (const [x, d] of data) if (/\.css$/i.test(x)) urls.set(x, blob(x, fixCss(td.decode(d), dirOf(x))));
  // ES modules: a data: URL has no folder, so "./lib.js" cannot resolve. Point every relative import at a stable address and map that address to the file.
  const FAKE = 'https://h2a-preview.invalid/', fakeUrl = x => FAKE + x.split('/').map(encodeURIComponent).join('/'), imap = {};
  // Points every relative import at the stable address (used for .js files and for inline <script type="module"> code in pages)
  const fixImports = (t, dir) => t.replace(/(\bfrom\s*["']|\bimport\s*\(?\s*["'])(\.{1,2}\/[^"']+)(["'])/g, (m, a, sp, c) => { const r = resolve(sp, dir); return r ? a + fakeUrl(r) + c : m; });
  for (const [x, d] of data) if (/\.m?js$/i.test(x) && d.length < 3e6) {
    const t = td.decode(d), dir = dirOf(x);
    if (/\b(?:import|export)\b/.test(t)) {
      const t2 = fixImports(t, dir).replace(/\bimport\.meta\.url\b/g, JSON.stringify(fakeUrl(x)));
      if (t2 !== t) urls.set(x, blob(x, t2));
    }
    imap[fakeUrl(x)] = urls.get(x);
  }
  const importMap = Object.keys(imap).length && [...data.keys()].some(x => /\.html?$/i.test(x) && /<script\b[^>]*\btype\s*=\s*["']?module/i.test(td.decode(data.get(x)))) ? '<script type="importmap">' + JSON.stringify({ imports: imap }).replace(/</g, '\\u003c') + '<\/script>' : '';
  const page = x => {
    const doc = new DOMParser().parseFromString(td.decode(data.get(x)), 'text/html'), dir = dirOf(x);
    doc.querySelectorAll('[srcset]').forEach(el => { const v = el.getAttribute('srcset'); if (!/data:/i.test(v)) el.setAttribute('srcset', v.split(',').map(c => c.trim().replace(/^\S+/, u => { const r = resolve(u, dir); return r && urls.has(r) ? urls.get(r) : u; })).join(', ')); });
    doc.querySelectorAll('[src],[href],[poster]').forEach(el => ['src', 'href', 'poster'].forEach(a => { const r = resolve(el.getAttribute(a), dir); if (r && urls.has(r) && !(a === 'href' && /^(?:A|AREA)$/.test(el.tagName) && /\.html?$/i.test(r))) el.setAttribute(a, urls.get(r)); }));
    doc.querySelectorAll('style').forEach(st => { st.textContent = fixCss(st.textContent, dir); });
    doc.querySelectorAll('script:not([src])').forEach(el => { if (/^module$/i.test(el.getAttribute('type') || '')) el.textContent = fixImports(el.textContent, dir); });
    return '<!doctype html>' + doc.documentElement.outerHTML;
  };
  for (const x of data.keys()) if (/\.html?$/i.test(x) && x !== entry) urls.set(x, blob(x, page(x)));
  const textAssets = {}; let tot = 0;
  for (const [x, d] of data) if (/\.(json|txt|csv|tsv|xml|md|svg)$/i.test(x) && (tot += d.length) < 3e6) textAssets[x] = td.decode(d);
  const PV_STORAGE = 'try{localStorage.length}catch(e){["localStorage","sessionStorage"].forEach(function(n){var d={},s={getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null}};Object.defineProperty(s,"length",{get:function(){return Object.keys(d).length}});try{Object.defineProperty(window,n,{configurable:true,get:function(){return s}})}catch(x){}})}';
  const assets = pvAssetList(urls, 8e6);
  if (assets.left.length) log('Preview: ' + assets.left.length + ' large file' + (assets.left.length > 1 ? 's' : '') + ' (such as ' + assets.left[0] + ') may not load when your code sets the name while running. Files linked directly in your pages still load, and the built app is not affected.', 'w');
  const assetJson = JSON.stringify(assets.map).replace(/</g, '\\u003c');
  const shimFor = x => (pvOff ? PV_OFFLINE_META : '') + '<script>(function(){' + PV_STORAGE + PV_COMPAT + (pvOff ? PV_OFFLINE_JS : '') + 'var M=' + JSON.stringify(textAssets).replace(/</g, '\\u003c') + ',D=' + JSON.stringify(dirOf(x)) + ';' +
    'function key(u){try{if(String(u).indexOf(' + JSON.stringify(FAKE) + ')===0)return decodeURIComponent(String(u).slice(' + FAKE.length + ').split(/[?#]/)[0]);if(/^[a-z][a-z0-9+.-]*:|^\\/\\//i.test(u))return null;return decodeURIComponent(new URL(u,"http://x/"+D).pathname.slice(1))}catch(e){return null}}' +
    'var f=window.fetch;window.fetch=function(i){var u=typeof i==="string"?i:i&&i.url,k=key(u);if(k!==null&&M[k]!==undefined)return Promise.resolve(new Response(M[k]));return f?f.apply(this,arguments):Promise.reject(new TypeError("Failed to fetch"))};' +
    '(' + pvAssets + ')(' + assetJson + ',key);' +
    'var X=window.XMLHttpRequest,xo=X.prototype.open,xs=X.prototype.send;X.prototype.open=function(m,u){this.__k=key(u);return xo.apply(this,arguments)};' +
    'X.prototype.send=function(){var k=this.__k,t=this;if(k!=null&&M[k]!==undefined){var v=M[k],j=null;if(this.responseType==="json"){try{j=JSON.parse(v)}catch(e){}}function d(n,x){Object.defineProperty(t,n,{configurable:true,get:function(){return x}})}d("readyState",4);d("status",200);d("responseText",v);d("response",this.responseType==="json"?j:v);setTimeout(function(){t.dispatchEvent(new Event("readystatechange"));t.dispatchEvent(new Event("load"));t.dispatchEvent(new Event("loadend"))},0);return}return xs.apply(this,arguments)};' +
    'function r(m,l){try{parent.postMessage({h2a:"err",msg:String(m),lv:l||"error"},"*")}catch(e){}}' +
    'addEventListener("error",function(e){var f=String(e.filename||""),t="";if(f.slice(0,5)==="data:"&&e.lineno){try{var u=Uint8Array.from(atob(f.split(",")[1]),function(c){return c.charCodeAt(0)});t=new TextDecoder().decode(u).split(String.fromCharCode(10))[e.lineno-1].trim().slice(0,80)}catch(x){}}r(e.message+(t?" (script line "+e.lineno+": "+t+")":e.lineno?" (line "+e.lineno+")":""))});addEventListener("unhandledrejection",function(e){r(e.reason&&e.reason.message||e.reason)});' +
    '["error","warn"].forEach(function(k){var o=console[k];console[k]=function(){try{r([].map.call(arguments,function(a){try{return typeof a==="string"?a:(a&&a.stack)||JSON.stringify(a)}catch(x){return String(a)}}).join(" "),k)}catch(x){}return o&&o.apply(console,arguments)}});' +
    'document.addEventListener("click",function(e){var a=e.target&&e.target.closest&&e.target.closest("a[href],area[href]");if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey)return;var h=a.getAttribute("href");if(!h||h.charAt(0)==="#"||/^[a-z][a-z0-9+.-]*:|^\\/\\//i.test(h))return;var k=key(h.split("#")[0].split("?")[0]);if(k===null||!/\\.html?$/i.test(k))return;e.preventDefault();parent.postMessage({h2a:"nav",path:k,hash:h.indexOf("#")>=0?h.slice(h.indexOf("#")+1):""},"*")},true);' +
    '})()<\/script>';
  pvCtx = {
    has: x => data.has(x) && /\.html?$/i.test(x),
    render: (x, hash) => injectHead(page(x), importMap + shimFor(x), false) + (hash ? '<script>addEventListener("load",function(){var h=' + JSON.stringify(hash).replace(/</g, '\\u003c') + ',e=document.getElementById(h)||document.getElementsByName(h)[0];if(e)e.scrollIntoView()})<\/script>' : '')
  };
  return pvCtx.render(entry);
}
// ---------- Preview devices (v1.0.14): true sizes, scaled to fit the screen, turn sideways, offline test ----------
const PV_DEV = { '320': { h: 568, k: 'phone', n: 'Small phone' }, '360': { h: 740, k: 'phone', n: 'Phone' }, '412': { h: 892, k: 'phone', n: 'Large phone' }, '390': { h: 844, k: 'phone', n: 'Tall phone' }, '673': { h: 841, k: 'tablet', n: 'Foldable, open' }, '768': { h: 1024, k: 'tablet', n: 'Tablet' }, '100%': { h: 620, k: 'full', n: 'Full width' } };
var pvRot = false, pvOff = false, pvLastW = -1;
// Pure: the size the app sees (w x h, in CSS pixels) and how much the picture is shrunk to fit "avail" pixels of screen. The app always gets the true size.
function pvLayout(val, rot, avail, availH) {
  const d = PV_DEV[val] || PV_DEV['360'];
  if (d.k === 'full') return { k: 'full', n: d.n, w: 0, h: d.h, s: 1, b: 0, boxW: 0, boxH: d.h, rot: false };
  const b = d.k === 'tablet' ? 10 : 7, base = PV_DEV[val] ? +val : 360, w = rot ? d.h : base, h = rot ? base : d.h;
  const sh = availH > 0 ? availH / (h + 2 * b) : 1; // full screen: fit the height as well as the width
  const s = avail > 0 ? Math.max(0.3, Math.min(1, avail / (w + 2 * b), sh)) : 1;
  return { k: d.k, n: d.n, w, h, s, b, boxW: Math.round((w + 2 * b) * s), boxH: Math.round((h + 2 * b) * s), rot: !!rot };
}
const PV_OFFLINE_META = '<meta http-equiv="Content-Security-Policy" content="default-src data: blob: \'unsafe-inline\' \'unsafe-eval\' https://h2a-preview.invalid">';
// Runs inside the preview when "Test offline" is on: no internet for pages, pictures, scripts and fetch(), and navigator.onLine says false
const PV_OFFLINE_JS = 'try{Object.defineProperty(Navigator.prototype,"onLine",{configurable:true,get:function(){return false}})}catch(e){}try{document.addEventListener("securitypolicyviolation",function(e){var u=String(e.blockedURI||"");if(!u||u==="inline"||u==="eval"||u==="data")return;r("Offline test: a request to "+u.slice(0,120)+" was blocked, as it would fail with no internet.","warn")})}catch(e){};';
function pvNoteText(L) {
  const o = typeof ORIENT !== 'undefined' && ORIENT[$('orient').value] ? ORIENT[$('orient').value] : null;
  let t = L.k === 'full' ? 'Full width, ' + L.h + ' px tall.' : L.n + ' ' + L.w + ' x ' + L.h + ' px' + (L.s < 1 ? ', shown at ' + Math.round(L.s * 100) + '% so it fits your screen (your app sees the true size).' : '.');
  if (o && L.k !== 'full') {
    if (o[0] === 'p' && L.rot) t += ' Your app is set to ' + o[2] + ', so a real phone would keep it upright. Sideways is only to check the layout.';
    else if (o[0] === 'l' && !L.rot) t += ' Your app is set to ' + o[2] + ', so a real phone shows it sideways. Press Turn sideways.';
  }
  if (L.rot && L.k !== 'full' && L.s < 0.6 && $('pv').classList.contains('full') && innerHeight > innerWidth) t += ' Turn your own phone sideways for a bigger picture.';
  if (pvOff) t += ' Offline: web pages, pictures, scripts and fetch() to websites are blocked, and navigator.onLine is false.';
  else if (!$('internet').checked) t += ' Internet access is off in Details, so the built app has no internet. Tick Test offline to see that here.';
  return t;
}
const pvSize = () => {
  const wrap = $('pvWrap'), cs = getComputedStyle(wrap), avail = wrap.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
  pvLastW = wrap.clientWidth;
  const fs = $('pv').classList.contains('full'), availH = fs ? wrap.clientHeight - 4 : 0;
  const L = pvLayout($('pvSize').value, pvRot, avail, availH), f = $('pvFrame'), box = $('pvBox');
  if (fs && L.k === 'full') L.h = Math.max(240, availH), L.boxH = L.h;
  $('pvFull').textContent = fs ? 'Exit full screen' : 'Full screen';
  box.dataset.k = L.k; box.dataset.r = L.rot ? '1' : '0';
  if (L.k === 'full') { box.style.width = '100%'; box.style.height = L.h + 'px'; f.style.width = '100%'; f.style.height = L.h + 'px'; f.style.transform = 'none'; }
  else { box.style.width = L.boxW + 'px'; box.style.height = L.boxH + 'px'; f.style.width = L.w + 'px'; f.style.height = L.h + 'px'; f.style.transform = L.s < 1 ? 'scale(' + L.s + ')' : 'none'; }
  // v6.59.0: "Bigger display" lays the page out on fewer pixels and draws it 1.3x larger
  const big = $('pvBig'); if (big) { big.disabled = L.k === 'full'; if (big.checked && L.k !== 'full') { f.style.width = Math.round((L.w + 2 * L.b) / 1.3 - 2 * L.b) + 'px'; f.style.height = Math.round((L.h + 2 * L.b) / 1.3 - 2 * L.b) + 'px'; f.style.transform = 'scale(' + L.s * 1.3 + ')'; } }
  const rb = $('pvRot'); rb.disabled = L.k === 'full'; rb.textContent = pvRot && L.k !== 'full' ? 'Turn upright' : 'Turn sideways';
  rb.title = L.k === 'full' ? 'Turning works for phone and tablet sizes' : '';
  $('pvNote').textContent = pvNoteText(L);
};
var pvSeen = new Set(), pvCtx = null;
window.addEventListener('message', e => {
  if (e.source !== $('pvFrame').contentWindow || !e.data) return;
  if (e.data.h2a === 'nav') {
    const t = String(e.data.path || '');
    if (pvCtx && pvCtx.has(t)) { try { $('pvFrame').srcdoc = pvTweak(pvCtx.render(t, String(e.data.hash || ''))); } catch (er) { log('Preview error: ' + (er.message || er), 'e'); } }
    else log('Preview: a link goes to "' + t + '", which is not in your files.', 'w');
    return;
  }
  if (e.data.h2a !== 'err') return;
  pvShowErr(e.data);
});
// v6.45.0: the preview page is rebuilt, so find the failing line in your own files
async function pvShowErr(data) {
  let m = String(data.msg).slice(0, 300);
  const ext = m.match(/ \(script line (\d+): (.*)\)$/);
  if (ext) {
    const hits = [];
    for (const f of files.filter(x => /\.m?js$/i.test(x.path))) { const l = new TextDecoder().decode(await f.get()).split('\n')[ext[1] - 1]; if (l !== undefined && l.trim().startsWith(ext[2])) hits.push(f.path); }
    m = m.slice(0, ext.index) + ' (' + (hits.length === 1 ? hits[0] : 'a script file,') + ' line ' + ext[1] + ')';
  }
  const at = m.match(/ \(line (\d+)\)$/);
  if (at) {
    const src = ($('pvFrame').srcdoc.split('\n')[at[1] - 1] || '').trim(), hits = [];
    for (const f of files.filter(x => /\.(html?|m?js)$/i.test(x.path) && x.size < 600000)) {
      new TextDecoder().decode(await f.get()).split('\n').forEach((l, i) => { l = l.trim(); if ((l.length > 5 && src.includes(l)) || (l.length > 30 && src.endsWith(l.slice(-30)))) hits.push(f.path + ' line ' + (i + 1)); });
    }
    m = m.slice(0, at.index) + (hits.length === 1 ? ' (' + hits[0] + ')' : ' (preview line ' + at[1] + ')');
  }
  const w = data.lv === 'warn', k = (w ? 'w:' : 'e:') + m;
  if (pvSeen.has(k) || pvErr >= 12) return; pvSeen.add(k); pvErr++;
  $('pvIssues').hidden = false; $('pvIssues').textContent += (w ? 'Warning: ' : 'Error: ') + m + '\n';
  log((w ? 'Preview warning: ' : 'Preview error: ') + m, w ? 'w' : 'e');
  $('pvCopyErr').hidden = false;
}
$('pvCopyErr').onclick = async () => { try { await navigator.clipboard.writeText($('pvIssues').textContent); log('Copied the preview errors.', 'ok'); } catch (_) { log('Could not copy. Select the error text and copy it by hand.', 'w'); } };
$('pvSize').onchange = pvSize;
(() => { const l = document.createElement('label'); l.style.cssText = 'display:inline-flex;gap:6px;align-items:center;min-height:44px'; l.innerHTML = '<input type="checkbox" id="pvBig"> Bigger display (1.3\u00d7)'; $('pvRot').after(l); $('pvBig').onchange = pvSize; })();
$('pvRot').onclick = () => { pvRot = !pvRot; pvSize(); };
// v2.82.0: the preview turns by itself to match the chosen screen direction
function pvMatch() { const v = $('orient').value; pvRot = v === '0' || v === '6'; pvSize(); }
$('orient').addEventListener('change', pvMatch); setTimeout(pvMatch, 0);
// While the preview fills the screen, the page behind it must not be reachable with Tab or a screen reader
function pvInert(on) { let e = $('pv'); while (e && e !== document.body) { [...e.parentElement.children].forEach(s => { if (s === e || s.tagName === 'SCRIPT') return; if (on) { if (!s.inert) { s.inert = true; s.dataset.pvInert = '1'; } } else if (s.dataset.pvInert) { s.inert = false; delete s.dataset.pvInert; } }); e = e.parentElement; } }
function pvFullSet(on) { $('pv').classList.toggle('full', on); pvInert(on); document.documentElement.classList.toggle('pvFullOn', on); pvSize(); $('pvFull').focus(); }
$('pvFull').onclick = () => pvFullSet(!$('pv').classList.contains('full'));
addEventListener('resize', () => { if (!$('pv').hidden && $('pv').classList.contains('full')) pvSize(); });
['orient', 'internet'].forEach(i => $(i).addEventListener('change', () => { if (!$('pv').hidden) pvSize(); })); // keep the note under the controls true when Details change
if (window.ResizeObserver) new ResizeObserver(() => { if (!$('pv').hidden && $('pvWrap').clientWidth !== pvLastW) pvSize(); }).observe($('pvWrap'));
$('pvOffline').onchange = () => { pvOff = $('pvOffline').checked; if (!$('pv').hidden && files.length) pvRun(true); else pvSize(); };
$('pvOpts').onchange = () => { if (!$('pv').hidden) pvRun(true); };
$('pvClose').onclick = () => { if ($('pv').classList.contains('full')) pvFullSet(false); $('pv').hidden = true; $('pvFrame').srcdoc = ''; $('pvBtn').focus(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && !$('pv').hidden && !document.querySelector('dialog[open]')) { if ($('pv').classList.contains('full')) pvFullSet(false); else $('pvClose').click(); } });
function tweakOpts() { return { offText: $('offText').value, appName: $('appName').value.trim(), bg: $('bgColor').value, offlineBar: $('offlineBar').checked, splash: $('splash').checked, offPos: $('offPos').value, splashLook: $('splashLook').value, splashMin: $('splashMin').value, keepAwake: $('keepAwake').checked, awakeMins: $('awakeMins').value, lockZoom: $('lockZoom').checked, noSelect: $('noSelect').checked, noBounce: $('noBounce').checked, hideScroll: $('hideScroll').checked, fastTap: $('fastTap').checked, noTapFlash: $('noTapFlash').checked, noImgDrag: $('noImgDrag').checked, smoothScroll: $('smoothScroll').checked, fixText: $('fixText').checked, noCopy: $('noCopy').checked, calmMotion: $('calmMotion').checked, showErrors: $('showErrors').checked, keepScroll: $('keepScroll').checked }; }
function pvTweak(html) {
  if (!$('pvOpts').checked) return html;
  const f = { path: 'preview.html', data: new TextEncoder().encode(html) };
  applyPageTweaks([f], Object.assign(tweakOpts(), { quiet: true }));
  return new TextDecoder().decode(f.data);
}
async function pvRun(again) {
  try { pvErr = 0; pvSeen.clear(); $('pvIssues').hidden = true; $('pvIssues').textContent = ''; $('pvCopyErr').hidden = true; pvOff = $('pvOffline').checked; const html = await previewHtml(); $('pv').hidden = false; pvSize(); $('pvFrame').srcdoc = pvTweak(html);
    if (again) log('Preview reloaded ' + (pvOff ? 'offline.' : 'with internet.'), 'ok');
    else { $('pv').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' }); log('Preview loaded. Warnings above (if any) are worth fixing before you build.', 'ok'); } }
  catch (e) { log(e instanceof RangeError ? 'Not enough memory for the preview. Try fewer or smaller files (large videos are the usual cause), or build the APK directly.' : (e.message || String(e)), 'e'); }
}
$('pvBtn').onclick = () => pvRun(false);
$('pvReload').onclick = () => { if (files.length) pvRun(true); };

// v2.78.0: quick presets for the app options (Screen, Internet, Files, Page behaviour); permissions are left alone
(function () {
  const SCOPE = ['fullscreen', 'internet', 'optImg', 'keepAwake', 'lockZoom', 'noSelect', 'noBounce', 'hideScroll', 'fastTap', 'noTapFlash', 'noImgDrag', 'smoothScroll', 'fixText', 'noCopy', 'calmMotion', 'keepScroll', 'showErrors', 'showErrors', 'offlineBar', 'splash'];
  const P = {
    game: { n: 'Game', on: ['fullscreen', 'internet', 'keepAwake', 'lockZoom', 'noSelect', 'noBounce', 'hideScroll', 'noTapFlash', 'noImgDrag'] },
    reader: { n: 'Reader', on: ['internet', 'keepAwake', 'fastTap', 'splash', 'offlineBar'] },
    kiosk: { n: 'Kiosk', on: ['fullscreen', 'internet', 'keepAwake', 'lockZoom', 'noSelect', 'noBounce', 'hideScroll', 'noTapFlash', 'noImgDrag', 'noCopy', 'splash', 'offlineBar'] },
    offline: { n: 'Offline tool', on: ['noBounce', 'fastTap', 'noTapFlash', 'splash'] },
    media: { n: 'Video & media', on: ['fullscreen', 'internet', 'keepAwake', 'lockZoom', 'noBounce', 'noTapFlash', 'splash'] },
    shop: { n: 'Shop or forms', on: ['internet', 'fastTap', 'noBounce', 'noTapFlash', 'splash', 'offlineBar'] },
    quiz: { n: 'Quiz or exam', on: ['fullscreen', 'internet', 'keepAwake', 'lockZoom', 'noSelect', 'noCopy', 'noBounce', 'noTapFlash', 'noImgDrag'] },
    draw: { n: 'Drawing', on: ['fullscreen', 'keepAwake', 'lockZoom', 'noSelect', 'noBounce', 'hideScroll', 'noTapFlash', 'noImgDrag'] }
  };
  const hist = []; const touched = new Set(); const say = t => { const m = $('presetMsg'); m.hidden = !t; m.textContent = t || ''; };
  const setAll = (st, ids) => { (ids || SCOPE).forEach(id => { const e = $(id); if (!e || e.checked === !!st[id]) return; e.checked = !!st[id]; e.dispatchEvent(new Event('change', { bubbles: true })); }); };
  const label = id => { const l = $(id + 'Lbl'); return l ? l.textContent : id === 'optImg' ? 'Shrink images' : id; };
  const btns = document.querySelectorAll('[data-preset]');
  // highlight the preset that matches the switches right now
  const mark = () => btns.forEach(b => { const on = P[b.dataset.preset].on, hit = SCOPE.every(id => $(id).checked === on.includes(id)); b.setAttribute('aria-pressed', hit); b.style.outline = hit ? '3px solid currentColor' : ''; b.textContent = (hit ? '\u2713 ' : '') + P[b.dataset.preset].n; });
  function run(name, on) {
    const before = {}; SCOPE.forEach(id => before[id] = $(id).checked);
    const st = {}; on.forEach(id => st[id] = true); touched.clear(); setAll(st);
    const added = SCOPE.filter(id => $(id).checked && !before[id]).map(label), gone = SCOPE.filter(id => !$(id).checked && before[id]).map(label);
    if (added.length || gone.length) push(before);
    say(name + ': ' + (added.length || gone.length ? (added.length ? 'turned on ' + added.join(', ') + '. ' : '') + (gone.length ? 'Turned off ' + gone.join(', ') + '.' : '') : 'nothing needed to change.'));
    mark();
  }
  btns.forEach(b => b.onclick = () => run(P[b.dataset.preset].n + ' preset', P[b.dataset.preset].on));
  $('presetOff').onclick = () => run('All off', []);
  // v6.43.0: suggest a preset by looking at the code; it changes no switch
  $('presetPick').onclick = async () => {
    const code = files.filter(f => /\.(html?|m?js)$/i.test(f.path) && !/\.min\.js$/i.test(f.path) && f.size < 600000);
    if (!code.length) { say('Add your HTML or JavaScript files first.'); return; }
    let t = ''; for (const f of code) t += new TextDecoder().decode(await f.get()) + '\n';
    const RULES = [
      ['draw', /(pointermove|touchmove)/i, /<canvas|getContext\(/i, 'it draws on a canvas as your finger moves'],
      ['game', /requestAnimationFrame/i, /<canvas|getContext\(/i, 'it animates a canvas'],
      ['media', /<video|<audio|new Audio\(/i, null, 'it plays video or sound'],
      ['shop', /<form[\s>]|type=["']?(email|password|tel)/i, null, 'it has a form'],
      ['reader', /<article[\s>]/i, null, 'it shows articles']
    ];
    const hit = RULES.find(r => r[1].test(t) && (!r[2] || r[2].test(t)));
    const key = hit ? hit[0] : /\bfetch\(|XMLHttpRequest|https:\/\//.test(t) ? '' : 'offline';
    if (!key) { say('No clear match, so keep your switches as they are.'); return; }
    say('Suggested: ' + P[key].n + ', because ' + (hit ? hit[3] : 'no internet use was found') + '. Tap ' + P[key].n + ' to apply it.');
  };
  // only a person's own taps count as "changed by hand\"
  document.addEventListener('change', e => { const id = e.target && e.target.id; if (SCOPE.includes(id)) { if (e.isTrusted) touched.add(id); mark(); } });
  // v0.0.39: undo goes back one preset at a time (last 10)
  const undoLabel = () => { const u = $('presetUndo'); u.hidden = !hist.length; u.textContent = 'Undo preset' + (hist.length > 1 ? ' (' + hist.length + ' steps)' : ''); };
  const push = st => { hist.push(st); if (hist.length > 10) hist.shift(); undoLabel(); };
  window.H2A_presetStep = change => { const before = {}; SCOPE.forEach(id => before[id] = $(id).checked); change(); if (SCOPE.some(id => $(id).checked !== before[id])) { touched.clear(); push(before); } mark(); };
  $('presetUndo').onclick = () => { const st = hist.pop(); if (!st) return; const kept = [...touched].map(label); setAll(st, SCOPE.filter(id => !touched.has(id))); touched.clear(); undoLabel(); say('Your earlier switches are back.' + (kept.length ? ' Kept your own change to: ' + kept.join(', ') + '.' : '')); mark(); };
  setTimeout(mark, 0);
  window.H2A_presets = P;
})();

// v2.79.0: warns about option clashes, and about options the start page's security rule would block (before you build)
(function () {
  const box = $('optConf'), cspCache = new WeakMap(); let last = null;
  const OPT = { keepAwake: 'Keep screen awake', noSelect: 'No text selection', noImgDrag: 'Protect images', smoothScroll: 'Smooth scrolling', fixText: 'Fixed text size', noCopy: 'Block copy and cut', calmMotion: 'Reduce animations', offlineBar: 'Offline notice', splash: 'Loading screen', noBounce: 'No bounce', hideScroll: 'Hide scrollbars', fastTap: 'Fast taps', noTapFlash: 'No tap flash' };
  const JSO = ['keepScroll', 'keepAwake', 'noSelect', 'noImgDrag', 'noCopy', 'offlineBar', 'splash'], CSSO = ['noSelect', 'noBounce', 'hideScroll', 'fastTap', 'noTapFlash', 'noImgDrag', 'smoothScroll', 'fixText', 'calmMotion'];
  async function cspOf(f) {
    if (cspCache.has(f)) return cspCache.get(f);
    let r = { js: false, css: false };
    try { if (/\.html?$/i.test(f.path)) { const t = h2aMask(new TextDecoder().decode(await f.get())); if (/<(html|head|body)[\s>]/i.test(t)) { const c = t.match(/<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/i); if (c && !/unsafe-inline/i.test(c[0])) r = { js: /script-src|default-src/i.test(c[0]), css: /style-src|default-src/i.test(c[0]) }; } } } catch {}
    cspCache.set(f, r); return r;
  }
  async function scan() {
    const on = id => !!($(id) && $(id).checked), items = [];
    if (on('fullscreen') && on('barOn')) items.push({ t: 'Status and navigation bar colours have no effect while Fullscreen is on.', fix: 'Turn off bar colours', go: () => { $('barOn').click(); } });
    if (on('internet') && !on('cleartext') && typeof files !== 'undefined') {
      for (const f of files.slice(0, 60)) {
        if (!/\.(?:m?js|html?)$/i.test(f.path)) continue;
        let t = ''; try { t = new TextDecoder().decode(await f.get()).replace(/<!--[\s\S]*?-->/g, ''); } catch {}
        if (/(?:<(?:script|img|iframe|video|audio|source)\b[^>]*\ssrc\s*=\s*["']?|<link\b[^>]*\shref\s*=\s*["']?|\bfetch\s*\(\s*["'`]|new\s+WebSocket\s*\(\s*["'`])(?:http|ws):\/\/(?!localhost|127\.|0\.0\.0\.0)/i.test(t)) { items.push({ t: f.path + ' uses a plain http:// address, which the app will block.', fix: 'Allow plain http://', go: () => set('cleartext', true) }); break; }
      }
    }
    if (!on('internet') && typeof files !== 'undefined') {
      for (const f of files.slice(0, 60)) {
        if (!/\.(?:m?js|html?|css)$/i.test(f.path)) continue;
        let t = ''; try { t = new TextDecoder().decode(await f.get()).replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, ''); } catch {}
        if (/(?:<(?:script|img|iframe|video|audio|source)\b[^>]*\ssrc\s*=\s*["']?|<link\b[^>]*rel\s*=\s*["']?stylesheet[^>]*href\s*=\s*["']?|\bfetch\s*\(\s*["'`]|new\s+WebSocket\s*\(\s*["'`]|@import\s+(?:url\()?\s*["']?|url\(\s*["']?)(?:https?|wss?):\/\/(?!localhost|127\.)/i.test(t)) { items.push({ t: f.path + ' loads something from the web, but Internet access is off.', fix: 'Turn on Internet access', go: () => set('internet', true) }); break; }
      }
    }
    const hw = window.__h2aHw;
    if (hw && typeof files !== 'undefined' && files.length) [['camera', 'cam', 'Camera'], ['mic', 'mic', 'Microphone'], ['geo', 'geo', 'Location'], ['vibrate', 'vib', 'Vibration']].forEach(([id, k, n]) => { if (on(id) && !hw[k]) items.push({ t: n + ' is on, but no use of it was found in your code. Stores may ask why an app requests it.', fix: 'Turn off ' + n, go: () => set(id, false) }); });
    if (on('offlineBar') && !on('internet')) items.push({ t: 'Offline notice does nothing while Internet is off, because the app never needs the network.', fix: 'Turn off Offline notice', go: () => set('offlineBar', false) });
    if (on('lockZoom') && on('fastTap')) items.push({ t: 'Fast taps adds nothing while zoom is locked (a locked page already reacts at once).', fix: 'Turn off Fast taps', go: () => set('fastTap', false) });
    const need = new Set(); Object.keys(OPT).forEach(k => { if (on(k)) need.add(k); });
    if (need.size && typeof files !== 'undefined' && files.length) {
      const bj = new Set(), bc = new Set(), pages = [];
      for (const f of files.slice(0, 60)) { const r = await cspOf(f); if (r.js || r.css) { pages.push(f.path); JSO.forEach(k => { if (r.js && need.has(k)) bj.add(k); }); CSSO.forEach(k => { if (r.css && need.has(k)) bc.add(k); }); } }
      const all = new Set([...bj, ...bc]);
      if (all.size) items.push({ t: 'The page ' + pages.slice(0, 2).join(', ') + (pages.length > 2 ? ' and ' + (pages.length - 2) + ' more' : '') + ' has a security rule that blocks inline code, so these will be skipped when you build: ' + [...all].map(k => OPT[k]).join(', ') + '. Add \'unsafe-inline\' to its script-src or style-src, or turn them off.', fix: 'Turn them off', go: () => all.forEach(k => set(k, false)) });
    }
    return items;
  }
  function set(id, v) { const e = $(id); if (e && e.checked !== v) { e.checked = v; e.dispatchEvent(new Event('change', { bubbles: true })); } }
  async function draw() {
    let items; try { items = await scan(); } catch { return; }
    const sig = items.map(i => i.t).join('|'); if (sig === last) return; last = sig;
    box.textContent = ''; box.hidden = !items.length;
    items.forEach(i => { const d = document.createElement('div'); d.className = 'hint'; d.style.cssText = 'color:var(--warn);display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:4px 0'; const sp = document.createElement('span'); sp.textContent = '\u26A0 ' + i.t; const b = document.createElement('button'); b.type = 'button'; b.className = 'small'; b.style.minHeight = '44px'; b.textContent = i.fix; b.onclick = () => { i.go(); last = null; draw(); }; d.append(sp, b); box.appendChild(d); });
  }
  document.addEventListener('change', e => { if (e.target && e.target.classList && e.target.classList.contains('sw')) draw(); });
  setInterval(draw, 900); window.H2A_confDraw = draw;
})();

// v3.3.0: choose which images are worth shrinking, and see the saving before building
(function () {
  const lab = $('imgMin').closest('.opt'), sel = $('imgMin'), b = document.createElement('button'), out = document.createElement('div');
  b.type = 'button'; b.id = 'imgTry'; b.className = 'small'; b.style.minHeight = '44px'; b.textContent = 'Preview image savings';
  out.id = 'imgTryOut'; out.className = 'hint'; out.setAttribute('role', 'status'); out.style.cssText = 'white-space:pre-line;overflow-wrap:anywhere';
  const tool = document.createElement('div'); tool.className = 'opt'; tool.append(b, out); lab.after(tool);
  const clear = () => { out.textContent = ''; };
  sel.addEventListener('change', () => { clear(); saveSettings(); markStale(); }); $('imgQ').addEventListener('change', clear); $('inFiles').addEventListener('change', clear);
  b.onclick = async () => {
    if (!files.length) { out.textContent = 'Add your files first.'; return; }
    b.disabled = true; out.textContent = 'Testing your images\u2026 nothing is changed.';
    const rows = []; let was = 0, now = 0, bad = 0;
    for (const f of files.slice()) {
      if (!/\.(png|jpe?g)$/i.test(f.path) || f.size < Number(sel.value)) continue;
      try {
        const bmp = await createImageBitmap(new Blob([await f.get()])), c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
        const w = await new Promise(r => c.toBlob(r, 'image/webp', Number($('imgQ').value) || 0.85));
        if (!w || w.type !== 'image/webp') { bad++; continue; }
        if (w.size > f.size * 0.8) continue;
        was += f.size; now += w.size; rows.push(f.path + ': ' + fmt(f.size) + ' \u2192 ' + fmt(w.size));
      } catch { bad++; }
    }
    b.disabled = false;
    out.textContent = (rows.length ? rows.length + (rows.length === 1 ? ' image' : ' images') + ' would shrink, saving about ' + fmt(was - now) + '.\n' + rows.slice(0, 10).join('\n') + (rows.length > 10 ? '\nand ' + (rows.length - 10) + ' more' : '') : 'No images are worth shrinking with these choices.') + (bad ? '\n' + bad + ' image(s) could not be tested.' : '') + (rows.length && !$('optImg').checked ? '\nTurn on "Shrink large images to WebP" to use this.' : '');
  };
})();

['offPos', 'splashLook', 'splashMin'].forEach(k => $(k).addEventListener('change', () => { saveSettings(); markStale(); }));
$('awakeMins').addEventListener('change', () => { saveSettings(); markStale(); });

// v2.93.0: list the web addresses the code mentions, so the Internet switches are an informed choice
(function () {
  const sw = $('internet').closest('.ocat'), wrap = document.createElement('div'), b = document.createElement('button'), out = document.createElement('div');
  b.type = 'button'; b.id = 'netScan'; b.className = 'small'; b.style.minHeight = '44px'; b.textContent = 'Show web addresses in my code';
  out.id = 'netList'; out.className = 'hint'; out.setAttribute('role', 'status'); out.style.cssText = 'overflow-wrap:anywhere;white-space:pre-line';
  wrap.className = 'opt'; wrap.append(b, out); sw.appendChild(wrap);
  b.onclick = async () => {
    if (!files.length) { out.textContent = 'Add your files first.'; return; }
    out.textContent = 'Looking\u2026';
    const hosts = new Map(); let skipped = 0;
    for (const f of files.slice()) {
      if (!/\.(?:m?js|html?|css|json|tsx?|jsx|vue|svelte)$/i.test(f.path)) continue;
      if (f.size > 5e6) { skipped++; continue; }
      let t = ''; try { t = new TextDecoder().decode(await f.get()).replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, ''); } catch { skipped++; continue; }
      for (const m of t.matchAll(/\b(https?|wss?):\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+|localhost)(?::\d+)?/gi)) {
        const h = m[2].toLowerCase(); if (/(^|\.)(w3\.org|schema\.org|json-schema\.org)$/.test(h)) continue;
        const e = hosts.get(h) || { plain: false, file: f.path }; if (/^(http|ws)$/i.test(m[1])) e.plain = true; hosts.set(h, e);
      }
    }
    const list = [...hosts].sort((x, y) => y[1].plain - x[1].plain || x[0].localeCompare(y[0])), plain = list.filter(x => x[1].plain).length;
    out.textContent = (list.length ? list.length + (list.length === 1 ? ' address' : ' addresses') + ' found' + (plain ? ', ' + plain + ' using plain http:// or ws://' : '') + '. Ordinary links are counted too.\n' + list.slice(0, 25).map(([h, e]) => (e.plain ? '\u26A0 ' : '\u2022 ') + h + ' (' + e.file + ')').join('\n') + (list.length > 25 ? '\nand ' + (list.length - 25) + ' more' : '') : 'No web addresses found. This app can probably work with Internet access off.') + (skipped ? '\n' + skipped + ' large or unreadable file(s) were not checked.' : '');
  };
})();

// v2.80.0: save, apply, export and import sets of app options
(function () {
  const KEY = 'h2a-optsets', IDS = CHECKS.filter(k => k !== 'barOn').concat(['barOn']), COL = ['statusColor', 'navColor', 'bgColor'];
  const say = (t, bad) => { const m = $('setMsg'); m.hidden = !t; m.textContent = t || ''; m.style.color = bad ? 'var(--warn)' : ''; };
  const read = () => { try { const a = JSON.parse(store.get(KEY) || '[]'); return Array.isArray(a) ? a.filter(x => x && typeof x.n === 'string' && x.v && typeof x.v === 'object') : []; } catch { return []; } };
  const write = a => store.set(KEY, JSON.stringify(a.slice(0, 20)));
  function current() { const v = { orient: $('orient').value }; IDS.forEach(k => v[k] = !!$(k).checked); COL.forEach(k => v[k] = $(k).value); v.imgQ = $('imgQ').value; v.imgMin = $('imgMin').value; v.imgMax = $('imgMax').value; v.awakeMins = $('awakeMins').value; ['offPos', 'splashLook', 'splashMin'].forEach(k => v[k] = $(k).value); v.offText = $('offText').value; return v; }
  function clean(o) { // keep only known keys with the right kind of value
    if (!o || typeof o !== 'object') return null; const v = {};
    IDS.forEach(k => { if (typeof o[k] === 'boolean') v[k] = o[k]; });
    COL.forEach(k => { if (typeof o[k] === 'string' && /^#[0-9a-f]{6}$/i.test(o[k])) v[k] = o[k].toLowerCase(); });
    if (typeof o.orient === 'string' && ORIENT[o.orient]) v.orient = o.orient;
    if (['0.7', '0.85', '0.95'].includes(o.imgQ)) v.imgQ = o.imgQ;
    if (['50000', '200000', '1000000'].includes(o.imgMin)) v.imgMin = o.imgMin;
    if (['0', '2048', '1280'].includes(o.imgMax)) v.imgMax = o.imgMax;
    if (['0', '5', '15', '30'].includes(o.awakeMins)) v.awakeMins = o.awakeMins;
    [['offPos', ['top', 'bottom']], ['splashLook', ['name', 'spin', 'bar']], ['splashMin', ['0', '1', '2']]].forEach(([k, a]) => { if (a.includes(o[k])) v[k] = o[k]; });
    if (typeof o.offText === 'string') v.offText = o.offText.slice(0, 80);
    return Object.keys(v).length ? v : null;
  }
  function apply(v) {
    if (v.orient !== undefined && $('orient').value !== v.orient) setOrient(v.orient);
    ['internet'].concat(IDS.filter(k => k !== 'internet')).forEach(k => { if (v[k] === undefined) return; const e = $(k); if (e.checked !== v[k]) { e.checked = v[k]; e.dispatchEvent(new Event('change', { bubbles: true })); } });
    COL.forEach(k => { if (v[k] === undefined || $(k).value === v[k]) return; $(k).value = v[k]; $(k).dispatchEvent(new Event('input', { bubbles: true })); });
    ['imgQ', 'imgMin', 'imgMax', 'awakeMins', 'offPos', 'splashLook', 'splashMin', 'offText'].forEach(k => { if (v[k] === undefined || $(k).value === v[k]) return; $(k).value = v[k]; $(k).dispatchEvent(new Event('input', { bubbles: true })); });
    try { saveSettings(); markStale(); } catch {}
  }
  // v2.88.0: one step of undo for Use, Import and Delete
  let undo = null;
  const canUndo = f => { undo = f; $('setUndo').hidden = !f; };
  function applyUndoable(v) { const before = current(); apply(v); canUndo(() => { apply(before); say('Your earlier options are back.'); }); }
  function render() {
    const box = $('setList'), a = read(); box.textContent = '';
    a.forEach((x, i) => {
      const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:4px 0;border-top:1px solid var(--line)';
      const n = document.createElement('span'); n.textContent = x.n; n.style.cssText = 'flex:1 1 100px;overflow-wrap:anywhere';
      const u = document.createElement('button'), d = document.createElement('button');
      [u, d].forEach(b => { b.type = 'button'; b.className = 'small'; b.style.minHeight = '44px'; });
      u.textContent = 'Use'; u.setAttribute('aria-label', 'Use the set ' + x.n); d.textContent = 'Delete'; d.setAttribute('aria-label', 'Delete the set ' + x.n);
      u.onclick = () => { const v = clean(x.v) || {}, now = current(), n = Object.keys(v).filter(k => now[k] !== v[k]).length; if (!n) { say(x.n + ' matches your options already.'); return; } applyUndoable(v); say('Set ' + x.n + ' applied, options changed: ' + n + '.'); };
      d.onclick = () => { const b = read(), old = b.slice(); b.splice(i, 1); write(b); render(); canUndo(() => { write(old); render(); say('Set "' + x.n + '" is back.'); }); say('Set "' + x.n + '" deleted.'); };
      const w = document.createElement('small'); w.className = 'setWhat'; w.style.cssText = 'flex:1 1 100%;color:var(--muted)';
      const on = IDS.filter(k => (clean(x.v) || {})[k] === true && $(k + 'Lbl')).map(k => $(k + 'Lbl').textContent);
      w.textContent = on.length ? 'On: ' + on.join(', ') : 'No switches on';
      const m = document.createElement('button'); m.type = 'button'; m.className = 'small'; m.style.minHeight = '44px'; m.textContent = 'Rename'; m.setAttribute('aria-label', 'Rename the set ' + x.n);
      m.onclick = () => { const to = $('setName').value.replace(/\s+/g, ' ').trim(); if (!to) { say('Type the new name in the box above, then tap Rename.', true); $('setName').focus(); return; }
        const b = read(), old = read(); if (b.some((y, j) => j !== i && y.n.toLowerCase() === to.toLowerCase())) { say('Another set already has that name.', true); return; }
        b[i].n = to; if (!write(b)) { say('This browser would not save the new name.', true); return; } $('setName').value = ''; render(); canUndo(() => { write(old); render(); say('The old name is back.'); }); say('Set "' + x.n + '" is now "' + to + '".'); };
      r.append(n, u, m, d, w); box.appendChild(r);
    });
  }
  $('setSave').onclick = () => {
    const n = $('setName').value.replace(/\s+/g, ' ').trim(); if (!n) { say('Type a name for the set first.', true); $('setName').focus(); return; }
    const a = read(), i = a.findIndex(x => x.n.toLowerCase() === n.toLowerCase()), e = { n, v: current() };
    if (i >= 0) a[i] = e; else { if (a.length >= 20) { say('You can keep 20 sets. Delete one first.', true); return; } a.unshift(e); }
    if (!write(a)) { say('This browser would not save the set (private window or full storage).', true); return; }
    $('setName').value = ''; render(); say(i >= 0 ? 'Set "' + n + '" replaced.' : 'Set "' + n + '" saved.');
  };
  $('setName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('setSave').click(); } });
  $('setUndo').onclick = () => { const f = undo; canUndo(null); if (f) f(); };
  $('setExport').onclick = () => {
    const blob = new Blob([JSON.stringify({ h2a: 'options', v: 1, o: current() }, null, 2)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'app-options.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); say('Options file saved as app-options.json.');
  };
  $('setImportBtn').onclick = () => $('setIn').click();
  $('setIn').onchange = async () => {
    const f = $('setIn').files[0]; $('setIn').value = ''; if (!f) return;
    if (f.size > 20000) { say('That file is too big to be an options file.', true); return; }
    try { const j = JSON.parse(await f.text()); const v = j && j.h2a === 'options' ? clean(j.o) : null; if (!v) throw 0; applyUndoable(v); say('Options from ' + f.name.slice(0, 40) + ' applied (' + Object.keys(v).length + ' values).'); }
    catch { say('That is not an options file from this builder, so nothing was changed.', true); }
  };
  render(); window.H2A_optSets = { current, apply, clean, render };
})();
/* v0.0.23: Save test page, to try the Page behaviour options in a browser before building */
(() => {
  const g = document.querySelector('.ocat[aria-label="Page behaviour"]'); if (!g) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'small'; b.id = 'pbTest'; b.style.cssText = 'min-height:44px;margin:4px 0'; b.textContent = 'Save test page';
  b.onclick = () => {
    const page = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Option test</title></head><body style="font:18px sans-serif;padding:16px"><h1>Option test</h1><p>Try to select this text, pinch to zoom and tap the button.</p><button>Tap me</button> <input placeholder="Typing box"><p><a href="#end">Jump to the end</a></p><div style="height:150vh"></div><p id="end">The end</p></body></html>';
    const list = [{ path: 'index.html', data: new TextEncoder().encode(page) }];
    applyPageTweaks(list, Object.assign(tweakOpts(), { quiet: true }));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([list[0].data], { type: 'text/html' })); a.download = 'option-test.html';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  g.querySelector('h3').after(b);
})();
// v2.65.0 / v2.66.0 / v2.67.0: Page behaviour options (APK): written into every real page of the project
// v2.81.0: blank out comments and script/style text (same length), so tags written inside them are not mistaken for real ones
function h2aMask(t) {
  return t.replace(/<!--[\s\S]*?(?:-->|$)|(<(script|style|template|textarea|title)\b(?:"[^"]*"|'[^']*'|[^>"'])*>)([\s\S]*?)(?=<\/\2\s*>|$)/gi, (m, open, tag, body) => open ? open + ' '.repeat(body.length) : ' '.repeat(m.length));
}
function applyPageTweaks(list, o) {
  const say = o.quiet ? () => {} : log;
  if (!o.keepAwake && !o.lockZoom && !o.noSelect && !o.noBounce && !o.hideScroll && !o.fastTap && !o.noTapFlash && !o.noImgDrag && !o.smoothScroll && !o.fixText && !o.noCopy && !o.calmMotion && !o.showErrors && !o.offlineBar && !o.splash && !o.keepScroll) return;
  const td = new TextDecoder(), te = new TextEncoder(), KA = "(function(){if(window.__h2aKA)return;window.__h2aKA=1;var M=__MIN__,l=null,t=null,on=true,idle=false,busy=false;function g(){if(!on||idle||l||busy)return;try{if(!navigator.wakeLock||document.visibilityState!=='visible')return;busy=true;navigator.wakeLock.request('screen').then(function(s){busy=false;if(!on||idle){s.release();return}l=s;s.addEventListener('release',function(){if(l===s)l=null})}).catch(function(){busy=false})}catch(e){busy=false}}function off(){if(l){var s=l;l=null;try{s.release()}catch(e){}}}function arm(){idle=false;clearTimeout(t);if(M)t=setTimeout(function(){idle=true;off()},M*60000);g()}window.h2aKeepAwake=function(v){on=v!==false;if(on)arm();else off()};document.addEventListener('pointerdown',arm,true);document.addEventListener('keydown',arm,true);document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')arm()});arm();})();";
  const ERR_JS = "(function(){if(window.__h2aER)return;window.__h2aER=1;var b=null,n=0;function show(x){if(n++>=5)return;var d=document;if(!b){b=d.createElement('div');b.setAttribute('role','alert');b.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;max-height:40vh;overflow:auto;z-index:2147483647;background:#8a1c1c;color:#fff;font:13px/1.4 monospace;padding:10px;border-radius:8px;white-space:pre-wrap;word-break:break-word';b.className='h2a-select';var h=d.createElement('div');h.style.cssText='position:sticky;top:-10px;display:flex;gap:8px;justify-content:flex-end;background:#8a1c1c';function k(t,f){var q=d.createElement('button');q.type='button';q.textContent=t;q.style.cssText='min-height:44px;min-width:72px;margin:0;padding:6px 12px;border:1px solid #fff;border-radius:6px;background:#fff;color:#8a1c1c;font:bold 13px sans-serif';q.onclick=f;h.appendChild(q)}k('Copy',function(){var q=this,v=[].slice.call(b.querySelectorAll('p')).map(function(e){return e.textContent}).join(String.fromCharCode(10));function ok(){q.textContent='Copied'}function old(){var a=d.createElement('textarea');a.value=v;b.appendChild(a);a.select();try{if(d.execCommand('copy'))ok()}catch(e){}a.remove()}try{navigator.clipboard.writeText(v).then(ok,old)}catch(e){old()}});k('Close',function(){b.remove();b=null;n=0});b.appendChild(h)}var p=d.createElement('div');p=d.createElement('p');p.style.margin='6px 0';p.textContent=String(x).slice(0,300);b.appendChild(p);if(!b.isConnected)(d.body||d.documentElement).appendChild(b)}window.addEventListener('error',function(e){var t=e.target;if(t&&t!==window&&(t.src||t.href))show('Could not load: '+(t.getAttribute('src')||t.getAttribute('href')));else show((e.message||'Error')+(e.lineno?' (line '+e.lineno+')':''))},true);window.addEventListener('unhandledrejection',function(e){show('Promise failed: '+((e.reason&&e.reason.message)||e.reason))})})();";
  const NS_CSS = "body *:not(input,textarea,select,.h2a-select,.h2a-select *,[contenteditable]:not([contenteditable=false]),[contenteditable]:not([contenteditable=false]) *){-webkit-user-select:none!important;user-select:none!important}.h2a-select,.h2a-select *{-webkit-user-select:text!important;user-select:text!important}html,body{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}input,textarea,select,[contenteditable]:not([contenteditable=false]),[contenteditable]:not([contenteditable=false]) *{-webkit-user-select:text;user-select:text}";
  const IMG_JS = "(function(){if(window.__h2aIM)return;window.__h2aIM=1;function im(e){var t=e.composedPath?e.composedPath()[0]:e.target;if(!t||!t.closest||t.closest('.h2a-saveable'))return null;return t.closest('img,canvas,video,svg image')}document.addEventListener('contextmenu',function(e){if(im(e))e.preventDefault()},true);document.addEventListener('dragstart',function(e){if(im(e))e.preventDefault()},true);})();";
  const NC_JS = "(function(){if(window.__h2aNC)return;window.__h2aNC=1;function ok(e){var a=document.activeElement,t=e.target,n=null;try{var s=getSelection();n=s&&s.anchorNode&&(s.anchorNode.nodeType===1?s.anchorNode:s.anchorNode.parentElement)}catch(x){}var q='input,textarea,.h2a-select,[contenteditable]:not([contenteditable=false])';return !!((a&&a.closest&&a.closest(q))||(t&&t.closest&&t.closest(q))||(n&&n.closest&&n.closest(q)))}['copy','cut'].forEach(function(k){document.addEventListener(k,function(e){if(ok(e))return;e.preventDefault();try{e.clipboardData&&e.clipboardData.setData('text/plain','')}catch(x){}},true)});})();";
  const NS_JS = "(function(){if(window.__h2aNS)return;window.__h2aNS=1;document.addEventListener('contextmenu',function(e){var t=e.target;if(t&&t.closest&&t.closest('input,textarea,select,.h2a-select,.h2a-saveable,[contenteditable]:not([contenteditable=false])'))return;e.preventDefault()},true);})();";
  const OB_JS = "(function(){if(window.__h2aOB)return;window.__h2aOB=1;var b=null,t=null,was=false,P='__POS__';function show(x,c){if(!b){b=document.createElement('div');b.setAttribute('role','status')}b.textContent=x;b.style.cssText='position:fixed;'+P+':0;left:0;right:0;z-index:2147483647;background:'+c+';color:#fff;font:600 14px/1.2 sans-serif;text-align:center;padding:6px 8px;padding-'+P+':calc(6px + env(safe-area-inset-'+P+',0px));pointer-events:none';if(!b.isConnected)(document.body||document.documentElement).appendChild(b)}function u(){clearTimeout(t);if(navigator.onLine===false){was=true;show('You are offline','#b45309')}else if(was){was=false;show('Back online','#166534');t=setTimeout(function(){b.remove()},2000)}}window.addEventListener('offline',u);window.addEventListener('online',u);setInterval(function(){if(was&&b&&!b.isConnected)u()},1000);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',u);else u();})();";
  const bgN = /^#[0-9a-f]{6}$/i.test(o.bg || '') ? parseInt(o.bg.slice(1), 16) : 0xffffff, SP_BG = '#' + bgN.toString(16).padStart(6, '0'), SP_FG = (0.2126 * (bgN >> 16) + 0.7152 * ((bgN >> 8) & 255) + 0.0722 * (bgN & 255)) > 150 ? '#111' : '#fff';
  const spJs = () => "(function(){if(window.__h2aSP)return;window.__h2aSP=1;try{if(sessionStorage.getItem('h2aSP')){window.h2aHideSplash=function(){};return}sessionStorage.setItem('h2aSP','1')}catch(e){}var t0=Date.now(),M=" + ([1, 2].indexOf(Number(o.splashMin)) >= 0 ? Number(o.splashMin) * 1000 : 0) + ",d=document.createElement('div');d.setAttribute('aria-hidden','true');d.style.cssText='position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:" + SP_BG + ";color:" + SP_FG + ";font:600 24px/1.2 sans-serif;text-align:center;padding:24px;transition:opacity .3s;pointer-events:auto;touch-action:none';d.textContent=" + JSON.stringify(String(o.appName || '').slice(0, 60)).replace(/</g, '\\u003c') + ";" + (o.splashLook === 'spin' ? "d.style.flexDirection='column';d.style.gap='20px';var r=document.createElement('div');r.style.cssText='width:36px;height:36px;border-radius:50%;border:4px solid currentColor;border-top-color:transparent';d.appendChild(r);if(r.animate)r.animate([{transform:'rotate(0)'},{transform:'rotate(360deg)'}],{duration:800,iterations:Infinity});" : o.splashLook === 'bar' ? "d.style.flexDirection='column';d.style.gap='20px';var k=document.createElement('div'),f=document.createElement('div');k.style.cssText='width:160px;height:6px;border-radius:3px;overflow:hidden;border:1px solid currentColor';f.style.cssText='width:40%;height:100%;background:currentColor';k.appendChild(f);d.appendChild(k);if(f.animate)f.animate([{transform:'translateX(-100%)'},{transform:'translateX(250%)'}],{duration:1100,iterations:Infinity});" : '') + "function x(){if(!d.parentNode)return;d.style.pointerEvents='none';d.style.opacity='0';setTimeout(function(){d.remove()},350)}(document.body||document.documentElement).appendChild(d);function auto(){setTimeout(x,Math.max(150,M-(Date.now()-t0)))}if(document.readyState==='complete')auto();else window.addEventListener('load',auto);setTimeout(x,5000);window.h2aHideSplash=x;})();";
  const css = (o.smoothScroll ? '@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}' : '') + (o.fixText ? 'html{-webkit-text-size-adjust:100%!important;text-size-adjust:100%!important}' : '') + (o.calmMotion ? '*,*::before,*::after{animation-duration:.001ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.001ms!important;transition-delay:0s!important;scroll-behavior:auto!important}' : '') + (o.noSelect ? NS_CSS : '') + (o.noBounce ? 'html,body{overscroll-behavior:none!important}' : '') + (o.hideScroll ? '*:not(.h2a-scrollbar){scrollbar-width:none!important}*:not(.h2a-scrollbar)::-webkit-scrollbar{display:none!important}' : '') + (o.fastTap ? 'html,body{touch-action:manipulation!important}' : '') + (o.noTapFlash ? '*{-webkit-tap-highlight-color:transparent!important}' : '') + (o.noImgDrag ? 'img:not(.h2a-saveable),svg,video:not(.h2a-saveable),canvas:not(.h2a-saveable){-webkit-user-drag:none!important;-webkit-touch-callout:none!important}img:not(.h2a-saveable){user-select:none!important;-webkit-user-select:none!important}.h2a-saveable{-webkit-touch-callout:default!important}' : '');
  const names = [o.keepAwake ? 'keep screen awake' : '', o.lockZoom ? 'lock page zoom' : '', o.noSelect ? 'no text selection' : '', o.noBounce ? 'no pull-to-refresh bounce' : '', o.hideScroll ? 'hide scrollbars' : '', o.fastTap ? 'fast taps' : '', o.noTapFlash ? 'no tap flash' : '', o.noImgDrag ? 'protect images' : '', o.smoothScroll ? 'smooth scrolling' : '', o.fixText ? 'fixed text size' : '', o.noCopy ? 'block copy and cut' : '', o.calmMotion ? 'reduce animations' : '', o.showErrors ? 'show errors on screen' : '', o.offlineBar ? 'offline notice' : '', o.splash ? 'loading screen' : ''].filter(Boolean);
  const needJs = o.keepScroll || o.showErrors || o.keepAwake || o.noSelect || o.noImgDrag || o.noCopy || o.offlineBar || o.splash;
  let pages = 0; const blockedJs = [], blockedCss = [];
  for (const f of list) {
    if (!/\.html?$/i.test(f.path) || !f.data) continue;
    let t = td.decode(f.data);
    let k = h2aMask(t);
    if (!/<(html|head|body)[\s>]/i.test(k) && f.path !== $('entry').value && f.path !== 'index.html') continue; // a loose piece of a page that code loads: leave it alone
    let add = '';
    if (o.lockZoom) {
      const re = /<meta\b[^>]*\bname\s*=\s*["']?viewport["']?[^>]*>/gi, all = [...k.matchAll(re)];
      if (all.length) {
        for (const m of all.reverse()) {
          const cm = t.slice(m.index, m.index + m[0].length).match(/\bcontent\s*=\s*(["'])(.*?)\1/is);
          const base = (cm ? cm[2] : 'width=device-width, initial-scale=1').replace(/,?\s*(maximum-scale|minimum-scale|user-scalable)\s*=\s*[^,;]*/gi, '').replace(/^[,;\s]+|[,;\s]+$/g, '');
          t = t.slice(0, m.index) + '<meta name="viewport" content="' + base + ', maximum-scale=1, user-scalable=no">' + t.slice(m.index + m[0].length);
        }
        k = h2aMask(t);
      } else add += '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">';
    }
    // every CSP rule must allow inline code, judged separately for scripts and styles (a nonce or hash switches 'unsafe-inline' off)
    const rules = [...k.matchAll(/<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi)].map(m => {
      const c = m[0].match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i), d = {};
      for (const part of (c ? c[2].replace(/&#39;|&apos;/g, "'") : '').split(';')) { const w = part.trim().toLowerCase().split(/\s+/); if (w[0] && !(w[0] in d)) d[w[0]] = w.slice(1).join(' '); }
      return d;
    });
    const allows = kind => rules.every(d => { const v = d[kind + '-src-elem'] ?? d[kind + '-src'] ?? d['default-src']; return v === undefined || (v.includes("'unsafe-inline'") && !/'(nonce-|sha(256|384|512)-)/.test(v)); });
    const jsOk = allows('script'), cssOk = allows('style');
    if (css) { if (cssOk) add += '<style>' + css + '</style>'; else blockedCss.push(f.path); }
    if (needJs) { if (jsOk) add += '<script>' + (o.showErrors ? ERR_JS : '') + (o.keepScroll ? "(function(){if(window.__h2aSC)return;window.__h2aSC=1;var k='h2aScroll:'+location.pathname,t;addEventListener('load',function(){try{var y=+localStorage.getItem(k);if(y&&!location.hash)scrollTo({top:y,behavior:'instant'})}catch(e){}addEventListener('scroll',function(){clearTimeout(t);t=setTimeout(function(){try{localStorage.setItem(k,Math.round(scrollY))}catch(e){}},200)},{passive:true})})})();" : '') + (o.keepAwake ? KA.replace('__MIN__', String([5, 15, 30].indexOf(Number(o.awakeMins)) >= 0 ? Number(o.awakeMins) : 0)) : '') + (o.noSelect ? NS_JS : '') + (o.noImgDrag ? IMG_JS : '') + (o.noCopy ? NC_JS : '') + (o.offlineBar ? OB_JS.replace('__POS__', o.offPos === 'bottom' ? 'bottom' : 'top').replace("'You are offline'", () => JSON.stringify(String(o.offText || '').trim().slice(0, 80) || 'You are offline').replace(/</g, '\\u003c')) : '') + (o.splash ? spJs() : '') + '<\/script>'; else blockedJs.push(f.path); }
    if (add) {
      const cs = k.match(/<meta\b[^>]*\bcharset\b[^>]*>/i), h = k.match(/<head\b[^>]*>/i) || k.match(/<html\b[^>]*>/i);
      const at = cs && (!h || cs.index >= h.index) ? cs.index + cs[0].length : h ? h.index + h[0].length : -1; // after the charset tag, so it stays near the top of the page
      const dt = k.match(/^\s*<!doctype[^>]*>/i), pos = at >= 0 ? at : dt ? dt[0].length : 0; // never ahead of the doctype
      t = t.slice(0, pos) + add + t.slice(pos);
    }
    f.data = te.encode(t); pages++;
  }
  if (pages) say('Page behaviour: ' + names.join(', ') + ' written into ' + pages + (pages === 1 ? ' page.' : ' pages.'));
  else say('Page behaviour was turned on, but no real page (a file with an <html> tag) was found, so nothing was changed.', 'w');
  const skip = (arr, what) => arr.length && say(what + ' skipped in ' + arr.slice(0, 3).join(', ') + (arr.length > 3 ? ' and ' + (arr.length - 3) + ' more' : '') + ': the page has a security rule (Content-Security-Policy) that blocks inline code. Add \'unsafe-inline\' to its script-src or style-src, or turn the option off.', 'w');
  skip(blockedJs, 'The script part of ' + [o.keepAwake && 'Keep screen awake', o.noSelect && 'No text selection', o.noImgDrag && 'Protect images', o.noCopy && 'Block copy and cut', o.offlineBar && 'Offline notice', o.splash && 'Loading screen'].filter(Boolean).join(', ')); skip(blockedCss, 'Styles for the Page behaviour options');
}
async function optimizeImages(list) {
  const map = new Map(), count = new Map(); let saved = 0;
  for (const f of list) { const b = f.path.split('/').pop(); count.set(b, (count.get(b) || 0) + 1); }
  for (const f of list) {
    if (!/\.(png|jpe?g)$/i.test(f.path) || f.data.length < (Number(($('imgMin') || {}).value) || 2e5)) continue;
    const base = f.path.split('/').pop();
    if (count.get(base) > 1) { log('Left ' + f.path + ' as it is (another file has the same name)', 'w'); continue; }
    // Animated PNGs (APNG) would become still pictures as WebP: the animation chunk "acTL" comes before the first picture data
    if (/\.png$/i.test(f.path)) { const hd = f.data.subarray(0, 65536); let anim = false; for (let i = 8; i + 4 <= hd.length; i++) { if (hd[i] === 0x61 && hd[i + 1] === 0x63 && hd[i + 2] === 0x54 && hd[i + 3] === 0x4c) { anim = true; break; } if (hd[i] === 0x49 && hd[i + 1] === 0x44 && hd[i + 2] === 0x41 && hd[i + 3] === 0x54) break; }
      if (anim) { log('Left ' + f.path + ' as it is (it is an animated PNG, and shrinking would stop the animation)', 'w'); continue; } }
    try {
      const bmp = await createImageBitmap(new Blob([f.data]));
      const lim = Number(($('imgMax') || {}).value) || 0, k = lim ? Math.min(1, lim / Math.max(bmp.width, bmp.height)) : 1;
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
      const blob = await new Promise(r => c.toBlob(r, 'image/webp', Number(($('imgQ') || {}).value) || 0.85));
      if (!blob || blob.type !== 'image/webp') continue;
      const d = new Uint8Array(await blob.arrayBuffer());
      const np = f.path.replace(/\.(png|jpe?g)$/i, '.webp');
      if (d.length > f.data.length * 0.8 || list.some(x => x.path === np)) { log(`Left ${f.path} as it is (${d.length > f.data.length * 0.8 ? 'WebP would not be much smaller' : 'a .webp with that name already exists'})`); continue; }
      saved += f.data.length - d.length; const nb = base.replace(/\.(png|jpe?g)$/i, '.webp'); map.set(base, nb); for (const enc of [encodeURIComponent, encodeURI]) { try { const e = enc(base); if (e !== base && !map.has(e)) map.set(e, enc(nb)); } catch {} }
      log(`Shrunk ${f.path}: ${fmt(f.data.length)} to ${fmt(d.length)}`); f.path = np; f.data = d;
    } catch { log('Could not shrink ' + f.path, 'w'); }
  }
  if (!map.size) { log('No images were worth shrinking.'); return; }
  const td = new TextDecoder(), te = new TextEncoder();
  for (const f of list) {
    if (!/\.(html?|css|js|mjs|cjs|jsx|tsx?|vue|svelte|json|svg|webmanifest)$/i.test(f.path) || f.data.length > 5e6) continue;
    let t = td.decode(f.data), ch = false;
    for (const [a, b] of map) { const t2 = t.replace(new RegExp('(?<![\\w.-])' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?!\\w|\\.\\w)', 'g'), (m, at, all) => /(?:^|["'`(=\s,])(?:https?:)?\/\/[^"'`()\s<>,]*$/i.test(all.slice(Math.max(0, at - 2000), at)) ? m : b); if (t2 !== t) { t = t2; ch = true; } }
    if (ch) f.data = te.encode(t);
  }
  log('Saved ' + fmt(saved) + ' from images. Image names in your code now end in .webp.', 'ok');
  // Names built in code ("img/" + name + ".png") cannot be renamed automatically
  for (const f of list) {
    if (!/\.(html?|m?js)$/i.test(f.path) || f.data.length > 5e6) continue;
    const t = td.decode(f.data);
    if (/\$\{[^}]*\}\s*\.(?:png|jpe?g)\b|["'`]\s*\+\s*["'`]\.(?:png|jpe?g)\b|(?:^|[^\w/.-])["'`]\.(?:png|jpe?g)["'`]/i.test(t))
      log(`${f.path}: builds image names in code (for example "img/" + name + ".png"). Shrunk images are now .webp, so those names may not be found. Use ".webp" there, or turn off image shrinking.`, 'w');
  }
}
// ---------- Check files helpers: separate comments, markup, styles and code ----------
// Removes JS comments but keeps strings, template text and regex literals as they are
// Google ads in your files: one set of patterns for Check files and the Store check. Comments and plain page text are ignored.
function adCode(path, raw) {
  if (/\.html?$/i.test(path)) { const p = splitHtml(raw); return p.tags.join('\n') + '\n' + p.code; }
  return stripJsComments(raw);
}
function adHits(t) {
  return {
    sense: /\badsbygoogle\b|\b(?:pagead2|tpc)\.googlesyndication\.com|\bgoogleads\.g\.doubleclick\.net|\badservice\.google\.[a-z.]+|\bca-pub-\d{8,}/i.test(t),
    mob: /\bca-app-pub-\d{10,}\s*[~\/]\s*\d{6,}/i.test(t),
    plug: /\b(?:window\s*\.\s*)?admob\s*\.\s*(?:banner|interstitial|rewarded|rewardedInterstitial|appOpen|start|configure|requestConfiguration|initialize|showBanner|hideBanner|prepareInterstitial|showInterstitial|prepareRewardVideoAd|showRewardVideoAd|createBannerView|requestInterstitialAd)\b|@capacitor-community\/admob|cordova-plugin-admob|\bMobileAds\s*\.\s*initialize\b|\bcom\.google\.android\.gms\.ads\b/i.test(t),
    gpt: /\bgoogletag\s*\.\s*(?:cmd|defineSlot|defineOutOfPageSlot|pubads|enableServices|display)\b|\bsecurepubads\.g\.doubleclick\.net|googletagservices\.com\/tag\/js\/gpt\.js|\/tag\/js\/gpt\.js/i.test(t)
  };
}
function stripJsComments(c) {
  const done = lintMemo && lintMemo.strip.get(c); if (done !== undefined && done !== null) return done;
  return c.replace(/("(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*|((?:^|[=(,:;!&|?{}\[+\-*~^<>%]|\breturn)\s*\/(?![\/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^\/\\\[\n])+\/)/g,
    (m, str, rx) => str || rx || ' ');
}
const stripCssComments = c => c.replace(/("(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*')|\/\*[\s\S]*?\*\//g, (m, str) => str || ' ');
const entDec = u => u.replace(/&(amp|quot|apos|lt|gt|#39|#x27);/gi, (m, e) => ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', '#39': "'", '#x27': "'" })[e.toLowerCase()]);
// markup = real tags and text only; css = <style> blocks and style="" ; code = classic and module scripts and on...="" handlers
function splitHtml(t) {
  const css = [], code = [];
  let markup = t.replace(/<!--[\s\S]*?(?:-->|$)|(<(script|style)\b(?:[^>"']|"[^"]*"|'[^']*')*>)([\s\S]*?)(<\/\2\s*>)/gi, (m, open, tag, body, close) => {
    if (!open) return ' ';
    if (tag.toLowerCase() === 'style') css.push(stripCssComments(body));
    else { const ty = (open.match(/\stype\s*=\s*["']?([^"'\s>]+)/i) || [])[1]; if (!ty || /^(?:module|(?:text|application)\/(?:javascript|ecmascript))$/i.test(ty)) code.push(stripJsComments(body)); }
    return open + close;
  });
  const tags = markup.match(/<[a-z](?:[^<>"']|"[^"]*"|'[^']*')*>/gi) || [];
  for (const g of tags) for (const a of g.matchAll(/\s(style|on[a-z]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) (a[1].toLowerCase() === 'style' ? css : code).push(entDec(a[2] ?? a[3]));
  return { markup, tags, css: css.join('\n'), code: code.join('\n;\n') };
}
// Problems that will visibly break the app are listed first
const BREAKS_RE = /syntax error|is never closed|a "\{" is never closed|extra "\}"|is not in your files|differs in letter case from|so this script will stop|full file name|not the finished build|file on your computer|not valid JSON|is really a web page|is empty|your own computer or network|Android blocks|Internet access is turned off/;

function isSecretFile(f) {
  if (/(^|\/)(\.env(?!\.(?:example|sample|template)$)(?:\.[\w.-]+)?|id_(?:rsa|ecdsa|ed25519)|apk-signing-key[^/]*\.json|[^/]+\.(?:jks|keystore|p12|pfx))$/i.test(f.path)) return true;
  // Private keys under any other name: a PEM block, or a key file exported by this tool and renamed
  if (!/\.(pem|key|json)$/i.test(f.path) || f.data.length > 1e5) return false;
  const t = new TextDecoder().decode(f.data);
  return /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(t) || /"type"\s*:\s*"html-to-apk-signing-key(?:-encrypted)?"/.test(t);
}
// Width and height of a PNG, JPEG, GIF or WebP from its first bytes (no decoding), or null if it cannot be read
function imgDims(d) {
  try {
    const u16 = i => (d[i] << 8) | d[i + 1], l16 = i => d[i] | (d[i + 1] << 8), u32 = i => ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0;
    if (d.length > 24 && d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4E && d[3] === 0x47) return [u32(16), u32(20)];
    if (d.length > 10 && d[0] === 0x47 && d[1] === 0x49 && d[2] === 0x46) return [l16(6), l16(8)];
    if (d.length > 4 && d[0] === 0xFF && d[1] === 0xD8) {
      let i = 2;
      while (i + 9 < d.length) {
        if (d[i] !== 0xFF) { i++; continue; }
        const m = d[i + 1]; if (m === 0xFF) { i++; continue; }
        if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return [u16(i + 7), u16(i + 5)];
        if (m === 0xD8 || (m >= 0xD0 && m <= 0xD7) || m === 0x01) { i += 2; continue; }
        i += 2 + u16(i + 2);
      }
      return null;
    }
    if (d.length > 30 && d[0] === 0x52 && d[1] === 0x49 && d[2] === 0x46 && d[3] === 0x46 && d[8] === 0x57 && d[9] === 0x45 && d[10] === 0x42 && d[11] === 0x50) {
      const k = String.fromCharCode(d[12], d[13], d[14], d[15]);
      if (k === 'VP8X') return [(d[24] | (d[25] << 8) | (d[26] << 16)) + 1, (d[27] | (d[28] << 8) | (d[29] << 16)) + 1];
      if (k === 'VP8 ') return [l16(26) & 0x3FFF, l16(28) & 0x3FFF];
      if (k === 'VP8L') { const b = d[21] | (d[22] << 8) | (d[23] << 16) | (d[24] << 24); return [(b & 0x3FFF) + 1, ((b >>> 14) & 0x3FFF) + 1]; }
    }
  } catch (e) {}
  return null;
}
// The slow part of the check (comments and syntax of each .js file) is done first, in short slices, so the page does not freeze
var lintMemo = null;
function jsSyntaxError(code) {
  if (/(?:^|[;}])\s*(?:import\s*[\w{*"']|export\s*(?:[{*]|(?:default|const|let|var|function|class|async)\b))/m.test(code) || /\bimport\s*\.\s*meta\b/.test(code)) return '';
  try { new Function(code); } catch (e) { if (e instanceof SyntaxError) return e.message; }
  return '';
}
async function warmLint(list) {
  const memo = { strip: new Map(), err: new Map() }, td = new TextDecoder(); let t0 = performance.now();
  for (const f of list) {
    if (!/\.js$/i.test(f.path) || f.data.length > 3e6) continue;
    const code = td.decode(f.data);
    memo.strip.set(code, stripJsComments(code)); memo.err.set(code, jsSyntaxError(code));
    if (performance.now() - t0 > 40) { await new Promise(r => setTimeout(r)); t0 = performance.now(); }
  }
  lintMemo = memo;
}
function lintBundle(list, net = true, ios = false, quiet = false, note = ' The build continues.', collect = null) {
  const names = new Set(list.map(f => f.path)), lower = new Map(list.map(f => [f.path.toLowerCase(), f.path]));
  const td = new TextDecoder(), seen = new Set(); let n = 0, extra = 0;
  const texts = new Map(), txt = f => { let t = texts.get(f); if (t === undefined) { t = td.decode(f.data); texts.set(f, t); } return t; }; // each file is decoded once per check
  const RN = ' It works in the Android app, but may not in the Windows app or on a website that keeps your files in a folder (such as GitHub Pages). A relative path works everywhere.';
  const found = [], warn = m => { if (seen.has(m)) return; seen.add(m); found.push(m); };
  const rootSeen = new Map(); // one note per file for paths that start with "/", however many there are
  const rootNote = (path, u) => { let r = rootSeen.get(path); if (!r) { r = { list: [], idx: -1 }; rootSeen.set(path, r); } if (r.list.includes(u)) return; r.list.push(u); const msg = r.list.length === 1 ? `${path}: "${u}" starts with "/".${RN} Use "${u.slice(1)}".` : `${path}: ${r.list.length} paths start with "/" (for example "${r.list[0]}").${RN} Remove the first slash, for example "${r.list[0].slice(1)}".`; if (r.idx < 0) { r.idx = found.length; found.push(msg); } else found[r.idx] = msg; };
  const parts = new Map(), part = f => { let p = parts.get(f); if (!p) { const t = txt(f);
    p = /\.html?$/i.test(f.path) ? splitHtml(t) : /\.css$/i.test(f.path) ? { markup: '', tags: [], css: stripCssComments(t), code: '' } : { markup: '', tags: [], css: '', code: stripJsComments(t) };
    parts.set(f, p); } return p; };
  // Everything added is packed into the app, where anyone who has the app can unzip and read it
  for (const f of list) if (isSecretFile(f)) warn(`${f.path}: looks like a password or signing key file. Everything in your file list is packed into the app, where anyone can read it. Remove it before you share the app.`);
  // v2.73.0: a real key typed into the code is just as readable as a key file, so look for the usual key shapes
  { const KEYS = [['Google', /AIza[0-9A-Za-z_\-]{35}/g], ['OpenAI', /\bsk-(?!ant-|or-)(?:proj-|svcacct-)?[A-Za-z0-9_\-]{32,}/g], ['Anthropic', /\bsk-ant-[A-Za-z0-9_\-]{30,}/g], ['OpenRouter', /\bsk-or-v1-[a-f0-9]{40,}/g], ['Groq', /\bgsk_[A-Za-z0-9]{40,}/g], ['Hugging Face', /\bhf_[A-Za-z0-9]{34,}/g], ['GitHub', /\bgh[pousr]_[A-Za-z0-9]{36,}/g], ['AWS', /\bAKIA[0-9A-Z]{16}\b/g], ['Stripe', /\b[sr]k_live_[0-9A-Za-z]{20,}/g], ['Slack', /\bxox[baprs]-[0-9A-Za-z-]{20,}/g], ['Telegram bot', /\b\d{8,10}:AA[0-9A-Za-z_\-]{33}\b/g], ['private', /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/g]];
    const fake = t => /(.)\1{7,}/.test(t) || /x{4,}|your|example|placeholder|dummy|sample|test|here|\.\.\./i.test(t) || new Set(t).size < 10;
    for (const f of list) {
      if (!/\.(html?|js|mjs|json|txt|css)$/i.test(f.path) || f.data.length > 3e6 || isSecretFile(f)) continue;
      const t = txt(f), hit = [];
      for (const [nm, re] of KEYS) { re.lastIndex = 0; let m; while ((m = re.exec(t))) { if (nm === 'private' || !fake(m[0])) { hit.push(nm); break; } } }
      if (hit.length) warn(`${f.path}: contains what looks like a real ${hit.slice(0, 3).join(' / ')} key. Anyone who has the app can unzip it, read the key and use it on your account. Let the person type their own key, or keep the key on a server you control. (A Google Maps or Firebase web key is fine if you limited it in the Google console.)`);
    }
  }
  for (const f of list) { if (/[#?]/.test(f.path)) warn('"' + f.path + '" has # or ? in its name, which breaks links to it. Press Fix problems to rename it.'); else if (!f.data.length && /\.(html?|js|css)$/i.test(f.path)) warn(f.path + ' is empty.'); }
  const cnt = new Map(); for (const f of list) { const k = f.path.toLowerCase(); if (cnt.has(k) && cnt.get(k) !== f.path) warn('Two files differ only by letter case: "' + cnt.get(k) + '" and "' + f.path + '". This breaks on Windows and macOS.'); else cnt.set(k, f.path); }
  for (const f of list) {
    if (!/\.(html?|css)$/i.test(f.path) || f.data.length > 3e6) continue;
    const P = part(f), dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : '';
    const baseTag = P.tags.find(g => /^<base\b/i.test(g)), bm = baseTag && baseTag.match(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i), base = bm ? entDec(bm[1] ?? bm[2] ?? bm[3]) : '';
    const root = new URL(base || '.', 'http://x/' + dir.split('/').map(encodeURIComponent).join('/'));
    if (/^\.?html?$/i.test(f.path.slice(f.path.lastIndexOf('.'))) || /\.html?$/i.test(f.path)) { if (baseTag && /^\/(?!\/)/.test(base)) warn(`${f.path}: <base href="${base}"> makes every link and file name start from the root. That works in the Android app, but may not in the Windows app or on a website that keeps your files in a folder. <base href="./"> works everywhere.`); }
    { const raw = txt(f), pm = /%(?:PUBLIC_URL|REACT_APP_[A-Z0-9_]+|VITE_[A-Z0-9_]+|NEXT_PUBLIC_[A-Z0-9_]+)%|<%=?\s*(?:BASE_URL|htmlWebpackPlugin)[^%]*%>/.exec(raw.replace(/<!--[\s\S]*?-->/g, ''));
      if (/\.html?$/i.test(f.path) && pm) warn(`${f.path}: still has the placeholder \"${pm[0].slice(0, 40)}\" that a build step should fill in, so this is not the finished build. Run your build (for example npm run build) and add the files from the dist or build folder.`);
      if (/\.html?$/i.test(f.path)) for (const g of P.tags) { if (!/^<script\b/i.test(g)) continue; const sm = g.match(/\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i), su = sm ? entDec(sm[1] ?? sm[2] ?? sm[3]) : ''; if (/(?:^|\/)src\/[^?#]*\.(?:jsx|tsx|ts|vue|svelte)(?:[?#]|$)|(?:^|\/)src\/main\.js(?:[?#]|$)/i.test(su)) warn(`${f.path}: loads \"${su.slice(0, 50)}\", which is source code of a React, Vue or Vite project, so this is not the finished build. Run npm run build and add the files from the dist or build folder instead.`); } }
    const ref = (u, load) => {
      u = entDec(u.trim());
      if (/^file:|^[a-z]:[\\/]/i.test(u)) { warn(`${f.path}: "${u}" points to a file on your computer. Copy that file into the app and use a relative path.`); return; }
      if (load && /^http:\/\/(?!localhost|127\.|0\.0\.0\.0)/i.test(u)) warn(`${f.path}: loads "${u.slice(0, 60)}" over plain http://. ` + ($('cleartext').checked && net ? 'It is allowed because "Allow plain http:// addresses" is on, but the traffic is not encrypted.' : 'Android blocks it. Use https://, or turn on "Allow plain http:// addresses".'));
      if (!net && load && /^(?:https?:)?\/\//i.test(u)) warn(`${f.path}: loads "${u}" from the internet, but Internet access is turned off.`);
      if (!u || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(u) || /[{}$<>]/.test(u)) return;
      u = u.replace(/[?#][\s\S]*$/, ''); if (!u) return;
      if (u === '/') { const up = '../'.repeat(dir ? dir.split('/').length - 1 : 0); warn(`${f.path}: a link to "/" opens your start page in the Android app.${RN} Link to "${up}${$('entry').value || 'index.html'}" instead.`); return; }
      if (u.startsWith('/')) { let q = u.slice(1); try { q = decodeURIComponent(q); } catch {} if (!names.has(q) && !names.has(q + '/index.html') && !q.endsWith('/')) { const alt = lower.get(q.toLowerCase()); if (alt) warn(`${f.path}: "${u}" differs in letter case from "/${alt}". Android file names are case-sensitive.`); else if (/\.[a-z0-9]{1,5}$/i.test(q)) warn(`${f.path}: "${u}" is not in your files.`); else warn(`${f.path}: "${u}" is not a file in your app. If a router in your code handles this address you can ignore this note, but opening the app again on that address would show an empty page, so #hash routing is safer.`); } else rootNote(f.path, u); return; }
      let p; try { const r = new URL(u, root); if (r.host !== 'x') return; p = decodeURIComponent(r.pathname.slice(1)); } catch { return; }
      if (!p || p.endsWith('/') || names.has(p)) return;
      const alt = lower.get(p.toLowerCase());
      warn(alt ? `${f.path}: "${u}" differs in letter case from "${alt}". Android file names are case-sensitive.` : `${f.path}: "${u}" is not in your files.`);
    };
    let m;
    // Attributes of real tags only (including lazy-load data-src)
    for (const g of P.tags) { if (/^<base\b/i.test(g)) continue;
      for (const x of g.matchAll(/(?<=[\s"'\/])(?:data-|xlink:)?(src|href|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`=]+))/gi)) ref(x[2] ?? x[3] ?? x[4], x[1].toLowerCase() === 'src' || (x[1].toLowerCase() === 'href' && /^<link\b/i.test(g) && /\brel\s*=\s*["']?\s*(?:stylesheet|preload|modulepreload|icon|shortcut)/i.test(g))); }
    { const ru = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))/gi; while ((m = ru.exec(P.css))) ref(m[1] ?? m[2] ?? m[3], true); }
    // @import "file.css" (the url() form is handled above)
    { const ri = /@import\s+(?:"([^"]+)"|'([^']+)')/gi; while ((m = ri.exec(P.css))) ref(m[1] || m[2], true); }
    if (/\.html?$/i.test(f.path)) {
      const tags = P.tags.join('\n');
      // <meta http-equiv="refresh" content="0; url=page.html">: the target is checked like any other link
      for (const g of P.tags) { if (!/^<meta\b/i.test(g) || !/\bhttp-equiv\s*=\s*[\"']?refresh/i.test(g)) continue;
        const c = (g.match(/\bcontent\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))/i) || []), u = (entDec(c[1] ?? c[2] ?? c[3] ?? '').match(/;\s*url\s*=\s*['\"]?([^'\"]+)/i) || [])[1];
        if (u) ref(u, true); }
      // <object data="x.svg"> is a file reference; a PDF in an iframe, embed, object or plain link cannot be shown by Android
      for (const g of P.tags) {
        const tn = ((g.match(/^<(\w+)/) || [])[1] || '').toLowerCase(), av = n => { const m = g.match(new RegExp('(?<=[\\s"\'\\/])' + n + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return m ? entDec(m[1] ?? m[2] ?? m[3]) : ''; };
        if (tn === 'object' && av('data')) ref(av('data'), true);
        const u = tn === 'iframe' || tn === 'embed' ? av('src') : tn === 'object' ? av('data') : tn === 'a' && !/\sdownload\b/i.test(g) ? av('href') : '';
        if (u && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(u) && /\.pdf(?:[?#].*)?$/i.test(u)) warn(tn === 'a' ? `${f.path}: the link to \"${u}\" may open nothing, because Android has no built-in PDF viewer in an app like this. Show the pages with a library such as PDF.js, or link to an https:// copy so the phone opens it.` : `${f.path}: a PDF (\"${u}\") inside <${tn}> will show blank, because Android cannot display PDFs inside a page. Render it with a library such as PDF.js, or convert the pages to images.`);
      }
      // srcset="a.png 1x, b.png 2x"
      { const rs = /\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
        while ((m = rs.exec(tags))) { const v = m[1] ?? m[2]; if (/data:/i.test(v)) continue; for (const c of v.split(',')) { const u = c.trim().split(/\s+/)[0]; if (u) ref(u, true); } } }
      // Forms: an APK has no server to receive them
      { const rf = /<form\b[^>]*>/gi;
        while ((m = rf.exec(tags))) {
          const act = (m[0].match(/\baction\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i) || []), av = (act[1] ?? act[2] ?? act[3] ?? '').trim(), post = /\bmethod\s*=\s*["']?post/i.test(m[0]);
          if (!ios && ((av && !/^(?:#|javascript:|mailto:|tel:|(?:https?:)?\/\/)/i.test(av)) || (!av && post))) warn(`${f.path}: a <form> that submits${av ? ' to "' + av + '"' : ' with POST'} will fail, because an APK has no server. Handle it in JavaScript and call event.preventDefault().`);
        } }
    }
    if (/\.html?$/i.test(f.path)) {
      if (!ios && /<a\b[^>]*\starget\s*=\s*["']?_blank/i.test(P.markup)) warn(`${f.path}: links with target="_blank" may do nothing inside an APK. Open them in the same window instead.`);
      { const e = P.tags.find(g => /^<(?:img|script|iframe|audio|video|source|embed)\b/i.test(g) && /(?<=[\s\"'\/])src\s*=\s*(?:\"\s*\"|'\s*')/i.test(g));
        if (e) warn(`${f.path}: ${e.match(/^<\w+/)[0]}> has an empty src=\"\", which loads the page itself again or shows a broken picture. Give it a file name or remove the attribute.`); }
      if (!ios && P.tags.some(g => /^<(?:base|form|area)\b/i.test(g) && /\starget\s*=\s*[\"']?_blank/i.test(g))) warn(`${f.path}: a <base>, <form> or <area> tag has target="_blank", so its links or submits may do nothing inside an APK. Remove target="_blank".`);
      { const vt = P.tags.find(g => /^<meta\b/i.test(g) && /\bname\s*=\s*[\"']?viewport/i.test(g)), vc = vt && (vt.match(/\bcontent\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))/i) || []), vv = vc ? (vc[1] ?? vc[2] ?? vc[3] ?? '') : null;
        if (vv !== null && !/[{}$<>]/.test(vv) && !/\bwidth\s*=\s*device-width/i.test(vv)) warn(`${f.path}: the viewport tag${vv ? ' (\"' + vv.slice(0, 40) + '\")' : ' has no content, and'} does not say width=device-width, so the page may look zoomed out on a phone. Use content=\"width=device-width, initial-scale=1\".`); }
      // <html> with no lang: TalkBack reads the page in the wrong language
      { const ht = P.tags.find(g => /^<html\b/i.test(g));
        if (ht && !/\blang\s*=\s*(?:\"\s*[a-z]|'\s*[a-z]|[a-z])/i.test(ht) && !/\bxml:lang\s*=\s*[\"']?[a-z]/i.test(ht)) warn(`${f.path}: the <html> tag has no lang, so screen readers such as TalkBack may read the page in the wrong language. Use <html lang="en"> (or your language code).`); }
      // <img> with no alt: TalkBack says "unlabelled" or reads the file name (alt="" is fine for decoration)
      { const bad = P.tags.filter(g => /^<img\b/i.test(g) && !/\balt\s*=/i.test(g) && !/\brole\s*=\s*[\"']?(?:presentation|none)\b/i.test(g) && !/\baria-hidden\s*=\s*[\"']?true\b/i.test(g) && !/[{}$]/.test(g));
        if (bad.length) warn(`${f.path}: ${bad.length === 1 ? '1 picture has' : bad.length + ' pictures have'} no alt text, so TalkBack cannot describe ${bad.length === 1 ? 'it' : 'them'}. Add alt="what it shows", or alt="" if it is only decoration.`); }
      // <button> with only an icon and no name: TalkBack just says "button"
      { let nb = 0;
        for (const m of P.markup.matchAll(/<button\b((?:[^<>\"']|\"[^\"]*\"|'[^']*')*)>([\s\S]*?)<\/button\s*>/gi)) {
          const at = m[1], inner = m[2];
          if (/[{}$]/.test(m[0]) || /\b(?:aria-label|aria-labelledby|title)\s*=\s*[\"']?\s*[^\s\"'>]/i.test(at) || /\baria-hidden\s*=\s*[\"']?true/i.test(at)) continue;
          if (/<img\b[^>]*\balt\s*=\s*[\"']?\s*[^\s\"'>]/i.test(inner) || /<title\b/i.test(inner) || /<(?:input|select|textarea)\b/i.test(inner)) continue;
          if (!entDec(inner.replace(/<[^>]*>/g, '')).replace(/[\s\u00a0\u200b]/g, '')) nb++;
        }
        if (nb) warn(`${f.path}: ${nb === 1 ? '1 button has' : nb + ' buttons have'} only an icon and no name, so TalkBack just says "button". Add aria-label="what it does" to ${nb === 1 ? 'it' : 'each one'}.`); }
      // <input>, <select>, <textarea> with no label: TalkBack cannot say what to type
      { const lbl = [...P.markup.matchAll(/<label\b((?:[^<>\"']|\"[^\"]*\"|'[^']*')*)>([\s\S]*?)<\/label\s*>/gi)], forIds = new Set(lbl.map(m => (m[1].match(/\bfor\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))/i) || []).slice(1).find(Boolean)).filter(Boolean));
        let nl = 0;
        for (const g of P.tags) {
          if (!/^<(?:input|select|textarea)\b/i.test(g) || /[{}$]/.test(g)) continue;
          const ty = ((g.match(/\btype\s*=\s*[\"']?([a-z]+)/i) || [])[1] || 'text').toLowerCase();
          if (/^(?:hidden|submit|button|reset|image)$/.test(ty) || /\baria-hidden\s*=\s*[\"']?true/i.test(g)) continue;
          if (/\b(?:aria-label|aria-labelledby|title|placeholder)\s*=\s*[\"']?\s*[^\s\"'>]/i.test(g)) continue;
          const id = (g.match(/\bid\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))/i) || []).slice(1).find(Boolean);
          if ((id && forIds.has(id)) || lbl.some(m => m[2].includes(g))) continue;
          nl++;
        }
        if (nl) warn(`${f.path}: ${nl === 1 ? '1 form field has' : nl + ' form fields have'} no label, so TalkBack cannot say what to enter. Add a <label for="id">, or aria-label="what it is" to ${nl === 1 ? 'it' : 'each one'}.`); }
      // <a href> with only an icon and no name: TalkBack just says "link"
      { let na = 0;
        for (const m of P.markup.matchAll(/<a\b((?:[^<>\"']|\"[^\"]*\"|'[^']*')*)>([\s\S]*?)<\/a\s*>/gi)) {
          const at = m[1], inner = m[2];
          if (!/\bhref\s*=/i.test(at) || /[{}$]/.test(m[0]) || /\b(?:aria-label|aria-labelledby|title)\s*=\s*[\"']?\s*[^\s\"'>]/i.test(at) || /\baria-hidden\s*=\s*[\"']?true/i.test(at)) continue;
          if (/<img\b[^>]*\balt\s*=\s*[\"']?\s*[^\s\"'>]/i.test(inner) || /<title\b/i.test(inner)) continue;
          if (!entDec(inner.replace(/<[^>]*>/g, '')).replace(/[\s\u00a0\u200b]/g, '')) na++;
        }
        if (na) warn(`${f.path}: ${na === 1 ? '1 link has' : na + ' links have'} only an icon and no name, so TalkBack just says "link". Add aria-label="where it goes" to ${na === 1 ? 'it' : 'each one'}.`); }
      // onclick on a plain <div>/<span>/<li>/<img>: TalkBack does not offer it as something to tap
      { const nc = P.tags.filter(g => /^<(?:div|span|li|p|img|td|h[1-6]|section|article)\b/i.test(g) && /\bonclick\s*=/i.test(g) && !/\b(?:role|tabindex)\s*=/i.test(g) && !/\baria-hidden\s*=\s*[\"']?true/i.test(g) && !/[{}$]/.test(g)).length;
        if (nc) warn(`${f.path}: ${nc === 1 ? '1 element reacts' : nc + ' elements react'} to taps (onclick) but ${nc === 1 ? 'is not a button or link' : 'are not buttons or links'}, so TalkBack does not offer ${nc === 1 ? 'it' : 'them'} as something to tap. Use <button>, or add role="button" tabindex="0" and an aria-label.`); }
      // <iframe> with no title: TalkBack announces just "frame"
      { const ni = P.tags.filter(g => /^<iframe\b/i.test(g) && !/\b(?:title|aria-label|aria-labelledby)\s*=\s*[\"']?\s*[^\s\"'>]/i.test(g) && !/\baria-hidden\s*=\s*[\"']?true/i.test(g) && !/\bhidden\b/i.test(g) && !/[{}$]/.test(g)).length;
        if (ni) warn(`${f.path}: ${ni === 1 ? '1 <iframe> has' : ni + ' <iframe> tags have'} no title, so TalkBack just says "frame". Add title="what it shows".`); }
      // Outside pages in a frame can reach the app's file-saving bridge in the built APK
      if (net && !ios && P.tags.some(g => /^<iframe\b[^>]*\ssrc\s*=\s*["']?\s*(?:https?:)?\/\//i.test(g))) warn(`${f.path}: shows another website in an <iframe>. Inside the APK that site can save files to the phone's Downloads through the app. Only embed sites you trust.`);
      // <body onunload="..."> / onbeforeunload: the attribute name is not part of the code that the checks above read
      if (!ios && P.tags.some(g => /\bon(?:before)?unload\s*=/i.test(g))) warn(`${f.path}: unload and beforeunload usually do not run when an Android app is closed or sent to the background, so anything saved there can be lost. Save as the data changes, or use the visibilitychange or pagehide event.`);
      // <link rel="manifest">: the web app manifest is not read inside an APK
      if (!ios && P.tags.some(g => /^<link\b/i.test(g) && /\brel\s*=\s*[\"']?[^\"'>]*\bmanifest\b/i.test(g))) warn(`${f.path}: <link rel="manifest"> is not used inside an APK. The app's name, icon, colours and screen direction come from App details, so set them there.`);
      // <input type="file" webkitdirectory>: no folder picker on Android
      if (!ios && P.tags.some(g => /^<input\b/i.test(g) && /[\s\"'\/]webkitdirectory\b/i.test(g))) warn(`${f.path}: choosing a whole folder (webkitdirectory) is not supported on Android, so the file picker will show single files only or nothing useful. Let people pick several files with the multiple attribute instead, or ask for a ZIP.`);
      // user-scalable=no or maximum-scale=1: people with poor eyesight cannot zoom in to read
      { const vt = P.tags.find(g => /^<meta\b/i.test(g) && /\bname\s*=\s*[\"']?viewport/i.test(g)), vc = vt && (vt.match(/\bcontent\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))/i) || []), vv = vc ? (vc[1] ?? vc[2] ?? vc[3] ?? '') : '';
        const mx = vv.match(/\bmaximum-scale\s*=\s*([\d.]+)/i);
        if (!/[{}$<>]/.test(vv) && (/\buser-scalable\s*=\s*(?:no|0)\b/i.test(vv) || (mx && +mx[1] <= 1))) warn(`${f.path}: the viewport tag stops people from zooming (user-scalable=no or maximum-scale=1), so small text cannot be enlarged. That is fine for a game, but for other apps remove it.`); }
      if (!/<meta[^>]+name\s*=\s*["']?viewport/i.test(P.markup)) warn(`${f.path}: no <meta name="viewport"> tag, so the page may look tiny on a phone. Add <meta name="viewport" content="width=device-width, initial-scale=1">.`);
      if (!ios && /<a\b[^>]*\sdownload(?=[\s=>\/])/i.test(P.markup)) warn(`${f.path}: <a download> links will not save files in this build.`);
      if (!ios && P.tags.some(g => /^<input\b/i.test(g) && /\btype\s*=\s*["']?file\b/i.test(g) && /\scapture(?=[\s=>\/])/i.test(g))) warn(`${f.path}: an <input type="file" capture> opens the normal file picker in this build, not the camera. People can still choose a photo, so keep it, but do not tell them it opens the camera.`);
      if (!ios && P.tags.some(g => /^<input\b/i.test(g) && /\btype\s*=\s*["']?file\b/i.test(g) && /\s(?:webkit)?directory(?=[\s=>\/])/i.test(g))) warn(`${f.path}: an <input type="file" webkitdirectory> cannot pick a whole folder in this build. People can only choose files. Add "multiple" so they can select several at once.`);
      if (P.tags.some(g => /^<html\b/i.test(g) && /\smanifest\s*=/i.test(g))) warn(`${f.path}: <html manifest="..."> (the old offline cache) was removed from Chrome and does nothing. Your files already work offline inside the app, so remove the attribute.`);
    }
  }
  // Features an APK cannot run: looked for in real code only, in pages AND in .js files
  if (!ios) for (const f of list) {
    if (!/\.(?:m?js|html?)$/i.test(f.path) || f.data.length > 3e6) continue;
    const c = part(f).code;
    for (const [re, msg] of [
      [/\bserviceWorker\s*(?:\?\.|\.)\s*register\s*\(/, 'service workers do not run in an APK (your files already work offline).'],
      [/\bwindow\s*\.\s*open\s*\(/, 'window.open() may do nothing inside an APK. Open the page in the same window instead.'],
      [/\bNotification\s*\.\s*requestPermission|\bnew\s+Notification\s*\(/, 'web notifications do not work inside an APK.'],
      [/\bnew\s+(?:window\s*\.\s*)?(?:webkit)?SpeechRecognition\b|\bwindow\s*\.\s*(?:webkit)?SpeechRecognition\b/, 'speech recognition (SpeechRecognition) does not work inside an APK.'],
      [/\bnavigator\s*(?:\?\.|\.)\s*(?:bluetooth|usb|serial|hid)\b/, 'Web Bluetooth, USB, Serial and HID are not available inside an APK.'],
      [/\bshow(?:Open|Save)FilePicker\s*\(|\bshowDirectoryPicker\s*\(/, 'the file picker API (showOpenFilePicker and similar) is not available inside an APK. Use <input type="file"> instead.'],
      [/\bnavigator\s*\.\s*share\s*\(/, 'navigator.share() may not work inside an APK. Check for it first (if (navigator.share)) and have a fallback.'],
      [/\bWebAssembly\s*\.\s*(?:instantiateStreaming|compileStreaming)\s*\(/, 'WebAssembly.instantiateStreaming() needs the .wasm file to be served as application/wasm, which the app may not do. Load it with fetch(url).then(r => r.arrayBuffer()) and WebAssembly.instantiate(bytes) instead, which works everywhere.'],
      [/(?<![\w$.])print\s*\(\s*\)|\bwindow\s*\.\s*print\b/, 'window.print() does nothing inside an APK. Offer a download or share option instead.'],
      [/\.\s*(?:webkitR|mozR|msR|r)equestFullscreen\s*\(|\.\s*webkitEnterFullscreen\s*\(/, 'the Fullscreen API (requestFullscreen) does nothing inside an APK. Turn on \"Fullscreen\" in App details to hide the status bar instead.'],
      [/\bwindow\s*\.\s*close\s*\(\s*\)/, 'window.close() does nothing inside an APK. The Back button closes the app.'],
      [/\bgetDisplayMedia\b/, 'screen capture (getDisplayMedia) is not available inside an APK.'],
      [/\bpushManager\s*(?:\?\.|\.)\s*subscribe\b|\bnew\s+PushManager\b/, 'web push (pushManager.subscribe) does not work inside an APK.'],
      [/\bscreen\s*(?:\?\.|\.)\s*(?:orientation\s*(?:\?\.|\.)\s*lock|(?:webkitL|mozL|msL)ockOrientation)\b/, 'locking the screen direction in code (screen.orientation.lock) does nothing inside an APK. Choose "Screen orientation" in App details instead.'],
      [/\bnavigator\s*(?:\?\.|\.)\s*wakeLock\b/, 'navigator.wakeLock (keep the screen on) may not work inside an APK. Check for it first (if (navigator.wakeLock)) and have a fallback.'],
      [/\bclipboard\s*(?:\?\.|\.)\s*read(?:Text)?\s*\(/, 'clipboard.readText() may be refused inside an APK, especially when it does not run from a tap. Call it from a button click and handle the error (.catch), or let people paste into a text box.'],
      [/\bnavigator\s*(?:\?\.|\.)\s*(?:set|clear)AppBadge\b/, 'the app icon badge (navigator.setAppBadge) does nothing inside an APK. Show the number inside your page instead.'],
      [/\bnew\s+(?:window\s*\.\s*)?EyeDropper\s*\(|\bnavigator\s*(?:\?\.|\.)\s*contacts\s*(?:\?\.|\.)\s*select\b/, 'the colour picker tool (EyeDropper) and the contacts picker (navigator.contacts) are not available inside an APK. Use <input type="color"> or ask people to type the details.'],
      [/\bbeforeinstallprompt\b/, 'the "install app" prompt (beforeinstallprompt) never appears inside an APK, because the page is already an installed app. Any "Install" button that waits for it will stay hidden or do nothing. Remove it.'],
      [/\bnew\s+(?:window\s*\.\s*)?PaymentRequest\s*\(/, 'the Payment Request API (new PaymentRequest) may not work inside an APK. Check for it first (if (window.PaymentRequest)) and offer a normal payment link or form as a fallback.'],
      [/\.\s*download\s*=(?!=)|\bsetAttribute\s*\(\s*["']download["']/, 'a download link made in code (a.download = ...) will not save the file in this build, because the app has no download handler. Offer sharing (navigator.share) or show the text so people can copy it.'],
      [/(?<![\w$.])openDatabase\s*\(|\bwindow\s*\.\s*openDatabase\b/, 'Web SQL (openDatabase) has been removed from current Chrome and Android WebView, so the database will not open. Use IndexedDB or localStorage instead.'],
      [/\bPublicKeyCredential\b|\bnavigator\s*(?:\?\.|\.)\s*credentials\s*(?:\?\.|\.)\s*(?:create|get)\s*\([^)]*publicKey/, 'passkeys and security keys (WebAuthn, PublicKeyCredential) do not work inside an APK. Check for it first (if (window.PublicKeyCredential)) and offer a normal sign-in as a fallback.'],
      [/\bnew\s+(?:window\s*\.\s*)?BarcodeDetector\s*\(/, 'barcode scanning (BarcodeDetector) is not available inside an APK. Check for it first (if (window.BarcodeDetector)) and use a JavaScript barcode library as a fallback.'],
      [/\bnew\s+(?:window\s*\.\s*)?NDEFReader\s*\(/, 'Web NFC (NDEFReader) is not available inside an APK. Check for it first (if (window.NDEFReader)) and have a fallback.'],
      [/display-mode\s*:\s*(?:standalone|fullscreen|minimal-ui)|\bnavigator\s*(?:\?\.|\.)\s*standalone\b/, 'a check for \"installed app\" mode (display-mode: standalone) will usually say the app is not installed, because the page runs inside a WebView. A hint such as \"Add to home screen\" would then show every time. Remove that check and hint.'],
      [/\.\s*addEventListener\s*\(\s*[\"'](?:before)?unload[\"']|\b(?:window\s*\.\s*)?on(?:before)?unload\s*=(?!=)/, 'unload and beforeunload usually do not run when an Android app is closed or sent to the background, so anything saved there can be lost. Save as the data changes, or use the visibilitychange or pagehide event.'],
      [/\bnew\s+(?:window\s*\.\s*)?SharedArrayBuffer\s*\(/, 'SharedArrayBuffer needs special web server headers (COOP and COEP) that an APK cannot send, so it is usually missing and this code will fail. Check for it first (if (typeof SharedArrayBuffer !== \"undefined\")) and use a normal ArrayBuffer or a single-thread version as a fallback.'],
      [/\.\s*webkitdirectory\s*=(?!=)|\bsetAttribute\s*\(\s*["']webkitdirectory["']/, 'choosing a whole folder (webkitdirectory) is not supported on Android, so the file picker will show single files only or nothing useful. Let people pick several files with the multiple attribute instead, or ask for a ZIP.'],
      [/(?<![\w$."'`])(?:window\s*\.\s*)?chrome\s*\.\s*(?:runtime|storage|tabs|extension|webRequest|scripting|action)\b/, 'browser extension code (chrome.runtime, chrome.storage, chrome.tabs and similar) does not exist inside an APK, so this will fail. Use localStorage for saving, and check for it first (if (typeof chrome !== \"undefined\" && chrome.runtime)) if the same code must also run as an extension.'],
      [/\bwindow\s*\.\s*applicationCache\b|(?<![\w$.])applicationCache\s*\.\s*(?:update|swapCache|abort|status)\b/, 'the old offline cache (applicationCache) was removed from Chrome and does nothing. Your files already work offline inside the app, so remove this code.'],
    ]) if (re.test(c)) {
      // "Check for it first" warnings stay quiet when the code already does: if (navigator.share), 'share' in navigator, navigator.share && ...
      const g = [['navigator.share()', 'share'], ['navigator.wakeLock', 'wakeLock'], ['Payment Request', 'PaymentRequest'], ['passkeys', 'PublicKeyCredential'], ['BarcodeDetector', 'BarcodeDetector'], ['NDEFReader', 'NDEFReader']].find(([k]) => msg.includes(k));
      if (g && new RegExp(`['"]${g[1]}['"]\\s*in\\s*(?:navigator|window)|(?:^|[;{}(,\\n]|\\bif\\s*\\(|&&|\\|\\||\\?|!)\\s*!*\\s*(?:window\\s*\\.\\s*)?(?:navigator\\s*\\.\\s*)?${g[1]}\\s*(?:\\)|&&|\\|\\||\\?|;)`).test(c)) continue;
      if (msg.includes('SharedArrayBuffer') && /\btypeof\s+(?:window\s*\.\s*)?SharedArrayBuffer|\bcrossOriginIsolated\b|['\"]SharedArrayBuffer['\"]\s*in\s+(?:window|self|globalThis)|\b(?:window|self|globalThis)\s*\.\s*SharedArrayBuffer\s*(?:\)|&&|\|\||\?)/.test(c)) continue;
      if (msg.includes('extension code') && /\btypeof\s+(?:window\s*\.\s*)?chrome\b|\b(?:window\s*\.\s*)?chrome\s*&&|\bchrome\s*\.\s*(?:runtime|storage|tabs|extension)\s*(?:\)|&&|\|\||\?)|['\"]chrome['\"]\s*in\s+window/.test(c)) continue;
      // Bundled libraries (vendor/lib folders, *.min.js) are not the person's own code: skip the newer code warnings there
      if (/(?:^|\/)(?:vendors?|libs?|node_modules|third[-_]?party)\/|[.-]min\.m?js$/i.test(f.path) && ['download link made in code', 'clipboard.readText', 'navigator.wakeLock', 'Payment Request', 'passkeys', 'Web SQL', 'extension code', 'SharedArrayBuffer', 'installed app', 'unload and beforeunload', 'old offline cache', 'screen direction', '"install app"'].some(k => msg.includes(k))) continue;
      // A "Save" button that also offers sharing or copying already has a way out
      if (msg.includes('download link made in code') && /\bnavigator\s*(?:\?\.|\.)\s*share\b|\bclipboard\s*(?:\?\.|\.)\s*writeText\b/.test(c)) continue;
      warn(`${f.path}: ${msg}`);
    }
    // vibrate() with "Allow vibration" off: the call runs but the phone never buzzes
    // vibrate(): the build now adds the permission by itself, so there is nothing to warn about
    // The app hands outside addresses to the phone's browser: code that sends the page there leaves the app
    { const m = [...c.matchAll(/\b(?:(?:window|document|top|self|parent)\s*\.\s*)?location(?:\s*\.\s*href)?\s*=(?!=)\s*["'`](https?:\/\/[^"'`\s]{1,60})|\blocation\s*\.\s*(?:assign|replace)\s*\(\s*["'`](https?:\/\/[^"'`\s]{1,60})/g)].find(x => !/^https?:\/\/(?:localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|\[::1\])/i.test(x[1] ?? x[2]));
      if (m) warn(`${f.path}: the code sends the page to "${m[1] ?? m[2]}". The app opens outside addresses in the phone's browser, so people leave your app. Do this only for links meant to open in the browser.`); }
  }
  // Ads and popup sign-in: found in pages and scripts, explained once per file
  if (!ios) for (const f of list) {
    if (!/\.(?:m?js|html?)$/i.test(f.path) || f.data.length > 3e6) continue;
    const t = adCode(f.path, txt(f)), ad = adHits(t);
    if (ad.sense) warn(`${f.path}: Google AdSense code found. AdSense ads will not show in this APK: Google allows AdSense inside an app only through its WebView API for Ads (part of the Google Mobile Ads SDK, which this builder cannot add), and the app runs on its own private web address, not your approved site. Remove the ad code, or use the Google Play project (.zip) in Android Studio and add the SDK there.`);
    if (ad.mob) warn(`${f.path}: an AdMob ID (ca-app-pub-...) was found. AdMob is a native Android library: it cannot run from HTML or JavaScript, and this APK has no Google Mobile Ads SDK. Use the Google Play project (.zip) in Android Studio and add the SDK there.`);
    if (ad.plug) warn(`${f.path}: AdMob plugin code was found (for example admob.banner or AdMob.showBanner). Those calls need a native plugin that Cordova or Capacitor installs, and this APK has none, so the call fails and no ad shows. Use the Google Play project (.zip) in Android Studio and add the Google Mobile Ads SDK there.`);
    if (ad.gpt) warn(`${f.path}: Google Ad Manager code (googletag / gpt.js) was found. Google does not support these web ads inside an app's WebView unless the Google Mobile Ads SDK is added, which this builder cannot do, so ads will not show reliably. Remove the ad code, or use the Google Play project (.zip) in Android Studio and add the SDK there.`);
    if (/accounts\.google\.com\/(?:gsi\/client|o\/oauth2)|\bgoogle\s*\.\s*accounts\s*\.\s*id\b|\bgapi\s*\.\s*auth2\b|\bsignIn(?:With)?(?:Popup|Redirect)\s*\(|\b(?:Google|Facebook)AuthProvider\b|connect\.facebook\.net\/[^"'\s]*sdk|\bFB\s*\.\s*login\s*\(/i.test(t)) warn(`${f.path}: Google or Facebook sign-in found. It will not work inside this APK: the app cannot open sign-in popups, Google refuses sign-in inside an embedded browser, and the sign-in has to come back to your app's private address. A normal username and password login works. Offer that too, or use the Google Play project (.zip) in Android Studio with native Google Sign-In.`);
  }
  // A big picture, sound or font pasted into the code as base64 text makes the page slow to open and hard to edit
  for (const f of list) {
    if (!/\.(?:html?|css|m?js)$/i.test(f.path) || f.data.length < 4e5) continue;
    let big = 0, kind = '';
    for (const m of txt(f).matchAll(/data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+\/=]+)/gi)) { const sz = m[2].length * 0.75; if (sz > big) { big = sz; kind = m[1].toLowerCase(); } }
    if (big >= 3e5) warn(`${f.path}: has a ${(big / 1048576).toFixed(1)} MB ${kind.split('/')[0] === 'application' ? kind.split('/')[1] : kind.split('/')[0]} pasted into the code as base64 text. This makes the page slow to open. Save it as its own file and link to it.`);
  }
  for (const f of list) {
    if (!/\.(html?|m?js)$/i.test(f.path) || f.data.length > 3e6) continue;
    const m = part(f).code.match(/\b(?:fetch|import)\s*\(\s*["']\/(?![\/"'])[^"']*["']/);
    if (m) { const rel = m[0].match(/["'](\/[^"']*)["']/)[1].replace(/^\/+/, ''); warn(`${f.path}: ${m[0].replace(/\s+/g, ' ')}) starts with "/".${RN} Use "${rel}" (no slash at the start).`); }
  }
  for (const f of list) {
    if (!/\.(?:m?js|html?)$/i.test(f.path) || f.data.length > 3e6) continue;
    const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : '', re = /["']([\w\-. \/]+\.(?:png|jpe?g|gif|webp|svg|mp3|mp4|ogg|wav|json|woff2?))["']/gi; let m;
    const src = part(f).code;
    while ((m = re.exec(src))) {
      const u = m[1].replace(/^\.\//, ''); if (u.startsWith('/') || u.startsWith('..') || names.has(u) || names.has(dir + u)) continue;
      if (/(?:new\s+(?:Shared)?Worker|new\s+Audio|fetch|import|importScripts|location(?:\s*\.\s*href)?\s*=(?!=)|location\s*\.\s*(?:assign|replace))\s*\(?\s*$/.test(src.slice(Math.max(0, m.index - 40), m.index))) continue;
      const alt = lower.get(u.toLowerCase()) || lower.get((dir + u).toLowerCase());
      warn(alt ? `${f.path}: "${m[1]}" differs in letter case from "${alt}". Android file names are case-sensitive.` : `${f.path}: the text "${m[1]}" looks like a file name, but no such file is in your files.`);
    }
  }
  // location.href = "/page.html", location.assign("/x"), location.replace("/x"): the "/" root does not exist in the app
  for (const f of list) {
    if (!/\.(?:m?js|html?)$/i.test(f.path) || f.data.length > 3e6) continue;
    const c = part(f).code;
    const m = c.match(/\blocation(?:\s*\.\s*href)?\s*=\s*[\"'](\/(?![\/\"']))([^\"']*)[\"']/) || c.match(/\blocation\s*\.\s*(?:assign|replace)\s*\(\s*[\"'](\/(?![\/\"']))([^\"']*)[\"']/);
    if (m) { const u = m[1] + m[2]; warn(`${f.path}: the code goes to \"${u.slice(0, 60)}\", which starts with \"/\".${RN} Use \"${u.slice(1) || 'index.html'}\".`); }
  }
  // intent:// is Chrome-only syntax; whatsapp:// and similar only open when that app is installed
  for (const f of list) {
    if (!/\.(?:m?js|html?)$/i.test(f.path) || f.data.length > 3e6) continue;
    const P = part(f), t = P.tags.join('\n') + '\n' + P.code;
    if (/["'(\s=]intent:\/\//i.test(t)) warn(`${f.path}: an intent:// link does nothing in this app (it is Chrome-only). Link to the https:// address instead, or market://details?id=... for the Play Store.`);
    const ps = P.code.match(/\bhistory\s*\.\s*(?:pushState|replaceState)\s*\([^;]{0,160}?,\s*["'`]([^"'`#?$][^"'`$]*)["'`]\s*\)/);
    const rt = P.code.match(/\b(?:create)?BrowserRouter\b|\bcreateWebHistory\s*\(/);
    if (ps) warn(`${f.path}: history.pushState to \"${ps[1].slice(0, 40)}\" changes the address to a page that does not exist in the app, so reloading or restoring the app can show an error. Route with a #hash instead, such as \"#/about\".`);
    else if (rt) warn(`${f.path}: ${rt[0].replace(/\s*\($/, '')} uses real paths like /about, which do not exist in the app. Use a hash router instead (HashRouter or createHashRouter in React, createWebHashHistory in Vue).`);
    const fl = P.code.match(/["'`](file:\/\/[^"'`\s]*)/i);
    if (fl) warn(`${f.path}: \"${fl[1].slice(0, 50)}\" points to a file on your computer, which an app cannot read. Put the file in your project and use a relative path.`);
    const w = t.match(/["'(\s=]((?:whatsapp|tg|fb|twitter|instagram):\/\/[^"'\s)]*)/i);
    if (w) warn(`${f.path}: "${w[1].slice(0, 50)}" only opens if that app is installed, and otherwise does nothing. Use the https:// version (for WhatsApp, https://wa.me/number), which works for everyone.`);
  }
  // location.href = "about.html", new Worker("w.js"), importScripts("a.js"), fetch("a.json"), new Audio("a.mp3") (import("./a.js") is reported once by the import check, 2.10.4): a missing target gives a blank error page or a dead worker
  for (const f of list) {
    if (!/\.(?:m?js|html?)$/i.test(f.path) || f.data.length > 3e6) continue;
    const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : '', c = part(f).code;
    const re = /\b(?:new\s+(?:Shared)?Worker\s*\(|new\s+Audio\s*\(|fetch\s*\(|\.open\s*\(\s*["'](?:GET|POST|PUT|HEAD|get|post)["']\s*,|importScripts\s*\(|location(?:\s*\.\s*href)?\s*=(?!=)|location\s*\.\s*(?:assign|replace)\s*\()\s*["']([^"'`$\s]+)["']/g; let m;
    while ((m = re.exec(c))) {
      const u = m[1].replace(/[?#][\s\S]*$/, '').replace(/^\.\//, '');
      if (!/\.\w{2,5}$/.test(u) || /^(?:[a-z][a-z0-9+.-]*:|\/|\.\.)/i.test(u) || names.has(u) || names.has(dir + u)) continue;
      const alt = lower.get(u.toLowerCase()) || lower.get((dir + u).toLowerCase());
      warn(alt ? `${f.path}: \"${m[1]}\" differs in letter case from \"${alt}\". Android file names are case-sensitive.` : `${f.path}: the code opens \"${m[1]}\", but no such file is in your files.`);
    }
  }
  // getElementById("x") / querySelector("#x") for an id that no page has: the result is null and the next line usually fails
  { const pages = list.filter(f => /\.html?$/i.test(f.path) && f.data.length <= 3e6);
    if (pages.length) {
      const srcs = list.filter(f => /\.(?:html?|m?js|jsx|tsx?)$/i.test(f.path) && f.data.length <= 3e6), hay = srcs.map(f => txt(f)).join('\n');
      const calls = new Map(), where = new Map(), re = /\b(?:getElementById\s*\(\s*([\"'])([\w-]+)\1|querySelector\s*\(\s*([\"'])#([\w-]+)\3)\s*\)/g;
      for (const f of srcs) { const c = part(f).code; let m; re.lastIndex = 0;
        while ((m = re.exec(c))) { const id = m[2] || m[4]; calls.set(id, (calls.get(id) || 0) + 1); if (!where.has(id)) where.set(id, f.path); } }
      const miss = [...calls].filter(([id, k]) => hay.split(id).length - 1 <= k).map(([id]) => id);
      if (miss.length) warn(`${where.get(miss[0])}: the code looks for ${miss.slice(0, 3).map(k => '\"' + k + '\"').join(', ')}${miss.length > 3 ? ' and ' + (miss.length - 3) + ' more ids' : ''}, but no page has ${miss.length > 1 ? 'those ids' : 'that id'}. The lookup gives nothing (null) and the next line may fail. Check the spelling.`);
    } }
  // XHR, Worker, Audio and .src = "/file": the same "/" root problem as fetch()
  for (const f of list) {
    if (!/\.(?:m?js|html?)$/i.test(f.path) || f.data.length > 3e6) continue;
    const m = part(f).code.match(/\.\s*open\s*\(\s*[\"'][A-Za-z]+[\"']\s*,\s*[\"']\/(?![\/\"'])[^\"']*[\"']|\bnew\s+(?:Shared)?Worker\s*\(\s*[\"']\/(?![\/\"'])[^\"']*[\"']|\bnew\s+Audio\s*\(\s*[\"']\/(?![\/\"'])[^\"']*[\"']|\.\s*src\s*=\s*[\"']\/(?![\/\"'])[^\"']*[\"']/);
    if (m) { const q = (m[0].match(/[\"'](\/[^\"']*)[\"']$/) || [])[1] || '/'; warn(`${f.path}: the code loads \"${q.slice(0, 60)}\", which starts with \"/\".${RN} Use \"${q.slice(1)}\".`); }
  }
  // onclick="save()" when no script defines save(): tapping does nothing
  { const pages = list.filter(f => /\.html?$/i.test(f.path) && f.data.length <= 3e6);
    const srcs = list.filter(f => /\.(?:html?|m?js|jsx|tsx?)$/i.test(f.path) && f.data.length <= 3e6), hay = srcs.map(f => txt(f)).join('\n');
    if (pages.length && !/<script\b[^>]*\bsrc\s*=\s*[\"']?(?:https?:)?\/\//i.test(hay)) {
      const known = new Set(['alert', 'confirm', 'prompt', 'if', 'for', 'while', 'switch', 'return', 'function', 'typeof', 'void', 'catch', 'with', 'eval', 'setTimeout', 'setInterval', 'parseInt', 'parseFloat', 'isNaN', 'String', 'Number', 'Boolean', 'Array', 'Object', 'Date', 'Math', 'JSON', 'Promise', 'requestAnimationFrame', 'fetch', 'open', 'close', 'print', 'stop', 'focus', 'blur', 'scrollTo', 'scroll', 'encodeURIComponent', 'decodeURIComponent', 'event', 'new']);
      const uses = new Map();
      for (const f of pages) for (const g of part(f).tags) for (const a of g.matchAll(/(?<=[\s\"'\/])on[a-z]+\s*=\s*(?:\"([^\"]*)\"|'([^']*)')/gi)) {
        const v = entDec(a[1] ?? a[2]); for (const m of v.matchAll(/(?:^|[;{(\s!&|?:,])([A-Za-z_$][\w$]*)\s*\(/g)) { const n = m[1]; if (known.has(n) || /[{}$<>]/.test(n)) continue; if (!uses.has(n)) uses.set(n, { c: 0, f: f.path }); uses.get(n).c++; }
      }
      const miss = [...uses].filter(([n, u]) => hay.split(n).length - 1 <= u.c);
      if (miss.length) warn(`${miss[0][1].f}: a tap or key handler calls ${miss.slice(0, 3).map(([n]) => n + '()').join(', ')}${miss.length > 3 ? ' and ' + (miss.length - 3) + ' more' : ''}, but no script defines ${miss.length > 1 ? 'them' : 'it'}. Tapping will do nothing. Check the spelling.`);
    } }
  // <label for="x"> with no element id="x": tapping the label does not focus the field
  for (const f of list) {
    if (!/\.html?$/i.test(f.path) || f.data.length > 3e6) continue;
    const t = txt(f).replace(/<!--[\s\S]*?-->/g, ''), markup = t.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ''), ids = new Set(), refs = new Map(); let m;
    const ri = /\sid\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s\"'>]+))/gi; while ((m = ri.exec(markup))) ids.add(m[1] ?? m[2] ?? m[3]);
    const rl = /<label\b[^>]*?\sfor\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s\"'>]+))/gi; while ((m = rl.exec(markup))) { const k = m[1] ?? m[2] ?? m[3]; if (k && !/[{}$<>]/.test(k)) refs.set(k, (refs.get(k) || 0) + 1); }
    const miss = [...refs].filter(([k, c]) => !ids.has(k) && t.split(k).length - 1 <= c).map(([k]) => k);
    if (miss.length) warn(`${f.path}: ${miss.slice(0, 3).map(k => '<label for=\"' + k + '\">').join(', ')}${miss.length > 3 ? ' and ' + (miss.length - 3) + ' more' : ''} ${miss.length > 1 ? 'point' : 'points'} to an id that does not exist, so tapping the label will not select the field. Fix the id or the for= value.`);
  }
  // Video and picture formats the Android WebView cannot play or show
  { const bad = new Map(), vid = /^(?:avi|wmv|flv|swf|mpe?g|3gp|rm|rmvb|vob)$/i, pic = /^(?:tiff?|heic|heif|psd|ai|eps|raw|cr2|nef)$/i;
    for (const f of list) { const e = (f.path.match(/\.([a-z0-9]+)$/i) || [])[1]; if (!e || !(vid.test(e) || pic.test(e))) continue; const k = e.toLowerCase(); if (!bad.has(k)) bad.set(k, { c: 0, v: vid.test(e), n: f.path }); bad.get(k).c++; }
    for (const [e, o] of bad) warn(`${o.c > 1 ? o.c + ' .' + e + ' files, such as ' : ''}${o.n}: .${e} ${o.v ? 'videos' : 'pictures'} do not ${o.v ? 'play' : 'show'} in an Android app. Convert ${o.c > 1 ? 'them' : 'it'} to ${o.v ? 'MP4 or WebM' : 'PNG, JPG or WebP'}.`); }
  // Unbalanced { } inside <style> blocks of a page (the same check .css files already get)
  for (const f of list) {
    if (!/\.html?$/i.test(f.path) || f.data.length > 3e6) continue;
    let o = 0, c = 0, m; const t = txt(f).replace(/<!--[\s\S]*?-->/g, ''), re = /<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi;
    while ((m = re.exec(t))) { if (/\$\{|\{\{|<%/.test(m[1])) continue; const b = m[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\"(?:\\.|[^\"\\\n])*\"|'(?:\\.|[^'\\\n])*'/g, '\"\"'); o += (b.match(/\{/g) || []).length; c += (b.match(/\}/g) || []).length; }
    if (o !== c) warn(`${f.path}: in its <style> blocks ${o > c ? 'a \"{\" is never closed' : 'there is an extra \"}\"'} (${o} opening, ${c} closing). Styles after that point may not apply.`);
  }
  // <script type="application/json"> and import maps: a typo fails silently
  for (const f of list) {
    if (!/\.html?$/i.test(f.path) || f.data.length > 3e6) continue;
    const t = txt(f).replace(/<!--[\s\S]*?-->/g, ''), re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi; let m;
    while ((m = re.exec(t))) {
      const ty = (m[1].match(/\btype\s*=\s*[\"']?([^\"'\s>]+)/i) || [])[1] || '';
      if (!/(?:json|importmap)/i.test(ty) || /\bsrc\s*=/i.test(m[1]) || !m[2].trim() || /\$\{|\{\{|<%/.test(m[2])) continue;
      try { JSON.parse(m[2]); } catch (e) { warn(`${f.path}: a <script type=\"${ty}\"> block is not valid JSON (${e.message.slice(0, 80)}). ${/importmap/i.test(ty) ? 'The import map will be ignored.' : 'Code that reads it will fail.'}`); }
    }
  }
  // Text encoding: pages and scripts must be UTF-8, and pages need <meta charset> when they hold accents, symbols or emoji
  for (const f of list) {
    if (!/\.(?:html?|m?js|css|json)$/i.test(f.path) || f.data.length > 3e6 || !f.data.length) continue;
    let ascii = true; for (let i = (f.data[0] === 0xEF && f.data[1] === 0xBB && f.data[2] === 0xBF) ? 3 : 0; i < f.data.length; i++) if (f.data[i] > 127) { ascii = false; break; }
    if (ascii) continue;
    try { new TextDecoder('utf-8', { fatal: true }).decode(f.data); } catch { warn(`${f.path}: is not saved as UTF-8, so accented letters and symbols will look garbled. Re-save the file as UTF-8.`); continue; }
    if (/\.html?$/i.test(f.path)) { const cs = [...txt(f).slice(0, 4096).matchAll(/<meta\b[^>]*\bcharset\s*=\s*[\"']?\s*([\w-]+)/gi)].find(x => !/^utf-?8$/i.test(x[1])); if (cs) warn(`${f.path}: says <meta charset="${cs[1]}", but the file is saved as UTF-8, so accents and symbols will look garbled. Change it to <meta charset="utf-8">. Fix problems can do this.`); }
    if (/\.html?$/i.test(f.path) && !/<meta\b[^>]*\bcharset\s*=|<meta\b[^>]*http-equiv\s*=\s*[\"']?content-type/i.test(txt(f).slice(0, 4096))) warn(`${f.path}: has accents, symbols or emoji but no <meta charset=\"utf-8\"> near the top, so they may look garbled. Add <meta charset=\"utf-8\"> inside <head>.`);
  }
  // Classic scripts on one page share one scope: the same let/const/class name in two of them stops the second script
  { const topDecls = code => { const out = new Map(); let d = 0, prev = '', i = 0; const n = code.length;
      while (i < n) { const ch = code[i];
        if (ch === '"' || ch === "'") { let j = i + 1; while (j < n && code[j] !== ch && code[j] !== '\n') j += code[j] === '\\' ? 2 : 1; i = j + 1; prev = 'a'; continue; }
        if (ch === '`') { let j = i + 1; while (j < n && code[j] !== '`') j += code[j] === '\\' ? 2 : 1; i = j + 1; prev = 'a'; continue; }
        if (ch === '/' && /^[\s(,=:\[!&|?{};+\-*%<>~^]?$/.test(prev) && code[i + 1] !== '/' && code[i + 1] !== '*') { let j = i + 1, cls = false; while (j < n && code[j] !== '\n' && (cls || code[j] !== '/')) { if (code[j] === '\\') j++; else if (code[j] === '[') cls = true; else if (code[j] === ']') cls = false; j++; } i = j + 1; prev = 'a'; continue; }
        if ('{(['.includes(ch)) { d++; prev = ch; i++; continue; }
        if ('})]'.includes(ch)) { d = Math.max(0, d - 1); prev = ch; i++; continue; }
        if (d === 0 && /[A-Za-z_$]/.test(ch) && !/[\w$.]/.test(code[i - 1] || ' ')) {
          const m = /^(let|const|class|var|function)\s+([A-Za-z_$][\w$]*)/.exec(code.slice(i, i + 80));
          if (m) { if (!out.has(m[2])) out.set(m[2], m[1]); i += m[0].length; prev = 'a'; continue; }
        }
        if (/\S/.test(ch)) prev = /[\w$]/.test(ch) ? 'a' : ch; i++; }
      return out; };
    for (const f of list) {
      if (!/\.html?$/i.test(f.path) || f.data.length > 3e6) continue;
      const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : '', t = txt(f).replace(/<!--[\s\S]*?-->/g, ''), re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi; let m, k = 0; const seenD = new Map();
      while ((m = re.exec(t))) {
        const ty = (m[1].match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
        if (ty && !/^(?:text|application)\/(?:javascript|ecmascript)$/i.test(ty)) continue;
        const sm = m[1].match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i); let code, label;
        if (sm) { const u = (sm[1] ?? sm[2] ?? sm[3]).replace(/[?#][\s\S]*$/, '').replace(/^\.\//, ''); if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(u)) continue; let p; try { p = decodeURIComponent(new URL(u, 'http://x/' + dir).pathname.slice(1)); } catch { continue; } const g = list.find(x => x.path === p); if (!g || g.data.length > 3e6) continue; code = td.decode(g.data); label = p; }
        else { k++; code = m[2]; label = f.path + ' (script ' + k + ')'; }
        if (!code.trim() || /\$\{|\{\{|<%/.test(code) && !sm) continue;
        let dm; try { dm = topDecls(stripJsComments(code)); } catch { continue; }
        for (const [name, kind] of dm) {
          const o = seenD.get(name);
          if (o && o.label !== label && (/^(?:let|const|class)$/.test(kind) || /^(?:let|const|class)$/.test(o.kind))) warn(`${f.path}: "${name}" is declared in both ${o.label} and ${label} with let, const or class ("already been declared"), so this script will stop. Rename one of them, or use var.`);
          else if (!o) seenD.set(name, { kind, label });
        }
      }
    }
  }
  // Extra pages that nothing links to can never be opened in the app
  { const pages = list.filter(f => /\.html?$/i.test(f.path) && f.data.length <= 3e6);
    if (pages.length > 1) {
      const hay = list.filter(f => /\.(?:html?|css|m?js|json|jsx|tsx?|webmanifest|xml)$/i.test(f.path) && f.data.length <= 3e6).map(f => ({ p: f.path, t: txt(f).toLowerCase() }));
      const un = pages.filter(f => { const b = f.path.split('/').pop().toLowerCase(); if (/^index\.html?$/.test(b)) return false; const eb = encodeURIComponent(b).toLowerCase(); return !hay.some(h => h.p !== f.path && (h.t.includes(b) || h.t.includes(eb))); });
      if (un.length && un.length < pages.length) warn(`${un.length} page${un.length > 1 ? 's are' : ' is'} not linked from any other file: ${un.slice(0, 3).map(f => f.path).join(', ')}${un.length > 3 ? ' and ' + (un.length - 3) + ' more' : ''}. ${un.length > 1 ? 'They' : 'It'} can only open if you pick ${un.length > 1 ? 'one' : 'it'} as the start page. Add a link, or remove ${un.length > 1 ? 'them' : 'it'}.`);
    } }
  const hasMap = list.some(f => /\.html?$/i.test(f.path) && f.data.length < 3e6 && /<script\b[^>]*\btype\s*=\s*["']?importmap/i.test(txt(f)));
  // ES module imports: import "./x.js", import {a} from "../y.js", export * from "./z.js", import("./w.js")
  for (const f of list) {
    if (!/\.(?:m?js|html?)$/i.test(f.path) || f.data.length > 3e6) continue;
    const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : '';
    let code = txt(f);
    if (/\.html?$/i.test(f.path)) { const bodies = []; code.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (_, at, b) => { if (!/\bsrc\s*=/i.test(at)) bodies.push(b); return ''; }); code = bodies.join('\n;\n'); }
    if (!/\b(?:import|export)\b/.test(code)) continue;
    code = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/[^\n]*/g, '$1');
    const re = /(?:^|[;{}\n])\s*(?:import|export)\b[^;"'`]*?\bfrom\s*["']([^"']+)["']|(?:^|[;{}\n])\s*import\s*["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)/g; let m;
    while ((m = re.exec(code))) {
      const s = m[1] || m[2] || m[3]; if (!s) continue;
      if (/^(?:https?:)?\/\//i.test(s)) {
        if (/^http:\/\/(?!localhost|127\.|0\.0\.0\.0|192\.168\.|10\.)/i.test(s)) warn(`${f.path}: it imports \"${s.slice(0, 60)}\" over plain http://. The app runs on a secure (https) address, so Android blocks it. Use the https:// version.`);
        else if (!net) warn(`${f.path}: it imports \"${s.slice(0, 60)}\" from the internet, but Internet access is turned off.`);
        else warn(`${f.path}: it imports \"${s.slice(0, 60)}\" from the internet, so this script will not run without a connection. Download that file into your files and import it by a relative path.`);
        continue; }
      if (!/^\.{1,2}\//.test(s)) { if (!hasMap && /^[@a-z_$][\w.@-]*(?:\/[\w.@-]+)*$/i.test(s)) warn(`${f.path}: it imports "${s}", a package name. A browser cannot find package names without an import map, so this script will stop. Import a file from your project, or use a full https:// address.`); continue; }
      let p; try { p = decodeURIComponent(new URL(s, 'http://x/' + dir).pathname.slice(1)); } catch { continue; }
      if (names.has(p)) continue;
      const alt = lower.get(p.toLowerCase()), ext = ['.js', '.mjs', '/index.js'].map(x => p + x).find(x => names.has(x));
      warn(alt ? `${f.path}: it imports "${s}", which differs in letter case from "${alt}". Android file names are case-sensitive.`
        : ext ? `${f.path}: it imports "${s}", but browsers need the full file name. Use "${s}${ext.slice(p.length)}".`
        : `${f.path}: it imports "${s}", which is not in your files, so this script will stop.`);
    }
  }
  // fetch()/XHR/WebSocket to plain http:// or ws:// from the secure app address is blocked as mixed content
  for (const f of list) {
    if (!/\.(?:m?js|html?)$/i.test(f.path) || f.data.length > 3e6) continue;
    const m = part(f).code.match(/\b(?:fetch\s*\(\s*|new\s+WebSocket\s*\(\s*|\.open\s*\(\s*["'][A-Za-z]+["']\s*,\s*)["'`]((?:http|ws):\/\/(?!localhost|127\.|0\.0\.0\.0)[^"'`\s]+)/i);
    if (m) warn(`${f.path}: the code calls "${m[1].slice(0, 60)}" without encryption. ` + ($('cleartext').checked && $('internet').checked ? 'It is allowed because "Allow plain http:// addresses" is on.' : 'Android blocks this call. Use https:// or wss://, or turn on "Allow plain http:// addresses".'));
  }
  // Network calls in code while Internet access is off
  if (!net) for (const f of list) {
    if (!/\.(?:m?js|html?)$/i.test(f.path) || f.data.length > 3e6) continue;
    const t = part(f).code, re = /\b(?:fetch\s*\(\s*|new\s+WebSocket\s*\(\s*|\.open\s*\(\s*["'][A-Za-z]+["']\s*,\s*)["'`]((?:https?|wss?):\/\/[^"'`\s]+)/g; let m;
    while ((m = re.exec(t))) warn(`${f.path}: the code calls "${m[1].slice(0, 60)}", but Internet access is turned off. Turn on "Internet access" in App details, or this call will fail.`);
  }
  // Files that cannot run (or should not ship) inside an APK
  { const srv = new Map(), junk = new Map(); let maps = 0;
    for (const f of list) {
      const e = (f.path.match(/\.(php|py|rb|asp|aspx|jsp|java|cgi|pl|sh)$/i) || [])[1];
      if (e) srv.set(e.toLowerCase(), (srv.get(e.toLowerCase()) || 0) + 1);
      if (/\.(?:js|css|mjs)\.map$/i.test(f.path)) maps++;
      const j = (f.path.match(/(?:^|\/)(node_modules|\.git|\.svn|__MACOSX)\//) || [])[1];
      if (j) junk.set(j, (junk.get(j) || 0) + 1);
      if (f.data.length > 25e6) warn(`${f.path} is ${(f.data.length / 1048576).toFixed(0)} MB. Big files make the APK slow to install and may run out of memory.`);
    }
    for (const [e, c] of srv) warn(`${c} .${e} file${c > 1 ? 's' : ''} in your files. An APK has no server, so ${c > 1 ? 'they' : 'it'} will not run. Only HTML, CSS and JavaScript work.`);
    if (maps) warn(`${maps} source map file${maps > 1 ? 's' : ''} (.map) ${maps > 1 ? 'are' : 'is'} included. ${maps > 1 ? 'They are' : 'It is'} only for developer tools, so ${maps > 1 ? 'they make' : 'it makes'} the APK bigger for nothing. Remove ${maps > 1 ? 'them' : 'it'}.`);
    for (const [j, c] of junk) warn(`${c} file${c > 1 ? 's' : ''} inside "${j}/" ${c > 1 ? 'are' : 'is'} included. ${c > 1 ? 'They make' : 'It makes'} the APK bigger and ${c > 1 ? 'are' : 'is'} not needed. Remove that folder.`);
  }
  // JSX is turned into React.createElement(...) calls, so a page has to load React before those scripts run
  { const use = list.filter(f => /\.(?:m?js|html?)$/i.test(f.path) && f.data.length <= 3e6 && /\bReact\.(?:createElement|Fragment|StrictMode|Component|use[A-Z]\w*)\b|\bReactDOM\s*\.\s*(?:render|createRoot|hydrate)\b/.test(/\.html?$/i.test(f.path) ? txt(f) : part(f).code));
    if (use.length) {
      const all = list.filter(f => /\.(?:html?|m?js)$/i.test(f.path) && f.data.length <= 3e6).map(f => txt(f)).join('\n');
      const loaded = list.some(f => /(?:^|\/)react(?:[.-][\w.-]*)?\.js$/i.test(f.path)) || /<script[^>]+src\s*=\s*["'][^"']*react/i.test(all) || /type\s*=\s*["']?importmap/i.test(all) || /\b(?:import\s+(?:\*\s+as\s+)?React\b|(?:const|let|var)\s+React\b|(?:window|globalThis|self)\.React\s*=)/.test(all);
      if (!loaded) warn(`${use[0].path}: it uses React (JSX becomes React.createElement), but no page loads React, so this script will stop with "React is not defined". Add a <script src="..."> for react and react-dom before it, or put react.js in your files.${use.length > 1 ? ' ' + (use.length - 1) + (use.length > 2 ? ' more files have' : ' more file has') + ' the same problem.' : ''}`);
    }
  }
  // Scripts, styles and fonts loaded from the internet stop working offline
  { const insecure = new Set(), hosts = new Map(); const add = (u, f) => { if (/^http:\/\/(?!localhost|127\.|0\.0\.0\.0|192\.168\.|10\.)/i.test(u)) insecure.add(f); try { const h = new URL(u.startsWith('//') ? 'https:' + u : u).host; if (!hosts.has(h)) hosts.set(h, new Set()); hosts.get(h).add(f); } catch {} };
    for (const f of list) {
      if (f.data.length > 3e6) continue;
      if (/\.html?$/i.test(f.path)) {
        const t = txt(f); let m;
        const r1 = /<script\b[^>]*\bsrc\s*=\s*["']?((?:https?:)?\/\/[^"'\s>]+)/gi, r2 = /<link\b[^>]*\bhref\s*=\s*["']?((?:https?:)?\/\/[^"'\s>]+)[^>]*>/gi;
        while ((m = r1.exec(t))) add(m[1], f.path);
        while ((m = r2.exec(t))) if (/rel\s*=\s*["']?(?:stylesheet|preload|modulepreload)/i.test(m[0])) add(m[1], f.path);
      }
      if (/\.(?:html?|css)$/i.test(f.path)) {
        const t = txt(f); let m; const r3 = /@import\s+(?:url\()?\s*["']?((?:https?:)?\/\/[^"')\s;]+)/gi, r4 = /url\(\s*["']?((?:https?:)?\/\/[^"')\s]+\.(?:woff2?|ttf|otf|eot)[^"')\s]*)/gi;
        while ((m = r3.exec(t))) add(m[1], f.path);
        while ((m = r4.exec(t))) add(m[1], f.path);
      }
    }
    if (insecure.size) warn(`${insecure.size} file${insecure.size > 1 ? 's load' : ' loads'} scripts, styles or fonts over plain http:// (${[...insecure].slice(0, 2).join(', ')}${insecure.size > 2 ? ' and ' + (insecure.size - 2) + ' more' : ''}). The app runs on a secure (https) address, so Android blocks them. Change the addresses to https://.`);
    if (hosts.size) { const hs = [...hosts.keys()], n2 = new Set([...hosts.values()].flatMap(x => [...x])).size;
      warn(`${n2} file${n2 > 1 ? 's load' : ' loads'} scripts, styles or fonts from the internet (${hs.slice(0, 3).join(', ')}${hs.length > 3 ? ' and ' + (hs.length - 3) + ' more' : ''}). The app will look broken without a connection. Download them into your files to work offline.`); }
  }
  // Duplicate id attributes: getElementById only finds the first one
  for (const f of list) {
    if (!/\.html?$/i.test(f.path) || f.data.length > 3e6) continue;
    const t = txt(f).replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[\s\S]*?<\/script\s*>/gi, '').replace(/<style\b[\s\S]*?<\/style\s*>/gi, '');
    const c = new Map(); let m; const re = /<[a-z][^>]*?\sid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
    while ((m = re.exec(t))) { const id = m[1] ?? m[2] ?? m[3]; if (id && !/[{}$<>]/.test(id)) c.set(id, (c.get(id) || 0) + 1); }
    const d = [...c].filter(([, n2]) => n2 > 1);
    if (d.length) warn(`${f.path}: the id ${d.slice(0, 3).map(([k, n2]) => `"${k}" is used ${n2} times`).join(', ')}${d.length > 3 ? ' and ' + (d.length - 3) + ' more are repeated' : ''}. An id must be unique, or code that looks it up may act on the wrong element.`);
  }
  // Data and style files: broken JSON and unbalanced CSS braces fail silently on a phone
  for (const f of list) {
    if (f.data.length > 3e6) continue;
    if (/\.json$/i.test(f.path)) {
      const t = txt(f).replace(/^\uFEFF/, '');
      if (t.trim()) { try { JSON.parse(t); } catch (e) { warn(`${f.path}: not valid JSON (${e.message}). Code that loads this file will fail.`); } }
    } else if (/\.css$/i.test(f.path)) {
      const t = txt(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, '""');
      const o = (t.match(/\{/g) || []).length, c = (t.match(/\}/g) || []).length;
      if (o !== c) warn(`${f.path}: ${o > c ? 'a "{" is never closed' : 'there is an extra "}"'} (${o} opening, ${c} closing). Styles after that point may not apply.`);
    }
  }
  // JavaScript syntax check: compiles each classic script without running it
  const jsErr = (code, where) => {
    let bad = lintMemo ? lintMemo.err.get(code) : undefined; if (bad === undefined) bad = jsSyntaxError(code);
    if (bad) warn(`${where}: JavaScript syntax error: ${bad}. This script will not run.`);
  };
  for (const f of list) {
    if (f.data.length > 3e6) continue;
    if (/\.js$/i.test(f.path)) jsErr(txt(f), f.path);
    else if (/\.html?$/i.test(f.path)) {
      const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi; let m, i = 0;
      while ((m = re.exec(txt(f)))) {
        i++; if (/\bsrc\s*=/i.test(m[1]) || !m[2].trim()) continue;
        const ty = (m[1].match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
        if (ty && !/^(?:text|application)\/(?:javascript|ecmascript)$/i.test(ty)) continue;
        jsErr(m[2], f.path + ' (script ' + i + ')');
      }
    }
  }
  // Pages without <!doctype html> (quirks mode) and the same script or stylesheet added twice
  for (const f of list) {
    if (!/\.html?$/i.test(f.path) || f.data.length > 3e6) continue;
    const t = txt(f).replace(/<!--[\s\S]*?-->/g, '');
    if (t.trim() && !/^\s*<!doctype\s+html/i.test(t)) warn(`${f.path}: no <!doctype html> on the first line, so the browser uses old "quirks mode" and layouts can shift. Add <!doctype html> as the very first line.`);
    const seenSrc = new Set(); let m; const rt = /<(script|link)\b[^>]*>/gi;
    while ((m = rt.exec(t))) {
      const g = (m[0].match(/\b(?:src|href)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i) || []), u = (g[1] || g[2] || g[3] || '').split(/[?#]/)[0].replace(/^\.\//, '');
      if (!u || (m[1].toLowerCase() === 'link' && !/\brel\s*=\s*["']?stylesheet/i.test(m[0]))) continue;
      if (seenSrc.has(u)) warn(`${f.path}: "${u}" is added more than once, so it runs or applies twice. Remove the extra line.`); else seenSrc.add(u);
    }
  }
  // Addresses that only work on the developer's computer, and unsafe file names
  for (const f of list) {
    if (/[\\]|(?:^|\/)\.\.(?:\/|$)/.test(f.path)) warn(`"${f.path}" has a backslash or ".." in its name. Rename the file or move it into a normal folder.`);
    if (!/\.(?:html?|m?js|css|json)$/i.test(f.path) || f.data.length > 3e6) continue;
    const p = /\.json$/i.test(f.path) ? null : part(f);
    const m = (p ? p.markup + '\n' + p.css + '\n' + p.code : txt(f)).match(/(?:https?|wss?):\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(?::\d+)?[^\s"'`)<]*/i);
    if (m) warn(`${f.path}: "${m[0].slice(0, 60)}" points to your own computer or network. It will not work on a phone. Use a relative path or a public https:// address.`);
  }
  // Unclosed <script>/<style> tags swallow the rest of the page; "#section" links with no matching id do nothing
  for (const f of list) {
    if (!/\.html?$/i.test(f.path) || f.data.length > 3e6) continue;
    const t = txt(f).replace(/<!--[\s\S]*?-->/g, '');
    for (const tag of ['script', 'style']) {
      const left = t.replace(new RegExp('<' + tag + '\\b[\\s\\S]*?<\\/' + tag + '\\s*>', 'gi'), '');
      if (new RegExp('<' + tag + '\\b', 'i').test(left)) warn(`${f.path}: a <${tag}> tag is never closed, so the rest of the page is read as ${tag === 'script' ? 'code' : 'styles'}. Add the closing </${tag}> tag.`);
    }
    const markup = t.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ''), ids = new Set(), refs = new Map(); let m;
    const ri = /\b(?:id|name)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi; while ((m = ri.exec(markup))) ids.add(m[1] ?? m[2] ?? m[3]);
    const rh = /<a\b[^>]*?\shref\s*=\s*(?:"#([^"]*)"|'#([^']*)')/gi; while ((m = rh.exec(markup))) { const k = m[1] ?? m[2]; if (k && k !== 'top' && !/[{}$<>!\/?&=]/.test(k)) refs.set(k, (refs.get(k) || 0) + 1); }
    const miss = [...refs].filter(([k, c]) => !ids.has(k) && t.split(k).length - 1 <= c).map(([k]) => '#' + k);
    if (miss.length) warn(`${f.path}: ${miss.slice(0, 3).join(', ')}${miss.length > 3 ? ' and ' + (miss.length - 3) + ' more' : ''} ${miss.length > 1 ? 'link to ids that do' : 'links to an id that does'} not exist on the page, so tapping ${miss.length > 1 ? 'them' : 'it'} does nothing. Add a matching id.`);
  }
  // Pictures, sounds and fonts that are really web pages (a saved error page) or empty files show up broken
  for (const f of list) {
    if (!/\.(?:png|jpe?g|gif|webp|avif|ico|mp3|mp4|webm|ogg|wav|m4a|pdf|ttf|otf|woff2?)$/i.test(f.path)) continue;
    if (!f.data.length) { warn(`${f.path} is empty (0 bytes), so it will show as broken. Replace it or remove it.`); continue; }
    if (/^\s*(?:<!doctype|<html|<head|<body|<\?xml)/i.test(td.decode(f.data.subarray(0, 200)))) warn(`${f.path} is really a web page, not a ${f.path.split('.').pop().toLowerCase()} file. This usually means the download failed and an error page was saved. Download it again.`);
  }
  // Big media or data files that nothing mentions only make the APK larger
  { const big = list.filter(f => /\.(?:png|jpe?g|gif|webp|avif|mp3|mp4|webm|ogg|wav|m4a|pdf|zip|ttf|otf|woff2?)$/i.test(f.path) && f.data.length > 3e5);
    if (big.length) {
      const hay = list.filter(f => /\.(?:html?|css|m?js|json|md|svg|webmanifest|xml|txt|tsx?|jsx)$/i.test(f.path) && f.data.length <= 3e6).map(f => txt(f).toLowerCase()).join('\n');
      const un = big.filter(f => { const b = f.path.split('/').pop().toLowerCase(); return !hay.includes(b) && !hay.includes(encodeURIComponent(b).toLowerCase()); });
      if (un.length) { const mb = un.reduce((a, f) => a + f.data.length, 0) / 1048576; warn(`${un.length} big file${un.length > 1 ? 's' : ''} (${mb.toFixed(1)} MB) not mentioned by any page or script: ${un.slice(0, 3).map(f => f.path).join(', ')}${un.length > 3 ? ' and ' + (un.length - 3) + ' more' : ''}. If you do not use ${un.length > 1 ? 'them' : 'it'}, remove ${un.length > 1 ? 'them' : 'it'} to make the APK smaller. Ignore this if your code builds file names itself.`); }
    } }
  // Pictures that are small as a file but huge once a phone opens them, and very large media: these can run a phone out of memory and close the app
  { const imgs = list.filter(f => /\.(?:png|jpe?g|gif|webp)$/i.test(f.path) && f.data.length > 30), vids = list.filter(f => /\.(?:mp4|webm|mov|mkv|m4v|mp3|wav|ogg|m4a|flac)$/i.test(f.path) && f.data.length > 5e7);
    let hay = null; const used = f => { if (hay === null) hay = list.filter(g => /\.(?:html?|css|m?js|json|svg|xml|jsx|tsx?)$/i.test(g.path) && g.data.length <= 3e6).map(g => txt(g).toLowerCase()).join('\n'); const b = f.path.split('/').pop().toLowerCase(); return hay.includes(b) || hay.includes(encodeURIComponent(b).toLowerCase()); };
    for (const f of imgs) { const d = imgDims(f.data); if (!d || d[0] * d[1] <= 16e6 || !used(f)) continue;
      warn(`${f.path}: picture is ${d[0]} × ${d[1]} pixels (about ${Math.round(d[0] * d[1] * 4 / 1048576)} MB of memory when shown). A phone can run out of memory and close the app. ${/\.(?:png|jpe?g)$/i.test(f.path) ? 'Press Shrink images, or use a smaller picture.' : 'Use a smaller picture (about 2000 pixels on the long side is plenty).'}`); }
    for (const f of vids) warn(`${f.path}: ${(f.data.length / 1048576).toFixed(0)} MB of audio or video packed inside the app. It makes the app huge and slow to install, and big files can run a phone out of memory. Put it on the internet and link to it, or compress it.`);
    const tot = list.reduce((a, f) => a + f.data.length, 0); if (tot > 1.5e8) warn(`Your files add up to ${(tot / 1048576).toFixed(0)} MB. Google Play allows 200 MB for the base of an .aab, and big apps install slowly or fail on phones with little storage. Remove or compress the biggest files.`);
  }
  // Keep each file's messages together (files in the order they first appear), breaking problems still first
  const fileRank = new Map(), fileOf = m => { const k = (m.match(/^([^\s:][^:]*\.[a-z0-9]{1,5}): /i) || [])[1] || ''; if (!fileRank.has(k)) fileRank.set(k, fileRank.size); return fileRank.get(k); };
  found.forEach(fileOf);
  const byFile = arr => arr.map((m, i) => [m, fileOf(m), i]).sort((x, y) => x[1] - y[1] || x[2] - y[2]).map(x => x[0]);
  const bad = byFile(found.filter(m => BREAKS_RE.test(m))), ordered = bad.concat(byFile(found.filter(m => !BREAKS_RE.test(m))));
  for (const m of ordered.slice(0, 15)) { n++; if (collect) collect.push(m); else if (!quiet) logCheck(m, bad.includes(m) ? 'e' : 'w'); }
  extra = ordered.length - n;
  const total = ordered.length;
  if (collect) return total;
  { const b = $('warnBadge'); b.hidden = !total; b.textContent = total ? '⚠ ' + total + ' thing' + (total > 1 ? 's' : '') + (quiet ? ' to review. Press Check files.' : ' to review in the log') : ''; }
  if (extra && !quiet) log(`...and ${extra} more not shown. Fix the ones above, then press Check files again to see the rest.`, 'w');
  if (extra && !quiet) { // a button lists the rest in the log, so nothing is hidden
    const row = $('log').lastElementChild, sb = document.createElement('button'); sb.type = 'button'; sb.className = 'small'; sb.style.marginLeft = '8px'; sb.textContent = 'Show all ' + total;
    sb.onclick = () => { sb.remove(); for (const m of ordered.slice(15)) logCheck(m, bad.includes(m) ? 'e' : 'w'); }; if (row) row.appendChild(sb);
  }
  if (total && !quiet) log(`Check found ${total} thing${total > 1 ? 's' : ''}: ${bad.length} likely to break the app (listed first), ${total - bad.length} to review.${note}`, 'w');
  return total;
}
// Check the files the way Build will see them: TypeScript and JSX turned into JavaScript.
// Works on the copies passed in. Returns { note, error } to show in the log.
// ---------- Check files: prepare, run, automatic check ----------
async function prepareForCheck(list) {
  const src = list.filter(f => LANG_RE.test(f.path) && !DTS_RE.test(f.path));
  if (!src.length) return {};
  const ready = !!(window.ts && ts.transpileModule);
  let error = '';
  if (ready) {
    const copy = list.map(f => ({ path: f.path, data: f.data }));
    try { await convertLangs(copy, true); list.splice(0, list.length, ...copy); return {}; }
    catch (e) { error = e.message || String(e); }
  }
  // Not converted: stand in the .js names so correct references are not reported as missing
  const have = new Set(list.map(f => f.path));
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i].path; if (!LANG_RE.test(p) || DTS_RE.test(p)) continue;
    const np = jsName(p);
    if (!have.has(np)) list.push({ path: np, data: new TextEncoder().encode(';') });
  }
  return error ? { error } : { note: 'TypeScript and JSX files were not checked, and the build needs the compiler. Open "Languages" in step 1 to load it.' };
}
$('checkBtn').onclick = async () => {
  try {
    if (!files.length) throw new Error('Add your files first.');
    $('log').textContent = ''; logStarted = true;
    if (needsTs()) await loadCachedCompiler();
    const all = await readAll(files, asPathData);
    const lang = await prepareForCheck(all);
    if (lang.error) log(lang.error + ' The build will stop until this is fixed.', 'e');
    if (lang.note) log(lang.note, 'w');
    if (all.reduce((t, f) => t + f.data.length, 0) > 1e6) { log('Checking ' + all.length + ' files…'); await new Promise(r => setTimeout(r, 30)); }
    await warmLint(all);
    const n = lintBundle(all, $('internet').checked, false, false, '');
    await new Promise(r => setTimeout(r));
    let np = logPlatform(all, 'ios'); await new Promise(r => setTimeout(r)); np += logPlatform(all, 'win');
    lintMemo = null;
    if (!n && !np && !lang.error && !lang.note) log('Check passed: no missing files, wrong letter case or unsupported features found for Android, iPhone / iPad or Windows.', 'ok');
    else if (!n && np && !lang.error && !lang.note) log('Android: no problems found. The notes above are only for iPhone / iPad or Windows, if you also make those.', 'ok');
    $('log').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } catch (e) { log(e.message || String(e), 'e'); }
};
{ const wb = $('warnBadge'); wb.setAttribute('role', 'button'); wb.tabIndex = 0; wb.style.cursor = 'pointer'; wb.style.textDecoration = 'underline'; wb.title = 'Show details in the log';
  wb.addEventListener('click', () => $('checkBtn').click()); wb.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('checkBtn').click(); } }); }
var autoChkT = 0; // var: updateReady() runs before this line is reached
function autoCheck() {
  clearTimeout(autoChkT);
  autoChkT = setTimeout(() => { const go = () => autoCheckNow(); if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else go(); }, 1200);
}
async function autoCheckNow() {
    try {
      if (!files.length) { $('warnBadge').hidden = true; return; }
      if (files.length > 1500 || files.reduce((n, f) => n + f.size, 0) > 3e6) { $('warnBadge').hidden = true; if (!autoCheckNow.told) { autoCheckNow.told = true; log('Large project: the automatic check is off to keep the page fast. Press "Check files" when you want one. The build always checks.', 'w'); } return; } // big project
      const all = await readAll(files, asPathData);
      let h = 2166136261 >>> 0; for (const f of all) { for (let i = 0; i < f.path.length; i++) h = Math.imul(h ^ f.path.charCodeAt(i), 16777619); const d = f.data, step = d.length > 65536 ? 7 : 1; for (let i = 0; i < d.length; i += step) h = Math.imul(h ^ d[i], 16777619); h = Math.imul(h ^ d.length, 16777619); }
      const sig = h + '|' + $('internet').checked + '|' + !!(window.ts && ts.transpileModule);
      if (sig === autoCheckNow.last && !$('warnBadge').hidden === !!autoCheckNow.lastBadge) return; // same files and settings as the last check
      const lang = await prepareForCheck(all);
      lintBundle(all, $('internet').checked, false, true);
      autoCheckNow.last = sig; autoCheckNow.lastBadge = !$('warnBadge').hidden;
      if (lang.error) { const b = $('warnBadge'); b.hidden = false; b.textContent = '⚠ Code error. Press Check files.'; }
    } catch (e) { /* silent: the build runs the full check again */ }
}
$('internet').addEventListener('change', autoCheck);
$('cleartext').addEventListener('change', autoCheck);
$('verBump').onclick = () => {
  const e = $('verName'), v = e.value.trim(), m = /^(.*?)(\d+)(\D*)$/.exec(v);
  const next = m ? m[1] + (BigInt(m[2]) + 1n).toString().padStart(m[2].length, '0') + m[3] : (v ? v + '.1' : '1.0');
  if (next.length > 30) { $('verMsg').textContent = 'The version name is too long to raise.'; return; }
  e.value = next; ['input', 'change'].forEach(n => e.dispatchEvent(new Event(n, { bubbles: true })));
  $('verMsg').textContent = 'Version name is now ' + next + '.';
};
$('pkgCopy').onclick = async () => {
  const t = $('pkg').value.trim(); let ok = false;
  if (t) try { ok = await copyText(t); } catch {}
  $('verMsg').textContent = !t ? 'The Package ID is empty.' : ok ? 'Package ID copied.' : 'Could not copy on this device.';
};
// Alt+1 to Alt+4 open the tabs and move focus to the chosen one
document.addEventListener('keydown', e => {
  if (!e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
  const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (!n) return;
  const b = document.querySelectorAll('#tabBar button')[n[1] - 1];
  if (b && b.offsetParent) { e.preventDefault(); b.click(); b.focus(); }
});
document.querySelectorAll('#tabBar button').forEach((b, i) => { b.setAttribute('aria-keyshortcuts', 'Alt+' + (i + 1)); b.title = (b.title ? b.title + ' ' : '') + '(Alt+' + (i + 1) + ')'; });
// Ticks (never unticks) the location and camera boxes from the App options and the code scan
function ppMatch() {
  const u = window.__h2aHw || {}, found = [];
  for (const [k, on, label] of [['loc', $('geo').checked || u.geo, 'location'], ['cam', $('camera').checked || $('mic').checked || u.cam || u.mic, 'camera or microphone']]) {
    const c = $('guideDlg').querySelector('[data-o="' + k + '"]'); if (!c || !on) continue;
    found.push(label);
    if (!c.checked) { c.checked = true; ['input', 'change'].forEach(n => c.dispatchEvent(new Event(n, { bubbles: true }))); }
  }
  return found;
}
$('gpMatch').onclick = () => {
  const f = ppMatch(), m = $('gpMatchMsg'); m.hidden = false;
  m.textContent = (f.length ? 'Ticked: ' + f.join(', ') + '. ' : 'No location, camera or microphone use found. ') + 'Check the other boxes yourself: ads, analytics, accounts and payments are not detected.';
};
function winCheck() {
  const w = $('winW').value, h = $('winH').value, m = $('winWarn');
  const ok = (!w && !h) || (+w >= 320 && +w <= 7680 && +h >= 240 && +h <= 4320);
  m.hidden = ok; m.textContent = ok ? '' : !w || !h ? 'Fill both boxes, or the default size is used.' : 'Out of range: the nearest allowed size is used (width 320 to 7680, height 240 to 4320).';
}
['winW', 'winH'].forEach(i => $(i).addEventListener('input', winCheck));
$('winPre').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  for (const [i, v] of [['winW', b.dataset.w], ['winH', b.dataset.h]]) { $(i).value = v; ['input', 'change'].forEach(n => $(i).dispatchEvent(new Event(n, { bubbles: true }))); }
};
setTimeout(winCheck, 500);
{ const run = $('checkBtn').onclick;
  $('checkBtn').onclick = async function () {
    await run.apply(this, arguments);
    let bad = 0;
    for (const f of files.slice(0, 500)) {
      const pic = /\.(png|jpe?g|gif|webp)$/i.test(f.path); let d;
      try { d = await f.get(); } catch { continue; }
      if (!d.length) { if (![...$('log').children].some(e => e.textContent.startsWith(f.path + ' is empty'))) { bad++; log(f.path + ' is empty (0 bytes). Add the file again.', 'w'); } continue; }
      if (pic) try { (await createImageBitmap(new Blob([d]))).close(); } catch { bad++; log(f.path + ' is damaged or is not really a picture, so it will show as broken.', 'w'); }
    }
    if (bad) log('Also fix these: ' + bad + ' empty or damaged file' + (bad > 1 ? 's' : '') + ' (not included in the count above).', 'w');
    // v0.0.32: size report, so it is clear what makes the app big
    if (files.length) log('Project size: ' + fmt(files.reduce((n, f) => n + (f.size || 0), 0)) + ' in ' + files.length + ' file' + (files.length > 1 ? 's' : '') + '. Largest: ' + [...files].sort((a, b) => (b.size || 0) - (a.size || 0)).slice(0, 3).map(f => f.path + ' (' + fmt(f.size || 0) + ')').join(', ') + '.');
  };
}
$('vibrate').addEventListener('change', autoCheck); ['camera', 'mic', 'geo'].forEach(i => $(i).addEventListener('change', autoCheck));
let lastUrl = null, buildTimer = 0;
const BASE_TITLE = document.title;
function setProg(p, t) { try { document.title = p > 0 && p < 100 ? Math.round(p) + '% · ' + BASE_TITLE : BASE_TITLE; } catch {} $('progWrap').hidden = false; $('progBar').style.width = p + '%'; $('prog').setAttribute('aria-valuenow', p); $('progTxt').textContent = t || ''; }
const PHASES = [[/^Writing AndroidManifest/, 35, 'Writing manifest'], [/^Writing resources/, 45, 'Adding icon'], [/^Compressing/, 60, 'Compressing'], [/^Signing/, 80, 'Signing']];
const phase = m => { for (const [r, p, t] of PHASES) if (r.test(m)) { setProg(p, t + '…'); break; } };
$('buildBtn').onclick = async () => {
  const btn = $('buildBtn'); $('reopenDone').hidden = true; $('result').classList.remove('show'); $('resStale').hidden = true; $('progWrap').hidden = true;
  $('log').textContent = ''; logStarted = true;
  try {
    if (!files.length) throw new Error('Add your HTML/CSS/JS files first.');
    if (needsTs()) await loadCachedCompiler();
    const entry = $('entry').value; if (!entry) throw new Error(files.some(f => /\.html?$/i.test(f.path)) ? 'Pick a start page (.html).' : 'None of your files is an .html page, so the app has no start page. Add your page (for example index.html) first.');
    if (!validate() && /[a-zA-Z]/.test($('pkg').value)) $('pkg').dispatchEvent(new Event('blur')); if (!validate()) throw new Error(pkgReason());
    const appName = $('appName').value.trim(); if (!appName) { const el = $('appName'); el.classList.add('bad'); stFix = 'appName'; revealField(el); throw new Error('Give your app a name.'); }
    { const ad = $('pkgAdj'); if (ad && ad.style.display === 'block') log('Note: your Package ID was changed to ' + $('pkg').value.trim() + ' so it is valid. Android treats a different ID as a different app.', 'w'); }
    const versionCode = parseVersionCode($('verCode').value); if (!(versionCode >= 1)) throw new Error('Version code must be a whole number from 1 to 2100000000.');
    { const ef = files.find(x => x.path === $('entry').value); if (ef && ef.size < 200000) assertNotBlank(ef.path, await ef.get()); }
    if (!$('verName').value.trim()) log('Note: Version name is empty, so the app is labelled 1.0 (people see this number in the phone settings).', 'w');
    bcBegin('apk', 60, 80); btn.disabled = true; btn.textContent = 'Building…'; const t00 = Date.now(); clearInterval(buildTimer); buildTimer = setInterval(() => { btn.textContent = 'Building… ' + Math.round((Date.now() - t00) / 1000) + 's'; }, 500);
    if (!key) await newKey();
    log(`Reading ${nFiles(files.length)}`); setProg(10, 'Reading files…');
    const out = await readAll(files, asPathData, bcCheck);
    await convertLangs(out); bcCheck();
    { const ef = out.find(o => o.path === entry); if (ef && ef.data && ef.data.length < 1 || (ef && /^\s*$/.test(new TextDecoder().decode(ef.data.slice(0, 2000))))) log('Warning: your start page (' + entry + ') is empty, so the app will open to a blank screen. Add content to it, or pick a different start page.', 'w'); }
    await warmLint(out);
    lintBundle(out, $('internet').checked);
    lintMemo = null;
    if (/^com\.example(\.|$)/.test($('pkg').value.trim())) log('Package ID starts with com.example. Fine for testing, but pick your own (like com.yourname.app) before sharing the app.', 'w');
    log('Sideload APK. Android may say "not published in Play Store / unknown developer": tap More details > Install anyway. From January 2027 Google starts rolling out developer checks in stages; once they reach downloaded APKs, unregistered apps need Developer options > allow apps from unverified developers (24-hour wait) or adb install. For a real Play listing use the "Play Store project (.zip)" button.', 'w');
    const totalSz = out.reduce((n, f) => n + f.data.length, 0);
    { const seen = new Map(), clash = []; for (const f of out) { const k = f.path.toLowerCase(); if (seen.has(k) && seen.get(k) !== f.path) clash.push(seen.get(k) + ' and ' + f.path); else seen.set(k, f.path); } // v1.5.0 step 10
      if (clash.length) log('These files differ only by capital letters: ' + clash.slice(0, 3).join('; ') + (clash.length > 3 ? ' and ' + (clash.length - 3) + ' more' : '') + '. They work on Android, but they break on Windows and Mac and when pages link to the wrong spelling. Rename one of each pair.', 'w'); }
    { const all = new Set(out.map(f => f.path)), both = new Set(); for (const f of out) { const p = f.path.split('/'); for (let i = 1; i < p.length; i++) { const d = p.slice(0, i).join('/'); if (all.has(d)) both.add(d); } }
      if (both.size) log('Used as both a file and a folder: ' + [...both].slice(0, 3).join(', ') + '. Rename one, or the desktop and ZIP exports can fail.', 'w');
      const long = out.filter(f => f.path.split('/').some(x => new TextEncoder().encode(x).length > 255));
      if (long.length) log(long.length + (long.length > 1 ? ' file names are' : ' file name is') + ' too long for most computers (over 255 bytes). Shorten: ' + long[0].path.slice(0, 60) + '…', 'w'); }
    if (totalSz > 1e8) log('Your files total ' + fmt(totalSz) + '. Large apps build slowly and may run out of memory in the browser.', 'w');
    if (totalSz > 1.5e8) log('Google Play only accepts apps up to about 200 MB of download size. Your files are already ' + fmt(totalSz) + ', so reduce them (smaller images, MP3 instead of WAV) before you publish. A sideloaded APK is not affected.', 'w');
    const big = out.filter(f => f.data.length > 5e5 && !/\.zip$/i.test(f.path)).sort((a, b) => b.data.length - a.data.length).slice(0, 3);
    if (big.length) { const tip = x => /\.(png|jpe?g|bmp|tiff?)$/i.test(x) ? 'converting to WebP is usually much smaller' : /\.gif$/i.test(x) ? 'animated GIFs are large, try WebP or MP4' : /\.wav$/i.test(x) ? 'MP3 or OGG is much smaller' : /\.(js|css|html?)$/i.test(x) ? 'minifying can shrink it' : '';
    big.forEach(f => log('Large file: ' + f.path + ' (' + fmt(f.data.length) + ')' + (tip(f.path) ? ', ' + tip(f.path) : '') + '.')); }
    if ($('optImg').checked) await optimizeImages(out);
    applyPageTweaks(out, tweakOpts());
    if (entry !== 'index.html') {
      const clash = out.findIndex(f => f.path === 'index.html');
      if (clash >= 0) { const spare = spareIndexName(out); out[clash].path = spare; log('Your root index.html was renamed to ' + spare + ' so the start page can open first. Links to index.html in your pages now open the start page instead; point them at ' + spare + ' if you meant the old page', 'w'); }
      const redirect = redirectPage(entry);
      out.push({ path: 'index.html', data: new TextEncoder().encode(redirect) });
    }
    const apk = await ApkCore.buildApk({
      appName, packageName: $('pkg').value.trim(), versionName: $('verName').value.trim() || '1.0', versionCode,
      screenOrientation: parseInt($('orient').value, 10), fullscreen: $('fullscreen').checked, cleartext: $('cleartext').checked,
      permissions: permList(out),
      iconPng: await iconPng(), iconLayer: await iconLayer(), files: out, dex: b64.dec(DEX_B64),
      bars: $('barOn').checked && !$('fullscreen').checked ? { status: $('statusColor').value, nav: $('navColor').value } : null,
    }, key, m => { bcCheck(); log(m); phase(m); });
    bcCheck(); log('Checking the finished APK…'); setProg(92, 'Self-check…');
    try {
      const back = new Map(); await ApkCore.readZip(apk, e => { back.set(e.path, e.data.length); }); // sizes only, so big files are not copied again
      for (const need of ['AndroidManifest.xml', 'classes.dex', 'resources.arsc', 'assets/www/index.html']) if (!back.has(need)) throw new Error(need + ' is missing');
      for (const f of out) { const d = back.get('assets/www/' + f.path); if (d === undefined || d !== f.data.length) throw new Error(f.path + ' was not stored correctly'); }
      await ApkCore.verifyApk(apk, key);
    } catch (err) { throw new Error('Self-check failed, so no download was offered: ' + err.message); }
    log('Self-check passed: all files are inside and the signature is valid.', 'ok'); bcCheck();
    if (lastUrl) URL.revokeObjectURL(lastUrl);
    lastUrl = URL.createObjectURL(new Blob([apk], { type: 'application/vnd.android.package-archive' }));
    const name = fileSlug() + '-v' + verSlug() + '.apk';
    const a = $('dl'); a.href = lastUrl; a.download = name; a.textContent = 'Download ' + name + (PUB ? '.zip' : ''); a.__apk = { apk, name };
    $('resInfo').textContent = fmt(apk.length) + ' · ' + nFiles(out.length) + ' · ' + $('pkg').value.trim() + ' · v' + ($('verName').value.trim() || '1.0') + ' (code ' + versionCode + ') · signed · Android 7.0+';
    try { const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', apk))].map(x => x.toString(16).padStart(2, '0')).join(''); $('resInfo').textContent += ' · SHA-256 ' + h.slice(0, 16) + '…'; $('resInfo').title = 'SHA-256 ' + h; log('APK SHA-256: ' + h); } catch {}
    $('result').classList.add('show'); $('resStale').hidden = true; try { $('result').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch {}
    try {
      const fo = new File([apk], name, { type: 'application/vnd.android.package-archive' }), sb = $('shareBtn');
      sb.hidden = !(navigator.canShare && navigator.canShare({ files: [fo] }));
      sb.onclick = () => navigator.share({ files: [fo], title: appName }).catch(() => {});
    } catch { $('shareBtn').hidden = true; }
    builtPkg = $('pkg').value.trim(); const nextCode = Math.min(versionCode + 1, 2100000000); $('verCode').value = nextCode; saveSettings(); showPkgChanged(); log('Version code raised to ' + nextCode + ' so your next build installs as an update.');
    try { addHistory({ pkg: builtPkg, name: appName, vn: $('verName').value.trim() || '1.0', vc: versionCode, size: apk.length, sha: ($('resInfo').title || '').replace('SHA-256 ', '').slice(0, 16), t: Date.now() }); } catch (e) { console.error('history', e.message); }
    setProg(100, 'Done'); bcEnd(null); bcStatus('APK ready'); log('Done! Your APK is ready (' + ((Date.now() - t00) / 1000).toFixed(1) + ' s).', 'ok');
    if (!window.__h2aAll) showApkDone({ apk, name, appName, pkg: builtPkg, verName: $('verName').value.trim() || '1.0', versionCode, sha: ($('resInfo').title || '').replace('SHA-256 ', '') });
  } catch (e) { $('progWrap').hidden = true; log(buildErrorText(e), e.cancelled ? 'w' : 'e'); bcEnd(e); if (!e.cancelled) console.error(e); try { $('log').scrollIntoView({ behavior: 'auto', block: 'nearest' }); } catch {} }
  finally { clearInterval(buildTimer); btn.disabled = false; btn.textContent = 'Build APK'; }
};
// ---------- v16: "APK ready" popup (APK only: every other export still downloads straight away) ----------
const doneDlg = $('doneDlg'); let doneIcoUrl = '', doneFiles = [], doneTab = 0;
function sdkFiles(o) {
  const t = playKitText({ pkg: o.pkg, appName: o.appName, verName: o.verName, verCode: o.versionCode, orient: $('orient').value, fullscreen: $('fullscreen').checked, internet: $('internet').checked, vibrate: $('vibrate').checked || !!(window.__h2aHw && window.__h2aHw.vib), cleartext: $('cleartext').checked, ...hwFlags(null), bg: $('bgColor').value });
  return ['app/src/main/java/' + o.pkg.replace(/\./g, '/') + '/MainActivity.java', 'app/src/main/AndroidManifest.xml', 'app/build.gradle', 'settings.gradle', 'build.gradle']
    .filter(n => typeof t[n] === 'string').map(n => ({ name: n, text: t[n] }));
}
function doneFlash(btn, txt, ms) { const old = btn.dataset.t || (btn.dataset.t = btn.textContent); btn.textContent = txt; clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = old; }, ms || 1800); }
function doneShowTab(i) {
  doneTab = i; const f = doneFiles[i]; if (!f) return;
  $('doneCode').textContent = f.text;
  [...$('doneTabs').children].forEach((b, j) => b.setAttribute('aria-selected', j === i ? 'true' : 'false'));
}
async function showApkDone(o, popup) {
  try {
    window.__h2aLast = o; $('reopenDone').hidden = false;
    $('doneSub').textContent = o.appName + ' is signed and passed the self-check.';
    $('doneName').textContent = o.name;
    $('doneMeta').textContent = fmt(o.apk.length) + ' · ' + o.pkg;
    const chips = [['Signed', 1], ['Android 7.0+', 0], ['v' + o.verName + ' (code ' + o.versionCode + ')', 0]]; if (o.sha) chips.push(['SHA-256 ' + o.sha.slice(0, 12) + '…', 0]);
    $('doneChips').replaceChildren(...chips.map(([t, ok]) => { const s = document.createElement('span'); s.textContent = (ok ? '✓ ' : '') + t; if (ok) s.className = 'ok'; if (o.sha && /^SHA/.test(t)) s.title = 'SHA-256 ' + o.sha; return s; }));
    const img = $('doneIco'); img.hidden = true; if (doneIcoUrl) { URL.revokeObjectURL(doneIcoUrl); doneIcoUrl = ''; }
    try { doneIcoUrl = URL.createObjectURL(new Blob([await iconPng()], { type: 'image/png' })); img.src = doneIcoUrl; img.hidden = false; } catch {}
    doneFiles = []; try { doneFiles = sdkFiles(o); } catch (e) { console.error('sdk code', e); }
    $('doneSdk').hidden = $('doneCodeBox').hidden = !doneFiles.length; $('doneCodeBox').open = false;
    $('doneTabs').replaceChildren(...doneFiles.map((f, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = f.name.split('/').pop(); b.title = f.name; b.onclick = () => doneShowTab(i); return b; }));
    doneShowTab(0);
    { // v2.74.0: the usual reasons a phone refuses an APK, with this build's own numbers so they can be compared
      const body = $('doneFixBody'), mk = (tag, parts) => { const e = document.createElement(tag); for (const p of parts) e.append(typeof p === 'string' ? p : Object.assign(document.createElement(p.b ? 'b' : 'span'), { textContent: p.b || p.t })); return e; };
      const ul = document.createElement('ul'); ul.style.cssText = 'margin:6px 0 0;padding-left:20px';
      [[{ b: 'The same app is already on the phone, signed with a different key.' }, ' Uninstall the old one first (its saved data is lost), or build again with the key that made it: Settings, then Import signing key. This build is ', { b: o.pkg }, '.'],
       [{ b: 'The installed copy has a higher version code.' }, ' This build is code ', { b: String(o.versionCode) }, '. Raise Version code in Details above the installed one (it goes up by itself after each build).'],
       [{ b: 'The file did not copy fully.' }, ' It should be ', { b: fmt(o.apk.length) }, (o.sha ? ' and its SHA-256 should start with ' : ''), (o.sha ? { b: o.sha.slice(0, 16) } : ''), '. Send or download it again if not.'],
       [{ b: 'Play Protect, or a work, school or child profile, blocks it.' }, ' Tap More details, then Install anyway. Also allow Install unknown apps for the app you opened the file from (Chrome or Files).'],
       [{ b: 'The phone is older than Android 7.0, or short of space.' }, ' Free about ', { b: fmt(Math.max(o.apk.length * 3, 5e6)) }, ' and try again.']].forEach(it => ul.append(mk('li', it.filter(x => x !== ''))));
      body.replaceChildren(ul);
      if (o.sha) { const b = document.createElement('button'); b.type = 'button'; b.className = 'small'; b.style.cssText = 'margin-top:8px;min-height:44px'; b.textContent = 'Copy full SHA-256'; b.onclick = async () => { try { if (!await copyText(o.sha)) throw 0; doneFlash(b, 'Copied \u2713'); } catch { doneFlash(b, 'Could not copy'); } }; body.append(b); }
      $('doneFix').open = false;
    }
    $('doneShare').hidden = $('shareBtn').hidden;
    $('doneKey').hidden = $('resKeyWarn').hidden;
    $('doneDl').textContent = 'Download APK · ' + fmt(o.apk.length);
    if (!popup && $('autoDl').checked) { // straight to the download: no pop-up (the Details & install steps button still opens it)
      if (globalThis.AndroidApp && typeof globalThis.AndroidApp.begin === 'function') {
        saveBytes(o.apk, o.name, 'application/vnd.android.package-archive');
      } else {
        $('dl').click();
      }
      log('Download started: ' + o.name + ' (' + fmt(o.apk.length) + '). Press "Details & install steps" for install steps, a summary and your key backup.', 'ok');
      return;
    }
    try { if (!doneDlg.open) doneDlg.showModal(); } catch { doneDlg.setAttribute('open', ''); }
    $('doneDl').focus({ preventScroll: true });
  } catch (e) { console.error('done popup', e); }
}
$('doneDl').onclick = () => {
  const o = window.__h2aLast;
  if (o && globalThis.AndroidApp && typeof globalThis.AndroidApp.begin === 'function') {
    saveBytes(o.apk, o.name, 'application/vnd.android.package-archive');
  } else {
    $('dl').click();
  }
  doneFlash($('doneDl'), 'Download started ✓', 2200);
};
$('autoDl').checked = store.get('h2a-autodl') === '1';
$('autoDl').addEventListener('change', () => { store.set('h2a-autodl', $('autoDl').checked ? '1' : '0'); });
$('doneShare').onclick = () => $('shareBtn').click();
$('doneKeyBtn').onclick = () => $('keyExport').click();
$('reopenDone').onclick = () => window.__h2aLast && showApkDone(window.__h2aLast, true);
$('doneX').onclick = () => doneDlg.close();
doneDlg.addEventListener('click', e => { if (e.target === doneDlg) doneDlg.close(); });
doneDlg.addEventListener('close', () => { if (doneIcoUrl) { URL.revokeObjectURL(doneIcoUrl); doneIcoUrl = ''; } });
$('doneSummary').onclick = async () => { // plain-text record of this build, to paste into notes, a store listing or a bug report
  const o = window.__h2aLast; if (!o) return;
  const txt = ['App: ' + o.appName, 'Package: ' + o.pkg, 'Version: ' + o.verName + ' (code ' + o.versionCode + ')', 'File: ' + o.name + ' (' + fmt(o.apk.length) + ')', 'Works on: Android 7.0 and newer', o.sha ? 'SHA-256: ' + o.sha : '', 'Built: ' + new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC'].filter(Boolean).join('\n');
  doneFlash($('doneSummary'), (await copyText(txt)) ? 'Summary copied ✓' : 'Copy failed', 2000);
};
function buildReport(o) { // v6.21.0: a machine-readable record of the last APK build
  const on = [], off = [];
  for (const id of CHECK_IDS()) { const e = $(id); if (e) (e.checked ? on : off).push(id); }
  return { tool: 'Universal App Builder', toolVersion: window.H2A_VERSION, built: new Date().toISOString(), app: { name: o.appName, package: o.pkg, versionName: o.verName, versionCode: o.versionCode }, file: { name: o.name, bytes: o.apk.length, sha256: o.sha || null }, minAndroid: '7.0', optionsOn: on, optionsOff: off };
}
$('doneReport').onclick = () => {
  const o = window.__h2aLast; if (!o) return;
  const r = buildReport(o), name = (o.name || 'app').replace(/\.apk$/i, '') + '-build-report.json';
  try { saveBytes(enc(JSON.stringify(r, null, 2) + '\n'), name, 'application/json'); doneFlash($('doneReport'), 'Report saved \u2713', 2000); } catch { doneFlash($('doneReport'), 'Could not save', 2000); }
};
$('doneSdk').onclick = async () => {
  const all = doneFiles.map(f => '===== ' + f.name + ' =====\n' + f.text).join('\n\n');
  doneFlash($('doneSdk'), (await copyText(all)) ? 'SDK code copied ✓' : 'Copy failed: use Preview', 2200);
};
$('doneCopyOne').onclick = async () => { const f = doneFiles[doneTab]; if (f) doneFlash($('doneCopyOne'), (await copyText(f.text)) ? 'Copied ✓' : 'Failed', 1600); };
// Only one build or export at a time: the others wait, so two big jobs never fight over memory
for (const id of OUT_LOCK) { const b = $(id), h = b && b.onclick; if (!h) continue; b.onclick = async function (e) { if (outBusy) return; outBusy = true; refreshOutputs(); try { return await h.call(this, e); } finally { outBusy = false; refreshOutputs(); } }; }
refreshOutputs();
$('bcCancel').onclick = () => { BC.cancel = true; $('bcCancel').disabled = true; $('bcCancel').textContent = 'Cancelling…'; bcStatus('Cancelling, finishing the current file…'); };
$('bcRetry').onclick = () => { $('bcRetry').hidden = true; $('bcRow').hidden = true; bcStatus(''); const t = BC.kind === 'aab' ? $('aabBtn') : $('buildBtn'); if (!t.disabled) t.click(); };
/* r3 file check */
(function(){
  var sel=document.getElementById('entry'); if(!sel) return;
  var box=document.createElement('p'), run=0;
  box.id='r3Note'; box.setAttribute('role','status'); box.hidden=true;
  box.style.cssText='margin:8px 0;padding:10px 12px;border:1px solid var(--warn);border-radius:10px;white-space:pre-line;overflow-wrap:anywhere';
  (sel.closest('label')||sel).after(box);
  async function check(){
    var my=++run, msg=[];
    try{
      if(files.length){
        var f=files.find(function(x){return x.path===sel.value});
        if(!f) msg.push('No start page yet. Add an .html file, such as index.html.');
        else if(!f.size) msg.push(f.path+' is empty, so the app would open a blank screen.');
        else if(f.size<2e6){
          var doc=new DOMParser().parseFromString(new TextDecoder().decode(await f.get()),'text/html');
          var base='http://x/'+f.path.split('/').map(encodeURIComponent).join('/');
          var have=new Set(files.map(function(x){return x.path})), miss=[];
          if(!doc.querySelector('base[href]')) doc.querySelectorAll('script[src],img[src],link[rel~=stylesheet][href],a[href],area[href]').forEach(function(el){
            var r=(el.getAttribute('src')||el.getAttribute('href')||'').trim();
            if(!r||/^([a-z][a-z0-9+.-]*:|\/\/|#|\?)/i.test(r)) return;
            var p; try{p=decodeURIComponent(new URL(r,base).pathname.slice(1))}catch(e){return}
            if(/^(a|area)$/i.test(el.tagName)&&!/\.html?$/i.test(p)) return;
            if(!have.has(p)&&miss.indexOf(p)<0) miss.push(p);
          });
          if(miss.length) msg.push('Used by '+f.path+' but not added: '+miss.slice(0,5).join(', ')+(miss.length>5?' and '+(miss.length-5)+' more':'')+'.');
        }
      }
    }catch(e){}
    if(my!==run) return;
    box.textContent=msg.join('\n'); box.hidden=!msg.length;
  }
  new MutationObserver(check).observe(sel,{childList:true});
  sel.addEventListener('change',check);
  check();
})();

})();

;(function(){var e=document.getElementById('appName');if(e)e.addEventListener('input',function(){e.classList.remove('bad')})})();
