"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 horizonColor = vec3(0.955, 0.982, 1.0);   // Bright Luminous Pearl Horizon
    vec3 midSkyColor  = vec3(0.805, 0.915, 0.995); // Romantic Pastel Baby-Blue
    vec3 zenithColor  = vec3(0.625, 0.835, 0.985); // Clear Sky Zenith

    vec3 sky = mix(horizonColor, midSkyColor, smoothstep(0.45, 0.65, h));
    sky = mix(sky, zenithColor, smoothstep(0.65, 0.95, h));

    float cloudWave = sin(vWorldDir.x * 5.0 + vWorldDir.z * 3.0) * cos(vWorldDir.z * 4.5 - vWorldDir.x * 2.5);
    float cloudMask = smoothstep(0.18, 0.78, cloudWave) * smoothstep(0.50, 0.72, h) * (1.0 - smoothstep(0.86, 0.98, h));
    sky = mix(sky, vec3(1.0, 1.0, 1.0), cloudMask * 0.42);

    gl_FragColor = vec4(sky, 1.0);
  }
`;

// Soft Shimmering Starlight Halos on all 10 Ballroom Chandeliers + 4 Stage Chandeliers + Crown!
const HALO_POSITIONS: [number, number, number, number, string][] = [
  // 10 Ballroom Chandeliers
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
  // 4 Grand Stage Chandeliers + Stage Crown
  [-15.0, 9.4, -41.1, 3.4, "#fff8dc"],
  [-6.8, 9.4, -41.1, 3.4, "#e0f2fe"],
  [6.8, 9.4, -41.1, 3.4, "#e0f2fe"],
  [15.0, 9.4, -41.1, 3.4, "#fff8dc"],
  [0, 10.6, -42.9, 3.6, "#e0f2fe"],
];

const NOOP_RAYCAST = () => null;

export function LightingAndPost() {
  const halosGroupRef = useRef<THREE.Group>(null);
  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      skyMat.dispose();
    };
  }, [skyMat]);

  useFrame((state) => {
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
      {/* Seamless 360° Luminous Pastel Sky Dome */}
      <mesh position={[0, 0, 12]} material={skyMat} raycast={NOOP_RAYCAST}>
        <sphereGeometry args={[185, 32, 20]} />
      </mesh>

      {/* Crisp, Radiant Palace Illumination */}
      <ambientLight intensity={0.88} color="#f8fcff" />
      <hemisphereLight args={["#d6edff", "#f0f6fc", 0.68]} />
      <directionalLight position={[24, 34, 36]} intensity={1.12} color="#fffefa" />
      <directionalLight position={[-18, 16, -32]} intensity={0.48} color="#d6eeff" />

      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.35}
          color="#ffffff"
          position={[0, 11, 10]}
          scale={[28, 13, 1]}
          rotation-x={Math.PI / 2}
        />
        <Lightformer
          form="rect"
          intensity={0.95}
          color="#bae6fd"
          position={[-18, 6, 0]}
          scale={[30, 7, 1]}
          rotation-y={Math.PI / 2}
        />
        <Lightformer
          form="rect"
          intensity={0.95}
          color="#bae6fd"
          position={[18, 6, 0]}
          scale={[30, 7, 1]}
          rotation-y={-Math.PI / 2}
        />
      </Environment>

      {/* Gently Twinkling Chandelier Starlight Bloom Halos */}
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
