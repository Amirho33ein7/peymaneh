/* Peymaneh offline app shell. External APIs are intentionally never cached. */
const CACHE_NAME = 'peymaneh-shell-v1';
const APP_SCOPE = new URL(self.registration.scope);
const PRECACHE_URLS = [
  new URL('./', APP_SCOPE).href,
  new URL('index.html', APP_SCOPE).href,
  new URL('manifest.webmanifest', APP_SCOPE).href,
  new URL('icon.svg', APP_SCOPE).href,
  new URL('OFL.txt', APP_SCOPE).href
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== APP_SCOPE.origin || !url.pathname.startsWith(APP_SCOPE.pathname)) return;
  const isNavigation = request.mode === 'navigate';
  const isStaticAsset = /\.(?:html|webmanifest|svg|woff2|png|jpe?g|webp|css|js)$/i.test(url.pathname);
  if (!isNavigation && !isStaticAsset) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request) || (isNavigation ? await cache.match(new URL('index.html', APP_SCOPE).href) : null);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
    return response;
  })().catch(async () => {
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(new URL('index.html', APP_SCOPE).href) || Response.error();
  }));
});
