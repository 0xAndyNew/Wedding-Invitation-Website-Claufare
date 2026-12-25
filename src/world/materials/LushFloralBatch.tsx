"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { applyOrganicTranslucency } from "@/world/materials/pbrMaterialHelpers";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import {
  useBotanicalFloralGLBs,
  useCeilingCloudGLB,
} from "@/world/materials/useBotanicalGLB";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";
import { applyStageCeilingSpotlight } from "@/world/stage/StageCeilingSpotlights";

export interface FloralPlacement {
  x: number;
  y: number;
  z: number;
  s: number;
  ry?: number;
  rz?: number;
  /** Explicitly choose pure 3D Rose bush (`clumpA`), pure 3D Hydrangea bush (`clumpB`), French Rose (`frenchRose`), low white-blue aisle cloud (`aisleCloud`), tall plumed aisle crown (`aisleCrown`), or dense pastel wedding stair cascade (`stairCascade`). Defaults to alternating rose/hydrangea. */
  variant?: "rose" | "hydrangea" | "french-rose" | "aisle-cloud" | "aisle-crown" | "stair-cascade";
}

interface BatchProps {
  items: FloralPlacement[];
  wireframe?: boolean;
  withFairyLights?: boolean;
  fairyLightOpacity?: number;
  castShadows?: boolean;
  receiveShadows?: boolean;
  /** Enable overhead architectural ceiling spotlight wash in Night mode (used for the grand stage floral rows) */
  stageCeilingSpotlight?: boolean;
}

const NOOP_RAYCAST = () => null;

interface SharedFloralMaterialSet {
  stemsMat: THREE.MeshStandardMaterial;
  rosesMat: THREE.MeshStandardMaterial;
  leavesMat: THREE.MeshStandardMaterial;
  aisleRosesMat: THREE.MeshStandardMaterial;
  aisleLeavesMat: THREE.MeshStandardMaterial;
  stairRosesMat: THREE.MeshStandardMaterial;
  stairLeavesMat: THREE.MeshStandardMaterial;
}

// Cache compiled floral PBR+SSS materials per source material & spotlight mode
// so mounting 6 LushFloralBatch instances across zones never clones or recompiles 42 duplicate shaders!
const sharedFloralMaterialCache = new WeakMap<
  THREE.MeshStandardMaterial,
  Partial<Record<"std" | "spot", SharedFloralMaterialSet>>
>();

