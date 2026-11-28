/**
 * Generates the v5 Royal Palace Dragon & Phoenix Wedding Gate ("Cổng Cưới Rồng Phượng — Lễ Tân Hôn")
 * into `public/models/dragon-phoenix-gate.glb`:
 *
 *  1. Complete 4-Legged Dragon & 2-Legged Phoenix Volumetric 3D Sculptures (`DragonSculpt`, `PhoenixSculpt`):
 *     - Zero dark rim AND zero white jagged rim: seeds 24-pass outward RGB & luminance dilation purely by
 *       interior distance (`distPx >= 3.2`, NO white brightness bias!) so warm champagne-gold tail edges
 *       dilate exact warm champagne-gold and pearl-ivory edges dilate exact pearl-ivory.
 *     - Keeps AO & Sobel Normal strength uniform across the dilated heightfield (no white edge brightening!)
 *       and outputs a smooth 2.5-pixel anti-aliased alpha ramp (`alphaCutoff: 0.04` + WebGL MSAA `alphaToCoverage`).
 *     - Auto-aligns the bottom-most sculpted contour precisely to `y = 0.01m` on the marble floor!
 *
 *  2. Spotless Sculptures — ONLY the Top Arch Garland of Solid 3D Teacup Roses (`RoyalStems`, `RoyalRoses`, `RoyalLeaves`):
 *     - 100% of body, neck, tail, and floor-base flower clusters are removed as requested.
 *     - Retains ONLY the lush royal 3D rose garland arching cleanly between the Dragon's snout, the "H & M"
 *       gold medallion, and the Phoenix's head.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import sharp from "sharp";

THREE.ColorManagement.enabled = true;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCULPT_DIR = path.resolve(__dirname, "assets/gate-sculpt");
const PROCESSED_DIR = path.resolve(__dirname, "assets/processed");
const OUT_DIR = path.resolve(__dirname, "../public/models");
fs.mkdirSync(OUT_DIR, { recursive: true });

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createPart() {
  return {
    positions: [],
    normals: [],
    uvs: [],
    colors: [],
    indices: [],
  };
}

const _cTmp = new THREE.Color();
function hexToLinearRGB(hex) {
  _cTmp.set(hex);
  return [_cTmp.r, _cTmp.g, _cTmp.b];
}

function lerpRGB(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

const _upY = new THREE.Vector3(0, 1, 0);
const _upZ = new THREE.Vector3(0, 0, 1);
const _rX = new THREE.Vector3();
const _rY = new THREE.Vector3();
const _rZ = new THREE.Vector3();
const _rRad = new THREE.Vector3();
const _rTan = new THREE.Vector3();
const _rPt = new THREE.Vector3();
const _rNorm = new THREE.Vector3();
const _rU = new THREE.Vector3();
const _rV = new THREE.Vector3();
const _roseStamenBaseRGB = hexToLinearRGB("#e8a87c");
const _roseStamenTipRGB = hexToLinearRGB("#ffe6a3");

// ============================================================================
// PART 1: TRUE COLOR-MATCHED ZERO-HALO VOLUMETRIC 3D SCULPTURE PROCESSOR
// ============================================================================
function computeDistanceField(alphaFloat, width, height, threshold = 0.5) {
  const INF = 1e6;
  const dist = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    dist[i] = alphaFloat[i] >= threshold ? INF : 0;
  }
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x > 0) d = Math.min(d, dist[idx - 1] + 1.0);
      if (y > 0) {
        d = Math.min(d, dist[idx - width] + 1.0);
        if (x > 0) d = Math.min(d, dist[idx - width - 1] + 1.4142);
        if (x < width - 1) d = Math.min(d, dist[idx - width + 1] + 1.4142);
      }
      dist[idx] = d;
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    const row = y * width;
    for (let x = width - 1; x >= 0; x--) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x < width - 1) d = Math.min(d, dist[idx + 1] + 1.0);
      if (y < height - 1) {
        d = Math.min(d, dist[idx + width] + 1.0);
        if (x < width - 1) d = Math.min(d, dist[idx + width + 1] + 1.4142);
        if (x > 0) d = Math.min(d, dist[idx + width - 1] + 1.4142);
      }
      dist[idx] = d;
    }
  }
  return dist;
}

function boxBlurFloat(src, width, height, radius, passes = 2) {
  let cur = new Float32Array(src);
  const tmp = new Float32Array(width * height);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        let sum = 0, cnt = 0;
        const x0 = Math.max(0, x - radius), x1 = Math.min(width - 1, x + radius);
        for (let k = x0; k <= x1; k++) { sum += cur[row + k]; cnt++; }
        tmp[row + x] = sum / cnt;
      }
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0, cnt = 0;
        const y0 = Math.max(0, y - radius), y1 = Math.min(height - 1, y + radius);
        for (let k = y0; k <= y1; k++) { sum += tmp[k * width + x]; cnt++; }
        cur[y * width + x] = sum / cnt;
      }
    }
  }
  return cur;
}

function dilateCoreRGBAndScalar(rgba, scalarArr, coreMask, width, height, passes = 24) {
  const total = width * height;
  const filled = new Uint8Array(coreMask);
  const nextFilled = new Uint8Array(total);
  const dirs = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
  ];

  for (let pass = 0; pass < passes; pass++) {
    nextFilled.set(filled);
    const updates = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (filled[idx]) continue;
        let rSum = 0, gSum = 0, bSum = 0, sSum = 0, cnt = 0;
        for (let d = 0; d < dirs.length; d++) {
          const nx = x + dirs[d][0];
          const ny = y + dirs[d][1];
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const nIdx = ny * width + nx;
          if (filled[nIdx]) {
            rSum += rgba[nIdx * 4];
            gSum += rgba[nIdx * 4 + 1];
            bSum += rgba[nIdx * 4 + 2];
            sSum += scalarArr[nIdx];
            cnt++;
          }
        }
        if (cnt > 0) {
          updates.push([idx, Math.round(rSum / cnt), Math.round(gSum / cnt), Math.round(bSum / cnt), sSum / cnt]);
          nextFilled[idx] = 1;
        }
      }
    }
    for (let u = 0; u < updates.length; u++) {
      const [idx, r, g, b, s] = updates[u];
      rgba[idx * 4] = r;
      rgba[idx * 4 + 1] = g;
      rgba[idx * 4 + 2] = b;
      scalarArr[idx] = s;
    }
    filled.set(nextFilled);
  }
}

async function measureSculptureColorStats(inputPath, width, height, brightnessBoost = 1.03) {
  const { data: rgbBuf } = await sharp(inputPath)
    .resize(width, height, { fit: "fill", kernel: "lanczos3" })
    .modulate({ brightness: brightnessBoost, saturation: 1.02 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const total = width * height;
  const mean = [0, 0, 0];
  let cnt = 0;
  for (let i = 0; i < total; i++) {
    const i3 = i * 3;
    const r = rgbBuf[i3], g = rgbBuf[i3 + 1], b = rgbBuf[i3 + 2];
    if (Math.max(r, g, b) >= 96) {
      mean[0] += r;
      mean[1] += g;
      mean[2] += b;
      cnt++;
    }
  }
  if (cnt > 0) {
    mean[0] /= cnt;
    mean[1] /= cnt;
    mean[2] /= cnt;
  }

  const std = [0, 0, 0];
  for (let i = 0; i < total; i++) {
    const i3 = i * 3;
    const r = rgbBuf[i3], g = rgbBuf[i3 + 1], b = rgbBuf[i3 + 2];
    if (Math.max(r, g, b) >= 96) {
      std[0] += (r - mean[0]) * (r - mean[0]);
      std[1] += (g - mean[1]) * (g - mean[1]);
      std[2] += (b - mean[2]) * (b - mean[2]);
    }
  }
  if (cnt > 0) {
    std[0] = Math.sqrt(std[0] / cnt) || 1;
    std[1] = Math.sqrt(std[1] / cnt) || 1;
    std[2] = Math.sqrt(std[2] / cnt) || 1;
  }
  return { mean, std };
}

async function processSculptureSheetTrueEdge(inputPath, width, height, options = {}) {
  const {
    bulgeRadiusPx = 42,
    normalStrength = 1.9,
    brightnessBoost = 1.03,
    matchColorProfile = null,
    matchColorBlend = 0.92,
  } = options;

  const { data: rgbBuf } = await sharp(inputPath)
    .resize(width, height, { fit: "fill", kernel: "lanczos3" })
    .modulate({ brightness: brightnessBoost, saturation: 1.02 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const total = width * height;

  // Match foreground RGB distribution (mean + contrast per channel) to target reference (e.g. Phoenix pearl-ivory)
  if (matchColorProfile) {
    const srcMean = [0, 0, 0];
    let fgCnt = 0;
    for (let i = 0; i < total; i++) {
      const i3 = i * 3;
      if (Math.max(rgbBuf[i3], rgbBuf[i3 + 1], rgbBuf[i3 + 2]) >= 96) {
        srcMean[0] += rgbBuf[i3];
        srcMean[1] += rgbBuf[i3 + 1];
        srcMean[2] += rgbBuf[i3 + 2];
        fgCnt++;
      }
    }
    if (fgCnt > 0) {
      srcMean[0] /= fgCnt;
      srcMean[1] /= fgCnt;
      srcMean[2] /= fgCnt;
      const srcStd = [0, 0, 0];
      for (let i = 0; i < total; i++) {
        const i3 = i * 3;
        if (Math.max(rgbBuf[i3], rgbBuf[i3 + 1], rgbBuf[i3 + 2]) >= 96) {
          srcStd[0] += (rgbBuf[i3] - srcMean[0]) * (rgbBuf[i3] - srcMean[0]);
          srcStd[1] += (rgbBuf[i3 + 1] - srcMean[1]) * (rgbBuf[i3 + 1] - srcMean[1]);
          srcStd[2] += (rgbBuf[i3 + 2] - srcMean[2]) * (rgbBuf[i3 + 2] - srcMean[2]);
        }
      }
      srcStd[0] = Math.sqrt(srcStd[0] / fgCnt) || 1;
      srcStd[1] = Math.sqrt(srcStd[1] / fgCnt) || 1;
      srcStd[2] = Math.sqrt(srcStd[2] / fgCnt) || 1;

      const scale = [
        matchColorProfile.std[0] / srcStd[0],
        matchColorProfile.std[1] / srcStd[1],
        matchColorProfile.std[2] / srcStd[2],
      ];

      for (let i = 0; i < total; i++) {
        const i3 = i * 3;
        const r = rgbBuf[i3], g = rgbBuf[i3 + 1], b = rgbBuf[i3 + 2];
        const mx = Math.max(r, g, b);
        if (mx < 28) continue;
        // Fade color correction smoothly across dark shadow ramp so background stays pure black
        const fgWeight = THREE.MathUtils.smoothstep(mx, 28, 96) * matchColorBlend;
        for (let c = 0; c < 3; c++) {
          const v = rgbBuf[i3 + c];
          const mapped = matchColorProfile.mean[c] + (v - srcMean[c]) * scale[c];
          const blended = v + (mapped - v) * fgWeight;
          rgbBuf[i3 + c] = Math.max(0, Math.min(250, Math.round(blended)));
        }
      }
    }
  }

  const rgba = new Uint8Array(total * 4);
  const alphaFloat = new Float32Array(total);
  const luma = new Float32Array(total);

  // 1. Flood-fill exterior + enclosed pure-black holes up to `maxRGB < 96`
  const exterior = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qH = 0, qT = 0;

  const isBg = (idx) => {
    const i3 = idx * 3;
    return Math.max(rgbBuf[i3], rgbBuf[i3 + 1], rgbBuf[i3 + 2]) < 96;
  };

  for (let x = 0; x < width; x++) {
    const top = x, bot = (height - 1) * width + x;
    if (isBg(top) && !exterior[top]) { exterior[top] = 1; queue[qT++] = top; }
    if (isBg(bot) && !exterior[bot]) { exterior[bot] = 1; queue[qT++] = bot; }
  }
  for (let y = 1; y < height - 1; y++) {
    const left = y * width, right = y * width + width - 1;
    if (isBg(left) && !exterior[left]) { exterior[left] = 1; queue[qT++] = left; }
    if (isBg(right) && !exterior[right]) { exterior[right] = 1; queue[qT++] = right; }
  }
  for (let i = 0; i < total; i++) {
    const i3 = i * 3;
    if (Math.max(rgbBuf[i3], rgbBuf[i3 + 1], rgbBuf[i3 + 2]) < 22 && !exterior[i]) {
      exterior[i] = 1;
      queue[qT++] = i;
    }
  }

  while (qH < qT) {
    const cur = queue[qH++];
    const cx = cur % width;
    const cy = (cur - cx) / width;
    if (cx > 0) { const n = cur - 1; if (!exterior[n] && isBg(n)) { exterior[n] = 1; queue[qT++] = n; } }
    if (cx < width - 1) { const n = cur + 1; if (!exterior[n] && isBg(n)) { exterior[n] = 1; queue[qT++] = n; } }
    if (cy > 0) { const n = cur - width; if (!exterior[n] && isBg(n)) { exterior[n] = 1; queue[qT++] = n; } }
    if (cy < height - 1) { const n = cur + width; if (!exterior[n] && isBg(n)) { exterior[n] = 1; queue[qT++] = n; } }
  }

  // Distance inward from `exterior == 1` (gives exact subpixel boundary distance!)
  const rawInside = new Float32Array(total);
  for (let i = 0; i < total; i++) rawInside[i] = exterior[i] ? 0.0 : 1.0;
  const distFromBg = computeDistanceField(rawInside, width, height, 0.5);

  // Tight true-contour alpha ramp centered at ~1.8px inset (`smoothstep(d, 1.30, 2.35)`):
  // Paired with `alphaTest = 0.46` + `alphaToCoverage`, eliminates 100% of blurred white edge fringes & mipmap expansion!
  let uMin = 1.0, uMax = 0.0, vMin = 1.0, vMax = 0.0;
  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      const idx = y * width + x;
      const i3 = idx * 3;
      const r = rgbBuf[i3], g = rgbBuf[i3 + 1], b = rgbBuf[i3 + 2];
      luma[idx] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      const d = distFromBg[idx];
      let a = THREE.MathUtils.smoothstep(d, 1.30, 2.35);
      // Preserve razor-thin bright whiskers / horn tips where d >= 1.0 and core pixel is crisp
      const mx = Math.max(r, g, b);
      if (d >= 1.0 && d < 2.2 && mx > 160) {
        a = Math.max(a, THREE.MathUtils.smoothstep(mx, 165, 210));
      }

      alphaFloat[idx] = a;
      if (a > 0.45) {
        if (u < uMin) uMin = u;
        if (u > uMax) uMax = u;
        if (v < vMin) vMin = v;
        if (v > vMax) vMax = v;
      }

      rgba[idx * 4] = r;
      rgba[idx * 4 + 1] = g;
      rgba[idx * 4 + 2] = b;
      rgba[idx * 4 + 3] = Math.round(a * 255);
    }
  }

  // 2. Seed `coreMask` from exact solid edge perimeter (`distFromBg >= 2.2`) so edge dilation carries true
  // perimeter shade rather than deep interior bright-white highlights, and slightly temper dilated outer bleed.
  const coreMask = new Uint8Array(total);
  const dilatedLuma = new Float32Array(luma);
  for (let i = 0; i < total; i++) {
    if (distFromBg[i] >= 2.2) {
      coreMask[i] = 1;
    }
  }
  dilateCoreRGBAndScalar(rgba, dilatedLuma, coreMask, width, height, 24);
  for (let i = 0; i < total; i++) {
    if (!coreMask[i]) {
      const i4 = i * 4;
      rgba[i4] = Math.round(rgba[i4] * 0.94);
      rgba[i4 + 1] = Math.round(rgba[i4 + 1] * 0.94);
      rgba[i4 + 2] = Math.round(rgba[i4 + 2] * 0.94);
      dilatedLuma[i] *= 0.94;
    }
  }

  // 3. Smooth Volumetric Bulge Field — bounded slope at d=0 (eliminates vertical edge cliff & bright white Fresnel rim!)
  const volRaw = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    if (alphaFloat[i] < 0.02) {
      volRaw[i] = 0;
    } else {
      const dn = Math.min(1.0, distFromBg[i] / bulgeRadiusPx);
      const bulge =
        0.55 * THREE.MathUtils.smoothstep(dn, 0.0, 1.0) +
        0.45 * Math.sin(dn * Math.PI * 0.5);
      const relief = Math.max(0, dilatedLuma[i] - 0.25) * 0.3;
      volRaw[i] = Math.min(1.0, bulge * 0.78 + relief * bulge);
    }
  }
  const heightField = boxBlurFloat(volRaw, width, height, 3, 2);

  const fineHeight = new Float32Array(total);
  const dummyRgba = new Uint8Array(total * 4);
  for (let i = 0; i < total; i++) {
    fineHeight[i] = heightField[i] * 0.38 + dilatedLuma[i] * 0.62;
  }
  dilateCoreRGBAndScalar(dummyRgba, fineHeight, coreMask, width, height, 20);

  const normalRaw = Buffer.alloc(total * 3);
  const mrRaw = Buffer.alloc(total * 3);
  const sampleFH = (x, y) => {
    const cx = Math.max(0, Math.min(width - 1, x));
    const cy = Math.max(0, Math.min(height - 1, y));
    return fineHeight[cy * width + cx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const i3 = idx * 3;
      const i4 = idx * 4;

      const tl = sampleFH(x - 1, y - 1), t = sampleFH(x, y - 1), tr = sampleFH(x + 1, y - 1);
      const l = sampleFH(x - 1, y), r = sampleFH(x + 1, y);
      const bl = sampleFH(x - 1, y + 1), b = sampleFH(x, y + 1), br = sampleFH(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = tl + 2 * t + tr - (bl + 2 * b + br);

      // Soften normal tilt within 4px of outer silhouette to eliminate bright HDRI rim glare around edges
      const edgeNormalFade = THREE.MathUtils.smoothstep(distFromBg[idx], 0.8, 4.8);
      const nx = -dX * normalStrength * edgeNormalFade;
      const ny = -dY * normalStrength * edgeNormalFade;
      const nz = 1.0;
      const invLen = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);

      normalRaw[i3] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      normalRaw[i3 + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      normalRaw[i3 + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);

      // Satin pearl-ivory body + brushed champagne-gold accent metadata (calibrated identically post color match)
      const cr = rgba[i4] / 255;
      const cb = rgba[i4 + 2] / 255;
      const warmth = Math.max(0, Math.min(1, (cr - cb - 0.068) * 4.2));
      const metallic = Math.min(0.56, 0.02 + warmth * 0.50);
      const roughness = Math.max(0.32, Math.min(0.74, 0.58 - dilatedLuma[idx] * 0.11 - warmth * 0.16));
      const ao = Math.max(0.72, Math.min(1.0, 0.76 + dilatedLuma[idx] * 0.24));

      mrRaw[i3] = Math.round(ao * 255);
      mrRaw[i3 + 1] = Math.round(roughness * 255);
      mrRaw[i3 + 2] = Math.round(metallic * 255);
    }
  }

  const [colorPngBuf, normalJpgBuf, mrJpgBuf] = await Promise.all([
    sharp(rgba, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 9, palette: false }).toBuffer(),
    sharp(normalRaw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 92 }).toBuffer(),
    sharp(mrRaw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 88 }).toBuffer(),
  ]);

  return {
    width,
    height,
    alphaFloat,
    distPx: distFromBg,
    heightField,
    bounds: { uMin, uMax, vMin, vMax },
    colorPngBuf,
    normalJpgBuf,
    mrJpgBuf,
  };
}

/**
 * Maps active sculpture bounds `[uMin..uMax] x [vMin..vMax]` precisely onto `[xMin..xMax] x [floorY..topY]`
 * so BOTH sculptures rest solidly on the marble floor (`y = 0.01m`) with zero floating gap!
 */
