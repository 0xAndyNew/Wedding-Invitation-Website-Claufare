"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import {
  type FishSpeciesId,
  createFantailGoldfishGeometry,
  createKoiFishGeometry,
  getFountainFishTextures,
} from "@/world/fountain/fountainFishAssets";

interface FountainFishSchoolProps {
  qualityTier: "high" | "balanced";
  wireframe: boolean;
}

interface FishAgentSpec {
  species: FishSpeciesId;
  bodyType: "koi" | "goldfish";
  baseRadius: number;
  radialAmp: number;
  radialFreq: number;
  angularSpeed: number; // rad/s (signed: CW or CCW)
  startAngle: number;
  baseDepthY: number;
  depthAmp: number;
  depthFreq: number;
  scale: number;
  swimPhase: number;
  swimFreq: number;
  swimAmp: number;
}

const NOOP_RAYCAST = () => null;
const ALL_SPECIES: FishSpeciesId[] = ["kohaku", "sanke", "ogon", "asagi", "oranda", "calico"];

const dummyObj = new THREE.Object3D();
const tmpPos = new THREE.Vector3();
const tmpNext = new THREE.Vector3();
const tmpVel = new THREE.Vector3();

/**
 * Evaluates a fish's smooth organic swimming position inside the clear basin donut
 * (safely between central plinth r=2.14m and outer scallop nozzles r=5.18m, depth y=0.26..0.54m).
 */
function sampleFishPosition(f: FishAgentSpec, t: number, out: THREE.Vector3): THREE.Vector3 {
  const ang = f.startAngle + f.angularSpeed * t + Math.sin(t * 0.42 + f.swimPhase) * 0.14;
  const r = f.baseRadius + Math.sin(t * f.radialFreq + f.swimPhase * 1.7) * f.radialAmp;
  const y = f.baseDepthY + Math.sin(t * f.depthFreq + f.swimPhase * 2.3) * f.depthAmp;
  return out.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
}

/**
 * Injects GPU S-curve swimming body & tail undulation into a standard PBR fish material.
 * Head (local z > 0.22) stays stable while mid-body & tail (local z < 0.22) wave smoothly!
 */
function createSwimmingFishMaterial(
  map: THREE.CanvasTexture,
  timeUniform: { value: number },
  nightMixUniform: { value: number },
  speciesKey: string,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map,
    color: "#ffffff",
    roughness: 0.26,
    metalness: 0.14,
    envMapIntensity: 1.05,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFishTime = timeUniform;
    shader.uniforms.uNightMix = nightMixUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        attribute vec3 aSwimParam; // x: phase, y: freq, z: amp
        uniform float uFishTime;
        `,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        #include <begin_vertex>
        // Smooth S-curve undulation: nose (+Z) steady, rear torso & tail (-Z) sweep organically
        float tailWeight = smoothstep(0.32, -0.48, transformed.z);
        float sway = sin(uFishTime * aSwimParam.y + aSwimParam.x - transformed.z * 7.6) * aSwimParam.z * tailWeight;
        transformed.x += sway;
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform float uNightMix;
        `,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `
        #include <emissivemap_fragment>
        // Gentle bioluminescent-like reflection of underwater fountain lights on fish scales at night
        totalEmissiveRadiance += diffuseColor.rgb * (0.08 + uNightMix * 0.42);
        `,
      );
  };

  mat.customProgramCacheKey = () => `royal-fountain-fish-v1-${speciesKey}`;
  return mat;
}

