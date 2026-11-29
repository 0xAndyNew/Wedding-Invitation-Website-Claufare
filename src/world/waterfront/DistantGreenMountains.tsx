"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";
import {
  DISTANT_GREEN_MOUNTAINS,
  OCEAN_WATER_Y,
  type GreenMountainRangeSpec,
} from "@/world/waterfront/coastalLayout";
import { createGreenMountainMaterial } from "@/world/waterfront/coastalOceanShaders";

interface DistantGreenMountainsProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Eroded ridged multifractal FBM creating sharp tectonic mountain spines, lateral spurs & carved drainage gullies */
function ridgedMountainFbm(x: number, y: number, seed: number): number {
  let sum = 0;
  let amp = 0.56;
  let freq = 1.0;
  let weight = 1.0;
  let px = x + seed * 3.1;
  let py = y - seed * 1.7;
  for (let i = 0; i < 5; i++) {
    const n = valueNoise2(px * freq, py * freq);
    let ridge = 1.0 - Math.abs(n * 2.0 - 1.0);
    ridge = ridge * ridge * weight;
    weight = THREE.MathUtils.clamp(ridge * 1.85, 0.15, 1.0);
    sum += ridge * amp;
    // Rotate coordinates per octave to avoid grid-aligned creases
    const nx = px * 0.8 - py * 0.6;
    const ny = px * 0.6 + py * 0.8;
    px = nx;
    py = ny;
    freq *= 2.12;
    amp *= 0.49;
  }
  return sum;
}

/**
 * Sculpts a photorealistic tropical coastal mountain range (Son Tra / Nha Trang Bay mountain architecture):
 * - Defined tectonic watershed ridge crest ("đỉnh núi") with 5 asymmetric pyramidal peaks & natural U-saddles
 * - Radiating 3D lateral ridge spurs & buttresses alternating with deep V-shaped drainage valleys
 * - Coastal headland cliffs & recessed golden-sand cove bays along the waterline
 * - Baked `aValleyAo` (ravine shadow vs sunlit ridge) and `aRidgeCrest` (rocky summit crag & ridge rim mask)
 */
