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

async function processBotanicalAtlas(inputPath, outPrefix, options = {}) {
  const {
    sigMin = 20,
    sigMax = 52,
    coreAlphaThreshold = 48,
    dilateFringe = false,
    preserveInteriorShadows = false,
    brightness = 1.0,
    saturation = 1.0,
    petalPinkBoost = 0.0,
    width = 1024,
    height = 1024,
    gridCols = 2,
    gridRows = 2,
  } = options;
  let pipeline = sharp(inputPath).resize(width, height, { fit: "fill", kernel: "lanczos3" });
  if (brightness !== 1.0 || saturation !== 1.0) {
    pipeline = pipeline.modulate({ brightness, saturation });
  }
  const { data: rgbBuf } = await pipeline
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const totalPx = width * height;
  const rgba = new Uint8Array(totalPx * 4);
  const heightMap = new Float32Array(totalPx);
  const roughMap = new Float32Array(totalPx);

  const gutter = 4;
  const cellW = width / gridCols;
  const cellH = height / gridRows;

  // Optional border-connected exterior background flood-fill so deep velvety shadow folds
  // inside dark rose hearts NEVER get punched out as transparent pinholes!
  let exteriorBg = null;
  if (preserveInteriorShadows) {
    exteriorBg = new Uint8Array(totalPx);
    const queue = new Int32Array(totalPx);
    let qHead = 0;
    let qTail = 0;

    const isBgCandidate = (x, y) => {
      const lx = x % cellW;
      const ly = y % cellH;
      if (lx < gutter || lx >= cellW - gutter || ly < gutter || ly >= cellH - gutter) return true;
      const i3 = (y * width + x) * 3;
      const sig = Math.max(rgbBuf[i3], rgbBuf[i3 + 1] * 1.22, rgbBuf[i3 + 2] * 1.1);
      return sig < sigMax;
    };

    for (let gy = 0; gy < gridRows; gy++) {
      const yStart = gy * cellH;
      const yEnd = yStart + cellH - 1;
      for (let gx = 0; gx < gridCols; gx++) {
        const xStart = gx * cellW;
        const xEnd = xStart + cellW - 1;
        for (let x = xStart; x <= xEnd; x++) {
          for (const y of [yStart, yEnd]) {
            const p = y * width + x;
            if (!exteriorBg[p] && isBgCandidate(x, y)) {
              exteriorBg[p] = 1;
              queue[qTail++] = p;
            }
          }
        }
        for (let y = yStart; y <= yEnd; y++) {
          for (const x of [xStart, xEnd]) {
            const p = y * width + x;
            if (!exteriorBg[p] && isBgCandidate(x, y)) {
              exteriorBg[p] = 1;
              queue[qTail++] = p;
            }
          }
        }
      }
    }

    while (qHead < qTail) {
      const p = queue[qHead++];
      const x = p % width;
      const y = (p - x) / width;
      const cellX0 = Math.floor(x / cellW) * cellW;
      const cellY0 = Math.floor(y / cellH) * cellH;
      const neighbors = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ];
      for (let n = 0; n < 4; n++) {
        const nx = neighbors[n][0];
        const ny = neighbors[n][1];
        if (nx < cellX0 || nx >= cellX0 + cellW || ny < cellY0 || ny >= cellY0 + cellH) continue;
        const np = ny * width + nx;
        if (!exteriorBg[np] && isBgCandidate(nx, ny)) {
          exteriorBg[np] = 1;
          queue[qTail++] = np;
        }
      }
    }
  }

  for (let y = 0; y < height; y++) {
    const localY = y % cellH;
    const inBorderY = localY < gutter || localY >= cellH - gutter;
    for (let x = 0; x < width; x++) {
      const localX = x % cellW;
      const inBorderX = localX < gutter || localX >= cellW - gutter;
      const pxIdx = y * width + x;
      const i3 = pxIdx * 3;
      const i4 = pxIdx * 4;

      const r = rgbBuf[i3];
      const g = rgbBuf[i3 + 1];
      const b = rgbBuf[i3 + 2];

      if (inBorderX || inBorderY) {
        rgba[i4 + 3] = 0;
        roughMap[pxIdx] = 0.7;
        continue;
      }

      // Perceptual foreground signal against #000000 studio background
      const sig = Math.max(r, g * 1.22, b * 1.1);
      let alpha = 255;
      if (sig <= 12) {
        // Pure pitch-black enclosed gaps (e.g., between compound leaflets) are always transparent
        alpha = 0;
      } else if (!exteriorBg || exteriorBg[pxIdx]) {
        if (sig <= sigMin) {
          alpha = 0;
        } else if (sig >= sigMax) {
          alpha = 255;
        } else {
          alpha = Math.round(((sig - sigMin) / (sigMax - sigMin)) * 255);
        }
      }

      if (alpha > 0) {
        // Unpremultiply anti-aliased edge pixels so dark #000000 background never darkens leaf/petal rims
        const invA = alpha < 245 ? 1.0 / Math.max(0.32, alpha / 255) : 1.0;
        let cr = Math.min(255, Math.round(r * invA));
        let cg = Math.min(255, Math.round(g * invA));
        let cb = Math.min(255, Math.round(b * invA));

        const isFoliage = cg > cr * 1.06 && cg > cb * 1.05;
        const isDarkWood = cr < 120 && cg < 105 && cb < 100;
        // Selectively deepen pale sakura petals into rich luminous pink while leaving green leaves & dark twigs untouched!
        if (petalPinkBoost > 0 && !isFoliage && !isDarkWood) {
          cr = Math.min(255, Math.round(cr * (1 + 0.04 * petalPinkBoost)));
          cg = Math.max(0, Math.round(cg * (1 - 0.24 * petalPinkBoost)));
          cb = Math.max(0, Math.round(cb * (1 - 0.14 * petalPinkBoost)));
        }

        rgba[i4] = cr;
        rgba[i4 + 1] = cg;
        rgba[i4 + 2] = cb;
        rgba[i4 + 3] = alpha;

        const lum = (0.299 * cr + 0.587 * cg + 0.114 * cb) / 255;
        heightMap[pxIdx] = lum;

        // Waxy green foliage gets glossy-satin roughness (~0.46); velvety petals get soft matte (~0.72)
        roughMap[pxIdx] = isFoliage ? 0.46 + (1 - lum) * 0.1 : 0.68 + (1 - lum) * 0.1;
      } else {
        rgba[i4 + 3] = 0;
        roughMap[pxIdx] = 0.7;
      }
    }
  }

  // 12-pass morphological RGB dilation from crisp opaque interior into semi-transparent/alpha==0 texels
  // so bilinear mipmap sampling & alphaTest edges NEVER show dark black/grey halos!
  const filled = new Uint8Array(totalPx);
  for (let p = 0; p < totalPx; p++) {
    const a = rgba[p * 4 + 3];
    if (a >= coreAlphaThreshold) filled[p] = 1;
    else if (dilateFringe && a > 0) {
      // Leave fringe RGB unfilled so pure interior petal colors dilate cleanly over darkened JPEG edge pixels
      filled[p] = 0;
    }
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
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (filled[idx]) continue;

        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        for (let d = 0; d < dirs.length; d++) {
          const nx = x + dirs[d][0];
          const ny = y + dirs[d][1];
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            const nIdx = ny * width + nx;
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

  // Write RGBA PNG BaseColor + Alpha Mask
  const colorPngPath = path.join(OUT_DIR, `${outPrefix}-color.png`);
  await sharp(rgba, { raw: { width, height, channels: 4 } })
    .png({ compressionLevel: 8, effort: 8 })
    .toFile(colorPngPath);

  // Smooth heightMap with 3x3 box filter before Sobel so petals stay velvety smooth (zero paper crinkle!)
  const smoothH = new Float32Array(totalPx);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let c = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(height - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const xx = Math.min(width - 1, Math.max(0, x + dx));
          sum += heightMap[yy * width + xx];
          c++;
        }
      }
      smoothH[y * width + x] = sum / c;
    }
  }

  // Build half-res OpenGL Normal Map (+Y) & glTF MetallicRoughness Map (R=AO, G=Roughness, B=Metallic)
  const mapW = width / 2;
  const mapH = height / 2;
  const normRgb = new Uint8Array(mapW * mapH * 3);
  const mrRgb = new Uint8Array(mapW * mapH * 3);
  const strength = 0.85;

  const sampleH = (sx, sy) => {
    const cx = Math.min(width - 1, Math.max(0, sx));
    const cy = Math.min(height - 1, Math.max(0, sy));
    return smoothH[cy * width + cx];
  };

  for (let y = 0; y < mapH; y++) {
    const sy = y * 2;
    for (let x = 0; x < mapW; x++) {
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

      const o3 = (y * mapW + x) * 3;
      normRgb[o3] = Math.round((nx * 0.5 + 0.5) * 255);
      normRgb[o3 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normRgb[o3 + 2] = Math.round((nz * 0.5 + 0.5) * 255);

      const rough = roughMap[sy * width + sx];
      const ao = Math.round(Math.min(255, Math.max(165, (0.72 + smoothH[sy * width + sx] * 0.28) * 255)));
      mrRgb[o3] = ao; // R: Ambient Occlusion
      mrRgb[o3 + 1] = Math.round(rough * 255); // G: Roughness
      mrRgb[o3 + 2] = 0; // B: Metallic = 0
    }
  }

  const normJpgPath = path.join(OUT_DIR, `${outPrefix}-normal.jpg`);
  const mrJpgPath = path.join(OUT_DIR, `${outPrefix}-mr.jpg`);

  await sharp(normRgb, { raw: { width: mapW, height: mapH, channels: 3 } })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
    .toFile(normJpgPath);

  await sharp(mrRgb, { raw: { width: mapW, height: mapH, channels: 3 } })
    .jpeg({ quality: 86 })
    .toFile(mrJpgPath);

  console.log(
    `[Atlas] Processed ${outPrefix} (${width}x${height}): color=${(fs.statSync(colorPngPath).size / 1024).toFixed(1)}KB, norm=${(fs.statSync(normJpgPath).size / 1024).toFixed(1)}KB, mr=${(fs.statSync(mrJpgPath).size / 1024).toFixed(1)}KB`,
  );
}

