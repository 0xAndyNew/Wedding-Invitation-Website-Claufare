"use client";

import * as THREE from "three";
import { heightCanvasToNormalTexture } from "@/world/materials/pbrMaterialHelpers";

export interface WeddingProceduralTextures {
  hydrangeaBlueMap: THREE.CanvasTexture;
  whiteRoseBabyMap: THREE.CanvasTexture;
  floralBumpMap: THREE.CanvasTexture;
  floralNormalMap: THREE.CanvasTexture;
  floralRoughnessMap: THREE.CanvasTexture;
  carraraMarbleMap: THREE.CanvasTexture;
  carraraNormalMap: THREE.CanvasTexture;
  carraraRoughnessMap: THREE.CanvasTexture;
  carraraAoMap: THREE.CanvasTexture;
  carraraTileRunnerMap: THREE.CanvasTexture;
  carraraRunnerNormalMap: THREE.CanvasTexture;
  carraraRunnerRoughnessMap: THREE.CanvasTexture;
  pleatedSilkMap: THREE.CanvasTexture;
  pleatedSilkBumpMap: THREE.CanvasTexture;
  pleatedSilkNormalMap: THREE.CanvasTexture;
  mistCloudMap: THREE.CanvasTexture;
  petalSpriteMap: THREE.CanvasTexture;
  sparkleGlowMap: THREE.CanvasTexture;
  cumulusCloudMap: THREE.CanvasTexture;
  sunRayBeamMap: THREE.CanvasTexture;
  limestoneAshlarMap: THREE.CanvasTexture;
  limestoneBumpMap: THREE.CanvasTexture;
  limestoneNormalMap: THREE.CanvasTexture;
  limestoneRoughnessMap: THREE.CanvasTexture;
  limestoneAoMap: THREE.CanvasTexture;
  royalSlateRoofMap: THREE.CanvasTexture;
  royalSlateBumpMap: THREE.CanvasTexture;
  royalSlateNormalMap: THREE.CanvasTexture;
  royalSlateRoughnessMap: THREE.CanvasTexture;
  treeBarkMap: THREE.CanvasTexture;
  treeBarkNormalMap: THREE.CanvasTexture;
  treeBarkRoughnessMap: THREE.CanvasTexture;
  treeBarkAoMap: THREE.CanvasTexture;
  metalRoughnessMap: THREE.CanvasTexture;
  metalNormalMap: THREE.CanvasTexture;
  cofferCeilingPanelMap: THREE.CanvasTexture;
  cofferCeilingNormalMap: THREE.CanvasTexture;
  neoclassicalWallPanelMap: THREE.CanvasTexture;
  neoclassicalWallNormalMap: THREE.CanvasTexture;
  galleryAlphaLeftMap: THREE.CanvasTexture;
  galleryAlphaRightMap: THREE.CanvasTexture;
  extSideAlphaPlusX: THREE.CanvasTexture;
  extSideAlphaMinusX: THREE.CanvasTexture;
}

let cachedTextures: WeddingProceduralTextures | null = null;

/** Deterministic pseudo-random generator so SSR/CSR & instances stay consistent */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fast periodic 2D value noise for seamless domain-warped marble & bark synthesis */
function createPeriodicNoise2D(seed: number) {
  const rand = mulberry32(seed);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    vals[i] = rand();
    perm[i] = i;
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

  const lattice = (ix: number, iy: number, px: number, py: number): number => {
    const wx = ((ix % px) + px) % px;
    const wy = ((iy % py) + py) % py;
    return vals[perm[(perm[wx & 255] + (wy & 255)) & 255]];
  };

  const noise = (x: number, y: number, px: number, py: number): number => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const a = lattice(x0, y0, px, py);
    const b = lattice(x0 + 1, y0, px, py);
    const c = lattice(x0, y0 + 1, px, py);
    const d = lattice(x0 + 1, y0 + 1, px, py);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };

  const fbm = (u: number, v: number, baseFreqX: number, baseFreqY: number, octaves = 4): number => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let fx = baseFreqX;
    let fy = baseFreqY;
    for (let o = 0; o < octaves; o++) {
      sum += amp * noise(u * fx, v * fy, fx, fy);
      norm += amp;
      amp *= 0.5;
      fx *= 2;
      fy *= 2;
    }
    return sum / (norm || 1);
  };

  return { noise, fbm };
}

