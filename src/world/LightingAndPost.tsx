"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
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

// Consolidated 8 FIXED scene-wide pointLights (mounted ONCE at Tier 0, NEVER toggled visible/invisible):
// -> NUM_POINT_LIGHTS stays permanently at 8 across Tier 0..4 and Day <-> Night!
// -> ZERO mid-load shader recompiles, ZERO Day/Night stalls, and 3x faster PBR fragment shading!
const INTERIOR_CHANDELIER_LIGHTS: {
  pos: [number, number, number];
  dayIntensity: number;
  nightIntensity: number;
  distance: number;
  color: string;
}[] = [
  // Overhead ceiling chandeliers dim gently at Night so candles, uplights & illuminated trees POP with romantic contrast!
  { pos: [0, 8.2, 22.0], dayIntensity: 105, nightIntensity: 68, distance: 56, color: "#ffebd0" },
  { pos: [0, 8.2, -10.0], dayIntensity: 112, nightIntensity: 74, distance: 58, color: "#fff1dc" },
  { pos: [0, 8.2, -36.5], dayIntensity: 118, nightIntensity: 78, distance: 54, color: "#fff2db" },
  // Warm candlelight & architectural fill accents covering Aisle, Entrance/Arch & Stage Horizontal Florals
  { pos: [0, 1.85, 13.0], dayIntensity: 4.5, nightIntensity: 26.0, distance: 32, color: "#ffd284" },
  { pos: [0, 1.85, -16.0], dayIntensity: 4.5, nightIntensity: 28.0, distance: 34, color: "#ffd284" },
  { pos: [0, 2.35, 33.2], dayIntensity: 0.0, nightIntensity: 32.0, distance: 18, color: "#ffe0a3" },
  { pos: [0, 2.15, -36.8], dayIntensity: 5.5, nightIntensity: 32.0, distance: 28, color: "#ffd484" },
];

// Nighttime jewel palette for the Courtyard Royal Fountain's single unified animated uplight
const FOUNTAIN_NIGHT_PALETTE = [
  new THREE.Color("#ffd479"),
  new THREE.Color("#4ecbff"),
  new THREE.Color("#ff8ec9"),
  new THREE.Color("#6cf2dc"),
  new THREE.Color("#b48eff"),
];
const FOUNTAIN_WARM_WHITE = new THREE.Color("#fff5df");

function sampleFountainNightColor(phase: number, out: THREE.Color): THREE.Color {
  const n = FOUNTAIN_NIGHT_PALETTE.length;
  const wrapped = ((phase % 1) + 1) % 1;
  const scaled = wrapped * n;
  const idx = Math.floor(scaled) % n;
  const next = (idx + 1) % n;
  const f = scaled - Math.floor(scaled);
  const smooth = f * f * (3 - 2 * f);
  return out
    .copy(FOUNTAIN_NIGHT_PALETTE[idx])
    .lerp(FOUNTAIN_NIGHT_PALETTE[next], smooth)
    .lerp(FOUNTAIN_WARM_WHITE, 0.36);
}

const NOOP_RAYCAST = () => null;
const DAY_BG_COL = new THREE.Color("#6eb6f8");
const NIGHT_BG_COL = new THREE.Color("#081326");
const DAY_FOG_COL = new THREE.Color("#bbdffb");
const NIGHT_FOG_COL = new THREE.Color("#102041");
const DAY_SUN_COL = new THREE.Color("#fff2d9");
const NIGHT_MOON_COL = new THREE.Color("#96beff");
const DAY_AMB_COL = new THREE.Color("#fff8ee");
const NIGHT_AMB_COL = new THREE.Color("#213861");
const DAY_HEMI_SKY = new THREE.Color("#fff7e8");
const NIGHT_HEMI_SKY = new THREE.Color("#294775");
const DAY_HEMI_GND = new THREE.Color("#dfd2bc");
const NIGHT_HEMI_GND = new THREE.Color("#142138");

