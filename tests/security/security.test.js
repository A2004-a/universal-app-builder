import test from 'node:test';
import assert from 'node:assert/strict';
import { createUniversalApp } from '../../src/app.js';
import { analyzeProject } from '../../src/services/validation-service/project-analyzer.js';
import { validateArchiveEntries, isSafeRelativePath } from '../../src/utils/path-safety.js';
import { validateCommandInvocation } from '../../src/services/process-service/process-guard.js';
import { detectEnvironment } from '../../scripts/environment-check.js';
import { toBytes } from '../../src/utils/bytes.js';

test('FeatureRegistry dynamically reports live availability of all capabilities', async () => {
  const app = createUniversalApp({ storage: null });
  const list = await app.features.listAll();
  assert.ok(list.length >= 18);
  assert.ok(list.some((f) => f.id === 'android-builtin' && f.status === 'available'));
  assert.ok(list.some((f) => f.id === 'ios-kit' && f.status === 'config-only'));
});

test('Project analyzer detects Vite, React, Capacitor, Electron, and routing metadata', () => {
  const pkgJson = JSON.stringify({
    name: 'demo-app',
    version: '2.0.0',
    scripts: { dev: 'vite', build: 'vite build' },
    dependencies: { react: '^19.0.0', 'react-router-dom': '^7.0.0', '@capacitor/core': '^7.0.0' },
    devDependencies: { vite: '^6.0.0' },
  });
  const report = analyzeProject([
    { path: 'package.json', data: toBytes(pkgJson) },
    { path: 'index.html', data: toBytes('<meta name="viewport" content="width=device-width">') },
    { path: '.env.example', data: toBytes('API_URL=') },
  ]);
  assert.equal(report.frameworkInfo.primaryFramework, 'Vite');
  assert.equal(report.frameworkInfo.routing, 'react-router');
  assert.ok(report.frameworkInfo.frameworks.some((f) => f.name === 'React'));
  assert.ok(report.frameworkInfo.frameworks.some((f) => f.name === 'Capacitor'));
  assert.deepEqual(report.frameworkInfo.scripts, ['dev', 'build']);
  assert.deepEqual(report.frameworkInfo.envFiles, ['.env.example']);
});

test('7-stage build lifecycle honestly separates verified artifacts from untested install/runtime', async () => {
  const app = createUniversalApp({ storage: null });
  const project = app.projects.createProject(
    { name: 'StageTest', appId: 'com.acme.stages', versionName: '1.0.0', versionCode: 1 },
    [{ path: 'index.html', data: toBytes('<html><body>ok</body></html>') }]
  );
  const { results } = await app.buildEngine.buildTargets({ platforms: ['web'], project, config: {} });
  const st = results[0].stages;
  assert.equal(st.buildStarted, true);
  assert.equal(st.compilationCompleted, true);
  assert.equal(st.packagingCompleted, true);
  assert.equal(st.artifactVerified, true);
  assert.equal(st.installationTested, false);
  assert.equal(st.runtimeTested, false);
  assert.equal(st.releaseReady, false);
  assert.ok(results[0].toolchainSnapshot?.runtime);
});

test('Environment detector emits READY/MISSING/OUTDATED/MISCONFIGURED/UNSUPPORTED with fix guides', () => {
  const report = detectEnvironment();
  const validStatuses = new Set(['READY', 'MISSING', 'OUTDATED', 'MISCONFIGURED', 'UNSUPPORTED']);
  for (const [name, info] of Object.entries(report.tools)) {
    assert.ok(validStatuses.has(info.status), `Invalid status for ${name}: ${info.status}`);
    assert.ok(typeof info.install === 'string');
  }
  assert.ok('pnpm' in report.tools && 'yarn' in report.tools && 'git' in report.tools && 'androidNdk' in report.tools);
});

test('Security guards reject path traversal, NUL bytes, Windows reserved names, and shell injection', () => {
  assert.equal(isSafeRelativePath('sub/../../escape.txt'), false);
  assert.equal(isSafeRelativePath('file\0.html'), false);
  assert.equal(validateArchiveEntries([{ path: 'NUL.txt' }]).valid, false);
  assert.throws(() => validateCommandInvocation('powershell', ['-c', 'calc']));
  assert.throws(() => validateCommandInvocation('git', ['status && whoami']));
  assert.throws(() => validateCommandInvocation('node', ['$(whoami)']));
});
