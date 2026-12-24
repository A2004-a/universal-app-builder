import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { StateStore } from '../../src/core/state-management/store.js';
import { Logger } from '../../src/core/logging/logger.js';
import { validateCommandInvocation } from '../../src/services/process-service/process-guard.js';
import { compareSemver, evaluateUpdateManifest } from '../../src/services/update-service/update-checker.js';
import { listTemplates, getTemplate } from '../../src/features/template-manager/templates.js';
import { analyzeProject } from '../../src/services/validation-service/project-analyzer.js';
import { createUniversalApp } from '../../src/app.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('Feature inventory JSON matches extracted manifest counts and consolidated README exists', () => {
  const readmePath = path.join(ROOT, 'README.md');
  assert.ok(fs.existsSync(readmePath));
  const readme = fs.readFileSync(readmePath, 'utf8');
  assert.ok(readme.includes('Complete Documentation Index'));
  assert.ok(readme.includes('Feature Gap Analysis'));
  assert.ok(readme.includes('Feature Migration Matrix'));
  const inv = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/audit/feature-inventory.json'), 'utf8'));
  const ext = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/types/extraction-manifest.json'), 'utf8'));
  assert.equal(inv.counts.styleBlocks, ext.styleBlocks);
  assert.equal(inv.counts.scriptBlocks, ext.scriptBlocks);
  assert.ok(inv.features.length >= 35);
  assert.ok(inv.features.every((f) => f.preserved === true));
});

test('StateStore supports immutable snapshots, subscribe, undo, and redo', () => {
  const store = new StateStore({ count: 0 });
  const events = [];
  const off = store.subscribe((s) => events.push(s.count));
  store.setState({ count: 1 });
  store.setState({ count: 2 });
  assert.equal(store.canUndo(), true);
  assert.equal(store.undo().count, 1);
  assert.equal(store.canRedo(), true);
  assert.equal(store.redo().count, 2);
  off();
  store.setState({ count: 3 });
  assert.deepEqual(events, [1, 2, 1, 2]);
});

test('Logger redacts credentials automatically', () => {
  const logger = new Logger();
  const entry = logger.info('Using password=SuperSecretValue99');
  assert.equal(entry.message.includes('SuperSecretValue99'), false);
  assert.equal(logger.entries('info').length, 1);
});

test('process-guard blocks disallowed binaries and shell metacharacters', () => {
  assert.doesNotThrow(() => validateCommandInvocation('node', ['--version']));
  assert.throws(() => validateCommandInvocation('rm', ['-rf', '/']));
  assert.throws(() => validateCommandInvocation('node', ['a.js; echo pwned']));
});

test('update-checker compares semver and validates HTTPS manifest URLs', () => {
  assert.equal(compareSemver('1.2.0', '1.1.9'), 1);
  assert.equal(compareSemver('1.0.0', '1.0.0'), 0);
  const res = evaluateUpdateManifest('1.0.0', { version: '1.1.0', url: 'http://insecure.example' });
  assert.equal(res.updateAvailable, true);
  assert.equal(res.downloadUrl, null);
});

test('Built-in templates analyze cleanly with zero security findings or missing refs', () => {
  const app = createUniversalApp({ storage: null });
  const list = listTemplates();
  assert.ok(list.length >= 2);
  for (const item of list) {
    const tpl = getTemplate(item.id);
    const report = analyzeProject(tpl.files, { name: tpl.name });
    assert.equal(report.missingResources.length, 0, `Template ${tpl.id} has missing refs`);
    assert.equal(report.securityFindings.length, 0, `Template ${tpl.id} has security findings`);
    assert.equal(report.responsive.hasViewport, true);
  }
  assert.equal(app.templates.list().length, list.length);
});
