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

/** Eroded ridged FBM creating natural coastal mountain spines, spurs & valley gullies */
function ridgedMountainFbm(x: number, y: number, seed: number): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  let px = x + seed * 3.1;
  let py = y - seed * 1.7;
  for (let i = 0; i < 4; i++) {
    const n = valueNoise2(px * freq, py * freq);
    const ridge = 1.0 - Math.abs(n * 2.0 - 1.0);
    sum += ridge * ridge * amp;
    // Rotate coordinates per octave to avoid grid-aligned creases
    const nx = px * 0.8 - py * 0.6;
    const ny = px * 0.6 + py * 0.8;
    px = nx;
    py = ny;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum;
}

/**
 * Sculpts a sweeping coastal green mountain range (Son Tra Peninsula style):
 * - Elongated natural ridge spine with main peak + secondary flanking summits
 * - Smoothly sloping wooded spurs tapering into gentle coastal headlands below sea level
 * - Baked valley ambient occlusion (`aValleyAo`) for crisp sunlit ridge vs shaded gully contrast
 */
function buildGreenMountainRangeGeometry(spec: GreenMountainRangeSpec): THREE.BufferGeometry {
  const segX = 64;
  const segZ = 32;
  const geo = new THREE.PlaneGeometry(spec.length, spec.depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const valleyAo = new Float32Array(pos.count);

  const halfL = spec.length * 0.5;
  const halfD = spec.depth * 0.5;

  // 3 natural undulating mountain summits along the range length
  const p1 = -0.34 + (hash2(spec.seed, 1.3) - 0.5) * 0.14;
  const p2 = 0.04 + (hash2(spec.seed, 2.7) - 0.5) * 0.14;
  const p3 = 0.38 + (hash2(spec.seed, 4.1) - 0.5) * 0.14;

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const nx = lx / halfL; // -1..1 along range length
    const nz = lz / halfD; // -1..1 across range depth

    // Subtle organic coastline curvature along length
    const spineCurveZ = Math.sin(nx * 2.4 + spec.seed) * 0.18;
    const cz = nz - spineCurveZ;

    // Smooth elliptical coastal envelope tapering cleanly below water (-1.6m) at perimeter
    const r2 = nx * nx * 0.96 + cz * cz * 1.12;
    const coastalMask = Math.max(0, 1.0 - r2);
    const smoothEnv = coastalMask * coastalMask * (3.0 - 2.0 * coastalMask);

    // Multi-peak rolling coastal mountain silhouette along the spine (broad, natural Son Tra slopes)
    const peakA = Math.exp(-Math.pow((nx - p1) / 0.36, 2) - cz * cz * 2.2) * 0.76;
    const peakB = Math.exp(-Math.pow((nx - p2) / 0.42, 2) - cz * cz * 2.0) * 1.0;
    const peakC = Math.exp(-Math.pow((nx - p3) / 0.34, 2) - cz * cz * 2.4) * 0.66;
    const ridgeBase = Math.max(peakA, Math.max(peakB, peakC)) * 0.68 + (peakA + peakB + peakC) * 0.26;

    // Gentle eroded mountain spurs & drainage valleys (broad coastal hills, never spiky!)
    const fbm = ridgedMountainFbm(nx * 2.1, cz * 1.9, spec.seed);
    const gully = valueNoise2(nx * 4.5 + spec.seed, cz * 3.8 - spec.seed);

    const rawHeight = smoothEnv * (ridgeBase * (0.78 + fbm * 0.36) + fbm * 0.12 * (1.0 - Math.abs(cz) * 0.65));
    const y = rawHeight * spec.height - 1.55;

    pos.setY(i, y);

    // Crests receive bright sunlight AO; eroded drainage valleys sit darker & richer emerald
    const ao = THREE.MathUtils.clamp(0.55 + fbm * 0.38 + (rawHeight * 0.35) - (1.0 - gully) * 0.18, 0.38, 1.0);
    valleyAo[i] = ao;
  }

  geo.setAttribute("aValleyAo", new THREE.BufferAttribute(valleyAo, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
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
