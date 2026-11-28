/**
 * Generates self-contained, photorealistic Khronos glTF 2.0 binary (.glb) 3D botanical models
 * into `public/models/` WITH EMBEDDED PBR TEXTURES (BaseColor+Alpha PNG, OpenGL Normal JPG,
 * MetallicRoughness+AO JPG):
 *  - blossom-tree-a.glb & blossom-tree-b.glb (Poly Haven CC0 `sakura_bark` PBR + Dichotomous
 *    Y-Forking 3D Wood + Multi-Angle 3D Curved Botanical Cherry Blossom, Serrated Leaf,
 *    Pastel-Blue Hydrangea & Weeping Raceme Shells)
 *  - floral-clump-a.glb & floral-clump-b.glb (Multi-Tiered 3D Domed David Austin Ivory Roses,
 *    3D Hemispherical Sky-Blue Hydrangeas, Crossed 3D Baby's Breath & Rosebud Sprigs,
 *    and V-Creased 3D Compound Rose Leaves)
 *  - ceiling-floral-cloud.glb (Suspended 3D Rose & Hydrangea Cloud + 3D Weeping Floral Garlands)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";

THREE.ColorManagement.enabled = true;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROCESSED_DIR = path.resolve(__dirname, "assets/processed");
const OUT_DIR = path.resolve(__dirname, "../public/models");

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

const _vP = new THREE.Vector3();
const _vN = new THREE.Vector3();
const _vRad = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _normMat = new THREE.Matrix3();
const _upY = new THREE.Vector3(0, 1, 0);
const _upZ = new THREE.Vector3(0, 0, 1);

// ============================================================================
// UV QUADRANTS IN glTF 2.0 SPACE (V = 0.0 AT TOP, V = 1.0 AT BOTTOM)
// ============================================================================

// Tree Atlas (`tree-atlas-color.png` - retained for ceiling floral cloud weeping garlands):
const TREE_UV = {
  // Top-Left: White cherry blossom twig cluster (twig stem at bottom v=0.490, outer blossoms at top v=0.010)
  BLOSSOM_SPRIG: { u0: 0.01, u1: 0.49, vBase: 0.49, vTip: 0.01 },
  // Top-Right: Fresh emerald serrated cherry leaf branchlet (stem at bottom v=0.490, leaf apex at top v=0.010)
  LEAF_SPRIG: { u0: 0.51, u1: 0.99, vBase: 0.49, vTip: 0.01 },
  // Bottom-Left: Pastel sky-blue & ivory hydrangea cluster with green leaves
  BLUE_HYDRANGEA: { u0: 0.01, u1: 0.49, vTop: 0.51, vBot: 0.99 },
  // Bottom-Right: Weeping wisteria/cherry hanging raceme (top attachment at v=0.510, hanging tip at v=0.990!)
  WEEPING_RACEME: { u0: 0.51, u1: 0.99, vAttachTop: 0.51, vHangTip: 0.99 },
};

// Somei-Yoshino Sakura & Spring-Leaf Volumetric Cloud Atlas (`sakura-cloud-atlas-color.png`):
const SAKURA_CLOUD_UV = {
  // Top-Left: Dense full-bloom Somei-Yoshino snowy blush-pink bouquet with vivid rose center & golden stamens
  BLOOM_FULL: { u0: 0.01, u1: 0.49, vBase: 0.49, vTip: 0.01 },
  // Top-Right: Graceful sakura blossom & fresh spring cherry leaf branchlet
  LEAF_MIX: { u0: 0.51, u1: 0.99, vBase: 0.49, vTip: 0.01 },
  // Bottom-Left: Plump face-on cloud puff of overlapping Somei-Yoshino blossoms + delicate leaf tips
  CLOUD_PUFF: { u0: 0.01, u1: 0.49, v0: 0.51, v1: 0.99 },
  // Bottom-Right: Graceful draping sakura blossom & spring leaf spray (top attach -> hanging tip)
  DRAPING_SPRAY: { u0: 0.51, u1: 0.99, vAttachTop: 0.51, vHangTip: 0.99 },
};

// Multi-Rose & Pastel-Blue Hydrangea 4x2 Specimen Atlas (`floral-atlas-color.png`, 2048x1024, ZERO Baby's Breath!):
// Row 0: [0: Ivory David Austin Rose | 1: Sky-Blue Hydrangea | 2: Blush Pink Rose | 3: Peach-Apricot Juliet Rose]
// Row 1: [0: Dusty Rose-Pink Rose    | 1: Pearl-White Rose   | 2: Rose Leaf Stem | 3: Soft Cream-Pink Rose]
function floralCell(col, row, inset = 0.018) {
  return {
    u0: (col + inset) * 0.25,
    u1: (col + 1 - inset) * 0.25,
    v0: (row + inset) * 0.5,
    v1: (row + 1 - inset) * 0.5,
  };
}

const FLORAL_UV = {
  IVORY_ROSE: { full: floralCell(0, 0, 0.016), heart: floralCell(0, 0, 0.176) },
  BLUSH_ROSE: { full: floralCell(2, 0, 0.016), heart: floralCell(2, 0, 0.175) },
  PEACH_ROSE: { full: floralCell(3, 0, 0.016), heart: floralCell(3, 0, 0.175) },
  DUSTY_ROSE: { full: floralCell(0, 1, 0.016), heart: floralCell(0, 1, 0.175) },
  WHITE_ROSE: { full: floralCell(1, 1, 0.016), heart: floralCell(1, 1, 0.175) },
  CREAM_PINK_ROSE: { full: floralCell(3, 1, 0.016), heart: floralCell(3, 1, 0.175) },
  // Top-Row Col 1: Lush Pastel Sky-Blue Hydrangea mophead + green leaves
  HYDRA_FULL: floralCell(1, 0, 0.016),
  // Inner blue hydrangea florets only (for 3D crossed side-lobes)
  HYDRA_INNER: floralCell(1, 0, 0.156),
  // Bottom-Row Col 2: 5-leaflet serrated emerald rose leaf stem (petiole at vBase=0.992 -> apex at vTip=0.508)
  ROSE_LEAF_STEM: { u0: 0.504, u1: 0.746, vBase: 0.992, vTip: 0.508 },
};

const ROSE_VARIETY_LIST = [
  FLORAL_UV.BLUSH_ROSE,
  FLORAL_UV.IVORY_ROSE,
  FLORAL_UV.PEACH_ROSE,
  FLORAL_UV.DUSTY_ROSE,
  FLORAL_UV.WHITE_ROSE,
  FLORAL_UV.CREAM_PINK_ROSE,
];

// ============================================================================
// GEOMETRY PRIMITIVES
// ============================================================================

/**
 * Appends a sinuous, organically tapered 3D limb along a Catmull-Rom curve
 * with flared branch collars and seamless `sakura_bark` UV coordinates.
 */
function appendTaperedLimb(
  part,
  points,
  rStart,
  rEnd,
  tubularSegs,
  radialSegs,
  uRepeat,
  vScale,
  colBase,
  colTip,
  flareBase = false,
  barkSculpt = 0.035,
  knotSeed = 0,
) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const baseVertex = part.positions.length / 3;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);

    let radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.8));
    if (flareBase && t < 0.24) {
      const f = 1 - t / 0.24;
      radius *= 1 + f * f * 0.48;
    }

    const N = frames.normals[i];
    const B = frames.binormals[i];
    const ringCol = lerpRGB(colBase, colTip, t);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Sculpted organic helical bark furrows + optional burl knot swell + root buttress fluting
      let flute =
        flareBase && t < 0.34
          ? 1 + Math.sin(theta * 6.0 + t * 2.5) * 0.16 * (1 - t / 0.34) + Math.sin(theta * 3.0 + t * 4.5) * barkSculpt
          : 1 +
            Math.sin(theta * 4.0 + t * 5.2 + knotSeed) * barkSculpt +
            Math.cos(theta * 7.0 - t * 8.4 + knotSeed * 1.7) * barkSculpt * 0.45;

      if (knotSeed > 0) {
        // Subtle organic wood burl / branch-scar knot on mature trunks & boughs
        const dt1 = (t - 0.42) * 7.5;
        const da1 = Math.sin((theta - knotSeed) * 0.5);
        const knot1 = Math.exp(-(dt1 * dt1 + da1 * da1 * 12.0)) * 0.16;
        const dt2 = (t - 0.72) * 8.0;
        const da2 = Math.sin((theta - knotSeed * 2.3 + 2.1) * 0.5);
        const knot2 = Math.exp(-(dt2 * dt2 + da2 * da2 * 14.0)) * 0.12;
        flute += knot1 + knot2;
      }

      n.set(
        cosT * N.x + sinT * B.x,
        cosT * N.y + sinT * B.y,
        cosT * N.z + sinT * B.z,
      ).normalize();

      const rFinal = radius * flute;
      // Slight crevice AO darkening inside deep bark flutes for 3D relief
      const barkShade = THREE.MathUtils.clamp(0.92 + (flute - 1.0) * 0.65, 0.82, 1.08);
      part.positions.push(p.x + n.x * rFinal, p.y + n.y * rFinal, p.z + n.z * rFinal);
      part.normals.push(n.x, n.y, n.z);
      part.uvs.push(u * uRepeat, t * vScale);
      part.colors.push(ringCol[0] * barkShade, ringCol[1] * barkShade, ringCol[2] * barkShade);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = baseVertex + i * stride + j;
      const b = baseVertex + (i + 1) * stride + j;
      const c = baseVertex + (i + 1) * stride + (j + 1);
      const d = baseVertex + i * stride + (j + 1);
      part.indices.push(a, b, d, b, c, d);
    }
  }
}

/**
 * Appends a curved, V-creased & parabolically arched 3D botanical sprig shell (`segX x segY` grid)
 * growing outward from `anchor` (where `ty = 0` is pinned directly to the stem/branch!).
 */
function appendCurvedBotanicalSprig(
  part,
  anchor,
  growDir,
  upHint,
  width,
  length,
  archDrop,
  vFoldDepth,
  cupCurve,
  rollAngle,
  uvBox,
  flipU,
  tintRGB,
  softNormalOrigin,
  softNormalBlend = 0.65,
  segX = 3,
  segY = 3,
) {
  const zAxis = growDir.clone().normalize();
  let xAxis = new THREE.Vector3().crossVectors(upHint, zAxis);
  if (xAxis.lengthSq() < 1e-5) xAxis.crossVectors(_upZ, zAxis);
  xAxis.normalize();
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();

  if (rollAngle !== 0) {
    const qRoll = new THREE.Quaternion().setFromAxisAngle(zAxis, rollAngle);
    xAxis.applyQuaternion(qRoll);
    yAxis.applyQuaternion(qRoll);
  }

  _mat4.makeBasis(xAxis, yAxis, zAxis).setPosition(anchor);
  _normMat.getNormalMatrix(_mat4);

  const baseIdx = part.positions.length / 3;

  for (let iy = 0; iy <= segY; iy++) {
    const ty = iy / segY; // 0 at stem attachment, 1 at outer tip
    const lz = ty * length;
    const vTex = THREE.MathUtils.lerp(uvBox.vBase, uvBox.vTip, ty);

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX; // 0..1 across width
      const nx = tx * 2 - 1; // -1..+1
      const lx = nx * width * 0.5;

      // Combine V-crease fold + concave/convex transverse cup + natural longitudinal gravity arch
      const ly =
        Math.abs(nx) * vFoldDepth +
        (1 - nx * nx) * cupCurve * Math.sin(ty * Math.PI) -
        ty * ty * archDrop;

      _vP.set(lx, ly, lz).applyMatrix4(_mat4);

      // Analytical smooth local normal
      const dYdX = (nx >= 0 ? 1 : -1) * (vFoldDepth / Math.max(0.05, width * 0.5)) - 2 * nx * cupCurve;
      const dYdZ = (2 * ty * archDrop) / Math.max(0.05, length);
      _vN.set(-dYdX * 0.45, 1.0, dYdZ * 0.55).applyMatrix3(_normMat).normalize();

      if (softNormalOrigin && softNormalBlend > 0) {
        _vRad.subVectors(_vP, softNormalOrigin);
        if (_vRad.lengthSq() > 1e-6) {
          _vRad.normalize();
          _vN.lerp(_vRad, softNormalBlend).normalize();
        }
      }

      const uRaw = flipU ? 1 - tx : tx;
      const uTex = THREE.MathUtils.lerp(uvBox.u0, uvBox.u1, uRaw);

      part.positions.push(_vP.x, _vP.y, _vP.z);
      part.normals.push(_vN.x, _vN.y, _vN.z);
      part.uvs.push(uTex, vTex);
      part.colors.push(tintRGB[0], tintRGB[1], tintRGB[2]);
    }
  }

  const stride = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = baseIdx + iy * stride + ix;
      const b = baseIdx + (iy + 1) * stride + ix;
      const c = baseIdx + (iy + 1) * stride + (ix + 1);
      const d = baseIdx + iy * stride + (ix + 1);
      part.indices.push(a, c, b, a, d, c);
    }
  }
}

/**
 * Appends a 3D hemispherical / parabolic domed floral cap (`seg x seg` grid) centered at `center`
 * and oriented along `aimDir` — used for full 3D English Roses and 3D Hydrangea Mopheads.
 */
function append3DDomedCap(
  part,
  center,
  aimDir,
  diameter,
  domeHeight,
  rimCupLift,
  spinAngle,
  uvRect,
  tintRGB,
  seg = 4,
) {
  const yAxis = aimDir.clone().normalize();
  let xAxis = new THREE.Vector3().crossVectors(_upY, yAxis);
  if (xAxis.lengthSq() < 1e-5) xAxis.crossVectors(_upZ, yAxis);
  xAxis.normalize();
  const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();

  if (spinAngle !== 0) {
    const qSpin = new THREE.Quaternion().setFromAxisAngle(yAxis, spinAngle);
    xAxis.applyQuaternion(qSpin);
    zAxis.applyQuaternion(qSpin);
  }

  _mat4.makeBasis(xAxis, yAxis, zAxis).setPosition(center);
  const sphereOrigin = center.clone().addScaledVector(yAxis, -diameter * 0.36);

  const baseIdx = part.positions.length / 3;
  const half = diameter * 0.5;

  for (let iz = 0; iz <= seg; iz++) {
    const tz = iz / seg;
    const nz = tz * 2 - 1;
    const vTex = THREE.MathUtils.lerp(uvRect.v0, uvRect.v1, tz);

    for (let ix = 0; ix <= seg; ix++) {
      const tx = ix / seg;
      const nx = tx * 2 - 1;
      const r2 = Math.min(1.35, nx * nx + nz * nz);

      // Smooth 3D spherical dome crown + subtle upward-cupped petal collar near rim
      const ly = Math.max(0, 1 - r2 * 0.85) * domeHeight + Math.pow(r2, 1.4) * rimCupLift;
      _vP.set(nx * half, ly, nz * half).applyMatrix4(_mat4);

      _vN.subVectors(_vP, sphereOrigin).normalize();

      const uTex = THREE.MathUtils.lerp(uvRect.u0, uvRect.u1, tx);
      part.positions.push(_vP.x, _vP.y, _vP.z);
      part.normals.push(_vN.x, _vN.y, _vN.z);
      part.uvs.push(uTex, vTex);
      part.colors.push(tintRGB[0], tintRGB[1], tintRGB[2]);
    }
  }

  const stride = seg + 1;
  for (let iz = 0; iz < seg; iz++) {
    for (let ix = 0; ix < seg; ix++) {
      const a = baseIdx + iz * stride + ix;
      const b = baseIdx + (iz + 1) * stride + ix;
      const c = baseIdx + (iz + 1) * stride + (ix + 1);
      const d = baseIdx + iz * stride + (ix + 1);
      part.indices.push(a, b, c, a, c, d);
    }
  }
}

/**
 * Appends a Multi-Tiered Sculpted 3D Luxury Garden Rose:
 *  1) Outer cupped rose & serrated-leaf base bowl (high-detail 5x5 curved mesh)
 *  2) Elevated inner velvet rose-heart 3D dome (real sculpted rosette depth & parallax!)
 *  3) 2 crossed oblique 3D side-profile petal collars (full 3D silhouette even at 0° side view!)
 */
function append3DPhotorealisticRose(
  part,
  center,
  aimDir,
  diameter,
  spin,
  tintRGB,
  roseUV = FLORAL_UV.IVORY_ROSE,
) {
  const up = aimDir.clone().normalize();

  // 1. Full outer rose + serrated green base leaves bowl
  append3DDomedCap(
    part,
    center,
    up,
    diameter,
    diameter * 0.27,
    diameter * 0.055,
    spin,
    roseUV.full,
    tintRGB,
    5,
  );

  // 2. Raised inner velvet rose-heart dome (pure petals cropped cleanly inside leaves)
  const heartPos = center.clone().addScaledVector(up, diameter * 0.14);
  append3DDomedCap(
    part,
    heartPos,
    up,
    diameter * 0.72,
    diameter * 0.26,
    diameter * 0.045,
    spin + 0.58,
    roseUV.heart,
    tintRGB,
    4,
  );

  // 3. Crossed 3D side-cupped petal collars so side angles see lush vertical rose fullness
  let right = new THREE.Vector3().crossVectors(_upY, up);
  if (right.lengthSq() < 1e-5) right.crossVectors(_upZ, up);
  right.normalize();
  const fwd = new THREE.Vector3().crossVectors(up, right).normalize();

  for (let k = 0; k < 2; k++) {
    const a = spin + k * (Math.PI * 0.52);
    const sideDir = new THREE.Vector3()
      .addScaledVector(right, Math.cos(a) * 0.62)
      .addScaledVector(fwd, Math.sin(a) * 0.62)
      .addScaledVector(up, 0.78)
      .normalize();
    const sidePos = center.clone().addScaledVector(up, diameter * 0.08);
    append3DDomedCap(
      part,
      sidePos,
      sideDir,
      diameter * 0.68,
      diameter * 0.22,
      diameter * 0.035,
      spin + 1.15 + k,
      roseUV.heart,
      tintRGB,
      3,
    );
  }
}

/**
 * Appends a Plump 3D Hemispherical Pastel-Blue Hydrangea Mophead Cluster
 * with crossed oblique 3D floret lobes for full 360° volume.
 */
function append3DPhotorealisticHydrangea(part, center, aimDir, diameter, spin, tintRGB) {
  const up = aimDir.clone().normalize();

  // Main high-dome mophead cap
  append3DDomedCap(
    part,
    center,
    up,
    diameter,
    diameter * 0.4,
    -diameter * 0.04,
    spin,
    FLORAL_UV.HYDRA_FULL,
    tintRGB,
    4,
  );

  // 2 oblique crossed 3D floret sub-domes
  let right = new THREE.Vector3().crossVectors(_upY, up);
  if (right.lengthSq() < 1e-5) right.crossVectors(_upZ, up);
  right.normalize();
  const fwd = new THREE.Vector3().crossVectors(up, right).normalize();

  for (let k = 0; k < 2; k++) {
    const a = spin + 0.4 + k * 1.65;
    const lobeDir = new THREE.Vector3()
      .addScaledVector(right, Math.cos(a) * 0.68)
      .addScaledVector(fwd, Math.sin(a) * 0.68)
      .addScaledVector(up, 0.73)
      .normalize();
    const lobePos = center.clone().addScaledVector(up, diameter * 0.1);
    append3DDomedCap(
      part,
      lobePos,
      lobeDir,
      diameter * 0.74,
      diameter * 0.26,
      0,
      spin + k * 1.1,
      FLORAL_UV.HYDRA_INNER,
      tintRGB,
      3,
    );
  }
}

/**
 * Appends a 3D Weeping Floral Raceme Garland (2 crossed S-curved vertical ribbons pinned directly
 * at `attachPos` so there are ZERO floating petals and full 3D volume from all 360° horizontal angles).
 */
function appendWeeping3DRaceme(
  part,
  attachPos,
  width,
  dropLength,
  yawAngle,
  tintRGB,
  crownCenter,
  uvSpec = TREE_UV.WEEPING_RACEME,
) {
  const crossAngles = [yawAngle, yawAngle + 1.22];
  crossAngles.forEach((ang, cIdx) => {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const xAxis = new THREE.Vector3(ca, 0, sa);
    const zAxis = new THREE.Vector3(-sa, 0, ca);

    const segX = 2;
    const segY = 4;
    const baseIdx = part.positions.length / 3;

    for (let iy = 0; iy <= segY; iy++) {
      const ty = iy / segY; // 0 at top twig attachment, 1 at bottom bud tip
      const yOff = -ty * dropLength;
      const sway = Math.sin(ty * Math.PI) * 0.055 * (cIdx === 0 ? 1 : -1);
      const vTex = THREE.MathUtils.lerp(
        uvSpec.vAttachTop,
        uvSpec.vHangTip,
        ty,
      );

      for (let ix = 0; ix <= segX; ix++) {
        const tx = ix / segX;
        const nx = tx * 2 - 1;
        const cup = (1 - nx * nx) * 0.04;

        _vP
          .copy(attachPos)
          .addScaledVector(xAxis, nx * width * 0.5)
          .addScaledVector(zAxis, sway + cup);
        _vP.y += yOff;

        _vN.copy(zAxis);
        if (crownCenter) {
          _vRad.subVectors(_vP, crownCenter).normalize();
          _vN.lerp(_vRad, 0.72).normalize();
        }

        const uRaw = cIdx === 1 ? 1 - tx : tx;
        const uTex = THREE.MathUtils.lerp(uvSpec.u0, uvSpec.u1, uRaw);

        part.positions.push(_vP.x, _vP.y, _vP.z);
        part.normals.push(_vN.x, _vN.y, _vN.z);
        part.uvs.push(uTex, vTex);
        part.colors.push(tintRGB[0], tintRGB[1], tintRGB[2]);
      }
    }

    const stride = segX + 1;
    for (let iy = 0; iy < segY; iy++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = baseIdx + iy * stride + ix;
        const b = baseIdx + (iy + 1) * stride + ix;
        const c = baseIdx + (iy + 1) * stride + (ix + 1);
        const d = baseIdx + iy * stride + (ix + 1);
        part.indices.push(a, b, c, a, c, d);
      }
    }
  });
}

// ============================================================================
// 1. ULTRA-REALISTIC SCULPTED 3D CHERRY / PEACH BLOSSOM TREE (.glb, LOD0 + LOD1)
//    Zero flat alpha cards: thousands of real individual 3D 5-petal & double-petal
//    flowers, golden-rose stamen crowns, plump buds, and V-creased 3D spring leaves!
// ============================================================================

const _bX = new THREE.Vector3();
const _bY = new THREE.Vector3();
const _bZ = new THREE.Vector3();
const _pX = new THREE.Vector3();
const _pY = new THREE.Vector3();
const _pZ = new THREE.Vector3();
const _tmpPos = new THREE.Vector3();
const _tmpNorm = new THREE.Vector3();
const _stamenBaseRGB = hexToLinearRGB("#c44372");
const _stamenTipRGB = hexToLinearRGB("#f5c85b");

/**
 * Sculpts a single real 3D cherry blossom flower with curved, heart-notched petals
 * (5-petal full, 5-petal deeply cupped half-open, or 10-petal double Yaezakura)
 * plus a 3D central golden-rose stamen rosette (in LOD0).
 */
function append3DCherryBlossom(
  part,
  center,
  aimDir,
  petalLen,
  stage,
  rand,
  petalTintRGB,
  aoFactor,
  crownCenter,
  isLod1 = false,
  stamenBaseRGB = _stamenBaseRGB,
) {
  _bY.copy(aimDir).normalize();
  _bX.crossVectors(_upY, _bY);
  if (_bX.lengthSq() < 1e-5) _bX.crossVectors(_upZ, _bY);
  _bX.normalize();
  _bZ.crossVectors(_bX, _bY).normalize();

  const spin0 = rand() * Math.PI * 2;
  const rings =
    stage === "double" && !isLod1
      ? [
          { count: 5, scale: 1.0, cupMin: 0.2, cupMax: 0.42, angOff: spin0 },
          { count: 5, scale: 0.72, cupMin: 0.52, cupMax: 0.78, angOff: spin0 + Math.PI / 5 },
        ]
      : [
          {
            count: 5,
            scale: 1.0,
            cupMin: stage === "half" ? 0.58 : 0.22,
            cupMax: stage === "half" ? 0.9 : 0.46,
            angOff: spin0,
          },
        ];

  const baseR = petalTintRGB[0] * aoFactor * 0.92;
  const baseG = petalTintRGB[1] * aoFactor * 0.88;
  const baseB = petalTintRGB[2] * aoFactor * 0.9;
  const midR = petalTintRGB[0] * aoFactor;
  const midG = petalTintRGB[1] * aoFactor;
  const midB = petalTintRGB[2] * aoFactor;
  const tipR = Math.min(1.0, midR * 1.05);
  const tipG = Math.min(1.0, midG * 1.05);
  const tipB = Math.min(1.0, midB * 1.05);

  const pushVert = (lx, ly, lz, u, v, r, g, b, localNx, localNy, localNz) => {
    _tmpPos
      .copy(center)
      .addScaledVector(_pX, lx)
      .addScaledVector(_pY, ly)
      .addScaledVector(_pZ, lz);
    _tmpNorm
      .set(0, 0, 0)
      .addScaledVector(_pX, localNx)
      .addScaledVector(_pY, localNy)
      .addScaledVector(_pZ, localNz)
      .normalize();
    if (crownCenter) {
      _vRad.subVectors(_tmpPos, crownCenter);
      if (_vRad.lengthSq() > 1e-6) {
        _vRad.normalize();
        _tmpNorm.lerp(_vRad, 0.36).normalize();
      }
    }
    part.positions.push(_tmpPos.x, _tmpPos.y, _tmpPos.z);
    part.normals.push(_tmpNorm.x, _tmpNorm.y, _tmpNorm.z);
    part.uvs.push(u, v);
    part.colors.push(r, g, b);
  };

  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const ring = rings[rIdx];
    for (let p = 0; p < ring.count; p++) {
      const ang = ring.angOff + (p * Math.PI * 2) / ring.count + (rand() - 0.5) * 0.18;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const cup = THREE.MathUtils.lerp(ring.cupMin, ring.cupMax, rand());
      const cosC = Math.cos(cup);
      const sinC = Math.sin(cup);
      const roll = (rand() - 0.5) * 0.24;
      const cosR = Math.cos(roll);
      const sinR = Math.sin(roll);

      // Petal forward (+Z) tilted up by cup angle, lateral (+X) tangent with natural organic roll
      const radX = _bX.x * ca + _bZ.x * sa;
      const radY = _bX.y * ca + _bZ.y * sa;
      const radZ = _bX.z * ca + _bZ.z * sa;
      const tanX = -_bX.x * sa + _bZ.x * ca;
      const tanY = -_bX.y * sa + _bZ.y * ca;
      const tanZ = -_bX.z * sa + _bZ.z * ca;

      _pZ.set(radX * cosC + _bY.x * sinC, radY * cosC + _bY.y * sinC, radZ * cosC + _bY.z * sinC).normalize();
      const up0x = _bY.x * cosC - radX * sinC;
      const up0y = _bY.y * cosC - radY * sinC;
      const up0z = _bY.z * cosC - radZ * sinC;
      _pX.set(tanX * cosR + up0x * sinR, tanY * cosR + up0y * sinR, tanZ * cosR + up0z * sinR).normalize();
      _pY.crossVectors(_pZ, _pX).normalize();

      const len = petalLen * ring.scale * (0.9 + rand() * 0.22);
      // Generous wide rounded overlapping Somei-Yoshino sakura petal proportions (matching reference macro photo!)
      const w = len * (0.9 + rand() * 0.14);
      const cupH = len * 0.17;
      const tipArch = len * (stage === "half" ? 0.2 : 0.07);
      const baseIdx = part.positions.length / 3;

      if (isLod1) {
        // Optimized 2-triangle wide rounded cupped petal for distant LOD1 (10 tris/flower)
        pushVert(0, 0, 0, 0.5, 0.03, baseR, baseG, baseB, 0, 1, 0);
        pushVert(-w * 0.54, cupH, len * 0.62, 0.05, 0.6, midR, midG, midB, -0.35, 0.92, 0.15);
        pushVert(0, tipArch, len, 0.5, 0.9, tipR, tipG, tipB, 0, 0.95, 0.3);
        pushVert(w * 0.54, cupH, len * 0.62, 0.95, 0.6, midR, midG, midB, 0.35, 0.92, 0.15);
        part.indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
      } else if (stage === "fill") {
        // Ultra-efficient 4-triangle wide rounded obovate sakura petal (used for dense inner/mid cushion blooms -> 20 tris/flower!)
        pushVert(0, 0, 0, 0.5, 0.02, baseR, baseG, baseB, 0, 0.96, -0.2); // 0: base claw
        pushVert(-w * 0.54, cupH, len * 0.58, 0.05, 0.58, midR, midG, midB, -0.38, 0.91, 0.14); // 1: wide rounded left cheek
        pushVert(0, tipArch * 0.8 + cupH * 0.25, len * 0.9, 0.5, 0.86, midR, midG, midB, 0, 0.95, 0.26); // 2: sakura notch
        pushVert(w * 0.54, cupH, len * 0.58, 0.95, 0.58, midR, midG, midB, 0.38, 0.91, 0.14); // 3: wide rounded right cheek
        pushVert(-w * 0.32, tipArch + cupH * 0.55, len * 0.98, 0.22, 0.91, tipR, tipG, tipB, -0.24, 0.92, 0.32); // 4: soft left lobe
        pushVert(w * 0.32, tipArch + cupH * 0.55, len * 0.98, 0.78, 0.91, tipR, tipG, tipB, 0.24, 0.92, 0.32); // 5: soft right lobe
        part.indices.push(
          baseIdx + 0, baseIdx + 1, baseIdx + 2,
          baseIdx + 0, baseIdx + 2, baseIdx + 3,
          baseIdx + 1, baseIdx + 4, baseIdx + 2,
          baseIdx + 2, baseIdx + 5, baseIdx + 3,
        );
      } else {
        // Silky rounded obovate 6-triangle 3D Somei-Yoshino hero sakura petal (narrow claw -> wide rounded cheeks -> soft twin lobes + notch)
        const midBowl = cupH * 0.22;
        pushVert(0, 0, 0, 0.5, 0.02, baseR, baseG, baseB, 0, 0.96, -0.22); // 0: base claw
        pushVert(-w * 0.52, cupH, len * 0.56, 0.05, 0.56, midR, midG, midB, -0.38, 0.91, 0.12); // 1: wide rounded left cheek
        pushVert(0, midBowl, len * 0.54, 0.5, 0.54, midR, midG, midB, 0, 0.98, 0.12); // 2: cupped bowl center
        pushVert(w * 0.52, cupH, len * 0.56, 0.95, 0.56, midR, midG, midB, 0.38, 0.91, 0.12); // 3: wide rounded right cheek
        pushVert(-w * 0.3, tipArch + cupH * 0.58, len * 0.98, 0.22, 0.91, tipR, tipG, tipB, -0.24, 0.92, 0.32); // 4: soft left tip lobe
        pushVert(0, tipArch * 0.82 + cupH * 0.28, len * 0.9, 0.5, 0.86, midR, midG, midB, 0, 0.94, 0.28); // 5: authentic sakura apical notch
        pushVert(w * 0.3, tipArch + cupH * 0.58, len * 0.98, 0.78, 0.91, tipR, tipG, tipB, 0.24, 0.92, 0.32); // 6: soft right tip lobe
        part.indices.push(
          baseIdx + 0, baseIdx + 1, baseIdx + 2,
          baseIdx + 0, baseIdx + 2, baseIdx + 3,
          baseIdx + 1, baseIdx + 4, baseIdx + 5,
          baseIdx + 1, baseIdx + 5, baseIdx + 2,
          baseIdx + 2, baseIdx + 5, baseIdx + 3,
          baseIdx + 5, baseIdx + 6, baseIdx + 3,
        );
      }
    }
  }

  // 3D Central Stamen & Golden Anther Crown (LOD0) using neutral white UV band (v = 0.97)
  if (!isLod1) {
    const sH = petalLen * 0.34;
    const sR = petalLen * 0.24;
    const sW = petalLen * 0.055;
    const stamenCount = stage === "fill" ? 3 : 5;
    _pX.copy(_bX);
    _pY.copy(_bY);
    _pZ.copy(_bZ);
    for (let k = 0; k < stamenCount; k++) {
      const a = spin0 + 0.31 + (k * Math.PI * 2) / stamenCount;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const bIdx = part.positions.length / 3;
      const hVar = sH * (0.85 + (k % 2) * 0.26);
      pushVert(ca * sW * 0.4, 0.003, sa * sW * 0.4, 0.5, 0.97, stamenBaseRGB[0] * aoFactor, stamenBaseRGB[1] * aoFactor, stamenBaseRGB[2] * aoFactor, ca, 0.8, sa);
      pushVert(ca * sR - sa * sW, hVar, sa * sR + ca * sW, 0.48, 0.97, _stamenTipRGB[0], _stamenTipRGB[1], _stamenTipRGB[2], ca, 0.9, sa);
      pushVert(ca * sR + sa * sW, hVar, sa * sR - ca * sW, 0.52, 0.97, _stamenTipRGB[0], _stamenTipRGB[1], _stamenTipRGB[2], ca, 0.9, sa);
      part.indices.push(bIdx, bIdx + 1, bIdx + 2);
    }
  }
}

/**
 * Sculpts a plump 3D unopened pink cherry blossom bud (3 overlapping convex petals meeting at a rose tip, 6 tris).
 */
function append3DBlossomBud(part, basePos, aimDir, budLen, rand, budRGB, aoFactor, crownCenter) {
  _bY.copy(aimDir).normalize();
  _bX.crossVectors(_upY, _bY);
  if (_bX.lengthSq() < 1e-5) _bX.crossVectors(_upZ, _bY);
  _bX.normalize();
  _bZ.crossVectors(_bX, _bY).normalize();

  const budR = budLen * 0.36;
  const spin = rand() * Math.PI * 2;
  const br = budRGB[0] * aoFactor * 0.9;
  const bg = budRGB[1] * aoFactor * 0.82;
  const bb = budRGB[2] * aoFactor * 0.86;
  const tr = Math.min(1.0, budRGB[0] * aoFactor * 1.04);
  const tg = Math.min(1.0, budRGB[1] * aoFactor * 1.02);
  const tb = Math.min(1.0, budRGB[2] * aoFactor * 1.04);

  const bIdx = part.positions.length / 3;
  const addBudVert = (lx, ly, lz, u, v, r, g, b, nx, ny, nz) => {
    _tmpPos.copy(basePos).addScaledVector(_bX, lx).addScaledVector(_bY, ly).addScaledVector(_bZ, lz);
    _tmpNorm.set(0, 0, 0).addScaledVector(_bX, nx).addScaledVector(_bY, ny).addScaledVector(_bZ, nz).normalize();
    if (crownCenter) {
      _vRad.subVectors(_tmpPos, crownCenter);
      if (_vRad.lengthSq() > 1e-6) _tmpNorm.lerp(_vRad.normalize(), 0.35).normalize();
    }
    part.positions.push(_tmpPos.x, _tmpPos.y, _tmpPos.z);
    part.normals.push(_tmpNorm.x, _tmpNorm.y, _tmpNorm.z);
    part.uvs.push(u, v);
    part.colors.push(r, g, b);
  };

  // Base (0), 3 mid-belly vertices (1,2,3), pointed apex (4) -> 6 tris closed 3D teardrop bud!
  addBudVert(0, 0, 0, 0.5, 0.04, br, bg, bb, 0, -1, 0);
  for (let k = 0; k < 3; k++) {
    const a = spin + (k * Math.PI * 2) / 3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    addBudVert(ca * budR, budLen * 0.44, sa * budR, k === 1 ? 0.85 : 0.15, 0.45, tr, tg, tb, ca, 0.25, sa);
  }
  addBudVert(0, budLen, 0, 0.5, 0.86, tr, tg, tb, 0, 1, 0);

  part.indices.push(
    bIdx, bIdx + 2, bIdx + 1,
    bIdx, bIdx + 3, bIdx + 2,
    bIdx, bIdx + 1, bIdx + 3,
    bIdx + 1, bIdx + 2, bIdx + 4,
    bIdx + 2, bIdx + 3, bIdx + 4,
    bIdx + 3, bIdx + 1, bIdx + 4,
  );
}

