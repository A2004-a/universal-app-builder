/** Tools that work on folders: make a project, edit it, check it, see it, build it, verify the packages. No window needed. */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { listTemplates, getTemplate } from '../../../src/features/template-manager/templates.js';
import { analyzeProject } from '../../../src/services/validation-service/project-analyzer.js';
import { formatBytes } from '../../../src/utils/bytes.js';
import { listZipEntries } from '../../../src/utils/zip-utils.js';
import { createStaticServer } from '../../serve.js';
import { testDmg } from '../../uab.js';
import { projectName } from '../project-details.js';
import { packagesFolder, readProject } from '../project-source.js';
import { ROOT, loadEngines } from '../engines.js';
import { FORMATS, TARGETS } from '../package-app.js';
import { BrowserDriver, browserVersion, findBrowser, findMacApp } from './drivers.js';
import { refusePrivateKey } from './files.js';

export const S = (description, more = {}) => ({ type: 'string', description, ...more });
export const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
export const READ = { readOnlyHint: true, openWorldHint: false };
export const ADD = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
export const CHANGE = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };

const TEXT_MAX = 200000; const keyDir = () => path.join(os.homedir(), '.universal-app-builder', 'keys');
const SETTINGS = {
  name: S('App name'), id: S('Package ID such as com.yourname.app. It cannot change after you publish'), version: S('Version such as 1.2.0'),
  code: { type: 'integer', minimum: 1, maximum: 2100000000, description: 'Android version code; raise it for every update' }, entry: S('Start page, for example index.html'), icon: S('Square PNG inside the project'),
  size: S('Desktop window size such as 1100x750'), background: S('Colour while the app loads, such as #1c5fd0'), category: S('Mac category such as productivity'), copyright: S('Copyright line'),
  keep: { type: 'array', items: S('Folder or file', { minLength: 1 }), description: 'Folders or files to pack although no page uses them, such as ["docs"], or ["all"]' },
};
const BAD = {
  id: [/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/, 'Use letters, digits and dots, like com.yourname.app.'], version: [/^\d+(\.\d+){0,3}([-+.][\w.-]+)?$/, 'Use numbers, like 1.2.0.'],
  size: [/^\d{3,4}x\d{3,4}$/, 'It looks like 1100x750.'], background: [/^#[0-9a-f]{6}$/i, 'It looks like #1c5fd0.'], name: [/\S/, 'It is empty.'],
};
export const TARGET_LIST = [...TARGETS, ...Object.entries(FORMATS).flatMap(([p, l]) => l.map((f) => `${p}:${f}`)), 'all'];

/** The command line says --keep; here it is a setting. */
const forTools = (note) => note.replace('use --keep with their names, or --keep all', 'use the keep setting with their names, or "all"');
const isText = (b) => { const h = b.subarray(0, 8000); if (h.includes(0)) return false; try { new TextDecoder('utf-8', { fatal: true }).decode(h.length === b.length ? b : h.subarray(0, h.length - 4)); return true; } catch { return false; } };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const readSettings = (dir) => { const f = path.join(dir, 'uab.json'); if (!fs.existsSync(f)) return {}; try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Error(`uab.json is not valid JSON: ${e.message}`); } };

/** Runs the command line builder in its own process, so a cancelled request really stops and the server keeps answering. */
function runBuild(args, ctx) {
  return new Promise((yes, no) => {
    const c = spawn(process.execPath, [path.join(ROOT, 'scripts/uab.js'), 'build', ...args], { stdio: ['ignore', 'pipe', 'pipe'], signal: ctx.signal });
    let out = ''; let err = '';
    c.stdout.on('data', (d) => { out += d; for (const l of String(d).split('\n')) if (l.trim()) ctx.progress(l.trim().replace(/\s+/g, ' ')); }); c.stderr.on('data', (d) => { err += d; });
    c.on('error', no); c.on('close', (code) => (code === 0 ? yes(out) : no(new Error(err.replace(/^Error: /, '').trim() || out.trim() || `The build stopped with code ${code}.`))));
  });
}

