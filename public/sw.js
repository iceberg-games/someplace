const CACHE = "someplace-offline-v2";
const OFFLINE = "/offline.html";
const ASSETS = [OFFLINE, "/offline-scenes.js", "/logo-transparent.png", "/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("someplace-offline-") && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.open(CACHE).then((cache) => cache.match(OFFLINE))));
    return;
  }
  const url = new URL(req.url);
  if (url.origin === self.location.origin && ASSETS.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(req)) || fetch(req);
    })());
  }
});