function getOrCreateSharedFloralMaterials(
  stemsSrc: THREE.MeshStandardMaterial,
  rosesSrc: THREE.MeshStandardMaterial,
  leavesSrc: THREE.MeshStandardMaterial,
  stageCeilingSpotlight: boolean,
): SharedFloralMaterialSet {
  const bucketKey = stageCeilingSpotlight ? "spot" : "std";
  let entry = sharedFloralMaterialCache.get(rosesSrc);
  if (entry?.[bucketKey]) {
    return entry[bucketKey]!;
  }

  const stMat = stemsSrc.clone();
  stMat.envMapIntensity = 0.62;

  const rsMat = rosesSrc.clone();
  rsMat.side = THREE.DoubleSide;
  rsMat.envMapIntensity = 0.58;
  rsMat.aoMapIntensity = 0.4;
  applyOrganicTranslucency(rsMat, {
    sunWorldDir: SUN_WORLD_DIRECTION,
    wrapAmount: 0.48,
    translucencyStrength: 0.32,
    tintColor: "#f8fbff",
    innerOcclusionStrength: 0.18,
    cacheKeySuffix: "glb-v11-sculpted-crystal-roses",
  });

  const lfMat = leavesSrc.clone();
  lfMat.side = THREE.DoubleSide;
  lfMat.envMapIntensity = 0.72;
  applyOrganicTranslucency(lfMat, {
    sunWorldDir: SUN_WORLD_DIRECTION,
    wrapAmount: 0.54,
    translucencyStrength: 0.44,
    tintColor: "#def5a8",
    innerOcclusionStrength: 0.14,
    cacheKeySuffix: "glb-v5-sculpted-rose-leaves",
  });

  const aRsMat = rosesSrc.clone();
  aRsMat.side = THREE.DoubleSide;
  aRsMat.envMapIntensity = 0.42;
  aRsMat.aoMapIntensity = 0.4;
  aRsMat.roughness = Math.min(1.0, (aRsMat.roughness ?? 0.6) + 0.12);
  applyOrganicTranslucency(aRsMat, {
    sunWorldDir: SUN_WORLD_DIRECTION,
    wrapAmount: 0.44,
    translucencyStrength: 0.24,
    tintColor: "#f3f6fc",
    innerOcclusionStrength: 0.24,
    cacheKeySuffix: "glb-v9-aisle-velvet-roses",
  });

  const aLfMat = leavesSrc.clone();
  aLfMat.side = THREE.DoubleSide;
  aLfMat.envMapIntensity = 0.45;
  applyOrganicTranslucency(aLfMat, {
    sunWorldDir: SUN_WORLD_DIRECTION,
    wrapAmount: 0.42,
    translucencyStrength: 0.22,
    tintColor: "#b8e07c",
    innerOcclusionStrength: 0.24,
    cacheKeySuffix: "glb-v9-aisle-emerald-leaves",
  });

  const sRsMat = rosesSrc.clone();
  sRsMat.side = THREE.DoubleSide;
  sRsMat.envMapIntensity = 0.46;
  sRsMat.aoMapIntensity = 0.42;
  sRsMat.normalScale.set(0.56, 0.56);
  sRsMat.roughness = Math.min(1.0, (sRsMat.roughness ?? 0.55) + 0.09);
  applyOrganicTranslucency(sRsMat, {
    sunWorldDir: SUN_WORLD_DIRECTION,
    wrapAmount: 0.44,
    translucencyStrength: 0.26,
    tintColor: "#f5f8ff",
    innerOcclusionStrength: 0.22,
    cacheKeySuffix: "glb-v14-stair-balanced-peonies",
  });

  const sLfMat = leavesSrc.clone();
  sLfMat.side = THREE.DoubleSide;
  sLfMat.color.set("#d8ff5e");
  sLfMat.emissive.set("#5ea814");
  sLfMat.emissiveIntensity = 0.14;
  sLfMat.envMapIntensity = 0.66;
  applyOrganicTranslucency(sLfMat, {
    sunWorldDir: SUN_WORLD_DIRECTION,
    wrapAmount: 0.62,
    translucencyStrength: 0.55,
    tintColor: "#eeff6e",
    innerOcclusionStrength: 0.1,
    cacheKeySuffix: "glb-v12-stair-banana-lime-leaves",
  });

  if (stageCeilingSpotlight) {
    applyStageCeilingSpotlight(aRsMat, {
      strength: 0.58,
      wrap: 0.42,
      cacheKeySuffix: "stage-aisle-roses",
    });
    applyStageCeilingSpotlight(aLfMat, {
      strength: 0.48,
      wrap: 0.42,
      cacheKeySuffix: "stage-aisle-leaves",
    });
    applyStageCeilingSpotlight(sRsMat, {
      strength: 0.56,
      wrap: 0.42,
      cacheKeySuffix: "stage-stair-roses",
    });
    applyStageCeilingSpotlight(sLfMat, {
      strength: 0.46,
      wrap: 0.42,
      cacheKeySuffix: "stage-stair-leaves",
    });
  }

  const matSet: SharedFloralMaterialSet = {
    stemsMat: stMat,
    rosesMat: rsMat,
    leavesMat: lfMat,
    aisleRosesMat: aRsMat,
    aisleLeavesMat: aLfMat,
    stairRosesMat: sRsMat,
    stairLeavesMat: sLfMat,
  };
  if (!entry) {
    entry = {};
    sharedFloralMaterialCache.set(rosesSrc, entry);
  }
  entry[bucketKey] = matSet;
  return matSet;
}

