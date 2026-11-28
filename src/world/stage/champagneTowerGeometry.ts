import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * High-precision procedural 3D geometry builder for the Royal 55-Glass Champagne Tower:
 *  - Draped 128-segment satin silk round pedestal tablecloth with deep organic folds & baked AO
 *  - Beveled mirrored crystal tabletop + champagne-gold rim + raised crystal plinth
 *  - Tall, slender double-walled Champagne Coupe glass (LatheGeometry, 32 radial segments)
 *  - Curved meniscus champagne liquid matching the coupe interior
 *  - Authentic sculpted Champagne bottle with punted base, gold neck foil, crest label & 3D satin bow
 *  - Continuous arched pouring stream + tier overflow cascade streams
 */

export const TOWER_TABLE_HEIGHT = 1.08;
export const TOWER_TABLE_RADIUS = 1.06;
export const TOWER_MIRROR_TOP_Y = 1.125;
export const TOWER_PLINTH_TOP_Y = 1.165;

// Tall, graceful 5-tier 55-glass pyramid (5x5 + 4x4 + 3x3 + 2x2 + 1x1 = 55)
export const COUPE_GLASS_HEIGHT = 0.265;
export const COUPE_SPACING = 0.204;

export interface CoupeGlassSlot {
  x: number;
  y: number;
  z: number;
  tier: number; // 0 = bottom (5x5), 4 = peak (1x1)
}

function mergeSafe(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const count = g.getAttribute("position").count;
    if (!g.getAttribute("uv")) {
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!g.getAttribute("color")) {
      const cols = new Float32Array(count * 3);
      cols.fill(1.0);
      g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    }
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  parts.forEach((p) => p.dispose());
  normalized.forEach((n) => n.dispose());
  if (!merged) {
    throw new Error("[champagneTowerGeometry] mergeGeometries returned null");
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Generates exact 3D coordinates for all 55 Champagne Coupe glasses arranged in 5 pyramid tiers.
 * Each upper glass foot rests squarely across the 4 rims beneath it (zero floating/clipping).
 */
export function build55CoupeSlots(): CoupeGlassSlot[] {
  const slots: CoupeGlassSlot[] = [];
  for (let tier = 0; tier < 5; tier++) {
    const grid = 5 - tier;
    const half = ((grid - 1) * COUPE_SPACING) / 2;
    const y = TOWER_PLINTH_TOP_Y + tier * COUPE_GLASS_HEIGHT;
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        slots.push({
          x: -half + r * COUPE_SPACING,
          y,
          z: -half + c * COUPE_SPACING,
          tier,
        });
      }
    }
  }
  return slots;
}

/**
 * Sculpted 128-segment flowing liquid-silk satin tablecloth tailored for the tall ceremony tower table.
 */
