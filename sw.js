// 讓頁面在沒有網路時也打得開。有網路時一律先抓最新版。
const CACHE = 'elabnote-3.1.0';
const SHELL = ['./', 'index.html', 'css/app.css?v=31', 'manifest.json?v=3', 'icon-192.png?v=3', ...['app', 'core', 'store', 'forms', 'flow', 'views', 'upload'].map(n => `js/${n}.js`)];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('elabnote-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = () => c.match(e.request, { ignoreSearch: e.request.mode === 'navigate' });
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    const slow = new Promise(r => setTimeout(r, 4000)).then(hit);
    try { return (await Promise.race([net, slow])) || (await net); } catch { return (await hit()) || (e.request.mode === 'navigate' && (await c.match('index.html'))) || Response.error(); }
  })());
});
