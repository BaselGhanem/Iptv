"use strict";
// Cache only our own static app shell. Never capture subscription, API, or stream requests.
const key="basel-flix-mobile-shell-1.4.35";
const shell=["./","index.html","desktop-entry.js","mobile-install.js","provider.js","app.js","style.css",
 "manifest.webmanifest","basel-flix-icon.png","basel-flix-launcher.png","basel-flix-mobile-192.png","basel-flix-mobile-512.png",
 "fonts/cairo.woff2","fonts/almarai-regular.woff2","fonts/almarai-bold.woff2","intro-sound.wav","playback-error.jpg"];
const root=new URL(self.registration.scope);
const allowed=new Set(shell.map(path=>new URL(path,root).pathname));
self.addEventListener("install",event=>event.waitUntil(caches.open(key).then(cache=>cache.addAll(shell)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith("basel-flix-mobile-shell-")&&name!==key)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==root.origin||!allowed.has(url.pathname)||url.searchParams.has("username")||url.searchParams.has("password"))return;
 event.respondWith((async()=>{
  const cache=await caches.open(key),cacheKey=url.origin+url.pathname;
  try{
   const response=await fetch(request);
   if(response.ok){try{await cache.put(cacheKey,response.clone())}catch{}}
   if(!response.ok&&response.status>=500)return (await cache.match(cacheKey))||response;
   return response;
  }catch{
   return (await cache.match(cacheKey))||
     (request.mode==="navigate"&&await cache.match(new URL("./",root).href))||
     new Response("",{status:503});
  }
 })());
});
