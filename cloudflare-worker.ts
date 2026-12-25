// @ts-ignore -- generated at build time by `opennextjs-cloudflare build`
import openNextWorker from "./.open-next/worker.js";
// @ts-ignore -- generated at build time by `opennextjs-cloudflare build`
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

// Keep exact cache key in sync with src/lib/site-cache.ts so /admin saves & new wishes
// immediately purge the cached full-page HTML on Cloudflare Edge.
const EDGE_HOME_HTML_CACHE_KEY = "https://wedding-site-cache.internal/v1/home-html";
const HOME_HTML_EDGE_TTL_SECONDS = 300; // 5 minutes (also refreshed by Cron every 5 min)

interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

function getEdgeCache(): Cache | null {
  try {
    const cfCaches = (globalThis as { caches?: { default?: Cache } }).caches;
    return cfCaches?.default ?? null;
  } catch {
    return null;
  }
}

function isCacheableHomeDocumentRequest(request: Request, url: URL): boolean {
  if (request.method !== "GET") return false;
  if (url.pathname !== "/" || url.search !== "") return false;
  // Never serve cached HTML to Next.js RSC/router prefetch requests
  if (
    request.headers.get("RSC") ||
    request.headers.get("Next-Router-Prefetch") ||
    request.headers.get("Next-Router-State-Tree")
  ) {
    return false;
  }
  const accept = request.headers.get("accept") || "";
  if (accept && !accept.includes("text/html") && !accept.includes("*/*")) {
    return false;
  }
  return true;
}

async function renderAndCacheHomeHtml(
  request: Request,
  env: Record<string, unknown>,
  ctx: WorkerExecutionContext,
): Promise<Response> {
  const response: Response = await openNextWorker.fetch(request, env, ctx);
  const contentType = response.headers.get("content-type") || "";
  if (response.status !== 200 || !contentType.includes("text/html")) {
    return response;
  }

  const edgeCache = getEdgeCache();
  if (edgeCache) {
    const cacheHeaders = new Headers(response.headers);
    cacheHeaders.delete("set-cookie");
    cacheHeaders.set("Cache-Control", `public, max-age=${HOME_HTML_EDGE_TTL_SECONDS}`);
    cacheHeaders.set("X-Wedding-Cache", "HIT");
    const toStore = new Response(response.clone().body, {
      status: 200,
      headers: cacheHeaders,
    });
    ctx.waitUntil(edgeCache.put(EDGE_HOME_HTML_CACHE_KEY, toStore).catch(() => {}));
  }

  const clientHeaders = new Headers(response.headers);
  clientHeaders.set("Cache-Control", "public, max-age=0, must-revalidate");
  clientHeaders.set("X-Wedding-Cache", "MISS");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: clientHeaders,
  });
}

const worker = {
  async fetch(
    request: Request,
    env: Record<string, unknown>,
    ctx: WorkerExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    if (isCacheableHomeDocumentRequest(request, url)) {
      const edgeCache = getEdgeCache();
      if (edgeCache) {
        try {
          const cached = await edgeCache.match(EDGE_HOME_HTML_CACHE_KEY);
          if (cached) {
            const headers = new Headers(cached.headers);
            headers.set("Cache-Control", "public, max-age=0, must-revalidate");
            headers.set("X-Wedding-Cache", "HIT");
            return new Response(cached.body, {
              status: cached.status,
              headers,
            });
          }
        } catch {
          // Fall through to live SSR on edge cache read errors
        }
      }
      return renderAndCacheHomeHtml(request, env, ctx);
    }

    return openNextWorker.fetch(request, env, ctx);
  },

  // Cloudflare Cron Trigger: keeps Worker isolate, D1 connection & full-page Edge HTML cache warm
  async scheduled(
    _controller: unknown,
    env: Record<string, unknown>,
    ctx: WorkerExecutionContext,
  ): Promise<void> {
    const warmupUrl =
      typeof env.WARMUP_URL === "string" && env.WARMUP_URL.trim()
        ? env.WARMUP_URL.trim()
        : "https://wedding.hieupro.io.vn/";
    const warmupReq = new Request(warmupUrl, {
      method: "GET",
      headers: {
        accept: "text/html,application/xhtml+xml",
        "user-agent": "Cloudflare-Wedding-Warmup/1.0",
      },
    });
    ctx.waitUntil(
      renderAndCacheHomeHtml(warmupReq, env, ctx)
        .then((res) => res.arrayBuffer())
        .catch(() => {}),
    );
  },
};

export default worker;
