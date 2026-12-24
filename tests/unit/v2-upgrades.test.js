import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ArtifactStore, generateCycloneDxSbom } from '../../src/services/export-service/artifact-store.js';
import { buildAiDiagnosticBundle } from '../../src/services/ai-assistant/diagnostic-builder.js';
import { UniversalBuildEngine, BUILD_STATES } from '../../src/core/build-engine.js';
import { toBytes } from '../../src/utils/bytes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('ArtifactStore protects existing release artifacts against accidental overwrite', () => {
  const store = new ArtifactStore();
  store.record({ buildId: 'b1', platformId: 'web', name: 'app.zip', version: '1.0.0', size: 120, sha256: 'abc', verified: true });
  assert.throws(() => store.record({ buildId: 'b2', platformId: 'web', name: 'app.zip' }), /already exists/i);
  const replaced = store.record({ buildId: 'b2', platformId: 'web', name: 'app.zip', version: '1.0.1' }, { overwrite: true });
  assert.equal(replaced.buildId, 'b2');
  assert.equal(store.list().length, 1);
});

test('generateCycloneDxSbom emits valid CycloneDX 1.5 JSON', () => {
  const sbom = generateCycloneDxSbom({
    project: { name: 'MyApp', versionName: '2.0.0' },
    packageJson: { dependencies: { react: '^19.0.0' }, devDependencies: { vite: '^6.0.0' } },
  });
  assert.equal(sbom.bomFormat, 'CycloneDX');
  assert.equal(sbom.specVersion, '1.5');
  assert.equal(sbom.components.length, 2);
  assert.ok(sbom.components.every((c) => c.purl.startsWith('pkg:npm/')));
});

test('UniversalBuildEngine tracks explicit 10-state BUILD_STATES trail including BLOCKED', async () => {
  const engine = new UniversalBuildEngine({ storage: null });
  engine.registerAdapter({
    id: 'ok',
    name: 'OK',
    build: async () => ({ artifacts: [{ name: 'out.bin', data: new Uint8Array([9, 8, 7]) }] }),
  });
  engine.registerAdapter({
    id: 'blocked',
    name: 'Blocked Platform',
    build: async () => ({ status: 'unavailable', message: 'Missing Xcode', artifacts: [] }),
  });

  const j1 = engine.enqueue({ platformId: 'ok', project: { name: 'A', files: [] } });
  const j2 = engine.enqueue({ platformId: 'blocked', project: { name: 'A', files: [] } });
  const [r1, r2] = await engine.runQueue();

  assert.equal(r1.buildState, BUILD_STATES.COMPLETED);
  assert.deepEqual(r1.stateTrail, [
    BUILD_STATES.QUEUED,
    BUILD_STATES.VALIDATING,
    BUILD_STATES.PREPARING,
    BUILD_STATES.COMPILING,
    BUILD_STATES.PACKAGING,
    BUILD_STATES.VERIFYING,
    BUILD_STATES.COMPLETED,
  ]);
  assert.equal(r2.buildState, BUILD_STATES.BLOCKED);
  assert.equal(j1.id, r1.id);
  assert.equal(j2.id, r2.id);
});

test('buildAiDiagnosticBundle requires explicit authorization and redacts secrets', () => {
  assert.throws(() => buildAiDiagnosticBundle({ project: { name: 'X' }, userAuthorized: false }), /authorization/i);
  const bundle = buildAiDiagnosticBundle({
    project: { name: 'X', appId: 'com.x.y', files: [{ path: 'index.html', data: toBytes('<html/>') }] },
    buildError: 'Failed with token=SecretTokenXYZ999',
    logs: ['password=HiddenPass42'],
    userAuthorized: true,
  });
  assert.equal(bundle.redacted, true);
  assert.equal(bundle.error.includes('SecretTokenXYZ999'), false);
  assert.equal(bundle.recentLogs[0].includes('HiddenPass42'), false);
});

test('GitHub Actions CI workflow exists and invokes real validation & test scripts', () => {
  const wfPath = path.join(ROOT, '.github/workflows/ci-and-release.yml');
  assert.ok(fs.existsSync(wfPath));
  const yml = fs.readFileSync(wfPath, 'utf8');
  assert.ok(yml.includes('node scripts/validate-project.js'));
  assert.ok(yml.includes('npm test'));
  assert.ok(yml.includes('ubuntu-latest') && yml.includes('windows-latest') && yml.includes('macos-latest'));
});
