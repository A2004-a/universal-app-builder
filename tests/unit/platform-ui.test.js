import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  UI_PLATFORMS,
  detectHostUiPlatform,
  resolveUiPlatform,
  applyUiPlatform,
  getSavedUiPlatform,
  getShortcutLabel,
} from '../../src/core/platform-ui.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('detectHostUiPlatform accurately identifies Windows, macOS, Linux, Android, and iOS', () => {
  assert.equal(detectHostUiPlatform({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }), 'windows');
  assert.equal(detectHostUiPlatform({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)', maxTouchPoints: 0 }), 'macos');
  assert.equal(detectHostUiPlatform({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' }), 'linux');
  assert.equal(detectHostUiPlatform({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)' }), 'android');
  assert.equal(detectHostUiPlatform({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }), 'ios');
  assert.equal(detectHostUiPlatform({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', platform: 'MacIntel', maxTouchPoints: 5 }), 'ios');
});

test('applyUiPlatform persists mode, sets dataset attributes, and formats OS shortcuts', () => {
  const map = new Map();
  const storage = { getItem: (k) => map.get(k) || null, setItem: (k, v) => map.set(k, v) };
  const doc = { documentElement: { dataset: {} } };

  for (const p of ['windows', 'macos', 'linux', 'android', 'ios']) {
    const res = applyUiPlatform(p, { doc, storage, nav: { userAgent: 'Windows' } });
    assert.equal(res.resolved, p);
    assert.equal(doc.documentElement.dataset.uiPlatform, p);
    assert.equal(getSavedUiPlatform(storage), p);
  }
  assert.equal(doc.documentElement.dataset.uiTouch, 'true'); // last was ios
  assert.equal(resolveUiPlatform('auto', { userAgent: 'X11; Linux' }), 'linux');
  assert.equal(getShortcutLabel('u', 'macos'), '⌥+U');
  assert.equal(getShortcutLabel('u', 'windows'), 'Alt+U');
  assert.equal(UI_PLATFORMS.length, 6);
});

test('06-platform-ui.css defines styles for all 5 target platforms and safe-area insets', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/styles/06-platform-ui.css'), 'utf8');
  for (const p of ['windows', 'macos', 'linux', 'android', 'ios']) {
    assert.ok(css.includes(`[data-ui-platform="${p}"]`), `Missing CSS block for ${p}`);
  }
  assert.ok(css.includes('safe-area-inset-top'));
  assert.ok(css.includes('safe-area-inset-bottom'));
});
