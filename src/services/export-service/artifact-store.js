/**
 * Artifact Store & Release Provenance / CycloneDX 1.5 SBOM Generator.
 * Refuses to overwrite an existing release artifact unless overwrite=true is explicitly passed.
 */

export class ArtifactStore {
  constructor() {
    /** @type {Map<string, object>} */
    this._records = new Map();
  }

  record(artifact, { overwrite = false } = {}) {
    if (!artifact?.name || !artifact?.buildId) {
      throw new Error('Artifact record requires "name" and "buildId"');
    }
    const key = `${artifact.platformId || 'generic'}:${artifact.name}`;
    if (this._records.has(key) && !overwrite) {
      throw new Error(`Artifact "${artifact.name}" already exists for "${artifact.platformId}". Pass overwrite=true to replace.`);
    }
    const entry = {
      key,
      buildId: artifact.buildId,
      platformId: artifact.platformId || 'generic',
      format: artifact.format || 'unknown',
      name: artifact.name,
      version: artifact.version || '0.0.0',
      arch: artifact.arch || 'universal',
      size: Number(artifact.size) || 0,
      sha256: artifact.sha256 || null,
      verified: Boolean(artifact.verified),
      toolchain: artifact.toolchain || null,
      recordedAt: new Date().toISOString(),
    };
    this._records.set(key, entry);
    return entry;
  }

  get(platformId, name) {
    return this._records.get(`${platformId}:${name}`) || null;
  }

  list() {
    return [...this._records.values()];
  }

  clear() {
    this._records.clear();
  }
}

export function generateCycloneDxSbom({ project, packageJson = null, toolVersion = '0.0.1' }) {
  const components = [];
  const deps = {
    ...(packageJson?.dependencies || {}),
    ...(packageJson?.devDependencies || {}),
  };
  for (const [name, version] of Object.entries(deps)) {
    components.push({
      type: 'library',
      name,
      version: String(version),
      purl: `pkg:npm/${encodeURIComponent(name)}@${encodeURIComponent(String(version).replace(/^[\^~]/, ''))}`,
    });
  }

  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: `urn:uuid:${globalThis.crypto?.randomUUID?.() || '00000000-0000-4000-8000-000000000000'}`,
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      tools: [{ name: 'Universal App Builder', version: toolVersion }],
      component: {
        type: 'application',
        name: project?.name || 'Untitled App',
        version: project?.versionName || '1.0.0',
      },
    },
    components,
  };
}
