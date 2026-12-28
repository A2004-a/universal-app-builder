/** The MCP server without a window: protocol rules, folder limits, and every project tool, through real JSON-RPC. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { ROOT } from '../../scripts/lib/engines.js';
import { connect } from './client.js';

const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'uab-mcp-test-'))); const W = path.join(base, 'work'); const home = path.join(base, 'home'); const out = path.join(base, 'outside');
for (const d of [W, home, out]) fs.mkdirSync(d); fs.writeFileSync(path.join(out, 'secret.txt'), 'private');
const env = { HOME: home, USERPROFILE: home }; let c; let hello;
before(async () => { c = connect({ args: ['--root', W], env }); hello = await c.init(); });
after(async () => { await c.close(); fs.rmSync(base, { recursive: true, force: true }); });
const good = async (n, a, m) => { const r = await c.call(n, a, m); assert.ok(r.ok, `${n}: ${r.text}`); return r.data ?? r.text; };
const bad = async (n, a, re) => { const r = await c.call(n, a); assert.equal(r.ok, false, `${n} should have been refused: ${r.text}`); assert.match(r.text, re); };

test('protocol: handshake, versions, lists, errors', async () => {
  assert.equal(hello.protocolVersion, '2025-06-18'); assert.equal(hello.serverInfo.name, 'universal-app-builder'); assert.match(hello.instructions, /project_build/);
  assert.equal((await c.request('initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion, '2025-11-25');
  assert.deepEqual((await c.request('ping')).result, {});
  const { tools } = (await c.request('tools/list')).result; assert.ok(tools.length >= 33); assert.equal(new Set(tools.map((t) => t.name)).size, tools.length);
  for (const t of tools) { assert.match(t.name, /^[a-z_]{3,40}$/); assert.ok(t.description.length > 30 && t.title, t.name); assert.equal(t.inputSchema.type, 'object'); assert.equal(t.inputSchema.additionalProperties, false); assert.equal(typeof t.annotations.readOnlyHint, 'boolean'); for (const r of t.inputSchema.required) assert.ok(t.inputSchema.properties[r]); }
  const [res] = (await c.request('resources/list')).result.resources; assert.match((await c.request('resources/read', { uri: res.uri })).result.contents[0].text, /project_build/);
  assert.equal((await c.request('resources/read', { uri: 'file:///etc/passwd' })).error.code, -32002);
  assert.equal((await c.request('no/such')).error.code, -32601); assert.equal((await c.call('nope')).code, -32602);
  const before_ = c.notes.length; c.raw('{broken'); c.raw('[1]'); c.raw('{"jsonrpc":"2.0","method":"notifications/unknown"}'); await c.request('ping');
  assert.deepEqual(c.notes.slice(before_).map((m) => m.error.code), [-32700, -32600]); assert.deepEqual(c.strange, []);
});

test('arguments are checked before anything runs', async () => {
  await bad('project_create', {}, /folder is missing/); await bad('project_create', { folder: 5 }, /must be string/); await bad('project_create', { folder: 'x', extra: 1 }, /extra is not known/);
  await bad('project_create', { folder: 'x', template: 'zzz' }, /must be one of/); await bad('project_build', { project: 'x', targets: [] }, /at least 1/); await bad('project_build', { project: 'x', targets: ['dos'] }, /one of/); await bad('project_preview', { project: 'x', width: 5 }, /240 or more/);
  assert.deepEqual(fs.readdirSync(W), []);
});

test('builder_info, project_create, project_list, project_files, project_settings', async () => {
  const i = await good('builder_info'); assert.deepEqual(i.allowedFolders, [W]); assert.equal(i.templates.length, 2);
  for (const t of i.templates) await good('project_create', { folder: `t/${t.id}`, template: t.id, name: 'Tom & <Co> $&', id: 'com.tom.co' });
  assert.match(fs.readFileSync(path.join(W, 't/blank-html/index.html'), 'utf8'), /<title>Tom &amp; &lt;Co&gt; \$&amp;<\/title>/);
  await bad('project_create', { folder: 't/blank-html' }, /already has files/); await bad('project_create', { folder: 'u', id: 'nodots' }, /not a valid id/); assert.ok(!fs.existsSync(path.join(W, 'u')));
  assert.equal((await good('project_list')).projects.length, 2); assert.equal((await good('project_files', { project: 't/multi-file-pwa' })).list.length, 3);
  const s = await good('project_settings', { project: 't/multi-file-pwa', set: { name: 'Notes', version: '1.2.0', code: 7 } }); assert.deepEqual(s.settings, { name: 'Notes', id: 'com.tom.co', version: '1.2.0', code: 7 });
  assert.deepEqual((await good('project_settings', { project: 't/multi-file-pwa' })).settings, s.settings);
  await bad('project_settings', { project: 't/multi-file-pwa', set: { version: 'abc' } }, /valid version/); await bad('project_settings', { project: 't/multi-file-pwa', set: { entry: 'none.html' } }, /does not exist/); await bad('project_settings', { project: 't/multi-file-pwa', set: { icon: '../../../outside/secret.txt' } }, /outside the allowed/);
});

test('file_write, file_read, file_edit, file_move, file_delete', async () => {
  await good('file_write', { path: 'f/a.txt', content: 'one\ntwo\ntwo\n' }); assert.equal(await good('file_read', { path: 'f/a.txt' }), 'one\ntwo\ntwo\n'); assert.equal(await good('file_read', { path: 'f/a.txt', from_line: 2, lines: 1 }), 'two');
  await bad('file_write', { path: 'f/a.txt', content: 'x' }, /already exists/); const w = await good('file_write', { path: 'f/a.txt', content: 'one two two', overwrite: true }); assert.equal(fs.readFileSync(w.oldVersion, 'utf8'), 'one\ntwo\ntwo\n');
  await bad('file_edit', { path: 'f/a.txt', old_text: 'two', new_text: '3' }, /appears 2 times/); await bad('file_edit', { path: 'f/a.txt', old_text: 'nine', new_text: '9' }, /not in the file/);
  assert.equal((await good('file_edit', { path: 'f/a.txt', old_text: 'two', new_text: '$&', all: true })).replaced, 2); assert.equal(fs.readFileSync(path.join(W, 'f/a.txt'), 'utf8'), 'one $& $&');
  const png = fs.readFileSync(path.join(ROOT, 'public/icons/generated/icon-32.png')).toString('base64'); await good('file_write', { path: 'f/i.png', content: png, base64: true }); assert.equal((await c.call('file_read', { path: 'f/i.png' })).image.data, png); await bad('file_write', { path: 'f/j.png', content: '***', base64: true }, /not valid base64/);
  await good('file_move', { from: 'f/a.txt', to: 'g/b.txt' }); await bad('file_move', { from: 'g/b.txt', to: 'f/i.png' }, /already exists/); await bad('file_move', { from: '.', to: 'z' }, /cannot be moved/);
  const d = await good('file_delete', { path: 'g' }); assert.ok(!fs.existsSync(path.join(W, 'g'))); assert.ok(fs.existsSync(path.join(d.keptAt, 'b.txt'))); await bad('file_delete', { path: '.' }, /cannot be removed/); await bad('file_read', { path: 'nope' }, /does not exist/); await bad('file_read', { path: 'f' }, /not a file/);
});

test('nothing outside the allowed folders can be reached', async () => {
  fs.symlinkSync(out, path.join(W, 'link')); fs.symlinkSync(path.join(out, 'nothing'), path.join(W, 'dangling')); fs.writeFileSync(path.join(W, '.env'), 'KEY=1');
  for (const p of ['../outside/secret.txt', path.join(out, 'secret.txt'), 'link/secret.txt', '/etc/passwd', '~/x', 'link/new.txt', `${W}x/y`]) { await bad('file_read', { path: p }, /outside the allowed/); await bad('file_write', { path: p, content: 'x', overwrite: true }, /outside the allowed/); await bad('file_delete', { path: p }, /outside the allowed/); await bad('file_move', { from: 'f/i.png', to: p }, /outside the allowed/); await bad('project_create', { folder: p }, /outside the allowed/); await bad('package_verify', { file: p }, /outside the allowed/); }
  await bad('file_write', { path: 'dangling', content: 'x' }, /broken link/); await bad('file_read', { path: 'a\0b' }, /not valid/); await bad('file_read', { path: '.env' }, /hidden/); await bad('file_write', { path: 'x/.git/hooks/pre-commit', content: 'x' }, /hidden/);
  await bad('project_build', { project: 't/blank-html', targets: ['web:pwa'], out: '../outside' }, /outside the allowed/); assert.deepEqual(fs.readdirSync(out), ['secret.txt']); fs.rmSync(path.join(W, 'dangling')); fs.rmSync(path.join(W, 'link'));
  await good('file_write', { path: 'k.json', content: JSON.stringify({ pkcs8: 'A'.repeat(400) }) }); await bad('file_read', { path: 'k.json' }, /private signing key/);
});

test('the builder itself is protected, and default folders are sensible', async () => {
  const x = connect({ env, cwd: path.dirname(ROOT) }); await x.init(); const i = (await x.call('builder_info')).data; assert.deepEqual(i.allowedFolders, [path.join(home, 'Universal App Builder'), fs.realpathSync.native(path.dirname(ROOT))]);
  const r = await x.call('file_write', { path: path.join(ROOT, 'zz.txt'), content: 'x' }); assert.match(r.text, /part of Universal App Builder/); assert.ok(!fs.existsSync(path.join(ROOT, 'zz.txt'))); await x.close();
  const y = connect({ env, cwd: '/' }); await y.init(); assert.deepEqual((await y.call('builder_info')).data.allowedFolders, [path.join(home, 'Universal App Builder')]); await y.close();
  const z = connect({ args: ['--root', path.join(base, 'none')], env }); assert.equal(await z.exit, 1); assert.match(z.stderr(), /not a folder/);
});

test('project_check finds real problems', async () => {
  await good('file_write', { path: 'p/index.html', content: `<title>P</title><script src="gone.js"></script><script>var k="AKIA${'A1B2C3D4E5F6G7H8'}"</script>` });
  const r = await good('project_check', { project: 'p' }); assert.equal(r.missingFiles[0].reference, 'gone.js'); assert.equal(r.security[0].rule, 'hardcoded-secret'); assert.ok(r.layout.length); assert.ok(Array.isArray(r.frameworks) && r.advice.android);
});

test('project_build, package_verify, signing_keys', { timeout: 120000 }, async () => {
  const P = { project: 't/multi-file-pwa' };
  const b = await good('project_build', { ...P, targets: ['all'], name: 'Every Target' }, { progressToken: 'tok' }); assert.equal(b.built.length, 11); assert.ok(b.notes.some((n) => /signing key/.test(n)));
  const steps = c.notes.filter((m) => m.method === 'notifications/progress' && m.params.progressToken === 'tok'); assert.ok(steps.length >= 11); assert.ok(steps.every((s, k) => !k || s.params.progress > steps[k - 1].params.progress));
  for (const f of b.built) { const v = await good('package_verify', { file: f.file }); assert.ok(v.ok, `${f.file}: ${v.problem}`); assert.equal(v.sha256, f.sha256); }
  const apk = b.built.find((f) => f.file.endsWith('.apk')).file; assert.equal((await good('package_verify', { file: apk })).signedWith, 'com.tom.co');
  for (const f of [apk, b.built.find((x) => x.file.endsWith('.exe')).file]) { const d = fs.readFileSync(f); d[Math.floor(d.length / 2)] ^= 255; const n = path.join(W, `broken${path.extname(f)}`); fs.writeFileSync(n, d); const v = await good('package_verify', { file: n }); assert.equal(v.ok, false, n); assert.ok(v.problem); }
  await bad('package_verify', { file: 'f/i.png' }, /Give an \.apk/);
  const k = await good('signing_keys'); assert.equal(k.keys[0].app, 'com.tom.co'); assert.match(k.keys[0].sha256, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/); assert.ok(!JSON.stringify(k).includes(JSON.parse(fs.readFileSync(k.keys[0].file, 'utf8')).pkcs8.slice(0, 60)));
  await bad('project_build', { ...P, targets: ['web'], id: 'x' }, /valid id/); await good('file_write', { path: 'e/readme.txt', content: 'x' }); await bad('project_build', { project: 'e', targets: ['web'] }, /no \.html page/);
});

test('a cancelled build stops and gives no answer', { timeout: 60000 }, async () => {
  const p = c.request('tools/call', { name: 'project_build', arguments: { project: 't/blank-html', targets: ['all'], out: 'cancelled' } }); let answered = false; p.then(() => { answered = true; });
  await new Promise((r) => { setTimeout(r, 400); }); c.raw(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: p.id } }));
  await good('project_build', { project: 't/blank-html', targets: ['web'] }); assert.equal(answered, false); const sums = path.join(W, 'cancelled/SHA256SUMS.txt'); assert.ok(!fs.existsSync(sums) || fs.readFileSync(sums, 'utf8') === '', 'the cancelled build finished');
});

test('files: Windows line ends, a folder into itself, past the end', async () => {
  fs.writeFileSync(path.join(W, 'win.txt'), 'a\r\nb\r\nc'); await good('file_edit', { path: 'win.txt', old_text: 'a\nb', new_text: 'x\ny' }); assert.equal(fs.readFileSync(path.join(W, 'win.txt'), 'utf8'), 'x\r\ny\r\nc');
  await bad('file_read', { path: 'win.txt', from_line: 50 }, /only 3 lines/);
  await good('file_write', { path: 'mv/a.txt', content: '1' }); await bad('file_move', { from: 'mv', to: 'mv/in/deep' }, /into itself/); assert.deepEqual(fs.readdirSync(path.join(W, 'mv')), ['a.txt']);
});

test('keep packs folders no page uses, and secrets of today are found', async () => {
  await good('project_create', { folder: 'kp', name: 'Keep', id: 'com.keep.me' }); await good('file_write', { path: 'kp/docs/x.md', content: 'x' });
  const key = (...p) => p.join(''); await good('file_write', { path: 'kp/k.js', content: [key('sk-', 'ant-api03-', 'a1'.repeat(30)), key('sk-', 'proj-', 'b2'.repeat(20)), key('github', '_pat_', 'c3'.repeat(30))].map((k) => `use("${k}")`).join('\n') });
  const r = await good('project_check', { project: 'kp' }); assert.match(r.note, /docs\/.*keep setting/); for (const n of ['Anthropic', 'OpenAI', 'GitHub']) assert.equal(r.security.filter((f) => f.detail.includes(n)).length, 1, n);
  await good('project_settings', { project: 'kp', set: { keep: ['docs'] } }); assert.equal((await good('project_files', { project: 'kp' })).note, undefined); assert.equal((await good('project_check', { project: 'kp' })).note, undefined);
  await good('project_settings', { project: 'kp', set: { keep: [] } }); assert.ok((await good('project_build', { project: 'kp', targets: ['web'] })).notes.some((n) => /docs\/.*keep setting/.test(n)));
  assert.ok(!(await good('project_build', { project: 'kp', targets: ['web'], keep: ['docs'] })).notes.some((n) => /docs\//.test(n)));
});

test('package_verify finds damage in every format', { timeout: 60000 }, async () => {
  await good('project_create', { folder: 'dm', name: 'Damage', id: 'com.dam.age' }); const { built } = await good('project_build', { project: 'dm', targets: ['all'] }); assert.equal(built.length, 11); fs.mkdirSync(path.join(W, 'hurt'));
  for (const { file } of built) {
    const n = path.basename(file); if (n.endsWith('.dmg')) continue; // opened for real in the packages test
    const whole = await good('package_verify', { file: `dm/dist/${n}` }); assert.equal(whole.ok, true, `${n}: ${whole.problem}`);
    const b = fs.readFileSync(file); b[Math.floor(b.length * 0.6)] ^= 255; fs.writeFileSync(path.join(W, 'hurt', n), b); const r = await good('package_verify', { file: `hurt/${n}` }); assert.equal(r.ok, false, `${n} is damaged but passed`); assert.ok(r.problem);
    fs.writeFileSync(path.join(W, 'hurt', n), fs.readFileSync(file).subarray(0, Math.floor(b.length * 0.7))); assert.equal((await good('package_verify', { file: `hurt/${n}` })).ok, false, `${n} is cut short but passed`);
  }
});
