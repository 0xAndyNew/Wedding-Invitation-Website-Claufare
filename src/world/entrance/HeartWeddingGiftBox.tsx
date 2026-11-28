"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";

const DAY_HEART_EMISSIVE = new THREE.Color("#bae6fd");
const NIGHT_HEART_EMISSIVE = new THREE.Color("#ffe19e");

interface HeartWeddingGiftBoxProps {
  position?: [number, number, number];
  wireframe: boolean;
  onActivate: () => void;
  onHoverChange?: (hovered: boolean) => void;
}

const NOOP_RAYCAST = () => null;
const tmpScale = new THREE.Vector3(1, 1, 1);

const HEART_X_SCALE = 0.0325; // ~1.04m wide (plump bridal heart silhouette)
const HEART_Y_SCALE = 0.0295; // ~0.854m tall before bevel
const HEART_DEPTH = 0.3;
const HEART_BEVEL = 0.012;

type RGB = [number, number, number];

interface GeometryPart {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

function createGeometryPart(): GeometryPart {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [] };
}

function buildBufferGeometry(part: GeometryPart): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(part.positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(part.normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(part.uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(part.colors, 3));
  geo.setIndex(part.indices);
  geo.computeBoundingSphere();
  return geo;
}

function hexToLinearRGB(hex: string): RGB {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

function lerpRGB(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function makeSeededRand(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleHeartPoint(t: number): THREE.Vector2 {
  const sinT = Math.sin(t);
  const rx = 16 * sinT * sinT * sinT;
  const ry =
    13 * Math.cos(t) -
    5 * Math.cos(2 * t) -
    2 * Math.cos(3 * t) -
    Math.cos(4 * t);
  return new THREE.Vector2(rx * HEART_X_SCALE, (ry + 17) * HEART_Y_SCALE);
}

function buildHeartOutline(steps = 128): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (1 - i / steps) * Math.PI * 2;
    pts.push(sampleHeartPoint(t));
  }
  return pts;
}

function resampleClosedPolyline(pts: THREE.Vector2[], spacing: number): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  let carry = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const segLen = a.distanceTo(b);
    if (segLen < 1e-5) continue;
    let d = carry;
    while (d < segLen) {
      out.push(new THREE.Vector2().lerpVectors(a, b, d / segLen));
      d += spacing;
    }
    carry = d - segLen;
  }
  return out;
}

function buildOrthonormalBasis(aimDir: THREE.Vector3) {
  const upY = new THREE.Vector3(0, 1, 0);
  const upZ = new THREE.Vector3(0, 0, 1);
  const bY = aimDir.clone().normalize();
  const bX = new THREE.Vector3().crossVectors(upY, bY);
  if (bX.lengthSq() < 1e-5) bX.crossVectors(upZ, bY);
  bX.normalize();
  const bZ = new THREE.Vector3().crossVectors(bX, bY).normalize();
  return { bX, bY, bZ };
}

/**
 * Sculpts a single curved, transversely cupped 3D rose petal with outward-rolled lip
 * and silky spherical-blended normals + warm-to-ivory vertex gradient.
 */
