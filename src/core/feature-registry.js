/**
 * Runtime Feature Registry — allows Universal App Builder to self-discover,
 * classify, and honestly report the availability of every capability.
 */

export class FeatureRegistry {
  constructor() {
    /** @type {Map<string, object>} */
    this._features = new Map();
  }

  register(feature) {
    if (!feature?.id || !feature?.name) {
      throw new Error('Feature must have unique "id" and "name"');
    }
    this._features.set(feature.id, {
      id: feature.id,
      name: feature.name,
      category: feature.category || 'general',
      status: feature.status || 'available', // available | partial | unavailable | config-only
      source: feature.source || 'builtin',
      check: typeof feature.check === 'function' ? feature.check : null,
      notes: feature.notes || '',
    });
    return this._features.get(feature.id);
  }

  async inspect(id, context = {}) {
    const f = this._features.get(id);
    if (!f) return null;
    if (!f.check) return { ...f, check: undefined };
    try {
      const live = await f.check(context);
      return { ...f, check: undefined, ...live };
    } catch (err) {
      return { ...f, check: undefined, status: 'unavailable', notes: err?.message || String(err) };
    }
  }

  async listAll(context = {}) {
    const out = [];
    for (const id of this._features.keys()) {
      out.push(await this.inspect(id, context));
    }
    return out;
  }

  count() {
    return this._features.size;
  }
}

export function createDefaultFeatureRegistry(app) {
  const reg = new FeatureRegistry();
  const hasDom = () => typeof globalThis.document !== 'undefined';

  reg.register({ id: 'project-import', name: 'Project Import (Single HTML, Multi-File, ZIP)', category: 'projects', status: 'available', source: 'builtin' });
  reg.register({ id: 'project-analyzer', name: 'Automatic Project & Framework Analyzer', category: 'intelligence', status: 'available', source: 'builtin' });
  reg.register({ id: 'templates', name: 'Starter Project Templates', category: 'projects', status: 'available', source: 'builtin', check: () => ({ status: app?.templates?.list().length ? 'available' : 'unavailable' }) });
  reg.register({ id: 'html-editor', name: 'Inline File Editor & Markdown/TS Converter', category: 'editor', status: hasDom() ? 'available' : 'partial', notes: hasDom() ? 'Built-in file editor with Markdown & TypeScript support' : 'Requires browser UI' });
  reg.register({ id: 'device-preview', name: 'Live Sandboxed Device Preview', category: 'testing', status: hasDom() ? 'available' : 'partial', notes: hasDom() ? 'Built-in responsive phone, tablet & desktop preview' : 'Requires browser UI' });
  reg.register({ id: 'icon-editor', name: 'Icon Editor & Store Graphics Generator', category: 'assets', status: hasDom() ? 'available' : 'partial', notes: 'Canvas-based generator in browser UI' });
  reg.register({ id: 'signing-keys', name: 'Signing Key Manager & Secret Guard', category: 'security', status: 'available', source: 'builtin' });
  reg.register({ id: 'build-engine', name: '7-Stage Universal Build Engine', category: 'build', status: 'available', source: 'builtin' });
  reg.register({ id: 'web-pwa', name: 'Web / PWA Exporter (Manifest, SW, ZIP)', category: 'platform', status: 'available', source: 'builtin' });
  reg.register({ id: 'android-builtin', name: 'Android APK (v2) & AAB (JAR v1) Pure-JS Engine', category: 'platform', status: 'available', source: 'builtin' });
  reg.register({ id: 'android-native', name: 'Android Native Gradle / Capacitor Pipeline', category: 'platform', status: 'config-only', notes: 'Requires ANDROID_HOME + Gradle for native compilation' });
  reg.register({ id: 'windows-builtin', name: 'Windows .exe Stub & .msix Packager', category: 'platform', status: hasDom() ? 'available' : 'config-only', notes: 'Native NSIS/MSI/signed MSIX require external Windows tools' });
  reg.register({ id: 'macos-builtin', name: 'macOS .app.zip & UDIF .dmg Builder', category: 'platform', status: hasDom() ? 'available' : 'config-only', notes: 'Signing, Hardened Runtime, notarization, and PKG require macOS' });
  reg.register({ id: 'linux-builtin', name: 'Linux .tar.gz App Builder', category: 'platform', status: hasDom() ? 'available' : 'config-only', notes: 'AppImage/DEB/RPM/Flatpak/Snap require Linux/Docker' });
  reg.register({ id: 'ios-kit', name: 'iOS Web App & Xcode Kit Generator', category: 'platform', status: 'config-only', notes: 'Final IPA signing & App Store builds require macOS + Xcode + Apple Developer account' });
  reg.register({ id: 'mcp-agent-kit', name: 'Embedded MCP Server & Playwright Agent Kit', category: 'automation', status: hasDom() ? 'available' : 'partial', notes: 'Downloadable from Settings > Developer tools' });
  reg.register({ id: 'browser-self-test', name: 'Embedded Browser Self-Test Suite', category: 'qa', status: hasDom() ? 'available' : 'partial', notes: 'Run inside Build Pipeline > Self-test' });
  reg.register({ id: 'state-store', name: 'Reactive State Store (Undo/Redo)', category: 'core', status: 'available', source: 'builtin' });
  reg.register({ id: 'logger', name: 'Structured Redacting Logger', category: 'core', status: 'available', source: 'builtin' });
  reg.register({ id: 'security-guard', name: 'Path Traversal & Process Guard', category: 'security', status: 'available', source: 'builtin' });

  return reg;
}
