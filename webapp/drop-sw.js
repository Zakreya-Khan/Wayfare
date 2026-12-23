const release = "wayfare-drop-__VERSION__";
const files = [
  "/",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/maskable.png",
  "/icon.svg",
];
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(release);
      const response = await fetch("/", {
        cache: "reload",
        credentials: "same-origin",
      });
      if (
        !response.ok ||
        new URL(response.url).origin !== location.origin ||
        !(await response.clone().text()).includes('<meta name="wayfare-drop"')
      )
        throw Error("Sign in and retry");
      await cache.addAll(files.slice(1));
      await cache.put("/", response);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      for (const name of await caches.keys())
        if (name.startsWith("wayfare-drop-") && name !== release)
          await caches.delete(name);
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  const key = url.pathname === "/index.html" ? "/" : url.pathname;
  if (!files.includes(key)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(release);
      const cached = await cache.match(key, { ignoreVary: true });
      if (cached) return cached;
      const response = await fetch(key, { cache: "reload" });
      if (response.ok && key !== "/") await cache.put(key, response.clone());
      return response;
    })(),
  );
});
