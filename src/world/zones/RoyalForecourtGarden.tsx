"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  createFountainBasinWaterMaterial,
  createFountainCascadeMaterial,
} from "@/world/materials/fountainWaterShaders";
import { type FloralPlacement, LushFloralBatch } from "@/world/materials/LushFloralBatch";
import { applyOrganicTranslucency } from "@/world/materials/pbrMaterialHelpers";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { useBotanicalTreeGLBs } from "@/world/materials/useBotanicalGLB";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";

interface GardenProps {
  wireframe: boolean;
}

const STAIR_COUNT = 8;
const STAIR_START_Z = 44.5;
const STAIR_END_Z = 53.5;
const LOWER_PLAZA_Y = -1.76;

const PARTERRE_BEDS: [number, number][] = [
  [-15.5, 57.5],
  [15.5, 57.5],
  [-15.5, 69.5],
  [15.5, 69.5],
  [-15.5, 81.5],
  [15.5, 81.5],
];

const BLOSSOM_TREES: [number, number][] = [
  [-12.5, 55.5], [12.5, 55.5],
  [-23.0, 54.0], [23.0, 54.0],
  [-11.8, 66.0], [11.8, 66.0],
  [-23.0, 68.0], [23.0, 68.0],
  [-11.8, 77.0], [11.8, 77.0],
  [-23.0, 82.0], [23.0, 82.0],
  [-7.0, 85.0],  [7.0, 85.0],
];

const dummyJet = new THREE.Object3D();
const NOOP_RAYCAST = () => null;

// Subtle organic blossom tint variation across 3D GLB tree crowns so neighbors never look cloned
const CANOPY_ORGANIC_TINTS = ["#ffffff", "#fdfbf7", "#f6faff", "#fcfaf5"];