function buildGroundedVolumetricSculptMesh(sheet, spec) {
  const {
    gridX = 128,
    gridY = 172,
    targetXMin,
    targetXMax,
    floorY = 0.01,
    topY = 5.75,
    centerZ = 0,
    maxHalfDepth = 0.22,
    curveZFn = () => 0,
  } = spec;

  const { width, height, alphaFloat, distPx, heightField, bounds } = sheet;
  const uSpan = Math.max(0.1, bounds.uMax - bounds.uMin);
  const vSpan = Math.max(0.1, bounds.vMax - bounds.vMin);
  const worldW = (targetXMax - targetXMin) / uSpan;
  const worldH = (topY - floorY) / vSpan;
  // Solving: wx(uMin) = targetXMin => xOrigin + uMin * worldW = targetXMin
  const xOrigin = targetXMin - bounds.uMin * worldW;
  // Solving: wy(vMax) = floorY => yTopOrigin - vMax * worldH = floorY
  const yTopOrigin = floorY + bounds.vMax * worldH;

  const sampleGrid = (arr, u, v) => {
    const px = Math.max(0, Math.min(width - 1, Math.round(u * (width - 1))));
    const py = Math.max(0, Math.min(height - 1, Math.round(v * (height - 1))));
    return arr[py * width + px];
  };

  const cols = gridX + 1;
  const rows = gridY + 1;
  const gAlpha = new Float32Array(cols * rows);
  const gDist = new Float32Array(cols * rows);
  const gH = new Float32Array(cols * rows);

  for (let iy = 0; iy < rows; iy++) {
    const v = iy / gridY;
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / gridX;
      const k = iy * cols + ix;
      gAlpha[k] = sampleGrid(alphaFloat, u, v);
      gDist[k] = sampleGrid(distPx, u, v);
      gH[k] = sampleGrid(heightField, u, v);
    }
  }

  const frontCells = [];
  const backCells = [];
  const usedFront = new Int32Array(cols * rows).fill(-1);
  const usedBack = new Int32Array(cols * rows).fill(-1);
  const BACK_INSET_PX = 10.0;

  for (let iy = 0; iy < gridY; iy++) {
    for (let ix = 0; ix < gridX; ix++) {
      const k00 = iy * cols + ix;
      const k10 = k00 + 1;
      const k01 = k00 + cols;
      const k11 = k01 + 1;
      // Include generous 1-cell margin around alpha > 0.01 so mesh boundary NEVER clips the smooth alpha feather!
      const maxA = Math.max(gAlpha[k00], gAlpha[k10], gAlpha[k01], gAlpha[k11]);
      if (maxA > 0.005) {
        frontCells.push([k00, k10, k01, k11]);
        usedFront[k00] = usedFront[k10] = usedFront[k01] = usedFront[k11] = 1;
      }
      const minD = Math.min(gDist[k00], gDist[k10], gDist[k01], gDist[k11]);
      if (minD >= BACK_INSET_PX) {
        backCells.push([k00, k10, k01, k11]);
        usedBack[k00] = usedBack[k10] = usedBack[k01] = usedBack[k11] = 1;
      }
    }
  }

  const part = createPart();
  const frontIdxMap = new Int32Array(cols * rows).fill(-1);
  const backIdxMap = new Int32Array(cols * rows).fill(-1);
  let vCounter = 0;

  for (let iy = 0; iy < rows; iy++) {
    const v = iy / gridY;
    const wy = yTopOrigin - v * worldH;
    for (let ix = 0; ix < cols; ix++) {
      const k = iy * cols + ix;
      if (usedFront[k] < 0) continue;
      const u = ix / gridX;
      const wx = xOrigin + u * worldW;
      const archZ = curveZFn(u, v);
      const wz = centerZ + archZ + gH[k] * maxHalfDepth;

      frontIdxMap[k] = vCounter++;
      part.positions.push(wx, wy, wz);
      part.normals.push(0, 0, 1);
      part.uvs.push(u, v);
      part.colors.push(1, 1, 1);
    }
  }

  const frontVertCount = vCounter;

  for (let iy = 0; iy < rows; iy++) {
    const v = iy / gridY;
    const wy = yTopOrigin - v * worldH;
    for (let ix = 0; ix < cols; ix++) {
      const k = iy * cols + ix;
      if (usedBack[k] < 0) continue;
      const u = ix / gridX;
      const wx = xOrigin + u * worldW;
      const archZ = curveZFn(u, v);
      const coreRamp = THREE.MathUtils.smoothstep(gDist[k], BACK_INSET_PX, BACK_INSET_PX + 24.0);
      const frontZ = centerZ + archZ + gH[k] * maxHalfDepth;
      const deepBackZ = centerZ + archZ - gH[k] * maxHalfDepth * 0.85;
      const wz = THREE.MathUtils.lerp(frontZ, deepBackZ, coreRamp);

      backIdxMap[k] = vCounter++;
      part.positions.push(wx, wy, wz);
      part.normals.push(0, 0, -1);
      part.uvs.push(u, v);
      part.colors.push(0.97, 0.96, 0.94);
    }
  }

  for (let c = 0; c < frontCells.length; c++) {
    const [k00, k10, k01, k11] = frontCells[c];
    const f00 = frontIdxMap[k00], f10 = frontIdxMap[k10], f01 = frontIdxMap[k01], f11 = frontIdxMap[k11];
    part.indices.push(f00, f01, f10, f10, f01, f11);
  }
  for (let c = 0; c < backCells.length; c++) {
    const [k00, k10, k01, k11] = backCells[c];
    const b00 = backIdxMap[k00], b10 = backIdxMap[k10], b01 = backIdxMap[k01], b11 = backIdxMap[k11];
    part.indices.push(b00, b10, b01, b10, b11, b01);
  }

  const tmpGeo = new THREE.BufferGeometry();
  tmpGeo.setAttribute("position", new THREE.Float32BufferAttribute(part.positions, 3));
  tmpGeo.setIndex(part.indices);
  tmpGeo.computeVertexNormals();
  const nArr = tmpGeo.attributes.normal.array;

  for (let vi = 0; vi < vCounter; vi++) {
    const i3 = vi * 3;
    let nx = nArr[i3], ny = nArr[i3 + 1], nz = nArr[i3 + 2];
    if (vi < frontVertCount) {
      nx *= 0.72;
      ny *= 0.72;
      nz = nz * 0.72 + 0.28;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
    }
    part.normals[i3] = nx;
    part.normals[i3 + 1] = ny;
    part.normals[i3 + 2] = nz;
  }
  tmpGeo.dispose();

  return part;
}

