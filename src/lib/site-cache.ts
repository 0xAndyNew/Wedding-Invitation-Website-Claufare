import type { GuestWish, WeddingSiteData } from "@/types/wedding";

const EDGE_SITE_CACHE_KEY = "https://wedding-site-cache.internal/v1/public-site-data";
const EDGE_WISHES_CACHE_KEY = "https://wedding-site-cache.internal/v1/public-wishes";
export const EDGE_HOME_HTML_CACHE_KEY = "https://wedding-site-cache.internal/v1/home-html";
const MEMORY_TTL_MS = 60 * 1000; // 60s in-isolate cache (invalidated immediately on any write)
const EDGE_TTL_SECONDS = 120; // 120s Cloudflare Edge Cache (invalidated immediately on any write)

interface CachedEntry<T> {
  value: T;
  expiresAt: number;
}

declare global {
  var __weddingSiteDataCache: CachedEntry<WeddingSiteData> | undefined;
  var __weddingWishesCache: CachedEntry<GuestWish[]> | undefined;
}

function getCloudflareEdgeCache(): Cache | null {
  try {
    const cfCaches = (globalThis as { caches?: { default?: Cache } }).caches;
    return cfCaches?.default ?? null;
  } catch {
    return null;
  }
}

export async function getCachedSiteData(
  loader: () => Promise<WeddingSiteData>,
): Promise<WeddingSiteData> {
  const now = Date.now();
  const mem = globalThis.__weddingSiteDataCache;
  if (mem && mem.expiresAt > now) {
    return mem.value;
  }

  const edgeCache = getCloudflareEdgeCache();
  if (edgeCache) {
    try {
      const hit = await edgeCache.match(EDGE_SITE_CACHE_KEY);
      if (hit) {
        const parsed = (await hit.json()) as WeddingSiteData;
        globalThis.__weddingSiteDataCache = { value: parsed, expiresAt: now + MEMORY_TTL_MS };
        return parsed;
      }
    } catch {
      // Ignore edge cache read failures and load fresh from D1
    }
  }

  const fresh = await loader();
  globalThis.__weddingSiteDataCache = { value: fresh, expiresAt: now + MEMORY_TTL_MS };

  if (edgeCache) {
    try {
      await edgeCache.put(
        EDGE_SITE_CACHE_KEY,
        new Response(JSON.stringify(fresh), {
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": `public, max-age=${EDGE_TTL_SECONDS}`,
          },
        }),
      );
    } catch {
      // Ignore edge cache write failures
    }
  }

  return fresh;
}

export async function getCachedPublicWishes(
  loader: () => Promise<GuestWish[]>,
): Promise<GuestWish[]> {
  const now = Date.now();
  const mem = globalThis.__weddingWishesCache;
  if (mem && mem.expiresAt > now) {
    return mem.value;
  }

  const edgeCache = getCloudflareEdgeCache();
  if (edgeCache) {
    try {
      const hit = await edgeCache.match(EDGE_WISHES_CACHE_KEY);
      if (hit) {
        const parsed = (await hit.json()) as GuestWish[];
        globalThis.__weddingWishesCache = { value: parsed, expiresAt: now + MEMORY_TTL_MS };
        return parsed;
      }
    } catch {
      // Ignore edge cache read failures
    }
  }

  const fresh = await loader();
  globalThis.__weddingWishesCache = { value: fresh, expiresAt: now + MEMORY_TTL_MS };

  if (edgeCache) {
    try {
      await edgeCache.put(
        EDGE_WISHES_CACHE_KEY,
        new Response(JSON.stringify(fresh), {
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": `public, max-age=${EDGE_TTL_SECONDS}`,
          },
        }),
      );
    } catch {
      // Ignore edge cache write failures
    }
  }

  return fresh;
}

export async function invalidateSiteCache(): Promise<void> {
  globalThis.__weddingSiteDataCache = undefined;
  globalThis.__weddingWishesCache = undefined;

  const edgeCache = getCloudflareEdgeCache();
  if (edgeCache) {
    await Promise.all([
      edgeCache.delete(EDGE_SITE_CACHE_KEY).catch(() => false),
      edgeCache.delete(EDGE_WISHES_CACHE_KEY).catch(() => false),
      edgeCache.delete(EDGE_HOME_HTML_CACHE_KEY).catch(() => false),
    ]);
  }
}
