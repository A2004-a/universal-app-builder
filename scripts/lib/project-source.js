/** Finds the finished web pages of a project and reads them. Shared by the command line and the MCP server. */
import fs from 'node:fs';
import path from 'node:path';

const OUTPUTS = ['dist', 'build', 'out', 'www', '.output/public']; // where Vite, Create React App, Next export, Ionic and Nuxt put finished pages
const NEVER = new Set(['node_modules', '__MACOSX']);
const SUMS = 'SHA256SUMS.txt'; // every build writes this next to its packages

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const folders = (dir) => fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.') && !NEVER.has(d.name)).map((d) => d.name).sort();
const hasPage = (dir) => fs.existsSync(path.join(dir, 'index.html'));
const isPackages = (dir) => fs.existsSync(path.join(dir, SUMS)) && !hasPage(dir);
// Electron, Tauri and others leave installers in these folders. A downloads/ folder of a site is not touched.
const isInstallers = (rel, dir) => /^(dist|releases?|build|out|apps)$/i.test(rel) && !hasPage(dir) && fs.readdirSync(dir).some((n) => /\.(dmg|exe|msi|msix|apk|aab|deb|rpm|appimage|pkg|blockmap)$/i.test(n));
const inside = (root, p) => { const real = fs.realpathSync(p); return real === root || real.startsWith(root + path.sep); };
const newest = (dir) => { let t = 0; for (const d of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, d.name); if (d.isDirectory()) t = Math.max(t, newest(p)); else if (d.isFile()) t = Math.max(t, fs.statSync(p).mtimeMs); } return t; };

/**
 * Returns { root, note, needsBuild }. root holds the pages to pack: the folder itself, the output of the project's own
 * build, or the only subfolder with an index.html. needsBuild says what to do when only source code is there.
 */
