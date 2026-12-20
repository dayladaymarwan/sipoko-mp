/* sw.js — Service Worker PWA SIPOKO-MP (Static Assets Cache-First, GAS API Network-Only) */
const CACHE_VERSION = 'sipoko-mp-pwa-v2.9.1';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/config.js',
  './js/turbo-client.js',
  './js/demo-adapter.js',
  './js/app.js',
  './assets/favicon.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/logos/logo-1.jpg',
  './assets/logos/logo-2.jpg',
  './assets/logos/logo-3.jpg',
  './assets/logos/logo-4.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((k) => (k !== CACHE_VERSION ? caches.delete(k) : Promise.resolve())))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // Jangan pernah menyimpan respons API Google Apps Script di Service Worker
  if (url.origin.includes('script.google.com') || url.origin.includes('googleusercontent.com')) {
    return;
  }

  // Navigasi HTML: Network-first dengan fallback cache offline
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(event.request, copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Aset statis: Cache-first + revalidate di latar
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request)
        .then((netRes) => {
          if (netRes && netRes.status === 200 && url.origin === self.location.origin) {
            const clone = netRes.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(event.request, clone));
          }
          return netRes;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
