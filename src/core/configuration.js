/**
 * Centralized configuration manager with defaults, validation, and safe persistence.
 * Never stores keystore passwords or signing secrets.
 */

const STORAGE_KEY = 'uab-config-v1';

const FORBIDDEN_SECRET_KEYS = /password|secret|privatekey|keystorepass|api[_-]?key|token/i;

export const DEFAULT_CONFIG = Object.freeze({
  appName: 'My App',
  appId: 'com.example.myapp',
  versionName: '0.0.1',
  versionCode: 1,
  entry: 'index.html',
  themeColor: '#1c5fd0',
  backgroundColor: '#0f1412',
  orientation: 'portrait',
  defaultPlatforms: ['web', 'android'],
  parallelBuilds: false,
  strictValidation: true,
  outputDir: 'dist',
  profiles: {
    debug: { minify: false, sourceMaps: true, signed: false },
    release: { minify: true, sourceMaps: false, signed: true },
  },
  activeProfile: 'release',
});

function sanitizeForPersistence(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (FORBIDDEN_SECRET_KEYS.test(k)) continue;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = sanitizeForPersistence(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export class ConfigurationManager {
  constructor(initial = {}, storage = globalThis.localStorage) {
    this._storage = storage || null;
    this._config = structuredClone(DEFAULT_CONFIG);
    this.load();
    if (initial && Object.keys(initial).length) this.update(initial, { persist: false });
  }

  getAll() {
    return structuredClone(this._config);
  }

  get(key, fallback) {
    return key in this._config ? this._config[key] : fallback;
  }

  update(patch, { persist = true } = {}) {
    if (!patch || typeof patch !== 'object') return this.getAll();
    const safe = sanitizeForPersistence(patch);
    this._config = { ...this._config, ...safe };
    if (persist) this.save();
    return this.getAll();
  }

  getActiveProfile() {
    const name = this._config.activeProfile || 'release';
    return {
      name,
      ...(this._config.profiles?.[name] || DEFAULT_CONFIG.profiles.release),
    };
  }

  reset() {
    this._config = structuredClone(DEFAULT_CONFIG);
    this.save();
    return this.getAll();
  }

  load() {
    if (!this._storage?.getItem) return;
    try {
      const raw = this._storage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        this._config = { ...structuredClone(DEFAULT_CONFIG), ...sanitizeForPersistence(parsed) };
      }
    } catch {
      // Ignore corrupt storage gracefully
    }
  }

  save() {
    if (!this._storage?.setItem) return false;
    try {
      this._storage.setItem(STORAGE_KEY, JSON.stringify(sanitizeForPersistence(this._config)));
      return true;
    } catch {
      return false;
    }
  }
}
