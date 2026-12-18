// Change the release number whenever the application files change.
const prefix = 'barnocraft:' + self.registration.scope + ':';
const cacheName = prefix + '11';
const game = new URL('play.html', self.registration.scope).href;

self.addEventListener('install', event => event.waitUntil((async () => {
  const page = await fetch(game, { cache: 'reload' });
  if (!page.ok) throw Error('Missing play.html');
  const html = await page.clone().text();
  const files = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);
  if (!files.includes('js/game.js')) throw Error('Incomplete play.html');
  for (const file of ['pyodide.js', 'pyodide.asm.js', 'pyodide.asm.wasm', 'pyodide-lock.json', 'python_stdlib.zip']) {
    files.push('js/lib/pyodide/' + file);
  }
  files.push('manifest.webmanifest', 'assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-512.png');
  const cache = await caches.open(cacheName);
  await cache.addAll(files.map(file => new Request(new URL(file, game), { cache: 'reload' })));
  await cache.put(game, page);
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
  }
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const url = new URL(request.url);
  url.search = '';
  // Existing home-screen shortcuts can still target the old root URL.
  if (url.href === self.registration.scope || url.href === new URL('index.html', self.registration.scope).href) {
    event.respondWith(fetch(request).catch(() => caches.open(cacheName).then(cache => cache.match(game))));
    return;
  }
  if (url.href !== game && !/\/(js\/.*\.js|js\/lib\/pyodide\/[^/]+|assets\/icon-\d+\.png|manifest\.webmanifest)$/.test(url.pathname)) return;
  event.respondWith(caches.open(cacheName).then(cache => cache.match(url.href)).then(hit => hit || fetch(request)));
});
