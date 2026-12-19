// Retire the legacy Vela app shell only. Independent /v/ sites remain untouched.
const root=new URL(self.registration.scope);
const canonical=new URL("https://cydpixl.github.io/vela-next/");
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith("vela-shell-")).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
  const url=new URL(event.request.url);
  if(event.request.mode!=="navigate"||url.origin!==root.origin||![root.pathname,root.pathname+"index.html"].includes(url.pathname))return;
  const target=new URL(canonical);target.search=url.search;
  event.respondWith(Promise.resolve(Response.redirect(target.href,302)));
});