/**
 * Sculpts a real 3D lanceolate cherry/peach leaf with V-creased midrib, natural gravity arch,
 * and organic twist (8 tris LOD0 / 4 tris LOD1).
 */
function append3DCherryLeaf(
  part,
  petiolePos,
  growDir,
  length,
  width,
  archDrop,
  vFold,
  rollAngle,
  leafRGB,
  aoFactor,
  crownCenter,
  isLod1 = false,
) {
  _pZ.copy(growDir).normalize();
  _pX.crossVectors(_upY, _pZ);
  if (_pX.lengthSq() < 1e-5) _pX.crossVectors(_upZ, _pZ);
  _pX.normalize();
  _pY.crossVectors(_pZ, _pX).normalize();

  if (rollAngle !== 0) {
    const cosR = Math.cos(rollAngle);
    const sinR = Math.sin(rollAngle);
    const ox = _pX.x;
    const oy = _pX.y;
    const oz = _pX.z;
    const ux = _pY.x;
    const uy = _pY.y;
    const uz = _pY.z;
    _pX.set(ox * cosR + ux * sinR, oy * cosR + uy * sinR, oz * cosR + uz * sinR);
    _pY.set(ux * cosR - ox * sinR, uy * cosR - oy * sinR, uz * cosR - oz * sinR);
  }

  const r0 = leafRGB[0] * aoFactor * 0.88;
  const g0 = leafRGB[1] * aoFactor * 0.88;
  const b0 = leafRGB[2] * aoFactor * 0.88;
  const r1 = leafRGB[0] * aoFactor;
  const g1 = leafRGB[1] * aoFactor;
  const b1 = leafRGB[2] * aoFactor;
  const r2 = Math.min(1.0, r1 * 1.08);
  const g2 = Math.min(1.0, g1 * 1.08);
  const b2 = Math.min(1.0, b1 * 1.06);

  const bIdx = part.positions.length / 3;
  const pushLeafV = (lx, ly, lz, u, v, r, g, b, nx, ny, nz) => {
    _tmpPos.copy(petiolePos).addScaledVector(_pX, lx).addScaledVector(_pY, ly).addScaledVector(_pZ, lz);
    _tmpNorm.set(0, 0, 0).addScaledVector(_pX, nx).addScaledVector(_pY, ny).addScaledVector(_pZ, nz).normalize();
    if (crownCenter) {
      _vRad.subVectors(_tmpPos, crownCenter);
      if (_vRad.lengthSq() > 1e-6) _tmpNorm.lerp(_vRad.normalize(), 0.34).normalize();
    }
    part.positions.push(_tmpPos.x, _tmpPos.y, _tmpPos.z);
    part.normals.push(_tmpNorm.x, _tmpNorm.y, _tmpNorm.z);
    part.uvs.push(u, v);
    part.colors.push(r, g, b);
  };

  if (isLod1) {
    // 4-triangle V-creased arched 3D leaf for LOD1
    pushLeafV(0, 0, 0, 0.5, 0.03, r0, g0, b0, 0, 1, 0);
    pushLeafV(-width * 0.5, vFold - archDrop * 0.25, length * 0.45, 0.06, 0.45, r1, g1, b1, -0.35, 0.92, 0.12);
    pushLeafV(0, -archDrop * 0.25, length * 0.48, 0.5, 0.48, r1, g1, b1, 0, 0.98, 0.14);
    pushLeafV(width * 0.5, vFold - archDrop * 0.25, length * 0.45, 0.94, 0.45, r1, g1, b1, 0.35, 0.92, 0.12);
    pushLeafV(0, -archDrop, length, 0.5, 0.97, r2, g2, b2, 0, 0.85, 0.5);
    part.indices.push(
      bIdx, bIdx + 1, bIdx + 2,
      bIdx, bIdx + 2, bIdx + 3,
      bIdx + 1, bIdx + 4, bIdx + 2,
      bIdx + 2, bIdx + 4, bIdx + 3,
    );
  } else {
    // 8-triangle sculpted broad oval-ovate V-creased 3D cherry leaf (authentic real Prunus leaf width & pointed drip-tip!)
    const y1 = -archDrop * 0.14;
    const y2 = -archDrop * 0.52;
    const y3 = -archDrop;
    pushLeafV(0, 0, 0, 0.5, 0.02, r0, g0, b0, 0, 1, -0.1);
    pushLeafV(-width * 0.54, y1 + vFold, length * 0.36, 0.04, 0.36, r1, g1, b1, -0.38, 0.92, 0.08);
    pushLeafV(0, y1, length * 0.38, 0.5, 0.38, r1, g1, b1, 0, 0.98, 0.12);
    pushLeafV(width * 0.54, y1 + vFold, length * 0.36, 0.96, 0.36, r1, g1, b1, 0.38, 0.92, 0.08);
    pushLeafV(-width * 0.42, y2 + vFold * 0.72, length * 0.7, 0.12, 0.7, r2, g2, b2, -0.3, 0.9, 0.28);
    pushLeafV(0, y2, length * 0.72, 0.5, 0.72, r2, g2, b2, 0, 0.92, 0.36);
    pushLeafV(width * 0.42, y2 + vFold * 0.72, length * 0.7, 0.88, 0.7, r2, g2, b2, 0.3, 0.9, 0.28);
    pushLeafV(0, y3, length, 0.5, 0.98, r2, g2, b2, 0, 0.78, 0.62);
    part.indices.push(
      bIdx, bIdx + 1, bIdx + 2,
      bIdx, bIdx + 2, bIdx + 3,
      bIdx + 1, bIdx + 4, bIdx + 2,
      bIdx + 2, bIdx + 4, bIdx + 5,
      bIdx + 2, bIdx + 5, bIdx + 3,
      bIdx + 3, bIdx + 5, bIdx + 6,
      bIdx + 4, bIdx + 7, bIdx + 5,
      bIdx + 5, bIdx + 7, bIdx + 6,
    );
  }
}

