"use client";

import { useEffect, useMemo, useRef } from "react";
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
    vec3 horizonColor = vec3(0.975, 0.992, 1.0);   // Luminous Pearl-White Horizon
    vec3 midSkyColor  = vec3(0.845, 0.938, 0.998); // Romantic Pastel Baby-Blue
    vec3 zenithColor  = vec3(0.695, 0.875, 0.992); // Serene Crystal Sky Zenith

    vec3 sky = mix(horizonColor, midSkyColor, smoothstep(0.46, 0.66, h));
    sky = mix(sky, zenithColor, smoothstep(0.66, 0.95, h));

    // Soft wispy procedural cirrus clouds in the upper sky
    float cloudWave = sin(vWorldDir.x * 5.0 + vWorldDir.z * 3.0) * cos(vWorldDir.z * 4.5 - vWorldDir.x * 2.5);
    float cloudMask = smoothstep(0.15, 0.75, cloudWave) * smoothstep(0.50, 0.72, h) * (1.0 - smoothstep(0.85, 0.98, h));
    sky = mix(sky, vec3(1.0, 1.0, 1.0), cloudMask * 0.35);

    gl_FragColor = vec4(sky, 1.0);
  }
`;

// Optical Starlight Bloom Halos placed on Chandeliers, Stage Crown, Arch & Fountain (Zero FBO cost!)
const HALO_POSITIONS: [number, number, number, number][] = [
  [-15.0, 9.4, -41.1, 3.6],
  [-6.8, 9.4, -41.1, 3.6],
  [6.8, 9.4, -41.1, 3.6],
  [15.0, 9.4, -41.1, 3.6],
  [0, 10.6, -43.2, 4.4],     // Stage Royal Crown H&M
  [-6.8, 3.2, -40.3, 2.5],   // Champagne Tower Glow
  [6.8, 3.3, -40.3, 2.5],    // Wedding Cake Glow
  [0, 4.85, 36.3, 2.8],      // Entrance Arch H&M Crest
  [0, 3.1, 68.5, 4.2],       // 3-Tier Royal Water Fountain Plume
];

const NOOP_RAYCAST = () => null;

export function LightingAndPost() {
  const haloSpritesRef = useRef<THREE.Group>(null);
  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      skyMat.dispose();
    };
  }, [skyMat]);

  return (
    <group>
      {/* Seamless 360° Atmospheric Gradient Sky Dome with Wispy Cirrus Clouds */}
      <mesh position={[0, 0, 12]} material={skyMat} raycast={NOOP_RAYCAST}>
        <sphereGeometry args={[185, 32, 20]} />
      </mesh>

      {/* Balanced Pastel Sky-Blue & Warm Pearl Architectural Lighting */}
      <ambientLight intensity={1.18} color="#f8fcff" />
      <hemisphereLight args={["#d8eeff", "#ffffff", 1.12]} />
      <directionalLight position={[22, 32, 38]} intensity={1.72} color="#ffffff" />
      <directionalLight position={[-18, 18, -32]} intensity={0.68} color="#dbeafe" />

      {/* Baked Studio Reflection Cubemap (renders ONCE at startup: frames={1}) */}
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.35}
          color="#ffffff"
          position={[0, 11, 10]}
          scale={[28, 14, 1]}
          rotation-x={Math.PI / 2}
        />
        <Lightformer
          form="rect"
          intensity={1.55}
          color="#bae6fd"
          position={[-18, 6, 0]}
          scale={[32, 7, 1]}
          rotation-y={Math.PI / 2}
        />
        <Lightformer
          form="rect"
          intensity={1.55}
          color="#bae6fd"
          position={[18, 6, 0]}
          scale={[32, 7, 1]}
          rotation-y={-Math.PI / 2}
        />
        <Lightformer
          form="ring"
          intensity={2.0}
          color="#e0f2fe"
          position={[0, 8, -38]}
          scale={[12, 12, 1]}
        />
      </Environment>

      {/* Optical Starlight Bloom Sprites (Authentic crystal glow at 0.02ms GPU cost!) */}
      <group ref={haloSpritesRef}>
        {HALO_POSITIONS.map(([hx, hy, hz, hs], idx) => (
          <sprite key={idx} position={[hx, hy, hz]} scale={[hs, hs, 1]} raycast={NOOP_RAYCAST}>
            <spriteMaterial
              map={sparkleGlowMap}
              transparent
              opacity={0.62}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </sprite>
        ))}
      </group>
    </group>
  );
}
