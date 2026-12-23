const name = "wayfare-personal-v13";
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      let c = await caches.open(name);
      await c.addAll([
        "/",
        "/icon.svg",
        "/icon-192.png",
        "/icon-512.png",
        "/maskable.png",
        "/manifest.webmanifest",
      ]);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (let k of await caches.keys())
        if (k.startsWith("wayfare-") && k !== name) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  let url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== location.origin ||
    ![
      "/",
      "/index.html",
      "/icon.svg",
      "/icon-192.png",
      "/icon-512.png",
      "/maskable.png",
      "/manifest.webmanifest",
    ].includes(url.pathname)
  )
    return;
  let key = url.pathname === "/index.html" ? "/" : url.pathname;
  event.respondWith(
    (async () => {
      let c = await caches.open(name);
      try {
        let res = await fetch(event.request);
        if (res.ok) await c.put(key, res.clone());
        return res;
      } catch {
        return (await c.match(key)) || Response.error();
      }
    })(),
  );
});
