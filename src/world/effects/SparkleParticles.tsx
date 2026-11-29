"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface PetalSeed {
  x: number;
  yStart: number;
  ySpan: number;
  z: number;
  fallSpeed: number;
  swayAmp: number;
  phase: number;
  size: number;
}

const dummyPetal = new THREE.Object3D();
const NOOP_RAYCAST = () => null;

export function SparkleParticles() {
  const petalInstRef = useRef<THREE.InstancedMesh>(null);
  const burstPointsRef = useRef<THREE.Points>(null);
  const sparkleBurstCount = useWeddingStore((s) => s.sparkleBurstCount);
  const lastBurstRef = useRef(0);
  const burstStartTimeRef = useRef(-100);

  const { petalSpriteMap, sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const petalGeo = useMemo(() => new THREE.PlaneGeometry(0.14, 0.18), []);

  // 84 Romantic Floating White & Pastel Baby-Blue Flower Petals across Garden, Arch, Aisle & Stage
  const petalSeeds = useMemo<PetalSeed[]>(() => {
    const list: PetalSeed[] = [];
    for (let i = 0; i < 84; i++) {
      const zone = i % 4;
      let x = 0;
      let z = 0;
      let yStart = 8.5;
      let ySpan = 8.2;

      if (zone === 0) {
        // Forecourt Garden & Fountain
        x = ((i * 7.3) % 34) - 17;
        z = 46 + ((i * 5.1) % 38);
        yStart = 5.5;
        ySpan = 7.0;
      } else if (zone === 1) {
        // Entrance Arch & Upper Terrace
        x = ((i * 3.7) % 14) - 7;
        z = 30 + ((i * 2.9) % 14);
        yStart = 7.2;
        ySpan = 7.0;
      } else if (zone === 2) {
        // Grand Banquet Ceiling Clouds & Mirror Aisle
        x = ((i * 6.1) % 36) - 18;
        z = -24 + ((i * 4.7) % 50);
        yStart = 10.2;
        ySpan = 9.8;
      } else {
        // Grand 48m Royal Ceremony Stage
        x = ((i * 8.3) % 40) - 20;
        z = -43 + ((i * 1.9) % 8);
        yStart = 10.5;
        ySpan = 9.0;
      }

      list.push({
        x,
        yStart,
        ySpan,
        z,
        fallSpeed: 0.38 + (i % 5) * 0.09,
        swayAmp: 0.55 + (i % 4) * 0.22,
        phase: i * 1.37,
        size: 0.85 + (i % 3) * 0.25,
      });
    }
    return list;
  }, []);

  // 260 Static-Twinkling Ambient Fairy Dust Sparkles (1 single Points draw call!)
  const ambientPointsGeo = useMemo(() => {
    const count = 260;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = ((i * 13.73) % 50) - 25;
      positions[i * 3 + 1] = 1.2 + ((i * 3.91) % 10.2);
      positions[i * 3 + 2] = -44 + ((i * 9.47) % 118);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return g;
  }, []);

  // 64 Celebration Sparkle Burst Motes around Champagne Tower & Wedding Cake on click!
  const { burstGeo, burstDirs } = useMemo(() => {
    const count = 64;
    const positions = new Float32Array(count * 3);
    const dirs: [number, number, number, number][] = [];
    for (let i = 0; i < count; i++) {
      const originX = i % 2 === 0 ? -6.8 : 6.8;
      const theta = (i * 2.39996) % (Math.PI * 2);
      const up = 1.8 + (i % 5) * 0.55;
      const out = 0.8 + (i % 4) * 0.55;
      dirs.push([originX, Math.cos(theta) * out, up, Math.sin(theta) * out]);
      positions[i * 3] = originX;
      positions[i * 3 + 1] = -50;
      positions[i * 3 + 2] = -40.35;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return { burstGeo: g, burstDirs: dirs };
  }, []);

  useEffect(() => {
    return () => {
      petalGeo.dispose();
      ambientPointsGeo.dispose();
      burstGeo.dispose();
    };
  }, [petalGeo, ambientPointsGeo, burstGeo]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;

    // Update fluttering flower petals (1 InstancedMesh)
    const inst = petalInstRef.current;
    if (inst) {
      for (let i = 0; i < petalSeeds.length; i++) {
        const p = petalSeeds[i];
        const progress = (t * (p.fallSpeed / p.ySpan) + p.phase) % 1;
        const y = p.yStart - progress * p.ySpan;
        const x = p.x + Math.sin(t * 0.9 + p.phase) * p.swayAmp;
        const z = p.z + Math.cos(t * 0.7 + p.phase) * (p.swayAmp * 0.7);

        dummyPetal.position.set(x, y, z);
        dummyPetal.rotation.set(
          t * 1.1 + p.phase,
          t * 0.8 + p.phase * 0.5,
          Math.sin(t * 1.4 + p.phase) * 0.6,
        );
        dummyPetal.scale.setScalar(p.size);
        dummyPetal.updateMatrix();
        inst.setMatrixAt(i, dummyPetal.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }

    // Trigger & animate celebration firework burst when user clicks Cake or Champagne!
    if (sparkleBurstCount !== lastBurstRef.current) {
      lastBurstRef.current = sparkleBurstCount;
      burstStartTimeRef.current = t;
    }

    const burstElapsed = t - burstStartTimeRef.current;
    if (burstPointsRef.current && burstElapsed >= 0 && burstElapsed < 3.2) {
      burstPointsRef.current.visible = true;
      const posAttr = burstGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < burstDirs.length; i++) {
        const [ox, vx, vy, vz] = burstDirs[i];
        posAttr.setXYZ(
          i,
          ox + vx * burstElapsed,
          3.4 + vy * burstElapsed - 0.95 * burstElapsed * burstElapsed,
          -40.35 + vz * burstElapsed,
        );
      }
      posAttr.needsUpdate = true;
    } else if (burstPointsRef.current && burstPointsRef.current.visible) {
      burstPointsRef.current.visible = false;
    }
  });

  return (
    <group>
      {/* Floating Pastel-Blue & Pearl-White Flower Petals */}
      <instancedMesh
        ref={petalInstRef}
        args={[petalGeo, undefined, petalSeeds.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshBasicMaterial
          map={petalSpriteMap}
          transparent
          opacity={0.9}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Ambient Twinkling Crystal Starlight Dust */}
      <points geometry={ambientPointsGeo} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <pointsMaterial
          map={sparkleGlowMap}
          size={0.34}
          transparent
          opacity={0.68}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
        />
      </points>

      {/* Celebration Firework Sparkle Burst on Cake / Champagne Click */}
      <points
        ref={burstPointsRef}
        visible={false}
        geometry={burstGeo}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <pointsMaterial
          map={sparkleGlowMap}
          color="#fef08a"
          size={0.58}
          transparent
          opacity={0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
    </group>
  );
}
