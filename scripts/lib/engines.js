/** Loads the browser packagers (APK, EXE, MSIX, Mac, Linux) into Node, so the app and the command line share one engine. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { formatBytes } from '../../src/utils/bytes.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
export const plainName = (s) => String(s || 'App').replace(/[\\/:*?"<>|\r\n\t]+/g, ' ').trim() || 'App';

let cached = null;
export function loadEngines() {
  if (cached) return cached;
  const lines = read('src/features/legacy-app/app-controller.js').split(/\r?\n/);
  const at = (re) => { const i = lines.findIndex((l) => re.test(l)); if (i < 0) throw new Error(`Packager source changed: ${re} was not found`); return i; };
  const slice = (a, b) => lines.slice(at(a), at(b)).join('\n');
  const head = at(/^function injectHead\(/);
  const code = [
    read('src/platforms/android/apk-core.js'), read('src/platforms/android/dex-payload.js'),
    read('src/platforms/macos/host-payload.js'), read('src/platforms/macos/native-bundle.js'), read('src/platforms/ios/xcode-project.js'), read('src/platforms/shared/save-kit.js'),
    slice(/^function detectHardware\(/, /^window\.H2A_detectHardware/),
    lines.slice(head, head + 8).join('\n'),
    slice(/^const EXE_B64\s*=/, /^function exeReadme\(/),
    slice(/^function icnsFromPng\(/, /^async function desktopBuildAndSave\(/),
    slice(/^function msixVersion\(/, /^\$\('msixBtn'\)\.onclick/),
    'this.engine = { ApkCore, DEX_B64, EXE_B64, EXE_MANIFEST, MacNative, XcodeProject, SaveKit, detectHardware, buildExe, parseExe, exeVersionNums, exeVersionInfo, exeAddResources, exeAddPageIcon, peChecksum, exeSetChecksum, exeFileFix, exePathProblems, icnsFromPng, tarBytes, gzipBytes, debPackage, desktopEntries, macAlias, dsStoreFile, makeDmg, verifyDmg, msixVersion, msixIdentity, msixPackage };',
  ].join('\n');
  const te = new TextEncoder();
  const sandbox = vm.createContext({
    TextEncoder, TextDecoder, Uint8Array, Uint16Array, Uint32Array, Int32Array, ArrayBuffer, DataView, CompressionStream, DecompressionStream, Response, Blob,
    crypto: globalThis.crypto, atob, btoa, setTimeout, clearTimeout, console, window: {}, te,
    enc: (s) => te.encode(String(s)),
    xe: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    b64: { enc: (u) => Buffer.from(u).toString('base64'), dec: (s) => new Uint8Array(Buffer.from(s, 'base64')) },
    plainName, urlPath: (p) => encodeURI(p).replace(/#/g, '%23').replace(/\?/g, '%3F'),
    sq: (s) => `'${String(s).replace(/'/g, "'\\''")}'`, fmt: formatBytes, log: () => {},
  });
  vm.runInContext(code, sandbox, { filename: 'packagers.js' });
  cached = sandbox.engine;
  return cached;
}
