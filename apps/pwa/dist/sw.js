const buildId = "98c85d370f432678";
const buildFiles = ["assets/index-Cm83d6dW.css","assets/index-Cyk4TjQ9.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","index.html","manifest.webmanifest"];
const scope = self.registration.scope;
const cachePrefix = `shopping-assistant-pwa:${scope}:`;
const cacheName = `${cachePrefix}${buildId}`;
const assetUrls = new Set(buildFiles.map((file) => new URL(file, scope).href));
const indexUrl = new URL("index.html", scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([...assetUrls])));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const page = url.origin + url.pathname;
  const isAppPage = request.mode === "navigate" && (page === scope || page === indexUrl);
  const cacheKey = isAppPage ? indexUrl : url.href;
  if (!assetUrls.has(cacheKey)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(cacheKey)) ?? fetch(request);
  })());
});