/**
 * Composites the 4x2 (2048x1024) Luxury Multi-Rose & Pastel-Blue Hydrangea Specimen Atlas:
 *  Row 0: [Ivory David Austin Rose | Pastel Sky-Blue Hydrangea | Blush Pink Rose | Peach-Apricot Juliet Rose]
 *  Row 1: [Dusty Rose-Pink Rose    | Pearl-White Classic Rose  | 5-Leaflet Rose Stem | Creamy Rose-Blush Variant]
 * Zero Baby's Breath dots — 100% crisp, large macro blooms & serrated emerald rose foliage!
 */
async function buildCompositeMultiRoseAtlas() {
  const baseRawPath = path.join(ASSETS_DIR, "floral-atlas-raw.jpg");
  const rosesRawPath = path.join(ASSETS_DIR, "roses-variety-raw.jpg");
  const compositeRawPath = path.join(OUT_DIR, "floral-atlas-composite-raw.png");

  const extractQuad = async (srcPath, col, row, modulateOpts = null) => {
    const meta = await sharp(srcPath).metadata();
    const w = meta.width || 1024;
    const h = meta.height || 1024;
    const qw = Math.floor(w / 2);
    const qh = Math.floor(h / 2);
    let p = sharp(srcPath)
      .extract({ left: col * qw, top: row * qh, width: qw, height: qh })
      .resize(512, 512, { fit: "fill", kernel: "lanczos3" });
    if (modulateOpts) p = p.modulate(modulateOpts);
    return p.png().toBuffer();
  };

  const [
    ivoryRose,
    blueHydra,
    roseLeafStem,
    blushRose,
    peachRose,
    dustyRose,
    whiteRose,
    softCreamPinkRose,
  ] = await Promise.all([
    extractQuad(baseRawPath, 0, 0),
    extractQuad(baseRawPath, 1, 0),
    extractQuad(baseRawPath, 1, 1),
    extractQuad(rosesRawPath, 0, 0),
    extractQuad(rosesRawPath, 1, 0),
    extractQuad(rosesRawPath, 0, 1),
    extractQuad(rosesRawPath, 1, 1),
    extractQuad(rosesRawPath, 0, 0, { brightness: 1.07, saturation: 0.72 }),
  ]);

  await sharp({
    create: {
      width: 2048,
      height: 1024,
      channels: 3,
      background: { r: 0, g: 0, b: 0 },
    },
  })
    .composite([
      { input: ivoryRose, left: 0, top: 0 },
      { input: blueHydra, left: 512, top: 0 },
      { input: blushRose, left: 1024, top: 0 },
      { input: peachRose, left: 1536, top: 0 },
      { input: dustyRose, left: 0, top: 512 },
      { input: whiteRose, left: 512, top: 512 },
      { input: roseLeafStem, left: 1024, top: 512 },
      { input: softCreamPinkRose, left: 1536, top: 512 },
    ])
    .png()
    .toFile(compositeRawPath);

  await processBotanicalAtlas(compositeRawPath, "floral-atlas", {
    width: 2048,
    height: 1024,
    gridCols: 4,
    gridRows: 2,
    sigMin: 18,
    sigMax: 50,
    coreAlphaThreshold: 120,
    dilateFringe: true,
    preserveInteriorShadows: true,
  });
}

