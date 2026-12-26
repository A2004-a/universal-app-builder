/**
 * "Where should your app run?" — one card per platform at the top of the Build page.
 * Each card builds real files through the Universal Build Engine and says what came out.
 */

import { readLegacyUiContextAsync } from '../../services/build-service/build-service.js';
import { downloadBytes } from '../../services/file-service/file-service.js';

export const LAUNCH_TARGETS = Object.freeze([
  { id: 'macos', title: 'Mac', about: 'Native app for Apple Silicon and Intel', formats: [['dmg', '.dmg'], ['app', '.app (zip)']] },
  { id: 'windows', title: 'Windows', about: 'One .exe, nothing to install', formats: [['exe', '.exe'], ['zip', 'Share .zip'], ['msix', '.msix']] },
  { id: 'android', title: 'Android', about: 'Signed, installs on any phone', formats: [['apk', '.apk'], ['aab', '.aab']] },
  { id: 'linux', title: 'Linux', about: 'Debian package or portable archive', formats: [['deb', '.deb'], ['tar', '.tar.gz']] },
  { id: 'ios', title: 'iPhone and iPad', about: 'Xcode kit, or a Home Screen app', formats: [['kit', 'Xcode kit'], ['pwa', 'Home Screen']] },
  { id: 'web', title: 'Web', about: 'Installable site that works offline', formats: [['pwa', 'PWA .zip']] },
]);

const ICONS = {
  macos: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20M9 16l-1 4M15 16l1 4"/>',
  windows: '<path d="M3 5.5 10.5 4.4v7.1H3zM13.5 4 21 3v8.5h-7.5zM3 13.5h7.5v7.1L3 19.5zM13.5 13.5H21V22l-7.5-1z"/>',
  android: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M10.5 18.5h3"/>',
  linux: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/>',
  ios: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10.5 5h3"/>',
  web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
};

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.filter((k) => k !== null && k !== undefined));
  return n;
}

const icon = (id) => { const s = el('span', { class: 'bl-icon', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[id]}</svg>`; return s; };

export function mountBuildLauncher(app) {
  const section = document.getElementById('buildBtn')?.closest('section');
  if (!section || document.getElementById('buildLauncher')) return null;

  const host = globalThis.nativeHost;
  const cards = new Map();
  let running = false;

  const say = (id, text, kind = '') => { const s = cards.get(id).status; s.textContent = text; s.className = `bl-status ${kind}`; };

  function lock(on) {
    running = on;
    root.setAttribute('aria-busy', on ? 'true' : 'false');
    for (const b of root.querySelectorAll('button[data-build]')) b.disabled = on;
    all.textContent = on ? 'Building…' : 'Build for every platform';
  }

  async function build(jobs) {
    if (running) return [];
    const { project, config } = await readLegacyUiContextAsync();
    if (!project.files.length) {
      for (const [id] of jobs) say(id, 'Add your files first.', 'bad');
      return [];
    }
    lock(true);
    const done = []; const y = globalThis.scrollY;
    try {
      for (const [id, format] of jobs) {
        say(id, 'Building…', 'busy');
        cards.get(id).status.title = '';
        app.buildEngine.enqueue({ platformId: id, project, config, profile: app.config.getActiveProfile().name, mode: format });
        // eslint-disable-next-line no-await-in-loop -- the packagers share the page and must run one at a time
        const [job] = await app.buildEngine.runQueue();
        if (job.status !== 'success') { say(id, job.error || job.note || 'It did not build.', 'bad'); continue; }
        for (const a of job.artifacts) downloadBytes(a.data, a.name, a.mime);
        const [first] = job.artifacts;
        say(id, `${first.name} · ${first.sizeLabel}`, 'good');
        cards.get(id).status.title = first.sha256 ? `SHA-256: ${first.sha256}` : '';
        done.push(job);
      }
      if (host && done.length) reveal.hidden = false;
    } catch (err) {
      say(jobs[0][0], err.message, 'bad');
    } finally {
      lock(false);
      globalThis.scrollTo({ top: y, behavior: 'instant' }); // the Android builder scrolls to its own result box
    }
    return done;
  }

  const grid = el('div', { class: 'bl-grid' });
  for (const t of LAUNCH_TARGETS) {
    const [main, ...more] = t.formats;
    const status = el('p', { class: 'bl-status', role: 'status' });
    const card = el('article', { class: 'bl-card', 'data-target': t.id, 'aria-label': t.title },
      el('div', { class: 'bl-head' }, icon(t.id), el('div', {}, el('h4', {}, t.title), el('p', {}, t.about))),
      el('div', { class: 'bl-actions' },
        el('button', { type: 'button', class: 'bl-main', 'data-build': main[0], onclick: () => build([[t.id, main[0]]]) }, `Build ${main[1]}`),
        ...more.map(([f, label]) => el('button', { type: 'button', class: 'bl-alt', 'data-build': f, 'aria-label': `Build ${label} for ${t.title}`, onclick: () => build([[t.id, f]]) }, label))),
      status);
    cards.set(t.id, { card, status });
    grid.append(card);
  }

  const all = el('button', { type: 'button', class: 'bl-all', 'data-build': 'all', onclick: () => build(LAUNCH_TARGETS.map((t) => [t.id, t.formats[0][0]])) }, 'Build for every platform');
  // Phones have no Studio tab in the bottom bar, so this is the way in.
  const studio = el('button', { type: 'button', class: 'bl-alt bl-studio', onclick: () => globalThis.h2aGo?.('studio') }, 'Build several, inspect or use a template');
  const reveal = el('button', { type: 'button', class: 'bl-alt', hidden: true, onclick: () => host?.reveal() }, 'Show in Finder');
  const root = el('div', { id: 'buildLauncher', class: 'bl', 'aria-busy': 'false' },
    el('div', { class: 'bl-top' }, el('h3', {}, 'Where should your app run?'), el('div', { class: 'bl-top-actions' }, reveal, all)), grid, studio);

  // The Android tools that used to lead this page stay available, one level down.
  const classic = el('h3', { class: 'bl-classic' }, 'Check, preview and Android options');
  section.prepend(root, classic);
  return { build, root };
}
