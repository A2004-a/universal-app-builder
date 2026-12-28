/**
 * Every app_* tool against the real window, hidden and with throw-away data: a Chrome-family browser, and on a Mac the packaged app.
 * Needs a browser (UAB_BROWSER to choose one); the Mac half needs releases/ (npm run build:packages).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { ROOT } from '../../scripts/lib/engines.js';
import { findBrowser } from '../../scripts/lib/mcp/drivers.js';
import { connect } from './client.js';

const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'uab-mcp-app-'))); after(() => fs.rmSync(base, { recursive: true, force: true }));
const zip = path.join(ROOT, 'releases', `universal-app-builder-v${JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'))).version}-macos-app.zip`); export let mac = '';
if (process.platform === 'darwin' && fs.existsSync(zip)) { execFileSync('ditto', ['-x', '-k', zip, path.join(base, 'app')]); mac = path.join(base, 'app/Universal App Builder.app'); }
export const browser = findBrowser(); const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const children = (pid) => { try { return execFileSync('pgrep', ['-P', String(pid)], { encoding: 'utf8' }).trim().split('\n').map(Number); } catch { return []; } };
export const image = (r) => { const b = Buffer.from(r.image.data, 'base64'); return [b.readUInt32BE(16), b.readUInt32BE(20), b.length]; };

export const make = (name) => { const W = path.join(base, name); const home = path.join(W, 'home'); fs.mkdirSync(path.join(W, 'work'), { recursive: true }); fs.mkdirSync(home); const c = connect({ args: ['--root', path.join(W, 'work')], env: { UAB_MAC_APP: mac, ...(browser ? { UAB_BROWSER: browser } : {}), ...(name.startsWith('mac') ? {} : { HOME: home }) } });
  const good = async (n, a) => { const r = await c.call(n, a); assert.ok(r.ok, `${n} ${JSON.stringify(a)}: ${r.text}`); return r.data ?? r.text; }; const bad = async (n, a, re) => { const r = await c.call(n, a); assert.equal(r.ok, false, `${n} ${JSON.stringify(a)} should fail: ${r.text}`); assert.match(r.text, re); return r; };
  return { W: path.join(W, 'work'), home, c, good, bad }; };

export const windowTests = (win) => describe(`app tools in the ${win} window`, { skip: !(win === 'mac' ? mac : browser) && `no ${win} here`, concurrency: false }, () => {
  const { W, c, good, bad } = make(win); let pids = [];
  test('app_open, app_status, app_window', { timeout: 60000 }, async () => {
    await c.init(); assert.equal((await good('app_status')).open, false); await bad('app_snapshot', {}, /Call app_open first/); await bad('app_go', { view: 'files' }, /Call app_open first/);
    const o = await good('app_open', { window: win, hidden: true, private: true }); assert.equal(o.window, win === 'mac' ? 'mac app' : 'browser'); assert.equal(o.state.files, 0); assert.ok((await good('app_open')).already); pids = children(c.child.pid); assert.ok(pids.length);
    assert.equal((await good('app_window', { width: 1000, height: 700 })).size, '1000x700'); await bad('app_window', { width: 900 }, /both/); await bad('app_window', {}, /Give a size/); await good('app_window', { width: 1280, height: 820, front: true });
    const s = await good('app_status'); assert.deepEqual(s.errors, []); assert.equal(s.state.view, 'files');
  });
  test('app_load, app_files', { timeout: 60000 }, async () => {
    await good('project_create', { folder: 'one', name: 'Tom & Co', id: 'com.tom.co', template: 'multi-file-pwa' }); await good('project_settings', { project: 'one', set: { version: '2.1.0', code: 5 } }); fs.copyFileSync(path.join(ROOT, 'public/icons/generated/icon-512.png'), path.join(W, 'one/icon.png'));
    await good('file_write', { path: 'one/ünï/日本 file.txt', content: 'héllo' }); fs.writeFileSync(path.join(W, 'one/big.bin'), Buffer.alloc(7e6, 'ab\0c')); await good('file_write', { path: 'one/empty.txt', content: '' });
    const l = await good('app_load', { project: 'one' }); assert.equal(l.state.files, 7); assert.equal(l.icon, 'icon.png'); assert.deepEqual(l.state.app, { name: 'Tom & Co', id: 'com.tom.co', version: '2.1.0', code: '5', start: 'index.html' });
    assert.equal(await good('app_files', { read: 'ünï/日本 file.txt' }), 'héllo'); await bad('app_files', { read: 'none' }, /no file/); await good('app_files', { save_to: 'copy' }); for (const f of ['big.bin', 'empty.txt', 'js/app.js', 'ünï/日本 file.txt']) assert.ok(fs.readFileSync(path.join(W, 'copy', f)).equals(fs.readFileSync(path.join(W, 'one', f))), f); await bad('app_files', { save_to: 'copy' }, /not empty/);
    assert.equal((await good('app_files', { remove: ['big.bin', 'icon.png'] })).result.length, 5); await good('project_create', { folder: 'two' }); await good('app_load', { project: 'two', add: true }); assert.equal((await good('app_status')).state.app.name, 'Tom & Co'); await bad('app_load', { project: '../..' }, /outside/);
  });
  test('app_go, app_snapshot, app_controls', { timeout: 60000 }, async () => {
    for (const view of ['files', 'details', 'key', 'build', 'studio', 'settings', 'all']) { assert.equal((await good('app_go', { view })).state.view, view); const s = await good('app_snapshot'); assert.ok(s.controls.length > 5 && s.text.length > 50, view); assert.ok(s.controls.every((x) => !x.hidden)); assert.deepEqual(s.controls.filter((x) => !x.label), [], `every control on ${view} has a label`); }
    const all = await good('app_controls', { max: 1000 }); assert.ok(all.total > 600, String(all.total));  const f = await good('app_controls', { find: 'splash' }); assert.ok(f.total && f.controls.every((x) => /splash/i.test(`${x.id} ${x.label}`)));
  });
  test('app_set, app_click, app_press', { timeout: 90000 }, async () => {
    const r = await good('app_set', { values: { appName: 'Näme "x"', verName: '3.0.0', fullscreen: true, orient: '1', bgColor: '#112233' } }); assert.equal(r.result.length, 5); assert.equal(r.state.app.name, 'Näme "x"'); assert.deepEqual(await good('app_evaluate', { code: '[fullscreen.checked, orient.value, bgColor.value].map(String)' }).then((x) => x.result), ['true', '1', '#112233']);
    await bad('app_set', { values: { orient: 'sideways' } }, /has no choice/); await bad('app_set', { values: { fullscreen: 'maybe' } }, /true or false/); await bad('app_set', { values: { bgColor: 'red' } }, /Colours look like/); await bad('app_set', { values: { buildBtn: 'x' } }, /use app_click/); await bad('app_set', { values: { inIcon: 'x' } }, /app_upload/); await bad('app_set', { values: { verName: '3.0.1', nothere: 1 } }, /nothere: Nothing.*Already changed: verName/s); await bad('app_set', { values: {} }, /empty/);
    await bad('app_click', { target: 'no such thing' }, /Nothing on the page/); await bad('app_click', {}, /target, or both/); await bad('app_click', { target: 'inIcon' }, /app_upload/); await bad('app_click', { x: 5000, y: 5 }, /window is/);
    const theme = () => good('app_evaluate', { code: 'document.documentElement.dataset.theme' }).then((x) => x.result); const t = await theme(); await good('app_click', { target: 'themeBtn' }); assert.notEqual(await theme(), t); await good('app_click', { target: '#themeBtn' });
    await good('app_go', { view: 'files' }); const [x, y] = (await good('app_evaluate', { code: 'const r=document.querySelector(\'.uab-rail-btn[data-view="build"]\').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]' })).result; const k = await good('app_click', { x, y }); assert.equal(k.state.view, 'build'); assert.match(k.result.clicked, /data-view="build"/);
    await good('app_press', { keys: 'Alt+2' }); assert.equal((await good('app_status')).state.view, 'details'); await good('app_click', { target: 'guideBtn' }); assert.equal((await good('app_status')).state.dialog.id, 'guideDlg'); await bad('app_click', { target: 'appName' }, /dialog .* is open/); const before = (await good('app_snapshot', { text: false })).controls; assert.ok(before.length); await good('app_press', { keys: 'Escape' }); assert.equal((await good('app_status')).state.dialog, null);
  });
  test('questions are answered "no" unless confirm; app_projects', { timeout: 60000 }, async () => {
    const one = (await good('app_projects')).projects; const two = (await good('app_projects', { action: 'copy' })).projects; assert.equal(two.length, one.length + 1); await bad('app_projects', { action: 'remove' }, /needs confirm/);
    const n = await good('app_click', { target: 'projDel', force: true }); assert.match(n.asked[0], /Remove .* no$/); assert.match(n.note, /confirm/); assert.equal((await good('app_projects')).projects.length, two.length);
    assert.equal((await good('app_projects', { action: 'remove', confirm: true })).projects.length, one.length); const f = (await good('app_projects', { action: 'new' })).projects; assert.equal(f.length, one.length + 1); const back = await good('app_projects', { action: 'select', id: one[0].id }); assert.equal(back.projects.find((p) => p.current).id, one[0].id); await bad('app_projects', { action: 'select', id: 'x' }, /no saved project/); await bad('app_projects', { action: 'select' }, /Give the id/);
  });
  test('app_build for every platform and format', { timeout: 180000 }, async () => {
    await good('app_load', { project: 'one' }); const t = ['macos:dmg', 'macos:app', 'windows:exe', 'windows:zip', 'windows:msix', 'android:apk', 'android:aab', 'linux:deb', 'linux:tar.gz', 'ios:kit', 'ios:pwa', 'web:pwa'];
    const r = await good('app_build', { targets: t }); for (const b of r.built) { assert.ok(b.ok, `${b.target}: ${b.says}`); assert.ok(b.files.length, b.target); for (const f of b.files) if (!/\.json$/.test(f.file)) { const v = await good('package_verify', { file: f.file }); assert.ok(v.ok, `${f.file}: ${v.problem}`); } } assert.equal(r.built.length, 12); assert.equal((await good('app_status')).state.dialog, null);
  });
  test('app_upload, saved files, app_wait', { timeout: 90000 }, async () => {
    const icon = () => good('app_evaluate', { code: 'JSON.parse(localStorage.getItem("h2a-projects"))[localStorage.getItem("h2a-cur")].icon' }).then((x) => x.result ?? null); await good('app_projects', { action: 'new' }); assert.equal(await icon(), null); await good('app_upload', { target: 'inIcon', files: ['one/icon.png'] }); assert.match(await icon(), /^data:image\/png/);
    await bad('app_upload', { target: 'inIcon', files: ['one/icon.png', 'one/icon.png'] }, /takes one file/); await bad('app_upload', { target: 'appName', files: ['one/icon.png'] }, /not a file chooser/); await bad('app_upload', { target: 'inIcon', files: ['/etc/hosts'] }, /outside/);
    const s = await good('app_click', { target: 'projBackup', force: true, expect_files: 1 }); assert.equal(JSON.parse(fs.readFileSync(s.saved[0].file)).type, 'html-to-apk-projects'); assert.ok(s.saved[0].file.startsWith(W)); const s2 = await good('app_click', { target: 'projBackup', force: true, expect_files: 1 }); assert.notEqual(s2.saved[0].file, s.saved[0].file); await bad('app_click', { target: 'themeBtn', expect_files: 1, timeout_s: 1 }, /No file was saved/);
    await good('app_go', { view: 'build' }); await good('app_wait', { text: 'Where should your app run?' }); await good('app_wait', { selector: '#buildLauncher' }); await good('app_wait', { build: true }); await bad('app_wait', { text: 'never ever', timeout_s: 1 }, /Still not there/); await bad('app_wait', {}, /Give text/);
  });
  test('app_evaluate, private key, links, clipboard, page errors', { timeout: 60000 }, async () => {
    const ev = (code, more) => good('app_evaluate', { code, ...more }).then((x) => x.result ?? null); assert.equal(await ev('1+1'), 2); assert.equal(await ev('let a=2; return a*3'), 6); assert.equal(await ev('Promise.resolve("ok") // note'), 'ok'); assert.equal(await ev('void 0'), null); assert.match(await ev('document.body'), /^<body>/); await ev('window'); await bad('app_evaluate', { code: 'nope()' }, /nope/); await bad('app_evaluate', { code: 'a b c' }, /mistake/);
    const key = await ev('localStorage.getItem("h2a-key")'); assert.equal(JSON.parse(key).pkcs8, '[private key hidden]'); const k = await good('app_click', { target: 'keyExport', force: true, confirm: true }); assert.ok(!JSON.stringify(k).includes('MIIEv')); if (k.saved) await bad('file_read', { path: k.saved[0].file }, /private signing key/);
    const l = await good('app_evaluate', { code: 'window.open("https://example.com/a"); const a=document.createElement("a");a.href="https://example.com/b";document.body.append(a);a.click();a.remove();return 1' }); assert.deepEqual(l.links, ['https://example.com/a', 'https://example.com/b']); const cp = await good('app_evaluate', { code: 'navigator.clipboard?navigator.clipboard.writeText("copied text"):0' }); assert.deepEqual(cp.copied, ['copied text']);
    assert.match((await good('app_evaluate', { code: 'setTimeout(()=>{throw new Error("boom")},10);return new Promise(r=>setTimeout(r,60))' })).errors[0], /boom/); assert.equal((await good('app_evaluate', { code: 'confirm("Sure?")' })).result, false); assert.equal((await good('app_evaluate', { code: 'confirm("Sure?")', confirm: true })).result, true); assert.equal((await good('app_evaluate', { code: 'prompt("Name?","dflt")', confirm: true })).result, 'dflt');
  });
  test('wrong input leaves no trace, and files come back after a reload', { timeout: 60000 }, async () => {
    while ((await good('app_status')).state.dialog) await good('app_press', { keys: 'Escape' }); const code = (await good('app_status')).state.app.code; await bad('app_set', { values: { verCode: 'abc' } }, /does not accept/); assert.equal((await good('app_status')).state.app.code, code);
    await bad('app_press', { keys: 'Foo+Q' }, /not a modifier/); await bad('app_press', { keys: 'Blah' }, /no key/); await good('app_press', { keys: '+' }); await bad('app_wait', { selector: '###' }, /not a valid CSS/); await bad('app_wait', { selector: '#gpApp', timeout_s: 1 }, /still hidden after 1 second\./);
    assert.ok((await good('app_evaluate', { code: '"x".repeat(1e6)' })).result.length <= 200000);
    await good('project_create', { folder: 'back' }); const cnt = async () => { await new Promise((r) => { setTimeout(r, 1300); }); return (await good('app_evaluate', { code: 'document.querySelector("label:has(#appName) .cnt").textContent.split(" ")[0] - [...document.getElementById("appName").value].length' })).result; };
    await good('app_load', { project: 'back' }); assert.equal(await cnt(), 0); await good('app_set', { values: { appName: 'Seven77' } }); assert.ok((await good('app_evaluate', { code: 'document.querySelector("label:has(#appName) .cnt").textContent' })).result.startsWith('7 / ')); await new Promise((r) => { setTimeout(r, 1300); }); await good('app_window', { reload: true });
    assert.ok(await good('app_wait', { text: 'Restored 1 file', timeout_s: 5 }).catch(() => null) || (await good('app_status')).state.files === 1);
  });
  test('a page that never finishes does not block the assistant', { timeout: 60000 }, async () => {
    const t = Date.now(); await bad('app_evaluate', { code: 'while(true){}', timeout_s: 1 }, /stuck|stopped/); const after_ = await c.call('app_status'); assert.ok(Date.now() - t < 15000);
    if (win === 'mac') assert.match(after_.text, /app_close/); else assert.ok(after_.ok, after_.text);
    await good('app_close'); await good('app_open', { window: win, hidden: true, private: true }); assert.equal((await good('app_status')).open, undefined); pids = children(c.child.pid);
  });
  test('app_screenshot, reload, app_close', { timeout: 60000 }, async () => {
    const r = await c.call('app_screenshot', { save_as: 'shot.png' }); const [w, h, n] = image(r); assert.deepEqual([w, h], [1280, 820]); assert.ok(n > 20000, 'not blank'); assert.ok(fs.existsSync(path.join(W, 'shot.png'))); await bad('app_screenshot', { save_as: 'shot.png' }, /already exists/);
    assert.equal((await good('app_window', { reload: true })).state.view.length > 0, true); assert.deepEqual((await good('app_status')).errors, []); assert.equal(await good('app_close'), 'Closed.'); assert.equal(await good('app_close'), 'It was not open.'); assert.ok(!pids.some(alive), 'the window process ended'); await bad('app_status_', {}, /Unknown tool/);
    await good('app_open', { window: win, hidden: true, private: true }); assert.equal((await good('app_projects')).projects.length, 0, 'private data was forgotten'); const again = children(c.child.pid); process.kill(again[0], 'SIGKILL'); await new Promise((x) => { setTimeout(x, 300); }); await bad('app_snapshot', {}, /closed/); await good('app_open', { window: win, hidden: true, private: true }); const last = children(c.child.pid); assert.equal(await c.close(), 0); assert.deepEqual(c.strange, []); assert.ok(!last.some(alive), 'nothing is left running when the assistant leaves');
  });
});