async function processSakuraBark() {
  const barkDir = path.join(ASSETS_DIR, "sakura_bark");
  const barkSize = 512;
  const heroBarkSize = 1024;

  await sharp(path.join(barkDir, "sakura_bark_diff_1k.jpg"))
    .resize(barkSize, barkSize, { kernel: "lanczos3" })
    .modulate({ brightness: 1.12, saturation: 0.95 })
    .jpeg({ quality: 86 })
    .toFile(path.join(OUT_DIR, "sakura-bark-color.jpg"));

  // Full 1024x1024 photorealistic grey-brown rugged sakura bark PBR suite (crisp lenticels & fissures like reference photo!)
  await sharp(path.join(barkDir, "sakura_bark_diff_1k.jpg"))
    .resize(heroBarkSize, heroBarkSize, { kernel: "lanczos3" })
    .modulate({ brightness: 1.1, saturation: 0.78 })
    .jpeg({ quality: 88 })
    .toFile(path.join(OUT_DIR, "peach-bark-color.jpg"));

  await sharp(path.join(barkDir, "sakura_bark_nor_gl_1k.jpg"))
    .resize(heroBarkSize, heroBarkSize, { kernel: "lanczos3" })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
    .toFile(path.join(OUT_DIR, "peach-bark-normal.jpg"));

  await sharp(path.join(barkDir, "sakura_bark_arm_1k.jpg"))
    .resize(heroBarkSize, heroBarkSize, { kernel: "lanczos3" })
    .jpeg({ quality: 86 })
    .toFile(path.join(OUT_DIR, "peach-bark-mr.jpg"));

  await sharp(path.join(barkDir, "sakura_bark_diff_1k.jpg"))
    .resize(heroBarkSize, heroBarkSize, { kernel: "lanczos3" })
    .modulate({ saturation: 0.24 })
    .linear([1.22, 1.19, 1.13], [68, 64, 56])
    .jpeg({ quality: 88 })
    .toFile(path.join(OUT_DIR, "white-bark-color.jpg"));

  await sharp(path.join(barkDir, "sakura_bark_nor_gl_1k.jpg"))
    .resize(barkSize, barkSize, { kernel: "lanczos3" })
    .jpeg({ quality: 86, chromaSubsampling: "4:4:4" })
    .toFile(path.join(OUT_DIR, "sakura-bark-normal.jpg"));

  await sharp(path.join(barkDir, "sakura_bark_arm_1k.jpg"))
    .resize(barkSize, barkSize, { kernel: "lanczos3" })
    .jpeg({ quality: 85 })
    .toFile(path.join(OUT_DIR, "sakura-bark-mr.jpg"));

  console.log("[Bark] Processed Poly Haven CC0 sakura_bark (512px), peach_bark & white_bark (1024px) PBR maps.");
}

