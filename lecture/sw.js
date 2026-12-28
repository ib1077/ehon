const key='grip100-lecture-v010-'+self.registration.scope;
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['./index.html','./192.png','./512.png','./manifest.webmanifest'])).then(()=>self.skipWaiting()));
self.onactivate=e=>e.waitUntil(self.clients.claim());
self.onfetch=e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(key).then(async c=>(await c.match(e.request.mode==='navigate'?'./index.html':e.request))||fetch(e.request)))};