// ============================================================================
// PART 2: TOP ARCH GARLAND ONLY — SOLID SCULPTED 3D TEACUP ROSES & LEAVES
// ============================================================================
function appendTaperedStem(part, pts, rStart, rEnd, lenSegs, radSegs, colBase, colTip) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const baseIdx = part.positions.length / 3;
  const stride = radSegs + 1;
  const vUp = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= lenSegs; i++) {
    const t = i / lenSegs;
    const p = curve.getPointAt(t);
    const T = curve.getTangentAt(t).normalize();
    let N = new THREE.Vector3().crossVectors(vUp, T);
    if (N.lengthSq() < 1e-5) N.crossVectors(_upZ, T);
    N.normalize();
    const B = new THREE.Vector3().crossVectors(T, N).normalize();
    const r = THREE.MathUtils.lerp(rStart, rEnd, t);
    const c = lerpRGB(colBase, colTip, t);

    for (let j = 0; j <= radSegs; j++) {
      const a = (j / radSegs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const nx = N.x * ca + B.x * sa;
      const ny = N.y * ca + B.y * sa;
      const nz = N.z * ca + B.z * sa;
      part.positions.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
      part.normals.push(nx, ny, nz);
      part.uvs.push(j / radSegs, t);
      part.colors.push(c[0], c[1], c[2]);
    }
  }

  for (let i = 0; i < lenSegs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = baseIdx + i * stride + j;
      const b = baseIdx + (i + 1) * stride + j;
      const c = baseIdx + (i + 1) * stride + (j + 1);
      const d = baseIdx + i * stride + (j + 1);
      part.indices.push(a, d, c, a, c, b);
    }
  }
}

