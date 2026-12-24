/**
 * Version comparison and update manifest validation utilities.
 */

export function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function evaluateUpdateManifest(currentVersion, manifest) {
  if (!manifest || !manifest.version) {
    return { updateAvailable: false, reason: 'Invalid update manifest' };
  }
  const cmp = compareSemver(manifest.version, currentVersion);
  return {
    updateAvailable: cmp > 0,
    currentVersion,
    latestVersion: manifest.version,
    notes: manifest.notes || '',
    downloadUrl: typeof manifest.url === 'string' && manifest.url.startsWith('https://') ? manifest.url : null,
  };
}
