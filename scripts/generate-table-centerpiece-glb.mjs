/**
 * Generates `public/models/table-centerpiece.glb`:
 * High-detail 3D luxury white-ivory bridal centerpiece matching the banquet reference:
 *  - `WhiteRoses`: Sculpted 3D ivory/cream/pearl-white roses, buds & airy Baby's Breath (Gypsophila) clusters
 *  - `IvyLeaves`: Sculpted 3D rose leaves, calyx sepals & cascading trailing ivy vines hanging down the vase
 *  - `GoldLeaves`: Metallic champagne-gold accent leaves nestled inside the white floral dome
 *  - `VaseStems`: Bundled emerald floral stems visible inside the clear crystal trumpet vase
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
const _stamenBaseRGB = hexToLinearRGB("#ebd298");
const _stamenTipRGB = hexToLinearRGB("#fff2c2");

function appendTaperedLimb(
  part,
  points,
  rStart,
  rEnd,
  tubularSegs,
  radialSegs,
  colBase,
  colTip,
) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const baseVertex = part.positions.length / 3;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);
    const radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.85));
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const ringCol = lerpRGB(colBase, colTip, t);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      n.set(
        cosT * N.x + sinT * B.x,
        cosT * N.y + sinT * B.y,
        cosT * N.z + sinT * B.z,
      ).normalize();

      part.positions.push(p.x + n.x * radius, p.y + n.y * radius, p.z + n.z * radius);
      part.normals.push(n.x, n.y, n.z);
      part.uvs.push(u, t);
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
    const ty = iy / segY;
    const wEnv = isBud
      ? 0.24 + 0.76 * Math.sin(Math.pow(ty, 0.72) * Math.PI * 0.94)
      : ty < 0.001
        ? 0.22
        : 0.22 + 0.78 * Math.pow(Math.sin(ty * Math.PI * 0.78), 0.62);

    const rowRGB = lerpRGB(colBaseRGB, colTipRGB, Math.pow(ty, 0.82));

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const nx = tx * 2 - 1;
      const topCornerDrop = isBud ? nx * nx * 0.08 * ty : nx * nx * 0.14 * Math.pow(ty, 1.45);
      const tLen = Math.max(0, ty - topCornerDrop);
      const s = tLen * petalH;

      const tiltAtT = openTilt * (0.52 + 0.52 * ty);
      const lipFactor = Math.pow(Math.max(0, ty - 0.5) / 0.5, 1.75);
      const budPinch = isBud ? -Math.pow(ty, 2.2) * petalW * 0.34 : 0;
      const cupInward = -nx * nx * cupDepth * petalW * Math.sin(ty * Math.PI * 0.88);
      const spiralOff = nx * spiralSkew * petalW * 0.16 * ty;
      const ruffle = isBud
        ? 0
        : Math.sin(nx * Math.PI * 1.45 + rufflePhase) * 0.024 * petalW * Math.pow(ty, 1.4);

      const rOut =
        rBase + s * Math.sin(tiltAtT) + lipFactor * lipCurl * petalH + cupInward + spiralOff + ruffle + budPinch;
      const yUp =
        s * Math.cos(tiltAtT) - Math.pow(Math.max(0, ty - 0.62) / 0.38, 2.0) * Math.max(0, lipCurl) * petalH * 0.4;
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

  // Analytical smooth surface normals aligned with CCW front-face winding (_rU x _rV)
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

      if (!isBud) {
        _rNorm.lerp(bY, 0.36).lerp(_upY, 0.16).normalize();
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

function appendSculptedRoseCalyx(leafPart, center, bX, bY, bZ, radius, sepalLen, budHugMode, spin, rand) {
  const baseGreen = hexToLinearRGB("#538436");
  const tipGreen = hexToLinearRGB("#72a64c");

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

    leafPart.indices.push(bV + 0, bV + 1, bV + 3, bV + 0, bV + 3, bV + 2, bV + 2, bV + 3, bV + 4);
  }
}

const MULTI_COLOR_ROSE_PALETTE = [
  // 0: Luminous Pastel Sky-Blue Wedding Rose (ties directly into the baby-blue chair chiffon!)
  {
    heartBase: hexToLinearRGB("#5caef8"),
    heartTip: hexToLinearRGB("#bce2ff"),
    midBase: hexToLinearRGB("#8eccff"),
    midTip: hexToLinearRGB("#e3f4ff"),
    outerBase: hexToLinearRGB("#b8e2ff"),
    outerTip: hexToLinearRGB("#f5fbff"),
  },
  // 1: Bright Romantic Candy-Blush Pink Garden Rose
  {
    heartBase: hexToLinearRGB("#f56ea6"),
    heartTip: hexToLinearRGB("#ffbad6"),
    midBase: hexToLinearRGB("#ff99c4"),
    midTip: hexToLinearRGB("#ffe0ee"),
    outerBase: hexToLinearRGB("#ffc2dc"),
    outerTip: hexToLinearRGB("#fff5f9"),
  },
  // 2: Bright Warm Peach-Apricot Champagne Rose
  {
    heartBase: hexToLinearRGB("#fa9666"),
    heartTip: hexToLinearRGB("#ffd0b0"),
    midBase: hexToLinearRGB("#ffb892"),
    midTip: hexToLinearRGB("#ffece0"),
    outerBase: hexToLinearRGB("#ffd4ba"),
    outerTip: hexToLinearRGB("#fff8f2"),
  },
  // 3: Luminous Lavender-Lilac Rose
  {
    heartBase: hexToLinearRGB("#9d7ef5"),
    heartTip: hexToLinearRGB("#d4c4ff"),
    midBase: hexToLinearRGB("#bca6fc"),
    midTip: hexToLinearRGB("#eee8ff"),
    outerBase: hexToLinearRGB("#d6c8ff"),
    outerTip: hexToLinearRGB("#faf8ff"),
  },
  // 4: Bright Sunny Butter-Cream / Warm Gold-Ivory Rose
  {
    heartBase: hexToLinearRGB("#f7cc68"),
    heartTip: hexToLinearRGB("#ffebb8"),
    midBase: hexToLinearRGB("#ffe094"),
    midTip: hexToLinearRGB("#fff8e0"),
    outerBase: hexToLinearRGB("#ffefc0"),
    outerTip: hexToLinearRGB("#fffef5"),
  },
  // 5: Pure Luminous Bridal Snow-White Rose with Whisper Pearl-Cream Heart
  {
    heartBase: hexToLinearRGB("#f7edd8"),
    heartTip: hexToLinearRGB("#ffffff"),
    midBase: hexToLinearRGB("#fffcf5"),
    midTip: hexToLinearRGB("#ffffff"),
    outerBase: hexToLinearRGB("#ffffff"),
    outerTip: hexToLinearRGB("#ffffff"),
  },
];

function appendSculpted3DRose(rosePart, leafPart, center, aimDir, diameter, stage, rand, paletteSpec) {
  _rY.copy(aimDir).normalize();
  _rX.crossVectors(_upY, _rY);
  if (_rX.lengthSq() < 1e-5) _rX.crossVectors(_upZ, _rY);
  _rX.normalize();
  _rZ.crossVectors(_rX, _rY).normalize();

  const rad = diameter * 0.5;
  const spin0 = rand() * Math.PI * 2;
  const { heartBase, heartTip, midBase, midTip, outerBase, outerTip } = paletteSpec;

  appendSculptedRoseCalyx(leafPart, center, _rX, _rY, _rZ, rad * 0.24, rad * 0.4, false, spin0, rand);

  const rings =
    stage === "half"
      ? [
          { count: 5, rBase: rad * 0.07, h: rad * 0.76, w: rad * 0.64, tilt: 0.18, cup: 0.32, curl: 0.06, skew: 0.68, cB: heartBase, cT: heartTip, sx: 3, sy: 2, aOff: spin0 },
          { count: 6, rBase: rad * 0.15, h: rad * 0.9, w: rad * 0.86, tilt: 0.34, cup: 0.3, curl: 0.16, skew: 0.45, cB: midBase, cT: midTip, sx: 3, sy: 3, aOff: spin0 + 0.55 },
          { count: 6, rBase: rad * 0.23, h: rad * 0.96, w: rad * 0.98, tilt: 0.52, cup: 0.28, curl: 0.24, skew: 0.26, cB: outerBase, cT: outerTip, sx: 4, sy: 3, aOff: spin0 + 1.12 },
        ]
      : [
          { count: 5, rBase: rad * 0.08, h: rad * 0.64, w: rad * 0.58, tilt: 0.2, cup: 0.3, curl: 0.06, skew: 0.72, cB: heartBase, cT: heartTip, sx: 3, sy: 2, aOff: spin0 },
          { count: 6, rBase: rad * 0.16, h: rad * 0.82, w: rad * 0.8, tilt: 0.4, cup: 0.28, curl: 0.16, skew: 0.48, cB: midBase, cT: midTip, sx: 3, sy: 3, aOff: spin0 + 0.52 },
          { count: 7, rBase: rad * 0.24, h: rad * 0.94, w: rad * 0.96, tilt: 0.62, cup: 0.26, curl: 0.24, skew: 0.28, cB: midBase, cT: outerTip, sx: 4, sy: 3, aOff: spin0 + 1.04 },
          { count: 8, rBase: rad * 0.3, h: rad * 1.02, w: rad * 1.08, tilt: 0.84, cup: 0.22, curl: 0.28, skew: 0.16, cB: outerBase, cT: outerTip, sx: 4, sy: 3, aOff: spin0 + 1.56 },
        ];

  rings.forEach((ring, rIdx) => {
    for (let p = 0; p < ring.count; p++) {
      const azim = ring.aOff + (p * Math.PI * 2) / ring.count + (rand() - 0.5) * 0.16;
      const ringCenter = center.clone().addScaledVector(_rY, (rings.length - 1 - rIdx) * rad * 0.028);
      appendSculptedRosePetal(
        rosePart,
        ringCenter,
        _rX,
        _rY,
        _rZ,
        azim,
        ring.rBase,
        ring.h * (0.94 + rand() * 0.12),
        ring.w * (0.94 + rand() * 0.12),
        ring.tilt + (rand() - 0.5) * 0.08,
        ring.cup,
        ring.curl,
        ring.skew,
        azim * 2.3 + rIdx,
        ring.cB,
        ring.cT,
        ring.sx,
        ring.sy,
        false,
      );
    }
  });

  if (stage === "full") {
    const sCount = 5;
    const sH = rad * 0.24;
    const sR = rad * 0.11;
    const sW = rad * 0.028;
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
        [p0, _stamenBaseRGB],
        [p1, _stamenTipRGB],
        [p2, _stamenTipRGB],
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
      rosePart,
      center,
      _rX,
      _rY,
      _rZ,
      azim,
      budR * (0.28 + (p % 2) * 0.1),
      budHeight * (0.94 + (p % 2) * 0.08),
      budHeight * 0.62,
      p >= 3 ? 0.14 : 0.06,
      0.34,
      p >= 3 ? 0.08 : -0.06,
      0.55,
      azim,
      paletteSpec.midBase,
      paletteSpec.outerTip,
      2,
      2,
      true,
    );
  }
}

/**
 * Sculpts airy Baby's Breath (Gypsophila) micro-floret puffs around the roses.
 */
