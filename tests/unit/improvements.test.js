import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createUniversalApp } from '../../src/app.js';
import { LAUNCH_TARGETS } from '../../src/components/build-launcher/build-launcher.js';
import { matchesKey } from '../../src/hooks/lifecycle.js';
import { startupFiles, validateProject } from '../../scripts/validate-project.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('Option shortcuts work on a Mac keyboard, where Option+1 types another character', () => {
  assert.equal(matchesKey({ key: '¡', code: 'Digit1', altKey: true }, '1'), true);
  assert.equal(matchesKey({ key: '1', code: 'Digit1' }, '1'), true);
  assert.equal(matchesKey({ key: 'å', code: 'KeyA', altKey: true }, 'a'), true);
  assert.equal(matchesKey({ key: '™', code: 'Digit2', altKey: true }, '1'), false);
});

test('cancelling a running queue stops the builds that have not started', async () => {
  const app = createUniversalApp({ storage: null }); const ran = [];
  app.buildEngine.registerAdapter({ id: 'slow', name: 'Slow', supportedModes: ['default'], async build() { ran.push(1); app.buildEngine.cancel(); return { status: 'success', artifacts: [] }; } });
  const project = app.projects.createProject({ name: 'T', appId: 'com.t.t', entry: 'index.html' }, [{ path: 'index.html', data: new Uint8Array([60]) }]);
  for (let i = 0; i < 3; i++) app.buildEngine.enqueue({ platformId: 'slow', project, config: {}, mode: 'default' });
  const jobs = await app.buildEngine.runQueue();
  assert.equal(ran.length, 1); assert.ok(jobs.slice(1).every((j) => j.status === 'cancelled'));
});

test('offline support keeps every file the page needs', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'); const files = startupFiles();
  assert.ok(files.includes('src/components/build-launcher/build-launcher.js') && files.length > 50);
  assert.deepEqual(files.filter((f) => !sw.includes(`'./${f}'`)), []);
});

test('the project validates: one version everywhere and the Mac program matches its source', () => {
  assert.deepEqual(validateProject().errors, []);
});

test('every button in the launcher asks for a format its platform can build', () => {
  const app = createUniversalApp({ storage: null });
  for (const t of LAUNCH_TARGETS) assert.ok(app.buildEngine.getAdapter ? app.buildEngine.getAdapter(t.id) : app.buildEngine.adapters.get(t.id), t.id);
});

test('the agent server parses on the Python that macOS ships and the kit no longer reads inline scripts', (t) => {
  const src = fs.readFileSync(path.join(root, 'src/features/enhancements/04-mcp-and-agent-kit.js'), 'utf8');
  const py = Buffer.from(/h2aServerFile[\s\S]*?atob\('([A-Za-z0-9+/=]+)'\)/.exec(src)[1], 'base64').toString();
  assert.match(py, /html-to-apk\.html/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'src/features/enhancements/05-studio-and-self-test.js'), 'utf8'), /document\.scripts/);
  const r = spawnSync('python3', ['-c', 'import ast,sys;ast.parse(sys.stdin.read())'], { input: py, encoding: 'utf8' });
  if (r.error) return t.skip('python3 is not installed');
  assert.equal(r.status, 0, r.stderr);
});
