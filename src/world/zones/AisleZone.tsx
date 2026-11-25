"use client";

import { useEffect, useMemo, useRef } from "react";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS, LOVE_STORY_MILESTONES } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface ZoneProps {
  wireframe: boolean;
}

const HEDGE_Z_LIST = Array.from({ length: 14 }, (_, i) => 2.5 - i * 2.55);
const NOOP_RAYCAST = () => null;

export function AisleZone({ wireframe }: ZoneProps) {
  const hedgeBlueInstRef = useRef<THREE.InstancedMesh>(null);
  const hedgeWhiteInstRef = useRef<THREE.InstancedMesh>(null);
  const candleInstRef = useRef<THREE.InstancedMesh>(null);
  const hurricaneGlassInstRef = useRef<THREE.InstancedMesh>(null);

  const storyTextures = useTexture(LOVE_STORY_MILESTONES.map((m) => m.imageUrl));
  const aisleHs = HOTSPOTS.find((h) => h.id === "hs-love-story-aisle")!;

  const {
    hydrangeaBlueMap,
    whiteRoseBabyMap,
    floralBumpMap,
    carraraMarbleMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const { bluePuffs, whitePuffs, candles, puffGeo, candleGeo, glassGeo } = useMemo(() => {
    const blues: [number, number, number, number][] = [];
    const whites: [number, number, number, number][] = [];
    const cList: [number, number, number][] = [];

    HEDGE_Z_LIST.forEach((z, idx) => {
      [-3.55, 3.55].forEach((xSide, sIdx) => {
        const isBlue = (idx + sIdx) % 2 === 0;
        if (isBlue) {
          blues.push([xSide, 0.34, z, 0.48]);
          whites.push([xSide, 0.28, z + 0.68, 0.4]);
          blues.push([xSide + (xSide < 0 ? -0.22 : 0.22), 0.24, z + 1.25, 0.36]);
        } else {
          whites.push([xSide, 0.34, z, 0.48]);
          blues.push([xSide, 0.28, z + 0.68, 0.4]);
          whites.push([xSide + (xSide < 0 ? -0.22 : 0.22), 0.24, z + 1.25, 0.36]);
        }
        cList.push([xSide + (xSide < 0 ? 0.46 : -0.46), 0.28, z + 0.32]);
      });
    });

    // Add floral accents on top corners of the 4 Love Story Portrait Frames
    LOVE_STORY_MILESTONES.forEach((m, mIdx) => {
      const [mx, , mz] = m.position;
      blues.push([mx, 2.34, mz, 0.22]);
      if (mIdx % 2 === 0) whites.push([mx + 0.24, 2.31, mz, 0.17]);
      else whites.push([mx - 0.24, 2.31, mz, 0.17]);
    });

    return {
      bluePuffs: blues,
      whitePuffs: whites,
      candles: cList,
      puffGeo: new THREE.SphereGeometry(1.0, 12, 10),
      candleGeo: new THREE.CylinderGeometry(0.068, 0.068, 0.48, 10),
      glassGeo: new THREE.CylinderGeometry(0.115, 0.115, 0.68, 12, 1, true),
    };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    bluePuffs.forEach(([x, y, z, s], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, idx * 0.6, 0);
      dummy.scale.set(s * 1.1, s * 0.82, s * 1.05);
      dummy.updateMatrix();
      hedgeBlueInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    whitePuffs.forEach(([x, y, z, s], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.scale.set(s * 1.1, s * 0.82, s * 1.05);
      dummy.updateMatrix();
      hedgeWhiteInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });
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
    [
      hedgeBlueInstRef.current,
      hedgeWhiteInstRef.current,
      candleInstRef.current,
      hurricaneGlassInstRef.current,
    ].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [bluePuffs, whitePuffs, candles]);

  return (
    <group>
      {/* Textured Hydrangea & White Rose Aisle Hedges + Crystal Hurricane Candles (4 Draw Calls!) */}
      <instancedMesh
        ref={hedgeBlueInstRef}
        args={[puffGeo, undefined, bluePuffs.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={hydrangeaBlueMap}
          bumpMap={floralBumpMap}
          bumpScale={0.04}
          color="#e4f4ff"
          roughness={0.56}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={hedgeWhiteInstRef}
        args={[puffGeo, undefined, whitePuffs.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={whiteRoseBabyMap}
          bumpMap={floralBumpMap}
          bumpScale={0.04}
          color="#ffffff"
          roughness={0.56}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={candleInstRef}
        args={[candleGeo, undefined, candles.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#fffbeb" emissive="#fde68a" emissiveIntensity={0.82} roughness={0.2} />
      </instancedMesh>
      <instancedMesh
        ref={hurricaneGlassInstRef}
        args={[glassGeo, undefined, candles.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e0f2fe"
          transparent
          opacity={0.36}
          roughness={0.08}
          metalness={0.2}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

      {/* 4 Calacatta Marble & Brushed-Silver Love Story Portrait Pedestals */}
      {LOVE_STORY_MILESTONES.map((milestone, idx) => {
        const [mx, , mz] = milestone.position;
        const rotY = milestone.side === "left" ? 0.38 : -0.38;

        return (
          <group key={milestone.id} position={[mx, 0, mz]} rotation-y={rotY}>
            <mesh position={[0, 0.72, 0]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.16, 0.25, 1.44, 16]} />
              <meshStandardMaterial
                map={carraraMarbleMap}
                color="#ffffff"
                roughness={0.2}
                wireframe={wireframe}
              />
            </mesh>
            <mesh
              position={[0, 1.82, 0]}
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
              <meshStandardMaterial color="#e2e8f0" metalness={0.6} roughness={0.2} />
            </mesh>
            <mesh position={[0, 1.82, 0.036]} raycast={NOOP_RAYCAST}>
              <planeGeometry args={[1.28, 0.84]} />
              <meshBasicMaterial map={storyTextures[idx]} />
            </mesh>
            <Text position={[0, 2.48, 0]} fontSize={0.098} color="#1e3a5f" anchorX="center" anchorY="middle">
              {`${milestone.year} • ${milestone.title}`}
            </Text>
          </group>
        );
      })}

      <HotspotMarker3D
        position={[-4.35, 2.95, 3.5]}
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
