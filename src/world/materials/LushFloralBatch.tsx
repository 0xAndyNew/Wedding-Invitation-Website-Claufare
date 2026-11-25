"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { getFloral3DGeometries, useFloralCutoutTextures } from "@/world/materials/floralGeometries";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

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
}

const NOOP_RAYCAST = () => null;
const BRIGHT_NATURAL_TINT = new THREE.Color(0.98, 0.99, 1.0);

/**
 * Renders an InstancedMesh of 3D Solid-Core + Outward-Shell Photorealistic Bouquets
 * (0% white halo, 0% X-crossed flat seams!) PLUS embedded twinkling fairy string lights!
 */
export function LushFloralBatch({
  items,
  wireframe = false,
  withFairyLights = true,
}: BatchProps) {
  const coreInstRef = useRef<THREE.InstancedMesh>(null);
  const shellInstRef = useRef<THREE.InstancedMesh>(null);

  const { floralCoreGeo, floralShellGeo } = useMemo(() => getFloral3DGeometries(), []);
  const { denseCoreMap, bouquetMap } = useFloralCutoutTextures();
  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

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
        const r = it.s * 0.58;
        const idx3 = (i * perCluster + k) * 3;
        positions[idx3] = it.x + Math.cos(ang) * r;
        positions[idx3 + 1] = it.y + (k - 0.8) * it.s * 0.28;
        positions[idx3 + 2] = it.z + Math.sin(ang) * r;

        // Alternate warm champagne-gold (#fff3c4) & ice-sky (#dff2ff) fairy lights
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
    return g;
  }, [items, withFairyLights]);

  useEffect(() => {
    if (items.length === 0) return;
    const dummy = new THREE.Object3D();

    items.forEach((it, idx) => {
      const ry = it.ry ?? idx * 1.17;
      const rz = it.rz ?? 0;
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, ry, rz);

      dummy.scale.set(it.s * 0.94, it.s * 0.88, it.s * 0.94);
      dummy.updateMatrix();
      coreInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.scale.set(it.s, it.s * 0.94, it.s);
      dummy.updateMatrix();
      shellInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    [coreInstRef.current, shellInstRef.current].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [items]);

  if (items.length === 0) return null;

  return (
    <group>
      {/* 1. 100% Solid Photographic Floral Core (Zero see-through holes or Z-buffer wall bleed!) */}
      <instancedMesh
        ref={coreInstRef}
        args={[floralCoreGeo, undefined, items.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshBasicMaterial
          map={denseCoreMap}
          color={BRIGHT_NATURAL_TINT}
          toneMapped={false}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* 2. Outward-Cupped Ruffled Petal & Baby's Breath Shell (Crisp binary alphaTest=0.55 -> 0% halo!) */}
      <instancedMesh
        ref={shellInstRef}
        args={[floralShellGeo, undefined, items.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshBasicMaterial
          map={bouquetMap}
          color={BRIGHT_NATURAL_TINT}
          alphaTest={0.55}
          side={THREE.DoubleSide}
          toneMapped={false}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* 3. Embedded Warm-Champagne & Crystal-Ice Fairy String Lights inside the blooms! */}
      {fairyPointsGeo && !wireframe && (
        <points geometry={fairyPointsGeo} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <pointsMaterial
            map={sparkleGlowMap}
            vertexColors
            size={0.34}
            transparent
            opacity={0.88}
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
 * Renders Billowing Multi-Lobe Suspended Ceiling Floral Clouds with Trailing Sheer Silk Ribbons
 * & Sparkling Crystal Fairy Strands (Zero X-crossed flat sheets!).
 */
export function LushCeilingCloudBatch({ items, wireframe = false }: BatchProps) {
  const coreInstRef = useRef<THREE.InstancedMesh>(null);
  const shellInstRef = useRef<THREE.InstancedMesh>(null);
  const ribbonInstRef = useRef<THREE.InstancedMesh>(null);

  const { cloudCoreGeo, cloudShellGeo } = useMemo(() => getFloral3DGeometries(), []);
  const { denseCoreMap, bouquetMap } = useFloralCutoutTextures();
  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const ribbonGeo = useMemo(() => new THREE.PlaneGeometry(0.09, 1.55), []);
  const ribbonsPerCloud = 4;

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
    return g;
  }, [items]);

  useEffect(() => {
    if (items.length === 0) return;
    const dummy = new THREE.Object3D();
    let rIdx = 0;

    items.forEach((it, idx) => {
      const ry = it.ry ?? idx * 0.9;
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.setScalar(it.s);
      dummy.updateMatrix();
      coreInstRef.current?.setMatrixAt(idx, dummy.matrix);
      shellInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // 4 Sheer White Silk Ribbons hanging gracefully beneath each floral cloud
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

    [coreInstRef.current, shellInstRef.current, ribbonInstRef.current].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [items]);

  if (items.length === 0) return null;

  return (
    <group>
      <instancedMesh
        ref={coreInstRef}
        args={[cloudCoreGeo, undefined, items.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshBasicMaterial
          map={denseCoreMap}
          color={BRIGHT_NATURAL_TINT}
          toneMapped={false}
          wireframe={wireframe}
        />
      </instancedMesh>

      <instancedMesh
        ref={shellInstRef}
        args={[cloudShellGeo, undefined, items.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshBasicMaterial
          map={bouquetMap}
          color={BRIGHT_NATURAL_TINT}
          alphaTest={0.55}
          side={THREE.DoubleSide}
          toneMapped={false}
          wireframe={wireframe}
        />
      </instancedMesh>

      <instancedMesh
        ref={ribbonInstRef}
        args={[ribbonGeo, undefined, items.length * ribbonsPerCloud]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshBasicMaterial
          color="#f8fcff"
          transparent
          opacity={0.78}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </instancedMesh>

      {cloudFairyGeo && !wireframe && (
        <points geometry={cloudFairyGeo} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <pointsMaterial
            map={sparkleGlowMap}
            vertexColors
            size={0.42}
            transparent
            opacity={0.92}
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
