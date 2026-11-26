"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface MistSeed {
  baseX: number;
  baseY: number;
  baseZ: number;
  scale: number;
  speed: number;
  phase: number;
  swayAmp: number;
}

const dummyMist = new THREE.Object3D();
const NOOP_RAYCAST = () => null;

export function GroundMist() {
  const mistInstRef = useRef<THREE.InstancedMesh>(null);
  const { mistCloudMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const mistGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  const seeds = useMemo<MistSeed[]>(() => {
    const list: MistSeed[] = [];

    // 1. Entrance Floral Arch Dry-Ice Mist (z = +32 to +40)
    for (let i = 0; i < 12; i++) {
      list.push({
        baseX: ((i % 3) - 1) * 1.6,
        baseY: 0.05 + (i % 4) * 0.012,
        baseZ: 32.5 + i * 0.72,
        scale: 4.4 + (i % 3) * 0.9,
        speed: 0.35 + (i % 4) * 0.08,
        phase: i * 1.1,
        swayAmp: 1.15,
      });
    }

    // 2. Mirror Ceremony Aisle Ground Mist (z = +3 down to -34)
    for (let i = 0; i < 22; i++) {
      list.push({
        baseX: ((i % 3) - 1) * 1.45,
        baseY: 0.045 + (i % 5) * 0.01,
        baseZ: 3.0 - i * 1.7,
        scale: 4.8 + (i % 3) * 0.85,
        speed: 0.3 + (i % 3) * 0.07,
        phase: i * 0.85,
        swayAmp: 0.95,
      });
    }

    // 3. Cascading Dry-Ice Clouds across the 48m Elevated Royal Stage
    for (let i = 0; i < 18; i++) {
      const ratio = i / 17 - 0.5;
      list.push({
        baseX: ratio * 34.0,
        baseY: Math.abs(ratio * 34.0) < 5.5 ? 1.4 : 1.39 + (i % 3) * 0.015,
        baseZ: -39.2 + (i % 3) * 1.05,
        scale: 5.8 + (i % 3) * 1.1,
        speed: 0.28 + (i % 4) * 0.06,
        phase: i * 1.3,
        swayAmp: 1.35,
      });
    }

    return list;
  }, []);

  useFrame((state) => {
    const inst = mistInstRef.current;
    if (!inst) return;
    const t = state.clock.elapsedTime;

    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const x = s.baseX + Math.sin(t * s.speed + s.phase) * s.swayAmp;
      const z = s.baseZ + Math.cos(t * (s.speed * 0.75) + s.phase) * 0.65;
      dummyMist.position.set(x, s.baseY, z);
      dummyMist.rotation.set(0, t * 0.06 * (i % 2 === 0 ? 1 : -1) + s.phase, 0);
      dummyMist.scale.setScalar(s.scale);
      dummyMist.updateMatrix();
      inst.setMatrixAt(i, dummyMist.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={mistInstRef}
      args={[mistGeo, undefined, seeds.length]}
      frustumCulled={false}
      raycast={NOOP_RAYCAST}
    >
      <meshBasicMaterial
        map={mistCloudMap}
        color="#fffaf0"
        transparent
        opacity={0.16}
        depthWrite={false}
      />
    </instancedMesh>
  );
}
