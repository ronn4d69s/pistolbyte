"use strict";
if(!new URL(self.registration.scope).pathname.endsWith("/lite/"))throw Error("Dedicated Lite scope required");
const CACHE="pistolbyte-lite-shell-v5";
const entry=new URL("lite.html",self.registration.scope).href;
const paths=["lite.html","style.css?v=4","lite-manifest.json",...["history","input","store","queue","exchange","delivery","config","bootstrap","auth","app"].map(n=>"lite-"+n+".js?v=5")];
const allowed=new Set(paths.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener("install",e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll([...allowed].map(u=>new Request(u,{cache:"reload"})));await self.skipWaiting();})()));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 const u=new URL(e.request.url);
 if(e.request.mode==="navigate"&&u.origin===self.location.origin&&u.pathname===new URL(entry).pathname){
 e.respondWith(fetch(e.request,{cache:"no-store"}).catch(async()=>await (await caches.open(CACHE)).match(entry)||Response.error()));return;
 }
 if(!allowed.has(e.request.url))return;
 e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(e.request)||fetch(e.request,{cache:"reload"});})());
});