function appendSculptedRosePetal(
  part, center, bX, bY, bZ, azim, rBase, petalH, petalW, openTilt,
  cupDepth, lipCurl, spiralSkew, rufflePhase, colBaseRGB, colTipRGB,
  segX = 3, segY = 3, isBud = false, rimTintRGB = null,
) {
  const ca = Math.cos(azim), sa = Math.sin(azim);
  _rRad.set(bX.x * ca + bZ.x * sa, bX.y * ca + bZ.y * sa, bX.z * ca + bZ.z * sa).normalize();
  _rTan.set(-bX.x * sa + bZ.x * ca, -bX.y * sa + bZ.y * ca, -bX.z * sa + bZ.z * ca).normalize();

  const cols = segX + 1, rows = segY + 1;
  const gridPos = new Array(cols * rows);
  const gridUv = new Array(cols * rows);
  const gridCol = new Array(cols * rows);

  for (let iy = 0; iy <= segY; iy++) {
    const ty = iy / segY;
    const wEnv = isBud
      ? 0.24 + 0.76 * Math.sin(Math.pow(ty, 0.72) * Math.PI * 0.94)
      : ty < 0.001 ? 0.22 : 0.22 + 0.78 * Math.pow(Math.sin(ty * Math.PI * 0.78), 0.62);

    const baseRowRGB = lerpRGB(colBaseRGB, colTipRGB, Math.pow(ty, 0.82));
    const rimMix = rimTintRGB ? Math.pow(Math.max(0, (ty - 0.56) / 0.44), 1.25) : 0;
    const rowRGB = rimTintRGB && rimMix > 0 ? lerpRGB(baseRowRGB, rimTintRGB, rimMix) : baseRowRGB;

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const nx = tx * 2 - 1;
      const topCornerDrop = isBud ? nx * nx * 0.08 * ty : nx * nx * 0.14 * Math.pow(ty, 1.45);
      const s = Math.max(0, ty - topCornerDrop) * petalH;

      const tiltAtT = openTilt * (0.52 + 0.52 * ty);
      const lipFactor = Math.pow(Math.max(0, ty - 0.5) / 0.5, 1.75);
      const budPinch = isBud ? -Math.pow(ty, 2.2) * petalW * 0.34 : 0;
      const cupInward = -nx * nx * cupDepth * petalW * Math.sin(ty * Math.PI * 0.88);
      const spiralOff = nx * spiralSkew * petalW * 0.16 * ty;
      const ruffle = isBud ? 0 : Math.sin(nx * Math.PI * 1.45 + rufflePhase) * 0.026 * petalW * Math.pow(ty, 1.4);

      const rOut = rBase + s * Math.sin(tiltAtT) + lipFactor * lipCurl * petalH + cupInward + spiralOff + ruffle + budPinch;
      const yUp = s * Math.cos(tiltAtT) - Math.pow(Math.max(0, ty - 0.62) / 0.38, 2.0) * Math.max(0, lipCurl) * petalH * 0.4;
      const xTan = nx * petalW * 0.5 * wEnv;

      const gIdx = iy * cols + ix;
      gridPos[gIdx] = new THREE.Vector3().copy(center).addScaledVector(_rRad, rOut).addScaledVector(bY, yUp).addScaledVector(_rTan, xTan);
      gridUv[gIdx] = [tx, ty * 0.91];
      gridCol[gIdx] = rowRGB;
    }
  }

  const bowlOrigin = center.clone().addScaledVector(bY, petalH * 0.18);
  const baseIdx = part.positions.length / 3;

  for (let iy = 0; iy <= segY; iy++) {
    for (let ix = 0; ix <= segX; ix++) {
      const gIdx = iy * cols + ix;
      const p = gridPos[gIdx];
      _rU.subVectors(gridPos[iy * cols + Math.min(segX, ix + 1)], gridPos[iy * cols + Math.max(0, ix - 1)]);
      _rV.subVectors(gridPos[Math.min(segY, iy + 1) * cols + ix], gridPos[Math.max(0, iy - 1) * cols + ix]);
      _rNorm.crossVectors(_rV, _rU);
      if (_rNorm.lengthSq() < 1e-8) _rNorm.copy(_rRad);
      else _rNorm.normalize();
      _rPt.subVectors(p, bowlOrigin);
      if (_rPt.lengthSq() > 1e-6) { _rPt.normalize(); _rNorm.lerp(_rPt, 0.36).normalize(); }

      const [u, v] = gridUv[gIdx];
      const c = gridCol[gIdx];
      part.positions.push(p.x, p.y, p.z);
      part.normals.push(_rNorm.x, _rNorm.y, _rNorm.z);
      part.uvs.push(u, v);
      part.colors.push(c[0], c[1], c[2]);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = baseIdx + iy * cols + ix;
      const b = baseIdx + (iy + 1) * cols + ix;
      const c = baseIdx + (iy + 1) * cols + (ix + 1);
      const d = baseIdx + iy * cols + (ix + 1);
      part.indices.push(a, d, c, a, c, b);
    }
  }
}

function appendSculptedRoseCalyx(leafPart, center, bX, bY, bZ, radius, sepalLen, budHugMode, spin, rand) {
  const baseGreen = hexToLinearRGB("#4d8033");
  const tipGreen = hexToLinearRGB("#6ba048");
  const radSegs = 6;
  const cupH = radius * 1.15;
  const baseIdx = leafPart.positions.length / 3;
  [
    { y: -cupH, r: radius * 0.28, v: 0.05 },
    { y: -cupH * 0.42, r: radius * 0.88, v: 0.45 },
    { y: 0.008, r: radius * 0.96, v: 0.82 },
  ].forEach((ring) => {
    for (let j = 0; j <= radSegs; j++) {
      const a = (j / radSegs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      _rRad.set(bX.x * ca + bZ.x * sa, bX.y * ca + bZ.y * sa, bX.z * ca + bZ.z * sa);
      _rPt.copy(center).addScaledVector(bY, ring.y).addScaledVector(_rRad, ring.r);
      _rNorm.copy(_rRad).addScaledVector(bY, -0.25).normalize();
      leafPart.positions.push(_rPt.x, _rPt.y, _rPt.z);
      leafPart.normals.push(_rNorm.x, _rNorm.y, _rNorm.z);
      leafPart.uvs.push(j / radSegs, ring.v);
      leafPart.colors.push(baseGreen[0], baseGreen[1], baseGreen[2]);
    }
  });
  const stride = radSegs + 1;
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = baseIdx + i * stride + j, b = baseIdx + (i + 1) * stride + j;
      const c = baseIdx + (i + 1) * stride + (j + 1), d = baseIdx + i * stride + (j + 1);
      leafPart.indices.push(a, d, c, a, c, b);
    }
  }
  for (let k = 0; k < 5; k++) {
    const a = spin + (k * Math.PI * 2) / 5 + (rand() - 0.5) * 0.14;
    const ca = Math.cos(a), sa = Math.sin(a);
    _rRad.set(bX.x * ca + bZ.x * sa, bX.y * ca + bZ.y * sa, bX.z * ca + bZ.z * sa).normalize();
    _rTan.set(-bX.x * sa + bZ.x * ca, -bX.y * sa + bZ.y * ca, -bX.z * sa + bZ.z * ca).normalize();
    const sW = radius * 0.42, sL = sepalLen * (0.9 + rand() * 0.22);
    const bV = leafPart.positions.length / 3;
    const pushS = (rOff, yOff, tOff, u, v, rgb) => {
      _rPt.copy(center).addScaledVector(_rRad, rOff).addScaledVector(bY, yOff).addScaledVector(_rTan, tOff);
      _rNorm.copy(_rRad).addScaledVector(bY, budHugMode ? 0.2 : -0.45).normalize();
      leafPart.positions.push(_rPt.x, _rPt.y, _rPt.z);
      leafPart.normals.push(_rNorm.x, _rNorm.y, _rNorm.z);
      leafPart.uvs.push(u, v);
      leafPart.colors.push(rgb[0], rgb[1], rgb[2]);
    };
    if (budHugMode) {
      pushS(radius * 0.88, -0.002, -sW * 0.55, 0.2, 0.05, baseGreen);
      pushS(radius * 0.88, -0.002, sW * 0.55, 0.8, 0.05, baseGreen);
      pushS(radius * 1.18, sL * 0.54, -sW * 0.34, 0.25, 0.55, tipGreen);
      pushS(radius * 1.18, sL * 0.54, sW * 0.34, 0.75, 0.55, tipGreen);
      pushS(radius * 1.38 + sL * 0.28, sL * 0.96, 0, 0.5, 0.98, tipGreen);
    } else {
      pushS(radius * 0.85, -0.002, -sW * 0.55, 0.2, 0.05, baseGreen);
      pushS(radius * 0.85, -0.002, sW * 0.55, 0.8, 0.05, baseGreen);
      pushS(radius * 0.9 + sL * 0.58, sL * 0.04, -sW * 0.3, 0.25, 0.55, tipGreen);
      pushS(radius * 0.9 + sL * 0.58, sL * 0.04, sW * 0.3, 0.75, 0.55, tipGreen);
      pushS(radius * 0.9 + sL * 1.02, -sL * 0.24, 0, 0.5, 0.98, tipGreen);
    }
    leafPart.indices.push(bV, bV + 1, bV + 3, bV, bV + 3, bV + 2, bV + 2, bV + 3, bV + 4);
  }
}

