"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playCelebrationChime, playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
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
  { x: -22.6, w: 3.8, h: 6.4, tone: "#e8f4ff" },
  { x: -17.6, w: 5.8, h: 7.5, tone: "#e0f2fe" },
  { x: -12.0, w: 4.4, h: 7.9, tone: "#e8f4ff" },
  { x: -6.8,  w: 4.8, h: 8.6, tone: "#dbeafe" },
  { x: 0,     w: 8.2, h: 9.8, tone: "#d4ebff" },
  { x: 6.8,   w: 4.8, h: 8.6, tone: "#dbeafe" },
  { x: 12.0,  w: 4.4, h: 7.9, tone: "#e8f4ff" },
  { x: 17.6,  w: 5.8, h: 7.5, tone: "#e0f2fe" },
  { x: 22.6,  w: 3.8, h: 6.4, tone: "#e8f4ff" },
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
  const floralBlueInstRef = useRef<THREE.InstancedMesh>(null);
  const floralWhiteInstRef = useRef<THREE.InstancedMesh>(null);
  const candleGlowInstRef = useRef<THREE.InstancedMesh>(null);

  const [coupleStageTex, leftWingTex, rightWingTex] = useTexture([
    "/assets/07-couple-portrait-sample.jpg",
    "/assets/05-mirror-aisle-and-stage.jpg",
    "/assets/01-arch-gate-pastel-blue.jpg",
  ]);

  const {
    hydrangeaBlueMap,
    whiteRoseBabyMap,
    floralBumpMap,
    carraraMarbleMap,
    pleatedSilkMap,
    pleatedSilkBumpMap,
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

  const { columnTransforms, blueFlorals, whiteFlorals, candleGlows } = useMemo(() => {
    const cols: { x: number; y: number; z: number; sy: number }[] = [];
    const blues: { x: number; y: number; z: number; s: number }[] = [];
    const whites: { x: number; y: number; z: number; s: number }[] = [];
    const candles: { x: number; y: number; z: number; s: number }[] = [];

    // 1. 18 Cathedral Backdrop Columns + Multi-Layered Hydrangea/Rose Arch Crowns
    PALACE_BAYS.forEach((bay, bIdx) => {
      const isCenter = bIdx === 4;
      [-bay.w / 2, bay.w / 2].forEach((dx) => {
        cols.push({
          x: bay.x + dx,
          y: STAGE_DECK_Y + bay.h / 2,
          z: -2.1,
          sy: bay.h,
        });
      });

      const crownCount = isCenter ? 11 : 7;
      for (let i = 0; i < crownCount; i++) {
        const ratio = (i / (crownCount - 1)) * 2 - 1;
        const fx = bay.x + ratio * (bay.w * 0.52);
        const archLift = (1 - ratio * ratio) * (isCenter ? 1.05 : 0.62);
        const fy = STAGE_DECK_Y + bay.h + archLift;
        const item = { x: fx, y: fy, z: -1.82, s: isCenter ? 0.72 : 0.52 };
        if ((i + bIdx) % 2 === 0) blues.push(item);
        else whites.push(item);
      }
    });

    // 2. Center Ceremony Altar Garland right under the Couple Screen
    for (let ax = -2.6; ax <= 2.6; ax += 0.65) {
      const item = { x: ax, y: STAGE_DECK_Y + 0.96, z: -0.78, s: 0.42 };
      if (Math.round(ax * 2) % 2 === 0) blues.push(item);
      else whites.push(item);
    }

    // 3. Lush 42m Front-Stage Hydrangea & White Rose Hedge + Pillar Candles
    for (let hx = -21.0; hx <= 21.0; hx += 0.95) {
      if (Math.abs(hx) < 3.6) continue;
      const isBlue = Math.round(hx * 2) % 2 === 0;
      const item = { x: hx, y: STAGE_DECK_Y + 0.25, z: 2.58, s: 0.46 };
      if (isBlue) blues.push(item);
      else whites.push(item);

      if (Math.round(hx) % 3 === 0) {
        candles.push({ x: hx, y: STAGE_DECK_Y + 0.42, z: 2.82, s: 1 });
      }
    }

    // 4. Floral Wreaths around Champagne Tower (-6.8) & Wedding Cake (+6.8)
    [-6.8, 6.8].forEach((tx) => {
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI * 2) / 10;
        const item = {
          x: tx + Math.cos(a) * 0.96,
          y: STAGE_DECK_Y + 1.22,
          z: 1.15 + Math.sin(a) * 0.96,
          s: 0.16,
        };
        if (k % 2 === 0) blues.push(item);
        else whites.push(item);
      }
    });

    // 5. Outer Urn Cascades & Symphony Wing Bouquets
    [-22.6, -12.0, 12.0, 22.6].forEach((wx, wIdx) => {
      const baseY = Math.abs(wx) > 20 ? STAGE_DECK_Y + 1.92 : STAGE_DECK_Y + 0.34;
      const wz = Math.abs(wx) > 20 ? 0.6 : 1.15;
      blues.push({ x: wx - 0.48, y: baseY, z: wz, s: 0.6 });
      whites.push({ x: wx + 0.48, y: baseY + 0.14, z: wz + 0.18, s: 0.56 });
      if (wIdx % 2 === 0) blues.push({ x: wx, y: baseY + 0.4, z: wz - 0.08, s: 0.68 });
      else whites.push({ x: wx, y: baseY + 0.4, z: wz - 0.08, s: 0.68 });
    });

    // 6. 5-Arm Crystal Candelabra Flame Bulbs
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
      blueFlorals: blues,
      whiteFlorals: whites,
      candleGlows: candles,
    };
  }, []);

  const geo = useMemo(
    () => ({
      foot: new THREE.CylinderGeometry(0.058, 0.064, 0.011, 10),
      stem: new THREE.CylinderGeometry(0.01, 0.012, 0.115, 8),
      bowl: new THREE.CylinderGeometry(0.092, 0.03, 0.086, 12, 1, true),
      liquid: new THREE.CylinderGeometry(0.08, 0.026, 0.058, 12),
      archCol: new THREE.CylinderGeometry(0.24, 0.28, 1.0, 16),
      floralPuff: new THREE.SphereGeometry(1.0, 14, 12),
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

    blueFlorals.forEach((f, idx) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, idx * 0.75, 0);
      dummy.scale.set(f.s * 1.08, f.s * 0.86, f.s);
      dummy.updateMatrix();
      floralBlueInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    whiteFlorals.forEach((f, idx) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, idx * 0.65, 0);
      dummy.scale.set(f.s * 1.08, f.s * 0.86, f.s);
      dummy.updateMatrix();
      floralWhiteInstRef.current?.setMatrixAt(idx, dummy.matrix);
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
      floralBlueInstRef.current,
      floralWhiteInstRef.current,
      candleGlowInstRef.current,
    ].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [champagneGlasses, columnTransforms, blueFlorals, whiteFlorals, candleGlows]);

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
      {/* ===================================================================== */}
      {/* 1. ELEVATED 4-STEP ITALIAN CALACATTA MARBLE STAGE (48m x 1.36m!)      */}
      {/* ===================================================================== */}
      {[
        { w: 48.0, d: 9.2, h: 0.34, y: 0.17, z: 1.9, color: "#f9fcff" },
        { w: 45.2, d: 8.1, h: 0.34, y: 0.51, z: 1.35, color: "#ffffff" },
        { w: 42.4, d: 7.0, h: 0.34, y: 0.85, z: 0.8, color: "#f6fbff" },
        { w: 39.6, d: 5.9, h: 0.34, y: 1.19, z: 0.25, color: "#ffffff" },
      ].map((step, sIdx) => (
        <group key={sIdx}>
          <mesh position={[0, step.y, step.z]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[step.w, step.h, step.d]} />
            <meshPhysicalMaterial
              map={carraraMarbleMap}
              color={step.color}
              roughness={0.14}
              clearcoat={0.8}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, step.y + step.h * 0.42, step.z + step.d / 2 + 0.015]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[step.w - 0.4, 0.06]} />
            <meshBasicMaterial color="#7dd3fc" />
          </mesh>
        </group>
      ))}

      {/* Central Semi-Circular Starlight Ceremony Apron */}
      <mesh position={[0, 0.68, 2.35]} raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[4.6, 5.4, STAGE_DECK_Y, 32]} />
        <meshPhysicalMaterial
          map={carraraMarbleMap}
          color="#ffffff"
          roughness={0.12}
          clearcoat={0.9}
          wireframe={wireframe}
        />
      </mesh>
      <mesh position={[0, STAGE_DECK_Y + 0.014, 2.35]} rotation-x={-Math.PI / 2} raycast={NOOP_RAYCAST}>
        <ringGeometry args={[4.25, 4.54, 40]} />
        <meshBasicMaterial color="#7dd3fc" side={THREE.DoubleSide} />
      </mesh>

      {/* ===================================================================== */}
      {/* 2. 9-BAY PLEATED SILK CATHEDRAL PALACE BACKDROP (48m Wide x 11.2m!)   */}
      {/* ===================================================================== */}
      {PALACE_BAYS.map((bay, idx) => (
        <group key={idx} position={[bay.x, STAGE_DECK_Y, -2.18]}>
          <mesh position={[0, bay.h / 2, 0]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[bay.w, bay.h]} />
            <meshStandardMaterial
              map={pleatedSilkMap}
              bumpMap={pleatedSilkBumpMap}
              bumpScale={0.025}
              color={bay.tone}
              roughness={0.38}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, bay.h, 0.02]} raycast={NOOP_RAYCAST}>
            <circleGeometry args={[bay.w / 2, 24, 0, Math.PI]} />
            <meshStandardMaterial
              map={pleatedSilkMap}
              color={idx === 4 ? "#bae6fd" : "#dff1ff"}
              roughness={0.36}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, bay.h + 0.06, 0.1]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[bay.w + 0.55, 0.24, 0.36]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              color="#ffffff"
              roughness={0.22}
              wireframe={wireframe}
            />
          </mesh>
        </group>
      ))}

      {/* Batched Marble Columns + Textured Hydrangea & Rose Crowns + Stage Candles */}
      <instancedMesh
        ref={archColInstRef}
        args={[geo.archCol, undefined, columnTransforms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={carraraMarbleMap}
          color="#ffffff"
          roughness={0.22}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={floralBlueInstRef}
        args={[geo.floralPuff, undefined, blueFlorals.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={hydrangeaBlueMap}
          bumpMap={floralBumpMap}
          bumpScale={0.045}
          color="#e4f4ff"
          roughness={0.56}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={floralWhiteInstRef}
        args={[geo.floralPuff, undefined, whiteFlorals.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={whiteRoseBabyMap}
          bumpMap={floralBumpMap}
          bumpScale={0.045}
          color="#ffffff"
          roughness={0.56}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={candleGlowInstRef}
        args={[geo.candleBulb, undefined, candleGlows.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#fffbeb" emissive="#fde68a" emissiveIntensity={0.88} roughness={0.2} />
      </instancedMesh>

      {/* 8 Tall Silver-Crystal 5-Arm Candelabras */}
      {CANDELABRA_X_LIST.map((cx, cIdx) => (
        <group key={cIdx} position={[cx, STAGE_DECK_Y, -0.65]}>
          <mesh position={[0, 1.2, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.045, 0.18, 2.4, 10]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.18} />
          </mesh>
          <mesh position={[0, 2.25, 0]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.64, 0.04, 0.04]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.18} />
          </mesh>
        </group>
      ))}

      {/* 4 Grand Hanging Crystal Sky Chandeliers */}
      {CHANDELIER_X_LIST.map((chX, chIdx) => (
        <group key={chIdx} position={[chX, 9.85, 0.4]}>
          <mesh position={[0, 1.45, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.025, 0.025, 2.9, 8]} />
            <meshBasicMaterial color="#cbd5e1" />
          </mesh>
          {[
            { r: 1.38, y: 0, h: 0.4 },
            { r: 0.96, y: -0.44, h: 0.36 },
            { r: 0.54, y: -0.84, h: 0.32 },
          ].map((tier, tIdx) => (
            <mesh key={tIdx} position={[0, tier.y, 0]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[tier.r, tier.r * 0.88, tier.h, 24, 1, true]} />
              <meshStandardMaterial
                color="#f0f9ff"
                emissive="#7dd3fc"
                emissiveIntensity={0.72}
                transparent
                opacity={0.86}
                side={THREE.DoubleSide}
                wireframe={wireframe}
              />
            </mesh>
          ))}
          <mesh position={[0, -1.16, 0]} raycast={NOOP_RAYCAST}>
            <octahedronGeometry args={[0.26, 0]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      ))}

      {/* ===================================================================== */}
      {/* 3. CENTER CATHEDRAL CROWN CREST + GIANT COUPLE PORTRAIT & ALTAR       */}
      {/* ===================================================================== */}
      <group position={[0, STAGE_DECK_Y + 9.25, -1.75]}>
        <mesh raycast={NOOP_RAYCAST}>
          <torusGeometry args={[1.08, 0.065, 14, 40]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.16} />
        </mesh>
        <mesh rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.02, 1.02, 0.05, 32]} />
          <meshBasicMaterial color="#f0f9ff" />
        </mesh>
        <Text fontSize={0.58} color="#1e3a5f" anchorX="center" anchorY="middle" position={[0, 0, 0.04]}>
          H & M
        </Text>
      </group>

      <group position={[0, STAGE_DECK_Y + 3.55, -1.65]}>
        <mesh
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
          <meshStandardMaterial color="#e2e8f0" metalness={0.55} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0, 0.08]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[6.58, 4.14]} />
          <meshBasicMaterial map={coupleStageTex} />
        </mesh>
        <Text position={[0, 2.76, 0.1]} fontSize={0.48} color="#1e3a5f" anchorX="center" anchorY="middle">
          Xuân Hiếu  &  Minh Anh
        </Text>
        <Text position={[0, 2.28, 0.1]} fontSize={0.18} color="#0284c7" anchorX="center" anchorY="middle">
          LỄ THÀNH HÔN  •  20 . 12 . 2026
        </Text>
      </group>

      <mesh position={[0, STAGE_DECK_Y + 0.45, -1.15]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[5.5, 0.9, 0.96]} />
        <meshStandardMaterial
          map={carraraMarbleMap}
          color="#ffffff"
          roughness={0.2}
          wireframe={wireframe}
        />
      </mesh>

      {/* ===================================================================== */}
      {/* 4. TWIN OUTER PANORAMA WEDDING SCREENS (x = ±17.6m)                   */}
      {/* ===================================================================== */}
      {[
        { x: -17.6, tex: leftWingTex, rotY: 0.12, title: "Màn Hình Panorama Cánh Trái • Click mở Album Ảnh HD" },
        { x: 17.6, tex: rightWingTex, rotY: -0.12, title: "Màn Hình Panorama Cánh Phải • Click mở Album Ảnh HD" },
      ].map((wing, wIdx) => (
        <group key={wIdx} position={[wing.x, STAGE_DECK_Y + 3.15, -1.45]} rotation-y={wing.rotY}>
          <mesh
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
            <meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0, 0.07]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[4.58, 2.98]} />
            <meshBasicMaterial map={wing.tex} />
          </mesh>
          <Text position={[0, 1.92, 0.08]} fontSize={0.22} color="#1e3a5f" anchorX="center" anchorY="middle">
            {wIdx === 0 ? "KHOẢNH KHẮC HẠNH PHÚC" : "TRĂM NĂM VIÊN MÃN"}
          </Text>
        </group>
      ))}

      {/* ===================================================================== */}
      {/* 5. LEFT SYMPHONY WING: PURE-WHITE CONCERT GRAND PIANO                 */}
      {/* ===================================================================== */}
      <group position={[-12.0, STAGE_DECK_Y, 0.85]} rotation-y={0.38}>
        <mesh position={[0, 0.88, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.15, 1.15, 0.28, 22]} />
          <meshPhysicalMaterial color="#ffffff" roughness={0.08} clearcoat={1} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 0.88, 0.55]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[2.15, 0.28, 0.95]} />
          <meshPhysicalMaterial color="#ffffff" roughness={0.08} clearcoat={1} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 0.82, 1.08]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[1.95, 0.08, 0.26]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.18} />
        </mesh>
        <mesh position={[0.12, 1.48, 0.05]} rotation-z={0.46} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[2.05, 0.045, 1.75]} />
          <meshPhysicalMaterial color="#f5fbff" roughness={0.08} clearcoat={1} wireframe={wireframe} />
        </mesh>
        <mesh position={[0.85, 1.22, 0.45]} rotation-z={-0.18} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.018, 0.018, 0.72, 8]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.18} />
        </mesh>
        {[
          [-0.85, 0.82],
          [0.85, 0.82],
          [0, -0.88],
        ].map(([lx, lz], lIdx) => (
          <mesh key={lIdx} position={[lx, 0.38, lz]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.06, 0.04, 0.76, 10]} />
            <meshStandardMaterial color="#ffffff" roughness={0.2} />
          </mesh>
        ))}
        <mesh position={[0, 0.48, 1.55]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.95, 0.12, 0.42]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.32} />
        </mesh>
      </group>

      {/* ===================================================================== */}
      {/* 6. RIGHT SYMPHONY WING: CLASSICAL ROYAL CONCERT HARP                  */}
      {/* ===================================================================== */}
      <group position={[12.0, STAGE_DECK_Y, 0.85]} rotation-y={-0.38}>
        <mesh position={[0, 0.16, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.62, 0.72, 0.32, 18]} />
          <meshStandardMaterial map={carraraMarbleMap} color="#ffffff" roughness={0.2} wireframe={wireframe} />
        </mesh>
        <mesh position={[-0.38, 1.32, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.055, 0.065, 2.15, 12]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.75} roughness={0.18} />
        </mesh>
        <mesh position={[0.24, 1.18, 0]} rotation-z={0.42} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.22, 2.05, 0.28]} />
          <meshPhysicalMaterial color="#ffffff" roughness={0.12} clearcoat={0.9} wireframe={wireframe} />
        </mesh>
        <mesh position={[0.02, 2.22, 0]} rotation-z={-0.25} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[1.05, 0.12, 0.1]} />
          <meshStandardMaterial color="#bae6fd" metalness={0.6} roughness={0.2} />
        </mesh>
        <mesh position={[-0.08, 1.35, 0]} rotation-z={0.2} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[0.55, 1.65]} />
          <meshBasicMaterial color="#e0f2fe" transparent opacity={0.58} side={THREE.DoubleSide} wireframe />
        </mesh>
      </group>

      {/* Far Outer Palace Marble Urn Pedestals */}
      {[-22.6, 22.6].map((ux, uIdx) => (
        <group key={uIdx} position={[ux, STAGE_DECK_Y, 0.6]}>
          <mesh position={[0, 0.75, 0]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[1.18, 1.5, 1.18]} />
            <meshStandardMaterial map={carraraMarbleMap} color="#ffffff" roughness={0.22} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, 1.62, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.54, 0.28, 0.46, 18]} />
            <meshStandardMaterial color="#e0f2fe" metalness={0.35} roughness={0.25} />
          </mesh>
        </group>
      ))}

      {/* ===================================================================== */}
      {/* 7. LEFT CEREMONY WING: 55-GLASS CRYSTAL CHAMPAGNE TOWER               */}
      {/* ===================================================================== */}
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

        <mesh position={[0, 0.58, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.16, 1.26, 1.16, 26]} />
          <meshStandardMaterial
            map={pleatedSilkMap}
            bumpMap={pleatedSilkBumpMap}
            bumpScale={0.025}
            color="#ffffff"
            roughness={0.34}
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[0, 1.17, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.18, 1.18, 0.05, 26]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.3} metalness={0.2} />
        </mesh>
        <mesh position={[0, 1.22, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.84, 0.88, 0.07, 26]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive="#7dd3fc"
            emissiveIntensity={0.55}
            metalness={0.75}
            roughness={0.12}
          />
        </mesh>

        <instancedMesh ref={footInstRef} args={[geo.foot, undefined, 55]} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial color="#e2e8f0" metalness={0.6} roughness={0.1} />
        </instancedMesh>
        <instancedMesh ref={stemInstRef} args={[geo.stem, undefined, 55]} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial color="#f0f9ff" metalness={0.55} roughness={0.08} />
        </instancedMesh>
        <instancedMesh ref={bowlInstRef} args={[geo.bowl, undefined, 55]} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial
            color="#e0f2fe"
            roughness={0.06}
            metalness={0.3}
            transparent
            opacity={0.72}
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
          <meshStandardMaterial
            color="#fde68a"
            emissive="#fbbf24"
            emissiveIntensity={0.38}
            roughness={0.12}
            transparent
            opacity={0.88}
          />
        </instancedMesh>

        <mesh position={[0.1, 2.55, 0]} rotation-z={0.22} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.016, 0.01, 0.38, 8]} />
          <meshBasicMaterial color="#fde68a" transparent opacity={0.88} />
        </mesh>
        <group position={[0.34, 2.82, 0]} rotation-z={1.12}>
          <mesh raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.082, 0.082, 0.36, 12]} />
            <meshStandardMaterial color="#1e3a5f" metalness={0.5} roughness={0.2} />
          </mesh>
          <mesh position={[0, -0.26, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.028, 0.075, 0.19, 12]} />
            <meshStandardMaterial color="#bae6fd" metalness={0.8} roughness={0.15} />
          </mesh>
        </group>

        <group ref={bubblesRef}>
          {Array.from({ length: 10 }).map((_, bIdx) => {
            const ang = (bIdx * Math.PI * 2) / 10;
            const r = 0.16 + (bIdx % 3) * 0.2;
            return (
              <mesh key={bIdx} position={[Math.cos(ang) * r, 1.7, Math.sin(ang) * r]} raycast={NOOP_RAYCAST}>
                <sphereGeometry args={[0.024, 6, 6]} />
                <meshBasicMaterial color="#fef3c7" />
              </mesh>
            );
          })}
        </group>
      </group>

      {/* ===================================================================== */}
      {/* 8. RIGHT CEREMONY WING: 5-TIER PEARL & HYDRANGEA WEDDING CAKE         */}
      {/* ===================================================================== */}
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

        <mesh position={[0, 0.58, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.16, 1.26, 1.16, 26]} />
          <meshStandardMaterial
            map={pleatedSilkMap}
            bumpMap={pleatedSilkBumpMap}
            bumpScale={0.025}
            color="#ffffff"
            roughness={0.34}
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[0, 1.17, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.18, 1.18, 0.05, 26]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.3} metalness={0.2} />
        </mesh>
        <mesh position={[0, 1.23, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.76, 0.68, 0.09, 24]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.16} />
        </mesh>

        {CAKE_TIERS.map((tier, idx) => {
          const flowerAng = idx * 0.95;
          return (
            <group key={idx}>
              <mesh position={[0, tier.y, 0]} raycast={NOOP_RAYCAST}>
                <cylinderGeometry args={[tier.radius, tier.radius, tier.height, 26]} />
                <meshPhysicalMaterial
                  color="#ffffff"
                  roughness={0.2}
                  clearcoat={0.55}
                  wireframe={wireframe}
                />
              </mesh>
              <mesh position={[0, tier.y - tier.height / 2 + 0.026, 0]} raycast={NOOP_RAYCAST}>
                <cylinderGeometry args={[tier.radius + 0.012, tier.radius + 0.012, 0.044, 26]} />
                <meshStandardMaterial color="#93c5fd" roughness={0.28} metalness={0.15} />
              </mesh>
              <mesh
                position={[
                  Math.cos(flowerAng) * tier.radius,
                  tier.y,
                  Math.sin(flowerAng) * tier.radius,
                ]}
                raycast={NOOP_RAYCAST}
              >
                <sphereGeometry args={[0.12, 10, 10]} />
                <meshStandardMaterial
                  map={idx % 2 === 0 ? hydrangeaBlueMap : whiteRoseBabyMap}
                  color="#ffffff"
                  roughness={0.5}
                />
              </mesh>
            </group>
          );
        })}

        <mesh position={[0, 2.94, 0]} raycast={NOOP_RAYCAST}>
          <sphereGeometry args={[0.19, 12, 12]} />
          <meshStandardMaterial map={hydrangeaBlueMap} color="#e4f4ff" roughness={0.5} />
        </mesh>
      </group>

      {/* ===================================================================== */}
      {/* 9. INTERACTIVE STAGE HOTSPOT BEACONS                                  */}
      {/* ===================================================================== */}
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
