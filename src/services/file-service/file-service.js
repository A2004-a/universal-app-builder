/**
 * File service: browser download, safe JSON/text export, and single/multi-file validation.
 */

import { isSafeRelativePath, normalizePosixPath } from '../../utils/path-safety.js';

export function downloadBytes(bytes, filename, mime = 'application/octet-stream') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    throw new Error('Browser Blob download API unavailable');
  }
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { filename, size: bytes.length, mime };
}

export function validateImportedFiles(files) {
  const accepted = [];
  const rejected = [];
  for (const f of files || []) {
    const raw = f.path || f.webkitRelativePath || f.name || '';
    if (!isSafeRelativePath(raw)) {
      rejected.push({ name: raw, reason: 'Unsafe or absolute file path' });
      continue;
    }
    accepted.push({ path: normalizePosixPath(raw), file: f });
  }
  return { accepted, rejected };
}