const gunzip = (b) => { try { return zlib.gunzipSync(b); } catch { throw new Error('The file is damaged: it cannot be unpacked.'); } };
/** The parts of a .deb, each unpacked once: gzip carries a checksum, so damage shows. */
function debParts(b) {
  const parts = new Map(); const text = (from, to) => Buffer.from(b.subarray(from, to)).toString('latin1').trim();
  for (let at = 8; at < b.length;) {
    const size = Number(text(at + 48, at + 58)); if (text(at + 58, at + 60) !== '`' || !Number.isInteger(size) || at + 60 + size > b.length) throw new Error('The file is damaged: it ends too early or its list of parts is wrong.');
    const name = text(at, at + 16).replace(/\/$/, ''); const data = b.subarray(at + 60, at + 60 + size); parts.set(name, name.endsWith('.gz') ? gunzip(data) : data); at += 60 + size + (size % 2);
  }
  return parts;
}

async function verifyPackage(file) {
  const b = new Uint8Array(fs.readFileSync(file)); const n = path.basename(file).toLowerCase(); const r = { file, size: formatBytes(b.length), sha256: sha(b) }; const e = loadEngines();
  const need = (ok, why) => { if (!ok) throw new Error(why); }; const has = (names, ...w) => { for (const x of w) need(names.includes(x), `${x} is missing inside the package.`); };
  const done = (kind, checks) => ({ ...r, kind, ok: true, checks });
  try {
    if (/\.(apk|aab)$/.test(n)) {
      const apk = n.endsWith('.apk'); has(listZipEntries(b).map((x) => x.name), ...(apk ? ['AndroidManifest.xml', 'classes.dex', 'resources.arsc'] : ['base/manifest/AndroidManifest.xml', 'BundleConfig.pb']));
      await e.ApkCore.readZip(b, () => {}); // every file inside, against its checksum
      const keys = fs.existsSync(keyDir()) ? fs.readdirSync(keyDir()).filter((k) => k.endsWith('.json')) : []; let signer = null; let last = null;
      for (const k of keys) {
        try { const j = JSON.parse(fs.readFileSync(path.join(keyDir(), k), 'utf8')); const key = { spki: new Uint8Array(Buffer.from(j.spki, 'base64')), cert: new Uint8Array(Buffer.from(j.cert, 'base64')) }; const v = await e.ApkCore[apk ? 'verifyApk' : 'verifyJar'](b, key); if (v === true || v?.ok || v?.valid) { signer = k.replace(/\.json$/, ''); break; } } catch (x) { last = x; if (/digest|damaged|missing|not found/.test(x.message) && apk) throw x; }
      }
      return { ...done(apk ? 'Android app' : 'Google Play bundle', ['the needed parts are inside', signer ? 'the signature is valid' : 'signature not confirmed']), signedWith: signer || `none of the keys in ${keyDir()}${last && !apk ? ` (${last.message})` : ''}` };
    }
    if (n.endsWith('.exe')) {
      const v = new DataView(b.buffer, b.byteOffset, b.length); const pe = v.getUint32(0x3c, true); need(v.getUint32(pe, true) === 0x4550, 'This is not a Windows program.');
      const c = new Uint8Array(b); const at = pe + 88; const sum = v.getUint32(at, true); new DataView(c.buffer).setUint32(at, 0, true); need(e.peChecksum(c) === sum, 'The checksum is wrong, so the file is damaged or was changed.');
      const inside = e.parseExe(b).files; need(inside.has('__cfg'), 'This .exe was not made by Universal App Builder.'); return { ...done('Windows program', ['checksum is right', `${inside.size - 1} app files inside`]), note: 'Not code-signed, so Windows may show a SmartScreen warning.' };
    }
    if (n.endsWith('.dmg')) {
      if (process.platform !== 'darwin') { need(Buffer.from(b.subarray(b.length - 512, b.length - 508)).toString() === 'koly', 'This is not a disk image.'); return done('Mac disk image', ['the closing block is there; open it on a Mac for the full test']); }
      const t = await testDmg(file); const r2 = done('Mac disk image', ['the disk opens', 'the signature is valid', ...(t.started ? [`the app starts and shows "${t.title}"`] : [])]); return t.started ? r2 : { ...r2, note: 'Not started: macOS marks this file as downloaded, so the person has to allow the app once (right-click it, then Open, or System Settings > Privacy & Security > Open Anyway).' };
    }
    if (/\.(zip|msix)$/.test(n)) {
      const list = listZipEntries(b).map((x) => x.name); if (n.endsWith('.msix')) { has(list, 'AppxManifest.xml', 'AppxBlockMap.xml', 'App.exe'); await e.ApkCore.readZip(b, () => {}); return done('Windows Store package', ['manifest, block map and program are inside', `all ${list.length} files can be read`]); }
      const files = await e.ApkCore.readZip(b); need(files.length, 'The ZIP is empty.'); return done('ZIP', [`all ${files.length} files can be read`]);
    }
    if (n.endsWith('.deb')) { need(Buffer.from(b.subarray(0, 8)).toString() === '!<arch>\n', 'This is not a Debian package.'); const parts = debParts(b); need(parts.has('debian-binary') && [...parts.keys()].some((k) => k.startsWith('control.tar')) && [...parts.keys()].some((k) => k.startsWith('data.tar')), 'A part of the package is missing.'); return done('Debian package', ['the package header is right', `all ${parts.size} parts can be read`]); }
    if (/\.(tar\.gz|tgz)$/.test(n)) { const raw = gunzip(b); need(raw.length % 512 === 0 && Buffer.from(raw.subarray(257, 262)).toString() === 'ustar', 'This is not a tar archive.'); return done('Linux archive', ['unpacks without errors']); }
  } catch (x) { return { ...r, ok: false, problem: x.message }; }
  throw new Error('Give an .apk, .aab, .exe, .msix, .zip, .dmg, .deb or .tar.gz file.');
}

