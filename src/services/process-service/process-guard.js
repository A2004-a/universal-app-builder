/**
 * Safe subprocess invocation guard — blocks shell metacharacters and restricts
 * commands to an explicit allowlist of known build/packaging binaries.
 */

export const ALLOWED_BINARIES = new Set([
  'node', 'npm', 'npx', 'python', 'python3', 'java', 'javac', 'keytool', 'jarsigner',
  'adb', 'gradle', 'sdkmanager', 'electron-builder', 'cap', 'makensis', 'wix',
  'makeappx', 'signtool', 'xcodebuild', 'codesign', 'dotnet', 'cargo', 'where.exe', 'which',
]);

const UNSAFE_ARG_RE = /[;&|`$<>]/;

export function validateCommandInvocation(binary, args = []) {
  const base = String(binary || '').split(/[\\/]/).pop().replace(/\.(cmd|exe|bat)$/i, '').toLowerCase();
  if (!ALLOWED_BINARIES.has(base)) {
    throw new Error(`Disallowed binary invocation: "${binary}"`);
  }
  for (const arg of args) {
    if (typeof arg !== 'string') throw new Error('Command arguments must be strings');
    if (UNSAFE_ARG_RE.test(arg)) {
      throw new Error(`Refused unsafe shell character in argument: "${arg}"`);
    }
  }
  return { binary, args: [...args] };
}
