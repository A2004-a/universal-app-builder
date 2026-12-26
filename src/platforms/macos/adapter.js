import { validateCommonProject } from '../adapter-contract.js';
import { hasBuiltin, runBuiltin } from '../../services/build-service/builtin-build.js';
import { toBytes } from '../../utils/bytes.js';
import { slugify } from '../../utils/path-safety.js';

export function generateMacosElectronConfig(project, config = {}) {
  return {
    appId: project.appId || 'com.example.app',
    productName: project.name || 'My App',
    directories: { output: 'dist/macos' },
    files: ['www/**/*', 'electron/**/*', 'package.json'],
    mac: {
      category: config.macCategory || 'public.app-category.utilities',
      icon: 'build/macos/icon.icns',
      hardenedRuntime: true,
      gatekeeperAssess: false,
      entitlements: 'build/macos/entitlements.mac.plist',
      entitlementsInherit: 'build/macos/entitlements.mac.plist',
      notarize: true,
      target: [
        { target: 'dmg', arch: ['universal', 'arm64', 'x64'] },
        { target: 'pkg', arch: ['arm64', 'x64'] },
        { target: 'zip', arch: ['universal'] },
      ],
    },
    dmg: {
      title: `${project.name || 'My App'} ${project.versionName || '1.0.0'}`,
    },
  };
}

export const macosAdapter = {
  id: 'macos',
  name: 'macOS',
  category: 'desktop',
  formats: ['DMG', 'APP (.zip)', 'Native, Apple Silicon + Intel'],
  requiresExternalTools: false,
  externalRequirements: ['macOS host, Apple Developer ID certificate, and notarytool for signing & notarization'],

  checkEnvironment(env = {}) {
    const isMac = env.platform === 'darwin';
    return {
      ready: true,
      mode: isMac ? 'native' : 'builtin',
      missing: isMac ? [] : ['macOS host', 'Apple Developer ID certificate', 'notarytool'],
      notes: isMac
        ? 'macOS environment detected for native signing, notarization, and PKG builds.'
        : 'Builds a native, ad-hoc signed .app and .dmg on any system. A Developer ID signature, notarization and PKG need macOS and an Apple account.',
    };
  },

  validate({ project }) {
    return validateCommonProject({ project });
  },

  async build({ project, config, mode, log, setProgress, signal }) {
    if (mode === 'config') {
      setProgress(60, 'Generating Electron Builder macOS configuration...');
      const cfg = generateMacosElectronConfig(project, config);
      const data = toBytes(JSON.stringify(cfg, null, 2));
      log('Generated electron-builder.macos.json (DMG/PKG/ZIP, Universal, Hardened Runtime, Notarization).');
      return {
        artifacts: [{ name: `${slugify(project.name)}-electron-builder.macos.json`, mime: 'application/json', data }],
      };
    }
    const packager = mode === 'app' ? 'macBtn' : 'dmgBtn';
    if (hasBuiltin(packager)) {
      setProgress(45, 'Packaging...');
      return { artifacts: await runBuiltin(packager, { log, signal }) };
    }
    return {
      status: 'unavailable',
      message: 'macOS PKG, code signing, and notarization require a macOS host with Xcode Command Line Tools and Apple Developer credentials.',
      artifacts: [],
    };
  },
};
