"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playCelebrationChime, playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import {
  type FloralPlacement,
  LushCeilingCloudBatch,
  LushFloralBatch,
} from "@/world/materials/LushFloralBatch";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface ZoneProps {
  wireframe: boolean;
}

const STAGE_DECK_Y = 1.36;
const NOOP_RAYCAST = () => null;

const CAKE_TIERS = [
  { radius: 0.68, height: 0.36, y: 1.44 },
  { radius: 0.55, height: 0.34, y: 1.79 },
  { radius: 0.43, height: 0.31, y: 2.11 },
  { radius: 0.31, height: 0.29, y: 2.41 },
  { radius: 0.21, height: 0.27, y: 2.69 },
];

const PALACE_BAYS = [
  { x: -22.6, w: 3.8, h: 6.4, tone: "#f7f1e6" },
  { x: -17.6, w: 5.8, h: 7.5, tone: "#f4ecdf" },
  { x: -12.0, w: 4.4, h: 7.9, tone: "#f7f1e6" },
  { x: -6.8,  w: 4.8, h: 8.6, tone: "#f1e8d9" },
  { x: 0,     w: 8.2, h: 9.2, tone: "#faf5ec" },
  { x: 6.8,   w: 4.8, h: 8.6, tone: "#f1e8d9" },
  { x: 12.0,  w: 4.4, h: 7.9, tone: "#f7f1e6" },
  { x: 17.6,  w: 5.8, h: 7.5, tone: "#f4ecdf" },
  { x: 22.6,  w: 3.8, h: 6.4, tone: "#f7f1e6" },
];

const CHANDELIER_X_LIST = [-15.0, -6.8, 6.8, 15.0];
const CANDELABRA_X_LIST = [-20.5, -14.6, -9.5, -4.1, 4.1, 9.5, 14.6, 20.5];

