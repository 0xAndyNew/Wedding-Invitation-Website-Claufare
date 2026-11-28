"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS, safeTextureUrl } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import { DragonPhoenixGate } from "@/world/entrance/DragonPhoenixGate";
import { HeartWeddingGiftBox } from "@/world/entrance/HeartWeddingGiftBox";
import { type FloralPlacement, LushFloralBatch } from "@/world/materials/LushFloralBatch";
import {
  NightUplightBatch,
  type NightUplightSpec,
} from "@/world/materials/NightUplightBatch";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface ZoneProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

// 5 Dedicated Night-Only Hero Uplights: Portrait Easel, Welcome/Map Board, Heart QR Gift Box, Dragon & Phoenix
const ENTRANCE_NIGHT_UPLIGHTS: NightUplightSpec[] = [
  // 1. Pre-Wedding Portrait Gallery Easel ([-5.75, 0, 1.82], rotY=0.32)
  {
    base: [-5.48, 0.0, 2.63],
    target: [-5.75, 1.86, 1.85],
    scale: 1.05,
    beamLength: 2.25,
    beamRadius: 0.96,
    haloSize: 0.42,
  },
  // 2. Welcome Info & Map Board ([-3.75, 0, 1.25], rotY=0.26)
  {
    base: [-3.56, 0.0, 1.95],
    target: [-3.75, 1.42, 1.28],
    scale: 0.96,
    beamLength: 1.85,
    beamRadius: 0.72,
    haloSize: 0.38,
  },
  // 3. Heart Wedding QR Gift Box resting on silk table (tabletop y=1.0, front z=1.85)
  {
    base: [3.95, 1.0, 1.85],
    target: [3.95, 1.68, 1.48],
    scale: 0.78,
    beamLength: 1.08,
    beamRadius: 0.58,
    haloSize: 0.32,
  },
  // 4. Sculpted Dragon Statue (Left Gate Pillar)
  {
    base: [-2.42, 0.0, 1.08],
    target: [-3.05, 3.15, -0.15],
    scale: 1.15,
    beamLength: 3.65,
    beamRadius: 1.32,
    haloSize: 0.46,
  },
  // 5. Sculpted Phoenix Statue (Right Gate Pillar)
  {
    base: [2.42, 0.0, 1.08],
    target: [3.05, 3.15, -0.15],
    scale: 1.15,
    beamLength: 3.65,
    beamRadius: 1.32,
    haloSize: 0.46,
  },
];

