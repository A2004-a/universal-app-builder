/**
 * Two ways to run the builder's window, with the same methods:
 *   BrowserDriver  Chrome, Edge, Brave or Chromium, through a private pipe to a browser started here
 *   MacDriver      the real Mac app, started with --control (native/macos/Host.swift)
 * Neither opens a debugging port, so no other program can join in.
 */
import { execFileSync, spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { freeName } from './files.js';

const BROWSERS = {
  darwin: ['Google Chrome', 'Brave Browser', 'Microsoft Edge', 'Chromium', 'Vivaldi'].flatMap((n) => [`/Applications/${n}.app/Contents/MacOS/${n}`, path.join(os.homedir(), `Applications/${n}.app/Contents/MacOS/${n}`)]),
  win32: [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap((d) => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe', 'BraveSoftware/Brave-Browser/Application/brave.exe'].map((n) => path.join(d, n))),
  linux: ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'].flatMap((n) => (process.env.PATH || '').split(':').map((d) => path.join(d, n))),
};
export function findBrowser() {
  if (process.env.UAB_BROWSER) return fs.existsSync(process.env.UAB_BROWSER) ? process.env.UAB_BROWSER : null;
  return (BROWSERS[process.platform] || BROWSERS.linux).find((f) => fs.existsSync(f)) || null;
}
/** Only a build of this app that allows control counts; older copies are ignored. */
export function findMacApp() {
  if (process.platform !== 'darwin') return { app: null, why: 'This is not a Mac.' };
  const list = process.env.UAB_MAC_APP ? [process.env.UAB_MAC_APP] : ['/Applications', path.join(os.homedir(), 'Applications')].map((d) => path.join(d, 'Universal App Builder.app'));
  let old = null;
  for (const a of list) {
    try { if (JSON.parse(fs.readFileSync(path.join(a, 'Contents/Resources/app.json'), 'utf8')).control === true) return { app: a }; old = a; } catch { /* not there */ }
  }
  return { app: null, why: old ? `${old} is an older version without outside control. Install the current .dmg first.` : 'Universal App Builder is not in your Applications folder.' };
}

const later = (ms, message) => { let t; const p = new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error(message), { late: true })), ms); }); p.catch(() => {}); return { p, stop: () => clearTimeout(t) }; };

/** Events: dialog {kind,message,accepted}, saving {path}, saved {path}, saveFailed {path,error}, link {url}, error {message}, gone */
class Driver extends EventEmitter {
  alive = false;
  gone(why) { if (!this.alive) return; this.alive = false; for (const w of this.waiting.values()) w.no(new Error(why)); this.waiting.clear(); this.emit('gone', why); }
  waiting = new Map();
  next = 0;
  ask(write, ms, what) {
    if (!this.alive) return Promise.reject(new Error('The app window is closed. Call app_open first.'));
    const id = ++this.next; const t = later(ms, `${what} took longer than ${Math.round(ms / 1000)} second${Math.round(ms / 1000) === 1 ? '' : 's'}.`);
    const p = new Promise((yes, no) => { this.waiting.set(id, { yes, no }); }); write(id);
    return Promise.race([p, t.p]).finally(() => { t.stop(); this.waiting.delete(id); });
  }
  /** Stops JavaScript that never ends, where that is possible. */
  async halt() {}
  answer(id, error, value) { const w = this.waiting.get(id); if (w) error ? w.no(new Error(error.replace(/^Error: /, ''))) : w.yes(value); }
}

export class BrowserDriver extends Driver {
  kind = 'browser';
  constructor({ file, url, profile, hidden, folder, init, width = 1280, height = 820 }) { super(); Object.assign(this, { file, url, hidden, folder, init, width, height }); this.temp = !profile; this.profile = profile || fs.mkdtempSync(path.join(os.tmpdir(), 'uab-mcp-')); }

