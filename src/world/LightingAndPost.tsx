"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { ContactShadowsRig } from "@/world/ContactShadowsRig";
import { getWeddingHDRITexture } from "@/world/materials/pbrMaterialHelpers";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { SUN_WORLD_DIRECTION, SkyAndCloudsRig } from "@/world/SkyAndCloudsRig";

// Soft Shimmering Warm Champagne Halos on all 14 Ballroom Chandeliers + 4 Stage Chandeliers + Crown
const HALO_POSITIONS: [number, number, number, number, string][] = [
  [0, 10.6, 28.6, 2.5, "#ffe8ad"],
  [-17.8, 10.5, 28.6, 2.2, "#ffefc4"],
  [17.8, 10.5, 28.6, 2.2, "#ffefc4"],
  [0, 10.6, 15.0, 2.5, "#ffe8ad"],
  [-17.8, 10.5, 15.0, 2.2, "#ffefc4"],
  [17.8, 10.5, 15.0, 2.2, "#ffefc4"],
  [-17.8, 10.5, 1.4, 2.2, "#ffefc4"],
  [17.8, 10.5, 1.4, 2.2, "#ffefc4"],
  [0, 10.6, -12.2, 2.5, "#ffe8ad"],
  [-17.8, 10.5, -12.2, 2.2, "#ffefc4"],
  [17.8, 10.5, -12.2, 2.2, "#ffefc4"],
  [0, 10.6, -25.8, 2.5, "#ffe8ad"],
  [-17.8, 10.5, -25.8, 2.2, "#ffefc4"],
  [17.8, 10.5, -25.8, 2.2, "#ffefc4"],
  [-15.0, 10.1, -41.1, 2.5, "#ffe8ad"],
  [-6.8, 10.1, -41.1, 2.5, "#ffefc4"],
  [6.8, 10.1, -41.1, 2.5, "#ffefc4"],
  [15.0, 10.1, -41.1, 2.5, "#ffe8ad"],
  [0, 10.6, -42.9, 2.5, "#ffe8ad"],
];

// Physically-attenuated warm champagne interior lights balanced with bright natural arched-window daylight
const INTERIOR_CHANDELIER_LIGHTS: { pos: [number, number, number]; intensity: number; distance: number; color: string }[] = [
  { pos: [0, 7.2, 27.0], intensity: 56, distance: 40, color: "#ffebd0" },
  { pos: [0, 7.2, 11.0], intensity: 56, distance: 40, color: "#ffebd0" },
  { pos: [0, 7.2, -9.5], intensity: 56, distance: 40, color: "#ffebd0" },
  { pos: [0, 7.2, -26.0], intensity: 52, distance: 38, color: "#fff0d6" },
  { pos: [0, 7.5, -37.2], intensity: 64, distance: 38, color: "#fff2db" },
  { pos: [-16.5, 6.8, 8.0], intensity: 36, distance: 32, color: "#fff6e5" },
  { pos: [16.5, 6.8, 8.0], intensity: 36, distance: 32, color: "#fff6e5" },
  { pos: [-15.5, 6.8, -36.5], intensity: 34, distance: 30, color: "#fff0d6" },
  { pos: [15.5, 6.8, -36.5], intensity: 34, distance: 30, color: "#fff0d6" },
];

const NOOP_RAYCAST = () => null;
const DAY_BG_COL = new THREE.Color("#6eb6f8");
const NIGHT_BG_COL = new THREE.Color("#081326");
const DAY_FOG_COL = new THREE.Color("#c7e5ff");
const NIGHT_FOG_COL = new THREE.Color("#0d1c38");
const DAY_SUN_COL = new THREE.Color("#fff2d9");
const NIGHT_MOON_COL = new THREE.Color("#96beff");
const DAY_AMB_COL = new THREE.Color("#fff8ee");
const NIGHT_AMB_COL = new THREE.Color("#213861");
const DAY_HEMI_SKY = new THREE.Color("#fff7e8");
const NIGHT_HEMI_SKY = new THREE.Color("#294775");
const DAY_HEMI_GND = new THREE.Color("#dfd2bc");
const NIGHT_HEMI_GND = new THREE.Color("#142138");

export function LightingAndPost() {
  const scene = useThree((s) => s.scene);

  const halosGroupRef = useRef<THREE.Group>(null);
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const counterLightRef = useRef<THREE.DirectionalLight>(null);
  const nightMixRef = useRef(0);
  const sunTargetObj = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0, 1.2, 28);
    return obj;
  }, []);
  const shadowBakedFramesRef = useRef(0);

  const hasEntered = useWeddingStore((s) => s.hasEntered);
  const wireframeMode = useWeddingStore((s) => s.wireframeMode);
  const nightMode = useWeddingStore((s) => s.nightMode);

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
    scene.environmentIntensity = 0.68;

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

  useFrame((state, delta) => {
    // Freeze static architectural shadow map after initial settle -> 0ms per-frame shadow GPU cost
    if (sunLightRef.current && shadowBakedFramesRef.current < 24) {
      shadowBakedFramesRef.current += 1;
      if (shadowBakedFramesRef.current === 24) {
        sunLightRef.current.shadow.autoUpdate = false;
      }
    }

    // Smooth Day <-> Night lighting & atmospheric transition
    const targetNight = nightMode ? 1 : 0;
    const prevNm = nightMixRef.current;
    if (Math.abs(targetNight - prevNm) > 0.0005) {
      nightMixRef.current += (targetNight - prevNm) * Math.min(1, delta * 2.4);
      if (Math.abs(targetNight - nightMixRef.current) < 0.001) {
        nightMixRef.current = targetNight;
      }
      const nm = nightMixRef.current;
      scene.environmentIntensity = THREE.MathUtils.lerp(0.68, 0.22, nm);
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(DAY_BG_COL).lerp(NIGHT_BG_COL, nm);
      }
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(DAY_FOG_COL).lerp(NIGHT_FOG_COL, nm);
      }
      if (sunLightRef.current) {
        sunLightRef.current.intensity = THREE.MathUtils.lerp(2.38, 0.58, nm);
        sunLightRef.current.color.copy(DAY_SUN_COL).lerp(NIGHT_MOON_COL, nm);
      }
      if (ambientLightRef.current) {
        ambientLightRef.current.intensity = THREE.MathUtils.lerp(0.22, 0.16, nm);
        ambientLightRef.current.color.copy(DAY_AMB_COL).lerp(NIGHT_AMB_COL, nm);
      }
      if (hemiLightRef.current) {
        hemiLightRef.current.intensity = THREE.MathUtils.lerp(0.5, 0.3, nm);
        hemiLightRef.current.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, nm);
        hemiLightRef.current.groundColor.copy(DAY_HEMI_GND).lerp(NIGHT_HEMI_GND, nm);
      }
      if (counterLightRef.current) {
        counterLightRef.current.intensity = THREE.MathUtils.lerp(0.26, 0.14, nm);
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

      {/* Warm sunlit ivory ambient + cream marble hemisphere bounce */}
      <ambientLight ref={ambientLightRef} intensity={0.22} color="#fff8ee" />
      <hemisphereLight ref={hemiLightRef} args={["#fff7e8", "#dfd2bc", 0.5]} />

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
      <directionalLight ref={counterLightRef} position={[-34, 28, 48]} intensity={0.26} color="#cae4ff" />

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
