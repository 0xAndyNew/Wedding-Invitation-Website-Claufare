"use client";

import { useEffect, useMemo, useRef } from "react";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS, LOVE_STORY_MILESTONES } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import { type FloralPlacement, LushFloralBatch } from "@/world/materials/LushFloralBatch";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface ZoneProps {
  wireframe: boolean;
}

const HEDGE_Z_LIST = Array.from({ length: 24 }, (_, i) => 6.0 - i * 1.68);
const NOOP_RAYCAST = () => null;

export function AisleZone({ wireframe }: ZoneProps) {
  const candleInstRef = useRef<THREE.InstancedMesh>(null);
  const hurricaneGlassInstRef = useRef<THREE.InstancedMesh>(null);

  const storyTextures = useTexture(LOVE_STORY_MILESTONES.map((m) => m.imageUrl));

  useEffect(() => {
    storyTextures.forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.needsUpdate = true;
    });
  }, [storyTextures]);

  const aisleHs = HOTSPOTS.find((h) => h.id === "hs-love-story-aisle")!;

  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    metalRoughnessMap,
    metalNormalMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const { bouquets, candles, candleGeo, glassGeo } = useMemo(() => {
    const bList: FloralPlacement[] = [];
    const cList: [number, number, number][] = [];

    HEDGE_Z_LIST.forEach((z, idx) => {
      [-3.58, 3.58].forEach((xSide) => {
        bList.push({ x: xSide, y: 0.44, z, s: 0.58, ry: idx * 0.9 });
        bList.push({
          x: xSide + (xSide < 0 ? -0.22 : 0.22),
          y: 0.36,
          z: z + 0.82,
          s: 0.5,
          ry: idx * 1.4,
        });
        if (idx % 2 === 0) {
          cList.push([xSide + (xSide < 0 ? 0.5 : -0.5), 0.28, z + 0.42]);
        }
      });
    });

    LOVE_STORY_MILESTONES.forEach((m, idx) => {
      const [mx, , mz] = m.position;
      bList.push({ x: mx, y: 2.38, z: mz, s: 0.34, ry: idx });
      bList.push({ x: mx, y: 0.36, z: mz, s: 0.48, ry: idx + 1.2 });
    });

    return {
      bouquets: bList,
      candles: cList,
      candleGeo: new THREE.CylinderGeometry(0.068, 0.068, 0.48, 12),
      glassGeo: new THREE.CylinderGeometry(0.115, 0.115, 0.68, 14, 1, true),
    };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    candles.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      candleInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, y + 0.08, z);
      dummy.updateMatrix();
      hurricaneGlassInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    [candleInstRef.current, hurricaneGlassInstRef.current].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [candles]);

  return (
    <group>
      {/* PBR Lit Continuous Ceremony Aisle Floral Meadow */}
      <LushFloralBatch items={bouquets} wireframe={wireframe} withFairyLights castShadows={false} />

      {/* Warm Glowing Wax Pillar Candles */}
      <instancedMesh
        ref={candleInstRef}
        args={[candleGeo, undefined, candles.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          color="#fff8e3"
          emissive="#ffd67a"
          emissiveIntensity={0.85}
          roughness={0.34}
        />
      </instancedMesh>
      {/* Clear Blown-Glass Hurricane Cylinders */}
      <instancedMesh
        ref={hurricaneGlassInstRef}
        args={[glassGeo, undefined, candles.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          color="#eff8ff"
          transparent
          opacity={0.38}
          roughness={0.035}
          metalness={0.0}
          ior={1.52}
          clearcoat={1.0}
          specularIntensity={1.0}
          envMapIntensity={1.65}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

      {/* 4 Calacatta Marble & Brushed-Platinum Love Story Portrait Pedestals */}
      {LOVE_STORY_MILESTONES.map((milestone, idx) => {
        const [mx, , mz] = milestone.position;
        const rotY = milestone.side === "left" ? 0.38 : -0.38;

        return (
          <group key={milestone.id} position={[mx, 0, mz]} rotation-y={rotY}>
            <mesh position={[0, 0.72, 0]} receiveShadow raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.16, 0.25, 1.44, 16]} />
              <meshStandardMaterial
                map={carraraMarbleMap}
                normalMap={carraraNormalMap}
                roughnessMap={carraraRoughnessMap}
                color="#f5f2eb"
                roughness={1.0}
                wireframe={wireframe}
              />
            </mesh>
            <mesh
              position={[0, 1.82, 0]}
              receiveShadow
              onClick={(e) => {
                if (e.delta > 6 || liveTourState.isDraggingLook) return;
                e.stopPropagation();
                const s = useWeddingStore.getState();
                playClickChime(s.soundEnabled);
                s.openHotspotModal(
                  { kind: "love_story", milestoneId: milestone.id },
                  { standPos: [mx * 0.35, 2.25, mz + 4.5], lookAt: [mx, 1.75, mz] },
                );
              }}
              onPointerOver={(e) => {
                if (liveTourState.isDraggingLook) return;
                e.stopPropagation();
                useWeddingStore.getState().setHoveredLabel(
                  `${milestone.year} • ${milestone.title} (Click xem câu chuyện)`,
                );
                document.body.style.cursor = "pointer";
              }}
              onPointerOut={() => {
                useWeddingStore.getState().setHoveredLabel(null);
                document.body.style.cursor = "grab";
              }}
            >
              <boxGeometry args={[1.42, 0.98, 0.065]} />
              <meshStandardMaterial
                color="#e6ecf2"
                metalness={0.96}
                roughness={0.88}
                roughnessMap={metalRoughnessMap}
                normalMap={metalNormalMap}
                envMapIntensity={1.4}
              />
            </mesh>
            <mesh position={[0, 1.82, 0.036]} raycast={NOOP_RAYCAST}>
              <planeGeometry args={[1.28, 0.84]} />
              <meshStandardMaterial map={storyTextures[idx]} roughness={0.28} metalness={0.02} />
            </mesh>
            <Text position={[0, 2.55, 0]} fontSize={0.098} color="#1e3a5f" anchorX="center" anchorY="middle">
              {`${milestone.year} • ${milestone.title}`}
            </Text>
          </group>
        );
      })}

      <HotspotMarker3D
        position={[-4.35, 3.0, 3.5]}
        label="Đại Lộ Chuyện Tình Yêu"
        badgeText="4 CỘT MỐC KỶ NIỆM"
        scale={1.06}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "love_story", milestoneId: "story-1" },
            { standPos: aisleHs.cameraStandPos, lookAt: aisleHs.lookAtTarget },
          )
        }
      />
    </group>
  );
}
