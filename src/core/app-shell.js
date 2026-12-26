/**
 * App shell: the four steps on the left, the current step in the middle, your app on the right.
 * On phones the steps move to a bar at the bottom. Every original control stays in the page with its ID;
 * the shell only decides which section is on screen.
 */

import { drawAppIcon, mountInspector } from '../components/workspace/inspector.js';
import { matchesKey } from '../hooks/lifecycle.js';

const VIEW_STORAGE_KEY = 'uab-app-view';

export const APP_VIEWS = Object.freeze([
  { id: 'files', label: 'Files', title: 'Files', icon: 'folder', shortcut: '1', step: true, desc: 'Add the pages, styles and pictures your app is made of.' },
  { id: 'details', label: 'Details', title: 'App details', icon: 'sliders', shortcut: '2', step: true, desc: 'Name, ID, version, icon and how the app behaves.' },
  { id: 'key', label: 'Signing', title: 'Signing key', icon: 'key', shortcut: '3', step: true, desc: 'Proves that updates come from you. Keep a backup.' },
  { id: 'build', label: 'Build', title: 'Build', icon: 'package', shortcut: '4', step: true, desc: 'Pick where your app should run. Files are saved to your Downloads.' },
  { id: 'studio', label: 'Studio', title: 'Studio', icon: 'layers', shortcut: '5', desc: 'Build several platforms at once, inspect the project, or start from a template.' },
  { id: 'settings', label: 'Settings', title: 'Settings', icon: 'gear', shortcut: '6', desc: 'Appearance, backups, help and developer tools.' },
  { id: 'all', label: 'All on one page', title: 'All on one page', icon: 'grid', shortcut: '0', hidden: true, desc: 'Every step and tool in one long page.' },
]);

const STEPS = APP_VIEWS.filter((v) => v.step);
const RAIL = APP_VIEWS.filter((v) => !v.hidden);

