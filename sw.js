// GetIN offline cache. Makes repeat visits fast on slow networks and lets the site open with no signal.
// Pages and live data: try the network first (4 s), then fall back to the saved copy.
// Fonts, pictures, question banks and libraries: use the saved copy and refresh it in the background.
// Database calls (supabase.co) are never cached.
const V = 'getin-v1';
const SHELL = ['./', 'index.html', 'favicon.svg', 'manifest.webmanifest', 'icon-192.png',
  'assets/vendor/supabase-2.121.0.mjs',
  'assets/fonts/inter-tight-latin-400-normal.woff2', 'assets/fonts/inter-tight-latin-500-normal.woff2',
  'assets/fonts/inter-tight-latin-600-normal.woff2', 'assets/fonts/inter-tight-latin-700-normal.woff2',
  'assets/fonts/geist-mono-latin-400-normal.woff2', 'assets/fonts/geist-mono-latin-500-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

function networkFirst(req, key) {
  return caches.open(V).then(c => new Promise(resolve => {
    let done = false;
    const fallback = () => c.match(key || req, { ignoreSearch: true }).then(r => r && !done && (done = true, resolve(r)));
    const t = setTimeout(fallback, 4000);
    fetch(req).then(r => {
      clearTimeout(t);
      if (r.ok) c.put(key || req, r.clone());
      if (!done) { done = true; resolve(r); }
    }).catch(() => { clearTimeout(t); fallback().then(() => { if (!done) { done = true; resolve(Response.error()); } }); });
  }));
}
function staleWhileRevalidate(e) {
  return caches.open(V).then(c => c.match(e.request).then(hit => {
    const net = fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }).catch(() => hit);
    if (hit) { e.waitUntil(net); return hit; }
    return net;
  }));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (/supabase\.co$/.test(u.hostname)) return;
  const same = u.origin === self.location.origin;
  if (req.mode === 'navigate' && same) { e.respondWith(networkFirst(req, 'index.html')); return; }
  if (same && /(supabase-config\.js|\.json|\.webmanifest)$/.test(u.pathname)) { e.respondWith(networkFirst(req)); return; }
  if (same && /\/(assets|qbank)\/|\.(png|svg|jpg|webp|woff2|mjs|js)$/.test(u.pathname)) { e.respondWith(staleWhileRevalidate(e)); return; }
  if (u.hostname === 'cdn.jsdelivr.net' && /@(mediapipe|\d)|pdfjs-dist@/.test(u.pathname)) { e.respondWith(staleWhileRevalidate(e)); return; }
});
