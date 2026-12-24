#!/usr/bin/env node
/**
 * Architecture & integrity validator for Universal App Builder.
 * Checks required modules, linked assets in index.html, JSON configs, and DOM ID parity.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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