function createTowerTableclothGeometry(): THREE.BufferGeometry {
  const radSegs = 128;
  const rings: { r: number; y: number; foldWeight: number; uvRad: number }[] = [
    { r: 0.0, y: TOWER_TABLE_HEIGHT, foldWeight: 0, uvRad: 0.0 },
    { r: 0.55, y: TOWER_TABLE_HEIGHT, foldWeight: 0, uvRad: 0.25 },
    { r: TOWER_TABLE_RADIUS - 0.03, y: TOWER_TABLE_HEIGHT, foldWeight: 0, uvRad: 0.48 },
    { r: TOWER_TABLE_RADIUS, y: TOWER_TABLE_HEIGHT - 0.015, foldWeight: 0.05, uvRad: 0.5 },
    { r: TOWER_TABLE_RADIUS + 0.016, y: TOWER_TABLE_HEIGHT - 0.048, foldWeight: 0.18, uvRad: 0.54 },
  ];

  const skirtSteps = 22;
  for (let i = 1; i <= skirtSteps; i++) {
    const t = i / skirtSteps;
    const y = THREE.MathUtils.lerp(TOWER_TABLE_HEIGHT - 0.048, 0.008, t);
    const r = THREE.MathUtils.lerp(TOWER_TABLE_RADIUS + 0.016, TOWER_TABLE_RADIUS + 0.115, Math.pow(t, 0.86));
    const foldWeight = 0.18 + 0.82 * Math.pow(t, 0.7);
    const uvRad = 0.54 + t * 0.44;
    rings.push({ r, y, foldWeight, uvRad });
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const stride = radSegs + 1;

  rings.forEach((ring, rIdx) => {
    const tDrop = Math.max(0, (TOWER_TABLE_HEIGHT - ring.y) / TOWER_TABLE_HEIGHT);
    const isBottomHem = rIdx === rings.length - 1;
    for (let j = 0; j <= radSegs; j++) {
      const ang = (j / radSegs) * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);

      const rawWave =
        0.52 * Math.sin(ang * 20.0 + 0.2) +
        0.31 * Math.cos(ang * 31.0 - tDrop * 0.65) +
        0.17 * Math.sin(ang * 12.0 + 1.05);
      const wave = Math.sign(rawWave) * Math.pow(Math.abs(rawWave), 0.84);
      const finalR = ring.r + ring.foldWeight * 0.072 * wave;
      const finalY = ring.y + (isBottomHem ? Math.max(0, wave) * 0.016 : 0);

      positions.push(cosA * finalR, finalY, sinA * finalR);
      uvs.push(0.5 + cosA * ring.uvRad, 0.5 + sinA * ring.uvRad);

      let ao = 1.0;
      if (ring.y < TOWER_TABLE_HEIGHT - 0.016) {
        const valleyDark = Math.max(0, -wave) * ring.foldWeight * 0.34;
        const crestBoost = Math.max(0, wave) * ring.foldWeight * 0.06;
        const rimShadow = Math.exp(-Math.pow((tDrop - 0.04) / 0.055, 2)) * 0.1;
        const hemShadow = Math.pow(tDrop, 2.2) * 0.12;
        ao = 1.0 + crestBoost - valleyDark - rimShadow - hemShadow;
      }
      ao = THREE.MathUtils.clamp(ao, 0.62, 1.05);
      colors.push(ao, ao * (0.992 + 0.008 * ao), ao * (0.985 + 0.015 * ao));
    }
  });

  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Tall, graceful double-walled Lead-Crystal Champagne Coupe Glass (H = 0.265m, R_rim = 0.100m).
 * Includes flared circular foot, slender stem with subtle knop collar, wide U-bowl & rounded lip.
 */
function createCoupeGlassGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    // Flat circular crystal foot bottom -> outer beveled foot edge
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.056, 0.0045),
    new THREE.Vector2(0.046, 0.0095),
    new THREE.Vector2(0.016, 0.017),
    // Razor-slender crystal stem rising cleanly to subtle decorative knop
    new THREE.Vector2(0.0072, 0.032),
    new THREE.Vector2(0.0062, 0.135),
    new THREE.Vector2(0.0078, 0.152),
    new THREE.Vector2(0.0115, 0.16),
    new THREE.Vector2(0.0095, 0.167),
    // Wide graceful shallow Champagne Coupe outer curve
    new THREE.Vector2(0.034, 0.175),
    new THREE.Vector2(0.068, 0.192),
    new THREE.Vector2(0.089, 0.218),
    new THREE.Vector2(0.098, 0.244),
    new THREE.Vector2(0.100, COUPE_GLASS_HEIGHT - 0.002),
    // Smooth rounded glass rim lip (real wall thickness!)
    new THREE.Vector2(0.0985, COUPE_GLASS_HEIGHT),
    new THREE.Vector2(0.0962, COUPE_GLASS_HEIGHT - 0.002),
    // Inner bowl cavity descending smoothly to bowl base
    new THREE.Vector2(0.094, 0.244),
    new THREE.Vector2(0.084, 0.219),
    new THREE.Vector2(0.063, 0.196),
    new THREE.Vector2(0.028, 0.181),
    new THREE.Vector2(0.001, 0.177),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Curved meniscus rosé champagne liquid sitting cleanly inside the sculpted coupe bowl.
 */
function createCoupeLiquidGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.180),
    new THREE.Vector2(0.028, 0.184),
    new THREE.Vector2(0.061, 0.198),
    new THREE.Vector2(0.082, 0.221),
    new THREE.Vector2(0.091, 0.243),
    // Slight capillary meniscus rise right along the crystal glass wall
    new THREE.Vector2(0.092, 0.248),
    new THREE.Vector2(0.082, 0.244),
    new THREE.Vector2(0.001, 0.243),
  ];
  const geo = new THREE.LatheGeometry(pts, 26);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Authentic sculpted 0.38m Champagne bottle (punted base, plump tapered shoulder, slim neck, lip ring)
 * + embossed gold foil capsule + curved crest label + sculpted 3D red-gold satin neck ribbon bow.
 */
