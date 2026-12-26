/** Keeps every file tool inside the folders the person allowed, whatever path the assistant asks for. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../engines.js';

export const workspaceDir = () => path.join(os.homedir(), 'Universal App Builder');
const inside = (root, p) => p === root || p.startsWith(root.endsWith(path.sep) ? root : root + path.sep);

/** The real location, also for a path whose last parts do not exist yet, so a link cannot lead outside. */
function realish(p) {
  const rest = []; let cur = p;
  for (;;) {
    let there = false; try { fs.lstatSync(cur); there = true; } catch { /* not made yet */ }
    if (there) return path.join(fs.realpathSync.native(cur), ...rest); // throws on a broken link, which is what we want
    const up = path.dirname(cur); if (up === cur) return p;
    rest.unshift(path.basename(cur)); cur = up;
  }
}

export function createFiles(rootArgs, cwd = process.cwd()) {
  let list = rootArgs.map((r) => path.resolve(cwd, r));
  if (!list.length) {
    list = [workspaceDir()]; fs.mkdirSync(list[0], { recursive: true });
    const here = fs.realpathSync.native(cwd);
    if (path.dirname(here) !== here && !inside(here, fs.realpathSync.native(os.homedir())) && !inside(fs.realpathSync.native(ROOT), here)) list.push(here);
  }
  for (const r of list) if (!fs.existsSync(r) || !fs.statSync(r).isDirectory()) throw new Error(`--root ${r} is not a folder.`);
  const roots = [...new Set(list.map((r) => fs.realpathSync.native(r)))];
  const builder = fs.realpathSync.native(ROOT);

  /** Turns a path from the assistant into a real one, or explains why it is not allowed. */
  function at(p, { write = false, exists = false, kind } = {}) {
    if (p.includes('\0')) throw new Error('That path is not valid.');
    const home = p.replace(/^~(?=$|[\\/])/, os.homedir());
    const wanted = path.isAbsolute(home) ? path.resolve(home) : (roots.map((r) => path.resolve(r, home)).find((x) => fs.existsSync(x)) || path.resolve(roots[0], home));
    let real; try { real = realish(wanted); } catch { throw new Error(`${p} is a broken link.`); }
    const root = roots.find((r) => inside(r, real));
    if (!root) throw new Error(`${p} is outside the allowed folders (${roots.join(', ')}). To allow another folder, start the server with --root <folder>.`);
    const hidden = path.relative(root, real).split(path.sep).find((s) => s.startsWith('.') && s !== '.well-known');
    if (hidden) throw new Error(`${p}: hidden files such as ${hidden} are off limits, because they often hold secrets or settings.`);
    if (write && inside(builder, real) && !inside(builder, root)) throw new Error(`${p} is part of Universal App Builder itself, so these tools do not change it.`);
    if (exists && !fs.existsSync(real)) throw new Error(`${p} does not exist.`);
    if (kind && fs.existsSync(real) && (kind === 'folder') !== fs.statSync(real).isDirectory()) throw new Error(`${p} is not a ${kind}.`);
    return real;
  }

  function put(file, data) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); }

  /** Moves something to a hidden folder in the same root, so a mistake can be undone. */
  function trash(real) {
    if (roots.includes(real)) throw new Error('An allowed folder itself cannot be removed.');
    const root = roots.find((r) => inside(r, real)); const dir = path.join(root, '.uab-trash');
    fs.mkdirSync(dir, { recursive: true });
    const base = `${new Date().toISOString().replace(/[:.]/g, '-')}-${path.basename(real)}`; let to = path.join(dir, base);
    for (let n = 2; fs.existsSync(to); n++) to = path.join(dir, `${base}-${n}`);
    fs.renameSync(real, to); return to;
  }

  return { roots, at, put, trash };
}

/** Signing keys never go to the assistant: anyone who holds one can publish updates as the person. */
export function refusePrivateKey(text, name) {
  if (/PRIVATE KEY-----|"(pkcs8|privateKey|encryptedKey|pk)"\s*:\s*"[A-Za-z0-9+/=_-]{60,}/.test(text)) throw new Error(`${name} holds a private signing key, so its contents are not shown.`);
}

/** A name that is not taken: "app.dmg", then "app-2.dmg". */
export function freeName(dir, name) {
  const clean = path.basename(String(name || 'download').replace(/[\\/:\0]/g, '-')).replace(/^\.+/, '') || 'download';
  const m = /^(.*?)((?:\.tar)?\.[A-Za-z0-9]+)?$/s.exec(clean); let f = path.join(dir, clean);
  for (let n = 2; fs.existsSync(f); n++) f = path.join(dir, `${m[1]}-${n}${m[2] || ''}`);
  return f;
}
