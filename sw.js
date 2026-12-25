const SHELL='itqan-shell-v2', PAGES='itqan-pages-v1';
const FILES=['./','index.html','data.js','app.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('itqan-')&&n!==SHELL&&n!==PAGES).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(/\/pages\/\d{3}\.webp$/.test(u.pathname)){
    e.respondWith(caches.open(PAGES).then(async c=>{
      const hit=await c.match(u.pathname); if(hit)return hit;
      const r=await fetch(e.request); if(r.ok)await c.put(u.pathname,r.clone()); return r;
    }));return;
  }
  e.respondWith(caches.open(SHELL).then(async c=>{
    const hit=await c.match(e.request,{ignoreSearch:true})||(e.request.mode==='navigate'&&await c.match('./'));
    const net=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r});
    if(hit){e.waitUntil(net.catch(()=>{}));return hit}
    return net;
  }));
});
