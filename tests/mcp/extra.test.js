/** Preview, data that stays between sessions, and proof that apps made here cannot be controlled. */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { connect } from './client.js';
import { browser, image, mac, make } from './window-suite.js';

test('project_preview shows the app and its errors', { skip: !browser, timeout: 60000 }, async () => {
  const { c, good, bad } = make('preview'); await c.init(); await good('file_write', { path: 'p/index.html', content: '<title>Prev</title><button id=b onclick="document.title=\'Clicked\'">Go</button><script src="gone.js"></script><script>throw new Error("broken")</script>' });
  const r = await c.call('project_preview', { project: 'p', script: 'b.click(); return 5' }); assert.deepEqual(image(r).slice(0, 2), [390, 844]); assert.equal(r.data.title, 'Clicked'); assert.equal(r.data.result, 5); assert.ok(r.data.errors.some((e) => /broken/.test(e)) && r.data.errors.some((e) => /gone\.js/.test(e))); await bad('project_preview', { project: 'p', page: '../../x' }, /outside/); await c.close();
});

test('the normal browser window keeps its saved projects, and two assistants cannot share it', { skip: !browser, timeout: 60000 }, async () => {
  const a = make('keep'); await a.c.init(); const o = await a.good('app_open', { window: 'browser', hidden: true }); assert.match(o.data, /kept between sessions/); await a.good('app_set', { values: { appName: 'Kept Name' } });
  const b = connect({ args: ['--root', a.W], env: { HOME: a.home, ...(browser ? { UAB_BROWSER: browser } : {}) } }); await b.init(); const r = await b.call('app_open', { window: 'browser', hidden: true }); assert.equal(r.ok, false); assert.match(r.text, /another assistant/);
  await a.good('app_close'); const again = await b.call('app_open', { window: 'browser', hidden: true }); assert.ok(again.ok, again.text); assert.equal(again.data.state.app.name, 'Kept Name'); await b.close(); await a.c.close();
});

test('apps made by the builder refuse outside control', { skip: !mac, timeout: 60000 }, async () => {
  const { W, c, good } = make('refuse'); await c.init(); await good('project_create', { folder: 'x', name: 'Plain', id: 'com.plain.app' }); const b = await good('project_build', { project: 'x', targets: ['macos:app'] }); await c.close(); execFileSync('ditto', ['-x', '-k', b.built[0].file, path.join(W, 'un')]);
  const p = spawn(path.join(W, 'un/Plain.app/Contents/MacOS/launcher'), ['--control'], { stdio: ['pipe', 'pipe', 'ignore'] }); let out = ''; p.stdout.on('data', (d) => { out += d; }); const code = await new Promise((r) => { p.on('close', r); }); assert.equal(code, 2); assert.match(out, /does not allow outside control/);
});

test('a hidden or private Mac window leaves the size of the person\'s own window alone', { skip: !mac, timeout: 60000 }, async () => {
  const frame = () => { try { return execFileSync('defaults', ['read', 'com.universal.appbuilder', 'NSWindow Frame main'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };
  const { c, good } = make('frame'); await c.init(); const was = frame(); await good('app_open', { window: 'mac', hidden: true, private: true });
  assert.equal((await good('app_window', { width: 512, height: 612 })).size, '512x612'); await good('app_close'); assert.equal(frame(), was); await c.close();
});
