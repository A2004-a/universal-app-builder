#!/usr/bin/env node
/**
 * Architecture & integrity validator for Universal App Builder.
 * Checks required modules, linked assets in index.html, JSON configs, and DOM ID parity.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Every local file the page needs to start: what index.html links to, plus all modules reachable from it. */
export function startupFiles(root = ROOT) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const found = new Set(['index.html']);
  const visit = (rel) => {
    if (found.has(rel) || !fs.existsSync(path.join(root, rel))) return;
    found.add(rel);
    if (!rel.endsWith('.js')) return;
    const code = fs.readFileSync(path.join(root, rel), 'utf8');
    for (const m of code.matchAll(/^\s*(?:import|export)\s[^'"]*?from\s+['"](\.[^'"]+)['"]/gm)) visit(path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])));
  };
  for (const m of html.matchAll(/\b(?:src|href)="\.\/([^"#?]+)"/g)) visit(m[1]);
  return [...found].sort();
}

export function validateProject() {
  const errors = [];
  const warnings = [];

  const requiredFiles = [
    'index.html',
    'package.json',
    'public/icons/favicon.svg',
    'src/main.js',
    'src/app.js',
    'src/core/application.js',
    'src/core/build-engine.js',
    'src/core/configuration.js',
    'src/core/error-handler.js',
    'src/core/event-manager.js',
    'src/core/plugin-manager.js',
    'src/core/project-manager.js',
    'src/platforms/android/apk-core.js',
    'src/platforms/android/dex-payload.js',
    'src/platforms/android/adapter.js',
    'src/platforms/windows/adapter.js',
    'src/platforms/macos/adapter.js',
    'src/platforms/linux/adapter.js',
    'src/platforms/ios/adapter.js',
    'src/platforms/web/web-exporter.js',
    'src/platforms/web/adapter.js',
    'src/services/validation-service/project-analyzer.js',
    'src/components/universal-panel/universal-panel.js',
    'src/styles/01-base.css',
    'src/styles/02-layout-patches.css',
    'src/styles/03-enhancements.css',
    'src/styles/04-ui-theme.css',
    'src/styles/05-universal-builder.css',
    'src/styles/06-platform-ui.css',
    'src/styles/07-native-app-shell.css',
    'src/platforms/macos/host-payload.js',
    'src/platforms/macos/native-bundle.js',
    'src/platforms/ios/xcode-project.js',
    'src/platforms/shared/save-kit.js',
    'public/packaging/dmg-background.png',
    'src/core/platform-ui.js',
    'src/core/app-shell.js',
    'build/android/capacitor.config.json',
    'build/windows/electron-builder.json',
    'build/macos/electron-builder.json',
    'build/macos/entitlements.mac.plist',
    'build/linux/electron-builder.json',
    'build/ios/capacitor.config.json',
  ];

  for (const rel of requiredFiles) {
    if (!fs.existsSync(path.join(ROOT, rel))) {
      errors.push(`Missing required file: ${rel}`);
    }
  }

  // Verify every local src/href in index.html exists on disk
  const htmlPath = path.join(ROOT, 'index.html');
  if (fs.existsSync(htmlPath)) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    const refs = [...html.matchAll(/\b(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
    for (const ref of refs) {
      const target = path.join(ROOT, ref.replace(/^\.\//, ''));
      if (!fs.existsSync(target)) {
        errors.push(`Broken index.html reference: ${ref}`);
      }
    }
  }

  // The service worker must list every start-up file, or the first offline start shows a broken page
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of startupFiles()) if (!sw.includes(`'./${f}'`)) errors.push(`sw.js does not keep ${f} for offline use`);

  // One version everywhere
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  for (const [f, text] of [['src/core/application.js', `version: '${version}'`], ['src/core/bootstrap/early-body.js', `H2A_VERSION='${version}'`], ['sw.js', `uab-shell-v${version}`]]) {
    if (!fs.readFileSync(path.join(ROOT, f), 'utf8').includes(text)) errors.push(`${f} does not say version ${version}`);
  }

  // The embedded Mac program must match its source
  const host = fs.readFileSync(path.join(ROOT, 'src/platforms/macos/host-payload.js'), 'utf8');
  const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'native/macos/Host.swift'), 'utf8').replace(/\r\n/g, '\n')).digest('hex');
  if (!host.includes(hash)) errors.push('native/macos/Host.swift changed: run "npm run build:mac-host" on a Mac');

  // Validate all JSON config files
  const jsonFiles = [
    'package.json',
    'tsconfig.json',
    'src/types/extraction-manifest.json',
    'build/android/capacitor.config.json',
    'build/windows/electron-builder.json',
    'build/macos/electron-builder.json',
    'build/linux/electron-builder.json',
    'build/ios/capacitor.config.json',
  ];
  for (const jf of jsonFiles) {
    const full = path.join(ROOT, jf);
    if (!fs.existsSync(full)) continue;
    try {
      JSON.parse(fs.readFileSync(full, 'utf8'));
    } catch (err) {
      errors.push(`Invalid JSON in ${jf}: ${err.message}`);
    }
  }

  // Check for accidental stray HTML <style> or </style> inside CSS modules
  for (const css of ['01-base.css', '02-layout-patches.css', '03-enhancements.css', '04-ui-theme.css', '05-universal-builder.css', '06-platform-ui.css', '07-native-app-shell.css']) {
    const full = path.join(ROOT, 'src/styles', css);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, 'utf8');
    if (/<\/?style\b/i.test(text)) {
      warnings.push(`Stray <style> tag found inside src/styles/${css}`);
    }
  }

  // Verify no duplicate DOM IDs in index.html
  if (fs.existsSync(htmlPath)) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    const seen = new Map();
    for (const m of html.matchAll(/\bid="([^"]+)"/g)) {
      const id = m[1];
      seen.set(id, (seen.get(id) || 0) + 1);
    }
    for (const [id, count] of seen) {
      if (count > 1) errors.push(`Duplicate DOM id in index.html: "${id}" (${count}x)`);
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = validateProject();
  console.log('=== Universal App Builder — Validation ===');
  if (res.warnings.length) {
    console.log('Warnings:');
    res.warnings.forEach((w) => console.log(`  WARN: ${w}`));
  }
  if (!res.valid) {
    console.error('Errors:');
    res.errors.forEach((e) => console.error(`  FAIL: ${e}`));
    process.exit(1);
  }
  console.log('PASS: All required modules, references, JSON configs, and unique DOM IDs verified.');
}