function createChampagneBottleGeometries() {
  // Bottle origin at center of body so tilting around pivot feels natural; mouth at y = +0.21
  const bottlePts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.155), // Punted concave bottom center
    new THREE.Vector2(0.032, -0.17),
    new THREE.Vector2(0.052, -0.17),
    new THREE.Vector2(0.055, -0.156),
    new THREE.Vector2(0.055, -0.005),
    new THREE.Vector2(0.050, 0.045),
    new THREE.Vector2(0.037, 0.092),
    new THREE.Vector2(0.023, 0.138),
    new THREE.Vector2(0.0185, 0.185),
    new THREE.Vector2(0.0225, 0.197), // Champagne collar ring
    new THREE.Vector2(0.0215, 0.207),
    new THREE.Vector2(0.0165, 0.212),
    new THREE.Vector2(0.012, 0.212),
    new THREE.Vector2(0.011, 0.198),
  ];
  const bottleGlass = new THREE.LatheGeometry(bottlePts, 28);
  bottleGlass.computeVertexNormals();

  // Embossed gold neck foil sleeve hugging upper shoulder & neck
  const foilPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0395, 0.085),
    new THREE.Vector2(0.0245, 0.136),
    new THREE.Vector2(0.0198, 0.186),
    new THREE.Vector2(0.0232, 0.196),
    new THREE.Vector2(0.0192, 0.199),
  ];
  const bottleFoil = new THREE.LatheGeometry(foilPts, 24);
  bottleFoil.computeVertexNormals();

  // Front crest label wrap
  const bottleLabel = new THREE.CylinderGeometry(0.0562, 0.0562, 0.105, 24, 1, true, -Math.PI * 0.48, Math.PI * 0.96);
  bottleLabel.translate(0, -0.068, 0);

  // Sculpted 3D Red Satin Ribbon Collar + Bow Loops + Fluttering Tails (inspired by Mipec Palace!)
  const ribbonParts: THREE.BufferGeometry[] = [];
  const collar = new THREE.TorusGeometry(0.0255, 0.006, 10, 24);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, 0.138, 0);
  ribbonParts.push(collar);

  const knot = new THREE.SphereGeometry(0.013, 10, 8);
  knot.scale(1.1, 0.85, 0.85);
  knot.translate(0, 0.138, 0.028);
  ribbonParts.push(knot);

  [-1, 1].forEach((side) => {
    const loopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.14, 0.028),
      new THREE.Vector3(side * 0.042, 0.164, 0.044),
      new THREE.Vector3(side * 0.058, 0.138, 0.036),
      new THREE.Vector3(side * 0.036, 0.114, 0.032),
      new THREE.Vector3(0, 0.136, 0.028),
    ]);
    const loop = new THREE.TubeGeometry(loopCurve, 16, 0.0075, 8, false);
    loop.scale(1, 1, 0.65);
    ribbonParts.push(loop);

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.006, 0.132, 0.03),
      new THREE.Vector3(side * 0.028, 0.095, 0.044),
      new THREE.Vector3(side * 0.046, 0.052, 0.052),
    ]);
    const tail = new THREE.TubeGeometry(tailCurve, 10, 0.0055, 6, false);
    tail.scale(1, 1, 0.45);
    ribbonParts.push(tail);
  });

  const bottleRibbon = mergeSafe(ribbonParts);

  return { bottleGlass, bottleFoil, bottleLabel, bottleRibbon };
}