const ICON_PATHS = {
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  sliders: '<line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  package: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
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
  const setCard = doc.getElementById('setCard');
  if (setCard) setCard.dataset.uabView = 'settings';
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

  // Shortcut names follow the computer the person is using, not the previewed interface style
  const mac = /mac|iphone|ipad/i.test(globalThis.navigator?.userAgentData?.platform || globalThis.navigator?.platform || '');
  const alt = (k) => (mac ? `⌥${k}` : `Alt+${k}`);
  const cmdK = mac ? '⌘K' : 'Ctrl K';
  let activeView = getSavedAppView(storage);
  const railBtns = [];
  const bottomBtns = [];

  const viewHeaderTitle = makeEl('h2', { id: 'uabViewTitle', class: 'uab-vh-title' }, 'Files');
  const viewHeaderDesc = makeEl('p', { id: 'uabViewDesc', class: 'uab-vh-desc' });
  const projIcon = makeEl('canvas', { width: '96', height: '96', class: 'uab-pc-icon', 'aria-hidden': 'true' });
  const projNameEl = makeEl('span', { id: 'uabProjName', class: 'uab-pc-name' }, 'My Web App');
  const nextNote = makeEl('p', { class: 'uab-next-note', role: 'status' });
  const backBtn = makeEl('button', { type: 'button', class: 'uab-next-back', onclick: () => step(-1) }, 'Back');
  const nextBtn = makeEl('button', { type: 'button', class: 'uab-next-go', id: 'uabNext', onclick: () => step(1) });
  const nextBar = makeEl('div', { class: 'uab-next', id: 'uabNextBar' }, nextNote, backBtn, nextBtn);
  let inspector = null;

  /** What is finished, read from the page's own fields. */
  function stepStates() {
    const val = (id) => doc.getElementById(id)?.value?.trim() || '';
    const files = Boolean(val('entry'));
    const ownId = /^[a-z]\w*(\.[a-z]\w*)+$/i.test(val('pkg')) && !/^com\.example\./.test(val('pkg'));
    const chip = doc.getElementById('keyChip')?.textContent || '';
    return {
      files: { done: files, note: files ? '' : 'Add your files, or try the example, to continue.' },
      details: { done: Boolean(val('appName')) && ownId, note: ownId ? '' : 'You can test with a com.example ID. Use your own before you publish.' },
      key: { done: Boolean(chip) && !/no key/i.test(chip), note: /no key/i.test(chip) ? 'No key yet is fine. One is made on your first Android build.' : '' },
      build: { done: false, note: '' },
    };
  }

  function step(by) {
    const i = STEPS.findIndex((v) => v.id === activeView);
    if (STEPS[i + by]) setView(STEPS[i + by].id, { focusTop: true });
  }

  function syncWorkspaceChrome() {
    projNameEl.textContent = doc.getElementById('appName')?.value?.trim() || 'My Web App';
    drawAppIcon(doc, projIcon);
    const states = stepStates();
    for (const b of railBtns) {
      const st = states[b.dataset.view];
      if (!st) continue;
      b.classList.toggle('is-done', st.done);
      b.querySelector('.uab-sr').textContent = st.done ? ' (done)' : '';
    }
    const i = STEPS.findIndex((v) => v.id === activeView);
    nextBar.hidden = i < 0 || i === STEPS.length - 1;
    if (!nextBar.hidden) {
      nextNote.textContent = states[activeView].note;
      backBtn.hidden = i === 0;
      nextBtn.textContent = `Next: ${STEPS[i + 1].title}`;
      nextBtn.disabled = activeView === 'files' && !states.files.done;
    }
    inspector?.sync();
  }

  /** Opens a view and puts the cursor on one of its controls. */
  function goTo(view, id) {
    setView(view, { focusTop: true });
    const node = id && doc.getElementById(id);
    if (!node) return;
    for (let d = node.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
    node.scrollIntoView({ block: 'center' });
    node.focus({ preventScroll: true });
  }

  function setView(viewId, { persist = true, focusTop = false } = {}) {
    const next = VALID_VIEWS.has(viewId) ? viewId : 'files';
    activeView = next;
    doc.documentElement.dataset.uabView = next;
    if (persist && storage?.setItem) {
      try { storage.setItem(VIEW_STORAGE_KEY, next); } catch { /* ignore */ }
    }
    const meta = APP_VIEWS.find((v) => v.id === next) || APP_VIEWS[0];
    viewHeaderTitle.textContent = meta.title;
    viewHeaderDesc.textContent = meta.desc;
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

  const railNav = makeEl('nav', { class: 'uab-rail-nav', 'aria-label': 'Steps and tools' });
  RAIL.forEach((v, idx) => {
    if (idx === STEPS.length) railNav.appendChild(makeEl('div', { class: 'uab-rail-sep', role: 'separator' }));
    const mark = makeEl('span', { class: v.step ? 'uab-rail-num' : 'uab-rail-ico', 'aria-hidden': 'true' });
    if (v.step) mark.append(makeEl('b', {}, v.shortcut), createNavIcon(doc, 'check', 13));
    else mark.append(createNavIcon(doc, v.icon, 17));
    const btn = makeEl('button', {
      type: 'button', class: `uab-rail-btn${v.step ? ' is-step' : ''}`, 'data-view': v.id, title: `${v.desc} (${alt(v.shortcut)})`, onclick: () => setView(v.id, { focusTop: true }),
    }, mark, makeEl('span', { class: 'uab-rail-lbl' }, v.label), makeEl('span', { class: 'uab-sr' }));
    railBtns.push(btn);
    railNav.appendChild(btn);
  });
  const projCard = makeEl('button', { type: 'button', id: 'uabProjCard', class: 'uab-proj-card', title: 'Switch, copy or back up projects', onclick: () => goTo('details', 'projSel') },
    projIcon, projNameEl);
  rail.append(projCard, railNav);

  const viewHeader = makeEl('div', { id: 'uabViewHeader', class: 'uab-view-header' }, viewHeaderTitle, viewHeaderDesc);

  // Move mainEl + coach + uabRoot cleanly into the app canvas (preserving ALL DOM IDs & event listeners!)
  const coachEl = doc.getElementById('coach');
  mainEl.parentNode.insertBefore(shell, mainEl);
  canvas.appendChild(viewHeader);
  if (coachEl && coachEl.parentNode !== mainEl) canvas.appendChild(coachEl);
  canvas.appendChild(mainEl);
  if (uabRoot) canvas.appendChild(uabRoot);
  shell.appendChild(rail);
  canvas.appendChild(nextBar);
  shell.appendChild(canvas);
  // A dialog inside a hidden step cannot open, so the file editor lives beside the other dialogs
  const editor = doc.getElementById('fedit');
  if (editor) doc.body.appendChild(editor);
  inspector = mountInspector({ doc, shell, makeEl, goTo });

  // Keep live sidebar project summary synced on user edits & file load actions (zero polling timers!)
  const syncDebounced = (delay = 90) => {
    if (syncWorkspaceChrome._t) clearTimeout(syncWorkspaceChrome._t);
    syncWorkspaceChrome._t = setTimeout(syncWorkspaceChrome, delay);
  };
  doc.addEventListener('input', () => syncDebounced(80), { passive: true });
  doc.addEventListener('change', () => syncDebounced(180), { passive: true });
  doc.addEventListener('click', (e) => {
    if (e.target?.closest?.('#exampleBtn, #clearBtn, #feSave, #projNew, #projDup, #projDel, #pasteBtn, #promoStart, #setCard')) {
      syncDebounced(350);
    }
  }, { passive: true });
  app?.events?.on?.('ui:platform-changed', () => syncDebounced(50));

  // ---------- Instant Command Palette (Ctrl+K / Cmd+K) ----------
  const cmdOverlay = makeEl('div', { id: 'uabCmdOverlay', class: 'uab-cmd-overlay', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Command palette' });
  const cmdBox = makeEl('div', { class: 'uab-cmd-box' });
  const cmdInput = makeEl('input', { type: 'text', id: 'uabCmdInput', class: 'uab-cmd-input', placeholder: 'Search steps, builds and settings', autocomplete: 'off', 'aria-label': 'Search commands' });
  const cmdList = makeEl('div', { class: 'uab-cmd-list', role: 'listbox' });
  cmdBox.appendChild(cmdInput);
  cmdBox.appendChild(cmdList);
  cmdBox.appendChild(makeEl('div', { class: 'uab-cmd-foot' }, '↑↓ to move, Enter to run, Esc to close'));
  cmdOverlay.appendChild(cmdBox);
  doc.body.appendChild(cmdOverlay);

  const cmdActions = [
    ...APP_VIEWS.map((v) => ({ group: 'Views', label: v.hidden ? 'Show everything on one page' : `Go to ${v.title}`, hint: alt(v.shortcut), run: () => setView(v.id, { focusTop: true }) })),
    { group: 'Actions', label: 'Try the example app', hint: 'Files', run: () => { setView('files', { focusTop: true }); doc.getElementById('exampleBtn')?.click(); syncDebounced(450); } },
    ...[['macos', 'dmg', 'Mac app (.dmg)'], ['windows', 'exe', 'Windows app (.exe)'], ['android', 'apk', 'Android app (.apk)'], ['linux', 'deb', 'Linux app (.deb)']].map(([id, format, name]) => ({ group: 'Actions', label: `Build ${name}`, hint: 'Build', run: () => { setView('build', { focusTop: true }); app?.launcher?.build([[id, format]]); } })),
    { group: 'Actions', label: 'Inspect the project', hint: 'Studio', run: () => { setView('studio', { focusTop: true }); app?.panel?.runProjectAnalysis?.(); } },
    { group: 'Actions', label: 'Build web app (.zip)', hint: 'Studio', run: () => { setView('studio', { focusTop: true }); app?.panel?.runWebPwaQuickExport?.(); } },
    { group: 'Appearance', label: 'Switch between light and dark', hint: 'Appearance', run: () => doc.getElementById('themeBtn')?.click() },
    { group: 'Appearance', label: 'Open the guide', hint: 'Help', run: () => doc.getElementById('guideBtn')?.click() },
    ...['windows', 'macos', 'linux', 'android', 'ios', 'auto'].map((m) => ({
      group: 'Platform UI',
      label: `Interface style: ${m === 'macos' ? 'macOS' : m === 'ios' ? 'iOS' : m.charAt(0).toUpperCase() + m.slice(1)}`,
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
  const guideBtn = doc.getElementById('guideBtn');
  if (headerEl && !doc.getElementById('uabCmdBtn')) {
    const searchIco = doc.createElement('span');
    searchIco.setAttribute('aria-hidden', 'true');
    searchIco.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
    const cmdBtn = makeEl(
      'button',
      { type: 'button', id: 'uabCmdBtn', class: 'uab-cmd-trigger', title: `Command palette (${cmdK})`, onclick: openCmd },
      searchIco.firstChild,
      makeEl('span', { class: 'uab-cmd-lbl' }, 'Search'),
      makeEl('kbd', {}, cmdK)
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
  const bottomNav = makeEl('nav', { id: 'uabBottomNav', class: 'uab-bottom-nav', 'aria-label': 'Steps and settings' });
  for (const v of [...STEPS, APP_VIEWS.find((x) => x.id === 'settings')]) {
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

  // Keyboard shortcuts Alt+0..6
  doc.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const hit = APP_VIEWS.find((v) => matchesKey(e, v.shortcut));
    if (hit) {
      e.preventDefault();
      setView(hit.id, { focusTop: true });
    }
  });

  // Older parts of the page ask for a tab by its former name
  globalThis.h2aGo = (k) => setView({ projects: 'files', app: 'details' }[k] || k, { focusTop: true });

  // Also ensure clicking any quick-jump chip or legacy coach button switches to the right view!
  doc.addEventListener('click', (e) => {
    const target = e.target?.closest?.('#coachAlt, #coachBtn, #promoStart');
    if (target) setView('files', { focusTop: true });
  }, { passive: true });

  setView(activeView, { persist: false });

  return {
    setView,
    getView: () => activeView,
    views: APP_VIEWS,
  };
}
