const BASE_PATH = new URL(self.registration.scope).pathname;
const CACHE = 'zenithmath-geometry-shell-v3';
const SHELL = [BASE_PATH, `${BASE_PATH}manifest.webmanifest`];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('zenithmath-geometry-shell-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then((cache) =>
          cache.put(event.request, copy).catch((error) => {
            console.warn('ZenithMath konnte diese Ressource nicht offline zwischenspeichern.', error);
          }),
        );
      }
      return response;
    }).catch(() =>
      caches.match(event.request).then((cached) => cached || caches.match(BASE_PATH)),
    ),
  );
});
