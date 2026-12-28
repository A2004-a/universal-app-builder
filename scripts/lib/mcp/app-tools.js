/** Tools that use the builder's own window, in a browser or in the Mac app: everything a person can do there. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { createStaticServer } from '../../serve.js';
import { formatBytes } from '../../../src/utils/bytes.js';
import { projectIcon } from '../project-details.js';
import { readProject } from '../project-source.js';
import { ROOT } from '../engines.js';
import { BrowserDriver, MacDriver, findBrowser, findMacApp } from './drivers.js';
import { workspaceDir } from './files.js';
import { pageAgent } from './page-agent.js';
import { ADD, CHANGE, READ, S, TARGET_LIST, obj } from './project-tools.js';

const PORT = 47615; // fixed, because a browser keeps saved projects per address
const PIECE = 3 * 1024 * 1024;
const VIEWS = ['files', 'details', 'key', 'build', 'studio', 'settings', 'all'];
const MIME = { html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', gif: 'image/gif', zip: 'application/zip', txt: 'text/plain' };

/** Wraps code as an expression when it is one, else as a function body. Decided here, so the code never runs twice. */
export function js(code, wrap) {
  try { new vm.Script(`(async()=>(${code}\n))`); return `const v=await (${code}\n);return ${wrap};`; } catch { /* statements */ }
  try { new vm.Script(`(async()=>{${code}\n})`); } catch (e) { throw new Error(`The JavaScript has a mistake: ${e.message}`); }
  return `const v=await (async()=>{${code}\n})();return ${wrap};`;
}

