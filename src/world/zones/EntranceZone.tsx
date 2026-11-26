"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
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

const ARCH_ANGLES = Array.from({ length: 27 }, (_, i) => (Math.PI * i) / 26);
const tmpGiftScale = new THREE.Vector3(1, 1, 1);
const NOOP_RAYCAST = () => null;

export function EntranceZone({ wireframe }: ZoneProps) {
  const giftHoveredRef = useRef(false);
  const giftBoxGroupRef = useRef<THREE.Group>(null);
  const giftBoxMatRef = useRef<THREE.MeshPhysicalMaterial>(null);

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

  const { archBouquets, archClouds } = useMemo(() => {
    const bouquets: FloralPlacement[] = [];
    const clouds: FloralPlacement[] = [];

    // 1. Overflowing Multi-Ring Hydrangea, Ivory Rose & Baby's Breath Archway
    ARCH_ANGLES.forEach((ang, idx) => {
      const rx = Math.cos(ang) * 3.38;
      const ry = 2.82 + Math.sin(ang) * 3.0;
      bouquets.push({ x: rx, y: ry, z: 0.16, s: 0.72, rz: (ang - Math.PI / 2) * 0.25 });
      bouquets.push({ x: rx * 0.9, y: ry - 0.18, z: 0.35, s: 0.56, ry: idx * 1.4 });
      bouquets.push({ x: rx * 1.04, y: ry + 0.16, z: -0.15, s: 0.62, ry: idx * 0.9 });
    });

    // Billowing Floral Crown Clouds atop the Arch
    [-2.4, 0, 2.4].forEach((cx, idx) => {
      clouds.push({ x: cx, y: idx === 1 ? 6.05 : 5.55, z: 0.18, s: idx === 1 ? 0.82 : 0.68 });
    });

    // 2. Thick Floor-to-Arch Floral Columns & Lush Sweeping Entrance Meadow Wings
    [-3.38, 3.38].forEach((xSide) => {
      const dir = xSide < 0 ? -1 : 1;
      [0.45, 0.92, 1.4, 1.88, 2.36, 2.8].forEach((yPos, yIdx) => {
        bouquets.push({ x: xSide, y: yPos, z: 0.18, s: 0.72, ry: yIdx * 0.9 });
        bouquets.push({ x: xSide - dir * 0.25, y: yPos + 0.12, z: 0.36, s: 0.56, ry: yIdx * 1.5 });
        bouquets.push({ x: xSide + dir * 0.22, y: yPos + 0.08, z: -0.14, s: 0.58, ry: yIdx * 2.1 });
      });

      for (let step = 0; step < 6; step++) {
        bouquets.push({
          x: xSide + dir * (step * 0.58),
          y: 0.42 + (step % 2) * 0.1,
          z: 0.55 + step * 0.28,
          s: 0.64 - step * 0.04,
          ry: step * 1.3,
        });
      }
      for (let wz = 1.6; wz <= 7.2; wz += 1.1) {
        bouquets.push({
          x: dir * 3.55,
          y: 0.38,
          z: wz,
          s: 0.52,
          ry: wz * 1.1,
        });
      }
    });

    // 3. Lavish Floral Garlands framing Welcome Board, Portrait Easel & Reception QR Table
    bouquets.push({ x: -3.75, y: 2.26, z: 1.28, s: 0.42 });
    bouquets.push({ x: -4.15, y: 0.36, z: 1.42, s: 0.48 });
    bouquets.push({ x: -5.6, y: 2.2, z: 1.78, s: 0.44 });
    bouquets.push({ x: -5.6, y: 0.38, z: 1.92, s: 0.52 });

    bouquets.push({ x: 3.18, y: 1.18, z: 1.56, s: 0.44 });
    bouquets.push({ x: 4.72, y: 1.16, z: 1.56, s: 0.42 });
    bouquets.push({ x: 3.35, y: 0.38, z: 2.02, s: 0.5 });
    bouquets.push({ x: 3.95, y: 0.36, z: 2.05, s: 0.52 });
    bouquets.push({ x: 4.55, y: 0.38, z: 2.02, s: 0.5 });

    return { archBouquets: bouquets, archClouds: clouds };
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
      {/* Sculpted Marble Arch Plinths + Sheer White Silk Drapes */}
      {[-3.38, 3.38].map((x, idx) => (
        <group key={idx} position={[x, 0, 0.15]}>
          <mesh position={[0, 0.32, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.98, 0.64, 0.98]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              normalScale={[0.3, 0.3]}
              roughnessMap={carraraRoughnessMap}
              color="#f5f2eb"
              roughness={1.0}
              wireframe={wireframe}
            />
          </mesh>
          <mesh
            position={[x < 0 ? 0.32 : -0.32, 2.35, -0.06]}
            rotation-z={x < 0 ? -0.14 : 0.14}
            castShadow
            receiveShadow
            raycast={NOOP_RAYCAST}
          >
            <cylinderGeometry args={[0.16, 0.32, 3.8, 12]} />
            <meshPhysicalMaterial
              map={pleatedSilkMap}
              normalMap={pleatedSilkNormalMap}
              normalScale={[0.45, 0.45]}
              color="#f6f9fd"
              transparent
              opacity={0.9}
              roughness={0.36}
              sheen={0.65}
              sheenRoughness={0.45}
              sheenColor="#ffffff"
              wireframe={wireframe}
            />
          </mesh>
        </group>
      ))}

      {/* PBR Lit & Shadow-Casting 3D Floral Arch & Meadow Cascades */}
      <LushFloralBatch items={archBouquets} wireframe={wireframe} withFairyLights castShadows />
      <LushCeilingCloudBatch items={archClouds} wireframe={wireframe} />

      {/* Brushed-Platinum Circular Monogram Crest "H & M" */}
      <group position={[0, 4.88, 0.34]}>
        <mesh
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
            useWeddingStore.getState().setHoveredLabel("Cổng Hoa H & M • Click xem Thông tin & Lịch trình");
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            useWeddingStore.getState().setHoveredLabel(null);
            document.body.style.cursor = "grab";
          }}
          rotation-x={Math.PI / 2}
        >
          <cylinderGeometry args={[0.74, 0.74, 0.08, 28]} />
          <meshPhysicalMaterial color="#f5f9fd" roughness={0.22} clearcoat={0.85} />
        </mesh>
        <mesh castShadow raycast={NOOP_RAYCAST}>
          <torusGeometry args={[0.76, 0.045, 14, 40]} />
          <meshStandardMaterial
            color="#e6ecf2"
            metalness={0.96}
            roughness={0.88}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.4}
          />
        </mesh>
        <Text fontSize={0.4} color="#1e3a5f" anchorX="center" anchorY="middle" position={[0, 0, 0.05]}>
          H & M
        </Text>
        <Text
          fontSize={0.4}
          color="#1e3a5f"
          anchorX="center"
          anchorY="middle"
          position={[0, 0, -0.05]}
          rotation-y={Math.PI}
        >
          H & M
        </Text>
      </group>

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
        <mesh position={[0, 0.51, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.58, 1.02, 0.99]} />
          <meshPhysicalMaterial
            map={pleatedSilkMap}
            normalMap={pleatedSilkNormalMap}
            color="#b4dcfb"
            roughness={0.42}
            sheen={0.55}
            sheenColor="#e0f2fe"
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
            <meshPhysicalMaterial
              ref={giftBoxMatRef}
              color="#f6f9fd"
              emissive="#7dd3fc"
              emissiveIntensity={0.06}
              roughness={0.14}
              clearcoat={1}
              clearcoatRoughness={0.06}
              wireframe={wireframe}
            />
          </mesh>
          <mesh raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.11, 0.47, 0.49]} />
            <meshPhysicalMaterial color="#7ac6f8" roughness={0.28} sheen={0.6} sheenColor="#ffffff" />
          </mesh>
          <mesh raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.55, 0.47, 0.11]} />
            <meshPhysicalMaterial color="#7ac6f8" roughness={0.28} sheen={0.6} sheenColor="#ffffff" />
          </mesh>
          <mesh position={[0, 0.235, 0]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.26, 0.015, 0.04]} />
            <meshStandardMaterial color="#1e3a5f" roughness={0.4} />
          </mesh>
          <mesh position={[-0.09, 0.27, 0]} rotation-z={0.35} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[0.07, 0.022, 8, 20]} />
            <meshPhysicalMaterial color="#8dc5fa" roughness={0.28} sheen={0.65} sheenColor="#ffffff" />
          </mesh>
          <mesh position={[0.09, 0.27, 0]} rotation-z={-0.35} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[0.07, 0.022, 8, 20]} />
            <meshPhysicalMaterial color="#8dc5fa" roughness={0.28} sheen={0.65} sheenColor="#ffffff" />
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
