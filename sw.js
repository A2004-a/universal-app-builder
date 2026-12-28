/* Universal App Builder: offline support. Online, pages always get the newest files; offline, the last good copy. */
const CACHE_NAME = 'uab-shell-v0.1.3';
// Kept complete by scripts/validate-project.js, which compares this list with index.html and the modules it loads.
const CORE_ASSETS = [
  './',
  './index.html',
  './public/icons/favicon.svg',
  './public/icons/generated/icon-180.png',
  './public/icons/generated/icon-192.png',
  './public/icons/generated/icon-32.png',
  './public/icons/header-logo.png',
  './src/app.js',
  './src/components/build-launcher/build-launcher.js',
  './src/components/universal-panel/universal-panel.js',
  './src/components/workspace/inspector.js',
  './src/core/app-shell.js',
  './src/core/application.js',
  './src/core/bootstrap/early-body.js',
  './src/core/bootstrap/early-head.js',
  './src/core/build-engine.js',
  './src/core/configuration.js',
  './src/core/error-handler.js',
  './src/core/event-manager.js',
  './src/core/feature-registry.js',
  './src/core/logging/logger.js',
  './src/core/platform-ui.js',
  './src/core/plugin-manager.js',
  './src/core/project-manager.js',
  './src/core/state-management/store.js',
  './src/features/enhancements/01-core-controls.js',
  './src/features/enhancements/02-platform-and-settings.js',
  './src/features/enhancements/03-store-and-builds.js',
  './src/features/enhancements/04-mcp-and-agent-kit.js',
  './src/features/enhancements/05-studio-and-self-test.js',
  './src/features/enhancements/06-quality-and-ui-passes.js',
  './src/features/legacy-app/app-controller.js',
  './src/features/template-manager/templates.js',
  './src/hooks/lifecycle.js',
  './src/main.js',
  './src/platforms/adapter-contract.js',
  './src/platforms/android/adapter.js',
  './src/platforms/android/apk-core.js',
  './src/platforms/android/dex-payload.js',
  './src/platforms/ios/adapter.js',
  './src/platforms/ios/xcode-project.js',
  './src/platforms/shared/save-kit.js',
  './src/platforms/linux/adapter.js',
  './src/platforms/macos/adapter.js',
  './src/platforms/macos/host-payload.js',
  './src/platforms/macos/native-bundle.js',
  './src/platforms/web/adapter.js',
  './src/platforms/web/web-exporter.js',
  './src/platforms/windows/adapter.js',
  './src/services/ai-assistant/diagnostic-builder.js',
  './src/services/build-service/build-service.js',
  './src/services/build-service/builtin-build.js',
  './src/services/export-service/artifact-store.js',
  './src/services/export-service/export-service.js',
  './src/services/file-service/file-service.js',
  './src/services/notification-service/notifier.js',
  './src/services/signing-service/signing-service.js',
  './src/services/validation-service/project-analyzer.js',
  './src/styles/01-base.css',
  './src/styles/02-layout-patches.css',
  './src/styles/03-enhancements.css',
  './src/styles/04-ui-theme.css',
  './src/styles/05-universal-builder.css',
  './src/styles/06-platform-ui.css',
  './src/styles/07-native-app-shell.css',
  './src/styles/08-modern-design.css',
  './src/styles/09-studio-pro.css',
  './src/styles/10-top-level-polish.css',
  './src/styles/11-mac-and-launcher.css',
  './src/styles/12-workspace.css',
  './src/utils/bytes.js',
  './src/utils/path-safety.js',
  './src/utils/zip-utils.js',
  './manifest.webmanifest',
  './public/icons/generated/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => Promise.all(CORE_ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {}))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('uab-shell-') && k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {}));
        }
        return res;
      })
      .catch(async () => (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' && (await caches.match('./index.html'))) || Response.error())
  );
});
