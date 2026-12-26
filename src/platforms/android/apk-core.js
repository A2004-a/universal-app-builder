
/* ===== APK build engine: AXML, resources.arsc, ZIP, X.509, APK Signature Scheme v2 ===== */
const ApkCore = (() => {
  const te = new TextEncoder();

  // ---------- byte helpers ----------
  class Buf {
    constructor() { this.parts = []; this.len = 0; }
    u8(v) { return this.bytes(Uint8Array.of(v & 255)); }
    u16(v) { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v, true); return this.bytes(b); }
    u32(v) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); return this.bytes(b); }
    i32(v) { const b = new Uint8Array(4); new DataView(b.buffer).setInt32(0, v, true); return this.bytes(b); }
    u64(v) { this.u32(v % 4294967296); return this.u32(Math.floor(v / 4294967296)); }
    bytes(b) { this.parts.push(b); this.len += b.length; return this; }
    out() { return concat(this.parts); }
  }
  function concat(arrs) {
    let n = 0; for (const a of arrs) n += a.length;
    const o = new Uint8Array(n); let p = 0;
    for (const a of arrs) { o.set(a, p); p += a.length; }
    return o;
  }

  // ---------- CRC32 ----------
  const CRC = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[i] = c >>> 0; }
  // v1.4.5 step 6: checksum reads 8 bytes per round (slice-by-8); same result as the one-byte-at-a-time version, about 3x faster on large files
  const CRC8 = (() => { const t = new Uint32Array(2048); t.set(CRC); for (let i = 0; i < 256; i++) { let c = CRC[i]; for (let k = 1; k < 8; k++) { c = CRC[c & 255] ^ (c >>> 8); t[k * 256 + i] = c >>> 0; } } return t; })();
  function crc32(d) {
    let c = 0xffffffff, i = 0; const n = d.length, e8 = n - (n & 7), T = CRC8;
    for (; i < e8; i += 8) {
      const a = (c ^ (d[i] | d[i + 1] << 8 | d[i + 2] << 16 | d[i + 3] << 24)) >>> 0;
      c = T[1792 + (a & 255)] ^ T[1536 + ((a >>> 8) & 255)] ^ T[1280 + ((a >>> 16) & 255)] ^ T[1024 + (a >>> 24)] ^ T[768 + d[i + 4]] ^ T[512 + d[i + 5]] ^ T[256 + d[i + 6]] ^ T[d[i + 7]];
    }
    for (; i < n; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  async function streamThrough(data, stream) {
    const w = stream.writable.getWriter(); // feeds the compressor directly: no temporary Blob per file
    w.write(data).catch(() => {}); w.close().catch(() => {});
    return new Uint8Array(await new Response(stream.readable).arrayBuffer());
  }
  const canDeflate = typeof CompressionStream !== 'undefined';
  const deflateRaw = d => streamThrough(d, new CompressionStream('deflate-raw'));
  async function inflateBounded(data, max) { // v1.8.3: stops unpacking as soon as a file grows past the size the ZIP says it has (zip bombs)
    const rd = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; if (got > max) { try { await rd.cancel(); } catch {} throw new Error('bigger than declared'); } parts.push(value); }
    const out = new Uint8Array(got); let o = 0; for (const x of parts) { out.set(x, o); o += x.length; } return out;
  }

  // ---------- String pool (UTF-16) ----------
  function stringPool(strings) {
    const offs = [], data = new Buf();
    for (const s of strings) {
      offs.push(data.len);
      if (s.length > 0x7fff) throw new Error('string too long');
      data.u16(s.length);
      for (let i = 0; i < s.length; i++) data.u16(s.charCodeAt(i));
      data.u16(0);
    }
    while (data.len % 4) data.u8(0);
    const hdr = 28, start = hdr + 4 * strings.length;
    const b = new Buf();
    b.u16(0x0001).u16(hdr).u32(start + data.len).u32(strings.length).u32(0).u32(0).u32(start).u32(0);
    offs.forEach(o => b.u32(o));
    b.bytes(data.out());
    return b.out();
  }

  // ---------- Binary XML (AndroidManifest.xml) ----------
  const ANDROID_NS = 'http://schemas.android.com/apk/res/android';
  const ATTR_IDS = {
    theme: 0x01010000, label: 0x01010001, icon: 0x01010002, name: 0x01010003, drawable: 0x01010199, exported: 0x01010010,
    screenOrientation: 0x0101001e, configChanges: 0x0101001f, minSdkVersion: 0x0101020c,
    versionCode: 0x0101021b, versionName: 0x0101021c, targetSdkVersion: 0x01010270,
    allowBackup: 0x01010280, required: 0x0101028e, enableOnBackInvokedCallback: 0x0101066c, hardwareAccelerated: 0x010102d3, usesCleartextTraffic: 0x010104ec,
  };
  const T_REF = 0x01, T_STR = 0x03, T_DEC = 0x10, T_HEX = 0x11, T_BOOL = 0x12;

  // node: {tag, attrs:[[name, type, value, android?]], children:[]}
  function encodeAxml(root) {
    const attrNames = [], others = [];
    const walk = n => {
      for (const [name, , , isAndroid] of n.attrs) {
        if (isAndroid !== false) { if (!attrNames.includes(name)) attrNames.push(name); }
      }
      n.children.forEach(walk);
    };
    walk(root);
    attrNames.sort((a, b) => ATTR_IDS[a] - ATTR_IDS[b]);
    const pool = [...attrNames];
    const idx = s => { let i = pool.indexOf(s); if (i < 0) { pool.push(s); i = pool.length - 1; } return i; };
    idx('android'); idx(ANDROID_NS);
    const body = new Buf();
    const elem = n => {
      const attrs = n.attrs.map(([name, type, value, isAndroid]) => {
        const andr = isAndroid !== false;
        let raw = -1, data;
        if (type === T_STR) { raw = idx(String(value)); data = raw; }
        else if (type === T_BOOL) data = value ? 0xffffffff : 0;
        else data = value >>> 0;
        return { ns: andr ? idx(ANDROID_NS) : -1, name: andr ? pool.indexOf(name) : idx(name), raw, type, data, id: andr ? ATTR_IDS[name] : 0xffffffff };
      }).sort((a, b) => a.id - b.id);
      const nameIdx = idx(n.tag);
      body.u16(0x0102).u16(16).u32(36 + 20 * attrs.length).u32(1).i32(-1);
      body.i32(-1).u32(nameIdx).u16(20).u16(20).u16(attrs.length).u16(0).u16(0).u16(0);
      for (const a of attrs) body.i32(a.ns).u32(a.name).i32(a.raw).u16(8).u8(0).u8(a.type).u32(a.data);
      n.children.forEach(elem);
      body.u16(0x0103).u16(16).u32(24).u32(1).i32(-1).i32(-1).u32(nameIdx);
    };
    const nsChunk = type => { const b = new Buf(); b.u16(type).u16(16).u32(24).u32(1).i32(-1).u32(idx('android')).u32(idx(ANDROID_NS)); return b.out(); };
    const nsStart = nsChunk(0x0100);
    elem(root);
    const nsEnd = nsChunk(0x0101);
    for (const a of attrNames) if (!ATTR_IDS[a]) throw new Error('unknown attr ' + a);
    const sp = stringPool(pool);
    const rm = new Buf(); rm.u16(0x0180).u16(8).u32(8 + 4 * attrNames.length); attrNames.forEach(a => rm.u32(ATTR_IDS[a]));
    const inner = concat([sp, rm.out(), nsStart, body.out(), nsEnd]);
    const h = new Buf(); h.u16(0x0003).u16(8).u32(8 + inner.length);
    return concat([h.out(), inner]);
  }

  function manifestTree(o) {
    const E = (tag, attrs, children = []) => ({ tag, attrs, children });
    const actAttrs = [
      ['name', T_STR, o.fullscreen ? 'com.amiyo.webapk.FullActivity' : 'com.amiyo.webapk.MainActivity'],
      ['exported', T_BOOL, true],
      ['configChanges', T_HEX, 0x40003ff4],
    ];
    if (o.screenOrientation >= 0) actAttrs.push(['screenOrientation', T_DEC, o.screenOrientation]);
    const appAttrs = [
      ['label', T_STR, o.appName],
      ['allowBackup', T_BOOL, false],
      ['hardwareAccelerated', T_BOOL, true],
      ['usesCleartextTraffic', T_BOOL, o.permissions.includes('android.permission.INTERNET') && o.cleartext !== false],
    ];
    if (o.hasIcon) appAttrs.push(['icon', T_REF, 0x7f010000]);
    if (o.bars && o.hasIcon) appAttrs.push(['theme', T_REF, 0x7f020000]); // the style lives in resources.arsc next to the icon
    // Android 16 stops calling onBackPressed() for apps that target API 36, and the built-in classes.dex still uses it, so Back would close the app instead of going back in the page. This documented opt-out keeps the old behaviour.
    if ((o.targetSdk || 34) >= 36) appAttrs.push(['enableOnBackInvokedCallback', T_BOOL, false]);
    // Keep the APK target at 34. The built-in classes.dex does not pad for system bars, and Android 15+ forces edge-to-edge for target 35+, which would hide app content under the bars. The Play project source handles insets, so it can target 36.
    const children = [E('uses-sdk', [['minSdkVersion', T_DEC, 24], ['targetSdkVersion', T_DEC, o.targetSdk || 34]])];
    for (const p of o.permissions) children.push(E('uses-permission', [['name', T_STR, p]]));
    // without these, a store treats the hardware behind a permission as required and hides the app from devices that lack it
    for (const [perm, names] of [['CAMERA', ['camera']], ['RECORD_AUDIO', ['microphone']], ['ACCESS_FINE_LOCATION', ['location', 'location.gps']]])
      if (o.permissions.includes('android.permission.' + perm)) for (const n of names) children.push(E('uses-feature', [['name', T_STR, 'android.hardware.' + n], ['required', T_BOOL, false]]));
    children.push(E('application', appAttrs, [
      E('activity', actAttrs, [E('intent-filter', [], [
        E('action', [['name', T_STR, 'android.intent.action.MAIN']]),
        E('category', [['name', T_STR, 'android.intent.category.LAUNCHER']]),
      ])]),
    ]));
    return E('manifest', [
      ['versionCode', T_DEC, o.versionCode], ['versionName', T_STR, o.versionName],
      ['package', T_STR, o.packageName, false],
    ], children);
  }
  const buildManifest = o => encodeAxml(manifestTree(o));

  // ---------- Protobuf XML (base/manifest/AndroidManifest.xml inside an .aab) ----------
  const pbv = n => { const o = []; n = Number(n); while (n > 127) { o.push((n % 128) | 128); n = Math.floor(n / 128); } o.push(n); return o; };
  const pbLen = (f, b) => concat([Uint8Array.from([...pbv(f * 8 + 2), ...pbv(b.length)]), b]);
  const pbStr = (f, t) => pbLen(f, te.encode(t));
  const pbInt = (f, n) => Uint8Array.from([...pbv(f * 8), ...pbv(n)]);
  function buildManifestPb(o) { return xmlPb(manifestTree(o)); }
  function xmlPb(tree) {
    const attr = ([name, type, value, android]) => {
      const ns = android !== false, parts = [];
      if (ns) parts.push(pbStr(1, ANDROID_NS));
      parts.push(pbStr(2, name));
      const ref = value === 0x7f010001 ? 'drawable/icon_layer' : value === 0x0106000d ? 'android:color/transparent' : 'drawable/icon';
      const text = type === T_HEX ? '0x' + Number(value).toString(16) : type === T_REF ? '@' + ref : String(value);
      parts.push(pbStr(3, text));
      if (ns && ATTR_IDS[name]) parts.push(pbInt(5, ATTR_IDS[name]));
      if (type === T_REF) parts.push(pbLen(6, pbLen(1, concat([pbStr(3, ref), pbInt(2, value)]))));       // Item.ref = Reference{id, name}
      else if (type === T_DEC) parts.push(pbLen(6, pbLen(7, pbInt(6, value))));                                       // Item.prim.int_decimal_value
      else if (type === T_HEX) parts.push(pbLen(6, pbLen(7, pbInt(7, value))));                                       // Item.prim.int_hexadecimal_value
      else if (type === T_BOOL) parts.push(pbLen(6, pbLen(7, pbInt(8, value ? 1 : 0))));                              // Item.prim.boolean_value
      return concat(parts);
    };
    const node = (n, root) => {
      const parts = [];
      if (root) parts.push(pbLen(1, concat([pbStr(1, 'android'), pbStr(2, ANDROID_NS)])));                           // namespace_declaration
      parts.push(pbStr(3, n.tag));
      for (const a of n.attrs) parts.push(pbLen(4, attr(a)));
      for (const c of n.children) parts.push(pbLen(5, node(c, false)));
      return pbLen(1, concat(parts));                                                                                 // XmlNode.element
    };
    return node(tree, true);
  }

  // ---------- resources.arsc with one drawable: 0x7f010000 -> res/drawable/icon.png ----------
  // With layer = true (adaptive icon): 0x7f010000 is the PNG up to Android 7 and an XML icon from Android 8, and 0x7f010001 is its full-size picture
  const ICON_XML = 'res/drawable-anydpi-v26/icon.xml', ICON_LAYER = 'res/drawable-nodpi/icon_layer.png';
  const adaptiveTree = () => ({ tag: 'adaptive-icon', attrs: [], children: [
    { tag: 'background', attrs: [['drawable', T_REF, 0x7f010001]], children: [] },
    { tag: 'foreground', attrs: [['drawable', T_REF, 0x0106000d]], children: [] }] }); // @android:color/transparent
  function buildArsc(pkgName, iconPath, bars, layer) {
    const values = stringPool(layer ? [iconPath, ICON_XML, ICON_LAYER] : [iconPath]);
    const typeStrings = stringPool(bars ? ['drawable', 'style'] : ['drawable']);
    const keys = layer ? ['icon', 'icon_layer'] : ['icon'], styleKey = keys.length;
    const keyStrings = stringPool(bars ? [...keys, 'AppTheme'] : keys);
    const n = keys.length, spec = new Buf(); spec.u16(0x0202).u16(16).u32(16 + 4 * n).u8(1).u8(0).u16(0).u32(n);
    if (layer) spec.u32(0x0500).u32(0x0100); else spec.u32(0); // what differs between versions: density, SDK version
    const CONFIG = 64, entriesStart = 20 + CONFIG + 4;
    // one chunk per configuration; refs maps entry number -> string number
    const typeChunk = (density, sdk, refs) => {
      const c = new Uint8Array(CONFIG), v = new DataView(c.buffer); v.setUint32(0, CONFIG, true); v.setUint16(14, density, true); v.setUint16(24, sdk, true);
      const t = new Buf(), start = 20 + CONFIG + 4 * n, used = Object.keys(refs).length;
      t.u16(0x0201).u16(20 + CONFIG).u32(start + 16 * used).u8(1).u8(0).u16(0).u32(n).u32(start).bytes(c);
      for (let i = 0, o = 0; i < n; i++) { if (i in refs) { t.u32(o); o += 16; } else t.u32(0xffffffff); }
      for (let i = 0; i < n; i++) if (i in refs) t.u16(8).u16(0).u32(i).u16(8).u8(0).u8(T_STR).u32(refs[i]);
      return t.out();
    };
    const typ = concat(layer ? [typeChunk(0, 0, { 0: 0 }), typeChunk(0xfffe, 26, { 0: 1 }), typeChunk(0xffff, 0, { 1: 2 })] : [typeChunk(0, 0, { 0: 0 })]);
    const cfg = new Uint8Array(CONFIG); new DataView(cfg.buffer).setUint32(0, CONFIG, true);
    // Optional style 0x7f020000: parent Theme.DeviceDefault.Light.NoActionBar plus the two bar colours.
    // Light colours also ask for dark icons, so the clock and buttons stay visible. Items are in attribute-id order.
    let style = new Uint8Array(0);
    if (bars) {
      const argb = h => (0xff000000 | parseInt(h.slice(1), 16)) >>> 0;
      const light = h => { const n = parseInt(h.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255) > 150; };
      const items = [
        ...(bars.bg ? [[0x01010054, 0x1c, argb(bars.bg)]] : []),
        [0x01010450, 0x12, 0xffffffff], [0x01010451, 0x1c, argb(bars.status)], [0x01010452, 0x1c, argb(bars.nav)],
        [0x010104e0, 0x12, light(bars.status) ? 0xffffffff : 0], [0x0101056c, 0x12, light(bars.nav) ? 0xffffffff : 0]];
      const sp = new Buf(); sp.u16(0x0202).u16(16).u32(20).u8(2).u8(0).u16(0).u32(1).u32(0);
      const st = new Buf(); st.u16(0x0201).u16(20 + CONFIG).u32(entriesStart + 16 + 12 * items.length).u8(2).u8(0).u16(0).u32(1).u32(entriesStart);
      st.bytes(cfg).u32(0).u16(16).u16(1).u32(styleKey).u32(0x0103012c).u32(items.length);
      for (const [name, type, value] of items) st.u32(name).u16(8).u8(0).u8(type).u32(value);
      style = concat([sp.out(), st.out()]);
    }
    const pkgHdr = 288;
    const name = new Uint8Array(256);
    for (let i = 0; i < Math.min(pkgName.length, 127); i++) { name[2 * i] = pkgName.charCodeAt(i) & 255; name[2 * i + 1] = pkgName.charCodeAt(i) >> 8; }
    const typeStrOff = pkgHdr, keyStrOff = pkgHdr + typeStrings.length;
    const pkgBody = concat([typeStrings, keyStrings, spec.out(), typ, style]);
    const pkg = new Buf();
    pkg.u16(0x0200).u16(pkgHdr).u32(pkgHdr + pkgBody.length).u32(0x7f).bytes(name)
      .u32(typeStrOff).u32(bars ? 2 : 1).u32(keyStrOff).u32(bars ? 2 : 1).u32(0).bytes(pkgBody);
    const pkgBytes = pkg.out();
    const t = new Buf(); t.u16(0x0002).u16(12).u32(12 + values.length + pkgBytes.length).u32(1).bytes(values).bytes(pkgBytes);
    return t.out();
  }

  // ---------- ZIP ----------
  const hook = { stop() {}, prog() {} }; // the page sets these: stop() throws to cancel a build, prog(done, total) moves the progress bar
  const yieldUi = () => new Promise(r => setTimeout(r, 0));
  async function buildZip(entries) {
    // entries: {name, data:Uint8Array, store?:bool}
    // The classic ZIP format (used by APKs) stores the file count in 16 bits and sizes in 32 bits; beyond that it would be silently corrupted
    if (entries.length > 65535) throw new Error('Too many files (' + entries.length + '). An APK or ZIP can hold at most 65,535. Remove folders such as node_modules, or put the files in fewer, larger ones.');
    const local = [], central = [];
    let offset = 0;
    const wanted = e => !e.store && canDeflate && e.data.length > 64;
    let zi = 0, base = 0, packed = [], shown = 0;
    for (const e of entries) {
      hook.stop();
      // compress 32 files at a time (output order is unchanged); let the screen update about 20 times a second
      if (zi >= base + packed.length) { // a batch is at most 32 files and about 8 MB, so big files do not fill the memory
        let end = zi, bytes = 0;
        while (end < entries.length && end - zi < 32 && (end === zi || bytes + entries[end].data.length <= 8388608)) bytes += entries[end++].data.length;
        base = zi; packed = await Promise.all(entries.slice(zi, end).map(x => wanted(x) ? deflateRaw(x.data) : null));
      }
      if (zi % 32 === 0 || Date.now() - shown > 50) { hook.prog(zi, entries.length); await yieldUi(); shown = Date.now(); }
      const ready = packed[zi - base]; zi++;
      if (e.data.length >= 0xffffffff || offset >= 0xffffffff) throw new Error('"' + e.name + '" or the total size is over 4 GB, which this format cannot hold.');
      const nameB = te.encode(e.name);
      const crc = crc32(e.data);
      let method = 0, comp = e.data;
      if (ready) {
        const d = ready;
        if (d.length < e.data.length) { method = 8; comp = d; }
      }
      let extra = new Uint8Array(0);
      if (method === 0) { // align stored data to 4 bytes (required for resources.arsc on Android 11+)
        // Bare zero padding is not a legal extra field: macOS (ditto, Finder) refuses the whole archive. This is
        // the alignment field Android's own signer writes: ID 0xD935, length, alignment, then the padding.
        const dataStart = offset + 30 + nameB.length;
        if (dataStart % 4) {
          const pad = (4 - ((dataStart + 6) % 4)) % 4;
          extra = new Uint8Array(6 + pad); extra.set([0x35, 0xd9, 2 + pad, 0, 4, 0]);
        }
      }
      const h = new Buf();
      h.u32(0x04034b50).u16(20).u16(0x0800).u16(method).u16(0).u16(0x21).u32(crc).u32(comp.length).u32(e.data.length)
        .u16(nameB.length).u16(extra.length).bytes(nameB).bytes(extra);
      const lh = h.out(); local.push(lh, comp);
      const c = new Buf();
      c.u32(0x02014b50).u16(e.mode ? 0x314 : 20).u16(20).u16(0x0800).u16(method).u16(0).u16(0x21).u32(crc).u32(comp.length).u32(e.data.length)
        .u16(nameB.length).u16(0).u16(0).u16(0).u16(0).u32(e.mode ? (((0o100000 | e.mode) << 16) >>> 0) : 0).u32(offset).bytes(nameB);
      central.push(c.out());
      offset += lh.length + comp.length;
    }
    const cd = concat(central);
    const eocd = new Buf();
    eocd.u32(0x06054b50).u16(0).u16(0).u16(entries.length).u16(entries.length).u32(cd.length).u32(offset).u16(0);
    // one buffer with spare room at the end, so signing can add its block, the directory and the end record in place (no second full copy)
    let n = 0; for (const a of local) n += a.length;
    const buf = new Uint8Array(n + cd.length + 22 + 65536); let w = 0;
    for (const a of local) { buf.set(a, w); w += a.length; }
    local.length = 0;
    return { body: buf.subarray(0, n), buf, cd, eocd: eocd.out() };
  }

  async function readZip(buf, each) { // with each(entry), entries are handed over one at a time and not kept (low memory)
    const u = new Uint8Array(buf), dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
    let e = u.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Not a valid ZIP file');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    const out = [], td = new TextDecoder(); let total = 0;
    for (let i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Bad ZIP central directory');
      const method = dv.getUint16(p + 10, true), want = dv.getUint32(p + 16, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
      if (dv.getUint16(p + 8, true) & 1) throw new Error('This ZIP is password-protected. Unzip it first and add the folder instead.');
      if (csize === 0xffffffff || usize === 0xffffffff) throw new Error('ZIP64 archives are not supported. Add the files or folder instead.');
      if ((total += usize) > 1.5e9) throw new Error('This ZIP expands to more than ~1.5 GB, which is too large for a browser.');
      const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      const lo = dv.getUint32(p + 42, true);
      const name = td.decode(u.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (name.endsWith('/')) continue;
      const lnl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true);
      const raw = u.subarray(lo + 30 + lnl + lxl, lo + 30 + lnl + lxl + csize);
      let data;
      if (method === 0) data = each ? raw : raw.slice();
      else if (method === 8) { try { data = await inflateBounded(raw, usize); } catch { throw new Error('"' + name + '" inside the ZIP is damaged and cannot be unpacked. Download or copy the ZIP again.'); } }
      else throw new Error('Unsupported compression in ' + name);
      // A damaged download or transfer shows up as a checksum mismatch; without this check the broken file would be added silently
      if (crc32(data) !== want) throw new Error('"' + name + '" inside the ZIP is damaged (checksum does not match). Download or copy the ZIP again.');
      if (each) await each({ path: name, data }); else out.push({ path: name, data });
    }
    return out;
  }

  // ---------- DER / X.509 ----------
  function derLen(n) {
    if (n < 128) return [n];
    const b = []; while (n) { b.unshift(n & 255); n = Math.floor(n / 256); }
    return [0x80 | b.length, ...b];
  }
  const tlv = (tag, content) => concat([Uint8Array.of(tag, ...derLen(content.length)), content]);
  const seq = (...xs) => tlv(0x30, concat(xs));
  const set = (...xs) => tlv(0x31, concat(xs));
  function oid(s) {
    const p = s.split('.').map(Number), out = [40 * p[0] + p[1]];
    for (const v of p.slice(2)) { const b = []; let x = v; b.unshift(x & 127); x >>>= 7; while (x) { b.unshift(0x80 | (x & 127)); x >>>= 7; } out.push(...b); }
    return tlv(0x06, Uint8Array.from(out));
  }
  const der = {
    int: bytes => { if (bytes[0] & 0x80) bytes = concat([Uint8Array.of(0), bytes]); return tlv(0x02, bytes); },
    utf8: s => tlv(0x0c, te.encode(s)),
    time: d => {
      const pad = (n, w = 2) => String(n).padStart(w, '0');
      const body = pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
      const y = d.getUTCFullYear();
      return y < 2050 ? tlv(0x17, te.encode(pad(y % 100) + body)) : tlv(0x18, te.encode(pad(y, 4) + body));
    },
  };
  const RSA_ALG = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

  async function generateKey(commonName) {
    const kp = await crypto.subtle.generateKey({ ...RSA_ALG, modulusLength: 2048, publicExponent: Uint8Array.of(1, 0, 1) }, true, ['sign', 'verify']);
    const spki = new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey));
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey));
    const serial = crypto.getRandomValues(new Uint8Array(8)); serial[0] = (serial[0] & 0x7f) | 0x01;
    const algId = seq(oid('1.2.840.113549.1.1.11'), Uint8Array.of(5, 0));
    const nameDer = seq(set(seq(oid('2.5.4.3'), der.utf8(commonName))), set(seq(oid('2.5.4.10'), der.utf8('Universal App Builder'))));
    const now = new Date(), later = new Date(now); later.setUTCFullYear(now.getUTCFullYear() + 30);
    const tbs = seq(tlv(0xa0, der.int(Uint8Array.of(2))), der.int(serial), algId, nameDer, seq(der.time(now), der.time(later)), nameDer, spki);
    const sig = new Uint8Array(await crypto.subtle.sign(RSA_ALG, kp.privateKey, tbs));
    const cert = seq(tbs, algId, tlv(0x03, concat([Uint8Array.of(0), sig])));
    return { pkcs8, spki, cert, cn: commonName, created: now.toISOString() };
  }

  // ---------- APK Signature Scheme v2 ----------
  const lp = b => { const x = new Buf(); x.u32(b.length).bytes(b); return x.out(); };
  async function sha256(b) { return new Uint8Array(await crypto.subtle.digest('SHA-256', b)); }

  async function contentDigest(sections) {
    const digests = [];
    for (const s of sections) {
      for (let i = 0; i < s.length; i += 1048576) {
        const chunk = s.subarray(i, Math.min(i + 1048576, s.length));
        const pre = new Buf(); pre.u8(0xa5).u32(chunk.length);
        digests.push(await sha256(concat([pre.out(), chunk])));
      }
    }
    const top = new Buf(); top.u8(0x5a).u32(digests.length);
    return sha256(concat([top.out(), ...digests]));
  }

  async function signV2(zip, key) {
    const { body, cd, eocd } = zip;
    const digest = await contentDigest([body, cd, eocd]);
    const ALG = 0x0103; // RSASSA-PKCS1-v1_5 with SHA2-256
    const digestEntry = new Buf(); digestEntry.u32(ALG).bytes(lp(digest));
    const signedData = concat([lp(lp(digestEntry.out())), lp(lp(key.cert)), lp(new Uint8Array(0))]);
    const priv = await crypto.subtle.importKey('pkcs8', key.pkcs8, RSA_ALG, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign(RSA_ALG, priv, signedData));
    const sigEntry = new Buf(); sigEntry.u32(ALG).bytes(lp(sig));
    const signer = concat([lp(signedData), lp(lp(sigEntry.out())), lp(key.spki)]);
    const value = lp(lp(signer));
    const pair = new Buf(); pair.u64(4 + value.length).u32(0x7109871a).bytes(value);
    const pairs = pair.out();
    const blockSize = pairs.length + 8 + 16;
    const block = new Buf(); block.u64(blockSize).bytes(pairs).u64(blockSize).bytes(te.encode('APK Sig Block 42'));
    const blockBytes = block.out();
    const newEocd = eocd.slice();
    new DataView(newEocd.buffer).setUint32(16, body.length + blockBytes.length, true);
    if (zip.buf && body.byteOffset === 0 && body.length + blockBytes.length + cd.length + newEocd.length <= zip.buf.length) {
      let w = body.length; zip.buf.set(blockBytes, w); w += blockBytes.length; zip.buf.set(cd, w); w += cd.length; zip.buf.set(newEocd, w); w += newEocd.length;
      return zip.buf.subarray(0, w);
    }
    return concat([body, blockBytes, cd, newEocd]);
  }

  // ---------- verify a finished APK: signing block, digest and signature ----------
  async function verifyApk(apk, key) {
    const dv = new DataView(apk.buffer, apk.byteOffset, apk.byteLength), eo = apk.length - 22;
    if (dv.getUint32(eo, true) !== 0x06054b50) throw new Error('end of ZIP not found');
    const cdSize = dv.getUint32(eo + 12, true), cdOff = dv.getUint32(eo + 16, true);
    if (new TextDecoder().decode(apk.subarray(cdOff - 16, cdOff)) !== 'APK Sig Block 42') throw new Error('signing block missing');
    const size = dv.getUint32(cdOff - 24, true), start = cdOff - size - 8;
    if (dv.getUint32(start, true) !== size) throw new Error('signing block damaged');
    const eocd = apk.slice(eo); new DataView(eocd.buffer).setUint32(16, start, true);
    const digest = await contentDigest([apk.subarray(0, start), apk.subarray(cdOff, cdOff + cdSize), eocd]);
    const p = start + 8 + 12 + 8, sdLen = dv.getUint32(p, true), signedData = apk.subarray(p + 4, p + 4 + sdLen);
    const q = p + 4 + sdLen + 12, sig = apk.subarray(q + 4, q + 4 + dv.getUint32(q, true));
    if (!signedData.subarray(16, 48).every((b, i) => b === digest[i])) throw new Error('content does not match its signed digest');
    const vk = await crypto.subtle.importKey('spki', key.spki, RSA_ALG, false, ['verify']);
    if (!await crypto.subtle.verify(RSA_ALG, vk, sig, signedData)) throw new Error('signature is not valid');
    return true;
  }

  // ---------- full build ----------
  // opts: {appName, packageName, versionName, versionCode, screenOrientation, fullscreen, permissions[], iconPng?, files:[{path,data}], dex}
  // ---------- JAR (v1) signing, the signature Google Play expects on an .aab ----------
  async function signJar(entries, key) {
    const CRLF = '\r\n', b64s = u => btoa(String.fromCharCode(...u));
    const wrap = line => { let out = '', cur = '', n = 0; for (const ch of line) { const l = te.encode(ch).length; if (n + l > 72) { out += cur + CRLF; cur = ' '; n = 1; } cur += ch; n += l; } return out + cur + CRLF; };
    let mf = 'Manifest-Version: 1.0' + CRLF + 'Created-By: Universal App Builder' + CRLF + CRLF; const secs = [];
    for (const e of entries) { const sec = wrap('Name: ' + e.name) + 'SHA-256-Digest: ' + b64s(await sha256(e.data)) + CRLF + CRLF; secs.push(sec); mf += sec; }
    const mfB = te.encode(mf);
    let sf = 'Signature-Version: 1.0' + CRLF + 'Created-By: Universal App Builder' + CRLF + 'SHA-256-Digest-Manifest: ' + b64s(await sha256(mfB)) + CRLF + CRLF;
    for (let i = 0; i < entries.length; i++) sf += wrap('Name: ' + entries[i].name) + 'SHA-256-Digest: ' + b64s(await sha256(te.encode(secs[i]))) + CRLF + CRLF;
    const sfB = te.encode(sf);
    const rd = (b, p) => { let l = b[p + 1], h = 2; if (l & 0x80) { const n = l & 127; l = 0; for (let i = 0; i < n; i++) l = l * 256 + b[p + 2 + i]; h = 2 + n; } return { s: p, e: p + h + l, c: p + h }; };
    const top = rd(key.cert, 0), tbs = rd(key.cert, top.c), ver = rd(key.cert, tbs.c), ser = rd(key.cert, ver.e), alg = rd(key.cert, ser.e), iss = rd(key.cert, alg.e);
    const issuerAndSerial = seq(key.cert.subarray(iss.s, iss.e), key.cert.subarray(ser.s, ser.e));
    const pk = await crypto.subtle.importKey('pkcs8', key.pkcs8, RSA_ALG, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign(RSA_ALG, pk, sfB));
    const sha = seq(oid('2.16.840.1.101.3.4.2.1'), Uint8Array.of(5, 0));
    const signerInfo = seq(der.int(Uint8Array.of(1)), issuerAndSerial, sha, seq(oid('1.2.840.113549.1.1.1'), Uint8Array.of(5, 0)), tlv(0x04, sig));
    const signedData = seq(der.int(Uint8Array.of(1)), set(sha), seq(oid('1.2.840.113549.1.7.1')), tlv(0xa0, key.cert), set(signerInfo));
    const rsa = seq(oid('1.2.840.113549.1.7.2'), tlv(0xa0, signedData));
    return [{ name: 'META-INF/MANIFEST.MF', data: mfB }, { name: 'META-INF/CERT.SF', data: sfB }, { name: 'META-INF/CERT.RSA', data: rsa }, ...entries];
  }


  // ---------- verify a finished .aab: every file digest, the .SF and the signature ----------
  async function verifyJar(buf, key) {
    const ents = await readZip(buf), m = new Map(ents.map(e => [e.path, e.data])), td = new TextDecoder();
    const need = n => { const d = m.get(n); if (!d) throw new Error(n + ' is missing'); return d; };
    const mf = need('META-INF/MANIFEST.MF'), sf = need('META-INF/CERT.SF'), rsa = need('META-INF/CERT.RSA');
    const b64s = u => btoa(String.fromCharCode(...u)), mfText = td.decode(mf), sfText = td.decode(sf);
    if (!sfText.includes('SHA-256-Digest-Manifest: ' + b64s(await sha256(mf)))) throw new Error('CERT.SF does not match MANIFEST.MF');
    const seen = new Set();
    for (const part of mfText.split('\r\n\r\n').slice(1)) {
      if (!part.trim()) continue;
      const flat = part.replace(/\r\n /g, ''), name = /^Name: (.*)$/m.exec(flat), dg = /^SHA-256-Digest: (\S+)/m.exec(flat);
      if (!name || !dg) throw new Error('MANIFEST.MF has a damaged entry');
      const data = m.get(name[1]); if (!data) throw new Error('MANIFEST.MF lists ' + name[1] + ' but it is not in the bundle');
      if (b64s(await sha256(data)) !== dg[1]) throw new Error(name[1] + ' does not match its digest');
      if (!sfText.includes(b64s(await sha256(te.encode(part + '\r\n\r\n'))))) throw new Error('CERT.SF is missing the digest for ' + name[1]);
      seen.add(name[1]);
    }
    for (const e of ents) if (!e.path.startsWith('META-INF/') && !seen.has(e.path)) throw new Error(e.path + ' is in the bundle but not signed');
    let at = -1; for (let i = rsa.length - 260; i >= 0; i--) if (rsa[i] === 4 && rsa[i + 1] === 0x82 && rsa[i + 2] === 1 && rsa[i + 3] === 0) { at = i + 4; break; }
    if (at < 0) throw new Error('CERT.RSA has no signature');
    const vk = await crypto.subtle.importKey('spki', key.spki, RSA_ALG, false, ['verify']);
    if (!await crypto.subtle.verify(RSA_ALG, vk, rsa.subarray(at, at + 256), sf)) throw new Error('the bundle signature is not valid for this key');
    return true;
  }

  // ---------- Android App Bundle (.aab) ----------
  function buildResourcesPb(pkgName, iconPath, layer) {
    if (layer) {
      const val = (path, kind, density, sdk) => { const cfg = concat([density ? pbInt(18, density) : new Uint8Array(0), sdk ? pbInt(24, sdk) : new Uint8Array(0)]);
        return pbLen(6, concat([pbLen(1, cfg), pbLen(2, pbLen(4, pbLen(5, concat([pbStr(1, path), pbInt(2, kind)]))))])); };
      const ent = (id, name, vals) => pbLen(3, concat([pbLen(1, pbInt(1, id)), pbStr(2, name), pbLen(3, pbInt(3, 2)), ...vals]));
      const type = concat([pbLen(1, pbInt(1, 1)), pbStr(2, 'drawable'), ent(0, 'icon', [val(iconPath, 1, 0, 0), val(ICON_XML, 3, 0xfffe, 26)]), ent(1, 'icon_layer', [val(ICON_LAYER, 1, 0xffff, 0)])]);
      return pbLen(2, concat([pbLen(1, pbInt(1, 0x7f)), pbStr(2, pkgName), pbLen(3, type)]));
    } // one drawable, 0x7f010000 -> iconPath (a PNG file)
    const idm = n => pbInt(1, n), item = pbLen(5, concat([pbStr(1, iconPath), pbInt(2, 1)]));  // Item.file { path, type: PNG }
    const entry = concat([pbLen(1, idm(0)), pbStr(2, 'icon'), pbLen(3, pbInt(3, 2)), pbLen(6, pbLen(2, pbLen(4, item)))]);   // id, name, visibility PUBLIC, config_value.value.item
    const type = concat([pbLen(1, idm(1)), pbStr(2, 'drawable'), pbLen(3, entry)]);
    return pbLen(2, concat([pbLen(1, idm(0x7f)), pbStr(2, pkgName), pbLen(3, type)]));
  }
  async function buildAab(opts, key, log = () => {}) {
    const entries = [];
    log('Writing the bundle manifest');
    entries.push({ name: 'BundleConfig.pb', data: pbLen(1, pbStr(2, '1.17.2')) });
    entries.push({ name: 'base/manifest/AndroidManifest.xml', data: buildManifestPb({ ...opts, hasIcon: !!opts.iconPng, targetSdk: 36 }) });
    entries.push({ name: 'base/dex/classes.dex', data: opts.dex });
    if (opts.iconPng) {
      entries.push({ name: 'base/resources.pb', data: buildResourcesPb(opts.packageName, 'res/drawable/icon.png', !!opts.iconLayer) });
      if (opts.iconLayer) entries.push({ name: 'base/' + ICON_XML, data: xmlPb(adaptiveTree()) }, { name: 'base/' + ICON_LAYER, data: opts.iconLayer, store: true });
      entries.push({ name: 'base/res/drawable/icon.png', data: opts.iconPng, store: true });
    }
    const STORED = /\.(jpe?g|png|gif|webp|mp3|mp4|m4a|m4v|ogg|oga|ogv|wav|aac|webm|mkv|3gp|amr|woff2|zip|gz)$/i;
    for (const f of opts.files) entries.push({ name: 'base/assets/www/' + f.path, data: f.data, store: STORED.test(f.path) });
    if (entries.length > 65000) throw new Error('Too many files for a bundle (' + entries.length + ').');
    log('Signing the bundle (JAR signature)');
    return makeZip(await signJar(entries, key));
  }

  async function buildApk(opts, key, log = () => {}) {
    const entries = [];
    log('Writing AndroidManifest.xml');
    entries.push({ name: 'AndroidManifest.xml', data: buildManifest({ ...opts, hasIcon: !!opts.iconPng }) });
    entries.push({ name: 'classes.dex', data: opts.dex });
    if (opts.iconPng) {
      log('Writing resources.arsc + launcher icon');
      entries.push({ name: 'resources.arsc', data: buildArsc(opts.packageName, 'res/drawable/icon.png', opts.bars, !!opts.iconLayer), store: true });
      entries.push({ name: 'res/drawable/icon.png', data: opts.iconPng, store: true });
      if (opts.iconLayer) entries.push({ name: ICON_XML, data: encodeAxml(adaptiveTree()) }, { name: ICON_LAYER, data: opts.iconLayer, store: true });
    }
    const STORED = /\.(jpe?g|png|gif|webp|mp3|mp4|m4a|m4v|ogg|oga|ogv|wav|aac|webm|mkv|3gp|amr|woff2|zip|gz)$/i;
    for (const f of opts.files) entries.push({ name: 'assets/www/' + f.path, data: f.data, store: STORED.test(f.path) });
    if (entries.length > 65535) throw new Error('Too many files (' + entries.length + '). The ZIP limit is 65,535.');
    if (entries.reduce((n, e) => n + e.data.length, 0) > 1.5e9) throw new Error('Total size is over ~1.5 GB, too large to build in a browser.');
    log(`Compressing ${entries.length} entries`);
    const zip = await buildZip(entries);
    log('Signing (APK Signature Scheme v2)');
    return signV2(zip, key);
  }

  async function makeZip(entries) { const z = await buildZip(entries); return concat([z.body, z.cd, z.eocd]); }
  return { hook, crc32, makeZip, signJar, buildManifestPb, buildAab, buildApk, generateKey, readZip, verifyApk, verifyJar, buildManifest, buildArsc, concat };
})();
