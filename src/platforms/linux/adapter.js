import { validateCommonProject } from '../adapter-contract.js';
import { hasBuiltin, runBuiltin } from '../../services/build-service/builtin-build.js';
import { toBytes } from '../../utils/bytes.js';
import { slugify } from '../../utils/path-safety.js';

export function generateLinuxElectronConfig(project) {
  return {
    appId: project.appId || 'com.example.app',
    productName: project.name || 'My App',
    directories: { output: 'dist/linux' },
    files: ['www/**/*', 'electron/**/*', 'package.json'],
    linux: {
      icon: 'build/linux/icons',
      category: 'Utility',
      maintainer: '${APP_MAINTAINER}',
      target: [
        { target: 'AppImage', arch: ['x64', 'arm64'] },
        { target: 'deb', arch: ['x64', 'arm64'] },
        { target: 'rpm', arch: ['x64', 'arm64'] },
        { target: 'flatpak', arch: ['x64'] },
        { target: 'snap', arch: ['x64'] },
      ],
    },
  };
}

export const linuxAdapter = {
  id: 'linux',
  name: 'Linux',
  category: 'desktop',
  formats: ['.tar.gz', '.deb'],
  requiresExternalTools: false,
  externalRequirements: ['Linux host or Docker for native AppImage/DEB/RPM/Flatpak/Snap packaging'],

  checkEnvironment(env = {}) {
    const isLinux = env.platform === 'linux';
    return {
      ready: true,
      mode: isLinux ? 'native' : 'builtin',
      missing: isLinux ? [] : ['Linux host / Docker (for native DEB/RPM/Flatpak/Snap)'],
      notes: 'Built-in browser .tar.gz launcher bundle is ready. Native DEB/RPM/Flatpak/Snap require Linux packaging tools.',
    };
  },

  validate({ project }) {
    return validateCommonProject({ project });
  },

  async build({ project, mode, log, setProgress, signal }) {
    if (mode === 'config') {
      setProgress(60, 'Generating Electron Builder Linux configuration...');
      const cfg = generateLinuxElectronConfig(project);
      const data = toBytes(JSON.stringify(cfg, null, 2));
      log('Generated electron-builder.linux.json (AppImage/DEB/RPM/Flatpak/Snap, x64 + ARM64).');
      return {
        artifacts: [{ name: `${slugify(project.name)}-electron-builder.linux.json`, mime: 'application/json', data }],
      };
    }
    const packager = mode === 'deb' ? 'debBtn' : 'linuxBtn';
    if (hasBuiltin(packager)) {
      setProgress(45, 'Packaging...');
      return { artifacts: await runBuiltin(packager, { log, signal }) };
    }
    return {
      status: 'unavailable',
      message: 'Native Linux DEB/RPM/Flatpak/Snap builds require Linux packaging tools. Use browser UI .tar.gz builder or export mode="config".',
      artifacts: [],
    };
  },
};
