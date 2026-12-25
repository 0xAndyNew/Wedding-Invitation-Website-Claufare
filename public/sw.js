const CACHE_NAME = "wedding-3d-assets-v6";

const MODEL_PRECACHE_URLS = [
  "/models/blossom-tree-a.glb?v=13",
  "/models/blossom-tree-b.glb?v=13",
  "/models/dragon-phoenix-gate.glb?v=11",
  "/models/floral-clump-a.glb?v=16",
  "/models/floral-clump-b.glb?v=14",
  "/models/floral-french-rose.glb?v=5",
  "/models/floral-aisle-cloud.glb?v=7",
  "/models/floral-aisle-crown.glb?v=7",
  "/models/floral-stair-cascade.glb?v=7",
  "/models/ceiling-floral-cloud.glb?v=14",
  "/models/table-centerpiece.glb?v=6",
  "/models/stage-wisteria-tree.glb?v=5",
  "/models/wishing-tree.glb?v=5",
];

function isCacheableStaticAsset(url) {
  return (
    url.pathname.startsWith("/models/") ||
    url.pathname.startsWith("/baked-textures/") ||
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/_next/static/")
  );
}

let isWarmingModels = false;

async function warmUncachedModelsSequentially() {
  if (isWarmingModels) return;
  isWarmingModels = true;
  try {
    const cache = await caches.open(CACHE_NAME);
    for (const url of MODEL_PRECACHE_URLS) {
      try {
        const hit = await cache.match(url);
        if (!hit) {
          const res = await fetch(url, { credentials: "same-origin" });
          if (res.ok && res.status === 200) {
            await cache.put(url, res);
          }
        }
      } catch {
        // Ignore transient network errors during background warm-up
      }
    }
  } finally {
    isWarmingModels = false;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Drop outdated cache buckets immediately without competing for bandwidth during initial page boot
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "WARM_REMAINING_MODELS") {
    event.waitUntil(warmUncachedModelsSequentially());
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache dynamic API, admin routes, or SSR HTML so admin edits appear immediately
  if (!isCacheableStaticAsset(url)) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;

      const response = await fetch(request);
      if (response.ok && response.status === 200) {
        // Remove any older ?v= versions for the same /models/*.glb path before storing
        if (url.pathname.startsWith("/models/")) {
          const cachedKeys = await cache.keys();
          await Promise.all(
            cachedKeys
              .filter((k) => {
                const cu = new URL(k.url);
                return cu.pathname === url.pathname && cu.search !== url.search;
              })
              .map((k) => cache.delete(k)),
          );
        }
        await cache.put(request, response.clone());
      }
      return response;
    })(),
  );
});
