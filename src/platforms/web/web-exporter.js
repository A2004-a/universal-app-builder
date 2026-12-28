/**
 * Real Web & PWA Exporter.
 * Generates static HTML bundle, manifest.webmanifest, offline-first sw.js Service Worker,
 * responsive viewport check, and a validated .zip distribution archive.
 */

import { toBytes, toText } from '../../utils/bytes.js';
import { createZip, listZipEntries } from '../../utils/zip-utils.js';
import { slugify } from '../../utils/path-safety.js';

export function mapManifestOrientation(value) {
  const v = String(value ?? '-1').toLowerCase().trim();
  if (v === '0' || v === '6' || v === 'l' || v === 'landscape') return 'landscape';
  if (v === '1' || v === '7' || v === 'p' || v === 'portrait') return 'portrait';
  return 'any';
}

function sanitizeColor(value, fallback = '#1c5fd0') {
  const v = String(value || '').trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(v)) return v;
  return fallback;
}

export function resolveEntryPath(projectFiles = [], preferred = 'index.html') {
  if (!projectFiles.length) return preferred || 'index.html';
  const norm = (p) => String(p || '').replace(/^\/+/, '').toLowerCase();
  const exact = projectFiles.find((f) => norm(f.path) === norm(preferred));
  if (exact) return exact.path.replace(/^\/+/, '');
  const rootIdx = projectFiles.find((f) => /^index\.html?$/i.test(norm(f.path)));
  if (rootIdx) return rootIdx.path.replace(/^\/+/, '');
  const anyHtml = projectFiles.find((f) => /\.html?$/i.test(norm(f.path)));
  if (anyHtml) return anyHtml.path.replace(/^\/+/, '');
  return projectFiles[0].path.replace(/^\/+/, '');
}

export function buildWebManifest(project, config = {}) {
  const entryPath = resolveEntryPath(project.files || [], project.entry || 'index.html');
  return {
    name: project.name || config.appName || 'Web App',
    short_name: (project.name || config.appName || 'App').slice(0, 12),
    description: config.description || `${project.name || 'App'} exported as a Progressive Web App.`,
    start_url: `./${entryPath}`,
    scope: './',
    display: config.fullscreen ? 'fullscreen' : 'standalone',
    orientation: mapManifestOrientation(config.orientation),
    background_color: sanitizeColor(config.backgroundColor, '#0f1412'),
    theme_color: sanitizeColor(config.themeColor, '#1c5fd0'),
    icons: config.icons || [],
  };
}