export function appTools(files, { saveDir } = {}) {
  let d = null; let web = null; let seen = { dialogs: [], saved: [], failed: [], links: [] }; let pending = 0; let started = 0; let ended = 'The app is not open. Call app_open first.';

  const STUCK = 'The page is stuck: its JavaScript never finishes. Close the app with app_close and open it again; saved projects are kept.';
  const answers = (ms) => d.eval('return "1"', ms).then(() => true, () => false);
  /** After a timeout: a page that still answers was only slow. One that does not is stopped if possible, so later calls do not wait for nothing. */
  async function unstick() { if (!d?.alive || await answers(2000)) return false; await d.halt(); d.stuck = !(await answers(2000)); return true; }
  async function ready() { if (!d?.alive) throw new Error(ended); if (d.stuck) { d.stuck = !(await answers(1000)); if (d.stuck) throw new Error(STUCK); } }
  const page = async (body, ms) => {
    await ready(); let s;
    try { s = await d.eval(`const A=window.__uab;${body}`, ms); } catch (e) { if (e.late && await unstick()) throw new Error(d.stuck ? STUCK : 'That kept the page busy for too long, so it was stopped.'); throw e.late ? new Error(e.message.replace(/^\S+ took/, 'The page took')) : e; } return s === undefined || s === null || s === '' ? null : JSON.parse(s);
  };
  const q = JSON.stringify;
  const ask = (expr, ms) => page(`return A.out(await (${expr}));`, ms);

  /** Runs an action, answers its dialogs, waits for the page to calm down and reports everything that happened. */
  async function act(expr, { confirm = false, saves = 0, timeout = 60000, calm = 2500, limit = Math.max(30000, timeout) } = {}) {
    await ready();
    seen = { dialogs: [], saved: [], failed: [], links: [] }; pending = 0; started = 0;
    await d.setBusy(true, confirm); let value; let wrong = null; let more = {};
    try {
      await page('A.begin();return "";');
      try {
        value = await ask(expr, limit); await page(`await A.settle(${calm});return "";`);
        const end = Date.now() + timeout; while (d.alive && (pending > 0 || (saves && seen.saved.length + seen.failed.length < saves)) && Date.now() < end) await new Promise((r) => { setTimeout(r, 60); });
        if (saves && seen.saved.length < saves) wrong = new Error(seen.failed[0]?.error || `No file was saved within ${Math.round(timeout / 1000)} seconds.`);
      } catch (e) { wrong = e; }
      if (d.alive && !d.stuck) { more = { ...await page('return A.out(A.end());'), state: await ask('A.state()') }; }
    } finally { if (d.alive) await d.setBusy(false, false); }
    const no = seen.dialogs.filter((x) => !x.accepted);
    const extra = { ...(seen.saved.length ? { saved: seen.saved } : {}), ...(seen.failed.length ? { notSaved: seen.failed } : {}), ...(seen.dialogs.length ? { asked: seen.dialogs.map((x) => `${x.message} → ${x.kind === 'alert' ? 'OK' : x.accepted ? 'yes' : 'no'}`) } : {}), ...(no.length ? { note: 'The app asked a question and got "no". If the person wants this, repeat with confirm.' } : {}), ...more };
    if (seen.links.length) extra.links = [...new Set([...(extra.links || []), ...seen.links])];
    if (wrong) { wrong.extra = extra; throw wrong; }
    return { ...(value === null || value === undefined ? {} : { result: value }), ...extra };
  }

  async function send(key, bytes) { await page(`A.put(${q(key)},"");return "";`); for (let i = 0; i < bytes.length; i += PIECE) await page(`A.put(${q(key)},${q(Buffer.from(bytes.subarray(i, i + PIECE)).toString('base64'))});return "";`, 60000); }
  const folderFor = (given) => { const f = given ? files.at(given, { write: true, kind: 'folder' }) : saveDir || (files.roots.includes(fs.existsSync(workspaceDir()) ? fs.realpathSync.native(workspaceDir()) : '') ? path.join(workspaceDir(), 'Saved by the app') : path.join(files.roots[0], 'Saved by the app')); fs.mkdirSync(f, { recursive: true }); return fs.realpathSync.native(f); };

  async function close() { const x = d; d = null; ended = 'The app is not open. Call app_open first.'; if (x) await x.close(); if (web) { web.closeAllConnections(); await new Promise((r) => { web.close(r); }); web = null; } }

  async function open({ window: which = 'auto', hidden = false, private: isPrivate = false, save_to: to } = {}) {
    if (d?.alive) { if (to) await d.setFolder(folderFor(to)); await d.front(); return { already: true, window: d.kind, savesTo: d.folder, state: await ask('A.state()') }; }
    await close();
    const folder = folderFor(to); const init = `(${pageAgent})(${Boolean(hidden)})`; const mac = findMacApp(); const browser = findBrowser(); let why = '';
    if (which === 'mac' && !mac.app) throw new Error(`${mac.why} You can use window "browser" instead.`);
    const useMac = which === 'mac' || (which === 'auto' && mac.app);
    const wire = (x) => {
      x.on('dialog', (e) => seen.dialogs.push({ kind: e.kind, message: e.message, accepted: e.accepted })); x.on('link', (e) => seen.links.push(e.url));
      x.on('saving', () => { pending++; started++; }); x.on('saved', (e) => { pending--; let size = ''; try { size = formatBytes(fs.statSync(e.path).size); } catch { /* moved */ } seen.saved.push({ file: e.path, size }); });
      x.on('saveFailed', (e) => { pending--; seen.failed.push({ file: e.path, error: e.error }); }); x.on('gone', (w) => { ended = w; });
      return x;
    };
    const startMac = async () => { d = wire(new MacDriver({ app: mac.app, hidden, isPrivate, folder, init })); await d.start(); };
    const startBrowser = async () => {
      if (!browser) throw new Error('No Chrome-family browser was found. Install Chrome, Edge or Brave, or set UAB_BROWSER.');
      web = createStaticServer(ROOT); await new Promise((yes, no) => { web.once('error', (e) => no(e.code === 'EADDRINUSE' ? new Error(`Port ${PORT} is in use, probably by another assistant that has the app open. Close it there, or open with private.`) : e)); web.listen(isPrivate ? 0 : PORT, '127.0.0.1', yes); });
      d = wire(new BrowserDriver({ file: browser, url: `http://127.0.0.1:${web.address().port}/index.html`, profile: isPrivate ? null : path.join(os.homedir(), '.universal-app-builder', 'mcp-profile'), hidden, folder, init })); await d.start();
    };
    try {
      if (useMac) { try { await startMac(); } catch (e) { if (which === 'mac' || !browser) throw e; why = e.message; await close(); await startBrowser(); } } else await startBrowser();
      if (await d.eval('return String(await window.__uab.until(window.__uab.ready,20000));', 25000) !== 'true') throw new Error('The app did not finish loading.');
      await page('await A.settle();return "";');
    } catch (e) { await close(); throw e; }
    return { window: d.kind, hidden, private: isPrivate, savesTo: folder, ...(why ? { note: `Used a browser instead of the Mac app: ${why}` } : {}), data: isPrivate ? 'Starts empty and forgets everything when it closes, including a signing key made here: export the key if an Android app is built.' : d.kind === 'mac app' ? 'Uses the person\'s own saved projects and signing key in the Mac app.' : 'Has its own saved projects and signing key, kept between sessions and apart from the person\'s browser.', state: await ask('A.state()') };
  }

  /** An answer the assistant can still read. */
  const short = (r) => { const t = q(r.result); return t && t.length > 200000 ? { ...r, result: (typeof r.result === 'string' ? r.result : t).slice(0, 200000), note: `The result was ${t.length} characters and is cut at 200000.` } : r; };

  const T = S('A ref from app_snapshot (e12), an element id (appName), a CSS selector, or the exact label', { minLength: 1 });
  const CONFIRM = { type: 'boolean', description: 'Answer "yes" if the app asks to confirm. Default: "no", and the question is reported. Only pass this when the person wants it.' };
  const FORCE = { type: 'boolean', description: 'Use the control even if it is hidden or covered' };
  const tool = (name, title, description, inputSchema, annotations, run) => ({ name, title, description, inputSchema, annotations, run, queue: 'app' });

  const tools = [
    tool('app_open', 'Open the app', 'Opens Universal App Builder so you can use it while the person watches. "auto" uses the installed Mac app when it allows control, else a Chrome-family browser with its own profile. Returns what is loaded.',
      obj({ window: { type: 'string', enum: ['auto', 'mac', 'browser'] }, hidden: { type: 'boolean', description: 'No visible window' }, private: { type: 'boolean', description: 'Start empty and forget everything on close' }, save_to: S('Folder for the files the app saves') }), ADD, open),
    tool('app_close', 'Close the app', 'Closes the window that app_open opened.', obj({}), ADD, async () => { const was = Boolean(d?.alive); await close(); return was ? 'Closed.' : 'It was not open.'; }),
    tool('app_status', 'Where things stand', 'The current step, open dialog, app name, ID, version, number of files, signing key and whether a build is running, plus the last lines of the app\'s log and any page errors.', obj({}), READ, async () => (d?.alive ? { window: d.kind, savesTo: d.folder, state: await ask('A.state()'), log: await ask('A.log()'), errors: await ask('A.errors') } : { open: false, note: ended })),
    tool('app_snapshot', 'Read the screen', 'The visible text and every control on screen, each with a ref to use in other tools. Faster and more exact than a screenshot.', obj({ text: { type: 'boolean', description: 'Include the visible text (default true)' } }), READ, async ({ text = true }) => ({ state: await ask('A.state()'), ...(text ? { text: await ask('A.text()') } : {}), ...await ask('A.controls()') })),
    tool('app_screenshot', 'Take a picture', 'A picture of the window, one pixel per page point, so positions work in app_click.', obj({ save_as: S('Also save it as this .png file') }), READ, async ({ save_as: to }) => {
      if (!d?.alive) throw new Error(ended); let f; if (to) { f = files.at(to, { write: true, kind: 'file' }); if (!/\.png$/i.test(f)) throw new Error('save_as must end in .png.'); if (fs.existsSync(f)) throw new Error(`${f} already exists.`); }
      await ready(); const s = await d.shot(); if (f) files.put(f, Buffer.from(s.png, 'base64')); return [{ size: `${s.width}x${s.height}`, ...(f ? { saved: f } : {}) }, s];
    }),
    tool('app_controls', 'Search all controls', 'Finds any of the app\'s several hundred settings and buttons, on every step and inside closed sections and dialogs. Give words from the label or id.', obj({ find: S('Words, for example "splash" or "version"'), view: { type: 'string', enum: VIEWS.slice(0, 6) }, max: { type: 'integer', minimum: 1, maximum: 1000 } }), READ, ({ find = '', view = '', max = 60 }) => ask(`A.controls(${q({ find, view, max, hidden: true })})`)),
    tool('app_go', 'Go to a step', 'Opens a step: files, details, key (signing), build, studio, settings, or all on one page.', obj({ view: { type: 'string', enum: VIEWS } }, ['view']), ADD, ({ view }) => act(`(window.h2aGo(${q(view)}),null)`)),
    tool('app_click', 'Click', 'Clicks a control. Opens the step and section it is in first. Reports files saved, questions asked, new log lines, errors, links and copied text. For a bare position on the screenshot use x and y.',
      obj({ target: T, x: { type: 'number', minimum: 0 }, y: { type: 'number', minimum: 0 }, confirm: CONFIRM, force: FORCE, expect_files: { type: 'integer', minimum: 1, maximum: 50, description: 'Wait until this many files are saved' }, timeout_s: { type: 'integer', minimum: 1, maximum: 600 } }), CHANGE, ({ target, x, y, confirm, force, expect_files: saves = 0, timeout_s: s = 60 }) => {
        if (target) return act(`A.click(${q(target)},${Boolean(force)})`, { confirm, saves, timeout: s * 1000 });
        if (x === undefined || y === undefined) throw new Error('Give a target, or both x and y.');
        return (async () => { if (!d?.alive) throw new Error(ended); const [w, h] = await ask('[innerWidth,innerHeight]'); if (x >= w || y >= h) throw new Error(`The window is ${w}x${h}.`); return actTap(x, y, { confirm, saves, timeout: s * 1000 }); })();
      }),
    tool('app_set', 'Fill in or switch', 'Changes one or more fields, choices, colours or switches, as if typed. Keys are refs, ids or labels; values are text, numbers, or true/false for switches. Stops at the first problem and says what was already changed.',
      obj({ values: { type: 'object', description: 'For example {"appName":"My App","pkg":"com.me.app","fullscreen":true}', additionalProperties: { type: ['string', 'number', 'boolean'] } }, confirm: CONFIRM, force: FORCE }, ['values']), CHANGE, async ({ values, confirm, force }) => {
        const l = Object.entries(values); if (!l.length) throw new Error('values is empty.');
        return act(`(()=>{const done=[];for(const [k,v] of ${q(l)}){try{done.push(A.set(k,v,${Boolean(force)}))}catch(e){throw new Error(k+': '+e.message+(done.length?' Already changed: '+done.map(x=>x.id||x.label).join(', ')+'.':''))}}return done})()`, { confirm });
      }),
    tool('app_press', 'Press a key', 'Sends a key or shortcut to the focused control, for example "Escape", "Tab", "Alt+4", "Cmd+K".', obj({ keys: S('Key or combination', { minLength: 1, maxLength: 40 }), times: { type: 'integer', minimum: 1, maximum: 50 }, confirm: CONFIRM }, ['keys']), CHANGE, ({ keys, times = 1, confirm }) => act(`(()=>{for(let i=0;i<${times};i++)A.press(${q(keys)});return null})()`, { confirm })),
    tool('app_wait', 'Wait', 'Waits until some text shows, a CSS selector is visible, or the build finishes.', obj({ text: S('Text to wait for'), selector: S('CSS selector to wait for'), build: { type: 'boolean', description: 'Wait until no build is running' }, timeout_s: { type: 'integer', minimum: 1, maximum: 600 } }), READ, async ({ text, selector, build, timeout_s: s = 30 }) => {
      const t = text ? `A.shows(${q(text)})` : selector ? `A.shown(${q(selector)})` : build ? '!A.state().building' : null; if (!t) throw new Error('Give text, selector or build.');
      if (selector && !await ask(`(()=>{try{document.querySelector(${q(selector)});return true}catch{return false}})()`)) throw new Error(`"${selector}" is not a valid CSS selector.`);
      const ok = await ask(`A.until(()=>${t},${s * 1000})`, s * 1000 + 10000); if (!ok) { const there = selector && await ask(`Boolean(document.querySelector(${q(selector)}))`); throw new Error(there ? `${selector} is on the page, but was still hidden after ${s} second${s === 1 ? '' : 's'}.` : `Still not there after ${s} second${s === 1 ? '' : 's'}.`); } return { ok: true, state: await ask('A.state()') };
    }),
    tool('app_load', 'Load a project into the app', 'Puts a project folder (or one .html file) into the app and fills in its details from uab.json and icon.png. Starts a fresh saved project unless keep_settings is set, so the previous one stays saved.', obj({ project: S('Project folder or .html file', { minLength: 1 }), keep_settings: { type: 'boolean', description: 'Keep the name, icon and options that are in the app now' }, add: { type: 'boolean', description: 'Add to the files in the app instead of replacing them' } }, ['project']), CHANGE, async ({ project, keep_settings: keep, add }, ctx) => {
      const from = files.at(project, { exists: true }); const r = readProject(from); if (r.needsBuild) throw new Error(r.needsBuild); if (!r.files.length) throw new Error('That folder has no files to load.'); if (!d?.alive) throw new Error(ended);
      const cfg = path.join(r.dir, 'uab.json'); let s = {}; if (!r.single && fs.existsSync(cfg)) { try { s = JSON.parse(fs.readFileSync(cfg, 'utf8')); } catch (e) { throw new Error(`uab.json is not valid JSON: ${e.message}`); } }
      await page('A.drop();return "";'); for (const [i, f] of r.files.entries()) { ctx.progress(f.path); await send(`f${i}`, f.data); }
      await act(`(()=>{window.h2aGo('files');${add ? '' : 'if(H2A_files().length)document.getElementById("clearBtn").click();'}${keep || add ? '' : 'document.getElementById("projNew").click();'}return A.addFiles(${q(r.files.map((f, i) => ({ key: `f${i}`, path: f.path })))})})()`);
      const set = keep || add ? {} : Object.fromEntries([['name', 'appName'], ['id', 'pkg'], ['version', 'verName'], ['code', 'verCode'], ['entry', 'entry'], ['background', 'bgColor']].filter(([a]) => s[a] !== undefined).map(([a, b]) => [b, s[a]]));
      if (Object.keys(set).length) await act(`(()=>{for(const [k,v] of ${q(Object.entries(set))})A.set(k,v,true);window.h2aGo('files');return null})()`);
      const icon = !keep && !add && [s.icon, 'icon.png', 'icons/icon-512.png'].filter(Boolean).map((n) => r.files.find((f) => f.path === n)).find(Boolean) || (!keep && !add && ((f) => f && { data: new Uint8Array(fs.readFileSync(f)) })(projectIcon(r)));
      if (icon) { await send('icon', icon.data); await act('(A.upload("inIcon",[{key:"icon",name:"icon.png",type:"image/png"}],true),window.h2aGo("files"),null)'); }
      return { loaded: from, ...(r.note ? { note: r.note.replace(/ To pack them, .*/, ' To load them too, add them to "keep" with project_settings.') } : {}), files: await ask('A.files()'), icon: icon ? icon.path : 'the app\'s own', state: await ask('A.state()') };
    }),
    tool('app_files', 'Files inside the app', 'Lists the files loaded in the app, reads one, removes some, or saves them all to a folder (for example after the app fixed problems in them).', obj({ read: S('Path of a file to read'), remove: { type: 'array', items: S('Path'), minItems: 1 }, save_to: S('New or empty folder to write all files to') }), CHANGE, async ({ read, remove, save_to: to }) => {
      const get = async (p) => { const n = await ask(`A.fileSize(${q(p)})`, 60000); const l = []; for (let i = 0; i < n || !i; i += PIECE) { l.push(Buffer.from(await ask(`A.filePart(${q(p)},${i},${i + PIECE})`, 60000), 'base64')); if (!n) break; } return Buffer.concat(l); };
      if (read) { const b = await get(read); if (b.includes(0)) return { path: read, size: formatBytes(b.length), note: 'Not a text file.' }; const t = b.toString('utf8'); return t.length > 200000 ? `${t.slice(0, 200000)}\n… cut at 200000 characters` : t || '(empty)'; }
      if (remove) return act(`(()=>{for(const p of ${q(remove)})A.removeFile(p);return A.files()})()`);
      const list = await ask('A.files()');
      if (to) {
        const dir = files.at(to, { write: true, kind: 'folder' }); if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error(`${dir} is not empty.`); if (!list.length) throw new Error('The app has no files.');
        for (const f of list) files.put(files.at(path.join(dir, f.path), { write: true }), await get(f.path)); return { savedTo: dir, files: list.length };
      }
      return { files: list };
    }),
    tool('app_upload', 'Give files to a chooser', 'Hands files to one of the app\'s file choosers, for example inIcon (app icon), inZip (project zip), xsShots (screenshots), keyImport (signing key), projRestore (backup).', obj({ target: T, files: { type: 'array', items: S('File'), minItems: 1 }, confirm: CONFIRM, force: FORCE }, ['target', 'files']), CHANGE, async ({ target, files: l, confirm, force }) => {
      const list = l.map((f) => files.at(f, { exists: true, kind: 'file' })); await page('A.drop();return "";'); for (const [i, f] of list.entries()) await send(`u${i}`, fs.readFileSync(f));
      return act(`(A.upload(${q(target)},${q(list.map((f, i) => ({ key: `u${i}`, name: path.basename(f), type: MIME[path.extname(f).slice(1).toLowerCase()] || '' })))},${Boolean(force)}),null)`, { confirm });
    }),
    tool('app_projects', 'Saved projects', 'The projects saved in the app: list them, switch, start a new one, copy, or remove the current one (needs confirm; the app offers Undo). Projects keep settings, not files.', obj({ action: { type: 'string', enum: ['list', 'select', 'new', 'copy', 'remove'] }, id: S('Project id from the list, for select'), confirm: CONFIRM }), CHANGE, async ({ action = 'list', id, confirm }) => {
      const list = () => ask('(()=>{const p=JSON.parse(localStorage.getItem("h2a-projects")||"{}"),c=localStorage.getItem("h2a-cur");return Object.entries(p).map(([id,o])=>({id,name:o.appName,app:o.pkg,version:o.verName,...(id===c?{current:true}:{})}))})()');
      if (action === 'select') { if (!id) throw new Error('Give the id from the list.'); if (!(await list()).some((p) => p.id === id)) throw new Error(`There is no saved project "${id}".`); await act(`A.set("projSel",${q(id)},true)`); }
      let r = {}; if (['new', 'copy', 'remove'].includes(action)) { if (action === 'remove' && !confirm) throw new Error('Removing a saved project needs confirm.'); r = await act(`(document.getElementById(${q({ new: 'projNew', copy: 'projDup', remove: 'projDel' }[action])}).click(),null)`, { confirm }); }
      return { projects: await list(), ...(r.asked ? { asked: r.asked } : {}) };
    }),
    tool('app_build', 'Build in the app', 'Builds with the app\'s own Build step, as if its buttons were pressed, and returns the saved files. A platform alone uses its main format; "all" builds one for every platform.', obj({ targets: { type: 'array', items: { type: 'string', enum: TARGET_LIST.concat('ios:pwa') }, minItems: 1 }, confirm: CONFIRM, timeout_s: { type: 'integer', minimum: 10, maximum: 900, description: 'For each target (default 180)' } }, ['targets']), CHANGE, async ({ targets, confirm, timeout_s: s = 180 }, ctx) => {
      if (!(await ask('H2A_files().length'))) throw new Error('The app has no files yet. Use app_load first.');
      const jobs = [...new Set(targets.flatMap((t) => (t === 'all' ? TARGET_LIST.filter((x) => !x.includes(':') && x !== 'all') : [t])))]; const out = [];
      for (const t of jobs) {
        const [p, f] = t.split(':'); const sel = `article[data-target="${p}"] button[data-build${f ? `="${f === 'tar.gz' ? 'tar' : f}"` : ''}]`; ctx.progress(`Building ${t}`); if (ctx.signal.aborted) break;
        const run = `(async()=>{window.h2aGo('build');const b=document.querySelector(${q(sel)});if(!b)throw new Error('The app has no button for ${t}.');const L=document.getElementById('buildLauncher');b.click();await A.until(()=>L.getAttribute('aria-busy')==='true',1500);if(!await A.until(()=>L.getAttribute('aria-busy')!=='true',${s * 1000}))throw new Error('Still building after ${s} seconds.');const m=document.querySelector('article[data-target="${p}"] .bl-status');document.querySelector('#doneDlg[open] #doneX')?.click();return{ok:m.classList.contains('good'),says:m.textContent,sha256:m.title.replace('SHA-256: ','')}})()`;
        try { const r = await act(run, { confirm, timeout: s * 1000 + 5000 }); out.push({ target: t, ...r.result, files: r.saved || [], ...(r.asked ? { asked: r.asked } : {}), ...(r.errors ? { errors: r.errors } : {}) }); } catch (e) { out.push({ target: t, ok: false, says: e.message }); if (!d?.alive) break; }
      }
      if (out.every((r) => !r.ok)) { const e = new Error(out.map((r) => `${r.target}: ${r.says}`).join('\n')); e.extra = { built: out }; throw e; } return { built: out };
    }),
    tool('app_evaluate', 'Run JavaScript in the app', 'Runs JavaScript in the builder\'s page and returns the result as JSON: an expression, or statements with return. For anything the other tools do not cover. Private signing keys are blanked out of answers.', obj({ code: S('JavaScript; await works', { minLength: 1 }), confirm: CONFIRM, timeout_s: { type: 'integer', minimum: 1, maximum: 600 } }, ['code']), { ...CHANGE, openWorldHint: true }, ({ code, confirm, timeout_s: s = 30 }) => { const body = js(code, 'v'); return act(`(async()=>{${body}})()`, { confirm, timeout: s * 1000, limit: s * 1000 }).then(short); }),
    tool('app_window', 'Size, front, reload', 'Changes the window size, brings it to the front, or reloads the app (saved projects stay; loaded files stay only if "Remember my files" is on).', obj({ width: { type: 'integer', minimum: 320, maximum: 7680 }, height: { type: 'integer', minimum: 240, maximum: 4320 }, front: { type: 'boolean' }, reload: { type: 'boolean' } }), ADD, async ({ width, height, front, reload }) => {
      if (!d?.alive) throw new Error(ended); if (Boolean(width) !== Boolean(height)) throw new Error('Give both width and height.'); if (!width && !front && !reload) throw new Error('Give a size, front or reload.');
      await ready(); if (width) await d.resize(width, height); if (front) await d.front();
      if (reload) { await d.setBusy(true, true); try { await d.reload(); } finally { if (d?.alive) await d.setBusy(false, false); } await page('await A.until(A.ready,20000);await A.settle();return "";', 30000); }
      await page('await A.settle(800);return "";'); const [w, h] = await ask('[innerWidth,innerHeight]'); return { size: `${w}x${h}`, ...(width && (w !== width || h !== height) ? { note: 'As close as this screen allows. A hidden window can have any size.' } : {}), state: await ask('A.state()') };
    }),
  ];

  async function actTap(x, y, o) { const p = act('(async()=>{for(let i=0;i<600&&!A.tapped;i++)await new Promise(r=>setTimeout(r,20));const e=A.tapped;A.tapped=null;return e||null})()', o); try { for (let i = 0; i < 200 && !(await ask('A.busy')); i++) await new Promise((r) => { setTimeout(r, 15); }); const at = await ask(`(()=>{const e=document.elementFromPoint(${x},${y});return e?(e.closest('button,input,select,textarea,a,summary,label')||e).outerHTML.slice(0,160):'nothing'})()`); await d.tap(x, y); await page(`A.tapped=${q({ clicked: at })};return "";`); } catch (e) { await page('A.tapped={clicked:null};return "";').catch(() => {}); p.catch(() => {}); throw e; } return p; }

  return { tools, close };
}
