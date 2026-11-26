"use client";

import * as THREE from "three";
import { heightCanvasToNormalTexture } from "@/world/materials/pbrMaterialHelpers";

export interface CarvedMarbleReliefTextures {
  tierReliefMap: THREE.CanvasTexture;
  tierReliefNormalMap: THREE.CanvasTexture;
  tierReliefRoughnessMap: THREE.CanvasTexture;
  basinReliefMap: THREE.CanvasTexture;
  basinReliefNormalMap: THREE.CanvasTexture;
  basinReliefRoughnessMap: THREE.CanvasTexture;
}

let cachedReliefs: CarvedMarbleReliefTextures | null = null;

function createHeightAndColorCanvases(w: number, h: number) {
  const heightCanvas = document.createElement("canvas");
  heightCanvas.width = w;
  heightCanvas.height = h;
  const hCtx = heightCanvas.getContext("2d")!;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext("2d")!;

  return { heightCanvas, hCtx, colorCanvas, cCtx, roughCanvas, rCtx };
}

/**
 * Generates crisp albedo (pure white marble with gentle crevice AO) & roughness maps
 * directly from a sculpted heightfield canvas so shadows align 1:1 with the Sobel normal map.
 */
function bakePureWhiteMarbleFromHeight(
  heightCanvas: HTMLCanvasElement,
  colorCanvas: HTMLCanvasElement,
  roughCanvas: HTMLCanvasElement,
  creviceTintStrength: number,
  baseRough: number,
) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext("2d")!.getImageData(0, 0, w, h).data;
  const cCtx = colorCanvas.getContext("2d")!;
  const rCtx = roughCanvas.getContext("2d")!;
  const cImg = cCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);
  const cd = cImg.data;
  const rd = rImg.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const elev = src[idx] / 255; // 0 = deepest carved recess, 1 = raised relief crest

      // Subtle delicate Carrara marble micro-veining (stays luminous pure white)
      const veinWave =
        Math.sin(x * 0.025 + Math.sin(y * 0.032 + x * 0.008) * 2.2) *
        Math.cos(y * 0.018 - x * 0.011);
      const vein = veinWave > 0.72 ? (veinWave - 0.72) * 0.14 : 0;

      // Delicate cool pearl crevice occlusion so relief carving reads crisply on pure white stone
      const ao = 1.0 - (1.0 - elev) * creviceTintStrength;
      const rVal = Math.max(0, Math.min(255, Math.round((253 * ao - vein * 28))));
      const gVal = Math.max(0, Math.min(255, Math.round((254 * ao - vein * 22))));
      const bVal = Math.max(0, Math.min(255, Math.round((255 * ao - vein * 14))));

      cd[idx] = rVal;
      cd[idx + 1] = gVal;
      cd[idx + 2] = bVal;
      cd[idx + 3] = 255;

      // Raised polished relief crests are smoother (glossy), deep carved grooves slightly more matte
      const rough = Math.max(0.16, Math.min(0.92, baseRough + (1.0 - elev) * 0.36 - elev * 0.12));
      const rByte = Math.round(rough * 255);
      rd[idx] = rByte;
      rd[idx + 1] = rByte;
      rd[idx + 2] = rByte;
      rd[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
}

/**
 * Draws an ornate European Classical Acanthus Leaf + Scallop Shell + Egg-and-Dart bas-relief
 * for the 3 sculpted fountain bowls and fluted pedestals.
 */
