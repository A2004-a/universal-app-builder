/**
 * "Your app" panel: shows the app being made (icon, name, colour), runs it, and lists what is left before sharing.
 * It reads the page's own controls, so it never holds a second copy of the project.
 */

const WIDE = '(min-width: 1180px)';

/** Where each line of the "Ready to share?" list is fixed. Order follows the list in 02-platform-and-settings.js. */
const FIXES = [['details', 'appName'], ['details', 'pkg'], ['details', 'iconDrop'], ['key', 'keyExport']];

export function readChecklist(box) {
  return [...(box?.children || [])].filter((n) => /^[✓○]/.test(n.textContent)).map((n) => ({ done: n.textContent.startsWith('✓'), label: n.textContent.slice(1).trim() }));
}

export function drawAppIcon(doc, canvas) {
  const src = doc.getElementById('iconCv');
  if (!src?.width || !canvas) return;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.drawImage(src, 0, 0, canvas.width, canvas.height);
}

/** Black or white text, whichever reads better on the app's own background colour. */
export function inkOn(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#fff';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.36 ? '#111' : '#fff';
}

export function mountInspector({ doc = globalThis.document, shell, makeEl, goTo }) {
  const $ = (id) => doc.getElementById(id);
  const icon = makeEl('canvas', { width: '192', height: '192', class: 'insp-icon', 'aria-hidden': 'true' });
  const name = makeEl('span', { class: 'insp-name' });
  const screen = makeEl('div', { class: 'insp-screen' }, icon, name);
  const run = makeEl('button', { type: 'button', class: 'insp-run', id: 'inspRun', onclick: () => $('pvBtn')?.click() }, 'Run preview');
  const device = makeEl('div', { class: 'insp-device' }, screen, run);
  const slot = makeEl('div', { class: 'insp-slot' });
  const listTitle = makeEl('h3', {}, 'Before you share it');
  const count = makeEl('span', { class: 'insp-count' });
  const list = makeEl('ul', { class: 'insp-list' });
  const checks = makeEl('div', { class: 'insp-checks' }, makeEl('div', { class: 'insp-head' }, listTitle, count), list);
  const facts = makeEl('dl', { class: 'insp-facts' });
  const root = makeEl('aside', { id: 'uabInspector', class: 'uab-inspector', 'aria-label': 'Your app' }, device, slot, checks, facts);
  shell.appendChild(root);

  // The live preview belongs beside the step you are on. On narrow windows it goes back to the Build page.
  const pv = $('pv');
  const home = doc.createComment('preview');
  pv?.before(home);
  const mq = globalThis.matchMedia?.(WIDE);
  const place = () => {
    if (!pv) return;
    const inside = pv.parentNode === slot;
    if (mq?.matches && !inside) slot.append(pv);
    else if (!mq?.matches && inside) home.after(pv);
    sync();
  };

  function sync() {
    const appName = $('appName')?.value?.trim() || 'My Web App';
    const bg = $('bgColor')?.value || '#ffffff';
    drawAppIcon(doc, icon);
    name.textContent = appName;
    screen.style.background = bg;
    screen.style.color = inkOn(bg);
    run.disabled = Boolean($('pvBtn')?.disabled) || !$('entry')?.value;
    run.textContent = $('entry')?.value ? 'Run preview' : 'Add files to run it';
    device.hidden = Boolean(pv && !pv.hidden && pv.parentNode === slot);

    const items = readChecklist($('shareReady'));
    checks.hidden = !items.length;
    count.textContent = `${items.filter((i) => i.done).length} of ${items.length}`;
    list.replaceChildren(...items.map((it, i) => makeEl('li', { class: it.done ? 'done' : '' },
      it.done
        ? makeEl('span', {}, it.label)
        : makeEl('button', { type: 'button', onclick: () => { const [view, id] = FIXES[i] || ['details']; goTo(view, id); } }, it.label))));

    const rows = [['Package ID', $('pkg')?.value], ['Version', `${$('verName')?.value || '1.0'} (${$('verCode')?.value || 1})`], ['Files', $('fileSum')?.textContent?.split(' · APK')[0]], ['Start page', $('entry')?.value]].filter(([, v]) => v);
    facts.replaceChildren(...rows.flatMap(([k, v]) => [makeEl('dt', {}, k), makeEl('dd', { title: v }, v)]));
  }

  mq?.addEventListener?.('change', place);
  const Observer = globalThis.MutationObserver;
  if (Observer) {
    const watch = new Observer(sync);
    for (const id of ['shareReady', 'fileSum', 'iconSrc', 'entry']) { const n = $(id); if (n) watch.observe(n, { childList: true, characterData: true, subtree: true }); }
    if (pv) new Observer(sync).observe(pv, { attributes: true, attributeFilter: ['hidden'] });
  }
  place();
  return { root, sync };
}