/** A short fingerprint of all files, so a changed file always means a new offline copy, even with the same version number. */
export function contentStamp(entries) {
  let a = 0x811c9dc5; let b = 0x1000193;
  for (const { path, data } of entries) {
    for (const part of [toBytes(path), data]) for (let i = 0; i < part.length; i++) { a = Math.imul(a ^ part[i], 0x01000193); b = Math.imul(b + part[i], 0x85ebca6b) ^ (b >>> 13); }
  }
  return ((a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0'));
}

/**
 * Turns "/style.css" into "style.css" (or "../style.css") in pages and style sheets, so the site also works in a subfolder,
 * such as GitHub Pages. Left alone when the app changes the address itself (pushState): its deep links need the root.
 * needsRoot: some addresses still start with "/", so the site belongs at the root of a web address.
 */
export function relativePaths(files) {
  const has = new Set(files.map((f) => f.path)); const ext = (p) => p.split('.').pop().toLowerCase();
  const known = (rest) => { let p = rest.split(/[?#]/)[0]; try { p = decodeURIComponent(p); } catch { /* a plain % */ } return has.has(p) || has.has(`${p.replace(/\/$/, '')}/index.html`); };
  const code = files.filter((f) => ['js', 'mjs', 'html', 'htm', 'css'].includes(ext(f.path)));
  const hits = (t, re) => [...t.matchAll(re)].some((m) => known(m[1]));
  // In code only a path that is really loaded counts, not every text that looks like one. The "return '/'+" form is how Vite adds its base.
  const inCode = (t) => (/modulepreload/.test(t) && /(?:return|=>)\s*["'`]\/["'`]\s*\+\s*\w+\s*[;},]/.test(t)) || hits(t, /(?:\bfetch\s*\(|\bimport\s*\(?|\bfrom|\bWorker\s*\(|\bregister\s*\(|\bURL\s*\(|\.(?:src|href)\s*=|\b(?:src|href)\s*:)\s*["'`]\/(?!\/)([^"'`\s]+)["'`]/g);
  const rooted = (f) => {
    const t = toText(f.data); const kind = ext(f.path);
    if (kind === 'css') return hits(t, /(?:url\(\s*["']?|@import\s+["'])\/(?!\/)([^"')\s]+)/gi);
    if (kind !== 'html' && kind !== 'htm') return inCode(t);
    const js = []; const rest = t.replace(/<!--[\s\S]*?-->/g, '').replace(/(<script\b[^>]*>)([\s\S]*?)<\/script\s*>/gi, (_, open, body) => { js.push(body); return open; });
    return /<base\s[^>]*href\s*=\s*["']?\/["'\s>]/i.test(rest) || hits(rest, /(?:\s(?:src|href|poster|data|srcset|imagesrcset)\s*=\s*["']?|url\(\s*["']?|,\s*)\/(?!\/)([^"')\s>]+)/gi) || js.some(inCode);
  };
  if (!code.some(rooted)) return { files, needsRoot: false };
  if (code.some((f) => ext(f.path) !== 'css' && /\bpushState\b/.test(toText(f.data)))) return { files, needsRoot: true };
  const next = files.map((f) => {
    const kind = ext(f.path); if (!['html', 'htm', 'css'].includes(kind)) return f;
    const before = toText(f.data); const up = '../'.repeat(f.path.split('/').length - 1) || './';
    const base = kind === 'css' ? null : /<base\s[^>]*href\s*=\s*["']?([^"'\s>]*)/i.exec(before)?.[1];
    if (base && base !== '/') return f;
    const to = (rest) => (!rest || known(rest) ? `${base ? './' : up}${rest}` : `/${rest}`);
    const css = (t) => t.replace(/(url\(\s*["']?|@import\s+["'])\/(?!\/)([^"')\s]*)/gi, (_, lead, rest) => lead + to(rest));
    const tag = (t) => (/^<base\s/i.test(t) ? t.replace(/(\shref\s*=\s*["']?)\/(?=["'\s>])/i, `$1${up}`) : css(t.replace(/(\s(?:src|href|poster|data)\s*=\s*["']?)\/(?!\/)([^"'\s>]*)/gi, (_, lead, rest) => lead + to(rest))
      .replace(/(\s(?:image)?srcset\s*=\s*)("[^"]*"|'[^']*')/gi, (_, lead, list) => lead + list.replace(/(^["']\s*|,\s*)\/(?!\/)([^\s,"']*)/g, (_m, a, rest) => a + to(rest)))));
    const html = (t) => t.replace(/<!--[\s\S]*?-->|(<script\b[^>]*>)([\s\S]*?<\/script\s*>)|(<style\b[^>]*>)([\s\S]*?<\/style\s*>)|<[a-z](?:"[^"]*"|'[^']*'|[^"'>])*>/gi,
      (all, script, js, style, body) => (script ? tag(script) + js : style ? style + css(body) : all.startsWith('<!--') ? all : tag(all)));
    const after = kind === 'css' ? css(before) : html(before); return after === before ? f : { ...f, data: toBytes(after) };
  });
  return { files: next, needsRoot: next.filter((f) => code.some((c) => c.path === f.path)).some(rooted) };
}

globalThis.H2A_relativePaths = relativePaths; // for the Home Screen export, which is a classic script

export function buildServiceWorker(assetPaths, cacheVersion = '1.0.0', entryPath = 'index.html') {
  const url = (p) => { const path = String(p).replace(/^\/+/, ''); return `./${path.split('/').map((x) => encodeURIComponent(x)).join('/')}`; }; // names may hold # or %
  const entry = url(entryPath || 'index.html');
  const assets = [...new Set(['./', entry, ...assetPaths.filter((p) => p.replace(/^\/+/, '') !== 'sw.js').map(url)])];
  const cacheName = `v${String(cacheVersion).replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  return `/* Generated by Universal App Builder — Offline-first Service Worker */
const PREFIX = 'uab:' + self.registration.scope + ':'; // other apps can share the same web address
const CACHE_NAME = PREFIX + ${JSON.stringify(cacheName)};
const ENTRY_URL = ${JSON.stringify(entry)};
const ASSETS = ${JSON.stringify(assets, null, 2)};

// Some hosts forward /index.html to /. A forwarded answer cannot be used for a page later, so a clean copy is kept.
const clean = (res) => res.redirected ? new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers }) : res;
// A dropped connection stops the whole update, so the working old copy stays. A file the host refuses is only skipped.
const keep = (cache, url) => fetch(url, { cache: 'reload' }).then((res) => res.ok ? cache.put(url, clean(res)) : undefined);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => Promise.all(ASSETS.map((url) => keep(cache, url)))).then(() => self.skipWaiting()));
});

// Remove only this app's old copies. Names from before version 0.1.2 did not say which app they belong to, so their content is checked.
const isOld = (name) => {
  if (name === CACHE_NAME) return false;
  if (name.startsWith(PREFIX)) return true;
  if (!name.startsWith('uab-pwa-v')) return false;
  return caches.open(name).then((cache) => cache.keys()).then((list) => list.every((r) => r.url.startsWith(self.registration.scope)));
};
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(names.map(async (name) => (await isOld(name)) && caches.delete(name)))).then(() => self.clients.claim()));
});