function appendSculpted3DRose(rosePart, leafPart, center, aimDir, diameter, stage, rand, paletteSpec) {
  _rY.copy(aimDir).normalize();
  _rX.crossVectors(_upY, _rY);
  if (_rX.lengthSq() < 1e-5) _rX.crossVectors(_upZ, _rY);
  _rX.normalize();
  _rZ.crossVectors(_rX, _rY).normalize();

  const rad = diameter * 0.5;
  const spin0 = rand() * Math.PI * 2;
  const { heartBase, heartTip, midBase, midTip, outerBase, outerTip, rimTint } = paletteSpec;
  appendSculptedRoseCalyx(leafPart, center, _rX, _rY, _rZ, rad * 0.25, rad * 0.42, false, spin0, rand);

  const rings =
    stage === "half"
      ? [
          { count: 5, rBase: rad * 0.07, h: rad * 0.76, w: rad * 0.64, tilt: 0.16, cup: 0.32, curl: 0.06, skew: 0.68, cB: heartBase, cT: heartTip, sx: 3, sy: 2, aOff: spin0 },
          { count: 6, rBase: rad * 0.15, h: rad * 0.9, w: rad * 0.86, tilt: 0.32, cup: 0.3, curl: 0.16, skew: 0.45, cB: midBase, cT: midTip, sx: 3, sy: 3, aOff: spin0 + 0.55 },
          { count: 6, rBase: rad * 0.23, h: rad * 0.96, w: rad * 0.98, tilt: 0.5, cup: 0.28, curl: 0.24, skew: 0.26, cB: outerBase, cT: outerTip, sx: 3, sy: 3, aOff: spin0 + 1.12 },
        ]
      : [
          { count: 5, rBase: rad * 0.08, h: rad * 0.64, w: rad * 0.58, tilt: 0.2, cup: 0.3, curl: 0.06, skew: 0.72, cB: heartBase, cT: heartTip, sx: 3, sy: 2, aOff: spin0 },
          { count: 6, rBase: rad * 0.16, h: rad * 0.82, w: rad * 0.8, tilt: 0.4, cup: 0.28, curl: 0.16, skew: 0.48, cB: midBase, cT: midTip, sx: 3, sy: 3, aOff: spin0 + 0.52 },
          { count: 7, rBase: rad * 0.24, h: rad * 0.94, w: rad * 0.96, tilt: 0.62, cup: 0.26, curl: 0.24, skew: 0.28, cB: midBase, cT: outerTip, sx: 3, sy: 3, aOff: spin0 + 1.04 },
          { count: 8, rBase: rad * 0.3, h: rad * 1.02, w: rad * 1.08, tilt: 0.84, cup: 0.22, curl: 0.28, skew: 0.16, cB: outerBase, cT: outerTip, sx: 3, sy: 3, aOff: spin0 + 1.56 },
        ];

  rings.forEach((ring, rIdx) => {
    for (let p = 0; p < ring.count; p++) {
      const azim = ring.aOff + (p * Math.PI * 2) / ring.count + (rand() - 0.5) * 0.16;
      const ringCenter = center.clone().addScaledVector(_rY, (rings.length - 1 - rIdx) * rad * 0.028);
      appendSculptedRosePetal(
        rosePart, ringCenter, _rX, _rY, _rZ, azim, ring.rBase,
        ring.h * (0.94 + rand() * 0.12), ring.w * (0.94 + rand() * 0.12),
        ring.tilt + (rand() - 0.5) * 0.08, ring.cup, ring.curl, ring.skew,
        azim * 2.3 + rIdx, ring.cB, ring.cT, ring.sx, ring.sy, false, rIdx >= 1 ? rimTint : null,
      );
    }
  });

  if (stage === "full") {
    const sCount = 5, sH = rad * 0.28, sR = rad * 0.12, sW = rad * 0.032;
    for (let k = 0; k < sCount; k++) {
      const a = spin0 + 0.4 + (k * Math.PI * 2) / sCount;
      const ca = Math.cos(a), sa = Math.sin(a);
      _rRad.set(_rX.x * ca + _rZ.x * sa, _rX.y * ca + _rZ.y * sa, _rX.z * ca + _rZ.z * sa);
      _rTan.set(-_rX.x * sa + _rZ.x * ca, -_rX.y * sa + _rZ.y * ca, -_rX.z * sa + _rZ.z * ca);
      const bIdx = rosePart.positions.length / 3;
      const p0 = center.clone().addScaledVector(_rY, rad * 0.08);
      const p1 = center.clone().addScaledVector(_rY, rad * 0.08 + sH).addScaledVector(_rRad, sR).addScaledVector(_rTan, -sW);
      const p2 = center.clone().addScaledVector(_rY, rad * 0.08 + sH).addScaledVector(_rRad, sR).addScaledVector(_rTan, sW);
      [[p0, _roseStamenBaseRGB], [p1, _roseStamenTipRGB], [p2, _roseStamenTipRGB]].forEach(([pt, rgb]) => {
        rosePart.positions.push(pt.x, pt.y, pt.z);
        rosePart.normals.push(_rY.x, _rY.y, _rY.z);
        rosePart.uvs.push(0.5, 0.97);
        rosePart.colors.push(rgb[0], rgb[1], rgb[2]);
      });
      rosePart.indices.push(bIdx, bIdx + 1, bIdx + 2);
    }
  }
}

function appendSculpted3DRoseBud(rosePart, leafPart, center, aimDir, budHeight, rand, paletteSpec) {
  _rY.copy(aimDir).normalize();
  _rX.crossVectors(_upY, _rY);
  if (_rX.lengthSq() < 1e-5) _rX.crossVectors(_upZ, _rY);
  _rX.normalize();
  _rZ.crossVectors(_rX, _rY).normalize();

  const spin0 = rand() * Math.PI * 2;
  const budR = budHeight * 0.28;
  appendSculptedRoseCalyx(leafPart, center, _rX, _rY, _rZ, budR * 0.72, budHeight * 0.82, true, spin0, rand);

  for (let p = 0; p < 5; p++) {
    const azim = spin0 + 0.31 + (p * Math.PI * 2) / 5;
    appendSculptedRosePetal(
      rosePart, center, _rX, _rY, _rZ, azim, budR * (0.28 + (p % 2) * 0.1),
      budHeight * (0.94 + (p % 2) * 0.08), budHeight * 0.62,
      p >= 3 ? 0.14 : 0.06, 0.34, p >= 3 ? 0.08 : -0.06, 0.55,
      azim, paletteSpec.midBase, paletteSpec.outerTip, 2, 2, true, paletteSpec.rimTint,
    );
  }
}

