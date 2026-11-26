"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { applyOrganicTranslucency } from "@/world/materials/pbrMaterialHelpers";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { useBotanicalFloralGLBs } from "@/world/materials/useBotanicalGLB";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";

export interface FloralPlacement {
  x: number;
  y: number;
  z: number;
  s: number;
  ry?: number;
  rz?: number;
}

interface BatchProps {
  items: FloralPlacement[];
  wireframe?: boolean;
  withFairyLights?: boolean;
  castShadows?: boolean;
}

const NOOP_RAYCAST = () => null;

const CLUMP_ORGANIC_TINTS = ["#ffffff", "#fffdf9", "#f7fbff", "#fcfbf8"];

function hashIdx(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Renders 2 Distinct Embedded-PBR 3D `.glb` Luxury Wedding Flower Clumps (`floral-clump-a.glb` & `floral-clump-b.glb`)
 * loaded via `useGLTF` and batched via `InstancedMesh`:
 * - Multi-tiered 3D domed David Austin Ivory-Champagne English Roses
 * - Plump 3D hemispherical Pastel Sky-Blue Hydrangea mophead clusters
 * - Crossed 3D airy Baby's Breath & rosebud sprigs + arched V-creased serrated rose leaves
 */
export function LushFloralBatch({
  items,
  wireframe = false,
  withFairyLights = true,
  castShadows = true,
}: BatchProps) {
  const stemsAInstRef = useRef<THREE.InstancedMesh>(null);
  const floralAInstRef = useRef<THREE.InstancedMesh>(null);

  const stemsBInstRef = useRef<THREE.InstancedMesh>(null);
  const floralBInstRef = useRef<THREE.InstancedMesh>(null);

  const { clumpA, clumpB } = useBotanicalFloralGLBs();
  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const { groupA, groupB } = useMemo(() => {
    const a: { item: FloralPlacement; origIdx: number }[] = [];
    const b: { item: FloralPlacement; origIdx: number }[] = [];
    items.forEach((item, idx) => {
      if (idx % 2 === 0) a.push({ item, origIdx: idx });
      else b.push({ item, origIdx: idx });
    });
    return { groupA: a, groupB: b };
  }, [items]);

  const { stemsMat, floralMat } = useMemo(() => {
    const stMat = clumpA.stems.material.clone();
    stMat.envMapIntensity = 0.65;

    const flMat = clumpA.floral.material.clone();
    flMat.alphaTest = 0.38;
    flMat.side = THREE.DoubleSide;
    flMat.envMapIntensity = 0.72;
    applyOrganicTranslucency(flMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.56,
      translucencyStrength: 0.42,
      tintColor: "#fff7e8",
      innerOcclusionStrength: 0.14,
      cacheKeySuffix: "glb-v3-floral-specimen-atlas",
    });

    return { stemsMat: stMat, floralMat: flMat };
  }, [clumpA.stems.material, clumpA.floral.material]);

  useEffect(() => {
    stemsMat.wireframe = wireframe;
    floralMat.wireframe = wireframe;
  }, [stemsMat, floralMat, wireframe]);

  useEffect(() => {
    return () => {
      stemsMat.dispose();
      floralMat.dispose();
    };
  }, [stemsMat, floralMat]);

  const fairyPointsGeo = useMemo(() => {
    if (!withFairyLights || items.length === 0) return null;
    const perCluster = 3;
    const total = items.length * perCluster;
    const positions = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      for (let k = 0; k < perCluster; k++) {
        const ang = i * 1.7 + k * 2.1;
        const r = it.s * 0.56;
        const idx3 = (i * perCluster + k) * 3;
        positions[idx3] = it.x + Math.cos(ang) * r;
        positions[idx3 + 1] = it.y + (k - 0.6) * it.s * 0.28;
        positions[idx3 + 2] = it.z + Math.sin(ang) * r;

        if ((i + k) % 2 === 0) {
          colors[idx3] = 1.0;
          colors[idx3 + 1] = 0.94;
          colors[idx3 + 2] = 0.76;
        } else {
          colors[idx3] = 0.82;
          colors[idx3 + 1] = 0.94;
          colors[idx3 + 2] = 1.0;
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
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    const populate = (
      list: { item: FloralPlacement; origIdx: number }[],
      stemsRef: THREE.InstancedMesh | null,
      floralRef: THREE.InstancedMesh | null,
    ) => {
      list.forEach(({ item: it, origIdx }, localIdx) => {
        const ry = it.ry ?? origIdx * 1.43;
        const rz = (it.rz ?? 0) + (hashIdx(origIdx, 1) - 0.5) * 0.14;
        const rx = (hashIdx(origIdx, 2) - 0.5) * 0.12;

        const sx = it.s * (0.94 + hashIdx(origIdx, 3) * 0.24);
        const sy = it.s * (0.9 + hashIdx(origIdx, 4) * 0.24);
        const sz = it.s * (0.94 + hashIdx(origIdx, 5) * 0.24);

        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(rx, ry, rz);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();

        stemsRef?.setMatrixAt(localIdx, dummy.matrix);
        floralRef?.setMatrixAt(localIdx, dummy.matrix);

        tint.set(CLUMP_ORGANIC_TINTS[origIdx % CLUMP_ORGANIC_TINTS.length]);
        floralRef?.setColorAt(localIdx, tint);
      });

      [stemsRef, floralRef].forEach((inst) => {
        if (inst) {
          inst.instanceMatrix.needsUpdate = true;
          if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
          inst.computeBoundingSphere();
        }
      });
    };

    populate(groupA, stemsAInstRef.current, floralAInstRef.current);
    populate(groupB, stemsBInstRef.current, floralBInstRef.current);
  }, [groupA, groupB, clumpA, clumpB]);

  if (items.length === 0) return null;

  return (
    <group>
      {groupA.length > 0 && (
        <>
          <instancedMesh
            ref={stemsAInstRef}
            args={[clumpA.stems.geometry, stemsMat, groupA.length]}
            castShadow={castShadows}
            receiveShadow
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={floralAInstRef}
            args={[clumpA.floral.geometry, floralMat, groupA.length]}
            castShadow={castShadows}
            receiveShadow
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
            receiveShadow
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={floralBInstRef}
            args={[clumpB.floral.geometry, floralMat, groupB.length]}
            castShadow={castShadows}
            receiveShadow
            raycast={NOOP_RAYCAST}
          />
        </>
      )}

      {fairyPointsGeo && !wireframe && (
        <points geometry={fairyPointsGeo} raycast={NOOP_RAYCAST}>
          <pointsMaterial
            map={sparkleGlowMap}
            vertexColors
            size={0.26}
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

/**
 * Renders Embedded-PBR 3D `.glb` Suspended Ceiling Floral Clouds (`ceiling-floral-cloud.glb`)
 * with domed David Austin roses, sky-blue hydrangeas, weeping wisteria garlands,
 * trailing silk ribbons, and twinkling fairy lights.
 */
export function LushCeilingCloudBatch({ items, wireframe = false }: BatchProps) {
  const bodyInstRef = useRef<THREE.InstancedMesh>(null);
  const garlandsInstRef = useRef<THREE.InstancedMesh>(null);
  const ribbonInstRef = useRef<THREE.InstancedMesh>(null);

  const { ceilingCloud } = useBotanicalFloralGLBs();
  const { sparkleGlowMap, pleatedSilkMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const ribbonGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.085, 1.5);
    g.computeBoundingSphere();
    return g;
  }, []);
  const ribbonsPerCloud = 4;

  const { bodyMat, garlandsMat, ribbonMat } = useMemo(() => {
    const bdMat = ceilingCloud.body.material.clone();
    bdMat.alphaTest = 0.38;
    bdMat.side = THREE.DoubleSide;
    bdMat.envMapIntensity = 0.76;
    applyOrganicTranslucency(bdMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.58,
      translucencyStrength: 0.44,
      tintColor: "#fff8eb",
      innerOcclusionStrength: 0.14,
      cacheKeySuffix: "glb-v3-cloud-body",
    });

    const grMat = ceilingCloud.garlands.material.clone();
    grMat.alphaTest = 0.38;
    grMat.side = THREE.DoubleSide;
    grMat.envMapIntensity = 0.76;
    applyOrganicTranslucency(grMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.6,
      translucencyStrength: 0.46,
      tintColor: "#fff8eb",
      innerOcclusionStrength: 0.12,
      cacheKeySuffix: "glb-v3-cloud-garlands",
    });

    const rbMat = new THREE.MeshPhysicalMaterial({
      map: pleatedSilkMap,
      color: "#f4f9fe",
      roughness: 0.32,
      metalness: 0.0,
      sheen: 0.65,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color("#ffffff"),
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    });

    return { bodyMat: bdMat, garlandsMat: grMat, ribbonMat: rbMat };
  }, [ceilingCloud.body.material, ceilingCloud.garlands.material, pleatedSilkMap]);

  useEffect(() => {
    bodyMat.wireframe = wireframe;
    garlandsMat.wireframe = wireframe;
    ribbonMat.wireframe = wireframe;
  }, [bodyMat, garlandsMat, ribbonMat, wireframe]);

  useEffect(() => {
    return () => {
      bodyMat.dispose();
      garlandsMat.dispose();
      ribbonMat.dispose();
    };
  }, [bodyMat, garlandsMat, ribbonMat]);

  const cloudFairyGeo = useMemo(() => {
    if (items.length === 0) return null;
    const perCloud = 7;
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
          colors[idx3 + 1] = 0.95;
          colors[idx3 + 2] = 0.78;
        } else {
          colors[idx3] = 0.84;
          colors[idx3 + 1] = 0.95;
          colors[idx3 + 2] = 1.0;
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
      bodyInstRef.current?.setMatrixAt(idx, dummy.matrix);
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

    [bodyInstRef.current, garlandsInstRef.current, ribbonInstRef.current].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [items, ceilingCloud]);

  if (items.length === 0) return null;

  return (
    <group>
      <instancedMesh
        ref={bodyInstRef}
        args={[ceilingCloud.body.geometry, bodyMat, items.length]}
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
            opacity={0.76}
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