export function StageZone({ wireframe }: ZoneProps) {
  const bubblesRef = useRef<THREE.Group>(null);

  const footInstRef = useRef<THREE.InstancedMesh>(null);
  const stemInstRef = useRef<THREE.InstancedMesh>(null);
  const bowlInstRef = useRef<THREE.InstancedMesh>(null);
  const liquidInstRef = useRef<THREE.InstancedMesh>(null);

  const archColInstRef = useRef<THREE.InstancedMesh>(null);
  const candleGlowInstRef = useRef<THREE.InstancedMesh>(null);

  const [coupleStageTex, leftWingTex, rightWingTex] = useTexture([
    "/assets/07-couple-portrait-sample.jpg",
    "/assets/05-mirror-aisle-and-stage.jpg",
    "/assets/01-arch-gate-pastel-blue.jpg",
  ]);

  useEffect(() => {
    [coupleStageTex, leftWingTex, rightWingTex].forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.needsUpdate = true;
    });
  }, [coupleStageTex, leftWingTex, rightWingTex]);

  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    carraraAoMap,
    pleatedSilkMap,
    pleatedSilkNormalMap,
    metalRoughnessMap,
    metalNormalMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const coupleHs = HOTSPOTS.find((h) => h.id === "hs-couple-stage")!;
  const cakeHs = HOTSPOTS.find((h) => h.id === "hs-wedding-cake")!;
  const champagneHs = HOTSPOTS.find((h) => h.id === "hs-champagne-tower")!;
  const galleryHs = HOTSPOTS.find((h) => h.id === "hs-photo-easel")!;

  const champagneGlasses = useMemo(() => {
    const list: [number, number, number][] = [];
    const spacing = 0.205;
    const tierHeight = 0.22;
    const baseY = 1.24;

    for (let level = 0; level < 5; level++) {
      const gridCount = 5 - level;
      const half = ((gridCount - 1) * spacing) / 2;
      const y = baseY + level * tierHeight;
      for (let r = 0; r < gridCount; r++) {
        for (let c = 0; c < gridCount; c++) {
          list.push([-half + r * spacing, y, -half + c * spacing]);
        }
      }
    }
    return list;
  }, []);

  const { columnTransforms, stageBouquets, stageClouds, candleGlows } = useMemo(() => {
    const cols: { x: number; y: number; z: number; sy: number }[] = [];
    const bouquets: FloralPlacement[] = [];
    const clouds: FloralPlacement[] = [];
    const candles: { x: number; y: number; z: number; s: number }[] = [];

    PALACE_BAYS.forEach((bay, bIdx) => {
      const isCenter = bIdx === 4;
      [-bay.w / 2, bay.w / 2].forEach((dx) => {
        cols.push({
          x: bay.x + dx,
          y: STAGE_DECK_Y + bay.h / 2,
          z: -2.1,
          sy: bay.h,
        });
        if (isCenter || bIdx === 1 || bIdx === 3 || bIdx === 5 || bIdx === 7) {
          const stepY = isCenter ? 0.92 : 1.25;
          for (let cy = 0.6; cy <= bay.h - 0.3; cy += stepY) {
            bouquets.push({
              x: bay.x + dx,
              y: STAGE_DECK_Y + cy,
              z: -1.78,
              s: isCenter ? 0.64 : 0.48,
              ry: cy * 1.2 + bIdx,
            });
          }
        }
      });

      // True semicircular floral arch garland tracing each arch top cleanly
      const archR = bay.w / 2;
      const crownCount = isCenter ? 17 : 11;
      for (let i = 0; i < crownCount; i++) {
        const ang = (i / (crownCount - 1)) * Math.PI;
        const fx = bay.x - Math.cos(ang) * archR;
        const fy = STAGE_DECK_Y + bay.h + Math.sin(ang) * archR * (isCenter ? 0.62 : 0.78);
        bouquets.push({ x: fx, y: fy, z: -1.72, s: isCenter ? 0.92 : 0.66, ry: i * 0.9 });
      }
      if (isCenter || bIdx === 1 || bIdx === 3 || bIdx === 5 || bIdx === 7) {
        clouds.push({
          x: bay.x,
          y: STAGE_DECK_Y + bay.h + archR * (isCenter ? 0.6 : 0.72),
          z: -1.62,
          s: isCenter ? 1.05 : 0.72,
        });
      }
    });

    for (let ax = -3.2; ax <= 3.2; ax += 0.58) {
      bouquets.push({ x: ax, y: STAGE_DECK_Y + 1.02, z: -0.74, s: 0.56, ry: ax });
      bouquets.push({ x: ax, y: STAGE_DECK_Y + 0.44, z: -0.52, s: 0.52, ry: ax + 1.5 });
    }
    bouquets.push({ x: 6.8, y: STAGE_DECK_Y + 3.02, z: 1.15, s: 0.28 });
    CAKE_TIERS.forEach((tier, idx) => {
      const ang = idx * 0.95;
      bouquets.push({
        x: 6.8 + Math.cos(ang) * (tier.radius + 0.04),
        y: STAGE_DECK_Y + tier.y,
        z: 1.15 + Math.sin(ang) * (tier.radius + 0.04),
        s: 0.18,
      });
    });

    for (let hx = -21.8; hx <= 21.8; hx += 0.82) {
      if (Math.abs(hx) < 4.5) continue;
      bouquets.push({ x: hx, y: STAGE_DECK_Y + 0.44, z: 2.58, s: 0.58, ry: hx });
      if (Math.round(hx) % 2 === 0) {
        bouquets.push({ x: hx, y: 0.42, z: 6.2, s: 0.52, ry: hx + 0.8 });
      }
      if (Math.round(hx) % 3 === 0) {
        candles.push({ x: hx, y: STAGE_DECK_Y + 0.42, z: 2.86, s: 1 });
      }
    }

    [-6.8, 6.8].forEach((tx) => {
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI * 2) / 10;
        bouquets.push({
          x: tx + Math.cos(a) * 0.98,
          y: STAGE_DECK_Y + 1.26,
          z: 1.15 + Math.sin(a) * 0.98,
          s: 0.24,
        });
        if (k % 2 === 0) {
          bouquets.push({
            x: tx + Math.cos(a) * 1.32,
            y: STAGE_DECK_Y + 0.34,
            z: 1.15 + Math.sin(a) * 1.32,
            s: 0.45,
          });
        }
      }
    });

    [-22.6, -12.0, 12.0, 22.6].forEach((wx) => {
      const baseY = Math.abs(wx) > 20 ? STAGE_DECK_Y + 2.05 : STAGE_DECK_Y + 0.48;
      const wz = Math.abs(wx) > 20 ? 0.6 : 1.15;
      bouquets.push({ x: wx - 0.55, y: baseY, z: wz, s: 0.76 });
      bouquets.push({ x: wx + 0.55, y: baseY + 0.14, z: wz + 0.2, s: 0.72 });
      bouquets.push({ x: wx, y: baseY + 0.45, z: wz - 0.08, s: 0.88 });
    });

    CANDELABRA_X_LIST.forEach((cx) => {
      [-0.28, -0.14, 0, 0.14, 0.28].forEach((dx, armIdx) => {
        candles.push({
          x: cx + dx,
          y: STAGE_DECK_Y + 2.45 + (2 - Math.abs(armIdx - 2)) * 0.14,
          z: -0.65,
          s: 0.85,
        });
      });
    });

    return {
      columnTransforms: cols,
      stageBouquets: bouquets,
      stageClouds: clouds,
      candleGlows: candles,
    };
  }, []);

  const geo = useMemo(
    () => ({
      foot: new THREE.CylinderGeometry(0.058, 0.064, 0.011, 10),
      stem: new THREE.CylinderGeometry(0.01, 0.012, 0.115, 8),
      bowl: new THREE.CylinderGeometry(0.092, 0.03, 0.086, 14, 1, true),
      liquid: new THREE.CylinderGeometry(0.08, 0.026, 0.058, 12),
      archCol: new THREE.CylinderGeometry(0.24, 0.28, 1.0, 16),
      candleBulb: new THREE.CylinderGeometry(0.055, 0.055, 0.36, 10),
    }),
    [],
  );

  useEffect(() => {
    const dummy = new THREE.Object3D();

    champagneGlasses.forEach(([gx, gy, gz], idx) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(gx, gy + 0.006, gz);
      dummy.updateMatrix();
      footInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(gx, gy + 0.068, gz);
      dummy.updateMatrix();
      stemInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(gx, gy + 0.165, gz);
      dummy.updateMatrix();
      bowlInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(gx, gy + 0.158, gz);
      dummy.updateMatrix();
      liquidInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    columnTransforms.forEach((c, idx) => {
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, c.sy, 1);
      dummy.updateMatrix();
      archColInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    candleGlows.forEach((c, idx) => {
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(c.s);
      dummy.updateMatrix();
      candleGlowInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    [
      footInstRef.current,
      stemInstRef.current,
      bowlInstRef.current,
      liquidInstRef.current,
      archColInstRef.current,
      candleGlowInstRef.current,
    ].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [champagneGlasses, columnTransforms, candleGlows]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (bubblesRef.current) {
      bubblesRef.current.children.forEach((child, i) => {
        child.position.y = 1.45 + ((t * 0.55 + i * 0.22) % 1.4);
      });
    }
  });

  const openPhotoGalleryFromWing = (sideX: number) => {
    const s = useWeddingStore.getState();
    playClickChime(s.soundEnabled);
    s.openHotspotModal(
      { kind: "photo_gallery" },
      {
        standPos: [sideX * 0.65, 3.1, -30.5],
        lookAt: [sideX, STAGE_DECK_Y + 3.2, -43.0],
      },
    );
  };

  return (
    <group position={[0, 0, -41.5]}>
      {/* 1. ELEVATED 4-STEP WARM CREAM ITALIAN CALACATTA MARBLE STAGE (48m x 1.36m) */}
      {[
        { w: 48.0, d: 9.2, h: 0.34, y: 0.17, z: 1.9, color: "#f8f3ea" },
        { w: 45.2, d: 8.1, h: 0.34, y: 0.51, z: 1.35, color: "#faf6ee" },
        { w: 42.4, d: 7.0, h: 0.34, y: 0.85, z: 0.8, color: "#f7f2e8" },
        { w: 39.6, d: 5.9, h: 0.34, y: 1.19, z: 0.25, color: "#faf6ee" },
      ].map((step, sIdx) => (
        <group key={sIdx}>
          <mesh position={[0, step.y, step.z]} receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[step.w, step.h, step.d]} />
            <meshPhysicalMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              normalScale={[0.26, 0.26]}
              roughnessMap={carraraRoughnessMap}
              aoMap={carraraAoMap}
              aoMapIntensity={0.45}
              color={step.color}
              roughness={0.44}
              clearcoat={0.82}
              clearcoatRoughness={0.09}
              wireframe={wireframe}
            />
          </mesh>
          {/* Brushed Champagne-Gold Architectural Step Trim */}
          <mesh position={[0, step.y + step.h * 0.42, step.z + step.d / 2 + 0.015]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[step.w - 0.4, 0.055]} />
            <meshStandardMaterial
              color="#e5c174"
              metalness={0.96}
              roughness={0.88}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              envMapIntensity={1.5}
            />
          </mesh>
        </group>
      ))}

      <mesh position={[0, 0.68, 2.35]} receiveShadow raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[4.6, 5.4, STAGE_DECK_Y, 32]} />
        <meshPhysicalMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          normalScale={[0.26, 0.26]}
          roughnessMap={carraraRoughnessMap}
          color="#faf6ee"
          roughness={0.42}
          clearcoat={0.85}
          clearcoatRoughness={0.08}
          wireframe={wireframe}
        />
      </mesh>
      <mesh position={[0, STAGE_DECK_Y + 0.014, 2.35]} rotation-x={-Math.PI / 2} raycast={NOOP_RAYCAST}>
        <ringGeometry args={[4.28, 4.48, 40]} />
        <meshStandardMaterial
          color="#e5c174"
          metalness={0.96}
          roughness={0.88}
          roughnessMap={metalRoughnessMap}
          normalMap={metalNormalMap}
          side={THREE.DoubleSide}
          envMapIntensity={1.5}
        />
      </mesh>

      {/* 2. 9-BAY NEOCLASSICAL WARM IVORY PLEATED SILK & GILDED ARCH BACKDROP */}
      {PALACE_BAYS.map((bay, idx) => {
        const archR = bay.w / 2;
        const archScaleY = idx === 4 ? 0.62 : 0.78;
        return (
          <group key={idx} position={[bay.x, STAGE_DECK_Y, -2.18]}>
            <mesh position={[0, bay.h / 2, 0]} receiveShadow raycast={NOOP_RAYCAST}>
              <planeGeometry args={[bay.w, bay.h]} />
              <meshPhysicalMaterial
                map={pleatedSilkMap}
                normalMap={pleatedSilkNormalMap}
                normalScale={[0.5, 0.5]}
                color={bay.tone}
                roughness={0.46}
                sheen={0.55}
                sheenRoughness={0.45}
                sheenColor="#fffdf7"
                wireframe={wireframe}
              />
            </mesh>
            <mesh position={[0, bay.h, 0.02]} scale={[1, archScaleY, 1]} receiveShadow raycast={NOOP_RAYCAST}>
              <circleGeometry args={[archR, 28, 0, Math.PI]} />
              <meshPhysicalMaterial
                map={pleatedSilkMap}
                normalMap={pleatedSilkNormalMap}
                normalScale={[0.5, 0.5]}
                color={idx === 4 ? "#f7f1e5" : "#f2e9da"}
                roughness={0.46}
                sheen={0.55}
                sheenRoughness={0.45}
                sheenColor="#fffdf7"
                wireframe={wireframe}
              />
            </mesh>
            {/* Continuous Sculpted Champagne-Gold Arch Moulding (no horizontal bar cutting the arch!) */}
            <mesh position={[0, bay.h, 0.09]} scale={[1, archScaleY, 1]} raycast={NOOP_RAYCAST}>
              <torusGeometry args={[archR, idx === 4 ? 0.16 : 0.12, 10, 36, Math.PI]} />
              <meshStandardMaterial
                color="#e2be70"
                metalness={0.95}
                roughness={0.84}
                roughnessMap={metalRoughnessMap}
                normalMap={metalNormalMap}
                envMapIntensity={1.55}
                wireframe={wireframe}
              />
            </mesh>
          </group>
        );
      })}

      <instancedMesh
        ref={archColInstRef}
        args={[geo.archCol, undefined, columnTransforms.length]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          normalScale={[0.32, 0.32]}
          roughnessMap={carraraRoughnessMap}
          color="#f4f1ea"
          roughness={1.0}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* PBR Lit Stage Florals & Crown Clouds */}
      <LushFloralBatch items={stageBouquets} wireframe={wireframe} withFairyLights castShadows={false} />
      <LushCeilingCloudBatch items={stageClouds} wireframe={wireframe} />

      <instancedMesh
        ref={candleGlowInstRef}
        args={[geo.candleBulb, undefined, candleGlows.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          color="#fff9e6"
          emissive="#ffd67a"
          emissiveIntensity={0.9}
          roughness={0.28}
        />
      </instancedMesh>

      {/* 8 Tall Brushed Champagne-Gold 5-Arm Candelabras */}
      {CANDELABRA_X_LIST.map((cx, cIdx) => (
        <group key={cIdx} position={[cx, STAGE_DECK_Y, -0.65]}>
          <mesh position={[0, 1.2, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.045, 0.18, 2.4, 12]} />
            <meshStandardMaterial
              color="#e2be70"
              metalness={0.96}
              roughness={0.84}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              envMapIntensity={1.55}
            />
          </mesh>
          <mesh position={[0, 2.25, 0]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.64, 0.04, 0.04]} />
            <meshStandardMaterial
              color="#e2be70"
              metalness={0.96}
              roughness={0.84}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              envMapIntensity={1.55}
            />
          </mesh>
        </group>
      ))}

      {/* 4 Grand Hanging Warm Champagne-Crystal Stage Chandeliers */}
      {CHANDELIER_X_LIST.map((chX, chIdx) => (
        <group key={chIdx} position={[chX, 10.6, 0.4]}>
          <mesh position={[0, 1.62, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.025, 0.025, 3.25, 8]} />
            <meshStandardMaterial
              color="#e5c278"
              metalness={0.96}
              roughness={0.86}
              roughnessMap={metalRoughnessMap}
              envMapIntensity={1.5}
            />
          </mesh>
          {[
            { r: 1.38, y: 0, h: 0.4 },
            { r: 0.96, y: -0.44, h: 0.36 },
            { r: 0.54, y: -0.84, h: 0.32 },
          ].map((tier, tIdx) => (
            <group key={tIdx}>
              <mesh position={[0, tier.y + tier.h / 2, 0]} rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
                <torusGeometry args={[tier.r, 0.03, 8, 32]} />
                <meshStandardMaterial
                  color="#e3be6d"
                  metalness={0.95}
                  roughness={0.35}
                  envMapIntensity={1.65}
                />
              </mesh>
              <mesh position={[0, tier.y, 0]} raycast={NOOP_RAYCAST}>
                <cylinderGeometry args={[tier.r, tier.r * 0.88, tier.h, 24, 1, true]} />
                <meshPhysicalMaterial
                  color={tIdx % 2 === 0 ? "#fffaf0" : "#fff5de"}
                  emissive="#ffdf94"
                  emissiveIntensity={0.52}
                  roughness={0.04}
                  metalness={0.0}
                  ior={1.58}
                  clearcoat={1.0}
                  envMapIntensity={1.9}
                  transparent
                  opacity={0.72}
                  side={THREE.DoubleSide}
                  wireframe={wireframe}
                />
              </mesh>
            </group>
          ))}
          <mesh position={[0, -1.16, 0]} raycast={NOOP_RAYCAST}>
            <octahedronGeometry args={[0.26, 0]} />
            <meshPhysicalMaterial
              color="#fffaf0"
              emissive="#ffe29c"
              emissiveIntensity={0.92}
              roughness={0.03}
              ior={1.6}
              clearcoat={1}
              envMapIntensity={2.1}
            />
          </mesh>
        </group>
      ))}

      {/* 3. CENTER CATHEDRAL CROWN CREST + GIANT COUPLE LED SCREEN & ALTAR */}
      <group position={[0, STAGE_DECK_Y + 9.25, -1.42]}>
        <mesh raycast={NOOP_RAYCAST}>
          <torusGeometry args={[1.08, 0.065, 14, 40]} />
          <meshStandardMaterial
            color="#e2be70"
            metalness={0.96}
            roughness={0.84}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.55}
          />
        </mesh>
        <mesh rotation-x={Math.PI / 2} receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.02, 1.02, 0.05, 32]} />
          <meshPhysicalMaterial color="#faf6ee" roughness={0.22} clearcoat={0.85} />
        </mesh>
        <Text fontSize={0.58} color="#5c4318" anchorX="center" anchorY="middle" position={[0, 0, 0.04]}>
          H & M
        </Text>
      </group>

      <group position={[0, STAGE_DECK_Y + 3.55, -1.65]}>
        <mesh
          receiveShadow
          onClick={(e) => {
            if (e.delta > 6 || liveTourState.isDraggingLook) return;
            e.stopPropagation();
            const s = useWeddingStore.getState();
            playClickChime(s.soundEnabled);
            s.openHotspotModal(
              { kind: "couple_stage" },
              { standPos: coupleHs.cameraStandPos, lookAt: coupleHs.lookAtTarget },
            );
          }}
          onPointerOver={(e) => {
            if (liveTourState.isDraggingLook) return;
            e.stopPropagation();
            useWeddingStore.getState().setHoveredLabel(
              "Đại Lễ Đường Chính • Click xem Gia đình hai bên & Gửi lời chúc RSVP",
            );
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            useWeddingStore.getState().setHoveredLabel(null);
            document.body.style.cursor = "grab";
          }}
        >
          <boxGeometry args={[6.95, 4.5, 0.14]} />
          <meshStandardMaterial
            color="#e2be70"
            metalness={0.95}
            roughness={0.84}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.5}
          />
        </mesh>
        <mesh position={[0, 0, 0.08]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[6.58, 4.14]} />
          <meshStandardMaterial
            map={coupleStageTex}
            emissiveMap={coupleStageTex}
            emissive="#fffbf0"
            emissiveIntensity={0.32}
            roughness={0.24}
            metalness={0.02}
          />
        </mesh>
        <Text position={[0, 2.94, 0.1]} fontSize={0.48} color="#5c4318" anchorX="center" anchorY="middle">
          Xuân Hiếu  &  Minh Anh
        </Text>
        <Text position={[0, 2.46, 0.1]} fontSize={0.2} color="#7c5618" anchorX="center" anchorY="middle">
          LỄ THÀNH HÔN  •  20 . 12 . 2026
        </Text>
      </group>

      <mesh position={[0, STAGE_DECK_Y + 0.45, -1.15]} receiveShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[5.5, 0.9, 0.96]} />
        <meshStandardMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          roughnessMap={carraraRoughnessMap}
          color="#f7f1e6"
          roughness={0.78}
          wireframe={wireframe}
        />
      </mesh>

      {/* 4. TWIN OUTER PANORAMA WEDDING LED SCREENS */}
      {[
        { x: -17.6, tex: leftWingTex, rotY: 0.12, title: "Màn Hình Panorama Cánh Trái • Click mở Album Ảnh HD" },
        { x: 17.6, tex: rightWingTex, rotY: -0.12, title: "Màn Hình Panorama Cánh Phải • Click mở Album Ảnh HD" },
      ].map((wing, wIdx) => (
        <group key={wIdx} position={[wing.x, STAGE_DECK_Y + 3.15, -1.45]} rotation-y={wing.rotY}>
          <mesh
            receiveShadow
            onClick={(e) => {
              if (e.delta > 6 || liveTourState.isDraggingLook) return;
              e.stopPropagation();
              openPhotoGalleryFromWing(wing.x);
            }}
            onPointerOver={(e) => {
              if (liveTourState.isDraggingLook) return;
              e.stopPropagation();
              useWeddingStore.getState().setHoveredLabel(wing.title);
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              useWeddingStore.getState().setHoveredLabel(null);
              document.body.style.cursor = "grab";
            }}
          >
            <boxGeometry args={[4.88, 3.28, 0.12]} />
            <meshStandardMaterial
              color="#e2be70"
              metalness={0.95}
              roughness={0.84}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              envMapIntensity={1.5}
            />
          </mesh>
          <mesh position={[0, 0, 0.07]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[4.58, 2.98]} />
            <meshStandardMaterial
              map={wing.tex}
              emissiveMap={wing.tex}
              emissive="#fffbf0"
              emissiveIntensity={0.28}
              roughness={0.24}
              metalness={0.02}
            />
          </mesh>
          <Text position={[0, 1.92, 0.08]} fontSize={0.22} color="#5c4318" anchorX="center" anchorY="middle">
            {wIdx === 0 ? "KHOẢNH KHẮC HẠNH PHÚC" : "TRĂM NĂM VIÊN MÃN"}
          </Text>
        </group>
      ))}

      {/* 5. LEFT SYMPHONY WING: IVORY-LACQUERED CONCERT GRAND PIANO */}
      <group position={[-12.0, STAGE_DECK_Y, 0.85]} rotation-y={0.38}>
        <mesh position={[0, 0.88, 0]} receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.15, 1.15, 0.28, 22]} />
          <meshPhysicalMaterial
            color="#f5f8fc"
            roughness={0.06}
            clearcoat={1}
            clearcoatRoughness={0.04}
            envMapIntensity={1.25}
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[0, 0.88, 0.55]} receiveShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[2.15, 0.28, 0.95]} />
          <meshPhysicalMaterial
            color="#f5f8fc"
            roughness={0.06}
            clearcoat={1}
            clearcoatRoughness={0.04}
            envMapIntensity={1.25}
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[0, 0.82, 1.08]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[1.95, 0.08, 0.26]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.18} />
        </mesh>
        <mesh position={[0.12, 1.48, 0.05]} rotation-z={0.46} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[2.05, 0.045, 1.75]} />
          <meshPhysicalMaterial
            color="#f3f8fc"
            roughness={0.06}
            clearcoat={1}
            clearcoatRoughness={0.04}
            envMapIntensity={1.3}
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[0.85, 1.22, 0.45]} rotation-z={-0.18} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.018, 0.018, 0.72, 8]} />
          <meshStandardMaterial
            color="#e5c178"
            metalness={0.96}
            roughness={0.88}
            roughnessMap={metalRoughnessMap}
            envMapIntensity={1.4}
          />
        </mesh>
        {[
          [-0.85, 0.82],
          [0.85, 0.82],
          [0, -0.88],
        ].map(([lx, lz], lIdx) => (
          <mesh key={lIdx} position={[lx, 0.38, lz]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.06, 0.04, 0.76, 10]} />
            <meshPhysicalMaterial color="#f5f8fc" roughness={0.1} clearcoat={0.9} />
          </mesh>
        ))}
        <mesh position={[0, 0.48, 1.55]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.95, 0.12, 0.42]} />
          <meshPhysicalMaterial color="#9ccbf8" roughness={0.38} sheen={0.6} sheenColor="#ffffff" />
        </mesh>
      </group>

      {/* 6. RIGHT SYMPHONY WING: CLASSICAL ROYAL CONCERT HARP */}
      <group position={[12.0, STAGE_DECK_Y, 0.85]} rotation-y={-0.38}>
        <mesh position={[0, 0.16, 0]} receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.62, 0.72, 0.32, 18]} />
          <meshStandardMaterial
            map={carraraMarbleMap}
            normalMap={carraraNormalMap}
            roughnessMap={carraraRoughnessMap}
            color="#f4f1ea"
            roughness={1.0}
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[-0.38, 1.32, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.055, 0.065, 2.15, 12]} />
          <meshStandardMaterial
            color="#e5c178"
            metalness={0.96}
            roughness={0.88}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.45}
          />
        </mesh>
        <mesh position={[0.24, 1.18, 0]} rotation-z={0.42} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.22, 2.05, 0.28]} />
          <meshPhysicalMaterial color="#f5f8fc" roughness={0.1} clearcoat={0.95} wireframe={wireframe} />
        </mesh>
        <mesh position={[0.02, 2.22, 0]} rotation-z={-0.25} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[1.05, 0.12, 0.1]} />
          <meshStandardMaterial
            color="#e5c178"
            metalness={0.96}
            roughness={0.88}
            roughnessMap={metalRoughnessMap}
            envMapIntensity={1.4}
          />
        </mesh>
        <mesh position={[-0.08, 1.35, 0]} rotation-z={0.2} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[0.55, 1.65]} />
          <meshBasicMaterial color="#e0f2fe" transparent opacity={0.55} side={THREE.DoubleSide} wireframe />
        </mesh>
      </group>

      {/* Far Outer Palace Marble Urn Pedestals */}
      {[-22.6, 22.6].map((ux, uIdx) => (
        <group key={uIdx} position={[ux, STAGE_DECK_Y, 0.6]}>
          <mesh position={[0, 0.75, 0]} receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[1.18, 1.5, 1.18]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              roughnessMap={carraraRoughnessMap}
              color="#f4f1ea"
              roughness={1.0}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, 1.62, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.54, 0.28, 0.46, 18]} />
            <meshStandardMaterial
              color="#e2be70"
              metalness={0.95}
              roughness={0.84}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              envMapIntensity={1.5}
            />
          </mesh>
        </group>
      ))}

      {/* 7. LEFT CEREMONY WING: 55-GLASS LEAD-CRYSTAL CHAMPAGNE TOWER */}
      <group position={[-6.8, STAGE_DECK_Y, 1.15]}>
        <mesh
          position={[0, 1.45, 0]}
          onClick={(e) => {
            if (e.delta > 6 || liveTourState.isDraggingLook) return;
            e.stopPropagation();
            const s = useWeddingStore.getState();
            s.triggerSparkleBurst();
            playCelebrationChime(s.soundEnabled);
            s.openHotspotModal(
              { kind: "champagne_tower" },
              { standPos: champagneHs.cameraStandPos, lookAt: champagneHs.lookAtTarget },
            );
          }}
          onPointerOver={(e) => {
            if (liveTourState.isDraggingLook) return;
            e.stopPropagation();
            useWeddingStore.getState().setHoveredLabel(
              "Tháp Rượu Champagne 5 Tầng (55 Ly Pha Lê) • Click xem nghi thức rót rượu",
            );
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            useWeddingStore.getState().setHoveredLabel(null);
            document.body.style.cursor = "grab";
          }}
        >
          <cylinderGeometry args={[1.28, 1.28, 2.9, 10]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        <mesh position={[0, 0.58, 0]} receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.16, 1.26, 1.16, 26]} />
          <meshPhysicalMaterial
            map={pleatedSilkMap}
            normalMap={pleatedSilkNormalMap}
            normalScale={[0.45, 0.45]}
            color="#f5f8fc"
            roughness={0.44}
            sheen={0.55}
            sheenColor="#ffffff"
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[0, 1.17, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.18, 1.18, 0.05, 26]} />
          <meshStandardMaterial
            color="#e6ecf2"
            metalness={0.96}
            roughness={0.86}
            roughnessMap={metalRoughnessMap}
            envMapIntensity={1.4}
          />
        </mesh>
        <mesh position={[0, 1.22, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.84, 0.88, 0.07, 26]} />
          <meshPhysicalMaterial
            color="#d6eeff"
            emissive="#5cb8f6"
            emissiveIntensity={0.28}
            roughness={0.05}
            ior={1.52}
            clearcoat={1}
          />
        </mesh>

        <instancedMesh ref={footInstRef} args={[geo.foot, undefined, 55]} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <meshPhysicalMaterial
            color="#f0f9ff"
            roughness={0.04}
            metalness={0.0}
            ior={1.55}
            clearcoat={1}
            envMapIntensity={1.75}
            transparent
            opacity={0.62}
          />
        </instancedMesh>
        <instancedMesh ref={stemInstRef} args={[geo.stem, undefined, 55]} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <meshPhysicalMaterial
            color="#f0f9ff"
            roughness={0.04}
            metalness={0.0}
            ior={1.55}
            clearcoat={1}
            envMapIntensity={1.75}
            transparent
            opacity={0.65}
          />
        </instancedMesh>
        <instancedMesh ref={bowlInstRef} args={[geo.bowl, undefined, 55]} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <meshPhysicalMaterial
            color="#f2faff"
            roughness={0.03}
            metalness={0.0}
            ior={1.55}
            clearcoat={1}
            specularIntensity={1.0}
            envMapIntensity={1.8}
            transparent
            opacity={0.52}
            side={THREE.DoubleSide}
            wireframe={wireframe}
          />
        </instancedMesh>
        <instancedMesh
          ref={liquidInstRef}
          args={[geo.liquid, undefined, 55]}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        >
          <meshPhysicalMaterial
            color="#f8d872"
            emissive="#d99b26"
            emissiveIntensity={0.22}
            roughness={0.06}
            ior={1.34}
            transparent
            opacity={0.86}
          />
        </instancedMesh>

        <mesh position={[0.1, 2.55, 0]} rotation-z={0.22} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.016, 0.01, 0.38, 8]} />
          <meshPhysicalMaterial color="#fde68a" roughness={0.05} ior={1.34} transparent opacity={0.85} />
        </mesh>
        <group position={[0.34, 2.82, 0]} rotation-z={1.12}>
          <mesh raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.082, 0.082, 0.36, 14]} />
            <meshPhysicalMaterial
              color="#143328"
              roughness={0.08}
              metalness={0.05}
              clearcoat={1}
              envMapIntensity={1.5}
            />
          </mesh>
          <mesh position={[0, -0.26, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.028, 0.075, 0.19, 14]} />
            <meshStandardMaterial
              color="#e6c37a"
              metalness={0.96}
              roughness={0.86}
              roughnessMap={metalRoughnessMap}
              envMapIntensity={1.45}
            />
          </mesh>
        </group>

        <group ref={bubblesRef}>
          {Array.from({ length: 10 }).map((_, bIdx) => {
            const ang = (bIdx * Math.PI * 2) / 10;
            const r = 0.16 + (bIdx % 3) * 0.2;
            return (
              <mesh key={bIdx} position={[Math.cos(ang) * r, 1.7, Math.sin(ang) * r]} raycast={NOOP_RAYCAST}>
                <sphereGeometry args={[0.024, 6, 6]} />
                <meshPhysicalMaterial color="#fef3c7" roughness={0.04} clearcoat={1} />
              </mesh>
            );
          })}
        </group>
      </group>

      {/* 8. RIGHT CEREMONY WING: 5-TIER PEARL & HYDRANGEA WEDDING CAKE */}
      <group position={[6.8, STAGE_DECK_Y, 1.15]}>
        <mesh
          position={[0, 1.5, 0]}
          onClick={(e) => {
            if (e.delta > 6 || liveTourState.isDraggingLook) return;
            e.stopPropagation();
            const s = useWeddingStore.getState();
            s.triggerSparkleBurst();
            playCelebrationChime(s.soundEnabled);
            s.openHotspotModal(
              { kind: "wedding_cake" },
              { standPos: cakeHs.cameraStandPos, lookAt: cakeHs.lookAtTarget },
            );
          }}
          onPointerOver={(e) => {
            if (liveTourState.isDraggingLook) return;
            e.stopPropagation();
            useWeddingStore.getState().setHoveredLabel(
              "Tháp Bánh Cưới 5 Tầng • Click xem ý nghĩa & Tung pháo sáng chúc mừng",
            );
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            useWeddingStore.getState().setHoveredLabel(null);
            document.body.style.cursor = "grab";
          }}
        >
          <cylinderGeometry args={[1.28, 1.28, 3.0, 10]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        <mesh position={[0, 0.58, 0]} receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.16, 1.26, 1.16, 26]} />
          <meshPhysicalMaterial
            map={pleatedSilkMap}
            normalMap={pleatedSilkNormalMap}
            normalScale={[0.45, 0.45]}
            color="#f5f8fc"
            roughness={0.44}
            sheen={0.55}
            sheenColor="#ffffff"
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[0, 1.17, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.18, 1.18, 0.05, 26]} />
          <meshStandardMaterial
            color="#e6ecf2"
            metalness={0.96}
            roughness={0.86}
            roughnessMap={metalRoughnessMap}
            envMapIntensity={1.4}
          />
        </mesh>
        <mesh position={[0, 1.23, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.76, 0.68, 0.09, 24]} />
          <meshStandardMaterial
            color="#e6ecf2"
            metalness={0.96}
            roughness={0.85}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.45}
          />
        </mesh>

        {CAKE_TIERS.map((tier, idx) => (
          <group key={idx}>
            <mesh position={[0, tier.y, 0]} receiveShadow raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[tier.radius, tier.radius, tier.height, 26]} />
              <meshPhysicalMaterial
                color="#f7f9fd"
                roughness={0.34}
                sheen={0.48}
                sheenRoughness={0.52}
                sheenColor="#ffffff"
                clearcoat={0.28}
                clearcoatRoughness={0.22}
                wireframe={wireframe}
              />
            </mesh>
            <mesh position={[0, tier.y - tier.height / 2 + 0.026, 0]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[tier.radius + 0.012, tier.radius + 0.012, 0.044, 26]} />
              <meshPhysicalMaterial color="#8dc2fa" roughness={0.32} sheen={0.65} sheenColor="#ffffff" />
            </mesh>
          </group>
        ))}
      </group>

      {/* 9. INTERACTIVE STAGE HOTSPOT BEACONS */}
      <HotspotMarker3D
        position={[-17.6, STAGE_DECK_Y + 5.35, -1.35]}
        label="Màn Hình Panorama Trái"
        badgeText="XEM ALBUM ẢNH HD"
        accentColor="#38bdf8"
        scale={1.06}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "photo_gallery" },
            { standPos: galleryHs.cameraStandPos, lookAt: galleryHs.lookAtTarget },
          )
        }
      />
      <HotspotMarker3D
        position={[-6.8, STAGE_DECK_Y + 3.45, 1.15]}
        label="Tháp Rượu Champagne 55 Ly"
        badgeText="NGHI THỨC RÓT RƯỢU"
        accentColor="#f59e0b"
        scale={1.14}
        onActivate={() => {
          const s = useWeddingStore.getState();
          s.triggerSparkleBurst();
          playCelebrationChime(s.soundEnabled);
          s.openHotspotModal(
            { kind: "champagne_tower" },
            { standPos: champagneHs.cameraStandPos, lookAt: champagneHs.lookAtTarget },
          );
        }}
      />
      <HotspotMarker3D
        position={[0, STAGE_DECK_Y + 6.95, -1.45]}
        label="Đại Lễ Đường • Gửi Lời Chúc"
        badgeText="GIA ĐÌNH • SỔ LƯU BÚT RSVP"
        accentColor="#0284c7"
        scale={1.26}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "couple_stage" },
            { standPos: coupleHs.cameraStandPos, lookAt: coupleHs.lookAtTarget },
          )
        }
      />
      <HotspotMarker3D
        position={[6.8, STAGE_DECK_Y + 3.55, 1.15]}
        label="Tháp Bánh Cưới 5 Tầng"
        badgeText="CLICK CHÚC PHÚC"
        accentColor="#38bdf8"
        scale={1.14}
        onActivate={() => {
          const s = useWeddingStore.getState();
          s.triggerSparkleBurst();
          playCelebrationChime(s.soundEnabled);
          s.openHotspotModal(
            { kind: "wedding_cake" },
            { standPos: cakeHs.cameraStandPos, lookAt: cakeHs.lookAtTarget },
          );
        }}
      />
      <HotspotMarker3D
        position={[17.6, STAGE_DECK_Y + 5.35, -1.35]}
        label="Màn Hình Panorama Phải"
        badgeText="XEM ALBUM ẢNH HD"
        accentColor="#38bdf8"
        scale={1.06}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "photo_gallery" },
            { standPos: galleryHs.cameraStandPos, lookAt: galleryHs.lookAtTarget },
          )
        }
      />
    </group>
  );
}
