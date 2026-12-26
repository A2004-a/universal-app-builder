/**
 * Runs one of the built-in packagers of the workspace and returns the files it made.
 *
 * The packagers save through saveBytes(), which hands files to window.__h2aCap instead of downloading them while
 * that array exists. Their messages go to #log, where class "e" marks an error.
 */

const MIME = {
  apk: 'application/vnd.android.package-archive', dmg: 'application/x-apple-diskimage', exe: 'application/vnd.microsoft.portable-executable',
  gz: 'application/gzip', deb: 'application/vnd.debian.binary-package', zip: 'application/zip',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function hasBuiltin(buttonId) {
  return typeof globalThis.document !== 'undefined' && Boolean(globalThis.document.getElementById(buttonId));
}

export async function runBuiltin(buttonId, { log = () => {}, signal = null } = {}) {
  const w = globalThis;
  const doc = w.document;
  const btn = doc.getElementById(buttonId);
  if (btn.disabled) throw new Error('This packager is busy or needs project files first.');
  if (w.__h2aCap || w.__h2aAll) throw new Error('Another build is already running. Try again when it finishes.');

  const link = doc.getElementById('dl');
  const before = link?.__apk;
  const auto = doc.getElementById('autoDl');
  const autoWas = auto?.checked;
  const captured = [];
  w.__h2aCap = captured;
  w.__h2aAll = true; // keeps the "APK ready" dialog closed
  if (auto) auto.checked = false;
  const stop = () => { if (w.__dmgBusy) w.__dmgCancel = true; };
  signal?.addEventListener('abort', stop, { once: true });
  try {
    await (btn.onclick ? btn.onclick.call(btn, new MouseEvent('click')) : btn.click());
    // The packagers finish before their promise does; this only covers one that hands work to a timer.
    for (let i = 0; i < 100 && btn.disabled; i++) await sleep(100);
  } finally {
    signal?.removeEventListener('abort', stop);
    w.__h2aCap = null;
    w.__h2aAll = false;
    if (auto) auto.checked = autoWas;
  }
  if (signal?.aborted) throw new Error('Build cancelled');
  if (link?.__apk && link.__apk !== before && buttonId === 'buildBtn') captured.push({ name: link.__apk.name, bytes: link.__apk.apk });

  const lines = [...(doc.getElementById('log')?.children || [])];
  if (!captured.length) {
    const errors = lines.filter((l) => l.classList.contains('e')).map((l) => l.textContent);
    throw new Error(errors.pop() || 'The packager made no file. The build log on the Build page has the details.');
  }
  for (const l of lines) if (l.classList.contains('w')) log(l.textContent, 'warn');
  return Promise.all(captured.map(async ({ name, bytes }) => ({
    name,
    mime: MIME[name.split('.').pop().toLowerCase()] || 'application/octet-stream',
    data: bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer()) : new Uint8Array(bytes),
  })));
}