/**
 * Generates procedural 512x512 botanical PBR textures for sculpted 3D cherry/peach petals:
 *  - UV convention (glTF): V=0.0 (top) = flower throat base -> V=0.92 = petal tip;
 *    V=0.94..1.00 = clean neutral-white band reserved for vertex-colored 3D golden stamens!
 */
async function buildBotanicalPetalPBR() {
  const size = 512;
  const col = new Uint8Array(size * size * 3);
  const whiteCol = new Uint8Array(size * size * 3);
  const norm = new Uint8Array(size * size * 3);
  const mr = new Uint8Array(size * size * 3);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / (size - 1); // 0 at base throat, 1 at bottom/stamen band
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const cx = (u - 0.5) * 2.0; // -1..+1 across petal width
      const idx = y * size + x;
      const o3 = idx * 3;

      if (v >= 0.94) {
        // Pure neutral white band so stamen vertex colors (golden anthers & filaments) render vividly
        col[o3] = 255;
        col[o3 + 1] = 252;
        col[o3 + 2] = 250;
        whiteCol[o3] = 255;
        whiteCol[o3 + 1] = 254;
        whiteCol[o3 + 2] = 252;
        height[idx] = 0.5;
        mr[o3] = 235;
        mr[o3 + 1] = 175;
        mr[o3 + 2] = 0;
        continue;
      }

      const vn = v / 0.94; // 0..1 along petal length
      // Radiating botanical micro-veins fanning smoothly from base throat (0.5, 0) to tip
      const fanAngle = Math.atan2(cx * 0.72, vn + 0.14);
      const vein1 = Math.pow(0.5 + 0.5 * Math.cos(fanAngle * 24.0), 4.0);
      const vein2 = Math.pow(0.5 + 0.5 * Math.cos(fanAngle * 52.0 + vn * 2.2), 3.0);
      const midRib = Math.exp(-cx * cx * 26.0) * (1.0 - vn * 0.45);
      const microVein = (vein1 * 0.52 + vein2 * 0.24 + midRib * 0.6) * (1.0 - vn * 0.3);

      // Delicate pastel sakura gradient (returning close to soft v9 Somei-Yoshino with just a gentle warm pink lift!)
      const throatCore = Math.exp(-vn * 6.4) * Math.exp(-cx * cx * 2.5);
      const throatHalo = Math.exp(-vn * 2.8) * Math.exp(-cx * cx * 1.4);
      const snowTip = Math.min(1, Math.max(0, (vn - 0.3) / 0.7));

      let r = 255 - throatCore * 27;
      let g = 222 - throatCore * 138 - throatHalo * 32 + snowTip * 26 - microVein * 6;
      let b = 236 - throatCore * 102 - throatHalo * 20 + snowTip * 16 - microVein * 4;

      col[o3] = Math.min(255, Math.max(0, Math.round(r)));
      col[o3 + 1] = Math.min(255, Math.max(0, Math.round(g)));
      col[o3 + 2] = Math.min(255, Math.max(0, Math.round(b)));

      // Pure white & crystal-ivory silk petal (gentle pale celadon-cream throat -> luminous white tip)
      // so vertex colors tint cleanly into pure white OR baby-blue pastel without pink contamination!
      const wr = 254 - throatCore * 24 - throatHalo * 6 - microVein * 5;
      const wg = 254 - throatCore * 14 - throatHalo * 4 - microVein * 4;
      const wb = 255 - throatCore * 30 - throatHalo * 8 - microVein * 3;
      whiteCol[o3] = Math.min(255, Math.max(0, Math.round(wr)));
      whiteCol[o3 + 1] = Math.min(255, Math.max(0, Math.round(wg)));
      whiteCol[o3 + 2] = Math.min(255, Math.max(0, Math.round(wb)));

      height[idx] = 0.5 + microVein * 0.32 - Math.abs(cx) * 0.08;

      const ao = Math.round(Math.min(255, Math.max(192, (0.78 + vn * 0.2 - midRib * 0.04) * 255)));
      const rough = Math.round((0.56 + (1.0 - vn) * 0.12 - microVein * 0.04) * 255);
      mr[o3] = ao;
      mr[o3 + 1] = rough;
      mr[o3 + 2] = 0;
    }
  }

  const sampleH = (sx, sy) => height[Math.min(size - 1, Math.max(0, sy)) * size + Math.min(size - 1, Math.max(0, sx))];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dX = sampleH(x + 1, y) - sampleH(x - 1, y);
      const dY = sampleH(x, y - 1) - sampleH(x, y + 1);
      let nx = -dX * 1.45;
      let ny = -dY * 1.45;
      let nz = 1.0;
      const inv = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);
      const o3 = (y * size + x) * 3;
      norm[o3] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      norm[o3 + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      norm[o3 + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
    }
  }

  await sharp(col, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 90, chromaSubsampling: "4:4:4" })
    .toFile(path.join(OUT_DIR, "petal-silk-color.jpg"));
  await sharp(whiteCol, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 90, chromaSubsampling: "4:4:4" })
    .toFile(path.join(OUT_DIR, "white-petal-silk-color.jpg"));
  await sharp(norm, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
    .toFile(path.join(OUT_DIR, "petal-silk-normal.jpg"));
  await sharp(mr, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 86 })
    .toFile(path.join(OUT_DIR, "petal-silk-mr.jpg"));

  console.log("[Petal PBR] Generated 512x512 pink & white botanical silk petal micro-vein PBR maps.");
}

