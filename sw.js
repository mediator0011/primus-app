/* PRIMUS service worker: офлайн-работа.
   При любом изменении файлов увеличьте VERSION. Новая версия скачивается в фоне,
   а приложение показывает кнопку «Обновить»: так у пользователя не смешиваются старые и новые файлы. */
const VERSION='primus-2.1.0';
const SHELL=['./','index.html','styles.css','js/native.js','js/app.js','js/store.js','js/demo.js','js/qrcode.js','manifest.json',
  'fonts/manrope-cyrillic.woff2','fonts/manrope-latin.woff2','fonts/manrope-latin-ext.woff2',
  'fonts/cormorant-cyrillic.woff2','fonts/cormorant-latin.woff2','fonts/cormorant-latin-ext.woff2',
  'icons/icon.svg','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-192.png','icons/icon-maskable-512.png','icons/apple-touch-icon.png','icons/favicon-32.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('primus')&&k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('message',e=>{if(e.data==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);if(url.origin!==location.origin)return;
  if(req.mode==='navigate'){e.respondWith(caches.open(VERSION).then(c=>c.match('index.html')).then(r=>r||fetch(req)).catch(()=>caches.match('index.html')));return}
  e.respondWith(caches.open(VERSION).then(c=>c.match(req,{ignoreSearch:true}).then(hit=>hit||fetch(req).then(r=>{if(r.ok&&url.pathname.match(/\.(js|css|woff2|png|svg|json)$/))c.put(req,r.clone());return r}))));
});
