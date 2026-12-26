importScripts('./version.js');
const CACHE_PREFIX = 'ehon-pwa-';
const CACHE_NAME = CACHE_PREFIX + EHON_VERSION;
const SHELL = ['./print.html', './print.css', './print-layout.js', './print.js', './', './index.html', './version.js', './update.js', './app.js', './style.css', './manifest.webmanifest', './catalog.json', './icons/icon-192-book.png', './icons/icon-512-book.png', './icons/maskable-512-book.png', './icons/apple-touch-icon-book.png'];
const READY = new URL('./__offline_ready__', self.registration.scope).href;
// This release changes routing only. Reuse the unchanged illustrations on
// the 1.4.0 -> 1.4.1 upgrade, without copying or removing the previous edition.
async function savedPicture(url) {
 if (EHON_VERSION !== '1.4.1' || !url.startsWith(new URL('images/', self.registration.scope).href)) return;
 const cacheName = CACHE_PREFIX + '1.4.0';
 if (!(await caches.match(READY, {cacheName}))) return;
 return caches.match(url, {cacheName});
}
self.addEventListener('install', event => {
 event.waitUntil((async () => {
  const cache = await caches.open(CACHE_NAME);
  async function save(path) {
   const url = new URL(path, self.registration.scope);
   if (!url.href.startsWith(self.registration.scope)) throw new Error('Out of scope');
   const picture = await savedPicture(url.href);
   if (picture) return picture;
   const response = await fetch(new Request(url.href, {cache:'reload'}));
   if (!response.ok) throw new Error('Fetch failed: ' + path);
   await cache.put(url.href, response.clone());
   return response;
  }
  try {
   for (const file of SHELL) await save(file);
   const catalog = await (await cache.match(new URL('./catalog.json', self.registration.scope).href)).json();
   for (const item of catalog) {
    if (!item.data) continue;
    const data = await (await save(item.data)).json();
    for (const image of new Set((data.pages || data).map(p => p.image).filter(Boolean))) await save(image);
   }
   await cache.put(READY, new Response(EHON_VERSION));
  } catch (error) {
   await caches.delete(CACHE_NAME);
   throw error;
  }
 })());
});
self.addEventListener('message', event => {
 event.waitUntil((async () => {
  const cache = await caches.open(CACHE_NAME);
  const ready = !!(await cache.match(READY));
  if (event.data?.type === 'STATUS') event.ports[0]?.postMessage({version:EHON_VERSION, ready});
  if (event.data?.type === 'ACTIVATE' && ready) await self.skipWaiting();
 })());
});
self.addEventListener('activate', event => {
 // Retain previous working caches; never touch user data or another app.
 event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', event => {
 if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
 // GRIP 100 has its own home page and offline files.
 const path = new URL(event.request.url).pathname;
 const grip = new URL('./grip100/', self.registration.scope).pathname;
 if (path === grip.slice(0, -1) || path.startsWith(grip)) return;
 event.respondWith((async () => {
  const cache = await caches.open(CACHE_NAME);
  const cached = (await cache.match(event.request)) || (await savedPicture(event.request.url));
  if (cached) return cached;
  if (event.request.mode === 'navigate') return (await cache.match(new URL('./index.html', self.registration.scope).href)) || Response.error();
  try { return await fetch(event.request); } catch (_) { return Response.error(); }
 })());
});