export function projectTools(files, version) {
  const { roots, at, put, trash } = files;
  const project = (p) => at(p, { exists: true, kind: 'folder' });
  const isProject = (d) => fs.existsSync(path.join(d, 'index.html')) || fs.existsSync(path.join(d, 'uab.json'));
  const PROJECT = S('Project folder', { minLength: 1 });
  const summary = (dir) => {
    const s = readSettings(dir); const r = readProject(dir); const page = r.files.find((f) => f.path === (s.entry || 'index.html'));
    return { project: dir, ...(r.note ? { pages: r.root, note: forTools(r.note) } : {}), ...(r.needsBuild ? { needsBuild: r.needsBuild } : {}), name: s.name || projectName(r, page && new TextDecoder().decode(page.data)), id: s.id || null, version: s.version || null, files: r.files.length, size: formatBytes(r.files.reduce((n, f) => n + f.data.length, 0)) };
  };

  return [
    { name: 'builder_info', title: 'About this builder', annotations: READ, inputSchema: obj({}),
      description: 'What this server can do here: version, allowed folders, build targets, templates, which browser and Mac app it can drive. Call this first.',
      run: () => { const b = findBrowser(); const m = findMacApp(); return { version, node: process.versions.node, system: `${process.platform} ${process.arch}`, allowedFolders: roots, targets: Object.fromEntries(Object.entries(FORMATS).map(([k, v]) => [k, v.map((f) => `${k}:${f}`)])), templates: listTemplates().map((t) => ({ id: t.id, name: t.name, about: t.description })), browser: b ? browserVersion(b) : 'none found; set UAB_BROWSER to a Chrome-family browser', macApp: m.app || m.why }; } },

    { name: 'project_list', title: 'List projects', annotations: READ, inputSchema: obj({}),
      description: 'Web app projects in the allowed folders (folders with an index.html or uab.json, up to two levels deep).',
      run: () => {
        const out = []; const walk = (d, depth) => { if (isProject(d)) { try { out.push(summary(d)); } catch (e) { out.push({ project: d, problem: e.message }); } return; } if (depth) for (const x of fs.readdirSync(d, { withFileTypes: true })) if (x.isDirectory() && !x.name.startsWith('.') && !['node_modules', 'dist', 'releases', 'Library'].includes(x.name) && out.length < 100) { try { walk(path.join(d, x.name), depth - 1); } catch { /* not readable */ } } };
        for (const r of roots) walk(r, 2); return { allowedFolders: roots, projects: out };
      } },

    { name: 'project_create', title: 'Create a project', annotations: ADD, description: 'Makes a new project folder from a starter template and saves its settings in uab.json. Never touches a folder that already has files.',
      inputSchema: obj({ folder: S('New folder, for example my-app', { minLength: 1 }), template: { type: 'string', enum: listTemplates().map((t) => t.id), description: 'Starter (default blank-html)' }, name: SETTINGS.name, id: SETTINGS.id }, ['folder']),
      run: ({ folder, template = 'blank-html', name, id }) => {
        const dir = at(folder, { write: true, kind: 'folder' }); if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error(`${dir} already has files in it.`);
        const s = clean({ ...(name ? { name } : {}), ...(id ? { id } : {}) }); const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
        for (const f of getTemplate(template).files) put(path.join(dir, f.path), f.path === 'index.html' && name ? new TextDecoder().decode(f.data).replace(/<title>[^<]*<\/title>/, () => `<title>${esc(name)}</title>`) : f.data);
        if (Object.keys(s).length) put(path.join(dir, 'uab.json'), `${JSON.stringify(s, null, 2)}\n`);
        return { created: dir, files: readProject(dir).files.map((f) => f.path) };
      } },

    { name: 'project_files', title: 'List project files', annotations: READ, inputSchema: obj({ project: PROJECT }, ['project']),
      description: 'The files that would go into the app. Hidden files, keys, node_modules and finished packages are never packed, so they are not listed. Folders no page uses, such as tests and docs, are left out and named in the note; the keep setting brings them back.',
      run: ({ project: p }) => { const l = readProject(project(p)).files; return { ...summary(project(p)), list: l.slice(0, 2000).map((f) => `${f.path} (${formatBytes(f.data.length)})`) }; } },

    { name: 'file_read', title: 'Read a file', annotations: READ, inputSchema: obj({ path: S('File', { minLength: 1 }), from_line: { type: 'integer', minimum: 1 }, lines: { type: 'integer', minimum: 1 } }, ['path']),
      description: 'Reads a text file, or shows a PNG picture. Files that hold a private signing key are refused.',
      run: ({ path: p, from_line: from = 1, lines }) => {
        const f = at(p, { exists: true, kind: 'file' }); const b = fs.readFileSync(f);
        if (/\.png$/i.test(f) && b.length < 5e6) return [`${f} (${formatBytes(b.length)})`, { png: b.toString('base64') }];
        if (!isText(b)) return { file: f, size: formatBytes(b.length), sha256: sha(b), note: 'Not a text file.' };
        const t = b.toString('utf8'); refusePrivateKey(t, path.basename(f)); const all = t.split('\n'); if (from > all.length) throw new Error(`The file has only ${all.length} lines.`); const part = all.slice(from - 1, lines ? from - 1 + lines : undefined).join('\n');
        if (part.length > TEXT_MAX) throw new Error(`That is ${part.length} characters; the limit is ${TEXT_MAX}. The file has ${all.length} lines: use from_line and lines.`); return part || '(empty)';
      } },

    { name: 'file_write', title: 'Write a file', annotations: CHANGE, inputSchema: obj({ path: S('File', { minLength: 1 }), content: S('The whole file'), base64: { type: 'boolean', description: 'content is base64, for pictures and other binary files' }, overwrite: { type: 'boolean', description: 'Needed when the file exists' } }, ['path', 'content']),
      description: 'Creates a file, and its folders. Replacing one needs overwrite; the old version is kept in .uab-trash.',
      run: ({ path: p, content, base64, overwrite }) => {
        const f = at(p, { write: true, kind: 'file' }); const there = fs.existsSync(f); if (there && !overwrite) throw new Error(`${f} already exists. Use file_edit to change part of it, or pass overwrite.`);
        if (base64 && !/^[A-Za-z0-9+/\s]*={0,2}\s*$/.test(content)) throw new Error('content is not valid base64.');
        const d = Buffer.from(content, base64 ? 'base64' : 'utf8'); const kept = there ? trash(f) : undefined; put(f, d); return { saved: f, size: formatBytes(d.length), ...(kept ? { oldVersion: kept } : {}) };
      } },

    { name: 'file_edit', title: 'Edit a file', annotations: CHANGE, inputSchema: obj({ path: S('File', { minLength: 1 }), old_text: S('Exact text to replace', { minLength: 1 }), new_text: S('Text to put there'), all: { type: 'boolean', description: 'Replace every match instead of requiring exactly one' } }, ['path', 'old_text', 'new_text']),
      description: 'Replaces exact text in a file. Fails without changing anything when the text is missing or appears more than once.',
      run: ({ path: p, old_text: a, new_text: b, all }) => {
        const f = at(p, { write: true, exists: true, kind: 'file' }); const raw = fs.readFileSync(f); if (!isText(raw)) throw new Error('Not a text file.'); const t = raw.toString('utf8');
        // Windows files end lines with \r\n, which file_read shows but few assistants repeat.
        if (!t.includes(a) && t.includes('\r\n')) { const crlf = (s) => s.replace(/\r?\n/g, '\r\n'); a = crlf(a); b = crlf(b); }
        const n = t.split(a).length - 1;
        if (!n) throw new Error('old_text is not in the file.'); if (n > 1 && !all) throw new Error(`old_text appears ${n} times. Give more of the text around it, or pass all.`);
        fs.writeFileSync(f, t.split(a).join(b)); return { saved: f, replaced: n };
      } },

    { name: 'file_move', title: 'Rename or move', annotations: ADD, inputSchema: obj({ from: S('File or folder', { minLength: 1 }), to: S('New path; must not exist', { minLength: 1 }) }, ['from', 'to']),
      description: 'Renames or moves a file or folder inside the allowed folders. Never replaces anything.',
      run: ({ from, to }) => { const a = at(from, { write: true, exists: true }); const b = at(to, { write: true }); if (roots.includes(a)) throw new Error('An allowed folder itself cannot be moved.'); if (fs.existsSync(b)) throw new Error(`${b} already exists.`); if (b.startsWith(a + path.sep)) throw new Error('A folder cannot be moved into itself.'); fs.mkdirSync(path.dirname(b), { recursive: true }); fs.renameSync(a, b); return { from: a, to: b }; } },

    { name: 'file_delete', title: 'Delete', annotations: CHANGE, inputSchema: obj({ path: S('File or folder', { minLength: 1 }) }, ['path']),
      description: 'Removes a file or folder by moving it to the hidden .uab-trash folder, so the person can still get it back.',
      run: ({ path: p }) => { const f = at(p, { write: true, exists: true }); return { removed: f, keptAt: trash(f) }; } },

    { name: 'project_settings', title: 'Project settings', annotations: ADD, inputSchema: obj({ project: PROJECT, set: { ...obj(SETTINGS), description: 'Only the settings to change. Leave out to just read.' } }, ['project']),
      description: 'Reads or changes the app details saved in uab.json: name, package ID, version, version code, icon, start page, window size, extra files to keep. project_build and app_load use them.',
      run: ({ project: p, set }) => {
        const dir = project(p); const s = readSettings(dir); if (!set || !Object.keys(set).length) return { project: dir, settings: s };
        clean(set); for (const k of ['entry', 'icon']) if (set[k]) at(path.join(dir, set[k]), { exists: true, kind: 'file' });
        const f = at(path.join(dir, 'uab.json'), { write: true }); const next = { ...s, ...set }; put(f, `${JSON.stringify(next, null, 2)}\n`); return { project: dir, settings: next };
      } },

    { name: 'project_check', title: 'Check a project', annotations: READ, inputSchema: obj({ project: PROJECT }, ['project']),
      description: 'Finds problems before building: missing files, possible secrets in the code, features that do not work on some platforms, missing phone layout, frameworks that need their own build first.',
      run: ({ project: p }) => {
        const dir = project(p); const got = readProject(dir); const r = analyzeProject(got.files, readSettings(dir)); return { project: dir, ...(got.note ? { pages: got.root, note: forTools(got.note) } : {}), ...(got.needsBuild ? { needsBuild: got.needsBuild } : {}), ...(got.choose ? { choose: `The pages are in one of these folders: ${got.choose.join(', ')}` } : {}), type: r.projectType, startPage: r.entry, files: r.totalFiles, size: r.totalSizeLabel, frameworks: r.frameworkInfo.frameworks, missingFiles: r.missingResources, security: r.securityFindings, unsupported: r.unsupportedApis, layout: r.responsive.issues, webAddresses: r.externalDependencies.slice(0, 30), advice: r.platformSuggestions };
      } },

    { name: 'project_preview', title: 'See a project run', annotations: { ...READ, openWorldHint: true }, inputSchema: obj({ project: PROJECT, page: S('Page (default: the start page)'), width: { type: 'integer', minimum: 240, maximum: 3840 }, height: { type: 'integer', minimum: 240, maximum: 3840 }, script: S('JavaScript to run in the app first, for example document.querySelector("#start").click()'), wait_ms: { type: 'integer', minimum: 0, maximum: 15000 } }, ['project']),
      description: 'Opens the project in a hidden browser and returns a picture plus every error the page reported. Default size is a phone, 390x844. Use script to click through the app.',
      run: async ({ project: p, page, width = 390, height = 844, script, wait_ms: ms = 600 }) => {
        const dir = project(p); const file = findBrowser(); if (!file) throw new Error('No Chrome-family browser was found. Set UAB_BROWSER to one.');
        const { root, needsBuild } = readProject(dir); if (needsBuild) throw new Error(needsBuild);
        const start = page || readSettings(dir).entry || 'index.html'; at(path.join(root, start), { exists: true, kind: 'file' });
        const web = createStaticServer(root); await new Promise((r) => { web.listen(0, '127.0.0.1', r); });
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uab-shot-')); const errors = []; const d = new BrowserDriver({ file, url: `http://127.0.0.1:${web.address().port}/${start.split(/[\\/]/).map(encodeURIComponent).join('/')}`, hidden: true, folder: tmp, width, height });
        d.on('error-seen', (e) => { if (!/favicon\.ico/.test(e)) errors.push(e); }); d.on('dialog', (x) => errors.push(`The page showed: ${x.message}`));
        try {
          await d.start(); let result;
          if (script) { const { js } = await import('./app-tools.js'); result = JSON.parse(await d.eval(js(script, 'JSON.stringify(v===undefined?null:v)'), 20000) || 'null'); }
          await new Promise((r) => { setTimeout(r, ms); }); const s = await d.shot();
          return [{ page: start, size: `${s.width}x${s.height}`, title: await d.eval('return document.title'), errors, ...(script ? { result } : {}) }, s];
        } finally { await d.close(); web.close(); web.closeAllConnections(); fs.rmSync(tmp, { recursive: true, force: true }); }
      } },

    { name: 'project_build', title: 'Build packages', annotations: CHANGE, queue: 'build', inputSchema: obj({ project: PROJECT, targets: { type: 'array', items: { type: 'string', enum: TARGET_LIST }, minItems: 1, description: 'For example ["macos:dmg","windows:exe","android:apk"], or ["all"]' }, out: S('Output folder (default: dist inside the project, or apps when dist holds files of the project itself)'), ...SETTINGS, test: { type: 'boolean', description: 'On a Mac: open the finished .dmg and start the app once' } }, ['project', 'targets']),
      description: 'Builds real packages without a window: .dmg and .app for Mac, .exe/.zip/.msix for Windows, .apk/.aab for Android, .deb/.tar.gz for Linux, PWA, Xcode kit. Every file is checked after it is made. Settings given here win over uab.json. Files of the same name and version in the output folder are replaced. The first Android build makes a signing key outside the project; tell the person to back it up.',
      run: async ({ project: p, targets, out, test, ...set }, ctx) => {
        const dir = project(p); clean(set); const to = out ? at(out, { write: true, kind: 'folder' }) : at(packagesFolder(dir), { write: true, kind: 'folder' });
        if (set.icon) set.icon = at(path.join(dir, set.icon), { exists: true, kind: 'file' });
        const log = await runBuild([dir, `--targets=${targets.join(',')}`, `--out=${to}`, ...Object.entries(set).map(([k, v]) => `--${k}=${v}`), ...(test ? ['--test'] : [])], ctx);
        const made = fs.readFileSync(path.join(to, 'SHA256SUMS.txt'), 'utf8').trim().split('\n').map((l) => { const [h, n] = l.split('  '); return { file: path.join(to, n), size: formatBytes(fs.statSync(path.join(to, n)).size), sha256: h }; });
        return { built: made, notes: log.split('\n').map((l) => forTools(l.trim())).filter((l) => /^(Note|Warning|Made|Tested|Nothing|Back)/.test(l)) };
      } },

    { name: 'package_verify', title: 'Verify a package', annotations: READ, inputSchema: obj({ file: S('Package file', { minLength: 1 }) }, ['file']),
      description: 'Checks a finished package: contents, checksum and signature. On a Mac a .dmg is also opened and its app started once without a window.',
      run: ({ file }) => verifyPackage(at(file, { exists: true, kind: 'file' })) },

    { name: 'signing_keys', title: 'List signing keys', annotations: READ, inputSchema: obj({}), description: 'The Android signing keys made by project_build: which app, when, where, and the certificate fingerprint. Never shows the private key.',
      run: () => ({ folder: keyDir(), keys: (fs.existsSync(keyDir()) ? fs.readdirSync(keyDir()) : []).filter((f) => f.endsWith('.json')).map((f) => { try { const j = JSON.parse(fs.readFileSync(path.join(keyDir(), f), 'utf8')); return { app: f.replace(/\.json$/, ''), file: path.join(keyDir(), f), name: j.cn, created: j.created, sha256: sha(Buffer.from(j.cert, 'base64')).match(/../g).join(':').toUpperCase() }; } catch { return { app: f, problem: 'This key file is damaged.' }; } }), advice: 'Back these files up and keep them private. Updates need the same key.' }) },
  ];

  function clean(s) { for (const [k, [re, why]] of Object.entries(BAD)) if (s[k] !== undefined && !re.test(s[k])) throw new Error(`"${s[k]}" is not a valid ${k}. ${why}`); return s; }
}
