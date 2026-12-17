// Offline play (SPEC section 19). The page is fetched fresh when online and comes from the
// cache when not; built files have hashed names, so a cached copy is always the right one.
const CACHE = 'living-planet';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = await fetch('./', { cache: 'no-cache' });
      const html = await page.clone().text();
      await cache.put('./', page);
      const files = [
        ...html.matchAll(/(?:src|href)="\.?\/?([^"]+\.(?:js|css|png|svg|webmanifest))"/g),
      ];
      await cache.addAll(files.map((m) => m[1]));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          void caches.open(CACHE).then((cache) => cache.put('./', copy));
          return response;
        })
        .catch(() => caches.match('./')),
    );
    return;
  }
  // shortcut: files from older builds stay cached; prune them if the cache ever grows large.
  event.respondWith(
    // Ignore Vary: a file's hashed name already says which build it is from.
    caches.match(request, { ignoreVary: true }).then(
      (hit) =>
        hit ??
        fetch(request).then((response) => {
          const copy = response.clone();
          if (response.ok) void caches.open(CACHE).then((cache) => cache.put(request, copy));
          return response;
        }),
    ),
  );
});