export function EntranceZone({ wireframe }: ZoneProps) {
  const welcomeMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const coupleMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const nightMixRef = useRef(0);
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

  // Smooth zero-re-render night highlight on the Welcome Info Board & Wedding Portrait
  useFrame((_, delta) => {
    const targetNight = useWeddingStore.getState().nightMode ? 1 : 0;
    const prev = nightMixRef.current;
    if (Math.abs(targetNight - prev) > 0.0005) {
      let next = prev + (targetNight - prev) * Math.min(1, delta * 2.4);
      if (Math.abs(targetNight - next) < 0.001) next = targetNight;
      nightMixRef.current = next;
      if (welcomeMatRef.current) welcomeMatRef.current.emissiveIntensity = next * 0.62;
      if (coupleMatRef.current) coupleMatRef.current.emissiveIntensity = next * 0.66;
    }
  });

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

    // 1. Mid-Terrace Sculptural Rose/Peony Accent Pairs (wz = 5.2) + Lush Aisle-Cloud Cushions
    //    filling the 2 terrace gaps (front gap: wz = 6.55..7.65, rear gap: wz = 2.78..3.92) symmetrically!
    [-1, 1].forEach((side) => {
      const sidePhase = side < 0 ? 0.65 : 2.85;
      bouquets.push(
        // Front terrace gap between Top of Stairs (wz = 8.8) and Mid-Terrace Rose Tower (wz = 5.2)
        { x: side * 4.14, y: 0.08, z: 7.65, s: 0.96, ry: sidePhase + 0.9, variant: "aisle-cloud" },
        { x: side * 4.06, y: 0.08, z: 6.55, s: 0.94, ry: sidePhase + 2.8, variant: "aisle-cloud" },
        // Mid-Terrace Sculptural Rose/Peony Tower & Companion Cone
        { x: side * 4.24, y: 0.02, z: 5.2, s: 0.8, ry: sidePhase, variant: "stair-cascade" },
        { x: side * 3.74, y: 0.01, z: 5.45, s: 0.46, ry: sidePhase + 1.9, variant: "stair-cascade" },
        // Rear terrace gap between Mid-Terrace Rose Tower (wz = 5.2) and Welcome Board / Reception QR Table
        { x: side * 4.14, y: 0.08, z: 3.92, s: 0.96, ry: sidePhase + 1.6, variant: "aisle-cloud" },
        { x: side * 4.1, y: 0.07, z: 2.78, s: 0.86, ry: sidePhase + 3.5, variant: "aisle-cloud" },
      );
    });

    // 2. Left Gate Approach -> Grand 3-Tier Ultra-Dense Multi-Tower Floral Ensemble hugging the Dragon's Foot
    //    (Mirrors the massive 3-part reference cluster: inner aisle mound + 2-tier 2.2m main tower + outer billowing wing!)
    bouquets.push(
      // Inner runway-edge companion mound kissing the coiled Dragon tail (clearly visible from front)
      { x: -2.82, y: 0.01, z: 0.34, s: 0.76, ry: 0.65, variant: "stair-cascade" },
      { x: -2.34, y: 0.01, z: 0.5, s: 0.48, ry: 2.35, variant: "stair-cascade" },
      // Towering 2-tier dense central column hugging the Dragon's main lower body (behind Welcome Board, zero clipping)
      { x: -4.56, y: 0.02, z: 0.36, s: 1.38, ry: 0.45, variant: "stair-cascade" },
      { x: -4.52, y: 0.78, z: 0.22, s: 1.06, ry: 2.85, variant: "stair-cascade" },
      { x: -3.68, y: 0.01, z: 0.46, s: 0.9, ry: 4.2, variant: "stair-cascade" },
      // Lush billowing outer wing cascading generously on the far-left flank of the Dragon
      { x: -5.44, y: 0.02, z: 0.46, s: 1.14, ry: 1.55, variant: "stair-cascade" },
      { x: -5.28, y: 0.01, z: 1.04, s: 0.8, ry: 3.7, variant: "stair-cascade" },
      // Petite companion accent at base of Portrait Easel
      { x: -6.12, y: 0.01, z: 1.98, s: 0.52, ry: 4.1, variant: "stair-cascade" },
    );

    // 3. Right Gate Approach -> Symmetric Grand 3-Tier Ultra-Dense Floral Ensemble hugging the Phoenix's Foot
    bouquets.push(
      // Inner runway-edge companion mound kissing the coiled Phoenix tail (clearly visible from front)
      { x: 2.86, y: 0.01, z: 0.34, s: 0.76, ry: 2.55, variant: "stair-cascade" },
      { x: 2.38, y: 0.01, z: 0.5, s: 0.48, ry: 4.4, variant: "stair-cascade" },
      // Towering 2-tier dense central column hugging the Phoenix's main lower tail (behind QR Table, zero clipping)
      { x: 4.62, y: 0.02, z: 0.32, s: 1.38, ry: 2.75, variant: "stair-cascade" },
      { x: 4.58, y: 0.78, z: 0.16, s: 1.06, ry: 5.1, variant: "stair-cascade" },
      { x: 3.66, y: 0.01, z: 0.42, s: 0.88, ry: 1.25, variant: "stair-cascade" },
      // Lush billowing outer wing sweeping past the outer side of the Phoenix & Reception Table
      { x: 5.48, y: 0.02, z: 0.46, s: 1.14, ry: 3.85, variant: "stair-cascade" },
      { x: 5.36, y: 0.01, z: 1.12, s: 0.82, ry: 0.9, variant: "stair-cascade" },
      // Delicate petite tabletop rose clusters flanking the Heart QR Gift Box (resting cleanly on y = 1.0m table)
      { x: 3.16, y: 1.01, z: 1.48, s: 0.24, ry: 1.5, variant: "stair-cascade" },
      { x: 4.74, y: 1.01, z: 1.48, s: 0.24, ry: 4.2, variant: "stair-cascade" },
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
          <meshStandardMaterial
            ref={welcomeMatRef}
            map={welcomeTex}
            emissiveMap={welcomeTex}
            emissive="#fff3d6"
            emissiveIntensity={0.0}
            roughness={0.32}
            metalness={0.02}
          />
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
          <meshStandardMaterial
            ref={coupleMatRef}
            map={coupleTex}
            emissiveMap={coupleTex}
            emissive="#fff3d6"
            emissiveIntensity={0.0}
            roughness={0.28}
            metalness={0.02}
          />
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

      {/* Night-Only Architectural Uplights highlighting Portrait, Info Board, Heart QR Gift Box & Dragon-Phoenix */}
      <NightUplightBatch
        items={ENTRANCE_NIGHT_UPLIGHTS}
        wireframe={wireframe}
        beamColor="#ffdc96"
        beamOpacity={0.58}
        haloOpacity={0.96}
      />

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