// Video and audio ask for parts of a file; Safari plays them only when it gets just that part.
async function part(res, range) {
  const m = /^bytes=(\\d*)-(\\d*)$/.exec(range); if (!m || (!m[1] && !m[2])) return res;
  const all = await res.blob(); const size = all.size;
  const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])); const to = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
  if (from > to) return new Response('', { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  const type = res.headers.get('Content-Type') || '';
  return new Response(all.slice(from, to + 1, type), { status: 206, headers: { 'Content-Type': type, 'Content-Length': String(to - from + 1), 'Content-Range': 'bytes ' + from + '-' + to + '/' + size } });
}

// The app's own files come from the offline copy. Everything else, such as live data, always comes from the network.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME); const page = request.mode === 'navigate';
    const found = await cache.match(request, { ignoreSearch: page });
    if (found) return request.headers.has('range') ? part(found, request.headers.get('range')) : found;
    try { return await fetch(request); } catch (error) { const start = page && await cache.match(ENTRY_URL); if (start) return start; throw error; }
  })());
});
`;
}

export function injectPwaTags(html, manifestFile = 'manifest.webmanifest', themeColor = '#1c5fd0') {
  let out = html;
  const safeColor = sanitizeColor(themeColor, '#1c5fd0');
  const additions = [];
  if (!/<meta[^>]+name\s*=\s*["']?viewport["']?/i.test(out)) {
    additions.push('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
  }
  if (!/<meta[^>]+name\s*=\s*["']?theme-color["']?/i.test(out)) {
    additions.push(`<meta name="theme-color" content="${safeColor}">`);
  }
  if (!/<link[^>]+rel\s*=\s*["']?manifest["']?/i.test(out)) {
    additions.push(`<link rel="manifest" href="./${manifestFile}">`);
  }
  if (additions.length) {
    const tagBlock = '\n  ' + additions.join('\n  ') + '\n';
    if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, `${tagBlock}</head>`);
    } else {
      out = tagBlock + out;
    }
  }
  if (!/serviceWorker\.register/i.test(out)) {
    const swSnippet = `\n<script>if ('serviceWorker' in navigator && location.protocol.startsWith('http')) { navigator.serviceWorker.register('./sw.js').catch(() => {}); }</script>\n`;
    if (/<\/body>/i.test(out)) out = out.replace(/<\/body>/i, `${swSnippet}</body>`);
    else out += swSnippet;
  }
  return out;
}

function minifySafe(text, ext) {
  if (ext === 'css') {
    // Strip block comments safely only outside quotes
    return text.replace(/(["'])(?:\\.|(?!\1).)*\1|\/\*[\s\S]*?\*\//g, (m, q) => (q ? m : '')).trim();
  }
  if (ext === 'html' || ext === 'htm') {
    // Trim leading/trailing whitespace safely without touching script/style strings
    return text.trim();
  }
  return text;
}

export async function exportWebPwa(project, config = {}, { minify = true } = {}) {
  const entryPath = resolveEntryPath(project.files || [], project.entry || 'index.html');
  const manifest = buildWebManifest({ ...project, entry: entryPath }, config);
  const outEntries = [];
  const assetPaths = [];
  let hasManifest = false;
  let hasSw = false;

  const listed = project.files.map((f) => ({ ...f, path: f.path.replace(/^\/+/, ''), data: toBytes(f.data) }));
  // On the iPhone Home Screen, apps that save files need help (the command line has added it already)
  const plain = relativePaths(typeof SaveKit === 'undefined' ? listed : SaveKit.add(listed));
  for (const f of plain.files) {
    const { path } = f;
    if (path.toLowerCase() === 'manifest.webmanifest') hasManifest = true;
    if (path.toLowerCase() === 'sw.js') hasSw = true;
    let data = toBytes(f.data);
    const ext = path.split('.').pop()?.toLowerCase() || '';
    if (path.toLowerCase() === entryPath.toLowerCase()) {
      let html = injectPwaTags(toText(data), 'manifest.webmanifest', manifest.theme_color);
      if (minify) html = minifySafe(html, ext);
      data = toBytes(html);
    } else if (minify && (ext === 'css' || ext === 'html' || ext === 'htm')) {
      data = toBytes(minifySafe(toText(data), ext));
    }
    outEntries.push({ path, data });
    assetPaths.push(path);
  }

  if (!hasManifest) {
    const mData = toBytes(JSON.stringify(manifest, null, 2));
    outEntries.push({ path: 'manifest.webmanifest', data: mData });
    assetPaths.push('manifest.webmanifest');
  }
  if (!hasSw) {
    const swData = toBytes(buildServiceWorker(assetPaths, `${project.versionName || '1.0.0'}-${contentStamp(outEntries)}`, entryPath));
    outEntries.push({ path: 'sw.js', data: swData });
    assetPaths.push('sw.js');
  }

  const readme = toBytes(
    `# ${project.name || 'Web App'} — Web / PWA Distribution\n\n` +
    `Version: ${project.versionName || '1.0.0'}\n` +
    `Entry: ${entryPath}\n\n` +
    `Upload all files to an HTTPS host. The app then works offline after the first visit.\n` +
    (plain.needsRoot ? 'Put it at the root of a web address (https://app.example.com/), not in a subfolder: its pages use addresses that start with "/".\n' : 'A subfolder is fine too, for example on GitHub Pages.\n') +
    'To update, upload the new files. People get them the second time they open the app.\n'
  );
  if (!assetPaths.some((p) => p.toLowerCase() === 'readme-pwa.txt')) {
    outEntries.push({ path: 'README-PWA.txt', data: readme });
  }

  const zipBytes = await createZip(outEntries, { compress: true });
  const zipName = `${slugify(project.name || 'web-app')}-v${project.versionName || '1.0.0'}-pwa.zip`;

  return {
    entries: outEntries,
    needsRoot: plain.needsRoot,
    entryPath,
    manifest,
    zipBytes,
    zipName,
    verify() {
      const names = listZipEntries(zipBytes).map((e) => e.name.toLowerCase());
      const missing = [];
      if (!names.includes(entryPath.toLowerCase())) missing.push(entryPath);
      if (!names.includes('manifest.webmanifest')) missing.push('manifest.webmanifest');
      if (!names.includes('sw.js')) missing.push('sw.js');
      return { valid: missing.length === 0, errors: missing.map((m) => `Missing ${m} in PWA archive`), warnings: [] };
    },
  };
}
