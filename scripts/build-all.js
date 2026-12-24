#!/usr/bin/env node
/**
 * Unified CLI build orchestrator for Universal App Builder.
 * Produces real Web/PWA export artifacts & platform packaging configs into dist/.
 * Never claims success for unavailable native toolchains.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createUniversalApp } from '../src/app.js';
import { createBuildReport, buildChecksumList } from '../src/services/export-service/export-service.js';
import { analyzeProject } from '../src/services/validation-service/project-analyzer.js';
import { detectEnvironment } from './environment-check.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'dist');

function parseArgs(argv) {
  const targetsArg = argv.find((a) => a.startsWith('--targets='));
  const targets = targetsArg ? targetsArg.split('=')[1].split(',').map((s) => s.trim()).filter(Boolean) : ['web'];
  const outArg = argv.find((a) => a.startsWith('--out='));
  const outDir = outArg ? path.resolve(outArg.split('=')[1]) : OUT_DIR;
  const configOnly = argv.includes('--config-only');
  return { targets, outDir, configOnly };
}

async function main() {
  const { targets, outDir, configOnly } = parseArgs(process.argv.slice(2));
  fs.mkdirSync(outDir, { recursive: true });

  const env = detectEnvironment();
  const app = createUniversalApp({ storage: null });

  // Load current modular web app files (index.html + public icon) for a self-contained CLI demo/export
  const indexBytes = fs.readFileSync(path.join(ROOT, 'index.html'));
  const project = app.projects.createProject(
    { name: 'Universal App Builder', appId: 'com.universal.appbuilder', versionName: '0.0.1', versionCode: 1, entry: 'index.html' },
    [{ path: 'index.html', data: indexBytes }]
  );

  const analysis = analyzeProject(project.files, project);
  fs.writeFileSync(path.join(outDir, 'analysis-report.json'), JSON.stringify(analysis, null, 2));

  console.log(`=== Universal App Builder CLI Build ===`);
  console.log(`Targets: ${targets.join(', ')}`);
  console.log(`Output : ${outDir}\n`);

  for (const target of targets) {
    const mode = target === 'web' ? 'default' : configOnly ? 'config' : target === 'ios' || target === 'android' || target === 'windows' || target === 'macos' || target === 'linux' ? 'config' : 'default';
    app.buildEngine.enqueue({ platformId: target, project, config: app.config.getAll(), profile: 'release', mode });
  }

  const results = await app.buildEngine.runQueue({ parallel: false });
  const allArtifacts = [];

  for (const r of results) {
    console.log(`[${r.platformId.toUpperCase()}] status=${r.status} duration=${r.durationMs}ms`);
    for (const art of r.artifacts) {
      const dest = path.join(outDir, art.name);
      fs.writeFileSync(dest, art.data);
      allArtifacts.push(art);
      console.log(`   -> ${art.name} (${art.sizeLabel}, sha256:${(art.sha256 || '').slice(0, 16)}...)`);
    }
    if (r.error) console.log(`   ! ${r.error}`);
  }

  const report = createBuildReport({ project, results, toolVersion: app.version });
  report.environment = env;
  fs.writeFileSync(path.join(outDir, 'build-report.json'), JSON.stringify(report, null, 2));
  if (allArtifacts.length) {
    fs.writeFileSync(path.join(outDir, 'SHA256SUMS.txt'), buildChecksumList(allArtifacts));
  }
  console.log(`\nWrote build-report.json and SHA256SUMS.txt to ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
