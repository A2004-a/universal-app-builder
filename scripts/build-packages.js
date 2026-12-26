#!/usr/bin/env node
/**
 * Release build: packages this builder itself for every platform into releases/.
 * The packaging is the same code your own apps go through (scripts/lib/package-app.js).
 *
 * Packaged copies load one classic script, src/universal-bundle.js, instead of ES modules, because the
 * Windows build opens its pages from file://, where browsers refuse modules.
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/engines.js';
import { packageApp, TARGETS } from './lib/package-app.js';
import { defaultKeyFile, signingKey } from './lib/signing-key.js';

const OUT_DIR = path.join(ROOT, 'releases');
const APP_ID = 'com.universal.appbuilder';
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const [major, minor, patch] = version.split('.').map(Number);

/**
 * Deterministic zero-dependency ES module graph flattener for our local src/ modules.
 * Converts src/main.js + all local imports into one classic IIFE compatible with file://.
 */
function buildClassicUniversalBundle() {
  const visited = new Set();
  const ordered = [];

  function visit(absPath) {
    const real = path.resolve(absPath);
    if (visited.has(real)) return;
    visited.add(real);
    const code = fs.readFileSync(real, 'utf8');
    const dir = path.dirname(real);
    // Find static imports (both single-line and multiline `{ ... } from '...'`)
    const importRe = /^\s*import\s+[\s\S]*?\s+from\s+['"](\.[^'"]+)['"]\s*;?/gm;
    let m;
    while ((m = importRe.exec(code)) !== null) {
      const target = path.resolve(dir, m[1]);
      visit(target);
    }
    ordered.push({ file: real, code });
  }

  visit(path.join(ROOT, 'src/main.js'));

  const chunks = ordered.map(({ file, code }) => {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    let stripped = code
      // Remove import statements (single or multi-line)
      .replace(/^\s*import\s+[\s\S]*?\s+from\s+['"]\.[^'"]+['"]\s*;?\s*$/gm, '')
      // Remove export keywords cleanly so identifiers stay in shared IIFE scope
      .replace(/^\s*export\s+default\s+/gm, '')
      .replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '')
      .replace(/^\s*export\s*\{[^}]*\}\s*;?\s*$/gm, '');
    return `/* === bundled: ${rel} === */\n${stripped}`;
  });

  // Verify zero leftover top-level import/export syntax by compiling with vm.Script
  const bundle = `/* Universal App Builder — file:// & http:// compatible classic bundle */\n(() => {\n${chunks.join('\n\n')}\n})();\n`;
  new vm.Script(bundle, { filename: 'src/universal-bundle.js' });
  return bundle;
}

export function collectPackagedAppFiles() {
  const files = [];
  const bundleJs = buildClassicUniversalBundle();
  const bundleBytes = new TextEncoder().encode(bundleJs);

  const add = (rel) => {
    const full = path.join(ROOT, rel);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      let data = new Uint8Array(fs.readFileSync(full));
      if (rel === 'index.html') {
        // Swap ES module entry for classic file://-safe universal-bundle.js inside packaged builds
        const html = new TextDecoder().decode(data).replace(
          /<script\s+type="module"\s+src="\.\/src\/main\.js"><\/script>/i,
          '<script defer src="./src/universal-bundle.js"></script>'
        );
        data = new TextEncoder().encode(html);
      }
      files.push({ path: rel.replace(/\\/g, '/'), data });
    }
  };

  add('index.html');
  add('manifest.webmanifest');
  add('sw.js');
  add('package.json');
  add('public/icons/generated/icon-32.png');
  add('public/icons/generated/icon-180.png');
  add('public/icons/generated/icon-192.png');
  add('public/icons/generated/icon-512.png');
  files.push({ path: 'src/universal-bundle.js', data: bundleBytes });

  const walk = (dirRel) => {
    const abs = path.join(ROOT, dirRel);
    if (!fs.existsSync(abs)) return;
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      const childRel = path.posix.join(dirRel.replace(/\\/g, '/'), ent.name);
      if (ent.isDirectory()) {
        if (['public/icons/generated', 'public/screenshots', 'public/packaging'].includes(childRel)) continue;
        walk(childRel);
      } else {
        add(childRel);
      }
    }
  };
  walk('public');
  walk('src');
  return files;
}

async function main() {
  const arg = process.argv.find((a) => a.startsWith('--targets='));
  const targets = arg ? arg.slice(10).split(',') : TARGETS;
  const files = collectPackagedAppFiles();
  const swAt = files.find((f) => f.path === 'sw.js');
  swAt.data = new TextEncoder().encode(new TextDecoder().decode(swAt.data).replace("  './index.html',", "  './index.html',\n  './src/universal-bundle.js',"));

  const file = process.env.UAB_ANDROID_KEY || defaultKeyFile(APP_ID);
  const { key, created } = targets.some((t) => t.startsWith('android')) ? await signingKey(file, 'Universal App Builder') : {};
  if (created) console.log(`Made a new Android signing key: ${file} (back it up; updates need the same key)`);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const results = await packageApp({
    name: 'Universal App Builder', id: APP_ID, version, code: major * 10000 + minor * 100 + patch, entry: 'index.html', slug: 'universal-app-builder',
    files, icon: new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/icons/generated/icon-1024.png'))),
    width: 1280, height: 820, background: '#0a0b10', category: 'developer-tools', copyright: 'MIT License',
    mac: { titlebar: 'overlay', downloads: 'folder', control: true },
    onProgress: (r) => { fs.writeFileSync(path.join(OUT_DIR, r.name), r.data); console.log(`  ${r.name.padEnd(48)} ${r.sizeLabel.padStart(9)}  ${r.note}`); },
  }, targets, { key });
  fs.writeFileSync(path.join(OUT_DIR, 'SHA256SUMS.txt'), results.map((r) => `${r.sha256}  ${r.name}\n`).join(''));
  fs.writeFileSync(path.join(OUT_DIR, 'release-manifest.json'), JSON.stringify({ schema: 'universal-app-builder/release-manifest@2', appId: APP_ID, version, generatedAt: new Date().toISOString(), artifacts: results.map(({ data, ...r }) => r) }, null, 2));
  console.log(`${results.length} packages are in releases/`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error('Release build failed:', err); process.exit(1); });
}
