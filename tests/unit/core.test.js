import test from 'node:test';
import assert from 'node:assert/strict';
import { EventManager } from '../../src/core/event-manager.js';
import { ConfigurationManager } from '../../src/core/configuration.js';
import { ErrorHandler } from '../../src/core/error-handler.js';
import { PluginManager } from '../../src/core/plugin-manager.js';
import { ProjectManager } from '../../src/core/project-manager.js';
import { UniversalBuildEngine } from '../../src/core/build-engine.js';
import { toBytes } from '../../src/utils/bytes.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('EventManager handles on, once, off, and emit', () => {
  const bus = new EventManager();
  const seen = [];
  const off = bus.on('ping', (v) => seen.push(v));
  bus.once('ping', (v) => seen.push(`once:${v}`));
  bus.emit('ping', 1);
  bus.emit('ping', 2);
  off();
  bus.emit('ping', 3);
  assert.deepEqual(seen, [1, 'once:1', 2]);
});

test('ConfigurationManager strips secret keys on update & persistence', () => {
  const st = memoryStorage();
  const cfg = new ConfigurationManager({}, st);
  cfg.update({ appName: 'Demo', keystorePassword: 'should-never-be-stored', apiKey: 'secret123' });
  const all = cfg.getAll();
  assert.equal(all.appName, 'Demo');
  assert.equal('keystorePassword' in all, false);
  assert.equal('apiKey' in all, false);
  const raw = st.getItem('uab-config-v1');
  assert.equal(raw.includes('should-never-be-stored'), false);
});

test('ErrorHandler captures errors with helpful hints', () => {
  const eh = new ErrorHandler();
  const entry = eh.capture(new Error('iOS build requires Xcode on macOS'));
  assert.equal(eh.list().length, 1);
  assert.match(entry.hint, /macOS/i);
});

test('PluginManager registers and runs hooks', async () => {
  const pm = new PluginManager();
  pm.register({ id: 'p1', transform: (x) => x + 1 });
  pm.register({ id: 'p2', transform: (x) => x * 10 });
  const res = await pm.runHook('transform', 2);
  assert.equal(res, 30);
  assert.throws(() => pm.register({ id: 'p1' }));
});

test('ProjectManager supports single-file HTML, backup/restore, and blocks unsafe paths', () => {
  const pm = new ProjectManager();
  const p = pm.createProject({ name: 'Solo' }, [{ path: 'index.html', data: '<h1>v1</h1>' }]);
  assert.equal(p.projectType, 'single-file-html');
  pm.createBackup(p.id);
  p.files[0].data = toBytes('<h1>v2</h1>');
  pm.restoreBackup(p.id);
  assert.equal(new TextDecoder().decode(p.files[0].data), '<h1>v1</h1>');
  assert.throws(() => pm.createProject({ name: 'Bad' }, [{ path: '../evil.js', data: 'x' }]));
});

test('UniversalBuildEngine refuses fake success when adapter returns no artifacts', async () => {
  const engine = new UniversalBuildEngine({ storage: memoryStorage() });
  engine.registerAdapter({
    id: 'fake',
    name: 'Fake',
    build: async () => ({ artifacts: [] }),
  });
  const job = engine.enqueue({ platformId: 'fake', project: { name: 'A', files: [] } });
  const [done] = await engine.runQueue();
  assert.equal(done.id, job.id);
  assert.equal(done.status, 'failed');
  assert.match(done.error, /no output artifacts/i);
});

test('UniversalBuildEngine runs, verifies, records history, and supports retry & cancel', async () => {
  const engine = new UniversalBuildEngine({ storage: memoryStorage() });
  let attempts = 0;
  engine.registerAdapter({
    id: 'ok',
    name: 'OK Builder',
    build: async ({ setProgress, log }) => {
      attempts++;
      setProgress(50, 'halfway');
      log('producing bytes');
      if (attempts === 1) throw new Error('transient failure');
      return { artifacts: [{ name: 'app.bin', mime: 'application/octet-stream', data: new Uint8Array([1, 2, 3, 4]) }] };
    },
  });
  const j1 = engine.enqueue({ platformId: 'ok', project: { name: 'A', files: [{ path: 'index.html', data: toBytes('<html/>') }] } });
  const [r1] = await engine.runQueue();
  assert.equal(r1.status, 'failed');
  const r2 = await engine.retry(j1.id);
  assert.equal(r2.status, 'success');
  assert.equal(r2.artifacts[0].verified, true);
  assert.ok(r2.artifacts[0].sha256);

  const j3 = engine.enqueue({ platformId: 'ok', project: { name: 'A', files: [] } });
  assert.equal(engine.cancel(j3.id), true);
  assert.equal(j3.status, 'cancelled');
});