export function FountainFishSchool({ qualityTier, wireframe }: FountainFishSchoolProps) {
  const highQuality = qualityTier === "high";
  const nightMode = useWeddingStore((s) => s.nightMode);

  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const nightMixUniform = useMemo(() => ({ value: 0 }), []);
  const nightMixRef = useRef(0);

  const instRefs = useRef<Record<FishSpeciesId, THREE.InstancedMesh | null>>({
    kohaku: null,
    sanke: null,
    ogon: null,
    asagi: null,
    oranda: null,
    calico: null,
  });

  // Deterministic, well-balanced school of 28 diverse ornamental fish (16 on balanced)
  const speciesGroups = useMemo(() => {
    const groups: Record<FishSpeciesId, FishAgentSpec[]> = {
      kohaku: [],
      sanke: [],
      ogon: [],
      asagi: [],
      oranda: [],
      calico: [],
    };

    const counts: Record<FishSpeciesId, number> = highQuality
      ? { kohaku: 5, sanke: 5, ogon: 5, asagi: 4, oranda: 5, calico: 4 }
      : { kohaku: 3, sanke: 3, ogon: 3, asagi: 2, oranda: 3, calico: 2 };

    let seed = 44219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    let globalIdx = 0;
    for (const sp of ALL_SPECIES) {
      const isGoldfish = sp === "oranda" || sp === "calico";
      const count = counts[sp];
      for (let i = 0; i < count; i++) {
        // Alternate swimming lanes inside the open basin (r in [2.52m .. 4.62m]) so fish never clip plinth/nozzles
        const laneFrac = (i + rand() * 0.65) / count;
        const baseRadius = isGoldfish
          ? 3.75 + laneFrac * 0.85 // Goldfish & calico favor clearer outer viewing ring!
          : 2.65 + laneFrac * 1.85; // Majestic Koi cruise across the entire mid-to-outer basin
        const dir = (globalIdx % 3 === 0 ? -1 : 1);
        const speedMag = isGoldfish ? 0.14 + rand() * 0.08 : 0.16 + rand() * 0.11;

        groups[sp].push({
          species: sp,
          bodyType: isGoldfish ? "goldfish" : "koi",
          baseRadius,
          radialAmp: 0.16 + rand() * 0.24,
          radialFreq: 0.35 + rand() * 0.32,
          angularSpeed: dir * speedMag,
          startAngle: (globalIdx * 2.39996) % (Math.PI * 2),
          baseDepthY: 0.34 + rand() * 0.16, // Swimming clearly at y = 0.34..0.50m (below water 0.67m, above floor 0.17m)
          depthAmp: 0.045 + rand() * 0.035,
          depthFreq: 0.55 + rand() * 0.45,
          scale: isGoldfish ? 0.25 + rand() * 0.09 : 0.33 + rand() * 0.15,
          swimPhase: rand() * Math.PI * 2,
          swimFreq: isGoldfish ? 7.2 + rand() * 2.4 : 5.8 + rand() * 2.2,
          swimAmp: isGoldfish ? 0.13 : 0.11,
        });
        globalIdx++;
      }
    }
    return groups;
  }, [highQuality]);

  // Build per-species cloned geometries carrying their own `aSwimParam` InstancedBufferAttribute
  const { geometries, materials } = useMemo(() => {
    const baseKoi = createKoiFishGeometry();
    const baseGoldfish = createFantailGoldfishGeometry();
    const textures = getFountainFishTextures();

    const geoMap = {} as Record<FishSpeciesId, THREE.BufferGeometry>;
    const matMap = {} as Record<FishSpeciesId, THREE.MeshStandardMaterial>;

    for (const sp of ALL_SPECIES) {
      const list = speciesGroups[sp];
      const isGoldfish = sp === "oranda" || sp === "calico";
      const g = (isGoldfish ? baseGoldfish : baseKoi).clone();
      const swimArr = new Float32Array(list.length * 3);
      for (let i = 0; i < list.length; i++) {
        swimArr[i * 3] = list[i].swimPhase;
        swimArr[i * 3 + 1] = list[i].swimFreq;
        swimArr[i * 3 + 2] = list[i].swimAmp;
      }
      g.setAttribute("aSwimParam", new THREE.InstancedBufferAttribute(swimArr, 3));
      geoMap[sp] = g;
      matMap[sp] = createSwimmingFishMaterial(textures[sp], timeUniform, nightMixUniform, sp);
    }

    baseKoi.dispose();
    baseGoldfish.dispose();
    return { geometries: geoMap, materials: matMap };
  }, [speciesGroups, timeUniform, nightMixUniform]);

  useEffect(() => {
    for (const sp of ALL_SPECIES) {
      materials[sp].wireframe = wireframe;
    }
  }, [materials, wireframe]);

  useEffect(() => {
    return () => {
      for (const sp of ALL_SPECIES) {
        geometries[sp].dispose();
        materials[sp].dispose();
      }
    };
  }, [geometries, materials]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    timeUniform.value = t;

    const targetNight = nightMode ? 1 : 0;
    nightMixRef.current += (targetNight - nightMixRef.current) * Math.min(1, delta * 2.4);
    if (Math.abs(targetNight - nightMixRef.current) < 0.001) nightMixRef.current = targetNight;
    nightMixUniform.value = nightMixRef.current;

    const dtLook = 0.05;
    for (const sp of ALL_SPECIES) {
      const inst = instRefs.current[sp];
      const list = speciesGroups[sp];
      if (!inst || list.length === 0) continue;

      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        sampleFishPosition(f, t, tmpPos);
        sampleFishPosition(f, t + dtLook, tmpNext);
        tmpVel.subVectors(tmpNext, tmpPos);

        const yaw = Math.atan2(tmpVel.x, tmpVel.z);
        const horizSpeed = Math.hypot(tmpVel.x, tmpVel.z) || 0.001;
        const pitch = -Math.atan2(tmpVel.y, horizSpeed) * 0.65;
        // Subtle natural banking lean toward the curve center
        const bank = (f.angularSpeed > 0 ? -1 : 1) * 0.08;

        dummyObj.position.copy(tmpPos);
        dummyObj.rotation.set(pitch, yaw, bank, "YXZ");
        dummyObj.scale.setScalar(f.scale);
        dummyObj.updateMatrix();
        inst.setMatrixAt(i, dummyObj.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {ALL_SPECIES.map((sp) => {
        const list = speciesGroups[sp];
        if (list.length === 0) return null;
        return (
          <instancedMesh
            key={sp}
            ref={(el) => {
              instRefs.current[sp] = el;
            }}
            args={[geometries[sp], materials[sp], list.length]}
            castShadow
            receiveShadow
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          />
        );
      })}
    </group>
  );
}
