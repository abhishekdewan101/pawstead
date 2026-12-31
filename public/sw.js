const CACHE_NAME = 'pawstead-pwa-v14';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Always fetch fresh HTML/JS/CSS from network (bypassing HTTP cache on navigation) so live updates show immediately!
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const isNav = event.request.mode === 'navigate' || event.request.destination === 'document';
  event.respondWith(
    fetch(event.request, isNav ? { cache: 'no-store' } : undefined)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic' && !isNav) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
