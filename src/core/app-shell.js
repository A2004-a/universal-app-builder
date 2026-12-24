/**
 * Native App Shell Controller.
 * Transforms the scrolling webpage into a genuine desktop/mobile application workspace:
 * - Left navigation rail on Windows/macOS/Linux desktop
 * - Fixed bottom navigation bar on Android/iOS/mobile
 * - Instant zero-lag view switching (Files, Details, Key, Build, Studio, All)
 * - Preserves 100% of original DOM nodes & IDs (never deletes or disables any control)
 * - Zero MutationObservers, zero setInterval timers, zero blur lag
 */

const VIEW_STORAGE_KEY = 'uab-app-view';

export const APP_VIEWS = Object.freeze([
  { id: 'files', label: 'Files', icon: '📁', shortcut: '1', desc: 'Import HTML, folders, ZIP or paste code' },
  { id: 'details', label: 'Details', icon: '🎛️', shortcut: '2', desc: 'Name, package ID, version, icon & options' },
  { id: 'key', label: 'Signing', icon: '🔑', shortcut: '3', desc: 'Signing key, backup & certificates' },
  { id: 'build', label: 'Build', icon: '⚡', shortcut: '4', desc: 'APK, AAB, EXE, MSIX, DMG, Linux, iOS & log' },
  { id: 'studio', label: 'Studio', icon: '🧩', shortcut: '5', desc: 'Multi-platform queue, analyzer, SBOM & templates' },
  { id: 'all', label: 'All Views', icon: '⊞', shortcut: '0', desc: 'Classic stacked overview' },
]);

const VALID_VIEWS = new Set(APP_VIEWS.map((v) => v.id));

function classifySections(doc) {
  const sections = [...doc.querySelectorAll('#main section')];
  const mapped = [];
  for (const sec of sections) {
    if (sec.id === 'promo') {
      sec.dataset.uabView = 'promo';
      continue;
    }
    const hasDrop = Boolean(sec.querySelector('#drop'));
    const hasAppName = Boolean(sec.querySelector('#appName'));
    const hasKey = Boolean(sec.querySelector('#keyBox'));
    const hasBuild = Boolean(sec.querySelector('#buildBtn'));

    if (hasDrop) sec.dataset.uabView = 'files';
    else if (hasAppName) sec.dataset.uabView = 'details';
    else if (hasKey) sec.dataset.uabView = 'key';
    else if (hasBuild) sec.dataset.uabView = 'build';
    else sec.dataset.uabView = 'other';

    mapped.push(sec.dataset.uabView);
  }
  const sideEl = doc.querySelector('#main > .side');
  if (sideEl) sideEl.dataset.uabSide = 'true';
  const uabRoot = doc.getElementById('universalBuilderRoot');
  if (uabRoot) uabRoot.dataset.uabView = 'studio';
  return mapped;
}

export function getSavedAppView(storage = globalThis.localStorage) {
  try {
    const v = storage?.getItem?.(VIEW_STORAGE_KEY);
    return VALID_VIEWS.has(v) ? v : 'files';
  } catch {
    return 'files';
  }
}

