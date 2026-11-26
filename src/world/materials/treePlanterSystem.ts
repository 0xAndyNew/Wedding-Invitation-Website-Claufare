"use client";

import * as THREE from "three";
import { type MeadowGrassInstanceData } from "@/world/materials/naturalGrassSystem";
import { heightCanvasToNormalTexture } from "@/world/materials/pbrMaterialHelpers";

/**
 * Shared Royal Forecourt Garden layout constants so `RoyalForecourtGarden` and
 * `ContactShadowsRig` stay 100% synchronized.
 */
export const PARTERRE_BED_WIDTH = 9.4;
export const PARTERRE_BED_DEPTH = 8.2;
export const PARTERRE_INNER_WIDTH = 8.8;
export const PARTERRE_INNER_DEPTH = 7.6;
export const PARTERRE_CURB_HEIGHT = 0.28;
export const PARTERRE_TURF_Y = 0.288;

export const PARTERRE_BEDS: [number, number][] = [
  [-15.5, 57.5],
  [15.5, 57.5],
  [-15.5, 69.5],
  [15.5, 69.5],
  [-15.5, 81.5],
  [15.5, 81.5],
];

/**
 * 14 Courtyard Peach Blossom Trees:
 * - 6 inner trees planted symmetrically inside the 6 lush parterre beds ([±12.5, 55.5/67.5/79.5])
 * - 8 outer/front plaza trees planted inside dedicated circular Carrara marble tree planters
 */
export const BLOSSOM_TREES: [number, number][] = [
  [-12.5, 55.5], [12.5, 55.5],
  [-23.0, 54.0], [23.0, 54.0],
  [-12.5, 67.5], [12.5, 67.5],
  [-23.0, 68.0], [23.0, 68.0],
  [-12.5, 79.5], [12.5, 79.5],
  [-23.0, 82.0], [23.0, 82.0],
  [-7.0, 85.0],  [7.0, 85.0],
];

export const PLANTER_OUTER_RADIUS = 1.34;
export const PLANTER_INNER_RADIUS = 1.06;
export const PLANTER_COPING_HEIGHT = 0.325;
export const PLANTER_SOIL_EDGE_Y = 0.235;
export const PLANTER_SOIL_CENTER_Y = 0.295;
export const PLANTER_TREE_BASE_Y = 0.27;
export const PARTERRE_TREE_BASE_Y = 0.28;

