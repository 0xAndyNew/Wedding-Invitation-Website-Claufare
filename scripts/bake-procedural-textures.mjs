/**
 * Pre-bakes all 40 CPU-generated procedural CanvasTextures from
 * `src/world/materials/proceduralWeddingTextures.ts` using real headless Chrome/Edge
 * into static files under `public/baked-textures/` plus a typed manifest
 * `src/world/materials/bakedTextureManifest.ts`.
 *
 * Visitors download tiny cached WebP/PNG textures straight from Cloudflare CDN
 * instead of burning client CPU on pixel-by-pixel noise & Sobel normal-map loops.
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "public", "baked-textures");
const MANIFEST_PATH = path.join(ROOT, "src", "world", "materials", "bakedTextureManifest.ts");

const TEXTURE_KEYS = [
  "carraraMarbleMap",
  "carraraNormalMap",
  "carraraRoughnessMap",
  "carraraAoMap",
  "carraraTileRunnerMap",
  "carraraRunnerNormalMap",
  "carraraRunnerRoughnessMap",
  "whiteAisleRunnerMap",
  "whiteAisleRunnerNormalMap",
  "whiteAisleRunnerRoughnessMap",
  "pleatedSilkMap",
  "pleatedSilkNormalMap",
  "mistCloudMap",
  "petalSpriteMap",
  "sparkleGlowMap",
  "cumulusCloudMap",
  "sunRayBeamMap",
  "limestoneAshlarMap",
  "limestoneNormalMap",
  "limestoneRoughnessMap",
  "limestoneAoMap",
  "royalSlateRoofMap",
  "royalSlateNormalMap",
  "royalSlateRoughnessMap",
  "metalRoughnessMap",
  "metalNormalMap",
  "cofferCeilingPanelMap",
  "cofferCeilingNormalMap",
  "neoclassicalWallPanelMap",
  "neoclassicalWallNormalMap",
  "galleryAlphaLeftMap",
  "galleryAlphaRightMap",
  "extSideAlphaPlusX",
  "extSideAlphaMinusX",
  "porcelainPlateMap",
  "tableDamaskMap",
  "tableDamaskNormalMap",
  "wineLabelMap",
  "tableNumberSignMap",
  "tableMenuCardMap",
];

// Keep normal, alpha, roughness, AO maps 100% lossless PNG; sRGB color/glow maps crisp WebP.
function shouldUseLosslessPng(key) {
  return (
    key.includes("Normal") ||
    key.includes("Alpha") ||
    key.includes("Roughness") ||
    key.includes("Ao")
  );
}

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("Could not find Chrome or Edge executable to bake procedural textures.");
}

async function bundleHarness() {
  const harnessCode = `
    import { generateProceduralWeddingTexturesCpu } from "./src/world/materials/proceduralWeddingTextures.ts";
    window.__BAKE_TEXTURES__ = async (keys) => {
      const textures = generateProceduralWeddingTexturesCpu();
      for (const key of keys) {
        const tex = textures[key];
        if (!tex || !tex.image) {
          throw new Error("Missing procedural texture canvas for key: " + key);
        }
        const canvas = tex.image;
        const isLossless =
          key.includes("Normal") ||
          key.includes("Alpha") ||
          key.includes("Roughness") ||
          key.includes("Ao");
        const mime = isLossless ? "image/png" : "image/webp";
        const dataUrl = isLossless
          ? canvas.toDataURL("image/png")
          : canvas.toDataURL("image/webp", 0.92);
        const meta = {
          key,
          ext: isLossless ? "png" : "webp",
          colorSpace: tex.colorSpace === "srgb" ? "srgb" : "none",
          wrapS: tex.wrapS,
          wrapT: tex.wrapT,
          repeat: [tex.repeat.x, tex.repeat.y],
          anisotropy: tex.anisotropy || 1,
          width: canvas.width,
          height: canvas.height,
        };
        const res = await fetch("/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ meta, dataUrl }),
        });
        if (!res.ok) throw new Error("Upload failed for " + key);
      }
      await fetch("/done", { method: "POST" });
    };
  `;

  const result = await esbuild.build({
    stdin: {
      contents: harnessCode,
      resolveDir: ROOT,
      loader: "ts",
    },
    bundle: true,
    format: "iife",
    platform: "browser",
    write: false,
    alias: {
      "@": path.join(ROOT, "src"),
    },
  });

  return result.outputFiles[0].text;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const bundleJs = await bundleHarness();
  const manifest = {};
  let totalBytes = 0;

  let resolveDone;
  let rejectDone;
  const donePromise = new Promise((res, rej) => {
    resolveDone = res;
    rejectDone = rej;
  });

  const server = http.createServer((req, res) => {
    if (req.url === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><body>
        <script src="/bundle.js"></script>
        <script>
          window.__BAKE_TEXTURES__(${JSON.stringify(TEXTURE_KEYS)}).catch((err) => {
            fetch("/error", { method: "POST", body: String(err && err.stack || err) });
          });
        </script>
      </body></html>`);
      return;
    }
    if (req.url === "/bundle.js") {
      res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
      res.end(bundleJs);
      return;
    }
    if (req.url === "/upload" && req.method === "POST") {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        try {
          const { meta, dataUrl } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
          const buf = Buffer.from(base64, "base64");
          const file = `${meta.key}.${meta.ext}`;
          fs.writeFileSync(path.join(OUT_DIR, file), buf);
          totalBytes += buf.length;
          manifest[meta.key] = {
            file,
            colorSpace: meta.colorSpace,
            wrapS: meta.wrapS,
            wrapT: meta.wrapT,
            repeat: meta.repeat,
            anisotropy: meta.anisotropy,
          };
          console.log(
            `Baked ${file.padEnd(36)} ${String(meta.width + "x" + meta.height).padEnd(10)} ${(buf.length / 1024).toFixed(1).padStart(7)} KB`,
          );
          res.writeHead(200);
          res.end("ok");
        } catch (err) {
          res.writeHead(500);
          res.end(String(err));
          rejectDone(err);
        }
      });
      return;
    }
    if (req.url === "/done" && req.method === "POST") {
      res.writeHead(200);
      res.end("ok");
      resolveDone();
      return;
    }
    if (req.url === "/error" && req.method === "POST") {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        res.writeHead(200);
        res.end("ok");
        rejectDone(new Error(Buffer.concat(chunks).toString("utf8")));
      });
      return;
    }
    res.writeHead(404);
    res.end("not found");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const browserBin = findBrowserExecutable();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-bake-"));

  const child = spawn(
    browserBin,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      `--user-data-dir=${userDataDir}`,
      `http://127.0.0.1:${port}/`,
    ],
    { stdio: "ignore" },
  );

  const timeout = setTimeout(() => {
    rejectDone(new Error("Timed out waiting for headless browser to bake textures."));
  }, 60_000);

  try {
    await donePromise;
  } finally {
    clearTimeout(timeout);
    child.kill();
    server.close();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Windows may hold Chrome profile lock briefly after kill
    }
  }

  const ordered = {};
  for (const key of TEXTURE_KEYS) {
    if (!manifest[key]) {
      throw new Error(`Missing baked output for texture key: ${key}`);
    }
    ordered[key] = manifest[key];
  }

  const manifestTs = `// Auto-generated by scripts/bake-procedural-textures.mjs — do not edit manually.
export interface BakedTextureMeta {
  file: string;
  colorSpace: "srgb" | "none";
  wrapS: number;
  wrapT: number;
  repeat: [number, number];
  anisotropy: number;
}

export const BAKED_TEXTURE_VERSION = 1;

export const BAKED_TEXTURE_MANIFEST = ${JSON.stringify(ordered, null, 2)} as const satisfies Record<
  string,
  BakedTextureMeta
>;

export type BakedTextureKey = keyof typeof BAKED_TEXTURE_MANIFEST;
`;

  fs.writeFileSync(MANIFEST_PATH, manifestTs, "utf8");
  console.log(
    `\nDone! Baked ${TEXTURE_KEYS.length} textures (${(totalBytes / (1024 * 1024)).toFixed(2)} MB total) into public/baked-textures/`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
