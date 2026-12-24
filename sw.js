/* Universal App Builder — lightweight offline-first Service Worker (v0.0.1) */
const CACHE_NAME = 'uab-shell-v0.0.1-r2';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './src/core/bootstrap/early-head.js',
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
  './public/icons/favicon.svg',
  './public/icons/header-logo.png',
  './public/icons/generated/icon-32.png',
  './public/icons/generated/icon-180.png',
  './public/icons/generated/icon-192.png',
  './public/icons/generated/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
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

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
