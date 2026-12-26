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

/**
 * Reads the web files as { dir, root, single, files, note, needsBuild, choose }. dir is what was asked for and holds uab.json;
 * root is where the pages are. Hidden files (.env, .git …), keys, node_modules, finished packages and links that leave the
 * folder are never packed.
 */
export function readProject(input, skipDir = null) {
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
  return { ...found, dir, root, single: false, files };
}

/** Where packages go when nobody says: dist, or apps when dist already holds something of the project's own. */
export function packagesFolder(base) {
  const dist = path.join(base, 'dist');
  return !fs.existsSync(dist) || isPackages(dist) || !fs.readdirSync(dist).some((n) => !n.startsWith('.')) ? dist : path.join(base, 'apps');
}
