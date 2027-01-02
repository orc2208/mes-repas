// Cap : toujours la dernière version en ligne (sans le cache HTTP de 10 min de GitHub Pages), copie locale si hors ligne.
const C='cap-v6';const A=['./','./index.html','./menu.js','./combi.js','./cap.js','./corps.js','./compris.js','./cap.css','./gabarito.woff2','./manifest.webmanifest','./logo-192.png','./logo-512.png','./logo-180.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(A.map(a=>fetch(a,{cache:'reload'}).then(r=>r.ok&&c.put(a,r)).catch(()=>{})))));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim();});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
if(u.pathname.endsWith('config.js'))return;
e.respondWith(fetch(e.request.url,{cache:'no-cache',credentials:'same-origin'}).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));}return r;}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'))));});

// Notifications envoyées par le serveur (fonction « rappels »), même appli fermée
self.addEventListener('push',e=>{let n={};try{n=e.data.json()}catch{}e.waitUntil(self.registration.showNotification(n.t||'Cap',{body:n.x||'',icon:'logo-192.png',badge:'logo-192.png',tag:n.tag||'cap',data:{u:n.u||'#jour'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const h=String((e.notification.data||{}).u||'');const u=new URL(/^#[a-z]+$/.test(h)?h:'#jour',self.registration.scope).href;
e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async l=>{const c=l.find(x=>x.url.startsWith(self.registration.scope));if(c){try{await c.focus();await c.navigate(u);return}catch{}}return self.clients.openWindow(u)}))});