function appendSculpted3DRoseLeaflet(leafPart, basePos, growDir, length, width, archDrop, vFold, rollAngle, leafRGB) {
  const zAxis = growDir.clone().normalize();
  let xAxis = new THREE.Vector3().crossVectors(_upY, zAxis);
  if (xAxis.lengthSq() < 1e-5) xAxis.crossVectors(_upZ, zAxis);
  xAxis.normalize();
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();

  if (rollAngle !== 0) {
    const qRoll = new THREE.Quaternion().setFromAxisAngle(zAxis, rollAngle);
    xAxis.applyQuaternion(qRoll);
    yAxis.applyQuaternion(qRoll);
  }

  const baseIdx = leafPart.positions.length / 3;
  const pushV = (lx, ly, lz, u, v, nLocalX, nLocalY, nLocalZ, shade) => {
    _rPt.copy(basePos).addScaledVector(xAxis, lx).addScaledVector(yAxis, ly).addScaledVector(zAxis, lz);
    _rNorm.set(0, 0, 0).addScaledVector(xAxis, nLocalX).addScaledVector(yAxis, nLocalY).addScaledVector(zAxis, nLocalZ).normalize();
    leafPart.positions.push(_rPt.x, _rPt.y, _rPt.z);
    leafPart.normals.push(_rNorm.x, _rNorm.y, _rNorm.z);
    leafPart.uvs.push(u, v);
    leafPart.colors.push(leafRGB[0] * shade, leafRGB[1] * shade, leafRGB[2] * shade);
  };

  pushV(0, 0, 0, 0.5, 0.03, 0, 0.98, -0.18, 0.88);
  pushV(-width * 0.5, vFold, length * 0.36, 0.04, 0.38, -0.34, 0.94, 0.04, 0.98);
  pushV(0, -archDrop * 0.14, length * 0.38, 0.5, 0.4, 0, 0.99, 0.08, 0.96);
  pushV(width * 0.5, vFold, length * 0.36, 0.96, 0.38, 0.34, 0.94, 0.04, 0.98);
  pushV(-width * 0.38, vFold * 0.72 - archDrop * 0.46, length * 0.74, 0.12, 0.74, -0.28, 0.91, 0.28, 1.03);
  pushV(0, -archDrop * 0.54, length * 0.75, 0.5, 0.75, 0, 0.94, 0.32, 1.0);
  pushV(width * 0.38, vFold * 0.72 - archDrop * 0.46, length * 0.74, 0.88, 0.74, 0.28, 0.91, 0.28, 1.03);
  pushV(0, -archDrop, length, 0.5, 0.99, 0, 0.86, 0.5, 1.05);

  leafPart.indices.push(
    baseIdx + 0, baseIdx + 2, baseIdx + 1,
    baseIdx + 0, baseIdx + 3, baseIdx + 2,
    baseIdx + 1, baseIdx + 2, baseIdx + 5,
    baseIdx + 1, baseIdx + 5, baseIdx + 4,
    baseIdx + 2, baseIdx + 3, baseIdx + 6,
    baseIdx + 2, baseIdx + 6, baseIdx + 5,
    baseIdx + 4, baseIdx + 5, baseIdx + 7,
    baseIdx + 5, baseIdx + 6, baseIdx + 7,
  );
}

function appendSculpted3DRoseLeafSprig(stemPart, leafPart, anchor, growDir, scale, isFiveLeaf, rand) {
  const stemRGB = hexToLinearRGB("#3b6b28");
  const leafPalette = [hexToLinearRGB("#ffffff"), hexToLinearRGB("#edf9e2"), hexToLinearRGB("#dff2d2")];
  const leafCol = leafPalette[Math.floor(rand() * leafPalette.length)];

  const dir = growDir.clone().normalize();
  let right = new THREE.Vector3().crossVectors(_upY, dir);
  if (right.lengthSq() < 1e-5) right.crossVectors(_upZ, dir);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();

  const petioleLen = (isFiveLeaf ? 0.16 : 0.11) * scale;
  const pMid = anchor.clone().addScaledVector(dir, petioleLen * 0.55).addScaledVector(up, 0.014 * scale);
  const pEnd = anchor.clone().addScaledVector(dir, petioleLen).addScaledVector(up, -0.01 * scale);
  appendTaperedStem(stemPart, [anchor, pMid, pEnd], 0.005 * scale, 0.003 * scale, 2, 4, stemRGB, stemRGB);

  const termLen = 0.11 * scale * (0.9 + rand() * 0.2);
  appendSculpted3DRoseLeaflet(
    leafPart, pEnd, dir.clone().addScaledVector(up, -0.12).normalize(),
    termLen, termLen * 0.64, termLen * 0.24, termLen * 0.12, (rand() - 0.5) * 0.24, leafCol,
  );

  const pairFracs = isFiveLeaf ? [0.42, 0.74] : [0.58];
  pairFracs.forEach((f, pIdx) => {
    const node = anchor.clone().lerp(pEnd, f);
    const lLen = (pIdx === 0 && isFiveLeaf ? 0.085 : 0.095) * scale * (0.9 + rand() * 0.18);
    [-1, 1].forEach((side) => {
      const sideDir = dir.clone().multiplyScalar(0.45).addScaledVector(right, side * 0.88).addScaledVector(up, 0.12 - pIdx * 0.06).normalize();
      appendSculpted3DRoseLeaflet(
        leafPart, node, sideDir, lLen, lLen * 0.64, lLen * 0.22, lLen * 0.12, side * 0.22 + (rand() - 0.5) * 0.2, leafCol,
      );
    });
  });
}

const ROYAL_ROSE_PALETTE = [
  {
    heartBase: hexToLinearRGB("#7d091b"), heartTip: hexToLinearRGB("#b5142b"),
    midBase: hexToLinearRGB("#a31126"), midTip: hexToLinearRGB("#d6223c"),
    outerBase: hexToLinearRGB("#ba1830"), outerTip: hexToLinearRGB("#e83850"), rimTint: null,
  },
  {
    heartBase: hexToLinearRGB("#910f22"), heartTip: hexToLinearRGB("#c91d36"),
    midBase: hexToLinearRGB("#b8172e"), midTip: hexToLinearRGB("#e32e48"),
    outerBase: hexToLinearRGB("#ce223b"), outerTip: hexToLinearRGB("#f24c64"), rimTint: null,
  },
  {
    heartBase: hexToLinearRGB("#f3e6ca"), heartTip: hexToLinearRGB("#fffdf7"),
    midBase: hexToLinearRGB("#fcf8ee"), midTip: hexToLinearRGB("#ffffff"),
    outerBase: hexToLinearRGB("#fffcf6"), outerTip: hexToLinearRGB("#ffffff"), rimTint: null,
  },
  {
    heartBase: hexToLinearRGB("#f5edd2"), heartTip: hexToLinearRGB("#fffdf6"),
    midBase: hexToLinearRGB("#fbf9ef"), midTip: hexToLinearRGB("#ffffff"),
    outerBase: hexToLinearRGB("#f6fbff"), outerTip: hexToLinearRGB("#ffffff"),
    rimTint: hexToLinearRGB("#59a2ee"),
  },
  {
    heartBase: hexToLinearRGB("#5aa7d6"), heartTip: hexToLinearRGB("#a5d6f2"),
    midBase: hexToLinearRGB("#82c4e8"), midTip: hexToLinearRGB("#cbe9fa"),
    outerBase: hexToLinearRGB("#aadbf4"), outerTip: hexToLinearRGB("#eaf7fe"), rimTint: null,
  },
  {
    heartBase: hexToLinearRGB("#e879a1"), heartTip: hexToLinearRGB("#ffbed5"),
    midBase: hexToLinearRGB("#f69bc0"), midTip: hexToLinearRGB("#ffdbe8"),
    outerBase: hexToLinearRGB("#ffbcd5"), outerTip: hexToLinearRGB("#fff0f6"), rimTint: null,
  },
];

