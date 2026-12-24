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
  { id: 'files', label: 'Files', icon: 'folder', shortcut: '1', desc: 'Import HTML, folders, ZIP or paste code' },
  { id: 'details', label: 'Details', icon: 'sliders', shortcut: '2', desc: 'Name, package ID, version, icon & options' },
  { id: 'key', label: 'Signing', icon: 'key', shortcut: '3', desc: 'Signing key, backup & certificates' },
  { id: 'build', label: 'Build', icon: 'package', shortcut: '4', desc: 'APK, AAB, EXE, MSIX, DMG, Linux, iOS & log' },
  { id: 'studio', label: 'Studio', icon: 'layers', shortcut: '5', desc: 'Multi-platform queue, analyzer, SBOM & templates' },
  { id: 'all', label: 'All Views', icon: 'grid', shortcut: '0', desc: 'Classic stacked overview' },
]);

const ICON_PATHS = {
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  sliders: '<line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  package: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
};

function createNavIcon(doc, name, size = 16) {
  const wrap = doc.createElement('span');
  wrap.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.grid}</svg>`;
  return wrap.firstChild;
}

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

  const viewHeaderTitle = makeEl('h2', { id: 'uabViewTitle', class: 'uab-vh-title' }, 'Files');
  const viewHeaderDesc = makeEl('p', { id: 'uabViewDesc', class: 'uab-vh-desc' }, 'Import HTML, folders, ZIP or paste code');
  const viewHeaderMeta = makeEl('span', { id: 'uabViewMeta', class: 'uab-vh-meta' }, 'No files loaded');
  const hdrCrumbEl = makeEl('span', { id: 'uabHdrCrumb', class: 'uab-hdr-crumb' }, 'Project Files');
  const statusViewEl = makeEl('span', { id: 'uabStatusView', class: 'uab-sb-item' }, 'Files');
  const statusPlatEl = makeEl('span', { id: 'uabStatusPlat', class: 'uab-sb-item' }, 'Windows');
  const projNameEl = makeEl('div', { id: 'uabProjName', class: 'uab-pc-name' }, 'My Web App');
  const projPkgEl = makeEl('div', { id: 'uabProjPkg', class: 'uab-pc-pkg' }, 'com.example.mywebapp');
  const projMetaEl = makeEl('div', { id: 'uabProjMeta', class: 'uab-pc-meta' }, 'v0.0.1 · 0 files');

  function syncWorkspaceChrome() {
    const appName = doc.getElementById('appName')?.value?.trim() || 'My Web App';
    const pkg = doc.getElementById('pkg')?.value?.trim() || 'com.example.mywebapp';
    const ver = doc.getElementById('verName')?.value?.trim() || app?.version || '0.0.1';
    const fileTxt = doc.getElementById('fileSum')?.textContent?.trim() || 'No files yet';
    const plat = doc.documentElement.dataset.uiPlatform || 'windows';
    const platMap = { windows: 'Windows Fluent', macos: 'macOS HIG', linux: 'Linux Adwaita', android: 'Android M3', ios: 'iOS HIG' };

    projNameEl.textContent = appName;
    projPkgEl.textContent = pkg;
    projMetaEl.textContent = `v${ver} · ${fileTxt}`;
    viewHeaderMeta.textContent = fileTxt;
    statusPlatEl.textContent = platMap[plat] || plat;
  }

  function setView(viewId, { persist = true, focusTop = false } = {}) {
    const next = VALID_VIEWS.has(viewId) ? viewId : 'files';
    activeView = next;
    doc.documentElement.dataset.uabView = next;
    if (persist && storage?.setItem) {
      try { storage.setItem(VIEW_STORAGE_KEY, next); } catch { /* ignore */ }
    }
    const meta = APP_VIEWS.find((v) => v.id === next) || APP_VIEWS[0];
    const fullTitle = next === 'all' ? 'All Views' : next === 'key' ? 'Signing Key' : next === 'details' ? 'App Details' : next === 'build' ? 'Build Pipeline' : next === 'studio' ? 'Cross-Platform Studio' : 'Project Files';
    viewHeaderTitle.textContent = fullTitle;
    hdrCrumbEl.textContent = fullTitle;
    viewHeaderDesc.textContent = meta.desc;
    statusViewEl.textContent = meta.label;
    const canvasAnim = doc.getElementById('uabCanvas');
    if (canvasAnim) {
      canvasAnim.classList.remove('uab-is-entering');
      void canvasAnim.offsetWidth;
      canvasAnim.classList.add('uab-is-entering');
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
    syncWorkspaceChrome();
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

  // Sidebar version header (clean, no eyebrow kicker)
  const railTop = makeEl(
    'div',
    { class: 'uab-rail-top' },
    makeEl('span', { class: 'uab-rail-brand' }, 'Navigation'),
    makeEl('span', { class: 'uab-rail-ver' }, `v${app?.version || '0.0.1'}`)
  );
  // Sidebar navigation grouped cleanly (Workflow + Platform)
  const railNav = makeEl('nav', { class: 'uab-rail-nav', 'aria-label': 'App views' });
  APP_VIEWS.forEach((v, idx) => {
    if (idx === 4) {
      railNav.appendChild(makeEl('div', { class: 'uab-rail-sep', role: 'separator' }));
    }
    const icoSpan = makeEl('span', { class: 'uab-rail-ico', 'aria-hidden': 'true' });
    icoSpan.appendChild(createNavIcon(doc, v.icon, 16));
    const btn = makeEl(
      'button',
      {
        type: 'button',
        class: 'uab-rail-btn',
        'data-view': v.id,
        title: `${v.desc} (Alt+${v.shortcut})`,
        onclick: () => setView(v.id, { focusTop: true }),
      },
      icoSpan,
      makeEl('span', { class: 'uab-rail-lbl' }, v.label),
      makeEl('kbd', { class: 'uab-rail-kbd' }, v.shortcut)
    );
    railBtns.push(btn);
    railNav.appendChild(btn);
  });

  const projCard = makeEl(
    'button',
    {
      type: 'button',
      id: 'uabProjCard',
      class: 'uab-proj-card',
      title: 'Jump to App Details',
      onclick: () => setView('details', { focusTop: true }),
    },
    makeEl('img', {
      src: './public/icons/header-logo.png',
      alt: '',
      width: 30,
      height: 30,
      class: 'uab-pc-icon',
      decoding: 'async',
    }),
    makeEl('div', { class: 'uab-pc-body' }, projNameEl, projPkgEl, projMetaEl)
  );

  const railFooter = makeEl(
    'div',
    { class: 'uab-rail-footer' },
    projCard,
    makeEl('div', { class: 'uab-rail-status' }, makeEl('span', { class: 'uab-rail-dot', 'aria-hidden': 'true' }), 'Ready · Offline-first')
  );

  rail.appendChild(railTop);
  rail.appendChild(railNav);
  rail.appendChild(railFooter);

  // Clean modern desktop view header bar right inside #uabCanvas
  const viewHeader = makeEl(
    'div',
    { id: 'uabViewHeader', class: 'uab-view-header' },
    makeEl('div', { class: 'uab-vh-left' }, viewHeaderTitle, viewHeaderDesc),
    makeEl(
      'div',
      { class: 'uab-vh-right' },
      viewHeaderMeta,
      makeEl('button', { type: 'button', class: 'uab-vh-cta', onclick: () => setView('studio', { focusTop: true }) }, 'Studio'),
      makeEl('button', { type: 'button', class: 'uab-vh-cta primary', onclick: () => setView('build', { focusTop: true }) }, 'Build')
    )
  );

  // Move mainEl + coach + uabRoot cleanly into the app canvas (preserving ALL DOM IDs & event listeners!)
  const coachEl = doc.getElementById('coach');
  mainEl.parentNode.insertBefore(shell, mainEl);
  canvas.appendChild(viewHeader);
  if (coachEl && coachEl.parentNode !== mainEl) canvas.appendChild(coachEl);
  canvas.appendChild(mainEl);
  if (uabRoot) canvas.appendChild(uabRoot);
  shell.appendChild(rail);
  shell.appendChild(canvas);

  // Slim desktop status bar (VS Code / Cursor aesthetic, hidden on mobile)
  const statusBar = makeEl(
    'footer',
    { id: 'uabStatusBar', class: 'uab-status-bar', 'aria-label': 'Workspace status' },
    makeEl(
      'div',
      { class: 'uab-sb-group' },
      makeEl('span', { class: 'uab-sb-item ok' }, makeEl('span', { class: 'uab-sb-dot', 'aria-hidden': 'true' }), 'Offline Engine Ready'),
      statusPlatEl
    ),
    makeEl(
      'div',
      { class: 'uab-sb-group' },
      statusViewEl,
      makeEl('span', { class: 'uab-sb-item' }, `v${app?.version || '0.0.1'}`),
      makeEl('span', { class: 'uab-sb-item muted' }, 'Alt+1–5')
    )
  );
  doc.body.appendChild(statusBar);

  // Keep live sidebar project summary synced on user edits & file load actions (zero polling timers!)
  const syncDebounced = (delay = 90) => {
    if (syncWorkspaceChrome._t) clearTimeout(syncWorkspaceChrome._t);
    syncWorkspaceChrome._t = setTimeout(syncWorkspaceChrome, delay);
  };
  doc.addEventListener('input', () => syncDebounced(80), { passive: true });
  doc.addEventListener('change', () => syncDebounced(180), { passive: true });
  doc.addEventListener('click', (e) => {
    if (e.target?.closest?.('#exampleBtn, #clearBtn, #feSave, #projNew, #projDup, #projDel, #pasteBtn, #promoStart')) {
      syncDebounced(350);
    }
  }, { passive: true });
  app?.events?.on?.('ui:platform-changed', () => syncDebounced(50));

  // ---------- Instant Command Palette (Ctrl+K / Cmd+K) ----------
  const cmdOverlay = makeEl('div', { id: 'uabCmdOverlay', class: 'uab-cmd-overlay', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Command palette' });
  const cmdBox = makeEl('div', { class: 'uab-cmd-box' });
  const cmdInput = makeEl('input', { type: 'text', id: 'uabCmdInput', class: 'uab-cmd-input', placeholder: 'Type a command or jump to view…', autocomplete: 'off', 'aria-label': 'Search commands' });
  const cmdList = makeEl('div', { class: 'uab-cmd-list', role: 'listbox' });
  cmdBox.appendChild(cmdInput);
  cmdBox.appendChild(cmdList);
  cmdBox.appendChild(makeEl('div', { class: 'uab-cmd-foot' }, '↑↓ Navigate · Enter Run · Esc Close'));
  cmdOverlay.appendChild(cmdBox);
  doc.body.appendChild(cmdOverlay);

  const cmdActions = [
    ...APP_VIEWS.map((v) => ({ group: 'Views', label: `Go to ${v.label}`, hint: `Alt+${v.shortcut}`, run: () => setView(v.id, { focusTop: true }) })),
    { group: 'Actions', label: 'Load example project (Tap Counter)', hint: 'Files', run: () => { setView('files', { focusTop: true }); doc.getElementById('exampleBtn')?.click(); syncDebounced(450); } },
    { group: 'Actions', label: 'Build Android APK', hint: 'Build', run: () => { setView('build', { focusTop: true }); const b = doc.getElementById('buildBtn'); if (b && !b.disabled) b.click(); } },
    { group: 'Actions', label: 'Run Project Analyzer', hint: 'Studio', run: () => { setView('studio', { focusTop: true }); app?.panel?.runProjectAnalysis?.(); } },
    { group: 'Actions', label: 'Export Web / PWA (.zip)', hint: 'Studio', run: () => { setView('studio', { focusTop: true }); app?.panel?.runWebPwaQuickExport?.(); } },
    { group: 'Appearance', label: 'Toggle Light / Dark theme', hint: 'Theme', run: () => doc.getElementById('themeBtn')?.click() },
    { group: 'Appearance', label: 'Open Guide & Publishing Help', hint: 'Docs', run: () => doc.getElementById('guideBtn')?.click() },
    ...['windows', 'macos', 'linux', 'android', 'ios', 'auto'].map((m) => ({
      group: 'Platform UI',
      label: `Switch interface style: ${m === 'macos' ? 'macOS' : m === 'ios' ? 'iOS' : m.charAt(0).toUpperCase() + m.slice(1)}`,
      hint: 'Style',
      run: () => doc.querySelector(`.uab-plat-pill[data-ui-mode="${m}"]`)?.click(),
    })),
  ];

  let cmdVisible = [];
  let cmdIdx = 0;

  function renderCmdList() {
    const q = cmdInput.value.trim().toLowerCase();
    cmdVisible = q
      ? cmdActions.filter((a) => `${a.group} ${a.label} ${a.hint}`.toLowerCase().includes(q))
      : cmdActions;
    if (cmdIdx >= cmdVisible.length) cmdIdx = 0;
    cmdList.innerHTML = '';
    if (!cmdVisible.length) {
      cmdList.appendChild(makeEl('div', { class: 'uab-cmd-empty' }, 'No matching commands'));
      return;
    }
    cmdVisible.forEach((item, i) => {
      const row = makeEl(
        'button',
        {
          type: 'button',
          role: 'option',
          class: `uab-cmd-item${i === cmdIdx ? ' is-selected' : ''}`,
          'aria-selected': i === cmdIdx ? 'true' : 'false',
          onclick: () => { closeCmd(); item.run(); },
        },
        makeEl('span', { class: 'uab-cmd-lbl' }, item.label),
        makeEl('span', { class: 'uab-cmd-hint' }, item.hint)
      );
      cmdList.appendChild(row);
    });
  }

  function openCmd() {
    cmdOverlay.hidden = false;
    cmdInput.value = '';
    cmdIdx = 0;
    renderCmdList();
    setTimeout(() => cmdInput.focus(), 10);
  }

  function closeCmd() {
    cmdOverlay.hidden = true;
  }

  cmdOverlay.addEventListener('click', (e) => {
    if (e.target === cmdOverlay) closeCmd();
  });
  cmdInput.addEventListener('input', () => {
    cmdIdx = 0;
    renderCmdList();
  });
  cmdInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeCmd(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); cmdIdx = (cmdIdx + 1) % Math.max(1, cmdVisible.length); renderCmdList(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); cmdIdx = (cmdIdx - 1 + Math.max(1, cmdVisible.length)) % Math.max(1, cmdVisible.length); renderCmdList(); }
    else if (e.key === 'Enter' && cmdVisible[cmdIdx]) { e.preventDefault(); const pick = cmdVisible[cmdIdx]; closeCmd(); pick.run(); }
  });

  // Add live breadcrumb + subtle Raycast-style Command search pill inside desktop top header bar
  const headerEl = doc.querySelector('body > header');
  const ttlEl = doc.querySelector('body > header .ttl');
  if (ttlEl && !doc.getElementById('uabHdrCrumb')) {
    ttlEl.appendChild(hdrCrumbEl);
  }
  const guideBtn = doc.getElementById('guideBtn');
  if (headerEl && !doc.getElementById('uabCmdBtn')) {
    const searchIco = doc.createElement('span');
    searchIco.setAttribute('aria-hidden', 'true');
    searchIco.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
    const cmdBtn = makeEl(
      'button',
      { type: 'button', id: 'uabCmdBtn', class: 'uab-cmd-trigger', title: 'Quick Command Palette (Ctrl+K)', onclick: openCmd },
      searchIco.firstChild,
      makeEl('span', { class: 'uab-cmd-lbl' }, 'Search or jump…'),
      makeEl('kbd', {}, 'Ctrl K')
    );
    if (guideBtn && guideBtn.parentNode === headerEl) headerEl.insertBefore(cmdBtn, guideBtn);
    else headerEl.appendChild(cmdBtn);
  }

  // Global Ctrl+K / Cmd+K shortcut
  doc.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdOverlay.hidden) openCmd();
      else closeCmd();
    }
  });

  // Compact native bottom navigation bar for Android / iOS / narrow viewports
  const bottomNav = makeEl('nav', { id: 'uabBottomNav', class: 'uab-bottom-nav', 'aria-label': 'Mobile app navigation' });
  for (const v of APP_VIEWS.slice(0, 5)) {
    const bIco = makeEl('span', { class: 'uab-bottom-ico', 'aria-hidden': 'true' });
    bIco.appendChild(createNavIcon(doc, v.icon, 18));
    const b = makeEl(
      'button',
      {
        type: 'button',
        class: 'uab-bottom-btn',
        'data-view': v.id,
        onclick: () => setView(v.id, { focusTop: true }),
      },
      bIco,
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
