/* Abre offline. Código: rede primeiro, cache se falhar. Arte e fontes: cache primeiro.
   As chamadas para a planilha não passam por aqui: os últimos dados ficam no localStorage. */
const CACHE = 'rdb-1';
const BASE = ['./', 'index.html', 'manifest.json', 'css/app.css', 'js/config.js', 'js/sprites.js', 'js/util.js', 'js/calc.js', 'js/dados.js', 'js/cena.js', 'js/app.js'];
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(BASE);
    const arte = new Set();
    const css = await (await c.match('css/app.css')).text();
    for (const m of css.matchAll(/url\(\.\.\/(assets\/[^)]+)\)/g)) arte.add(m[1]);
    const html = await (await c.match('index.html')).text();
    for (const m of html.matchAll(/"(assets\/[^"]+)"/g)) arte.add(m[1]);
    await Promise.allSettled([...arte].map(u => c.add(u)));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('rdb-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const guarda = r => { if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); } return r; };
  const acha = () => caches.match(e.request, { ignoreSearch: true });
  e.respondWith(u.pathname.includes('/assets/')
    ? acha().then(r => r || fetch(e.request).then(guarda))
    : fetch(e.request).then(guarda).catch(async () => (await acha()) || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