function appendBabysBreathCloud(rosePart, origin, spreadRadius, floretCount, rand) {
  const puffColors = [
    hexToLinearRGB("#ffffff"),
    hexToLinearRGB("#bce2ff"),
    hexToLinearRGB("#ffd6e6"),
    hexToLinearRGB("#fff4cf"),
    hexToLinearRGB("#dfd2ff"),
  ];

  for (let i = 0; i < floretCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(1 - rand() * 0.85);
    const r = spreadRadius * (0.35 + rand() * 0.65);
    const fx = origin.x + Math.sin(phi) * Math.cos(theta) * r;
    const fy = origin.y + Math.cos(phi) * r * 0.75;
    const fz = origin.z + Math.sin(phi) * Math.sin(theta) * r;

    const floretR = 0.012 + rand() * 0.009;
    const spin = rand() * Math.PI * 2;
    const tiltX = (rand() - 0.5) * 1.2;
    const tiltZ = (rand() - 0.5) * 1.2;

    const bCenter = new THREE.Vector3(fx, fy, fz);
    const up = new THREE.Vector3(tiltX, 1, tiltZ).normalize();
    const uAxis = new THREE.Vector3().crossVectors(_upY, up);
    if (uAxis.lengthSq() < 1e-4) uAxis.set(1, 0, 0);
    uAxis.normalize();
    const vAxis = new THREE.Vector3().crossVectors(up, uAxis).normalize();

    const col = puffColors[i % puffColors.length];
    const baseIdx = rosePart.positions.length / 3;
    rosePart.positions.push(bCenter.x, bCenter.y, bCenter.z);
    rosePart.normals.push(up.x, up.y, up.z);
    rosePart.uvs.push(0.5, 0.5);
    rosePart.colors.push(col[0], col[1], col[2]);

    // 5-pointed tiny open floret star/cup
    const petals = 5;
    for (let k = 0; k < petals; k++) {
      const a0 = spin + (k * Math.PI * 2) / petals;
      const a1 = a0 - 0.34;
      const a2 = a0 + 0.34;
      const p1 = bCenter
        .clone()
        .addScaledVector(uAxis, Math.cos(a1) * floretR)
        .addScaledVector(vAxis, Math.sin(a1) * floretR)
        .addScaledVector(up, floretR * 0.35);
      const p2 = bCenter
        .clone()
        .addScaledVector(uAxis, Math.cos(a2) * floretR)
        .addScaledVector(vAxis, Math.sin(a2) * floretR)
        .addScaledVector(up, floretR * 0.35);

      const pIdx = rosePart.positions.length / 3;
      [p1, p2].forEach((pt) => {
        rosePart.positions.push(pt.x, pt.y, pt.z);
        rosePart.normals.push(up.x, up.y, up.z);
        rosePart.uvs.push(0.5, 0.85);
        rosePart.colors.push(col[0], col[1], col[2]);
      });
      rosePart.indices.push(baseIdx, pIdx, pIdx + 1);
    }
  }
}

