import { validateCommonProject } from '../adapter-contract.js';
import { toBytes } from '../../utils/bytes.js';
import { slugify } from '../../utils/path-safety.js';

export function generateCapacitorAndroidConfig(project, config = {}) {
  return {
    appId: project.appId || 'com.example.app',
    appName: project.name || 'My App',
    webDir: 'www',
    bundledWebRuntime: false,
    android: {
      allowMixedContent: Boolean(config.cleartext),
      backgroundColor: config.backgroundColor || '#0f1412',
      buildOptions: {
        keystorePath: '${ANDROID_KEYSTORE_PATH}',
        keystorePassword: '${ANDROID_KEYSTORE_PASSWORD}',
        keystoreAlias: '${ANDROID_KEY_ALIAS}',
        keystoreAliasPassword: '${ANDROID_KEY_PASSWORD}',
        releaseType: 'AAB',
      },
    },
    plugins: {
      SplashScreen: {
        launchShowDuration: 1500,
        backgroundColor: config.backgroundColor || '#0f1412',
      },
    },
  };
}

export const androidAdapter = {
  id: 'android',
  name: 'Android (APK / AAB)',
  category: 'mobile',
  formats: ['Signed APK', 'AAB (Play Store)', 'Play Project .zip', 'Capacitor/Gradle Config'],
  requiresExternalTools: false,
  externalRequirements: ['Android SDK & Gradle (only for native Capacitor/Gradle builds; built-in APK/AAB engine needs zero tools)'],

  checkEnvironment(env = {}) {
    const hasNative = Boolean(env.androidSdk && env.gradle);
    return {
      ready: true,
      mode: hasNative ? 'native' : 'builtin',
      missing: hasNative ? [] : ['ANDROID_HOME / Android SDK', 'Gradle'],
      notes: hasNative
        ? 'Both built-in zero-SDK APK/AAB engine and native Gradle toolchain are available.'
        : 'Built-in zero-SDK APK/AAB browser engine is ready. Native Capacitor/Gradle builds require Android SDK and Gradle.',
    };
  },

  validate({ project }) {
    const base = validateCommonProject({ project });
    const vc = Number(project?.versionCode);
    if (!Number.isInteger(vc) || vc < 1) {
      base.errors.push('Android versionCode must be a positive integer (>= 1).');
      base.valid = false;
    }
    return base;
  },

  async build({ project, config, mode, log, setProgress }) {
    if (mode === 'config') {
      setProgress(60, 'Generating Capacitor Android configuration...');
      const cap = generateCapacitorAndroidConfig(project, config);
      const data = toBytes(JSON.stringify(cap, null, 2));
      log('Generated capacitor.config.android.json with environment-variable signing placeholders (zero hardcoded secrets).');
      return {
        artifacts: [{ name: `${slugify(project.name)}-capacitor.android.json`, mime: 'application/json', data }],
      };
    }
    if (typeof globalThis.document !== 'undefined') {
      const btnId = mode === 'aab' ? 'aabBtn' : mode === 'play' ? 'playBtn' : 'buildBtn';
      const btn = globalThis.document.getElementById(btnId);
      if (btn && !btn.disabled) {
        log(`Delegating ${btnId} to built-in pure-JS ApkCore engine (DEX_B64 + v2/JAR v1 signer).`);
        btn.click();
        return {
          status: 'delegated',
          message: `Triggered built-in Android builder (${btnId}). Check the Build Log & APK dialog for real verified output.`,
          artifacts: [],
        };
      }
    }
    return {
      status: 'unavailable',
      message: 'Headless Android APK/AAB build requires browser Web Crypto UI or installed Android SDK + Gradle. Run scripts/environment-check.js or export mode="config".',
      artifacts: [],
    };
  },
};
