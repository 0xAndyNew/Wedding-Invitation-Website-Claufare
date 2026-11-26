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

// Tree Atlas (`tree-atlas-color.png`):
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

// Floral Specimen Atlas (`floral-atlas-color.png`):
const FLORAL_UV = {
  // Top-Left: Full David Austin Ivory-Champagne English Rose + serrated leaves
  ROSE_FULL: { u0: 0.01, u1: 0.49, v0: 0.01, v1: 0.49 },
  // Inner petals only (crops inside the green outer leaves for raised 3D rose heart dome & side collars!)
  ROSE_HEART: { u0: 0.088, u1: 0.412, v0: 0.088, v1: 0.412 },
  // Top-Right: Lush Pastel Sky-Blue Hydrangea mophead + green leaves
  HYDRA_FULL: { u0: 0.51, u1: 0.99, v0: 0.01, v1: 0.49 },
  // Inner blue hydrangea florets only (for 3D crossed side-lobes)
  HYDRA_INNER: { u0: 0.578, u1: 0.922, v0: 0.078, v1: 0.422 },
  // Bottom-Left: Airy Baby's Breath + 3 ivory rosebuds fanning upward from bottom stem (vBase=0.990 -> vTip=0.510)
  BABYS_BREATH: { u0: 0.01, u1: 0.49, vBase: 0.99, vTip: 0.51 },
  // Bottom-Right: 5-leaflet serrated emerald rose leaf stem (petiole at vBase=0.990 -> apex at vTip=0.510)
  ROSE_LEAF_STEM: { u0: 0.51, u1: 0.99, vBase: 0.99, vTip: 0.51 },
};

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
) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const baseVertex = part.positions.length / 3;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);

    let radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.82));
    if (flareBase && t < 0.22) {
      const f = 1 - t / 0.22;
      radius *= 1 + f * f * 0.42;
    }

    const N = frames.normals[i];
    const B = frames.binormals[i];
    const ringCol = lerpRGB(colBase, colTip, t);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const flute =
        flareBase && t < 0.3
          ? 1 + Math.sin(theta * 5.0) * 0.13 * (1 - t / 0.3)
          : 1 + Math.sin(theta * 3.0 + t * 6.0) * 0.035;

      n.set(
        cosT * N.x + sinT * B.x,
        cosT * N.y + sinT * B.y,
        cosT * N.z + sinT * B.z,
      ).normalize();

      const rFinal = radius * flute;
      part.positions.push(p.x + n.x * rFinal, p.y + n.y * rFinal, p.z + n.z * rFinal);
      part.normals.push(n.x, n.y, n.z);
      part.uvs.push(u * uRepeat, t * vScale);
      part.colors.push(ringCol[0], ringCol[1], ringCol[2]);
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
 * Appends a Multi-Tiered Sculpted 3D David Austin English Rose:
 *  1) Outer cupped rose & serrated-leaf base bowl
 *  2) Elevated inner velvet rose-heart 3D dome (real depth & parallax!)
 *  3) 2 crossed oblique 3D side-profile petal collars (full 3D silhouette even at 0° side view!)
 */