function buildGreenMountainRangeGeometry(spec: GreenMountainRangeSpec): THREE.BufferGeometry {
  const segX = 144;
  const segZ = 72;
  const geo = new THREE.PlaneGeometry(spec.length, spec.depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const valleyAo = new Float32Array(pos.count);
  const ridgeCrest = new Float32Array(pos.count);

  const halfL = spec.length * 0.5;
  const halfD = spec.depth * 0.5;

  // 5 distinct asymmetric mountain summits along the watershed spine (natural coastal mountain ridge proportions)
  const peaks = [
    { x: -0.64 + (hash2(spec.seed, 1.1) - 0.5) * 0.08, h: 0.52, w: 0.30, sharp: 1.15 },
    { x: -0.28 + (hash2(spec.seed, 2.3) - 0.5) * 0.09, h: 0.82, w: 0.35, sharp: 1.24 },
    { x:  0.07 + (hash2(spec.seed, 3.7) - 0.5) * 0.08, h: 0.96, w: 0.38, sharp: 1.28 },
    { x:  0.40 + (hash2(spec.seed, 5.1) - 0.5) * 0.08, h: 0.74, w: 0.33, sharp: 1.20 },
    { x:  0.68 + (hash2(spec.seed, 6.9) - 0.5) * 0.07, h: 0.46, w: 0.28, sharp: 1.12 },
  ];

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const nx = lx / halfL; // -1..1 along range length
    const nz = lz / halfD; // -1..1 across range depth

    // Organic winding watershed spine curvature + fine tectonic jitter
    const spineWarp =
      Math.sin(nx * 2.6 + spec.seed) * 0.16 +
      Math.cos(nx * 5.4 - spec.seed * 0.7) * 0.06 +
      (valueNoise2(nx * 3.5 + spec.seed, 1.4) - 0.5) * 0.10;
    const cz = nz - spineWarp;
    const absCz = Math.abs(cz);

    // Coastal bay & cape modulation so shoreline forms realistic rocky headlands and recessed sandy coves
    const coveIndentation =
      (valueNoise2(nx * 5.8 + spec.seed * 1.3, nz * 2.4) - 0.48) * 0.16 +
      Math.sin(nx * 9.2 + spec.seed) * 0.05;
    const r2 = nx * nx * 0.94 + Math.pow(Math.max(0, absCz - coveIndentation * 0.45), 2) * 1.08;
    const coastalMask = Math.max(0, 1.0 - r2);
    const smoothEnv = Math.pow(coastalMask, 1.35) * (2.2 - 1.2 * coastalMask);

    // 1. Sculpted Pyramidal Summit Profile along the main watershed spine (crisp peaks, never round domes!)
    let spineElevation = 0;
    let peakSharpnessAcc = 0;
    for (let p = 0; p < peaks.length; p++) {
      const pk = peaks[p];
      const dx = Math.abs(nx - pk.x) / pk.w;
      if (dx < 1.35) {
        // Pyramidal / ridged tent profile along length instead of flat Gaussian bell
        const axialProfile = Math.pow(Math.max(0, 1.0 - Math.pow(dx, 1.18)), pk.sharp);
        // Asymmetric steepness across depth (steeper seaward cliff face, sweeping landward slope)
        const crossSlope = cz >= 0 ? 1.55 : 1.28;
        const crossDist = Math.min(1.0, absCz * crossSlope);
        // Sharp watershed ridge tent (1 - |cz|^0.82) giving a true mountain ridge crest!
        const crossProfile = Math.pow(1.0 - Math.pow(crossDist, 0.84), 1.45);
        const contrib = pk.h * axialProfile * crossProfile;
        if (contrib > spineElevation) {
          spineElevation = contrib;
        }
        spineElevation += contrib * 0.18;
        peakSharpnessAcc = Math.max(peakSharpnessAcc, axialProfile * Math.max(0, 1.0 - absCz * 3.2));
      }
    }

    // Continuous connecting ridge saddle so summits link into a cohesive mountain range
    const connectingRidge =
      Math.max(0, 1.0 - nx * nx * 1.05) *
      Math.pow(Math.max(0, 1.0 - Math.pow(Math.min(1.0, absCz * 1.38), 0.88)), 1.5) *
      0.44;
    const mainRidge = Math.max(spineElevation, connectingRidge);

    // 2. Branching Lateral Ridge Spurs (Sống núi phụ) & Carved V-Gullies descending from peaks to sea
    const spurCoord = nx * 4.8 + cz * (cz >= 0 ? 1.65 : -1.45);
    const lateralSpurNoise = ridgedMountainFbm(spurCoord, cz * 2.8, spec.seed + 7.3);
    const fineCragFbm = ridgedMountainFbm(nx * 7.2, cz * 6.4, spec.seed + 19.1);
    const drainageGully = valueNoise2(nx * 6.5 + spec.seed, cz * 5.2 - spec.seed);

    // Lateral spurs are strongest on the mid-flanks (0.08 < |cz| < 0.78)
    const flankZone = smoothstep(0.03, 0.24, absCz) * (1.0 - smoothstep(0.55, 0.96, absCz));
    const spurRelief = (lateralSpurNoise * 0.34 + fineCragFbm * 0.14) * (0.45 + flankZone * 0.85);

    // Deep V-shaped erosion valleys carved between lateral spurs
    const gullyCarve = Math.pow(Math.max(0, 1.0 - drainageGully), 1.75) * flankZone * 0.22;

    // Combine watershed spine + craggy summit detail + lateral spurs - eroded gullies
    const summitCrags = (fineCragFbm - 0.38) * 0.24 * peakSharpnessAcc;
    const rawHeight = Math.max(
      0,
      smoothEnv * (mainRidge * (0.76 + lateralSpurNoise * 0.34) + spurRelief + summitCrags - gullyCarve),
    );
    const y = rawHeight * spec.height - 1.55;
    pos.setY(i, y);

    // Compute valley AO (low in carved gullies, high on sunlit ridge spurs & peaks)
    const ao = THREE.MathUtils.clamp(
      0.44 + lateralSpurNoise * 0.42 + rawHeight * 0.38 - gullyCarve * 1.35,
      0.28,
      1.0,
    );
    valleyAo[i] = ao;

    // Compute ridge/summit crest intensity (used for exposed granite cliff crags & golden ridge rim light)
    const crestMask = THREE.MathUtils.clamp(
      peakSharpnessAcc * 0.72 + Math.pow(lateralSpurNoise, 1.6) * (0.35 + rawHeight * 0.55) - gullyCarve * 1.2,
      0.0,
      1.0,
    );
    ridgeCrest[i] = crestMask;
  }

  geo.setAttribute("aValleyAo", new THREE.BufferAttribute(valleyAo, 1));
  geo.setAttribute("aRidgeCrest", new THREE.BufferAttribute(ridgeCrest, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

/**
 * 4 Sweeping Distant Tropical Green Coastal Mountain Ranges:
 * - Soft undulating forested mountain silhouettes far along the horizon (232m..252m offshore)
 * - Keeps >60% of the 360° sea wide open to the bright coastal horizon
 */
export function DistantGreenMountains({ wireframe }: DistantGreenMountainsProps) {
  const nightMode = useWeddingStore((s) => s.nightMode);
  const nightMixRef = useRef(nightMode ? 1 : 0);

  const mountainMat = useMemo(
    () =>
      createGreenMountainMaterial(SUN_WORLD_DIRECTION, {
        hazeStart: 165,
        hazeEnd: 340,
        hazeMax: 0.56,
      }),
    [],
  );

  const rangeMeshes = useMemo(
    () =>
      DISTANT_GREEN_MOUNTAINS.map((spec) => ({
        spec,
        geometry: buildGreenMountainRangeGeometry(spec),
      })),
    [],
  );

  useEffect(() => {
    mountainMat.wireframe = wireframe;
  }, [mountainMat, wireframe]);

  useEffect(() => {
    return () => {
      mountainMat.dispose();
      rangeMeshes.forEach((r) => r.geometry.dispose());
    };
  }, [mountainMat, rangeMeshes]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const targetNight = nightMode ? 1 : 0;
    nightMixRef.current += (targetNight - nightMixRef.current) * Math.min(1, delta * 2.4);
    if (Math.abs(targetNight - nightMixRef.current) < 0.001) nightMixRef.current = targetNight;
    mountainMat.uniforms.uNightMix.value = nightMixRef.current;
  });

  return (
    <group>
      {rangeMeshes.map(({ spec, geometry }) => (
        <mesh
          key={spec.id}
          geometry={geometry}
          material={mountainMat}
          position={[spec.x, OCEAN_WATER_Y, spec.z]}
          rotation={[0, spec.rotY, 0]}
          raycast={NOOP_RAYCAST}
          renderOrder={-7}
        />
      ))}
    </group>
  );
}
