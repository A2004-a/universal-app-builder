/**
 * Shared contract helpers for platform adapters.
 */

export function validateCommonProject({ project }) {
  const errors = [];
  const warnings = [];
  if (!project || !Array.isArray(project.files) || project.files.length === 0) {
    errors.push('Project has no files loaded.');
  }
  const appId = String(project?.appId || '').trim();
  if (!appId || !/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(appId)) {
    warnings.push(`App ID "${appId || '(empty)'}" should use reverse-domain format (e.g. com.company.app).`);
  }
  if (/^com\.example(\.|$)/i.test(appId)) {
    warnings.push('App ID still uses "com.example" — stores (Google Play, Microsoft Store, App Store) reject it.');
  }
  return { valid: errors.length === 0, errors, warnings };
}
