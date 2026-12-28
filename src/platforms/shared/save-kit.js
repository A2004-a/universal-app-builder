/**
 * Makes "download" and "export" buttons work inside finished apps.
 *
 * Web pages save files with <a download>, blob: and data: addresses, or navigator.share(). A normal browser handles all of
 * them; the web views inside Android, Mac and iPhone apps do not:
 *  - Android loses the name of data: files, loses blob: files that the page frees at once or that its security policy
 *    guards, and has no way to share a file;
 *  - Mac and iPhone apps cannot download a packed file by its address, and keep only the last of several files;
 *  - a web app on the iPhone Home Screen has no downloads, only the share sheet.
 *
 * SaveKit.add(files) puts the script in the packed copy of an app that saves files. Apps that never do stay unchanged.
 * In a normal browser the script does nothing. The builder runs it too, for its own files (data-builder in index.html).
 */
const SaveKit = (() => {
  const FILE = 'uab-save.js';

  function runtime(builder) {
    if (window.__uabSave) return;
    const bridge = window.AndroidApp, ua = navigator.userAgent;
    const android = Boolean(bridge && typeof bridge.begin === 'function' && typeof bridge.end === 'function');
    const apple = location.protocol === 'app:'; // the Mac and iPhone programs
    const phone = android || /Android|iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const home = !android && !apple && navigator.standalone === true; // the iPhone Home Screen
    const kit = window.__uabSave = { android, apple, home, show() {} };
    if (!android && !apple && !home && !(builder && phone)) return;

    // ---------- the bytes behind blob: addresses ----------
    const blobs = new Map(), make = URL.createObjectURL, drop = URL.revokeObjectURL;
    URL.createObjectURL = function (o) { const u = make.apply(URL, arguments); if (o instanceof Blob) blobs.set(u, o); return u; };
    URL.revokeObjectURL = function (u) { blobs.delete(String(u)); return drop.apply(URL, arguments); };
    const fromData = (href) => {
      const c = href.indexOf(','), meta = href.slice(5, c).split(';'), body = href.slice(c + 1).replace(/#.*$/, '');
      const type = meta.filter((m) => !/^base64$/i.test(m.trim())).join(';') || 'text/plain';
      if (!/^base64$/i.test(meta[meta.length - 1].trim())) {
        // %xx are bytes, not always UTF-8, so decode them one by one
        const s = unescape(body.replace(/[^\x00-\x7f]+/g, encodeURIComponent));
        return new Blob([Uint8Array.from(s, (x) => x.charCodeAt(0))], { type });
      }
      const s = atob(decodeURIComponent(body).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/'));
      return new Blob([Uint8Array.from(s, (x) => x.charCodeAt(0))], { type });
    };

    // ---------- the ways to save ----------
    const click = HTMLAnchorElement.prototype.click, dispatch = EventTarget.prototype.dispatchEvent, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let own = false;
    const plain = async (blob, name) => { // the web view's own download, one file at a time
      const a = document.createElement('a'), u = make.call(URL, blob);
      a.href = u; a.download = name; a.style.display = 'none'; (document.body || document.documentElement).append(a);
      own = true; try { click.call(a); } finally { own = false; }
      a.remove(); setTimeout(() => drop.call(URL, u), 600000); // a Save window may stay open for a while
      await wait(500);
    };
    let count = 0;
    const toAndroid = async (blob, name) => {
      const id = Date.now() + '-' + (++count), size = 393216;
      try { bridge.begin(id, name, (blob.type || '').split(';')[0] || 'application/octet-stream'); } catch (e) { return plain(blob, name); } // an app built from the Android Studio project saves by itself
      try {
        for (let at = 0; at < blob.size; at += size) {
          const text = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob.slice(at, at + size)); });
          bridge.chunk(id, text.slice(text.indexOf(',') + 1));
        }
        bridge.end(id);
      } catch (e) { bridge.fail(id); throw e; }
    };
    const asFile = (blob, name) => new File([blob], name, { type: blob.type || 'application/octet-stream' });
    const share = navigator.share, can = navigator.canShare;
    const sharable = (blob, name) => { try { return !android && Boolean(share && can && can.call(navigator, { files: [asFile(blob, name)] })); } catch (e) { return false; } };
    const toSheet = async (blob, name) => {
      if (!sharable(blob, name)) return plain(blob, name);
      try { await share.call(navigator, { files: [asFile(blob, name)] }); }
      catch (e) { if (e.name !== 'AbortError') bar(blob, name); } // the sheet needs a fresh tap
    };
    const send = (blob, name) => (android ? toAndroid(blob, name) : home ? toSheet(blob, name) : plain(blob, name));
    let line = Promise.resolve();
    const save = kit.save = (blob, name) => {
      name = String(name || '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').trim() || 'download';
      // the share sheet opens only right after a tap, so nothing may come before it
      const job = home ? send(blob, name) : line.then(() => send(blob, name));
      line = job.catch((e) => console.error('Could not save ' + name, e));
      if (builder && !home) bar(blob, name);
      return job;
    };

    // ---------- a small bar with Save and Share, for phones ----------
    let box = null, timer = 0, waiting = [];
    function bar(blob, name) {
      if (home) waiting = waiting.filter((f) => f.name !== name).concat(asFile(blob, name)); // several files may wait for the same tap
      if (box) box.remove();
      clearTimeout(timer);
      const el = (tag, css, text) => { const x = document.createElement(tag); x.style.cssText = 'all:initial;box-sizing:border-box;font:500 15px/1.35 system-ui,sans-serif;color:#fff;' + css; if (text) x.textContent = text; return x; };
      const button = (text, css, run) => { const b = el('button', 'min-height:44px;padding:0 16px;border-radius:12px;cursor:pointer;' + css, text); b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); run(); }; return b; };
      box = el('div', 'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));max-width:520px;margin:0 auto;z-index:2147483647;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px;background:#14203a;border:1px solid #3a4a70;border-radius:16px;box-shadow:0 8px 30px rgba(0,0,0,.4)');
      box.id = 'uabSaved'; box.setAttribute('role', 'status');
      const label = el('span', 'flex:1 1 100%;overflow-wrap:anywhere', waiting.length > 1 ? waiting.map((f) => f.name).join(', ') : name); box.append(label);
      const strong = 'background:#2f6fed', soft = 'background:#26345a', close = () => { if (box) box.remove(); box = null; waiting = []; };
      const give = () => {
        const all = home ? waiting.slice() : [asFile(blob, name)], some = can.call(navigator, { files: all }) ? all : all.slice(0, 1);
        share.call(navigator, { files: some }).then(() => {
          if (!home) return;
          waiting = waiting.filter((f) => !some.includes(f));
          if (waiting.length) { const next = waiting.pop(); bar(next, next.name); } else close();
        }).catch(() => {}); // closed without saving: the bar stays
      };
      if (sharable(blob, name)) box.append(button(home ? 'Save or share' : 'Share', strong, give));
      if (!home) box.append(button('Save again', soft, () => { line = line.then(() => send(blob, name)).catch(() => {}); }));
      box.append(button('Close', soft, close));
      // an open dialog covers everything outside it, whatever its z-index
      const open = [...document.querySelectorAll('dialog[open]')].pop();
      (open || document.body || document.documentElement).append(box);
      if (open) { const it = box; open.addEventListener('close', () => { if (box === it) document.body.append(it); }, { once: true }); }
      if (!home) timer = setTimeout(close, 60000);
    }
    kit.show = bar;

    // ---------- links with a download name ----------
    const nameOf = (a) => { const n = a.getAttribute('download'); if (n) return n; if (!/^(https?|app):/.test(a.protocol)) return ''; try { return decodeURIComponent(a.pathname.split('/').pop()); } catch (e) { return a.pathname.split('/').pop(); } };
    const take = (e, a) => {
      if (own || e.defaultPrevented || e.__uab) return;
      const href = a.href, name = nameOf(a); let blob = null;
      e.__uab = true;
      if (/^blob:/i.test(href)) blob = blobs.get(href.split('#')[0]);
      else if (/^data:/i.test(href)) { try { blob = fromData(href); } catch (x) { /* let the web view try */ } }
      else if (a.origin === location.origin || (apple && a.protocol === 'app:' && a.host === location.host)) {
        e.preventDefault();
        fetch(href).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then((b) => save(b, name))
          .catch(() => { own = true; try { click.call(a); } finally { own = false; } });
        return;
      }
      if (blob) { e.preventDefault(); save(blob, name); }
    };
    // The page's own click code runs first, so a page that cancels the click keeps control
    window.addEventListener('click', (e) => { const t = e.target, a = t && t.closest && t.closest('a[download]'); if (a) take(e, a); });
    // A link that was never put in the page sends its click nowhere else
    const alone = (a, run) => {
      if (own || a.isConnected || !a.hasAttribute('download')) return run();
      const on = (e) => take(e, a); a.addEventListener('click', on);
      try { return run(); } finally { a.removeEventListener('click', on); }
    };
    HTMLAnchorElement.prototype.click = function () { return alone(this, () => click.call(this)); };
    HTMLAnchorElement.prototype.dispatchEvent = function (e) { return e && e.type === 'click' ? alone(this, () => dispatch.call(this, e)) : dispatch.call(this, e); };

    // ---------- navigator.share() on Android, where the web view has none ----------
    if (android && !share) {
      const files = (d) => Array.from((d && d.files) || []);
      navigator.canShare = (d) => Boolean(d && (files(d).length || d.text || d.url || d.title));
      navigator.share = async (d) => {
        if (!navigator.canShare(d)) throw new TypeError('Nothing to share');
        for (const f of files(d)) await save(f, f.name); // Android apps save shared files in Downloads
        const text = [d.text, d.url].filter(Boolean).join('\n');
        if (!files(d).length) bridge.share(d.title || '', text);
      };
    }
  }

  const SCRIPT = `/* Universal App Builder: makes saving and sharing files work inside this app */\n(${runtime})(false);\n`;
  const SAVES = /\bdownload\b|\bmsSaveBlob\b|\bsaveAs\s*\(|\bnavigator\s*(?:\?\.|\.)\s*(?:share|canShare)\b/;

  /** Returns the files with the script added to every page, or the same list when the app never saves files. */
  function add(files) {
    const td = new TextDecoder(), te = new TextEncoder(), page = /\.html?$/i;
    if (files.some((f) => f.path === FILE)) return files;
    if (!files.some((f) => /\.(?:html?|[mc]?js)$/i.test(f.path) && SAVES.test(td.decode(f.data)))) return files;
    const out = files.map((f) => {
      if (!page.test(f.path)) return f;
      const html = td.decode(f.data);
      if (/platforms\/shared\/save-kit\.js/.test(html)) return f; // the builder itself
      const tag = `<script src="${'../'.repeat(f.path.split('/').length - 1)}${FILE}"></script>`;
      // First in the page: before its own scripts, its security policy and its <base>
      const m = /<head(?:\s[^>]*)?>/i.exec(html) || /<html(?:\s[^>]*)?>/i.exec(html) || /^\s*<!doctype[^>]*>/i.exec(html);
      const at = m ? m.index + m[0].length : 0;
      return { ...f, data: te.encode(html.slice(0, at) + tag + html.slice(at)) };
    });
    out.push({ path: FILE, data: te.encode(SCRIPT) });
    return out;
  }

  if (typeof document !== 'undefined' && document.currentScript && document.currentScript.dataset.builder !== undefined) runtime(true);
  return { add, FILE, SCRIPT };
})();
