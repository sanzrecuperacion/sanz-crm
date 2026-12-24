/* SANZ CRM — service worker
   - Librerías (React, Firebase, Recharts, fuentes): versión fija → caché primero (instantáneo).
   - La página (index.html): red primero con 3s de margen; si la red va lenta o no hay, usa la copia guardada.
   - Firebase (datos) NUNCA pasa por aquí: lo gestiona Firestore con su propia caché offline. */
const CACHE = 'sanz-crm-v3';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const LIB_HOSTS = ['cdn.jsdelivr.net', 'unpkg.com', 'www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (LIB_HOSTS.includes(url.hostname)) {
    if (url.hostname === 'www.gstatic.com' && !url.pathname.startsWith('/firebasejs/')) return;
    e.respondWith(caches.open(CACHE).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
      return res;
    }))));
    return;
  }
  if (url.origin === self.location.origin && (url.pathname.startsWith('/api/') || url.pathname.startsWith('/g/') || url.pathname.startsWith('/a/'))) return; // archivos de calendario: siempre del servidor
  if (url.origin === self.location.origin && (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/'))) {
    e.respondWith(caches.open(CACHE).then(c => {
      const net = fetch(req).then(res => { if (res && res.ok) c.put(req, res.clone()); return res; });
      const timeout = new Promise(r => setTimeout(r, 3000)).then(() => c.match(req));
      return Promise.race([net.catch(() => c.match(req)), timeout.then(hit => hit || net)]).then(r => r || net);
    }));
  }
});