function buildPhotorealistic3DTree(seed, mirrorSign) {
  const rand = mulberry32(seed);
  const wood = createPart();
  const cloud = createPart();
  const canopy = createPart();
  const leaves = createPart();
  const woodLod1 = createPart();
  const cloudLod1 = createPart();
  const canopyLod1 = createPart();
  const leavesLod1 = createPart();

  // Photorealistic silvery grey-brown rugged sakura bark (crisp lenticels & fissures visible on every branch!)
  const barkRootRGB = hexToLinearRGB("#ddd4cb");
  const barkTrunkRGB = hexToLinearRGB("#e4dcd3");
  const barkBoughRGB = hexToLinearRGB("#c4b7aa");
  const barkTwigRGB = hexToLinearRGB("#9d8e82");

  // Delicate pastel sakura pink canopy depth (close to soft v9 Somei-Yoshino with just a gentle warm pink lift!)
  const cloudInnerRGB = hexToLinearRGB("#ffe0ed");
  const cloudMidRGB = hexToLinearRGB("#fff0f6");
  const cloudBrightRGB = hexToLinearRGB("#fff9fb");

  // Soft blush-white & gentle pastel sakura pink blossom palette
  const flowerPalette = [
    hexToLinearRGB("#ffffff"),
    hexToLinearRGB("#fff5f9"),
    hexToLinearRGB("#ffeaf2"),
    hexToLinearRGB("#ffdfec"),
    hexToLinearRGB("#ffd3e4"),
  ];
  const budRGB = hexToLinearRGB("#f4a3c2");

  // Preserved natural spring cherry leaf green palette (per user instruction: keep green color, broaden leaf blade!)
  const leafPalette = [
    hexToLinearRGB("#b5d694"),
    hexToLinearRGB("#9ac47e"),
    hexToLinearRGB("#86b36d"),
    hexToLinearRGB("#c2d99a"),
  ];

  // Helper to append wood to BOTH LOD0 (high detail + knots) and LOD1 (optimized segments)
  const addWoodLimb = (pts, r0, r1, tSeg, rSeg, uRep, vScale, c0, c1, flare, sculpt, knotSeed, includeInLod1 = true) => {
    appendTaperedLimb(wood, pts, r0, r1, tSeg, rSeg, uRep, vScale, c0, c1, flare, sculpt, knotSeed);
    if (includeInLod1) {
      appendTaperedLimb(
        woodLod1,
        pts,
        r0,
        r1,
        Math.max(2, Math.round(tSeg * 0.55)),
        Math.max(4, Math.round(rSeg * 0.6)),
        uRep,
        vScale,
        c0,
        c1,
        flare,
        sculpt * 0.7,
        0,
      );
    }
  };

  // 1A. Primary Gnarled Mature Main Trunk (y = -0.08m .. 2.05m) with 3D helical bark furrows & burl knots
  const trunkPts = [
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3(0.09 * mirrorSign, 0.52, -0.05),
    new THREE.Vector3(-0.08 * mirrorSign, 1.25, 0.07),
    new THREE.Vector3(0.04 * mirrorSign, 2.05, -0.03),
  ];
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  addWoodLimb(trunkPts, 0.265, 0.148, 16, 14, 2.0, 2.8, barkRootRGB, barkTrunkRGB, true, 0.065, 1.35);

  // 1B. Sculptural Leaning Sister Trunk splitting naturally from lower trunk (y ≈ 0.48m -> 2.18m)
  const sisterBase = trunkCurve.getPointAt(0.26);
  const sisterPts = [
    sisterBase.clone().add(new THREE.Vector3(0.0, -0.1, 0.0)),
    sisterBase.clone().add(new THREE.Vector3(0.3 * mirrorSign, 0.46, 0.13 * mirrorSign)),
    sisterBase.clone().add(new THREE.Vector3(0.56 * mirrorSign, 1.06, 0.22 * mirrorSign)),
    sisterBase.clone().add(new THREE.Vector3(0.78 * mirrorSign, 1.58, 0.16 * mirrorSign)),
  ];
  const sisterCurve = new THREE.CatmullRomCurve3(sisterPts);
  addWoodLimb(sisterPts, 0.145, 0.078, 12, 10, 1.3, 2.2, barkRootRGB, barkTrunkRGB, false, 0.055, 2.7);

  // 1C. Iconic Winding Woody Vine-Shoot curling up along the lower trunk
  const vinePts = [
    new THREE.Vector3(0.36 * mirrorSign, -0.05, 0.18),
    new THREE.Vector3(0.46 * mirrorSign, 0.45, -0.08),
    new THREE.Vector3(0.24 * mirrorSign, 0.96, -0.22),
    new THREE.Vector3(0.52 * mirrorSign, 1.48, -0.06),
    new THREE.Vector3(0.95 * mirrorSign, 1.94, 0.18),
  ];
  const vineCurve = new THREE.CatmullRomCurve3(vinePts);
  addWoodLimb(vinePts, 0.068, 0.02, 12, 7, 0.9, 2.4, barkRootRGB, barkBoughRGB, false, 0.045, 0);

  // 1D. 8 Irregular Spreading Surface Roots gripping the ground naturally
  for (let r = 0; r < 8; r++) {
    const ra = (r * Math.PI * 2) / 8 + 0.14 + (rand() - 0.5) * 0.36;
    const reach = 0.56 + rand() * 0.24;
    const bend = (r % 2 === 0 ? 1 : -1) * (0.09 + rand() * 0.08);
    addWoodLimb(
      [
        new THREE.Vector3(Math.cos(ra) * 0.08, 0.58 + rand() * 0.14, Math.sin(ra) * 0.08),
        new THREE.Vector3(
          Math.cos(ra) * reach * 0.52 - Math.sin(ra) * bend,
          0.16 + rand() * 0.05,
          Math.sin(ra) * reach * 0.52 + Math.cos(ra) * bend,
        ),
        new THREE.Vector3(Math.cos(ra) * reach, -0.05, Math.sin(ra) * reach),
      ],
      0.098,
      0.02,
      7,
      7,
      0.8,
      1.1,
      barkRootRGB,
      barkRootRGB,
      false,
      0.06,
      0,
    );
  }

  const crownCenter = new THREE.Vector3(0.1 * mirrorSign, 3.65, 0);
  const foliageNodes = [];

  // 2. Asymmetrical 5-Level Natural Branching Hierarchy (with extra visible dark twigs & leafy shoots!)
  const spawnBranchHierarchy = (originCurve, originT, baseAngle, limbCfg) => {
    const pAnchor = originCurve.getPointAt(originT);
    const pStart = pAnchor.clone().add(new THREE.Vector3(0, -0.09, 0));
    const cP = Math.cos(baseAngle);
    const sP = Math.sin(baseAngle);
    const sideBend = limbCfg.curveSide * mirrorSign;

    const pMid = pAnchor.clone().add(
      new THREE.Vector3(
        cP * limbCfg.reach * 0.52 - sP * sideBend,
        limbCfg.rise * 0.62,
        sP * limbCfg.reach * 0.52 + cP * sideBend,
      ),
    );
    const pEnd = pAnchor.clone().add(new THREE.Vector3(cP * limbCfg.reach, limbCfg.rise, sP * limbCfg.reach));
    const primCurve = new THREE.CatmullRomCurve3([pStart, pMid, pEnd]);
    addWoodLimb(
      [pStart, pMid, pEnd],
      limbCfg.r0 * 1.1,
      limbCfg.r1,
      9,
      9,
      1.1,
      1.7,
      barkTrunkRGB,
      barkBoughRGB,
      false,
      0.05,
      1.9 + baseAngle,
    );

    // 3 Irregular Crooked Secondary Boughs per Primary Limb
    const secForks = [
      { t: 0.48, dAng: -0.66, reach: 1.28, rise: 0.62, r0: limbCfg.r1 * 0.94 },
      { t: 0.92, dAng: -0.22, reach: 1.22, rise: 0.96, r0: limbCfg.r1 * 0.86 },
      { t: 0.97, dAng: 0.54, reach: 1.18, rise: 0.74, r0: limbCfg.r1 * 0.82 },
    ];

    secForks.forEach((sSpec, sIdx) => {
      const sOrigin = primCurve.getPointAt(sSpec.t);
      const sAng = baseAngle + sSpec.dAng + (rand() - 0.5) * 0.26;
      const cs = Math.cos(sAng);
      const ss = Math.sin(sAng);
      const kink = (sIdx % 2 === 0 ? 1 : -1) * (0.14 + rand() * 0.08);
      const sReach = sSpec.reach * (0.88 + rand() * 0.24);
      const sRise = sSpec.rise * (0.84 + rand() * 0.28);

      const sMid = sOrigin.clone().add(
        new THREE.Vector3(
          cs * sReach * 0.52 - ss * kink,
          sRise * 0.66,
          ss * sReach * 0.52 + cs * kink,
        ),
      );
      const sEnd = sOrigin.clone().add(new THREE.Vector3(cs * sReach, sRise, ss * sReach));
      const secCurve = new THREE.CatmullRomCurve3([sOrigin, sMid, sEnd]);
      addWoodLimb(
        [sOrigin, sMid, sEnd],
        sSpec.r0,
        0.024,
        6,
        7,
        0.9,
        1.3,
        barkBoughRGB,
        barkTwigRGB,
        false,
        0.04,
        0,
      );

      // Selective lush sakura pom-pom & leaf cluster along secondary bough (trimmed ~25% so rugged branches shine!)
      if (rand() > 0.25) {
        foliageNodes.push({
          curve: secCurve,
          tMin: 0.44,
          tMax: 0.94,
          dir: sEnd.clone().sub(sOrigin).normalize(),
          flowerCount: 5 + Math.floor(rand() * 3),
          budCount: 1,
          leafCount: 4 + Math.floor(rand() * 2),
          radialSpread: 0.13,
          cloudScale: 0.94 + rand() * 0.18,
          tier: "inner",
          canDrape: false,
        });
      }

      // 3 Crooked Tertiary Branches per Secondary Bough
      const tertForks = [
        { t: 0.46, dAng: -0.58, len: 0.84, rise: 0.36 },
        { t: 0.88, dAng: -0.18, len: 0.88, rise: 0.56 },
        { t: 0.96, dAng: 0.5, len: 0.8, rise: 0.3 },
      ];

      tertForks.forEach((tSpec, tIdx) => {
        const tOrigin = secCurve.getPointAt(tSpec.t);
        const tAng = sAng + tSpec.dAng + (rand() - 0.5) * 0.28;
        const ct = Math.cos(tAng);
        const st = Math.sin(tAng);
        const tLen = tSpec.len * (0.88 + rand() * 0.24);
        const tRise = tSpec.rise + (rand() - 0.5) * 0.2;

        const tMid = tOrigin.clone().add(
          new THREE.Vector3(ct * tLen * 0.54, tRise * 0.72, st * tLen * 0.54),
        );
        const tEnd = tOrigin.clone().add(new THREE.Vector3(ct * tLen, tRise, st * tLen));
        const tertCurve = new THREE.CatmullRomCurve3([tOrigin, tMid, tEnd]);
        addWoodLimb(
          [tOrigin, tMid, tEnd],
          0.023,
          0.008,
          4,
          5,
          0.85,
          1.35,
          barkTwigRGB,
          barkTwigRGB,
          false,
          0.035,
          0,
        );

        // Balanced mid-canopy sakura cluster + broad spring leaves along tertiary branch
        foliageNodes.push({
          curve: tertCurve,
          tMin: 0.28,
          tMax: 0.94,
          dir: tEnd.clone().sub(tOrigin).normalize(),
          flowerCount: 6 + Math.floor(rand() * 4),
          budCount: 1 + (tIdx % 2),
          leafCount: 4 + Math.floor(rand() * 3),
          radialSpread: 0.125,
          cloudScale: 0.88 + rand() * 0.2,
          tier: "mid",
          canDrape: false,
        });

        // 3 Slender Outer Flowering & Leafy Twigs per Tertiary Branch
        const twigSpecs = [
          { t: 0.5, dAng: -0.54, leafyBias: true },
          { t: 0.82, dAng: 0.46, leafyBias: false },
          { t: 0.98, dAng: -0.14, leafyBias: false },
        ];

        twigSpecs.forEach((tw, wIdx) => {
          const wOrigin = tertCurve.getPointAt(tw.t);
          const wAng = tAng + tw.dAng + (rand() - 0.5) * 0.32;
          const wLen = 0.42 + rand() * 0.24;
          const wRise = (wIdx === 2 ? 0.16 : -0.04) + (rand() - 0.5) * 0.2;
          const wMid = wOrigin.clone().add(
            new THREE.Vector3(Math.cos(wAng) * wLen * 0.52, wRise * 0.68, Math.sin(wAng) * wLen * 0.52),
          );
          const wTip = wOrigin.clone().add(
            new THREE.Vector3(Math.cos(wAng) * wLen, wRise, Math.sin(wAng) * wLen),
          );
          const twigCurve = new THREE.CatmullRomCurve3([wOrigin, wMid, wTip]);
          addWoodLimb(
            [wOrigin, wMid, wTip],
            0.0085,
            0.0032,
            3,
            4,
            0.6,
            0.9,
            barkTwigRGB,
            barkTwigRGB,
            false,
            0.025,
            0,
            wIdx === 2,
          );

          const wDir = wTip.clone().sub(wOrigin).normalize();
          const horizDist = Math.hypot(wTip.x, wTip.z);
          if (tw.leafyBias) {
            foliageNodes.push({
              curve: twigCurve,
              tMin: 0.2,
              tMax: 0.98,
              dir: wDir,
              flowerCount: 4 + Math.floor(rand() * 3),
              budCount: 1,
              leafCount: 5 + Math.floor(rand() * 3),
              radialSpread: 0.1,
              cloudScale: 0.78 + rand() * 0.18,
              tier: "leafy",
              canDrape: false,
            });
          } else {
            foliageNodes.push({
              curve: twigCurve,
              tMin: 0.22,
              tMax: 1.0,
              dir: wDir,
              flowerCount: 5 + Math.floor(rand() * 4),
              budCount: 1 + (wIdx % 2),
              leafCount: 3 + Math.floor(rand() * 2),
              radialSpread: 0.115,
              cloudScale: 0.85 + rand() * 0.22,
              tier: "outer",
              canDrape: horizDist > 1.95 && wIdx === 1 && (tIdx + sIdx) % 3 === 0,
            });
          }
        });
      });
    });
  };

  // 2A. 6 Primary Limbs from Main Trunk: 4 wide-sweeping umbrella limbs + 2 central-crown dome limbs (eliminates hollow V-gap!)
  const mainLimbSpecs =
    mirrorSign === 1
      ? [
          { t: 0.84, ang: 0.38, reach: 1.44, rise: 1.08, r0: 0.118, r1: 0.064, curveSide: 0.18 },
          { t: 0.91, ang: 1.92, reach: 1.56, rise: 0.96, r0: 0.12, r1: 0.066, curveSide: -0.2 },
          { t: 0.94, ang: 3.46, reach: 1.5, rise: 1.04, r0: 0.114, r1: 0.062, curveSide: 0.16 },
          { t: 0.96, ang: 5.02, reach: 1.38, rise: 1.18, r0: 0.106, r1: 0.058, curveSide: -0.15 },
          // 2 Central-Crown Upper Limbs filling the entire upper dome lushly!
          { t: 0.98, ang: 1.12, reach: 0.92, rise: 1.52, r0: 0.092, r1: 0.048, curveSide: 0.12 },
          { t: 0.99, ang: 4.24, reach: 0.88, rise: 1.58, r0: 0.088, r1: 0.046, curveSide: -0.12 },
        ]
      : [
          { t: 0.84, ang: 1.04, reach: 1.48, rise: 1.06, r0: 0.118, r1: 0.064, curveSide: -0.18 },
          { t: 0.91, ang: 2.58, reach: 1.56, rise: 0.96, r0: 0.12, r1: 0.066, curveSide: 0.2 },
          { t: 0.94, ang: 4.12, reach: 1.46, rise: 1.1, r0: 0.114, r1: 0.062, curveSide: -0.16 },
          { t: 0.96, ang: 5.66, reach: 1.38, rise: 1.18, r0: 0.105, r1: 0.058, curveSide: 0.15 },
          // 2 Central-Crown Upper Limbs filling the entire upper dome lushly!
          { t: 0.98, ang: 1.82, reach: 0.9, rise: 1.54, r0: 0.09, r1: 0.047, curveSide: -0.12 },
          { t: 0.99, ang: 4.92, reach: 0.88, rise: 1.58, r0: 0.088, r1: 0.046, curveSide: 0.12 },
        ];

  mainLimbSpecs.forEach((cfg) => spawnBranchHierarchy(trunkCurve, cfg.t, cfg.ang, cfg));

  // 2B. 1 Sweeping Primary Limb from Leaning Sister Trunk (7th Primary Limb -> wide asymmetric silhouette!)
  spawnBranchHierarchy(sisterCurve, 0.94, mirrorSign === 1 ? 0.16 : 2.98, {
    reach: 1.4,
    rise: 0.92,
    r0: 0.082,
    r1: 0.044,
    curveSide: 0.15,
  });

  // 2C. Delicate Low Trunk-Sprout & Vine Twigs
  const lowSproutAnchors = [
    { pos: trunkCurve.getPointAt(0.58), ang: -0.82 * mirrorSign, len: 0.36, rise: 0.18 },
    { pos: trunkCurve.getPointAt(0.74), ang: 2.38 * mirrorSign, len: 0.4, rise: 0.22 },
    { pos: sisterCurve.getPointAt(0.54), ang: 0.36 * mirrorSign, len: 0.44, rise: 0.16 },
    { pos: vineCurve.getPointAt(0.68), ang: -0.24 * mirrorSign, len: 0.34, rise: 0.15 },
    { pos: vineCurve.getPointAt(0.98), ang: 0.46 * mirrorSign, len: 0.5, rise: 0.26 },
  ];

  lowSproutAnchors.forEach((sp) => {
    const dir = new THREE.Vector3(Math.cos(sp.ang) * sp.len, sp.rise, Math.sin(sp.ang) * sp.len);
    const tip = sp.pos.clone().add(dir);
    const mid = sp.pos.clone().addScaledVector(dir, 0.52);
    mid.y += 0.05;
    const spCurve = new THREE.CatmullRomCurve3([sp.pos, mid, tip]);
    addWoodLimb([sp.pos, mid, tip], 0.015, 0.0045, 3, 4, 0.4, 0.6, barkBoughRGB, barkTwigRGB, false, 0.02, 0);
    foliageNodes.push({
      curve: spCurve,
      tMin: 0.4,
      tMax: 1.0,
      dir: dir.clone().normalize(),
      flowerCount: 6,
      budCount: 2,
      leafCount: 6,
      radialSpread: 0.06,
      cloudScale: 0.58,
      tier: "accent",
      canDrape: false,
    });
  });

  // 3. Populate Hybrid AAA Foliage:
  //    (A) Lush Volumetric 3D Somei-Yoshino Sakura & Spring-Leaf Cloud Shells (`cloud` / `cloudLod1`)
  //    (B) ~2,000+ Real Sculpted 3D 5-Petal Hero Flowers & Golden Stamens (`canopy` / `canopyLod1`)
  //    (C) ~1,400+ Real Sculpted 3D V-Creased Spring Leaves (`leaves` / `leavesLod1`)
  let totalFlowersLod0 = 0;
  let totalBudsLod0 = 0;
  let totalLeavesLod0 = 0;

  foliageNodes.forEach((node, nIdx) => {
    const { curve, tMin, tMax, dir, flowerCount, budCount, leafCount, radialSpread, cloudScale, tier, canDrape } = node;
    const midPos = curve.getPointAt((tMin + tMax) * 0.5);
    const tipPos = curve.getPointAt(tMax);
    const radialOut = midPos.clone().sub(crownCenter);
    const distFromCrown = radialOut.length();
    if (distFromCrown > 1e-4) radialOut.divideScalar(distFromCrown);
    else radialOut.set(0, 1, 0);

    const baseAim = radialOut.clone().lerp(dir, 0.45).normalize();
    const heightAo = THREE.MathUtils.clamp((midPos.y - 1.6) / 3.5, 0, 1);
    const radialAo = THREE.MathUtils.clamp((distFromCrown - 0.8) / 2.7, 0, 1);
    const nodeAo = 0.8 + 0.1 * heightAo + 0.1 * radialAo;

    // A) Volumetric 3D Sakura Blossom & Leaf Cloud Shells (creates massive lush full-bloom volume!)
    const addCloudShell = (targetPart, anchor, aim, w, l, uv, tint, segX = 2, segY = 3) => {
      appendCurvedBotanicalSprig(
        targetPart,
        anchor,
        aim,
        _upY,
        w,
        l,
        l * 0.14,
        w * 0.05,
        w * 0.11,
        (rand() - 0.5) * 1.05,
        uv,
        (nIdx + Math.floor(rand() * 2)) % 2 === 1,
        tint,
        crownCenter,
        0.76,
        segX,
        segY,
      );
    };

    if (tier === "inner") {
      const puffD = (0.52 + rand() * 0.1) * cloudScale;
      append3DDomedCap(cloud, midPos, baseAim.clone().lerp(_upY, 0.4).normalize(), puffD, puffD * 0.32, 0, rand() * Math.PI * 2, SAKURA_CLOUD_UV.CLOUD_PUFF, cloudInnerRGB, 3);
      append3DDomedCap(cloudLod1, midPos, baseAim.clone().lerp(_upY, 0.4).normalize(), puffD * 1.18, puffD * 0.32, 0, rand() * Math.PI * 2, SAKURA_CLOUD_UV.CLOUD_PUFF, cloudInnerRGB, 2);
      for (let s = 0; s < 2; s++) {
        const sDir = baseAim.clone().applyAxisAngle(_upY, (s === 0 ? -0.85 : 0.85) + (rand() - 0.5) * 0.3).add(new THREE.Vector3(0, s === 0 ? -0.1 : 0.2, 0)).normalize();
        const uv = s === 1 ? SAKURA_CLOUD_UV.LEAF_MIX : SAKURA_CLOUD_UV.BLOOM_FULL;
        addCloudShell(cloud, midPos, sDir, 0.6 * cloudScale, 0.66 * cloudScale, uv, s === 0 ? cloudInnerRGB : cloudMidRGB);
        if (s === 0) addCloudShell(cloudLod1, midPos, sDir, 0.76 * cloudScale, 0.8 * cloudScale, uv, cloudMidRGB, 2, 2);
      }
    } else if (tier === "mid") {
      const puffD = (0.44 + rand() * 0.1) * cloudScale;
      append3DDomedCap(cloud, midPos, baseAim.clone().lerp(_upY, 0.35).normalize(), puffD, puffD * 0.3, 0.015, rand() * Math.PI * 2, SAKURA_CLOUD_UV.CLOUD_PUFF, cloudMidRGB, 3);
      for (let s = 0; s < 2; s++) {
        const sDir = baseAim.clone().applyAxisAngle(_upY, (s === 0 ? -0.7 : 0.7) + (rand() - 0.5) * 0.28).add(new THREE.Vector3(0, s === 1 ? 0.24 : -0.04, 0)).normalize();
        const uv = s === 1 ? SAKURA_CLOUD_UV.LEAF_MIX : SAKURA_CLOUD_UV.BLOOM_FULL;
        addCloudShell(cloud, midPos, sDir, 0.58 * cloudScale, 0.64 * cloudScale, uv, s === 1 ? cloudBrightRGB : cloudMidRGB);
        if (s === 0) addCloudShell(cloudLod1, midPos, sDir, 0.74 * cloudScale, 0.8 * cloudScale, uv, cloudMidRGB, 2, 2);
      }
    } else if (tier === "leafy" || tier === "outer") {
      const count = tier === "outer" ? 2 : 2;
      for (let s = 0; s < count; s++) {
        const sDir = baseAim.clone().applyAxisAngle(_upY, (s === 0 ? -0.58 : 0.58) + (rand() - 0.5) * 0.3).add(new THREE.Vector3(0, s === 1 ? 0.22 : -0.04, 0)).normalize();
        const uv = tier === "leafy" && s === 1 ? SAKURA_CLOUD_UV.LEAF_MIX : SAKURA_CLOUD_UV.BLOOM_FULL;
        addCloudShell(cloud, tipPos.clone().addScaledVector(dir, -0.08), sDir, 0.56 * cloudScale, 0.62 * cloudScale, uv, s === 0 ? cloudMidRGB : cloudBrightRGB);
        if (s === 0 && nIdx % 2 === 0) {
          addCloudShell(cloudLod1, tipPos.clone().addScaledVector(dir, -0.08), sDir, 0.78 * cloudScale, 0.84 * cloudScale, uv, cloudBrightRGB, 2, 2);
        }
      }
      if (canDrape) {
        appendWeeping3DRaceme(cloud, tipPos, 0.28 * cloudScale, (0.34 + rand() * 0.14) * cloudScale, nIdx * 1.43, cloudBrightRGB, crownCenter, SAKURA_CLOUD_UV.DRAPING_SPRAY);
      }
    } else {
      // Low trunk accent bloom + leaf tuft
      append3DDomedCap(cloud, tipPos, dir.clone().lerp(_upY, 0.35).normalize(), 0.36, 0.12, 0, rand() * Math.PI * 2, SAKURA_CLOUD_UV.CLOUD_PUFF, cloudBrightRGB, 2);
      addCloudShell(cloud, midPos, dir, 0.42, 0.46, SAKURA_CLOUD_UV.LEAF_MIX, cloudBrightRGB, 2, 2);
    }

    // B) Individual 3D Sculpted Rounded 5-Petal / Double Hero Blossoms emerging in crisp 3D relief along twigs & canopy surface
    for (let f = 0; f < flowerCount; f++) {
      const tAlong = THREE.MathUtils.lerp(tMin, tMax, Math.pow(rand(), 0.85));
      const stemPt = curve.getPointAt(tAlong);
      const phi = rand() * Math.PI * 2;
      const cosT = rand() * 2 - 1;
      const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
      const rOff = 0.02 + Math.pow(rand(), 0.72) * radialSpread;
      const fPos = new THREE.Vector3(
        stemPt.x + sinT * Math.cos(phi) * rOff,
        stemPt.y + cosT * rOff * 0.85,
        stemPt.z + sinT * Math.sin(phi) * rOff,
      );

      const fAim = new THREE.Vector3(
        sinT * Math.cos(phi) * 0.78 + radialOut.x * 0.42 + (rand() - 0.5) * 0.35,
        cosT * 0.55 + 0.25 + (rand() - 0.5) * 0.38,
        sinT * Math.sin(phi) * 0.78 + radialOut.z * 0.42 + (rand() - 0.5) * 0.35,
      ).normalize();

      const stageRoll = rand();
      const stage =
        tier === "inner" || (tier === "mid" && f % 2 === 1)
          ? "fill"
          : stageRoll < 0.12
            ? "double"
            : stageRoll < 0.34
              ? "half"
              : "full";
      const petalLen = (tier === "accent" ? 0.038 : 0.048) + rand() * 0.022;
      const paletteCol = flowerPalette[Math.floor(rand() * flowerPalette.length)];
      const localAo = THREE.MathUtils.clamp(nodeAo * (0.9 + (rOff / Math.max(0.04, radialSpread)) * 0.1), 0.74, 1.0);

      append3DCherryBlossom(canopy, fPos, fAim, petalLen, stage, rand, paletteCol, localAo, crownCenter, false);
      totalFlowersLod0++;

      if (f % 4 === 0) {
        append3DCherryBlossom(canopyLod1, fPos, fAim, petalLen * 1.4, "full", rand, paletteCol, localAo, crownCenter, true);
      }
    }

    // C) Plump 3D Pink Flower Buds along twig nodes & tips
    for (let b = 0; b < budCount; b++) {
      const tAlong = THREE.MathUtils.lerp(tMin + (tMax - tMin) * 0.35, tMax, rand());
      const stemPt = curve.getPointAt(tAlong);
      const ba = rand() * Math.PI * 2;
      const br = 0.014 + rand() * radialSpread * 0.55;
      const bPos = new THREE.Vector3(
        stemPt.x + Math.cos(ba) * br,
        stemPt.y + (rand() - 0.3) * br,
        stemPt.z + Math.sin(ba) * br,
      );
      const bAim = dir
        .clone()
        .add(new THREE.Vector3((rand() - 0.5) * 0.85, 0.25 + (rand() - 0.5) * 0.55, (rand() - 0.5) * 0.85))
        .normalize();
      append3DBlossomBud(canopy, bPos, bAim, 0.036 + rand() * 0.018, rand, budRGB, nodeAo, crownCenter);
      totalBudsLod0++;
    }

    // D) Sculpted 3D V-Creased Spring Cherry/Peach Leaves growing directly from twig axils
    for (let lf = 0; lf < leafCount; lf++) {
      const tAlong = THREE.MathUtils.lerp(tMin, tMax, (lf + 0.3 + rand() * 0.4) / Math.max(1, leafCount));
      const stemPt = curve.getPointAt(Math.min(1, tAlong));
      const la = lf * 2.39996 + rand() * 0.45;
      const lPos = new THREE.Vector3(
        stemPt.x + Math.cos(la) * 0.014,
        stemPt.y + (rand() - 0.5) * 0.016,
        stemPt.z + Math.sin(la) * 0.014,
      );
      const lDir = new THREE.Vector3(
        Math.cos(la) * 0.72 + dir.x * 0.55,
        (rand() - 0.28) * 0.62 + (tier === "leafy" ? 0.24 : -0.04),
        Math.sin(la) * 0.72 + dir.z * 0.55,
      ).normalize();

      const lLen = (tier === "leafy" ? 0.15 : 0.125) + rand() * 0.05;
      // Broad natural real cherry leaf blade proportions (~48-59% width-to-length ratio per user instruction!)
      const lWid = lLen * (0.48 + rand() * 0.11);
      const leafCol = leafPalette[Math.floor(rand() * leafPalette.length)];
      const leafAo = THREE.MathUtils.clamp(nodeAo * (0.9 + rand() * 0.12), 0.74, 1.0);

      append3DCherryLeaf(
        leaves,
        lPos,
        lDir,
        lLen,
        lWid,
        lLen * (0.2 + rand() * 0.18),
        lWid * 0.24,
        (rand() - 0.5) * 0.85,
        leafCol,
        leafAo,
        crownCenter,
        false,
      );
      totalLeavesLod0++;

      if (lf % 4 === 0) {
        append3DCherryLeaf(
          leavesLod1,
          lPos,
          lDir,
          lLen * 1.38,
          lWid * 1.38,
          lLen * 0.26,
          lWid * 0.26,
          (rand() - 0.5) * 0.7,
          leafCol,
          leafAo,
          crownCenter,
          true,
        );
      }
    }
  });

  console.log(
    `[Tree seed=${seed}] Hybrid LOD0: Cloud=${cloud.indices.length / 3} tris + ${totalFlowersLod0} 3D flowers + ${totalBudsLod0} buds + ${totalLeavesLod0} 3D leaves | Wood=${wood.indices.length / 3}, Canopy=${canopy.indices.length / 3}, Leaves=${leaves.indices.length / 3} | LOD1 total=${(woodLod1.indices.length + cloudLod1.indices.length + canopyLod1.indices.length + leavesLod1.indices.length) / 3} tris`,
  );

  const woodMatDef = {
    name: "PeachBark1KPBR",
    doubleSided: false,
    baseColorTex: 0,
    normalTex: 1,
    normalScale: 1.38,
    mrTex: 2,
    aoStrength: 0.62,
    roughnessFactor: 0.95,
    metallicFactor: 0.0,
  };

  const cloudMatDef = {
    name: "SakuraCloudAtlasPBR",
    doubleSided: true,
    alphaMode: "MASK",
    alphaCutoff: 0.46,
    baseColorTex: 3,
    normalTex: 4,
    normalScale: 0.42,
    mrTex: 5,
    aoStrength: 0.25,
    roughnessFactor: 1.0,
    metallicFactor: 0.0,
  };

  const blossomMatDef = {
    name: "SculptedBlossomPetalPBR",
    doubleSided: true,
    baseColorTex: 6,
    normalTex: 7,
    normalScale: 0.45,
    mrTex: 8,
    aoStrength: 0.3,
    roughnessFactor: 1.0,
    metallicFactor: 0.0,
  };

  const leafMatDef = {
    name: "SculptedSpringLeafPBR",
    doubleSided: true,
    baseColorTex: 9,
    normalTex: 10,
    normalScale: 0.65,
    mrTex: 11,
    aoStrength: 0.35,
    roughnessFactor: 1.0,
    metallicFactor: 0.0,
  };

  return {
    images: [
      { name: "peach-bark-color", path: path.join(PROCESSED_DIR, "peach-bark-color.jpg"), mimeType: "image/jpeg", repeat: true },
      { name: "peach-bark-normal", path: path.join(PROCESSED_DIR, "peach-bark-normal.jpg"), mimeType: "image/jpeg", repeat: true },
      { name: "peach-bark-mr", path: path.join(PROCESSED_DIR, "peach-bark-mr.jpg"), mimeType: "image/jpeg", repeat: true },
      { name: "sakura-cloud-atlas-color", path: path.join(PROCESSED_DIR, "sakura-cloud-atlas-color.png"), mimeType: "image/png", repeat: false },
      { name: "sakura-cloud-atlas-normal", path: path.join(PROCESSED_DIR, "sakura-cloud-atlas-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "sakura-cloud-atlas-mr", path: path.join(PROCESSED_DIR, "sakura-cloud-atlas-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "petal-silk-color", path: path.join(PROCESSED_DIR, "petal-silk-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "petal-silk-normal", path: path.join(PROCESSED_DIR, "petal-silk-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "petal-silk-mr", path: path.join(PROCESSED_DIR, "petal-silk-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "leaf-vein-color", path: path.join(PROCESSED_DIR, "leaf-vein-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "leaf-vein-normal", path: path.join(PROCESSED_DIR, "leaf-vein-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "leaf-vein-mr", path: path.join(PROCESSED_DIR, "leaf-vein-mr.jpg"), mimeType: "image/jpeg", repeat: false },
    ],
    meshes: [
      { name: "Wood", part: wood, material: woodMatDef },
      { name: "Cloud", part: cloud, material: cloudMatDef },
      { name: "Canopy", part: canopy, material: blossomMatDef },
      { name: "Leaves", part: leaves, material: leafMatDef },
      { name: "WoodLOD1", part: woodLod1, material: { ...woodMatDef, name: "PeachBark1KPBRLOD1" } },
      { name: "CloudLOD1", part: cloudLod1, material: { ...cloudMatDef, name: "SakuraCloudAtlasPBRLOD1" } },
      { name: "CanopyLOD1", part: canopyLod1, material: { ...blossomMatDef, name: "SculptedBlossomPetalPBRLOD1" } },
      { name: "LeavesLOD1", part: leavesLod1, material: { ...leafMatDef, name: "SculptedSpringLeafPBRLOD1" } },
    ],
  };
}

// ============================================================================
// 2. TRUE SCULPTED 3D BVLGARI PASTEL-PINK GARDEN ROSE BUSHES ("KHÓM HOA HỒNG 3D")
//    100% Solid Opaque PBR 3D Geometry: Multi-Ring Cupped & Recurved Rose Petals,
//    Green Calyx Receptacles & 5 Pointed Sepals, Pointed Rosebuds, Arching Stems
//    & V-Creased Compound 3D Rose Leaves (ZERO flat alpha cards / ZERO cut glitches!)
// ============================================================================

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

/**
 * Sculpts a single curved, transversely cupped 3D rose petal with authentic outward-rolled upper lip
 * (or inward-tucked pointed bud tip when `isBud = true`).
 */
function appendSculptedRosePetal(
  part,
  center,
  bX,
  bY,
  bZ,
  azim,
  rBase,
  petalH,
  petalW,
  openTilt,
  cupDepth,
  lipCurl,
  spiralSkew,
  rufflePhase,
  colBaseRGB,
  colTipRGB,
  segX = 3,
  segY = 3,
  isBud = false,
  rimTintRGB = null,
) {
  const ca = Math.cos(azim);
  const sa = Math.sin(azim);
  _rRad.set(bX.x * ca + bZ.x * sa, bX.y * ca + bZ.y * sa, bX.z * ca + bZ.z * sa).normalize();
  _rTan.set(-bX.x * sa + bZ.x * ca, -bX.y * sa + bZ.y * ca, -bX.z * sa + bZ.z * ca).normalize();

  const cols = segX + 1;
  const rows = segY + 1;
  const gridPos = new Array(cols * rows);
  const gridUv = new Array(cols * rows);
  const gridCol = new Array(cols * rows);

  for (let iy = 0; iy <= segY; iy++) {
    const ty = iy / segY; // 0 = base claw -> 1 = top petal lip
    // Broad rounded velvet rose petal silhouette (or pointed tulip bud silhouette when isBud)
    const wEnv = isBud
      ? 0.24 + 0.76 * Math.sin(Math.pow(ty, 0.72) * Math.PI * 0.94)
      : ty < 0.001
        ? 0.22
        : 0.22 + 0.78 * Math.pow(Math.sin(ty * Math.PI * 0.78), 0.62);

    const baseRowRGB = lerpRGB(colBaseRGB, colTipRGB, Math.pow(ty, 0.82));
    // Optional painted watercolor petal-rim band (e.g., Ivory-White Rose with Sky-Blue Petal Edges!)
    const rimMix = rimTintRGB ? Math.pow(Math.max(0, (ty - 0.56) / 0.44), 1.25) : 0;
    const rowRGB = rimTintRGB && rimMix > 0 ? lerpRGB(baseRowRGB, rimTintRGB, rimMix) : baseRowRGB;

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const nx = tx * 2 - 1; // -1..+1 across petal width

      // Soft rounded semicircular top corners so petals never look rectangular
      const topCornerDrop = isBud ? nx * nx * 0.08 * ty : nx * nx * 0.14 * Math.pow(ty, 1.45);
      const tLen = Math.max(0, ty - topCornerDrop);
      const s = tLen * petalH;

      // Progressive opening flare + authentic rose upper-lip outward recurve
      const tiltAtT = openTilt * (0.52 + 0.52 * ty);
      const lipFactor = Math.pow(Math.max(0, ty - 0.5) / 0.5, 1.75);
      const budPinch = isBud ? -Math.pow(ty, 2.2) * petalW * 0.34 : 0;

      // Transverse teacup concavity wraps petal smoothly around the rose heart
      const cupInward = -nx * nx * cupDepth * petalW * Math.sin(ty * Math.PI * 0.88);
      // Slight spiral asymmetry so each petal tucks gracefully inside its neighbor
      const spiralOff = nx * spiralSkew * petalW * 0.16 * ty;
      // Delicate organic velvet edge ruffle on outer petals
      const ruffle = isBud
        ? 0
        : Math.sin(nx * Math.PI * 1.45 + rufflePhase) * 0.026 * petalW * Math.pow(ty, 1.4);

      const rOut = rBase + s * Math.sin(tiltAtT) + lipFactor * lipCurl * petalH + cupInward + spiralOff + ruffle + budPinch;
      const yUp = s * Math.cos(tiltAtT) - Math.pow(Math.max(0, ty - 0.62) / 0.38, 2.0) * Math.max(0, lipCurl) * petalH * 0.4;
      const xTan = nx * petalW * 0.5 * wEnv;

      const p = new THREE.Vector3()
        .copy(center)
        .addScaledVector(_rRad, rOut)
        .addScaledVector(bY, yUp)
        .addScaledVector(_rTan, xTan);

      const gIdx = iy * cols + ix;
      gridPos[gIdx] = p;
      gridUv[gIdx] = [tx, ty * 0.91];
      gridCol[gIdx] = rowRGB;
    }
  }

  // Analytical smooth surface normals aligned with CCW front-face winding (a, d, c, a, c, b -> _rU x _rV)
  // so upper/inner sunlit petal surfaces face upward/inward and DoubleSide undersides flip cleanly outward
  const baseIdx = part.positions.length / 3;

  for (let iy = 0; iy <= segY; iy++) {
    for (let ix = 0; ix <= segX; ix++) {
      const gIdx = iy * cols + ix;
      const p = gridPos[gIdx];
      const pL = gridPos[iy * cols + Math.max(0, ix - 1)];
      const pR = gridPos[iy * cols + Math.min(segX, ix + 1)];
      const pD = gridPos[Math.max(0, iy - 1) * cols + ix];
      const pU = gridPos[Math.min(segY, iy + 1) * cols + ix];

      _rU.subVectors(pR, pL);
      _rV.subVectors(pU, pD);
      _rNorm.crossVectors(_rU, _rV);
      if (_rNorm.lengthSq() < 1e-8) _rNorm.copy(bY);
      else _rNorm.normalize();

      // Smooth crown-axis blend on open rose petals so sunlit upper faces glow brightly like hydrangea domes
      // while still preserving clear concentric petal folds (buds keep pure analytical surface normals)
      if (!isBud) {
        _rNorm.lerp(bY, 0.34).normalize();
      }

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

/**
 * Sculpts the 3D green rose receptacle bulb & 5 pointed emerald calyx sepals cradling a rose or rosebud.
 */
function appendSculptedRoseCalyx(leafPart, center, bX, bY, bZ, radius, sepalLen, budHugMode, spin, rand) {
  const baseGreen = hexToLinearRGB("#5a8c3c");
  const tipGreen = hexToLinearRGB("#76aa50");

  // 1. Plump tapered green receptacle cup directly beneath petal base (8 radial x 2 height rings)
  const radSegs = 7;
  const cupH = radius * 1.15;
  const baseIdx = leafPart.positions.length / 3;
  const profile = [
    { y: -cupH, r: radius * 0.28, v: 0.05 },
    { y: -cupH * 0.42, r: radius * 0.88, v: 0.45 },
    { y: 0.008, r: radius * 0.96, v: 0.82 },
  ];
  profile.forEach((ring) => {
    for (let j = 0; j <= radSegs; j++) {
      const a = (j / radSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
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
      const a = baseIdx + i * stride + j;
      const b = baseIdx + (i + 1) * stride + j;
      const c = baseIdx + (i + 1) * stride + (j + 1);
      const d = baseIdx + i * stride + (j + 1);
      leafPart.indices.push(a, d, c, a, c, b);
    }
  }

  // 2. 5 Slender Pointed 3D Green Calyx Sepals (hugging tightly upward on buds, flaring gracefully on open roses!)
  for (let k = 0; k < 5; k++) {
    const a = spin + (k * Math.PI * 2) / 5 + (rand() - 0.5) * 0.14;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    _rRad.set(bX.x * ca + bZ.x * sa, bX.y * ca + bZ.y * sa, bX.z * ca + bZ.z * sa).normalize();
    _rTan.set(-bX.x * sa + bZ.x * ca, -bX.y * sa + bZ.y * ca, -bX.z * sa + bZ.z * ca).normalize();

    const sW = radius * 0.42;
    const sL = sepalLen * (0.9 + rand() * 0.22);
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
      // Hugging upward around the pointed rosebud with delicate outward-flicked green tips (like BVLGARI photo!)
      pushS(radius * 0.88, -0.002, -sW * 0.55, 0.2, 0.05, baseGreen);
      pushS(radius * 0.88, -0.002, sW * 0.55, 0.8, 0.05, baseGreen);
      pushS(radius * 1.18, sL * 0.54, -sW * 0.34, 0.25, 0.55, tipGreen);
      pushS(radius * 1.18, sL * 0.54, sW * 0.34, 0.75, 0.55, tipGreen);
      pushS(radius * 1.38 + sL * 0.28, sL * 0.96, 0, 0.5, 0.98, tipGreen);
    } else {
      // Spreading gracefully beneath the outer rose bowl
      pushS(radius * 0.85, -0.002, -sW * 0.55, 0.2, 0.05, baseGreen);
      pushS(radius * 0.85, -0.002, sW * 0.55, 0.8, 0.05, baseGreen);
      pushS(radius * 0.9 + sL * 0.58, sL * 0.04, -sW * 0.3, 0.25, 0.55, tipGreen);
      pushS(radius * 0.9 + sL * 0.58, sL * 0.04, sW * 0.3, 0.75, 0.55, tipGreen);
      pushS(radius * 0.9 + sL * 1.02, -sL * 0.24, 0, 0.5, 0.98, tipGreen);
    }

    leafPart.indices.push(
      bV + 0, bV + 1, bV + 3,
      bV + 0, bV + 3, bV + 2,
      bV + 2, bV + 3, bV + 4,
    );
  }
}

/**
 * Harmonious 60% Crystal Sky Blue/Green + 40% Soft Pastel Pink & Creamy Pearl-White Rose Palette:
 *  0: Crystal Sky-Blue Rose (vibrant azure-sky blue)
 *  1: Luxury Ivory-White Rose with Painted Sky-Blue Petal Rims
 *  2: Dreamy Ice Baby-Blue Pastel Rose
 *  3: Fresh Chartreuse Lime-Green Garden Rose
 *  4: Soft Baby-Blush Pastel Pink Rose
 *  5: Sweet Lively Candy-Blush Pastel Pink Rose
 *  6: Creamy Pearl-White Bridal Rose
 */
const BRIDAL_ROSE_PALETTE = [
  // 0. Crystal Sky-Blue Rose (Image 2 — luminous vibrant sky-blue petals!)
  {
    heartBase: hexToLinearRGB("#218ed4"),
    heartTip: hexToLinearRGB("#5bc4f5"),
    midBase: hexToLinearRGB("#3baee8"),
    midTip: hexToLinearRGB("#8cd9fc"),
    outerBase: hexToLinearRGB("#5ec7f5"),
    outerTip: hexToLinearRGB("#c4efff"),
    rimTint: null,
  },
  // 1. Luxury Ivory-White Rose with Sky-Blue Painted Petal Edges (Image 3 — couture white + blue tip!)
  {
    heartBase: hexToLinearRGB("#f5edd2"),
    heartTip: hexToLinearRGB("#fffdf6"),
    midBase: hexToLinearRGB("#fbf9ef"),
    midTip: hexToLinearRGB("#ffffff"),
    outerBase: hexToLinearRGB("#f6fbff"),
    outerTip: hexToLinearRGB("#ffffff"),
    rimTint: hexToLinearRGB("#59a2ee"),
  },
  // 2. Dreamy Ice Baby-Blue Pastel Rose (Image 4 — airy soft sky-pastel blue!)
  {
    heartBase: hexToLinearRGB("#63add8"),
    heartTip: hexToLinearRGB("#aad8f0"),
    midBase: hexToLinearRGB("#87c6e8"),
    midTip: hexToLinearRGB("#cdeaf9"),
    outerBase: hexToLinearRGB("#addcf4"),
    outerTip: hexToLinearRGB("#eaf7fe"),
    rimTint: null,
  },
  // 3. Fresh Lime-Green / Chartreuse Apple-Green Rose (Image 1 — fresh crisp lime highlight!)
  {
    heartBase: hexToLinearRGB("#7ec01a"),
    heartTip: hexToLinearRGB("#b8e642"),
    midBase: hexToLinearRGB("#9cd82c"),
    midTip: hexToLinearRGB("#cff26c"),
    outerBase: hexToLinearRGB("#b7e548"),
    outerTip: hexToLinearRGB("#e6fa9b"),
    rimTint: null,
  },
  // 4. Signature Soft Baby-Blush Pink Rose (luminous romantic BVLGARI pink)
  {
    heartBase: hexToLinearRGB("#eb7fa6"),
    heartTip: hexToLinearRGB("#ffc2d8"),
    midBase: hexToLinearRGB("#f79ec0"),
    midTip: hexToLinearRGB("#ffdbe8"),
    outerBase: hexToLinearRGB("#ffbed6"),
    outerTip: hexToLinearRGB("#fff0f6"),
    rimTint: null,
  },
  // 5. Sweet Lively Pastel Rose-Pink Hero Accent (pops vividly against green meadow grass!)
  {
    heartBase: hexToLinearRGB("#df588c"),
    heartTip: hexToLinearRGB("#ff8ab6"),
    midBase: hexToLinearRGB("#f074a4"),
    midTip: hexToLinearRGB("#ffaccb"),
    outerBase: hexToLinearRGB("#ff95bc"),
    outerTip: hexToLinearRGB("#ffd6e6"),
    rimTint: null,
  },
  // 6. Creamy Pearl-White Bridal Rose with Soft Blush-Pink Rim
  {
    heartBase: hexToLinearRGB("#f7ebd6"),
    heartTip: hexToLinearRGB("#fffdf8"),
    midBase: hexToLinearRGB("#fff9f2"),
    midTip: hexToLinearRGB("#ffffff"),
    outerBase: hexToLinearRGB("#fff7fa"),
    outerTip: hexToLinearRGB("#ffffff"),
    rimTint: hexToLinearRGB("#ffa8c8"),
  },
  // 7. Warm Pastel Peach-Blush Rose (soft romantic bridge between pink & cream)
  {
    heartBase: hexToLinearRGB("#f2969c"),
    heartTip: hexToLinearRGB("#ffd0cc"),
    midBase: hexToLinearRGB("#fab2b5"),
    midTip: hexToLinearRGB("#ffe2df"),
    outerBase: hexToLinearRGB("#ffcbc9"),
    outerTip: hexToLinearRGB("#fff2f0"),
    rimTint: null,
  },
];

/**
 * Sculpts a complete 3D Luxury Bridal Pastel Rose (`stage = "full"` or `"half"`)
 * with concentric Fibonacci cupped & recurved 3D petals, inner golden-cream stamens & fresh green calyx!
 */
function appendSculpted3DRose(rosePart, leafPart, center, aimDir, diameter, stage, rand, paletteSpec) {
  _rY.copy(aimDir).normalize();
  _rX.crossVectors(_upY, _rY);
  if (_rX.lengthSq() < 1e-5) _rX.crossVectors(_upZ, _rY);
  _rX.normalize();
  _rZ.crossVectors(_rX, _rY).normalize();

  const rad = diameter * 0.5;
  const spin0 = rand() * Math.PI * 2;

  const { heartBase, heartTip, midBase, midTip, outerBase, outerTip, rimTint } = paletteSpec;

  // 1. 3D Green Receptacle & 5 Calyx Sepals cradling the bloom base
  appendSculptedRoseCalyx(leafPart, center, _rX, _rY, _rZ, rad * 0.25, rad * 0.42, false, spin0, rand);

  // 2. Concentric Fibonacci Rose Petal Rings — Lush Deep Teacup BVLGARI / French Romantica Proportions
  const rings =
    stage === "half"
      ? [
          { count: 5, rBase: rad * 0.07, h: rad * 0.76, w: rad * 0.64, tilt: 0.16, cup: 0.32, curl: 0.06, skew: 0.68, cB: heartBase, cT: heartTip, sx: 3, sy: 2, aOff: spin0 },
          { count: 6, rBase: rad * 0.15, h: rad * 0.9, w: rad * 0.86, tilt: 0.32, cup: 0.3, curl: 0.16, skew: 0.45, cB: midBase, cT: midTip, sx: 4, sy: 3, aOff: spin0 + 0.55 },
          { count: 6, rBase: rad * 0.23, h: rad * 0.96, w: rad * 0.98, tilt: 0.5, cup: 0.28, curl: 0.24, skew: 0.26, cB: outerBase, cT: outerTip, sx: 4, sy: 3, aOff: spin0 + 1.12 },
        ]
      : stage === "peony"
        ? [
            // Lush 5-ring ruffled luxury Peony / Garden Rose / Pompon Dahlia (34 overlapping petals, crisp rosette heart)
            { count: 5, rBase: rad * 0.06, h: rad * 0.60, w: rad * 0.56, tilt: 0.14, cup: 0.38, curl: 0.04, skew: 0.8, cB: heartBase, cT: heartTip, sx: 3, sy: 2, aOff: spin0 },
            { count: 6, rBase: rad * 0.13, h: rad * 0.76, w: rad * 0.76, tilt: 0.28, cup: 0.34, curl: 0.12, skew: 0.58, cB: heartBase, cT: midTip, sx: 3, sy: 2, aOff: spin0 + 0.5 },
            { count: 7, rBase: rad * 0.2, h: rad * 0.88, w: rad * 0.92, tilt: 0.46, cup: 0.3, curl: 0.2, skew: 0.38, cB: midBase, cT: midTip, sx: 3, sy: 2, aOff: spin0 + 1.0 },
            { count: 8, rBase: rad * 0.27, h: rad * 0.98, w: rad * 1.04, tilt: 0.66, cup: 0.26, curl: 0.26, skew: 0.22, cB: midBase, cT: outerTip, sx: 3, sy: 2, aOff: spin0 + 1.5 },
            { count: 8, rBase: rad * 0.33, h: rad * 1.05, w: rad * 1.12, tilt: 0.88, cup: 0.2, curl: 0.32, skew: 0.14, cB: outerBase, cT: outerTip, sx: 3, sy: 2, aOff: spin0 + 2.0 },
          ]
      : stage === "rosette"
        ? [
            // Compact 4-ring sculpted Garden Rose / Dahlia rosette (26 petals, lightweight for ultra-dense packing)
            { count: 5, rBase: rad * 0.07, h: rad * 0.64, w: rad * 0.58, tilt: 0.18, cup: 0.34, curl: 0.06, skew: 0.72, cB: heartBase, cT: heartTip, sx: 3, sy: 2, aOff: spin0 },
            { count: 6, rBase: rad * 0.15, h: rad * 0.8, w: rad * 0.8, tilt: 0.38, cup: 0.3, curl: 0.16, skew: 0.48, cB: midBase, cT: midTip, sx: 3, sy: 2, aOff: spin0 + 0.52 },
            { count: 7, rBase: rad * 0.23, h: rad * 0.93, w: rad * 0.96, tilt: 0.6, cup: 0.26, curl: 0.24, skew: 0.28, cB: midBase, cT: outerTip, sx: 3, sy: 2, aOff: spin0 + 1.04 },
            { count: 8, rBase: rad * 0.3, h: rad * 1.02, w: rad * 1.08, tilt: 0.82, cup: 0.22, curl: 0.28, skew: 0.16, cB: outerBase, cT: outerTip, sx: 3, sy: 2, aOff: spin0 + 1.56 },
          ]
      : stage === "french"
        ? [
            // Deeply-cupped 5-ring French Garden Rose (Romantica / Meilland rosette heart + lush outer teacup)
            { count: 5, rBase: rad * 0.06, h: rad * 0.62, w: rad * 0.56, tilt: 0.14, cup: 0.36, curl: 0.04, skew: 0.78, cB: heartBase, cT: heartTip, sx: 3, sy: 2, aOff: spin0 },
            { count: 6, rBase: rad * 0.13, h: rad * 0.78, w: rad * 0.76, tilt: 0.29, cup: 0.33, curl: 0.12, skew: 0.56, cB: heartBase, cT: midTip, sx: 3, sy: 2, aOff: spin0 + 0.48 },
            { count: 7, rBase: rad * 0.2, h: rad * 0.9, w: rad * 0.92, tilt: 0.47, cup: 0.3, curl: 0.2, skew: 0.36, cB: midBase, cT: midTip, sx: 4, sy: 3, aOff: spin0 + 0.96 },
            { count: 8, rBase: rad * 0.27, h: rad * 0.99, w: rad * 1.04, tilt: 0.67, cup: 0.26, curl: 0.26, skew: 0.22, cB: midBase, cT: outerTip, sx: 4, sy: 3, aOff: spin0 + 1.44 },
            { count: 8, rBase: rad * 0.33, h: rad * 1.06, w: rad * 1.12, tilt: 0.88, cup: 0.21, curl: 0.32, skew: 0.14, cB: outerBase, cT: outerTip, sx: 4, sy: 3, aOff: spin0 + 1.92 },
          ]
        : [
            { count: 5, rBase: rad * 0.08, h: rad * 0.64, w: rad * 0.58, tilt: 0.2, cup: 0.3, curl: 0.06, skew: 0.72, cB: heartBase, cT: heartTip, sx: 3, sy: 2, aOff: spin0 },
            { count: 6, rBase: rad * 0.16, h: rad * 0.82, w: rad * 0.8, tilt: 0.4, cup: 0.28, curl: 0.16, skew: 0.48, cB: midBase, cT: midTip, sx: 4, sy: 3, aOff: spin0 + 0.52 },
            { count: 7, rBase: rad * 0.24, h: rad * 0.94, w: rad * 0.96, tilt: 0.62, cup: 0.26, curl: 0.24, skew: 0.28, cB: midBase, cT: outerTip, sx: 4, sy: 3, aOff: spin0 + 1.04 },
            { count: 8, rBase: rad * 0.3, h: rad * 1.02, w: rad * 1.08, tilt: 0.84, cup: 0.22, curl: 0.28, skew: 0.16, cB: outerBase, cT: outerTip, sx: 4, sy: 3, aOff: spin0 + 1.56 },
          ];

  rings.forEach((ring, rIdx) => {
    for (let p = 0; p < ring.count; p++) {
      const azim = ring.aOff + (p * Math.PI * 2) / ring.count + (rand() - 0.5) * 0.16;
      const hVar = ring.h * (0.94 + rand() * 0.12);
      const wVar = ring.w * (0.94 + rand() * 0.12);
      const tiltVar = ring.tilt + (rand() - 0.5) * 0.08;
      // Subtle vertical elevation per ring so inner heart petals never clip underneath outer bowl
      const ringCenter = center.clone().addScaledVector(_rY, (rings.length - 1 - rIdx) * rad * 0.028);

      appendSculptedRosePetal(
        rosePart,
        ringCenter,
        _rX,
        _rY,
        _rZ,
        azim,
        ring.rBase,
        hVar,
        wVar,
        tiltVar,
        ring.cup,
        ring.curl,
        ring.skew,
        azim * 2.3 + rIdx,
        ring.cB,
        ring.cT,
        ring.sx,
        ring.sy,
        false,
        rIdx >= 1 ? rimTint : null,
      );
    }
  });

  // 3. Delicate Warm Golden-Cream Stamen Cushion peeking subtly inside full-bloom garden roses
  if (stage === "full") {
    const sCount = 6;
    const sH = rad * 0.28;
    const sR = rad * 0.12;
    const sW = rad * 0.032;
    for (let k = 0; k < sCount; k++) {
      const a = spin0 + 0.4 + (k * Math.PI * 2) / sCount;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      _rRad.set(_rX.x * ca + _rZ.x * sa, _rX.y * ca + _rZ.y * sa, _rX.z * ca + _rZ.z * sa);
      _rTan.set(-_rX.x * sa + _rZ.x * ca, -_rX.y * sa + _rZ.y * ca, -_rX.z * sa + _rZ.z * ca);

      const bIdx = rosePart.positions.length / 3;
      const p0 = center.clone().addScaledVector(_rY, rad * 0.08);
      const p1 = center.clone().addScaledVector(_rY, rad * 0.08 + sH).addScaledVector(_rRad, sR).addScaledVector(_rTan, -sW);
      const p2 = center.clone().addScaledVector(_rY, rad * 0.08 + sH).addScaledVector(_rRad, sR).addScaledVector(_rTan, sW);

      [
        [p0, _roseStamenBaseRGB],
        [p1, _roseStamenTipRGB],
        [p2, _roseStamenTipRGB],
      ].forEach(([pt, rgb]) => {
        rosePart.positions.push(pt.x, pt.y, pt.z);
        rosePart.normals.push(_rY.x, _rY.y, _rY.z);
        rosePart.uvs.push(0.5, 0.97);
        rosePart.colors.push(rgb[0], rgb[1], rgb[2]);
      });
      rosePart.indices.push(bIdx, bIdx + 1, bIdx + 2);
    }
  }
}

/**
 * Sculpts a plump pointed 3D Pastel Rosebud hugged tightly by 5 pointed fresh-green sepals!
 */
function appendSculpted3DRoseBud(rosePart, leafPart, center, aimDir, budHeight, rand, paletteSpec) {
  _rY.copy(aimDir).normalize();
  _rX.crossVectors(_upY, _rY);
  if (_rX.lengthSq() < 1e-5) _rX.crossVectors(_upZ, _rY);
  _rX.normalize();
  _rZ.crossVectors(_rX, _rY).normalize();

  const spin0 = rand() * Math.PI * 2;
  const budR = budHeight * 0.28;

  // Plump fresh-green receptacle & 5 tall hugging sepals curving gracefully up around the bud
  appendSculptedRoseCalyx(leafPart, center, _rX, _rY, _rZ, budR * 0.72, budHeight * 0.82, true, spin0, rand);

  const budBase = paletteSpec.midBase;
  const budTip = paletteSpec.outerTip;

  // 5 tight spiraled teardrop petals forming an authentic opening pink rosebud
  for (let p = 0; p < 5; p++) {
    const azim = spin0 + 0.31 + (p * Math.PI * 2) / 5;
    const outerLift = p >= 3 ? 0.14 : 0.06;
    appendSculptedRosePetal(
      rosePart,
      center,
      _rX,
      _rY,
      _rZ,
      azim,
      budR * (0.28 + (p % 2) * 0.1),
      budHeight * (0.94 + (p % 2) * 0.08),
      budHeight * 0.62,
      outerLift,
      0.34,
      p >= 3 ? 0.08 : -0.06,
      0.55,
      azim,
      budBase,
      budTip,
      2,
      2,
      true,
      paletteSpec.rimTint,
    );
  }
}

/**
 * Sculpts a single 3D V-creased oval-pointed garden rose leaflet (8 tris, solid opaque veined PBR).
 */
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
    _rNorm
      .set(0, 0, 0)
      .addScaledVector(xAxis, nLocalX)
      .addScaledVector(yAxis, nLocalY)
      .addScaledVector(zAxis, nLocalZ)
      .normalize();
    leafPart.positions.push(_rPt.x, _rPt.y, _rPt.z);
    leafPart.normals.push(_rNorm.x, _rNorm.y, _rNorm.z);
    leafPart.uvs.push(u, v);
    leafPart.colors.push(leafRGB[0] * shade, leafRGB[1] * shade, leafRGB[2] * shade);
  };

  // Classic broad ovate-pointed rose leaflet silhouette (petiole -> plump lower/upper belly -> crisp apex)
  pushV(0, 0, 0, 0.5, 0.03, 0, 0.98, -0.18, 0.88); // 0: base
  pushV(-width * 0.5, vFold, length * 0.36, 0.04, 0.38, -0.34, 0.94, 0.04, 0.98); // 1: lower-left
  pushV(0, -archDrop * 0.14, length * 0.38, 0.5, 0.4, 0, 0.99, 0.08, 0.96); // 2: lower-midrib
  pushV(width * 0.5, vFold, length * 0.36, 0.96, 0.38, 0.34, 0.94, 0.04, 0.98); // 3: lower-right
  pushV(-width * 0.38, vFold * 0.72 - archDrop * 0.46, length * 0.74, 0.12, 0.74, -0.28, 0.91, 0.28, 1.03); // 4: upper-left
  pushV(0, -archDrop * 0.54, length * 0.75, 0.5, 0.75, 0, 0.94, 0.32, 1.0); // 5: upper-midrib
  pushV(width * 0.38, vFold * 0.72 - archDrop * 0.46, length * 0.74, 0.88, 0.74, 0.28, 0.91, 0.28, 1.03); // 6: upper-right
  pushV(0, -archDrop, length, 0.5, 0.99, 0, 0.86, 0.5, 1.05); // 7: pointed tip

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

/**
 * Sculpts a natural 3- or 5-leaflet compound 3D garden rose leaf sprig sprouting from `anchor` along `growDir`.
 */
function appendSculpted3DRoseLeafSprig(stemPart, leafPart, anchor, growDir, scale, isFiveLeaf, rand) {
  const stemRGB = hexToLinearRGB("#447430");
  const leafPalette = [
    hexToLinearRGB("#ffffff"),
    hexToLinearRGB("#f2fce8"),
    hexToLinearRGB("#e6f5dc"),
  ];
  const leafCol = leafPalette[Math.floor(rand() * leafPalette.length)];

  const dir = growDir.clone().normalize();
  let right = new THREE.Vector3().crossVectors(_upY, dir);
  if (right.lengthSq() < 1e-5) right.crossVectors(_upZ, dir);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();

  const petioleLen = (isFiveLeaf ? 0.17 : 0.11) * scale;
  const pMid = anchor.clone().addScaledVector(dir, petioleLen * 0.55).addScaledVector(up, 0.015 * scale);
  const pEnd = anchor.clone().addScaledVector(dir, petioleLen).addScaledVector(up, -0.01 * scale);
  appendTaperedLimb(stemPart, [anchor, pMid, pEnd], 0.0055 * scale, 0.003 * scale, 2, 4, 1, 1, stemRGB, stemRGB, false);

  // Terminal leaflet at tip
  const termLen = 0.115 * scale * (0.9 + rand() * 0.2);
  appendSculpted3DRoseLeaflet(
    leafPart,
    pEnd,
    dir.clone().addScaledVector(up, -0.12).normalize(),
    termLen,
    termLen * 0.64,
    termLen * 0.24,
    termLen * 0.12,
    (rand() - 0.5) * 0.24,
    leafCol,
  );

  // Side leaflet pairs (1 pair for 3-leaflet, 2 pairs for 5-leaflet)
  const pairFracs = isFiveLeaf ? [0.42, 0.74] : [0.58];
  pairFracs.forEach((f, pIdx) => {
    const node = anchor.clone().lerp(pEnd, f);
    const lLen = (pIdx === 0 && isFiveLeaf ? 0.088 : 0.098) * scale * (0.9 + rand() * 0.18);
    [-1, 1].forEach((side) => {
      const sideDir = dir
        .clone()
        .multiplyScalar(0.45)
        .addScaledVector(right, side * 0.88)
        .addScaledVector(up, 0.12 - pIdx * 0.06)
        .normalize();
      appendSculpted3DRoseLeaflet(
        leafPart,
        node,
        sideDir,
        lLen,
        lLen * 0.64,
        lLen * 0.22,
        lLen * 0.12,
        side * 0.22 + (rand() - 0.5) * 0.2,
        leafCol,
      );
    });
  });
}

/**
 * Authentic Multi-Tone Watercolor Ombre Hydrangea Mophead Palettes (Hydrangea macrophylla),
 * modeled directly after real sunlit pastel garden hydrangeas:
 *  0: Butter-Cream Yellow -> Soft Pastel Blush-Pink ombre
 *  1: Creamy Ivory-Mint -> Dreamy Powder Sky-Blue / Periwinkle ombre
 *  2: Sweet Candy Pastel Pink -> Soft Lilac-Blush ombre
 *  3: Dreamy Lilac-Lavender -> Crystal Sky-Blue ombre
 *  4: Vivid Sky-Blue -> Fresh Chartreuse-Cream Heart ombre
 */
const HYDRANGEA_PALETTE = [
  // 0. Butter-Cream Yellow -> Soft Pastel Pink (iconic warm pastel ombre!)
  {
    core: hexToLinearRGB("#ebd988"),
    aBase: hexToLinearRGB("#f2ea86"),
    aMid: hexToLinearRGB("#faf4ae"),
    aTip: hexToLinearRGB("#fffcd8"),
    bBase: hexToLinearRGB("#eb8ab5"),
    bMid: hexToLinearRGB("#f9b2d0"),
    bTip: hexToLinearRGB("#ffe2f0"),
    eye: hexToLinearRGB("#f5ee98"),
  },
  // 1. Ivory White-Mint -> Soft Powder Sky-Blue / Periwinkle
  {
    core: hexToLinearRGB("#c8dcf0"),
    aBase: hexToLinearRGB("#e6f2c8"),
    aMid: hexToLinearRGB("#f4fae2"),
    aTip: hexToLinearRGB("#ffffff"),
    bBase: hexToLinearRGB("#7eaef2"),
    bMid: hexToLinearRGB("#a8cbf9"),
    bTip: hexToLinearRGB("#dfeeff"),
    eye: hexToLinearRGB("#e4f2a8"),
  },
  // 2. Sweet Pastel Pink -> Soft Blush-Lilac
  {
    core: hexToLinearRGB("#de72a0"),
    aBase: hexToLinearRGB("#ea76a8"),
    aMid: hexToLinearRGB("#faaccf"),
    aTip: hexToLinearRGB("#ffe3f0"),
    bBase: hexToLinearRGB("#df8fd4"),
    bMid: hexToLinearRGB("#f4bce9"),
    bTip: hexToLinearRGB("#fce8fa"),
    eye: hexToLinearRGB("#fff2c2"),
  },
  // 3. Dreamy Soft Lilac-Lavender -> Crystal Sky-Blue
  {
    core: hexToLinearRGB("#8c92e0"),
    aBase: hexToLinearRGB("#a49cf0"),
    aMid: hexToLinearRGB("#cac4fa"),
    aTip: hexToLinearRGB("#eceaff"),
    bBase: hexToLinearRGB("#6ea8f2"),
    bMid: hexToLinearRGB("#9cc7fb"),
    bTip: hexToLinearRGB("#daf0ff"),
    eye: hexToLinearRGB("#f5f5c6"),
  },
  // 4. Vivid Cornflower Sky-Blue -> Fresh Chartreuse-Cream Inner Florets
  {
    core: hexToLinearRGB("#76a4dc"),
    aBase: hexToLinearRGB("#d6ec8c"),
    aMid: hexToLinearRGB("#edf7be"),
    aTip: hexToLinearRGB("#fafee6"),
    bBase: hexToLinearRGB("#5c98ee"),
    bMid: hexToLinearRGB("#8abbf8"),
    bTip: hexToLinearRGB("#cde4ff"),
    eye: hexToLinearRGB("#d8ee8c"),
  },
];

const _hX = new THREE.Vector3();
const _hY = new THREE.Vector3();
const _hZ = new THREE.Vector3();
const _fN = new THREE.Vector3();
const _fU = new THREE.Vector3();
const _fV = new THREE.Vector3();
const _fPos = new THREE.Vector3();
const _sRad = new THREE.Vector3();
const _sTan = new THREE.Vector3();
const _hPt = new THREE.Vector3();
const _hNorm = new THREE.Vector3();
const _ombreDir = new THREE.Vector3();

/**
 * Sculpts a soft, dense, pillowy 3D Hydrangea Mophead ("Hoa Cẩm Tú Cầu 3D") matching real
 * Hydrangea macrophylla clusters:
 *  - Solid luminous pastel inner cushion dome (eliminates any see-through dark holes!)
 *  - 36–48 densely overlapping 4-petal florets with broad, softly rounded obovate sepals (6 tris/petal)
 *  - Organic multi-lobe billowing dome silhouette + natural two-tone watercolor ombre transitions
 *  - Emerald pedicel/calyx cup underneath
 */
function appendSculpted3DHydrangea(
  petalPart,
  leafPart,
  center,
  aimDir,
  diameter,
  rand,
  paletteSpec,
  densityTier = "hero",
) {
  _hY.copy(aimDir).normalize();
  _hX.crossVectors(_upY, _hY);
  if (_hX.lengthSq() < 1e-5) _hX.crossVectors(_upZ, _hY);
  _hX.normalize();
  _hZ.crossVectors(_hX, _hY).normalize();

  const rad = diameter * 0.5;
  const rH = rad * 0.98;
  const rV = rad * 0.86;
  const spin0 = rand() * Math.PI * 2;

  // Dome center lifted above stem tip so the spherical flower head rests cleanly on its stem
  const domeOrigin = center.clone().addScaledVector(_hY, rad * 0.36);

  // Natural ombre axis: either radial crown-outward or gently tilted across the sun-kissed dome
  const ombreAng = rand() * Math.PI * 2;
  const isRadialOmbre = rand() < 0.45;
  _ombreDir
    .set(0, 0, 0)
    .addScaledVector(_hX, Math.cos(ombreAng) * 0.82)
    .addScaledVector(_hZ, Math.sin(ombreAng) * 0.82)
    .addScaledVector(_hY, 0.57)
    .normalize();

  // 1. Emerald pedicel/calyx cushion cradling the underside of the mophead
  appendSculptedRoseCalyx(leafPart, center, _hX, _hY, _hZ, rad * 0.24, rad * 0.5, false, spin0, rand);

  // 2. Soft Luminous Pastel Inner Petal Cushion Dome (ZERO empty dark holes between florets!)
  const coreSegLon = 10;
  const coreSegLat = 5;
  const coreBaseIdx = petalPart.positions.length / 3;
  const coreColShadow = [
    paletteSpec.core[0] * 0.82,
    paletteSpec.core[1] * 0.82,
    paletteSpec.core[2] * 0.82,
  ];
  const coreColTop = lerpRGB(paletteSpec.aMid, paletteSpec.bMid, 0.45);
  for (let iy = 0; iy <= coreSegLat; iy++) {
    const ty = iy / coreSegLat; // 0 = top pole, 1 = lower base
    const theta = ty * Math.PI * 0.68;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const rowCol = lerpRGB(coreColTop, coreColShadow, Math.pow(ty, 0.85));
    for (let ix = 0; ix <= coreSegLon; ix++) {
      const tx = ix / coreSegLon;
      const phi = tx * Math.PI * 2;
      const ca = Math.cos(phi);
      const sa = Math.sin(phi);
      const bump = 0.77 + 0.04 * Math.sin(phi * 3.0 + spin0) * sinT;

      _hPt
        .copy(domeOrigin)
        .addScaledVector(_hX, ca * sinT * rH * bump)
        .addScaledVector(_hZ, sa * sinT * rH * bump)
        .addScaledVector(_hY, cosT * rV * bump);
      _hNorm
        .set(0, 0, 0)
        .addScaledVector(_hX, ca * sinT)
        .addScaledVector(_hZ, sa * sinT)
        .addScaledVector(_hY, cosT)
        .normalize();

      petalPart.positions.push(_hPt.x, _hPt.y, _hPt.z);
      petalPart.normals.push(_hNorm.x, _hNorm.y, _hNorm.z);
      petalPart.uvs.push(0.5, 0.75);
      petalPart.colors.push(rowCol[0], rowCol[1], rowCol[2]);
    }
  }
  const coreStride = coreSegLon + 1;
  for (let iy = 0; iy < coreSegLat; iy++) {
    for (let ix = 0; ix < coreSegLon; ix++) {
      const a = coreBaseIdx + iy * coreStride + ix;
      const b = coreBaseIdx + (iy + 1) * coreStride + ix;
      const c = coreBaseIdx + (iy + 1) * coreStride + (ix + 1);
      const d = coreBaseIdx + iy * coreStride + (ix + 1);
      petalPart.indices.push(a, d, c, a, c, b);
    }
  }

  // 3. Dense, Pillowy Fibonacci-Sphere Cloud of Rounded 4-Petal Hydrangea Florets
  const floretCount = densityTier === "hero" ? 48 : densityTier === "mid" ? 42 : 36;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < floretCount; i++) {
    const f = (i + 0.5) / floretCount;
    // Wrap from crown apex (cosT=0.985) smoothly past equator (cosT=-0.28) for plump 360° ball volume
    const cosT = THREE.MathUtils.lerp(0.985, -0.28, Math.pow(f, 0.94));
    const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
    const phi = i * goldenAngle + spin0 + (rand() - 0.5) * 0.24;

    // Organic billowing multi-lobe cyme clusters + radial depth layering so florets nestle over each other!
    const lobeWave =
      0.08 * Math.sin(phi * 3.0 + spin0) * sinT +
      0.055 * Math.cos(phi * 5.0 - spin0 * 1.4) * sinT;
    const depthLayer = 0.9 + rand() * 0.2;
    const rFactor = (1.0 + lobeWave) * depthLayer;

    const ca = Math.cos(phi);
    const sa = Math.sin(phi);
    const rx = _hX.x * ca + _hZ.x * sa;
    const ry = _hX.y * ca + _hZ.y * sa;
    const rz = _hX.z * ca + _hZ.z * sa;

    _fPos
      .copy(domeOrigin)
      .addScaledVector(_hX, ca * sinT * rH * rFactor)
      .addScaledVector(_hZ, sa * sinT * rH * rFactor)
      .addScaledVector(_hY, cosT * rV * rFactor);

    // Outward dome normal + playful natural floret tilt so petals ruffle organically like the photo
    const domeNx = rx * sinT + _hY.x * cosT;
    const domeNy = ry * sinT + _hY.y * cosT;
    const domeNz = rz * sinT + _hY.z * cosT;
    _fN
      .set(
        domeNx + (rand() - 0.5) * 0.34,
        domeNy + (rand() - 0.5) * 0.34,
        domeNz + (rand() - 0.5) * 0.34,
      )
      .normalize();

    _fU.crossVectors(_hY, _fN);
    if (_fU.lengthSq() < 1e-5) _fU.crossVectors(_hX, _fN);
    _fU.normalize();
    _fV.crossVectors(_fN, _fU).normalize();

    // Smooth two-tone watercolor ombre across each hydrangea mophead
    const domeDirDot = domeNx * _ombreDir.x + domeNy * _ombreDir.y + domeNz * _ombreDir.z;
    const rawOmbre = isRadialOmbre
      ? THREE.MathUtils.clamp((1.0 - Math.max(0, cosT)) * 0.95 + (rand() - 0.5) * 0.25, 0, 1)
      : THREE.MathUtils.clamp(0.5 + domeDirDot * 0.65 + (rand() - 0.5) * 0.26, 0, 1);

    const sunGrad = THREE.MathUtils.clamp((cosT + 0.3) / 1.28, 0, 1);
    // Slight shadow in deeper inner florets, luminous glow on outer raised florets
    const depthBright = THREE.MathUtils.clamp(0.84 + (depthLayer - 0.9) * 0.8 + sunGrad * 0.12, 0.78, 1.06);

    const baseRaw = lerpRGB(paletteSpec.aBase, paletteSpec.bBase, rawOmbre);
    const midRaw = lerpRGB(paletteSpec.aMid, paletteSpec.bMid, rawOmbre);
    const tipRaw = lerpRGB(paletteSpec.aTip, paletteSpec.bTip, rawOmbre);

    const baseCol = [
      Math.min(1, baseRaw[0] * depthBright * 0.92),
      Math.min(1, baseRaw[1] * depthBright * 0.92),
      Math.min(1, baseRaw[2] * depthBright * 0.92),
    ];
    const midCol = [
      Math.min(1, midRaw[0] * depthBright),
      Math.min(1, midRaw[1] * depthBright),
      Math.min(1, midRaw[2] * depthBright),
    ];
    const tipCol = [
      Math.min(1, tipRaw[0] * Math.min(1.06, depthBright * 1.04)),
      Math.min(1, tipRaw[1] * Math.min(1.06, depthBright * 1.04)),
      Math.min(1, tipRaw[2] * Math.min(1.06, depthBright * 1.04)),
    ];

    const floretSpin = rand() * Math.PI * 2;
    // Generous wide overlapping florets (~2.5x surface coverage -> ZERO gaps, lush cloud feel!)
    const sepalLen = rad * (0.34 + 0.06 * Math.max(0, cosT)) * (0.86 + rand() * 0.26);

    // 4 Broad Softly-Rounded Obovate Hydrangea Sepals per Floret (7 verts -> 6 smooth cupped tris/sepal!)
    for (let k = 0; k < 4; k++) {
      const a = floretSpin + (k * Math.PI) / 2 + (rand() - 0.5) * 0.16;
      const cA = Math.cos(a);
      const sA = Math.sin(a);
      _sRad.set(_fU.x * cA + _fV.x * sA, _fU.y * cA + _fV.y * sA, _fU.z * cA + _fV.z * sA).normalize();
      _sTan.set(-_fU.x * sA + _fV.x * cA, -_fU.y * sA + _fV.y * cA, -_fU.z * sA + _fV.z * cA).normalize();

      const L = sepalLen * (0.9 + rand() * 0.18);
      // Very broad rounded spoon/fan width (width ≈ 1.04 * length -> ZERO sharp diamond corners!)
      const halfW = L * (0.5 + rand() * 0.07);
      const yLift = (k % 2) * 0.0045;
      const cupMid = L * 0.17;
      const cupUpper = L * 0.15;
      const tipArch = L * 0.08;

      const bIdx = petalPart.positions.length / 3;
      const pushSepV = (rOff, tOff, nOff, u, v, rgb, locNx, locNy, locNz) => {
        _hPt
          .copy(_fPos)
          .addScaledVector(_sRad, rOff)
          .addScaledVector(_sTan, tOff)
          .addScaledVector(_fN, nOff + yLift);
        // Smooth blend (62% spherical mophead normal + 38% cupped sepal normal) for silky translucent petals
        _hNorm
          .set(0, 0, 0)
          .addScaledVector(_sRad, locNx)
          .addScaledVector(_sTan, locNz)
          .addScaledVector(_fN, locNy)
          .normalize();
        _hNorm.lerp(_fN, 0.62).normalize();

        petalPart.positions.push(_hPt.x, _hPt.y, _hPt.z);
        petalPart.normals.push(_hNorm.x, _hNorm.y, _hNorm.z);
        petalPart.uvs.push(u, v);
        petalPart.colors.push(rgb[0], rgb[1], rgb[2]);
      };

      // 7 vertices forming a plump, softly rounded obovate hydrangea petal (wide shoulders + soft round apex!)
      pushSepV(L * 0.03, 0, 0, 0.5, 0.05, baseCol, -0.15, 0.98, 0); // 0: base claw
      pushSepV(L * 0.48, -halfW, cupMid, 0.05, 0.48, midCol, 0.02, 0.92, -0.36); // 1: wide left cheek
      pushSepV(L * 0.5, 0, cupMid * 0.25, 0.5, 0.5, midCol, 0.05, 0.99, 0); // 2: cupped petal center
      pushSepV(L * 0.48, halfW, cupMid, 0.95, 0.48, midCol, 0.02, 0.92, 0.36); // 3: wide right cheek
      pushSepV(L * 0.88, -halfW * 0.74, cupUpper, 0.16, 0.84, tipCol, 0.18, 0.93, -0.26); // 4: rounded upper-left shoulder
      pushSepV(L, 0, tipArch, 0.5, 0.91, tipCol, 0.28, 0.96, 0); // 5: soft rounded outer arc apex
      pushSepV(L * 0.88, halfW * 0.74, cupUpper, 0.84, 0.84, tipCol, 0.18, 0.93, 0.26); // 6: rounded upper-right shoulder

      petalPart.indices.push(
        bIdx + 0, bIdx + 1, bIdx + 2,
        bIdx + 0, bIdx + 2, bIdx + 3,
        bIdx + 1, bIdx + 4, bIdx + 2,
        bIdx + 2, bIdx + 4, bIdx + 5,
        bIdx + 2, bIdx + 5, bIdx + 6,
        bIdx + 2, bIdx + 6, bIdx + 3,
      );
    }

    // Tiny luminous central floret eye/bud (2 crossed micro-triangles)
    const eyeR = sepalLen * 0.12;
    const eyeH = sepalLen * 0.12;
    const eIdx = petalPart.positions.length / 3;
    const eyeCol = paletteSpec.eye;
    const pushEye = (uOff, vOff, nOff) => {
      _hPt
        .copy(_fPos)
        .addScaledVector(_fU, uOff)
        .addScaledVector(_fV, vOff)
        .addScaledVector(_fN, nOff);
      petalPart.positions.push(_hPt.x, _hPt.y, _hPt.z);
      petalPart.normals.push(_fN.x, _fN.y, _fN.z);
      petalPart.uvs.push(0.5, 0.97);
      petalPart.colors.push(eyeCol[0], eyeCol[1], eyeCol[2]);
    };
    pushEye(-eyeR, 0, 0.005);
    pushEye(eyeR, 0, 0.005);
    pushEye(0, 0, eyeH);
    pushEye(0, -eyeR, 0.005);
    pushEye(0, eyeR, 0.005);
    pushEye(0, 0, eyeH);
    petalPart.indices.push(eIdx, eIdx + 1, eIdx + 2, eIdx + 3, eIdx + 4, eIdx + 5);
  }
}

/**
 * Sculpts an opposite pair of broad, lush ovate-cordate 3D hydrangea leaves framing the stem beneath a mophead.
 */
function appendSculpted3DHydrangeaLeafPair(stemPart, leafPart, anchor, stemYaw, scale, rand) {
  const stemRGB = hexToLinearRGB("#3c6e2c");
  const hydraLeafPalette = [
    hexToLinearRGB("#e6f6da"),
    hexToLinearRGB("#d4ecc4"),
    hexToLinearRGB("#effbe4"),
  ];
  const leafCol = hydraLeafPalette[Math.floor(rand() * hydraLeafPalette.length)];

  [-1, 1].forEach((side) => {
    const yaw = stemYaw + side * (Math.PI * 0.5) + (rand() - 0.5) * 0.34;
    const dir = new THREE.Vector3(
      Math.cos(yaw) * 0.92,
      0.14 + (rand() - 0.35) * 0.22,
      Math.sin(yaw) * 0.92,
    ).normalize();

    const petioleEnd = anchor.clone().addScaledVector(dir, 0.045 * scale);
    appendTaperedLimb(stemPart, [anchor, petioleEnd], 0.0065 * scale, 0.004 * scale, 1, 4, 1, 1, stemRGB, stemRGB, false);

    // Broad ovate-cordate hydrangea leaf proportions (~80% width-to-length ratio!)
    const lLen = (0.175 + rand() * 0.048) * scale;
    const lWid = lLen * (0.76 + rand() * 0.1);
    appendSculpted3DRoseLeaflet(
      leafPart,
      petioleEnd,
      dir,
      lLen,
      lWid,
      lLen * 0.28,
      lWid * 0.14,
      side * 0.16 + (rand() - 0.5) * 0.22,
      leafCol,
    );
  });
}

function buildPhotorealistic3DFlowerClump(seed, variantIdx = 0) {
  const rand = mulberry32(seed);
  const stems = createPart();
  const roses = createPart();
  const leaves = createPart();

  const stemBaseRGB = hexToLinearRGB("#42742d");
  const stemTipRGB = hexToLinearRGB("#6ba647");

  // ==========================================================================
  // CLEANLY SEPARATED BOTANICAL CLUMPS (zero jumbled mixing inside one bush!):
  //  - variantIdx === 0 (`floral-clump-a.glb`): 100% PURE 3D ROSE BUSH
  //  - variantIdx === 1 (`floral-clump-b.glb`): 100% PURE 3D HYDRANGEA BUSH
  // ==========================================================================

  if (variantIdx === 0) {
    // 100% PURE 3D BRIDAL GARDEN ROSE BUSH (21 stems: 15 full/half roses + 6 rising buds + compound rose leaves)
    // Romantic pastel pink, rose-pink, blush-peach & pearl-white palette so Rose drifts read distinctly from Hydrangeas!
    const roseShadeOrder = [5, 4, 7, 6, 4, 5, 7, 4, 6, 5, 4, 7, 5, 6, 4, 5, 7, 4, 6, 5, 4];

    const roseStems = [
      // Tier 1: 3 Tall Hero Full-Bloom Focal Roses crowning the bouquet
      { r: 0.11, y: 0.66, ang: 0.35, diam: 0.35, tilt: 0.18, kind: "full" },
      { r: 0.22, y: 0.58, ang: 2.45, diam: 0.33, tilt: 0.28, kind: "full" },
      { r: 0.24, y: 0.54, ang: 4.55, diam: 0.31, tilt: 0.32, kind: "full" },
      // Tier 2: 6 Lush Mid-Tier Roses weaving a vibrant romantic dome
      { r: 0.34, y: 0.42, ang: 0.92, diam: 0.3, tilt: 0.46, kind: "full" },
      { r: 0.38, y: 0.38, ang: 1.95, diam: 0.27, tilt: 0.48, kind: "half" },
      { r: 0.36, y: 0.4, ang: 3.05, diam: 0.3, tilt: 0.5, kind: "full" },
      { r: 0.39, y: 0.34, ang: 4.08, diam: 0.26, tilt: 0.52, kind: "half" },
      { r: 0.35, y: 0.39, ang: 5.15, diam: 0.29, tilt: 0.48, kind: "full" },
      { r: 0.37, y: 0.33, ang: 6.08, diam: 0.26, tilt: 0.5, kind: "half" },
      // Tier 3: 6 Generous Lower-Perimeter Roses opening warmly outward all around 360°
      { r: 0.52, y: 0.18, ang: 0.45, diam: 0.28, tilt: 0.72, kind: "full" },
      { r: 0.51, y: 0.2, ang: 1.52, diam: 0.25, tilt: 0.66, kind: "half" },
      { r: 0.54, y: 0.15, ang: 2.58, diam: 0.28, tilt: 0.76, kind: "full" },
      { r: 0.5, y: 0.21, ang: 3.62, diam: 0.25, tilt: 0.68, kind: "half" },
      { r: 0.53, y: 0.16, ang: 4.68, diam: 0.28, tilt: 0.74, kind: "full" },
      { r: 0.51, y: 0.19, ang: 5.72, diam: 0.24, tilt: 0.68, kind: "half" },
      // Tier 4: 6 Graceful Rising Pointed Rosebuds dancing above the crown
      { r: 0.24, y: 0.74, ang: 1.55, diam: 0.135, tilt: 0.22, kind: "bud" },
      { r: 0.3, y: 0.68, ang: 3.75, diam: 0.13, tilt: 0.28, kind: "bud" },
      { r: 0.32, y: 0.64, ang: 5.65, diam: 0.13, tilt: 0.32, kind: "bud" },
      { r: 0.46, y: 0.48, ang: 0.65, diam: 0.125, tilt: 0.46, kind: "bud" },
      { r: 0.48, y: 0.44, ang: 2.78, diam: 0.125, tilt: 0.5, kind: "bud" },
      { r: 0.55, y: 0.32, ang: 4.35, diam: 0.12, tilt: 0.62, kind: "bud" },
    ];

    roseStems.forEach((st, idx) => {
      const ang = st.ang + (rand() - 0.5) * 0.22;
      const rad = st.r * (0.92 + rand() * 0.16);
      const yTip = st.y + (rand() - 0.5) * 0.05;
      const cx = Math.cos(ang) * rad;
      const cz = Math.sin(ang) * rad;

      const root = new THREE.Vector3(Math.cos(ang) * (0.04 + rand() * 0.06), -0.34, Math.sin(ang) * (0.04 + rand() * 0.06));
      const tip = new THREE.Vector3(cx, yTip, cz);
      const mid = new THREE.Vector3(
        cx * 0.68 + Math.sin(ang) * (rand() - 0.5) * 0.08,
        THREE.MathUtils.lerp(-0.34, yTip, 0.48),
        cz * 0.68 - Math.cos(ang) * (rand() - 0.5) * 0.08,
      );
      const stemCurve = new THREE.CatmullRomCurve3([root, mid, tip]);

      appendTaperedLimb(
        stems,
        [root, mid, tip],
        st.kind === "bud" ? 0.011 : 0.015,
        st.kind === "bud" ? 0.0055 : 0.008,
        5,
        5,
        1.0,
        1.0,
        stemBaseRGB,
        stemTipRGB,
        false,
      );

      const aim = new THREE.Vector3(
        Math.cos(ang) * Math.sin(st.tilt),
        Math.cos(st.tilt),
        Math.sin(ang) * Math.sin(st.tilt),
      ).normalize();

      const paletteSpec = BRIDAL_ROSE_PALETTE[roseShadeOrder[idx % roseShadeOrder.length]];
      if (st.kind === "bud") {
        appendSculpted3DRoseBud(roses, leaves, tip, aim, st.diam * (0.92 + rand() * 0.16), rand, paletteSpec);
      } else {
        appendSculpted3DRose(roses, leaves, tip, aim, st.diam * (0.94 + rand() * 0.12), st.kind, rand, paletteSpec);
      }

      const sprigNodes = st.kind === "bud" || idx >= 11 ? [0.56] : [0.44, 0.72];
      sprigNodes.forEach((tNode, sIdx) => {
        const nodePt = stemCurve.getPointAt(tNode);
        const leafYaw = ang + (sIdx === 0 ? 0.75 : -0.82) + (rand() - 0.5) * 0.35;
        const leafDir = new THREE.Vector3(
          Math.cos(leafYaw) * 0.9,
          0.24 + (rand() - 0.3) * 0.25,
          Math.sin(leafYaw) * 0.9,
        ).normalize();
        appendSculpted3DRoseLeafSprig(
          stems,
          leaves,
          nodePt,
          leafDir,
          0.95 + rand() * 0.28,
          sIdx === 0 && idx % 2 === 0,
          rand,
        );
      });
    });

    // 4 Low Base Arching Rose Foliage Shoots
    for (let b = 0; b < 4; b++) {
      const ba = (b * Math.PI * 2) / 4 + 0.4;
      const basePt = new THREE.Vector3(Math.cos(ba) * 0.14, -0.14, Math.sin(ba) * 0.14);
      const outDir = new THREE.Vector3(Math.cos(ba) * 0.94, 0.26, Math.sin(ba) * 0.94).normalize();
      appendSculpted3DRoseLeafSprig(stems, leaves, basePt, outDir, 1.18 + rand() * 0.2, true, rand);
    }
  } else {
    // 100% PURE 3D HYDRANGEA BUSH ("Bụi Hoa Cẩm Tú Cầu 3D")
    // 10 lush multi-tiered pillowy ombre hydrangea mopheads + broad sunlit emerald foliage collar
    const hydraShadeOrder = [1, 0, 3, 2, 4, 1, 3, 0, 2, 4];
    const hydraStems = [
      // Tier 1: 3 Large Hero Crowning Hydrangea Mopheads
      { r: 0.13, y: 0.62, ang: 0.45, diam: 0.48, tilt: 0.16, tier: "hero" },
      { r: 0.28, y: 0.54, ang: 2.55, diam: 0.45, tilt: 0.26, tier: "hero" },
      { r: 0.27, y: 0.52, ang: 4.65, diam: 0.44, tilt: 0.28, tier: "hero" },
      // Tier 2: 4 Plump Mid-Tier Hydrangea Mopheads wrapping cleanly around the bush
      { r: 0.41, y: 0.37, ang: 1.48, diam: 0.41, tilt: 0.42, tier: "mid" },
      { r: 0.42, y: 0.35, ang: 3.55, diam: 0.4, tilt: 0.44, tier: "mid" },
      { r: 0.4, y: 0.38, ang: 5.58, diam: 0.41, tilt: 0.42, tier: "mid" },
      { r: 0.43, y: 0.34, ang: 0.15, diam: 0.39, tilt: 0.46, tier: "mid" },
      // Tier 3: 3 Generous Lower-Perimeter Hydrangea Mopheads nesting into broad emerald leaves
      { r: 0.53, y: 0.19, ang: 0.92, diam: 0.37, tilt: 0.56, tier: "low" },
      { r: 0.54, y: 0.18, ang: 2.98, diam: 0.37, tilt: 0.58, tier: "low" },
      { r: 0.52, y: 0.2, ang: 5.05, diam: 0.36, tilt: 0.56, tier: "low" },
    ];

    hydraStems.forEach((st, idx) => {
      const ang = st.ang + (rand() - 0.5) * 0.18;
      const rad = st.r * (0.94 + rand() * 0.12);
      const yTip = st.y + (rand() - 0.5) * 0.04;
      const cx = Math.cos(ang) * rad;
      const cz = Math.sin(ang) * rad;

      const root = new THREE.Vector3(Math.cos(ang) * (0.05 + rand() * 0.06), -0.34, Math.sin(ang) * (0.05 + rand() * 0.06));
      const tip = new THREE.Vector3(cx, yTip, cz);
      const mid = new THREE.Vector3(
        cx * 0.66 + Math.sin(ang) * (rand() - 0.5) * 0.07,
        THREE.MathUtils.lerp(-0.34, yTip, 0.48),
        cz * 0.66 - Math.cos(ang) * (rand() - 0.5) * 0.07,
      );
      const stemCurve = new THREE.CatmullRomCurve3([root, mid, tip]);

      appendTaperedLimb(
        stems,
        [root, mid, tip],
        0.019,
        0.011,
        5,
        5,
        1.0,
        1.0,
        stemBaseRGB,
        stemTipRGB,
        false,
      );

      const aim = new THREE.Vector3(
        Math.cos(ang) * Math.sin(st.tilt),
        Math.cos(st.tilt),
        Math.sin(ang) * Math.sin(st.tilt),
      ).normalize();

      const hydraSpec = HYDRANGEA_PALETTE[hydraShadeOrder[idx % hydraShadeOrder.length]];
      appendSculpted3DHydrangea(
        roses,
        leaves,
        tip,
        aim,
        st.diam * (0.95 + rand() * 0.1),
        rand,
        hydraSpec,
        st.tier,
      );

      // Lush broad opposite hydrangea leaf pairs framing directly beneath every mophead (like the reference photo!)
      const upperLeafNode = stemCurve.getPointAt(0.78);
      appendSculpted3DHydrangeaLeafPair(stems, leaves, upperLeafNode, ang, 1.04 + rand() * 0.2, rand);
      const lowerLeafNode = stemCurve.getPointAt(0.46);
      appendSculpted3DHydrangeaLeafPair(stems, leaves, lowerLeafNode, ang + Math.PI * 0.48, 1.14 + rand() * 0.2, rand);
    });

    // 6 Broad Sunlit Basal Hydrangea Leaves forming a lush green collar around the bush perimeter
    for (let b = 0; b < 6; b++) {
      const ba = (b * Math.PI * 2) / 6 + 0.32;
      const basePt = new THREE.Vector3(Math.cos(ba) * 0.2, -0.06, Math.sin(ba) * 0.2);
      appendSculpted3DHydrangeaLeafPair(stems, leaves, basePt, ba + Math.PI * 0.5, 1.24 + rand() * 0.18, rand);
    }
  }

  return {
    images: [
      { name: "rose-petal-color", path: path.join(PROCESSED_DIR, "rose-petal-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-petal-normal", path: path.join(PROCESSED_DIR, "rose-petal-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-petal-mr", path: path.join(PROCESSED_DIR, "rose-petal-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-color", path: path.join(PROCESSED_DIR, "rose-leaf-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-normal", path: path.join(PROCESSED_DIR, "rose-leaf-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-mr", path: path.join(PROCESSED_DIR, "rose-leaf-mr.jpg"), mimeType: "image/jpeg", repeat: false },
    ],
    meshes: [
      {
        name: "Stems",
        part: stems,
        material: {
          name: "BotanicalStemPBR",
          doubleSided: false,
          roughnessFactor: 0.64,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Roses",
        part: roses,
        material: {
          name: "SculptedBvlgariRosePBR",
          doubleSided: true,
          baseColorTex: 0,
          normalTex: 1,
          normalScale: 0.48,
          mrTex: 2,
          aoStrength: 0.34,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Leaves",
        part: leaves,
        material: {
          name: "SculptedGardenRoseLeafPBR",
          doubleSided: true,
          baseColorTex: 3,
          normalTex: 4,
          normalScale: 0.68,
          mrTex: 5,
          aoStrength: 0.32,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
    ],
  };
}

/**
 * 8 Classic Multi-Color French Garden Rose Varieties (Meilland / Delbard / Romantica)
 * for tall, airy ceremony aisle borders with rich visible emerald foliage.
 */
const FRENCH_ROSE_PALETTE = [
  // 0. Pierre de Ronsard (Eden Rose) — iconic French creamy-blush outer with warm rose-pink heart
  {
    heartBase: hexToLinearRGB("#df5b8a"),
    heartTip: hexToLinearRGB("#ff9fc0"),
    midBase: hexToLinearRGB("#f7b2cb"),
    midTip: hexToLinearRGB("#ffe3ed"),
    outerBase: hexToLinearRGB("#fff3f6"),
    outerTip: hexToLinearRGB("#fffdf9"),
    rimTint: hexToLinearRGB("#f28bb2"),
  },
  // 1. Rouge Royale — velvety deep French crimson-ruby rose accent
  {
    heartBase: hexToLinearRGB("#8c102d"),
    heartTip: hexToLinearRGB("#ba1d40"),
    midBase: hexToLinearRGB("#b81a3c"),
    midTip: hexToLinearRGB("#db3558"),
    outerBase: hexToLinearRGB("#cf274b"),
    outerTip: hexToLinearRGB("#ee5a79"),
    rimTint: null,
  },
  // 2. Juliet / Apricot Peach — romantic sunlit French apricot-peach rose
  {
    heartBase: hexToLinearRGB("#e67645"),
    heartTip: hexToLinearRGB("#ffac7a"),
    midBase: hexToLinearRGB("#f79b6a"),
    midTip: hexToLinearRGB("#ffcca6"),
    outerBase: hexToLinearRGB("#ffbe96"),
    outerTip: hexToLinearRGB("#ffe6d1"),
    rimTint: null,
  },
  // 3. Chateau de Versailles — luminous butter-cream champagne gold rose
  {
    heartBase: hexToLinearRGB("#e3b644"),
    heartTip: hexToLinearRGB("#fae07d"),
    midBase: hexToLinearRGB("#f5d46e"),
    midTip: hexToLinearRGB("#fff0b3"),
    outerBase: hexToLinearRGB("#fce8a4"),
    outerTip: hexToLinearRGB("#fffbe6"),
    rimTint: null,
  },
  // 4. Yves Piaget — lush fragrant peony-style vibrant magenta-rose pink
  {
    heartBase: hexToLinearRGB("#c92a6d"),
    heartTip: hexToLinearRGB("#ef5b98"),
    midBase: hexToLinearRGB("#e64c8b"),
    midTip: hexToLinearRGB("#ff8fbc"),
    outerBase: hexToLinearRGB("#f772a8"),
    outerTip: hexToLinearRGB("#ffc2dc"),
    rimTint: null,
  },
  // 5. Chartreuse de Parme — dreamy French lavender-lilac mauve rose
  {
    heartBase: hexToLinearRGB("#915db8"),
    heartTip: hexToLinearRGB("#c292e6"),
    midBase: hexToLinearRGB("#b380d6"),
    midTip: hexToLinearRGB("#dfbdfa"),
    outerBase: hexToLinearRGB("#cfa6eb"),
    outerTip: hexToLinearRGB("#f2e3ff"),
    rimTint: null,
  },
  // 6. Pascali — pure luminous bridal ivory-cream French rose
  {
    heartBase: hexToLinearRGB("#f0e1c2"),
    heartTip: hexToLinearRGB("#fffbf0"),
    midBase: hexToLinearRGB("#faf3e6"),
    midTip: hexToLinearRGB("#ffffff"),
    outerBase: hexToLinearRGB("#fcf9f2"),
    outerTip: hexToLinearRGB("#ffffff"),
    rimTint: null,
  },
  // 7. Coral Romantica — warm cheerful coral-blush French rose
  {
    heartBase: hexToLinearRGB("#e35964"),
    heartTip: hexToLinearRGB("#ff8f92"),
    midBase: hexToLinearRGB("#f57c80"),
    midTip: hexToLinearRGB("#ffb5b3"),
    outerBase: hexToLinearRGB("#ffa19e"),
    outerTip: hexToLinearRGB("#ffd9d6"),
    rimTint: null,
  },
];

/**
 * Sculpts a rich emerald-green compound rose leaf sprig specifically tuned for tall French rose bushes,
 * ensuring vivid green foliage reads clearly between and around every rose bloom.
 */
function appendFrenchRoseLeafSprig(stemPart, leafPart, anchor, growDir, scale, isFiveLeaf, rand) {
  const stemRGB = hexToLinearRGB("#356625");
  const leafPalette = [
    hexToLinearRGB("#d6efc4"),
    hexToLinearRGB("#c4e6ae"),
    hexToLinearRGB("#e4f6d6"),
    hexToLinearRGB("#b8dfa0"),
  ];
  const leafCol = leafPalette[Math.floor(rand() * leafPalette.length)];

  const dir = growDir.clone().normalize();
  let right = new THREE.Vector3().crossVectors(_upY, dir);
  if (right.lengthSq() < 1e-5) right.crossVectors(_upZ, dir);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();

  const petioleLen = (isFiveLeaf ? 0.2 : 0.13) * scale;
  const pMid = anchor.clone().addScaledVector(dir, petioleLen * 0.55).addScaledVector(up, 0.02 * scale);
  const pEnd = anchor.clone().addScaledVector(dir, petioleLen).addScaledVector(up, -0.012 * scale);
  appendTaperedLimb(stemPart, [anchor, pMid, pEnd], 0.0068 * scale, 0.0036 * scale, 2, 4, 1, 1, stemRGB, stemRGB, false);

  const termLen = 0.132 * scale * (0.92 + rand() * 0.18);
  appendSculpted3DRoseLeaflet(
    leafPart,
    pEnd,
    dir.clone().addScaledVector(up, -0.1).normalize(),
    termLen,
    termLen * 0.66,
    termLen * 0.24,
    termLen * 0.13,
    (rand() - 0.5) * 0.22,
    leafCol,
  );

  const pairFracs = isFiveLeaf ? [0.38, 0.72] : [0.56];
  pairFracs.forEach((f, pIdx) => {
    const node = anchor.clone().lerp(pEnd, f);
    const lLen = (pIdx === 0 && isFiveLeaf ? 0.102 : 0.114) * scale * (0.92 + rand() * 0.18);
    [-1, 1].forEach((side) => {
      const sideDir = dir
        .clone()
        .multiplyScalar(0.42)
        .addScaledVector(right, side * 0.9)
        .addScaledVector(up, 0.14 - pIdx * 0.06)
        .normalize();
      appendSculpted3DRoseLeaflet(
        leafPart,
        node,
        sideDir,
        lLen,
        lLen * 0.66,
        lLen * 0.22,
        lLen * 0.13,
        side * 0.22 + (rand() - 0.5) * 0.2,
        leafCol,
      );
    });
  });
}

/**
 * Builds a tall, grand, airy Multi-Color French Garden Rose Bush (`floral-french-rose.glb`):
 * - 11 large deeply-cupped 5-ring French roses + 4 tall graceful rising buds (zero overcrowding!)
 * - 8 classic French rose shades harmoniously distributed around 360°
 * - Abundant visible emerald green compound rose leaves framing every bloom (~45–50% visible foliage)
 * - Natural tall stature (`y = -0.22` root to `+1.12` crown) designed for dramatic ceremony aisles
 */
function buildFrenchRoseAisleClump(seed) {
  const rand = mulberry32(seed);
  const stems = createPart();
  const roses = createPart();
  const leaves = createPart();

  const stemBaseRGB = hexToLinearRGB("#346324");
  const stemTipRGB = hexToLinearRGB("#5a963c");

  // Diverse 8-color French rose sequence across the 15 well-spaced stems
  const shadeOrder = [0, 2, 1, 3, 5, 4, 6, 7, 0, 3, 2, 1, 4, 5, 7];

  const frenchStems = [
    // Tier 1: 3 Tall Hero Full-Bloom French Roses crowning the bush with generous breathing room
    { r: 0.09, y: 0.96, ang: 0.42, diam: 0.39, tilt: 0.14, kind: "french" },
    { r: 0.27, y: 0.84, ang: 2.52, diam: 0.36, tilt: 0.28, kind: "french" },
    { r: 0.28, y: 0.79, ang: 4.62, diam: 0.35, tilt: 0.32, kind: "french" },
    // Tier 2: 5 Airy Mid-Tier French Roses spaced cleanly around 360° so green leaves breathe between blooms
    { r: 0.44, y: 0.64, ang: 1.05, diam: 0.34, tilt: 0.46, kind: "french" },
    { r: 0.47, y: 0.56, ang: 2.28, diam: 0.31, tilt: 0.52, kind: "half" },
    { r: 0.45, y: 0.62, ang: 3.55, diam: 0.34, tilt: 0.48, kind: "french" },
    { r: 0.48, y: 0.54, ang: 4.82, diam: 0.31, tilt: 0.54, kind: "half" },
    { r: 0.44, y: 0.6, ang: 5.96, diam: 0.33, tilt: 0.5, kind: "full" },
    // Tier 3: 3 Lower-Perimeter Accent French Roses peeking out of the emerald foliage skirt
    { r: 0.58, y: 0.32, ang: 0.52, diam: 0.3, tilt: 0.7, kind: "full" },
    { r: 0.59, y: 0.3, ang: 2.68, diam: 0.29, tilt: 0.72, kind: "half" },
    { r: 0.57, y: 0.34, ang: 4.76, diam: 0.3, tilt: 0.68, kind: "full" },
    // Tier 4: 4 Tall Pointed French Rosebuds dancing lightly above and around the silhouette
    { r: 0.24, y: 1.12, ang: 1.58, diam: 0.165, tilt: 0.2, kind: "bud" },
    { r: 0.35, y: 1.02, ang: 3.72, diam: 0.155, tilt: 0.28, kind: "bud" },
    { r: 0.38, y: 0.96, ang: 5.58, diam: 0.155, tilt: 0.34, kind: "bud" },
    { r: 0.54, y: 0.72, ang: 0.12, diam: 0.145, tilt: 0.48, kind: "bud" },
  ];

  frenchStems.forEach((st, idx) => {
    const ang = st.ang + (rand() - 0.5) * 0.18;
    const rad = st.r * (0.94 + rand() * 0.12);
    const yTip = st.y + (rand() - 0.5) * 0.04;
    const cx = Math.cos(ang) * rad;
    const cz = Math.sin(ang) * rad;

    const root = new THREE.Vector3(Math.cos(ang) * (0.05 + rand() * 0.07), -0.22, Math.sin(ang) * (0.05 + rand() * 0.07));
    const tip = new THREE.Vector3(cx, yTip, cz);
    const mid = new THREE.Vector3(
      cx * 0.65 + Math.sin(ang) * (rand() - 0.5) * 0.08,
      THREE.MathUtils.lerp(-0.22, yTip, 0.5),
      cz * 0.65 - Math.cos(ang) * (rand() - 0.5) * 0.08,
    );
    const stemCurve = new THREE.CatmullRomCurve3([root, mid, tip]);

    appendTaperedLimb(
      stems,
      [root, mid, tip],
      st.kind === "bud" ? 0.013 : 0.017,
      st.kind === "bud" ? 0.0065 : 0.009,
      5,
      5,
      1.0,
      1.0,
      stemBaseRGB,
      stemTipRGB,
      false,
    );

    const aim = new THREE.Vector3(
      Math.cos(ang) * Math.sin(st.tilt),
      Math.cos(st.tilt),
      Math.sin(ang) * Math.sin(st.tilt),
    ).normalize();

    const paletteSpec = FRENCH_ROSE_PALETTE[shadeOrder[idx % shadeOrder.length]];
    if (st.kind === "bud") {
      appendSculpted3DRoseBud(roses, leaves, tip, aim, st.diam * (0.94 + rand() * 0.14), rand, paletteSpec);
    } else {
      appendSculpted3DRose(roses, leaves, tip, aim, st.diam * (0.95 + rand() * 0.1), st.kind, rand, paletteSpec);
    }

    // Generous visible compound green rose leaves sprouting along each stem between blooms
    const sprigNodes = st.kind === "bud" ? [0.46, 0.72] : [0.38, 0.68];
    sprigNodes.forEach((tNode, sIdx) => {
      const nodePt = stemCurve.getPointAt(tNode);
      const leafYaw = ang + (sIdx === 0 ? 0.78 : -0.84) + (rand() - 0.5) * 0.3;
      const leafDir = new THREE.Vector3(
        Math.cos(leafYaw) * 0.92,
        0.26 + (rand() - 0.25) * 0.24,
        Math.sin(leafYaw) * 0.92,
      ).normalize();
      appendFrenchRoseLeafSprig(
        stems,
        leaves,
        nodePt,
        leafDir,
        1.15 + rand() * 0.28,
        true,
        rand,
      );
    });
  });

  // 6 Dedicated Mid-Canopy Arching Green Rose Foliage Shoots (no flower on top -> lush green gaps!)
  for (let m = 0; m < 6; m++) {
    const ma = (m * Math.PI * 2) / 6 + 0.55 + (rand() - 0.5) * 0.22;
    const rootPt = new THREE.Vector3(Math.cos(ma) * 0.1, -0.18, Math.sin(ma) * 0.1);
    const midPt = new THREE.Vector3(Math.cos(ma) * 0.34, 0.28 + (m % 2) * 0.12, Math.sin(ma) * 0.34);
    const tipPt = new THREE.Vector3(Math.cos(ma) * 0.56, 0.52 + (m % 2) * 0.14, Math.sin(ma) * 0.56);
    appendTaperedLimb(stems, [rootPt, midPt, tipPt], 0.013, 0.006, 4, 4, 1, 1, stemBaseRGB, stemTipRGB, false);

    const outDir = new THREE.Vector3(Math.cos(ma) * 0.88, 0.38, Math.sin(ma) * 0.88).normalize();
    appendFrenchRoseLeafSprig(stems, leaves, tipPt, outDir, 1.32 + rand() * 0.24, true, rand);
    const sideDir = new THREE.Vector3(Math.cos(ma + 0.55) * 0.92, 0.28, Math.sin(ma + 0.55) * 0.92).normalize();
    appendFrenchRoseLeafSprig(stems, leaves, midPt, sideDir, 1.24 + rand() * 0.22, true, rand);
  }

  // 6 Broad Basal Emerald Foliage Shoots framing the entire base of the French rose hedge
  for (let b = 0; b < 6; b++) {
    const ba = (b * Math.PI * 2) / 6 + 0.18;
    const basePt = new THREE.Vector3(Math.cos(ba) * 0.18, 0.04, Math.sin(ba) * 0.18);
    const outDir = new THREE.Vector3(Math.cos(ba) * 0.95, 0.22, Math.sin(ba) * 0.95).normalize();
    appendFrenchRoseLeafSprig(stems, leaves, basePt, outDir, 1.42 + rand() * 0.22, true, rand);
  }

  return {
    images: [
      { name: "rose-petal-color", path: path.join(PROCESSED_DIR, "rose-petal-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-petal-normal", path: path.join(PROCESSED_DIR, "rose-petal-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-petal-mr", path: path.join(PROCESSED_DIR, "rose-petal-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-color", path: path.join(PROCESSED_DIR, "rose-leaf-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-normal", path: path.join(PROCESSED_DIR, "rose-leaf-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-mr", path: path.join(PROCESSED_DIR, "rose-leaf-mr.jpg"), mimeType: "image/jpeg", repeat: false },
    ],
    meshes: [
      {
        name: "Stems",
        part: stems,
        material: {
          name: "FrenchRoseStemPBR",
          doubleSided: false,
          roughnessFactor: 0.62,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Roses",
        part: roses,
        material: {
          name: "SculptedFrenchRosePBR",
          doubleSided: true,
          baseColorTex: 0,
          normalTex: 1,
          normalScale: 0.5,
          mrTex: 2,
          aoStrength: 0.32,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Leaves",
        part: leaves,
        material: {
          name: "SculptedFrenchRoseLeafPBR",
          doubleSided: true,
          baseColorTex: 3,
          normalTex: 4,
          normalScale: 0.7,
          mrTex: 5,
          aoStrength: 0.3,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
    ],
  };
}

// ============================================================================
// 2b. ROYAL WHITE-BLUE CLOUD AISLE BORDER & PLUMED CROWN ARRANGEMENTS (.glb)
//     Matches the lush white + periwinkle/powder-blue + lime-green cloud runners
//     and elevated white-plume + subtle warm-yellow gold-arch bouquets.
// ============================================================================

const AISLE_WHITE_ROSE_PALETTE = [
  // 0. Pure Snow-White Bridal Avalanche Rose (subtle cool-pearl inner fold depth prevents highlight blowout)
  {
    heartBase: hexToLinearRGB("#cfd8ec"),
    heartTip: hexToLinearRGB("#f2f6fc"),
    midBase: hexToLinearRGB("#e4ebf7"),
    midTip: hexToLinearRGB("#fafcff"),
    outerBase: hexToLinearRGB("#eef3fb"),
    outerTip: hexToLinearRGB("#ffffff"),
    rimTint: null,
  },
  // 1. Creamy Pearl-Ivory Bridal Rose
  {
    heartBase: hexToLinearRGB("#e6d5b2"),
    heartTip: hexToLinearRGB("#fcf5e3"),
    midBase: hexToLinearRGB("#f2e7cf"),
    midTip: hexToLinearRGB("#fffdf5"),
    outerBase: hexToLinearRGB("#f7f0e1"),
    outerTip: hexToLinearRGB("#ffffff"),
    rimTint: null,
  },
  // 2. Whisper Ice-Blue Bridal White Rose
  {
    heartBase: hexToLinearRGB("#8ab5f2"),
    heartTip: hexToLinearRGB("#cfe4ff"),
    midBase: hexToLinearRGB("#b3d3fa"),
    midTip: hexToLinearRGB("#eaf4ff"),
    outerBase: hexToLinearRGB("#d6e8ff"),
    outerTip: hexToLinearRGB("#ffffff"),
    rimTint: hexToLinearRGB("#6ea2f2"),
  },
  // 3. Sunny Butter-Gold Accent Rose (sparingly accented on tall gold-arch crowns)
  {
    heartBase: hexToLinearRGB("#d69f14"),
    heartTip: hexToLinearRGB("#f7cf45"),
    midBase: hexToLinearRGB("#ebba2a"),
    midTip: hexToLinearRGB("#ffe070"),
    outerBase: hexToLinearRGB("#f5cf52"),
    outerTip: hexToLinearRGB("#fff0a8"),
    rimTint: null,
  },
  // 4. Vivid Crystal Blue Rose (rich royal sky-blue rose accent popping cleanly on white clouds)
  {
    heartBase: hexToLinearRGB("#1356bf"),
    heartTip: hexToLinearRGB("#428df0"),
    midBase: hexToLinearRGB("#2875de"),
    midTip: hexToLinearRGB("#76b4fa"),
    outerBase: hexToLinearRGB("#4f98f2"),
    outerTip: hexToLinearRGB("#b8dcff"),
    rimTint: null,
  },
  // 5. Velvet Ruby Red Rose (deep luxury crimson-ruby accent sparingly dotted among white-blue florals)
  {
    heartBase: hexToLinearRGB("#6e071e"),
    heartTip: hexToLinearRGB("#ad1434"),
    midBase: hexToLinearRGB("#9e1130"),
    midTip: hexToLinearRGB("#cc2546"),
    outerBase: hexToLinearRGB("#ba1a3c"),
    outerTip: hexToLinearRGB("#e64968"),
    rimTint: null,
  },
];

const AISLE_CLOUD_HYDRANGEA_PALETTE = [
  // 0. Pure Snow-White Cloud Hydrangea (cool pearl inner core preserves sculpted floret shadows!)
  {
    core: hexToLinearRGB("#bcc8df"),
    aBase: hexToLinearRGB("#d6dff0"),
    aMid: hexToLinearRGB("#edf2fa"),
    aTip: hexToLinearRGB("#fcfdff"),
    bBase: hexToLinearRGB("#e2e8f5"),
    bMid: hexToLinearRGB("#f3f6fc"),
    bTip: hexToLinearRGB("#ffffff"),
    eye: hexToLinearRGB("#e8eed6"),
  },
  // 1. Rich Periwinkle / Lavender-Blue Hydrangea (vivid dreamy cool-blue billow)
  {
    core: hexToLinearRGB("#5a6ee0"),
    aBase: hexToLinearRGB("#5e74eb"),
    aMid: hexToLinearRGB("#8fa2f7"),
    aTip: hexToLinearRGB("#cbd5ff"),
    bBase: hexToLinearRGB("#96a8f7"),
    bMid: hexToLinearRGB("#c5d0fc"),
    bTip: hexToLinearRGB("#eef2ff"),
    eye: hexToLinearRGB("#dfe5ff"),
  },
  // 2. Vibrant Powder Sky-Blue -> Crisp White Ombre Hydrangea
  {
    core: hexToLinearRGB("#4e8de6"),
    aBase: hexToLinearRGB("#4a8feb"),
    aMid: hexToLinearRGB("#7eb9f7"),
    aTip: hexToLinearRGB("#c4e2ff"),
    bBase: hexToLinearRGB("#b0d4fa"),
    bMid: hexToLinearRGB("#dceeff"),
    bTip: hexToLinearRGB("#f7fbff"),
    eye: hexToLinearRGB("#d8ebff"),
  },
  // 3. Crisp Fresh Lime-Green / Chartreuse Apple-Green Hydrangea Accent
  {
    core: hexToLinearRGB("#6db024"),
    aBase: hexToLinearRGB("#76bc2e"),
    aMid: hexToLinearRGB("#a7db58"),
    aTip: hexToLinearRGB("#daf29c"),
    bBase: hexToLinearRGB("#a2d654"),
    bMid: hexToLinearRGB("#cceb8e"),
    bTip: hexToLinearRGB("#edf8cc"),
    eye: hexToLinearRGB("#d4ed78"),
  },
  // 4. Pearl-White -> Fresh Soft Mint-Green Mist Hydrangea
  {
    core: hexToLinearRGB("#9ec488"),
    aBase: hexToLinearRGB("#b2da78"),
    aMid: hexToLinearRGB("#d6eeaa"),
    aTip: hexToLinearRGB("#f0f9dc"),
    bBase: hexToLinearRGB("#d8e2f2"),
    bMid: hexToLinearRGB("#eef3fa"),
    bTip: hexToLinearRGB("#fafcff"),
    eye: hexToLinearRGB("#dceda8"),
  },
];

/**
 * Sculpts an airy cloud spray of Baby's Breath (Gypsophila paniculata) with delicate
 * branching stems and dozens of tiny 3D snow-white star florets.
 */
function appendSculptedBabysBreathSpray(stemPart, petalPart, basePos, growDir, spreadR, length, puffCount, rand) {
  const dir = growDir.clone().normalize();
  let right = new THREE.Vector3().crossVectors(_upY, dir);
  if (right.lengthSq() < 1e-5) right.crossVectors(_upZ, dir);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();

  const stemCol = hexToLinearRGB("#6f9e58");
  const whiteTip = hexToLinearRGB("#ffffff");
  const whiteCore = hexToLinearRGB("#e8eef9");

  const stemEnd = basePos.clone().addScaledVector(dir, length * 0.62);
  appendTaperedLimb(stemPart, [basePos, stemEnd], 0.0045, 0.0022, 2, 4, 1, 1, stemCol, stemCol, false);

  for (let i = 0; i < puffCount; i++) {
    const t = 0.42 + (i / Math.max(1, puffCount - 1)) * 0.65;
    const ang = i * 2.39996 + rand() * 0.4;
    const r = spreadR * (0.35 + rand() * 0.72) * (0.6 + 0.4 * Math.sin(t * Math.PI));
    const puffPos = basePos
      .clone()
      .addScaledVector(dir, length * t)
      .addScaledVector(right, Math.cos(ang) * r)
      .addScaledVector(up, Math.sin(ang) * r * 0.8);

    // Fine fork twig every other floret for natural airy branching
    if (i % 2 === 0) {
      const forkAnchor = basePos.clone().lerp(stemEnd, Math.min(1, t));
      appendTaperedLimb(stemPart, [forkAnchor, puffPos], 0.0022, 0.0014, 1, 3, 1, 1, stemCol, stemCol, false);
    }

    // 3 crossed tiny 3D snow-white floret discs (soft volumetric cloud puff)
    const pr = 0.02 + rand() * 0.014;
    const axes = [
      [right, up],
      [dir, right],
      [dir, up],
    ];
    axes.forEach(([axU, axV], aIdx) => {
      const bIdx = petalPart.positions.length / 3;
      const nVec = new THREE.Vector3().crossVectors(axU, axV).normalize();
      const pushP = (uOff, vOff, rgb) => {
        _hPt.copy(puffPos).addScaledVector(axU, uOff).addScaledVector(axV, vOff);
        petalPart.positions.push(_hPt.x, _hPt.y, _hPt.z);
        petalPart.normals.push(nVec.x, nVec.y, nVec.z);
        petalPart.uvs.push(0.5, 0.85);
        petalPart.colors.push(rgb[0], rgb[1], rgb[2]);
      };
      const rot = aIdx * 0.52 + rand() * 0.4;
      const cR = Math.cos(rot) * pr;
      const sR = Math.sin(rot) * pr;
      pushP(0, 0, whiteCore);
      pushP(cR, sR, whiteTip);
      pushP(-sR, cR, whiteTip);
      pushP(-cR, -sR, whiteTip);
      pushP(sR, -cR, whiteTip);

      petalPart.indices.push(
        bIdx + 0, bIdx + 1, bIdx + 2,
        bIdx + 0, bIdx + 2, bIdx + 3,
        bIdx + 0, bIdx + 3, bIdx + 4,
        bIdx + 0, bIdx + 4, bIdx + 1,
      );
    });
  }
}

/**
 * Sculpts a graceful arching white ostrich feather / pampas plume spray for elevated
 * royal aisle floral arrangements (layered feathery white barbs tapering to a soft drooping tip).
 */
function appendSculptedWhitePlume(petalPart, basePos, growDir, length, maxWidth, archDrop, rand) {
  const dir = growDir.clone().normalize();
  let right = new THREE.Vector3().crossVectors(_upY, dir);
  if (right.lengthSq() < 1e-5) right.crossVectors(_upZ, dir);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();

  const baseCol = hexToLinearRGB("#e6ecf8");
  const midCol = hexToLinearRGB("#f8fafe");
  const tipCol = hexToLinearRGB("#ffffff");

  const segs = 11;
  const spinePts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const drop = archDrop * Math.pow(t, 1.85);
    const sway = Math.sin(t * Math.PI * 1.1) * maxWidth * 0.14 * (rand() < 0.5 ? 1 : -1);
    const pt = basePos
      .clone()
      .addScaledVector(dir, length * t)
      .addScaledVector(up, -drop)
      .addScaledVector(right, sway);
    spinePts.push(pt);
  }

  // Soft tapered central feathery vane + billowing side feather barbs
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const prev = spinePts[i - 1];
    const curr = spinePts[i];
    const next = spinePts[i + 1];
    const tang = next.clone().sub(prev).normalize();

    let sRight = new THREE.Vector3().crossVectors(_upY, tang);
    if (sRight.lengthSq() < 1e-5) sRight.copy(right);
    sRight.normalize();
    const sUp = new THREE.Vector3().crossVectors(tang, sRight).normalize();

    // Plume silhouette envelope (full silky body -> gossamer pointed feather tip)
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const w = maxWidth * (0.28 + 0.72 * env);
    const colA = lerpRGB(baseCol, midCol, t);
    const colB = lerpRGB(midCol, tipCol, Math.min(1, t * 1.15));

    // Left & right sweeping ostrich barb blades with gentle loft and droop
    [-1, 1].forEach((side) => {
      const bIdx = petalPart.positions.length / 3;
      const p0 = prev.clone().addScaledVector(sRight, side * w * 0.06);
      const p1 = curr.clone().addScaledVector(sRight, side * w * 0.06);
      const barbDir = tang
        .clone()
        .multiplyScalar(0.55)
        .addScaledVector(sRight, side * 0.84)
        .addScaledVector(sUp, 0.12 - t * 0.24)
        .normalize();
      const barbLen = w * (0.88 + rand() * 0.22);
      const pMid = p1.clone().addScaledVector(barbDir, barbLen * 0.58).addScaledVector(sUp, 0.015);
      const pTip = p1
        .clone()
        .addScaledVector(barbDir, barbLen)
        .addScaledVector(sUp, -0.025 * (0.5 + t));
      const pLead = p0.clone().addScaledVector(barbDir, barbLen * 0.65);

      const nVec = sUp.clone().addScaledVector(sRight, side * 0.22).normalize();
      const pushV = (pt, rgb) => {
        petalPart.positions.push(pt.x, pt.y, pt.z);
        petalPart.normals.push(nVec.x, nVec.y, nVec.z);
        petalPart.uvs.push(0.5, 0.85);
        petalPart.colors.push(rgb[0], rgb[1], rgb[2]);
      };

      pushV(p0, colA);
      pushV(p1, colA);
      pushV(pMid, colB);
      pushV(pLead, colB);
      pushV(pTip, tipCol);

      petalPart.indices.push(
        bIdx + 0, bIdx + 1, bIdx + 2,
        bIdx + 0, bIdx + 2, bIdx + 3,
        bIdx + 3, bIdx + 2, bIdx + 4,
      );
    });
  }

  // Soft wispy feather tip tuft at the very end
  const tipStart = spinePts[segs - 1];
  const tipEnd = spinePts[segs];
  const tipTang = tipEnd.clone().sub(tipStart).normalize();
  const tRight = new THREE.Vector3().crossVectors(_upY, tipTang);
  if (tRight.lengthSq() < 1e-5) tRight.copy(right);
  tRight.normalize();
  const tUp = new THREE.Vector3().crossVectors(tipTang, tRight).normalize();
  const bIdx = petalPart.positions.length / 3;
  const wTip = maxWidth * 0.22;
  const tipPts = [
    tipStart,
    tipStart.clone().addScaledVector(tipTang, length * 0.06).addScaledVector(tRight, -wTip),
    tipEnd.clone().addScaledVector(tipTang, length * 0.07).addScaledVector(tUp, -0.02),
    tipStart.clone().addScaledVector(tipTang, length * 0.06).addScaledVector(tRight, wTip),
  ];
  tipPts.forEach((pt, idx) => {
    petalPart.positions.push(pt.x, pt.y, pt.z);
    petalPart.normals.push(tUp.x, tUp.y, tUp.z);
    petalPart.uvs.push(0.5, 0.92);
    const c = idx === 0 ? midCol : tipCol;
    petalPart.colors.push(c[0], c[1], c[2]);
  });
  petalPart.indices.push(bIdx + 0, bIdx + 1, bIdx + 2, bIdx + 0, bIdx + 2, bIdx + 3);
}

/**
 * Builds the lush, low billowing White + Pastel Periwinkle/Sky-Blue + Fresh Lime-Green
 * Aisle Cloud Border (`floral-aisle-cloud.glb`) matching the reference ceremony runway.
 */
function buildAisleCloudBorderClump(seed) {
  const rand = mulberry32(seed);
  const stems = createPart();
  const roses = createPart();
  const leaves = createPart();

  const stemBaseRGB = hexToLinearRGB("#457835");
  const stemTipRGB = hexToLinearRGB("#76b256");

  // 9 densely billowing low-mound hydrangea mopheads (55% white, 30% periwinkle/ice-blue, 15% lime-green)
  const cloudHydras = [
    // Center crown billows
    { r: 0.1, y: 0.5, ang: 0.4, diam: 0.5, tilt: 0.14, pal: 0, tier: "mid" }, // Pure White hero
    { r: 0.28, y: 0.44, ang: 2.35, diam: 0.47, tilt: 0.26, pal: 1, tier: "mid" }, // Periwinkle Blue
    { r: 0.29, y: 0.43, ang: 4.55, diam: 0.46, tilt: 0.28, pal: 2, tier: "mid" }, // Ice Powder Blue
    // Plump billowing mid-perimeter skirt hugging the white floor
    { r: 0.48, y: 0.26, ang: 0.95, diam: 0.44, tilt: 0.48, pal: 0, tier: "low" }, // Pure White
    { r: 0.5, y: 0.24, ang: 2.02, diam: 0.42, tilt: 0.52, pal: 3, tier: "low" }, // Fresh Lime-Green Accent
    { r: 0.49, y: 0.25, ang: 3.12, diam: 0.44, tilt: 0.5, pal: 1, tier: "low" }, // Periwinkle Blue
    { r: 0.51, y: 0.23, ang: 4.18, diam: 0.43, tilt: 0.52, pal: 4, tier: "low" }, // Pearl-Mint White
    { r: 0.48, y: 0.25, ang: 5.28, diam: 0.44, tilt: 0.5, pal: 2, tier: "low" }, // Ice Sky-Blue
    { r: 0.49, y: 0.22, ang: 6.1, diam: 0.4, tilt: 0.54, pal: 3, tier: "low" }, // Fresh Lime-Green Accent
  ];

  cloudHydras.forEach((hd) => {
    const ang = hd.ang + (rand() - 0.5) * 0.16;
    const rad = hd.r * (0.94 + rand() * 0.12);
    const yTip = hd.y + (rand() - 0.5) * 0.04;
    const tip = new THREE.Vector3(Math.cos(ang) * rad, yTip, Math.sin(ang) * rad);
    const root = new THREE.Vector3(Math.cos(ang) * 0.08, -0.06, Math.sin(ang) * 0.08);
    const mid = root.clone().lerp(tip, 0.52);

    appendTaperedLimb(stems, [root, mid, tip], 0.015, 0.009, 3, 4, 1, 1, stemBaseRGB, stemTipRGB, false);

    const aim = new THREE.Vector3(
      Math.cos(ang) * Math.sin(hd.tilt),
      Math.cos(hd.tilt),
      Math.sin(ang) * Math.sin(hd.tilt),
    ).normalize();

    appendSculpted3DHydrangea(
      roses,
      leaves,
      tip,
      aim,
      hd.diam * (0.95 + rand() * 0.1),
      rand,
      AISLE_CLOUD_HYDRANGEA_PALETTE[hd.pal],
      hd.tier,
    );
  });

  // 9 Sculpted Roses nestled prominently on the cloud surface: 5 snow-white/ivory + 2 vivid blue + 2 velvet red accents
  const cloudRoses = [
    { r: 0.22, y: 0.6, ang: 1.4, diam: 0.3, tilt: 0.2, pal: 0, kind: "full" }, // Snow-White
    { r: 0.28, y: 0.56, ang: 3.55, diam: 0.29, tilt: 0.26, pal: 1, kind: "full" }, // Pearl-Ivory
    { r: 0.36, y: 0.48, ang: 0.22, diam: 0.31, tilt: 0.38, pal: 4, kind: "full" }, // Vivid Crystal Blue Rose!
    { r: 0.44, y: 0.4, ang: 2.62, diam: 0.29, tilt: 0.48, pal: 4, kind: "full" }, // Vivid Crystal Blue Rose!
    { r: 0.4, y: 0.46, ang: 4.82, diam: 0.3, tilt: 0.42, pal: 5, kind: "full" }, // Velvet Ruby Red Rose!
    { r: 0.54, y: 0.3, ang: 1.58, diam: 0.28, tilt: 0.6, pal: 5, kind: "half" }, // Velvet Ruby Red Rose!
    { r: 0.46, y: 0.38, ang: 5.75, diam: 0.28, tilt: 0.48, pal: 0, kind: "full" }, // Snow-White
    { r: 0.52, y: 0.28, ang: 3.85, diam: 0.27, tilt: 0.62, pal: 1, kind: "half" }, // Pearl-Ivory
    { r: 0.34, y: 0.52, ang: 2.08, diam: 0.26, tilt: 0.34, pal: 2, kind: "half" }, // Whisper Ice-Blue White
  ];

  cloudRoses.forEach((rs) => {
    const ang = rs.ang + (rand() - 0.5) * 0.16;
    const tip = new THREE.Vector3(Math.cos(ang) * rs.r, rs.y, Math.sin(ang) * rs.r);
    const root = new THREE.Vector3(Math.cos(ang) * 0.06, -0.06, Math.sin(ang) * 0.06);
    appendTaperedLimb(stems, [root, tip], 0.011, 0.006, 2, 4, 1, 1, stemBaseRGB, stemTipRGB, false);

    const aim = new THREE.Vector3(
      Math.cos(ang) * Math.sin(rs.tilt),
      Math.cos(rs.tilt),
      Math.sin(ang) * Math.sin(rs.tilt),
    ).normalize();

    appendSculpted3DRose(
      roses,
      leaves,
      tip,
      aim,
      rs.diam * (0.94 + rand() * 0.12),
      rs.kind,
      rand,
      AISLE_WHITE_ROSE_PALETTE[rs.pal],
    );
  });

  // 8 Airy Baby's Breath (Gypsophila) snow-white misty sprays spilling along the floor edge & crown
  for (let b = 0; b < 8; b++) {
    const ba = (b * Math.PI * 2) / 8 + 0.26;
    const isOuterSpill = b % 2 === 0;
    const anchor = new THREE.Vector3(
      Math.cos(ba) * (isOuterSpill ? 0.34 : 0.18),
      isOuterSpill ? 0.12 : 0.36,
      Math.sin(ba) * (isOuterSpill ? 0.34 : 0.18),
    );
    const growDir = new THREE.Vector3(
      Math.cos(ba) * (isOuterSpill ? 0.92 : 0.68),
      isOuterSpill ? 0.22 : 0.72,
      Math.sin(ba) * (isOuterSpill ? 0.92 : 0.68),
    ).normalize();

    appendSculptedBabysBreathSpray(
      stems,
      roses,
      anchor,
      growDir,
      isOuterSpill ? 0.2 : 0.16,
      isOuterSpill ? 0.34 : 0.28,
      14,
      rand,
    );
  }

  // Lush fresh-green foliage: 6 broad hydrangea basal leaf pairs + 8 visible mid-canopy/rim emerald rose leaf sprigs!
  for (let l = 0; l < 6; l++) {
    const la = (l * Math.PI * 2) / 6 + 0.48;
    const basePt = new THREE.Vector3(Math.cos(la) * 0.38, 0.08, Math.sin(la) * 0.38);
    appendSculpted3DHydrangeaLeafPair(stems, leaves, basePt, la + Math.PI * 0.5, 1.18 + rand() * 0.16, rand);
  }
  for (let f = 0; f < 8; f++) {
    const fa = (f * Math.PI * 2) / 8 + 0.18 + (rand() - 0.5) * 0.18;
    const isUpper = f % 2 === 0;
    const anchor = new THREE.Vector3(
      Math.cos(fa) * (isUpper ? 0.32 : 0.46),
      isUpper ? 0.42 : 0.24,
      Math.sin(fa) * (isUpper ? 0.32 : 0.46),
    );
    const outDir = new THREE.Vector3(
      Math.cos(fa) * (isUpper ? 0.84 : 0.94),
      isUpper ? 0.42 : 0.22,
      Math.sin(fa) * (isUpper ? 0.84 : 0.94),
    ).normalize();
    appendFrenchRoseLeafSprig(stems, leaves, anchor, outDir, isUpper ? 1.05 + rand() * 0.18 : 1.2 + rand() * 0.2, true, rand);
  }

  // Deepen aisle cloud leaf vertex colors for rich garden-emerald contrast against the bright white runway
  for (let i = 0; i < leaves.colors.length; i += 3) {
    leaves.colors[i] *= 0.74;
    leaves.colors[i + 1] *= 0.86;
    leaves.colors[i + 2] *= 0.7;
  }

  return {
    images: [
      { name: "rose-petal-color", path: path.join(PROCESSED_DIR, "rose-petal-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-petal-normal", path: path.join(PROCESSED_DIR, "rose-petal-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-petal-mr", path: path.join(PROCESSED_DIR, "rose-petal-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-color", path: path.join(PROCESSED_DIR, "rose-leaf-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-normal", path: path.join(PROCESSED_DIR, "rose-leaf-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-mr", path: path.join(PROCESSED_DIR, "rose-leaf-mr.jpg"), mimeType: "image/jpeg", repeat: false },
    ],
    meshes: [
      {
        name: "Stems",
        part: stems,
        material: {
          name: "AisleCloudStemPBR",
          doubleSided: false,
          roughnessFactor: 0.64,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Roses",
        part: roses,
        material: {
          name: "AisleCloudPetalPBR",
          doubleSided: true,
          baseColorTex: 0,
          normalTex: 1,
          normalScale: 0.46,
          mrTex: 2,
          aoStrength: 0.28,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Leaves",
        part: leaves,
        material: {
          name: "AisleCloudLeafPBR",
          doubleSided: true,
          baseColorTex: 3,
          normalTex: 4,
          normalScale: 0.65,
          mrTex: 5,
          aoStrength: 0.3,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
    ],
  };
}

/**
 * Builds the grand overflowing Elevated Floral Crown (`floral-aisle-crown.glb`) topping
 * the tall slender gold-arched aisle stands: white/periwinkle/lime hydrangeas, snow-white
 * roses, subtle warm butter-yellow focal blooms, baby's breath mist & sweeping white plumes.
 */
function buildAisleCrownArrangement(seed) {
  const rand = mulberry32(seed);
  const stems = createPart();
  const roses = createPart();
  const leaves = createPart();

  const stemBaseRGB = hexToLinearRGB("#447733");
  const stemTipRGB = hexToLinearRGB("#76b355");

  // 7 lush hydrangea mopheads forming an overflowing cascading floral dome
  const crownHydras = [
    { r: 0.08, y: 0.44, ang: 0.3, diam: 0.46, tilt: 0.12, pal: 0, tier: "mid" }, // Snow-White apex
    { r: 0.3, y: 0.32, ang: 1.25, diam: 0.44, tilt: 0.36, pal: 1, tier: "mid" }, // Periwinkle Blue
    { r: 0.32, y: 0.3, ang: 3.35, diam: 0.43, tilt: 0.4, pal: 2, tier: "mid" }, // Powder Sky-Blue
    { r: 0.31, y: 0.31, ang: 5.4, diam: 0.44, tilt: 0.38, pal: 0, tier: "mid" }, // Snow-White
    { r: 0.46, y: 0.08, ang: 0.25, diam: 0.4, tilt: 0.72, pal: 1, tier: "low" }, // Cascading Periwinkle
    { r: 0.47, y: 0.07, ang: 2.32, diam: 0.39, tilt: 0.74, pal: 3, tier: "low" }, // Fresh Lime-Green
    { r: 0.46, y: 0.08, ang: 4.42, diam: 0.4, tilt: 0.72, pal: 4, tier: "low" }, // Pearl-Mint White
  ];

  crownHydras.forEach((hd) => {
    const ang = hd.ang + (rand() - 0.5) * 0.16;
    const tip = new THREE.Vector3(Math.cos(ang) * hd.r, hd.y, Math.sin(ang) * hd.r);
    const root = new THREE.Vector3(0, -0.08, 0);
    appendTaperedLimb(stems, [root, tip], 0.014, 0.008, 2, 4, 1, 1, stemBaseRGB, stemTipRGB, false);

    const aim = new THREE.Vector3(
      Math.cos(ang) * Math.sin(hd.tilt),
      Math.cos(hd.tilt),
      Math.sin(ang) * Math.sin(hd.tilt),
    ).normalize();

    appendSculpted3DHydrangea(
      roses,
      leaves,
      tip,
      aim,
      hd.diam * (0.95 + rand() * 0.1),
      rand,
      AISLE_CLOUD_HYDRANGEA_PALETTE[hd.pal],
      hd.tier,
    );
  });

  // 8 Sculpted Roses on the elevated crown: 4 white/ivory + 1 warm butter-yellow + 2 vivid blue + 1 velvet red accent
  const crownRoses = [
    { r: 0.25, y: 0.46, ang: 2.25, diam: 0.29, tilt: 0.3, pal: 0, kind: "full" }, // Snow-White
    { r: 0.27, y: 0.44, ang: 4.35, diam: 0.28, tilt: 0.32, pal: 1, kind: "full" }, // Pearl-Ivory
    { r: 0.4, y: 0.28, ang: 0.72, diam: 0.26, tilt: 0.52, pal: 3, kind: "full" }, // Warm Butter-Yellow accent
    { r: 0.41, y: 0.26, ang: 3.85, diam: 0.3, tilt: 0.52, pal: 4, kind: "full" }, // Vivid Crystal Blue Rose!
    { r: 0.44, y: 0.24, ang: 1.78, diam: 0.28, tilt: 0.58, pal: 4, kind: "full" }, // Vivid Crystal Blue Rose!
    { r: 0.43, y: 0.26, ang: 5.08, diam: 0.3, tilt: 0.56, pal: 5, kind: "full" }, // Velvet Ruby Red Rose!
    { r: 0.46, y: 0.18, ang: 2.9, diam: 0.26, tilt: 0.64, pal: 0, kind: "half" }, // Snow-White
    { r: 0.36, y: 0.34, ang: 5.95, diam: 0.26, tilt: 0.44, pal: 2, kind: "half" }, // Whisper Ice-Blue White
  ];

  crownRoses.forEach((rs) => {
    const ang = rs.ang + (rand() - 0.5) * 0.14;
    const tip = new THREE.Vector3(Math.cos(ang) * rs.r, rs.y, Math.sin(ang) * rs.r);
    const root = new THREE.Vector3(0, -0.06, 0);
    appendTaperedLimb(stems, [root, tip], 0.011, 0.006, 2, 4, 1, 1, stemBaseRGB, stemTipRGB, false);

    const aim = new THREE.Vector3(
      Math.cos(ang) * Math.sin(rs.tilt),
      Math.cos(rs.tilt),
      Math.sin(ang) * Math.sin(rs.tilt),
    ).normalize();

    appendSculpted3DRose(
      roses,
      leaves,
      tip,
      aim,
      rs.diam * (0.95 + rand() * 0.1),
      rs.kind,
      rand,
      AISLE_WHITE_ROSE_PALETTE[rs.pal],
    );
  });

  // 10 Sweeping White Ostrich Feathers / Pampas Plumes soaring and arching gracefully around the crown!
  for (let p = 0; p < 10; p++) {
    const isUpperCrown = p < 4;
    const ang = isUpperCrown
      ? (p * Math.PI * 2) / 4 + 0.35 + (rand() - 0.5) * 0.22
      : ((p - 4) * Math.PI * 2) / 6 + 0.12 + (rand() - 0.5) * 0.2;

    const basePt = new THREE.Vector3(
      Math.cos(ang) * (isUpperCrown ? 0.1 : 0.22),
      isUpperCrown ? 0.34 : 0.22,
      Math.sin(ang) * (isUpperCrown ? 0.1 : 0.22),
    );
    const growDir = new THREE.Vector3(
      Math.cos(ang) * (isUpperCrown ? 0.56 : 0.88),
      isUpperCrown ? 0.84 : 0.48,
      Math.sin(ang) * (isUpperCrown ? 0.56 : 0.88),
    ).normalize();

    appendSculptedWhitePlume(
      roses,
      basePt,
      growDir,
      isUpperCrown ? 0.64 + rand() * 0.12 : 0.6 + rand() * 0.12,
      isUpperCrown ? 0.14 : 0.13,
      isUpperCrown ? 0.24 : 0.3,
      rand,
    );
  }

  // 6 Airy Baby's Breath white cloud sprays billowing around the outer edge
  for (let b = 0; b < 6; b++) {
    const ba = (b * Math.PI * 2) / 6 + 0.48;
    const anchor = new THREE.Vector3(Math.cos(ba) * 0.24, 0.16, Math.sin(ba) * 0.24);
    const growDir = new THREE.Vector3(Math.cos(ba) * 0.9, 0.22, Math.sin(ba) * 0.9).normalize();
    appendSculptedBabysBreathSpray(stems, roses, anchor, growDir, 0.17, 0.32, 12, rand);
  }

  // Lush cascading green foliage: 6 basal hydrangea leaf pairs + 6 arching emerald compound rose leaf sprigs
  for (let l = 0; l < 6; l++) {
    const la = (l * Math.PI * 2) / 6 + 0.2;
    const basePt = new THREE.Vector3(Math.cos(la) * 0.28, -0.04, Math.sin(la) * 0.28);
    appendSculpted3DHydrangeaLeafPair(stems, leaves, basePt, la + Math.PI * 0.5, 1.1 + rand() * 0.16, rand);
  }
  for (let f = 0; f < 6; f++) {
    const fa = (f * Math.PI * 2) / 6 + 0.52 + (rand() - 0.5) * 0.16;
    const isMid = f % 2 === 0;
    const anchor = new THREE.Vector3(
      Math.cos(fa) * (isMid ? 0.34 : 0.36),
      isMid ? 0.28 : 0.04,
      Math.sin(fa) * (isMid ? 0.34 : 0.36),
    );
    const outDir = new THREE.Vector3(
      Math.cos(fa) * 0.94,
      isMid ? 0.28 : -0.18,
      Math.sin(fa) * 0.94,
    ).normalize();
    appendFrenchRoseLeafSprig(stems, leaves, anchor, outDir, 1.08 + rand() * 0.2, true, rand);
  }

  // Deepen aisle crown leaf vertex colors for crisp natural emerald contrast under ballroom lights
  for (let i = 0; i < leaves.colors.length; i += 3) {
    leaves.colors[i] *= 0.74;
    leaves.colors[i + 1] *= 0.86;
    leaves.colors[i + 2] *= 0.7;
  }

  return {
    images: [
      { name: "rose-petal-color", path: path.join(PROCESSED_DIR, "rose-petal-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-petal-normal", path: path.join(PROCESSED_DIR, "rose-petal-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-petal-mr", path: path.join(PROCESSED_DIR, "rose-petal-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-color", path: path.join(PROCESSED_DIR, "rose-leaf-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-normal", path: path.join(PROCESSED_DIR, "rose-leaf-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-mr", path: path.join(PROCESSED_DIR, "rose-leaf-mr.jpg"), mimeType: "image/jpeg", repeat: false },
    ],
    meshes: [
      {
        name: "Stems",
        part: stems,
        material: {
          name: "AisleCrownStemPBR",
          doubleSided: false,
          roughnessFactor: 0.64,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Roses",
        part: roses,
        material: {
          name: "AisleCrownPetalPBR",
          doubleSided: true,
          baseColorTex: 0,
          normalTex: 1,
          normalScale: 0.44,
          mrTex: 2,
          aoStrength: 0.26,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Leaves",
        part: leaves,
        material: {
          name: "AisleCrownLeafPBR",
          doubleSided: true,
          baseColorTex: 3,
          normalTex: 4,
          normalScale: 0.65,
          mrTex: 5,
          aoStrength: 0.3,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
    ],
  };
}

// ============================================================================
// 2c. PASTEL ROYAL STAIRCASE CASCADE FLORAL MOUND (`floral-stair-cascade.glb`)
//     100% Pure 3D Sculpted Garden Roses, Ruffled Peonies & Pompon Dahlias
//     (ZERO Hydrangeas!) + Rising Spray-Rose Buds, Pastel Delphinium Spires &
//     Deep Eucalyptus Foliage matching the exact reference wedding flowers.
// ============================================================================

const STAIR_CASCADE_ROSE_PALETTE = [
  // 0. Pure Luminous Snow-White Peony / Rose (matching Snow-White Hydrangea brilliance with clean cool-pearl heart)
  {
    heartBase: hexToLinearRGB("#d8e4f8"),
    heartTip: hexToLinearRGB("#f5f8ff"),
    midBase: hexToLinearRGB("#eef4fd"),
    midTip: hexToLinearRGB("#ffffff"),
    outerBase: hexToLinearRGB("#f7faff"),
    outerTip: hexToLinearRGB("#ffffff"),
    rimTint: null,
  },
  // 1. Luminous Pearl-Cream Bridal Peony Rose (fresh sunlit ivory, zero muddy tan)
  {
    heartBase: hexToLinearRGB("#f5e6cc"),
    heartTip: hexToLinearRGB("#fff8eb"),
    midBase: hexToLinearRGB("#fdf5e6"),
    midTip: hexToLinearRGB("#ffffff"),
    outerBase: hexToLinearRGB("#fffaf0"),
    outerTip: hexToLinearRGB("#ffffff"),
    rimTint: null,
  },
  // 2. Bright Candy-Blush Pink Peony / Garden Rose (vibrant sunlit pastel pink)
  {
    heartBase: hexToLinearRGB("#f26ca6"),
    heartTip: hexToLinearRGB("#ffacd0"),
    midBase: hexToLinearRGB("#ff92c2"),
    midTip: hexToLinearRGB("#ffd6e9"),
    outerBase: hexToLinearRGB("#ffbddb"),
    outerTip: hexToLinearRGB("#fff2f8"),
    rimTint: null,
  },
  // 3. Bright Peach-Blush Juliet Peony Rose
  {
    heartBase: hexToLinearRGB("#f57e92"),
    heartTip: hexToLinearRGB("#ffbcc7"),
    midBase: hexToLinearRGB("#ffa3b2"),
    midTip: hexToLinearRGB("#ffdadf"),
    outerBase: hexToLinearRGB("#ffc7d0"),
    outerTip: hexToLinearRGB("#fff3f5"),
    rimTint: null,
  },
  // 4. Luminous Periwinkle-Lilac Garden Rose (bright cool-lavender glow matching periwinkle hydrangea!)
  {
    heartBase: hexToLinearRGB("#8668eb"),
    heartTip: hexToLinearRGB("#c0aaff"),
    midBase: hexToLinearRGB("#a78df8"),
    midTip: hexToLinearRGB("#ded2ff"),
    outerBase: hexToLinearRGB("#cab8ff"),
    outerTip: hexToLinearRGB("#f6f2ff"),
    rimTint: null,
  },
  // 5. Vivid Crystal Sky-Blue Peony / Pompon Dahlia (bright luminous blue matching blue hydrangea!)
  {
    heartBase: hexToLinearRGB("#367ef2"),
    heartTip: hexToLinearRGB("#7cb8ff"),
    midBase: hexToLinearRGB("#5c9ef7"),
    midTip: hexToLinearRGB("#aed6ff"),
    outerBase: hexToLinearRGB("#8cc2ff"),
    outerTip: hexToLinearRGB("#e3f2ff"),
    rimTint: null,
  },
  // 6. Bright Powder Ice-Blue Garden Rose
  {
    heartBase: hexToLinearRGB("#5ca2f7"),
    heartTip: hexToLinearRGB("#a6d2ff"),
    midBase: hexToLinearRGB("#82bcfb"),
    midTip: hexToLinearRGB("#d0e8ff"),
    outerBase: hexToLinearRGB("#aed6ff"),
    outerTip: hexToLinearRGB("#f0f8ff"),
    rimTint: null,
  },
  // 7. Luminous Orchid-Rose Peony (bright fresh pink-lilac bridge tone)
  {
    heartBase: hexToLinearRGB("#d964b4"),
    heartTip: hexToLinearRGB("#f7a6dc"),
    midBase: hexToLinearRGB("#eb88ca"),
    midTip: hexToLinearRGB("#fccce9"),
    outerBase: hexToLinearRGB("#f5b3de"),
    outerTip: hexToLinearRGB("#ffeff9"),
    rimTint: null,
  },
];

const DELPHINIUM_SPIRE_COLORS = [
  // 0. Cornflower Pastel Blue
  { base: hexToLinearRGB("#3e7ae0"), tip: hexToLinearRGB("#b3d6ff") },
  // 1. Soft Lavender Lilac
  { base: hexToLinearRGB("#8e69d4"), tip: hexToLinearRGB("#e2d4ff") },
  // 2. Romantic Blush Pink
  { base: hexToLinearRGB("#df7ea8"), tip: hexToLinearRGB("#ffe0ee") },
  // 3. Bridal Snow-Ivory White
  { base: hexToLinearRGB("#d2dceb"), tip: hexToLinearRGB("#ffffff") },
];

/**
 * Sculpts a graceful arching Delphinium / Stock pastel floral spire rising organically
 * out of a wedding arrangement (slender curved stem studded with 3D 4-petal florets
 * tapering softly to pastel buds at the apex).
 */
function appendSculptedDelphiniumSpire(
  stemPart,
  petalPart,
  basePos,
  growDir,
  length,
  archDrop,
  floretCount,
  colorSpec,
  rand,
) {
  const dir = growDir.clone().normalize();
  let right = new THREE.Vector3().crossVectors(_upY, dir);
  if (right.lengthSq() < 1e-5) right.crossVectors(_upZ, dir);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();

  const stemBase = hexToLinearRGB("#3e6b44");
  const stemTip = hexToLinearRGB("#669262");

  const spinePts = [];
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const pt = basePos
      .clone()
      .addScaledVector(dir, length * t)
      .addScaledVector(up, -archDrop * t * t)
      .addScaledVector(right, Math.sin(t * Math.PI) * 0.03 * (rand() < 0.5 ? 1 : -1));
    spinePts.push(pt);
  }
  const curve = new THREE.CatmullRomCurve3(spinePts);
  appendTaperedLimb(stemPart, spinePts, 0.0065, 0.0022, 4, 4, 1, 1, stemBase, stemTip, false);

  const fPt = new THREE.Vector3();
  const fTang = new THREE.Vector3();
  const fRight = new THREE.Vector3();
  const fUp = new THREE.Vector3();
  const outDir = new THREE.Vector3();
  const uAx = new THREE.Vector3();
  const vAx = new THREE.Vector3();

  for (let k = 0; k < floretCount; k++) {
    const f = k / Math.max(1, floretCount - 1);
    const t = 0.24 + f * 0.75;
    curve.getPointAt(t, fPt);
    curve.getTangentAt(t, fTang).normalize();

    fRight.crossVectors(_upY, fTang);
    if (fRight.lengthSq() < 1e-5) fRight.copy(right);
    fRight.normalize();
    fUp.crossVectors(fTang, fRight).normalize();

    const az = k * 2.39996 + rand() * 0.45;
    const radialOff = (1 - f * 0.62) * (0.032 + rand() * 0.014);
    outDir
      .set(0, 0, 0)
      .addScaledVector(fRight, Math.cos(az))
      .addScaledVector(fUp, Math.sin(az))
      .addScaledVector(fTang, 0.32)
      .normalize();

    const center = fPt.clone().addScaledVector(outDir, radialOff);
    const petalLen = THREE.MathUtils.lerp(0.056, 0.024, Math.pow(f, 0.9)) * (0.9 + rand() * 0.2);
    const petalWid = petalLen * 0.72;
    const cupLift = petalLen * 0.28;

    uAx.crossVectors(_upY, outDir);
    if (uAx.lengthSq() < 1e-5) uAx.copy(fRight);
    uAx.normalize();
    vAx.crossVectors(outDir, uAx).normalize();

    const colInner = lerpRGB(colorSpec.base, colorSpec.tip, 0.18 + f * 0.22);
    const colOuter = lerpRGB(colorSpec.base, colorSpec.tip, 0.68 + f * 0.28);
    const spin = rand() * Math.PI * 2;

    // 4 softly cupped rounded petals radiating around each spire floret
    for (let p = 0; p < 4; p++) {
      const a = spin + (p * Math.PI) / 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const bIdx = petalPart.positions.length / 3;

      const radX = uAx.x * ca + vAx.x * sa;
      const radY = uAx.y * ca + vAx.y * sa;
      const radZ = uAx.z * ca + vAx.z * sa;
      const tanX = -uAx.x * sa + vAx.x * ca;
      const tanY = -uAx.y * sa + vAx.y * ca;
      const tanZ = -uAx.z * sa + vAx.z * ca;

      const pushV = (rOff, tOff, lift, rgb) => {
        petalPart.positions.push(
          center.x + radX * rOff + tanX * tOff + outDir.x * lift,
          center.y + radY * rOff + tanY * tOff + outDir.y * lift,
          center.z + radZ * rOff + tanZ * tOff + outDir.z * lift,
        );
        petalPart.normals.push(outDir.x, outDir.y, outDir.z);
        petalPart.uvs.push(0.5, 0.78);
        petalPart.colors.push(rgb[0], rgb[1], rgb[2]);
      };

      pushV(0, 0, 0, colInner);
      pushV(petalLen * 0.56, -petalWid * 0.52, cupLift * 0.55, colOuter);
      pushV(petalLen, 0, cupLift, colOuter);
      pushV(petalLen * 0.56, petalWid * 0.52, cupLift * 0.55, colOuter);

      petalPart.indices.push(bIdx, bIdx + 1, bIdx + 2, bIdx, bIdx + 2, bIdx + 3);
    }
  }
}

/**
 * Builds the Ultra-Plump, Full-Shouldered 44-Bloom Wedding Rose / Peony / Dahlia Sculpture
 * (`floral-stair-cascade.glb`, v4 — 0% Hydrangeas):
 *  - 44 densely overlapping 3D Ruffled Peonies, Garden Roses & Pompon Dahlias (`diam = 0.32–0.40m`)
 *    packed shoulder-to-shoulder from base (`y = 0.14m`) through lush full mid-upper shoulders (`r = 0.40m`)
 *    to a pillowy billowing crown (`y = 1.28m`) — ZERO skinny cone or sparse gaps!
 *  - Rich color pockets matching the reference photo: cornflower blue & lavender base,
 *    sky blue / lilac / blush pink / peach-blush mid body, creamy ivory & snow white upper billows
 *  - Tight, refined upper spray-rose & delphinium accents peeking organically (+14–28cm) out of the bloom mass
 */
function buildStairCascadeFloralClump(seed) {
  const rand = mulberry32(seed);
  const stems = createPart();
  const roses = createPart();
  const leaves = createPart();

  const stemBaseRGB = hexToLinearRGB("#5a9c24");
  const stemTipRGB = hexToLinearRGB("#a4e842");

  // 0. Full-shouldered fresh spring-lime interior cushion (eliminates any see-through holes between blooms)
  {
    const coreSegLon = 10;
    const coreSegLat = 6;
    const coreBaseIdx = leaves.positions.length / 3;
    const coreDark = hexToLinearRGB("#427a1c");
    const coreMid = hexToLinearRGB("#76bd2e");
    for (let iy = 0; iy <= coreSegLat; iy++) {
      const ty = iy / coreSegLat; // 0 = rounded crown, 1 = wide base
      const py = THREE.MathUtils.lerp(1.06, 0.04, ty);
      const rad = THREE.MathUtils.lerp(0.14, 0.45, Math.pow(ty, 0.62));
      const c = lerpRGB(coreMid, coreDark, ty);
      for (let ix = 0; ix <= coreSegLon; ix++) {
        const phi = (ix / coreSegLon) * Math.PI * 2;
        const px = Math.cos(phi) * rad;
        const pz = Math.sin(phi) * rad;
        leaves.positions.push(px, py, pz);
        leaves.normals.push(Math.cos(phi) * 0.9, 0.44, Math.sin(phi) * 0.9);
        leaves.uvs.push(0.5, 0.5);
        leaves.colors.push(c[0], c[1], c[2]);
      }
    }
    const stride = coreSegLon + 1;
    for (let iy = 0; iy < coreSegLat; iy++) {
      for (let ix = 0; ix < coreSegLon; ix++) {
        const a = coreBaseIdx + iy * stride + ix;
        const b = coreBaseIdx + (iy + 1) * stride + ix;
        const c = coreBaseIdx + (iy + 1) * stride + (ix + 1);
        const d = coreBaseIdx + iy * stride + (ix + 1);
        leaves.indices.push(a, d, c, a, c, b);
      }
    }
  }

  // 1. 44 Densely Overlapping Multi-Ring Peonies, Garden Roses & Pompon Dahlias (Full-Shouldered Billowing Mass!)
  //    Palette: 0=White, 1=CreamIvory, 2=BlushPink, 3=PeachBlush, 4=Lavender, 5=CornflowerBlue, 6=SkyBlue, 7=MauveRose
  const cascadeBlooms = [
    // TIER 1 — WIDE LUSH BASE SKIRT (12 blooms, y = 0.14..0.28, r = 0.52..0.58): Rich Cornflower Blue & Lavender!
    { r: 0.56, y: 0.16, ang: 0.05, diam: 0.36, tilt: 0.94, pal: 5, kind: "peony" }, // Rich Cornflower Blue
    { r: 0.55, y: 0.2, ang: 0.57, diam: 0.34, tilt: 0.9, pal: 6, kind: "rosette" }, // Powder Sky Blue
    { r: 0.57, y: 0.15, ang: 1.1, diam: 0.36, tilt: 0.95, pal: 5, kind: "peony" }, // Rich Cornflower Blue
    { r: 0.55, y: 0.21, ang: 1.62, diam: 0.34, tilt: 0.88, pal: 4, kind: "rosette" }, // Lavender Lilac
    { r: 0.56, y: 0.16, ang: 2.14, diam: 0.35, tilt: 0.92, pal: 5, kind: "rosette" }, // Cornflower Blue
    { r: 0.55, y: 0.2, ang: 2.67, diam: 0.34, tilt: 0.88, pal: 0, kind: "rosette" }, // Snow White Accent
    { r: 0.57, y: 0.15, ang: 3.19, diam: 0.36, tilt: 0.94, pal: 5, kind: "peony" }, // Rich Cornflower Blue
    { r: 0.55, y: 0.2, ang: 3.72, diam: 0.34, tilt: 0.9, pal: 4, kind: "rosette" }, // Lavender Lilac
    { r: 0.56, y: 0.16, ang: 4.24, diam: 0.35, tilt: 0.92, pal: 6, kind: "peony" }, // Powder Sky Blue
    { r: 0.55, y: 0.21, ang: 4.76, diam: 0.34, tilt: 0.88, pal: 7, kind: "rosette" }, // Dusty Mauve-Rose
    { r: 0.57, y: 0.15, ang: 5.29, diam: 0.35, tilt: 0.94, pal: 5, kind: "rosette" }, // Cornflower Blue
    { r: 0.55, y: 0.2, ang: 5.81, diam: 0.34, tilt: 0.9, pal: 1, kind: "rosette" }, // Creamy Ivory Accent

    // TIER 2 — LOWER-MID FULL BODY (12 blooms, y = 0.42..0.58, r = 0.44..0.50): Sky Blue, Lavender, Blush & Ivory!
    { r: 0.48, y: 0.46, ang: 0.31, diam: 0.36, tilt: 0.76, pal: 6, kind: "peony" }, // Powder Sky Blue
    { r: 0.46, y: 0.52, ang: 0.83, diam: 0.34, tilt: 0.72, pal: 4, kind: "rosette" }, // Lavender Lilac
    { r: 0.48, y: 0.45, ang: 1.36, diam: 0.36, tilt: 0.76, pal: 2, kind: "peony" }, // Blush Pink
    { r: 0.46, y: 0.53, ang: 1.88, diam: 0.34, tilt: 0.7, pal: 1, kind: "rosette" }, // Creamy Ivory
    { r: 0.48, y: 0.46, ang: 2.4, diam: 0.36, tilt: 0.74, pal: 6, kind: "peony" }, // Powder Sky Blue
    { r: 0.46, y: 0.52, ang: 2.93, diam: 0.34, tilt: 0.72, pal: 7, kind: "rosette" }, // Dusty Mauve-Rose
    { r: 0.48, y: 0.46, ang: 3.45, diam: 0.36, tilt: 0.76, pal: 4, kind: "peony" }, // Lavender Lilac
    { r: 0.46, y: 0.53, ang: 3.98, diam: 0.34, tilt: 0.7, pal: 0, kind: "rosette" }, // Snow White
    { r: 0.48, y: 0.46, ang: 4.5, diam: 0.35, tilt: 0.74, pal: 3, kind: "peony" }, // Soft Peach-Blush
    { r: 0.46, y: 0.52, ang: 5.02, diam: 0.34, tilt: 0.72, pal: 5, kind: "rosette" }, // Cornflower Blue
    { r: 0.48, y: 0.47, ang: 5.55, diam: 0.35, tilt: 0.74, pal: 2, kind: "rosette" }, // Blush Pink
    { r: 0.46, y: 0.52, ang: 6.07, diam: 0.34, tilt: 0.72, pal: 6, kind: "rosette" }, // Powder Sky Blue

    // TIER 3 — PLUMP FULL UPPER SHOULDERS (11 blooms, y = 0.72..0.94, r = 0.34..0.41): Thick Billowing Florist Column!
    { r: 0.39, y: 0.76, ang: 0.12, diam: 0.36, tilt: 0.58, pal: 2, kind: "peony" }, // Blush Pink
    { r: 0.36, y: 0.84, ang: 0.69, diam: 0.34, tilt: 0.52, pal: 0, kind: "rosette" }, // Snow White
    { r: 0.39, y: 0.76, ang: 1.26, diam: 0.36, tilt: 0.58, pal: 3, kind: "peony" }, // Peach-Blush
    { r: 0.36, y: 0.85, ang: 1.83, diam: 0.34, tilt: 0.52, pal: 4, kind: "rosette" }, // Lavender Lilac
    { r: 0.39, y: 0.77, ang: 2.4, diam: 0.36, tilt: 0.58, pal: 1, kind: "peony" }, // Creamy Ivory
    { r: 0.36, y: 0.84, ang: 2.97, diam: 0.34, tilt: 0.52, pal: 6, kind: "rosette" }, // Powder Sky Blue
    { r: 0.39, y: 0.76, ang: 3.55, diam: 0.36, tilt: 0.58, pal: 2, kind: "peony" }, // Blush Pink
    { r: 0.36, y: 0.85, ang: 4.12, diam: 0.34, tilt: 0.52, pal: 7, kind: "rosette" }, // Dusty Mauve-Rose
    { r: 0.39, y: 0.77, ang: 4.69, diam: 0.35, tilt: 0.58, pal: 0, kind: "peony" }, // Snow White
    { r: 0.36, y: 0.84, ang: 5.26, diam: 0.34, tilt: 0.52, pal: 6, kind: "rosette" }, // Powder Sky Blue
    { r: 0.39, y: 0.78, ang: 5.83, diam: 0.35, tilt: 0.56, pal: 4, kind: "rosette" }, // Lavender Lilac

    // TIER 4 — PILLOWY BILLOWING CROWN (9 blooms, y = 1.00..1.28, r = 0.04..0.26): Snow White, Ivory, Blush & Soft Lilac!
    { r: 0.25, y: 1.03, ang: 0.42, diam: 0.35, tilt: 0.36, pal: 1, kind: "peony" }, // Creamy Ivory
    { r: 0.24, y: 1.07, ang: 1.32, diam: 0.34, tilt: 0.34, pal: 2, kind: "peony" }, // Romantic Blush Pink
    { r: 0.25, y: 1.04, ang: 2.22, diam: 0.35, tilt: 0.36, pal: 0, kind: "peony" }, // Snow White
    { r: 0.24, y: 1.08, ang: 3.12, diam: 0.34, tilt: 0.34, pal: 4, kind: "rosette" }, // Whisper Lavender
    { r: 0.25, y: 1.05, ang: 4.02, diam: 0.34, tilt: 0.36, pal: 3, kind: "peony" }, // Soft Peach-Blush
    { r: 0.24, y: 1.08, ang: 4.92, diam: 0.34, tilt: 0.34, pal: 6, kind: "rosette" }, // Powder Sky Blue
    { r: 0.25, y: 1.04, ang: 5.82, diam: 0.35, tilt: 0.36, pal: 0, kind: "peony" }, // Snow White
    { r: 0.11, y: 1.24, ang: 0.85, diam: 0.36, tilt: 0.16, pal: 0, kind: "peony" }, // Snow White Crown Hero
    { r: 0.11, y: 1.22, ang: 3.95, diam: 0.35, tilt: 0.18, pal: 2, kind: "peony" }, // Blush Pink Crown Hero
  ];

  cascadeBlooms.forEach((bl) => {
    const ang = bl.ang + (rand() - 0.5) * 0.12;
    const rad = bl.r * (0.95 + rand() * 0.08);
    const yTip = bl.y + (rand() - 0.5) * 0.03;
    const tip = new THREE.Vector3(Math.cos(ang) * rad, yTip, Math.sin(ang) * rad);
    const root = new THREE.Vector3(Math.cos(ang) * 0.05, Math.max(-0.02, yTip - 0.42), Math.sin(ang) * 0.05);
    appendTaperedLimb(stems, [root, tip], 0.0085, 0.0048, 2, 4, 1, 1, stemBaseRGB, stemTipRGB, false);

    const aim = new THREE.Vector3(
      Math.cos(ang) * Math.sin(bl.tilt),
      Math.cos(bl.tilt),
      Math.sin(ang) * Math.sin(bl.tilt),
    ).normalize();

    appendSculpted3DRose(
      roses,
      leaves,
      tip,
      aim,
      bl.diam * (0.94 + rand() * 0.12),
      bl.kind,
      rand,
      STAIR_CASCADE_ROSE_PALETTE[bl.pal],
    );
  });

  // 2. 8 Tight, Natural Spray-Rose & Rosebud Accents peeking softly (+14–26cm) above the billowing rose crown
  const sprayStems = [
    { r: 0.16, y: 1.44, ang: 0.65, diam: 0.2, tilt: 0.18, pal: 0, isBud: false }, // White Spray Rose
    { r: 0.24, y: 1.4, ang: 2.25, diam: 0.19, tilt: 0.26, pal: 2, isBud: false }, // Blush Spray Rose
    { r: 0.22, y: 1.42, ang: 3.95, diam: 0.19, tilt: 0.24, pal: 4, isBud: false }, // Lavender Spray Rose
    { r: 0.26, y: 1.36, ang: 5.38, diam: 0.18, tilt: 0.28, pal: 1, isBud: false }, // Ivory Spray Rose
    { r: 0.38, y: 1.14, ang: 1.42, diam: 0.18, tilt: 0.44, pal: 3, isBud: false }, // Side Peach-Blush Rose
    { r: 0.14, y: 1.48, ang: 3.05, diam: 0.135, tilt: 0.16, pal: 2, isBud: true }, // Blush Rosebud
    { r: 0.28, y: 1.38, ang: 0.08, diam: 0.13, tilt: 0.28, pal: 0, isBud: true }, // White Rosebud
    { r: 0.42, y: 1.06, ang: 4.72, diam: 0.13, tilt: 0.46, pal: 6, isBud: true }, // Side Sky-Blue Rosebud
  ];

  sprayStems.forEach((sp) => {
    const ang = sp.ang + (rand() - 0.5) * 0.16;
    const cx = Math.cos(ang) * sp.r;
    const cz = Math.sin(ang) * sp.r;
    const root = new THREE.Vector3(cx * 0.35, Math.max(0.45, sp.y - 0.45), cz * 0.35);
    const tip = new THREE.Vector3(cx, sp.y + (rand() - 0.5) * 0.04, cz);
    const mid = root.clone().lerp(tip, 0.52);
    mid.x += (rand() - 0.5) * 0.04;
    mid.z += (rand() - 0.5) * 0.04;

    appendTaperedLimb(stems, [root, mid, tip], 0.0065, 0.0036, 3, 4, 1, 1, stemBaseRGB, stemTipRGB, false);

    const aim = new THREE.Vector3(
      Math.cos(ang) * Math.sin(sp.tilt),
      Math.cos(sp.tilt),
      Math.sin(ang) * Math.sin(sp.tilt),
    ).normalize();

    if (sp.isBud) {
      appendSculpted3DRoseBud(roses, leaves, tip, aim, sp.diam, rand, STAIR_CASCADE_ROSE_PALETTE[sp.pal]);
    } else {
      appendSculpted3DRose(roses, leaves, tip, aim, sp.diam, "half", rand, STAIR_CASCADE_ROSE_PALETTE[sp.pal]);
    }
  });

  // 3. 6 Compact Pastel Delphinium Tips emerging organically from the dense rose mass (refined height, zero spindliness!)
  const spireSpecs = [
    { r: 0.14, y: 1.12, ang: 0.48, tilt: 0.2, len: 0.36, drop: 0.06, col: 3 }, // White Crown Tip
    { r: 0.18, y: 1.1, ang: 2.52, tilt: 0.24, len: 0.35, drop: 0.06, col: 2 }, // Blush Crown Tip
    { r: 0.18, y: 1.1, ang: 4.62, tilt: 0.24, len: 0.35, drop: 0.06, col: 1 }, // Lavender Crown Tip
    { r: 0.38, y: 0.62, ang: 1.18, tilt: 0.42, len: 0.38, drop: 0.07, col: 0 }, // Cornflower Blue Side Spike
    { r: 0.4, y: 0.58, ang: 3.35, tilt: 0.44, len: 0.36, drop: 0.07, col: 0 }, // Cornflower Blue Side Spike
    { r: 0.38, y: 0.6, ang: 5.42, tilt: 0.42, len: 0.36, drop: 0.07, col: 1 }, // Lavender Side Spike
  ];

  spireSpecs.forEach((sp) => {
    const ang = sp.ang + (rand() - 0.5) * 0.18;
    const basePt = new THREE.Vector3(Math.cos(ang) * sp.r, sp.y, Math.sin(ang) * sp.r);
    const growDir = new THREE.Vector3(
      Math.cos(ang) * Math.sin(sp.tilt),
      Math.cos(sp.tilt),
      Math.sin(ang) * Math.sin(sp.tilt),
    ).normalize();
    appendSculptedDelphiniumSpire(
      stems,
      roses,
      basePt,
      growDir,
      sp.len * (0.92 + rand() * 0.14),
      sp.drop,
      9,
      DELPHINIUM_SPIRE_COLORS[sp.col],
      rand,
    );
  });

  // 4. 14 Deep Dark Eucalyptus / Garden Rose Leaf Sprigs tucked into the edges & crevices for realistic depth
  for (let f = 0; f < 14; f++) {
    const fa = (f * Math.PI * 2) / 14 + 0.16 + (rand() - 0.5) * 0.14;
    const tier = f % 3;
    const rad = tier === 0 ? 0.56 : tier === 1 ? 0.46 : 0.34;
    const yPos = tier === 0 ? 0.14 : tier === 1 ? 0.52 : 0.88;
    const anchor = new THREE.Vector3(Math.cos(fa) * rad, yPos, Math.sin(fa) * rad);
    const outDir = new THREE.Vector3(
      Math.cos(fa) * (tier === 2 ? 0.82 : 0.94),
      tier === 2 ? 0.48 : tier === 1 ? 0.28 : 0.1,
      Math.sin(fa) * (tier === 2 ? 0.82 : 0.94),
    ).normalize();
    appendFrenchRoseLeafSprig(
      stems,
      leaves,
      anchor,
      outDir,
      (tier === 2 ? 0.88 : 1.06) + rand() * 0.14,
      true,
      rand,
    );
  }

  // Fresh vibrant young banana-leaf green ("xanh nõn chuối") tint with crisp sunlit chartreuse highlights
  for (let i = 0; i < leaves.colors.length; i += 3) {
    leaves.colors[i] = Math.min(1.0, leaves.colors[i] * 2.2 + 0.45);
    leaves.colors[i + 1] = Math.min(1.0, leaves.colors[i + 1] * 2.2 + 0.62);
    leaves.colors[i + 2] = Math.min(1.0, leaves.colors[i + 2] * 0.32);
  }

  return {
    images: [
      { name: "rose-petal-color", path: path.join(PROCESSED_DIR, "rose-petal-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-petal-normal", path: path.join(PROCESSED_DIR, "rose-petal-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-petal-mr", path: path.join(PROCESSED_DIR, "rose-petal-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-color", path: path.join(PROCESSED_DIR, "rose-leaf-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-normal", path: path.join(PROCESSED_DIR, "rose-leaf-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-mr", path: path.join(PROCESSED_DIR, "rose-leaf-mr.jpg"), mimeType: "image/jpeg", repeat: false },
    ],
    meshes: [
      {
        name: "Stems",
        part: stems,
        material: {
          name: "StairCascadeStemPBR",
          doubleSided: false,
          roughnessFactor: 0.66,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Roses",
        part: roses,
        material: {
          name: "StairCascadePetalPBR",
          doubleSided: true,
          baseColorTex: 0,
          normalTex: 1,
          normalScale: 0.52,
          mrTex: 2,
          aoStrength: 0.34,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Leaves",
        part: leaves,
        material: {
          name: "StairCascadeLeafPBR",
          doubleSided: true,
          baseColorTex: 3,
          normalTex: 4,
          normalScale: 0.64,
          mrTex: 5,
          aoStrength: 0.34,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
    ],
  };
}

// ============================================================================
// 3. SCULPTED 3D SUSPENDED BVLGARI PINK ROSE CEILING CLOUD (.glb)
// ============================================================================

function buildPhotorealistic3DCeilingCloud(seed) {
  const rand = mulberry32(seed);
  const roses = createPart();
  const leaves = createPart();
  const garlands = createPart();

  const pureWhiteRGB = hexToLinearRGB("#ffffff");
  const cloudCenter = new THREE.Vector3(0, 0.05, 0);

  // 1. Billowing Overhead Cloud of 16 Sculpted 3D Pastel-Pink Roses + 6 Rosebuds (like top-left BVLGARI canopy!)
  const cloudNodes = [
    { x: 0.0, y: -0.14, z: 0.0, dx: 0.0, dy: -1.0, dz: 0.05, d: 0.38, kind: "full" },
    { x: -0.42, y: -0.08, z: 0.22, dx: -0.4, dy: -0.85, dz: 0.34, d: 0.35, kind: "full" },
    { x: 0.44, y: -0.08, z: -0.2, dx: 0.4, dy: -0.85, dz: -0.34, d: 0.35, kind: "full" },
    { x: 0.36, y: -0.1, z: 0.34, dx: 0.4, dy: -0.78, dz: 0.46, d: 0.32, kind: "half" },
    { x: -0.36, y: -0.1, z: -0.34, dx: -0.4, dy: -0.78, dz: -0.46, d: 0.32, kind: "half" },
    { x: -0.82, y: 0.02, z: -0.06, dx: -0.82, dy: -0.54, dz: -0.1, d: 0.33, kind: "full" },
    { x: 0.82, y: 0.02, z: 0.06, dx: 0.82, dy: -0.54, dz: 0.1, d: 0.33, kind: "full" },
    { x: -0.68, y: 0.06, z: 0.34, dx: -0.72, dy: -0.46, dz: 0.48, d: 0.3, kind: "half" },
    { x: 0.68, y: 0.06, z: -0.34, dx: 0.72, dy: -0.46, dz: -0.48, d: 0.3, kind: "half" },
    { x: 0.06, y: 0.02, z: 0.56, dx: 0.1, dy: -0.6, dz: 0.78, d: 0.34, kind: "full" },
    { x: -0.06, y: 0.02, z: -0.56, dx: -0.1, dy: -0.6, dz: -0.78, d: 0.34, kind: "full" },
    { x: -1.06, y: 0.08, z: 0.08, dx: -0.92, dy: -0.34, dz: 0.16, d: 0.28, kind: "half" },
    { x: 1.06, y: 0.08, z: -0.08, dx: 0.92, dy: -0.34, dz: -0.16, d: 0.28, kind: "half" },
    { x: -0.28, y: 0.16, z: 0.18, dx: -0.35, dy: 0.85, dz: 0.35, d: 0.31, kind: "full" },
    { x: 0.28, y: 0.16, z: -0.18, dx: 0.35, dy: 0.85, dz: -0.35, d: 0.31, kind: "full" },
    { x: -0.62, y: 0.12, z: -0.24, dx: -0.68, dy: 0.65, dz: -0.32, d: 0.29, kind: "half" },
    // Hanging buds peeking out along the lower fringe
    { x: -0.54, y: -0.16, z: 0.05, dx: -0.5, dy: -0.84, dz: 0.18, d: 0.15, kind: "bud" },
    { x: 0.54, y: -0.16, z: -0.05, dx: 0.5, dy: -0.84, dz: -0.18, d: 0.15, kind: "bud" },
    { x: 0.14, y: -0.18, z: -0.36, dx: 0.2, dy: -0.86, dz: -0.45, d: 0.15, kind: "bud" },
    { x: -0.14, y: -0.18, z: 0.36, dx: -0.2, dy: -0.86, dz: 0.45, d: 0.15, kind: "bud" },
  ];

  const cloudShadeOrder = [4, 5, 1, 7, 2, 4, 0, 6, 5, 3, 4, 1, 7, 2, 5, 6, 4, 0, 5, 1];
  cloudNodes.forEach((cn, idx) => {
    const pos = new THREE.Vector3(cn.x, cn.y, cn.z);
    const dir = new THREE.Vector3(cn.dx, cn.dy, cn.dz).normalize();
    const paletteSpec = BRIDAL_ROSE_PALETTE[cloudShadeOrder[idx % cloudShadeOrder.length]];
    if (cn.kind === "bud") {
      appendSculpted3DRoseBud(roses, leaves, pos, dir, cn.d, rand, paletteSpec);
    } else {
      appendSculpted3DRose(roses, leaves, pos, dir, cn.d, cn.kind, rand, paletteSpec);
    }
  });

  // 2. Fresh Emerald 3D Rose Leaflets framing the overhead canopy cloud
  const cloudLeafRGB = hexToLinearRGB("#f2fce8");
  for (let s = 0; s < 24; s++) {
    const sa = (s * Math.PI * 2) / 24 + 0.15;
    const rad = 0.55 + (s % 3) * 0.22;
    const origin = new THREE.Vector3(Math.cos(sa) * rad, -0.02 + (s % 2) * 0.1, Math.sin(sa) * rad * 0.65);
    const dir = new THREE.Vector3(Math.cos(sa) * 0.88, -0.32 + (s % 3) * 0.24, Math.sin(sa) * 0.88).normalize();
    appendSculpted3DRoseLeaflet(leaves, origin, dir, 0.2 + rand() * 0.06, 0.13, 0.045, 0.024, (rand() - 0.5) * 0.5, cloudLeafRGB);
  }

  // 3. 7 Graceful Pastel-Pink Draping Blossom Garlands hanging gently beneath the cloud
  const racemeAnchors = [
    [-0.72, -0.06, 0.14, 0.86],
    [-0.28, -0.12, -0.26, 0.98],
    [0.04, -0.14, 0.24, 1.06],
    [0.36, -0.1, -0.18, 0.94],
    [0.74, -0.06, -0.12, 0.82],
    [-0.52, -0.08, -0.34, 0.78],
    [0.52, -0.08, 0.34, 0.8],
  ];

  racemeAnchors.forEach(([rx, ry, rz, len], rIdx) => {
    appendWeeping3DRaceme(
      garlands,
      new THREE.Vector3(rx, ry, rz),
      0.34,
      len,
      rIdx * 1.27,
      pureWhiteRGB,
      cloudCenter,
      SAKURA_CLOUD_UV.DRAPING_SPRAY,
    );
  });

  return {
    images: [
      { name: "rose-petal-color", path: path.join(PROCESSED_DIR, "rose-petal-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-petal-normal", path: path.join(PROCESSED_DIR, "rose-petal-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-petal-mr", path: path.join(PROCESSED_DIR, "rose-petal-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-color", path: path.join(PROCESSED_DIR, "rose-leaf-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-normal", path: path.join(PROCESSED_DIR, "rose-leaf-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "rose-leaf-mr", path: path.join(PROCESSED_DIR, "rose-leaf-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "sakura-cloud-atlas-color", path: path.join(PROCESSED_DIR, "sakura-cloud-atlas-color.png"), mimeType: "image/png", repeat: false },
      { name: "sakura-cloud-atlas-normal", path: path.join(PROCESSED_DIR, "sakura-cloud-atlas-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "sakura-cloud-atlas-mr", path: path.join(PROCESSED_DIR, "sakura-cloud-atlas-mr.jpg"), mimeType: "image/jpeg", repeat: false },
    ],
    meshes: [
      {
        name: "CloudRoses",
        part: roses,
        material: {
          name: "CloudBvlgariRosePBR",
          doubleSided: true,
          baseColorTex: 0,
          normalTex: 1,
          normalScale: 0.48,
          mrTex: 2,
          aoStrength: 0.34,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
      {
        name: "CloudLeaves",
        part: leaves,
        material: {
          name: "CloudRoseLeafPBR",
          doubleSided: true,
          baseColorTex: 3,
          normalTex: 4,
          normalScale: 0.68,
          mrTex: 5,
          aoStrength: 0.32,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
      {
        name: "CloudGarlands",
        part: garlands,
        material: {
          name: "CloudGarlandAtlasPBR",
          doubleSided: true,
          alphaMode: "MASK",
          alphaCutoff: 0.44,
          baseColorTex: 6,
          normalTex: 7,
          normalScale: 0.45,
          mrTex: 8,
          aoStrength: 0.28,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
    ],
  };
}

// ============================================================================
// 4. SPEC-COMPLIANT KHRONOS glTF 2.0 BINARY (.glb) WRITER WITH EMBEDDED IMAGES
// ============================================================================

function padBuffer4(buf, padByte) {
  const rem = buf.length % 4;
  if (rem === 0) return buf;
  return Buffer.concat([buf, Buffer.alloc(4 - rem, padByte)]);
}

function writeEmbeddedPBRGLB(filePath, assetSpec) {
  const { images: imageSpecs, meshes: meshSpecs } = assetSpec;

  const binChunks = [];
  const bufferViews = [];
  const accessors = [];
  const samplers = [
    // Sampler 0: RepeatWrapping (seamless bark)
    { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 },
    // Sampler 1: ClampToEdgeWrapping (2x2 botanical specimen atlases)
    { magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 },
  ];
  const images = [];
  const textures = [];
  const materials = [];
  const meshes = [];
  const nodes = [];

  let byteOffset = 0;

  const pushRawBytesView = (rawBuf, target) => {
    const padded = padBuffer4(rawBuf, 0x00);
    const viewIdx = bufferViews.length;
    const viewDef = {
      buffer: 0,
      byteOffset,
      byteLength: rawBuf.length,
    };
    if (target !== undefined) {
      viewDef.target = target;
    }
    bufferViews.push(viewDef);
    binChunks.push(padded);
    byteOffset += padded.length;
    return viewIdx;
  };

  const pushTypedArrayView = (typedArr, target) => {
    const rawBuf = Buffer.from(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength);
    return pushRawBytesView(rawBuf, target);
  };

  // 1. Embed PBR image buffers directly into the GLB BIN chunk
  imageSpecs.forEach((imgSpec) => {
    const fileBytes = fs.readFileSync(imgSpec.path);
    const viewIdx = pushRawBytesView(fileBytes, undefined);
    const imgIdx = images.length;
    images.push({
      name: imgSpec.name,
      bufferView: viewIdx,
      mimeType: imgSpec.mimeType,
    });
    textures.push({
      sampler: imgSpec.repeat ? 0 : 1,
      source: imgIdx,
    });
  });

  // 2. Write geometry attributes, indices & PBR material references
  meshSpecs.forEach((spec) => {
    const { name, part, material } = spec;
    const vertexCount = part.positions.length / 3;
    const indexCount = part.indices.length;

    const posArr = new Float32Array(part.positions);
    const normArr = new Float32Array(part.normals);
    const uvArr = new Float32Array(part.uvs);
    // Pack vertex colors as normalized UNSIGNED_BYTE (saves 75% of vertex color bytes in GLB with identical visual precision!)
    const colArr = new Uint8Array(part.colors.length);
    for (let ci = 0; ci < part.colors.length; ci++) {
      colArr[ci] = Math.min(255, Math.max(0, Math.round(part.colors[ci] * 255)));
    }

    const minPos = [Infinity, Infinity, Infinity];
    const maxPos = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < posArr.length; i += 3) {
      const x = posArr[i];
      const y = posArr[i + 1];
      const z = posArr[i + 2];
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
    accessors.push({
      bufferView: posView,
      componentType: 5126,
      count: vertexCount,
      type: "VEC3",
      min: minPos,
      max: maxPos,
    });

    const normAcc = accessors.length;
    accessors.push({
      bufferView: normView,
      componentType: 5126,
      count: vertexCount,
      type: "VEC3",
    });

    const uvAcc = accessors.length;
    accessors.push({
      bufferView: uvView,
      componentType: 5126,
      count: vertexCount,
      type: "VEC2",
    });

    const colAcc = accessors.length;
    accessors.push({
      bufferView: colView,
      componentType: 5121,
      normalized: true,
      count: vertexCount,
      type: "VEC3",
    });

    const idxAcc = accessors.length;
    accessors.push({
      bufferView: idxView,
      componentType: useUint32 ? 5125 : 5123,
      count: indexCount,
      type: "SCALAR",
    });

    const pbr = {
      baseColorFactor: [1, 1, 1, 1],
      metallicFactor: material.metallicFactor ?? 0.0,
      roughnessFactor: material.roughnessFactor ?? 1.0,
    };
    if (material.baseColorTex !== undefined) {
      pbr.baseColorTexture = { index: material.baseColorTex };
    }
    if (material.mrTex !== undefined) {
      pbr.metallicRoughnessTexture = { index: material.mrTex };
    }

    const matDef = {
      name: material.name,
      doubleSided: Boolean(material.doubleSided),
      pbrMetallicRoughness: pbr,
    };
    if (material.alphaMode) {
      matDef.alphaMode = material.alphaMode;
      if (material.alphaCutoff !== undefined) {
        matDef.alphaCutoff = material.alphaCutoff;
      }
    }
    if (material.normalTex !== undefined) {
      matDef.normalTexture = {
        index: material.normalTex,
        scale: material.normalScale ?? 1.0,
      };
    }
    if (material.mrTex !== undefined && material.aoStrength !== undefined) {
      matDef.occlusionTexture = {
        index: material.mrTex,
        strength: material.aoStrength,
      };
    }

    const matIdx = materials.length;
    materials.push(matDef);

    const meshIdx = meshes.length;
    meshes.push({
      name,
      primitives: [
        {
          attributes: {
            POSITION: posAcc,
            NORMAL: normAcc,
            TEXCOORD_0: uvAcc,
            COLOR_0: colAcc,
          },
          indices: idxAcc,
          material: matIdx,
          mode: 4,
        },
      ],
    });

    nodes.push({
      name,
      mesh: meshIdx,
    });
  });

  const binBuffer = padBuffer4(Buffer.concat(binChunks), 0x00);

  const gltfJson = {
    asset: {
      version: "2.0",
      generator: "Wedding3D-Photorealistic-EmbeddedPBR-GLB-v3",
    },
    scene: 0,
    scenes: [
      {
        name: "BotanicalScene",
        nodes: nodes.map((_, i) => i),
        ...(assetSpec.sceneExtras ? { extras: assetSpec.sceneExtras } : {}),
      },
    ],
    nodes,
    meshes,
    materials,
    textures,
    images,
    samplers,
    accessors,
    bufferViews,
    buffers: [
      {
        byteLength: binBuffer.length,
      },
    ],
  };

  const jsonBuffer = padBuffer4(Buffer.from(JSON.stringify(gltfJson), "utf8"), 0x20);
  const totalByteLength = 12 + 8 + jsonBuffer.length + 8 + binBuffer.length;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // "glTF"
  header.writeUInt32LE(2, 4); // version 2
  header.writeUInt32LE(totalByteLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuffer.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binBuffer.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

  const glb = Buffer.concat([header, jsonHeader, jsonBuffer, binHeader, binBuffer]);
  fs.writeFileSync(filePath, glb);

  const totalTris = meshSpecs.reduce((sum, m) => sum + m.part.indices.length / 3, 0);
  console.log(
    `[GLB v3] Wrote ${path.basename(filePath)} (${(glb.length / 1024).toFixed(1)} KB, ${totalTris.toLocaleString()} 3D tris, ${imageSpecs.length} embedded PBR textures)`,
  );
}

// ============================================================================
// 5. PHOTOREALISTIC STAGE CORNER WHITE CHERRY BLOSSOM TREES & WISHING TREE
//    Bleached/Whitewashed 1K Natural Wood Bark + Macro Botanical Atlas (Pure White
//    Cherry Blossoms & Lush Fresh Spring-Green Serrated Leaf Branchlets)
//    + Individual Sculpted 3D Pure White Blossoms & Vibrant 3D Spring Leaves
// ============================================================================

const _whiteStamenBaseRGB = hexToLinearRGB("#c9be7e");

/**
 * Builds the tall photorealistic Stage Corner Pure White Cherry Blossom & Lush Green Leaf Tree
 * (`stage-wisteria-tree.glb`):
 *  - Natural bleached/whitewashed 1K PBR bark with sinuous trunk, twisting companion stem,
 *    low-hugging roots gripping planter soil, and 100% connected 4-level branching
 *  - 100% pure snow-white & creamy ivory blossoms (zero blue strands/flowers) paired with
 *    ~30–35% lush vibrant spring-green serrated foliage (macro leaf branchlets + 3D veined leaves)
 */
function buildStageWisteriaTreeGLB(seed) {
  const rand = mulberry32(seed);
  const wood = createPart();
  const cloud = createPart();
  const canopy = createPart();
  const leaves = createPart();

  // Warm bleached natural wood bark vertex shading (preserves deep crevices from white-bark-color.jpg)
  const barkRootRGB = hexToLinearRGB("#ebe3d8");
  const barkTrunkRGB = hexToLinearRGB("#f5efe7");
  const barkBoughRGB = hexToLinearRGB("#eee7dd");
  const barkTwigRGB = hexToLinearRGB("#ddd4c8");

  // 100% Pure white & warm creamy-ivory blossom palette + vibrant fresh spring-green leaf tints
  const whiteCloudRGB = hexToLinearRGB("#ffffff");
  const softIvoryCloudRGB = hexToLinearRGB("#fffdf8");
  const warmCreamCloudRGB = hexToLinearRGB("#fdfaf3");
  const leafSprigBrightRGB = hexToLinearRGB("#eefce2");
  const leafSprigRichRGB = hexToLinearRGB("#dff6ca");

  const flowerPalette = [
    hexToLinearRGB("#ffffff"),
    hexToLinearRGB("#fffdf9"),
    hexToLinearRGB("#fcf9f1"),
    hexToLinearRGB("#fffcf4"),
    hexToLinearRGB("#faf6ee"),
  ];
  const budRGB = hexToLinearRGB("#faf4e6");
  const leafPalette = [
    hexToLinearRGB("#8fd168"),
    hexToLinearRGB("#76bd52"),
    hexToLinearRGB("#a6de7e"),
    hexToLinearRGB("#62ab44"),
  ];

  // 1A. Sinuous Mature Main Trunk (y = -0.06 .. 2.18m above planter soil)
  const trunkPts = [
    new THREE.Vector3(0, -0.06, 0),
    new THREE.Vector3(0.08, 0.56, -0.05),
    new THREE.Vector3(-0.06, 1.32, 0.06),
    new THREE.Vector3(0.09, 2.18, -0.02),
  ];
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  appendTaperedLimb(wood, trunkPts, 0.215, 0.125, 16, 14, 1.8, 2.6, barkRootRGB, barkTrunkRGB, true, 0.058, 1.4);

  // 1B. Sculptural Twisting Companion Stem splitting naturally from lower trunk (characteristic of mature wisteria!)
  const sisterBase = trunkCurve.getPointAt(0.24);
  const sisterPts = [
    sisterBase.clone().add(new THREE.Vector3(-0.02, -0.1, 0.02)),
    sisterBase.clone().add(new THREE.Vector3(0.22, 0.44, 0.16)),
    sisterBase.clone().add(new THREE.Vector3(0.38, 1.02, -0.04)),
    sisterBase.clone().add(new THREE.Vector3(0.56, 1.56, -0.14)),
  ];
  const sisterCurve = new THREE.CatmullRomCurve3(sisterPts);
  appendTaperedLimb(wood, sisterPts, 0.112, 0.062, 12, 10, 1.2, 2.1, barkRootRGB, barkTrunkRGB, false, 0.05, 2.9);

  // 1C. 7 Organic Low-Hugging Surface Roots gripping the soil mound smoothly inside the marble planter
  for (let r = 0; r < 7; r++) {
    const ra = (r * Math.PI * 2) / 7 + 0.22 + (rand() - 0.5) * 0.34;
    const reach = 0.42 + rand() * 0.14;
    const bend = (r % 2 === 0 ? 1 : -1) * (0.06 + rand() * 0.05);
    appendTaperedLimb(
      wood,
      [
        new THREE.Vector3(Math.cos(ra) * 0.1, 0.18 + rand() * 0.05, Math.sin(ra) * 0.1),
        new THREE.Vector3(
          Math.cos(ra) * reach * 0.56 - Math.sin(ra) * bend,
          0.045 + rand() * 0.025,
          Math.sin(ra) * reach * 0.56 + Math.cos(ra) * bend,
        ),
        new THREE.Vector3(Math.cos(ra) * reach, -0.05, Math.sin(ra) * reach),
      ],
      0.072,
      0.018,
      6,
      7,
      0.7,
      1.0,
      barkRootRGB,
      barkRootRGB,
      false,
      0.045,
      0,
    );
  }

  const crownCenter = new THREE.Vector3(0.24, 3.45, 0.02);
  const foliageNodes = [];

  // 2. 100% Connected 4-Level Arching Wisteria & Cherry Branch Hierarchy
  const spawnLimb = (originCurve, originT, baseAngle, cfg) => {
    const pAnchor = originCurve.getPointAt(originT);
    const pStart = pAnchor.clone().add(new THREE.Vector3(0, -0.07, 0));
    const cP = Math.cos(baseAngle);
    const sP = Math.sin(baseAngle);

    const pMid = pAnchor.clone().add(
      new THREE.Vector3(
        cP * cfg.reach * 0.52 - sP * cfg.curveSide,
        cfg.rise * 0.66,
        sP * cfg.reach * 0.52 + cP * cfg.curveSide,
      ),
    );
    const pEnd = pAnchor.clone().add(new THREE.Vector3(cP * cfg.reach, cfg.rise, sP * cfg.reach));
    const primCurve = new THREE.CatmullRomCurve3([pStart, pMid, pEnd]);
    appendTaperedLimb(
      wood,
      [pStart, pMid, pEnd],
      cfg.r0 * 1.08,
      cfg.r1,
      9,
      9,
      1.05,
      1.6,
      barkTrunkRGB,
      barkBoughRGB,
      false,
      0.045,
      1.7 + baseAngle,
    );

    const secForks = [
      { t: 0.5, dAng: -0.64, reach: 0.96, rise: 0.48, r0: cfg.r1 * 0.92 },
      { t: 0.9, dAng: -0.14, reach: 0.94, rise: 0.72, r0: cfg.r1 * 0.86 },
      { t: 0.97, dAng: 0.58, reach: 0.92, rise: 0.52, r0: cfg.r1 * 0.82 },
    ];

    secForks.forEach((sSpec, sIdx) => {
      const sOrigin = primCurve.getPointAt(sSpec.t);
      const sAng = baseAngle + sSpec.dAng + (rand() - 0.5) * 0.24;
      const cs = Math.cos(sAng);
      const ss = Math.sin(sAng);
      const kink = (sIdx % 2 === 0 ? 1 : -1) * (0.1 + rand() * 0.06);
      const sReach = sSpec.reach * (0.88 + rand() * 0.22);
      const sRise = sSpec.rise * (0.86 + rand() * 0.24);

      const sMid = sOrigin.clone().add(
        new THREE.Vector3(cs * sReach * 0.54 - ss * kink, sRise * 0.72, ss * sReach * 0.54 + cs * kink),
      );
      const sEnd = sOrigin.clone().add(new THREE.Vector3(cs * sReach, sRise, ss * sReach));
      const secCurve = new THREE.CatmullRomCurve3([sOrigin, sMid, sEnd]);
      appendTaperedLimb(wood, [sOrigin, sMid, sEnd], sSpec.r0, 0.02, 6, 7, 0.85, 1.2, barkBoughRGB, barkTwigRGB, false, 0.036, 0);

      foliageNodes.push({
        curve: secCurve,
        tMin: 0.42,
        tMax: 0.96,
        dir: sEnd.clone().sub(sOrigin).normalize(),
        flowerCount: 7 + Math.floor(rand() * 3),
        budCount: 1,
        leafCount: 6 + Math.floor(rand() * 3),
        radialSpread: 0.13,
        cloudScale: 0.98 + rand() * 0.18,
        tier: "inner",
      });

      const tertForks = [
        { t: 0.48, dAng: -0.54, len: 0.64, rise: 0.24 },
        { t: 0.92, dAng: 0.36, len: 0.68, rise: 0.36 },
      ];

      tertForks.forEach((tSpec, tIdx) => {
        const tOrigin = secCurve.getPointAt(tSpec.t);
        const tAng = sAng + tSpec.dAng + (rand() - 0.5) * 0.26;
        const ct = Math.cos(tAng);
        const st = Math.sin(tAng);
        const tLen = tSpec.len * (0.86 + rand() * 0.24);
        const tRise = tSpec.rise + (rand() - 0.5) * 0.16;

        const tMid = tOrigin.clone().add(new THREE.Vector3(ct * tLen * 0.54, tRise * 0.72, st * tLen * 0.54));
        const tEnd = tOrigin.clone().add(new THREE.Vector3(ct * tLen, tRise, st * tLen));
        const tertCurve = new THREE.CatmullRomCurve3([tOrigin, tMid, tEnd]);
        appendTaperedLimb(wood, [tOrigin, tMid, tEnd], 0.019, 0.0065, 4, 5, 0.75, 1.15, barkTwigRGB, barkTwigRGB, false, 0.028, 0);

        foliageNodes.push({
          curve: tertCurve,
          tMin: 0.24,
          tMax: 0.96,
          dir: tEnd.clone().sub(tOrigin).normalize(),
          flowerCount: 8 + Math.floor(rand() * 4),
          budCount: 2,
          leafCount: 6 + Math.floor(rand() * 3),
          radialSpread: 0.12,
          cloudScale: 0.94 + rand() * 0.2,
          tier: "mid",
        });

        // 2 fine outer flowering & leafy cherry twigs per tertiary branch
        for (let wIdx = 0; wIdx < 2; wIdx++) {
          const wOrigin = tertCurve.getPointAt(wIdx === 0 ? 0.6 : 0.98);
          const wAng = tAng + (wIdx === 0 ? -0.48 : 0.34) + (rand() - 0.5) * 0.28;
          const wLen = 0.36 + rand() * 0.22;
          const wRise = (wIdx === 1 ? 0.14 : -0.06) + (rand() - 0.5) * 0.16;
          const wMid = wOrigin.clone().add(new THREE.Vector3(Math.cos(wAng) * wLen * 0.52, wRise * 0.65, Math.sin(wAng) * wLen * 0.52));
          const wTip = wOrigin.clone().add(new THREE.Vector3(Math.cos(wAng) * wLen, wRise, Math.sin(wAng) * wLen));
          const twigCurve = new THREE.CatmullRomCurve3([wOrigin, wMid, wTip]);
          appendTaperedLimb(wood, [wOrigin, wMid, wTip], 0.0068, 0.0028, 3, 4, 0.5, 0.8, barkTwigRGB, barkTwigRGB, false, 0.02, 0);

          foliageNodes.push({
            curve: twigCurve,
            tMin: 0.2,
            tMax: 1.0,
            dir: wTip.clone().sub(wOrigin).normalize(),
            flowerCount: 7 + Math.floor(rand() * 4),
            budCount: 1 + (wIdx % 2),
            leafCount: wIdx === 0 ? 6 : 4,
            radialSpread: 0.11,
            cloudScale: 0.9 + rand() * 0.2,
            tier: wIdx === 0 ? "leafy" : "outer",
          });
        }
      });
    });
  };

  // 6 Primary Limbs fanning gracefully with a gentle inward arch (+X) + 1 Sister Limb
  const primarySpecs = [
    { t: 0.82, ang: 0.14, reach: 1.38, rise: 0.96, r0: 0.098, r1: 0.054, curveSide: 0.16 },
    { t: 0.88, ang: 1.24, reach: 1.22, rise: 1.04, r0: 0.094, r1: 0.05, curveSide: -0.14 },
    { t: 0.92, ang: 2.52, reach: 1.08, rise: 1.08, r0: 0.088, r1: 0.048, curveSide: 0.14 },
    { t: 0.94, ang: 3.74, reach: 1.06, rise: 1.02, r0: 0.088, r1: 0.048, curveSide: -0.15 },
    { t: 0.96, ang: 5.14, reach: 1.28, rise: 0.98, r0: 0.095, r1: 0.052, curveSide: 0.15 },
    // Central upper crown dome limb
    { t: 0.99, ang: 0.62, reach: 0.72, rise: 1.48, r0: 0.082, r1: 0.042, curveSide: -0.1 },
  ];
  primarySpecs.forEach((cfg) => spawnLimb(trunkCurve, cfg.t, cfg.ang, cfg));
  spawnLimb(sisterCurve, 0.94, -0.34, {
    reach: 1.18,
    rise: 0.86,
    r0: 0.068,
    r1: 0.036,
    curveSide: 0.12,
  });

  // 3. Populate 100% Pure White Cherry Blossoms + Lush Vibrant Fresh Spring-Green Leaves (~32% foliage!)
  let totalFlowers = 0;
  let totalLeaves = 0;

  foliageNodes.forEach((node, nIdx) => {
    const { curve, tMin, tMax, dir, flowerCount, budCount, leafCount, radialSpread, cloudScale, tier } = node;
    const midPos = curve.getPointAt((tMin + tMax) * 0.5);
    const tipPos = curve.getPointAt(tMax);
    const radialOut = midPos.clone().sub(crownCenter);
    const distFromCrown = radialOut.length();
    if (distFromCrown > 1e-4) radialOut.divideScalar(distFromCrown);
    else radialOut.set(0, 1, 0);

    const baseAim = radialOut.clone().lerp(dir, 0.45).normalize();
    const heightAo = THREE.MathUtils.clamp((midPos.y - 1.8) / 2.8, 0, 1);
    const radialAo = THREE.MathUtils.clamp((distFromCrown - 0.5) / 2.0, 0, 1);
    const nodeAo = 0.84 + 0.08 * heightAo + 0.08 * radialAo;

    const addAtlasSprig = (anchor, aim, w, l, uv, tint, archRatio = 0.16) => {
      appendCurvedBotanicalSprig(
        cloud,
        anchor,
        aim,
        _upY,
        w,
        l,
        l * archRatio,
        w * 0.055,
        w * 0.12,
        (rand() - 0.5) * 1.15,
        uv,
        (nIdx + Math.floor(rand() * 2)) % 2 === 1,
        tint,
        crownCenter,
        0.74,
        2,
        3,
      );
    };

    if (tier === "inner") {
      // Rich interior white cherry blossom clusters framed by vibrant fresh green leaf branchlets
      const bDir0 = baseAim.clone().applyAxisAngle(_upY, -0.75 + (rand() - 0.5) * 0.3).add(new THREE.Vector3(0, 0.16, 0)).normalize();
      const bDir1 = baseAim.clone().applyAxisAngle(_upY, 0.72 + (rand() - 0.5) * 0.3).add(new THREE.Vector3(0, 0.26, 0)).normalize();
      const lDir = baseAim.clone().applyAxisAngle(_upY, (nIdx % 2 === 0 ? 1.15 : -1.15) + (rand() - 0.5) * 0.3).add(new THREE.Vector3(0, 0.06, 0)).normalize();
      addAtlasSprig(midPos, bDir0, 0.58 * cloudScale, 0.64 * cloudScale, TREE_UV.BLOSSOM_SPRIG, whiteCloudRGB);
      addAtlasSprig(midPos, bDir1, 0.54 * cloudScale, 0.6 * cloudScale, TREE_UV.BLOSSOM_SPRIG, softIvoryCloudRGB);
      addAtlasSprig(midPos, lDir, 0.5 * cloudScale, 0.56 * cloudScale, TREE_UV.LEAF_SPRIG, nIdx % 2 === 0 ? leafSprigBrightRGB : leafSprigRichRGB);
    } else if (tier === "mid") {
      // Layered white cherry blossom sprays + prominent fresh spring green leaf sprays (~35% green balance)
      for (let s = 0; s < 3; s++) {
        const yawOff = s === 0 ? -0.78 : s === 1 ? 0.78 : (nIdx % 2 === 0 ? -0.18 : 0.18);
        const lift = s === 2 ? 0.34 : s === 1 ? 0.14 : -0.06;
        const sDir = baseAim.clone().applyAxisAngle(_upY, yawOff + (rand() - 0.5) * 0.28).add(new THREE.Vector3(0, lift, 0)).normalize();
        const isLeaf = s === 1;
        addAtlasSprig(
          midPos,
          sDir,
          (isLeaf ? 0.48 : 0.56) * cloudScale,
          (isLeaf ? 0.54 : 0.62) * cloudScale,
          isLeaf ? TREE_UV.LEAF_SPRIG : TREE_UV.BLOSSOM_SPRIG,
          isLeaf ? (nIdx % 2 === 0 ? leafSprigBrightRGB : leafSprigRichRGB) : s === 0 ? whiteCloudRGB : warmCreamCloudRGB,
          s === 0 ? 0.22 : 0.15,
        );
      }
    } else {
      // Outer & leafy tips: lush billowing white cherry blossom sprays + fresh vibrant green leaf shoots
      for (let s = 0; s < 3; s++) {
        const yawOff = s === 0 ? -0.62 : s === 1 ? 0.62 : 0.05;
        const lift = s === 0 ? -0.12 : s === 1 ? 0.2 : 0.32;
        const sDir = baseAim.clone().applyAxisAngle(_upY, yawOff + (rand() - 0.5) * 0.3).add(new THREE.Vector3(0, lift, 0)).normalize();
        const isLeaf = (tier === "leafy" && s === 1) || (tier === "outer" && s === 2 && nIdx % 2 === 0);
        addAtlasSprig(
          tipPos.clone().addScaledVector(dir, -0.06),
          sDir,
          (isLeaf ? 0.44 : 0.54) * cloudScale,
          (isLeaf ? 0.5 : 0.6) * cloudScale,
          isLeaf ? TREE_UV.LEAF_SPRIG : TREE_UV.BLOSSOM_SPRIG,
          isLeaf ? leafSprigBrightRGB : s === 0 ? softIvoryCloudRGB : whiteCloudRGB,
          s === 0 ? 0.24 : 0.15,
        );
      }
    }

    // Individual 3D Sculpted Pure White & Warm Ivory 5-Petal / Double Blossoms with Ivory-Gold Stamens
    for (let f = 0; f < flowerCount; f++) {
      const tAlong = THREE.MathUtils.lerp(tMin, tMax, Math.pow(rand(), 0.85));
      const stemPt = curve.getPointAt(tAlong);
      const phi = rand() * Math.PI * 2;
      const cosT = rand() * 2 - 1;
      const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
      const rOff = 0.02 + Math.pow(rand(), 0.72) * radialSpread;
      const fPos = new THREE.Vector3(
        stemPt.x + sinT * Math.cos(phi) * rOff,
        stemPt.y + cosT * rOff * 0.82,
        stemPt.z + sinT * Math.sin(phi) * rOff,
      );
      const fAim = new THREE.Vector3(
        sinT * Math.cos(phi) * 0.75 + radialOut.x * 0.45 + (rand() - 0.5) * 0.35,
        cosT * 0.5 + 0.26 + (rand() - 0.5) * 0.35,
        sinT * Math.sin(phi) * 0.75 + radialOut.z * 0.45 + (rand() - 0.5) * 0.35,
      ).normalize();

      const roll = rand();
      const stage = tier === "inner" ? "fill" : roll < 0.16 ? "double" : roll < 0.36 ? "half" : "full";
      const petalLen = 0.046 + rand() * 0.022;
      const col = flowerPalette[Math.floor(rand() * flowerPalette.length)];
      append3DCherryBlossom(canopy, fPos, fAim, petalLen, stage, rand, col, nodeAo, crownCenter, false, _whiteStamenBaseRGB);
      totalFlowers++;
    }

    // Plump pure ivory-white flower buds
    for (let b = 0; b < budCount; b++) {
      const stemPt = curve.getPointAt(THREE.MathUtils.lerp(tMin + 0.25, tMax, rand()));
      const ba = rand() * Math.PI * 2;
      const br = 0.015 + rand() * radialSpread * 0.55;
      const bPos = new THREE.Vector3(stemPt.x + Math.cos(ba) * br, stemPt.y + (rand() - 0.3) * br, stemPt.z + Math.sin(ba) * br);
      const bAim = dir.clone().add(new THREE.Vector3((rand() - 0.5) * 0.8, 0.24, (rand() - 0.5) * 0.8)).normalize();
      append3DBlossomBud(canopy, bPos, bAim, 0.034 + rand() * 0.016, rand, budRGB, nodeAo, crownCenter);
    }

    // Lush Sculpted 3D V-Creased Vibrant Spring-Green Leaves (~30–35% vibrant green canopy contrast!)
    for (let lf = 0; lf < leafCount; lf++) {
      const tAlong = THREE.MathUtils.lerp(tMin, tMax, (lf + 0.25 + rand() * 0.45) / Math.max(1, leafCount));
      const stemPt = curve.getPointAt(Math.min(1, tAlong));
      const la = lf * 2.39996 + rand() * 0.5;
      const lPos = new THREE.Vector3(stemPt.x + Math.cos(la) * 0.016, stemPt.y + (rand() - 0.5) * 0.016, stemPt.z + Math.sin(la) * 0.016);
      const lDir = new THREE.Vector3(
        Math.cos(la) * 0.72 + dir.x * 0.5,
        (rand() - 0.22) * 0.56 + (tier === "leafy" ? 0.22 : 0.02),
        Math.sin(la) * 0.72 + dir.z * 0.5,
      ).normalize();
      const lLen = 0.13 + rand() * 0.048;
      const lWid = lLen * (0.48 + rand() * 0.11);
      const lCol = leafPalette[Math.floor(rand() * leafPalette.length)];
      append3DCherryLeaf(leaves, lPos, lDir, lLen, lWid, lLen * 0.26, lWid * 0.22, (rand() - 0.5) * 0.8, lCol, nodeAo, crownCenter, false);
      totalLeaves++;
    }
  });

  console.log(
    `[StageWhiteBlossomTree seed=${seed}] Wood=${wood.indices.length / 3} tris, Cloud=${cloud.indices.length / 3} tris, 3D White Flowers=${totalFlowers}, 3D Green Leaves=${totalLeaves}`,
  );

  return {
    images: [
      { name: "white-bark-color", path: path.join(PROCESSED_DIR, "white-bark-color.jpg"), mimeType: "image/jpeg", repeat: true },
      { name: "peach-bark-normal", path: path.join(PROCESSED_DIR, "peach-bark-normal.jpg"), mimeType: "image/jpeg", repeat: true },
      { name: "peach-bark-mr", path: path.join(PROCESSED_DIR, "peach-bark-mr.jpg"), mimeType: "image/jpeg", repeat: true },
      { name: "tree-atlas-color", path: path.join(PROCESSED_DIR, "tree-atlas-color.png"), mimeType: "image/png", repeat: false },
      { name: "tree-atlas-normal", path: path.join(PROCESSED_DIR, "tree-atlas-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "tree-atlas-mr", path: path.join(PROCESSED_DIR, "tree-atlas-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "white-petal-silk-color", path: path.join(PROCESSED_DIR, "white-petal-silk-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "petal-silk-normal", path: path.join(PROCESSED_DIR, "petal-silk-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "petal-silk-mr", path: path.join(PROCESSED_DIR, "petal-silk-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "leaf-vein-color", path: path.join(PROCESSED_DIR, "leaf-vein-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "leaf-vein-normal", path: path.join(PROCESSED_DIR, "leaf-vein-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "leaf-vein-mr", path: path.join(PROCESSED_DIR, "leaf-vein-mr.jpg"), mimeType: "image/jpeg", repeat: false },
    ],
    meshes: [
      {
        name: "Wood",
        part: wood,
        material: {
          name: "BleachedWoodBark1KPBR",
          doubleSided: false,
          baseColorTex: 0,
          normalTex: 1,
          normalScale: 1.32,
          mrTex: 2,
          aoStrength: 0.65,
          roughnessFactor: 0.94,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Cloud",
        part: cloud,
        material: {
          name: "WisteriaTreeAtlasPBR",
          doubleSided: true,
          alphaMode: "MASK",
          alphaCutoff: 0.44,
          baseColorTex: 3,
          normalTex: 4,
          normalScale: 0.46,
          mrTex: 5,
          aoStrength: 0.25,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Canopy",
        part: canopy,
        material: {
          name: "WhiteBlueBlossomPBR",
          doubleSided: true,
          baseColorTex: 6,
          normalTex: 7,
          normalScale: 0.45,
          mrTex: 8,
          aoStrength: 0.28,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Leaves",
        part: leaves,
        material: {
          name: "SpringLeafPBR",
          doubleSided: true,
          baseColorTex: 9,
          normalTex: 10,
          normalScale: 0.62,
          mrTex: 11,
          aoStrength: 0.34,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
    ],
  };
}

/**
 * Builds the photorealistic Right-Wing 3D Wishing Tree (`wishing-tree.glb`):
 *  - Sculptural bleached/whitewashed 1K PBR bark trunk & gracefully curved open lower branches
 *    with 18 exact branch-attached card anchor coordinates stored in glTF `scene.extras.cardAnchors`
 *  - Pure luminous white & pastel baby-blue blossoms with minimal leaves (~3–5% tiny axil accents)
 *    so hanging gold-rimmed blessing cards stand out crisply
 */
function buildWishingTreeGLB(seed) {
  const rand = mulberry32(seed);
  const wood = createPart();
  const cloud = createPart();
  const canopy = createPart();
  const leaves = createPart();

  const barkRootRGB = hexToLinearRGB("#ede6dc");
  const barkTrunkRGB = hexToLinearRGB("#f7f2ea");
  const barkBoughRGB = hexToLinearRGB("#f0e9df");
  const barkTwigRGB = hexToLinearRGB("#e2dad0");

  const whiteCloudRGB = hexToLinearRGB("#ffffff");
  const ivoryCloudRGB = hexToLinearRGB("#fffdf8");
  const leafSprigBrightRGB = hexToLinearRGB("#eefce2");
  const leafSprigRichRGB = hexToLinearRGB("#dff6ca");

  const flowerPalette = [
    hexToLinearRGB("#ffffff"),
    hexToLinearRGB("#fffdf9"),
    hexToLinearRGB("#fcf9f1"),
    hexToLinearRGB("#fffcf4"),
    hexToLinearRGB("#faf6ee"),
  ];
  const budRGB = hexToLinearRGB("#faf4e6");
  const leafPalette = [
    hexToLinearRGB("#8fd168"),
    hexToLinearRGB("#76bd52"),
    hexToLinearRGB("#a6de7e"),
    hexToLinearRGB("#62ab44"),
  ];

  // 1A. Graceful Sinuous Pale-Bark Trunk (y = -0.05 .. 1.24m above soil; planter soil sits at y=0.62m above deck)
  const trunkPts = [
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(0.05, 0.38, -0.03),
    new THREE.Vector3(-0.04, 0.82, 0.04),
    new THREE.Vector3(0.02, 1.24, -0.01),
  ];
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  appendTaperedLimb(wood, trunkPts, 0.132, 0.072, 14, 12, 1.5, 2.2, barkRootRGB, barkTrunkRGB, true, 0.052, 2.1);

  // 1B. 5 Delicate Low-Hugging Surface Roots nestled smoothly into the planter soil mound
  for (let r = 0; r < 5; r++) {
    const ra = (r * Math.PI * 2) / 5 + 0.35 + (rand() - 0.5) * 0.3;
    const reach = 0.26 + rand() * 0.1;
    appendTaperedLimb(
      wood,
      [
        new THREE.Vector3(Math.cos(ra) * 0.06, 0.12 + rand() * 0.03, Math.sin(ra) * 0.06),
        new THREE.Vector3(Math.cos(ra) * reach * 0.58, 0.03 + rand() * 0.015, Math.sin(ra) * reach * 0.58),
        new THREE.Vector3(Math.cos(ra) * reach, -0.04, Math.sin(ra) * reach),
      ],
      0.046,
      0.014,
      5,
      6,
      0.6,
      0.8,
      barkRootRGB,
      barkRootRGB,
      false,
      0.04,
      0,
    );
  }

  const crownCenter = new THREE.Vector3(0, 2.18, 0);
  const foliageNodes = [];
  const cardAnchors = [];

  // 2. 6 Gracefully Arched Primary Limbs (open sculptural underside for blessing cards!) + 2 Upper Crown Limbs
  const mainBranches = [
    { t: 0.78, ang: 0.24, reach: 0.84, rise: 0.72, r0: 0.056, r1: 0.028, curveSide: 0.1 },
    { t: 0.83, ang: 1.28, reach: 0.88, rise: 0.68, r0: 0.056, r1: 0.028, curveSide: -0.11 },
    { t: 0.86, ang: 2.34, reach: 0.82, rise: 0.76, r0: 0.054, r1: 0.027, curveSide: 0.09 },
    { t: 0.89, ang: 3.38, reach: 0.86, rise: 0.7, r0: 0.054, r1: 0.027, curveSide: -0.1 },
    { t: 0.92, ang: 4.44, reach: 0.84, rise: 0.74, r0: 0.055, r1: 0.028, curveSide: 0.1 },
    { t: 0.95, ang: 5.48, reach: 0.86, rise: 0.68, r0: 0.055, r1: 0.028, curveSide: -0.09 },
    // 2 Central upper crown limbs filling the top dome gracefully
    { t: 0.98, ang: 0.75, reach: 0.46, rise: 1.05, r0: 0.046, r1: 0.022, curveSide: 0.06, isCrown: true },
    { t: 0.99, ang: 3.9, reach: 0.44, rise: 1.08, r0: 0.045, r1: 0.022, curveSide: -0.06, isCrown: true },
  ];

  mainBranches.forEach((cfg, bIdx) => {
    const pAnchor = trunkCurve.getPointAt(cfg.t);
    const pStart = pAnchor.clone().add(new THREE.Vector3(0, -0.04, 0));
    const cP = Math.cos(cfg.ang);
    const sP = Math.sin(cfg.ang);
    const pMid = pAnchor.clone().add(
      new THREE.Vector3(cP * cfg.reach * 0.54 - sP * cfg.curveSide, cfg.rise * 0.68, sP * cfg.reach * 0.54 + cP * cfg.curveSide),
    );
    const pEnd = pAnchor.clone().add(new THREE.Vector3(cP * cfg.reach, cfg.rise, sP * cfg.reach));
    const primCurve = new THREE.CatmullRomCurve3([pStart, pMid, pEnd]);
    appendTaperedLimb(wood, [pStart, pMid, pEnd], cfg.r0, cfg.r1, 8, 8, 0.9, 1.4, barkTrunkRGB, barkBoughRGB, false, 0.04, 1.3 + bIdx);

    // Record 1 primary-limb hanging anchor on each of the 6 lower sweeping limbs (6 anchors)
    if (!cfg.isCrown) {
      const aPt = primCurve.getPointAt(0.68);
      cardAnchors.push({
        pos: [Number(aPt.x.toFixed(3)), Number((aPt.y - 0.02).toFixed(3)), Number(aPt.z.toFixed(3))],
        rotY: Number((-cfg.ang + Math.PI / 2).toFixed(3)),
      });
    }

    const secForks = cfg.isCrown
      ? [
          { t: 0.65, dAng: -0.75, reach: 0.44, rise: 0.34 },
          { t: 0.96, dAng: 0.65, reach: 0.42, rise: 0.38 },
        ]
      : [
          { t: 0.58, dAng: -0.58, reach: 0.54, rise: 0.32 },
          { t: 0.94, dAng: 0.46, reach: 0.52, rise: 0.38 },
        ];

    secForks.forEach((sSpec, sIdx) => {
      const sOrigin = primCurve.getPointAt(sSpec.t);
      const sAng = cfg.ang + sSpec.dAng + (rand() - 0.5) * 0.2;
      const cs = Math.cos(sAng);
      const ss = Math.sin(sAng);
      const sReach = sSpec.reach * (0.9 + rand() * 0.18);
      const sRise = sSpec.rise * (0.88 + rand() * 0.22);
      const sMid = sOrigin.clone().add(new THREE.Vector3(cs * sReach * 0.52, sRise * 0.72, ss * sReach * 0.52));
      const sEnd = sOrigin.clone().add(new THREE.Vector3(cs * sReach, sRise, ss * sReach));
      const secCurve = new THREE.CatmullRomCurve3([sOrigin, sMid, sEnd]);
      appendTaperedLimb(wood, [sOrigin, sMid, sEnd], cfg.r1 * 0.88, 0.011, 5, 6, 0.7, 1.0, barkBoughRGB, barkTwigRGB, false, 0.03, 0);

      // Record 2 secondary-limb hanging anchors per outer limb (12 anchors -> 18 total exact branch-mounted anchors!)
      if (!cfg.isCrown) {
        const saPt = secCurve.getPointAt(0.55 + sIdx * 0.15);
        cardAnchors.push({
          pos: [Number(saPt.x.toFixed(3)), Number((saPt.y - 0.015).toFixed(3)), Number(saPt.z.toFixed(3))],
          rotY: Number((-sAng + Math.PI / 2).toFixed(3)),
        });
      }

      foliageNodes.push({
        curve: secCurve,
        tMin: 0.38,
        tMax: 0.98,
        dir: sEnd.clone().sub(sOrigin).normalize(),
        flowerCount: 11 + Math.floor(rand() * 4),
        budCount: 2,
        leafCount: 7 + Math.floor(rand() * 3),
        cloudScale: 0.74 + rand() * 0.14,
        tier: cfg.isCrown ? "crown" : "mid",
      });

      // 2 delicate outer white-blossom & lush leafy twigs per secondary limb
      for (let wIdx = 0; wIdx < 2; wIdx++) {
        const wOrigin = secCurve.getPointAt(wIdx === 0 ? 0.62 : 0.98);
        const wAng = sAng + (wIdx === 0 ? -0.52 : 0.4) + (rand() - 0.5) * 0.24;
        const wLen = 0.28 + rand() * 0.16;
        const wRise = (wIdx === 1 ? 0.16 : 0.04) + (rand() - 0.5) * 0.1;
        const wMid = wOrigin.clone().add(new THREE.Vector3(Math.cos(wAng) * wLen * 0.5, wRise * 0.65, Math.sin(wAng) * wLen * 0.5));
        const wTip = wOrigin.clone().add(new THREE.Vector3(Math.cos(wAng) * wLen, wRise, Math.sin(wAng) * wLen));
        const twigCurve = new THREE.CatmullRomCurve3([wOrigin, wMid, wTip]);
        appendTaperedLimb(wood, [wOrigin, wMid, wTip], 0.01, 0.0032, 3, 4, 0.45, 0.7, barkTwigRGB, barkTwigRGB, false, 0.02, 0);

        foliageNodes.push({
          curve: twigCurve,
          tMin: 0.22,
          tMax: 1.0,
          dir: wTip.clone().sub(wOrigin).normalize(),
          flowerCount: 11 + Math.floor(rand() * 4),
          budCount: 2,
          leafCount: 6 + Math.floor(rand() * 3),
          cloudScale: 0.68 + rand() * 0.14,
          tier: "outer",
        });
      }
    });
  });

  // 3. 100% Pure White Cherry Blossoms + Lush Fresh Spring-Green Leaves (~32% vibrant green canopy!)
  let totalFlowers = 0;
  let totalLeaves = 0;

  foliageNodes.forEach((node, nIdx) => {
    const { curve, tMin, tMax, dir, flowerCount, budCount, leafCount, cloudScale, tier } = node;
    const midPos = curve.getPointAt((tMin + tMax) * 0.5);
    const tipPos = curve.getPointAt(tMax);
    const radialOut = midPos.clone().sub(crownCenter);
    const dist = radialOut.length();
    if (dist > 1e-4) radialOut.divideScalar(dist);
    else radialOut.set(0, 1, 0);

    const baseAim = radialOut.clone().lerp(dir, 0.48).normalize();
    const nodeAo = 0.88 + 0.12 * THREE.MathUtils.clamp((midPos.y - 1.4) / 1.4, 0, 1);

    // 2 Lush white cherry blossom photo sprigs + 1 vibrant fresh spring-green serrated leaf branchlet per node!
    for (let s = 0; s < 3; s++) {
      const isLeaf = s === 2;
      const yawOff = s === 0 ? -0.6 : s === 1 ? 0.6 : (nIdx % 2 === 0 ? -0.22 : 0.22);
      const lift = isLeaf ? 0.08 : s === 0 ? 0.16 : 0.28;
      const sDir = baseAim
        .clone()
        .applyAxisAngle(_upY, yawOff + (rand() - 0.5) * 0.28)
        .add(new THREE.Vector3(0, lift, 0))
        .normalize();
      appendCurvedBotanicalSprig(
        cloud,
        tier === "outer" ? tipPos.clone().addScaledVector(dir, -0.05) : midPos,
        sDir,
        _upY,
        (isLeaf ? 0.36 : 0.44) * cloudScale,
        (isLeaf ? 0.42 : 0.48) * cloudScale,
        0.055 * cloudScale,
        0.022 * cloudScale,
        0.045 * cloudScale,
        (rand() - 0.5) * 0.95,
        isLeaf ? TREE_UV.LEAF_SPRIG : TREE_UV.BLOSSOM_SPRIG,
        (nIdx + s) % 2 === 1,
        isLeaf ? (nIdx % 2 === 0 ? leafSprigBrightRGB : leafSprigRichRGB) : s === 0 ? whiteCloudRGB : ivoryCloudRGB,
        crownCenter,
        0.74,
        2,
        2,
      );
    }

    // Dense Sculpted 3D Pure White & Warm Ivory 5-Petal/Double Blossoms
    for (let f = 0; f < flowerCount; f++) {
      const tAlong = THREE.MathUtils.lerp(tMin, tMax, Math.pow(rand(), 0.82));
      const stemPt = curve.getPointAt(tAlong);
      const phi = rand() * Math.PI * 2;
      const cosT = rand() * 2 - 1;
      const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
      const rOff = 0.016 + Math.pow(rand(), 0.72) * 0.095;
      const fPos = new THREE.Vector3(
        stemPt.x + sinT * Math.cos(phi) * rOff,
        stemPt.y + cosT * rOff * 0.8,
        stemPt.z + sinT * Math.sin(phi) * rOff,
      );
      const fAim = new THREE.Vector3(
        sinT * Math.cos(phi) * 0.74 + radialOut.x * 0.45,
        cosT * 0.5 + 0.3,
        sinT * Math.sin(phi) * 0.74 + radialOut.z * 0.45,
      ).normalize();

      const roll = rand();
      const stage = roll < 0.18 ? "double" : roll < 0.38 ? "half" : "full";
      const petalLen = 0.04 + rand() * 0.018;
      const col = flowerPalette[Math.floor(rand() * flowerPalette.length)];
      append3DCherryBlossom(canopy, fPos, fAim, petalLen, stage, rand, col, nodeAo, crownCenter, false, _whiteStamenBaseRGB);
      totalFlowers++;
    }

    for (let b = 0; b < budCount; b++) {
      const stemPt = curve.getPointAt(THREE.MathUtils.lerp(tMin + 0.3, tMax, rand()));
      const ba = rand() * Math.PI * 2;
      const br = 0.014 + rand() * 0.045;
      const bPos = new THREE.Vector3(stemPt.x + Math.cos(ba) * br, stemPt.y + (rand() - 0.3) * br, stemPt.z + Math.sin(ba) * br);
      const bAim = dir.clone().add(new THREE.Vector3((rand() - 0.5) * 0.7, 0.25, (rand() - 0.5) * 0.7)).normalize();
      append3DBlossomBud(canopy, bPos, bAim, 0.028 + rand() * 0.012, rand, budRGB, nodeAo, crownCenter);
    }

    // Lush 3D Vibrant Spring-Green Leaves growing richly from upper & outer branch axils
    for (let lf = 0; lf < leafCount; lf++) {
      const tAlong = THREE.MathUtils.lerp(tMin, tMax, (lf + 0.25 + rand() * 0.45) / Math.max(1, leafCount));
      const stemPt = curve.getPointAt(Math.min(1, tAlong));
      const la = lf * 2.39996 + nIdx * 0.7 + rand() * 0.45;
      const lPos = new THREE.Vector3(stemPt.x + Math.cos(la) * 0.014, stemPt.y + (rand() - 0.4) * 0.014, stemPt.z + Math.sin(la) * 0.014);
      const lDir = new THREE.Vector3(
        Math.cos(la) * 0.72 + dir.x * 0.48,
        (rand() - 0.2) * 0.52 + 0.12,
        Math.sin(la) * 0.72 + dir.z * 0.48,
      ).normalize();
      const lLen = 0.1 + rand() * 0.036;
      const lWid = lLen * (0.48 + rand() * 0.1);
      const lCol = leafPalette[Math.floor(rand() * leafPalette.length)];
      append3DCherryLeaf(leaves, lPos, lDir, lLen, lWid, lLen * 0.24, lWid * 0.22, (rand() - 0.5) * 0.8, lCol, nodeAo, crownCenter, false);
      totalLeaves++;
    }
  });

  console.log(
    `[WishingTree seed=${seed}] Wood=${wood.indices.length / 3} tris, Cloud=${cloud.indices.length / 3} tris, 3D White Flowers=${totalFlowers}, 3D Green Leaves=${totalLeaves}, CardAnchors=${cardAnchors.length}`,
  );

  return {
    sceneExtras: { cardAnchors },
    images: [
      { name: "white-bark-color", path: path.join(PROCESSED_DIR, "white-bark-color.jpg"), mimeType: "image/jpeg", repeat: true },
      { name: "peach-bark-normal", path: path.join(PROCESSED_DIR, "peach-bark-normal.jpg"), mimeType: "image/jpeg", repeat: true },
      { name: "peach-bark-mr", path: path.join(PROCESSED_DIR, "peach-bark-mr.jpg"), mimeType: "image/jpeg", repeat: true },
      { name: "tree-atlas-color", path: path.join(PROCESSED_DIR, "tree-atlas-color.png"), mimeType: "image/png", repeat: false },
      { name: "tree-atlas-normal", path: path.join(PROCESSED_DIR, "tree-atlas-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "tree-atlas-mr", path: path.join(PROCESSED_DIR, "tree-atlas-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "white-petal-silk-color", path: path.join(PROCESSED_DIR, "white-petal-silk-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "petal-silk-normal", path: path.join(PROCESSED_DIR, "petal-silk-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "petal-silk-mr", path: path.join(PROCESSED_DIR, "petal-silk-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "leaf-vein-color", path: path.join(PROCESSED_DIR, "leaf-vein-color.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "leaf-vein-normal", path: path.join(PROCESSED_DIR, "leaf-vein-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "leaf-vein-mr", path: path.join(PROCESSED_DIR, "leaf-vein-mr.jpg"), mimeType: "image/jpeg", repeat: false },
    ],
    meshes: [
      {
        name: "Wood",
        part: wood,
        material: {
          name: "WishingBleachedBark1KPBR",
          doubleSided: false,
          baseColorTex: 0,
          normalTex: 1,
          normalScale: 1.28,
          mrTex: 2,
          aoStrength: 0.64,
          roughnessFactor: 0.94,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Cloud",
        part: cloud,
        material: {
          name: "WishingWhiteBlueAtlasPBR",
          doubleSided: true,
          alphaMode: "MASK",
          alphaCutoff: 0.44,
          baseColorTex: 3,
          normalTex: 4,
          normalScale: 0.44,
          mrTex: 5,
          aoStrength: 0.24,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Canopy",
        part: canopy,
        material: {
          name: "WishingBlossomPBR",
          doubleSided: true,
          baseColorTex: 6,
          normalTex: 7,
          normalScale: 0.44,
          mrTex: 8,
          aoStrength: 0.26,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Leaves",
        part: leaves,
        material: {
          name: "WishingAccentLeafPBR",
          doubleSided: true,
          baseColorTex: 9,
          normalTex: 10,
          normalScale: 0.6,
          mrTex: 11,
          aoStrength: 0.32,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
    ],
  };
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const stageOnly = process.argv.includes("--stage-only");
const stairCascadeOnly = process.argv.includes("--stair-cascade-only");
if (stairCascadeOnly) {
  writeEmbeddedPBRGLB(path.join(OUT_DIR, "floral-stair-cascade.glb"), buildStairCascadeFloralClump(20261130));
} else {
  if (!stageOnly) {
    writeEmbeddedPBRGLB(path.join(OUT_DIR, "blossom-tree-a.glb"), buildPhotorealistic3DTree(20261220, 1));
    writeEmbeddedPBRGLB(path.join(OUT_DIR, "blossom-tree-b.glb"), buildPhotorealistic3DTree(20269917, -1));
    writeEmbeddedPBRGLB(path.join(OUT_DIR, "floral-clump-a.glb"), buildPhotorealistic3DFlowerClump(42088, 0));
    writeEmbeddedPBRGLB(path.join(OUT_DIR, "floral-clump-b.glb"), buildPhotorealistic3DFlowerClump(88531, 1));
    writeEmbeddedPBRGLB(path.join(OUT_DIR, "floral-french-rose.glb"), buildFrenchRoseAisleClump(20261128));
    writeEmbeddedPBRGLB(path.join(OUT_DIR, "floral-aisle-cloud.glb"), buildAisleCloudBorderClump(20261208));
    writeEmbeddedPBRGLB(path.join(OUT_DIR, "floral-aisle-crown.glb"), buildAisleCrownArrangement(20261209));
    writeEmbeddedPBRGLB(path.join(OUT_DIR, "floral-stair-cascade.glb"), buildStairCascadeFloralClump(20261130));
    writeEmbeddedPBRGLB(path.join(OUT_DIR, "ceiling-floral-cloud.glb"), buildPhotorealistic3DCeilingCloud(77301));
  }
  writeEmbeddedPBRGLB(path.join(OUT_DIR, "stage-wisteria-tree.glb"), buildStageWisteriaTreeGLB(20261228));
  writeEmbeddedPBRGLB(path.join(OUT_DIR, "wishing-tree.glb"), buildWishingTreeGLB(20261229));
}