function appendSculptedRosePetal(
  part: GeometryPart,
  center: THREE.Vector3,
  bX: THREE.Vector3,
  bY: THREE.Vector3,
  bZ: THREE.Vector3,
  azim: number,
  rBase: number,
  petalH: number,
  petalW: number,
  openTilt: number,
  cupDepth: number,
  lipCurl: number,
  spiralSkew: number,
  rufflePhase: number,
  colBaseRGB: RGB,
  colTipRGB: RGB,
  segX = 4,
  segY = 3,
  isBud = false,
) {
  const ca = Math.cos(azim);
  const sa = Math.sin(azim);
  const rRad = new THREE.Vector3(
    bX.x * ca + bZ.x * sa,
    bX.y * ca + bZ.y * sa,
    bX.z * ca + bZ.z * sa,
  ).normalize();
  const rTan = new THREE.Vector3(
    -bX.x * sa + bZ.x * ca,
    -bX.y * sa + bZ.y * ca,
    -bX.z * sa + bZ.z * ca,
  ).normalize();

  const cols = segX + 1;
  const rows = segY + 1;
  const gridPos: THREE.Vector3[] = new Array(cols * rows);
  const gridUv: [number, number][] = new Array(cols * rows);
  const gridCol: RGB[] = new Array(cols * rows);

  for (let iy = 0; iy <= segY; iy++) {
    const ty = iy / segY;
    const wEnv = isBud
      ? 0.24 + 0.76 * Math.sin(Math.pow(ty, 0.72) * Math.PI * 0.94)
      : ty < 0.001
        ? 0.22
        : 0.22 + 0.78 * Math.pow(Math.sin(ty * Math.PI * 0.78), 0.62);

    const rowRGB = lerpRGB(colBaseRGB, colTipRGB, Math.pow(ty, 0.78));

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
        : Math.sin(nx * Math.PI * 1.45 + rufflePhase) * 0.026 * petalW * Math.pow(ty, 1.4);

      const rOut =
        rBase + s * Math.sin(tiltAtT) + lipFactor * lipCurl * petalH + cupInward + spiralOff + ruffle + budPinch;
      const yUp =
        s * Math.cos(tiltAtT) - Math.pow(Math.max(0, ty - 0.62) / 0.38, 2.0) * Math.max(0, lipCurl) * petalH * 0.4;
      const xTan = nx * petalW * 0.5 * wEnv;

      const p = new THREE.Vector3()
        .copy(center)
        .addScaledVector(rRad, rOut)
        .addScaledVector(bY, yUp)
        .addScaledVector(rTan, xTan);

      const gIdx = iy * cols + ix;
      gridPos[gIdx] = p;
      gridUv[gIdx] = [tx, ty];
      gridCol[gIdx] = rowRGB;
    }
  }

  const bowlOrigin = center.clone().addScaledVector(bY, petalH * 0.18);
  const baseIdx = part.positions.length / 3;
  const pU = new THREE.Vector3();
  const pV = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const radialBlend = new THREE.Vector3();

  for (let iy = 0; iy <= segY; iy++) {
    for (let ix = 0; ix <= segX; ix++) {
      const gIdx = iy * cols + ix;
      const p = gridPos[gIdx];
      const pL = gridPos[iy * cols + Math.max(0, ix - 1)];
      const pR = gridPos[iy * cols + Math.min(segX, ix + 1)];
      const pD = gridPos[Math.max(0, iy - 1) * cols + ix];
      const pUpt = gridPos[Math.min(segY, iy + 1) * cols + ix];

      pU.subVectors(pR, pL);
      pV.subVectors(pUpt, pD);
      norm.crossVectors(pV, pU);
      if (norm.lengthSq() < 1e-8) norm.copy(rRad);
      else norm.normalize();

      radialBlend.subVectors(p, bowlOrigin);
      if (radialBlend.lengthSq() > 1e-6) {
        radialBlend.normalize();
        norm.lerp(radialBlend, 0.38).normalize();
      }

      const [u, v] = gridUv[gIdx];
      const c = gridCol[gIdx];
      part.positions.push(p.x, p.y, p.z);
      part.normals.push(norm.x, norm.y, norm.z);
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

function appendRoseCalyx(
  leafPart: GeometryPart,
  center: THREE.Vector3,
  bX: THREE.Vector3,
  bY: THREE.Vector3,
  bZ: THREE.Vector3,
  radius: number,
  sepalLen: number,
  budMode: boolean,
  spin: number,
) {
  const sepalBaseRGB = hexToLinearRGB("#3a6e29");
  const sepalTipRGB = hexToLinearRGB("#5a963c");
  for (let i = 0; i < 5; i++) {
    const a = spin + (i * Math.PI * 2) / 5;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const rad = new THREE.Vector3(bX.x * ca + bZ.x * sa, bX.y * ca + bZ.y * sa, bX.z * ca + bZ.z * sa);
    const tan = new THREE.Vector3(-bX.x * sa + bZ.x * ca, -bX.y * sa + bZ.y * ca, -bX.z * sa + bZ.z * ca);

    const p0 = center.clone().addScaledVector(rad, radius * 0.65).addScaledVector(tan, -radius * 0.42);
    const p1 = center.clone().addScaledVector(rad, radius * 0.65).addScaledVector(tan, radius * 0.42);
    const tip = center
      .clone()
      .addScaledVector(rad, budMode ? radius * 0.95 : radius * 1.65)
      .addScaledVector(bY, budMode ? sepalLen * 0.92 : sepalLen * 0.12);

    const baseIdx = leafPart.positions.length / 3;
    const n = rad.clone().addScaledVector(bY, 0.35).normalize();
    [
      [p0, sepalBaseRGB],
      [p1, sepalBaseRGB],
      [tip, sepalTipRGB],
    ].forEach(([pt, col]) => {
      const v = pt as THREE.Vector3;
      const c = col as RGB;
      leafPart.positions.push(v.x, v.y, v.z);
      leafPart.normals.push(n.x, n.y, n.z);
      leafPart.uvs.push(0.5, 0.5);
      leafPart.colors.push(c[0], c[1], c[2]);
    });
    leafPart.indices.push(baseIdx, baseIdx + 1, baseIdx + 2);
  }
}

function appendSculpted3DRose(
  petalPart: GeometryPart,
  leafPart: GeometryPart,
  center: THREE.Vector3,
  aimDir: THREE.Vector3,
  diameter: number,
  stage: "full" | "half",
  rand: () => number,
) {
  const { bX, bY, bZ } = buildOrthonormalBasis(aimDir);
  const rad = diameter * 0.5;
  const spin0 = rand() * Math.PI * 2;

  const heartBase = hexToLinearRGB("#dfbf84");
  const heartTip = hexToLinearRGB("#f7ebd2");
  const midBase = hexToLinearRGB("#efe0be");
  const midTip = hexToLinearRGB("#fcf8ee");
  const outerBase = hexToLinearRGB("#f6efdf");
  const outerTip = hexToLinearRGB("#fffefb");

  appendRoseCalyx(leafPart, center, bX, bY, bZ, rad * 0.3, rad * 0.46, false, spin0);

  const rings =
    stage === "half"
      ? [
          { count: 5, rBase: rad * 0.07, h: rad * 0.78, w: rad * 0.66, tilt: 0.16, cup: 0.32, curl: 0.06, skew: 0.68, cB: heartBase, cT: heartTip, sx: 3, sy: 2, aOff: spin0 },
          { count: 6, rBase: rad * 0.16, h: rad * 0.92, w: rad * 0.88, tilt: 0.36, cup: 0.3, curl: 0.16, skew: 0.45, cB: midBase, cT: midTip, sx: 4, sy: 3, aOff: spin0 + 0.55 },
          { count: 7, rBase: rad * 0.24, h: rad * 0.98, w: rad * 1.0, tilt: 0.56, cup: 0.26, curl: 0.24, skew: 0.26, cB: outerBase, cT: outerTip, sx: 4, sy: 3, aOff: spin0 + 1.12 },
        ]
      : [
          { count: 5, rBase: rad * 0.08, h: rad * 0.68, w: rad * 0.6, tilt: 0.18, cup: 0.32, curl: 0.06, skew: 0.72, cB: heartBase, cT: heartTip, sx: 3, sy: 2, aOff: spin0 },
          { count: 6, rBase: rad * 0.16, h: rad * 0.84, w: rad * 0.82, tilt: 0.38, cup: 0.28, curl: 0.16, skew: 0.48, cB: midBase, cT: midTip, sx: 4, sy: 3, aOff: spin0 + 0.52 },
          { count: 7, rBase: rad * 0.24, h: rad * 0.96, w: rad * 0.98, tilt: 0.62, cup: 0.26, curl: 0.24, skew: 0.28, cB: midBase, cT: outerTip, sx: 4, sy: 3, aOff: spin0 + 1.04 },
          { count: 9, rBase: rad * 0.31, h: rad * 1.04, w: rad * 1.12, tilt: 0.86, cup: 0.22, curl: 0.28, skew: 0.16, cB: outerBase, cT: outerTip, sx: 4, sy: 3, aOff: spin0 + 1.56 },
        ];

  rings.forEach((ring, rIdx) => {
    for (let p = 0; p < ring.count; p++) {
      const azim = ring.aOff + (p * Math.PI * 2) / ring.count + (rand() - 0.5) * 0.14;
      const hVar = ring.h * (0.94 + rand() * 0.12);
      const wVar = ring.w * (0.94 + rand() * 0.12);
      const tiltVar = ring.tilt + (rand() - 0.5) * 0.07;
      const ringCenter = center.clone().addScaledVector(bY, (rings.length - 1 - rIdx) * rad * 0.032);

      appendSculptedRosePetal(
        petalPart,
        ringCenter,
        bX,
        bY,
        bZ,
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
      );
    }
  });
}

function appendSculptedRoseBud(
  petalPart: GeometryPart,
  leafPart: GeometryPart,
  center: THREE.Vector3,
  aimDir: THREE.Vector3,
  budHeight: number,
  rand: () => number,
) {
  const { bX, bY, bZ } = buildOrthonormalBasis(aimDir);
  const spin0 = rand() * Math.PI * 2;
  const budR = budHeight * 0.28;
  appendRoseCalyx(leafPart, center, bX, bY, bZ, budR * 0.78, budHeight * 0.88, true, spin0);

  const budBase = hexToLinearRGB("#ebcf96");
  const budTip = hexToLinearRGB("#fffcf4");
  for (let p = 0; p < 5; p++) {
    const azim = spin0 + 0.31 + (p * Math.PI * 2) / 5;
    appendSculptedRosePetal(
      petalPart,
      center,
      bX,
      bY,
      bZ,
      azim,
      budR * (0.28 + (p % 2) * 0.1),
      budHeight * (0.94 + (p % 2) * 0.08),
      budHeight * 0.64,
      p >= 3 ? 0.16 : 0.06,
      0.34,
      p >= 3 ? 0.08 : -0.06,
      0.55,
      azim,
      budBase,
      budTip,
      3,
      2,
      true,
    );
  }
}

function appendWhiteBridalDaisy(
  petalPart: GeometryPart,
  center: THREE.Vector3,
  aimDir: THREE.Vector3,
  diameter: number,
  rand: () => number,
) {
  const { bX, bY, bZ } = buildOrthonormalBasis(aimDir);
  const rad = diameter * 0.5;
  const spin0 = rand() * Math.PI * 2;

  // Soft golden-cream flower cushion center
  const coreBase = hexToLinearRGB("#d9b96a");
  const coreTip = hexToLinearRGB("#f7e8b2");
  for (let i = 0; i < 6; i++) {
    const azim = spin0 + (i * Math.PI * 2) / 6;
    appendSculptedRosePetal(
      petalPart,
      center,
      bX,
      bY,
      bZ,
      azim,
      rad * 0.06,
      rad * 0.26,
      rad * 0.22,
      0.35,
      0.24,
      0.04,
      0.2,
      azim,
      coreBase,
      coreTip,
      2,
      2,
      false,
    );
  }

  // Two radiating tiers of slender bridal-white chrysanthemum/daisy petals
  const pBase = hexToLinearRGB("#f2f4ec");
  const pTip = hexToLinearRGB("#ffffff");
  [
    { count: 14, r: rad * 0.16, h: rad * 0.72, w: rad * 0.24, tilt: 0.96, off: spin0 },
    { count: 16, r: rad * 0.2, h: rad * 0.88, w: rad * 0.26, tilt: 1.24, off: spin0 + 0.2 },
  ].forEach((tier) => {
    for (let i = 0; i < tier.count; i++) {
      const azim = tier.off + (i * Math.PI * 2) / tier.count + (rand() - 0.5) * 0.08;
      appendSculptedRosePetal(
        petalPart,
        center,
        bX,
        bY,
        bZ,
        azim,
        tier.r,
        tier.h * (0.93 + rand() * 0.14),
        tier.w,
        tier.tilt,
        0.18,
        0.1,
        0.05,
        azim,
        pBase,
        pTip,
        2,
        2,
        false,
      );
    }
  });
}

function appendVCreasedRoseLeaflet(
  leafPart: GeometryPart,
  basePos: THREE.Vector3,
  growDir: THREE.Vector3,
  length: number,
  width: number,
  archDrop: number,
  vFold: number,
  rollAngle: number,
  leafRGB: RGB,
) {
  const zAxis = growDir.clone().normalize();
  const upY = new THREE.Vector3(0, 1, 0);
  const upZ = new THREE.Vector3(0, 0, 1);
  const xAxis = new THREE.Vector3().crossVectors(upY, zAxis);
  if (xAxis.lengthSq() < 1e-5) xAxis.crossVectors(upZ, zAxis);
  xAxis.normalize();
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();

  if (rollAngle !== 0) {
    const qRoll = new THREE.Quaternion().setFromAxisAngle(zAxis, rollAngle);
    xAxis.applyQuaternion(qRoll);
    yAxis.applyQuaternion(qRoll);
  }

  const baseIdx = leafPart.positions.length / 3;
  const pt = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const pushV = (lx: number, ly: number, lz: number, u: number, v: number, nx: number, ny: number, nz: number, shade: number) => {
    pt.copy(basePos).addScaledVector(xAxis, lx).addScaledVector(yAxis, ly).addScaledVector(zAxis, lz);
    nrm.set(0, 0, 0).addScaledVector(xAxis, nx).addScaledVector(yAxis, ny).addScaledVector(zAxis, nz).normalize();
    leafPart.positions.push(pt.x, pt.y, pt.z);
    leafPart.normals.push(nrm.x, nrm.y, nrm.z);
    leafPart.uvs.push(u, v);
    leafPart.colors.push(leafRGB[0] * shade, leafRGB[1] * shade, leafRGB[2] * shade);
  };

  pushV(0, 0, 0, 0.5, 0.03, 0, 0.98, -0.18, 0.86);
  pushV(-width * 0.5, vFold, length * 0.36, 0.04, 0.38, -0.34, 0.94, 0.04, 0.98);
  pushV(0, -archDrop * 0.14, length * 0.38, 0.5, 0.4, 0, 0.99, 0.08, 0.94);
  pushV(width * 0.5, vFold, length * 0.36, 0.96, 0.38, 0.34, 0.94, 0.04, 0.98);
  pushV(-width * 0.38, vFold * 0.72 - archDrop * 0.46, length * 0.74, 0.12, 0.74, -0.28, 0.91, 0.28, 1.04);
  pushV(0, -archDrop * 0.54, length * 0.75, 0.5, 0.75, 0, 0.94, 0.32, 1.0);
  pushV(width * 0.38, vFold * 0.72 - archDrop * 0.46, length * 0.74, 0.88, 0.74, 0.28, 0.91, 0.28, 1.04);
  pushV(0, -archDrop, length, 0.5, 0.99, 0, 0.86, 0.5, 1.06);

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

function appendPleatedFanPalm(
  leafPart: GeometryPart,
  origin: THREE.Vector3,
  upDir: THREE.Vector3,
  radius: number,
) {
  const { bX, bY, bZ } = buildOrthonormalBasis(upDir);
  const count = 13;
  const colA = hexToLinearRGB("#dce9bf");
  const colB = hexToLinearRGB("#c4d99e");

  for (let i = 0; i < count; i++) {
    const u = i / (count - 1) - 0.5;
    const ang = u * 1.98;
    const bladeLen = radius * (1.0 - Math.abs(u) * 0.32);
    const bladeW = radius * 0.16;
    const dir = bY
      .clone()
      .multiplyScalar(Math.cos(ang))
      .addScaledVector(bX, Math.sin(ang))
      .addScaledVector(bZ, (i % 2 === 0 ? 1 : -1) * 0.1)
      .normalize();
    appendVCreasedRoseLeaflet(
      leafPart,
      origin,
      dir,
      bladeLen,
      bladeW,
      bladeLen * 0.08,
      bladeW * 0.16,
      0,
      i % 2 === 0 ? colA : colB,
    );
  }
}

function appendBabysBreathSprig(
  petalPart: GeometryPart,
  leafPart: GeometryPart,
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  length: number,
  rand: () => number,
) {
  const stemRGB = hexToLinearRGB("#76a84c");
  const floretBase = hexToLinearRGB("#edf2c8");
  const floretTip = hexToLinearRGB("#ffffff");
  const normDir = dir.clone().normalize();
  const side = new THREE.Vector3(-normDir.y, normDir.x, 0).normalize();
  const fwd = new THREE.Vector3(0, 0, 1);

  // Tapered main stem segment
  const tip = origin.clone().addScaledVector(normDir, length).addScaledVector(fwd, 0.014);
  const baseIdx = leafPart.positions.length / 3;
  const w0 = 0.0045;
  const w1 = 0.0018;
  const pts = [
    origin.clone().addScaledVector(side, -w0),
    origin.clone().addScaledVector(side, w0),
    tip.clone().addScaledVector(side, w1),
    tip.clone().addScaledVector(side, -w1),
  ];
  pts.forEach((p) => {
    leafPart.positions.push(p.x, p.y, p.z);
    leafPart.normals.push(0, 0, 1);
    leafPart.uvs.push(0.5, 0.5);
    leafPart.colors.push(stemRGB[0], stemRGB[1], stemRGB[2]);
  });
  leafPart.indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);

  // 5 tiny star-like ivory florets tucked along upper stem
  for (let i = 0; i < 5; i++) {
    const t = 0.42 + (i / 4) * 0.58;
    const fCenter = new THREE.Vector3()
      .lerpVectors(origin, tip, t)
      .addScaledVector(side, (i % 2 === 0 ? 1 : -1) * 0.015 * (1.1 - t * 0.4))
      .addScaledVector(fwd, 0.006);
    const fAim = new THREE.Vector3(normDir.x * 0.35, normDir.y * 0.35, 0.92).normalize();
    const { bX, bY, bZ } = buildOrthonormalBasis(fAim);
    const fSize = 0.016 + (1 - t) * 0.006;
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI * 0.5) + rand() * 0.3;
      appendSculptedRosePetal(
        petalPart,
        fCenter,
        bX,
        bY,
        bZ,
        a,
        fSize * 0.16,
        fSize,
        fSize * 0.65,
        0.75,
        0.2,
        0.1,
        0.1,
        a,
        floretBase,
        floretTip,
        1,
        1,
        false,
      );
    }
  }
}