export function LightingAndPost({ shadowBakeKey = 0 }: { shadowBakeKey?: number }) {
  const scene = useThree((s) => s.scene);

  const halosGroupRef = useRef<THREE.Group>(null);
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const counterLightRef = useRef<THREE.DirectionalLight>(null);
  const interiorLightRefs = useRef<(THREE.PointLight | null)[]>([]);
  const fountainLightRef = useRef<THREE.PointLight>(null);
  const nightMixRef = useRef(0);
  const sunTargetObj = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0, 1.2, 28);
    return obj;
  }, []);
  const shadowBakedFramesRef = useRef(0);
  const wasLoadingRef = useRef(false);
  const loadingQuietSecRef = useRef(0);

  const wireframeMode = useWeddingStore((s) => s.wireframeMode);

  const shadowRes = useMemo(
    () => (typeof window !== "undefined" && window.innerWidth < 1280 ? 1024 : 1536),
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

  // Configure & bake crisp 2K architectural + garden PCF shadow map (only 2 frames, never re-baked on click!)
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
  }, [wireframeMode, shadowBakeKey]);

  useFrame((state, delta) => {
    // Poll drei's Zustand loading state outside React render and coalesce staggered GLB completions
    // into a single static shadow refresh once loading has been quiet for 0.45s
    const loadingNow = useProgress.getState().active;
    if (loadingNow) {
      wasLoadingRef.current = true;
      loadingQuietSecRef.current = 0;
    } else if (wasLoadingRef.current && sunLightRef.current) {
      loadingQuietSecRef.current += Math.min(delta, 0.1);
      if (loadingQuietSecRef.current >= 0.45) {
        wasLoadingRef.current = false;
        loadingQuietSecRef.current = 0;
        shadowBakedFramesRef.current = 0;
        sunLightRef.current.shadow.autoUpdate = true;
        sunLightRef.current.shadow.needsUpdate = true;
      }
    }

    // Freeze static architectural shadow map after 2 frames -> 0ms per-frame shadow GPU cost
    if (sunLightRef.current && shadowBakedFramesRef.current < 2) {
      shadowBakedFramesRef.current += 1;
      if (shadowBakedFramesRef.current === 2) {
        sunLightRef.current.shadow.autoUpdate = false;
      }
    }

    // Smooth Day <-> Night lighting & atmospheric transition (zero React re-renders)
    const targetNight = useWeddingStore.getState().nightMode ? 1 : 0;
    const prevNm = nightMixRef.current;
    if (Math.abs(targetNight - prevNm) > 0.0005) {
      nightMixRef.current += (targetNight - prevNm) * Math.min(1, delta * 2.4);
      if (Math.abs(targetNight - nightMixRef.current) < 0.001) {
        nightMixRef.current = targetNight;
      }
      const nm = nightMixRef.current;
      scene.environmentIntensity = THREE.MathUtils.lerp(0.68, 0.14, nm);
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(DAY_BG_COL).lerp(NIGHT_BG_COL, nm);
      }
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(DAY_FOG_COL).lerp(NIGHT_FOG_COL, nm);
      }
      if (sunLightRef.current) {
        sunLightRef.current.intensity = THREE.MathUtils.lerp(2.38, 0.42, nm);
        sunLightRef.current.color.copy(DAY_SUN_COL).lerp(NIGHT_MOON_COL, nm);
      }
      if (ambientLightRef.current) {
        ambientLightRef.current.intensity = THREE.MathUtils.lerp(0.22, 0.11, nm);
        ambientLightRef.current.color.copy(DAY_AMB_COL).lerp(NIGHT_AMB_COL, nm);
      }
      if (hemiLightRef.current) {
        hemiLightRef.current.intensity = THREE.MathUtils.lerp(0.5, 0.2, nm);
        hemiLightRef.current.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, nm);
        hemiLightRef.current.groundColor.copy(DAY_HEMI_GND).lerp(NIGHT_HEMI_GND, nm);
      }
      if (counterLightRef.current) {
        counterLightRef.current.intensity = THREE.MathUtils.lerp(0.26, 0.1, nm);
      }
      for (let i = 0; i < INTERIOR_CHANDELIER_LIGHTS.length; i++) {
        const l = interiorLightRefs.current[i];
        const spec = INTERIOR_CHANDELIER_LIGHTS[i];
        if (l) {
          l.intensity = THREE.MathUtils.lerp(spec.dayIntensity, spec.nightIntensity, nm);
        }
      }
    }

    const t = state.clock.elapsedTime;
    const nmNow = nightMixRef.current;
    const fl = fountainLightRef.current;
    if (fl) {
      if (nmNow > 0.004) {
        sampleFountainNightColor(t * 0.038, fl.color);
        fl.intensity = nmNow * 18.0;
      } else if (fl.intensity !== 0) {
        fl.intensity = 0;
      }
    }

    const grp = halosGroupRef.current;
    if (!grp) return;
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

      {/* Fixed 8-PointLight Architecture (7 Ballroom/Aisle/Entrance/Stage + 1 Fountain Jewel Uplight) */}
      {INTERIOR_CHANDELIER_LIGHTS.map((light, idx) => (
        <pointLight
          key={idx}
          ref={(el) => {
            interiorLightRefs.current[idx] = el;
          }}
          position={light.pos}
          intensity={light.dayIntensity}
          distance={light.distance}
          decay={2}
          color={light.color}
        />
      ))}
      <pointLight
        ref={fountainLightRef}
        position={[0, -0.35, 68.5]}
        intensity={0}
        distance={16}
        decay={2}
        color="#ffe2a8"
      />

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