/**
 * Generates procedural 512x512 botanical PBR textures for sculpted 3D spring cherry/peach leaves:
 *  - UV convention (glTF): V=0.0 (top) = petiole base -> V=1.0 (bottom) = pointed apex; U=0.5 = midrib.
 */
async function buildBotanicalLeafPBR() {
  const size = 512;
  const col = new Uint8Array(size * size * 3);
  const norm = new Uint8Array(size * size * 3);
  const mr = new Uint8Array(size * size * 3);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const ax = Math.abs(u - 0.5) * 2.0; // 0 at midrib -> 1 at leaf margin
      const idx = y * size + x;
      const o3 = idx * 3;

      // Central midrib + arched pinnate lateral veins curving toward apex
      const midRib = Math.exp(-ax * ax * 95.0) * (1.0 - v * 0.35);
      const veinPhase = (v - ax * 0.42 - ax * ax * 0.14) * 14.0 * Math.PI * 2.0;
      const lateralVein = Math.pow(0.5 + 0.5 * Math.cos(veinPhase), 8.0) * (1.0 - ax * 0.55) * (1.0 - midRib);
      const subWave = Math.sin((v * 24.0 + ax * 10.0)) * 0.04;

      // Refined natural spring olive-emerald cherry/peach leaf palette (harmonious with pastel pink blossoms!)
      const tipWarm = Math.pow(v, 1.5);
      const marginDark = Math.pow(ax, 2.2) * 0.14;
      const veinLight = midRib * 0.85 + lateralVein * 0.42;

      let r = 92 + tipWarm * 26 + veinLight * 42 - marginDark * 26;
      let g = 142 + tipWarm * 24 + veinLight * 38 - marginDark * 28;
      let b = 72 + tipWarm * 10 + veinLight * 18 - marginDark * 16;

      col[o3] = Math.min(255, Math.max(0, Math.round(r)));
      col[o3 + 1] = Math.min(255, Math.max(0, Math.round(g)));
      col[o3 + 2] = Math.min(255, Math.max(0, Math.round(b)));

      height[idx] = 0.5 - midRib * 0.32 - lateralVein * 0.14 + subWave;

      const ao = Math.round(Math.min(255, Math.max(170, (0.74 + ax * 0.18 + v * 0.08 - midRib * 0.08) * 255)));
      // Satin waxy leaf cuticle roughness (~0.42..0.54)
      const rough = Math.round((0.43 + (1.0 - v) * 0.06 + veinLight * 0.08) * 255);
      mr[o3] = ao;
      mr[o3 + 1] = rough;
      mr[o3 + 2] = 0;
    }
  }

  const sampleH = (sx, sy) => height[Math.min(size - 1, Math.max(0, sy)) * size + Math.min(size - 1, Math.max(0, sx))];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dX = sampleH(x + 1, y) - sampleH(x - 1, y);
      const dY = sampleH(x, y - 1) - sampleH(x, y + 1);
      let nx = -dX * 2.1;
      let ny = -dY * 2.1;
      let nz = 1.0;
      const inv = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);
      const o3 = (y * size + x) * 3;
      norm[o3] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      norm[o3 + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      norm[o3 + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
    }
  }

  await sharp(col, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 90, chromaSubsampling: "4:4:4" })
    .toFile(path.join(OUT_DIR, "leaf-vein-color.jpg"));
  await sharp(norm, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
    .toFile(path.join(OUT_DIR, "leaf-vein-normal.jpg"));
  await sharp(mr, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 86 })
    .toFile(path.join(OUT_DIR, "leaf-vein-mr.jpg"));

  console.log("[Leaf PBR] Generated 512x512 botanical cherry/peach leaf vein PBR maps.");
}