export function findPages(dir) {
  let pkg = {}; try { pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')) || {}; } catch { /* none, or reported when its version is needed */ }
  const builds = Boolean(pkg.scripts?.build); const page = hasPage(dir) ? fs.readFileSync(path.join(dir, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '') : null;
  const scripts = page === null ? [] : [...page.matchAll(/<script\b[^>]*\ssrc\s*=\s*["']?([^"'\s>]+)/gi)].map((m) => m[1].split(/[?#]/)[0]);
  // Browsers cannot run these files; a bundler has to turn them into JavaScript first.
  const source = scripts.some((s) => /\.(jsx|tsx?|vue|svelte)$/i.test(s) || (builds && /(^|\/)src\/(main|index)\.m?js$/i.test(s)));
  if (source || (page === null && builds)) {
    const angular = isDir(path.join(dir, 'dist')) ? folders(path.join(dir, 'dist')).flatMap((n) => [`dist/${n}/browser`, `dist/${n}`]) : [];
    const made = [...OUTPUTS, ...angular].find((n) => hasPage(path.join(dir, n)) && inside(dir, path.join(dir, n)));
    if (made) {
      const root = path.join(dir, made); const old = isDir(path.join(dir, 'src')) && newest(path.join(dir, 'src')) > newest(root);
      return { root, note: `This project has its own build step, so the finished pages in ${made}/ are used.${old ? ' The source is newer than that folder: run npm run build again if you want the latest changes.' : ''}` };
    }
    return { root: dir, needsBuild: `This is source code that a browser cannot run yet. ${builds ? 'Run "npm run build" in the project first' : 'Run its own build step first'}; the finished pages (usually in dist or build) are then found by themselves.` };
  }
  if (page === null && !fs.readdirSync(dir).some((n) => /\.html?$/i.test(n))) {
    const subs = folders(dir).filter((n) => hasPage(path.join(dir, n)));
    if (subs.length === 1) return { root: path.join(dir, subs[0]), note: `The pages are in ${subs[0]}/, so that folder is used.` };
    if (subs.length) return { root: dir, choose: subs };
  }
  return { root: dir };
}

// Folders and files that belong to the making of an app, not to its pages.
const SUPPORT_DIR = /^(android|ios|macos|windows|linux|platforms?|desktop|electron|src-tauri|tests?|__tests__|specs?|e2e|cypress|docs?|coverage|screenshots|mcp-server)$/i;
const SUPPORT_FILE = /^(package(-lock)?\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|(readme|changelog|contributing|security|code_of_conduct)(\.\w+)?|[jt]sconfig(\.\w+)*\.json|(vite|webpack|rollup|jest|vitest|playwright|eslint|tailwind|postcss|babel)\.config\.\w+|dockerfile|makefile|.*\.(sh|ps1|cmd|bat|md))$/i;

/**
 * Leaves out support folders and files, but only when no page, script, style or data file mentions them.
 * keep: names to pack anyway, or ["all"].
 */
export function withoutSupport(files, keep = []) {
  const wanted = new Set(keep.map((k) => String(k).trim().replace(/^\.?\/|\/$/g, '').toLowerCase())); if (wanted.has('all')) return { files, left: [] };
  const top = (p) => p.split('/')[0]; const support = (p) => !wanted.has(top(p).toLowerCase()) && (p.includes('/') ? SUPPORT_DIR : SUPPORT_FILE).test(top(p));
  const maybe = new Set(files.filter((f) => support(f.path)).map((f) => top(f.path))); if (!maybe.size) return { files, left: [] };
  const read = (f) => (/\.(html?|m?js|css|json|webmanifest|svg|xml|txt)$/i.test(f.path) ? new TextDecoder().decode(f.data) : '');
  const words = (t) => t.match(/[\p{L}\p{N}_@%~-][\p{L}\p{N}_@%~.-]*\.[a-z0-9]{1,11}/giu) || []; // anything that looks like a file name
  const byName = new Map(); for (const f of files) { const n = words(f.path.split('/').pop().toLowerCase()).pop(); if (n) byName.set(n, [...(byName.get(n) || []), f]); }
  const used = (text, n) => { const x = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); const from = '["\'`(=,]\\s*(?:\\.?/|(?:\\.\\./)+)?'; return new RegExp(files.some((f) => f.path === n) ? `${from}${x}(?![\\w-])` : `${from}${x}(?:/|["'\`])|/${x}/?["'\`]\\s*\\+`).test(text); };
  // Follow the pages: only a file they reach can ask for a support folder, not a build script that happens to lie next to them.
  const seen = new Set(); let look = files.filter((f) => /\.html?$/i.test(f.path) && !maybe.has(top(f.path)));
  while (look.length && maybe.size) {
    const next = new Set();
    for (const f of look) {
      if (seen.has(f)) continue; seen.add(f); if (!f.path.includes('/') && SUPPORT_FILE.test(f.path)) continue; // package.json names every folder
      const text = read(f); if (!text) continue;
      for (const n of [...maybe]) if (used(text, n)) maybe.delete(n);
      for (const w of new Set(words(text.toLowerCase()))) for (const g of byName.get(w) || []) if (!seen.has(g)) next.add(g);
    }
    look = [...next].filter((f) => !maybe.has(top(f.path)));
  }
  return { files: files.filter((f) => !maybe.has(top(f.path))), left: [...maybe].map((n) => (files.some((f) => f.path === n) ? n : `${n}/`)) };
}

/**
 * Reads the web files as { dir, root, single, files, note, needsBuild, choose }. dir is what was asked for and holds uab.json;
 * root is where the pages are. Hidden files (.env, .git …), keys, node_modules, finished packages and links that leave the
 * folder are never packed; tests, documents and native projects only when a page uses them.
 */
export function readProject(input, skipDir = null, { keep } = {}) {
  const full = path.resolve(input);
  if (!fs.existsSync(full)) throw new Error(`${input} does not exist.`);
  if (fs.statSync(full).isFile()) return { dir: path.dirname(full), root: path.dirname(full), single: true, files: [{ path: 'index.html', data: new Uint8Array(fs.readFileSync(full)) }] };
  const files = []; const dir = fs.realpathSync(full); const found = findPages(dir); const root = fs.realpathSync(found.root);
  const walk = (at, rel) => {
    for (const d of fs.readdirSync(at, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if ((d.name.startsWith('.') && d.name !== '.well-known') || NEVER.has(d.name) || /\.(jks|keystore|p12|pfx|pem|mobileprovision)$/i.test(d.name)) continue;
      const p = path.join(at, d.name); const link = d.isSymbolicLink(); if (link && !fs.existsSync(p)) continue; // a link to nothing
      const real = fs.realpathSync(p); if (real === skipDir || (link && !real.startsWith(root + path.sep))) continue;
      const r = rel ? `${rel}/${d.name}` : d.name;
      if (fs.statSync(p).isDirectory()) { if (!link && !isPackages(p) && !isInstallers(r, p)) walk(p, r); } else if (r !== 'uab.json') files.push({ path: r, data: new Uint8Array(fs.readFileSync(p)) });
    }
  };
  walk(root, '');
  if (root !== dir) return { ...found, dir, root, single: false, files };
  let saved = keep; if (!saved) { try { saved = JSON.parse(fs.readFileSync(path.join(dir, 'uab.json'), 'utf8')).keep; } catch { /* no settings, or reported when they are needed */ } }
  const { files: web, left } = withoutSupport(files, Array.isArray(saved) ? saved : String(saved || '').split(','));
  const note = left.length ? `Left out, because no page uses them: ${left.slice(0, 8).join(', ')}${left.length > 8 ? ` and ${left.length - 8} more` : ''}. To pack them, use --keep with their names, or --keep all.` : found.note;
  return { ...found, ...(note ? { note } : {}), dir, root, single: false, files: web };
}

/** Where packages go when nobody says: dist, or apps when dist already holds something of the project's own. */
export function packagesFolder(base) {
  const dist = path.join(base, 'dist');
  return !fs.existsSync(dist) || isPackages(dist) || !fs.readdirSync(dist).some((n) => !n.startsWith('.')) ? dist : path.join(base, 'apps');
}
