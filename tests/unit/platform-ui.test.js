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

test('Native app shell classifies nested .side sections and PWA assets are valid', () => {
  const appShell = fs.readFileSync(path.join(ROOT, 'src/core/app-shell.js'), 'utf8');
  assert.ok(appShell.includes("querySelectorAll('#main section')"), 'Must classify nested #main section elements including inside .side');
  assert.ok(!appShell.includes("querySelectorAll('#main > section')"), 'Must not restrict classification to direct children only');

  const shellCss = fs.readFileSync(path.join(ROOT, 'src/styles/07-native-app-shell.css'), 'utf8');
  assert.ok(shellCss.includes('display: contents !important'), 'Must unwrap .side inside focused single-view modes');
  assert.ok(shellCss.includes('data-uab-view="studio"] #main'), 'Must hide #main entirely on Studio view');

  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.name, 'Universal App Builder');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
  for (const ic of manifest.icons) {
    assert.ok(fs.existsSync(path.join(ROOT, ic.src.replace(/^\.\//, ''))), `Missing manifest icon: ${ic.src}`);
  }

  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(sw.includes('skip-waiting'));
  assert.ok(sw.includes('caches.delete'));

  const coreCtrl = fs.readFileSync(path.join(ROOT, 'src/features/enhancements/01-core-controls.js'), 'utf8');
  assert.ok(!coreCtrl.includes("register('h2a-tool-sw.js')"), 'Must not register missing legacy service worker');
  assert.ok(coreCtrl.includes("register('./sw.js')"), 'Must register real ./sw.js service worker');
  assert.ok(coreCtrl.includes('Universal App Builder'));

  for (const cssFile of ['06-platform-ui.css', '07-native-app-shell.css', '08-modern-design.css', '09-studio-pro.css', '10-top-level-polish.css']) {
    const src = fs.readFileSync(path.join(ROOT, 'src/styles', cssFile), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const opens = (src.match(/\{/g) || []).length;
    const closes = (src.match(/\}/g) || []).length;
    assert.equal(opens, closes, `Unbalanced CSS braces in ${cssFile}: ${opens} open vs ${closes} close`);
  }
});