export function RoyalForecourtGarden({ wireframe }: GardenProps) {
  const waterJetInstRef = useRef<THREE.InstancedMesh>(null);
  const centralPlumeRef = useRef<THREE.Mesh>(null);

  const { basinWaterMat, cascadeWaterMat, plumeWaterMat } = useMemo(
    () => ({
      basinWaterMat: createFountainBasinWaterMaterial(SUN_WORLD_DIRECTION),
      cascadeWaterMat: createFountainCascadeMaterial(1, 0.52),
      plumeWaterMat: createFountainCascadeMaterial(-1, 0.72),
    }),
    [],
  );

  const balusterInstRef = useRef<THREE.InstancedMesh>(null);
  const treeWoodAInstRef = useRef<THREE.InstancedMesh>(null);
  const treeCanopyAInstRef = useRef<THREE.InstancedMesh>(null);
  const treeWoodBInstRef = useRef<THREE.InstancedMesh>(null);
  const treeCanopyBInstRef = useRef<THREE.InstancedMesh>(null);

  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    carraraAoMap,
    carraraTileRunnerMap,
    carraraRunnerNormalMap,
    carraraRunnerRoughnessMap,
    pleatedSilkMap,
    pleatedSilkNormalMap,
    floralNormalMap,
    metalRoughnessMap,
    metalNormalMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const { treeA: treeVarA, treeB: treeVarB } = useBotanicalTreeGLBs();

  const { treeListA, treeListB } = useMemo(() => {
    const a: { tx: number; tz: number; origIdx: number }[] = [];
    const b: { tx: number; tz: number; origIdx: number }[] = [];
    BLOSSOM_TREES.forEach(([tx, tz], idx) => {
      if (idx % 2 === 0) a.push({ tx, tz, origIdx: idx });
      else b.push({ tx, tz, origIdx: idx });
    });
    return { treeListA: a, treeListB: b };
  }, []);

  // Embedded-PBR `.glb` Tree Materials (Poly Haven CC0 `sakura_bark` + Macro Cherry Blossom/Leaf Atlas)
  const { barkMat, treeCanopyMat } = useMemo(() => {
    const bMat = treeVarA.wood.material.clone();
    bMat.envMapIntensity = 0.88;

    const cMat = treeVarA.canopy.material.clone();
    cMat.alphaTest = 0.38;
    cMat.side = THREE.DoubleSide;
    cMat.envMapIntensity = 0.74;
    applyOrganicTranslucency(cMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.58,
      translucencyStrength: 0.46,
      tintColor: "#fff8e8",
      innerOcclusionStrength: 0.14,
      cacheKeySuffix: "glb-v3-sakura-canopy-atlas",
    });

    return { barkMat: bMat, treeCanopyMat: cMat };
  }, [treeVarA.wood.material, treeVarA.canopy.material]);

  useEffect(() => {
    barkMat.wireframe = wireframe;
    treeCanopyMat.wireframe = wireframe;
    basinWaterMat.wireframe = wireframe;
    cascadeWaterMat.wireframe = wireframe;
    plumeWaterMat.wireframe = wireframe;
  }, [barkMat, treeCanopyMat, basinWaterMat, cascadeWaterMat, plumeWaterMat, wireframe]);

  useEffect(() => {
    return () => {
      barkMat.dispose();
      treeCanopyMat.dispose();
      basinWaterMat.dispose();
      cascadeWaterMat.dispose();
      plumeWaterMat.dispose();
    };
  }, [barkMat, treeCanopyMat, basinWaterMat, cascadeWaterMat, plumeWaterMat]);

  const jetDroplets = useMemo(() => {
    const items: { angle: number; phase: number }[] = [];
    for (let j = 0; j < 12; j++) {
      const angle = (j * Math.PI * 2) / 12;
      for (let p = 0; p < 4; p++) {
        items.push({ angle, phase: p / 4 });
      }
    }
    return items;
  }, []);

  const stepDepth = (STAIR_END_Z - STAIR_START_Z) / STAIR_COUNT;
  const stepDrop = Math.abs(LOWER_PLAZA_Y) / STAIR_COUNT;

  const { balusters, bouquets, geo } = useMemo(() => {
    const bList: [number, number, number][] = [];
    [-1, 1].forEach((side) => {
      for (let bIdx = 0; bIdx < 18; bIdx++) {
        bList.push([side * (5.5 + bIdx * 1.2), 0.52, STAIR_START_Z]);
      }
    });

    const bqList: FloralPlacement[] = [];

    // 1. 28 Dense Hydrangea, Ivory Rose & Baby's Breath Clusters encircling Fountain Rim
    for (let fIdx = 0; fIdx < 28; fIdx++) {
      const ang = (fIdx * Math.PI * 2) / 28;
      bqList.push({
        x: Math.cos(ang) * 6.52,
        y: LOWER_PLAZA_Y + 0.56,
        z: 68.5 + Math.sin(ang) * 6.52,
        s: 0.62,
        ry: fIdx * 0.9,
      });
    }

    // 2. 6 Natural Multi-Tiered French Parterre Flowerbeds (organic staggered clumps, never rigid spaced balls!)
    const bedOffsets: [number, number, number, number][] = [
      // Lush taller irregular central floral heart
      [-1.15, -0.45, 0.62, 1.05],
      [0.95, 0.35, 0.64, 1.08],
      [-0.1, 0.72, 0.58, 0.96],
      [0.25, -0.95, 0.56, 0.94],
      // Spreading mid-tier garden drifts weaving outward
      [-2.55, -1.25, 0.52, 0.86],
      [-2.85, 0.45, 0.5, 0.84],
      [-1.85, 1.85, 0.48, 0.82],
      [2.45, -1.1, 0.52, 0.88],
      [2.8, 0.65, 0.5, 0.84],
      [1.75, 1.9, 0.48, 0.82],
      // Low ground-hugging corner & edge floral sprigs anchoring the bed borders
      [-3.15, -2.2, 0.44, 0.72],
      [-0.65, -2.35, 0.46, 0.76],
      [1.95, -2.25, 0.44, 0.74],
      [-3.05, 2.15, 0.44, 0.72],
      [0.45, 2.25, 0.46, 0.76],
      [3.15, 2.05, 0.44, 0.72],
    ];
    PARTERRE_BEDS.forEach(([bx, bz], bedIdx) => {
      const flip = bedIdx % 2 === 0 ? 1 : -1;
      bedOffsets.forEach(([ox, oz, yOff, scale], k) => {
        const jx = Math.sin(bedIdx * 7.3 + k * 2.9) * 0.28;
        const jz = Math.cos(bedIdx * 5.1 + k * 3.7) * 0.24;
        bqList.push({
          x: bx + ox * flip + jx,
          y: LOWER_PLAZA_Y + yOff,
          z: bz + oz + jz,
          s: scale,
          ry: bedIdx * 1.9 + k * 1.13,
        });
      });
    });

    // 3. Cascading Floral Garlands down BOTH sides of the Grand 8-Step Marble Staircase & Terrace Balustrade
    [-5.1, 5.1].forEach((sx) => {
      bqList.push({ x: sx, y: 1.5, z: STAIR_START_Z, s: 0.72 });
      bqList.push({ x: sx, y: LOWER_PLAZA_Y + 1.52, z: STAIR_END_Z, s: 0.72 });
      for (let s = 1; s < STAIR_COUNT; s += 2) {
        bqList.push({
          x: sx,
          y: -s * stepDrop + 0.45,
          z: STAIR_START_Z + (s + 0.5) * stepDepth,
          s: 0.54,
          ry: s * 0.8,
        });
      }
    });
    for (let tx = -24; tx <= 24; tx += 4.0) {
      if (Math.abs(tx) < 6.0) continue;
      bqList.push({ x: tx, y: 1.15, z: STAIR_START_Z, s: 0.48, ry: tx });
    }

    return {
      balusters: bList,
      bouquets: bqList,
      geo: {
        baluster: new THREE.CylinderGeometry(0.06, 0.08, 0.68, 8),
        droplet: new THREE.SphereGeometry(0.1, 6, 6),
      },
    };
  }, [stepDepth, stepDrop]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const tintColor = new THREE.Color();

    balusters.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      balusterInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    // Place all 14 Embedded-PBR 3D GLB Sakura/Blossom Trees at EXACT BLOSSOM_TREES positions
    const populateTreeGroup = (
      list: { tx: number; tz: number; origIdx: number }[],
      woodRef: THREE.InstancedMesh | null,
      canopyRef: THREE.InstancedMesh | null,
    ) => {
      list.forEach(({ tx, tz, origIdx }, localIdx) => {
        const rotY = origIdx * 1.72 + (origIdx % 3) * 0.48;
        const leanX = Math.sin(origIdx * 2.3) * 0.04;
        const leanZ = Math.cos(origIdx * 1.9) * 0.04;
        const sHoriz = 0.92 + ((origIdx * 7) % 5) * 0.048;
        const sVert = 0.94 + ((origIdx * 3) % 5) * 0.045;

        dummy.position.set(tx, LOWER_PLAZA_Y, tz);
        dummy.rotation.set(leanX, rotY, leanZ);
        dummy.scale.set(sHoriz, sVert, sHoriz);
        dummy.updateMatrix();

        woodRef?.setMatrixAt(localIdx, dummy.matrix);
        canopyRef?.setMatrixAt(localIdx, dummy.matrix);

        tintColor.set(CANOPY_ORGANIC_TINTS[origIdx % CANOPY_ORGANIC_TINTS.length]);
        canopyRef?.setColorAt(localIdx, tintColor);
      });
    };

    populateTreeGroup(treeListA, treeWoodAInstRef.current, treeCanopyAInstRef.current);
    populateTreeGroup(treeListB, treeWoodBInstRef.current, treeCanopyBInstRef.current);

    [
      balusterInstRef.current,
      treeWoodAInstRef.current,
      treeCanopyAInstRef.current,
      treeWoodBInstRef.current,
      treeCanopyBInstRef.current,
    ].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [balusters, treeListA, treeListB, treeVarA, treeVarB]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    basinWaterMat.uniforms.uTime.value = t;
    cascadeWaterMat.uniforms.uTime.value = t;
    plumeWaterMat.uniforms.uTime.value = t;

    if (waterJetInstRef.current) {
      for (let idx = 0; idx < jetDroplets.length; idx++) {
        const meta = jetDroplets[idx];
        const cycle = (t * 0.65 + meta.phase) % 1;
        const r = THREE.MathUtils.lerp(4.8, 1.35, cycle);
        const y = Math.sin(cycle * Math.PI) * 2.35 + 1.0;
        const arcPeak = Math.sin(cycle * Math.PI);
        const s = 0.62 + arcPeak * 0.42;
        dummyJet.position.set(Math.cos(meta.angle) * r, y, Math.sin(meta.angle) * r);
        dummyJet.rotation.set(0, -meta.angle, Math.cos(cycle * Math.PI) * 0.85);
        dummyJet.scale.set(s * 1.45, s * 0.72, s * 0.72);
        dummyJet.updateMatrix();
        waterJetInstRef.current.setMatrixAt(idx, dummyJet.matrix);
      }
      waterJetInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (centralPlumeRef.current) {
      centralPlumeRef.current.scale.y = 1 + Math.sin(t * 4.2) * 0.08;
    }
  });

  return (
    <group>
      {/* PBR Lit & Shadow-Casting Garden Flower Beds, Fountain Rim & Staircase Cascades */}
      <LushFloralBatch items={bouquets} wireframe={wireframe} withFairyLights castShadows />

      {/* 2 Distinct Embedded-PBR 3D GLB Sakura/Blossom Tree Variants (Dichotomous Y-Forks + Macro Botanical Shells) */}
      <instancedMesh
        ref={treeWoodAInstRef}
        args={[treeVarA.wood.geometry, barkMat, treeListA.length]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={treeCanopyAInstRef}
        args={[treeVarA.canopy.geometry, treeCanopyMat, treeListA.length]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={treeWoodBInstRef}
        args={[treeVarB.wood.geometry, barkMat, treeListB.length]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={treeCanopyBInstRef}
        args={[treeVarB.canopy.geometry, treeCanopyMat, treeListB.length]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      <instancedMesh
        ref={balusterInstRef}
        args={[geo.baluster, undefined, balusters.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          normalScale={[0.25, 0.25]}
          color="#f3eee6"
          roughness={0.34}
          wireframe={wireframe}
        />
      </instancedMesh>

      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 15.9, 0.92, STAIR_START_Z]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[21.8, 0.14, 0.36]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              normalScale={[0.3, 0.3]}
              roughnessMap={carraraRoughnessMap}
              color="#f4efe8"
              roughness={1.0}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[side * 15.9, 0.12, STAIR_START_Z]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[21.8, 0.24, 0.42]} />
            <meshStandardMaterial color="#f1ede6" roughness={0.36} wireframe={wireframe} />
          </mesh>
          <mesh
            position={[side * 15.9, LOWER_PLAZA_Y / 2, STAIR_START_Z + 0.18]}
            castShadow
            receiveShadow
            raycast={NOOP_RAYCAST}
          >
            <boxGeometry args={[21.8, Math.abs(LOWER_PLAZA_Y), 0.36]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              normalScale={[0.32, 0.32]}
              roughnessMap={carraraRoughnessMap}
              color="#ebeef2"
              roughness={1.05}
              wireframe={wireframe}
            />
          </mesh>
        </group>
      ))}

      {/* Grand 8-Step Royal Calacatta Marble Staircase */}
      <group>
        {Array.from({ length: STAIR_COUNT }).map((_, sIdx) => {
          const zCenter = STAIR_START_Z + (sIdx + 0.5) * stepDepth;
          const stepTopY = -(sIdx + 1) * stepDrop;
          const boxH = Math.abs(LOWER_PLAZA_Y) - sIdx * stepDrop;
          return (
            <group key={sIdx}>
              <mesh position={[0, LOWER_PLAZA_Y + boxH / 2, zCenter]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                <boxGeometry args={[9.6, boxH, stepDepth + 0.04]} />
                <meshPhysicalMaterial
                  map={carraraMarbleMap}
                  normalMap={carraraNormalMap}
                  normalScale={[0.32, 0.32]}
                  roughnessMap={carraraRoughnessMap}
                  aoMap={carraraAoMap}
                  aoMapIntensity={0.6}
                  color="#f5f8fc"
                  roughness={0.95}
                  clearcoat={0.55}
                  clearcoatRoughness={0.14}
                  wireframe={wireframe}
                />
              </mesh>
              <mesh
                position={[0, stepTopY + 0.012, zCenter]}
                rotation-x={-Math.PI / 2}
                receiveShadow
                raycast={NOOP_RAYCAST}
              >
                <planeGeometry args={[5.4, stepDepth + 0.02]} />
                <meshStandardMaterial
                  map={pleatedSilkMap}
                  normalMap={pleatedSilkNormalMap}
                  normalScale={[0.35, 0.35]}
                  color="#edf4fb"
                  roughness={0.58}
                  wireframe={wireframe}
                />
              </mesh>
              {[-2.72, 2.72].map((rx, rIdx) => (
                <mesh
                  key={rIdx}
                  position={[rx, stepTopY + 0.016, zCenter]}
                  rotation-x={-Math.PI / 2}
                  receiveShadow
                  raycast={NOOP_RAYCAST}
                >
                  <planeGeometry args={[0.12, stepDepth + 0.02]} />
                  <meshStandardMaterial
                    color="#dfc07a"
                    metalness={0.95}
                    roughness={0.92}
                    roughnessMap={metalRoughnessMap}
                    normalMap={metalNormalMap}
                    envMapIntensity={1.35}
                  />
                </mesh>
              ))}
            </group>
          );
        })}

        {[-5.1, 5.1].map((sideX, idx) => (
          <group key={idx}>
            <mesh position={[sideX, 0.55, STAIR_START_Z]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.94, 1.1, 0.94]} />
              <meshStandardMaterial
                map={carraraMarbleMap}
                normalMap={carraraNormalMap}
                normalScale={[0.3, 0.3]}
                roughnessMap={carraraRoughnessMap}
                color="#f4f0e8"
                roughness={1.0}
                wireframe={wireframe}
              />
            </mesh>
            <mesh
              position={[sideX, LOWER_PLAZA_Y + 0.58, STAIR_END_Z]}
              castShadow
              receiveShadow
              raycast={NOOP_RAYCAST}
            >
              <boxGeometry args={[0.94, 1.16, 0.94]} />
              <meshStandardMaterial
                map={carraraMarbleMap}
                normalMap={carraraNormalMap}
                normalScale={[0.3, 0.3]}
                roughnessMap={carraraRoughnessMap}
                color="#f4f0e8"
                roughness={1.0}
                wireframe={wireframe}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Lower Royal Courtyard Plaza & 3-Tier Marble Water Fountain */}
      <group position={[0, LOWER_PLAZA_Y, 0]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0, 71.0]} receiveShadow raycast={NOOP_RAYCAST}>
          <planeGeometry args={[78, 54]} />
          <meshPhysicalMaterial
            map={carraraMarbleMap}
            normalMap={carraraNormalMap}
            normalScale={[0.42, 0.42]}
            roughnessMap={carraraRoughnessMap}
            aoMap={carraraAoMap}
            aoMapIntensity={0.7}
            color="#eef3f8"
            roughness={1.05}
            clearcoat={0.4}
            clearcoatRoughness={0.18}
            envMapIntensity={0.88}
            wireframe={wireframe}
          />
        </mesh>

        <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 68.0]} receiveShadow raycast={NOOP_RAYCAST}>
          <planeGeometry args={[9.6, 36]} />
          <meshPhysicalMaterial
            map={carraraTileRunnerMap}
            normalMap={carraraRunnerNormalMap}
            normalScale={[0.25, 0.25]}
            roughnessMap={carraraRunnerRoughnessMap}
            color="#f4f8fc"
            roughness={0.85}
            clearcoat={0.72}
            clearcoatRoughness={0.1}
            envMapIntensity={1.05}
            wireframe={wireframe}
          />
        </mesh>

        <group position={[0, 0, 68.5]}>
          {/* Carved Open Marble Fountain Basin Wall (exact 6.2-6.5m outer profile, 0.76m height) */}
          <mesh position={[0, 0.38, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[6.2, 6.5, 0.76, 48, 1, true]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              normalScale={[0.32, 0.32]}
              roughnessMap={carraraRoughnessMap}
              color="#f3efe8"
              roughness={1.0}
              wireframe={wireframe}
            />
          </mesh>
          {/* Sculpted Marble Top Rim Coping & Inner Basin Wall */}
          <mesh position={[0, 0.76, 0]} rotation-x={-Math.PI / 2} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <ringGeometry args={[5.88, 6.22, 48]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              normalScale={[0.28, 0.28]}
              roughnessMap={carraraRoughnessMap}
              color="#f6f2eb"
              roughness={0.85}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, 0.47, 0]} receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[5.9, 5.9, 0.58, 48, 1, true]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              color="#d4e6f2"
              roughness={0.42}
              side={THREE.BackSide}
              wireframe={wireframe}
            />
          </mesh>
          {/* Submerged Wet Marble Pool Floor (visible through translucent Fresnel water!) */}
          <mesh position={[0, 0.18, 0]} rotation-x={-Math.PI / 2} receiveShadow raycast={NOOP_RAYCAST}>
            <circleGeometry args={[5.92, 48]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              normalScale={[0.24, 0.24]}
              color="#77b6d4"
              roughness={0.35}
              wireframe={wireframe}
            />
          </mesh>
          {/* Animated Photorealistic Fresnel + Concentric Ripple + Caustic Basin Water Surface */}
          <mesh
            position={[0, 0.68, 0]}
            rotation-x={-Math.PI / 2}
            material={basinWaterMat}
            raycast={NOOP_RAYCAST}
          >
            <circleGeometry args={[5.91, 48]} />
          </mesh>

          <mesh position={[0, 1.15, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[1.1, 1.4, 0.95, 22]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              roughnessMap={carraraRoughnessMap}
              color="#f2efe9"
              roughness={1.0}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, 1.72, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[2.65, 1.35, 0.36, 28]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              roughnessMap={carraraRoughnessMap}
              color="#f5f2ec"
              roughness={0.95}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, 2.35, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.65, 0.85, 1.05, 18]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              roughnessMap={carraraRoughnessMap}
              color="#f2efe9"
              roughness={1.0}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, 2.92, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[1.55, 0.75, 0.3, 24]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              roughnessMap={carraraRoughnessMap}
              color="#f5f2ec"
              roughness={0.95}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, 3.48, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.35, 0.48, 0.9, 16]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              roughnessMap={carraraRoughnessMap}
              color="#f2efe9"
              roughness={1.0}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, 3.98, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.78, 0.36, 0.24, 20]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              roughnessMap={carraraRoughnessMap}
              color="#f5f2ec"
              roughness={0.95}
              wireframe={wireframe}
            />
          </mesh>

          {/* Animated Aerated Central Fountain Plume & 3 Cascading Water Curtains */}
          <mesh ref={centralPlumeRef} position={[0, 4.85, 0]} material={plumeWaterMat} raycast={NOOP_RAYCAST}>
            <coneGeometry args={[0.36, 1.8, 18, 1, true]} />
          </mesh>

          <mesh position={[0, 3.35, 0]} material={cascadeWaterMat} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.76, 0.84, 0.95, 24, 1, true]} />
          </mesh>
          <mesh position={[0, 2.15, 0]} material={cascadeWaterMat} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[1.52, 1.68, 1.15, 28, 1, true]} />
          </mesh>
          <mesh position={[0, 1.15, 0]} material={cascadeWaterMat} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[2.62, 2.85, 1.0, 32, 1, true]} />
          </mesh>

          <instancedMesh
            ref={waterJetInstRef}
            args={[geo.droplet, undefined, jetDroplets.length]}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          >
            <meshPhysicalMaterial
              color="#eaf7ff"
              roughness={0.03}
              ior={1.333}
              clearcoat={1}
              envMapIntensity={1.85}
              transparent
              opacity={0.48}
              depthWrite={false}
            />
          </instancedMesh>
        </group>

        {PARTERRE_BEDS.map(([bx, bz], bIdx) => (
          <group key={bIdx} position={[bx, 0, bz]}>
            <mesh position={[0, 0.14, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[9.4, 0.28, 8.2]} />
              <meshStandardMaterial
                map={carraraMarbleMap}
                normalMap={carraraNormalMap}
                normalScale={[0.3, 0.3]}
                roughnessMap={carraraRoughnessMap}
                color="#f3efe8"
                roughness={1.0}
                wireframe={wireframe}
              />
            </mesh>
            <mesh position={[0, 0.29, 0]} rotation-x={-Math.PI / 2} receiveShadow raycast={NOOP_RAYCAST}>
              <planeGeometry args={[8.8, 7.6]} />
              <meshStandardMaterial
                normalMap={floralNormalMap}
                normalScale={[0.5, 0.5]}
                color="#678f74"
                roughness={0.88}
              />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
