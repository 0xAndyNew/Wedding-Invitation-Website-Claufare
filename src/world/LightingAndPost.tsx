"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { SUN_WORLD_DIRECTION, SkyAndCloudsRig } from "@/world/SkyAndCloudsRig";

// Soft Shimmering Starlight Halos on all 10 Ballroom Chandeliers + 4 Stage Chandeliers + Crown
const HALO_POSITIONS: [number, number, number, number, string][] = [
  [0, 9.7, 25.5, 3.2, "#fff8dc"],
  [-13.6, 9.5, 16.5, 2.8, "#e0f2fe"],
  [13.6, 9.5, 16.5, 2.8, "#e0f2fe"],
  [0, 9.7, 7.0, 3.2, "#fff8dc"],
  [-13.6, 9.5, -2.5, 2.8, "#e0f2fe"],
  [13.6, 9.5, -2.5, 2.8, "#e0f2fe"],
  [0, 9.7, -13.5, 3.2, "#fff8dc"],
  [-13.6, 9.5, -21.5, 2.8, "#e0f2fe"],
  [13.6, 9.5, -21.5, 2.8, "#e0f2fe"],
  [0, 9.7, -26.5, 3.2, "#fff8dc"],
  [-15.0, 9.4, -41.1, 3.4, "#fff8dc"],
  [-6.8, 9.4, -41.1, 3.4, "#e0f2fe"],
  [6.8, 9.4, -41.1, 3.4, "#e0f2fe"],
  [15.0, 9.4, -41.1, 3.4, "#fff8dc"],
  [0, 10.6, -42.9, 3.6, "#e0f2fe"],
];

const NOOP_RAYCAST = () => null;

export function LightingAndPost() {
  const halosGroupRef = useRef<THREE.Group>(null);
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const sunTargetObj = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0, 2, 26);
    return obj;
  }, []);
  const shadowBakedFramesRef = useRef(0);

  const wireframeMode = useWeddingStore((s) => s.wireframeMode);
  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const solarRimPos = useMemo<[number, number, number]>(() => {
    const p = SUN_WORLD_DIRECTION.clone().multiplyScalar(90);
    return [p.x, p.y, p.z];
  }, []);

  // Re-trigger static 2K shadow map bake once on mount or when wireframe toggles
  useEffect(() => {
    shadowBakedFramesRef.current = 0;
    const sun = sunLightRef.current;
    if (!sun) return;
    const cam = sun.shadow.camera;
    cam.left = -46;
    cam.right = 46;
    cam.top = 52;
    cam.bottom = -46;
    cam.near = 8;
    cam.far = 175;
    cam.updateProjectionMatrix();
    sun.shadow.autoUpdate = true;
    sun.shadow.needsUpdate = true;
  }, [wireframeMode]);

  useFrame((state) => {
    // Freeze static architectural shadow map after initial settle -> 0ms per-frame shadow GPU cost
    if (sunLightRef.current && shadowBakedFramesRef.current < 6) {
      shadowBakedFramesRef.current += 1;
      if (shadowBakedFramesRef.current === 6) {
        sunLightRef.current.shadow.autoUpdate = false;
      }
    }

    const grp = halosGroupRef.current;
    if (!grp) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < grp.children.length; i++) {
      const baseScale = HALO_POSITIONS[i][3];
      const pulse = baseScale * (0.92 + Math.sin(t * 2.4 + i * 1.3) * 0.1);
      grp.children[i].scale.set(pulse, pulse, 1);
    }
  });

  return (
    <group>
      {/* Realistic Cerulean Sky, Fluffy 3D Cumulus Clouds, Blazing Sun & Golden Sunbeams */}
      <SkyAndCloudsRig />

      {/* Natural Outdoor Daylight + Sculptural Palace Illumination */}
      <ambientLight intensity={0.54} color="#f5f9ff" />
      <hemisphereLight args={["#74befc", "#f3e7d3", 0.78]} />

      {/* Raking Golden Morning Sunlight casting crisp 2K architectural & garden shadows */}
      <primitive object={sunTargetObj} />
      <directionalLight
        ref={sunLightRef}
        target={sunTargetObj}
        position={[52, 62, 68]}
        intensity={1.78}
        color="#fff5df"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-normalBias={0.025}
        shadow-bias={-0.00018}
        shadow-intensity={0.62}
      />

      {/* Solar Sky-Azimuth Rim Light + Soft Interior Ballroom Fill */}
      <directionalLight position={solarRimPos} intensity={0.68} color="#fff1d0" />
      <directionalLight position={[-28, 22, 42]} intensity={0.42} color="#d9edff" />

      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.45}
          color="#fffaf0"
          position={[12, 14, 18]}
          scale={[32, 14, 1]}
          rotation-x={Math.PI / 2}
        />
        <Lightformer
          form="rect"
          intensity={1.05}
          color="#7cc4fa"
          position={[-20, 8, 0]}
          scale={[34, 9, 1]}
          rotation-y={Math.PI / 2}
        />
        <Lightformer
          form="rect"
          intensity={1.05}
          color="#bae6fd"
          position={[20, 8, 0]}
          scale={[34, 9, 1]}
          rotation-y={-Math.PI / 2}
        />
      </Environment>

      {/* Gently Twinkling Indoor Chandelier Starlight Bloom Halos */}
      <group ref={halosGroupRef}>
        {HALO_POSITIONS.map(([hx, hy, hz, hs, col], idx) => (
          <sprite key={idx} position={[hx, hy, hz]} scale={[hs, hs, 1]} raycast={NOOP_RAYCAST}>
            <spriteMaterial
              map={sparkleGlowMap}
              color={col}
              transparent
              opacity={0.65}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
        ))}
      </group>
    </group>
  );
}
