// Service worker : garde le site disponible hors-ligne.
// Change VERSION à chaque mise en ligne pour forcer la mise à jour sur le téléphone.
const VERSION = 'v2';
const CACHE = 'ma-journee-' + VERSION;
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'logic.js', 'config.js', 'theme.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // On ne met en cache que les fichiers du site lui-même + le SDK Firebase (versionné, donc immuable).
  const sameOrigin = url.origin === self.location.origin;
  const firebaseSdk = url.origin === 'https://www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (!sameOrigin && !firebaseSdk) return;
  // Réseau d'abord (pour avoir les mises à jour), cache si hors-ligne.
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((r) => r || caches.match('index.html')))
  );
});
