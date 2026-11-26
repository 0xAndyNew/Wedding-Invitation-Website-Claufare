"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { ContactShadowsRig } from "@/world/ContactShadowsRig";
import { getWeddingHDRITexture } from "@/world/materials/pbrMaterialHelpers";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { SUN_WORLD_DIRECTION, SkyAndCloudsRig } from "@/world/SkyAndCloudsRig";

// Soft Shimmering Starlight Halos on all 10 Ballroom Chandeliers + 4 Stage Chandeliers + Crown
const HALO_POSITIONS: [number, number, number, number, string][] = [
  [0, 9.7, 25.5, 2.3, "#fff6db"],
  [-13.6, 9.5, 16.5, 2.0, "#e0f2fe"],
  [13.6, 9.5, 16.5, 2.0, "#e0f2fe"],
  [0, 9.7, 7.0, 2.3, "#fff6db"],
  [-13.6, 9.5, -2.5, 2.0, "#e0f2fe"],
  [13.6, 9.5, -2.5, 2.0, "#e0f2fe"],
  [0, 9.7, -13.5, 2.3, "#fff6db"],
  [-13.6, 9.5, -21.5, 2.0, "#e0f2fe"],
  [13.6, 9.5, -21.5, 2.0, "#e0f2fe"],
  [0, 9.7, -26.5, 2.3, "#fff6db"],
  [-15.0, 9.4, -41.1, 2.4, "#fff6db"],
  [-6.8, 9.4, -41.1, 2.4, "#e0f2fe"],
  [6.8, 9.4, -41.1, 2.4, "#e0f2fe"],
  [15.0, 9.4, -41.1, 2.4, "#fff6db"],
  [0, 10.6, -42.9, 2.5, "#e0f2fe"],
];

// Physically-attenuated warm champagne interior lights positioned in clear mid-air volume (y = 6.2m)
// so indoor tables, goblets, silver, florals, and stage match outdoor exposure naturally without flat emissives.
const INTERIOR_CHANDELIER_LIGHTS: { pos: [number, number, number]; intensity: number; distance: number; color: string }[] = [
  { pos: [0, 6.2, 25.0], intensity: 40, distance: 36, color: "#ffffff" },
  { pos: [0, 6.2, 7.5], intensity: 40, distance: 36, color: "#ffffff" },
  { pos: [0, 6.2, -10.5], intensity: 40, distance: 36, color: "#ffffff" },
  { pos: [0, 6.2, -26.5], intensity: 38, distance: 34, color: "#f5faff" },
  { pos: [0, 6.8, -37.2], intensity: 52, distance: 36, color: "#ffffff" },
  { pos: [-14.5, 6.5, -38.5], intensity: 28, distance: 26, color: "#eef7ff" },
  { pos: [14.5, 6.5, -38.5], intensity: 28, distance: 26, color: "#eef7ff" },
];

const NOOP_RAYCAST = () => null;