export function mountNativeAppShell({ doc = globalThis.document, storage = globalThis.localStorage, app = null } = {}) {
  if (!doc || !doc.body || doc.getElementById('uabAppRail')) return null;

  classifySections(doc);
  doc.documentElement.dataset.uabShell = 'app';

  const makeEl = (tag, attrs = {}, ...kids) => {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') node.className = v;
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? '' : String(v));
    }
    for (const c of kids) {
      if (c == null) continue;
      node.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
    }
    return node;
  };

  let activeView = getSavedAppView(storage);
  const railBtns = [];
  const bottomBtns = [];

  function setView(viewId, { persist = true, focusTop = false } = {}) {
    const next = VALID_VIEWS.has(viewId) ? viewId : 'files';
    activeView = next;
    doc.documentElement.dataset.uabView = next;
    if (persist && storage?.setItem) {
      try { storage.setItem(VIEW_STORAGE_KEY, next); } catch { /* ignore */ }
    }
    for (const b of railBtns) {
      const isActive = b.dataset.view === next;
      b.setAttribute('aria-current', isActive ? 'page' : 'false');
      b.classList.toggle('is-active', isActive);
    }
    for (const b of bottomBtns) {
      const isActive = b.dataset.view === next;
      b.setAttribute('aria-current', isActive ? 'page' : 'false');
      b.classList.toggle('is-active', isActive);
    }
    if (focusTop) {
      const canvas = doc.getElementById('uabCanvas');
      if (canvas) canvas.scrollTop = 0;
      if (typeof globalThis.scrollTo === 'function') {
        try { globalThis.scrollTo(0, 0); } catch { /* ignore */ }
      }
      if (doc.documentElement) doc.documentElement.scrollTop = 0;
    }
    app?.events?.emit('shell:view-changed', { view: next });
  }

  // Wrap <main> and #universalBuilderRoot inside a true desktop app frame (#uabShell -> #uabAppRail + #uabCanvas)
  const mainEl = doc.getElementById('main');
  const uabRoot = doc.getElementById('universalBuilderRoot');
  if (!mainEl) return null;

  const shell = makeEl('div', { id: 'uabShell', class: 'uab-shell' });
  const rail = makeEl('aside', { id: 'uabAppRail', class: 'uab-app-rail', 'aria-label': 'Workspace navigation' });
  const canvas = makeEl('div', { id: 'uabCanvas', class: 'uab-canvas' });

  // Sidebar brand status header
  const railTop = makeEl(
    'div',
    { class: 'uab-rail-top' },
    makeEl('span', { class: 'uab-rail-kicker' }, 'WORKSPACE'),
    makeEl('span', { class: 'uab-rail-ver' }, `v${app?.version || '0.0.1'}`)
  );
  const railNav = makeEl('nav', { class: 'uab-rail-nav', 'aria-label': 'App views' });

  for (const v of APP_VIEWS) {
    const btn = makeEl(
      'button',
      {
        type: 'button',
        class: 'uab-rail-btn',
        'data-view': v.id,
        title: `${v.desc} (Alt+${v.shortcut})`,
        onclick: () => setView(v.id, { focusTop: true }),
      },
      makeEl('span', { class: 'uab-rail-ico', 'aria-hidden': 'true' }, v.icon),
      makeEl('span', { class: 'uab-rail-lbl' }, v.label),
      makeEl('kbd', { class: 'uab-rail-kbd' }, v.shortcut)
    );
    railBtns.push(btn);
    railNav.appendChild(btn);
  }

  const railFooter = makeEl(
    'div',
    { class: 'uab-rail-footer' },
    makeEl('div', { class: 'uab-rail-status' }, '● Ready · Offline-first'),
    makeEl('div', { class: 'uab-rail-hint' }, 'Alt+1–5 switch · Alt+0 all')
  );

  rail.appendChild(railTop);
  rail.appendChild(railNav);
  rail.appendChild(railFooter);

  // Move mainEl + coach + uabRoot cleanly into the app canvas (preserving ALL DOM IDs & event listeners!)
  const coachEl = doc.getElementById('coach');
  mainEl.parentNode.insertBefore(shell, mainEl);
  if (coachEl && coachEl.parentNode !== mainEl) canvas.appendChild(coachEl);
  canvas.appendChild(mainEl);
  if (uabRoot) canvas.appendChild(uabRoot);
  shell.appendChild(rail);
  shell.appendChild(canvas);

  // Compact native bottom navigation bar for Android / iOS / narrow viewports
  const bottomNav = makeEl('nav', { id: 'uabBottomNav', class: 'uab-bottom-nav', 'aria-label': 'Mobile app navigation' });
  for (const v of APP_VIEWS.slice(0, 5)) {
    const b = makeEl(
      'button',
      {
        type: 'button',
        class: 'uab-bottom-btn',
        'data-view': v.id,
        onclick: () => setView(v.id, { focusTop: true }),
      },
      makeEl('span', { class: 'uab-bottom-ico', 'aria-hidden': 'true' }, v.icon),
      makeEl('span', { class: 'uab-bottom-lbl' }, v.label)
    );
    bottomBtns.push(b);
    bottomNav.appendChild(b);
  }
  doc.body.appendChild(bottomNav);

  // Keyboard shortcuts Alt+0..5
  doc.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const hit = APP_VIEWS.find((v) => v.shortcut === e.key);
    if (hit) {
      e.preventDefault();
      setView(hit.id, { focusTop: true });
    }
  });

  // Also ensure clicking any quick-jump chip or legacy coach button switches to the right view!
  doc.addEventListener('click', (e) => {
    const target = e.target?.closest?.('#coachAlt, #coachBtn, #promoStart');
    if (target) setView('files', { focusTop: true });
    const featBtn = e.target?.closest?.('#featBtn');
    if (featBtn) setView('all', { focusTop: true });
  }, { passive: true });

  setView(activeView, { persist: false });

  return {
    setView,
    getView: () => activeView,
    views: APP_VIEWS,
  };
}
