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

interface AisleCandleSpec {
  x: number;
  z: number;
  standH: number;
  waxH: number;
  glassH: number;
}

const HEDGE_Z_LIST = Array.from({ length: 24 }, (_, i) => 6.0 - i * 1.68);
const NOOP_RAYCAST = () => null;

export function AisleZone({ wireframe }: ZoneProps) {
  const standInstRef = useRef<THREE.InstancedMesh>(null);
  const candleInstRef = useRef<THREE.InstancedMesh>(null);
  const flameInstRef = useRef<THREE.InstancedMesh>(null);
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
    sparkleGlowMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const { bouquets, candles, standGeo, candleGeo, flameGeo, glassGeo, flameGlowGeo } = useMemo(() => {
    const bList: FloralPlacement[] = [];
    const cList: AisleCandleSpec[] = [];

    HEDGE_Z_LIST.forEach((z, idx) => {
      const isHeroAccent = idx % 4 === 0;
      [-3.58, 3.58].forEach((xSide) => {
        const inward = xSide < 0 ? 1 : -1;
        // Organic staggered floral aisle meadow: fuller lush hero clusters alternating with lower soft mounds
        bList.push({
          x: xSide,
          y: isHeroAccent ? 0.56 : 0.42,
          z,
          s: isHeroAccent ? 0.78 : 0.56,
          ry: idx * 0.9,
        });
        bList.push({
          x: xSide - inward * 0.24,
          y: 0.34,
          z: z + 0.82,
          s: 0.48 + (idx % 3) * 0.06,
          ry: idx * 1.4,
        });

        // Staggered 3-tier golden pedestal & hurricane glass pillar candle clusters along the runway edge
        if (idx % 2 === 0) {
          const baseX = xSide + inward * 0.44;
          cList.push(
            { x: baseX, z: z + 0.42, standH: 0.62, waxH: 0.32, glassH: 0.48 },
            { x: baseX + inward * 0.14, z: z + 0.16, standH: 0.36, waxH: 0.28, glassH: 0.42 },
            { x: baseX - inward * 0.08, z: z + 0.66, standH: 0.14, waxH: 0.24, glassH: 0.38 },
          );
        }
      });
    });

    LOVE_STORY_MILESTONES.forEach((m, idx) => {
      const [mx, , mz] = m.position;
      bList.push({ x: mx, y: 2.38, z: mz, s: 0.34, ry: idx });
      bList.push({ x: mx, y: 0.38, z: mz, s: 0.52, ry: idx + 1.2 });
    });

    const glowPositions = new Float32Array(cList.length * 3);
    cList.forEach((c, idx) => {
      glowPositions[idx * 3] = c.x;
      glowPositions[idx * 3 + 1] = c.standH + c.waxH + 0.06;
      glowPositions[idx * 3 + 2] = c.z;
    });
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute("position", new THREE.BufferAttribute(glowPositions, 3));
    glowGeo.computeBoundingSphere();

    return {
      bouquets: bList,
      candles: cList,
      standGeo: new THREE.CylinderGeometry(0.082, 0.1, 1.0, 12),
      candleGeo: new THREE.CylinderGeometry(0.056, 0.056, 1.0, 10),
      flameGeo: new THREE.ConeGeometry(0.026, 0.09, 8),
      glassGeo: new THREE.CylinderGeometry(0.095, 0.095, 1.0, 14, 1, true),
      flameGlowGeo: glowGeo,
    };
  }, []);

  useEffect(() => {
    return () => {
      standGeo.dispose();
      candleGeo.dispose();
      flameGeo.dispose();
      glassGeo.dispose();
      flameGlowGeo.dispose();
    };
  }, [standGeo, candleGeo, flameGeo, glassGeo, flameGlowGeo]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    candles.forEach((c, idx) => {
      dummy.rotation.set(0, 0, 0);

      // Champagne-gold slim candle pedestal
      dummy.position.set(c.x, c.standH / 2, c.z);
      dummy.scale.set(1, c.standH, 1);
      dummy.updateMatrix();
      standInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // Warm ivory wax pillar candle
      dummy.position.set(c.x, c.standH + c.waxH / 2, c.z);
      dummy.scale.set(1, c.waxH, 1);
      dummy.updateMatrix();
      candleInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // Glowing golden flame tip
      dummy.position.set(c.x, c.standH + c.waxH + 0.05, c.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      flameInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // Tall clear glass hurricane sleeve
      dummy.position.set(c.x, c.standH + c.glassH / 2, c.z);
      dummy.scale.set(1, c.glassH, 1);
      dummy.updateMatrix();
      hurricaneGlassInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    [standInstRef.current, candleInstRef.current, flameInstRef.current, hurricaneGlassInstRef.current].forEach(
      (inst) => {
        if (inst) {
          inst.instanceMatrix.needsUpdate = true;
          inst.computeBoundingSphere();
        }
      },
    );
  }, [candles]);

  return (
    <group>
      {/* PBR Lit Organic Ceremony Aisle Floral Meadow */}
      <LushFloralBatch items={bouquets} wireframe={wireframe} withFairyLights castShadows={false} />

      {/* Champagne-Gold Multi-Height Candle Pedestals */}
      <instancedMesh
        ref={standInstRef}
        args={[standGeo, undefined, candles.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e2be70"
          metalness={0.94}
          roughness={0.35}
          envMapIntensity={1.6}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Warm Glowing Wax Pillar Candles */}
      <instancedMesh
        ref={candleInstRef}
        args={[candleGeo, undefined, candles.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          color="#fff6df"
          emissive="#ffcf6e"
          emissiveIntensity={1.05}
          roughness={0.32}
        />
      </instancedMesh>

      {/* Luminous Golden Candle Flames */}
      <instancedMesh
        ref={flameInstRef}
        args={[flameGeo, undefined, candles.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#fff6d6"
          emissive="#ffca57"
          emissiveIntensity={2.6}
          roughness={0.1}
          toneMapped={false}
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
          color="#fffdf8"
          transparent
          opacity={0.32}
          roughness={0.03}
          metalness={0.0}
          ior={1.52}
          clearcoat={1.0}
          specularIntensity={1.0}
          envMapIntensity={1.75}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Soft Warm Candlelight Shimmer Halos */}
      {!wireframe && (
        <points geometry={flameGlowGeo} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <pointsMaterial
            map={sparkleGlowMap}
            color="#ffe099"
            size={0.55}
            transparent
            opacity={0.78}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            sizeAttenuation
            toneMapped={false}
          />
        </points>
      )}

      {/* 4 Warm Calacatta Marble & Brushed Champagne-Gold Love Story Portrait Pedestals */}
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
                color="#f7f1e5"
                roughness={0.85}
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
                color="#e2be70"
                metalness={0.95}
                roughness={0.86}
                roughnessMap={metalRoughnessMap}
                normalMap={metalNormalMap}
                envMapIntensity={1.5}
              />
            </mesh>
            <mesh position={[0, 1.82, 0.036]} raycast={NOOP_RAYCAST}>
              <planeGeometry args={[1.28, 0.84]} />
              <meshStandardMaterial map={storyTextures[idx]} roughness={0.28} metalness={0.02} />
            </mesh>
            <Text position={[0, 2.55, 0]} fontSize={0.098} color="#5c4318" anchorX="center" anchorY="middle">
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
