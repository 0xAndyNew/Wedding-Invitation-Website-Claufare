"use client";

import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS } from "@/data/weddingData";
import { useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";

interface ZoneProps {
  wireframe: boolean;
}

const ARCH_ANGLES = Array.from({ length: 13 }, (_, i) => (Math.PI * i) / 12);

export function EntranceZone({ wireframe }: ZoneProps) {
  const openHotspotModal = useWeddingStore((s) => s.openHotspotModal);
  const setHoveredLabel = useWeddingStore((s) => s.setHoveredLabel);
  const soundEnabled = useWeddingStore((s) => s.soundEnabled);

  const [giftHovered, setGiftHovered] = useState(false);
  const giftBoxGroupRef = useRef<THREE.Group>(null);
  const mistRef = useRef<THREE.Group>(null);

  const [welcomeTex, coupleTex] = useTexture([
    "/assets/01b-welcome-sign-board.png",
    "/assets/07-couple-portrait-sample.jpg",
  ]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (giftBoxGroupRef.current) {
      const targetScale = giftHovered ? 1.08 : 1.0;
      giftBoxGroupRef.current.scale.lerp(
        new THREE.Vector3(targetScale, targetScale, targetScale),
        1 - Math.exp(-8 * delta),
      );
      giftBoxGroupRef.current.rotation.y = Math.sin(t * 1.2) * 0.06 - 0.35;
    }
    if (mistRef.current) {
      mistRef.current.children.forEach((child, idx) => {
        child.position.x = Math.sin(t * 0.45 + idx * 1.7) * 0.65;
      });
    }
  });

  const welcomeHs = HOTSPOTS.find((h) => h.id === "hs-welcome-arch")!;
  const galleryHs = HOTSPOTS.find((h) => h.id === "hs-photo-easel")!;
  const giftHs = HOTSPOTS.find((h) => h.id === "hs-gift-qr-box")!;

  return (
    <group position={[0, 0, 21.8]}>
      {/* Neo-Classical Double Fluted Columns Left & Right */}
      {[-3.4, -2.35, 2.35, 3.4].map((x, idx) => (
        <group key={idx} position={[x, 0, 0]}>
          <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.72, 0.44, 0.72]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, 2.45, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.24, 0.28, 4.1, 20]} />
            <meshStandardMaterial color="#ffffff" roughness={0.25} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, 4.62, 0]} castShadow>
            <boxGeometry args={[0.68, 0.32, 0.68]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.3} wireframe={wireframe} />
          </mesh>
        </group>
      ))}

      {/* Top Classical Entablature Header */}
      <mesh position={[0, 4.95, 0]} castShadow>
        <boxGeometry args={[8.2, 0.38, 0.78]} />
        <meshStandardMaterial color="#ffffff" roughness={0.28} wireframe={wireframe} />
      </mesh>

      {/* Lush Pastel Baby-Blue Hydrangea & Pearl-White Rose Floral Archway */}
      <group
        onClick={(e) => {
          e.stopPropagation();
          playClickChime(soundEnabled);
          openHotspotModal(
            { kind: "welcome_info" },
            { standPos: welcomeHs.cameraStandPos, lookAt: welcomeHs.lookAtTarget },
          );
        }}
      >
        {ARCH_ANGLES.map((ang, idx) => {
          const rx = Math.cos(ang) * 2.15;
          const ry = 2.45 + Math.sin(ang) * 2.25;
          const isBlue = idx % 2 === 0;
          return (
            <group key={idx} position={[rx, ry, 0.22]}>
              <mesh castShadow>
                <dodecahedronGeometry args={[0.42, 1]} />
                <meshStandardMaterial
                  color={isBlue ? "#bae6fd" : "#ffffff"}
                  roughness={0.55}
                  wireframe={wireframe}
                />
              </mesh>
              <mesh position={[0.18, -0.14, 0.16]}>
                <dodecahedronGeometry args={[0.28, 1]} />
                <meshStandardMaterial
                  color={isBlue ? "#ffffff" : "#93c5fd"}
                  roughness={0.5}
                  wireframe={wireframe}
                />
              </mesh>
            </group>
          );
        })}

        {/* Lower Floral Pillar Clusters */}
        {[-2.15, 2.15].map((xSide, sideIdx) =>
          [0.45, 1.05, 1.65, 2.2].map((yPos, yIdx) => (
            <group key={`${sideIdx}-${yIdx}`} position={[xSide, yPos, 0.24]}>
              <mesh castShadow>
                <dodecahedronGeometry args={[0.4, 1]} />
                <meshStandardMaterial
                  color={(sideIdx + yIdx) % 2 === 0 ? "#bae6fd" : "#ffffff"}
                  roughness={0.55}
                  wireframe={wireframe}
                />
              </mesh>
              <mesh position={[xSide < 0 ? 0.2 : -0.2, 0.12, 0.18]}>
                <sphereGeometry args={[0.24, 12, 12]} />
                <meshStandardMaterial color="#e0f2fe" roughness={0.45} wireframe={wireframe} />
              </mesh>
            </group>
          )),
        )}

        {/* Brushed-Silver Circular Monogram Crest "H & M" in Center of Arch */}
        <group position={[0, 3.82, 0.25]}>
          <mesh>
            <torusGeometry args={[0.56, 0.032, 16, 48]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.2} />
          </mesh>
          <mesh>
            <circleGeometry args={[0.53, 32]} />
            <meshBasicMaterial color="#f0f9ff" transparent opacity={0.82} side={THREE.DoubleSide} />
          </mesh>
          <Text fontSize={0.32} color="#1e3a5f" anchorX="center" anchorY="middle" position={[0, 0, 0.02]}>
            H & M
          </Text>
        </group>
      </group>

      {/* Left 1: Welcome Sign Easel with Crisp Vietnamese Texture */}
      <group
        position={[-2.7, 0, 0.45]}
        rotation-y={0.28}
        onClick={(e) => {
          e.stopPropagation();
          playClickChime(soundEnabled);
          openHotspotModal(
            { kind: "welcome_info" },
            { standPos: welcomeHs.cameraStandPos, lookAt: welcomeHs.lookAtTarget },
          );
        }}
        onPointerOver={() => {
          setHoveredLabel("Bảng Đón Khách • Xem lịch trình & Google Maps");
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHoveredLabel(null);
          document.body.style.cursor = "auto";
        }}
      >
        {/* Brushed Silver Easel Legs */}
        <mesh position={[-0.32, 0.95, -0.1]} rotation-z={-0.08}>
          <cylinderGeometry args={[0.025, 0.025, 1.95, 10]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh position={[0.32, 0.95, -0.1]} rotation-z={0.08}>
          <cylinderGeometry args={[0.025, 0.025, 1.95, 10]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.92, -0.36]} rotation-x={0.26}>
          <cylinderGeometry args={[0.025, 0.025, 1.95, 10]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.2} />
        </mesh>
        {/* Framed Sign */}
        <mesh position={[0, 1.28, 0]} castShadow>
          <boxGeometry args={[0.92, 1.28, 0.04]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.25} />
        </mesh>
        <mesh position={[0, 1.28, 0.024]}>
          <planeGeometry args={[0.86, 1.2]} />
          <meshBasicMaterial map={welcomeTex} />
        </mesh>
      </group>

      {/* Left 2: Pre-Wedding Portrait Gallery Easel */}
      <group
        position={[-4.05, 0, 0.95]}
        rotation-y={0.35}
        onClick={(e) => {
          e.stopPropagation();
          playClickChime(soundEnabled);
          openHotspotModal(
            { kind: "photo_gallery" },
            { standPos: galleryHs.cameraStandPos, lookAt: galleryHs.lookAtTarget },
          );
        }}
        onPointerOver={() => {
          setHoveredLabel("Khung Ảnh Cưới • Click mở Album ảnh HD");
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHoveredLabel(null);
          document.body.style.cursor = "auto";
        }}
      >
        <mesh position={[0, 0.65, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.24, 1.3, 16]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.3} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 1.42, 0]} castShadow>
          <boxGeometry args={[1.28, 0.86, 0.05]} />
          <meshStandardMaterial color="#ffffff" metalness={0.35} roughness={0.2} />
        </mesh>
        <mesh position={[0, 1.42, 0.028]}>
          <planeGeometry args={[1.18, 0.76]} />
          <meshBasicMaterial map={coupleTex} />
        </mesh>
      </group>

      {/* Right: Pleated White Silk Reception Table & 3D Pearl-Azure Wedding Gift Box (QR) */}
      <group position={[2.95, 0, 0.95]}>
        {/* Reception Table */}
        <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.65, 0.96, 0.86]} />
          <meshStandardMaterial color="#ffffff" roughness={0.45} wireframe={wireframe} />
        </mesh>
        {/* Pastel Baby-Blue Chiffon Table Runner */}
        <mesh position={[0, 0.49, 0]} castShadow>
          <boxGeometry args={[0.52, 0.98, 0.89]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.5} wireframe={wireframe} />
        </mesh>

        {/* Interactive 3D Wedding Envelope Gift Box */}
        <group
          ref={giftBoxGroupRef}
          position={[0, 1.18, 0]}
          onClick={(e) => {
            e.stopPropagation();
            playClickChime(soundEnabled);
            openHotspotModal(
              { kind: "gift_qr", qrSide: "groom" },
              { standPos: giftHs.cameraStandPos, lookAt: giftHs.lookAtTarget },
            );
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setGiftHovered(true);
            setHoveredLabel("Hòm Phong Bì Mừng Cưới • Click hiện Mã QR Nhà Trai & Nhà Gái");
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            setGiftHovered(false);
            setHoveredLabel(null);
            document.body.style.cursor = "auto";
          }}
        >
          {/* Box Body */}
          <mesh castShadow>
            <boxGeometry args={[0.48, 0.42, 0.44]} />
            <meshPhysicalMaterial
              color="#ffffff"
              emissive={giftHovered ? "#7dd3fc" : "#e0f2fe"}
              emissiveIntensity={giftHovered ? 0.55 : 0.18}
              roughness={0.18}
              clearcoat={0.9}
              wireframe={wireframe}
            />
          </mesh>
          {/* Pastel Baby-Blue Vertical & Horizontal Satin Ribbons */}
          <mesh>
            <boxGeometry args={[0.1, 0.43, 0.45]} />
            <meshStandardMaterial color="#7dd3fc" roughness={0.3} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.49, 0.43, 0.1]} />
            <meshStandardMaterial color="#7dd3fc" roughness={0.3} />
          </mesh>
          {/* Envelope Card Slot on Top */}
          <mesh position={[0, 0.215, 0]}>
            <boxGeometry args={[0.24, 0.015, 0.035]} />
            <meshBasicMaterial color="#1e3a5f" />
          </mesh>
          {/* Satin Bow Loops on Top */}
          <mesh position={[-0.08, 0.25, 0]} rotation-z={0.35}>
            <torusGeometry args={[0.065, 0.02, 10, 24]} />
            <meshStandardMaterial color="#93c5fd" roughness={0.3} />
          </mesh>
          <mesh position={[0.08, 0.25, 0]} rotation-z={-0.35}>
            <torusGeometry args={[0.065, 0.02, 10, 24]} />
            <meshStandardMaterial color="#93c5fd" roughness={0.3} />
          </mesh>
          {/* Front QR Emblem */}
          <Text position={[0, 0.02, 0.23]} fontSize={0.085} color="#1e3a5f" anchorX="center" anchorY="middle">
            QR MỪNG CƯỚI
          </Text>
        </group>

        {/* Table Floral Accent */}
        <mesh position={[-0.52, 1.08, 0.12]} castShadow>
          <dodecahedronGeometry args={[0.22, 1]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.5} wireframe={wireframe} />
        </mesh>
      </group>

      {/* Soft Low-Lying Dry-Ice Ground Mist Drifting through Entrance Arch */}
      <group ref={mistRef} position={[0, 0.06, 0.8]}>
        {[0, 1.2, 2.4, -1.2, -2.4].map((zOff, idx) => (
          <mesh key={idx} rotation-x={-Math.PI / 2} position={[0, idx * 0.004, zOff]}>
            <circleGeometry args={[1.95, 24]} />
            <meshBasicMaterial color="#e8f5ff" transparent opacity={0.26} depthWrite={false} />
          </mesh>
        ))}
      </group>

      {/* Zone 1 Interactive 3D Hotspot Beacons */}
      <HotspotMarker3D
        position={[-2.7, 2.22, 0.45]}
        label="Thông Tin & Bản Đồ"
        badgeText="LỊCH TRÌNH • MAPS"
        onActivate={() =>
          openHotspotModal(
            { kind: "welcome_info" },
            { standPos: welcomeHs.cameraStandPos, lookAt: welcomeHs.lookAtTarget },
          )
        }
      />
      <HotspotMarker3D
        position={[-4.05, 2.15, 0.95]}
        label="Album Ảnh Cưới"
        badgeText="XEM BỘ ẢNH HD"
        onActivate={() =>
          openHotspotModal(
            { kind: "photo_gallery" },
            { standPos: galleryHs.cameraStandPos, lookAt: galleryHs.lookAtTarget },
          )
        }
      />
      <HotspotMarker3D
        position={[2.95, 1.92, 0.95]}
        label="Hòm Phong Bì Mã QR"
        badgeText="NHÀ TRAI • NHÀ GÁI"
        accentColor="#0284c7"
        scale={1.05}
        onActivate={() =>
          openHotspotModal(
            { kind: "gift_qr", qrSide: "groom" },
            { standPos: giftHs.cameraStandPos, lookAt: giftHs.lookAtTarget },
          )
        }
      />
    </group>
  );
}
