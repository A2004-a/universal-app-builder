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

test('Feature inventory JSON matches extracted manifest counts and the history is kept', () => {
  const history = fs.readFileSync(path.join(ROOT, 'docs/HISTORY.md'), 'utf8');
  assert.ok(history.includes('Feature Gap Analysis'));
  assert.ok(history.includes('Feature Migration Matrix'));
  const inv = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/audit/feature-inventory.json'), 'utf8'));
  const ext = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/types/extraction-manifest.json'), 'utf8'));
  assert.equal(inv.counts.styleBlocks, ext.styleBlocks);
  assert.equal(inv.counts.scriptBlocks, ext.scriptBlocks);
  assert.ok(inv.features.length >= 35);
  assert.ok(inv.features.every((f) => f.preserved === true));
});

test('Every link and picture in the documents leads somewhere, and the README matches the version', () => {
  const heads = (t) => new Set([...t.replace(/```[\s\S]*?```/g, '').matchAll(/^#+ (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').replace(/ /g, '-')));
  for (const doc of ['README.md', 'CHANGELOG.md', 'docs/GUIDE.md', 'docs/MCP.md', 'docs/AUDIT.md', 'docs/HISTORY.md']) {
    const text = fs.readFileSync(path.join(ROOT, doc), 'utf8'); const plain = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
    for (const [, a, b] of plain.matchAll(/\]\(([^)\s]+)\)|(?:src|href|srcset)="([^"]+)"/g)) {
      const link = a || b; if (/^(https?|mailto):/.test(link)) continue;
      const [file, hash] = link.split('#'); const target = file ? path.resolve(ROOT, path.dirname(doc), file) : path.join(ROOT, doc);
      assert.ok(fs.existsSync(target), `${doc}: ${link} does not exist`);
      if (hash) assert.ok(heads(fs.readFileSync(target, 'utf8')).has(hash), `${doc}: there is no heading for ${link}`);
    }
  }
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  for (const [, v] of fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').matchAll(/releases\/download\/v([\d.]+)\//g)) assert.equal(v, version);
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
