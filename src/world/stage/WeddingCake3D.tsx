"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  applyOrganicTranslucency,
  heightCanvasToNormalTexture,
} from "@/world/materials/pbrMaterialHelpers";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";

interface WeddingCake3DProps {
  position?: [number, number, number];
  rotationY?: number;
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

type RGB = [number, number, number];

interface GeometryPart {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

interface TierSpec {
  radius: number;
  height: number;
  yBot: number;
  waveAmp: number;
  waveBands: number;
  waveFreq: number;
  wavePhase: number;
}

/**
 * 5 Tall Velvety-Smooth Couture Buttercream / Fondant Tiers sitting atop a round double-edge white cake drum (y = 0..0.085),
 * crowned by the gold Bride & Groom emblem on Tier 5 and organic white-yellow-green botanical cascades.
 */
const CAKE_TIERS: TierSpec[] = [
  { radius: 0.66, height: 0.4, yBot: 0.085, waveAmp: 0.0, waveBands: 0, waveFreq: 0, wavePhase: 0 },
  { radius: 0.54, height: 0.34, yBot: 0.485, waveAmp: 0.0, waveBands: 0, waveFreq: 0, wavePhase: 0 },
  { radius: 0.43, height: 0.32, yBot: 0.825, waveAmp: 0.0, waveBands: 0, waveFreq: 0, wavePhase: 0 },
  { radius: 0.33, height: 0.3, yBot: 1.145, waveAmp: 0.0, waveBands: 0, waveFreq: 0, wavePhase: 0 },
  { radius: 0.255, height: 0.315, yBot: 1.445, waveAmp: 0.0, waveBands: 0, waveFreq: 0, wavePhase: 0 },
];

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
 * Helper to place a point in cake-tier cylindrical coordinates (angle = 0 faces +Z toward guests,
 * negative angle is viewer's LEFT (-X), positive angle is viewer's RIGHT (+X)).
 */
function cylPt(radius: number, angleDeg: number, y: number): THREE.Vector3 {
  const a = (angleDeg * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a) * radius, y, Math.cos(a) * radius);
}

function cylAim(angleDeg: number, upBias = 0.25, tangentBias = 0): THREE.Vector3 {
  const a = (angleDeg * Math.PI) / 180;
  const rx = Math.sin(a);
  const rz = Math.cos(a);
  const tx = Math.cos(a);
  const tz = -Math.sin(a);
  return new THREE.Vector3(rx + tx * tangentBias, upBias, rz + tz * tangentBias).normalize();
}

/**
 * Sculpts a softly beveled buttercream cake tier cylinder with optional hand-combed horizontal
 * undulating buttercream wave ridges (matching the signature horizontal ribbons on the reference cake).
 */
function buildButtercreamTierGeometry(spec: TierSpec): THREE.BufferGeometry {
  const radialSegs = 88;
  const sideRows = spec.waveAmp > 0 ? 44 : 18;
  const bevel = 0.015;
  const { radius, height, waveAmp, waveBands, waveFreq, wavePhase } = spec;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const ringProfiles: { rBase: number; y: number; v: number; allowWave: number }[] = [];

  // Slight bottom tuck so tier meets lower surface organically
  ringProfiles.push({ rBase: radius - 0.005, y: 0, v: 0, allowWave: 0 });
  ringProfiles.push({ rBase: radius, y: 0.008, v: 0.02, allowWave: 0.25 });

  // Main side wall
  for (let i = 1; i < sideRows; i++) {
    const t = i / sideRows;
    const y = 0.008 + t * (height - bevel - 0.008);
    const waveMask = Math.sin(t * Math.PI);
    ringProfiles.push({
      rBase: radius,
      y,
      v: 0.02 + t * 0.9,
      allowWave: Math.pow(waveMask, 0.45),
    });
  }

  // Softly rounded buttercream top shoulder (4 quarter-arc steps)
  for (let b = 0; b <= 4; b++) {
    const ang = (b / 4) * (Math.PI * 0.5);
    const r = radius - bevel + Math.cos(ang) * bevel;
    const y = height - bevel + Math.sin(ang) * bevel;
    ringProfiles.push({
      rBase: r,
      y,
      v: 0.92 + (b / 4) * 0.08,
      allowWave: 0,
    });
  }

  const cols = radialSegs + 1;
  const totalRings = ringProfiles.length;

  for (let ri = 0; ri < totalRings; ri++) {
    const prof = ringProfiles[ri];
    const tHeight = prof.y / height;

    for (let ci = 0; ci <= radialSegs; ci++) {
      const u = ci / radialSegs;
      const theta = u * Math.PI * 2;
      let r = prof.rBase;

      // Hand-combed undulating horizontal buttercream wave lines
      if (waveAmp > 0 && prof.allowWave > 0.01) {
        let ridgeSum = 0;
        for (let b = 0; b < waveBands; b++) {
          const bandCenter = (b + 0.65) / (waveBands + 0.3);
          const undulation =
            Math.sin(theta * waveFreq + wavePhase + b * 1.15) * 0.042 +
            Math.cos(theta * (waveFreq - 1) - b * 0.85) * 0.022;
          const dist = tHeight - (bandCenter + undulation);
          // Crisp raised buttercream piping lip with soft valley underneath
          const ridge = Math.exp(-(dist * dist) / (2 * 0.018 * 0.018));
          const groove = Math.exp(-((dist + 0.028) * (dist + 0.028)) / (2 * 0.022 * 0.022)) * 0.32;
          ridgeSum += ridge - groove;
        }
        r += ridgeSum * waveAmp * prof.allowWave;
      }

      const x = Math.sin(theta) * r;
      const z = Math.cos(theta) * r;
      positions.push(x, prof.y, z);
      uvs.push(u * 2.0, prof.v);
    }
  }

  for (let ri = 0; ri < totalRings - 1; ri++) {
    for (let ci = 0; ci < radialSegs; ci++) {
      const a = ri * cols + ci;
      const b = a + 1;
      const c = (ri + 1) * cols + ci;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  // Flat top cap of tier (centered at y = height)
  const topCenterIdx = positions.length / 3;
  positions.push(0, height, 0);
  uvs.push(0.5, 0.5);

  const topRingStart = positions.length / 3;
  const topR = radius - bevel;
  for (let ci = 0; ci <= radialSegs; ci++) {
    const theta = (ci / radialSegs) * Math.PI * 2;
    positions.push(Math.sin(theta) * topR, height, Math.cos(theta) * topR);
    uvs.push(0.5 + Math.sin(theta) * 0.48, 0.5 + Math.cos(theta) * 0.48);
  }
  for (let ci = 0; ci < radialSegs; ci++) {
    indices.push(topCenterIdx, topRingStart + ci, topRingStart + ci + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates seamless hand-frosted Swiss meringue buttercream PBR maps
 * (warm milk-white albedo with subtle bottom seam contact shading, spatula micro-normal, velvety roughness).
 */
function createButtercreamTextures(): {
  albedoMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 256;
  const rand = makeSeededRand(20261220);

  const colCanvas = document.createElement("canvas");
  colCanvas.width = w;
  colCanvas.height = h;
  const cCtx = colCanvas.getContext("2d")!;

  const heightCanvas = document.createElement("canvas");
  heightCanvas.width = w;
  heightCanvas.height = h;
  const hCtx = heightCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext("2d")!;

  // Base warm creamy-white frosting gradient (faint crevice shading near bottom seam v -> 0)
  const bgGrad = cCtx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0.0, "#fbfaf7");
  bgGrad.addColorStop(0.78, "#f7f5f0");
  bgGrad.addColorStop(0.94, "#f0ece4");
  bgGrad.addColorStop(1.0, "#e7e1d7");
  cCtx.fillStyle = bgGrad;
  cCtx.fillRect(0, 0, w, h);

  hCtx.fillStyle = "rgb(128,128,128)";
  hCtx.fillRect(0, 0, w, h);

  // Velvety smooth matte-satin frosting base roughness ~ 0.58 (rgb 148)
  rCtx.fillStyle = "rgb(148,148,148)";
  rCtx.fillRect(0, 0, w, h);

  // Ultra-fine silky frosting micro-velvet grain (zero horizontal ridges or rough streaks)
  for (let i = 0; i < 900; i++) {
    const gx = rand() * w;
    const gy = rand() * h;
    const gs = 1 + rand() * 1.4;
    const shade = rand() > 0.5 ? 134 : 122;
    hCtx.fillStyle = `rgba(${shade},${shade},${shade},0.16)`;
    hCtx.fillRect(gx, gy, gs, gs);

    const rv = Math.round(142 + rand() * 14);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.18)`;
    rCtx.fillRect(gx, gy, gs * 1.5, gs * 1.5);
  }

  const albedoMap = new THREE.CanvasTexture(colCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.ClampToEdgeWrapping;
  albedoMap.anisotropy = 8;
  albedoMap.needsUpdate = true;

  const normalMap = heightCanvasToNormalTexture(heightCanvas, 0.18, 1, 1);
  normalMap.wrapT = THREE.ClampToEdgeWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  return { albedoMap, normalMap, roughnessMap };
}

/**
 * Draws the intricate gilded Bride & Groom + "Mr & Mrs" double-heart silhouette topper
 * seen on the front face of the top tier in the reference wedding cake.
 */
function createCoupleGoldEmblemTextures(): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;

  const cCanvas = document.createElement("canvas");
  cCanvas.width = w;
  cCanvas.height = h;
  const ctx = cCanvas.getContext("2d")!;

  const bCanvas = document.createElement("canvas");
  bCanvas.width = w;
  bCanvas.height = h;
  const bCtx = bCanvas.getContext("2d")!;

  ctx.clearRect(0, 0, w, h);
  bCtx.fillStyle = "#000000";
  bCtx.fillRect(0, 0, w, h);

  const drawArtwork = (g: CanvasRenderingContext2D, isBump: boolean) => {
    g.save();

    if (isBump) {
      g.fillStyle = "#ffffff";
      g.strokeStyle = "#ffffff";
      g.filter = "blur(1.2px)";
    } else {
      // Rich burnished antique champagne-gold gradient with crisp contrast against white buttercream
      const goldGrad = g.createLinearGradient(220, 40, 820, 470);
      goldGrad.addColorStop(0.0, "#6b4814");
      goldGrad.addColorStop(0.28, "#ae802d");
      goldGrad.addColorStop(0.52, "#d8b45c");
      goldGrad.addColorStop(0.75, "#94681f");
      goldGrad.addColorStop(1.0, "#5e3e0f");
      g.fillStyle = goldGrad;
      g.strokeStyle = goldGrad;

      // Soft drop shadow onto the frosting behind the gilded silhouette
      g.shadowColor = "rgba(74, 54, 30, 0.36)";
      g.shadowBlur = 8;
      g.shadowOffsetX = 3;
      g.shadowOffsetY = 5;
    }

    g.lineCap = "round";
    g.lineJoin = "round";

    // Ground/base wire connecting Groom, Bride & Hearts
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(275, 452);
    g.quadraticCurveTo(500, 460, 748, 444);
    g.stroke();

    // ================= GROOM (Left figure, x ≈ 340) =================
    // Groom Head
    g.beginPath();
    g.ellipse(344, 88, 22, 26, -0.08, 0, Math.PI * 2);
    g.fill();
    // Hair crest
    g.beginPath();
    g.moveTo(322, 82);
    g.quadraticCurveTo(334, 52, 366, 66);
    g.quadraticCurveTo(356, 78, 326, 86);
    g.fill();

    // Groom Neck & Shoulders / Tuxedo Jacket
    g.beginPath();
    g.moveTo(334, 112);
    g.lineTo(354, 112);
    g.lineTo(382, 134);
    g.bezierCurveTo(392, 168, 386, 224, 378, 270);
    g.lineTo(318, 270);
    g.bezierCurveTo(306, 222, 304, 166, 314, 134);
    g.closePath();
    g.fill();

    // Cutout white shirt V-lapel & waistcoat detail (only on color canvas)
    if (!isBump) {
      g.save();
      g.globalCompositeOperation = "destination-out";
      g.beginPath();
      g.moveTo(342, 120);
      g.lineTo(356, 120);
      g.lineTo(350, 178);
      g.closePath();
      g.fill();
      g.restore();
    }

    // Groom Left Arm tucked at hip (delicate open silhouette curve)
    g.lineWidth = 13;
    g.beginPath();
    g.moveTo(318, 138);
    g.quadraticCurveTo(282, 198, 318, 250);
    g.stroke();

    // Groom Right Arm embracing Bride's waist
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(376, 146);
    g.quadraticCurveTo(408, 185, 424, 212);
    g.stroke();

    // Groom Legs & Trousers
    g.beginPath();
    g.moveTo(322, 266);
    g.lineTo(350, 266);
    g.lineTo(344, 448);
    g.lineTo(324, 448);
    g.closePath();
    g.fill();

    g.beginPath();
    g.moveTo(352, 266);
    g.lineTo(378, 266);
    g.lineTo(386, 448);
    g.lineTo(364, 448);
    g.closePath();
    g.fill();

    // Groom Shoes
    g.beginPath();
    g.ellipse(326, 450, 18, 7, 0, 0, Math.PI * 2);
    g.ellipse(386, 450, 18, 7, 0, 0, Math.PI * 2);
    g.fill();

    // ================= BRIDE (Center figure, x ≈ 445) =================
    // Bride Head tilted lovingly toward Groom
    g.beginPath();
    g.ellipse(420, 108, 21, 24, 0.22, 0, Math.PI * 2);
    g.fill();

    // Bride Chignon / Hair Bun
    g.beginPath();
    g.arc(443, 104, 13, 0, Math.PI * 2);
    g.fill();

    // Flowing Romantic Swirling Veil Ribbon (iconic calligraphy swirls to the right)
    g.lineWidth = 9.5;
    g.beginPath();
    g.moveTo(445, 98);
    g.bezierCurveTo(510, 56, 610, 62, 646, 108);
    g.bezierCurveTo(676, 148, 636, 206, 580, 188);
    g.bezierCurveTo(548, 178, 552, 138, 584, 140);
    g.stroke();

    g.lineWidth = 7.5;
    g.beginPath();
    g.moveTo(446, 108);
    g.bezierCurveTo(512, 96, 578, 118, 608, 174);
    g.bezierCurveTo(632, 220, 586, 258, 540, 232);
    g.stroke();

    g.lineWidth = 6.5;
    g.beginPath();
    g.moveTo(442, 118);
    g.bezierCurveTo(492, 136, 536, 174, 520, 224);
    g.stroke();

    // Bride Arms reaching gently around Groom's neck/shoulders
    g.lineWidth = 11;
    g.beginPath();
    g.moveTo(418, 152);
    g.quadraticCurveTo(388, 132, 366, 116);
    g.stroke();

    // Bride Slender Bodice
    g.beginPath();
    g.moveTo(408, 136);
    g.lineTo(434, 144);
    g.bezierCurveTo(436, 184, 434, 218, 430, 240);
    g.lineTo(404, 238);
    g.bezierCurveTo(406, 200, 404, 166, 408, 136);
    g.closePath();
    g.fill();

    // Bride Flowing Openwork Swirling Wedding Skirt (cutout filigree look like reference photo)
    g.lineWidth = 11;
    g.beginPath();
    g.moveTo(404, 238);
    g.bezierCurveTo(388, 294, 386, 354, 406, 378);
    g.bezierCurveTo(458, 396, 534, 380, 586, 326);
    g.bezierCurveTo(532, 304, 486, 272, 430, 238);
    g.closePath();
    g.stroke();

    // Inner scalloped lace folds of the dress
    g.lineWidth = 7.5;
    g.beginPath();
    g.moveTo(418, 248);
    g.quadraticCurveTo(446, 326, 496, 362);
    g.moveTo(426, 244);
    g.quadraticCurveTo(476, 306, 548, 340);
    g.stroke();

    // Bride Standing Leg + Playful Kicked-Back Leg
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(420, 368);
    g.lineTo(418, 446);
    g.stroke();

    g.beginPath();
    g.moveTo(448, 368);
    g.quadraticCurveTo(472, 404, 514, 398);
    g.stroke();

    // ================= DOUBLE HEARTS & "Mr & Mrs" (Lower Right) =================
    const drawHeartOutline = (cx: number, cy: number, size: number, lw: number) => {
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(cx, cy + size * 0.56);
      g.bezierCurveTo(
        cx - size * 0.92,
        cy + size * 0.08,
        cx - size * 0.88,
        cy - size * 0.72,
        cx,
        cy - size * 0.24,
      );
      g.bezierCurveTo(
        cx + size * 0.88,
        cy - size * 0.72,
        cx + size * 0.92,
        cy + size * 0.08,
        cx,
        cy + size * 0.56,
      );
      g.closePath();
      g.stroke();
    };

    // Larger left heart ("Mr") + tilted right heart ("Mrs")
    drawHeartOutline(618, 378, 84, 9.5);
    drawHeartOutline(706, 394, 72, 9);

    // Small decorative "&" crown swirl above heart intersection
    g.font = 'italic 700 54px Georgia, "Times New Roman", serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("&", 698, 324);

    // Crisp serif "Mr" and "Mrs" inside the double hearts
    g.font = '700 44px Georgia, "Times New Roman", serif';
    g.fillText("Mr", 614, 376);
    g.font = '700 38px Georgia, "Times New Roman", serif';
    g.fillText("Mrs", 706, 396);

    g.restore();
  };

  drawArtwork(ctx, false);
  drawArtwork(bCtx, true);

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 8;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  return { colorMap, bumpMap };
}

/**
 * Sculpts a single curved, transversely cupped 3D rose/lisianthus petal with outward-rolled lip,
 * smooth spherical-blended normals, and vertex color gradient from deep blush/cream heart to pale tip.
 */
function appendSculptedPetal(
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
  ruffleAmp: number,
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

    const rowRGB = lerpRGB(colBaseRGB, colTipRGB, Math.pow(ty, 0.74));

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
        : Math.sin(nx * Math.PI * 1.65 + rufflePhase) * ruffleAmp * petalW * Math.pow(ty, 1.35);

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
        norm.lerp(radialBlend, 0.36).normalize();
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
  const sepalBaseRGB = hexToLinearRGB("#3a6b28");
  const sepalTipRGB = hexToLinearRGB("#6ba446");
  for (let i = 0; i < 5; i++) {
    const a = spin + (i * Math.PI * 2) / 5;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const rad = new THREE.Vector3(bX.x * ca + bZ.x * sa, bX.y * ca + bZ.y * sa, bX.z * ca + bZ.z * sa);
    const tan = new THREE.Vector3(-bX.x * sa + bZ.x * ca, -bX.y * sa + bZ.y * ca, -bX.z * sa + bZ.z * ca);

    const p0 = center.clone().addScaledVector(rad, radius * 0.65).addScaledVector(tan, -radius * 0.44);
    const p1 = center.clone().addScaledVector(rad, radius * 0.65).addScaledVector(tan, radius * 0.44);
    const tip = center
      .clone()
      .addScaledVector(rad, budMode ? radius * 0.88 : radius * 1.65)
      .addScaledVector(bY, budMode ? sepalLen * 0.96 : sepalLen * 0.14);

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

type RosePalette = "butterYellow" | "softLemon" | "ivoryWhite" | "creamyWhite";

/**
 * Sculpts a full or half-open multi-ring 3D English/French garden rose in Butter-Yellow,
 * Pale Lemon, or Ivory-White palettes matching the organic botanical reference wedding cake.
 */
function appendCakeRose(
  petalPart: GeometryPart,
  leafPart: GeometryPart,
  center: THREE.Vector3,
  aimDir: THREE.Vector3,
  diameter: number,
  palette: RosePalette,
  stage: "full" | "half" | "highCup",
  rand: () => number,
) {
  const { bX, bY, bZ } = buildOrthonormalBasis(aimDir);
  const rad = diameter * 0.5;
  const spin0 = rand() * Math.PI * 2;

  const palettes: Record<
    RosePalette,
    { hB: RGB; hT: RGB; mB: RGB; mT: RGB; oB: RGB; oT: RGB }
  > = {
    butterYellow: {
      hB: hexToLinearRGB("#d6ac3c"),
      hT: hexToLinearRGB("#f2d574"),
      mB: hexToLinearRGB("#ebd074"),
      mT: hexToLinearRGB("#faeaa8"),
      oB: hexToLinearRGB("#f4e6b4"),
      oT: hexToLinearRGB("#fffbe6"),
    },
    softLemon: {
      hB: hexToLinearRGB("#dfc05a"),
      hT: hexToLinearRGB("#f7e396"),
      mB: hexToLinearRGB("#f0de98"),
      mT: hexToLinearRGB("#fcf3c7"),
      oB: hexToLinearRGB("#f7efd0"),
      oT: hexToLinearRGB("#fffdf2"),
    },
    ivoryWhite: {
      hB: hexToLinearRGB("#d4d3b8"),
      hT: hexToLinearRGB("#f2f2e4"),
      mB: hexToLinearRGB("#e6e6da"),
      mT: hexToLinearRGB("#fafaf4"),
      oB: hexToLinearRGB("#f0f0e8"),
      oT: hexToLinearRGB("#ffffff"),
    },
    creamyWhite: {
      hB: hexToLinearRGB("#ddd3b0"),
      hT: hexToLinearRGB("#f6f0dc"),
      mB: hexToLinearRGB("#ece6d2"),
      mT: hexToLinearRGB("#fcfaf2"),
      oB: hexToLinearRGB("#f4f1e6"),
      oT: hexToLinearRGB("#ffffff"),
    },
  };

  const pal = palettes[palette];
  appendRoseCalyx(leafPart, center, bX, bY, bZ, rad * 0.3, rad * 0.48, false, spin0);

  const rings =
    stage === "highCup"
      ? [
          { count: 5, rBase: rad * 0.06, h: rad * 0.94, w: rad * 0.68, tilt: 0.14, cup: 0.36, curl: 0.05, skew: 0.74, cB: pal.hB, cT: pal.hT, sx: 3, sy: 2, aOff: spin0 },
          { count: 6, rBase: rad * 0.14, h: rad * 1.04, w: rad * 0.86, tilt: 0.28, cup: 0.33, curl: 0.14, skew: 0.5, cB: pal.mB, cT: pal.mT, sx: 4, sy: 3, aOff: spin0 + 0.55 },
          { count: 7, rBase: rad * 0.22, h: rad * 1.08, w: rad * 0.98, tilt: 0.46, cup: 0.28, curl: 0.2, skew: 0.28, cB: pal.oB, cT: pal.oT, sx: 4, sy: 3, aOff: spin0 + 1.12 },
        ]
      : stage === "half"
        ? [
            { count: 5, rBase: rad * 0.07, h: rad * 0.78, w: rad * 0.66, tilt: 0.16, cup: 0.34, curl: 0.06, skew: 0.68, cB: pal.hB, cT: pal.hT, sx: 3, sy: 2, aOff: spin0 },
            { count: 6, rBase: rad * 0.16, h: rad * 0.92, w: rad * 0.88, tilt: 0.36, cup: 0.3, curl: 0.16, skew: 0.45, cB: pal.mB, cT: pal.mT, sx: 4, sy: 3, aOff: spin0 + 0.55 },
            { count: 7, rBase: rad * 0.24, h: rad * 0.98, w: rad * 1.02, tilt: 0.58, cup: 0.26, curl: 0.24, skew: 0.26, cB: pal.oB, cT: pal.oT, sx: 4, sy: 3, aOff: spin0 + 1.12 },
          ]
        : [
            // Lush 5-ring deeply cupped English Garden Rose (rich quartered rosette center!)
            { count: 5, rBase: rad * 0.06, h: rad * 0.66, w: rad * 0.6, tilt: 0.15, cup: 0.36, curl: 0.04, skew: 0.78, cB: pal.hB, cT: pal.hT, sx: 3, sy: 2, aOff: spin0 },
            { count: 6, rBase: rad * 0.13, h: rad * 0.8, w: rad * 0.78, tilt: 0.3, cup: 0.33, curl: 0.12, skew: 0.56, cB: pal.hB, cT: pal.mT, sx: 3, sy: 2, aOff: spin0 + 0.48 },
            { count: 7, rBase: rad * 0.2, h: rad * 0.92, w: rad * 0.94, tilt: 0.48, cup: 0.3, curl: 0.19, skew: 0.36, cB: pal.mB, cT: pal.mT, sx: 4, sy: 3, aOff: spin0 + 0.98 },
            { count: 8, rBase: rad * 0.27, h: rad * 1.0, w: rad * 1.06, tilt: 0.68, cup: 0.26, curl: 0.25, skew: 0.22, cB: pal.mB, cT: pal.oT, sx: 4, sy: 3, aOff: spin0 + 1.48 },
            { count: 9, rBase: rad * 0.33, h: rad * 1.06, w: rad * 1.14, tilt: 0.88, cup: 0.22, curl: 0.3, skew: 0.14, cB: pal.oB, cT: pal.oT, sx: 4, sy: 3, aOff: spin0 + 1.98 },
          ];

  rings.forEach((ring, rIdx) => {
    for (let p = 0; p < ring.count; p++) {
      const azim = ring.aOff + (p * Math.PI * 2) / ring.count + (rand() - 0.5) * 0.14;
      const hVar = ring.h * (0.94 + rand() * 0.12);
      const wVar = ring.w * (0.94 + rand() * 0.12);
      const tiltVar = ring.tilt + (rand() - 0.5) * 0.07;
      const ringCenter = center.clone().addScaledVector(bY, (rings.length - 1 - rIdx) * rad * 0.032);

      appendSculptedPetal(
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
        0.034,
        ring.cB,
        ring.cT,
        ring.sx,
        ring.sy,
        false,
      );
    }
  });
}

/**
 * Sculpts a big, lush, cloud-like White Garden Peony (Hoa Mẫu Đơn Trắng) with 5 densely ruffled,
 * deeply cupped snow-white/ivory rings forming a plump spherical bloom like the reference cake topper.
 */
function appendWhitePeony(
  petalPart: GeometryPart,
  leafPart: GeometryPart,
  center: THREE.Vector3,
  aimDir: THREE.Vector3,
  diameter: number,
  rand: () => number,
) {
  const { bX, bY, bZ } = buildOrthonormalBasis(aimDir);
  const rad = diameter * 0.5;
  const spin0 = rand() * Math.PI * 2;

  appendRoseCalyx(leafPart, center, bX, bY, bZ, rad * 0.3, rad * 0.44, false, spin0);

  const coreBase = hexToLinearRGB("#d8d8c2");
  const coreTip = hexToLinearRGB("#f7f7ee");
  const midBase = hexToLinearRGB("#e5e6dc");
  const midTip = hexToLinearRGB("#ffffff");
  const outBase = hexToLinearRGB("#ededeb");
  const outTip = hexToLinearRGB("#ffffff");

  const peonyRings = [
    { count: 6, rBase: rad * 0.04, h: rad * 0.78, w: rad * 0.72, tilt: 0.16, cup: 0.38, curl: 0.06, ruffle: 0.075, cB: coreBase, cT: coreTip, sx: 3, sy: 2, aOff: spin0 },
    { count: 7, rBase: rad * 0.11, h: rad * 0.9, w: rad * 0.88, tilt: 0.34, cup: 0.34, curl: 0.14, ruffle: 0.07, cB: coreBase, cT: midTip, sx: 3, sy: 2, aOff: spin0 + 0.45 },
    { count: 8, rBase: rad * 0.19, h: rad * 1.0, w: rad * 1.02, tilt: 0.54, cup: 0.3, curl: 0.2, ruffle: 0.065, cB: midBase, cT: midTip, sx: 4, sy: 3, aOff: spin0 + 0.92 },
    { count: 9, rBase: rad * 0.26, h: rad * 1.08, w: rad * 1.14, tilt: 0.76, cup: 0.25, curl: 0.26, ruffle: 0.058, cB: midBase, cT: outTip, sx: 4, sy: 3, aOff: spin0 + 1.4 },
    { count: 8, rBase: rad * 0.32, h: rad * 1.12, w: rad * 1.22, tilt: 0.98, cup: 0.2, curl: 0.32, ruffle: 0.05, cB: outBase, cT: outTip, sx: 3, sy: 2, aOff: spin0 + 1.88 },
  ];

  peonyRings.forEach((ring, rIdx) => {
    for (let p = 0; p < ring.count; p++) {
      const azim = ring.aOff + (p * Math.PI * 2) / ring.count + (rand() - 0.5) * 0.22;
      const ringCenter = center.clone().addScaledVector(bY, (peonyRings.length - 1 - rIdx) * rad * 0.044);
      appendSculptedPetal(
        petalPart,
        ringCenter,
        bX,
        bY,
        bZ,
        azim,
        ring.rBase,
        ring.h * (0.9 + rand() * 0.2),
        ring.w * (0.92 + rand() * 0.16),
        ring.tilt + (rand() - 0.5) * 0.1,
        ring.cup,
        ring.curl,
        0.38,
        azim * 3.1 + rIdx,
        ring.ruffle,
        ring.cB,
        ring.cT,
        ring.sx,
        ring.sy,
        false,
      );
    }
  });
}

/**
 * Sculpts a small crisp White Ranunculus / Daisy-Anemone Accent Blossom with a fresh olive-lime
 * button center and two clean overlapping rings of snowy white petals.
 */
function appendWhiteRanunculusAccent(
  petalPart: GeometryPart,
  leafPart: GeometryPart,
  center: THREE.Vector3,
  aimDir: THREE.Vector3,
  diameter: number,
  rand: () => number,
) {
  const { bX, bY, bZ } = buildOrthonormalBasis(aimDir);
  const rad = diameter * 0.5;
  const spin0 = rand() * Math.PI * 2;

  appendRoseCalyx(leafPart, center, bX, bY, bZ, rad * 0.28, rad * 0.42, false, spin0);

  const eyeBase = hexToLinearRGB("#5a7c2c");
  const eyeTip = hexToLinearRGB("#a8c764");
  const petalBase = hexToLinearRGB("#e6ead8");
  const petalTip = hexToLinearRGB("#ffffff");

  // Compact lime-olive button center
  for (let i = 0; i < 6; i++) {
    const a = spin0 + (i * Math.PI * 2) / 6;
    appendSculptedPetal(
      petalPart,
      center.clone().addScaledVector(bY, rad * 0.06),
      bX,
      bY,
      bZ,
      a,
      rad * 0.04,
      rad * 0.28,
      rad * 0.28,
      0.32,
      0.35,
      0.04,
      0.2,
      a,
      0.02,
      eyeBase,
      eyeTip,
      2,
      1,
      false,
    );
  }

  // Two crisp snow-white rounded petal rings
  [
    { count: 8, r: rad * 0.16, h: rad * 0.82, w: rad * 0.62, tilt: 0.72, off: spin0 + 0.2 },
    { count: 10, r: rad * 0.22, h: rad * 0.98, w: rad * 0.68, tilt: 0.98, off: spin0 + 0.52 },
  ].forEach((tier) => {
    for (let i = 0; i < tier.count; i++) {
      const a = tier.off + (i * Math.PI * 2) / tier.count + (rand() - 0.5) * 0.1;
      appendSculptedPetal(
        petalPart,
        center,
        bX,
        bY,
        bZ,
        a,
        tier.r,
        tier.h * (0.94 + rand() * 0.12),
        tier.w,
        tier.tilt,
        0.18,
        0.12,
        0.08,
        a * 2,
        0.024,
        petalBase,
        petalTip,
        2,
        2,
        false,
      );
    }
  });
}

/**
 * Helper to append a single plump 4-petal hydrangea / viburnum floret oriented along `floretNormal`.
 */
function appendSingleHydrangeaFloret(
  petalPart: GeometryPart,
  pos: THREE.Vector3,
  floretNormal: THREE.Vector3,
  sepalLen: number,
  colBase: RGB,
  colTip: RGB,
  rand: () => number,
) {
  const { bX, bY, bZ } = buildOrthonormalBasis(floretNormal);
  const spin = rand() * Math.PI * 2;
  for (let k = 0; k < 4; k++) {
    const a = spin + (k * Math.PI) / 2 + (rand() - 0.5) * 0.16;
    appendSculptedPetal(
      petalPart,
      pos,
      bX,
      bY,
      bZ,
      a,
      sepalLen * 0.08,
      sepalLen * (0.9 + rand() * 0.2),
      sepalLen * 0.96,
      0.86,
      0.22,
      0.08,
      0.05,
      a,
      0.02,
      colBase,
      colTip,
      2,
      1,
      false,
    );
  }
}

/**
 * Sculpts a pillowy Chartreuse-Lime to Creamy-White Hydrangea Cluster (Cẩm Tú Cầu xanh cốm - trắng kem),
 * ideal for lush organic mounds and cascading floral tails over cake tier edges.
 */
function appendChartreuseHydrangeaCluster(
  petalPart: GeometryPart,
  center: THREE.Vector3,
  aimDir: THREE.Vector3,
  radius: number,
  floretCount: number,
  greenness: number, // 0.0 = mostly cream-ivory with hint of lime, 1.0 = vibrant fresh lime-green viburnum
  rand: () => number,
) {
  const { bX, bY, bZ } = buildOrthonormalBasis(aimDir);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  const limeBase = hexToLinearRGB("#66922d");
  const limeTip = hexToLinearRGB("#a7cc5c");
  const chartBase = hexToLinearRGB("#9ec25e");
  const chartTip = hexToLinearRGB("#d8e6a2");
  const creamBase = hexToLinearRGB("#dce2be");
  const creamTip = hexToLinearRGB("#f9faf0");

  for (let i = 0; i < floretCount; i++) {
    const f = (i + 0.5) / floretCount;
    const cosT = THREE.MathUtils.lerp(0.96, -0.18, Math.pow(f, 0.9));
    const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
    const phi = i * goldenAngle + rand() * 0.25;
    const rScale = radius * (0.88 + rand() * 0.22);

    const ca = Math.cos(phi);
    const sa = Math.sin(phi);
    const dir = new THREE.Vector3(
      bX.x * ca * sinT + bZ.x * sa * sinT + bY.x * cosT,
      bX.y * ca * sinT + bZ.y * sa * sinT + bY.y * cosT,
      bX.z * ca * sinT + bZ.z * sa * sinT + bY.z * cosT,
    ).normalize();

    const pos = center.clone().addScaledVector(dir, rScale);
    const tone = THREE.MathUtils.clamp(greenness + (rand() - 0.5) * 0.45, 0, 1);
    const colBase = tone > 0.55 ? lerpRGB(chartBase, limeBase, (tone - 0.55) / 0.45) : lerpRGB(creamBase, chartBase, tone / 0.55);
    const colTip = tone > 0.55 ? lerpRGB(chartTip, limeTip, (tone - 0.55) / 0.45) : lerpRGB(creamTip, chartTip, tone / 0.55);

    const sepalLen = radius * (greenness > 0.75 ? 0.34 : 0.46) * (0.86 + rand() * 0.28);
    appendSingleHydrangeaFloret(petalPart, pos, dir, sepalLen, colBase, colTip, rand);
  }
}

/**
 * Sculpts a cascading tapered tail of chartreuse & ivory hydrangea florets spilling gracefully
 * down over a buttercream tier edge (matching the signature botanical cascade in the reference photo).
 */
function appendHydrangeaCascade(
  petalPart: GeometryPart,
  startPos: THREE.Vector3,
  ctrlPos: THREE.Vector3,
  endPos: THREE.Vector3,
  outDir: THREE.Vector3,
  baseWidth: number,
  steps: number,
  rand: () => number,
) {
  const curve = new THREE.QuadraticBezierCurve3(startPos, ctrlPos, endPos);
  for (let i = 0; i < steps; i++) {
    const t = steps > 1 ? i / (steps - 1) : 0;
    const pt = curve.getPoint(t);
    const r = baseWidth * THREE.MathUtils.lerp(1.0, 0.42, t);
    const count = Math.max(7, Math.round(THREE.MathUtils.lerp(14, 7, t)));
    const greenness = THREE.MathUtils.lerp(0.45, 0.72, t);
    appendChartreuseHydrangeaCluster(petalPart, pt, outDir, r, count, greenness, rand);
  }
}

/**
 * Sculpts a rounded silvery-sage Eucalyptus leaf (broad oval/orbicular coin silhouette)
 * characteristic of silver dollar eucalyptus trailing down luxury organic wedding cakes.
 */
function appendEucalyptusLeaf(
  leafPart: GeometryPart,
  basePos: THREE.Vector3,
  growDir: THREE.Vector3,
  length: number,
  width: number,
  cupDepth: number,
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
  const pushV = (lx: number, ly: number, lz: number, u: number, v: number, shade: number) => {
    pt.copy(basePos).addScaledVector(xAxis, lx).addScaledVector(yAxis, ly).addScaledVector(zAxis, lz);
    nrm.copy(yAxis).addScaledVector(xAxis, (lx / Math.max(0.01, width)) * 0.25).normalize();
    leafPart.positions.push(pt.x, pt.y, pt.z);
    leafPart.normals.push(nrm.x, nrm.y, nrm.z);
    leafPart.uvs.push(u, v);
    leafPart.colors.push(leafRGB[0] * shade, leafRGB[1] * shade, leafRGB[2] * shade);
  };

  // Broad rounded oval silver-dollar eucalyptus leaf (8 vertices, 8 triangles)
  pushV(0, 0, 0, 0.5, 0.02, 0.88);
  pushV(-width * 0.48, cupDepth, length * 0.34, 0.06, 0.34, 0.98);
  pushV(0, -cupDepth * 0.25, length * 0.38, 0.5, 0.38, 0.94);
  pushV(width * 0.48, cupDepth, length * 0.34, 0.94, 0.34, 0.98);
  pushV(-width * 0.46, cupDepth * 0.8, length * 0.72, 0.08, 0.72, 1.03);
  pushV(0, -cupDepth * 0.15, length * 0.74, 0.5, 0.74, 1.0);
  pushV(width * 0.46, cupDepth * 0.8, length * 0.72, 0.92, 0.72, 1.03);
  pushV(0, cupDepth * 0.15, length, 0.5, 0.98, 1.05);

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
 * Sculpts a graceful trailing Silver-Sage Eucalyptus sprig hugging a buttercream tier wall
 * (delicate curved stem + paired round-oval dusty sage-green eucalyptus leaves).
 */
function appendTrailingEucalyptusSprig(
  leafPart: GeometryPart,
  startPos: THREE.Vector3,
  ctrlPos: THREE.Vector3,
  endPos: THREE.Vector3,
  outDir: THREE.Vector3,
  pairCount: number,
  leafScale: number,
  rand: () => number,
) {
  const stemRGB = hexToLinearRGB("#556e5c");
  appendCurvedStem(leafPart, startPos, ctrlPos, endPos, 0.0038, 0.002, 6, stemRGB);

  const curve = new THREE.QuadraticBezierCurve3(startPos, ctrlPos, endPos);
  const EUCALYPTUS_COLORS = ["#668274", "#7b9888", "#587366", "#8aa696"];

  for (let i = 0; i < pairCount; i++) {
    const t = THREE.MathUtils.lerp(0.24, 0.95, pairCount > 1 ? i / (pairCount - 1) : 1);
    const node = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    const sideAxis = new THREE.Vector3().crossVectors(outDir, tan);
    if (sideAxis.lengthSq() < 1e-5) sideAxis.set(1, 0, 0);
    sideAxis.normalize();

    const sizeFactor = THREE.MathUtils.lerp(1.08, 0.68, t) * leafScale;
    const lLen = (0.068 + rand() * 0.018) * sizeFactor;
    const lWid = lLen * (0.78 + rand() * 0.14);

    [-1, 1].forEach((sgn) => {
      const col = hexToLinearRGB(EUCALYPTUS_COLORS[Math.floor(rand() * EUCALYPTUS_COLORS.length)]);
      const dir = tan
        .clone()
        .multiplyScalar(0.55)
        .addScaledVector(sideAxis, sgn * 0.72)
        .addScaledVector(outDir, 0.32)
        .normalize();
      appendEucalyptusLeaf(
        leafPart,
        node,
        dir,
        lLen,
        lWid,
        lWid * 0.14,
        sgn * 0.25 + (rand() - 0.5) * 0.25,
        col,
      );
    });
  }
}

/**
 * Sculpts a curved V-creased botanical rose leaflet in rich deep matte greens.
 */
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
  const pushV = (
    lx: number,
    ly: number,
    lz: number,
    u: number,
    v: number,
    nx: number,
    ny: number,
    nz: number,
    shade: number,
  ) => {
    pt.copy(basePos).addScaledVector(xAxis, lx).addScaledVector(yAxis, ly).addScaledVector(zAxis, lz);
    nrm.set(0, 0, 0).addScaledVector(xAxis, nx).addScaledVector(yAxis, ny).addScaledVector(zAxis, nz).normalize();
    leafPart.positions.push(pt.x, pt.y, pt.z);
    leafPart.normals.push(nrm.x, nrm.y, nrm.z);
    leafPart.uvs.push(u, v);
    leafPart.colors.push(leafRGB[0] * shade, leafRGB[1] * shade, leafRGB[2] * shade);
  };

  pushV(0, 0, 0, 0.5, 0.03, 0, 0.98, -0.18, 0.82);
  pushV(-width * 0.5, vFold, length * 0.36, 0.04, 0.38, -0.34, 0.94, 0.04, 0.96);
  pushV(0, -archDrop * 0.14, length * 0.38, 0.5, 0.4, 0, 0.99, 0.08, 0.92);
  pushV(width * 0.5, vFold, length * 0.36, 0.96, 0.38, 0.34, 0.94, 0.04, 0.96);
  pushV(-width * 0.38, vFold * 0.72 - archDrop * 0.46, length * 0.74, 0.12, 0.74, -0.28, 0.91, 0.28, 1.04);
  pushV(0, -archDrop * 0.54, length * 0.75, 0.5, 0.75, 0, 0.94, 0.32, 0.98);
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

/**
 * Appends a smooth tapered 3D botanical stem along a quadratic Bezier curve.
 */
function appendCurvedStem(
  leafPart: GeometryPart,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  rStart: number,
  rEnd: number,
  segments: number,
  stemRGB: RGB,
) {
  const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
  const sides = 5;
  const ringStarts: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    const { bX, bZ } = buildOrthonormalBasis(tan);
    const r = THREE.MathUtils.lerp(rStart, rEnd, t);

    ringStarts.push(leafPart.positions.length / 3);
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const n = new THREE.Vector3(
        bX.x * ca + bZ.x * sa,
        bX.y * ca + bZ.y * sa,
        bX.z * ca + bZ.z * sa,
      ).normalize();
      leafPart.positions.push(pt.x + n.x * r, pt.y + n.y * r, pt.z + n.z * r);
      leafPart.normals.push(n.x, n.y, n.z);
      leafPart.uvs.push(s / sides, t);
      leafPart.colors.push(stemRGB[0], stemRGB[1], stemRGB[2]);
    }
  }

  for (let i = 0; i < segments; i++) {
    const r0 = ringStarts[i];
    const r1 = ringStarts[i + 1];
    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      leafPart.indices.push(r0 + s, r0 + sn, r1 + sn, r0 + s, r1 + sn, r1 + s);
    }
  }
}

export function WeddingCake3D({
  position = [0, 1.195, 0],
  rotationY = -0.24,
  wireframe,
}: WeddingCake3DProps) {
  const pipedShellInstRef = useRef<THREE.InstancedMesh>(null);

  const {
    tierGeos,
    emblemGeo,
    petalGeo,
    foliageGeo,
    shellBeadGeo,
    shellBeadMatrices,
    buttercreamTex,
    emblemTex,
    petalMat,
    foliageMat,
  } = useMemo(() => {
    const rand = makeSeededRand(20261128);

    // 1. Five tall buttercream tiers with sculpted waves & soft rounded shoulders
    const tGeos = CAKE_TIERS.map((spec) => buildButtercreamTierGeometry(spec));

    // 2. Curved metallic gold Bride & Groom + "Mr & Mrs" emblem hugging front of Tier 5
    const topTier = CAKE_TIERS[4];
    // Centered slightly right of front (+Z = angle 0) so the left floral shoulder frames it gracefully
    const emblemArc = 1.92;
    const emblemStart = -0.76;
    const eGeo = new THREE.CylinderGeometry(
      topTier.radius + 0.0048,
      topTier.radius + 0.0048,
      topTier.height * 0.9,
      36,
      1,
      true,
      emblemStart,
      emblemArc,
    );

    // 3. Hand-piped buttercream shell / pearl borders around every tier seam
    const sBeadGeo = new THREE.SphereGeometry(0.0185, 8, 6);
    const matrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    CAKE_TIERS.forEach((tier, tIdx) => {
      const seamR = tier.radius + 0.011;
      const seamY = tier.yBot + 0.014;
      const beadScale = tIdx === 0 ? 1.08 : tIdx >= 3 ? 0.88 : 0.98;
      const spacing = 0.032 * beadScale;
      const count = Math.max(26, Math.round((Math.PI * 2 * seamR) / spacing));

      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2;
        dummy.position.set(Math.sin(theta) * seamR, seamY, Math.cos(theta) * seamR);
        // Slightly angled overlapping piped shell bead orientation
        dummy.rotation.set(0.18, theta + 0.35, 0.22);
        dummy.scale.set(1.24 * beadScale, 0.88 * beadScale, 0.94 * beadScale);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());
      }
    });

    // 4. Sculpted 3D Organic Botanical Cascades (White Peonies, Butter-Yellow Garden Roses,
    //    Chartreuse-Cream Hydrangeas, Green Viburnum Poms & Trailing Silver-Sage Eucalyptus)
    const petalPart = createGeometryPart();
    const leafPart = createGeometryPart();

    const LEAF_GREENS = ["#1f441c", "#2a5524", "#35642e", "#244b20", "#426f37"];
    const addLeavesFan = (
      center: THREE.Vector3,
      outDir: THREE.Vector3,
      count: number,
      lenRange: [number, number],
      spreadAngle = 1.35,
    ) => {
      const { bX, bY, bZ } = buildOrthonormalBasis(outDir);
      for (let i = 0; i < count; i++) {
        const u = count > 1 ? i / (count - 1) - 0.5 : 0;
        const az = u * Math.PI * 1.55 + (rand() - 0.5) * 0.35;
        const dir = bY
          .clone()
          .multiplyScalar(0.24 + rand() * 0.24)
          .addScaledVector(bX, Math.cos(az) * spreadAngle)
          .addScaledVector(bZ, Math.sin(az) * spreadAngle)
          .normalize();
        const len = THREE.MathUtils.lerp(lenRange[0], lenRange[1], rand());
        const w = len * (0.54 + rand() * 0.16);
        appendVCreasedRoseLeaflet(
          leafPart,
          center.clone().addScaledVector(outDir, -0.012),
          dir,
          len,
          w,
          len * 0.16,
          w * 0.22,
          (rand() - 0.5) * 0.45,
          hexToLinearRGB(LEAF_GREENS[Math.floor(rand() * LEAF_GREENS.length)]),
        );
      }
    };

    // -----------------------------------------------------------------------
    // CLUSTER A: GRAND ORGANIC CROWN TOPPER (Top of Tier 5, y = 1.76)
    // Giant fluffy White Peony hero crown + Butter-Yellow Garden Rose + Chartreuse Hydrangeas & Silver Eucalyptus
    // -----------------------------------------------------------------------
    const crownY = topTier.yBot + topTier.height; // 1.76

    // Hero giant fluffy White Peony crowning the cake top (exact signature silhouette from reference photo!)
    appendWhitePeony(
      petalPart,
      leafPart,
      new THREE.Vector3(0.03, crownY + 0.115, 0.045),
      new THREE.Vector3(0.14, 0.88, 0.44),
      0.23,
      rand,
    );

    // Companion lush Butter-Yellow English Garden Rose nestled beside the white peony
    appendCakeRose(
      petalPart,
      leafPart,
      new THREE.Vector3(-0.11, crownY + 0.085, 0.085),
      new THREE.Vector3(-0.46, 0.65, 0.6),
      0.168,
      "butterYellow",
      "full",
      rand,
    );

    // Supporting crown blooms around 360° (ivory roses, soft lemon rose, white ranunculus)
    appendCakeRose(
      petalPart,
      leafPart,
      new THREE.Vector3(0.135, crownY + 0.068, 0.03),
      new THREE.Vector3(0.72, 0.56, 0.36),
      0.148,
      "softLemon",
      "full",
      rand,
    );
    appendWhitePeony(
      petalPart,
      leafPart,
      new THREE.Vector3(-0.075, crownY + 0.078, -0.095),
      new THREE.Vector3(-0.4, 0.72, -0.56),
      0.175,
      rand,
    );
    appendCakeRose(
      petalPart,
      leafPart,
      new THREE.Vector3(0.085, crownY + 0.082, -0.105),
      new THREE.Vector3(0.42, 0.7, -0.58),
      0.155,
      "ivoryWhite",
      "full",
      rand,
    );
    appendWhiteRanunculusAccent(
      petalPart,
      leafPart,
      new THREE.Vector3(-0.148, crownY + 0.048, -0.015),
      new THREE.Vector3(-0.82, 0.52, -0.1),
      0.095,
      rand,
    );

    // Fresh chartreuse-cream hydrangea cluster & bright lime viburnum pom spilling over the top edge
    appendChartreuseHydrangeaCluster(
      petalPart,
      new THREE.Vector3(-0.035, crownY + 0.055, 0.165),
      new THREE.Vector3(-0.15, 0.42, 0.88),
      0.082,
      20,
      0.42,
      rand,
    );
    appendChartreuseHydrangeaCluster(
      petalPart,
      new THREE.Vector3(0.095, crownY + 0.035, 0.155),
      new THREE.Vector3(0.35, 0.34, 0.86),
      0.068,
      16,
      0.62,
      rand,
    );
    appendChartreuseHydrangeaCluster(
      petalPart,
      new THREE.Vector3(-0.165, crownY + 0.035, 0.095),
      new THREE.Vector3(-0.78, 0.36, 0.5),
      0.054,
      18,
      0.88,
      rand,
    );

    // Deep forest-green leaf bed + subtle trailing silver eucalyptus framing the crown
    addLeavesFan(new THREE.Vector3(0, crownY + 0.025, 0.02), new THREE.Vector3(0, 1, 0.1), 16, [0.11, 0.18], 1.55);
    appendTrailingEucalyptusSprig(
      leafPart,
      new THREE.Vector3(-0.17, crownY + 0.02, 0.12),
      new THREE.Vector3(-0.22, crownY - 0.04, 0.15),
      new THREE.Vector3(-0.23, crownY - 0.12, 0.17),
      new THREE.Vector3(-0.7, 0.15, 0.7).normalize(),
      4,
      0.88,
      rand,
    );

    // -----------------------------------------------------------------------
    // CLUSTER B: UPPER-LEFT SHOULDER (Tier 5 / Tier 4 Ledge, y ≈ 1.445)
    // Lush organic Butter-Yellow Rose + White Peony + Chartreuse Hydrangea Cascade framing the gold emblem
    // -----------------------------------------------------------------------
    const t4Top = CAKE_TIERS[3].yBot + CAKE_TIERS[3].height; // 1.445
    const r45 = 0.295;

    appendCakeRose(petalPart, leafPart, cylPt(r45 + 0.035, -52, t4Top + 0.072), cylAim(-52, 0.24), 0.19, "butterYellow", "full", rand);
    appendWhitePeony(petalPart, leafPart, cylPt(r45 + 0.048, -74, t4Top + 0.038), cylAim(-74, 0.18), 0.185, rand);
    appendCakeRose(petalPart, leafPart, cylPt(r45 + 0.035, -34, t4Top + 0.035), cylAim(-34, 0.18), 0.138, "ivoryWhite", "full", rand);
    appendWhiteRanunculusAccent(petalPart, leafPart, cylPt(r45 + 0.038, -64, t4Top + 0.145), cylAim(-64, 0.42), 0.095, rand);

    // Vibrant green viburnum pom + cascading chartreuse-cream hydrangea spilling down Tier 4
    appendChartreuseHydrangeaCluster(petalPart, cylPt(r45 + 0.042, -88, t4Top + 0.078), cylAim(-88, 0.22), 0.056, 18, 0.88, rand);
    appendHydrangeaCascade(
      petalPart,
      cylPt(r45 + 0.048, -48, t4Top + 0.015),
      cylPt(r45 + 0.068, -56, t4Top - 0.075),
      cylPt(r45 + 0.064, -60, t4Top - 0.165),
      cylAim(-56, 0.06),
      0.072,
      4,
      rand,
    );

    addLeavesFan(cylPt(r45 + 0.01, -58, t4Top + 0.05), cylAim(-58, 0.2), 13, [0.1, 0.16], 1.45);
    appendTrailingEucalyptusSprig(
      leafPart,
      cylPt(r45 + 0.04, -44, t4Top + 0.01),
      cylPt(r45 + 0.065, -40, t4Top - 0.095),
      cylPt(r45 + 0.06, -38, t4Top - 0.19),
      cylAim(-40, 0.04),
      5,
      0.92,
      rand,
    );
    appendTrailingEucalyptusSprig(
      leafPart,
      cylPt(r45 + 0.04, -72, t4Top),
      cylPt(r45 + 0.065, -80, t4Top - 0.085),
      cylPt(r45 + 0.06, -84, t4Top - 0.165),
      cylAim(-80, 0.04),
      4,
      0.86,
      rand,
    );

    // -----------------------------------------------------------------------
    // CLUSTER C: MID-RIGHT CASCADE (Tier 4 / Tier 3 Ledge, y ≈ 1.145)
    // Signature White Peony + Butter-Yellow Rose + Chartreuse Hydrangea Waterfall & Eucalyptus
    // -----------------------------------------------------------------------
    const t3Top = CAKE_TIERS[2].yBot + CAKE_TIERS[2].height; // 1.145
    const r34 = 0.385;

    appendWhitePeony(petalPart, leafPart, cylPt(r34 + 0.04, 48, t3Top + 0.072), cylAim(48, 0.24), 0.198, rand);
    appendCakeRose(petalPart, leafPart, cylPt(r34 + 0.045, 68, t3Top + 0.095), cylAim(68, 0.3), 0.175, "butterYellow", "full", rand);
    appendCakeRose(petalPart, leafPart, cylPt(r34 + 0.045, 28, t3Top + 0.03), cylAim(26, 0.18), 0.145, "creamyWhite", "full", rand);
    appendWhiteRanunculusAccent(petalPart, leafPart, cylPt(r34 + 0.042, 58, t3Top + 0.155), cylAim(58, 0.42), 0.096, rand);
    appendChartreuseHydrangeaCluster(petalPart, cylPt(r34 + 0.046, 84, t3Top + 0.048), cylAim(84, 0.16), 0.058, 18, 0.9, rand);

    appendHydrangeaCascade(
      petalPart,
      cylPt(r34 + 0.055, 42, t3Top + 0.018),
      cylPt(r34 + 0.078, 52, t3Top - 0.082),
      cylPt(r34 + 0.072, 58, t3Top - 0.18),
      cylAim(52, 0.04),
      0.078,
      4,
      rand,
    );

    addLeavesFan(cylPt(r34 + 0.01, 54, t3Top + 0.05), cylAim(54, 0.2), 14, [0.11, 0.17], 1.5);
    appendTrailingEucalyptusSprig(
      leafPart,
      cylPt(r34 + 0.048, 36, t3Top + 0.01),
      cylPt(r34 + 0.075, 32, t3Top - 0.095),
      cylPt(r34 + 0.068, 30, t3Top - 0.2),
      cylAim(32, 0.04),
      5,
      0.95,
      rand,
    );
    appendTrailingEucalyptusSprig(
      leafPart,
      cylPt(r34 + 0.048, 70, t3Top + 0.01),
      cylPt(r34 + 0.072, 76, t3Top - 0.09),
      cylPt(r34 + 0.065, 80, t3Top - 0.18),
      cylAim(76, 0.04),
      4,
      0.9,
      rand,
    );

    // -----------------------------------------------------------------------
    // CLUSTER D: LOWER-MID BRIDGE (Tier 3 / Tier 2 Ledge, y ≈ 0.825)
    // Right lush cascade + Left hero Butter-Yellow & White Peony cluster (clean organic silhouette!)
    // -----------------------------------------------------------------------
    const t2Top = CAKE_TIERS[1].yBot + CAKE_TIERS[1].height; // 0.825
    const r23 = 0.49;

    // Right lush cluster
    appendCakeRose(petalPart, leafPart, cylPt(r23 + 0.048, 50, t2Top + 0.062), cylAim(50, 0.2), 0.205, "butterYellow", "full", rand);
    appendWhitePeony(petalPart, leafPart, cylPt(r23 + 0.045, 70, t2Top + 0.108), cylAim(70, 0.32), 0.202, rand);
    appendCakeRose(petalPart, leafPart, cylPt(r23 + 0.05, 28, t2Top + 0.038), cylAim(26, 0.18), 0.155, "ivoryWhite", "full", rand);
    appendChartreuseHydrangeaCluster(petalPart, cylPt(r23 + 0.052, 82, t2Top + 0.032), cylAim(82, 0.12), 0.06, 18, 0.88, rand);
    appendHydrangeaCascade(
      petalPart,
      cylPt(r23 + 0.058, 44, t2Top + 0.01),
      cylPt(r23 + 0.082, 52, t2Top - 0.095),
      cylPt(r23 + 0.075, 56, t2Top - 0.2),
      cylAim(50, 0.04),
      0.084,
      4,
      rand,
    );
    addLeavesFan(cylPt(r23 + 0.01, 54, t2Top + 0.05), cylAim(54, 0.2), 14, [0.11, 0.18], 1.5);
    appendTrailingEucalyptusSprig(
      leafPart,
      cylPt(r23 + 0.05, 36, t2Top + 0.01),
      cylPt(r23 + 0.078, 34, t2Top - 0.1),
      cylPt(r23 + 0.072, 33, t2Top - 0.21),
      cylAim(34, 0.04),
      5,
      0.98,
      rand,
    );

    // Left hero Butter-Yellow Garden Rose + White Peony + Green Viburnum + Chartreuse Cascade
    appendCakeRose(petalPart, leafPart, cylPt(r23 + 0.048, -54, t2Top + 0.068), cylAim(-54, 0.2), 0.205, "butterYellow", "full", rand);
    appendWhitePeony(petalPart, leafPart, cylPt(r23 + 0.048, -34, t2Top + 0.048), cylAim(-34, 0.18), 0.172, rand);
    appendWhiteRanunculusAccent(petalPart, leafPart, cylPt(r23 + 0.045, -72, t2Top + 0.08), cylAim(-72, 0.26), 0.105, rand);
    appendChartreuseHydrangeaCluster(petalPart, cylPt(r23 + 0.054, -74, t2Top + 0.012), cylAim(-74, 0.12), 0.062, 20, 0.9, rand);
    appendHydrangeaCascade(
      petalPart,
      cylPt(r23 + 0.056, -46, t2Top + 0.005),
      cylPt(r23 + 0.078, -52, t2Top - 0.095),
      cylPt(r23 + 0.072, -55, t2Top - 0.195),
      cylAim(-50, 0.04),
      0.082,
      4,
      rand,
    );
    addLeavesFan(cylPt(r23 + 0.01, -54, t2Top + 0.05), cylAim(-54, 0.18), 11, [0.1, 0.17], 1.45);
    appendTrailingEucalyptusSprig(
      leafPart,
      cylPt(r23 + 0.052, -38, t2Top + 0.005),
      cylPt(r23 + 0.078, -36, t2Top - 0.1),
      cylPt(r23 + 0.072, -35, t2Top - 0.21),
      cylAim(-36, 0.04),
      5,
      1.0,
      rand,
    );

    // -----------------------------------------------------------------------
    // CLUSTER E: LOWER-LEFT GRAND BASE BOUQUET (Tier 1 Base & Wave Tier, y ≈ 0.085..0.50)
    // Lush florist-arranged White Peonies, Butter-Yellow Roses, Chartreuse Hydrangeas & Eucalyptus
    // -----------------------------------------------------------------------
    const baseY = CAKE_TIERS[0].yBot; // 0.085
    const t1Top = CAKE_TIERS[0].yBot + CAKE_TIERS[0].height; // 0.485
    const r1 = CAKE_TIERS[0].radius; // 0.66

    // Lush base-left flower arrangement hugging Tier 1 waves & resting smoothly on the cake board
    appendWhitePeony(petalPart, leafPart, cylPt(r1 + 0.075, -35, baseY + 0.165), cylAim(-34, 0.22), 0.235, rand);
    appendCakeRose(petalPart, leafPart, cylPt(r1 + 0.068, -56, baseY + 0.265), cylAim(-56, 0.24), 0.215, "butterYellow", "full", rand);
    appendWhitePeony(petalPart, leafPart, cylPt(r1 + 0.078, -72, baseY + 0.14), cylAim(-72, 0.18), 0.21, rand);
    appendCakeRose(petalPart, leafPart, cylPt(r1 + 0.085, -24, baseY + 0.08), cylAim(-24, 0.22), 0.175, "softLemon", "full", rand);
    appendCakeRose(petalPart, leafPart, cylPt(r1 + 0.058, -44, baseY + 0.335), cylAim(-44, 0.36), 0.172, "ivoryWhite", "full", rand);
    appendWhiteRanunculusAccent(petalPart, leafPart, cylPt(r1 + 0.082, -52, baseY + 0.085), cylAim(-52, 0.16), 0.115, rand);
    appendWhiteRanunculusAccent(petalPart, leafPart, cylPt(r1 + 0.065, -85, baseY + 0.24), cylAim(-85, 0.22), 0.105, rand);

    // Chartreuse-ivory hydrangea cushions & lime viburnum poms weaving through the base bouquet
    appendChartreuseHydrangeaCluster(petalPart, cylPt(r1 + 0.078, -42, baseY + 0.065), cylAim(-42, 0.16), 0.095, 22, 0.46, rand);
    appendChartreuseHydrangeaCluster(petalPart, cylPt(r1 + 0.065, -66, baseY + 0.275), cylAim(-66, 0.28), 0.084, 18, 0.52, rand);
    appendChartreuseHydrangeaCluster(petalPart, cylPt(r1 + 0.082, -16, baseY + 0.125), cylAim(-16, 0.22), 0.074, 18, 0.72, rand);
    appendChartreuseHydrangeaCluster(petalPart, cylPt(r1 + 0.072, -84, baseY + 0.12), cylAim(-84, 0.16), 0.068, 20, 0.88, rand);

    // Rich dark-green foliage & trailing silver-sage eucalyptus framing the white cake drum
    addLeavesFan(cylPt(r1 + 0.032, -52, baseY + 0.16), cylAim(-52, 0.12), 20, [0.13, 0.22], 1.6);
    addLeavesFan(cylPt(r1 + 0.055, -40, baseY + 0.035), cylAim(-40, 0.06), 12, [0.12, 0.19], 1.5);
    addLeavesFan(cylPt(r1 + 0.038, -20, baseY + 0.11), cylAim(-20, 0.16), 8, [0.11, 0.17], 1.35);

    appendTrailingEucalyptusSprig(
      leafPart,
      cylPt(r1 + 0.06, -22, baseY + 0.12),
      cylPt(r1 + 0.082, -10, baseY + 0.075),
      cylPt(r1 + 0.088, 2, baseY + 0.035),
      cylAim(-8, 0.16),
      5,
      1.05,
      rand,
    );
    appendTrailingEucalyptusSprig(
      leafPart,
      cylPt(r1 + 0.055, -66, baseY + 0.3),
      cylPt(r1 + 0.082, -78, baseY + 0.22),
      cylPt(r1 + 0.088, -88, baseY + 0.11),
      cylAim(-78, 0.08),
      5,
      1.0,
      rand,
    );
    appendTrailingEucalyptusSprig(
      leafPart,
      cylPt(r1 + 0.055, -42, baseY + 0.35),
      cylPt(r1 + 0.068, -32, baseY + 0.31),
      cylPt(r1 + 0.072, -22, baseY + 0.24),
      cylAim(-32, 0.14),
      4,
      0.92,
      rand,
    );

    // Right-side Tier 1/2 ledge botanical accent for rich 360° visual balance
    appendWhitePeony(petalPart, leafPart, cylPt(r1 - 0.025, 60, t1Top + 0.052), cylAim(60, 0.26), 0.185, rand);
    appendCakeRose(petalPart, leafPart, cylPt(r1 - 0.032, 78, t1Top + 0.042), cylAim(78, 0.22), 0.162, "butterYellow", "full", rand);
    appendChartreuseHydrangeaCluster(petalPart, cylPt(r1 - 0.015, 48, t1Top + 0.025), cylAim(48, 0.2), 0.076, 18, 0.56, rand);
    addLeavesFan(cylPt(r1 - 0.05, 66, t1Top + 0.03), cylAim(66, 0.2), 10, [0.1, 0.17], 1.45);
    appendTrailingEucalyptusSprig(
      leafPart,
      cylPt(r1 + 0.01, 56, t1Top + 0.01),
      cylPt(r1 + 0.045, 58, t1Top - 0.095),
      cylPt(r1 + 0.04, 60, t1Top - 0.2),
      cylAim(58, 0.04),
      5,
      0.96,
      rand,
    );

    // -----------------------------------------------------------------------
    // CLUSTER F: 360-DEGREE BACK HARMONY (Rear S-curve matching White-Yellow-Green palette)
    // -----------------------------------------------------------------------
    const backSpots: {
      tierIdx: number;
      angle: number;
      yOff: number;
      d: number;
      kind: "peony" | "butterYellow" | "ivoryWhite";
    }[] = [
      { tierIdx: 0, angle: 145, yOff: 0.14, d: 0.195, kind: "peony" },
      { tierIdx: 0, angle: 164, yOff: 0.24, d: 0.172, kind: "butterYellow" },
      { tierIdx: 1, angle: -155, yOff: 0.04, d: 0.182, kind: "peony" },
      { tierIdx: 2, angle: 165, yOff: 0.04, d: 0.17, kind: "butterYellow" },
      { tierIdx: 3, angle: -145, yOff: 0.04, d: 0.155, kind: "ivoryWhite" },
    ];
    backSpots.forEach((bs) => {
      const tier = CAKE_TIERS[bs.tierIdx];
      const pos = cylPt(tier.radius + 0.045, bs.angle, tier.yBot + bs.yOff);
      const aim = cylAim(bs.angle, 0.24);
      if (bs.kind === "peony") {
        appendWhitePeony(petalPart, leafPart, pos, aim, bs.d, rand);
      } else {
        appendCakeRose(petalPart, leafPart, pos, aim, bs.d, bs.kind, "full", rand);
      }
      appendChartreuseHydrangeaCluster(
        petalPart,
        pos.clone().addScaledVector(aim, 0.015).add(new THREE.Vector3(0, -0.055, 0)),
        aim,
        0.068,
        15,
        0.58,
        rand,
      );
      addLeavesFan(pos, aim, 8, [0.1, 0.16], 1.4);
    });

    // 5. Procedural Textures & Translucency-Enhanced Botanical PBR Materials
    const bcTex = createButtercreamTextures();
    const emTex = createCoupleGoldEmblemTextures();

    const pMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.56,
      metalness: 0.0,
      envMapIntensity: 0.44,
      side: THREE.DoubleSide,
    });
    applyOrganicTranslucency(pMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.46,
      translucencyStrength: 0.24,
      tintColor: "#fffbe6",
      innerOcclusionStrength: 0.28,
      cacheKeySuffix: "wedding-cake-botanical-petals-v3",
    });

    const fMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.42,
      side: THREE.DoubleSide,
    });
    applyOrganicTranslucency(fMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.42,
      translucencyStrength: 0.22,
      tintColor: "#c6e48a",
      innerOcclusionStrength: 0.22,
      cacheKeySuffix: "wedding-cake-eucalyptus-foliage-v3",
    });

    return {
      tierGeos: tGeos,
      emblemGeo: eGeo,
      petalGeo: buildBufferGeometry(petalPart),
      foliageGeo: buildBufferGeometry(leafPart),
      shellBeadGeo: sBeadGeo,
      shellBeadMatrices: matrices,
      buttercreamTex: bcTex,
      emblemTex: emTex,
      petalMat: pMat,
      foliageMat: fMat,
    };
  }, []);

  useEffect(() => {
    petalMat.wireframe = wireframe;
    foliageMat.wireframe = wireframe;
  }, [petalMat, foliageMat, wireframe]);

  useEffect(() => {
    if (!pipedShellInstRef.current) return;
    shellBeadMatrices.forEach((mat, idx) => {
      pipedShellInstRef.current!.setMatrixAt(idx, mat);
    });
    pipedShellInstRef.current.instanceMatrix.needsUpdate = true;
    pipedShellInstRef.current.computeBoundingSphere();
  }, [shellBeadMatrices]);

  useEffect(() => {
    return () => {
      tierGeos.forEach((g) => g.dispose());
      emblemGeo.dispose();
      petalGeo.dispose();
      foliageGeo.dispose();
      shellBeadGeo.dispose();
      buttercreamTex.albedoMap.dispose();
      buttercreamTex.normalMap.dispose();
      buttercreamTex.roughnessMap.dispose();
      emblemTex.colorMap.dispose();
      emblemTex.bumpMap.dispose();
      petalMat.dispose();
      foliageMat.dispose();
    };
  }, [
    tierGeos,
    emblemGeo,
    petalGeo,
    foliageGeo,
    shellBeadGeo,
    buttercreamTex,
    emblemTex,
    petalMat,
    foliageMat,
  ]);

  const topTier = CAKE_TIERS[4];

  return (
    <group position={position} rotation-y={rotationY}>
      {/* 1. ROUND DOUBLE-EDGE WHITE CAKE PEDESTAL BOARD WITH CHAMPAGNE-GOLD HAIRLINE TRIM */}
      <mesh position={[0, 0.022, 0]} receiveShadow castShadow raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.84, 0.86, 0.044, 48]} />
        <meshStandardMaterial
          color="#f7f5f0"
          roughness={0.36}
          metalness={0.02}
          envMapIntensity={0.62}
          wireframe={wireframe}
        />
      </mesh>
      <mesh position={[0, 0.045, 0]} rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
        <torusGeometry args={[0.842, 0.0065, 10, 56]} />
        <meshStandardMaterial
          color="#d8b566"
          metalness={0.9}
          roughness={0.28}
          envMapIntensity={1.35}
        />
      </mesh>
      <mesh position={[0, 0.064, 0]} receiveShadow castShadow raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.76, 0.78, 0.042, 48]} />
        <meshStandardMaterial
          color="#fbfaf7"
          roughness={0.44}
          metalness={0.0}
          envMapIntensity={0.5}
          wireframe={wireframe}
        />
      </mesh>

      {/* 2. FIVE TALL VELVETY-SMOOTH BUTTERCREAM / FONDANT TIERS */}
      {CAKE_TIERS.map((tier, idx) => (
        <mesh
          key={idx}
          geometry={tierGeos[idx]}
          position={[0, tier.yBot, 0]}
          castShadow
          receiveShadow
          raycast={NOOP_RAYCAST}
        >
          <meshStandardMaterial
            map={buttercreamTex.albedoMap}
            normalMap={buttercreamTex.normalMap}
            normalScale={[0.06, 0.06]}
            roughnessMap={buttercreamTex.roughnessMap}
            color="#fdfcfa"
            roughness={1.0}
            metalness={0.0}
            envMapIntensity={0.44}
            wireframe={wireframe}
          />
        </mesh>
      ))}

      {/* 3. HAND-PIPED BUTTERCREAM SHELL / PEARL SEAM BORDERS AROUND ALL 5 TIERS */}
      <instancedMesh
        ref={pipedShellInstRef}
        args={[shellBeadGeo, undefined, shellBeadMatrices.length]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#fdfbf7"
          roughness={0.62}
          metalness={0.0}
          envMapIntensity={0.42}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* 4. GILDED BRIDE & GROOM + "Mr & Mrs" DOUBLE-HEART EMBLEM ON TOP TIER */}
      <mesh
        geometry={emblemGeo}
        position={[0, topTier.yBot + topTier.height * 0.51, 0]}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={emblemTex.colorMap}
          bumpMap={emblemTex.bumpMap}
          bumpScale={0.008}
          alphaTest={0.28}
          metalness={0.86}
          roughness={0.28}
          envMapIntensity={1.45}
          side={THREE.DoubleSide}
          wireframe={wireframe}
        />
      </mesh>

      {/* 5. SCULPTED 3D WHITE PEONIES, BUTTER-YELLOW GARDEN ROSES, CHARTREUSE HYDRANGEAS & RANUNCULUS */}
      <mesh geometry={petalGeo} material={petalMat} castShadow receiveShadow raycast={NOOP_RAYCAST} />

      {/* 6. SCULPTED 3D FOREST LEAVES, CALYX SEPALS & TRAILING SILVER-SAGE EUCALYPTUS */}
      <mesh geometry={foliageGeo} material={foliageMat} castShadow receiveShadow raycast={NOOP_RAYCAST} />
    </group>
  );
}
