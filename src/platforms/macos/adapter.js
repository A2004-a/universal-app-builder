import { validateCommonProject } from '../adapter-contract.js';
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
  name: 'macOS (DMG / PKG / APP / ZIP)',
  category: 'desktop',
  formats: ['DMG (UDIF)', 'APP (.zip)', 'PKG', 'ZIP', 'Universal (ARM64 + x64)'],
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
        : 'Built-in browser .app.zip and compressed UDIF .dmg builder (with verifier) is available. Signing, Hardened Runtime, notarization, and PKG require macOS.',
    };
  },

  validate({ project }) {
    return validateCommonProject({ project });
  },

  async build({ project, config, mode, log, setProgress }) {
    if (mode === 'config') {
      setProgress(60, 'Generating Electron Builder macOS configuration...');
      const cfg = generateMacosElectronConfig(project, config);
      const data = toBytes(JSON.stringify(cfg, null, 2));
      log('Generated electron-builder.macos.json (DMG/PKG/ZIP, Universal, Hardened Runtime, Notarization).');
      return {
        artifacts: [{ name: `${slugify(project.name)}-electron-builder.macos.json`, mime: 'application/json', data }],
      };
    }
    if (typeof globalThis.document !== 'undefined') {
      const btnId = mode === 'dmg' ? 'dmgBtn' : 'macBtn';
      const btn = globalThis.document.getElementById(btnId);
      if (btn && !btn.disabled) {
        log(`Delegating ${btnId} to built-in macOS HFS+/UDIF packager.`);
        btn.click();
        return {
          status: 'delegated',
          message: `Triggered built-in macOS packager (${btnId}). Check Build Log & DMG verifier output.`,
          artifacts: [],
        };
      }
    }
    return {
      status: 'unavailable',
      message: 'macOS PKG, code signing, and notarization require a macOS host with Xcode Command Line Tools and Apple Developer credentials.',
      artifacts: [],
    };
  },
};
