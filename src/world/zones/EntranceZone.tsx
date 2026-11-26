"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import { DragonPhoenixGate } from "@/world/entrance/DragonPhoenixGate";
import { type FloralPlacement, LushFloralBatch } from "@/world/materials/LushFloralBatch";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface ZoneProps {
  wireframe: boolean;
}

const tmpGiftScale = new THREE.Vector3(1, 1, 1);
const NOOP_RAYCAST = () => null;

export function EntranceZone({ wireframe }: ZoneProps) {
  const giftHoveredRef = useRef(false);
  const giftBoxGroupRef = useRef<THREE.Group>(null);
  const giftBoxMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const [welcomeTex, coupleTex] = useTexture([
    "/assets/01b-welcome-sign-board.png",
    "/assets/07-couple-portrait-sample.jpg",
  ]);

  useEffect(() => {
    [welcomeTex, coupleTex].forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.needsUpdate = true;
    });
  }, [welcomeTex, coupleTex]);

  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    pleatedSilkMap,
    pleatedSilkNormalMap,
    metalRoughnessMap,
    metalNormalMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const propBouquets = useMemo<FloralPlacement[]>(() => {
    const bouquets: FloralPlacement[] = [];

    // 1. Subtle Forecourt Aisle Border Florals leading into the Entrance Terrace (behind reception props)
    [-3.55, 3.55].forEach((xSide) => {
      for (let wz = 2.7; wz <= 7.2; wz += 1.12) {
        bouquets.push({
          x: xSide,
          y: 0.38,
          z: wz,
          s: 0.52,
          ry: wz * 1.1,
        });
      }
    });

    // 2. Preserved Floral Garlands framing Welcome Board, Portrait Easel & Reception QR Table (base only)
    bouquets.push({ x: -4.15, y: 0.36, z: 1.42, s: 0.48 });
    bouquets.push({ x: -5.6, y: 0.38, z: 1.92, s: 0.52 });

    bouquets.push({ x: 3.18, y: 1.18, z: 1.56, s: 0.44 });
    bouquets.push({ x: 4.72, y: 1.16, z: 1.56, s: 0.42 });
    bouquets.push({ x: 3.35, y: 0.38, z: 2.02, s: 0.5 });
    bouquets.push({ x: 3.95, y: 0.36, z: 2.05, s: 0.52 });
    bouquets.push({ x: 4.55, y: 0.38, z: 2.02, s: 0.5 });

    return bouquets;
  }, []);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (giftBoxGroupRef.current) {
      const targetScale = giftHoveredRef.current ? 1.08 : 1.0;
      tmpGiftScale.setScalar(targetScale);
      giftBoxGroupRef.current.scale.lerp(tmpGiftScale, 1 - Math.exp(-8 * delta));
      giftBoxGroupRef.current.rotation.y = Math.sin(t * 1.2) * 0.06 - 0.35;
    }
    if (giftBoxMatRef.current) {
      giftBoxMatRef.current.emissiveIntensity = THREE.MathUtils.damp(
        giftBoxMatRef.current.emissiveIntensity,
        giftHoveredRef.current ? 0.38 : 0.06,
        8,
        delta,
      );
    }
  });

  const welcomeHs = HOTSPOTS.find((h) => h.id === "hs-welcome-arch")!;
  const galleryHs = HOTSPOTS.find((h) => h.id === "hs-photo-easel")!;
  const giftHs = HOTSPOTS.find((h) => h.id === "hs-gift-qr-box")!;

  return (
    <group position={[0, 0, 36.0]}>
      {/* Option B: Royal Palace Sculpted 3D Dragon & Phoenix Wedding Gate ("LỄ TÂN HÔN") */}
      <DragonPhoenixGate position={[0, 0, -0.18]} wireframe={wireframe} />

      {/* Preserved Reception Prop & Terrace Border Florals */}
      <LushFloralBatch items={propBouquets} wireframe={wireframe} withFairyLights castShadows />

      {/* Left 1: Brushed-Silver Welcome Sign Easel */}
      <group position={[-3.75, 0, 1.25]} rotation-y={0.26}>
        {[
          { pos: [-0.36, 1.05, -0.1] as [number, number, number], rz: -0.08, rx: 0 },
          { pos: [0.36, 1.05, -0.1] as [number, number, number], rz: 0.08, rx: 0 },
          { pos: [0, 1.02, -0.4] as [number, number, number], rz: 0, rx: 0.26 },
        ].map((leg, lIdx) => (
          <mesh
            key={lIdx}
            position={leg.pos}
            rotation-x={leg.rx}
            rotation-z={leg.rz}
            castShadow
            raycast={NOOP_RAYCAST}
          >
            <cylinderGeometry args={[0.028, 0.028, 2.15, 10]} />
            <meshStandardMaterial
              color="#e4eaf1"
              metalness={0.96}
              roughness={0.88}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              envMapIntensity={1.4}
            />
          </mesh>
        ))}
        <mesh
          position={[0, 1.42, 0]}
          castShadow
          receiveShadow
          onClick={(e) => {
            if (e.delta > 6 || liveTourState.isDraggingLook) return;
            e.stopPropagation();
            const s = useWeddingStore.getState();
            playClickChime(s.soundEnabled);
            s.openHotspotModal(
              { kind: "welcome_info" },
              { standPos: welcomeHs.cameraStandPos, lookAt: welcomeHs.lookAtTarget },
            );
          }}
          onPointerOver={(e) => {
            if (liveTourState.isDraggingLook) return;
            e.stopPropagation();
            useWeddingStore.getState().setHoveredLabel("Bảng Đón Khách • Xem lịch trình & Google Maps");
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            useWeddingStore.getState().setHoveredLabel(null);
            document.body.style.cursor = "grab";
          }}
        >
          <boxGeometry args={[1.06, 1.48, 0.055]} />
          <meshStandardMaterial
            color="#e6ecf2"
            metalness={0.95}
            roughness={0.88}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.38}
          />
        </mesh>
        <mesh position={[0, 1.42, 0.032]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[0.98, 1.38]} />
          <meshStandardMaterial map={welcomeTex} roughness={0.32} metalness={0.02} />
        </mesh>
      </group>

      {/* Left 2: Pre-Wedding Portrait Gallery Easel */}
      <group position={[-5.6, 0, 1.75]} rotation-y={0.34}>
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.1, 0.28, 1.44, 16]} />
          <meshStandardMaterial
            map={carraraMarbleMap}
            normalMap={carraraNormalMap}
            roughnessMap={carraraRoughnessMap}
            color="#f8f8f7"
            roughness={1.0}
            wireframe={wireframe}
          />
        </mesh>
        <mesh
          position={[0, 1.58, 0]}
          castShadow
          receiveShadow
          onClick={(e) => {
            if (e.delta > 6 || liveTourState.isDraggingLook) return;
            e.stopPropagation();
            const s = useWeddingStore.getState();
            playClickChime(s.soundEnabled);
            s.openHotspotModal(
              { kind: "photo_gallery" },
              { standPos: galleryHs.cameraStandPos, lookAt: galleryHs.lookAtTarget },
            );
          }}
          onPointerOver={(e) => {
            if (liveTourState.isDraggingLook) return;
            e.stopPropagation();
            useWeddingStore.getState().setHoveredLabel("Khung Ảnh Cưới • Click mở Album ảnh HD");
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            useWeddingStore.getState().setHoveredLabel(null);
            document.body.style.cursor = "grab";
          }}
        >
          <boxGeometry args={[1.52, 1.02, 0.06]} />
          <meshStandardMaterial
            color="#e6ecf2"
            metalness={0.95}
            roughness={0.88}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.38}
          />
        </mesh>
        <mesh position={[0, 1.58, 0.035]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[1.4, 0.9]} />
          <meshStandardMaterial map={coupleTex} roughness={0.28} metalness={0.02} />
        </mesh>
      </group>

      {/* Right: Pleated Satin Silk Reception Table & 3D Gift Box (QR) */}
      <group position={[3.95, 0, 1.45]}>
        <mesh position={[0, 0.5, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[1.88, 1.0, 0.96]} />
          <meshStandardMaterial
            map={pleatedSilkMap}
            normalMap={pleatedSilkNormalMap}
            normalScale={[0.45, 0.45]}
            color="#f5f8fc"
            roughness={0.44}
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[0, 0.51, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.58, 1.02, 0.99]} />
          <meshStandardMaterial
            map={pleatedSilkMap}
            normalMap={pleatedSilkNormalMap}
            color="#b4dcfb"
            roughness={0.42}
            wireframe={wireframe}
          />
        </mesh>

        <group ref={giftBoxGroupRef} position={[0, 1.25, 0]}>
          <mesh
            castShadow
            receiveShadow
            onClick={(e) => {
              if (e.delta > 6 || liveTourState.isDraggingLook) return;
              e.stopPropagation();
              const s = useWeddingStore.getState();
              playClickChime(s.soundEnabled);
              s.openHotspotModal(
                { kind: "gift_qr", qrSide: "groom" },
                { standPos: giftHs.cameraStandPos, lookAt: giftHs.lookAtTarget },
              );
            }}
            onPointerOver={(e) => {
              if (liveTourState.isDraggingLook) return;
              e.stopPropagation();
              giftHoveredRef.current = true;
              useWeddingStore.getState().setHoveredLabel(
                "Hòm Phong Bì Mừng Cưới • Click hiện Mã QR Nhà Trai & Nhà Gái",
              );
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              giftHoveredRef.current = false;
              useWeddingStore.getState().setHoveredLabel(null);
              document.body.style.cursor = "grab";
            }}
          >
            <boxGeometry args={[0.54, 0.46, 0.48]} />
            <meshStandardMaterial
              ref={giftBoxMatRef}
              color="#f6f9fd"
              emissive="#7dd3fc"
              emissiveIntensity={0.06}
              roughness={0.14}
              wireframe={wireframe}
            />
          </mesh>
          <mesh raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.11, 0.47, 0.49]} />
            <meshStandardMaterial color="#7ac6f8" roughness={0.28} />
          </mesh>
          <mesh raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.55, 0.47, 0.11]} />
            <meshStandardMaterial color="#7ac6f8" roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.235, 0]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.26, 0.015, 0.04]} />
            <meshStandardMaterial color="#1e3a5f" roughness={0.4} />
          </mesh>
          <mesh position={[-0.09, 0.27, 0]} rotation-z={0.35} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[0.07, 0.022, 8, 20]} />
            <meshStandardMaterial color="#8dc5fa" roughness={0.28} />
          </mesh>
          <mesh position={[0.09, 0.27, 0]} rotation-z={-0.35} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[0.07, 0.022, 8, 20]} />
            <meshStandardMaterial color="#8dc5fa" roughness={0.28} />
          </mesh>
          <Text position={[0, 0.02, 0.25]} fontSize={0.092} color="#1e3a5f" anchorX="center" anchorY="middle">
            QR MỪNG CƯỚI
          </Text>
        </group>
      </group>

      <HotspotMarker3D
        position={[-3.75, 2.75, 1.25]}
        label="Thông Tin & Bản Đồ"
        badgeText="LỊCH TRÌNH • MAPS"
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "welcome_info" },
            { standPos: welcomeHs.cameraStandPos, lookAt: welcomeHs.lookAtTarget },
          )
        }
      />
      <HotspotMarker3D
        position={[-5.6, 2.68, 1.75]}
        label="Album Ảnh Cưới"
        badgeText="XEM BỘ ẢNH HD"
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "photo_gallery" },
            { standPos: galleryHs.cameraStandPos, lookAt: galleryHs.lookAtTarget },
          )
        }
      />
      <HotspotMarker3D
        position={[3.95, 2.15, 1.45]}
        label="Hòm Phong Bì Mã QR"
        badgeText="NHÀ TRAI • NHÀ GÁI"
        accentColor="#0284c7"
        scale={1.08}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "gift_qr", qrSide: "groom" },
            { standPos: giftHs.cameraStandPos, lookAt: giftHs.lookAtTarget },
          )
        }
      />
    </group>
  );
}