function drawWeddingScriptCanvas(
  colorCanvas: HTMLCanvasElement,
  bumpCanvas: HTMLCanvasElement,
  fontFamily: string,
) {
  const w = colorCanvas.width;
  const h = colorCanvas.height;

  const ctx = colorCanvas.getContext("2d");
  const bCtx = bumpCanvas.getContext("2d");
  if (!ctx || !bCtx) return;

  ctx.clearRect(0, 0, w, h);
  bCtx.fillStyle = "#000000";
  bCtx.fillRect(0, 0, w, h);

  const fontSpec = `700 218px ${fontFamily}, "Brush Script MT", "Segoe Script", Georgia, cursive`;
  const text = "Wedding";
  const cx = w * 0.5;
  const cy = h * 0.56;

  ctx.font = fontSpec;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";

  ctx.save();
  ctx.shadowColor = "rgba(62, 74, 92, 0.42)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetX = 9;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = "rgba(180, 190, 204, 0.9)";
  ctx.fillText(text, cx, cy);
  ctx.restore();

  for (let step = 8; step >= 1; step--) {
    const shade = Math.round(184 + (8 - step) * 8);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = `rgb(${shade - 10}, ${shade - 6}, ${shade})`;
    ctx.strokeText(text, cx + step * 0.9, cy + step * 1.15);
    ctx.fillText(text, cx + step * 0.9, cy + step * 1.15);
  }

  const grad = ctx.createLinearGradient(0, cy - 110, 0, cy + 110);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.65, "#f7f9fc");
  grad.addColorStop(1, "#e5ebf2");
  ctx.fillStyle = grad;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3.5;
  ctx.strokeText(text, cx, cy);
  ctx.fillText(text, cx, cy);

  bCtx.font = fontSpec;
  bCtx.textAlign = "center";
  bCtx.textBaseline = "middle";
  bCtx.lineJoin = "round";
  bCtx.filter = "blur(3px)";
  bCtx.fillStyle = "#ffffff";
  bCtx.strokeStyle = "#cccccc";
  bCtx.lineWidth = 6;
  bCtx.strokeText(text, cx, cy);
  bCtx.fillText(text, cx, cy);
  bCtx.filter = "none";
}

