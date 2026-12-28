/**
 * Runs inside the builder's page and gives the MCP server one way to see and use every control, in a browser and in the Mac app.
 * It is sent as text, so it must not use anything from outside this function.
 */
export function pageAgent(unseen) {
  if (window.__uab || window.top !== window) return;
  const A = window.__uab = { busy: false, errors: [], links: [], copied: [] };
  const refs = new Map(); const known = new WeakMap(); let n = 0;
  const squash = (s, max = 90) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max - 1)}…` : t; };
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const note = (s) => { if (A.errors.push(squash(s, 300)) > 100) A.errors.shift(); };

  addEventListener('error', (e) => { if (e.message) note(`${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`); });
  addEventListener('unhandledrejection', (e) => note(`Unhandled: ${e.reason?.message || e.reason}`));
  const ce = console.error; console.error = (...a) => { note(a.map((x) => x?.message || String(x)).join(' ')); ce.apply(console, a); };

  // A Mac window that is hidden on purpose never paints, and the app rests while it is not seen. The assistant is looking, so act as a window on screen does.
  if (unseen && document.hidden) {
    const paint = window.requestAnimationFrame.bind(window); const unpaint = window.cancelAnimationFrame.bind(window); const seen = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden').get.bind(document);
    window.requestAnimationFrame = (f) => (seen() ? -setTimeout(() => f(performance.now()), 16) : paint(f)); window.cancelAnimationFrame = (i) => (i < 0 ? clearTimeout(-i) : unpaint(i));
    Object.defineProperty(document, 'hidden', { get: () => false }); Object.defineProperty(document, 'visibilityState', { get: () => 'visible' });
  }

  // While the assistant acts, links are reported instead of opened, and copied text comes back instead of replacing the person's clipboard.
  const open = window.open; window.open = function (u, ...r) { if (A.busy) { A.links.push(String(u)); return null; } return open.call(window, u, ...r); };
  addEventListener('click', (e) => {
    const a = A.busy && e.target.closest?.('a[href]');
    if (a && !a.hasAttribute('download') && /^(https?|mailto|tel):/.test(a.href) && a.origin !== location.origin) { e.preventDefault(); A.links.push(a.href); }
  }, true);
  try { const c = navigator.clipboard; if (c?.writeText) { const w = c.writeText.bind(c); c.writeText = async (t) => { if (A.busy) { A.copied.push(String(t)); return undefined; } return w(t); }; } } catch { /* not available here */ }
  const ex = document.execCommand; document.execCommand = function (cmd, ...r) {
    if (A.busy && /^copy$/i.test(cmd)) { const f = document.activeElement; A.copied.push(f && 'value' in f && typeof f.selectionStart === 'number' ? f.value.slice(f.selectionStart, f.selectionEnd) : String(getSelection())); return true; }
    return ex.call(document, cmd, ...r);
  };
  try { window.showSaveFilePicker = undefined; } catch { /* read-only */ } // so every save becomes a normal download the server can report

  /** Answers as text, with any private signing key blanked out. */
  A.out = (v) => {
    const seen = new WeakSet();
    let s; try { s = JSON.stringify(v === undefined ? null : v, (k, x) => {
      if (typeof x === 'bigint' || typeof x === 'function' || typeof x === 'symbol') return String(x).slice(0, 200);
      if (x instanceof Element) return `<${x.tagName.toLowerCase()}${x.id ? ` id="${x.id}"` : ''}> ${squash(x.textContent)}`;
      if (x === window) return '[window]';
      if (x instanceof Error) return `${x.name}: ${x.message}`;
      if (ArrayBuffer.isView(x) && x.length > 2000) return `[${x.constructor.name}, ${x.length} items]`;
      if (x && typeof x === 'object') { if (seen.has(x)) return '[seen above]'; seen.add(x); if (x instanceof NodeList || x instanceof HTMLCollection || x instanceof Set) return [...x]; if (x instanceof Map) return Object.fromEntries(x); }
      return x;
    }); } catch (e) { s = JSON.stringify(`Could not be written as JSON: ${e.message}`); }
    for (const k of ['h2a-key', 'h2a-key-prev']) {
      let secret; try { secret = JSON.parse(localStorage.getItem(k) || '{}').pkcs8; } catch { /* none */ }
      if (secret) s = s.split(secret).join('[private key hidden]');
    }
    return s;
  };

  const shown = (e) => { if (!e.isConnected || !e.getClientRects().length) return false; const c = getComputedStyle(e); if (c.visibility === 'hidden') return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const modal = () => [...document.querySelectorAll('dialog[open]')].filter((d) => { try { return d.matches(':modal'); } catch { return true; } }).at(-1) || null;
  const title = (e) => squash(e.getAttribute('aria-label') || e.querySelector('h1,h2,h3')?.textContent || e.id, 60);
  const ref = (e) => { if (!known.has(e)) { const r = `e${++n}`; known.set(e, r); refs.set(r, new WeakRef(e)); } return known.get(e); };
  const label = (e) => {
    const own = e.matches('button,summary,a') ? e.textContent : '';
    const by = (e.getAttribute('aria-labelledby') || '').split(/\s+/).map((i) => i && document.getElementById(i)?.textContent).filter(Boolean).join(' ');
    let near = ''; const l = e.labels?.[0]; if (l) { const c = l.cloneNode(true); c.querySelectorAll('select,textarea,datalist,button').forEach((x) => x.remove()); c.querySelectorAll('*').forEach((x) => { x.before(' '); x.after(' '); }); near = c.textContent; }
    return squash(e.getAttribute('aria-label') || by || squash(own) || near || e.title || e.placeholder || '');
  };
  const viewOf = (e) => e.closest('[data-uab-view]')?.dataset.uabView || '';
  const CONTROLS = 'button,input:not([type=hidden]),select,textarea,summary,a[href]';
  const kind = (e) => (e.tagName === 'INPUT' ? e.type : { A: 'link', SUMMARY: 'section', SELECT: 'choice', TEXTAREA: 'text', BUTTON: 'button' }[e.tagName]);
  const describe = (e, more) => {
    const o = { ref: ref(e) }; if (e.id) o.id = e.id;
    o.kind = kind(e); o.label = label(e);
    if (e.type === 'checkbox' || e.type === 'radio') o.on = e.checked;
    else if (e.type === 'password') o.value = e.value ? '(hidden)' : '';
    else if (e.tagName === 'SELECT') { o.value = e.value; if (more || e.options.length <= 8) o.choices = [...e.options].slice(0, 80).map((x) => (x.value === x.text ? x.value : `${x.value} = ${squash(x.text, 60)}`)); else o.choices = `${e.options.length} choices`; }
    else if (e.tagName === 'SUMMARY') o.open = e.parentElement.open;
    else if ('value' in e && e.tagName !== 'BUTTON' && e.type !== 'file') o.value = more ? e.value.slice(0, 20000) : squash(e.value, 120);
    if (e.type === 'file') o.accepts = e.accept || 'any file';
    if (e.disabled) o.disabled = true;
    if (e.getAttribute('aria-current') === 'page' || e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true') o.active = true;
    if (!shown(e)) o.hidden = true;
    return o;
  };

  A.state = () => {
    const d = modal(); const v = (i) => document.getElementById(i)?.value || '';
    const list = window.H2A_files?.() || [];
    return { view: document.documentElement.dataset.uabView || '', dialog: d ? { id: d.id, title: title(d) } : null, app: { name: v('appName'), id: v('pkg'), version: v('verName'), code: v('verCode'), start: v('entry') },
      files: list.length, bytes: list.reduce((s, f) => s + (f.size || 0), 0), signingKey: squash(document.getElementById('keyChip')?.textContent), building: document.getElementById('buildLauncher')?.getAttribute('aria-busy') === 'true' };
  };
  /** Every control the person can see now, or all of them when searching. */
  A.controls = ({ find = '', view = '', hidden = false, max = 150 } = {}) => {
    const scope = (!hidden && modal()) || document; const words = find.toLowerCase().split(/\s+/).filter(Boolean); const out = []; let total = 0;
    for (const e of scope.querySelectorAll(CONTROLS)) {
      if (view && viewOf(e) !== view) continue;
      if (!hidden && !shown(e)) continue;
      const o = describe(e);
      if (words.length && !words.every((w) => `${o.id || ''} ${o.label} ${o.kind}`.toLowerCase().includes(w))) continue;
      total++; if (out.length < max) { if (hidden) { const w = viewOf(e) || e.closest('dialog')?.id; if (w) o.where = w; } out.push(o); }
    }
    return { total, controls: out, ...(total > out.length ? { more: `${total - out.length} more; narrow it with find or view` } : {}) };
  };
  A.text = (max = 6000) => { const d = modal(); const t = (d || document.getElementById('uabCanvas') || document.body).innerText.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim(); return t.length > max ? `${t.slice(0, max)}…` : t; };

  A.find = (target) => {
    const t = String(target).trim();
    if (/^e\d+$/.test(t) && refs.has(t)) { const e = refs.get(t).deref(); if (e?.isConnected) return e; throw new Error(`${t} is no longer on the page. Call app_snapshot again.`); }
    const byId = document.getElementById(t.replace(/^#/, '')); if (byId) return byId;
    if (/[#.[\]=>:]/.test(t)) { try { const e = document.querySelector(t); if (e) return e; } catch { /* not a selector */ } }
    const all = [...(modal() || document).querySelectorAll(CONTROLS)]; const same = (x) => x.toLowerCase(); const want = same(squash(t));
    for (const pool of [all.filter(shown), all.filter((e) => !e.closest('dialog:not([open])')), all]) for (const test of [(l) => l === want, (l) => l.startsWith(want), (l) => l.includes(want)]) {
      const hit = pool.filter((e) => test(same(label(e))));
      if (hit.length === 1) return hit[0];
      if (hit.length > 1) throw new Error(`"${t}" matches ${hit.length} controls: ${hit.slice(0, 6).map((e) => `${ref(e)}${e.id ? ` #${e.id}` : ''} "${label(e)}"`).join(', ')}. Use a ref or id.`);
    }
    throw new Error(`Nothing on the page matches "${t}". Use app_controls to search.`);
  };
  /** Brings a control on screen the way a person would: open its step, then the sections around it. */
  A.reveal = (e, force) => {
    const d = modal(); if (d && !d.contains(e) && !force) throw new Error(`The dialog "${title(d)}" (#${d.id}) is open and covers that control. Use or close the dialog first.`);
    const v = viewOf(e); const now = document.documentElement.dataset.uabView;
    if (v && v !== 'promo' && v !== now && now !== 'all') window.h2aGo?.(v);
    for (let x = e.matches('summary') ? e.parentElement.parentElement?.closest('details') : e.closest('details'); x; x = x.parentElement?.closest('details')) x.open = true;
    e.scrollIntoView({ block: 'center', behavior: 'instant' });
    if (!shown(e) && !force) { const c = e.closest('dialog:not([open])'); throw new Error(c ? `That control is inside the closed dialog "${title(c)}" (#${c.id}). Open it first.` : `${ref(e)} "${label(e)}" is hidden right now, so a person could not use it either. Pass force to use it anyway.`); }
  };
  A.click = (target, force) => {
    const e = A.find(target); if (e.type === 'file') throw new Error('That opens a file chooser. Use app_upload to give it files.');
    A.reveal(e, force); if (e.disabled) throw new Error(`"${label(e)}" is switched off right now.`);
    const was = describe(e); e.focus?.({ preventScroll: true }); e.click(); return was;
  };
  A.set = (target, value, force) => {
    const e = A.find(target); if (e.matches('button,summary,a')) throw new Error(`"${label(e)}" is a ${kind(e)}: use app_click.`);
    if (e.type === 'file') throw new Error('Use app_upload to give files to that control.');
    try { A.reveal(e, force); } catch (x) { if (!viewOf(e) || modal()) throw x; } // many dropdowns are hidden behind a row of buttons that follows their value
    if (e.disabled) throw new Error(`"${label(e)}" is switched off right now.`);
    if (e.type === 'checkbox' || e.type === 'radio') {
      const on = value === true || value === 'true' || value === 'on'; if (!on && !(value === false || value === 'false' || value === 'off')) throw new Error(`"${label(e)}" is a switch: use true or false.`);
      if (e.checked !== on) e.click();
      if (e.checked !== on) throw new Error(`"${label(e)}" did not change.`);
      return describe(e);
    }
    let v = String(value);
    if (e.tagName === 'SELECT') {
      const o = [...e.options]; const hit = o.find((x) => x.value === v) || o.find((x) => x.text.trim().toLowerCase() === v.trim().toLowerCase());
      if (!hit) throw new Error(`"${label(e)}" has no choice "${v}". Choices: ${o.slice(0, 40).map((x) => `${x.value} (${squash(x.text, 40)})`).join(', ')}`);
      v = hit.value;
    }
    e.focus?.({ preventScroll: true }); const before = e.value; e.value = v;
    if (e.type === 'color' && e.value !== v.toLowerCase()) { e.value = before; throw new Error('Colours look like #1c5fd0.'); }
    if (v && !e.value) { e.value = before; throw new Error(`"${label(e)}" does not accept "${squash(v)}".`); }
    e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.blur?.();
    const r = describe(e); if (e.type !== 'password' && e.value !== v) r.note = 'The app changed the value it was given.';
    return r;
  };
  A.press = (combo) => {
    const parts = combo.split('+'); const last = parts.pop() || '+'; const mod = parts.map((p) => p.trim().toLowerCase()).filter(Boolean);
    const odd = mod.find((m) => !['cmd', 'meta', 'command', 'ctrl', 'control', 'alt', 'option', 'shift'].includes(m)); if (odd !== undefined) throw new Error(`"${odd}" is not a modifier key. Use Cmd, Ctrl, Alt or Shift.`);
    const name = { esc: 'Escape', escape: 'Escape', enter: 'Enter', return: 'Enter', tab: 'Tab', space: ' ', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', delete: 'Delete', backspace: 'Backspace', home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown', insert: 'Insert' };
    for (const k of Object.values(name)) name[k.toLowerCase()] = k; for (let i = 1; i <= 12; i++) name[`f${i}`] = `F${i}`;
    const key = name[last.trim().toLowerCase()] || last; if ([...key].length > 1 && !Object.values(name).includes(key)) throw new Error(`There is no key "${last}". Use one character, or a name such as Enter, Escape, Tab, Space, ArrowDown or F5.`); const code = key === ' ' ? 'Space' : /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : /^\d$/.test(key) ? `Digit${key}` : key;
    const cmd = mod.some((m) => ['cmd', 'meta', 'command'].includes(m)); const ctrl = mod.some((m) => ['ctrl', 'control'].includes(m)); const alt = mod.some((m) => ['alt', 'option'].includes(m)); const shift = mod.includes('shift');
    const at = document.activeElement || document.body; const init = { key, code, bubbles: true, cancelable: true, metaKey: cmd, ctrlKey: ctrl, altKey: alt, shiftKey: shift };
    const go = at.dispatchEvent(new KeyboardEvent('keydown', init)); at.dispatchEvent(new KeyboardEvent('keyup', init));
    if (!go || cmd || ctrl || alt) return;
    // A made-up key press does not trigger what the browser itself does with it, so do the parts people rely on.
    const d = modal();
    if (key === 'Escape' && d) { if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close(); }
    else if ((key === 'Enter' || key === ' ') && at.matches('button,summary,a[href]')) at.click();
    else if (key === ' ' && at.matches('input[type=checkbox],input[type=radio]')) at.click();
    else if (key === 'Tab') { const l = [...(d || document).querySelectorAll(CONTROLS)].filter((e) => shown(e) && !e.disabled && e.tabIndex >= 0); if (l.length) l[(l.indexOf(at) + (shift ? -1 : 1) + l.length) % l.length].focus(); }
  };

  // Files arrive in pieces, so one message never gets too big.
  const parts = new Map(); const bytes = (s) => { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const text = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  A.put = (key, piece) => { if (!parts.has(key)) parts.set(key, []); if (piece) parts.get(key).push(bytes(piece)); };
  const take = (key) => { const list = parts.get(key) || []; parts.delete(key); const u = new Uint8Array(list.reduce((s, x) => s + x.length, 0)); let at = 0; for (const x of list) { u.set(x, at); at += x.length; } return u; };
  A.drop = () => parts.clear();
  A.upload = (target, list, force) => {
    const e = A.find(target); if (e.type !== 'file') throw new Error(`${target} is not a file chooser. Search with app_controls and find "file".`);
    if (list.length > 1 && !e.multiple) throw new Error('That file chooser takes one file.');
    const d = modal(); if (d && !d.contains(e) && !force) throw new Error(`The dialog "${title(d)}" is open. Close it first.`);
    const v = viewOf(e); if (v && v !== 'promo') window.h2aGo?.(v);
    const dt = new DataTransfer(); for (const f of list) dt.items.add(new File([take(f.key)], f.name, { type: f.type }));
    e.files = dt.files; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
  };
  A.addFiles = (list) => { window.H2A_addFiles(list.map((f) => { const data = take(f.key); return { path: f.path, size: data.length, get: async () => data }; })); return window.H2A_files().length; };
  A.files = () => (window.H2A_files?.() || []).map((f) => ({ path: f.path, size: f.size }));
  const file = (p) => { const f = window.H2A_files().find((x) => x.path === p); if (!f) throw new Error(`The app has no file "${p}".`); return f; };
  const held = new Map();
  A.fileSize = async (p) => { const f = file(p); const u = new Uint8Array(f.data || await f.get()); held.set(p, u); return u.length; };
  A.filePart = (p, from, to) => { const u = held.get(p); const s = text(u.subarray(from, to)); if (to >= u.length) held.delete(p); return s; };
  A.removeFile = (p) => {
    file(p); const q = document.getElementById('fileFilter'); const old = q.value; const type = (v) => { q.value = v; q.dispatchEvent(new Event('input', { bubbles: true })); };
    if (!q.hidden) type(p);
    const row = [...document.querySelectorAll('#fileList .file')].find((r) => r.dataset.path === p); row?.querySelector('.x')?.click(); if (!q.hidden || old) type(old);
    if (window.H2A_files().some((x) => x.path === p)) throw new Error(`"${p}" could not be removed.`);
  };

  const logText = () => { const l = document.getElementById('log'); return l ? (l.children.length ? [...l.childNodes].map((x) => x.textContent).filter((t) => t.trim()).join('\n') : l.textContent) : ''; };
  A.log = (max = 4000) => { const t = logText().trim(); return t.length > max ? `…${t.slice(-max)}` : t; };
  A.begin = () => { A.busy = true; A.links.length = 0; A.copied.length = 0; A.mark = { log: logText(), err: A.errors.length ? [...A.errors] : [] }; };
  A.end = () => {
    A.busy = false; const now = logText(); const was = A.mark?.log || ''; const fresh = now.startsWith(was) ? now.slice(was.length) : was && now.endsWith(was) ? now.slice(0, -was.length) : now === was ? '' : now.slice(-1500);
    const r = {}; const errs = A.errors.slice(A.mark?.err.length || 0); const say = fresh.trim();
    if (say) r.log = say.length > 1500 ? `…${say.slice(-1500)}` : say; if (errs.length) r.errors = errs; if (A.links.length) r.links = [...A.links]; if (A.copied.length) r.copied = [...A.copied];
    return r;
  };
  /** Waits until the page has stopped changing for a moment. */
  A.settle = async (max = 2500) => {
    let last = Date.now(); const end = last + max; // The app keeps writing the same values again; only something that is really different counts as a change.
    const same = (m) => (m.type === 'attributes' ? m.target.getAttribute(m.attributeName) === m.oldValue : m.type === 'childList' && [...m.addedNodes].map((x) => x.textContent).join('') === [...m.removedNodes].map((x) => x.textContent).join('') && m.addedNodes.length === m.removedNodes.length);
    const o = new MutationObserver((l) => { if (!l.every(same)) last = Date.now(); });
    o.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeOldValue: true, characterData: true });
    await wait(60); while (Date.now() < end && Date.now() - last < 150) await wait(40);
    o.disconnect();
  };
  A.until = async (test, ms) => { const end = Date.now() + ms; for (;;) { if (test()) return true; if (Date.now() > end) return false; await wait(80); } };
  A.shows = (t) => (modal()?.innerText || '').includes(t) || document.body.innerText.includes(t);
  A.shown = (sel) => [...document.querySelectorAll(sel)].some(shown);
  A.ready = () => Boolean(document.readyState === 'complete' && window.H2A_files && window.h2aGo && document.getElementById('buildLauncher'));
}
