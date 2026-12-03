/* kurye-sw.js — Kurye PWA service worker (offline kabuk + push altyapısı) */
const CACHE = 'kurye-v1';
const KABUK = ['/kurye', '/kurye.css', '/vardiya.css', '/kurye.js', '/kurye-paket.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(KABUK).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.pathname.startsWith('/api/')) return;         // API her zaman ağdan
  e.respondWith(
    fetch(e.request).then((r) => {
      const kopya = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, kopya)).catch(() => {});
      return r;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('/kurye')))
  );
});

// Push (F3'te FCM/WebPush ile doldurulacak)
self.addEventListener('push', (e) => {
  let veri = { title: 'Kurye', body: 'Yeni bildirim' };
  try { veri = e.data ? e.data.json() : veri; } catch (x) {}
  e.waitUntil(self.registration.showNotification(veri.title || 'Kurye', {
    body: veri.body || '', icon: '/kurye-icon.svg', badge: '/kurye-icon.svg',
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow('/kurye'));
});
