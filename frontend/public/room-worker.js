/* global self, caches, fetch, URL */
const CACHE = 'focoya-offline-v1';
const FALLBACK = '/offline.html';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(FALLBACK)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('focoya-offline-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

// Only the public fallback is cached. Never intercept API, media, or private room data.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(fetch(request).catch(() => caches.match(FALLBACK, { cacheName: CACHE })));
});
