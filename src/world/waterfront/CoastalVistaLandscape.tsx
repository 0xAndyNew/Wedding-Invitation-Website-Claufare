"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import {
  COASTAL_ISLANDS,
  OCEAN_RADIUS,
  OCEAN_WATER_Y,
  WORLD_PANORAMA_CENTER_Z,
  type CoastalIslandSpec,
} from "@/world/waterfront/coastalLayout";
import {
  createCoastalLandMaterial,
  createCoastalOceanMaterial,
} from "@/world/waterfront/coastalOceanShaders";
import { RealisticBayVessels } from "@/world/waterfront/RealisticBayVessels";

interface CoastalVistaLandscapeProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

/** Deterministic smooth 2D value noise on CPU for realistic eroded island & alpine ridge sculpting */
function hash2Cpu(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2Cpu(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2Cpu(ix, iy);
  const b = hash2Cpu(ix + 1, iy);
  const c = hash2Cpu(ix, iy + 1);
  const d = hash2Cpu(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Sharp alpine ridged multifractal noise (crisp mountain ridges + eroded valleys, never smooth sine waves!) */
function ridgedFbmCpu(x: number, y: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  let weight = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = noise2Cpu(x * freq, y * freq);
    let signal = 1.0 - Math.abs(n * 2.0 - 1.0);
    signal = signal * signal * weight;
    weight = Math.min(1.0, Math.max(0.25, signal * 1.7));
    sum += signal * amp;
    norm += amp;
    const nx = x * 0.8 - y * 0.6;
    const ny = x * 0.6 + y * 0.8;
    x = nx;
    y = ny;
    freq *= 2.06;
    amp *= 0.5;
  }
  return sum / (norm || 1);
}

/**
 * Evaluates craggy multi-peak Mediterranean coastal headland elevation with carved erosion gullies
 * and stepped limestone cliffs at normalized coordinates `(nx, nz)`.
 */
function sampleIslandElevation(isl: CoastalIslandSpec, nx: number, nz: number): number {
  const r2 = nx * nx + nz * nz;
  if (r2 >= 1.0) return -1.8;
  const r = Math.sqrt(r2);

  // Asymmetric craggy twin/triple coastal peaks
  const p1 = Math.exp(-((nx - 0.10) * (nx - 0.10) * 3.2 + (nz + 0.05) * (nz + 0.05) * 3.8));
  const p2 = Math.exp(-((nx + 0.34) * (nx + 0.34) * 5.2 + (nz - 0.20) * (nz - 0.20) * 5.5)) * 0.72;
  const p3 = Math.exp(-((nx - 0.40) * (nx - 0.40) * 6.8 + (nz - 0.26) * (nz - 0.26) * 6.4)) * 0.48;

  // Ridged crags & radial erosion gullies (ravines running from crest toward sea)
  const ang = Math.atan2(nz, nx);
  const ridgeDetail = ridgedFbmCpu(nx * 3.2 + isl.seed, nz * 3.2 - isl.seed * 0.7, 4);
  const gully = Math.pow(Math.abs(Math.sin(ang * 5.0 + isl.seed + r * 2.2)), 1.6) * Math.sin(r * Math.PI);

  const edgeCliff = 1.0 - THREE.MathUtils.smoothstep(r, 0.74, 1.0);
  const combined = (p1 * 0.86 + p2 + p3) * (0.72 + ridgeDetail * 0.46) - gully * 0.16;
  const raw = Math.max(0, combined * edgeCliff);

  // Subtle stepped coastal limestone terrace shelf
  const terraced = raw + Math.sin(raw * Math.PI * 3.0) * 0.025 * (1.0 - r);
  return -1.6 + (isl.height + 1.6) * Math.min(1.12, Math.max(0, terraced));
}

/**
 * Generates high-resolution craggy Mediterranean coastal islands (64x20 per island)
 * with rocky cliff bases, eroded ravines, and dappled Mediterranean pine/olive vertex colors.
 */
function buildMergedCoastalIslandsGeometry(islands: CoastalIslandSpec[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cCliff = new THREE.Color("#cfc2aa");
  const cRock = new THREE.Color("#938b7c");
  const cOlive = new THREE.Color("#4e7246");
  const cPine = new THREE.Color("#264d36");
  const cSunScrub = new THREE.Color("#687f4f");
  const tmpCol = new THREE.Color();

  const radSegs = 60;
  const rings = 20;
  let vertOffset = 0;

  islands.forEach((isl) => {
    const cosR = Math.cos(isl.rotY);
    const sinR = Math.sin(isl.rotY);

    const centerElev = sampleIslandElevation(isl, 0, 0);
    positions.push(isl.x, OCEAN_WATER_Y + centerElev, isl.z);
    colors.push(cPine.r, cPine.g, cPine.b);

    for (let r = 1; r <= rings; r++) {
      const frac = r / rings;
      for (let s = 0; s < radSegs; s++) {
        const ang = (s / radSegs) * Math.PI * 2;
        const warp =
          1.0 +
          Math.sin(ang * 3.0 + isl.seed) * 0.22 +
          Math.cos(ang * 5.0 - isl.seed * 1.3) * 0.12 +
          Math.sin(ang * 9.0 + isl.seed * 2.1) * 0.06;
        const nx = Math.cos(ang) * frac;
        const nz = Math.sin(ang) * frac;
        const lx = nx * isl.radiusX * warp;
        const lz = nz * isl.radiusZ * warp;

        const wx = isl.x + lx * cosR - lz * sinR;
        const wz = isl.z + lx * sinR + lz * cosR;

        const elev = r === rings ? -2.0 : sampleIslandElevation(isl, nx, nz);
        const wy = OCEAN_WATER_Y + elev;

        positions.push(wx, wy, wz);

        const patch = noise2Cpu(wx * 0.11, wz * 0.11);
        if (elev < 2.4) {
          tmpCol.copy(cCliff).lerp(cRock, Math.min(1, Math.max(0, elev / 2.4)));
        } else if (elev < 5.6) {
          tmpCol.copy(cRock).lerp(cOlive, (elev - 2.4) / 3.2);
        } else {
          const topT = Math.min(1, (elev - 5.6) / Math.max(4, isl.height - 5.6));
          tmpCol.copy(cOlive).lerp(cPine, Math.min(1, topT * 0.95));
          if (patch > 0.56) tmpCol.lerp(cSunScrub, (patch - 0.56) * 0.85);
        }
        const shade = 0.88 + patch * 0.22;
        colors.push(tmpCol.r * shade, tmpCol.g * shade, tmpCol.b * shade);
      }
    }

    for (let s = 0; s < radSegs; s++) {
      const next = (s + 1) % radSegs;
      indices.push(vertOffset, vertOffset + 1 + next, vertOffset + 1 + s);
    }

    for (let r = 1; r < rings; r++) {
      const r0 = vertOffset + 1 + (r - 1) * radSegs;
      const r1 = vertOffset + 1 + r * radSegs;
      for (let s = 0; s < radSegs; s++) {
        const next = (s + 1) % radSegs;
        indices.push(r0 + s, r0 + next, r1 + next, r0 + s, r1 + next, r1 + s);
      }
    }

    vertOffset += 1 + rings * radSegs;
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("aColor", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a true 3D multi-band eroded alpine/coastal mountain range ring (7 radial bands x 240 segments)
 * with sharp ridged peaks, secondary spurs, shaded valleys & generous open-sea horizon windows.
 */
function buildErodedMountainRangeGeometry(params: {
  innerRadius: number;
  outerRadius: number;
  maxHeight: number;
  seed: number;
  segments: number;
  baseColorHex: string;
  midColorHex: string;
  peakColorHex: string;
  openSeaWindows: { centerAngle: number; halfWidth: number }[];
}): THREE.BufferGeometry {
  const {
    innerRadius,
    outerRadius,
    maxHeight,
    seed,
    segments,
    baseColorHex,
    midColorHex,
    peakColorHex,
    openSeaWindows,
  } = params;

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cBase = new THREE.Color(baseColorHex);
  const cMid = new THREE.Color(midColorHex);
  const cPeak = new THREE.Color(peakColorHex);
  const tmpCol = new THREE.Color();

  // 7 radial slices create true 3D mountain spurs, valleys, crisp ridge spines, and back-slopes
  const radialFracs = [0.0, 0.16, 0.34, 0.52, 0.68, 0.84, 1.0];
  const bands = radialFracs.length;

  for (let i = 0; i <= segments; i++) {
    const ang = (i / segments) * Math.PI * 2;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);

    let landMask = 1.0;
    for (let w = 0; w < openSeaWindows.length; w++) {
      let diff = Math.atan2(
        Math.sin(ang - openSeaWindows[w].centerAngle),
        Math.cos(ang - openSeaWindows[w].centerAngle),
      );
      diff = Math.abs(diff);
      const t = THREE.MathUtils.smoothstep(
        diff,
        openSeaWindows[w].halfWidth * 0.42,
        openSeaWindows[w].halfWidth * 1.15,
      );
      landMask *= t;
    }

    // Wrap coordinates on unit circle so ridge noise is 100% seamless across ang = 0 / 2PI!
    const uCircle = cosA * 3.4 + seed;
    const vCircle = sinA * 3.4 - seed * 0.6;
    const primaryRidge = ridgedFbmCpu(uCircle, vCircle, 5);
    const macroMassif = 0.45 + 0.55 * noise2Cpu(cosA * 1.6 + seed * 0.3, sinA * 1.6 + seed * 0.7);
    const spineH = Math.pow(primaryRidge, 1.15) * macroMassif * maxHeight * landMask;

    // Slight sinusoidal crest wander gives each mountain peak natural 3D offset
    const crestCenter = 0.60 + Math.sin(ang * 5.0 + seed) * 0.08;
    const submerge = landMask < 0.05 ? -3.0 : -1.8;

    for (let b = 0; b < bands; b++) {
      const rf = radialFracs[b];
      const rad = THREE.MathUtils.lerp(innerRadius, outerRadius, rf);
      const wx = cosA * rad;
      const wz = WORLD_PANORAMA_CENTER_Z + sinA * rad;

      // Cross-section profile: eroded foothills -> dramatic secondary spurs -> sharp summit spine -> back drop
      let profile = 0;
      if (rf <= crestCenter) {
        const t = rf / crestCenter;
        profile = Math.pow(t, 1.28);
      } else {
        const t = (1.0 - rf) / Math.max(0.001, 1.0 - crestCenter);
        profile = Math.pow(t, 1.15);
      }

      // Secondary rocky spurs jutting down toward the water
      const spur =
        ridgedFbmCpu(uCircle * 2.1 + rf * 2.6, vCircle * 2.1 - rf * 2.2, 3) *
        Math.sin(rf * Math.PI) *
        maxHeight *
        0.34 *
        landMask;

      let yVal = OCEAN_WATER_Y + submerge + spineH * profile + spur;
      if (b === 0 || b === bands - 1) yVal = OCEAN_WATER_Y - 2.8;
      positions.push(wx, yVal, wz);

      const elevFrac = THREE.MathUtils.clamp((yVal - OCEAN_WATER_Y) / Math.max(10, maxHeight), 0, 1);
      if (elevFrac < 0.48) {
        tmpCol.copy(cBase).lerp(cMid, elevFrac / 0.48);
      } else {
        tmpCol.copy(cMid).lerp(cPeak, (elevFrac - 0.48) / 0.52);
      }
      const micro = 0.90 + noise2Cpu(wx * 0.045, wz * 0.045) * 0.18;
      colors.push(tmpCol.r * micro, tmpCol.g * micro, tmpCol.b * micro);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let b = 0; b < bands - 1; b++) {
      const a = i * bands + b;
      const c = (i + 1) * bands + b;
      const d = (i + 1) * bands + (b + 1);
      const e = i * bands + (b + 1);
      indices.push(a, e, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("aColor", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Craggy displaced coastal sea-rock / boulder geometry for island shorelines */
function createCoastalBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 0.72 + noise2Cpu(x * 2.2 + y * 1.7, z * 2.2 - y * 1.3) * 0.48;
    // Flatten underside slightly so boulders seat solidly in the water/shoreline
    const yScale = y < 0 ? 0.55 : 0.82;
    pos.setXYZ(i, x * n * 1.15, y * n * yScale, z * n);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Multi-tier Mediterranean umbrella pine & cypress crown geometry (far richer than single cones!) */
function createMediterraneanTreeGeometries() {
  const trunk = new THREE.CylinderGeometry(0.16, 0.34, 3.8, 6);
  trunk.translate(0, 1.85, 0);

  // Merge 3 overlapping irregular organic foliage tiers
  const positions: number[] = [];
  const normals: number[] = [];
  const tiers: [number, number, number, number, number][] = [
    [0, 3.5, 0, 2.15, 1.35],
    [0.42, 4.75, -0.25, 1.85, 1.25],
    [-0.28, 5.75, 0.22, 1.38, 1.1],
  ];

  tiers.forEach(([ox, oy, oz, rx, ry], tIdx) => {
    const g = new THREE.IcosahedronGeometry(1.0, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const bump = 0.84 + hash2Cpu(vx * 7.1 + tIdx * 3.3, vz * 9.7 + vy * 5.1) * 0.32;
      p.setXYZ(i, vx * rx * bump + ox, vy * ry * bump + oy, vz * rx * bump + oz);
    }
    const ni = g.index ? g.toNonIndexed() : g;
    ni.computeVertexNormals();
    const pos = ni.attributes.position;
    const norm = ni.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
    }
    if (ni !== g) ni.dispose();
    g.dispose();
  });

  const canopy = new THREE.BufferGeometry();
  canopy.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  canopy.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  canopy.computeBoundingSphere();

  return { trunk, canopy };
}

/** Lightweight sculpted seagull silhouette animated in vertex shader */
function createSeagullGeometry(): THREE.BufferGeometry {
  const verts = new Float32Array([
    0.0, 0.0, 0.55,
    -0.14, 0.0, -0.42,
    0.14, 0.0, -0.42,
    -0.06, 0.02, 0.16,
    -0.65, 0.16, 0.04,
    -0.06, 0.0, -0.22,
    -0.65, 0.16, 0.04,
    -1.22, 0.02, -0.18,
    -0.55, 0.1, -0.2,
    0.06, 0.02, 0.16,
    0.06, 0.0, -0.22,
    0.65, 0.16, 0.04,
    0.65, 0.16, 0.04,
    0.55, 0.1, -0.2,
    1.22, 0.02, -0.18,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

interface SeagullOrbit {
  cx: number;
  cz: number;
  radius: number;
  altitude: number;
  speed: number;
  phase: number;
  scale: number;
}

const SEAGULL_ORBITS: SeagullOrbit[] = [
  { cx: 62, cz: 18, radius: 18, altitude: 16, speed: 0.24, phase: 0.2, scale: 0.85 },
  { cx: 68, cz: 22, radius: 21, altitude: 18.5, speed: 0.22, phase: 0.85, scale: 0.78 },
  { cx: 74, cz: -14, radius: 24, altitude: 22, speed: 0.21, phase: 1.7, scale: 0.82 },
  { cx: 82, cz: -20, radius: 20, altitude: 24, speed: 0.23, phase: 2.4, scale: 0.74 },
  { cx: 48, cz: 118, radius: 22, altitude: 15.5, speed: 0.25, phase: 3.1, scale: 0.86 },
  { cx: 12, cz: 128, radius: 26, altitude: 19, speed: 0.20, phase: 4.0, scale: 0.80 },
  { cx: -22, cz: 124, radius: 23, altitude: 17, speed: 0.23, phase: 4.6, scale: 0.76 },
  { cx: -64, cz: 32, radius: 20, altitude: 18, speed: 0.22, phase: 5.2, scale: 0.84 },
  { cx: -70, cz: 20, radius: 24, altitude: 21, speed: 0.20, phase: 5.9, scale: 0.78 },
  { cx: -58, cz: -18, radius: 19, altitude: 20, speed: 0.24, phase: 1.1, scale: 0.75 },
  { cx: 95, cz: 58, radius: 25, altitude: 23, speed: 0.19, phase: 2.9, scale: 0.80 },
  { cx: -90, cz: 76, radius: 22, altitude: 19.5, speed: 0.21, phase: 3.7, scale: 0.77 },
  { cx: 56, cz: -52, radius: 24, altitude: 25, speed: 0.20, phase: 0.5, scale: 0.82 },
  { cx: -46, cz: -66, radius: 26, altitude: 24, speed: 0.18, phase: 2.1, scale: 0.79 },
];

const dummyObj = new THREE.Object3D();

/**
 * Photorealistic 360° Mediterranean / Lake Como Coastal Vista Panorama:
 * - Physical Gerstner/Trochoidal + GGX sparkling ocean with cloud reflection & seabed caustics
 * - 6 sculpted craggy coastal islands with coastal sea-boulders, multi-tier Mediterranean pines,
 *   distant villas & a detailed coastal lighthouse with keeper's cottage
 * - 3-layer 3D eroded alpine mountain ranges with valley mist & night harbor lights
 * - Hyper-detailed sailing & motor yachts with animated Kelvin V-wakes + circling seagulls
 */
export function CoastalVistaLandscape({ wireframe }: CoastalVistaLandscapeProps) {
  const qualityTier = useWeddingStore((s) => s.qualityTier);
  const nightMode = useWeddingStore((s) => s.nightMode);
  const nightMixRef = useRef(nightMode ? 1 : 0);

  const treeTrunkInstRef = useRef<THREE.InstancedMesh>(null);
  const treeCanopyInstRef = useRef<THREE.InstancedMesh>(null);
  const boulderInstRef = useRef<THREE.InstancedMesh>(null);
  const villaWallInstRef = useRef<THREE.InstancedMesh>(null);
  const villaRoofInstRef = useRef<THREE.InstancedMesh>(null);
  const gullInstRef = useRef<THREE.InstancedMesh>(null);
  const lighthouseHaloRef = useRef<THREE.Sprite>(null);
  const lighthouseLampMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const cottageWinMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const oceanMat = useMemo(
    () => createCoastalOceanMaterial(SUN_WORLD_DIRECTION, qualityTier),
    [qualityTier],
  );

  const islandLandMat = useMemo(
    () =>
      createCoastalLandMaterial(SUN_WORLD_DIRECTION, {
        hazeStart: 115,
        hazeEnd: 300,
        hazeMax: 0.48,
        enableTownLights: false,
        detailStrength: 1.35,
      }),
    [],
  );

  const nearMountainMat = useMemo(
    () =>
      createCoastalLandMaterial(SUN_WORLD_DIRECTION, {
        hazeStart: 125,
        hazeEnd: 295,
        hazeMax: 0.62,
        enableTownLights: true,
        detailStrength: 1.15,
      }),
    [],
  );

  const midMountainMat = useMemo(
    () =>
      createCoastalLandMaterial(SUN_WORLD_DIRECTION, {
        hazeStart: 140,
        hazeEnd: 305,
        hazeMax: 0.76,
        enableTownLights: false,
        detailStrength: 0.9,
      }),
    [],
  );

  const farMountainMat = useMemo(
    () =>
      createCoastalLandMaterial(SUN_WORLD_DIRECTION, {
        hazeStart: 155,
        hazeEnd: 312,
        hazeMax: 0.87,
        enableTownLights: false,
        detailStrength: 0.65,
      }),
    [],
  );

  const gullMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uNightMix: { value: 0 },
        },
        vertexShader: /* glsl */ `
          attribute float aPhase;
          uniform float uTime;
          varying float vShade;
          void main() {
            vec3 pos = position;
            float wingDist = abs(pos.x);
            float flap = sin(uTime * 4.8 + aPhase) * 0.40;
            pos.y += flap * wingDist * wingDist * 0.85;
            vShade = 0.86 + clamp(pos.y * 0.6, -0.1, 0.14);
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uNightMix;
          varying float vShade;
          void main() {
            float alpha = 1.0 - smoothstep(0.15, 0.75, uNightMix);
            if (alpha < 0.02) discard;
            vec3 col = vec3(0.97, 0.985, 1.0) * vShade;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    [],
  );

  const geometries = useMemo(() => {
    const ocean = new THREE.CircleGeometry(OCEAN_RADIUS, qualityTier === "high" ? 112 : 72);
    ocean.rotateX(-Math.PI / 2);

    const islands = buildMergedCoastalIslandsGeometry(COASTAL_ISLANDS);

    const openWindowsNear = [
      { centerAngle: -0.68, halfWidth: 0.48 },
      { centerAngle: 1.56, halfWidth: 0.44 },
      { centerAngle: 2.86, halfWidth: 0.40 },
    ];
    const openWindowsMid = [
      { centerAngle: -0.65, halfWidth: 0.38 },
      { centerAngle: 1.56, halfWidth: 0.36 },
      { centerAngle: 2.88, halfWidth: 0.32 },
    ];
    const openWindowsFar = [
      { centerAngle: -0.63, halfWidth: 0.30 },
      { centerAngle: 1.56, halfWidth: 0.30 },
      { centerAngle: 2.89, halfWidth: 0.25 },
    ];

    const nearMountains = buildErodedMountainRangeGeometry({
      innerRadius: 196,
      outerRadius: 226,
      maxHeight: 27,
      seed: 14.3,
      segments: 220,
      baseColorHex: "#3a6558",
      midColorHex: "#4b716f",
      peakColorHex: "#6f828a",
      openSeaWindows: openWindowsNear,
    });

    const midMountains = buildErodedMountainRangeGeometry({
      innerRadius: 228,
      outerRadius: 262,
      maxHeight: 46,
      seed: 39.7,
      segments: 240,
      baseColorHex: "#497082",
      midColorHex: "#5d829c",
      peakColorHex: "#809bb5",
      openSeaWindows: openWindowsMid,
    });

    const farMountains = buildErodedMountainRangeGeometry({
      innerRadius: 264,
      outerRadius: 298,
      maxHeight: 64,
      seed: 71.2,
      segments: 240,
      baseColorHex: "#698fb2",
      midColorHex: "#7fa4c6",
      peakColorHex: "#9cb9d6",
      openSeaWindows: openWindowsFar,
    });

    const { trunk: treeTrunk, canopy: treeCanopy } = createMediterraneanTreeGeometries();
    const boulder = createCoastalBoulderGeometry();

    const villaWall = new THREE.BoxGeometry(3.4, 2.2, 2.7);
    villaWall.translate(0, 1.1, 0);
    const villaRoof = new THREE.ConeGeometry(2.7, 1.25, 4);
    villaRoof.rotateY(Math.PI / 4);
    villaRoof.translate(0, 2.78, 0);

    const gullBase = createSeagullGeometry();
    const gullPhases = new Float32Array(SEAGULL_ORBITS.length);
    for (let i = 0; i < SEAGULL_ORBITS.length; i++) gullPhases[i] = SEAGULL_ORBITS[i].phase * 3.1;
    gullBase.setAttribute("aPhase", new THREE.InstancedBufferAttribute(gullPhases, 1));

    return {
      ocean,
      islands,
      nearMountains,
      midMountains,
      farMountains,
      treeTrunk,
      treeCanopy,
      boulder,
      villaWall,
      villaRoof,
      gullBase,
    };
  }, [qualityTier]);

  // Populate Mediterranean pines, coastal shoreline boulders, villas & lighthouse coordinates
  const { treeTransforms, boulderTransforms, villaTransforms, lighthousePos } = useMemo(() => {
    const trees: { x: number; y: number; z: number; sx: number; sy: number; ry: number; col: string }[] = [];
    const boulders: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; col: string }[] = [];
    const villas: { x: number; y: number; z: number; ry: number; s: number }[] = [];
    let lhPos: [number, number, number] = [126, OCEAN_WATER_Y + 14.8, -34];

    const pinePalette = ["#264f36", "#315d3e", "#3d6b45", "#20432e", "#4b7146"];
    const rockPalette = ["#9b9384", "#8a8478", "#a89f8d", "#7b786f"];

    COASTAL_ISLANDS.forEach((isl, iIdx) => {
      const cosR = Math.cos(isl.rotY);
      const sinR = Math.sin(isl.rotY);

      if (isl.hasLighthouse) {
        const lhNx = 0.10;
        const lhNz = -0.05;
        const lhElev = sampleIslandElevation(isl, lhNx, lhNz);
        const lhLx = lhNx * isl.radiusX;
        const lhLz = lhNz * isl.radiusZ;
        lhPos = [
          isl.x + lhLx * cosR - lhLz * sinR,
          OCEAN_WATER_Y + lhElev - 0.55,
          isl.z + lhLx * sinR + lhLz * cosR,
        ];
      }

      // 28 multi-tier Mediterranean pines & coastal cypresses per island
      for (let t = 0; t < 28; t++) {
        const ang = (t / 28) * Math.PI * 2 + isl.seed * 0.4 + (t % 3) * 0.12;
        const frac = 0.14 + ((t * 19 + iIdx * 7) % 12) * 0.052;
        const warp =
          1.0 +
          Math.sin(ang * 3.0 + isl.seed) * 0.22 +
          Math.cos(ang * 5.0 - isl.seed * 1.3) * 0.12;
        const nx = Math.cos(ang) * frac;
        const nz = Math.sin(ang) * frac;
        const lx = nx * isl.radiusX * warp;
        const lz = nz * isl.radiusZ * warp;
        const wx = isl.x + lx * cosR - lz * sinR;
        const wz = isl.z + lx * sinR + lz * cosR;
        const elev = sampleIslandElevation(isl, nx, nz);
        if (elev < 2.2) continue;
        if (isl.hasLighthouse && Math.hypot(nx - 0.10, nz + 0.05) < 0.25) continue;

        trees.push({
          x: wx,
          y: OCEAN_WATER_Y + elev - 0.55,
          z: wz,
          sx: 0.85 + ((t + iIdx) % 4) * 0.24,
          sy: 0.82 + ((t * 3 + iIdx) % 5) * 0.22,
          ry: t * 1.7 + iIdx,
          col: pinePalette[(t + iIdx) % pinePalette.length],
        });
      }

      // 10 craggy coastal limestone boulders & sea stacks ringing each island's waterline!
      for (let b = 0; b < 10; b++) {
        const ang = (b / 10) * Math.PI * 2 + isl.seed * 0.65;
        const warp =
          1.0 +
          Math.sin(ang * 3.0 + isl.seed) * 0.22 +
          Math.cos(ang * 5.0 - isl.seed * 1.3) * 0.12;
        const frac = 0.90 + ((b * 7 + iIdx * 3) % 5) * 0.045;
        const lx = Math.cos(ang) * isl.radiusX * warp * frac;
        const lz = Math.sin(ang) * isl.radiusZ * warp * frac;
        const wx = isl.x + lx * cosR - lz * sinR;
        const wz = isl.z + lx * sinR + lz * cosR;
        boulders.push({
          x: wx,
          y: OCEAN_WATER_Y + 0.25 + (b % 3) * 0.32,
          z: wz,
          sx: 2.2 + ((b + iIdx) % 4) * 1.05,
          sy: 1.5 + ((b * 3 + iIdx) % 3) * 0.85,
          sz: 2.0 + ((b * 5 + iIdx) % 4) * 0.95,
          ry: b * 1.3 + isl.seed,
          col: rockPalette[(b + iIdx) % rockPalette.length],
        });
      }

      if (isl.hasVillas) {
        for (let v = 0; v < 3; v++) {
          const ang = (v - 1) * 0.55 + (isl.x > 0 ? Math.PI : 0);
          const frac = 0.42 + v * 0.05;
          const warp =
            1.0 +
            Math.sin(ang * 3.0 + isl.seed) * 0.22 +
            Math.cos(ang * 5.0 - isl.seed * 1.3) * 0.12;
          const nx = Math.cos(ang) * frac;
          const nz = Math.sin(ang) * frac;
          const lx = nx * isl.radiusX * warp;
          const lz = nz * isl.radiusZ * warp;
          const wx = isl.x + lx * cosR - lz * sinR;
          const wz = isl.z + lx * sinR + lz * cosR;
          const elev = sampleIslandElevation(isl, nx, nz);
          if (elev < 2.4) continue;
          villas.push({
            x: wx,
            y: OCEAN_WATER_Y + elev - 0.35,
            z: wz,
            ry: ang + isl.rotY,
            s: 1.05 + (v % 2) * 0.25,
          });
        }
      }
    });

    return {
      treeTransforms: trees,
      boulderTransforms: boulders,
      villaTransforms: villas,
      lighthousePos: lhPos,
    };
  }, []);

  const activeGullCount = qualityTier === "high" ? SEAGULL_ORBITS.length : 8;

  useEffect(() => {
    oceanMat.wireframe = wireframe;
    islandLandMat.wireframe = wireframe;
    nearMountainMat.wireframe = wireframe;
    midMountainMat.wireframe = wireframe;
    farMountainMat.wireframe = wireframe;
    gullMat.wireframe = wireframe;
  }, [oceanMat, islandLandMat, nearMountainMat, midMountainMat, farMountainMat, gullMat, wireframe]);

  useEffect(() => {
    return () => {
      oceanMat.dispose();
      islandLandMat.dispose();
      nearMountainMat.dispose();
      midMountainMat.dispose();
      farMountainMat.dispose();
      gullMat.dispose();
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [oceanMat, islandLandMat, nearMountainMat, midMountainMat, farMountainMat, gullMat, geometries]);

  useEffect(() => {
    const col = new THREE.Color();

    if (treeTrunkInstRef.current && treeCanopyInstRef.current) {
      treeTransforms.forEach((tr, idx) => {
        dummyObj.position.set(tr.x, tr.y, tr.z);
        dummyObj.rotation.set(0, tr.ry, 0);
        dummyObj.scale.set(tr.sx, tr.sy, tr.sx);
        dummyObj.updateMatrix();
        treeTrunkInstRef.current!.setMatrixAt(idx, dummyObj.matrix);
        treeCanopyInstRef.current!.setMatrixAt(idx, dummyObj.matrix);
        col.set(tr.col);
        treeCanopyInstRef.current!.setColorAt(idx, col);
      });
      treeTrunkInstRef.current.instanceMatrix.needsUpdate = true;
      treeCanopyInstRef.current.instanceMatrix.needsUpdate = true;
      if (treeCanopyInstRef.current.instanceColor) treeCanopyInstRef.current.instanceColor.needsUpdate = true;
      treeTrunkInstRef.current.computeBoundingSphere();
      treeCanopyInstRef.current.computeBoundingSphere();
    }

    if (boulderInstRef.current) {
      boulderTransforms.forEach((bd, idx) => {
        dummyObj.position.set(bd.x, bd.y, bd.z);
        dummyObj.rotation.set(0, bd.ry, 0);
        dummyObj.scale.set(bd.sx, bd.sy, bd.sz);
        dummyObj.updateMatrix();
        boulderInstRef.current!.setMatrixAt(idx, dummyObj.matrix);
        col.set(bd.col);
        boulderInstRef.current!.setColorAt(idx, col);
      });
      boulderInstRef.current.instanceMatrix.needsUpdate = true;
      if (boulderInstRef.current.instanceColor) boulderInstRef.current.instanceColor.needsUpdate = true;
      boulderInstRef.current.computeBoundingSphere();
    }

    if (villaWallInstRef.current && villaRoofInstRef.current) {
      villaTransforms.forEach((vl, idx) => {
        dummyObj.position.set(vl.x, vl.y, vl.z);
        dummyObj.rotation.set(0, vl.ry, 0);
        dummyObj.scale.setScalar(vl.s);
        dummyObj.updateMatrix();
        villaWallInstRef.current!.setMatrixAt(idx, dummyObj.matrix);
        villaRoofInstRef.current!.setMatrixAt(idx, dummyObj.matrix);
      });
      villaWallInstRef.current.instanceMatrix.needsUpdate = true;
      villaRoofInstRef.current.instanceMatrix.needsUpdate = true;
      villaWallInstRef.current.computeBoundingSphere();
      villaRoofInstRef.current.computeBoundingSphere();
    }
  }, [treeTransforms, boulderTransforms, villaTransforms]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const targetNight = nightMode ? 1 : 0;
    nightMixRef.current += (targetNight - nightMixRef.current) * Math.min(1, delta * 2.4);
    if (Math.abs(targetNight - nightMixRef.current) < 0.001) nightMixRef.current = targetNight;
    const nm = nightMixRef.current;

    oceanMat.uniforms.uTime.value = t;
    oceanMat.uniforms.uNightMix.value = nm;
    islandLandMat.uniforms.uTime.value = t;
    islandLandMat.uniforms.uNightMix.value = nm;
    nearMountainMat.uniforms.uTime.value = t;
    nearMountainMat.uniforms.uNightMix.value = nm;
    midMountainMat.uniforms.uTime.value = t;
    midMountainMat.uniforms.uNightMix.value = nm;
    farMountainMat.uniforms.uTime.value = t;
    farMountainMat.uniforms.uNightMix.value = nm;
    gullMat.uniforms.uTime.value = t;
    gullMat.uniforms.uNightMix.value = nm;

    if (gullInstRef.current) {
      const showGulls = nm < 0.75;
      gullInstRef.current.visible = showGulls;
      if (showGulls) {
        for (let i = 0; i < activeGullCount; i++) {
          const g = SEAGULL_ORBITS[i];
          const ang = g.phase + t * g.speed;
          const gx = g.cx + Math.cos(ang) * g.radius;
          const gz = g.cz + Math.sin(ang) * g.radius;
          const gy = g.altitude + Math.sin(t * 0.9 + g.phase * 4.0) * 1.4;
          const heading = Math.atan2(-Math.sin(ang), Math.cos(ang));

          dummyObj.position.set(gx, gy, gz);
          dummyObj.rotation.set(0.04, heading, -0.22);
          dummyObj.scale.setScalar(g.scale);
          dummyObj.updateMatrix();
          gullInstRef.current.setMatrixAt(i, dummyObj.matrix);
        }
        gullInstRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    const beaconPulse = 0.55 + 0.45 * Math.pow(Math.max(0, Math.sin(t * 1.15)), 4.0);
    if (lighthouseLampMatRef.current) {
      lighthouseLampMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(0.8, 3.6, nm) * (0.7 + beaconPulse * 0.55);
    }
    if (cottageWinMatRef.current) {
      cottageWinMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(0.05, 1.85, nm);
    }
    if (lighthouseHaloRef.current) {
      const haloScale = THREE.MathUtils.lerp(4.2, 16.5, nm) * (0.85 + beaconPulse * 0.35);
      lighthouseHaloRef.current.scale.set(haloScale, haloScale, 1);
      (lighthouseHaloRef.current.material as THREE.SpriteMaterial).opacity =
        THREE.MathUtils.lerp(0.24, 0.92, nm) * (0.72 + beaconPulse * 0.28);
    }
  });

  return (
    <group>
      {/* 1. Physical Gerstner/GGX 360° Mediterranean Ocean (1 Draw Call) */}
      <mesh
        geometry={geometries.ocean}
        material={oceanMat}
        position={[0, OCEAN_WATER_Y, WORLD_PANORAMA_CENTER_Z]}
        raycast={NOOP_RAYCAST}
        renderOrder={-8}
      />

      {/* 2. 6 High-Detail Craggy Coastal Islands (1 Merged Draw Call) */}
      <mesh
        geometry={geometries.islands}
        material={islandLandMat}
        raycast={NOOP_RAYCAST}
        renderOrder={-7}
      />

      {/* 3. Three-Layer True 3D Eroded Alpine/Coastal Mountain Ranges (Near, Mid, Far Parallax) */}
      <mesh geometry={geometries.nearMountains} material={nearMountainMat} raycast={NOOP_RAYCAST} renderOrder={-9} />
      <mesh geometry={geometries.midMountains} material={midMountainMat} raycast={NOOP_RAYCAST} renderOrder={-10} />
      <mesh geometry={geometries.farMountains} material={farMountainMat} raycast={NOOP_RAYCAST} renderOrder={-11} />

      {/* 4. Multi-Tier Mediterranean Pines & Cypresses (2 Instanced Draw Calls) */}
      <instancedMesh
        ref={treeTrunkInstRef}
        args={[geometries.treeTrunk, undefined, treeTransforms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#5c4738" roughness={0.95} metalness={0.0} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh
        ref={treeCanopyInstRef}
        args={[geometries.treeCanopy, undefined, treeTransforms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.9} metalness={0.0} wireframe={wireframe} />
      </instancedMesh>

      {/* 5. Craggy Coastal Limestone Shoreline Boulders & Sea Stacks (1 Instanced Draw Call) */}
      <instancedMesh
        ref={boulderInstRef}
        args={[geometries.boulder, undefined, boulderTransforms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.86} metalness={0.04} wireframe={wireframe} />
      </instancedMesh>

      {/* 6. Distant Sunlit Lake Como / Mediterranean Coastal Villas */}
      <instancedMesh
        ref={villaWallInstRef}
        args={[geometries.villaWall, undefined, villaTransforms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#f5ede0" roughness={0.78} metalness={0.02} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh
        ref={villaRoofInstRef}
        args={[geometries.villaRoof, undefined, villaTransforms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#b3654d" roughness={0.82} metalness={0.02} wireframe={wireframe} />
      </instancedMesh>

      {/* 7. Detailed Classical Coastal Lighthouse + Keeper's Stone Cottage */}
      <group position={lighthousePos}>
        {/* Tapered white masonry tower */}
        <mesh position={[0, 5.4, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.05, 1.88, 10.8, 16]} />
          <meshStandardMaterial color="#f6f4ee" roughness={0.72} metalness={0.02} wireframe={wireframe} />
        </mesh>
        {/* Decorative coastal navy bands */}
        <mesh position={[0, 7.8, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.23, 1.38, 1.75, 16]} />
          <meshStandardMaterial color="#27476e" roughness={0.62} metalness={0.06} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 3.6, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.56, 1.66, 0.95, 16]} />
          <meshStandardMaterial color="#27476e" roughness={0.62} metalness={0.06} wireframe={wireframe} />
        </mesh>
        {/* Observation gallery deck + dark wrought-iron railing */}
        <mesh position={[0, 10.85, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.64, 1.32, 0.44, 16]} />
          <meshStandardMaterial color="#e8e4db" roughness={0.68} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 11.45, 0]} rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
          <torusGeometry args={[1.56, 0.055, 6, 20]} />
          <meshStandardMaterial color="#2c343d" roughness={0.5} metalness={0.7} wireframe={wireframe} />
        </mesh>
        {/* Glowing warm beacon lantern room */}
        <mesh position={[0, 11.75, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.92, 0.96, 1.5, 14]} />
          <meshStandardMaterial
            ref={lighthouseLampMatRef}
            color="#fff9e2"
            emissive="#ffda82"
            emissiveIntensity={1.1}
            roughness={0.12}
            toneMapped={false}
            wireframe={wireframe}
          />
        </mesh>
        {/* Slate cupola dome + lightning finial */}
        <mesh position={[0, 12.88, 0]} raycast={NOOP_RAYCAST}>
          <coneGeometry args={[1.18, 1.42, 14]} />
          <meshStandardMaterial color="#2b425c" roughness={0.62} metalness={0.1} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 13.85, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.03, 0.06, 0.95, 6]} />
          <meshStandardMaterial color="#c9b072" roughness={0.35} metalness={0.85} wireframe={wireframe} />
        </mesh>
        {/* Adjacent Mediterranean Lighthouse Keeper's Cottage with Warm Terracotta Roof */}
        <group position={[2.85, 1.15, 0.95]} rotation-y={-0.38}>
          <mesh raycast={NOOP_RAYCAST}>
            <boxGeometry args={[3.4, 2.4, 2.7]} />
            <meshStandardMaterial color="#f2eadc" roughness={0.78} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, 1.78, 0]} rotation-y={Math.PI / 4} raycast={NOOP_RAYCAST}>
            <coneGeometry args={[2.75, 1.25, 4]} />
            <meshStandardMaterial color="#ad5c43" roughness={0.82} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, 0.15, 1.37]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[0.85, 0.72]} />
            <meshStandardMaterial
              ref={cottageWinMatRef}
              color="#fff4d6"
              emissive="#ffcf78"
              emissiveIntensity={0.05}
              roughness={0.25}
              toneMapped={false}
            />
          </mesh>
        </group>
        <sprite ref={lighthouseHaloRef} position={[0, 11.75, 0]} scale={[5.2, 5.2, 1]} raycast={NOOP_RAYCAST}>
          <spriteMaterial
            map={sparkleGlowMap}
            color="#ffe5a3"
            transparent
            opacity={0.30}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      </group>

      {/* 8. Photorealistic Fleet of Luxury Sailing Yachts, Motor Yachts & Animated V-Wakes */}
      <RealisticBayVessels wireframe={wireframe} />

      {/* 9. Circling White Seagulls above the Bay */}
      <instancedMesh
        ref={gullInstRef}
        args={[geometries.gullBase, gullMat, activeGullCount]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
    </group>
  );
}
