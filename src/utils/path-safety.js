/**
 * Path safety and validation utilities.
 * Prevents path traversal, Windows reserved names, and unsafe archive entries.
 */

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

export function normalizePosixPath(input) {
  if (typeof input !== 'string') return '';
  let p = input.replace(/\\/g, '/').replace(/\0/g, '').trim();
  p = p.replace(/^\/+/, '').replace(/\/+/g, '/');
  return p;
}

export function isSafeRelativePath(input) {
  if (typeof input !== 'string' || !input.trim()) return false;
  if (input.includes('\0')) return false;
  if (/^[a-zA-Z]:/.test(input) || input.startsWith('/') || input.startsWith('\\')) return false;
  const normalized = input.replace(/\\/g, '/');
  const parts = normalized.split('/');
  for (const part of parts) {
    if (part === '..' || part === '') {
      if (part === '..') return false;
      continue;
    }
    if (part.includes(':')) return false;
  }
  return true;
}

export function validateArchiveEntries(entries) {
  const problems = [];
  const seen = new Set();
  for (const entry of entries || []) {
    const rawPath = typeof entry === 'string' ? entry : entry?.path || entry?.name || '';
    if (!isSafeRelativePath(rawPath)) {
      problems.push({ path: rawPath, reason: 'Unsafe or absolute path (potential path traversal)' });
      continue;
    }
    const clean = normalizePosixPath(rawPath);
    const segments = clean.split('/').filter(Boolean);
    for (const seg of segments) {
      if (WINDOWS_RESERVED.test(seg)) {
        problems.push({ path: clean, reason: `Windows reserved name segment: "${seg}"` });
      }
      if (/[<>:"|?*]/.test(seg)) {
        problems.push({ path: clean, reason: `Illegal filename character in segment: "${seg}"` });
      }
    }
    const lower = clean.toLowerCase();
    if (seen.has(lower)) {
      problems.push({ path: clean, reason: 'Duplicate or case-colliding archive path' });
    }
    seen.add(lower);
  }
  return { valid: problems.length === 0, problems };
}

export function resolveRelativePath(baseFilePath, ref) {
  if (!ref || typeof ref !== 'string') return null;
  const stripped = ref.split('#')[0].split('?')[0].trim();
  if (!stripped) return null;
  if (/^(https?:|data:|blob:|mailto:|tel:|javascript:|\/\/)/i.test(stripped)) return null;
  const baseParts = normalizePosixPath(baseFilePath).split('/');
  baseParts.pop();
  const refParts = stripped.replace(/\\/g, '/').split('/');
  const out = stripped.startsWith('/') ? [] : [...baseParts];
  for (const seg of refParts) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (out.length === 0) return null;
      out.pop();
    } else {
      out.push(seg);
    }
  }
  return out.join('/');
}

export function sanitizeId(input, fallback = 'com.example.app') {
  const clean = String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/-/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '');
  if (!clean || !clean.includes('.')) return fallback;
  return clean;
}

export function slugify(input, fallback = 'app') {
  const s = String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || fallback;
}
