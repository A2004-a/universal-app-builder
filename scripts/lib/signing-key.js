/** Keeps one Android signing key per app. Android only installs an update that is signed with the same key. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadEngines } from './engines.js';

export const defaultKeyFile = (id) => path.join(os.homedir(), '.universal-app-builder', 'keys', `${id.replace(/[^\w.-]/g, '_')}.json`);

export async function signingKey(file, name) {
  if (fs.existsSync(file)) {
    const j = JSON.parse(fs.readFileSync(file, 'utf8')); const bin = (k) => { if (!j[k]) throw new Error(`${file} is not a signing key made by this tool.`); return new Uint8Array(Buffer.from(j[k], 'base64')); };
    return { created: false, key: { pkcs8: bin('pkcs8'), spki: bin('spki'), cert: bin('cert'), cn: j.cn, created: j.created } };
  }
  const key = await loadEngines().ApkCore.generateKey(name); const text = (k) => Buffer.from(key[k]).toString('base64');
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, JSON.stringify({ kind: 'universal-app-builder/android-key@1', cn: key.cn, created: key.created, cert: text('cert'), spki: text('spki'), pkcs8: text('pkcs8') }, null, 2), { mode: 0o600, flag: 'wx' });
  return { created: true, key };
}