function append3DPhotorealisticRose(part, center, aimDir, diameter, spin, tintRGB) {
  const up = aimDir.clone().normalize();

  // 1. Full outer rose + serrated green base leaves bowl
  append3DDomedCap(
    part,
    center,
    up,
    diameter,
    diameter * 0.26,
    diameter * 0.05,
    spin,
    FLORAL_UV.ROSE_FULL,
    tintRGB,
    4,
  );

  // 2. Raised inner velvet rose-heart dome (pure petals cropped inside leaves)
  const heartPos = center.clone().addScaledVector(up, diameter * 0.13);
  append3DDomedCap(
    part,
    heartPos,
    up,
    diameter * 0.68,
    diameter * 0.24,
    diameter * 0.04,
    spin + 0.62,
    FLORAL_UV.ROSE_HEART,
    tintRGB,
    3,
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
    const sidePos = center.clone().addScaledVector(up, diameter * 0.07);
    append3DDomedCap(
      part,
      sidePos,
      sideDir,
      diameter * 0.64,
      diameter * 0.2,
      diameter * 0.03,
      spin + 1.2 + k,
      FLORAL_UV.ROSE_HEART,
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
function appendWeeping3DRaceme(part, attachPos, width, dropLength, yawAngle, tintRGB, crownCenter) {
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
        TREE_UV.WEEPING_RACEME.vAttachTop,
        TREE_UV.WEEPING_RACEME.vHangTip,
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
        const uTex = THREE.MathUtils.lerp(TREE_UV.WEEPING_RACEME.u0, TREE_UV.WEEPING_RACEME.u1, uRaw);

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
// 1. DICHOTOMOUS Y-FORKING 3D SAKURA / BLOSSOM TREE (.glb)
// ============================================================================

function buildPhotorealistic3DTree(seed, mirrorSign) {
  const rand = mulberry32(seed);
  const wood = createPart();
  const canopy = createPart();

  const barkRootRGB = hexToLinearRGB("#dfd6cc");
  const barkTrunkRGB = hexToLinearRGB("#f2ece4");
  const barkTwigRGB = hexToLinearRGB("#e6ddd4");

  const pureWhiteRGB = hexToLinearRGB("#ffffff");
  const warmIvoryRGB = hexToLinearRGB("#fffcf7");
  const coolWhiteRGB = hexToLinearRGB("#f7fbff");
  const lushLeafRGB = hexToLinearRGB("#f6fbf2");

  // 1. Gnarled Root-Flared Main Trunk (y = -0.08m .. 1.62m) splitting into natural Y-forks!
  const trunkPts = [
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3(0.06 * mirrorSign, 0.45, -0.04),
    new THREE.Vector3(-0.05 * mirrorSign, 1.05, 0.05),
    new THREE.Vector3(0.03 * mirrorSign, 1.62, -0.02),
  ];
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  appendTaperedLimb(wood, trunkPts, 0.23, 0.142, 12, 11, 1.6, 2.2, barkRootRGB, barkTrunkRGB, true);

  // 5 Organic Flared Root Buttresses
  for (let r = 0; r < 5; r++) {
    const ra = (r * Math.PI * 2) / 5 + 0.25 + (rand() - 0.5) * 0.35;
    appendTaperedLimb(
      wood,
      [
        new THREE.Vector3(Math.cos(ra) * 0.07, 0.52, Math.sin(ra) * 0.07),
        new THREE.Vector3(Math.cos(ra) * 0.26, 0.17, Math.sin(ra) * 0.26),
        new THREE.Vector3(Math.cos(ra) * 0.46, -0.06, Math.sin(ra) * 0.46),
      ],
      0.088,
      0.025,
      5,
      6,
      0.8,
      0.9,
      barkRootRGB,
      barkRootRGB,
      false,
    );
  }

  const crownCenter = new THREE.Vector3(0, 3.45, 0);
  const canopyNodes = [];

  // 2. Recursive Dichotomous Y-Forking (3 Primary Limbs -> 9 Secondary Boughs -> 27 Tertiary Branches -> 54 Fine Twigs)
  const forkTop = trunkCurve.getPointAt(0.93);
  const primaryAngles =
    mirrorSign === 1 ? [0.28, 2.35, 4.42] : [0.92, 3.02, 5.12];

  primaryAngles.forEach((pAng, pIdx) => {
    const cP = Math.cos(pAng);
    const sP = Math.sin(pAng);
    const pReach = 0.88 + (pIdx % 2) * 0.12;
    const pRise = 0.96 + (pIdx === 1 ? 0.14 : 0);

    const pMid = forkTop.clone().add(
      new THREE.Vector3(cP * pReach * 0.48 - sP * 0.1, pRise * 0.56, sP * pReach * 0.48 + cP * 0.1),
    );
    const pEnd = forkTop.clone().add(new THREE.Vector3(cP * pReach, pRise, sP * pReach));
    const primCurve = new THREE.CatmullRomCurve3([forkTop, pMid, pEnd]);
    appendTaperedLimb(wood, [forkTop, pMid, pEnd], 0.108, 0.064, 7, 8, 1.1, 1.4, barkTrunkRGB, barkTrunkRGB, false);

    // 3 Secondary Boughs forking organically from each Primary Limb (9 secondary boughs)
    const secForks = [
      { t: 0.58, dAng: -0.68, reach: 1.05, rise: 0.72, r0: 0.058 },
      { t: 0.95, dAng: -0.34, reach: 1.02, rise: 0.88, r0: 0.052 },
      { t: 0.96, dAng: 0.48, reach: 0.96, rise: 0.94, r0: 0.05 },
    ];

    secForks.forEach((sSpec, sIdx) => {
      const sOrigin = primCurve.getPointAt(sSpec.t);
      const sAng = pAng + sSpec.dAng + (rand() - 0.5) * 0.18;
      const cs = Math.cos(sAng);
      const ss = Math.sin(sAng);
      const curveSide = (sIdx % 2 === 0 ? 1 : -1) * 0.14;

      const sMid = sOrigin.clone().add(
        new THREE.Vector3(
          cs * sSpec.reach * 0.52 - ss * curveSide,
          sSpec.rise * 0.62,
          ss * sSpec.reach * 0.52 + cs * curveSide,
        ),
      );
      const sEnd = sOrigin.clone().add(new THREE.Vector3(cs * sSpec.reach, sSpec.rise, ss * sSpec.reach));
      const secCurve = new THREE.CatmullRomCurve3([sOrigin, sMid, sEnd]);
      appendTaperedLimb(wood, [sOrigin, sMid, sEnd], sSpec.r0, 0.028, 6, 7, 0.9, 1.2, barkTrunkRGB, barkTwigRGB, false);

      // Inner-crown volume node on secondary bough so the heart of the tree is lush & full!
      canopyNodes.push({
        pos: sMid.clone().lerp(sEnd, 0.45),
        dir: sEnd.clone().sub(sOrigin).normalize(),
        scale: 1.08 + rand() * 0.18,
        isBlue: (pIdx + sIdx) % 4 === 2,
        isOuter: false,
        canWeep: false,
      });

      // 3 Tertiary Crooked Branches per Secondary Bough (27 tertiary branches)
      const tertForks = [
        { t: 0.55, dAng: -0.58, len: 0.68, rise: 0.34 },
        { t: 0.94, dAng: -0.32, len: 0.66, rise: 0.48 },
        { t: 0.96, dAng: 0.46, len: 0.62, rise: 0.42 },
      ];

      tertForks.forEach((tSpec, tIdx) => {
        const tOrigin = secCurve.getPointAt(tSpec.t);
        const tAng = sAng + tSpec.dAng + (rand() - 0.5) * 0.24;
        const ct = Math.cos(tAng);
        const st = Math.sin(tAng);

        const tMid = tOrigin.clone().add(
          new THREE.Vector3(ct * tSpec.len * 0.54, tSpec.rise * 0.66, st * tSpec.len * 0.54),
        );
        const tEnd = tOrigin.clone().add(new THREE.Vector3(ct * tSpec.len, tSpec.rise, st * tSpec.len));
        const tertCurve = new THREE.CatmullRomCurve3([tOrigin, tMid, tEnd]);
        appendTaperedLimb(wood, [tOrigin, tMid, tEnd], 0.024, 0.009, 5, 5, 0.6, 0.9, barkTwigRGB, barkTwigRGB, false);

        canopyNodes.push({
          pos: tMid.clone().lerp(tEnd, 0.35),
          dir: tEnd.clone().sub(tOrigin).normalize(),
          scale: 0.98 + rand() * 0.2,
          isBlue: (pIdx + sIdx + tIdx) % 5 === 1,
          isOuter: false,
          canWeep: false,
        });

        // 2 Fine Cherry Twigs per Tertiary Branch (54 outer twigs)
        [-0.38, 0.36].forEach((twDelta, wIdx) => {
          const wOrigin = tertCurve.getPointAt(wIdx === 0 ? 0.68 : 0.97);
          const wAng = tAng + twDelta + (rand() - 0.5) * 0.28;
          const wLen = 0.28 + rand() * 0.16;
          const wRise = (wIdx === 1 ? 0.08 : -0.04) + (rand() - 0.5) * 0.14;
          const wMid = wOrigin.clone().add(
            new THREE.Vector3(Math.cos(wAng) * wLen * 0.5, wRise * 0.6, Math.sin(wAng) * wLen * 0.5),
          );
          const wTip = wOrigin.clone().add(
            new THREE.Vector3(Math.cos(wAng) * wLen, wRise, Math.sin(wAng) * wLen),
          );
          appendTaperedLimb(wood, [wOrigin, wMid, wTip], 0.009, 0.004, 3, 4, 0.4, 0.6, barkTwigRGB, barkTwigRGB, false);

          canopyNodes.push({
            pos: wTip,
            dir: wTip.clone().sub(wOrigin).normalize(),
            scale: 0.92 + rand() * 0.24,
            isBlue: (pIdx + sIdx + tIdx + wIdx) % 4 === 3,
            isOuter: true,
            canWeep: wIdx === 0 && (pIdx + sIdx + tIdx) % 3 === 0,
          });
        });
      });
    });
  });

  // 3. Clothe all ~90 branch/twig nodes in 3D Curved Photographic Leaf Sprigs, Blossom Bouquets & Weeping Garlands!
  canopyNodes.forEach((node, nIdx) => {
    const { pos, dir, scale, isBlue, isOuter, canWeep } = node;
    const radialOut = pos.clone().sub(crownCenter).normalize();
    const baseAim = radialOut.clone().lerp(dir, 0.45).normalize();

    // A) 2 Crossed Arched 3D Serrated Cherry Leaf Sprigs (green leafy volume tucked right onto the branch!)
    for (let lf = 0; lf < 2; lf++) {
      const yaw = (lf === 0 ? -0.58 : 0.58) + (rand() - 0.5) * 0.3;
      const leafDir = baseAim
        .clone()
        .applyAxisAngle(_upY, yaw)
        .add(new THREE.Vector3(0, -0.14 + lf * 0.12, 0))
        .normalize();

      appendCurvedBotanicalSprig(
        canopy,
        pos.clone().addScaledVector(dir, -0.05),
        leafDir,
        _upY,
        0.48 * scale,
        0.52 * scale,
        0.12 * scale,
        0.045 * scale,
        0.03 * scale,
        (rand() - 0.5) * 0.75,
        TREE_UV.LEAF_SPRIG,
        lf === 1,
        lushLeafRGB,
        crownCenter,
        0.65,
        3,
        3,
      );
    }

    // B) 3D Multi-Shell Blossom Bouquet (either 3D Pastel-Blue Hydrangea Dome OR 3-Way Star-Cupped White Cherry Blossom Twig Bouquet!)
    if (isBlue) {
      const hDiam = 0.44 * scale;
      const hCenter = pos.clone().addScaledVector(baseAim, hDiam * 0.34);
      append3DDomedCap(
        canopy,
        hCenter,
        baseAim.clone().lerp(_upY, 0.32).normalize(),
        hDiam,
        hDiam * 0.36,
        0,
        rand() * Math.PI * 2,
        {
          u0: TREE_UV.BLUE_HYDRANGEA.u0,
          u1: TREE_UV.BLUE_HYDRANGEA.u1,
          v0: TREE_UV.BLUE_HYDRANGEA.vTop,
          v1: TREE_UV.BLUE_HYDRANGEA.vBot,
        },
        pureWhiteRGB,
        3,
      );
      // Companion cherry blossom sprig beside the blue hydrangea cluster
      appendCurvedBotanicalSprig(
        canopy,
        pos,
        baseAim.clone().applyAxisAngle(_upY, 0.65).normalize(),
        _upY,
        0.52 * scale,
        0.54 * scale,
        0.08 * scale,
        0.03 * scale,
        0.06 * scale,
        (rand() - 0.5) * 0.8,
        TREE_UV.BLOSSOM_SPRIG,
        nIdx % 2 === 0,
        pureWhiteRGB,
        crownCenter,
        0.68,
        3,
        3,
      );
    } else {
      // 3 mutually angled 3D cupped cherry-blossom twig shells (60° star-bouquet -> lush 3D parallax from EVERY angle!)
      const shellCount = isOuter ? 3 : 2;
      for (let s = 0; s < shellCount; s++) {
        const azOff = (s - (shellCount - 1) * 0.5) * 0.72 + (rand() - 0.5) * 0.2;
        const pitchLift = s === 1 ? 0.28 : -0.06;
        const sDir = baseAim
          .clone()
          .applyAxisAngle(_upY, azOff)
          .add(new THREE.Vector3(0, pitchLift, 0))
          .normalize();

        const tint = s % 2 === 0 ? pureWhiteRGB : nIdx % 2 === 0 ? warmIvoryRGB : coolWhiteRGB;
        appendCurvedBotanicalSprig(
          canopy,
          pos.clone().addScaledVector(dir, -0.03),
          sDir,
          _upY,
          (0.54 + rand() * 0.08) * scale,
          (0.56 + rand() * 0.08) * scale,
          0.09 * scale,
          0.025 * scale,
          0.075 * scale,
          (s - 1) * 0.68 + (rand() - 0.5) * 0.4,
          TREE_UV.BLOSSOM_SPRIG,
          (nIdx + s) % 2 === 1,
          tint,
          crownCenter,
          0.68,
          3,
          3,
        );
      }
    }

    // C) Graceful Weeping 3D Floral Garland pinned directly to outer twig tip `pos` (ZERO floating petals!)
    if (canWeep) {
      appendWeeping3DRaceme(
        canopy,
        pos,
        0.28 * scale,
        (0.62 + rand() * 0.2) * scale,
        nIdx * 1.37,
        pureWhiteRGB,
        crownCenter,
      );
    }
  });

  return {
    images: [
      { name: "sakura-bark-color", path: path.join(PROCESSED_DIR, "sakura-bark-color.jpg"), mimeType: "image/jpeg", repeat: true },
      { name: "sakura-bark-normal", path: path.join(PROCESSED_DIR, "sakura-bark-normal.jpg"), mimeType: "image/jpeg", repeat: true },
      { name: "sakura-bark-mr", path: path.join(PROCESSED_DIR, "sakura-bark-mr.jpg"), mimeType: "image/jpeg", repeat: true },
      { name: "tree-atlas-color", path: path.join(PROCESSED_DIR, "tree-atlas-color.png"), mimeType: "image/png", repeat: false },
      { name: "tree-atlas-normal", path: path.join(PROCESSED_DIR, "tree-atlas-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "tree-atlas-mr", path: path.join(PROCESSED_DIR, "tree-atlas-mr.jpg"), mimeType: "image/jpeg", repeat: false },
    ],
    meshes: [
      {
        name: "Wood",
        part: wood,
        material: {
          name: "SakuraBarkPBR",
          doubleSided: false,
          baseColorTex: 0,
          normalTex: 1,
          normalScale: 0.9,
          mrTex: 2,
          aoStrength: 0.4,
          roughnessFactor: 0.95,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Canopy",
        part: canopy,
        material: {
          name: "TreeBotanicalAtlasPBR",
          doubleSided: true,
          alphaMode: "MASK",
          alphaCutoff: 0.4,
          baseColorTex: 3,
          normalTex: 4,
          normalScale: 0.5,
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
// 2. PHOTOREALISTIC 3D LUXURY WEDDING FLOWER CLUMP ("KHÓM HOA" .glb)
// ============================================================================

function buildPhotorealistic3DFlowerClump(seed) {
  const rand = mulberry32(seed);
  const stems = createPart();
  const floral = createPart();

  const stemBaseRGB = hexToLinearRGB("#355b39");
  const stemTipRGB = hexToLinearRGB("#578553");
  const pureWhiteRGB = hexToLinearRGB("#ffffff");
  const warmRoseRGB = hexToLinearRGB("#fffdf9");
  const coolBlueTintRGB = hexToLinearRGB("#f7fbff");
  const clumpCenter = new THREE.Vector3(0, 0.02, 0);

  // 1. Lush Skirt of 14 Arched V-Creased 3D Serrated Compound Rose Leaf Stems anchoring the base
  const leafCount = 14;
  for (let i = 0; i < leafCount; i++) {
    const a = (i * Math.PI * 2) / leafCount + (rand() - 0.5) * 0.22;
    const isLow = i % 2 === 0;
    const r0 = isLow ? 0.18 + rand() * 0.1 : 0.12 + rand() * 0.08;
    const y0 = isLow ? -0.24 + rand() * 0.06 : -0.1 + rand() * 0.08;
    const origin = new THREE.Vector3(Math.cos(a) * r0, y0, Math.sin(a) * r0);
    const growDir = new THREE.Vector3(
      Math.cos(a) * 0.92,
      isLow ? 0.14 + rand() * 0.16 : 0.42 + rand() * 0.2,
      Math.sin(a) * 0.92,
    ).normalize();

    appendCurvedBotanicalSprig(
      floral,
      origin,
      growDir,
      _upY,
      0.34 + rand() * 0.08,
      0.42 + rand() * 0.1,
      0.11,
      0.038,
      0.02,
      (rand() - 0.5) * 0.45,
      FLORAL_UV.ROSE_LEAF_STEM,
      i % 2 === 1,
      pureWhiteRGB,
      clumpCenter,
      0.45,
      3,
      3,
    );
  }

  // 2. 9 Multi-Tiered 3D Domed David Austin Ivory-Champagne English Roses + 3D Curved Stems
  const roseSpecs = [
    // 2 Tall central-off-axis focal roses
    { r: 0.11, y: 0.32, ang: 0.35 + rand() * 0.45, diam: 0.34, tilt: 0.24 },
    { r: 0.15, y: 0.27, ang: 3.45 + rand() * 0.45, diam: 0.33, tilt: 0.32 },
    // 4 Mid-tier overlapping garden roses
    { r: 0.33, y: 0.16, ang: 1.2 + rand() * 0.35, diam: 0.31, tilt: 0.58 },
    { r: 0.35, y: 0.14, ang: 2.65 + rand() * 0.35, diam: 0.3, tilt: 0.64 },
    { r: 0.32, y: 0.17, ang: 4.35 + rand() * 0.35, diam: 0.31, tilt: 0.56 },
    { r: 0.34, y: 0.13, ang: 5.55 + rand() * 0.35, diam: 0.29, tilt: 0.62 },
    // 3 Low wide skirt roses facing gracefully outward
    { r: 0.5, y: -0.03, ang: 0.2 + rand() * 0.3, diam: 0.29, tilt: 0.88 },
    { r: 0.48, y: -0.01, ang: 2.15 + rand() * 0.3, diam: 0.3, tilt: 0.85 },
    { r: 0.51, y: -0.03, ang: 4.15 + rand() * 0.3, diam: 0.29, tilt: 0.9 },
  ];

  roseSpecs.forEach((rs, idx) => {
    const cx = Math.cos(rs.ang) * rs.r;
    const cz = Math.sin(rs.ang) * rs.r;
    const tip = new THREE.Vector3(cx, rs.y, cz);
    const root = new THREE.Vector3(Math.cos(rs.ang) * 0.05, -0.34, Math.sin(rs.ang) * 0.05);
    const mid = new THREE.Vector3(cx * 0.55, (rs.y - 0.34) * 0.5, cz * 0.55);
    appendTaperedLimb(stems, [root, mid, tip], 0.016, 0.008, 4, 5, 1.0, 1.0, stemBaseRGB, stemTipRGB, false);

    const aim = new THREE.Vector3(
      Math.cos(rs.ang) * Math.sin(rs.tilt),
      Math.cos(rs.tilt),
      Math.sin(rs.ang) * Math.sin(rs.tilt),
    ).normalize();

    append3DPhotorealisticRose(
      floral,
      tip,
      aim,
      rs.diam * (0.94 + rand() * 0.12),
      rand() * Math.PI * 2,
      idx % 2 === 0 ? pureWhiteRGB : warmRoseRGB,
    );
  });

  // 3. 6 Plump 3D Hemispherical Pastel Sky-Blue Hydrangea Mophead Domes nestled between the roses
  const hydraSpecs = [
    { r: 0.05, y: 0.24, ang: 1.95, diam: 0.38, tilt: 0.18 },
    { r: 0.34, y: 0.12, ang: 0.78, diam: 0.36, tilt: 0.62 },
    { r: 0.36, y: 0.1, ang: 1.92, diam: 0.37, tilt: 0.66 },
    { r: 0.35, y: 0.11, ang: 3.38, diam: 0.36, tilt: 0.64 },
    { r: 0.37, y: 0.09, ang: 4.88, diam: 0.37, tilt: 0.66 },
    { r: 0.48, y: -0.02, ang: 3.05, diam: 0.34, tilt: 0.86 },
  ];

  hydraSpecs.forEach((hs, hIdx) => {
    const a = hs.ang + (rand() - 0.5) * 0.25;
    const center = new THREE.Vector3(Math.cos(a) * hs.r, hs.y, Math.sin(a) * hs.r);
    const root = new THREE.Vector3(Math.cos(a) * 0.04, -0.34, Math.sin(a) * 0.04);
    const mid = new THREE.Vector3(center.x * 0.5, -0.14, center.z * 0.5);
    appendTaperedLimb(stems, [root, mid, center], 0.015, 0.008, 3, 4, 1.0, 1.0, stemBaseRGB, stemTipRGB, false);

    const aim = new THREE.Vector3(
      Math.cos(a) * Math.sin(hs.tilt),
      Math.cos(hs.tilt),
      Math.sin(a) * Math.sin(hs.tilt),
    ).normalize();

    append3DPhotorealisticHydrangea(
      floral,
      center,
      aim,
      hs.diam * (0.94 + rand() * 0.12),
      hIdx * 1.3 + rand(),
      coolBlueTintRGB,
    );
  });

  // 4. 8 Feathery 3D Crossed Baby's Breath (Gypsophila) & Rosebud Sprays weaving above & around the clump!
  for (let b = 0; b < 8; b++) {
    const ba = (b * Math.PI * 2) / 8 + 0.35 + (rand() - 0.5) * 0.3;
    const isTall = b % 2 === 0;
    const r0 = isTall ? 0.1 + rand() * 0.1 : 0.24 + rand() * 0.1;
    const y0 = isTall ? 0.04 : -0.08;
    const origin = new THREE.Vector3(Math.cos(ba) * r0, y0, Math.sin(ba) * r0);
    const growDir = new THREE.Vector3(
      Math.cos(ba) * (isTall ? 0.52 : 0.84),
      isTall ? 0.85 : 0.54,
      Math.sin(ba) * (isTall ? 0.52 : 0.84),
    ).normalize();

    // Crossed pair at 65° roll difference -> real 3D airy spray from every view
    for (let c = 0; c < 2; c++) {
      appendCurvedBotanicalSprig(
        floral,
        origin,
        growDir,
        _upY,
        0.42 + rand() * 0.08,
        0.46 + rand() * 0.08,
        0.06,
        0.02,
        0.05,
        c === 0 ? -0.55 : 0.55,
        FLORAL_UV.BABYS_BREATH,
        (b + c) % 2 === 1,
        pureWhiteRGB,
        clumpCenter,
        0.58,
        3,
        3,
      );
    }
  }

  return {
    images: [
      { name: "floral-atlas-color", path: path.join(PROCESSED_DIR, "floral-atlas-color.png"), mimeType: "image/png", repeat: false },
      { name: "floral-atlas-normal", path: path.join(PROCESSED_DIR, "floral-atlas-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "floral-atlas-mr", path: path.join(PROCESSED_DIR, "floral-atlas-mr.jpg"), mimeType: "image/jpeg", repeat: false },
    ],
    meshes: [
      {
        name: "Stems",
        part: stems,
        material: {
          name: "BotanicalStemPBR",
          doubleSided: false,
          roughnessFactor: 0.68,
          metallicFactor: 0.0,
        },
      },
      {
        name: "Floral",
        part: floral,
        material: {
          name: "FloralSpecimenAtlasPBR",
          doubleSided: true,
          alphaMode: "MASK",
          alphaCutoff: 0.4,
          baseColorTex: 0,
          normalTex: 1,
          normalScale: 0.5,
          mrTex: 2,
          aoStrength: 0.3,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
    ],
  };
}

// ============================================================================
// 3. PHOTOREALISTIC 3D SUSPENDED CEILING FLORAL CLOUD (.glb)
// ============================================================================

function buildPhotorealistic3DCeilingCloud(seed) {
  const rand = mulberry32(seed);
  const floral = createPart();
  const garlands = createPart();

  const pureWhiteRGB = hexToLinearRGB("#ffffff");
  const warmIvoryRGB = hexToLinearRGB("#fffdf9");
  const cloudCenter = new THREE.Vector3(0, 0.05, 0);

  // 1. Billowing Cloud Mound of 10 3D Roses & 9 3D Pastel-Blue Hydrangeas (facing downward & outward!)
  const cloudNodes = [
    { x: 0.0, y: -0.15, z: 0.0, dx: 0.0, dy: -1.0, dz: 0.04, kind: "rose", d: 0.42 },
    { x: -0.44, y: -0.08, z: 0.22, dx: -0.42, dy: -0.84, dz: 0.34, kind: "hydra", d: 0.48 },
    { x: 0.46, y: -0.08, z: -0.2, dx: 0.42, dy: -0.84, dz: -0.34, kind: "hydra", d: 0.48 },
    { x: 0.36, y: -0.1, z: 0.32, dx: 0.4, dy: -0.8, dz: 0.44, kind: "rose", d: 0.38 },
    { x: -0.36, y: -0.1, z: -0.32, dx: -0.4, dy: -0.8, dz: -0.44, kind: "rose", d: 0.38 },
    { x: -0.8, y: 0.02, z: -0.06, dx: -0.8, dy: -0.55, dz: -0.1, kind: "rose", d: 0.36 },
    { x: 0.8, y: 0.02, z: 0.06, dx: 0.8, dy: -0.55, dz: 0.1, kind: "rose", d: 0.36 },
    { x: -0.7, y: 0.06, z: 0.32, dx: -0.72, dy: -0.48, dz: 0.44, kind: "hydra", d: 0.44 },
    { x: 0.7, y: 0.06, z: -0.32, dx: 0.72, dy: -0.48, dz: -0.44, kind: "hydra", d: 0.44 },
    { x: 0.06, y: 0.04, z: 0.56, dx: 0.1, dy: -0.62, dz: 0.78, kind: "hydra", d: 0.46 },
    { x: -0.06, y: 0.04, z: -0.56, dx: -0.1, dy: -0.62, dz: -0.78, kind: "hydra", d: 0.46 },
    { x: -1.06, y: 0.1, z: 0.08, dx: -0.9, dy: -0.35, dz: 0.15, kind: "hydra", d: 0.4 },
    { x: 1.06, y: 0.1, z: -0.08, dx: 0.9, dy: -0.35, dz: -0.15, kind: "hydra", d: 0.4 },
    { x: -0.26, y: 0.18, z: 0.18, dx: -0.35, dy: 0.85, dz: 0.35, kind: "rose", d: 0.36 },
    { x: 0.26, y: 0.18, z: -0.18, dx: 0.35, dy: 0.85, dz: -0.35, kind: "rose", d: 0.36 },
    { x: -0.6, y: 0.14, z: -0.24, dx: -0.68, dy: 0.65, dz: -0.32, kind: "rose", d: 0.35 },
    { x: 0.6, y: 0.14, z: 0.24, dx: 0.68, dy: 0.65, dz: 0.32, kind: "rose", d: 0.35 },
  ];

  cloudNodes.forEach((cn, idx) => {
    const pos = new THREE.Vector3(cn.x, cn.y, cn.z);
    const dir = new THREE.Vector3(cn.dx, cn.dy, cn.dz).normalize();
    if (cn.kind === "rose") {
      append3DPhotorealisticRose(floral, pos, dir, cn.d, idx * 1.15, warmIvoryRGB);
    } else {
      append3DPhotorealisticHydrangea(floral, pos, dir, cn.d, idx * 0.95, pureWhiteRGB);
    }
  });

  // 2. Feathery Baby's Breath & Serrated Rose Foliage framing lateral cloud edges
  for (let s = 0; s < 12; s++) {
    const sa = (s * Math.PI * 2) / 12 + 0.2;
    const origin = new THREE.Vector3(Math.cos(sa) * 0.58, -0.02, Math.sin(sa) * 0.42);
    const dir = new THREE.Vector3(Math.cos(sa) * 0.9, -0.28 + (s % 2) * 0.35, Math.sin(sa) * 0.9).normalize();

    appendCurvedBotanicalSprig(
      floral,
      origin,
      dir,
      _upY,
      0.46,
      0.52,
      0.08,
      0.03,
      0.04,
      (rand() - 0.5) * 0.7,
      s % 3 === 0 ? FLORAL_UV.ROSE_LEAF_STEM : FLORAL_UV.BABYS_BREATH,
      s % 2 === 1,
      pureWhiteRGB,
      cloudCenter,
      0.62,
      3,
      3,
    );
  }

  // 3. 8 Graceful Weeping 3D Wisteria / Cherry Floral Racemes pinned directly under the cloud!
  const racemeAnchors = [
    [-0.74, -0.06, 0.14, 0.88],
    [-0.3, -0.12, -0.26, 1.02],
    [0.04, -0.14, 0.24, 1.12],
    [0.36, -0.1, -0.18, 0.96],
    [0.76, -0.06, -0.12, 0.84],
    [-0.54, -0.08, -0.34, 0.78],
    [0.54, -0.08, 0.34, 0.8],
    [-0.08, -0.12, -0.44, 0.9],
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
    );
  });

  return {
    images: [
      { name: "floral-atlas-color", path: path.join(PROCESSED_DIR, "floral-atlas-color.png"), mimeType: "image/png", repeat: false },
      { name: "floral-atlas-normal", path: path.join(PROCESSED_DIR, "floral-atlas-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "floral-atlas-mr", path: path.join(PROCESSED_DIR, "floral-atlas-mr.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "tree-atlas-color", path: path.join(PROCESSED_DIR, "tree-atlas-color.png"), mimeType: "image/png", repeat: false },
      { name: "tree-atlas-normal", path: path.join(PROCESSED_DIR, "tree-atlas-normal.jpg"), mimeType: "image/jpeg", repeat: false },
      { name: "tree-atlas-mr", path: path.join(PROCESSED_DIR, "tree-atlas-mr.jpg"), mimeType: "image/jpeg", repeat: false },
    ],
    meshes: [
      {
        name: "CloudBody",
        part: floral,
        material: {
          name: "CloudSpecimenAtlasPBR",
          doubleSided: true,
          alphaMode: "MASK",
          alphaCutoff: 0.4,
          baseColorTex: 0,
          normalTex: 1,
          normalScale: 0.5,
          mrTex: 2,
          aoStrength: 0.3,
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
          alphaCutoff: 0.4,
          baseColorTex: 3,
          normalTex: 4,
          normalScale: 0.5,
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
    const colArr = new Float32Array(part.colors);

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
      componentType: 5126,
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

fs.mkdirSync(OUT_DIR, { recursive: true });

writeEmbeddedPBRGLB(path.join(OUT_DIR, "blossom-tree-a.glb"), buildPhotorealistic3DTree(20261220, 1));
writeEmbeddedPBRGLB(path.join(OUT_DIR, "blossom-tree-b.glb"), buildPhotorealistic3DTree(20269917, -1));
writeEmbeddedPBRGLB(path.join(OUT_DIR, "floral-clump-a.glb"), buildPhotorealistic3DFlowerClump(42088));
writeEmbeddedPBRGLB(path.join(OUT_DIR, "floral-clump-b.glb"), buildPhotorealistic3DFlowerClump(88531));
writeEmbeddedPBRGLB(path.join(OUT_DIR, "ceiling-floral-cloud.glb"), buildPhotorealistic3DCeilingCloud(77301));
