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

interface CoastalVistaLandscapeProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

// Deterministic helper for natural organic ridges & silhouettes
function organicRidge(ang: number, seed: number): number {
  return (
    Math.sin(ang * 3.0 + seed) * 0.38 +
    Math.sin(ang * 7.0 - seed * 1.7) * 0.28 +
    Math.cos(ang * 13.0 + seed * 2.3) * 0.18 +
    Math.sin(ang * 23.0 - seed * 0.9) * 0.11 +
    Math.cos(ang * 37.0 + seed * 3.1) * 0.05
  );
}

/**
 * Evaluates natural multi-peak Mediterranean rocky headland height at normalized island coords `(nx, nz)`.
 * Shared between island geometry builder and cypress/villa placement so trees & villas always sit on the surface!
 */
function sampleIslandElevation(isl: CoastalIslandSpec, nx: number, nz: number): number {
  const r2 = nx * nx + nz * nz;
  if (r2 >= 1.0) return -1.6;
  const r = Math.sqrt(r2);

  // Asymmetric primary + secondary headland crags (eliminates uniform dome/bowl silhouette!)
  const p1 = Math.exp(-((nx - 0.12) * (nx - 0.12) * 3.1 + (nz + 0.06) * (nz + 0.06) * 3.6));
  const p2 = Math.exp(-((nx + 0.36) * (nx + 0.36) * 4.8 + (nz - 0.18) * (nz - 0.18) * 5.2)) * 0.68;
  const p3 = Math.exp(-((nx - 0.38) * (nx - 0.38) * 6.5 + (nz - 0.28) * (nz - 0.28) * 6.2)) * 0.44;

  // Multi-harmonic limestone ridge crags & coastal terrace steps
  const ang = Math.atan2(nz, nx);
  const crag =
    (Math.sin(nx * 5.4 + isl.seed) * Math.cos(nz * 4.8 - isl.seed * 0.7) * 0.16 +
      Math.sin(ang * 3.0 + r * 4.2 + isl.seed) * 0.12 +
      Math.cos(ang * 6.0 - r * 7.0 + isl.seed * 1.4) * 0.06) *
    Math.sin(r * Math.PI);

  const edgeDrop = 1.0 - THREE.MathUtils.smoothstep(r, 0.72, 1.0);
  const raw = Math.max(0, (p1 * 0.92 + p2 + p3 + crag) * edgeDrop);
  return -1.4 + (isl.height + 1.4) * Math.min(1.08, raw);
}

/**
 * Generates a single merged sculpted Mediterranean coastal island mesh with
 * craggy limestone cliff shoreline -> terraced rocky slopes -> lush emerald cypress ridges.
 */