  async start() {
    fs.mkdirSync(this.profile, { recursive: true, mode: 0o700 });
    const args = ['--remote-debugging-pipe', `--user-data-dir=${this.profile}`, '--no-first-run', '--no-default-browser-check', '--disable-sync', '--disable-background-networking', '--disable-component-update', '--disable-default-apps', '--use-mock-keychain', '--password-store=basic', '--disable-features=Translate,MediaRouter',
      '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', `--window-size=${this.width},${this.height}`, ...(this.hidden ? ['--headless=new', '--hide-scrollbars', 'about:blank'] : ['--app=data:text/html,<title>Universal App Builder</title>'])];
    this.child = spawn(this.file, args, { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
    this.alive = true;
    this.child.on('error', (e) => this.gone(`The browser did not start: ${e.message}`));
    this.child.on('exit', () => { this.gone('The app window was closed. Call app_open to open it again.'); this.clean(); });
    this.child.stdio[3].on('error', () => {});
    let rest = [];
    this.child.stdio[4].on('data', (b) => { // messages end with a zero byte
      for (let at = 0; at < b.length;) { const z = b.indexOf(0, at); if (z < 0) { rest.push(b.subarray(at)); break; } rest.push(b.subarray(at, z)); const m = Buffer.concat(rest).toString(); rest = []; at = z + 1; try { this.got(JSON.parse(m)); } catch { /* ignore */ } }
    });
    const { targetInfos } = await this.send('Target.getTargets', {}, null, 20000).catch((e) => { throw new Error(this.alive ? e.message : 'The browser closed at once. Another assistant may be using the same window: close it there, or open with private.'); });
    let page = targetInfos.find((t) => t.type === 'page');
    for (let i = 0; !page && i < 100; i++) { await new Promise((r) => { setTimeout(r, 50); }); page = (await this.send('Target.getTargets')).targetInfos.find((t) => t.type === 'page'); }
    if (!page) throw new Error('The browser opened no window.');
    this.target = page.targetId;
    this.session = (await this.send('Target.attachToTarget', { targetId: this.target, flatten: true })).sessionId;
    await this.send('Target.setDiscoverTargets', { discover: true });
    this.names = new Map();
    await this.setFolder(this.folder);
    const s = (m, p) => this.send(m, p, this.session);
    await Promise.all([s('Page.enable'), s('Runtime.enable'), s('Log.enable'), s('Network.enable')]);
    await s('Network.setBypassServiceWorker', { bypass: true }); // always this version of the app, never an older cached one
    if (this.hidden) await this.resize(this.width, this.height);
    if (this.init) await s('Page.addScriptToEvaluateOnNewDocument', { source: this.init });
    const loaded = new Promise((r) => { this.once('loaded', r); }); const t = later(30000, 'The page did not load.');
    const nav = await s('Page.navigate', { url: this.url }); if (nav.errorText) throw new Error(`The page did not load: ${nav.errorText}`);
    await Promise.race([loaded, t.p]).finally(t.stop);
  }

  send(method, params = {}, sessionId = null, ms = 30000) { return this.ask((id) => this.child.stdio[3].write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`), ms, method); }

  got(m) {
    if (m.id) return this.answer(m.id, m.error?.message, m.result);
    const p = m.params;
    switch (m.method) {
      case 'Page.loadEventFired': return this.emit('loaded');
      case 'Page.javascriptDialogOpening':
        if (!this.busy && !this.hidden) return undefined; // the person answers it
        { const accepted = p.type === 'alert' || p.type === 'beforeunload' || Boolean(this.accept); this.emit('dialog', { kind: p.type, message: p.message, accepted }); return this.send('Page.handleJavaScriptDialog', { accept: accepted, promptText: p.defaultPrompt || '' }, this.session).catch(() => {}); }
      case 'Browser.downloadWillBegin': { const to = freeName(this.folder, p.suggestedFilename); fs.writeFileSync(to, ''); this.names.set(p.guid, to); return this.emit('saving', { path: to }); }
      case 'Browser.downloadProgress': {
        const to = this.names.get(p.guid); if (!to || p.state === 'inProgress') return undefined; this.names.delete(p.guid);
        const from = path.join(this.into, p.guid);
        try { if (p.state !== 'completed') throw new Error('The download was cancelled.'); fs.renameSync(from, to); return this.emit('saved', { path: to }); } catch (e) { fs.rmSync(to, { force: true }); return this.emit('saveFailed', { path: to, error: e.message }); }
      }
      case 'Runtime.exceptionThrown': return this.emit('error-seen', p.exceptionDetails.exception?.description?.split('\n')[0] || p.exceptionDetails.text);
      case 'Log.entryAdded': if (p.entry.level === 'error') this.emit('error-seen', `${p.entry.text}${p.entry.url ? ` (${p.entry.url})` : ''}`); return undefined;
      case 'Target.targetDestroyed': if (p.targetId === this.target) { this.gone('The app window was closed. Call app_open to open it again.'); this.child.kill(); } return undefined;
      default: return undefined;
    }
  }

  async eval(code, ms = 30000) {
    const r = await this.send('Runtime.evaluate', { expression: `(async()=>{${code}\n})()`, awaitPromise: true, returnByValue: true, userGesture: true }, this.session, ms);
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text).split('\n    at ')[0].replace(/^Error: /, ''));
    return r.result.value;
  }
  async halt() { await this.send('Runtime.terminateExecution', {}, this.session, 3000).catch(() => {}); }
  setBusy(busy, accept) { this.busy = busy; this.accept = accept; }
  async setFolder(folder) { this.folder = folder; this.into = folder; await this.send('Browser.setDownloadBehavior', { behavior: 'allowAndName', downloadPath: folder, eventsEnabled: true }); }
  async shot() {
    const { cssVisualViewport: v } = await this.send('Page.getLayoutMetrics', {}, this.session); const dpr = Number(await this.eval('return devicePixelRatio')) || 1;
    const r = await this.send('Page.captureScreenshot', { format: 'png', clip: { x: v.pageX, y: v.pageY, width: v.clientWidth, height: v.clientHeight, scale: 1 / dpr } }, this.session);
    return { png: r.data, width: Math.round(v.clientWidth), height: Math.round(v.clientHeight) };
  }
  async tap(x, y) { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 }, this.session); }
  async resize(width, height) {
    if (this.hidden) await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, this.session);
    else {
      const { windowId } = await this.send('Browser.getWindowForTarget', { targetId: this.target }); await this.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });
      for (let i = 0; i < 4; i++) { // the window frame is only known, and only settles, once the window has moved
        const [fw, fh, w, h] = JSON.parse(await this.eval('return JSON.stringify([outerWidth-innerWidth,outerHeight-innerHeight,innerWidth,innerHeight])')); if (w === width && h === height) break;
        await this.send('Browser.setWindowBounds', { windowId, bounds: { width: width + fw, height: height + fh } }); await new Promise((r) => { setTimeout(r, 250); });
      }
    }
  }
  async front() { if (!this.hidden) await this.send('Page.bringToFront', {}, this.session); }
  async reload() { const l = new Promise((r) => { this.once('loaded', r); }); await this.send('Page.reload', {}, this.session); const t = later(30000, 'The page did not load.'); await Promise.race([l, t.p]).finally(t.stop); }
  clean() { if (this.temp) try { fs.rmSync(this.profile, { recursive: true, force: true, maxRetries: 3 }); } catch { /* the browser may still be letting go */ } }
  async close() {
    if (!this.child || this.child.exitCode !== null || this.child.signalCode) return;
    const end = new Promise((r) => { this.child.once('exit', r); });
    if (this.alive) this.send('Browser.close', {}, null, 3000).catch(() => {});
    const t = setTimeout(() => this.child.kill('SIGKILL'), 4000); await end; clearTimeout(t); this.clean();
  }
}

export class MacDriver extends Driver {
  kind = 'mac app';
  constructor({ app, hidden, isPrivate, folder, init }) { super(); Object.assign(this, { app, hidden, isPrivate, folder, init }); }

  async start() {
    this.child = spawn(path.join(this.app, 'Contents/MacOS/launcher'), ['--control'], { stdio: ['pipe', 'pipe', 'ignore'] });
    this.alive = true;
    this.child.stdin.on('error', () => {});
    this.child.on('error', (e) => this.gone(`The Mac app did not start: ${e.message}`));
    this.child.on('exit', () => this.gone('The app was closed. Call app_open to open it again.'));
    const ready = new Promise((yes, no) => { this.once('ready', yes); this.once('refused', (e) => no(new Error(e.error))); this.once('gone', (w) => no(new Error(w))); }); ready.catch(() => {});
    const loaded = new Promise((yes, no) => { this.once('loaded', yes); this.once('failed', (e) => no(new Error(e.error))); this.once('gone', (w) => no(new Error(w))); }); loaded.catch(() => {});
    readline.createInterface({ input: this.child.stdout }).on('line', (l) => { let m; try { m = JSON.parse(l); } catch { return; } if (m.event) this.emit(m.event, m); else this.answer(m.id, m.ok ? null : m.error, m); });
    const t = later(20000, 'The Mac app did not answer.');
    try {
      const r = await Promise.race([ready, t.p]);
      if (r.others && !this.isPrivate) { throw new Error('Universal App Builder is already open. Two copies would overwrite each other\'s saved projects: quit it first, or open with private (starts empty, keeps nothing).'); }
      await this.cmd('open', { folder: this.folder, hidden: this.hidden, private: this.isPrivate, init: this.init }); await Promise.race([loaded, t.p]);
    } finally { t.stop(); }
  }
  cmd(cmd, more = {}, ms = 30000) { return this.ask((id) => this.child.stdin.write(`${JSON.stringify({ id, cmd, ...more })}\n`), ms, cmd); }
  async eval(code, ms) { return (await this.cmd('eval', { code }, ms)).value; }
  setBusy(busy, accept) { return this.cmd('mode', { busy, accept: Boolean(accept) }); }
  async setFolder(path_) { this.folder = path_; await this.cmd('folder', { path: path_ }); }
  async shot() { const { png, width, height } = await this.cmd('shot'); return { png, width, height }; }
  tap(x, y) { return this.cmd('tap', { x, y }); }
  resize(width, height) { return this.cmd('size', { width, height }); }
  front() { return this.cmd('front'); }
  async reload() { const l = new Promise((r) => { this.once('loaded', r); }); await this.cmd('reload'); const t = later(30000, 'The page did not load.'); await Promise.race([l, t.p]).finally(t.stop); }
  async close() {
    if (!this.child || this.child.exitCode !== null || this.child.signalCode) return;
    const end = new Promise((r) => { this.child.once('exit', r); });
    if (this.alive) this.cmd('quit', {}, 3000).catch(() => {});
    const t = setTimeout(() => this.child.kill('SIGKILL'), 4000); await end; clearTimeout(t);
  }
}

export const browserVersion = (file) => { try { return execFileSync(file, ['--version'], { encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return path.basename(file); } };