export function createChampagneTowerGeometries() {
  const tableclothGeo = createTowerTableclothGeometry();

  // Beveled Mirrored Crystal Tabletop Slab (y = 1.08..1.125)
  const mirrorPts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, TOWER_TABLE_HEIGHT),
    new THREE.Vector2(TOWER_TABLE_RADIUS + 0.02, TOWER_TABLE_HEIGHT),
    new THREE.Vector2(TOWER_TABLE_RADIUS + 0.045, TOWER_TABLE_HEIGHT + 0.014),
    new THREE.Vector2(TOWER_TABLE_RADIUS + 0.045, TOWER_MIRROR_TOP_Y - 0.008),
    new THREE.Vector2(TOWER_TABLE_RADIUS + 0.028, TOWER_MIRROR_TOP_Y),
    new THREE.Vector2(0.001, TOWER_MIRROR_TOP_Y),
  ];
  const mirrorTopGeo = new THREE.LatheGeometry(mirrorPts, 64);
  mirrorTopGeo.computeVertexNormals();

  // Sculpted Champagne-Gold Beaded Rim around Mirror Edge
  const goldRimGeo = new THREE.TorusGeometry(TOWER_TABLE_RADIUS + 0.046, 0.011, 12, 64);
  goldRimGeo.rotateX(Math.PI / 2);
  goldRimGeo.translate(0, TOWER_MIRROR_TOP_Y - 0.012, 0);

  // Beveled Illuminated Crystal Riser Plinth under the 5x5 base tier (y = 1.125..1.165)
  const plinthPts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, TOWER_MIRROR_TOP_Y),
    new THREE.Vector2(0.79, TOWER_MIRROR_TOP_Y),
    new THREE.Vector2(0.77, TOWER_PLINTH_TOP_Y - 0.006),
    new THREE.Vector2(0.755, TOWER_PLINTH_TOP_Y),
    new THREE.Vector2(0.001, TOWER_PLINTH_TOP_Y),
  ];
  const crystalPlinthGeo = new THREE.LatheGeometry(plinthPts, 48);
  crystalPlinthGeo.computeVertexNormals();

  const coupeGlassGeo = createCoupeGlassGeometry();
  const coupeLiquidGeo = createCoupeLiquidGeometry();
  const bottle = createChampagneBottleGeometries();

  // Continuous parabolic champagne pouring stream from tilted bottle mouth (-0.11, 2.71, 0.0) into peak coupe (0, 2.45, 0)
  const pourCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.125, 2.715, 0.0),
    new THREE.Vector3(-0.045, 2.665, 0.0),
    new THREE.Vector3(-0.008, 2.57, 0.0),
    new THREE.Vector3(0.0, 2.435, 0.0),
  ]);
  const pourStreamGeo = new THREE.TubeGeometry(pourCurve, 22, 0.0095, 10, false);

  // 4 Delicate Rosé Champagne Overflow Rivulets spilling from Peak Glass (Tier 4) into Tier 3 Coupes
  const overflowParts: THREE.BufferGeometry[] = [];
  const overflowDirs: [number, number][] = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  overflowDirs.forEach(([sx, sz]) => {
    const rimX = sx * 0.068;
    const rimZ = sz * 0.068;
    const targetX = sx * (COUPE_SPACING * 0.45);
    const targetZ = sz * (COUPE_SPACING * 0.45);
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rimX, TOWER_PLINTH_TOP_Y + 4 * COUPE_GLASS_HEIGHT + 0.262, rimZ),
      new THREE.Vector3(rimX * 1.16, TOWER_PLINTH_TOP_Y + 4 * COUPE_GLASS_HEIGHT + 0.242, rimZ * 1.16),
      new THREE.Vector3(targetX, TOWER_PLINTH_TOP_Y + 3 * COUPE_GLASS_HEIGHT + 0.245, targetZ),
    ]);
    overflowParts.push(new THREE.TubeGeometry(c, 12, 0.0042, 6, false));
  });
  const overflowStreamsGeo = mergeSafe(overflowParts);

  return {
    tableclothGeo,
    mirrorTopGeo,
    goldRimGeo,
    crystalPlinthGeo,
    coupeGlassGeo,
    coupeLiquidGeo,
    pourStreamGeo,
    overflowStreamsGeo,
    ...bottle,
  };
}

let cachedChampagneLabelTex: THREE.CanvasTexture | null = null;

/**
 * Royal vintage Champagne bottle crest label texture (256x256).
 */
export function getChampagneBottleLabelTexture(): THREE.CanvasTexture {
  if (cachedChampagneLabelTex) return cachedChampagneLabelTex;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#faf3e3";
  ctx.fillRect(0, 0, 256, 256);

  // Double gold foil border
  ctx.strokeStyle = "#c89b3c";
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 232, 232);
  ctx.strokeStyle = "#9d7424";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 208, 208);

  // Royal crest crown
  ctx.fillStyle = "#c89b3c";
  ctx.beginPath();
  ctx.arc(128, 74, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#faf3e3";
  ctx.font = "bold 18px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("H&M", 128, 80);

  ctx.fillStyle = "#4b2e19";
  ctx.font = "bold 20px Georgia, serif";
  ctx.fillText("CHAMPAGNE", 128, 134);
  ctx.fillStyle = "#a33352";
  ctx.font = "italic 16px Georgia, serif";
  ctx.fillText("Rosé Impérial", 128, 162);
  ctx.fillStyle = "#8a6d3b";
  ctx.font = "13px Georgia, serif";
  ctx.fillText("GRAND CRU • 2026", 128, 196);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  cachedChampagneLabelTex = tex;
  return tex;
}