// Crisp neutral morning-crystal bush tint variations so sky-blue, lime-green & pastel-pink stay vivid!
const ROSE_BUSH_TINTS = ["#ffffff", "#f9fdff", "#fffafd", "#fafefb"];
const LEAF_BUSH_TINTS = ["#ffffff", "#f5fced", "#eef8e6", "#f8fdef"];

function hashIdx(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Renders 2 Cleanly Separated Embedded-PBR 100% Sculpted 3D Botanical Bushes
 * (`floral-clump-a.glb` = pure 3D Rose Bush, `floral-clump-b.glb` = pure 3D Hydrangea Bush)
 * loaded via `useGLTF` and batched via `InstancedMesh`:
 * - Pure Rose bushes: multi-ring cupped pastel garden roses, pointed buds & compound rose leaves
 * - Pure Hydrangea bushes: plump ombre rounded-petal 3D hydrangea mopheads & broad emerald leaves
 */
export function LushFloralBatch({
  items,
  wireframe = false,
  withFairyLights = true,
  fairyLightOpacity = 0.58,
  castShadows = true,
  receiveShadows = true,
  stageCeilingSpotlight = false,
}: BatchProps) {
  const stemsAInstRef = useRef<THREE.InstancedMesh>(null);
  const rosesAInstRef = useRef<THREE.InstancedMesh>(null);
  const leavesAInstRef = useRef<THREE.InstancedMesh>(null);

  const stemsBInstRef = useRef<THREE.InstancedMesh>(null);
  const rosesBInstRef = useRef<THREE.InstancedMesh>(null);
  const leavesBInstRef = useRef<THREE.InstancedMesh>(null);

  const stemsFInstRef = useRef<THREE.InstancedMesh>(null);
  const rosesFInstRef = useRef<THREE.InstancedMesh>(null);
  const leavesFInstRef = useRef<THREE.InstancedMesh>(null);

  const stemsACInstRef = useRef<THREE.InstancedMesh>(null);
  const rosesACInstRef = useRef<THREE.InstancedMesh>(null);
  const leavesACInstRef = useRef<THREE.InstancedMesh>(null);

  const stemsARInstRef = useRef<THREE.InstancedMesh>(null);
  const rosesARInstRef = useRef<THREE.InstancedMesh>(null);
  const leavesARInstRef = useRef<THREE.InstancedMesh>(null);

  const stemsSCInstRef = useRef<THREE.InstancedMesh>(null);
  const rosesSCInstRef = useRef<THREE.InstancedMesh>(null);
  const leavesSCInstRef = useRef<THREE.InstancedMesh>(null);

  const { clumpA, clumpB, frenchRose, aisleCloud, aisleCrown, stairCascade } = useBotanicalFloralGLBs();
  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const { groupA, groupB, groupFrench, groupAisleCloud, groupAisleCrown, groupStairCascade } = useMemo(() => {
    const a: { item: FloralPlacement; origIdx: number }[] = [];
    const b: { item: FloralPlacement; origIdx: number }[] = [];
    const f: { item: FloralPlacement; origIdx: number }[] = [];
    const ac: { item: FloralPlacement; origIdx: number }[] = [];
    const ar: { item: FloralPlacement; origIdx: number }[] = [];
    const sc: { item: FloralPlacement; origIdx: number }[] = [];
    items.forEach((item, idx) => {
      if (item.variant === "french-rose") {
        f.push({ item, origIdx: idx });
      } else if (item.variant === "aisle-cloud") {
        ac.push({ item, origIdx: idx });
      } else if (item.variant === "aisle-crown") {
        ar.push({ item, origIdx: idx });
      } else if (item.variant === "stair-cascade") {
        sc.push({ item, origIdx: idx });
      } else {
        const isHydra = item.variant ? item.variant === "hydrangea" : idx % 2 === 1;
        if (!isHydra) a.push({ item, origIdx: idx });
        else b.push({ item, origIdx: idx });
      }
    });
    return {
      groupA: a,
      groupB: b,
      groupFrench: f,
      groupAisleCloud: ac,
      groupAisleCrown: ar,
      groupStairCascade: sc,
    };
  }, [items]);

  const { stemsMat, rosesMat, leavesMat, aisleRosesMat, aisleLeavesMat, stairRosesMat, stairLeavesMat } = useMemo(
    () =>
      getOrCreateSharedFloralMaterials(
        clumpA.stems.material,
        clumpA.roses.material,
        clumpA.leaves.material,
        stageCeilingSpotlight,
      ),
    [clumpA.stems.material, clumpA.roses.material, clumpA.leaves.material, stageCeilingSpotlight],
  );

  useEffect(() => {
    stemsMat.wireframe = wireframe;
    rosesMat.wireframe = wireframe;
    leavesMat.wireframe = wireframe;
    aisleRosesMat.wireframe = wireframe;
    aisleLeavesMat.wireframe = wireframe;
    stairRosesMat.wireframe = wireframe;
    stairLeavesMat.wireframe = wireframe;
  }, [stemsMat, rosesMat, leavesMat, aisleRosesMat, aisleLeavesMat, stairRosesMat, stairLeavesMat, wireframe]);

  const fairyPointsGeo = useMemo(() => {
    if (!withFairyLights || items.length === 0) return null;
    const perCluster = 3;
    const total = items.length * perCluster;
    const positions = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      for (let k = 0; k < perCluster; k++) {
        const ang = i * 1.9 + k * 2.15;
        const r = it.s * (0.34 + (k % 2) * 0.22);
        const idx3 = (i * perCluster + k) * 3;
        positions[idx3] = it.x + Math.cos(ang) * r;
        positions[idx3 + 1] = it.y + (k * 0.22 + 0.04) * it.s;
        positions[idx3 + 2] = it.z + Math.sin(ang) * r;

        // Shimmering warm champagne, pearl-white & soft rose-gold starlight dewdrops
        if ((i + k) % 3 === 0) {
          colors[idx3] = 1.0;
          colors[idx3 + 1] = 0.92;
          colors[idx3 + 2] = 0.66;
        } else if ((i + k) % 3 === 1) {
          colors[idx3] = 1.0;
          colors[idx3 + 1] = 0.96;
          colors[idx3 + 2] = 0.98;
        } else {
          colors[idx3] = 1.0;
          colors[idx3 + 1] = 0.86;
          colors[idx3 + 2] = 0.92;
        }
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeBoundingSphere();
    return g;
  }, [items, withFairyLights]);

  useEffect(() => {
    return () => {
      fairyPointsGeo?.dispose();
    };
  }, [fairyPointsGeo]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const roseTint = new THREE.Color();
    const leafTint = new THREE.Color();

    const populate = (
      list: { item: FloralPlacement; origIdx: number }[],
      stemsRef: THREE.InstancedMesh | null,
      rosesRef: THREE.InstancedMesh | null,
      leavesRef: THREE.InstancedMesh | null,
    ) => {
      list.forEach(({ item: it, origIdx }, localIdx) => {
        const ry = it.ry ?? origIdx * 1.43;
        const rz = (it.rz ?? 0) + (hashIdx(origIdx, 1) - 0.5) * 0.1;
        const rx = (hashIdx(origIdx, 2) - 0.5) * 0.08;

        const sx = it.s * (0.94 + hashIdx(origIdx, 3) * 0.18);
        const sy = it.s * (0.92 + hashIdx(origIdx, 4) * 0.2);
        const sz = it.s * (0.94 + hashIdx(origIdx, 5) * 0.18);

        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(rx, ry, rz);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();

        stemsRef?.setMatrixAt(localIdx, dummy.matrix);
        rosesRef?.setMatrixAt(localIdx, dummy.matrix);
        leavesRef?.setMatrixAt(localIdx, dummy.matrix);

        roseTint.set(ROSE_BUSH_TINTS[origIdx % ROSE_BUSH_TINTS.length]);
        rosesRef?.setColorAt(localIdx, roseTint);

        leafTint.set(LEAF_BUSH_TINTS[origIdx % LEAF_BUSH_TINTS.length]);
        leavesRef?.setColorAt(localIdx, leafTint);
      });

      [stemsRef, rosesRef, leavesRef].forEach((inst) => {
        if (inst) {
          inst.instanceMatrix.needsUpdate = true;
          if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
          inst.computeBoundingSphere();
        }
      });
    };

    populate(groupA, stemsAInstRef.current, rosesAInstRef.current, leavesAInstRef.current);
    populate(groupB, stemsBInstRef.current, rosesBInstRef.current, leavesBInstRef.current);
    populate(groupFrench, stemsFInstRef.current, rosesFInstRef.current, leavesFInstRef.current);
    populate(groupAisleCloud, stemsACInstRef.current, rosesACInstRef.current, leavesACInstRef.current);
    populate(groupAisleCrown, stemsARInstRef.current, rosesARInstRef.current, leavesARInstRef.current);
    populate(groupStairCascade, stemsSCInstRef.current, rosesSCInstRef.current, leavesSCInstRef.current);
  }, [
    groupA,
    groupB,
    groupFrench,
    groupAisleCloud,
    groupAisleCrown,
    groupStairCascade,
    clumpA,
    clumpB,
    frenchRose,
    aisleCloud,
    aisleCrown,
    stairCascade,
    stemsMat,
    rosesMat,
    leavesMat,
    aisleRosesMat,
    aisleLeavesMat,
    stairRosesMat,
    stairLeavesMat,
  ]);

  if (items.length === 0) return null;

  return (
    <group>
      {groupA.length > 0 && (
        <>
          <instancedMesh
            ref={stemsAInstRef}
            args={[clumpA.stems.geometry, stemsMat, groupA.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={rosesAInstRef}
            args={[clumpA.roses.geometry, rosesMat, groupA.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={leavesAInstRef}
            args={[clumpA.leaves.geometry, leavesMat, groupA.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
        </>
      )}

      {groupB.length > 0 && (
        <>
          <instancedMesh
            ref={stemsBInstRef}
            args={[clumpB.stems.geometry, stemsMat, groupB.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={rosesBInstRef}
            args={[clumpB.roses.geometry, rosesMat, groupB.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={leavesBInstRef}
            args={[clumpB.leaves.geometry, leavesMat, groupB.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
        </>
      )}

      {groupFrench.length > 0 && (
        <>
          <instancedMesh
            ref={stemsFInstRef}
            args={[frenchRose.stems.geometry, stemsMat, groupFrench.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={rosesFInstRef}
            args={[frenchRose.roses.geometry, rosesMat, groupFrench.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={leavesFInstRef}
            args={[frenchRose.leaves.geometry, leavesMat, groupFrench.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
        </>
      )}

      {groupAisleCloud.length > 0 && (
        <>
          <instancedMesh
            ref={stemsACInstRef}
            args={[aisleCloud.stems.geometry, stemsMat, groupAisleCloud.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={rosesACInstRef}
            args={[aisleCloud.roses.geometry, aisleRosesMat, groupAisleCloud.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={leavesACInstRef}
            args={[aisleCloud.leaves.geometry, aisleLeavesMat, groupAisleCloud.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
        </>
      )}

      {groupAisleCrown.length > 0 && (
        <>
          <instancedMesh
            ref={stemsARInstRef}
            args={[aisleCrown.stems.geometry, stemsMat, groupAisleCrown.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={rosesARInstRef}
            args={[aisleCrown.roses.geometry, aisleRosesMat, groupAisleCrown.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={leavesARInstRef}
            args={[aisleCrown.leaves.geometry, aisleLeavesMat, groupAisleCrown.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
        </>
      )}

      {groupStairCascade.length > 0 && (
        <>
          <instancedMesh
            ref={stemsSCInstRef}
            args={[stairCascade.stems.geometry, stemsMat, groupStairCascade.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={rosesSCInstRef}
            args={[stairCascade.roses.geometry, stairRosesMat, groupStairCascade.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={leavesSCInstRef}
            args={[stairCascade.leaves.geometry, stairLeavesMat, groupStairCascade.length]}
            castShadow={castShadows}
            receiveShadow={receiveShadows}
            raycast={NOOP_RAYCAST}
          />
        </>
      )}

      {fairyPointsGeo && !wireframe && (
        <points geometry={fairyPointsGeo} raycast={NOOP_RAYCAST}>
          <pointsMaterial
            map={sparkleGlowMap}
            vertexColors
            size={0.28}
            transparent
            opacity={fairyLightOpacity}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            sizeAttenuation
            toneMapped={false}
          />
        </points>
      )}
    </group>
  );
}

/**
 * Renders Embedded-PBR Sculpted 3D BVLGARI Pastel-Pink Suspended Ceiling Rose Clouds
 * (`ceiling-floral-cloud.glb`) with sculpted 3D pink roses, fresh 3D rose leaves,
 * trailing pastel blossom garlands, silk ribbons, and twinkling fairy lights.
 */
export function LushCeilingCloudBatch({ items, wireframe = false }: BatchProps) {
  const rosesInstRef = useRef<THREE.InstancedMesh>(null);
  const leavesInstRef = useRef<THREE.InstancedMesh>(null);
  const garlandsInstRef = useRef<THREE.InstancedMesh>(null);
  const ribbonInstRef = useRef<THREE.InstancedMesh>(null);

  const ceilingCloud = useCeilingCloudGLB();
  const { sparkleGlowMap, pleatedSilkMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const ribbonGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.085, 1.5);
    g.computeBoundingSphere();
    return g;
  }, []);
  const ribbonsPerCloud = 4;

  const { rosesMat, leavesMat, garlandsMat, ribbonMat } = useMemo(() => {
    const rsMat = ceilingCloud.roses.material.clone();
    rsMat.side = THREE.DoubleSide;
    rsMat.envMapIntensity = 0.78;
    applyOrganicTranslucency(rsMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.64,
      translucencyStrength: 0.52,
      tintColor: "#f7faff",
      innerOcclusionStrength: 0.12,
      cacheKeySuffix: "glb-v8-cloud-crystal-roses",
    });

    const lfMat = ceilingCloud.leaves.material.clone();
    lfMat.side = THREE.DoubleSide;
    lfMat.envMapIntensity = 0.72;
    applyOrganicTranslucency(lfMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.54,
      translucencyStrength: 0.44,
      tintColor: "#def5a8",
      innerOcclusionStrength: 0.14,
      cacheKeySuffix: "glb-v5-cloud-leaves",
    });

    const grMat = ceilingCloud.garlands.material.clone();
    grMat.alphaTest = 0.38;
    grMat.side = THREE.DoubleSide;
    grMat.envMapIntensity = 0.76;
    applyOrganicTranslucency(grMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.6,
      translucencyStrength: 0.46,
      tintColor: "#fff4f8",
      innerOcclusionStrength: 0.12,
      cacheKeySuffix: "glb-v5-cloud-garlands",
    });

    const rbMat = new THREE.MeshStandardMaterial({
      map: pleatedSilkMap,
      color: "#fdf6f8",
      roughness: 0.34,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });

    return { rosesMat: rsMat, leavesMat: lfMat, garlandsMat: grMat, ribbonMat: rbMat };
  }, [
    ceilingCloud.roses.material,
    ceilingCloud.leaves.material,
    ceilingCloud.garlands.material,
    pleatedSilkMap,
  ]);

  useEffect(() => {
    rosesMat.wireframe = wireframe;
    leavesMat.wireframe = wireframe;
    garlandsMat.wireframe = wireframe;
    ribbonMat.wireframe = wireframe;
  }, [rosesMat, leavesMat, garlandsMat, ribbonMat, wireframe]);

  useEffect(() => {
    return () => {
      rosesMat.dispose();
      leavesMat.dispose();
      garlandsMat.dispose();
      ribbonMat.dispose();
    };
  }, [rosesMat, leavesMat, garlandsMat, ribbonMat]);

  const cloudFairyGeo = useMemo(() => {
    if (items.length === 0) return null;
    const perCloud = 6;
    const total = items.length * perCloud;
    const positions = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);

    for (let i = 0; i < items.length; i++) {
      const c = items[i];
      for (let k = 0; k < perCloud; k++) {
        const ang = i * 1.3 + k * 1.1;
        const idx3 = (i * perCloud + k) * 3;
        positions[idx3] = c.x + Math.cos(ang) * c.s * 0.85;
        positions[idx3 + 1] = c.y - 0.15 - (k % 3) * 0.42;
        positions[idx3 + 2] = c.z + Math.sin(ang) * c.s * 0.65;

        if ((i + k) % 2 === 0) {
          colors[idx3] = 1.0;
          colors[idx3 + 1] = 0.9;
          colors[idx3 + 2] = 0.66;
        } else {
          colors[idx3] = 1.0;
          colors[idx3 + 1] = 0.97;
          colors[idx3 + 2] = 0.88;
        }
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeBoundingSphere();
    return g;
  }, [items]);

  useEffect(() => {
    return () => {
      ribbonGeo.dispose();
      cloudFairyGeo?.dispose();
    };
  }, [ribbonGeo, cloudFairyGeo]);

  useEffect(() => {
    if (items.length === 0) return;
    const dummy = new THREE.Object3D();
    let rIdx = 0;

    items.forEach((it, idx) => {
      const ry = it.ry ?? idx * 1.17;
      const sx = it.s * (0.92 + hashIdx(idx, 11) * 0.18);
      const sy = it.s * (0.9 + hashIdx(idx, 12) * 0.18);
      const sz = it.s * (0.92 + hashIdx(idx, 13) * 0.18);

      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      rosesInstRef.current?.setMatrixAt(idx, dummy.matrix);
      leavesInstRef.current?.setMatrixAt(idx, dummy.matrix);
      garlandsInstRef.current?.setMatrixAt(idx, dummy.matrix);

      for (let r = 0; r < ribbonsPerCloud; r++) {
        const ra = (r * Math.PI) / 2 + idx * 0.4;
        const rx = it.x + Math.cos(ra) * 0.52 * it.s;
        const rz = it.z + Math.sin(ra) * 0.42 * it.s;
        const lenScale = r % 2 === 0 ? 1.15 : 0.85;
        dummy.position.set(rx, it.y - 0.92 * it.s, rz);
        dummy.rotation.set(0, ra, Math.sin(r + idx) * 0.08);
        dummy.scale.set(1, lenScale * it.s, 1);
        dummy.updateMatrix();
        ribbonInstRef.current?.setMatrixAt(rIdx++, dummy.matrix);
      }
    });

    [rosesInstRef.current, leavesInstRef.current, garlandsInstRef.current, ribbonInstRef.current].forEach(
      (inst) => {
        if (inst) {
          inst.instanceMatrix.needsUpdate = true;
          inst.computeBoundingSphere();
        }
      },
    );
  }, [items, ceilingCloud, ribbonGeo, rosesMat, leavesMat, garlandsMat, ribbonMat]);

  if (items.length === 0) return null;

  return (
    <group>
      <instancedMesh
        ref={rosesInstRef}
        args={[ceilingCloud.roses.geometry, rosesMat, items.length]}
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      <instancedMesh
        ref={leavesInstRef}
        args={[ceilingCloud.leaves.geometry, leavesMat, items.length]}
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      <instancedMesh
        ref={garlandsInstRef}
        args={[ceilingCloud.garlands.geometry, garlandsMat, items.length]}
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      <instancedMesh
        ref={ribbonInstRef}
        args={[ribbonGeo, ribbonMat, items.length * ribbonsPerCloud]}
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {cloudFairyGeo && !wireframe && (
        <points geometry={cloudFairyGeo} raycast={NOOP_RAYCAST}>
          <pointsMaterial
            map={sparkleGlowMap}
            vertexColors
            size={0.32}
            transparent
            opacity={0.72}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            sizeAttenuation
            toneMapped={false}
          />
        </points>
      )}
    </group>
  );
}