function appendSculpted3DLeaf(leafPart, basePos, growDir, length, width, archDrop, vFold, rollAngle, leafRGB) {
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

  pushV(0, 0, 0, 0.5, 0.03, 0, 0.98, -0.18, 0.9);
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

function buildTableCenterpieceGLB(seed) {
  const rand = mulberry32(seed);
  const roses = createPart();
  const ivyLeaves = createPart();
  const goldLeaves = createPart();
  const stems = createPart();

  // Local origin (0, 0, 0) sits right inside the flared lip of the 0.66m Crystal Trumpet Vase
  // 1. 22 Sculpted Multi-Color Pastel Wedding Roses & Buds (Sky-Blue, Blush, Peach, Lavender, Butter-Cream & Pearl-White)
  const roseNodes = [
    // Upper crown
    { r: 0.0, y: 0.255, ang: 0.2, diam: 0.158, tilt: 0.06, kind: "full", pal: 1 }, // Blush Pink centerpiece crown
    { r: 0.095, y: 0.212, ang: 0.85, diam: 0.148, tilt: 0.34, kind: "full", pal: 0 }, // Sky Blue
    { r: 0.095, y: 0.208, ang: 2.45, diam: 0.145, tilt: 0.35, kind: "full", pal: 2 }, // Peach Apricot
    { r: 0.095, y: 0.214, ang: 4.05, diam: 0.146, tilt: 0.34, kind: "full", pal: 3 }, // Lavender
    { r: 0.095, y: 0.21, ang: 5.55, diam: 0.144, tilt: 0.33, kind: "full", pal: 4 }, // Butter Cream
    // Mid ring
    { r: 0.168, y: 0.132, ang: 0.05, diam: 0.14, tilt: 0.68, kind: "full", pal: 5 }, // Pearl White
    { r: 0.17, y: 0.126, ang: 1.1, diam: 0.138, tilt: 0.72, kind: "full", pal: 1 }, // Blush Pink
    { r: 0.166, y: 0.135, ang: 2.15, diam: 0.14, tilt: 0.68, kind: "full", pal: 0 }, // Sky Blue
    { r: 0.172, y: 0.122, ang: 3.2, diam: 0.136, tilt: 0.74, kind: "half", pal: 4 }, // Butter Cream
    { r: 0.168, y: 0.132, ang: 4.25, diam: 0.14, tilt: 0.68, kind: "full", pal: 2 }, // Peach Apricot
    { r: 0.168, y: 0.128, ang: 5.3, diam: 0.138, tilt: 0.7, kind: "full", pal: 3 }, // Lavender
    // Lower collar spilling gracefully over the crystal vase rim
    { r: 0.198, y: 0.048, ang: 0.55, diam: 0.132, tilt: 0.98, kind: "full", pal: 2 }, // Peach
    { r: 0.2, y: 0.042, ang: 1.6, diam: 0.13, tilt: 1.02, kind: "half", pal: 3 }, // Lavender
    { r: 0.196, y: 0.05, ang: 2.65, diam: 0.132, tilt: 0.96, kind: "full", pal: 1 }, // Blush Pink
    { r: 0.2, y: 0.044, ang: 3.7, diam: 0.13, tilt: 1.02, kind: "full", pal: 0 }, // Sky Blue
    { r: 0.198, y: 0.048, ang: 4.75, diam: 0.132, tilt: 0.98, kind: "half", pal: 5 }, // Pearl White
    { r: 0.196, y: 0.046, ang: 5.8, diam: 0.13, tilt: 0.98, kind: "full", pal: 4 }, // Butter Cream
    // Rising graceful pastel rosebuds
    { r: 0.125, y: 0.28, ang: 1.65, diam: 0.074, tilt: 0.24, kind: "bud", pal: 0 },
    { r: 0.13, y: 0.272, ang: 3.35, diam: 0.074, tilt: 0.26, kind: "bud", pal: 1 },
    { r: 0.128, y: 0.276, ang: 4.95, diam: 0.072, tilt: 0.25, kind: "bud", pal: 2 },
    { r: 0.18, y: 0.192, ang: 5.95, diam: 0.07, tilt: 0.56, kind: "bud", pal: 3 },
    { r: 0.182, y: 0.188, ang: 2.55, diam: 0.07, tilt: 0.58, kind: "bud", pal: 4 },
  ];

  roseNodes.forEach((rn) => {
    const a = rn.ang + (rand() - 0.5) * 0.15;
    const pos = new THREE.Vector3(Math.cos(a) * rn.r, rn.y, Math.sin(a) * rn.r);
    const aim = new THREE.Vector3(
      Math.cos(a) * Math.sin(rn.tilt),
      Math.cos(rn.tilt),
      Math.sin(a) * Math.sin(rn.tilt),
    ).normalize();
    const spec = MULTI_COLOR_ROSE_PALETTE[rn.pal % MULTI_COLOR_ROSE_PALETTE.length];
    if (rn.kind === "bud") {
      appendSculpted3DRoseBud(roses, ivyLeaves, pos, aim, rn.diam, rand, spec);
    } else {
      appendSculpted3DRose(roses, ivyLeaves, pos, aim, rn.diam, rn.kind, rand, spec);
    }
  });

  // 2. Airy Baby's Breath (Gypsophila) halos tucked among the white roses
  for (let b = 0; b < 7; b++) {
    const ang = (b * Math.PI * 2) / 7 + 0.35;
    const rr = b === 0 ? 0.04 : 0.145;
    const yy = b === 0 ? 0.24 : 0.11 + (b % 2) * 0.05;
    appendBabysBreathCloud(
      roses,
      new THREE.Vector3(Math.cos(ang) * rr, yy, Math.sin(ang) * rr),
      0.085,
      14,
      rand,
    );
  }

  // 3. Fresh Emerald Collar Leaves around the rim + 6 Cascading Trailing Ivy Vines down the vase!
  const collarLeafRGB = hexToLinearRGB("#ecf8e0");
  const ivyLeafRGB = hexToLinearRGB("#dff2cc");

  for (let l = 0; l < 16; l++) {
    const la = (l * Math.PI * 2) / 16 + (rand() - 0.5) * 0.15;
    const origin = new THREE.Vector3(Math.cos(la) * 0.135, 0.02 + (l % 3) * 0.035, Math.sin(la) * 0.135);
    const dir = new THREE.Vector3(Math.cos(la) * 0.92, -0.18 + (l % 2) * 0.28, Math.sin(la) * 0.92).normalize();
    const len = 0.095 + rand() * 0.035;
    appendSculpted3DLeaf(
      ivyLeaves,
      origin,
      dir,
      len,
      len * 0.65,
      len * 0.26,
      len * 0.12,
      (rand() - 0.5) * 0.35,
      collarLeafRGB,
    );
  }

  // Cascading Trailing Ivy Vines hanging cleanly outside the crystal trumpet vase (0.28m - 0.50m drops)
  const vineBaseRGB = hexToLinearRGB("#3c6b28");
  const vineTipRGB = hexToLinearRGB("#5a8c3c");
  const vineAngles = [0.25, 1.35, 2.38, 3.48, 4.55, 5.52];
  vineAngles.forEach((va, vIdx) => {
    const dropLen = 0.34 + (vIdx % 3) * 0.08;
    const rRim = 0.165;
    const p0 = new THREE.Vector3(Math.cos(va) * 0.12, 0.03, Math.sin(va) * 0.12);
    const p1 = new THREE.Vector3(Math.cos(va) * rRim, -0.02, Math.sin(va) * rRim);
    const p2 = new THREE.Vector3(
      Math.cos(va + 0.08) * (rRim + 0.015),
      -dropLen * 0.48,
      Math.sin(va + 0.08) * (rRim + 0.015),
    );
    const p3 = new THREE.Vector3(
      Math.cos(va - 0.06) * (rRim - 0.02),
      -dropLen,
      Math.sin(va - 0.06) * (rRim - 0.02),
    );
    const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
    appendTaperedLimb(stems, [p0, p1, p2, p3], 0.0045, 0.002, 8, 4, vineBaseRGB, vineTipRGB);

    const leafCount = 7;
    for (let k = 1; k <= leafCount; k++) {
      const t = k / (leafCount + 0.4);
      const pt = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      const side = k % 2 === 0 ? 1 : -1;
      const outDir = new THREE.Vector3(Math.cos(va), 0, Math.sin(va));
      const tanSide = new THREE.Vector3(-Math.sin(va), 0, Math.cos(va)).multiplyScalar(side * 0.65);
      const lDir = tangent.clone().multiplyScalar(0.55).addScaledVector(outDir, 0.55).add(tanSide).normalize();
      const lSize = (0.068 - t * 0.024) * (0.9 + rand() * 0.2);
      appendSculpted3DLeaf(
        ivyLeaves,
        pt,
        lDir,
        lSize,
        lSize * 0.78,
        lSize * 0.24,
        lSize * 0.12,
        side * 0.25,
        ivyLeafRGB,
      );
    }
  });

  // 4. Metallic Champagne-Gold Accent Leaves (iconic gold foliage inside the white rose dome!)
  const goldLeafRGB = hexToLinearRGB("#ffffff");
  const goldSpecs = [
    { r: 0.11, y: 0.185, ang: 0.55, pitch: 0.35, len: 0.095 },
    { r: 0.12, y: 0.175, ang: 2.15, pitch: 0.42, len: 0.092 },
    { r: 0.11, y: 0.18, ang: 3.75, pitch: 0.38, len: 0.095 },
    { r: 0.12, y: 0.17, ang: 5.15, pitch: 0.44, len: 0.09 },
    { r: 0.165, y: 0.095, ang: 1.05, pitch: 0.78, len: 0.105 },
    { r: 0.168, y: 0.09, ang: 2.75, pitch: 0.82, len: 0.1 },
    { r: 0.165, y: 0.095, ang: 4.4, pitch: 0.76, len: 0.105 },
    { r: 0.17, y: 0.088, ang: 5.95, pitch: 0.84, len: 0.098 },
  ];
  goldSpecs.forEach((gs) => {
    const dir = new THREE.Vector3(
      Math.cos(gs.ang) * Math.sin(gs.pitch),
      Math.cos(gs.pitch),
      Math.sin(gs.ang) * Math.sin(gs.pitch),
    ).normalize();
    const base = new THREE.Vector3(Math.cos(gs.ang) * gs.r, gs.y, Math.sin(gs.ang) * gs.r);
    appendSculpted3DLeaf(
      goldLeaves,
      base,
      dir,
      gs.len,
      gs.len * 0.62,
      gs.len * 0.22,
      gs.len * 0.15,
      (rand() - 0.5) * 0.45,
      goldLeafRGB,
    );
  });

  // 5. Hand-tied Bundled Green Stems inside the Crystal Trumpet Vase (local y = +0.05 down to -0.58)
  // Crosses smoothly at the narrow waist y_local = -0.42 (r <= 0.022m) so stems never clip the vase wall!
  const stemBase = hexToLinearRGB("#3b6d29");
  const stemTip = hexToLinearRGB("#609641");
  const stemCount = 12;
  for (let s = 0; s < stemCount; s++) {
    const aTop = (s * Math.PI * 2) / stemCount + (rand() - 0.5) * 0.22;
    const rTop = 0.032 + (s % 3) * 0.018;
    // Slight helical spiral twist at the waist like a real hand-tied florist bouquet
    const aWaist = aTop + 0.75;
    const rWaist = 0.008 + (s % 2) * 0.008;
    const aBot = aWaist + 0.55;
    const rBot = 0.014 + (s % 3) * 0.007;

    const topPt = new THREE.Vector3(Math.cos(aTop) * rTop, 0.05, Math.sin(aTop) * rTop);
    const waistPt = new THREE.Vector3(Math.cos(aWaist) * rWaist, -0.41, Math.sin(aWaist) * rWaist);
    const botPt = new THREE.Vector3(Math.cos(aBot) * rBot, -0.57 + (s % 3) * 0.015, Math.sin(aBot) * rBot);
    appendTaperedLimb(stems, [topPt, waistPt, botPt], 0.0046, 0.0038, 6, 4, stemTip, stemBase);
  }

  return {
    images: [
      { name: "rose-petal-color", path: path.join(PROCESSED_DIR, "rose-petal-color.jpg"), mimeType: "image/jpeg" },
      { name: "rose-petal-normal", path: path.join(PROCESSED_DIR, "rose-petal-normal.jpg"), mimeType: "image/jpeg" },
      { name: "rose-petal-mr", path: path.join(PROCESSED_DIR, "rose-petal-mr.jpg"), mimeType: "image/jpeg" },
      { name: "rose-leaf-color", path: path.join(PROCESSED_DIR, "rose-leaf-color.jpg"), mimeType: "image/jpeg" },
      { name: "rose-leaf-normal", path: path.join(PROCESSED_DIR, "rose-leaf-normal.jpg"), mimeType: "image/jpeg" },
      { name: "rose-leaf-mr", path: path.join(PROCESSED_DIR, "rose-leaf-mr.jpg"), mimeType: "image/jpeg" },
    ],
    meshes: [
      {
        name: "WhiteRoses",
        part: roses,
        material: {
          name: "TableWhiteRosePBR",
          doubleSided: true,
          baseColorTex: 0,
          normalTex: 1,
          normalScale: 0.45,
          mrTex: 2,
          aoStrength: 0.3,
          roughnessFactor: 1.0,
          metallicFactor: 0.0,
        },
      },
      {
        name: "IvyLeaves",
        part: ivyLeaves,
        material: {
          name: "TableIvyLeafPBR",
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
      {
        name: "GoldLeaves",
        part: goldLeaves,
        material: {
          name: "TableGoldLeafPBR",
          doubleSided: true,
          baseColorFactor: [0.92, 0.76, 0.38, 1.0],
          normalTex: 4,
          normalScale: 0.45,
          roughnessFactor: 0.24,
          metallicFactor: 0.92,
        },
      },
      {
        name: "VaseStems",
        part: stems,
        material: {
          name: "TableVaseStemPBR",
          doubleSided: false,
          roughnessFactor: 0.6,
          metallicFactor: 0.0,
        },
      },
    ],
  };
}

function padBuffer4(buf, padByte) {
  const rem = buf.length % 4;
  return rem === 0 ? buf : Buffer.concat([buf, Buffer.alloc(4 - rem, padByte)]);
}

function writeEmbeddedPBRGLB(filePath, assetSpec) {
  const { images: imageSpecs, meshes: meshSpecs } = assetSpec;
  const binChunks = [];
  const bufferViews = [];
  const accessors = [];
  const samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
  const images = [];
  const textures = [];
  const materials = [];
  const meshes = [];
  const nodes = [];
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
    const fileBytes = fs.readFileSync(imgSpec.path);
    const viewIdx = pushRawBytesView(fileBytes, undefined);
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
      if (posArr[i] < minPos[0]) minPos[0] = posArr[i];
      if (posArr[i + 1] < minPos[1]) minPos[1] = posArr[i + 1];
      if (posArr[i + 2] < minPos[2]) minPos[2] = posArr[i + 2];
      if (posArr[i] > maxPos[0]) maxPos[0] = posArr[i];
      if (posArr[i + 1] > maxPos[1]) maxPos[1] = posArr[i + 1];
      if (posArr[i + 2] > maxPos[2]) maxPos[2] = posArr[i + 2];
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
      baseColorFactor: material.baseColorFactor ?? [1, 1, 1, 1],
      metallicFactor: material.metallicFactor ?? 0.0,
      roughnessFactor: material.roughnessFactor ?? 1.0,
    };
    if (material.baseColorTex !== undefined) pbr.baseColorTexture = { index: material.baseColorTex };
    if (material.mrTex !== undefined) pbr.metallicRoughnessTexture = { index: material.mrTex };

    const matDef = {
      name: material.name,
      doubleSided: Boolean(material.doubleSided),
      pbrMetallicRoughness: pbr,
    };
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
        { attributes: { POSITION: posAcc, NORMAL: normAcc, TEXCOORD_0: uvAcc, COLOR_0: colAcc }, indices: idxAcc, material: matIdx, mode: 4 },
      ],
    });
    nodes.push({ name, mesh: meshIdx });
  });

  const binBuffer = padBuffer4(Buffer.concat(binChunks), 0x00);
  const gltfJson = {
    asset: { version: "2.0", generator: "Wedding3D-TableCenterpiece-GLB-v1" },
    scene: 0,
    scenes: [{ name: "TableCenterpieceScene", nodes: nodes.map((_, i) => i) }],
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
    `[Table Centerpiece GLB] Wrote ${path.basename(filePath)} (${(glb.length / 1024).toFixed(1)} KB, ${totalTris.toLocaleString()} tris)`,
  );
}

fs.mkdirSync(OUT_DIR, { recursive: true });
writeEmbeddedPBRGLB(path.join(OUT_DIR, "table-centerpiece.glb"), buildTableCenterpieceGLB(20261220));
