"use strict";
if(!new URL(self.registration.scope).pathname.endsWith("/lite/"))throw Error("Dedicated Lite scope required");
const CACHE="pistolbyte-lite-shell-v4";
const paths=["lite.html","style.css?v=4","lite-manifest.json","lite-history.js","lite-input.js","lite-store.js","lite-queue.js","lite-exchange.js","lite-delivery.js","lite-config.js","lite-bootstrap.js","lite-auth.js","lite-app.js"];
const allowed=new Set(paths.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll([...allowed]))));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("pistolbyte-lite-shell-")&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET"||!allowed.has(e.request.url))return;
 e.respondWith(fetch(e.request).catch(async()=>{const c=await caches.open(CACHE);return await c.match(e.request)||Response.error();}));
});