function buildMergedCoastalIslandsGeometry(islands: CoastalIslandSpec[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cCliff = new THREE.Color("#d9cdb6");
  const cRock = new THREE.Color("#a89e89");
  const cOlive = new THREE.Color("#5c8754");
  const cCypress = new THREE.Color("#2f5f45");
  const cPeak = new THREE.Color("#426e52");
  const tmpCol = new THREE.Color();

  const radSegs = 40;
  const rings = 14;
  let vertOffset = 0;

  islands.forEach((isl) => {
    const cosR = Math.cos(isl.rotY);
    const sinR = Math.sin(isl.rotY);

    // Center vertex
    const centerElev = sampleIslandElevation(isl, 0, 0);
    positions.push(isl.x, OCEAN_WATER_Y + centerElev, isl.z);
    colors.push(cPeak.r, cPeak.g, cPeak.b);

    for (let r = 1; r <= rings; r++) {
      const frac = r / rings;
      for (let s = 0; s < radSegs; s++) {
        const ang = (s / radSegs) * Math.PI * 2;
        const warp =
          1.0 +
          Math.sin(ang * 3.0 + isl.seed) * 0.2 +
          Math.cos(ang * 5.0 - isl.seed * 1.3) * 0.11 +
          Math.sin(ang * 8.0 + isl.seed * 2.1) * 0.05;
        const nx = Math.cos(ang) * frac;
        const nz = Math.sin(ang) * frac;
        const lx = nx * isl.radiusX * warp;
        const lz = nz * isl.radiusZ * warp;

        const wx = isl.x + lx * cosR - lz * sinR;
        const wz = isl.z + lx * sinR + lz * cosR;

        const elev = r === rings ? -1.8 : sampleIslandElevation(isl, nx, nz);
        const wy = OCEAN_WATER_Y + elev;

        positions.push(wx, wy, wz);

        if (elev < 2.2) {
          tmpCol.copy(cCliff).lerp(cRock, Math.min(1, Math.max(0, elev / 2.2)));
        } else if (elev < 5.2) {
          tmpCol.copy(cRock).lerp(cOlive, (elev - 2.2) / 3.0);
        } else {
          const topT = Math.min(1, (elev - 5.2) / Math.max(4, isl.height - 5.2));
          tmpCol.copy(cOlive).lerp(cCypress, Math.min(1, topT * 1.1));
          if (topT > 0.68) tmpCol.lerp(cPeak, (topT - 0.68) / 0.32);
        }
        const shade = 0.90 + Math.sin(ang * 7.0 + frac * 11.0 + isl.seed) * 0.10;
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
 * Generates a 360° distant coastal mountain range ribbon with intentional open-ocean vista windows
 * so you enjoy both romantic misty Lake Como / Mediterranean peaks AND open sea horizon!
 */
function buildDistantMountainRingGeometry(params: {
  innerRadius: number;
  outerRadius: number;
  maxHeight: number;
  seed: number;
  segments: number;
  baseColorHex: string;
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
    peakColorHex,
    openSeaWindows,
  } = params;

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cBase = new THREE.Color(baseColorHex);
  const cMid = new THREE.Color(baseColorHex).lerp(new THREE.Color(peakColorHex), 0.55);
  const cPeak = new THREE.Color(peakColorHex);
  const tmpCol = new THREE.Color();

  // 3 radial bands: shoreline foot (below water) -> mid ridge -> crest -> outer back slope
  const bands = 4;
  for (let i = 0; i <= segments; i++) {
    const ang = (i / segments) * Math.PI * 2;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);

    // Compute smooth open-ocean horizon mask (dips gracefully below sea level in key open-sea sectors)
    let landMask = 1.0;
    for (let w = 0; w < openSeaWindows.length; w++) {
      let diff = Math.atan2(
        Math.sin(ang - openSeaWindows[w].centerAngle),
        Math.cos(ang - openSeaWindows[w].centerAngle),
      );
      diff = Math.abs(diff);
      const t = THREE.MathUtils.smoothstep(
        diff,
        openSeaWindows[w].halfWidth * 0.45,
        openSeaWindows[w].halfWidth * 1.15,
      );
      landMask *= t;
    }

    const rawRidge = 0.52 + organicRidge(ang, seed) * 0.48;
    const peakH = Math.max(0, rawRidge) * maxHeight * landMask;
    const submerge = landMask < 0.06 ? -2.8 : -1.8;

    const bandSpec: [number, number, THREE.Color][] = [
      [innerRadius, OCEAN_WATER_Y + submerge, cBase],
      [THREE.MathUtils.lerp(innerRadius, outerRadius, 0.34), OCEAN_WATER_Y + submerge + peakH * 0.52, cMid],
      [THREE.MathUtils.lerp(innerRadius, outerRadius, 0.68), OCEAN_WATER_Y + submerge + peakH, cPeak],
      [outerRadius, OCEAN_WATER_Y - 3.2, cBase],
    ];

    for (let b = 0; b < bands; b++) {
      const [rad, yVal, col] = bandSpec[b];
      const wx = cosA * rad;
      const wz = WORLD_PANORAMA_CENTER_Z + sinA * rad;
      positions.push(wx, yVal, wz);

      tmpCol.copy(col);
      const micro = 0.94 + Math.sin(ang * 19.0 + b * 2.1 + seed) * 0.06;
      colors.push(tmpCol.r * micro, tmpCol.g * micro, tmpCol.b * micro);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let b = 0; b < bands - 1; b++) {
      const a = i * bands + b;
      const c = (i + 1) * bands + b;
      const d = (i + 1) * bands + (b + 1);
      const e = i * bands + (b + 1);
      // Face inward toward the center of the bay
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

/** Graceful white luxury sailboat hull + double billowing triangular sails (2 simple geometries for instancing) */
function createSailboatGeometries() {
  // Sleek yacht hull (length ~6.8m along +Z, beam ~1.9m)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 3.4);
  hullShape.quadraticCurveTo(0.95, 1.4, 0.85, -3.2);
  hullShape.lineTo(-0.85, -3.2);
  hullShape.quadraticCurveTo(-0.95, 1.4, 0, 3.4);

  const hull = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.72,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 10,
  });
  hull.rotateX(Math.PI / 2);
  hull.translate(0, 0.48, 0);
  hull.computeVertexNormals();

  // Combined curved mainsail + foresail + mast silhouette (double-sided pure crisp white)
  const sailPositions: number[] = [];
  const sailIndices: number[] = [];

  // Mainsail (aft of mast, gently curved by sea breeze)
  const pushCurvedTriangle = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    bellyX: number,
  ) => {
    const base = sailPositions.length / 3;
    const mid01: [number, number, number] = [
      (p0[0] + p1[0]) * 0.5 + bellyX * 0.65,
      (p0[1] + p1[1]) * 0.5,
      (p0[2] + p1[2]) * 0.5,
    ];
    const mid12: [number, number, number] = [
      (p1[0] + p2[0]) * 0.5 + bellyX,
      (p1[1] + p2[1]) * 0.5,
      (p1[2] + p2[2]) * 0.5,
    ];
    const mid20: [number, number, number] = [
      (p2[0] + p0[0]) * 0.5 + bellyX * 0.45,
      (p2[1] + p0[1]) * 0.5,
      (p2[2] + p0[2]) * 0.5,
    ];
    [p0, p1, p2, mid01, mid12, mid20].forEach((v) => sailPositions.push(v[0], v[1], v[2]));
    sailIndices.push(
      base + 0, base + 3, base + 5,
      base + 3, base + 1, base + 4,
      base + 5, base + 4, base + 2,
      base + 3, base + 4, base + 5,
    );
  };

  // Tall mainsail (z = +0.25 back to -2.75, y = 1.05 up to 8.6)
  pushCurvedTriangle([0, 1.05, 0.2], [0, 8.6, 0.15], [0, 1.15, -2.75], 0.46);
  // Crisp jib / foresail (z = +0.42 forward to +3.15, y = 1.1 up to 7.4)
  pushCurvedTriangle([0, 1.1, 0.42], [0, 7.5, 0.32], [0, 1.05, 3.15], 0.34);

  const sails = new THREE.BufferGeometry();
  sails.setAttribute("position", new THREE.Float32BufferAttribute(sailPositions, 3));
  sails.setIndex(sailIndices);
  sails.computeVertexNormals();

  return { hull, sails };
}

/** Lightweight sculpted seagull silhouette (2 angled wings + slender body) animated in vertex shader */
function createSeagullGeometry(): THREE.BufferGeometry {
  // Position X encodes distance from body centerline -> drives graceful wing-flap arc in GLSL!
  const verts = new Float32Array([
    // Slender body (center)
    0.0, 0.0, 0.55,
    -0.14, 0.0, -0.42,
    0.14, 0.0, -0.42,
    // Left inner wing
    -0.06, 0.02, 0.16,
    -0.65, 0.16, 0.04,
    -0.06, 0.0, -0.22,
    // Left outer wing tip
    -0.65, 0.16, 0.04,
    -1.22, 0.02, -0.18,
    -0.55, 0.1, -0.2,
    // Right inner wing
    0.06, 0.02, 0.16,
    0.06, 0.0, -0.22,
    0.65, 0.16, 0.04,
    // Right outer wing tip
    0.65, 0.16, 0.04,
    0.55, 0.1, -0.2,
    1.22, 0.02, -0.18,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

interface SailboatRoute {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
  scale: number;
  dir: 1 | -1;
}

const SAILBOAT_ROUTES: SailboatRoute[] = [
  // Right-front glittering sun channel (clearly visible from user's screenshot angle!)
  { cx: 76, cz: 10, rx: 16, rz: 28, speed: 0.024, phase: 0.4, scale: 1.08, dir: 1 },
  { cx: 102, cz: 26, rx: 14, rz: 22, speed: 0.019, phase: 2.3, scale: 0.94, dir: -1 },
  // Right-south bay near courtyard overlook
  { cx: 68, cz: 132, rx: 22, rz: 14, speed: 0.021, phase: 1.1, scale: 1.12, dir: 1 },
  // Straight south bay vista
  { cx: 4, cz: 146, rx: 28, rz: 13, speed: 0.018, phase: 3.8, scale: 1.15, dir: -1 },
  // Left-south bay
  { cx: -74, cz: 122, rx: 18, rz: 16, speed: 0.022, phase: 4.9, scale: 1.0, dir: 1 },
  // Left ballroom window channel
  { cx: -78, cz: 18, rx: 14, rz: 32, speed: 0.02, phase: 1.8, scale: 1.04, dir: -1 },
  // Far right-north channel past lighthouse headland
  { cx: 88, cz: -84, rx: 18, rz: 16, speed: 0.017, phase: 5.4, scale: 0.96, dir: 1 },
  // Far left-north bay
  { cx: -84, cz: -72, rx: 16, rz: 18, speed: 0.019, phase: 0.9, scale: 0.92, dir: -1 },
];

interface SeagullOrbit {
  cx: number;
  cz: number;
  radius: number;
  altitude: number;
  speed: number;
  phase: number;
  flapSpeed: number;
  scale: number;
}

const SEAGULL_ORBITS: SeagullOrbit[] = [
  { cx: 62, cz: 18, radius: 18, altitude: 16, speed: 0.24, phase: 0.2, flapSpeed: 5.2, scale: 0.85 },
  { cx: 68, cz: 22, radius: 21, altitude: 18.5, speed: 0.22, phase: 0.85, flapSpeed: 4.9, scale: 0.78 },
  { cx: 74, cz: -14, radius: 24, altitude: 22, speed: 0.21, phase: 1.7, flapSpeed: 5.4, scale: 0.82 },
  { cx: 82, cz: -20, radius: 20, altitude: 24, speed: 0.23, phase: 2.4, flapSpeed: 4.8, scale: 0.74 },
  { cx: 48, cz: 118, radius: 22, altitude: 15.5, speed: 0.25, phase: 3.1, flapSpeed: 5.1, scale: 0.86 },
  { cx: 12, cz: 128, radius: 26, altitude: 19, speed: 0.2, phase: 4.0, flapSpeed: 4.7, scale: 0.8 },
  { cx: -22, cz: 124, radius: 23, altitude: 17, speed: 0.23, phase: 4.6, flapSpeed: 5.3, scale: 0.76 },
  { cx: -64, cz: 32, radius: 20, altitude: 18, speed: 0.22, phase: 5.2, flapSpeed: 5.0, scale: 0.84 },
  { cx: -70, cz: 20, radius: 24, altitude: 21, speed: 0.2, phase: 5.9, flapSpeed: 4.9, scale: 0.78 },
  { cx: -58, cz: -18, radius: 19, altitude: 20, speed: 0.24, phase: 1.1, flapSpeed: 5.5, scale: 0.75 },
  { cx: 95, cz: 58, radius: 25, altitude: 23, speed: 0.19, phase: 2.9, flapSpeed: 4.8, scale: 0.8 },
  { cx: -90, cz: 76, radius: 22, altitude: 19.5, speed: 0.21, phase: 3.7, flapSpeed: 5.1, scale: 0.77 },
  { cx: 56, cz: -52, radius: 24, altitude: 25, speed: 0.2, phase: 0.5, flapSpeed: 4.6, scale: 0.82 },
  { cx: -46, cz: -66, radius: 26, altitude: 24, speed: 0.18, phase: 2.1, flapSpeed: 4.9, scale: 0.79 },
];

const dummyObj = new THREE.Object3D();

/**
 * 360° Mediterranean / Lake Como Coastal Vista Panorama:
 * - Animated sparkling ocean/bay shader surface (sun path by day, silver moonpath by night)
 * - 6 sculpted lush coastal islands with cypress clusters, distant white villas & a classic lighthouse
 * - 2-layer distant misty coastal mountain ranges with generous open-ocean horizon windows & night harbor lights
 * - 8 gliding white luxury sailboats + 14 animated circling seagulls (instanced, ultra-low GPU overhead)
 */
export function CoastalVistaLandscape({ wireframe }: CoastalVistaLandscapeProps) {
  const qualityTier = useWeddingStore((s) => s.qualityTier);
  const nightMode = useWeddingStore((s) => s.nightMode);
  const nightMixRef = useRef(nightMode ? 1 : 0);

  const cypressInstRef = useRef<THREE.InstancedMesh>(null);
  const villaWallInstRef = useRef<THREE.InstancedMesh>(null);
  const villaRoofInstRef = useRef<THREE.InstancedMesh>(null);
  const boatHullInstRef = useRef<THREE.InstancedMesh>(null);
  const boatSailInstRef = useRef<THREE.InstancedMesh>(null);
  const boatLightGroupRef = useRef<THREE.Group>(null);
  const gullInstRef = useRef<THREE.InstancedMesh>(null);
  const lighthouseHaloRef = useRef<THREE.Sprite>(null);
  const lighthouseLampMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  // Materials
  const oceanMat = useMemo(
    () => createCoastalOceanMaterial(SUN_WORLD_DIRECTION, qualityTier),
    [qualityTier],
  );

  const islandLandMat = useMemo(
    () =>
      createCoastalLandMaterial(SUN_WORLD_DIRECTION, {
        hazeStart: 105,
        hazeEnd: 290,
        hazeMax: 0.54,
        enableTownLights: false,
      }),
    [],
  );

  const nearMountainMat = useMemo(
    () =>
      createCoastalLandMaterial(SUN_WORLD_DIRECTION, {
        hazeStart: 130,
        hazeEnd: 295,
        hazeMax: 0.72,
        enableTownLights: true,
      }),
    [],
  );

  const farMountainMat = useMemo(
    () =>
      createCoastalLandMaterial(SUN_WORLD_DIRECTION, {
        hazeStart: 145,
        hazeEnd: 305,
        hazeMax: 0.84,
        enableTownLights: false,
      }),
    [],
  );

  // Custom GPU wing-flapping seagull material (1 instanced draw call)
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
            float flap = sin(uTime * 5.2 + aPhase) * 0.42;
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

  // Procedural geometries
  const oceanGeometry = useMemo(() => {
    const ocean = new THREE.CircleGeometry(OCEAN_RADIUS, qualityTier === "high" ? 96 : 64);
    ocean.rotateX(-Math.PI / 2);
    return ocean;
  }, [qualityTier]);

  const geometries = useMemo(() => {
    const islands = buildMergedCoastalIslandsGeometry(COASTAL_ISLANDS);

    // 3 generous open-ocean vista windows:
    //  - ~-0.62 rad (+X / -Z sun channel seen in the user's screenshot!)
    //  - ~+1.57 rad (straight +Z southern bay overlook!)
    //  - ~+2.85 rad (western open-sea channel seen from left ballroom windows!)
    const nearMountains = buildDistantMountainRingGeometry({
      innerRadius: 218,
      outerRadius: 248,
      maxHeight: 28,
      seed: 14.3,
      segments: 220,
      baseColorHex: "#4b7b78",
      peakColorHex: "#5d8ba8",
      openSeaWindows: [
        { centerAngle: -0.68, halfWidth: 0.46 },
        { centerAngle: 1.56, halfWidth: 0.42 },
        { centerAngle: 2.86, halfWidth: 0.38 },
      ],
    });

    const farMountains = buildDistantMountainRingGeometry({
      innerRadius: 252,
      outerRadius: 286,
      maxHeight: 46,
      seed: 42.9,
      segments: 240,
      baseColorHex: "#6a96b8",
      peakColorHex: "#82add0",
      openSeaWindows: [
        { centerAngle: -0.64, halfWidth: 0.34 },
        { centerAngle: 1.56, halfWidth: 0.34 },
        { centerAngle: 2.88, halfWidth: 0.28 },
      ],
    });

    const cypress = new THREE.ConeGeometry(1.45, 7.6, 7);
    cypress.translate(0, 3.6, 0);

    const villaWall = new THREE.BoxGeometry(3.2, 2.1, 2.6);
    villaWall.translate(0, 1.05, 0);
    const villaRoof = new THREE.ConeGeometry(2.55, 1.2, 4);
    villaRoof.rotateY(Math.PI / 4);
    villaRoof.translate(0, 2.65, 0);

    const { hull: boatHull, sails: boatSails } = createSailboatGeometries();

    const gullBase = createSeagullGeometry();
    const gullCount = SEAGULL_ORBITS.length;
    const gullPhases = new Float32Array(gullCount);
    for (let i = 0; i < gullCount; i++) gullPhases[i] = SEAGULL_ORBITS[i].phase * 3.1;
    gullBase.setAttribute("aPhase", new THREE.InstancedBufferAttribute(gullPhases, 1));

    return {
      islands,
      nearMountains,
      farMountains,
      cypress,
      villaWall,
      villaRoof,
      boatHull,
      boatSails,
      gullBase,
    };
  }, []);

  // Static island cypress trees, distant Mediterranean coastal villas & lighthouse coordinate
  const { cypressTransforms, villaTransforms, lighthousePos } = useMemo(() => {
    const trees: { x: number; y: number; z: number; sx: number; sy: number; col: string }[] = [];
    const villas: { x: number; y: number; z: number; ry: number; s: number }[] = [];
    let lhPos: [number, number, number] = [126, OCEAN_WATER_Y + 14.8, -34];

    const cypressPalette = ["#2f5e44", "#3b6e4c", "#29523c", "#477852"];

    COASTAL_ISLANDS.forEach((isl, iIdx) => {
      const cosR = Math.cos(isl.rotY);
      const sinR = Math.sin(isl.rotY);

      if (isl.hasLighthouse) {
        const lhNx = 0.12;
        const lhNz = -0.06;
        const lhElev = sampleIslandElevation(isl, lhNx, lhNz);
        const lhLx = lhNx * isl.radiusX;
        const lhLz = lhNz * isl.radiusZ;
        lhPos = [
          isl.x + lhLx * cosR - lhLz * sinR,
          OCEAN_WATER_Y + lhElev - 0.55,
          isl.z + lhLx * sinR + lhLz * cosR,
        ];
      }

      // Scatter 22 lush Mediterranean cypress & pine silhouettes crowning each island's ridges
      for (let t = 0; t < 22; t++) {
        const ang = (t / 22) * Math.PI * 2 + isl.seed * 0.4 + (t % 3) * 0.14;
        const frac = 0.16 + ((t * 17 + iIdx * 7) % 11) * 0.052;
        const warp =
          1.0 +
          Math.sin(ang * 3.0 + isl.seed) * 0.2 +
          Math.cos(ang * 5.0 - isl.seed * 1.3) * 0.11;
        const nx = Math.cos(ang) * frac;
        const nz = Math.sin(ang) * frac;
        const lx = nx * isl.radiusX * warp;
        const lz = nz * isl.radiusZ * warp;
        const wx = isl.x + lx * cosR - lz * sinR;
        const wz = isl.z + lx * sinR + lz * cosR;
        const elev = sampleIslandElevation(isl, nx, nz);
        if (elev < 2.1) continue;
        if (isl.hasLighthouse && Math.hypot(nx - 0.12, nz + 0.06) < 0.24) continue;

        trees.push({
          x: wx,
          y: OCEAN_WATER_Y + elev - 0.5,
          z: wz,
          sx: 0.95 + ((t + iIdx) % 4) * 0.24,
          sy: 0.9 + ((t * 3 + iIdx) % 5) * 0.26,
          col: cypressPalette[(t + iIdx) % cypressPalette.length],
        });
      }

      // Add 3 sunlit white Lake Como / Mediterranean coastal villas perched visibly along island slopes
      if (isl.hasVillas) {
        for (let v = 0; v < 3; v++) {
          const ang = (v - 1) * 0.58 + (isl.x > 0 ? Math.PI : 0);
          const frac = 0.42 + v * 0.05;
          const warp =
            1.0 +
            Math.sin(ang * 3.0 + isl.seed) * 0.2 +
            Math.cos(ang * 5.0 - isl.seed * 1.3) * 0.11;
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

    return { cypressTransforms: trees, villaTransforms: villas, lighthousePos: lhPos };
  }, []);

  const activeBoatCount = qualityTier === "high" ? SAILBOAT_ROUTES.length : 5;
  const activeGullCount = qualityTier === "high" ? SEAGULL_ORBITS.length : 8;

  useEffect(() => {
    oceanMat.wireframe = wireframe;
    islandLandMat.wireframe = wireframe;
    nearMountainMat.wireframe = wireframe;
    farMountainMat.wireframe = wireframe;
    gullMat.wireframe = wireframe;
  }, [oceanMat, islandLandMat, nearMountainMat, farMountainMat, gullMat, wireframe]);

  useEffect(() => {
    return () => {
      oceanMat.dispose();
    };
  }, [oceanMat]);

  useEffect(() => {
    return () => {
      oceanGeometry.dispose();
    };
  }, [oceanGeometry]);

  useEffect(() => {
    return () => {
      islandLandMat.dispose();
      nearMountainMat.dispose();
      farMountainMat.dispose();
      gullMat.dispose();
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [islandLandMat, nearMountainMat, farMountainMat, gullMat, geometries]);

  // Populate static instanced cypress trees & distant coastal villas
  useEffect(() => {
    const col = new THREE.Color();
    if (cypressInstRef.current) {
      cypressTransforms.forEach((tr, idx) => {
        dummyObj.position.set(tr.x, tr.y, tr.z);
        dummyObj.rotation.set(0, idx * 1.1, 0);
        dummyObj.scale.set(tr.sx, tr.sy, tr.sx);
        dummyObj.updateMatrix();
        cypressInstRef.current!.setMatrixAt(idx, dummyObj.matrix);
        col.set(tr.col);
        cypressInstRef.current!.setColorAt(idx, col);
      });
      cypressInstRef.current.instanceMatrix.needsUpdate = true;
      if (cypressInstRef.current.instanceColor) cypressInstRef.current.instanceColor.needsUpdate = true;
      cypressInstRef.current.computeBoundingSphere();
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
  }, [cypressTransforms, villaTransforms, geometries]);

  // Animate ocean shimmer, gliding sailboats, circling seagulls & lighthouse beacon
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
    farMountainMat.uniforms.uTime.value = t;
    farMountainMat.uniforms.uNightMix.value = nm;
    gullMat.uniforms.uTime.value = t;
    gullMat.uniforms.uNightMix.value = nm;

    // 1. Gently gliding & wave-bobbing luxury white sailboats
    if (boatHullInstRef.current && boatSailInstRef.current) {
      for (let i = 0; i < activeBoatCount; i++) {
        const r = SAILBOAT_ROUTES[i];
        const ang = r.phase + t * r.speed * r.dir;
        const bx = r.cx + Math.cos(ang) * r.rx;
        const bz = r.cz + Math.sin(ang) * r.rz;
        // Tangent heading along ellipse
        const vx = -Math.sin(ang) * r.rx * r.dir;
        const vz = Math.cos(ang) * r.rz * r.dir;
        const heading = Math.atan2(vx, vz);
        const bobY = OCEAN_WATER_Y - 0.14 + Math.sin(t * 1.35 + r.phase * 3.0) * 0.14;
        const roll = Math.sin(t * 1.15 + r.phase * 2.2) * 0.055;
        const pitch = Math.cos(t * 0.95 + r.phase * 1.7) * 0.032;

        dummyObj.position.set(bx, bobY, bz);
        dummyObj.rotation.set(pitch, heading, roll);
        dummyObj.scale.setScalar(r.scale);
        dummyObj.updateMatrix();
        boatHullInstRef.current.setMatrixAt(i, dummyObj.matrix);
        boatSailInstRef.current.setMatrixAt(i, dummyObj.matrix);

        if (boatLightGroupRef.current) {
          const sp = boatLightGroupRef.current.children[i] as THREE.Sprite | undefined;
          if (sp) {
            sp.position.set(bx, bobY + 1.45 * r.scale, bz);
            sp.visible = nm > 0.04;
            if (sp.visible) {
              const s = 2.6 + Math.sin(t * 2.0 + i) * 0.3;
              sp.scale.set(s, s, 1);
              (sp.material as THREE.SpriteMaterial).opacity = 0.72 * nm;
            }
          }
        }
      }
      boatHullInstRef.current.instanceMatrix.needsUpdate = true;
      boatSailInstRef.current.instanceMatrix.needsUpdate = true;
    }

    // 2. Gracefully circling daytime seagulls above the sparkling bay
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
          dummyObj.rotation.set(0.04, heading, -0.22); // subtle banked turn
          dummyObj.scale.setScalar(g.scale);
          dummyObj.updateMatrix();
          gullInstRef.current.setMatrixAt(i, dummyObj.matrix);
        }
        gullInstRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    // 3. Romantic Coastal Lighthouse Beacon Pulse (subtle shimmer by day, warm rotating beam glow by night)
    const beaconPulse = 0.55 + 0.45 * Math.pow(Math.max(0, Math.sin(t * 1.15)), 4.0);
    if (lighthouseLampMatRef.current) {
      lighthouseLampMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(0.8, 3.4, nm) * (0.7 + beaconPulse * 0.55);
    }
    if (lighthouseHaloRef.current) {
      const haloScale = THREE.MathUtils.lerp(4.5, 16.5, nm) * (0.85 + beaconPulse * 0.35);
      lighthouseHaloRef.current.scale.set(haloScale, haloScale, 1);
      (lighthouseHaloRef.current.material as THREE.SpriteMaterial).opacity =
        THREE.MathUtils.lerp(0.26, 0.92, nm) * (0.72 + beaconPulse * 0.28);
    }
  });

  return (
    <group>
      {/* 1. 360° Sparkling Mediterranean Ocean / Bay Water Surface (1 Draw Call) */}
      <mesh
        geometry={oceanGeometry}
        material={oceanMat}
        position={[0, OCEAN_WATER_Y, WORLD_PANORAMA_CENTER_Z]}
        raycast={NOOP_RAYCAST}
        renderOrder={-8}
      />

      {/* 2. 6 Sculpted Coastal Islands & Headlands (1 Merged Draw Call) */}
      <mesh
        geometry={geometries.islands}
        material={islandLandMat}
        raycast={NOOP_RAYCAST}
        renderOrder={-7}
      />

      {/* 3. Distant 2-Layer Misty Coastal Mountain Ranges with Open-Ocean Horizon Windows */}
      <mesh
        geometry={geometries.nearMountains}
        material={nearMountainMat}
        raycast={NOOP_RAYCAST}
        renderOrder={-9}
      />
      <mesh
        geometry={geometries.farMountains}
        material={farMountainMat}
        raycast={NOOP_RAYCAST}
        renderOrder={-10}
      />

      {/* 4. Mediterranean Cypress & Coastal Pine Trees crowning the Islands (1 Instanced Draw Call) */}
      <instancedMesh
        ref={cypressInstRef}
        args={[geometries.cypress, undefined, cypressTransforms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.92} metalness={0.0} wireframe={wireframe} />
      </instancedMesh>

      {/* 5. Distant White Lake Como / Mediterranean Coastal Villas with Warm Terracotta Roofs */}
      <instancedMesh
        ref={villaWallInstRef}
        args={[geometries.villaWall, undefined, villaTransforms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#f6efe3" roughness={0.78} metalness={0.02} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh
        ref={villaRoofInstRef}
        args={[geometries.villaRoof, undefined, villaTransforms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#b96d54" roughness={0.82} metalness={0.02} wireframe={wireframe} />
      </instancedMesh>

      {/* 6. Classical White-and-Slate Coastal Lighthouse atop the Scenic Right Headland */}
      <group position={lighthousePos}>
        {/* Tapered white masonry tower */}
        <mesh position={[0, 5.2, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.05, 1.82, 10.4, 14]} />
          <meshStandardMaterial color="#f7f6f2" roughness={0.7} metalness={0.02} wireframe={wireframe} />
        </mesh>
        {/* Decorative coastal sapphire band */}
        <mesh position={[0, 7.6, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.22, 1.38, 1.75, 14]} />
          <meshStandardMaterial color="#3c628a" roughness={0.62} metalness={0.05} wireframe={wireframe} />
        </mesh>
        {/* Observation gallery deck */}
        <mesh position={[0, 10.55, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.55, 1.3, 0.42, 14]} />
          <meshStandardMaterial color="#ece8df" roughness={0.68} wireframe={wireframe} />
        </mesh>
        {/* Glowing warm beacon lantern room */}
        <mesh position={[0, 11.45, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.92, 0.96, 1.45, 12]} />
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
        {/* Slate cupola dome + finial */}
        <mesh position={[0, 12.55, 0]} raycast={NOOP_RAYCAST}>
          <coneGeometry args={[1.15, 1.35, 12]} />
          <meshStandardMaterial color="#355272" roughness={0.65} metalness={0.08} wireframe={wireframe} />
        </mesh>
        <sprite ref={lighthouseHaloRef} position={[0, 11.5, 0]} scale={[5.5, 5.5, 1]} raycast={NOOP_RAYCAST}>
          <spriteMaterial
            map={sparkleGlowMap}
            color="#ffe5a3"
            transparent
            opacity={0.32}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      </group>

      {/* 7. Graceful Gliding White Luxury Sailboats (2 Instanced Draw Calls) */}
      <instancedMesh
        ref={boatHullInstRef}
        args={[geometries.boatHull, undefined, activeBoatCount]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#1f3b5c" roughness={0.34} metalness={0.14} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh
        ref={boatSailInstRef}
        args={[geometries.boatSails, undefined, activeBoatCount]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#ffffff"
          emissive="#f0f5ff"
          emissiveIntensity={0.08}
          roughness={0.52}
          metalness={0.0}
          side={THREE.DoubleSide}
          wireframe={wireframe}
        />
      </instancedMesh>
      {/* Subtle warm cabin lights on sailboats in nightMode */}
      <group ref={boatLightGroupRef}>
        {SAILBOAT_ROUTES.slice(0, activeBoatCount).map((_, idx) => (
          <sprite key={`boat-glow-${idx}`} visible={false} scale={[2.6, 2.6, 1]} raycast={NOOP_RAYCAST}>
            <spriteMaterial
              map={sparkleGlowMap}
              color="#ffdf9c"
              transparent
              opacity={0.65}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
        ))}
      </group>

      {/* 8. Animated Circling White Seagulls above the Bay (1 Instanced Draw Call) */}
      <instancedMesh
        ref={gullInstRef}
        args={[geometries.gullBase, gullMat, activeGullCount]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
    </group>
  );
}
