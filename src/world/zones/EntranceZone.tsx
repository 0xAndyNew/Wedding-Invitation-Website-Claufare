"use client";

import { useEffect, useMemo } from "react";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS, safeTextureUrl } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import { DragonPhoenixGate } from "@/world/entrance/DragonPhoenixGate";
import { HeartWeddingGiftBox } from "@/world/entrance/HeartWeddingGiftBox";
import { type FloralPlacement, LushFloralBatch } from "@/world/materials/LushFloralBatch";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface ZoneProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

export function EntranceZone({ wireframe }: ZoneProps) {
  const welcomeBoardUrl = useWeddingStore((s) => s.siteData.info.welcomeBoardImageUrl);
  const couplePortraitUrl = useWeddingStore((s) => s.siteData.info.couplePortraitUrl);
  const [welcomeTex, coupleTex] = useTexture([
    safeTextureUrl(welcomeBoardUrl, "/assets/01b-welcome-sign-board.png"),
    safeTextureUrl(couplePortraitUrl, "/assets/07-couple-portrait-sample.jpg"),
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

    // 1. Continuous Ultra-Lush Pastel Corridor Cascade connecting Top of Stairs (wz = 8.4 -> world z = 44.4)
    //    seamlessly across the Upper Terrace right up to the Reception Area (wz = 2.5 -> world z = 38.5)
    [-1, 1].forEach((side) => {
      const sidePhase = side < 0 ? 0.55 : 2.75;
      const outerZ = [8.35, 7.35, 6.35, 5.35, 4.35, 3.35, 2.55];
      outerZ.forEach((wz, idx) => {
        const wave = Math.sin(idx * 0.95) * 0.09;
        bouquets.push({
          x: side * (4.34 + (idx % 2 === 0 ? 0.08 : -0.04)),
          y: 0.03,
          z: wz,
          s: 1.02 + wave + (idx === 0 ? 0.08 : 0),
          ry: sidePhase + idx * 1.45,
          variant: "stair-cascade",
        });
      });

      const innerZ = [7.88, 6.85, 5.85, 4.85, 3.85, 2.92];
      innerZ.forEach((wz, idx) => {
        bouquets.push({
          x: side * (3.76 + (idx % 2 === 0 ? -0.04 : 0.06)),
          y: 0.02,
          z: wz,
          s: 0.76 + (idx % 3) * 0.06,
          ry: sidePhase + idx * 1.88 + 0.8,
          variant: "stair-cascade",
        });
      });
    });

    // 2. Left Reception Approach -> Hugging Welcome Board, Portrait Easel & Flowing to the Dragon's Foot
    //    (Welcome Board at [-3.75, 1.25] bottom y=0.68m; Portrait Easel at [-5.75, 1.82] bottom y=1.13m)
    bouquets.push(
      { x: -4.48, y: 0.02, z: 1.85, s: 0.82, ry: 0.8, variant: "stair-cascade" },
      { x: -3.45, y: 0.02, z: 2.08, s: 0.58, ry: 2.1, variant: "stair-cascade" },
      { x: -5.18, y: 0.02, z: 2.04, s: 0.78, ry: 3.4, variant: "stair-cascade" },
      { x: -6.18, y: 0.02, z: 1.98, s: 0.82, ry: 4.7, variant: "stair-cascade" },
      { x: -4.92, y: 0.03, z: 1.08, s: 0.92, ry: 1.4, variant: "stair-cascade" },
      // Grand Lush Pastel Clusters hugging the Foot of the Sculpted Dragon (x ∈ [-4.85, -1.35], z ≈ -0.12)
      { x: -4.78, y: 0.03, z: 0.42, s: 1.06, ry: 0.45, variant: "stair-cascade" },
      { x: -3.92, y: 0.02, z: 0.48, s: 0.84, ry: 2.25, variant: "stair-cascade" },
      { x: -3.18, y: 0.02, z: 0.36, s: 0.68, ry: 3.9, variant: "stair-cascade" },
    );

    // 3. Right Reception Approach -> Framing Silk QR Table & Flowing to the Phoenix's Foot
    //    (Reception Table at [3.95, 1.45] spans x ∈ [3.01, 4.89], z ∈ [0.97, 1.93], top y=1.0m)
    bouquets.push(
      { x: 4.98, y: 0.03, z: 1.88, s: 0.88, ry: 1.1, variant: "stair-cascade" },
      { x: 5.04, y: 0.03, z: 1.08, s: 0.92, ry: 2.6, variant: "stair-cascade" },
      // Low lush pastel floor garland hugging the front base of the pleated silk table
      { x: 3.36, y: 0.02, z: 2.26, s: 0.6, ry: 0.9, variant: "stair-cascade" },
      { x: 4.02, y: 0.02, z: 2.32, s: 0.64, ry: 2.4, variant: "stair-cascade" },
      { x: 4.66, y: 0.02, z: 2.24, s: 0.68, ry: 3.8, variant: "stair-cascade" },
      // Delicate tabletop pastel accents flanking the Heart QR Gift Box (resting cleanly on y=1.0m table)
      { x: 3.16, y: 1.01, z: 1.48, s: 0.34, ry: 1.5, variant: "stair-cascade" },
      { x: 4.74, y: 1.01, z: 1.48, s: 0.34, ry: 4.2, variant: "stair-cascade" },
      // Grand Lush Pastel Clusters hugging the Foot of the Sculpted Phoenix (x ∈ [1.64, 5.04], z ≈ -0.12)
      { x: 4.84, y: 0.03, z: 0.42, s: 1.06, ry: 2.75, variant: "stair-cascade" },
      { x: 3.96, y: 0.02, z: 0.48, s: 0.84, ry: 4.5, variant: "stair-cascade" },
      { x: 3.22, y: 0.02, z: 0.36, s: 0.68, ry: 1.15, variant: "stair-cascade" },
    );

    return bouquets;
  }, []);

  const welcomeHs = HOTSPOTS.find((h) => h.id === "hs-welcome-arch")!;
  const galleryHs = HOTSPOTS.find((h) => h.id === "hs-photo-easel")!;
  const giftHs = HOTSPOTS.find((h) => h.id === "hs-gift-qr-box")!;

  return (
    <group position={[0, 0, 36.0]}>
      {/* Option B: Royal Palace Sculpted 3D Dragon & Phoenix Wedding Gate ("LỄ TÂN HÔN") */}
      <DragonPhoenixGate position={[0, 0, -0.18]} wireframe={wireframe} />

      {/* Continuous Ultra-Lush Pastel Terrace Florals leading from Stairs to Dragon & Phoenix Feet */}
      <LushFloralBatch
        items={propBouquets}
        wireframe={wireframe}
        withFairyLights
        fairyLightOpacity={0.32}
        castShadows={false}
      />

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
      <group position={[-5.75, 0, 1.82]} rotation-y={0.32}>
        <mesh position={[0, 0.54, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.14, 0.28, 1.08, 20]} />
          <meshStandardMaterial
            map={carraraMarbleMap}
            normalMap={carraraNormalMap}
            roughnessMap={carraraRoughnessMap}
            color="#f8f8f7"
            roughness={1.0}
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[0, 1.105, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.42, 0.05, 0.22]} />
          <meshStandardMaterial
            map={carraraMarbleMap}
            normalMap={carraraNormalMap}
            roughnessMap={carraraRoughnessMap}
            color="#f8f8f7"
            roughness={0.92}
            wireframe={wireframe}
          />
        </mesh>
        <mesh
          position={[0, 1.86, 0]}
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
          <boxGeometry args={[2.3, 1.46, 0.065]} />
          <meshStandardMaterial
            color="#e6ecf2"
            metalness={0.95}
            roughness={0.88}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.38}
          />
        </mesh>
        <mesh position={[0, 1.86, 0.036]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[2.16, 1.32]} />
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

        <HeartWeddingGiftBox
          position={[0, 1.22, 0]}
          wireframe={wireframe}
          onActivate={() => {
            if (liveTourState.isDraggingLook) return;
            const s = useWeddingStore.getState();
            playClickChime(s.soundEnabled);
            s.openHotspotModal(
              { kind: "gift_qr", qrSide: "groom" },
              { standPos: giftHs.cameraStandPos, lookAt: giftHs.lookAtTarget },
            );
          }}
          onHoverChange={(hovered) => {
            if (hovered && liveTourState.isDraggingLook) return;
            useWeddingStore.getState().setHoveredLabel(
              hovered ? "Hòm Phong Bì Mừng Cưới • Click hiện Mã QR Nhà Trai & Nhà Gái" : null,
            );
            document.body.style.cursor = hovered ? "pointer" : "grab";
          }}
        />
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
        position={[-5.75, 2.98, 1.82]}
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
        position={[3.95, 2.68, 1.45]}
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