function buildTierReliefTextures(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;
  const { heightCanvas, hCtx, colorCanvas, roughCanvas } = createHeightAndColorCanvases(w / 2, h / 2);
  hCtx.scale(0.5, 0.5);

  // Neutral mid-stone elevation baseline
  hCtx.fillStyle = "rgb(142,142,142)";
  hCtx.fillRect(0, 0, w, h);

  // 1. Top Band (y: 12..82): Classical Egg-and-Dart Carved Molding
  hCtx.fillStyle = "rgb(82,82,82)";
  hCtx.fillRect(0, 12, w, 72);
  hCtx.fillStyle = "rgb(218,218,218)";
  hCtx.fillRect(0, 6, w, 10);
  hCtx.fillRect(0, 82, w, 10);

  const eggCount = 16;
  const eggStep = w / eggCount;
  for (let i = 0; i < eggCount; i++) {
    const cx = (i + 0.5) * eggStep;
    const cy = 48;
    // Carved oval egg with radial highlight
    const gEgg = hCtx.createRadialGradient(cx, cy - 3, 2, cx, cy, eggStep * 0.34);
    gEgg.addColorStop(0, "rgb(252,252,252)");
    gEgg.addColorStop(0.68, "rgb(210,210,210)");
    gEgg.addColorStop(1, "rgb(72,72,72)");
    hCtx.fillStyle = gEgg;
    hCtx.beginPath();
    hCtx.ellipse(cx, cy, eggStep * 0.27, 25, 0, 0, Math.PI * 2);
    hCtx.fill();

    // Pointed classical dart between eggs
    const dx = i * eggStep;
    hCtx.fillStyle = "rgb(225,225,225)";
    hCtx.beginPath();
    hCtx.moveTo(dx, 20);
    hCtx.lineTo(dx + 7, 46);
    hCtx.lineTo(dx, 74);
    hCtx.lineTo(dx - 7, 46);
    hCtx.closePath();
    hCtx.fill();
  }

  // 2. Main Central Frieze (y: 102..386): Alternating Scallop Shells, Acanthus Fronds & Baroque Scroll Volutes
  const motifCount = 8;
  const motifStep = w / motifCount;

  // Soft carved background channel
  const bgGrad = hCtx.createLinearGradient(0, 96, 0, 392);
  bgGrad.addColorStop(0, "rgb(92,92,92)");
  bgGrad.addColorStop(0.5, "rgb(112,112,112)");
  bgGrad.addColorStop(1, "rgb(88,88,88)");
  hCtx.fillStyle = bgGrad;
  hCtx.fillRect(0, 96, w, 296);

  for (let i = 0; i < motifCount; i++) {
    const cx = (i + 0.5) * motifStep;
    const baseY = 368;

    // A. Deep Classical Scallop Shell Fan (9 radiating carved ribs)
    const shellY = 235;
    for (let r = -4; r <= 4; r++) {
      const ang = r * 0.22;
      const len = 98 - Math.abs(r) * 7;
      hCtx.save();
      hCtx.translate(cx, shellY + 58);
      hCtx.rotate(ang);
      const ribGrad = hCtx.createLinearGradient(-10, 0, 10, 0);
      ribGrad.addColorStop(0, "rgb(70,70,70)");
      ribGrad.addColorStop(0.5, "rgb(248,248,248)");
      ribGrad.addColorStop(1, "rgb(70,70,70)");
      hCtx.fillStyle = ribGrad;
      hCtx.beginPath();
      hCtx.moveTo(-4, 0);
      hCtx.quadraticCurveTo(-11, -len * 0.55, -8, -len);
      hCtx.arc(0, -len, 8, Math.PI, 0, false);
      hCtx.quadraticCurveTo(11, -len * 0.55, 4, 0);
      hCtx.closePath();
      hCtx.fill();
      hCtx.restore();
    }

    // Shell hinge rosette at bottom of shell
    const hingeGrad = hCtx.createRadialGradient(cx, shellY + 60, 2, cx, shellY + 60, 20);
    hingeGrad.addColorStop(0, "rgb(255,255,255)");
    hingeGrad.addColorStop(1, "rgb(90,90,90)");
    hCtx.fillStyle = hingeGrad;
    hCtx.beginPath();
    hCtx.arc(cx, shellY + 60, 18, 0, Math.PI * 2);
    hCtx.fill();

    // B. Symmetrical Curling Baroque Acanthus Scrolls flanking each shell
    const scrollX = i * motifStep;
    for (const side of [-1, 1]) {
      hCtx.save();
      hCtx.translate(scrollX, baseY - 12);
      hCtx.scale(side, 1);

      // Sweeping S-scroll stem
      hCtx.strokeStyle = "rgb(240,240,240)";
      hCtx.lineWidth = 12;
      hCtx.lineCap = "round";
      hCtx.beginPath();
      hCtx.moveTo(0, 0);
      hCtx.bezierCurveTo(22, -45, 48, -110, 24, -185);
      hCtx.bezierCurveTo(10, -222, 42, -252, 52, -220);
      hCtx.stroke();

      // Inner shadow groove along scroll
      hCtx.strokeStyle = "rgb(78,78,78)";
      hCtx.lineWidth = 3.5;
      hCtx.beginPath();
      hCtx.moveTo(4, -6);
      hCtx.bezierCurveTo(24, -48, 48, -110, 25, -183);
      hCtx.stroke();

      // Acanthus leaf lobes sprouting outward
      for (let l = 0; l < 3; l++) {
        const ly = -52 - l * 58;
        const lx = 18 + (l === 1 ? 14 : 6);
        const lGrad = hCtx.createRadialGradient(lx + 10, ly, 2, lx + 10, ly, 26);
        lGrad.addColorStop(0, "rgb(246,246,246)");
        lGrad.addColorStop(1, "rgb(82,82,82)");
        hCtx.fillStyle = lGrad;
        hCtx.beginPath();
        hCtx.ellipse(lx + 10, ly, 22, 11, -0.45 + l * 0.25, 0, Math.PI * 2);
        hCtx.fill();
      }
      hCtx.restore();
    }
  }

  // 3. Lower Band (y: 396..498): Carved Fluted Gadroons + Classical Bead-and-Reel Trim
  hCtx.fillStyle = "rgb(220,220,220)";
  hCtx.fillRect(0, 392, w, 10);
  hCtx.fillStyle = "rgb(86,86,86)";
  hCtx.fillRect(0, 404, w, 54);

  const beadCount = 32;
  const beadStep = w / beadCount;
  for (let i = 0; i < beadCount; i++) {
    const bx = (i + 0.5) * beadStep;
    const by = 431;
    const gB = hCtx.createRadialGradient(bx, by - 2, 1, bx, by, 13);
    gB.addColorStop(0, "rgb(255,255,255)");
    gB.addColorStop(0.72, "rgb(200,200,200)");
    gB.addColorStop(1, "rgb(72,72,72)");
    hCtx.fillStyle = gB;
    hCtx.beginPath();
    hCtx.ellipse(bx, by, i % 2 === 0 ? 11 : 6, 12, 0, 0, Math.PI * 2);
    hCtx.fill();
  }

  // Lower carved vertical flutes
  const fluteCount = 32;
  const fluteW = w / fluteCount;
  for (let i = 0; i < fluteCount; i++) {
    const fx = i * fluteW;
    const fg = hCtx.createLinearGradient(fx, 0, fx + fluteW, 0);
    fg.addColorStop(0, "rgb(225,225,225)");
    fg.addColorStop(0.18, "rgb(92,92,92)");
    fg.addColorStop(0.5, "rgb(66,66,66)");
    fg.addColorStop(0.82, "rgb(92,92,92)");
    fg.addColorStop(1, "rgb(225,225,225)");
    hCtx.fillStyle = fg;
    hCtx.fillRect(fx, 462, fluteW, 46);
  }

  bakePureWhiteMarbleFromHeight(heightCanvas, colorCanvas, roughCanvas, 0.22, 0.34);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(3, 1);
  map.anisotropy = 8;

  const normalMap = heightCanvasToNormalTexture(heightCanvas, 4.4, 3, 1);
  normalMap.wrapT = THREE.ClampToEdgeWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.repeat.set(3, 1);

  return { map, normalMap, roughnessMap };
}

