const CACHE_NAME = 'darsly-shell-v3';
const SCOPE = new URL(self.registration.scope);
const BASE = SCOPE.pathname.replace(/\/$/, '');
const SHELL = [
  `${BASE}/`,
  `${BASE}/index.html`,
  `${BASE}/config.js`,
  `${BASE}/styles.css`,
  `${BASE}/app.js`,
  `${BASE}/admin.js`,
  `${BASE}/manifest.json`,
  `${BASE}/assets/icon.svg`,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;

  // Never cache API calls. (On split deploy API is cross-origin and won't match this.)
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith(`${BASE}/api/`)) {
    event.respondWith(fetch(event.request));
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resp) => {
        const copy = resp.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return resp;
      }).catch(() => caches.match(`${BASE}/index.html`) || caches.match(`${BASE}/`));
    })
  );
});
