// GRIP 100 · Offline assets are local to this installation path.
// Increment RELEASE whenever the app or its assets change.
'use strict';
const RELEASE = '0.0.5';
const ROOT = new URL(self.registration.scope);
const PREFIX = 'grip100:' + ROOT.pathname + ':';
const CACHE = PREFIX + RELEASE + '-46948f8dd831';
const SHELL = [
  'index.html', 'manifest.webmanifest', 'pwa.js',
  'gfx/neutral.webp', 'gfx/pearl.webp', 'gfx/tyre.webp', 'gfx/ridge.webp',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'
];
const assets = new Map(SHELL.map(file => {
  const u = new URL(file, ROOT);
  return [u.pathname, u.href];
}));
const HOME = new URL('index.html', ROOT).href;
async function isComplete() {
  if (!(await caches.has(CACHE))) return false;
  const cache = await caches.open(CACHE);
  const present = new Set((await cache.keys()).map(key => key.url));
  return Array.from(assets.values()).every(url => present.has(url));
}
// All resources are staged together. An unsuccessful download cannot replace the active version.
async function save() {
  const cache = await caches.open(CACHE);
  const requests = Array.from(assets.values(), url => new Request(url, {
    credentials:'same-origin', mode:'same-origin', cache:'reload', redirect:'error'
  }));
  await cache.addAll(requests);
  const html = await cache.match(HOME);
  if (!html || !(await html.text()).includes('name="grip-version" content="'+RELEASE+'"')) {
    throw new Error('GRIP 100 page does not match the worker');
  }
  const manifest = await (await cache.match(assets.get(new URL('manifest.webmanifest', ROOT).pathname))).json();
  if (manifest.short_name !== 'GRIP 100' || !(await isComplete())) throw new Error('Incomplete installation');
}
self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    if (await isComplete()) return;
    try { await save(); }
    catch(err) { await caches.delete(CACHE); throw err; }
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    if (!(await isComplete())) throw new Error('Incomplete cache');
    await self.clients.claim();
    const old = (await caches.keys()).filter(k => k.startsWith(PREFIX) && k!==CACHE);
    await Promise.all(old.map(k=>caches.delete(k)));
  })());
});
self.addEventListener('message', event => {
  const action = event.data && event.data.type;
  if (!['GRIP_STATUS','GRIP_ACTIVATE','GRIP_REPAIR'].includes(action)) return;
  event.waitUntil((async()=>{
    let ready=await isComplete();
    if (!ready && action==='GRIP_REPAIR'){
      try { await save(); ready=await isComplete(); } catch { ready=false; }
    }
    if (action==='GRIP_ACTIVATE' && ready) await self.skipWaiting();
    if (event.ports[0]) event.ports[0].postMessage({app:'grip100',version:RELEASE,ready});
  })());
});
self.addEventListener('fetch', event => {
  const request=event.request;
  if(request.method!=='GET'||request.headers.has('range'))return;
  const url=new URL(request.url);
  if(url.origin!==ROOT.origin || !url.pathname.startsWith(ROOT.pathname))return;
  // Never turn a sibling app, unknown document, or authentication URL into this app.
  const key=url.pathname===ROOT.pathname ? HOME : assets.get(url.pathname);
  if(!key)return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const hit=await cache.match(key);
    if(hit)return hit;
    return fetch(request);
  })());
});
