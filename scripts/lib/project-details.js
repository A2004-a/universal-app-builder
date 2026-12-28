/** Works out the name and the icon of a project when nobody says. Shared by the command line and the MCP server. */
import fs from 'node:fs';
import path from 'node:path';
import { decodePng } from './png.js';

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\ufeff/, '')) || {}; } catch { return {}; } };
const plain = (s) => String(s).replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, c) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }[c])).replace(/\s+/g, ' ').trim();
const GENERIC = /^(home( ?page)?|index|main|start|welcome|untitled( document)?|document|page|app|web ?app|my app|(vite|react|vue|svelte|next|angular)( ?\+ ?\w+)*( app)?|create next app|new tab)$/i;

/** "PlotStudio — Scientific Graphing Workbench" is PlotStudio; "Home | My Shop" is My Shop; "Vite App" says nothing. */
export function nameFromTitle(title) {
  const parts = plain(title || '').split(/\s+[-–—|·•]\s+|:\s+/).map((s) => s.replace(/\s+v?\d+(\.\d+)+$/i, '').trim()).filter(Boolean);
  const name = parts.find((s) => !GENERIC.test(s)); return name && name.length <= 50 ? name : null;
}

/** The name the project gives itself for installers, then its page title, then its folder. */
export function projectName({ dir, single, root }, html) {
  const pkg = single ? {} : readJson(path.join(dir, 'package.json')); const own = pkg.productName || pkg.build?.productName;
  if (typeof own === 'string' && own.trim() && !own.includes('$')) return own.trim();
  return nameFromTitle(/<title[^>]*>([^<]*)<\/title>/i.exec(html || '')?.[1]) || path.basename(single ? root : dir);
}

const SKIP = /^(node_modules|\..*|res|dist|releases?|coverage|tests?|screenshots?)$/i;
/** The best square PNG of at least 256 px that looks like the app's icon, or null. */
export function projectIcon({ dir, root, single }) {
  if (single) return null;
  for (const n of ['icon.png', 'icons/icon-512.png', 'icon-512.png']) for (const d of [dir, root]) if (fs.existsSync(path.join(d, n))) return path.join(d, n);
  const pkg = readJson(path.join(dir, 'package.json')); const named = new Set();
  const add = (base, p) => { if (typeof p === 'string' && /\.png$/i.test(p.split(/[?#]/)[0]) && !/^\w+:|^\/\//.test(p)) named.add(path.resolve(base, p.split(/[?#]/)[0].replace(/^\/+/, ''))); };
  for (const p of [pkg.build?.mac?.icon, pkg.build?.icon, pkg.build?.win?.icon, pkg.build?.linux?.icon]) add(dir, p);
  for (const n of ['manifest.webmanifest', 'site.webmanifest', 'manifest.json']) { const icons = readJson(path.join(root, n)).icons; for (const i of Array.isArray(icons) ? icons : []) if (!/^(maskable|monochrome)$/.test(i?.purpose || '')) add(root, i?.src); }
  const page = path.join(root, 'index.html'); const html = fs.existsSync(page) ? fs.readFileSync(page, 'utf8') : '';
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) if (/\brel\s*=\s*["']?[^"'>]*icon/i.test(tag)) add(root, /\bhref\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1]);
  const found = [];
  const walk = (at, depth) => {
    let list = []; try { list = fs.readdirSync(at, { withFileTypes: true }); } catch { return; }
    for (const d of list) {
      const p = path.join(at, d.name);
      if (d.isDirectory()) { if (depth < 4 && !SKIP.test(d.name)) walk(p, depth + 1); } else if (d.isFile() && /(^|[-_ ])(app)?[-_ ]?icon([-_ @]?\d+(x\d+)?)?(@2x)?\.png$/i.test(d.name)) found.push(p);
    }
  };
  walk(dir, 0);
  const home = fs.realpathSync(dir) + path.sep; let best = null;
  for (const f of new Set([...named, ...found])) {
    let real; try { real = fs.realpathSync(f); } catch { continue; } if (!real.startsWith(home)) continue; // never read outside the project
    const head = Buffer.alloc(24); const fd = fs.openSync(real, 'r'); try { fs.readSync(fd, head, 0, 24, 0); } finally { fs.closeSync(fd); }
    if (head.readUInt32BE(0) !== 0x89504e47) continue; const w = head.readUInt32BE(16);
    if (w !== head.readUInt32BE(20) || w < 256 || w > 4096) continue;
    const score = (named.has(f) ? 1e6 : 0) + Math.min(w, 1024) - f.split(path.sep).length;
    if (!best || score > best.score) best = { f, real, score };
  }
  if (!best) return null; try { decodePng(new Uint8Array(fs.readFileSync(best.real))); return best.f; } catch { return null; }
}