function appendSolid3DRoseBouquet(stemPart, rosePart, leafPart, center, normalDir, scale, rand, colorCycleOffset = 0) {
  const N = normalDir.clone().normalize();
  let T = new THREE.Vector3().crossVectors(_upY, N);
  if (T.lengthSq() < 1e-4) T.crossVectors(_upZ, N);
  T.normalize();
  const B = new THREE.Vector3().crossVectors(N, T).normalize();

  const stemBaseRGB = hexToLinearRGB("#3c6c28");
  const stemTipRGB = hexToLinearRGB("#639c42");
  const shadeSeq = [0, 2, 5, 1, 4, 0, 3, 5, 1, 2, 4, 0];

  const layout = [
    { rad: 0.0, h: 0.14, ang: 0.0, tilt: 0.06, diam: 0.25, kind: "full" },
    { rad: 0.16, h: 0.09, ang: 0.2, tilt: 0.42, diam: 0.22, kind: "full" },
    { rad: 0.17, h: 0.08, ang: 1.25, tilt: 0.46, diam: 0.2, kind: "half" },
    { rad: 0.16, h: 0.09, ang: 2.3, tilt: 0.44, diam: 0.22, kind: "full" },
    { rad: 0.17, h: 0.08, ang: 3.35, tilt: 0.46, diam: 0.2, kind: "half" },
    { rad: 0.16, h: 0.09, ang: 4.4, tilt: 0.44, diam: 0.22, kind: "full" },
    { rad: 0.17, h: 0.08, ang: 5.45, tilt: 0.46, diam: 0.2, kind: "half" },
    { rad: 0.24, h: 0.12, ang: 0.72, tilt: 0.56, diam: 0.105, kind: "bud" },
    { rad: 0.25, h: 0.11, ang: 2.82, tilt: 0.58, diam: 0.105, kind: "bud" },
    { rad: 0.24, h: 0.12, ang: 4.92, tilt: 0.56, diam: 0.105, kind: "bud" },
  ];

  const rootOrigin = center.clone().addScaledVector(N, -0.1 * scale);

  layout.forEach((item, idx) => {
    const a = item.ang + (rand() - 0.5) * 0.18 + colorCycleOffset * 0.5;
    const radial = T.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)).normalize();
    const tip = center
      .clone()
      .addScaledVector(radial, item.rad * scale * (0.92 + rand() * 0.16))
      .addScaledVector(N, item.h * scale * (0.9 + rand() * 0.2));

    const mid = rootOrigin.clone().lerp(tip, 0.52).addScaledVector(radial, 0.02 * scale);
    appendTaperedStem(stemPart, [rootOrigin, mid, tip], 0.009 * scale, 0.005 * scale, 3, 4, stemBaseRGB, stemTipRGB);

    const aim = N.clone().multiplyScalar(Math.cos(item.tilt)).addScaledVector(radial, Math.sin(item.tilt)).normalize();
    const pal = ROYAL_ROSE_PALETTE[shadeSeq[(idx + colorCycleOffset) % shadeSeq.length]];

    if (item.kind === "bud") {
      appendSculpted3DRoseBud(rosePart, leafPart, tip, aim, item.diam * scale, rand, pal);
    } else {
      appendSculpted3DRose(rosePart, leafPart, tip, aim, item.diam * scale, item.kind, rand, pal);
    }
  });

  for (let lf = 0; lf < 6; lf++) {
    const la = (lf * Math.PI * 2) / 6 + 0.35 + (rand() - 0.5) * 0.2;
    const radial = T.clone().multiplyScalar(Math.cos(la)).addScaledVector(B, Math.sin(la)).normalize();
    const leafAnchor = center.clone().addScaledVector(radial, 0.12 * scale).addScaledVector(N, 0.02 * scale);
    const leafDir = radial.clone().multiplyScalar(0.88).addScaledVector(N, 0.46).normalize();
    appendSculpted3DRoseLeafSprig(stemPart, leafPart, leafAnchor, leafDir, 0.88 * scale, lf % 2 === 0, rand);
  }
}

/**
 * Builds ONLY the clean Top Arch Garland bridging between Dragon snout and Phoenix head
 * (100% of body, neck, tail, and base bouquets removed as requested by user!).
 */
function buildTopArchGarlandOnly(stemPart, rosePart, leafPart) {
  const rand = mulberry32(20261224);

  const archSteps = 11;
  for (let i = 0; i < archSteps; i++) {
    const t = i / (archSteps - 1);
    const x = THREE.MathUtils.lerp(-1.14, 1.14, t);
    const archSin = Math.sin(t * Math.PI);
    const y = 5.20 + archSin * 0.48;
    const z = 0.02 + archSin * 0.20;

    const distMedallion = Math.hypot(x, y - 5.42);
    const zFront = distMedallion < 0.48 ? z - 0.12 : z + 0.08;
    const bouquetScale = (0.88 + archSin * 0.28) * (distMedallion < 0.32 ? 0.85 : 1.0);

    appendSolid3DRoseBouquet(
      stemPart,
      rosePart,
      leafPart,
      new THREE.Vector3(x, y, zFront),
      new THREE.Vector3((x / 3.5) * 0.25, 0.22, 0.94),
      bouquetScale,
      rand,
      i,
    );

    if (i % 2 === 1) {
      appendSolid3DRoseBouquet(
        stemPart,
        rosePart,
        leafPart,
        new THREE.Vector3(x, y + 0.15, z - 0.04),
        new THREE.Vector3(0, 0.88, 0.46),
        bouquetScale * 0.8,
        rand,
        i + 3,
      );
    }
    if (i % 2 === 0) {
      appendSolid3DRoseBouquet(
        stemPart,
        rosePart,
        leafPart,
        new THREE.Vector3(x, y, z - 0.15),
        new THREE.Vector3(0, 0.2, -0.96),
        bouquetScale * 0.78,
        rand,
        i + 5,
      );
    }
  }
}

// ============================================================================
// KHRONOS glTF 2.0 BINARY (.glb) PACKER
// ============================================================================
function padBuffer4(buf, padByte = 0x00) {
  const rem = buf.length % 4;
  if (rem === 0) return buf;
  return Buffer.concat([buf, Buffer.alloc(4 - rem, padByte)]);
}

function writeGLB(filePath, imageSpecs, meshSpecs) {
  const binChunks = [];
  const bufferViews = [];
  const accessors = [];
  const images = [];
  const textures = [];
  const materials = [];
  const meshes = [];
  const nodes = [];

  const samplers = [
    { magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 },
  ];

  let byteOffset = 0;

  const pushRawBytesView = (rawBuf, target) => {
    const padded = padBuffer4(rawBuf, 0x00);
    const viewIdx = bufferViews.length;
    const viewDef = { buffer: 0, byteOffset, byteLength: rawBuf.length };
    if (target !== undefined) viewDef.target = target;
    bufferViews.push(viewDef);
    binChunks.push(padded);
    byteOffset += padded.length;
    return viewIdx;
  };

  const pushTypedArrayView = (typedArr, target) => {
    const rawBuf = Buffer.from(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength);
    return pushRawBytesView(rawBuf, target);
  };

  imageSpecs.forEach((imgSpec) => {
    const rawBytes = imgSpec.buffer ?? fs.readFileSync(imgSpec.path);
    const viewIdx = pushRawBytesView(rawBytes, undefined);
    const imgIdx = images.length;
    images.push({ name: imgSpec.name, bufferView: viewIdx, mimeType: imgSpec.mimeType });
    textures.push({ sampler: 0, source: imgIdx });
  });

  meshSpecs.forEach(({ name, part, material }) => {
    const vertexCount = part.positions.length / 3;
    const indexCount = part.indices.length;

    const posArr = new Float32Array(part.positions);
    const normArr = new Float32Array(part.normals);
    const uvArr = new Float32Array(part.uvs);
    const colArr = new Uint8Array(part.colors.length);
    for (let i = 0; i < part.colors.length; i++) {
      colArr[i] = Math.min(255, Math.max(0, Math.round(part.colors[i] * 255)));
    }

    const minPos = [Infinity, Infinity, Infinity];
    const maxPos = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < posArr.length; i += 3) {
      const x = posArr[i], y = posArr[i + 1], z = posArr[i + 2];
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        throw new Error(`Non-finite vertex in mesh ${name} at index ${i / 3}`);
      }
      if (x < minPos[0]) minPos[0] = x;
      if (y < minPos[1]) minPos[1] = y;
      if (z < minPos[2]) minPos[2] = z;
      if (x > maxPos[0]) maxPos[0] = x;
      if (y > maxPos[1]) maxPos[1] = y;
      if (z > maxPos[2]) maxPos[2] = z;
    }

    const useUint32 = vertexCount > 65535;
    const idxArr = useUint32 ? new Uint32Array(part.indices) : new Uint16Array(part.indices);

    const posView = pushTypedArrayView(posArr, 34962);
    const normView = pushTypedArrayView(normArr, 34962);
    const uvView = pushTypedArrayView(uvArr, 34962);
    const colView = pushTypedArrayView(colArr, 34962);
    const idxView = pushTypedArrayView(idxArr, 34963);

    const posAcc = accessors.length;
    accessors.push({ bufferView: posView, componentType: 5126, count: vertexCount, type: "VEC3", min: minPos, max: maxPos });
    const normAcc = accessors.length;
    accessors.push({ bufferView: normView, componentType: 5126, count: vertexCount, type: "VEC3" });
    const uvAcc = accessors.length;
    accessors.push({ bufferView: uvView, componentType: 5126, count: vertexCount, type: "VEC2" });
    const colAcc = accessors.length;
    accessors.push({ bufferView: colView, componentType: 5121, normalized: true, count: vertexCount, type: "VEC3" });
    const idxAcc = accessors.length;
    accessors.push({ bufferView: idxView, componentType: useUint32 ? 5125 : 5123, count: indexCount, type: "SCALAR" });

    const pbr = {
      baseColorFactor: [1, 1, 1, 1],
      metallicFactor: material.metallicFactor ?? 1.0,
      roughnessFactor: material.roughnessFactor ?? 1.0,
    };
    if (material.baseColorTex !== undefined) pbr.baseColorTexture = { index: material.baseColorTex };
    if (material.mrTex !== undefined) pbr.metallicRoughnessTexture = { index: material.mrTex };

    const matDef = {
      name: material.name,
      doubleSided: Boolean(material.doubleSided),
      pbrMetallicRoughness: pbr,
    };
    if (material.alphaMode) {
      matDef.alphaMode = material.alphaMode;
      if (material.alphaCutoff !== undefined) matDef.alphaCutoff = material.alphaCutoff;
    }
    if (material.normalTex !== undefined) {
      matDef.normalTexture = { index: material.normalTex, scale: material.normalScale ?? 1.0 };
    }
    if (material.mrTex !== undefined && material.aoStrength !== undefined) {
      matDef.occlusionTexture = { index: material.mrTex, strength: material.aoStrength };
    }

    const matIdx = materials.length;
    materials.push(matDef);

    const meshIdx = meshes.length;
    meshes.push({
      name,
      primitives: [
        {
          attributes: { POSITION: posAcc, NORMAL: normAcc, TEXCOORD_0: uvAcc, COLOR_0: colAcc },
          indices: idxAcc,
          material: matIdx,
          mode: 4,
        },
      ],
    });
    nodes.push({ name, mesh: meshIdx });
  });

  const binBuffer = padBuffer4(Buffer.concat(binChunks), 0x00);
  const gltfJson = {
    asset: { version: "2.0", generator: "Wedding3D-DragonPhoenixGate-UnifiedRoyal-v8" },
    scene: 0,
    scenes: [{ name: "DragonPhoenixGateScene", nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    materials,
    textures,
    images,
    samplers,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuffer.length }],
  };

  const jsonBuffer = padBuffer4(Buffer.from(JSON.stringify(gltfJson), "utf8"), 0x20);
  const totalByteLength = 12 + 8 + jsonBuffer.length + 8 + binBuffer.length;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalByteLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuffer.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binBuffer.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);

  const glb = Buffer.concat([header, jsonHeader, jsonBuffer, binHeader, binBuffer]);
  fs.writeFileSync(filePath, glb);

  const totalTris = meshSpecs.reduce((sum, m) => sum + m.part.indices.length / 3, 0);
  console.log(
    `[DragonPhoenixGate v8 GLB] Wrote ${path.basename(filePath)} (${(glb.length / 1024).toFixed(1)} KB, ${Math.round(totalTris).toLocaleString()} tris, ${meshSpecs.length} meshes, ${imageSpecs.length} embedded PBR maps)`,
  );
  meshSpecs.forEach((m) => {
    console.log(`  - ${m.name}: ${(m.part.positions.length / 3).toLocaleString()} verts, ${Math.round(m.part.indices.length / 3).toLocaleString()} tris`);
  });
}

