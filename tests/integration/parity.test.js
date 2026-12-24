import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProject } from '../../scripts/validate-project.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function extractBodyIds(html) {
  const body = html.slice(html.indexOf('<body'));
  const stripped = body
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  const ids = new Set();
  for (const m of stripped.matchAll(/\bid="([^"]+)"/g)) {
    ids.add(m[1]);
  }
  return ids;
}

test('Modular index.html preserves all 422+ unique DOM IDs including universalBuilderRoot', () => {
  const modHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const modIds = extractBodyIds(modHtml);
  assert.ok(modIds.size >= 423, `Expected >= 423 unique DOM IDs, got ${modIds.size}`);
  assert.ok(modIds.has('universalBuilderRoot'));
  assert.ok(modIds.has('buildBtn'));
  assert.ok(modIds.has('doneDlg'));
  assert.ok(modIds.has('guideDlg'));
});

test('validateProject passes with zero errors', () => {
  const res = validateProject();
  assert.equal(res.valid, true, res.errors.join('\n'));
});

test('No hardcoded secrets exist in build/ configuration templates', () => {
  const buildFiles = [
    'build/android/capacitor.config.json',
    'build/windows/electron-builder.json',
    'build/macos/electron-builder.json',
    'build/linux/electron-builder.json',
    'build/ios/capacitor.config.json',
  ];
  for (const rel of buildFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z\-_]{35}|BEGIN PRIVATE KEY/.test(content), false);
  }
});
