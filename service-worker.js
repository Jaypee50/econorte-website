/* Eco Norte PWA service worker - build 18 */
const CACHE_NAME = 'econorte-site-v18';
const CACHE_PREFIX = 'econorte-site-';
const CORE_FILES = [
  './', './index.html', './manifest.webmanifest', './css/styles.css',
  './js/data.js', './js/app.js', './assets/eco-norte-mark.svg',
  './assets/images/basud.jpg', './assets/images/capalonga.jpg', './assets/images/daet.jpg',
  './assets/images/jose_panganiban.jpg', './assets/images/labo.jpg', './assets/images/mercedes.jpg',
  './assets/images/paracale.jpg', './assets/images/san_lorenzo_ruiz.jpg', './assets/images/san_vicente.jpg',
  './assets/images/santa_elena.jpg', './assets/images/talisay.jpg', './assets/images/vinzons.jpg',
  './assets/images/basud_before.jpg', './assets/images/basud_after.jpg',
  './assets/images/capalonga_before.jpg', './assets/images/capalonga_after.jpg',
  './assets/images/daet_before.jpg', './assets/images/daet_after.jpg',
  './assets/images/jose_panganiban_before.jpg', './assets/images/jose_panganiban_after.jpg',
  './assets/images/labo_before.jpg', './assets/images/labo_after.jpg',
  './assets/images/mercedes_before.jpg', './assets/images/mercedes_after.jpg',
  './assets/images/paracale_before.jpg', './assets/images/paracale_after.jpg',
  './assets/images/san_lorenzo_ruiz_before.jpg', './assets/images/san_lorenzo_ruiz_after.jpg',
  './assets/images/san_vicente_before.jpg', './assets/images/san_vicente_after.jpg',
  './assets/images/santa_elena_before.jpg', './assets/images/santa_elena_after.jpg',
  './assets/images/talisay_before.jpg', './assets/images/talisay_after.jpg',
  './assets/images/vinzons_before.jpg', './assets/images/vinzons_after.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  const url = new URL(request.url);
  // Authentication and account API responses must never enter the offline cache.
  if (url.pathname.startsWith('/api/')) return;
  const isPageOrCode = request.mode === 'navigate' || /\.(?:html|css|js)$/i.test(url.pathname);

  if (isPageOrCode) {
    // Network-first for pages and code prevents a previous build from staying stuck in cache.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request, { cache: 'no-store' });
        if (response && response.ok) {
          const cacheKey = new Request(url.origin + url.pathname);
          await cache.put(cacheKey, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        if (request.mode === 'navigate') {
          return (await cache.match('./index.html')) || Response.error();
        }
        return Response.error();
      }
    })());
    return;
  }

  // Images and other static assets are cache-first for offline use.
  event.respondWith(caches.match(request, { ignoreSearch: true }).then((cached) => {
    if (cached) return cached;
    return fetch(request).then((response) => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    });
  }));
});