/**
 * Draws classical coffered marble wall panels, 8-petal carved rosettes & laurel swag molding
 * for the grand circular outer basin curb wall.
 */
function buildBasinReliefTextures(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;
  const { heightCanvas, hCtx, colorCanvas, roughCanvas } = createHeightAndColorCanvases(w / 2, h / 2);
  hCtx.scale(0.5, 0.5);

  hCtx.fillStyle = "rgb(176,176,176)";
  hCtx.fillRect(0, 0, w, h);

  // Horizontal upper & lower carved classical moldings
  const bands: [number, number, number][] = [
    [16, 18, 236],
    [34, 14, 92],
    [48, 12, 224],
    [450, 12, 224],
    [462, 16, 92],
    [478, 18, 236],
  ];
  for (const [by, bh, lum] of bands) {
    hCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
    hCtx.fillRect(0, by, w, bh);
  }

  // Upper dentil / bead blocks
  for (let i = 0; i < 32; i++) {
    hCtx.fillStyle = "rgb(244,244,244)";
    hCtx.fillRect(i * 32 + 6, 35, 18, 12);
  }

  // 2 Coffered Neoclassical Panels per tile (repeats x8 around circumference = 16 bays matching 16 pilasters!)
  for (let p = 0; p < 2; p++) {
    const px = p * 512;
    const padX = 46;
    const panelX = px + padX;
    const panelW = 512 - padX * 2;

    // Outer raised molding frame
    hCtx.fillStyle = "rgb(232,232,232)";
    hCtx.fillRect(panelX - 10, 88, panelW + 20, 336);
    // Deep bevel recess
    hCtx.fillStyle = "rgb(82,82,82)";
    hCtx.fillRect(panelX, 98, panelW, 316);
    // Inner panel field
    hCtx.fillStyle = "rgb(148,148,148)";
    hCtx.fillRect(panelX + 16, 114, panelW - 32, 284);
    // Inner double-bead frame
    hCtx.strokeStyle = "rgb(225,225,225)";
    hCtx.lineWidth = 7;
    hCtx.strokeRect(panelX + 26, 124, panelW - 52, 264);

    // Center Carved 8-Petal Classical Rosette Medallion
    const rcx = px + 256;
    const rcy = 248;
    const ringGrad = hCtx.createRadialGradient(rcx, rcy, 58, rcx, rcy, 88);
    ringGrad.addColorStop(0, "rgb(78,78,78)");
    ringGrad.addColorStop(0.55, "rgb(242,242,242)");
    ringGrad.addColorStop(1, "rgb(92,92,92)");
    hCtx.fillStyle = ringGrad;
    hCtx.beginPath();
    hCtx.arc(rcx, rcy, 86, 0, Math.PI * 2);
    hCtx.fill();

    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI * 2) / 8;
      hCtx.save();
      hCtx.translate(rcx, rcy);
      hCtx.rotate(ang);
      const pg = hCtx.createRadialGradient(34, 0, 2, 34, 0, 30);
      pg.addColorStop(0, "rgb(254,254,254)");
      pg.addColorStop(1, "rgb(88,88,88)");
      hCtx.fillStyle = pg;
      hCtx.beginPath();
      hCtx.ellipse(36, 0, 28, 15, 0, 0, Math.PI * 2);
      hCtx.fill();
      hCtx.restore();
    }

    const coreG = hCtx.createRadialGradient(rcx, rcy, 2, rcx, rcy, 20);
    coreG.addColorStop(0, "rgb(255,255,255)");
    coreG.addColorStop(1, "rgb(110,110,110)");
    hCtx.fillStyle = coreG;
    hCtx.beginPath();
    hCtx.arc(rcx, rcy, 19, 0, Math.PI * 2);
    hCtx.fill();

    // Sweeping Carved Laurel Swag Flanking the Center Rosette
    hCtx.strokeStyle = "rgb(238,238,238)";
    hCtx.lineWidth = 14;
    hCtx.lineCap = "round";
    hCtx.beginPath();
    hCtx.moveTo(panelX + 46, 170);
    hCtx.quadraticCurveTo(rcx, 370, panelX + panelW - 46, 170);
    hCtx.stroke();

    // Leaf clusters along the swag
    for (let s = 1; s <= 9; s++) {
      const t = s / 10;
      const sx = (1 - t) * (1 - t) * (panelX + 46) + 2 * (1 - t) * t * rcx + t * t * (panelX + panelW - 46);
      const sy = (1 - t) * (1 - t) * 170 + 2 * (1 - t) * t * 370 + t * t * 170;
      hCtx.fillStyle = "rgb(248,248,248)";
      hCtx.beginPath();
      hCtx.ellipse(sx, sy - 9, 13, 7, (t - 0.5) * 1.4, 0, Math.PI * 2);
      hCtx.fill();
      hCtx.beginPath();
      hCtx.ellipse(sx, sy + 9, 13, 7, -(t - 0.5) * 1.4, 0, Math.PI * 2);
      hCtx.fill();
    }
  }

  bakePureWhiteMarbleFromHeight(heightCanvas, colorCanvas, roughCanvas, 0.19, 0.62);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(8, 1);
  map.anisotropy = 8;

  const normalMap = heightCanvasToNormalTexture(heightCanvas, 4.2, 8, 1);
  normalMap.wrapT = THREE.ClampToEdgeWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.repeat.set(8, 1);

  return { map, normalMap, roughnessMap };
}

export function getCarvedMarbleReliefTextures(): CarvedMarbleReliefTextures {
  if (cachedReliefs) return cachedReliefs;
  const tier = buildTierReliefTextures();
  const basin = buildBasinReliefTextures();
  cachedReliefs = {
    tierReliefMap: tier.map,
    tierReliefNormalMap: tier.normalMap,
    tierReliefRoughnessMap: tier.roughnessMap,
    basinReliefMap: basin.map,
    basinReliefNormalMap: basin.normalMap,
    basinReliefRoughnessMap: basin.roughnessMap,
  };
  return cachedReliefs;
}
