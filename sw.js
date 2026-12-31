// Mes repas : toujours la dernière version en ligne (sans le cache HTTP de 10 min de GitHub Pages), copie locale si hors ligne.
const C='mes-repas-v17';const A=['./','./index.html','./menu.js','./gabarito.woff2','./manifest.webmanifest','./icon-192.png','./icon-512.png','./apple-touch-icon.png','./icon-180.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(A.map(a=>fetch(a,{cache:'reload'}).then(r=>r.ok&&c.put(a,r)).catch(()=>{})))));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim();});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
if(u.pathname.endsWith('config.js'))return;
e.respondWith(fetch(e.request.url,{cache:'no-cache',credentials:'same-origin'}).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));}return r;}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'))));});
