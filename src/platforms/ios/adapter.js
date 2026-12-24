import { validateCommonProject } from '../adapter-contract.js';
import { toBytes } from '../../utils/bytes.js';
import { slugify } from '../../utils/path-safety.js';

export function generateIosCapacitorConfig(project, config = {}) {
  return {
    appId: project.appId || 'com.example.app',
    appName: project.name || 'My App',
    webDir: 'www',
    ios: {
      scheme: slugify(project.name || 'App'),
      contentInset: 'automatic',
      backgroundColor: config.backgroundColor || '#0f1412',
    },
    requirements: [
      'macOS machine',
      'Xcode (latest stable)',
      'Apple Developer Program account',
      'Provisioning profile & signing certificate (never stored in source code)',
    ],
  };
}

export const iosAdapter = {
  id: 'ios',
  name: 'iOS (Web App / Xcode Kit / IPA)',
  category: 'mobile',
  formats: ['iOS Web App .zip', 'Xcode Kit .zip', 'Capacitor iOS Config', 'IPA (via Xcode on macOS)'],
  requiresExternalTools: true,
  externalRequirements: ['macOS', 'Xcode', 'Apple Developer Account & Provisioning Profile'],

  checkEnvironment(env = {}) {
    const isMac = env.platform === 'darwin' && Boolean(env.xcode);
    return {
      ready: true,
      mode: isMac ? 'native' : 'config-only',
      missing: isMac ? [] : ['macOS', 'Xcode', 'Apple Developer signing credentials'],
      notes: isMac
        ? 'Xcode detected — iOS simulator/device builds and IPA archiving available.'
        : 'iOS project generation (Web App .zip & Xcode Kit .zip) works here. Final IPA builds, device signing, and App Store uploads REQUIRE macOS, Xcode, and Apple Developer credentials.',
    };
  },

  validate({ project }) {
    return validateCommonProject({ project });
  },

  async build({ project, config, mode, log, setProgress }) {
    if (mode === 'config') {
      setProgress(60, 'Generating Capacitor iOS configuration...');
      const cfg = generateIosCapacitorConfig(project, config);
      const data = toBytes(JSON.stringify(cfg, null, 2));
      log('Generated capacitor.config.ios.json. Note: IPA signing requires macOS + Xcode.');
      return {
        artifacts: [{ name: `${slugify(project.name)}-capacitor.ios.json`, mime: 'application/json', data }],
      };
    }
    if (typeof globalThis.document !== 'undefined') {
      const btnId = mode === 'pwa' ? 'iosPwa' : 'iosKit';
      const btn = globalThis.document.getElementById(btnId);
      if (btn && !btn.disabled) {
        log(`Delegating ${btnId} to built-in iOS project generator.`);
        btn.click();
        return {
          status: 'delegated',
          message: `Triggered built-in iOS export (${btnId}). Remember: final IPA signing & App Store uploads require macOS + Xcode.`,
          artifacts: [],
        };
      }
    }
    return {
      status: 'unavailable',
      message: 'Final iOS IPA signing, device builds, and App Store distribution require macOS, Xcode, and Apple Developer credentials.',
      artifacts: [],
    };
  },
};
