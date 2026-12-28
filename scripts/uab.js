#!/usr/bin/env node
/**
 * Universal App Builder on the command line.
 *   node scripts/uab.js build ./my-site --name "My App" --id com.me.app --targets macos,windows,android
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { analyzeProject } from '../src/services/validation-service/project-analyzer.js';
import { slugify } from '../src/utils/path-safety.js';
import { ROOT } from './lib/engines.js';
import { FORMATS, TARGETS, packageApp } from './lib/package-app.js';
import { projectIcon, projectName } from './lib/project-details.js';
import { packagesFolder, readProject } from './lib/project-source.js';
import { defaultKeyFile, signingKey } from './lib/signing-key.js';

const HELP = `Turn a folder of web files into apps.

  node scripts/uab.js build <folder or page.html> [options]

  --name <text>         App name (default: from package.json, the page title or the folder)
  --id <com.you.app>    Package ID (default: com.example.<name>)
  --version <1.0.0>     Version (default: package.json, else 1.0.0)
  --code <number>       Android version code; raise it for every update (default: 1)
  --targets <list>      ${TARGETS.join(', ')} or all (default: all)
                        One format only: ${Object.entries(FORMATS).filter(([, f]) => f.length > 1).map(([p, f]) => `${p}:${f[0]}`).join(', ')}
  --icon <file.png>     Square PNG, 1024 px is best (default: found in the folder)
  --entry <page.html>   Start page (default: index.html)
  --size <1100x750>     Desktop window size
  --background <#hex>   Colour shown while the app loads
  --out <folder>        Where the files go (default: ./dist, or ./apps when dist holds other files)
  --keep <list>         Pack folders or files that no page seems to use, or all
  --key <file.json>     Android signing key (default: one per app in ~/.universal-app-builder/keys)
  --test                On a Mac: open the finished .dmg, check its signature and start the app once

Options can also live in uab.json inside the folder, for example {"name":"My App","id":"com.me.app"}.`;

const FLAGS = ['name', 'id', 'version', 'code', 'targets', 'icon', 'entry', 'size', 'background', 'out', 'key', 'keep', 'category', 'copyright'];

export function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z]+)(?:=(.*))?$/s.exec(argv[i]);
    if (!m) { if (argv[i].startsWith('-')) throw new Error(`Unknown option ${argv[i]}`); o._.push(argv[i]); continue; }
    if (['test', 'help'].includes(m[1])) { o[m[1]] = true; continue; }
    if (!FLAGS.includes(m[1])) throw new Error(`Unknown option --${m[1]}`);
    o[m[1]] = m[2] ?? argv[++i];
    if (o[m[1]] === undefined) throw new Error(`--${m[1]} needs a value`);
  }
  return o;
}

const run = promisify(execFile);

/** Opens the .dmg the way a person would, checks the disk and the signature, and starts the app without a window. */
export async function testDmg(file) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uab-test-')); const mnt = path.join(tmp, 'disk'); fs.mkdirSync(mnt);
  await run('hdiutil', ['verify', '-quiet', file]).catch(() => { fs.rmSync(tmp, { recursive: true, force: true }); throw new Error('The disk image is damaged: its checksum is wrong.'); });
  await run('hdiutil', ['attach', '-quiet', '-nobrowse', '-readonly', '-mountpoint', mnt, file]);
  try {
    const app = fs.readdirSync(mnt).find((n) => n.endsWith('.app')); const copy = path.join(tmp, app);
    await run('cp', ['-R', path.join(mnt, app), copy]);
    await run('codesign', ['--verify', '--deep', '--strict', copy]);
    // macOS refuses to start a downloaded app that Apple has not checked until a person allows it. That choice is theirs, so it is not worked around here.
    if (await run('xattr', ['-p', 'com.apple.quarantine', file]).then(() => true, () => false)) return { started: false, title: app.replace(/\.app$/, '') };
    const { stdout } = await run(path.join(copy, 'Contents/MacOS/launcher'), ['--selftest', tmp], { timeout: 60000 }).catch((e) => { throw new Error(`The app did not start cleanly: ${e.stdout?.trim() || (e.signal ? `it was stopped by ${e.signal}` : `it ended with code ${e.code}`)}`); });
    return { started: true, ...JSON.parse(stdout) };
  } finally {
    await run('hdiutil', ['detach', '-quiet', '-force', mnt]).catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export async function build(argv, print = console.log) {
  const args = parseArgs(argv);
  if (!args._[0]) throw new Error('Say which folder or .html file to build.');
  const real = (p) => (fs.existsSync(p) ? fs.realpathSync(p) : p);
  const outDir = args.out ? path.resolve(args.out) : packagesFolder(real(process.cwd()));
  const project = readProject(args._[0], real(outDir), { keep: args.keep }); const { dir, root, single, files } = project;
  if (!single && real(outDir) === root) throw new Error('--out is the folder with your web pages. Choose another one, so the packages do not end up inside the app.');
  if (project.needsBuild) throw new Error(project.needsBuild);
  if (project.choose) throw new Error(`There is no .html page in the folder itself, but these subfolders have one: ${project.choose.slice(0, 8).join(', ')}. Pass the one you want.`);
  const json = (n) => { const f = path.join(dir, n); if (single || !fs.existsSync(f)) return {}; try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Error(`${n} is not valid JSON: ${e.message}`); } };
  const o = { ...json('uab.json'), ...args }; const pkg = json('package.json');
  const entry = o.entry || (files.some((f) => f.path === 'index.html') ? 'index.html' : files.find((f) => /^[^/]+\.html?$/i.test(f.path))?.path);
  const page = files.find((f) => f.path === entry);
  if (!page) throw new Error(entry ? `The start page ${entry} is not in the folder.` : 'There is no .html page in the folder. If this project has a build step, run it first.');
  const name = String(o.name || projectName(single ? { single, root: args._[0].replace(/\.html?$/i, '') } : project, new TextDecoder().decode(page.data))); const slug = slugify(name);
  const id = o.id || `com.example.${slug.replace(/[^a-z0-9]/gi, '').toLowerCase().replace(/^\d+/, '') || 'app'}`;
  if (!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(id)) throw new Error(`"${id}" is not a valid package ID. Use letters, digits and dots, like com.yourname.app.`);
  const version = String(o.version || pkg.version || '1.0.0'); if (!/^\d+(\.\d+){0,3}([-+.][\w.-]+)?$/.test(version)) throw new Error(`"${version}" is not a valid version. Use numbers, like 1.2.0.`);
  const code = Number(o.code || 1); if (!Number.isInteger(code) || code < 1) throw new Error('--code must be a whole number, 1 or higher.');
  const size = /^(\d{3,4})x(\d{3,4})$/.exec(o.size || '1100x750'); if (!size) throw new Error('--size looks like 1100x750.');
  if (o.background && !/^#[0-9a-f]{6}$/i.test(o.background)) throw new Error('--background looks like #1c5fd0.');
  const targets = String(o.targets || 'all').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).flatMap((t) => (t === 'all' ? TARGETS : [t]));
  const known = Object.entries(FORMATS).flatMap(([p, f]) => [p, ...f.map((x) => `${p}:${x}`)]); const wrong = targets.find((t) => !known.includes(t));
  if (wrong) throw new Error(`Unknown target "${wrong}". Use all, or any of: ${known.join(', ')}.`);
  const iconFile = o.icon ? path.resolve(args.icon ? '.' : dir, o.icon) : projectIcon(project);
  if (project.note) print(`Note: ${project.note}`);
  const shell = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).find((n) => /^(electron|@tauri-apps\/api)$/.test(n));
  if (shell) print(`Note: this project also uses ${shell === 'electron' ? 'Electron' : 'Tauri'}. Only its web pages are packed, so parts that need ${shell === 'electron' ? 'Electron' : 'Tauri'} (its own windows, menus or file access) do not work here.`);
  if (/^com\.example\./.test(id)) print(`Note: ${id} is only for testing. Pass --id with your own ID before you publish; it cannot change later.`);
  if (!iconFile) print('Note: no square PNG icon of 256 px or more was found, so the default icon is used. Pass --icon with your own.');
  else if (!o.icon && path.dirname(iconFile) !== dir) print(`Note: the icon is ${path.relative(dir, iconFile)}. Pass --icon to use another one.`);

  const missing = analyzeProject(files, { entry }).missingResources;
  for (const m of missing.slice(0, 8)) print(m.found ? `Warning: ${m.source} asks for "${m.reference}", but the file is called "${m.found}". That works on a Mac, not on Android, Linux or a website.` : `Warning: ${m.source} uses "${m.reference}", which is not in the folder.${/node_modules\//.test(m.reference) ? ' node_modules is never packed: copy the file into your site.' : ''}`);
  if (missing.length > 8) print(`Warning: ${missing.length - 8} more files are missing.`);

  let key = null;
  if (targets.some((t) => t.startsWith('android'))) {
    const file = path.resolve(o.key || defaultKeyFile(id)); const r = await signingKey(file, name); key = r.key;
    if (r.created) print(`Made a new Android signing key: ${file}\n  Back it up and keep it private. Updates need the same key.`);
  }
  fs.mkdirSync(outDir, { recursive: true }); fs.appendFileSync(path.join(outDir, 'SHA256SUMS.txt'), ''); // marks the folder as packages, even if the build stops half-way
  const results = await packageApp({ name, id, version, code, entry, slug, files, icon: new Uint8Array(fs.readFileSync(iconFile || path.join(ROOT, 'public/icons/generated/icon-1024.png'))),
    width: Number(size[1]), height: Number(size[2]), background: o.background, category: o.category, copyright: o.copyright,
    onProgress: (r) => { fs.writeFileSync(path.join(outDir, r.name), r.data); print(`  ${r.name.padEnd(44)} ${r.sizeLabel.padStart(9)}  ${r.note}`); } }, targets, { key });
  fs.writeFileSync(path.join(outDir, 'SHA256SUMS.txt'), results.map((r) => `${r.sha256}  ${r.name}\n`).join(''));
  if (args.test) {
    const dmg = results.find((r) => r.format === 'DMG');
    if (process.platform !== 'darwin' || !dmg) print('Nothing to start: --test needs a Mac and the macos:dmg target.');
    else { const t = await testDmg(path.join(outDir, dmg.name)); print(`Tested ${dmg.name}: the disk opens, the signature is valid and ${t.started ? `the app shows "${t.title}"` : 'the app was not started, because macOS marks it as downloaded'}.`); }
  }
  results.folder = outDir;
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'build' && !rest.includes('--help')) build(rest).then((r) => console.log(`${r.length} ${r.length === 1 ? 'file is' : 'files are'} ready in ${((rel) => (rel.startsWith('..') ? r.folder : rel || 'this folder'))(path.relative(process.cwd(), r.folder))}`)).catch((e) => { console.error(`Error: ${e.message}`); process.exitCode = 1; });
  else { console.log(HELP); if (cmd && !['help', '--help', 'build'].includes(cmd)) process.exitCode = 1; }
}
