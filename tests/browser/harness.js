/* Drives the real page: records errors, saved files, copied text, opened links and file pickers. Load before the test files. */
(() => {
  const H = { errors: [], saved: [], copied: [], opened: [], picked: [], asked: [], toasts: [] };
  addEventListener('error', (e) => { if (e.message) H.errors.push(`${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`); });
  addEventListener('unhandledrejection', (e) => H.errors.push(`rejected: ${e.reason?.message || e.reason}`));
  const ce = console.error; console.error = (...a) => { H.errors.push('console: ' + a.map((x) => x?.message || String(x)).join(' ').slice(0, 200)); ce(...a); };
  const click = HTMLAnchorElement.prototype.click;
  const grab = (a) => { const it = { name: a.download || a.href.split('/').pop(), data: null }; it.ready = fetch(a.href).then((r) => r.arrayBuffer()).then((b) => { it.data = new Uint8Array(b); }).catch((e) => { it.error = String(e); }); H.saved.push(it); };
  HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) return grab(this); if (/^https?:|^mailto:/.test(this.href) && this.origin !== location.origin) { H.opened.push(this.href); return undefined; } return click.call(this); };
  document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'); if (!a) return; if (a.hasAttribute('download')) { e.preventDefault(); grab(a); } else if (/^(https?|mailto):/.test(a.href) && a.origin !== location.origin) { e.preventDefault(); H.opened.push(a.href); } }, true);
  const ic = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file') { H.picked.push(this.id || this.accept); return undefined; } return ic.call(this); };
  window.open = (u) => { H.opened.push(String(u)); return null; }; window.print = () => H.opened.push('print');
  window.alert = (m) => { H.asked.push('alert: ' + m); }; window.confirm = (m) => { H.asked.push('confirm: ' + m); return true; }; window.prompt = (m, d) => { H.asked.push('prompt: ' + m); return d || 'test'; };
  const clip = { writeText: async (t) => { H.copied.push(String(t)); }, readText: async () => H.copied.at(-1) || '', write: async () => { H.copied.push('[item]'); } };
  try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clip }); } catch { /* read-only here */ }
  try { delete window.showSaveFilePicker; window.showSaveFilePicker = undefined; } catch { /* ignore */ }
  H.wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  H.until = async (fn, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return null; await H.wait(60); } };
  H.$ = (id) => document.getElementById(id);
  H.text = (id) => (H.$(id)?.textContent || '').replace(/\s+/g, ' ').trim();
  H.set = (id, v) => { const e = H.$(id); if (e.type === 'checkbox') { if (e.checked !== v) e.click(); return; } e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  H.give = (id, files) => { const dt = new DataTransfer(); for (const [name, data, type] of files) dt.items.add(new File([data], name, { type: type || '' })); const e = H.$(id); e.files = dt.files; e.dispatchEvent(new Event('change', { bubbles: true })); };
  H.saves = async (fn, n = 1, ms = 20000) => { const at = H.saved.length; await fn(); await H.until(() => H.saved.length >= at + n, ms); const got = H.saved.slice(at); await Promise.all(got.map((g) => g.ready)); return got; };
  window.__H = H;
})();