// ============================================================================
// MAIN ENTRYPOINT
// ============================================================================
async function main() {
  console.log("[DragonPhoenixGate v9] Measuring Phoenix pearl-ivory profile & processing Royal Dragon & Phoenix...");
  const phoenixPath = path.join(SCULPT_DIR, "phoenix-sculpt-raw.jpg");
  const dragonPath = path.join(SCULPT_DIR, "dragon-sculpt-raw.jpg");
  const phoenixProfile = await measureSculptureColorStats(phoenixPath, 960, 1280, 1.03);

  const [dragonSheet, phoenixSheet] = await Promise.all([
    processSculptureSheetTrueEdge(dragonPath, 960, 1280, {
      bulgeRadiusPx: 46,
      normalStrength: 2.05,
      brightnessBoost: 1.03,
      matchColorProfile: phoenixProfile,
      matchColorBlend: 0.92,
    }),
    processSculptureSheetTrueEdge(phoenixPath, 960, 1280, {
      bulgeRadiusPx: 42,
      normalStrength: 2.0,
      brightnessBoost: 1.03,
    }),
  ]);

  console.log("[DragonPhoenixGate v8] Building S-Wave 3D Dragon & Phoenix sculptures & Top Arch Garland...");

  const dragonPart = buildGroundedVolumetricSculptMesh(dragonSheet, {
    gridX: 128,
    gridY: 172,
    targetXMin: -4.85,
    targetXMax: -1.35,
    floorY: 0.01,
    topY: 6.22,
    centerZ: 0.06,
    maxHalfDepth: 0.25,
    curveZFn: (u, v) => {
      const sWave = Math.sin(v * Math.PI * 2.1) * 0.14;
      const chestThrust = Math.exp(-Math.pow((v - 0.36) / 0.18, 2)) * 0.10;
      const headThrust = Math.max(0, u - 0.48) * Math.max(0, 0.48 - v) * 0.42;
      return sWave + chestThrust + headThrust;
    },
  });

  const phoenixPart = buildGroundedVolumetricSculptMesh(phoenixSheet, {
    gridX: 128,
    gridY: 172,
    targetXMin: 1.64,
    targetXMax: 5.04,
    floorY: 0.01,
    topY: 6.28,
    centerZ: 0.06,
    maxHalfDepth: 0.23,
    curveZFn: (u, v) => {
      const tailWave = Math.sin(v * Math.PI * 2.1 + 0.5) * 0.14;
      const headLean = Math.max(0, 0.54 - u) * Math.max(0, 0.48 - v) * 0.36;
      const wingSweep = -Math.max(0, u - 0.52) * Math.max(0, 0.54 - v) * 0.28;
      return tailWave + headLean + wingSweep;
    },
  });

  const royalStems = createPart();
  const royalRoses = createPart();
  const royalLeaves = createPart();
  buildTopArchGarlandOnly(royalStems, royalRoses, royalLeaves);

  const imageSpecs = [
    { name: "dragon-color-alpha", buffer: dragonSheet.colorPngBuf, mimeType: "image/png" },
    { name: "dragon-normal", buffer: dragonSheet.normalJpgBuf, mimeType: "image/jpeg" },
    { name: "dragon-mr-gold", buffer: dragonSheet.mrJpgBuf, mimeType: "image/jpeg" },
    { name: "phoenix-color-alpha", buffer: phoenixSheet.colorPngBuf, mimeType: "image/png" },
    { name: "phoenix-normal", buffer: phoenixSheet.normalJpgBuf, mimeType: "image/jpeg" },
    { name: "phoenix-mr-gold", buffer: phoenixSheet.mrJpgBuf, mimeType: "image/jpeg" },
    { name: "rose-petal-color", path: path.join(PROCESSED_DIR, "rose-petal-color.jpg"), mimeType: "image/jpeg" },
    { name: "rose-petal-normal", path: path.join(PROCESSED_DIR, "rose-petal-normal.jpg"), mimeType: "image/jpeg" },
    { name: "rose-petal-mr", path: path.join(PROCESSED_DIR, "rose-petal-mr.jpg"), mimeType: "image/jpeg" },
    { name: "rose-leaf-color", path: path.join(PROCESSED_DIR, "rose-leaf-color.jpg"), mimeType: "image/jpeg" },
    { name: "rose-leaf-normal", path: path.join(PROCESSED_DIR, "rose-leaf-normal.jpg"), mimeType: "image/jpeg" },
    { name: "rose-leaf-mr", path: path.join(PROCESSED_DIR, "rose-leaf-mr.jpg"), mimeType: "image/jpeg" },
  ];

  const meshSpecs = [
    {
      name: "DragonSculpt",
      part: dragonPart,
      material: {
        name: "MatDragonTrueEdgeSculpt",
        baseColorTex: 0,
        normalTex: 1,
        mrTex: 2,
        normalScale: 0.98,
        aoStrength: 0.34,
        metallicFactor: 1.0,
        roughnessFactor: 1.0,
        alphaMode: "MASK",
        alphaCutoff: 0.46,
        doubleSided: true,
      },
    },
    {
      name: "PhoenixSculpt",
      part: phoenixPart,
      material: {
        name: "MatPhoenixTrueEdgeSculpt",
        baseColorTex: 3,
        normalTex: 4,
        mrTex: 5,
        normalScale: 0.96,
        aoStrength: 0.34,
        metallicFactor: 1.0,
        roughnessFactor: 1.0,
        alphaMode: "MASK",
        alphaCutoff: 0.46,
        doubleSided: true,
      },
    },
    {
      name: "RoyalStems",
      part: royalStems,
      material: {
        name: "MatRoyalBotanicalStem",
        doubleSided: false,
        metallicFactor: 0.0,
        roughnessFactor: 0.64,
      },
    },
    {
      name: "RoyalRoses",
      part: royalRoses,
      material: {
        name: "MatRoyalSculptedRoses",
        baseColorTex: 6,
        normalTex: 7,
        mrTex: 8,
        normalScale: 0.45,
        aoStrength: 0.24,
        metallicFactor: 0.0,
        roughnessFactor: 0.72,
        doubleSided: true,
      },
    },
    {
      name: "RoyalLeaves",
      part: royalLeaves,
      material: {
        name: "MatRoyalSculptedLeaves",
        baseColorTex: 9,
        normalTex: 10,
        mrTex: 11,
        normalScale: 0.68,
        aoStrength: 0.28,
        metallicFactor: 0.0,
        roughnessFactor: 0.58,
        doubleSided: true,
      },
    },
  ];

  const outPath = path.join(OUT_DIR, "dragon-phoenix-gate.glb");
  writeGLB(outPath, imageSpecs, meshSpecs);
}

main().catch((err) => {
  console.error("[DragonPhoenixGate v5] Build failed:", err);
  process.exit(1);
});