export function LightingAndPost() {
  const scene = useThree((s) => s.scene);

  const halosGroupRef = useRef<THREE.Group>(null);
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const sunTargetObj = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0, 1.2, 28);
    return obj;
  }, []);
  const shadowBakedFramesRef = useRef(0);

  const hasEntered = useWeddingStore((s) => s.hasEntered);
  const wireframeMode = useWeddingStore((s) => s.wireframeMode);

  const shadowRes = useMemo(
    () => (typeof window !== "undefined" && window.innerWidth < 768 ? 2048 : 4096),
    [],
  );

  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);
  const hdriEnvTexture = useMemo(() => getWeddingHDRITexture(SUN_WORLD_DIRECTION), []);

  // Bind custom 16-bit HalfFloat HDRI Environment for photorealistic PBR IBL & Fresnel reflections
  useEffect(() => {
    const prevEnv = scene.environment;
    const prevIntensity = scene.environmentIntensity;
    scene.environment = hdriEnvTexture;
    scene.environmentIntensity = 0.58;

    return () => {
      scene.environment = prevEnv;
      scene.environmentIntensity = prevIntensity;
    };
  }, [scene, hdriEnvTexture]);

  // Configure & bake crisp 4K architectural + garden tree/floral PCF shadow map
  useEffect(() => {
    shadowBakedFramesRef.current = 0;
    const sun = sunLightRef.current;
    if (!sun) return;
    const cam = sun.shadow.camera;
    cam.left = -52;
    cam.right = 52;
    cam.top = 64;
    cam.bottom = -58;
    cam.near = 5;
    cam.far = 205;
    cam.updateProjectionMatrix();
    sun.shadow.autoUpdate = true;
    sun.shadow.needsUpdate = true;

    // Secondary delayed refresh ensures async GLB botanical meshes are baked into static shadows
    const timer1 = window.setTimeout(() => {
      if (sunLightRef.current) {
        shadowBakedFramesRef.current = 0;
        sunLightRef.current.shadow.autoUpdate = true;
        sunLightRef.current.shadow.needsUpdate = true;
      }
    }, 900);
    const timer2 = window.setTimeout(() => {
      if (sunLightRef.current) {
        shadowBakedFramesRef.current = 0;
        sunLightRef.current.shadow.autoUpdate = true;
        sunLightRef.current.shadow.needsUpdate = true;
      }
    }, 2200);

    return () => {
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
    };
  }, [wireframeMode, hasEntered]);

  useFrame((state) => {
    // Freeze static architectural shadow map after initial settle -> 0ms per-frame shadow GPU cost
    if (sunLightRef.current && shadowBakedFramesRef.current < 24) {
      shadowBakedFramesRef.current += 1;
      if (shadowBakedFramesRef.current === 24) {
        sunLightRef.current.shadow.autoUpdate = false;
      }
    }

    const grp = halosGroupRef.current;
    if (!grp) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < grp.children.length; i++) {
      const baseScale = HALO_POSITIONS[i][3];
      const pulse = baseScale * (0.93 + Math.sin(t * 2.2 + i * 1.3) * 0.08);
      grp.children[i].scale.set(pulse, pulse, 1);
    }
  });

  return (
    <group>
      {/* Realistic Cerulean Sky, Fluffy 3D Cumulus Clouds, Blazing Sun & Golden Sunbeams */}
      <SkyAndCloudsRig />

      {/* Grounded Contact Shadows & Architectural Crevice AO across all 135m */}
      <ContactShadowsRig wireframe={wireframeMode} />

      {/* Low flat ambient + natural sky-to-limestone hemisphere bounce for deep architectural contrast */}
      <ambientLight intensity={0.11} color="#eef5fc" />
      <hemisphereLight args={["#85c2fa", "#dbd0bf", 0.34]} />

      {/* Raking Golden Morning Sunlight casting crisp 4K shadows across Garden Trees, Flowers & Palace */}
      <primitive object={sunTargetObj} />
      <directionalLight
        ref={sunLightRef}
        target={sunTargetObj}
        position={[52, 62, 68]}
        intensity={2.38}
        color="#fff2d9"
        castShadow
        shadow-mapSize={[shadowRes, shadowRes]}
        shadow-radius={1.4}
        shadow-normalBias={0.02}
        shadow-bias={-0.00012}
        shadow-intensity={0.82}
      />

      {/* Cool Azure Sky Counter-Fill into Sun Shadows */}
      <directionalLight position={[-34, 28, 48]} intensity={0.26} color="#cae4ff" />

      {/* Physically-Attenuated Warm Champagne Interior Ballroom & Stage Illumination */}
      {INTERIOR_CHANDELIER_LIGHTS.map((light, idx) => (
        <pointLight
          key={idx}
          position={light.pos}
          intensity={light.intensity}
          distance={light.distance}
          decay={2}
          color={light.color}
        />
      ))}

      {/* Gently Twinkling Indoor Chandelier Starlight Halos */}
      <group ref={halosGroupRef}>
        {HALO_POSITIONS.map(([hx, hy, hz, hs, col], idx) => (
          <sprite key={idx} position={[hx, hy, hz]} scale={[hs, hs, 1]} raycast={NOOP_RAYCAST}>
            <spriteMaterial
              map={sparkleGlowMap}
              color={col}
              transparent
              opacity={0.44}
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
