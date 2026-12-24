import { validateCommonProject } from '../adapter-contract.js';
import { exportWebPwa } from './web-exporter.js';
import { listZipEntries } from '../../utils/zip-utils.js';

export const webAdapter = {
  id: 'web',
  name: 'Web / PWA',
  category: 'web',
  formats: ['Static HTML', 'PWA', 'manifest.webmanifest', 'sw.js', 'ZIP'],
  requiresExternalTools: false,
  externalRequirements: [],

  checkEnvironment() {
    return {
      ready: true,
      mode: 'builtin',
      missing: [],
      notes: 'Runs completely offline with zero external dependencies.',
    };
  },

  validate({ project }) {
    return validateCommonProject({ project });
  },

  async build({ project, config, profile, log, setProgress }) {
    setProgress(45, 'Bundling static HTML, PWA manifest, and Service Worker...');
    const minify = profile !== 'debug';
    const res = await exportWebPwa(project, config, { minify });
    log(`Packed ${res.entries.length} files into ${res.zipName} (minify: ${minify})`);
    return {
      artifacts: [
        {
          name: res.zipName,
          mime: 'application/zip',
          data: res.zipBytes,
        },
      ],
    };
  },

  verifyArtifact(artifact, { project }) {
    try {
      const names = listZipEntries(artifact.data).map((e) => e.name.toLowerCase());
      const errors = [];
      const entry = (project?.entry || 'index.html').toLowerCase();
      if (!names.includes(entry)) errors.push(`Entry file "${entry}" missing in ZIP`);
      if (!names.includes('manifest.webmanifest')) errors.push('manifest.webmanifest missing in ZIP');
      if (!names.includes('sw.js')) errors.push('sw.js missing in ZIP');
      return { valid: errors.length === 0, errors, warnings: [] };
    } catch (err) {
      return { valid: false, errors: [err.message], warnings: [] };
    }
  },
};