export interface GardenSoilPBRSuite {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

let cachedSoilPBR: GardenSoilPBRSuite | null = null;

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

function createPeriodicValueNoise(seed: number) {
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

  const lattice = (ix: number, iy: number, px: number, py: number) => {
    const wx = ((ix % px) + px) % px;
    const wy = ((iy % py) + py) % py;
    return vals[perm[(perm[wx & 255] + (wy & 255)) & 255]];
  };

  const sample = (x: number, y: number, px: number, py: number) => {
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

  const fbm = (u: number, v: number, fx: number, fy: number, octaves = 4) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let cx = fx;
    let cy = fy;
    for (let o = 0; o < octaves; o++) {
      sum += amp * sample(u * cx, v * cy, cx, cy);
      norm += amp;
      amp *= 0.5;
      cx *= 2;
      cy *= 2;
    }
    return sum / (norm || 1);
  };

  return { fbm };
}

/** Returns true if a tree at `(tx, tz)` lies inside one of the 6 parterre meadow beds. */
export function isTreeInParterreBed(tx: number, tz: number): boolean {
  const halfW = PARTERRE_BED_WIDTH * 0.5;
  const halfD = PARTERRE_BED_DEPTH * 0.5;
  for (let i = 0; i < PARTERRE_BEDS.length; i++) {
    const [bx, bz] = PARTERRE_BEDS[i];
    if (Math.abs(tx - bx) <= halfW && Math.abs(tz - bz) <= halfD) {
      return true;
    }
  }
  return false;
}

/** Analytical height of the recessed soil mound inside a circular marble planter at radius `r`. */
export function getPlanterSoilHeightAtRadius(r: number): number {
  const t = Math.max(0, Math.min(1, r / PLANTER_INNER_RADIUS));
  // Smooth bell profile: gently mounded around trunk collar, tapering down toward inner marble wall
  const bell = 1 - t * t * (3 - 2 * t);
  return PLANTER_SOIL_EDGE_Y + (PLANTER_SOIL_CENTER_Y - PLANTER_SOIL_EDGE_Y) * bell;
}

/**
 * Generates a seamless 512x512 Rich Loamy Garden Soil & Fine Bark Mulch PBR Texture Suite
 * (sRGB BaseColor + Sobel Normal + Roughness + Crevice AO) for the tree planters.
 */
export function getGardenSoilPBR(): GardenSoilPBRSuite {
  if (cachedSoilPBR) return cachedSoilPBR;

  const size = 256;
  const colCanvas = document.createElement("canvas");
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext("2d")!;

  const hCanvas = document.createElement("canvas");
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext("2d")!;

  const rCanvas = document.createElement("canvas");
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext("2d")!;

  const aoCanvas = document.createElement("canvas");
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aoCtx = aoCanvas.getContext("2d")!;

  const colImg = colCtx.createImageData(size, size);
  const hImg = hCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const aoImg = aoCtx.createImageData(size, size);

  const nMacro = createPeriodicValueNoise(51209);
  const nClod = createPeriodicValueNoise(88123);
  const nGrain = createPeriodicValueNoise(33941);

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;

      const damp = nMacro.fbm(u, v, 4, 4, 3);
      const clod = nClod.fbm(u, v, 16, 16, 4);
      const grain = nGrain.fbm(u, v, 44, 44, 2);

      // Rich organic dark loam (#3a2c20 in damp crevices -> #66503c on warm sunlit crumbles)
      const warmth = Math.max(0, Math.min(1, (damp - 0.32) * 1.45));
      const crumb = clod * 0.65 + grain * 0.35;

      let r = 56 + warmth * 26 + (crumb - 0.5) * 34;
      let g = 43 + warmth * 19 + (crumb - 0.5) * 26;
      let b = 31 + warmth * 12 + (crumb - 0.5) * 18;

      // Subtle dark humus pocket crevices
      const pocket = Math.max(0, Math.min(1, (0.36 - clod) / 0.22));
      r *= 1 - pocket * 0.35;
      g *= 1 - pocket * 0.35;
      b *= 1 - pocket * 0.35;

      const hVal = Math.round(Math.max(15, Math.min(245, 70 + clod * 120 + (grain - 0.5) * 60 - pocket * 45)));
      // Damp soil patches slightly less rough (0.76) vs dry aerated crumbs (0.96)
      const roughVal = Math.round(Math.max(192, Math.min(250, 214 + warmth * 24 + (grain - 0.5) * 18 - pocket * 16)));
      const aoVal = Math.round(Math.max(105, Math.min(250, 232 - pocket * 95 - (1 - crumb) * 28)));

      const idx = (py * size + px) * 4;
      colImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      colImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      colImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      colImg.data[idx + 3] = 255;

      hImg.data[idx] = hVal;
      hImg.data[idx + 1] = hVal;
      hImg.data[idx + 2] = hVal;
      hImg.data[idx + 3] = 255;

      rImg.data[idx] = roughVal;
      rImg.data[idx + 1] = roughVal;
      rImg.data[idx + 2] = roughVal;
      rImg.data[idx + 3] = 255;

      aoImg.data[idx] = aoVal;
      aoImg.data[idx + 1] = aoVal;
      aoImg.data[idx + 2] = aoVal;
      aoImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  // Scatter small organic bark mulch chips, warm earth pebbles & subtle moss specks (wrapped seamlessly)
  const rand = mulberry32(773399);
  const drawWrappedOval = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot: number,
  ) => {
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < -18 || px > size + 18 || py < -18 || py > size + 18) continue;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  };

  const mulchColors = [
    "rgba(74, 52, 35, 0.72)",
    "rgba(96, 70, 48, 0.65)",
    "rgba(52, 37, 25, 0.78)",
    "rgba(112, 86, 62, 0.52)",
    "rgba(64, 78, 38, 0.28)", // faint natural moss fleck
  ];

  for (let i = 0; i < 350; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 0.9 + rand() * 2.6;
    const ry = 0.5 + rand() * 1.3;
    const rot = rand() * Math.PI;
    colCtx.fillStyle = mulchColors[Math.floor(rand() * mulchColors.length)];
    drawWrappedOval(colCtx, cx, cy, rx, ry, rot);

    const hv = 158 + Math.floor(rand() * 82);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.5)`;
    drawWrappedOval(hCtx, cx, cy, rx, ry, rot);
  }

  const repeat = 2.2;
  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.anisotropy = 8;

  const normalMap = heightCanvasToNormalTexture(hCanvas, 2.3, repeat, repeat);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeat, repeat);
  roughnessMap.anisotropy = 8;

  const aoMap = new THREE.CanvasTexture(aoCanvas);
  aoMap.colorSpace = THREE.NoColorSpace;
  aoMap.wrapS = THREE.RepeatWrapping;
  aoMap.wrapT = THREE.RepeatWrapping;
  aoMap.repeat.set(repeat, repeat);
  aoMap.anisotropy = 4;

  cachedSoilPBR = { map, normalMap, roughnessMap, aoMap };
  return cachedSoilPBR;
}

/**
 * Classical Molded Carrara Marble Tree Planter Curb (LatheGeometry):
 * stepped ground plinth -> recessed scotia -> dado wall -> flaring ogee -> bullnose coping -> inner wall.
 * Matches the architectural profile of `EuropeanRoyalFountain` while comfortably housing the
 * 0.88m spreading peach-tree root flare inside its 2.12m inner diameter.
 */
export function createTreePlanterCurbGeometry(radialSegments = 48): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    // Stepped ground plinth anchored slightly below plaza (y = -0.01) to prevent any hairline light leak
    new THREE.Vector2(PLANTER_OUTER_RADIUS, -0.01),
    new THREE.Vector2(PLANTER_OUTER_RADIUS, 0.062),
    new THREE.Vector2(1.305, 0.082),
    // Recessed scotia & main cylindrical dado wall
    new THREE.Vector2(1.272, 0.102),
    new THREE.Vector2(1.262, 0.228),
    // Upper bead & flaring neck beneath coping
    new THREE.Vector2(1.298, 0.255),
    new THREE.Vector2(1.326, 0.286),
    // Sculpted bullnose coping rim
    new THREE.Vector2(1.322, 0.312),
    new THREE.Vector2(1.29, PLANTER_COPING_HEIGHT),
    new THREE.Vector2(1.1, PLANTER_COPING_HEIGHT),
    new THREE.Vector2(1.07, 0.312),
    new THREE.Vector2(PLANTER_INNER_RADIUS, 0.29),
    // Inner retaining wall descending cleanly below the recessed soil bed
    new THREE.Vector2(PLANTER_INNER_RADIUS, 0.14),
  ];

  const geo = new THREE.LatheGeometry(pts, radialSegments);

  // Remap UVs proportionally to real-world perimeter & profile arc length so marble veining never stretches
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * 2.5, uv.getY(i) * 0.55);
  }
  uv.needsUpdate = true;
  geo.setAttribute("uv1", uv.clone());

  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Recessed, gently mounded loamy earth bed sitting inside the circular marble tree planter.
 * Subtle organic surface relief + radial vertex AO darkening along the stone curb & trunk collar.
 */
export function createTreePlanterSoilGeometry(
  radialSegments = 36,
  rings = 8,
): THREE.BufferGeometry {
  const outerR = PLANTER_INNER_RADIUS + 0.018; // tucks 1.8cm into inner curb wall -> zero gap
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  // Center vertex (index 0)
  positions.push(0, PLANTER_SOIL_CENTER_Y, 0);
  uvs.push(0.5, 0.5);
  colors.push(0.76, 0.75, 0.74); // subtle root-collar AO

  for (let ri = 1; ri <= rings; ri++) {
    const frac = ri / rings;
    const r = outerR * frac;
    const baseY = getPlanterSoilHeightAtRadius(Math.min(r, PLANTER_INNER_RADIUS));

    // Gentle crevice AO near inner stone wall (frac -> 1) and near trunk collar (frac < 0.35)
    const wallAo = frac > 0.78 ? THREE.MathUtils.lerp(1.0, 0.72, (frac - 0.78) / 0.22) : 1.0;
    const trunkAo = frac < 0.42 ? THREE.MathUtils.lerp(0.76, 1.0, frac / 0.42) : 1.0;
    const shade = wallAo * trunkAo;

    for (let si = 0; si < radialSegments; si++) {
      const ang = (si / radialSegments) * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const x = cosA * r;
      const z = sinA * r;

      // Subtle organic soil undulation (damped to 0 right at the stone perimeter for clean contact)
      const rimDamp = 1 - Math.pow(frac, 3);
      const bump =
        (Math.sin(ang * 3.0 + r * 4.5) * 0.008 + Math.cos(ang * 5.0 - r * 6.2) * 0.005) * rimDamp;

      positions.push(x, baseY + bump, z);
      uvs.push(0.5 + (x / (outerR * 2)), 0.5 + (z / (outerR * 2)));
      colors.push(shade, shade, shade);
    }
  }

  // Center fan
  for (let si = 0; si < radialSegments; si++) {
    const next = (si + 1) % radialSegments;
    indices.push(0, 1 + next, 1 + si);
  }

  // Concentric rings (CCW looking down from +Y so normals point +Y)
  for (let ri = 1; ri < rings; ri++) {
    const ringStart = 1 + (ri - 1) * radialSegments;
    const nextRingStart = 1 + ri * radialSegments;
    for (let si = 0; si < radialSegments; si++) {
      const next = (si + 1) % radialSegments;
      const a = ringStart + si;
      const b = ringStart + next;
      const c = nextRingStart + si;
      const d = nextRingStart + next;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("uv1", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Low feathered soil/mulch collar mound for the 6 trees rooted inside the parterre meadow beds,
 * blending smoothly down below `PARTERRE_TURF_Y` (0.288m) at its outer skirt.
 */
export function createParterreTreeSoilMoundGeometry(
  radialSegments = 28,
  rings = 6,
): THREE.BufferGeometry {
  const outerR = 0.96;
  const centerY = PARTERRE_TURF_Y + 0.048;
  const edgeY = PARTERRE_TURF_Y - 0.012; // dips smoothly beneath turf plane -> zero hard seam
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  positions.push(0, centerY, 0);
  uvs.push(0.5, 0.5);
  colors.push(0.76, 0.75, 0.74);

  for (let ri = 1; ri <= rings; ri++) {
    const frac = ri / rings;
    const r = outerR * frac;
    const bell = 1 - frac * frac * (3 - 2 * frac);
    const baseY = edgeY + (centerY - edgeY) * bell;
    const shade = frac < 0.45 ? THREE.MathUtils.lerp(0.76, 0.96, frac / 0.45) : 0.96;

    for (let si = 0; si < radialSegments; si++) {
      const ang = (si / radialSegments) * Math.PI * 2;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const bump = Math.sin(ang * 4.0 + r * 5.0) * 0.006 * (1 - frac);
      positions.push(x, baseY + bump, z);
      uvs.push(0.5 + x / (outerR * 2), 0.5 + z / (outerR * 2));
      colors.push(shade, shade, shade);
    }
  }

  for (let si = 0; si < radialSegments; si++) {
    const next = (si + 1) % radialSegments;
    indices.push(0, 1 + next, 1 + si);
  }
  for (let ri = 1; ri < rings; ri++) {
    const ringStart = 1 + (ri - 1) * radialSegments;
    const nextRingStart = 1 + ri * radialSegments;
    for (let si = 0; si < radialSegments; si++) {
      const next = (si + 1) % radialSegments;
      indices.push(
        ringStart + si,
        ringStart + next,
        nextRingStart + next,
        ringStart + si,
        nextRingStart + next,
        nextRingStart + si,
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("uv1", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Computes the accurate local Y surface elevation (relative to `LOWER_PLAZA_Y`) for a fallen
 * peach blossom petal at world `(x, z)` so petals rest naturally on soil mounds, marble coping
 * rims, parterre turf, or courtyard tiles without clipping or floating.
 */
export function resolveGardenPetalPlacement(
  x: number,
  z: number,
  ownerTreeX: number,
  ownerTreeZ: number,
  ownerInParterre: boolean,
): { x: number; y: number; z: number } {
  // 1. Standalone circular marble tree planter
  if (!ownerInParterre) {
    const dx = x - ownerTreeX;
    const dz = z - ownerTreeZ;
    const r = Math.hypot(dx, dz);
    if (r < PLANTER_INNER_RADIUS - 0.04) {
      // Lift petals slightly in the grassy outer ring (0.62..1.00m) so they rest gracefully atop the low blades
      const grassRingLift = r >= 0.62 ? 0.036 : 0.0;
      return { x, y: getPlanterSoilHeightAtRadius(r) + 0.014 + grassRingLift, z };
    }
    // Avoid petals hovering on the curved beveled outer/inner slopes of the marble coping
    if (r < PLANTER_OUTER_RADIUS + 0.06) {
      const ang = Math.atan2(dz, dx);
      if (r >= 1.1 && r <= 1.28) {
        return { x, y: PLANTER_COPING_HEIGHT + 0.012, z };
      }
      // Gently nudge slope hits onto the plaza just outside the plinth
      const nudgedR = PLANTER_OUTER_RADIUS + 0.12 + (r % 0.18);
      return {
        x: ownerTreeX + Math.cos(ang) * nudgedR,
        y: 0.016,
        z: ownerTreeZ + Math.sin(ang) * nudgedR,
      };
    }
  }

  // 2. Check if petal falls onto any of the 6 parterre beds
  const halfW = PARTERRE_BED_WIDTH * 0.5;
  const halfD = PARTERRE_BED_DEPTH * 0.5;
  const innerHalfW = PARTERRE_INNER_WIDTH * 0.5;
  const innerHalfD = PARTERRE_INNER_DEPTH * 0.5;
  for (let i = 0; i < PARTERRE_BEDS.length; i++) {
    const [bx, bz] = PARTERRE_BEDS[i];
    const adx = Math.abs(x - bx);
    const adz = Math.abs(z - bz);
    if (adx <= halfW && adz <= halfD) {
      if (adx <= innerHalfW && adz <= innerHalfD) {
        // Near a parterre tree trunk, lift slightly onto its feathered soil collar
        if (ownerInParterre) {
          const rTree = Math.hypot(x - ownerTreeX, z - ownerTreeZ);
          if (rTree < 0.9) {
            const frac = rTree / 0.96;
            const bell = 1 - frac * frac * (3 - 2 * frac);
            const moundY = PARTERRE_TURF_Y - 0.012 + 0.06 * bell;
            return { x, y: Math.max(PARTERRE_TURF_Y + 0.016, moundY + 0.014), z };
          }
        }
        return { x, y: PARTERRE_TURF_Y + 0.02, z };
      }
      // Resting on the marble parterre curb border
      return { x, y: PARTERRE_CURB_HEIGHT + 0.012, z };
    }
  }

  // 3. Open Carrara marble courtyard plaza
  return { x, y: 0.016, z };
}

/**
 * Generates deterministic, low-profile 3D green grass rings hugging the inside of the 8 circular
 * marble tree planters while leaving the central loamy earth & spreading roots cleanly visible.
 */
export function generateTreePlanterGrassInstances(
  planterCenters: [number, number][],
  lowerPlazaY: number,
  qualityTier: "high" | "balanced",
): MeadowGrassInstanceData {
  const rand = mulberry32(604219);

  // Concentric organic rings: sparser low tufts near roots (0.50..0.64m) + lush trimmed collar near stone rim (0.66..0.97m)
  const ringSpecs =
    qualityTier === "high"
      ? [
          { rMin: 0.5, rMax: 0.62, count: 16, hMin: 0.28, hMax: 0.42 },
          { rMin: 0.63, rMax: 0.76, count: 28, hMin: 0.38, hMax: 0.56 },
          { rMin: 0.76, rMax: 0.89, count: 34, hMin: 0.44, hMax: 0.62 },
          { rMin: 0.88, rMax: 0.97, count: 36, hMin: 0.36, hMax: 0.5 },
        ]
      : [
          { rMin: 0.5, rMax: 0.62, count: 10, hMin: 0.28, hMax: 0.42 },
          { rMin: 0.63, rMax: 0.77, count: 18, hMin: 0.4, hMax: 0.56 },
          { rMin: 0.77, rMax: 0.9, count: 21, hMin: 0.44, hMax: 0.62 },
          { rMin: 0.89, rMax: 0.97, count: 22, hMin: 0.36, hMax: 0.5 },
        ];

  const perPlanter = ringSpecs.reduce((acc, s) => acc + s.count, 0);
  const maxTotal = planterCenters.length * perPlanter;
  const matrices = new Float32Array(maxTotal * 16);
  const colors = new Float32Array(maxTotal * 3);

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const cRich = new THREE.Color("#ffffff");
  const cSun = new THREE.Color("#f5ffd4");
  const cCool = new THREE.Color("#dff2d8");

  const widthBoost = qualityTier === "high" ? 1.0 : 1.24;
  let count = 0;

  planterCenters.forEach(([tx, tz], pIdx) => {
    ringSpecs.forEach((ring, rIdx) => {
      const step = (Math.PI * 2) / ring.count;
      const phase = pIdx * 0.83 + rIdx * 0.47;

      for (let i = 0; i < ring.count; i++) {
        // Organic gaps in the innermost root-collar ring so dark earth & roots breathe naturally
        if (rIdx === 0 && rand() < 0.24) continue;

        const ang = phase + (i + 0.15 + rand() * 0.7) * step;
        const r = ring.rMin + rand() * (ring.rMax - ring.rMin);
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);

        const wx = tx + cosA * r;
        const wz = tz + sinA * r;
        const wy = lowerPlazaY + getPlanterSoilHeightAtRadius(r);

        // Gently tilt outermost tufts slightly inward toward the trunk so blades frame the marble rim without clipping outside
        const rimFactor = Math.max(0, (r - 0.82) / 0.16);
        const inwardTilt = rimFactor * 0.18;
        const rotX = -sinA * inwardTilt + (rand() - 0.5) * 0.12;
        const rotZ = cosA * inwardTilt + (rand() - 0.5) * 0.12;

        const sx = (0.76 + rand() * 0.36) * widthBoost;
        const sz = (0.76 + rand() * 0.36) * widthBoost;
        const sy = ring.hMin + rand() * (ring.hMax - ring.hMin);

        dummy.position.set(wx, wy, wz);
        dummy.rotation.set(rotX, rand() * Math.PI * 2, rotZ);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        dummy.matrix.toArray(matrices, count * 16);

        // Fresh spring green variation + grounded AO near trunk roots & marble rim
        const sunWave = 0.5 + 0.5 * Math.sin(ang * 2.0 + pIdx * 1.7);
        if (sunWave > 0.65) {
          col.copy(cRich).lerp(cSun, (sunWave - 0.65) * 2.0);
        } else if (sunWave < 0.32) {
          col.copy(cCool);
        } else {
          col.copy(cRich);
        }

        const rootAo = r < 0.66 ? THREE.MathUtils.lerp(0.76, 1.0, (r - 0.48) / 0.18) : 1.0;
        const rimAo = r > 0.86 ? THREE.MathUtils.lerp(1.0, 0.84, (r - 0.86) / 0.12) : 1.0;
        const microShade = 0.92 + rand() * 0.14;
        col.multiplyScalar(rootAo * rimAo * microShade);

        colors[count * 3] = col.r;
        colors[count * 3 + 1] = col.g;
        colors[count * 3 + 2] = col.b;
        count++;
      }
    });
  });

  return {
    matrices: matrices.subarray(0, count * 16),
    colors: colors.subarray(0, count * 3),
    count,
  };
}