function createArchedWallAlphaTexture(
  wallLength: number,
  wallHeight: number,
  wallCenterZ: number,
  bayZList: number[],
  winWidth: number,
  sillY: number,
  springY: number,
  archRadiusY: number,
  mirrorU: boolean,
): THREE.CanvasTexture {
  const cw = 1024;
  const ch = 256;
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d")!;

  // White (#ffffff) = solid opaque wall; Black (#000000) = transparent window opening
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cw, ch);
  ctx.fillStyle = "#000000";

  const halfLen = wallLength / 2;
  const halfWinW = winWidth / 2;

  for (const bz of bayZList) {
    // u_unmirrored maps +Z end (wallCenterZ + halfLen) -> 0 and -Z end -> 1
    const uUnmirrored = (wallCenterZ + halfLen - bz) / wallLength;
    const uCenter = mirrorU ? 1.0 - uUnmirrored : uUnmirrored;

    const cx = uCenter * cw;
    const halfPxW = (halfWinW / wallLength) * cw;

    // Canvas Y = 0 is worldY = wallHeight (v = 1); Canvas Y = ch is worldY = 0 (v = 0)
    const cySill = (1.0 - sillY / wallHeight) * ch;
    const cySpring = (1.0 - springY / wallHeight) * ch;
    const ryPx = (archRadiusY / wallHeight) * ch;

    ctx.beginPath();
    ctx.rect(cx - halfPxW, cySpring, halfPxW * 2, cySill - cySpring);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(cx, cySpring, halfPxW, ryPx, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function drawFourPetalFloret(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rot: number,
  petalColor: string,
  centerColor: string,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  ctx.fillStyle = "rgba(30, 58, 95, 0.14)";
  ctx.beginPath();
  ctx.arc(1.5, 2.0, radius * 0.95, 0, Math.PI * 2);
  ctx.fill();

  for (let p = 0; p < 4; p++) {
    const ang = (p * Math.PI) / 2;
    const px = Math.cos(ang) * radius * 0.46;
    const py = Math.sin(ang) * radius * 0.46;
    const grad = ctx.createRadialGradient(px, py, radius * 0.05, px, py, radius * 0.58);
    grad.addColorStop(0, "#f8fbff");
    grad.addColorStop(0.55, petalColor);
    grad.addColorStop(1, petalColor);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(px, py, radius * 0.52, radius * 0.42, ang, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = centerColor;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.4, radius * 0.15), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRoseBloom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  tint: string,
) {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.fillStyle = "rgba(100, 140, 180, 0.15)";
  ctx.beginPath();
  ctx.arc(1.8, 2.2, radius * 1.02, 0, Math.PI * 2);
  ctx.fill();

  for (let ring = 4; ring >= 0; ring--) {
    const r = radius * (0.28 + ring * 0.18);
    const count = 5 + ring;
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count + ring * 0.55;
      const ox = Math.cos(a) * r * 0.34;
      const oy = Math.sin(a) * r * 0.34;
      const g = ctx.createRadialGradient(ox, oy, 1, ox, oy, r * 0.75);
      g.addColorStop(0, "#fbfdff");
      g.addColorStop(0.7, ring % 2 === 0 ? "#f3f8fd" : tint);
      g.addColorStop(1, "rgba(186, 230, 253, 0.55)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(ox, oy, r * 0.65, r * 0.5, a + 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function getWeddingProceduralTextures(): WeddingProceduralTextures {
  if (cachedTextures) return cachedTextures;

  // =========================================================================
  // 1. PASTEL BABY-BLUE HYDRANGEA & BABY'S BREATH BOUQUET TEXTURE (512x512)
  // =========================================================================
  const blueCanvas = document.createElement("canvas");
  blueCanvas.width = 512;
  blueCanvas.height = 512;
  const bCtx = blueCanvas.getContext("2d")!;
  bCtx.fillStyle = "#b8dffb";
  bCtx.fillRect(0, 0, 512, 512);

  const rand1 = mulberry32(20261220);
  const bluePalette = ["#b4e0fb", "#8fc1f8", "#daeffe", "#c9e7fe", "#f5f9fe", "#7acbf8"];
  for (let i = 0; i < 45; i++) {
    bCtx.fillStyle = "rgba(128, 168, 188, 0.32)";
    bCtx.beginPath();
    bCtx.ellipse(rand1() * 512, rand1() * 512, 22, 11, rand1() * Math.PI, 0, Math.PI * 2);
    bCtx.fill();
  }
  for (let i = 0; i < 340; i++) {
    const x = rand1() * 512;
    const y = rand1() * 512;
    const r = 13 + rand1() * 14;
    const rot = rand1() * Math.PI;
    const col = bluePalette[Math.floor(rand1() * bluePalette.length)];
    drawFourPetalFloret(bCtx, x, y, r, rot, col, "#e0f2fe");
    if (x < 32) drawFourPetalFloret(bCtx, x + 512, y, r, rot, col, "#e0f2fe");
    if (y < 32) drawFourPetalFloret(bCtx, x, y + 512, r, rot, col, "#e0f2fe");
  }
  for (let i = 0; i < 220; i++) {
    bCtx.fillStyle = "#f8fbff";
    bCtx.beginPath();
    bCtx.arc(rand1() * 512, rand1() * 512, 2.2 + rand1() * 2.6, 0, Math.PI * 2);
    bCtx.fill();
  }

  const hydrangeaBlueMap = new THREE.CanvasTexture(blueCanvas);
  hydrangeaBlueMap.colorSpace = THREE.SRGBColorSpace;
  hydrangeaBlueMap.wrapS = THREE.RepeatWrapping;
  hydrangeaBlueMap.wrapT = THREE.RepeatWrapping;
  hydrangeaBlueMap.anisotropy = 8;

  // =========================================================================
  // 2. PEARL-WHITE ENGLISH ROSE, PEONY & BABY'S BREATH TEXTURE (512x512)
  // =========================================================================
  const whiteCanvas = document.createElement("canvas");
  whiteCanvas.width = 512;
  whiteCanvas.height = 512;
  const wCtx = whiteCanvas.getContext("2d")!;
  wCtx.fillStyle = "#e8f3fc";
  wCtx.fillRect(0, 0, 512, 512);

  const rand2 = mulberry32(888899);
  for (let i = 0; i < 68; i++) {
    const x = rand2() * 512;
    const y = rand2() * 512;
    const r = 24 + rand2() * 18;
    const tint = i % 4 === 0 ? "#dbeefe" : "#eff7fe";
    drawRoseBloom(wCtx, x, y, r, tint);
    if (x < 44) drawRoseBloom(wCtx, x + 512, y, r, tint);
    if (y < 44) drawRoseBloom(wCtx, x, y + 512, r, tint);
  }
  for (let i = 0; i < 420; i++) {
    wCtx.fillStyle = i % 5 === 0 ? "#dbeefe" : "#f8fbff";
    wCtx.beginPath();
    wCtx.arc(rand2() * 512, rand2() * 512, 2.5 + rand2() * 3.8, 0, Math.PI * 2);
    wCtx.fill();
  }

  const whiteRoseBabyMap = new THREE.CanvasTexture(whiteCanvas);
  whiteRoseBabyMap.colorSpace = THREE.SRGBColorSpace;
  whiteRoseBabyMap.wrapS = THREE.RepeatWrapping;
  whiteRoseBabyMap.wrapT = THREE.RepeatWrapping;
  whiteRoseBabyMap.anisotropy = 8;

  // =========================================================================
  // 3. ORGANIC FLORAL PETAL BUMP, NORMAL & ROUGHNESS MAPS (256x256 Linear)
  // =========================================================================
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bmpCtx = bumpCanvas.getContext("2d")!;
  bmpCtx.fillStyle = "#5c5c5c";
  bmpCtx.fillRect(0, 0, 256, 256);

  const floralRoughCanvas = document.createElement("canvas");
  floralRoughCanvas.width = 256;
  floralRoughCanvas.height = 256;
  const frCtx = floralRoughCanvas.getContext("2d")!;
  frCtx.fillStyle = "rgb(172,172,172)"; // ~0.67 base organic matte petal roughness
  frCtx.fillRect(0, 0, 256, 256);

  const rand3 = mulberry32(13579);
  for (let i = 0; i < 560; i++) {
    const x = rand3() * 256;
    const y = rand3() * 256;
    const r = 5 + rand3() * 12;
    const g = bmpCtx.createRadialGradient(x, y, 0.5, x, y, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.55, "#c6c6c6");
    g.addColorStop(0.85, "#787878");
    g.addColorStop(1, "rgba(56,56,56,0)");
    bmpCtx.fillStyle = g;
    bmpCtx.beginPath();
    bmpCtx.arc(x, y, r, 0, Math.PI * 2);
    bmpCtx.fill();
    if (x < 16) {
      bmpCtx.beginPath();
      bmpCtx.arc(x + 256, y, r, 0, Math.PI * 2);
      bmpCtx.fill();
    }
    if (y < 16) {
      bmpCtx.beginPath();
      bmpCtx.arc(x, y + 256, r, 0, Math.PI * 2);
      bmpCtx.fill();
    }

    // Velvety petal ridges slightly smoother (~0.48), crevices rougher (~0.82)
    const rg = frCtx.createRadialGradient(x, y, 0.5, x, y, r);
    rg.addColorStop(0, "rgb(122,122,122)");
    rg.addColorStop(0.75, "rgb(162,162,162)");
    rg.addColorStop(1, "rgba(205,205,205,0)");
    frCtx.fillStyle = rg;
    frCtx.beginPath();
    frCtx.arc(x, y, r, 0, Math.PI * 2);
    frCtx.fill();
  }

  const floralBumpMap = new THREE.CanvasTexture(bumpCanvas);
  floralBumpMap.colorSpace = THREE.NoColorSpace;
  floralBumpMap.wrapS = THREE.RepeatWrapping;
  floralBumpMap.wrapT = THREE.RepeatWrapping;

  const floralNormalMap = heightCanvasToNormalTexture(bumpCanvas, 1.85, 1, 1);

  const floralRoughnessMap = new THREE.CanvasTexture(floralRoughCanvas);
  floralRoughnessMap.colorSpace = THREE.NoColorSpace;
  floralRoughnessMap.wrapS = THREE.RepeatWrapping;
  floralRoughnessMap.wrapT = THREE.RepeatWrapping;
  floralRoughnessMap.anisotropy = 4;

  // =========================================================================
  // 4. ITALIAN CALACATTA MARBLE FLOOR PBR SUITE (512x512 Seamless Domain-Warped)
  //    Base Color (sRGB) + Normal + Roughness + AO (NoColorSpace)
  // =========================================================================
  const mSize = 512;
  const marbleCanvas = document.createElement("canvas");
  marbleCanvas.width = mSize;
  marbleCanvas.height = mSize;
  const mCtx = marbleCanvas.getContext("2d")!;

  const marbleHeightCanvas = document.createElement("canvas");
  marbleHeightCanvas.width = mSize;
  marbleHeightCanvas.height = mSize;
  const mhCtx = marbleHeightCanvas.getContext("2d")!;

  const marbleRoughCanvas = document.createElement("canvas");
  marbleRoughCanvas.width = mSize;
  marbleRoughCanvas.height = mSize;
  const mrCtx = marbleRoughCanvas.getContext("2d")!;

  const marbleAoCanvas = document.createElement("canvas");
  marbleAoCanvas.width = mSize;
  marbleAoCanvas.height = mSize;
  const maoCtx = marbleAoCanvas.getContext("2d")!;

  const mImg = mCtx.createImageData(mSize, mSize);
  const mhImg = mhCtx.createImageData(mSize, mSize);
  const mrImg = mrCtx.createImageData(mSize, mSize);
  const maoImg = maoCtx.createImageData(mSize, mSize);

  const mNoise = createPeriodicNoise2D(445566);
  const mNoise2 = createPeriodicNoise2D(991133);

  // 3x3 Staggered Large-Format Architectural Slabs per tile -> natural slab variation & zero grid repetition
  const slabsX = 3;
  const slabsY = 3;

  for (let py = 0; py < mSize; py++) {
    const v = py / mSize;
    const slabRow = Math.floor(v * slabsY);
    const localV = (v * slabsY) % 1;
    const rowStagger = (slabRow % 2) * 0.5;

    for (let px = 0; px < mSize; px++) {
      const u = px / mSize;
      const uStag = (u * slabsX + rowStagger) % slabsX;
      const slabCol = Math.floor(uStag);
      const localU = uStag % 1;

      // Per-slab deterministic UV offset so adjacent slabs come from distinct cuts of the quarry block
      const slabHash = ((slabRow * 7 + slabCol * 13) % 11) / 11;
      const su = (u + slabHash * 0.37) % 1;
      const sv = (v + slabHash * 0.61) % 1;

      // Domain-warped organic Calacatta marble veins (flowing diagonal ribbons + fine capillaries)
      const warpX = mNoise.fbm(su, sv, 2, 2, 3) - 0.5;
      const warpY = mNoise2.fbm(su, sv, 2, 2, 3) - 0.5;

      const wu = su + warpX * 0.36;
      const wv = sv + warpY * 0.36;

      // Broad smoky blue-grey & warm champagne-ivory mineral clouding
      const cloud = mNoise.fbm(wu, wv, 3, 3, 3);
      // Primary flowing Calacatta ribbon vein (ridge function)
      const waveMain = Math.sin((wu * 2.0 + wv * 1.0) * Math.PI * 2 + warpX * 4.2);
      const ridge1 = Math.pow(Math.max(0, 1.0 - Math.abs(waveMain) * 2.6), 3.2);

      // Secondary branching capillary vein
      const nCap = mNoise2.fbm(wu, wv, 6, 6, 3);
      const ridge2 = Math.pow(Math.max(0, 1.0 - Math.abs(nCap - 0.5) * 9.5), 2.4) * 0.68;

      // Subtle warm golden-taupe Calacatta accent thread alongside primary veins
      const goldThread = Math.pow(Math.max(0, 1.0 - Math.abs(waveMain - 0.14) * 5.5), 3.0) * 0.45;

      const veinMask = Math.min(1, ridge1 * 0.92 + ridge2 * 0.68);

      // Base warm cream-ivory Calacatta marble (never clips to flat 255 white, warm luxury undertone)
      const slabToneShift = ((slabRow * 3 + slabCol * 5) % 5 - 2) * 1.6;
      let r = 243 + slabToneShift - cloud * 12;
      let g = 238 + slabToneShift - cloud * 11;
      let b = 229 + slabToneShift - cloud * 10;

      // Blend warm dove-taupe Italian Calacatta mineral vein (#9c9386)
      r = r * (1 - veinMask * 0.44) + 156 * (veinMask * 0.44);
      g = g * (1 - veinMask * 0.44) + 147 * (veinMask * 0.44);
      b = b * (1 - veinMask * 0.44) + 134 * (veinMask * 0.44);

      // Blend delicate warm champagne-gold Calacatta vein accent (#ccb27f)
      r = r * (1 - goldThread) + 204 * goldThread;
      g = g * (1 - goldThread) + 178 * goldThread;
      b = b * (1 - goldThread) + 127 * goldThread;

      // Rectified hairline architectural slab joint (1.5px micro-bevel)
      const distEdgeU = Math.min(localU, 1 - localU) * (mSize / slabsX);
      const distEdgeV = Math.min(localV, 1 - localV) * (mSize / slabsY);
      const minEdgePx = Math.min(distEdgeU, distEdgeV);
      const jointFactor = minEdgePx < 1.5 ? 1.0 - minEdgePx / 1.5 : 0.0;

      if (jointFactor > 0) {
        r = r * (1 - jointFactor * 0.3) + 176 * (jointFactor * 0.3);
        g = g * (1 - jointFactor * 0.3) + 166 * (jointFactor * 0.3);
        b = b * (1 - jointFactor * 0.3) + 150 * (jointFactor * 0.3);
      }

      // Height for normal map: flat polished slab (228), subtle mineral vein dip (210), recessed grout (118)
      const heightVal = Math.round(228 - veinMask * 16 - goldThread * 8 - jointFactor * 108);

      // Roughness: mirror-honed marble ~0.09 (23), mineral vein ~0.22 (56), grout joint ~0.58 (148)
      const roughVal = Math.round(
        Math.min(255, 23 + cloud * 9 + veinMask * 34 + goldThread * 22 + jointFactor * 124),
      );

      // Ambient Occlusion: 255 on polished face, 192 inside micro-bevel joint
      const aoVal = Math.round(255 - jointFactor * 64 - veinMask * 8);

      const pIdx = (py * mSize + px) * 4;
      mImg.data[pIdx] = Math.max(0, Math.min(255, Math.round(r)));
      mImg.data[pIdx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      mImg.data[pIdx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      mImg.data[pIdx + 3] = 255;

      mhImg.data[pIdx] = heightVal;
      mhImg.data[pIdx + 1] = heightVal;
      mhImg.data[pIdx + 2] = heightVal;
      mhImg.data[pIdx + 3] = 255;

      mrImg.data[pIdx] = roughVal;
      mrImg.data[pIdx + 1] = roughVal;
      mrImg.data[pIdx + 2] = roughVal;
      mrImg.data[pIdx + 3] = 255;

      maoImg.data[pIdx] = aoVal;
      maoImg.data[pIdx + 1] = aoVal;
      maoImg.data[pIdx + 2] = aoVal;
      maoImg.data[pIdx + 3] = 255;
    }
  }

  mCtx.putImageData(mImg, 0, 0);
  mhCtx.putImageData(mhImg, 0, 0);
  mrCtx.putImageData(mrImg, 0, 0);
  maoCtx.putImageData(maoImg, 0, 0);

  // Repeat (7, 11) across 56m x 91.5m -> each 3x3 tile spans 8m x 8.3m (~2.7m luxury palace slabs!)
  const carraraMarbleMap = new THREE.CanvasTexture(marbleCanvas);
  carraraMarbleMap.colorSpace = THREE.SRGBColorSpace;
  carraraMarbleMap.wrapS = THREE.RepeatWrapping;
  carraraMarbleMap.wrapT = THREE.RepeatWrapping;
  carraraMarbleMap.repeat.set(7, 11);
  carraraMarbleMap.anisotropy = 8;

  const carraraNormalMap = heightCanvasToNormalTexture(marbleHeightCanvas, 1.35, 7, 11);

  const carraraRoughnessMap = new THREE.CanvasTexture(marbleRoughCanvas);
  carraraRoughnessMap.colorSpace = THREE.NoColorSpace;
  carraraRoughnessMap.wrapS = THREE.RepeatWrapping;
  carraraRoughnessMap.wrapT = THREE.RepeatWrapping;
  carraraRoughnessMap.repeat.set(7, 11);
  carraraRoughnessMap.anisotropy = 8;

  const carraraAoMap = new THREE.CanvasTexture(marbleAoCanvas);
  carraraAoMap.colorSpace = THREE.NoColorSpace;
  carraraAoMap.wrapS = THREE.RepeatWrapping;
  carraraAoMap.wrapT = THREE.RepeatWrapping;
  carraraAoMap.repeat.set(7, 11);
  carraraAoMap.anisotropy = 8;

  // Center 6.8m Ceremony Runner clones (wide book-matched 2.26m slabs)
  const carraraTileRunnerMap = carraraMarbleMap.clone();
  carraraTileRunnerMap.needsUpdate = true;
  carraraTileRunnerMap.repeat.set(1, 10);

  const carraraRunnerNormalMap = carraraNormalMap.clone();
  carraraRunnerNormalMap.needsUpdate = true;
  carraraRunnerNormalMap.repeat.set(1, 10);

  const carraraRunnerRoughnessMap = carraraRoughnessMap.clone();
  carraraRunnerRoughnessMap.needsUpdate = true;
  carraraRunnerRoughnessMap.repeat.set(1, 10);

  // =========================================================================
  // 5. PLEATED SATIN SILK DRAPERY TEXTURE + BUMP + NORMAL (256x256)
  // =========================================================================
  const silkCanvas = document.createElement("canvas");
  silkCanvas.width = 256;
  silkCanvas.height = 256;
  const sCtx = silkCanvas.getContext("2d")!;
  for (let x = 0; x < 256; x++) {
    const wave = Math.sin((x / 256) * Math.PI * 28) * 0.5 + 0.5;
    const r = Math.round(240 + wave * 13);
    const g = Math.round(235 + wave * 12);
    const b = Math.round(226 + wave * 11);
    sCtx.fillStyle = `rgb(${r},${g},${b})`;
    sCtx.fillRect(x, 0, 1, 256);
  }
  const pleatedSilkMap = new THREE.CanvasTexture(silkCanvas);
  pleatedSilkMap.colorSpace = THREE.SRGBColorSpace;
  pleatedSilkMap.wrapS = THREE.RepeatWrapping;
  pleatedSilkMap.wrapT = THREE.RepeatWrapping;
  pleatedSilkMap.repeat.set(3, 1);
  pleatedSilkMap.anisotropy = 4;

  const silkBumpCanvas = document.createElement("canvas");
  silkBumpCanvas.width = 256;
  silkBumpCanvas.height = 64;
  const sbCtx = silkBumpCanvas.getContext("2d")!;
  for (let x = 0; x < 256; x++) {
    const v = Math.round((Math.sin((x / 256) * Math.PI * 28) * 0.5 + 0.5) * 255);
    sbCtx.fillStyle = `rgb(${v},${v},${v})`;
    sbCtx.fillRect(x, 0, 1, 64);
  }
  const pleatedSilkBumpMap = new THREE.CanvasTexture(silkBumpCanvas);
  pleatedSilkBumpMap.colorSpace = THREE.NoColorSpace;
  pleatedSilkBumpMap.wrapS = THREE.RepeatWrapping;
  pleatedSilkBumpMap.wrapT = THREE.RepeatWrapping;
  pleatedSilkBumpMap.repeat.set(3, 1);

  const pleatedSilkNormalMap = heightCanvasToNormalTexture(silkBumpCanvas, 1.4, 3, 1);

  // =========================================================================
  // 6. DRY-ICE GROUND MIST CLOUD ALPHA TEXTURE (256x256)
  // =========================================================================
  const mistCanvas = document.createElement("canvas");
  mistCanvas.width = 256;
  mistCanvas.height = 256;
  const mistCtx = mistCanvas.getContext("2d")!;
  const randMist = mulberry32(771122);
  for (let i = 0; i < 18; i++) {
    const ox = 128 + (randMist() - 0.5) * 90;
    const oy = 128 + (randMist() - 0.5) * 90;
    const rad = 52 + randMist() * 54;
    const mg = mistCtx.createRadialGradient(ox, oy, 4, ox, oy, rad);
    mg.addColorStop(0, "rgba(242, 250, 255, 0.24)");
    mg.addColorStop(0.55, "rgba(218, 240, 255, 0.11)");
    mg.addColorStop(1, "rgba(224, 242, 254, 0)");
    mistCtx.fillStyle = mg;
    mistCtx.beginPath();
    mistCtx.arc(ox, oy, rad, 0, Math.PI * 2);
    mistCtx.fill();
  }
  const mistCloudMap = new THREE.CanvasTexture(mistCanvas);
  mistCloudMap.colorSpace = THREE.SRGBColorSpace;

  // =========================================================================
  // 7. DELICATE FLOWER PETAL SPRITE TEXTURE (128x128)
  // =========================================================================
  const petalCanvas = document.createElement("canvas");
  petalCanvas.width = 128;
  petalCanvas.height = 128;
  const pCtx = petalCanvas.getContext("2d")!;
  const pg = pCtx.createRadialGradient(64, 58, 6, 64, 64, 54);
  pg.addColorStop(0, "rgba(252, 254, 255, 0.98)");
  pg.addColorStop(0.65, "rgba(214, 239, 255, 0.92)");
  pg.addColorStop(1, "rgba(186, 230, 253, 0)");
  pCtx.fillStyle = pg;
  pCtx.beginPath();
  pCtx.moveTo(64, 14);
  pCtx.bezierCurveTo(106, 26, 110, 86, 64, 114);
  pCtx.bezierCurveTo(18, 86, 22, 26, 64, 14);
  pCtx.fill();
  const petalSpriteMap = new THREE.CanvasTexture(petalCanvas);
  petalSpriteMap.colorSpace = THREE.SRGBColorSpace;

  // =========================================================================
  // 8. 4-POINT CRYSTAL STARLIGHT GLOW HALO TEXTURE (128x128)
  // =========================================================================
  const starCanvas = document.createElement("canvas");
  starCanvas.width = 128;
  starCanvas.height = 128;
  const stCtx = starCanvas.getContext("2d")!;
  const sg = stCtx.createRadialGradient(64, 64, 1, 64, 64, 62);
  sg.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  sg.addColorStop(0.2, "rgba(232, 245, 255, 0.55)");
  sg.addColorStop(0.55, "rgba(148, 214, 252, 0.14)");
  sg.addColorStop(1, "rgba(125, 211, 252, 0)");
  stCtx.fillStyle = sg;
  stCtx.fillRect(0, 0, 128, 128);

  stCtx.fillStyle = "rgba(255, 255, 255, 0.5)";
  stCtx.beginPath();
  stCtx.ellipse(64, 64, 52, 1.8, 0, 0, Math.PI * 2);
  stCtx.fill();
  stCtx.beginPath();
  stCtx.ellipse(64, 64, 1.8, 52, 0, 0, Math.PI * 2);
  stCtx.fill();

  const sparkleGlowMap = new THREE.CanvasTexture(starCanvas);
  sparkleGlowMap.colorSpace = THREE.SRGBColorSpace;

  // =========================================================================
  // 9. VOLUMETRIC MULTI-LOBE CUMULUS CLOUD PUFF TEXTURE (512x512 sRGB)
  // =========================================================================
  const cloudCanvas = document.createElement("canvas");
  cloudCanvas.width = 512;
  cloudCanvas.height = 512;
  const cCtx = cloudCanvas.getContext("2d")!;
  const randC = mulberry32(902107);

  for (let i = 0; i < 14; i++) {
    const cx = 128 + randC() * 256;
    const cy = 276 + (randC() - 0.5) * 56;
    const cr = 68 + randC() * 44;
    const cg = cCtx.createRadialGradient(cx, cy, cr * 0.1, cx, cy, cr);
    cg.addColorStop(0, "rgba(212, 230, 250, 0.72)");
    cg.addColorStop(0.55, "rgba(202, 223, 247, 0.36)");
    cg.addColorStop(1, "rgba(202, 223, 247, 0)");
    cCtx.fillStyle = cg;
    cCtx.beginPath();
    cCtx.arc(cx, cy, cr, 0, Math.PI * 2);
    cCtx.fill();
  }
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const angle = (t - 0.5) * Math.PI * 1.25;
    const spread = 40 + randC() * 112;
    const cx = 256 + Math.sin(angle) * spread;
    const cy = 228 - Math.cos(angle) * (42 + randC() * 58) + (randC() - 0.5) * 32;
    const cr = 54 + randC() * 46;
    const cg = cCtx.createRadialGradient(cx, cy - cr * 0.15, cr * 0.08, cx, cy, cr);
    cg.addColorStop(0, "rgba(255, 255, 255, 0.94)");
    cg.addColorStop(0.52, "rgba(248, 252, 255, 0.56)");
    cg.addColorStop(0.82, "rgba(236, 246, 255, 0.16)");
    cg.addColorStop(1, "rgba(236, 246, 255, 0)");
    cCtx.fillStyle = cg;
    cCtx.beginPath();
    cCtx.arc(cx, cy, cr, 0, Math.PI * 2);
    cCtx.fill();
  }

  const cumulusCloudMap = new THREE.CanvasTexture(cloudCanvas);
  cumulusCloudMap.colorSpace = THREE.SRGBColorSpace;

  // =========================================================================
  // 10. GOLDEN ATMOSPHERIC SUNBEAM SHAFT TEXTURE (128x512 sRGB)
  // =========================================================================
  const beamCanvas = document.createElement("canvas");
  beamCanvas.width = 128;
  beamCanvas.height = 512;
  const bmCtx = beamCanvas.getContext("2d")!;
  const imgData = bmCtx.createImageData(128, 512);
  for (let y = 0; y < 512; y++) {
    const ny = y / 511;
    const vFade = Math.sin(ny * Math.PI) * Math.pow(1 - ny * 0.65, 0.7);
    for (let x = 0; x < 128; x++) {
      const nx = x / 127;
      const hFade = Math.pow(Math.sin(nx * Math.PI), 2.3);
      const streak = 0.78 + 0.22 * Math.sin(nx * Math.PI * 7.0) * Math.cos(nx * Math.PI * 3.0);
      const alpha = Math.max(0, Math.min(1, vFade * hFade * streak));
      const pIdx = (y * 128 + x) * 4;
      imgData.data[pIdx] = 255;
      imgData.data[pIdx + 1] = 247;
      imgData.data[pIdx + 2] = 216;
      imgData.data[pIdx + 3] = Math.round(alpha * 255);
    }
  }
  bmCtx.putImageData(imgData, 0, 0);
  const sunRayBeamMap = new THREE.CanvasTexture(beamCanvas);
  sunRayBeamMap.colorSpace = THREE.SRGBColorSpace;

  // =========================================================================
  // 11. FRENCH CHATEAU LIMESTONE ASHLAR PBR (Color + Normal + Roughness + AO)
  // =========================================================================
  const stoneCanvas = document.createElement("canvas");
  stoneCanvas.width = 512;
  stoneCanvas.height = 512;
  const stnCtx = stoneCanvas.getContext("2d")!;

  const stoneBumpCanvas = document.createElement("canvas");
  stoneBumpCanvas.width = 512;
  stoneBumpCanvas.height = 512;
  const stnBumpCtx = stoneBumpCanvas.getContext("2d")!;

  const stoneRoughCanvas = document.createElement("canvas");
  stoneRoughCanvas.width = 512;
  stoneRoughCanvas.height = 512;
  const stnRoughCtx = stoneRoughCanvas.getContext("2d")!;

  const stoneAoCanvas = document.createElement("canvas");
  stoneAoCanvas.width = 512;
  stoneAoCanvas.height = 512;
  const stnAoCtx = stoneAoCanvas.getContext("2d")!;

  stnCtx.fillStyle = "#e5dccb";
  stnCtx.fillRect(0, 0, 512, 512);
  stnBumpCtx.fillStyle = "#808080";
  stnBumpCtx.fillRect(0, 0, 512, 512);
  stnRoughCtx.fillStyle = "rgb(218,218,218)";
  stnRoughCtx.fillRect(0, 0, 512, 512);
  stnAoCtx.fillStyle = "rgb(175,175,175)";
  stnAoCtx.fillRect(0, 0, 512, 512);

  const randS = mulberry32(314159);
  const courses = 8;
  const blocksPerRow = 4;
  const rowH = 512 / courses;
  const blockW = 512 / blocksPerRow;
  // Neutral natural-white limestone tones (no cream / ivory cast)
  const stoneTones = ["#f3f3f1", "#eeeeec", "#e9e9e7", "#f6f6f4", "#ececea"];

  for (let r = 0; r < courses; r++) {
    const y0 = r * rowH;
    const offset = (r % 2) * (blockW * 0.5);
    for (let b = -1; b <= blocksPerRow; b++) {
      const x0 = b * blockW + offset;
      const tone = stoneTones[Math.floor(randS() * stoneTones.length)];
      stnCtx.fillStyle = tone;
      stnCtx.fillRect(x0 + 2, y0 + 2, blockW - 4, rowH - 4);

      stnCtx.strokeStyle = "rgba(140, 140, 138, 0.65)";
      stnCtx.lineWidth = 2.4;
      stnCtx.strokeRect(x0 + 0.5, y0 + 0.5, blockW - 1, rowH - 1);

      const bumpShade = 212 + Math.floor(randS() * 28);
      stnBumpCtx.fillStyle = `rgb(${bumpShade},${bumpShade},${bumpShade})`;
      stnBumpCtx.fillRect(x0 + 2.5, y0 + 2.5, blockW - 5, rowH - 5);
      stnBumpCtx.strokeStyle = "#525252";
      stnBumpCtx.lineWidth = 3.2;
      stnBumpCtx.strokeRect(x0 + 0.5, y0 + 0.5, blockW - 1, rowH - 1);

      const roughShade = 148 + Math.floor(randS() * 28); // ~0.58-0.69 honed limestone
      stnRoughCtx.fillStyle = `rgb(${roughShade},${roughShade},${roughShade})`;
      stnRoughCtx.fillRect(x0 + 2.5, y0 + 2.5, blockW - 5, rowH - 5);

      stnAoCtx.fillStyle = "rgb(252,252,252)";
      stnAoCtx.fillRect(x0 + 2.5, y0 + 2.5, blockW - 5, rowH - 5);
    }
  }
  for (let g = 0; g < 1100; g++) {
    const gx = randS() * 512;
    const gy = randS() * 512;
    const gr = 0.8 + randS() * 2.2;
    stnCtx.fillStyle = g % 2 === 0 ? "rgba(168, 168, 166, 0.18)" : "rgba(250, 250, 250, 0.2)";
    stnCtx.fillRect(gx, gy, gr * 2.2, gr);
    stnBumpCtx.fillStyle = g % 2 === 0 ? "rgba(145, 145, 145, 0.35)" : "rgba(245, 245, 245, 0.3)";
    stnBumpCtx.fillRect(gx, gy, gr * 2, gr);
  }

  const limestoneAshlarMap = new THREE.CanvasTexture(stoneCanvas);
  limestoneAshlarMap.colorSpace = THREE.SRGBColorSpace;
  limestoneAshlarMap.wrapS = THREE.RepeatWrapping;
  limestoneAshlarMap.wrapT = THREE.RepeatWrapping;
  limestoneAshlarMap.repeat.set(3, 3);
  limestoneAshlarMap.anisotropy = 8;

  const limestoneBumpMap = new THREE.CanvasTexture(stoneBumpCanvas);
  limestoneBumpMap.colorSpace = THREE.NoColorSpace;
  limestoneBumpMap.wrapS = THREE.RepeatWrapping;
  limestoneBumpMap.wrapT = THREE.RepeatWrapping;
  limestoneBumpMap.repeat.set(3, 3);

  const limestoneNormalMap = heightCanvasToNormalTexture(stoneBumpCanvas, 1.8, 3, 3);

  const limestoneRoughnessMap = new THREE.CanvasTexture(stoneRoughCanvas);
  limestoneRoughnessMap.colorSpace = THREE.NoColorSpace;
  limestoneRoughnessMap.wrapS = THREE.RepeatWrapping;
  limestoneRoughnessMap.wrapT = THREE.RepeatWrapping;
  limestoneRoughnessMap.repeat.set(3, 3);
  limestoneRoughnessMap.anisotropy = 8;

  const limestoneAoMap = new THREE.CanvasTexture(stoneAoCanvas);
  limestoneAoMap.colorSpace = THREE.NoColorSpace;
  limestoneAoMap.wrapS = THREE.RepeatWrapping;
  limestoneAoMap.wrapT = THREE.RepeatWrapping;
  limestoneAoMap.repeat.set(3, 3);

  // =========================================================================
  // 12. ROYAL CHATEAU MANSARD SLATE SHINGLE ROOF PBR (256x256)
  // =========================================================================
  const slateCanvas = document.createElement("canvas");
  slateCanvas.width = 256;
  slateCanvas.height = 256;
  const slCtx = slateCanvas.getContext("2d")!;

  const slateBumpCanvas = document.createElement("canvas");
  slateBumpCanvas.width = 256;
  slateBumpCanvas.height = 256;
  const slBumpCtx = slateBumpCanvas.getContext("2d")!;

  const slateRoughCanvas = document.createElement("canvas");
  slateRoughCanvas.width = 256;
  slateRoughCanvas.height = 256;
  const slRoughCtx = slateRoughCanvas.getContext("2d")!;

  slCtx.fillStyle = "#314864";
  slCtx.fillRect(0, 0, 256, 256);
  slBumpCtx.fillStyle = "#909090";
  slBumpCtx.fillRect(0, 0, 256, 256);
  slRoughCtx.fillStyle = "rgb(155,155,155)";
  slRoughCtx.fillRect(0, 0, 256, 256);

  const randSl = mulberry32(778899);
  const slateRows = 8;
  const slateCols = 8;
  const sRowH = 256 / slateRows;
  const sColW = 256 / slateCols;
  const slatePalette = ["#2e445f", "#375171", "#3f5b7d", "#334b68", "#456488"];

  for (let r = 0; r < slateRows; r++) {
    const y0 = r * sRowH;
    const xOff = (r % 2) * (sColW * 0.5);
    for (let c = -1; c <= slateCols; c++) {
      const x0 = c * sColW + xOff;
      slCtx.fillStyle = slatePalette[Math.floor(randSl() * slatePalette.length)];
      slCtx.fillRect(x0 + 1, y0 + 1, sColW - 2, sRowH - 2);
      slCtx.strokeStyle = "rgba(18, 28, 44, 0.7)";
      slCtx.lineWidth = 1.6;
      slCtx.strokeRect(x0 + 0.5, y0 + 0.5, sColW - 1, sRowH - 1);

      const bv = 170 + Math.floor(randSl() * 55);
      slBumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      slBumpCtx.fillRect(x0 + 1.5, y0 + 1.5, sColW - 3, sRowH - 3);
      slBumpCtx.fillStyle = "#343434";
      slBumpCtx.fillRect(x0, y0 + sRowH - 2.5, sColW, 2.5);

      const rv = 95 + Math.floor(randSl() * 38); // natural cleft slate sheen ~0.37-0.52
      slRoughCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      slRoughCtx.fillRect(x0 + 1.5, y0 + 1.5, sColW - 3, sRowH - 3);
    }
  }

  const royalSlateRoofMap = new THREE.CanvasTexture(slateCanvas);
  royalSlateRoofMap.colorSpace = THREE.SRGBColorSpace;
  royalSlateRoofMap.wrapS = THREE.RepeatWrapping;
  royalSlateRoofMap.wrapT = THREE.RepeatWrapping;
  royalSlateRoofMap.repeat.set(6, 5);
  royalSlateRoofMap.anisotropy = 8;

  const royalSlateBumpMap = new THREE.CanvasTexture(slateBumpCanvas);
  royalSlateBumpMap.colorSpace = THREE.NoColorSpace;
  royalSlateBumpMap.wrapS = THREE.RepeatWrapping;
  royalSlateBumpMap.wrapT = THREE.RepeatWrapping;
  royalSlateBumpMap.repeat.set(6, 5);

  const royalSlateNormalMap = heightCanvasToNormalTexture(slateBumpCanvas, 1.9, 6, 5);

  const royalSlateRoughnessMap = new THREE.CanvasTexture(slateRoughCanvas);
  royalSlateRoughnessMap.colorSpace = THREE.NoColorSpace;
  royalSlateRoughnessMap.wrapS = THREE.RepeatWrapping;
  royalSlateRoughnessMap.wrapT = THREE.RepeatWrapping;
  royalSlateRoughnessMap.repeat.set(6, 5);
  royalSlateRoughnessMap.anisotropy = 8;

  // =========================================================================
  // 13. ORNAMENTAL CHERRY / ASH TREE BARK PBR SUITE (512x512 Seamless)
  // =========================================================================
  const barkSize = 512;
  const barkCanvas = document.createElement("canvas");
  barkCanvas.width = barkSize;
  barkCanvas.height = barkSize;
  const bkCtx = barkCanvas.getContext("2d")!;

  const barkHeightCanvas = document.createElement("canvas");
  barkHeightCanvas.width = barkSize;
  barkHeightCanvas.height = barkSize;
  const bkhCtx = barkHeightCanvas.getContext("2d")!;

  const barkRoughCanvas = document.createElement("canvas");
  barkRoughCanvas.width = barkSize;
  barkRoughCanvas.height = barkSize;
  const bkrCtx = barkRoughCanvas.getContext("2d")!;

  const barkAoCanvas = document.createElement("canvas");
  barkAoCanvas.width = barkSize;
  barkAoCanvas.height = barkSize;
  const bkaoCtx = barkAoCanvas.getContext("2d")!;

  const bkImg = bkCtx.createImageData(barkSize, barkSize);
  const bkhImg = bkhCtx.createImageData(barkSize, barkSize);
  const bkrImg = bkrCtx.createImageData(barkSize, barkSize);
  const bkaoImg = bkaoCtx.createImageData(barkSize, barkSize);

  const bkNoise = createPeriodicNoise2D(552288);
  const bkNoise2 = createPeriodicNoise2D(119944);

  for (let py = 0; py < barkSize; py++) {
    const v = py / barkSize;
    for (let px = 0; px < barkSize; px++) {
      const u = px / barkSize;

      // Elongated vertical bark fissures + characteristic horizontal ornamental cherry lenticels
      const warpU = (bkNoise.fbm(u, v, 3, 2, 3) - 0.5) * 0.08;
      const fissure = bkNoise.fbm(u + warpU, v, 14, 3, 4);
      const fineGrain = bkNoise2.fbm(u, v, 28, 8, 3);
      const lenticel = Math.pow(Math.max(0, bkNoise2.fbm(u, v, 4, 24, 3) - 0.62) / 0.38, 2.0);

      const ridge = Math.max(0, Math.min(1, (fissure - 0.28) / 0.52));
      const crevice = 1.0 - ridge;

      // Natural warm ash-brown / cherry wood bark tones (#56483e in fissures -> #8e7e70 on sunlit plates)
      let r = 84 + ridge * 58 + (fineGrain - 0.5) * 18 - lenticel * 22;
      let g = 71 + ridge * 51 + (fineGrain - 0.5) * 15 - lenticel * 18;
      let b = 61 + ridge * 44 + (fineGrain - 0.5) * 13 - lenticel * 14;

      // Subtle pale silver-lichen highlights on outer bark plates
      if (ridge > 0.78 && fineGrain > 0.56) {
        const moss = (ridge - 0.78) * 1.4;
        r += moss * 26;
        g += moss * 28;
        b += moss * 24;
      }

      const hVal = Math.round(Math.max(0, Math.min(255, 55 + ridge * 175 + (fineGrain - 0.5) * 28 - lenticel * 45)));
      const roughVal = Math.round(Math.max(165, Math.min(250, 185 + crevice * 58 + lenticel * 25)));
      const aoVal = Math.round(Math.max(105, Math.min(255, 252 - crevice * 125 - lenticel * 30)));

      const idx = (py * barkSize + px) * 4;
      bkImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      bkImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      bkImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      bkImg.data[idx + 3] = 255;

      bkhImg.data[idx] = hVal;
      bkhImg.data[idx + 1] = hVal;
      bkhImg.data[idx + 2] = hVal;
      bkhImg.data[idx + 3] = 255;

      bkrImg.data[idx] = roughVal;
      bkrImg.data[idx + 1] = roughVal;
      bkrImg.data[idx + 2] = roughVal;
      bkrImg.data[idx + 3] = 255;

      bkaoImg.data[idx] = aoVal;
      bkaoImg.data[idx + 1] = aoVal;
      bkaoImg.data[idx + 2] = aoVal;
      bkaoImg.data[idx + 3] = 255;
    }
  }

  bkCtx.putImageData(bkImg, 0, 0);
  bkhCtx.putImageData(bkhImg, 0, 0);
  bkrCtx.putImageData(bkrImg, 0, 0);
  bkaoCtx.putImageData(bkaoImg, 0, 0);

  const treeBarkMap = new THREE.CanvasTexture(barkCanvas);
  treeBarkMap.colorSpace = THREE.SRGBColorSpace;
  treeBarkMap.wrapS = THREE.RepeatWrapping;
  treeBarkMap.wrapT = THREE.RepeatWrapping;
  treeBarkMap.repeat.set(2, 2);
  treeBarkMap.anisotropy = 8;

  const treeBarkNormalMap = heightCanvasToNormalTexture(barkHeightCanvas, 2.4, 2, 2);

  const treeBarkRoughnessMap = new THREE.CanvasTexture(barkRoughCanvas);
  treeBarkRoughnessMap.colorSpace = THREE.NoColorSpace;
  treeBarkRoughnessMap.wrapS = THREE.RepeatWrapping;
  treeBarkRoughnessMap.wrapT = THREE.RepeatWrapping;
  treeBarkRoughnessMap.repeat.set(2, 2);
  treeBarkRoughnessMap.anisotropy = 8;

  const treeBarkAoMap = new THREE.CanvasTexture(barkAoCanvas);
  treeBarkAoMap.colorSpace = THREE.NoColorSpace;
  treeBarkAoMap.wrapS = THREE.RepeatWrapping;
  treeBarkAoMap.wrapT = THREE.RepeatWrapping;
  treeBarkAoMap.repeat.set(2, 2);

  // =========================================================================
  // 14. BRUSHED ARCHITECTURAL METAL ROUGHNESS & MICRO-NORMAL MAPS (256x256)
  // =========================================================================
  const mtlRoughCanvas = document.createElement("canvas");
  mtlRoughCanvas.width = 256;
  mtlRoughCanvas.height = 256;
  const mtlrCtx = mtlRoughCanvas.getContext("2d")!;

  const mtlHeightCanvas = document.createElement("canvas");
  mtlHeightCanvas.width = 256;
  mtlHeightCanvas.height = 256;
  const mtlhCtx = mtlHeightCanvas.getContext("2d")!;

  const randMtl = mulberry32(606090);
  mtlrCtx.fillStyle = "rgb(52,52,52)"; // ~0.20 base satin-polished metal roughness
  mtlrCtx.fillRect(0, 0, 256, 256);
  mtlhCtx.fillStyle = "rgb(128,128,128)";
  mtlhCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const streak = Math.round(44 + randMtl() * 24);
    mtlrCtx.fillStyle = `rgb(${streak},${streak},${streak})`;
    mtlrCtx.fillRect(0, y, 256, 1);

    const hStreak = Math.round(118 + randMtl() * 20);
    mtlhCtx.fillStyle = `rgb(${hStreak},${hStreak},${hStreak})`;
    mtlhCtx.fillRect(0, y, 256, 1);
  }

  const metalRoughnessMap = new THREE.CanvasTexture(mtlRoughCanvas);
  metalRoughnessMap.colorSpace = THREE.NoColorSpace;
  metalRoughnessMap.wrapS = THREE.RepeatWrapping;
  metalRoughnessMap.wrapT = THREE.RepeatWrapping;
  metalRoughnessMap.repeat.set(2, 2);
  metalRoughnessMap.anisotropy = 4;

  const metalNormalMap = heightCanvasToNormalTexture(mtlHeightCanvas, 0.35, 2, 2);

  // =========================================================================
  // 14b. NEOCLASSICAL COFFERED CEILING RELIEF PANEL + MEDALLION PBR (512x512)
  // =========================================================================
  const cofSize = 512;
  const cofferCanvas = document.createElement("canvas");
  cofferCanvas.width = cofSize;
  cofferCanvas.height = cofSize;
  const cfCtx = cofferCanvas.getContext("2d")!;

  const cofferHeightCanvas = document.createElement("canvas");
  cofferHeightCanvas.width = cofSize;
  cofferHeightCanvas.height = cofSize;
  const cfhCtx = cofferHeightCanvas.getContext("2d")!;

  // Soft recessed warm-ivory plaster base with subtle warm cove glow near borders
  const cfBg = cfCtx.createRadialGradient(256, 256, 40, 256, 256, 360);
  cfBg.addColorStop(0, "#f6f0e4");
  cfBg.addColorStop(0.72, "#f2e9d8");
  cfBg.addColorStop(0.92, "#faefd9");
  cfBg.addColorStop(1, "#f7e3ba");
  cfCtx.fillStyle = cfBg;
  cfCtx.fillRect(0, 0, cofSize, cofSize);

  cfhCtx.fillStyle = "#888888";
  cfhCtx.fillRect(0, 0, cofSize, cofSize);

  // Double stepped gilded & plaster molding frames inside the coffer panel
  const frameInsets = [
    { pad: 18, lw: 9, col: "#d7b56b", hCol: "#e6e6e6" },
    { pad: 30, lw: 3.5, col: "#c49f54", hCol: "#606060" },
    { pad: 44, lw: 6, col: "#efe5d2", hCol: "#dcdcdc" },
    { pad: 52, lw: 2.5, col: "#d9ba74", hCol: "#efefef" },
  ];
  frameInsets.forEach(({ pad, lw, col, hCol }) => {
    cfCtx.strokeStyle = col;
    cfCtx.lineWidth = lw;
    cfCtx.strokeRect(pad, pad, cofSize - pad * 2, cofSize - pad * 2);

    cfhCtx.strokeStyle = hCol;
    cfhCtx.lineWidth = lw;
    cfhCtx.strokeRect(pad, pad, cofSize - pad * 2, cofSize - pad * 2);
  });

  // Baroque gilded acanthus corner scrollwork motifs in all 4 corners
  const drawCornerScroll = (ctx: CanvasRenderingContext2D, stroke: string, fill: string) => {
    ctx.strokeStyle = stroke;
    ctx.fillStyle = fill;
    ctx.lineWidth = 3.2;
    for (let corner = 0; corner < 4; corner++) {
      ctx.save();
      ctx.translate(256, 256);
      ctx.rotate((corner * Math.PI) / 2);
      ctx.translate(-256, -256);

      ctx.beginPath();
      ctx.moveTo(58, 128);
      ctx.bezierCurveTo(60, 74, 74, 60, 128, 58);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(64, 108);
      ctx.quadraticCurveTo(86, 86, 108, 64);
      ctx.stroke();

      // Delicate corner rosette & leaf droplets
      for (const [lx, ly, lr] of [
        [72, 72, 9],
        [94, 66, 5.5],
        [66, 94, 5.5],
        [86, 86, 4.5],
      ]) {
        ctx.beginPath();
        ctx.arc(lx, ly, lr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  };
  drawCornerScroll(cfCtx, "#cfa95c", "#dec07b");
  drawCornerScroll(cfhCtx, "#eaeaea", "#f5f5f5");

  // Ornate Central Neoclassical Ceiling Rosette / Medallion (256, 256)
  const drawMedallion = (
    ctx: CanvasRenderingContext2D,
    ringCol: string,
    petalCol: string,
    innerCol: string,
  ) => {
    ctx.save();
    ctx.translate(256, 256);

    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 86, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();

    // 16 radial sculpted acanthus petals
    ctx.fillStyle = petalCol;
    for (let p = 0; p < 16; p++) {
      const a = (p * Math.PI * 2) / 16;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, -48, 8.5, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = innerCol;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.restore();
  };
  drawMedallion(cfCtx, "#d4b062", "#e8dcc4", "#f5efe2");
  drawMedallion(cfhCtx, "#f0f0f0", "#dedede", "#ffffff");

  const cofferCeilingPanelMap = new THREE.CanvasTexture(cofferCanvas);
  cofferCeilingPanelMap.colorSpace = THREE.SRGBColorSpace;
  cofferCeilingPanelMap.anisotropy = 8;
  cofferCeilingPanelMap.needsUpdate = true;

  const cofferCeilingNormalMap = heightCanvasToNormalTexture(cofferHeightCanvas, 1.9, 1, 1);

  // =========================================================================
  // 14c. NEOCLASSICAL IVORY WALL WAINSCOTING & PANEL MOLDING PBR (512x512)
  // =========================================================================
  const wallCanvas = document.createElement("canvas");
  wallCanvas.width = 512;
  wallCanvas.height = 512;
  const wlCtx = wallCanvas.getContext("2d")!;

  const wallHeightCanvas = document.createElement("canvas");
  wallHeightCanvas.width = 512;
  wallHeightCanvas.height = 512;
  const wlhCtx = wallHeightCanvas.getContext("2d")!;

  // Warm ivory-cream European plaster gradient (subtle vertical warmth)
  const wGrad = wlCtx.createLinearGradient(0, 0, 0, 512);
  wGrad.addColorStop(0, "#f1e8d8");
  wGrad.addColorStop(0.18, "#f5eee1");
  wGrad.addColorStop(0.75, "#f2eadb");
  wGrad.addColorStop(1, "#e8decb");
  wlCtx.fillStyle = wGrad;
  wlCtx.fillRect(0, 0, 512, 512);

  wlhCtx.fillStyle = "#888888";
  wlhCtx.fillRect(0, 0, 512, 512);

  // Lower baseboard (bottom 8%), chair rail (at ~78% down), upper frieze cornice (top 8%)
  wlCtx.fillStyle = "#e6dac4";
  wlCtx.fillRect(0, 474, 512, 38);
  wlCtx.fillStyle = "#d9b974";
  wlCtx.fillRect(0, 472, 512, 4);
  wlCtx.fillRect(0, 392, 512, 4);
  wlCtx.fillStyle = "#eae0cc";
  wlCtx.fillRect(0, 396, 512, 10);
  wlCtx.fillStyle = "#d9b974";
  wlCtx.fillRect(0, 34, 512, 4);

  wlhCtx.fillStyle = "#dcdcdc";
  wlhCtx.fillRect(0, 472, 512, 40);
  wlhCtx.fillRect(0, 392, 512, 14);
  wlhCtx.fillRect(0, 30, 512, 10);

  // Recessed neoclassical picture-frame wall panels (2 side-by-side panels per repeat)
  for (const [px, pw] of [
    [28, 208],
    [276, 208],
  ]) {
    // Upper tall panel
    wlCtx.strokeStyle = "#dfd3bd";
    wlCtx.lineWidth = 7;
    wlCtx.strokeRect(px, 68, pw, 292);
    wlCtx.strokeStyle = "#d8b976";
    wlCtx.lineWidth = 2;
    wlCtx.strokeRect(px + 9, 77, pw - 18, 274);

    wlhCtx.strokeStyle = "#d8d8d8";
    wlhCtx.lineWidth = 7;
    wlhCtx.strokeRect(px, 68, pw, 292);
    wlhCtx.strokeStyle = "#626262";
    wlhCtx.lineWidth = 3;
    wlhCtx.strokeRect(px + 6, 74, pw - 12, 280);

    // Lower wainscoting dado panel
    wlCtx.strokeStyle = "#dcd0ba";
    wlCtx.lineWidth = 5;
    wlCtx.strokeRect(px, 418, pw, 44);
    wlhCtx.strokeStyle = "#d4d4d4";
    wlhCtx.lineWidth = 5;
    wlhCtx.strokeRect(px, 418, pw, 44);
  }

  const neoclassicalWallPanelMap = new THREE.CanvasTexture(wallCanvas);
  neoclassicalWallPanelMap.colorSpace = THREE.SRGBColorSpace;
  neoclassicalWallPanelMap.wrapS = THREE.RepeatWrapping;
  neoclassicalWallPanelMap.wrapT = THREE.ClampToEdgeWrapping;
  neoclassicalWallPanelMap.repeat.set(12, 1);
  neoclassicalWallPanelMap.anisotropy = 8;

  const neoclassicalWallNormalMap = heightCanvasToNormalTexture(wallHeightCanvas, 1.4, 12, 1);
  neoclassicalWallNormalMap.wrapT = THREE.ClampToEdgeWrapping;

  // =========================================================================
  // 15. ARCHITECTURAL SIDE-GALLERY WINDOW CUTOUT ALPHA MAPS (Exact Bay Match)
  // =========================================================================
  const sideBayZ = [28, 14, 0, -14, -28, -40];
  // Interior gallery plane: length 83.0, height 12.8, zCenter -5.5
  const galleryAlphaLeftMap = createArchedWallAlphaTexture(83.0, 12.8, -5.5, sideBayZ, 8.24, 1.45, 9.55, 2.75, false);
  const galleryAlphaRightMap = createArchedWallAlphaTexture(83.0, 12.8, -5.5, sideBayZ, 8.24, 1.45, 9.55, 2.75, true);

  // Exterior palace side wall BoxGeometry: length 83.6, height 13.6, zCenter -5.5
  const extSideAlphaPlusX = createArchedWallAlphaTexture(83.6, 13.6, -5.5, sideBayZ, 8.24, 1.45, 9.55, 2.75, false);
  const extSideAlphaMinusX = createArchedWallAlphaTexture(83.6, 13.6, -5.5, sideBayZ, 8.24, 1.45, 9.55, 2.75, true);

  cachedTextures = {
    hydrangeaBlueMap,
    whiteRoseBabyMap,
    floralBumpMap,
    floralNormalMap,
    floralRoughnessMap,
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    carraraAoMap,
    carraraTileRunnerMap,
    carraraRunnerNormalMap,
    carraraRunnerRoughnessMap,
    pleatedSilkMap,
    pleatedSilkBumpMap,
    pleatedSilkNormalMap,
    mistCloudMap,
    petalSpriteMap,
    sparkleGlowMap,
    cumulusCloudMap,
    sunRayBeamMap,
    limestoneAshlarMap,
    limestoneBumpMap,
    limestoneNormalMap,
    limestoneRoughnessMap,
    limestoneAoMap,
    royalSlateRoofMap,
    royalSlateBumpMap,
    royalSlateNormalMap,
    royalSlateRoughnessMap,
    treeBarkMap,
    treeBarkNormalMap,
    treeBarkRoughnessMap,
    treeBarkAoMap,
    metalRoughnessMap,
    metalNormalMap,
    cofferCeilingPanelMap,
    cofferCeilingNormalMap,
    neoclassicalWallPanelMap,
    neoclassicalWallNormalMap,
    galleryAlphaLeftMap,
    galleryAlphaRightMap,
    extSideAlphaPlusX,
    extSideAlphaMinusX,
  };

  return cachedTextures;
}