export function HeartWeddingGiftBox({
  position = [0, 1.22, 0],
  wireframe,
  onActivate,
  onHoverChange,
}: HeartWeddingGiftBoxProps) {
  const groupRef = useRef<THREE.Group>(null);
  const hoveredRef = useRef(false);
  const bodyMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const trimBeadsRef = useRef<THREE.InstancedMesh>(null);
  const handleBeadsRef = useRef<THREE.InstancedMesh>(null);

  const baseY = position[1];

  const {
    heartBodyGeo,
    frontPipeGeo,
    petalClusterGeo,
    foliageClusterGeo,
    beadGeo,
    trimBeadPositions,
    handleBeadPositions,
    scriptMap,
    scriptBump,
    scriptColorCanvas,
    scriptBumpCanvas,
  } = useMemo(() => {
    const rand = makeSeededRand(20261126);

    // 1. Sculpted plump bridal heart body (bottom tip anchored at local y = 0)
    const heartPts = buildHeartOutline(128);
    const heartShape = new THREE.Shape(heartPts);
    heartShape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(heartShape, {
      steps: 1,
      depth: HEART_DEPTH,
      bevelEnabled: true,
      bevelThickness: HEART_BEVEL,
      bevelSize: HEART_BEVEL,
      bevelSegments: 3,
      curveSegments: 32,
    });
    bodyGeo.translate(0, 0, -HEART_DEPTH / 2);
    bodyGeo.computeVertexNormals();

    // 2. Continuous silver metallic cord framing front heart edge
    const frontZ = HEART_DEPTH / 2 + HEART_BEVEL - 0.001;
    const backZ = -(HEART_DEPTH / 2 + HEART_BEVEL - 0.001);
    const pipeCurve = new THREE.CatmullRomCurve3(
      heartPts.map((p) => new THREE.Vector3(p.x, p.y, frontZ)),
      true,
    );
    const pipeGeo = new THREE.TubeGeometry(pipeCurve, 128, 0.0105, 8, true);

    // 3. Sparkling silver-white beaded lace trim around front & back heart perimeter
    const frontHeartBeads = resampleClosedPolyline(heartPts, 0.024).map(
      (p) => new THREE.Vector3(p.x, p.y, frontZ + 0.004),
    );
    const backHeartBeads = resampleClosedPolyline(heartPts, 0.03).map(
      (p) => new THREE.Vector3(p.x, p.y, backZ - 0.004),
    );

    // 4. Arched crystal-pearl handle bridging top cleft of heart
    const handleCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.135, 0.832, 0),
      new THREE.Vector3(0, 1.045, 0),
      new THREE.Vector3(0.135, 0.832, 0),
    );
    const handlePts = handleCurve.getPoints(25);

    // 5. High-craft sculpted 3D botanical clusters (David Austin Roses, Daisy, Buds, Fan Palm, Leaves & Sprigs)
    const petalPart = createGeometryPart();
    const leafPart = createGeometryPart();
    const surfZ = HEART_DEPTH / 2 + HEART_BEVEL;

    // --- Cluster 1: Upper-Left Heart Lobe ---
    appendSculpted3DRose(
      petalPart,
      leafPart,
      new THREE.Vector3(-0.295, 0.625, surfZ + 0.008),
      new THREE.Vector3(0.14, 0.08, 0.98),
      0.165,
      "full",
      rand,
    );
    appendSculpted3DRose(
      petalPart,
      leafPart,
      new THREE.Vector3(-0.37, 0.545, surfZ + 0.008),
      new THREE.Vector3(0.2, -0.05, 0.98),
      0.145,
      "half",
      rand,
    );
    appendSculptedRoseBud(
      petalPart,
      leafPart,
      new THREE.Vector3(-0.355, 0.695, surfZ + 0.008),
      new THREE.Vector3(-0.28, 0.72, 0.64),
      0.068,
      rand,
    );

    const upperLeftLeaves: { pos: [number, number, number]; dir: [number, number, number]; len: number; w: number; col: string }[] = [
      { pos: [-0.33, 0.65, surfZ + 0.004], dir: [-0.45, 0.85, 0.22], len: 0.135, w: 0.072, col: "#3c7c2f" },
      { pos: [-0.37, 0.62, surfZ + 0.004], dir: [-0.84, 0.5, 0.2], len: 0.13, w: 0.07, col: "#2e6824" },
      { pos: [-0.39, 0.55, surfZ + 0.004], dir: [-0.92, -0.18, 0.24], len: 0.125, w: 0.068, col: "#4c8f3b" },
      { pos: [-0.35, 0.49, surfZ + 0.005], dir: [-0.68, -0.68, 0.25], len: 0.115, w: 0.064, col: "#2f6b24" },
      { pos: [-0.26, 0.56, surfZ + 0.006], dir: [0.58, -0.45, 0.35], len: 0.095, w: 0.055, col: "#275e1f" },
      { pos: [-0.29, 0.68, surfZ + 0.005], dir: [0.22, 0.92, 0.22], len: 0.105, w: 0.058, col: "#5e9b40" },
    ];
    upperLeftLeaves.forEach((lf) => {
      appendVCreasedRoseLeaflet(
        leafPart,
        new THREE.Vector3(...lf.pos),
        new THREE.Vector3(...lf.dir),
        lf.len,
        lf.w,
        lf.len * 0.14,
        lf.w * 0.22,
        0,
        hexToLinearRGB(lf.col),
      );
    });
    appendBabysBreathSprig(
      petalPart,
      leafPart,
      new THREE.Vector3(-0.37, 0.51, surfZ + 0.007),
      new THREE.Vector3(-0.72, -0.66, 0.18),
      0.13,
      rand,
    );
    appendBabysBreathSprig(
      petalPart,
      leafPart,
      new THREE.Vector3(-0.33, 0.68, surfZ + 0.007),
      new THREE.Vector3(-0.32, 0.9, 0.18),
      0.11,
      rand,
    );

    // --- Cluster 2: Lower-Center V-Curve Garland ---
    // Pleated sage-green fan palm behind center hero rose
    appendPleatedFanPalm(
      leafPart,
      new THREE.Vector3(-0.005, 0.255, surfZ + 0.005),
      new THREE.Vector3(-0.14, 0.98, 0.14),
      0.165,
    );

    // Hero David Austin cream-white rose
    appendSculpted3DRose(
      petalPart,
      leafPart,
      new THREE.Vector3(0.038, 0.215, surfZ + 0.012),
      new THREE.Vector3(0.04, 0.06, 0.99),
      0.215,
      "full",
      rand,
    );
    // Companion cream rose (left)
    appendSculpted3DRose(
      petalPart,
      leafPart,
      new THREE.Vector3(-0.098, 0.24, surfZ + 0.009),
      new THREE.Vector3(-0.14, 0.1, 0.98),
      0.135,
      "half",
      rand,
    );
    // White bridal chrysanthemum / daisy (right)
    appendWhiteBridalDaisy(
      petalPart,
      new THREE.Vector3(0.168, 0.225, surfZ + 0.01),
      new THREE.Vector3(0.18, 0.08, 0.98),
      0.125,
      rand,
    );
    // Flanking cream rosebuds
    appendSculptedRoseBud(
      petalPart,
      leafPart,
      new THREE.Vector3(-0.17, 0.29, surfZ + 0.008),
      new THREE.Vector3(-0.62, 0.56, 0.54),
      0.064,
      rand,
    );
    appendSculptedRoseBud(
      petalPart,
      leafPart,
      new THREE.Vector3(0.225, 0.29, surfZ + 0.008),
      new THREE.Vector3(0.64, 0.55, 0.54),
      0.06,
      rand,
    );

    const lowerVLeaves: { pos: [number, number, number]; dir: [number, number, number]; len: number; w: number; col: string }[] = [
      { pos: [-0.12, 0.25, surfZ + 0.004], dir: [-0.8, 0.56, 0.2], len: 0.135, w: 0.072, col: "#4a8e3a" },
      { pos: [-0.16, 0.28, surfZ + 0.004], dir: [-0.88, 0.44, 0.16], len: 0.125, w: 0.065, col: "#71a946" },
      { pos: [-0.08, 0.18, surfZ + 0.005], dir: [-0.72, -0.65, 0.22], len: 0.115, w: 0.064, col: "#2d6824" },
      { pos: [0.02, 0.14, surfZ + 0.006], dir: [0.05, -0.94, 0.3], len: 0.105, w: 0.06, col: "#2a6222" },
      { pos: [0.11, 0.27, surfZ + 0.004], dir: [0.48, 0.84, 0.22], len: 0.145, w: 0.074, col: "#3d8131" },
      { pos: [0.16, 0.28, surfZ + 0.004], dir: [0.76, 0.62, 0.2], len: 0.14, w: 0.07, col: "#549840" },
      { pos: [0.21, 0.26, surfZ + 0.004], dir: [0.88, 0.4, 0.18], len: 0.125, w: 0.064, col: "#72aa46" },
      { pos: [0.14, 0.17, surfZ + 0.005], dir: [0.72, -0.65, 0.22], len: 0.115, w: 0.062, col: "#2e6b25" },
    ];
    lowerVLeaves.forEach((lf) => {
      appendVCreasedRoseLeaflet(
        leafPart,
        new THREE.Vector3(...lf.pos),
        new THREE.Vector3(...lf.dir),
        lf.len,
        lf.w,
        lf.len * 0.14,
        lf.w * 0.22,
        0,
        hexToLinearRGB(lf.col),
      );
    });
    appendBabysBreathSprig(
      petalPart,
      leafPart,
      new THREE.Vector3(-0.15, 0.27, surfZ + 0.007),
      new THREE.Vector3(-0.78, 0.58, 0.18),
      0.16,
      rand,
    );
    appendBabysBreathSprig(
      petalPart,
      leafPart,
      new THREE.Vector3(0.19, 0.27, surfZ + 0.007),
      new THREE.Vector3(0.76, 0.6, 0.18),
      0.165,
      rand,
    );

    // 6. Embossed 3D "Wedding" calligraphic CanvasTexture + BumpMap
    const cCanvas = document.createElement("canvas");
    cCanvas.width = 1024;
    cCanvas.height = 512;
    const bCanvas = document.createElement("canvas");
    bCanvas.width = 1024;
    bCanvas.height = 512;

    const computedFont =
      typeof window !== "undefined"
        ? getComputedStyle(document.documentElement).getPropertyValue("--font-script-wedding").trim()
        : "";
    drawWeddingScriptCanvas(cCanvas, bCanvas, computedFont || "cursive");

    const cTex = new THREE.CanvasTexture(cCanvas);
    cTex.colorSpace = THREE.SRGBColorSpace;
    cTex.anisotropy = 8;
    cTex.needsUpdate = true;

    const bTex = new THREE.CanvasTexture(bCanvas);
    bTex.anisotropy = 4;
    bTex.needsUpdate = true;

    return {
      heartBodyGeo: bodyGeo,
      frontPipeGeo: pipeGeo,
      petalClusterGeo: buildBufferGeometry(petalPart),
      foliageClusterGeo: buildBufferGeometry(leafPart),
      beadGeo: new THREE.SphereGeometry(0.0135, 8, 6),
      trimBeadPositions: [...frontHeartBeads, ...backHeartBeads],
      handleBeadPositions: handlePts,
      scriptMap: cTex,
      scriptBump: bTex,
      scriptColorCanvas: cCanvas,
      scriptBumpCanvas: bCanvas,
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (typeof document !== "undefined" && document.fonts) {
      document.fonts.ready.then(() => {
        if (!active) return;
        const family = getComputedStyle(document.documentElement)
          .getPropertyValue("--font-script-wedding")
          .trim();
        if (family) {
          drawWeddingScriptCanvas(scriptColorCanvas, scriptBumpCanvas, family);
          scriptMap.needsUpdate = true;
          scriptBump.needsUpdate = true;
        }
      });
    }
    return () => {
      active = false;
    };
  }, [scriptColorCanvas, scriptBumpCanvas, scriptMap, scriptBump]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (trimBeadsRef.current) {
      trimBeadPositions.forEach((p, i) => {
        dummy.position.copy(p);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1.0, 1.0, 0.72);
        dummy.updateMatrix();
        trimBeadsRef.current!.setMatrixAt(i, dummy.matrix);
      });
      trimBeadsRef.current.instanceMatrix.needsUpdate = true;
    }
    if (handleBeadsRef.current) {
      handleBeadPositions.forEach((p, i) => {
        dummy.position.copy(p);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1.06);
        dummy.updateMatrix();
        handleBeadsRef.current!.setMatrixAt(i, dummy.matrix);
      });
      handleBeadsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [trimBeadPositions, handleBeadPositions]);

  useEffect(() => {
    return () => {
      heartBodyGeo.dispose();
      frontPipeGeo.dispose();
      petalClusterGeo.dispose();
      foliageClusterGeo.dispose();
      beadGeo.dispose();
      scriptMap.dispose();
      scriptBump.dispose();
    };
  }, [heartBodyGeo, frontPipeGeo, petalClusterGeo, foliageClusterGeo, beadGeo, scriptMap, scriptBump]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (groupRef.current) {
      const targetScale = hoveredRef.current ? 1.06 : 1.0;
      tmpScale.setScalar(targetScale);
      groupRef.current.scale.lerp(tmpScale, 1 - Math.exp(-8 * delta));

      // Gentle levitation above reception table + graceful slow rotation
      groupRef.current.position.y = baseY + Math.sin(t * 1.55) * 0.036;
      groupRef.current.rotation.y = -0.32 + Math.sin(t * 0.85) * 0.24;
      groupRef.current.rotation.z = Math.sin(t * 1.1) * 0.018;
    }
    if (bodyMatRef.current) {
      const isNight = useWeddingStore.getState().nightMode;
      bodyMatRef.current.emissive.lerp(
        isNight ? NIGHT_HEART_EMISSIVE : DAY_HEART_EMISSIVE,
        1 - Math.exp(-4 * delta),
      );
      const targetIntensity = isNight
        ? hoveredRef.current
          ? 0.56
          : 0.4
        : hoveredRef.current
          ? 0.24
          : 0.04;
      bodyMatRef.current.emissiveIntensity = THREE.MathUtils.damp(
        bodyMatRef.current.emissiveIntensity,
        targetIntensity,
        6,
        delta,
      );
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return;
    e.stopPropagation();
    onActivate();
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    hoveredRef.current = true;
    onHoverChange?.(true);
  };

  const handlePointerOut = () => {
    hoveredRef.current = false;
    onHoverChange?.(false);
  };

  return (
    <group ref={groupRef} position={position}>
      {/* Main Sculpted Pearl-White Satin Heart Body (Levitating & Gently Rotating) */}
      <mesh
        geometry={heartBodyGeo}
        castShadow
        receiveShadow
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <meshStandardMaterial
          ref={bodyMatRef}
          color="#edf2f7"
          emissive="#bae6fd"
          emissiveIntensity={0.04}
          roughness={0.4}
          metalness={0.06}
          wireframe={wireframe}
        />
      </mesh>

      {/* Continuous Silver Metallic Cord Framing Front Heart Perimeter */}
      <mesh geometry={frontPipeGeo} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          color="#eef3f8"
          metalness={0.74}
          roughness={0.22}
          wireframe={wireframe}
        />
      </mesh>

      {/* Sparkling Silver-White Beaded Lace Trim Around Entire Heart */}
      <instancedMesh
        ref={trimBeadsRef}
        args={[beadGeo, undefined, trimBeadPositions.length]}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#ffffff"
          emissive="#e2e8f0"
          emissiveIntensity={0.14}
          metalness={0.58}
          roughness={0.16}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Arched Glossy Crystal-Pearl Handle Spanning Heart Cleft */}
      <instancedMesh
        ref={handleBeadsRef}
        args={[beadGeo, undefined, handleBeadPositions.length]}
        castShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#ffffff"
          emissive="#f1f5f9"
          emissiveIntensity={0.14}
          metalness={0.28}
          roughness={0.08}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Discreet Silver-Trimmed Envelope Drop Slot along Upper-Right Crest */}
      <group position={[0.24, 0.855, -0.02]} rotation-z={-0.14}>
        <mesh raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.24, 0.018, 0.062]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.75} roughness={0.24} />
        </mesh>
        <mesh position={[0, 0.006, 0]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.2, 0.012, 0.032]} />
          <meshStandardMaterial color="#1e293b" roughness={0.65} />
        </mesh>
      </group>

      {/* 3D Embossed Calligraphic "Wedding" Centerpiece (Angled Upward ~13 deg) */}
      <mesh position={[0.04, 0.515, 0.166]} rotation-z={0.23} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[0.7, 0.35]} />
        <meshStandardMaterial
          map={scriptMap}
          bumpMap={scriptBump}
          bumpScale={0.018}
          transparent
          alphaTest={0.04}
          roughness={0.28}
          metalness={0.06}
        />
      </mesh>

      {/* Sculpted 3D Cream David Austin Roses, White Daisy, Buds & Baby's Breath */}
      <mesh geometry={petalClusterGeo} castShadow receiveShadow raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          vertexColors
          roughness={0.48}
          metalness={0.02}
          side={THREE.DoubleSide}
          wireframe={wireframe}
        />
      </mesh>

      {/* Sculpted 3D Rose Leaves, Calyx Sepals, Pleated Fan Palm & Stems */}
      <mesh geometry={foliageClusterGeo} castShadow receiveShadow raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          vertexColors
          roughness={0.54}
          metalness={0.02}
          side={THREE.DoubleSide}
          wireframe={wireframe}
        />
      </mesh>
    </group>
  );
}
