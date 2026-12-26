// Offline support. Change VERSION whenever you edit any app file.
const VERSION = 'gymlog-v1';
const FILES = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'app.js', 'calc.js', 'calendar.js', 'charts.js',
  'exercises.js', 'home.js', 'progress.js', 'settings.js', 'store.js', 'timer.js', 'ui.js', 'workout.js',
  'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('gymlog-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (cache) =>
    (await cache.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