/**
 * Generates procedural 512x512 BVLGARI-inspired Luxury Velvet Pastel-Pink Rose Petal PBR maps:
 *  - UV convention (glTF): V=0.0 (top) = deep blush petal claw -> V=0.92 = luminous rolled pale-pink edge;
 *    V=0.94..1.00 = clean neutral-white band reserved for tiny golden-cream inner rose stamens!
 */
async function buildRosePetalPBR() {
  const size = 512;
  const col = new Uint8Array(size * size * 3);
  const norm = new Uint8Array(size * size * 3);
  const mr = new Uint8Array(size * size * 3);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const cx = (u - 0.5) * 2.0; // -1..+1 across petal width
      const idx = y * size + x;
      const o3 = idx * 3;

      if (v >= 0.94) {
        // Pure neutral white band so golden-cream stamen vertex colors render cleanly
        col[o3] = 255;
        col[o3 + 1] = 252;
        col[o3 + 2] = 245;
        height[idx] = 0.5;
        mr[o3] = 238;
        mr[o3 + 1] = 165;
        mr[o3 + 2] = 0;
        continue;
      }

      const vn = v / 0.94; // 0 at base claw -> 1 at upper rolled petal margin
      // Subtle organic velvet rose-petal radiating veins fanning softly from base claw
      const fanAngle = Math.atan2(cx * 0.78, vn + 0.16);
      const veinFine = Math.pow(0.5 + 0.5 * Math.cos(fanAngle * 34.0 + vn * 1.4), 3.0);
      const veinSoft = Math.pow(0.5 + 0.5 * Math.cos(fanAngle * 16.0), 4.0);
      const petalFold = Math.exp(-cx * cx * 14.0) * (1.0 - vn * 0.55);
      const microVein = (veinFine * 0.28 + veinSoft * 0.42 + petalFold * 0.35) * (1.0 - vn * 0.28);

      // Neutral pearlescent-white silk rose base so per-rose vertex colors render ALL bridal pastel shades vividly
      // (Pearl-White Ivory, Soft Baby-Blush, Sweet Candy-Pink, Blush-Rim White, & Creamy Pastel Rose!)
      const throatDepth = Math.exp(-vn * 3.0) * (0.72 + 0.28 * Math.exp(-cx * cx * 1.6));
      const rimGlow = Math.pow(Math.min(1, Math.max(0, (vn - 0.5) / 0.5)), 1.25);

      const baseShade = 248 - throatDepth * 26 + rimGlow * 7 - microVein * 6;
      const r = baseShade;
      const g = baseShade - throatDepth * 5;
      const b = baseShade - throatDepth * 3;

      col[o3] = Math.min(255, Math.max(0, Math.round(r)));
      col[o3 + 1] = Math.min(255, Math.max(0, Math.round(g)));
      col[o3 + 2] = Math.min(255, Math.max(0, Math.round(b)));

      height[idx] = 0.5 + microVein * 0.26 - Math.abs(cx) * 0.05;

      // Sculpted ambient darkening deep inside petal folds so every overlapping rose layer pops crisply!
      const ao = Math.round(Math.min(255, Math.max(150, (0.6 + vn * 0.4 - throatDepth * 0.1) * 255)));
      // Velvety satin rose petal roughness (~0.48..0.60)
      const rough = Math.round((0.49 + (1.0 - vn) * 0.12 - microVein * 0.03) * 255);
      mr[o3] = ao;
      mr[o3 + 1] = rough;
      mr[o3 + 2] = 0;
    }
  }

  const sampleH = (sx, sy) => height[Math.min(size - 1, Math.max(0, sy)) * size + Math.min(size - 1, Math.max(0, sx))];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dX = sampleH(x + 1, y) - sampleH(x - 1, y);
      const dY = sampleH(x, y - 1) - sampleH(x, y + 1);
      let nx = -dX * 1.15;
      let ny = -dY * 1.15;
      let nz = 1.0;
      const inv = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);
      const o3 = (y * size + x) * 3;
      norm[o3] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      norm[o3 + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      norm[o3 + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
    }
  }

  await sharp(col, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
    .toFile(path.join(OUT_DIR, "rose-petal-color.jpg"));
  await sharp(norm, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
    .toFile(path.join(OUT_DIR, "rose-petal-normal.jpg"));
  await sharp(mr, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 86 })
    .toFile(path.join(OUT_DIR, "rose-petal-mr.jpg"));

  console.log("[Rose Petal PBR] Generated 512x512 BVLGARI velvet blush-pink rose petal PBR maps.");
}

