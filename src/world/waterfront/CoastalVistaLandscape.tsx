"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";
import {
  OCEAN_RADIUS,
  OCEAN_WATER_Y,
  WORLD_PANORAMA_CENTER_Z,
} from "@/world/waterfront/coastalLayout";
import { createCoastalOceanMaterial } from "@/world/waterfront/coastalOceanShaders";
import { DistantGreenMountains } from "@/world/waterfront/DistantGreenMountains";
import { RealisticBayVessels } from "@/world/waterfront/RealisticBayVessels";

interface CoastalVistaLandscapeProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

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
  { cx: 64, cz: 18, radius: 18, altitude: 16, speed: 0.24, phase: 0.2, scale: 0.85 },
  { cx: 70, cz: 22, radius: 21, altitude: 18.5, speed: 0.22, phase: 0.85, scale: 0.78 },
  { cx: 76, cz: -14, radius: 24, altitude: 22, speed: 0.21, phase: 1.7, scale: 0.82 },
  { cx: 84, cz: -20, radius: 20, altitude: 24, speed: 0.23, phase: 2.4, scale: 0.74 },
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
 * Photorealistic 360° Wide-Open Coastal Vista Panorama:
 * - Physical Gerstner/GGX emerald-jade to cerulean ocean with seabed caustics & cloud reflections
 * - 4 sweeping distant lush green coastal mountain ranges far along the horizon
 * - Sailing Catamarans & 32m Tri-Deck Luxury Superyachts cruising well offshore + Kelvin V-wakes
 * - Circling daytime seagulls
 */
export function CoastalVistaLandscape({ wireframe }: CoastalVistaLandscapeProps) {
  const qualityTier = useWeddingStore((s) => s.qualityTier);
  const nightMode = useWeddingStore((s) => s.nightMode);
  const nightMixRef = useRef(nightMode ? 1 : 0);

  const gullInstRef = useRef<THREE.InstancedMesh>(null);

  const oceanMat = useMemo(
    () => createCoastalOceanMaterial(SUN_WORLD_DIRECTION, qualityTier),
    [qualityTier],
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

    const gullBase = createSeagullGeometry();
    const gullPhases = new Float32Array(SEAGULL_ORBITS.length);
    for (let i = 0; i < SEAGULL_ORBITS.length; i++) gullPhases[i] = SEAGULL_ORBITS[i].phase * 3.1;
    gullBase.setAttribute("aPhase", new THREE.InstancedBufferAttribute(gullPhases, 1));

    return { ocean, gullBase };
  }, [qualityTier]);

  const activeGullCount = qualityTier === "high" ? SEAGULL_ORBITS.length : 8;

  useEffect(() => {
    oceanMat.wireframe = wireframe;
    gullMat.wireframe = wireframe;
  }, [oceanMat, gullMat, wireframe]);

  useEffect(() => {
    return () => {
      oceanMat.dispose();
      gullMat.dispose();
      geometries.ocean.dispose();
      geometries.gullBase.dispose();
    };
  }, [oceanMat, gullMat, geometries]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const targetNight = nightMode ? 1 : 0;
    nightMixRef.current += (targetNight - nightMixRef.current) * Math.min(1, delta * 2.4);
    if (Math.abs(targetNight - nightMixRef.current) < 0.001) nightMixRef.current = targetNight;
    const nm = nightMixRef.current;

    oceanMat.uniforms.uTime.value = t;
    oceanMat.uniforms.uNightMix.value = nm;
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
  });

  return (
    <group>
      {/* 1. Physical Gerstner/GGX 360° Ha Long Jade-Emerald to Azure Ocean (1 Draw Call) */}
      <mesh
        geometry={geometries.ocean}
        material={oceanMat}
        position={[0, OCEAN_WATER_Y, WORLD_PANORAMA_CENTER_Z]}
        raycast={NOOP_RAYCAST}
        renderOrder={-8}
      />

      {/* 2. Sweeping Distant Tropical Green Mountain Ranges far along the horizon */}
      <DistantGreenMountains wireframe={wireframe} />

      {/* 3. Sailing Catamarans & 32m Tri-Deck Luxury Superyachts with Kelvin V-Wakes */}
      <RealisticBayVessels wireframe={wireframe} />

      {/* 4. Circling White Seagulls above the Bay */}
      <instancedMesh
        ref={gullInstRef}
        args={[geometries.gullBase, gullMat, activeGullCount]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
    </group>
  );
}
