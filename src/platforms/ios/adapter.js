import { validateCommonProject } from '../adapter-contract.js';
import { hasBuiltin, runBuiltin } from '../../services/build-service/builtin-build.js';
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
  name: 'iOS',
  category: 'mobile',
  formats: ['Xcode kit (.zip)', 'Home Screen web app (.zip)'],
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

  async build({ project, config, mode, log, setProgress, signal }) {
    if (mode === 'config') {
      setProgress(60, 'Generating Capacitor iOS configuration...');
      const cfg = generateIosCapacitorConfig(project, config);
      const data = toBytes(JSON.stringify(cfg, null, 2));
      log('Generated capacitor.config.ios.json. Note: IPA signing requires macOS + Xcode.');
      return {
        artifacts: [{ name: `${slugify(project.name)}-capacitor.ios.json`, mime: 'application/json', data }],
      };
    }
    const packager = mode === 'pwa' ? 'iosPwa' : 'iosKit';
    if (hasBuiltin(packager)) {
      setProgress(45, 'Packaging...');
      return { artifacts: await runBuiltin(packager, { log, signal }) };
    }
    return {
      status: 'unavailable',
      message: 'Final iOS IPA signing, device builds, and App Store distribution require macOS, Xcode, and Apple Developer credentials.',
      artifacts: [],
    };
  },
};
