const OFFLINE_CACHE = "otgrip-tasks-offline-v1";
const OFFLINE_PAGE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(OFFLINE_CACHE).then((cache) => cache.add(OFFLINE_PAGE)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("otgrip-tasks-") && key !== OFFLINE_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(async () => {
        // Start the page request while the installed app wakes up its worker.
        if (self.registration.navigationPreload) {
          await self.registration.navigationPreload.enable().catch(() => {});
        }
        await self.clients.claim();
      }),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.mode !== "navigate") return;

  // Personalized HTML always comes from the network. Only the offline
  // fallback lives in Cache Storage. Next's hashed assets use the HTTP cache.
  event.respondWith((async () => {
    try {
      return (await event.preloadResponse) || (await fetch(request));
    } catch {
      return (await caches.match(OFFLINE_PAGE)) || Response.error();
    }
  })());
});