/**
 * Generates procedural 512x512 Fresh Garden Rose Leaf & Calyx Sepal PBR maps:
 *  - Bright natural spring-emerald rose foliage with crisp pinnate veins & satin cuticle sheen.
 */
async function buildRoseLeafPBR() {
  const size = 512;
  const col = new Uint8Array(size * size * 3);
  const norm = new Uint8Array(size * size * 3);
  const mr = new Uint8Array(size * size * 3);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const ax = Math.abs(u - 0.5) * 2.0;
      const idx = y * size + x;
      const o3 = idx * 3;

      const midRib = Math.exp(-ax * ax * 105.0) * (1.0 - v * 0.3);
      const veinPhase = (v - ax * 0.44 - ax * ax * 0.14) * 12.0 * Math.PI * 2.0;
      const lateralVein = Math.pow(0.5 + 0.5 * Math.cos(veinPhase), 8.0) * (1.0 - ax * 0.5) * (1.0 - midRib);
      const veinLight = midRib * 0.82 + lateralVein * 0.4;

      const tipBright = Math.pow(v, 1.4);
      const edgeDeep = Math.pow(ax, 2.0) * 0.16;

      const r = 82 + tipBright * 32 + veinLight * 38 - edgeDeep * 20;
      const g = 142 + tipBright * 32 + veinLight * 34 - edgeDeep * 24;
      const b = 52 + tipBright * 14 + veinLight * 18 - edgeDeep * 14;

      col[o3] = Math.min(255, Math.max(0, Math.round(r)));
      col[o3 + 1] = Math.min(255, Math.max(0, Math.round(g)));
      col[o3 + 2] = Math.min(255, Math.max(0, Math.round(b)));

      height[idx] = 0.5 - midRib * 0.34 - lateralVein * 0.15;

      const ao = Math.round(Math.min(255, Math.max(175, (0.76 + ax * 0.16 + v * 0.08 - midRib * 0.07) * 255)));
      // Fresh waxy garden rose leaf cuticle roughness (~0.38..0.50)
      const rough = Math.round((0.4 + (1.0 - v) * 0.06 + veinLight * 0.08) * 255);
      mr[o3] = ao;
      mr[o3 + 1] = rough;
      mr[o3 + 2] = 0;
    }
  }

  const sampleH = (sx, sy) => height[Math.min(size - 1, Math.max(0, sy)) * size + Math.min(size - 1, Math.max(0, sx))];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dX = sampleH(x + 1, y) - sampleH(x - 1, y);
      const dY = sampleH(x, y - 1) - sampleH(x, y + 1);
      let nx = -dX * 2.2;
      let ny = -dY * 2.2;
      let nz = 1.0;
      const inv = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);
      const o3 = (y * size + x) * 3;
      norm[o3] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      norm[o3 + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      norm[o3 + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
    }
  }

  await sharp(col, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 90, chromaSubsampling: "4:4:4" })
    .toFile(path.join(OUT_DIR, "rose-leaf-color.jpg"));
  await sharp(norm, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
    .toFile(path.join(OUT_DIR, "rose-leaf-normal.jpg"));
  await sharp(mr, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 86 })
    .toFile(path.join(OUT_DIR, "rose-leaf-mr.jpg"));

  console.log("[Rose Leaf PBR] Generated 512x512 fresh garden rose leaf & sepal PBR maps.");
}

const barkOnly = process.argv.includes("--bark-only");
if (barkOnly) {
  await processSakuraBark();
  await buildBotanicalPetalPBR();
} else {
  await processBotanicalAtlas(path.join(ASSETS_DIR, "tree-atlas-raw.jpg"), "tree-atlas");
  await processBotanicalAtlas(path.join(ASSETS_DIR, "sakura-cloud-atlas-raw.jpg"), "sakura-cloud-atlas", {
    sigMin: 28,
    sigMax: 80,
    coreAlphaThreshold: 235,
    dilateFringe: true,
    brightness: 1.03,
    saturation: 1.06,
    petalPinkBoost: 0.28,
  });
  await buildCompositeMultiRoseAtlas();
  await processSakuraBark();
  await buildBotanicalPetalPBR();
  await buildBotanicalLeafPBR();
  await buildRosePetalPBR();
  await buildRoseLeafPBR();
}
