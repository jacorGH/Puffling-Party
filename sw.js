// Offline cache. Game files are network-first (so a fresh GitHub push always wins when online)
// and fall back to the cache offline. CDN files (three.js, fonts) are cache-first.
const V = 'pp-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const cdn = /(^|\.)(jsdelivr\.net|googleapis\.com|gstatic\.com)$/.test(url.hostname);
  if (url.origin !== location.origin && !cdn) return;
  e.respondWith((async () => {
    const cache = await caches.open(V);
    if (cdn) {
      const hit = await cache.match(req); if (hit) return hit;
      const res = await fetch(req); if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res;
    }
    try { const res = await fetch(req, { cache: 'no-cache' }); if (res.ok) cache.put(req, res.clone()); return res; }
    catch { const hit = await cache.match(req); if (hit) return hit; throw new Error('offline'); }
  })());
});
