/**
 * Converts raw studio macro botanical specimen sheets (shot on #000000 black)
 * into production-ready 3D PBR Texture Atlases:
 *  - Razor-clean Alpha Mask extraction + dark-halo unpremultiplication
 *  - 12-pass morphological RGB edge dilation into transparent texels (ZERO black/white mipmap fringes!)
 *  - Quadrant-border safety gutter so CLAMP_TO_EDGE / mipmaps never bleed across the 2x2 grid
 *  - Smooth botanical OpenGL Normal Map (+Y) & glTF Metallic-Roughness Map (G=Roughness, B=Metallic)
 *  - Optimized 512x512 seamless CC0 `sakura_bark` PBR maps ready for binary .glb embedding
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ASSETS_DIR = path.resolve(__dirname, "assets");
const OUT_DIR = path.resolve(ASSETS_DIR, "processed");

fs.mkdirSync(OUT_DIR, { recursive: true });

async function processBotanicalAtlas(inputPath, outPrefix) {
  const size = 1024;
  const { data: rgbBuf } = await sharp(inputPath)
    .resize(size, size, { fit: "fill", kernel: "lanczos3" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rgba = new Uint8Array(size * size * 4);
  const heightMap = new Float32Array(size * size);
  const roughMap = new Float32Array(size * size);

  const gutter = 4;
  const half = size / 2;

  for (let y = 0; y < size; y++) {
    const inBorderY = y < gutter || y >= size - gutter || Math.abs(y - half) < gutter;
    for (let x = 0; x < size; x++) {
      const inBorderX = x < gutter || x >= size - gutter || Math.abs(x - half) < gutter;
      const i3 = (y * size + x) * 3;
      const i4 = (y * size + x) * 4;

      const r = rgbBuf[i3];
      const g = rgbBuf[i3 + 1];
      const b = rgbBuf[i3 + 2];

      if (inBorderX || inBorderY) {
        rgba[i4 + 3] = 0;
        roughMap[y * size + x] = 0.7;
        continue;
      }

      // Perceptual foreground signal against #000000 studio background
      const sig = Math.max(r, g * 1.22, b * 1.1);
      let alpha = 0;
      if (sig <= 20) {
        alpha = 0;
      } else if (sig >= 52) {
        alpha = 255;
      } else {
        alpha = Math.round(((sig - 20) / 32) * 255);
      }

      if (alpha > 0) {
        // Unpremultiply anti-aliased edge pixels so dark #000000 background never darkens leaf/petal rims
        const invA = alpha < 245 ? 1.0 / Math.max(0.32, alpha / 255) : 1.0;
        const cr = Math.min(255, Math.round(r * invA));
        const cg = Math.min(255, Math.round(g * invA));
        const cb = Math.min(255, Math.round(b * invA));

        rgba[i4] = cr;
        rgba[i4 + 1] = cg;
        rgba[i4 + 2] = cb;
        rgba[i4 + 3] = alpha;

        const lum = (0.299 * cr + 0.587 * cg + 0.114 * cb) / 255;
        heightMap[y * size + x] = lum;

        // Waxy green foliage gets glossy-satin roughness (~0.46); velvety petals get soft matte (~0.72)
        const isFoliage = cg > cr * 1.12 && cg > cb * 1.08;
        roughMap[y * size + x] = isFoliage ? 0.46 + (1 - lum) * 0.1 : 0.68 + (1 - lum) * 0.1;
      } else {
        rgba[i4 + 3] = 0;
        roughMap[y * size + x] = 0.7;
      }
    }
  }

  // 12-pass morphological RGB dilation into alpha==0 texels so bilinear mipmap sampling NEVER hits black!
  const filled = new Uint8Array(size * size);
  for (let p = 0; p < size * size; p++) {
    if (rgba[p * 4 + 3] >= 48) filled[p] = 1;
  }

  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];

  for (let pass = 0; pass < 12; pass++) {
    const nextFilled = Uint8Array.from(filled);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        if (filled[idx]) continue;

        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        for (let d = 0; d < dirs.length; d++) {
          const nx = x + dirs[d][0];
          const ny = y + dirs[d][1];
          if (nx >= 0 && nx < size && ny >= 0 && ny < size) {
            const nIdx = ny * size + nx;
            if (filled[nIdx]) {
              sr += rgba[nIdx * 4];
              sg += rgba[nIdx * 4 + 1];
              sb += rgba[nIdx * 4 + 2];
              cnt++;
            }
          }
        }
        if (cnt > 0) {
          rgba[idx * 4] = Math.round(sr / cnt);
          rgba[idx * 4 + 1] = Math.round(sg / cnt);
          rgba[idx * 4 + 2] = Math.round(sb / cnt);
          // Keep alpha untouched (0 or soft ramp)!
          nextFilled[idx] = 1;
          heightMap[idx] =
            (0.299 * rgba[idx * 4] + 0.587 * rgba[idx * 4 + 1] + 0.114 * rgba[idx * 4 + 2]) / 255;
        }
      }
    }
    filled.set(nextFilled);
  }

  // Write 1024x1024 RGBA PNG BaseColor + Alpha Mask
  const colorPngPath = path.join(OUT_DIR, `${outPrefix}-color.png`);
  await sharp(rgba, { raw: { width: size, height: size, channels: 4 } })
    .png({ compressionLevel: 8, effort: 8 })
    .toFile(colorPngPath);

  // Smooth heightMap with 3x3 box filter before Sobel so petals stay velvety smooth (zero paper crinkle!)
  const smoothH = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      let c = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(size - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const xx = Math.min(size - 1, Math.max(0, x + dx));
          sum += heightMap[yy * size + xx];
          c++;
        }
      }
      smoothH[y * size + x] = sum / c;
    }
  }

  // Build 512x512 OpenGL Normal Map (+Y) & glTF MetallicRoughness Map (R=AO, G=Roughness, B=Metallic)
  const mapSize = 512;
  const normRgb = new Uint8Array(mapSize * mapSize * 3);
  const mrRgb = new Uint8Array(mapSize * mapSize * 3);
  const strength = 0.85;

  const sampleH = (sx, sy) => {
    const cx = Math.min(size - 1, Math.max(0, sx));
    const cy = Math.min(size - 1, Math.max(0, sy));
    return smoothH[cy * size + cx];
  };

  for (let y = 0; y < mapSize; y++) {
    const sy = y * 2;
    for (let x = 0; x < mapSize; x++) {
      const sx = x * 2;
      const tl = sampleH(sx - 2, sy - 2);
      const t = sampleH(sx, sy - 2);
      const tr = sampleH(sx + 2, sy - 2);
      const l = sampleH(sx - 2, sy);
      const r = sampleH(sx + 2, sy);
      const bl = sampleH(sx - 2, sy + 2);
      const b = sampleH(sx, sy + 2);
      const br = sampleH(sx + 2, sy + 2);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = tl + 2 * t + tr - (bl + 2 * b + br);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1.0;
      nx /= len;
      ny /= len;
      nz /= len;

      const o3 = (y * mapSize + x) * 3;
      normRgb[o3] = Math.round((nx * 0.5 + 0.5) * 255);
      normRgb[o3 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normRgb[o3 + 2] = Math.round((nz * 0.5 + 0.5) * 255);

      const rough = roughMap[sy * size + sx];
      const ao = Math.round(Math.min(255, Math.max(165, (0.72 + smoothH[sy * size + sx] * 0.28) * 255)));
      mrRgb[o3] = ao; // R: Ambient Occlusion
      mrRgb[o3 + 1] = Math.round(rough * 255); // G: Roughness
      mrRgb[o3 + 2] = 0; // B: Metallic = 0
    }
  }

  const normJpgPath = path.join(OUT_DIR, `${outPrefix}-normal.jpg`);
  const mrJpgPath = path.join(OUT_DIR, `${outPrefix}-mr.jpg`);

  await sharp(normRgb, { raw: { width: mapSize, height: mapSize, channels: 3 } })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
    .toFile(normJpgPath);

  await sharp(mrRgb, { raw: { width: mapSize, height: mapSize, channels: 3 } })
    .jpeg({ quality: 86 })
    .toFile(mrJpgPath);

  console.log(
    `[Atlas] Processed ${outPrefix}: color=${(fs.statSync(colorPngPath).size / 1024).toFixed(1)}KB, norm=${(fs.statSync(normJpgPath).size / 1024).toFixed(1)}KB, mr=${(fs.statSync(mrJpgPath).size / 1024).toFixed(1)}KB`,
  );
}

async function processSakuraBark() {
  const barkDir = path.join(ASSETS_DIR, "sakura_bark");
  const barkSize = 512;

  await sharp(path.join(barkDir, "sakura_bark_diff_1k.jpg"))
    .resize(barkSize, barkSize, { kernel: "lanczos3" })
    .modulate({ brightness: 1.12, saturation: 0.95 })
    .jpeg({ quality: 86 })
    .toFile(path.join(OUT_DIR, "sakura-bark-color.jpg"));

  // Richer warm chestnut-brown aged wood tone for the gnarled peach blossom trees
  await sharp(path.join(barkDir, "sakura_bark_diff_1k.jpg"))
    .resize(barkSize, barkSize, { kernel: "lanczos3" })
    .modulate({ brightness: 0.82, saturation: 1.28 })
    .jpeg({ quality: 86 })
    .toFile(path.join(OUT_DIR, "peach-bark-color.jpg"));

  await sharp(path.join(barkDir, "sakura_bark_nor_gl_1k.jpg"))
    .resize(barkSize, barkSize, { kernel: "lanczos3" })
    .jpeg({ quality: 86, chromaSubsampling: "4:4:4" })
    .toFile(path.join(OUT_DIR, "sakura-bark-normal.jpg"));

  await sharp(path.join(barkDir, "sakura_bark_arm_1k.jpg"))
    .resize(barkSize, barkSize, { kernel: "lanczos3" })
    .jpeg({ quality: 85 })
    .toFile(path.join(OUT_DIR, "sakura-bark-mr.jpg"));

  console.log("[Bark] Processed Poly Haven CC0 sakura_bark & peach_bark 512x512 PBR maps.");
}

await processBotanicalAtlas(path.join(ASSETS_DIR, "tree-atlas-raw.jpg"), "tree-atlas");
await processBotanicalAtlas(path.join(ASSETS_DIR, "peach-tree-atlas-raw.jpg"), "peach-tree-atlas");
await processBotanicalAtlas(path.join(ASSETS_DIR, "floral-atlas-raw.jpg"), "floral-atlas");
await processSakuraBark();
