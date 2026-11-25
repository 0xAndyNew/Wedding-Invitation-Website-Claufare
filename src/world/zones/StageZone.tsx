"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playCelebrationChime, playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS } from "@/data/weddingData";
import { useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";

interface ZoneProps {
  wireframe: boolean;
}

const CAKE_TIERS = [
  { radius: 0.46, height: 0.26, y: 1.09 },
  { radius: 0.37, height: 0.24, y: 1.34 },
  { radius: 0.29, height: 0.22, y: 1.57 },
  { radius: 0.21, height: 0.2, y: 1.78 },
  { radius: 0.14, height: 0.18, y: 1.97 },
];

export function StageZone({ wireframe }: ZoneProps) {
  const openHotspotModal = useWeddingStore((s) => s.openHotspotModal);
  const setHoveredLabel = useWeddingStore((s) => s.setHoveredLabel);
  const soundEnabled = useWeddingStore((s) => s.soundEnabled);
  const sparkleBurstCount = useWeddingStore((s) => s.sparkleBurstCount);
  const triggerSparkleBurst = useWeddingStore((s) => s.triggerSparkleBurst);

  const sparklesRef = useRef<THREE.Group>(null);
  const bubblesRef = useRef<THREE.Group>(null);
  const coupleStageTex = useTexture("/assets/07-couple-portrait-sample.jpg");

  const coupleHs = HOTSPOTS.find((h) => h.id === "hs-couple-stage")!;
  const cakeHs = HOTSPOTS.find((h) => h.id === "hs-wedding-cake")!;
  const champagneHs = HOTSPOTS.find((h) => h.id === "hs-champagne-tower")!;

  // Precompute coordinates for all 55 stemmed crystal coupe glasses in a 5-tier pyramid (5x5 -> 1x1)
  const champagneGlasses = useMemo(() => {
    const list: [number, number, number][] = [];
    const spacing = 0.142;
    const tierHeight = 0.158;
    const baseY = 0.97;

    for (let level = 0; level < 5; level++) {
      const gridCount = 5 - level; // 5, 4, 3, 2, 1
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

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (sparklesRef.current) {
      sparklesRef.current.rotation.y = t * 0.45;
      sparklesRef.current.children.forEach((child, i) => {
        child.position.y = 1.6 + ((t * 0.7 + i * 0.35) % 2.2);
      });
    }
    if (bubblesRef.current) {
      bubblesRef.current.children.forEach((child, i) => {
        child.position.y = 1.15 + ((t * 0.55 + i * 0.22) % 1.05);
      });
    }
  });

  return (
    <group position={[0, 0, -18.5]}>
      {/* 3-Step Pearl-White Marble Ceremony Stage Platform */}
      <mesh position={[0, 0.12, 1.2]} receiveShadow>
        <boxGeometry args={[12.6, 0.24, 5.8]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.2} wireframe={wireframe} />
      </mesh>
      <mesh position={[0, 0.34, 0.6]} receiveShadow>
        <boxGeometry args={[11.4, 0.22, 4.6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.18} wireframe={wireframe} />
      </mesh>
      <mesh position={[0, 0.54, 0]} receiveShadow>
        <boxGeometry args={[10.2, 0.2, 3.6]} />
        <meshStandardMaterial color="#f0f9ff" roughness={0.16} wireframe={wireframe} />
      </mesh>

      {/* Triple Neo-Classical White Arched Ceremony Backdrop */}
      {[-3.4, 0, 3.4].map((archX, idx) => {
        const isCenter = idx === 1;
        const archW = isCenter ? 3.5 : 2.2;
        const archH = isCenter ? 4.8 : 3.9;
        return (
          <group key={idx} position={[archX, 0.64, -1.35]}>
            <mesh position={[0, archH / 2, -0.08]}>
              <planeGeometry args={[archW, archH]} />
              <meshBasicMaterial color={isCenter ? "#dbeafe" : "#e0f2fe"} />
            </mesh>
            {[-archW / 2, archW / 2].map((cx, cIdx) => (
              <mesh key={cIdx} position={[cx, archH / 2, 0]} castShadow>
                <cylinderGeometry args={[0.16, 0.18, archH, 16]} />
                <meshStandardMaterial color="#ffffff" roughness={0.28} wireframe={wireframe} />
              </mesh>
            ))}
            {[-0.8, -0.4, 0, 0.4, 0.8].map((ratio, fIdx) => (
              <mesh
                key={fIdx}
                position={[ratio * (archW * 0.55), archH + 0.1 - Math.abs(ratio) * 0.22, 0.14]}
                castShadow
              >
                <dodecahedronGeometry args={[isCenter ? 0.38 : 0.28, 1]} />
                <meshStandardMaterial
                  color={fIdx % 2 === 0 ? "#bae6fd" : "#ffffff"}
                  roughness={0.5}
                  wireframe={wireframe}
                />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* Center Stage Hero Display: Bride & Groom Portrait + Monogram */}
      <group
        position={[0, 2.32, -1.12]}
        onClick={(e) => {
          if (e.delta > 6) return;
          e.stopPropagation();
          playClickChime(soundEnabled);
          openHotspotModal(
            { kind: "couple_stage" },
            { standPos: coupleHs.cameraStandPos, lookAt: coupleHs.lookAtTarget },
          );
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHoveredLabel("Cô Dâu & Chú Rể • Click xem Gia đình hai bên & Gửi lời chúc RSVP");
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHoveredLabel(null);
          document.body.style.cursor = "auto";
        }}
      >
        <mesh castShadow>
          <boxGeometry args={[3.15, 2.15, 0.08]} />
          <meshStandardMaterial color="#ffffff" metalness={0.3} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0, 0.048]}>
          <planeGeometry args={[2.98, 1.98]} />
          <meshBasicMaterial map={coupleStageTex} />
        </mesh>
        <Text
          position={[0, 1.38, 0.06]}
          fontSize={0.24}
          color="#1e3a5f"
          anchorX="center"
          anchorY="middle"
        >
          Xuân Hiếu  &  Minh Anh
        </Text>
      </group>

      {/* ===================================================================== */}
      {/* LEFT STAGE SIDE: 5-TIER 55-GLASS CRYSTAL CHAMPAGNE PYRAMID TOWER       */}
      {/* ===================================================================== */}
      <group
        position={[-3.35, 0.64, 0.95]}
        onClick={(e) => {
          if (e.delta > 6) return;
          e.stopPropagation();
          triggerSparkleBurst();
          playCelebrationChime(soundEnabled);
          openHotspotModal(
            { kind: "champagne_tower" },
            { standPos: champagneHs.cameraStandPos, lookAt: champagneHs.lookAtTarget },
          );
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHoveredLabel("Tháp Rượu Champagne 5 Tầng (55 Ly Pha Lê) • Click xem nghi thức rót rượu");
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHoveredLabel(null);
          document.body.style.cursor = "auto";
        }}
      >
        {/* Draped White Silk & Pastel Baby-Blue Chiffon Pedestal Table */}
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.82, 0.9, 0.88, 28]} />
          <meshStandardMaterial color="#ffffff" roughness={0.35} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 0.89, 0]}>
          <cylinderGeometry args={[0.84, 0.84, 0.04, 28]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.4} />
        </mesh>

        {/* Illuminated Ice-Blue LED Mirror Tray */}
        <mesh position={[0, 0.935, 0]}>
          <cylinderGeometry args={[0.58, 0.62, 0.055, 32]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive="#7dd3fc"
            emissiveIntensity={0.45}
            metalness={0.65}
            roughness={0.15}
          />
        </mesh>

        {/* Pastel Baby-Blue Hydrangea & White Rose Floral Ring around Base of Tower */}
        {Array.from({ length: 10 }).map((_, fIdx) => {
          const ang = (fIdx * Math.PI * 2) / 10;
          return (
            <mesh
              key={fIdx}
              position={[Math.cos(ang) * 0.66, 0.94, Math.sin(ang) * 0.66]}
              castShadow
            >
              <dodecahedronGeometry args={[0.095, 0]} />
              <meshStandardMaterial color={fIdx % 2 === 0 ? "#bae6fd" : "#ffffff"} roughness={0.5} />
            </mesh>
          );
        })}

        {/* 55 Individual Stemmed Crystal Coupe Glasses in a 5-Tier Pyramid */}
        {champagneGlasses.map(([gx, gy, gz], gIdx) => (
          <group key={gIdx} position={[gx, gy, gz]}>
            {/* Crystal Foot */}
            <mesh position={[0, 0.004, 0]}>
              <cylinderGeometry args={[0.042, 0.046, 0.008, 12]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.1} />
            </mesh>
            {/* Slender Crystal Stem */}
            <mesh position={[0, 0.048, 0]}>
              <cylinderGeometry args={[0.007, 0.009, 0.082, 8]} />
              <meshStandardMaterial color="#f0f9ff" metalness={0.45} roughness={0.08} />
            </mesh>
            {/* Crystal Coupe Bowl */}
            <mesh position={[0, 0.118, 0]}>
              <cylinderGeometry args={[0.066, 0.022, 0.062, 16, 1, true]} />
              <meshPhysicalMaterial
                color="#e0f2fe"
                roughness={0.05}
                metalness={0.12}
                clearcoat={1}
                transparent
                opacity={0.68}
                side={THREE.DoubleSide}
                wireframe={wireframe}
              />
            </mesh>
            {/* Sparkling Golden Champagne Liquid inside Coupe Bowl */}
            <mesh position={[0, 0.114, 0]}>
              <cylinderGeometry args={[0.056, 0.02, 0.042, 14]} />
              <meshStandardMaterial
                color="#fde68a"
                emissive="#fbbf24"
                emissiveIntensity={0.32}
                roughness={0.12}
                transparent
                opacity={0.86}
              />
            </mesh>
          </group>
        ))}

        {/* Golden Champagne Pouring Stream into the Top Glass */}
        <mesh position={[0.08, 1.88, 0]} rotation-z={0.22}>
          <cylinderGeometry args={[0.012, 0.007, 0.28, 10]} />
          <meshBasicMaterial color="#fde68a" transparent opacity={0.85} />
        </mesh>

        {/* Tilted Celebration Champagne Bottle with Pastel-Blue & Silver Foil */}
        <group position={[0.24, 2.08, 0]} rotation-z={1.12}>
          <mesh>
            <cylinderGeometry args={[0.058, 0.058, 0.26, 16]} />
            <meshStandardMaterial color="#1e3a5f" metalness={0.45} roughness={0.22} />
          </mesh>
          <mesh position={[0, -0.19, 0]}>
            <cylinderGeometry args={[0.02, 0.054, 0.14, 14]} />
            <meshStandardMaterial color="#bae6fd" metalness={0.75} roughness={0.18} />
          </mesh>
        </group>

        {/* Effervescent Rising Champagne Bubbles */}
        <group ref={bubblesRef}>
          {Array.from({ length: 12 }).map((_, bIdx) => {
            const ang = (bIdx * Math.PI * 2) / 12;
            const r = 0.12 + (bIdx % 3) * 0.14;
            return (
              <mesh key={bIdx} position={[Math.cos(ang) * r, 1.4, Math.sin(ang) * r]}>
                <sphereGeometry args={[0.018, 8, 8]} />
                <meshBasicMaterial color="#fef3c7" />
              </mesh>
            );
          })}
        </group>
      </group>

      {/* ===================================================================== */}
      {/* RIGHT STAGE SIDE: 5-TIER PASTEL BABY-BLUE & WHITE WEDDING CAKE (CLICK) */}
      {/* ===================================================================== */}
      <group
        position={[3.4, 0.64, 0.95]}
        onClick={(e) => {
          if (e.delta > 6) return;
          e.stopPropagation();
          triggerSparkleBurst();
          playCelebrationChime(soundEnabled);
          openHotspotModal(
            { kind: "wedding_cake" },
            { standPos: cakeHs.cameraStandPos, lookAt: cakeHs.lookAtTarget },
          );
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHoveredLabel("Tháp Bánh Cưới 5 Tầng • Click xem ý nghĩa & Tung pháo sáng chúc mừng");
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHoveredLabel(null);
          document.body.style.cursor = "auto";
        }}
      >
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.82, 0.9, 0.88, 28]} />
          <meshStandardMaterial color="#ffffff" roughness={0.35} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 0.89, 0]}>
          <cylinderGeometry args={[0.84, 0.84, 0.04, 28]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.94, 0]}>
          <cylinderGeometry args={[0.52, 0.46, 0.07, 28]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.2} />
        </mesh>

        {CAKE_TIERS.map((tier, idx) => {
          const flowerAng = idx * 0.85;
          return (
            <group key={idx}>
              <mesh position={[0, tier.y, 0]} castShadow>
                <cylinderGeometry args={[tier.radius, tier.radius, tier.height, 28]} />
                <meshStandardMaterial color="#ffffff" roughness={0.28} wireframe={wireframe} />
              </mesh>
              <mesh position={[0, tier.y - tier.height / 2 + 0.02, 0]}>
                <cylinderGeometry args={[tier.radius + 0.008, tier.radius + 0.008, 0.032, 28]} />
                <meshStandardMaterial color="#93c5fd" roughness={0.35} />
              </mesh>
              <mesh
                position={[
                  Math.cos(flowerAng) * tier.radius,
                  tier.y,
                  Math.sin(flowerAng) * tier.radius,
                ]}
              >
                <dodecahedronGeometry args={[0.075, 0]} />
                <meshStandardMaterial color={idx % 2 === 0 ? "#7dd3fc" : "#e0f2fe"} roughness={0.4} />
              </mesh>
            </group>
          );
        })}

        <mesh position={[0, 2.13, 0]}>
          <dodecahedronGeometry args={[0.12, 1]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.4} />
        </mesh>

        <group ref={sparklesRef}>
          {Array.from({ length: sparkleBurstCount > 0 ? 18 : 8 }).map((_, sIdx) => {
            const a = (sIdx * Math.PI * 2) / (sparkleBurstCount > 0 ? 18 : 8);
            const r = 0.55 + (sIdx % 3) * 0.18;
            return (
              <mesh key={sIdx} position={[Math.cos(a) * r, 1.8, Math.sin(a) * r]}>
                <octahedronGeometry args={[0.035, 0]} />
                <meshBasicMaterial color={sIdx % 2 === 0 ? "#7dd3fc" : "#fde68a"} />
              </mesh>
            );
          })}
        </group>
      </group>

      {/* Stage Hotspots: Champagne Tower (Left), Couple (Center), 5-Tier Cake (Right) */}
      <HotspotMarker3D
        position={[-3.35, 2.86, 0.95]}
        label="Tháp Rượu Champagne"
        badgeText="NGHI THỨC RÓT RƯỢU"
        accentColor="#f59e0b"
        scale={1.0}
        onActivate={() => {
          triggerSparkleBurst();
          playCelebrationChime(soundEnabled);
          openHotspotModal(
            { kind: "champagne_tower" },
            { standPos: champagneHs.cameraStandPos, lookAt: champagneHs.lookAtTarget },
          );
        }}
      />
      <HotspotMarker3D
        position={[0, 3.85, -1.0]}
        label="Cô Dâu & Chú Rể • Gửi Lời Chúc"
        badgeText="GIA ĐÌNH • SỔ LƯU BÚT RSVP"
        accentColor="#0284c7"
        scale={1.12}
        onActivate={() =>
          openHotspotModal(
            { kind: "couple_stage" },
            { standPos: coupleHs.cameraStandPos, lookAt: coupleHs.lookAtTarget },
          )
        }
      />
      <HotspotMarker3D
        position={[3.4, 2.86, 0.95]}
        label="Tháp Bánh Cưới 5 Tầng"
        badgeText="CLICK CHÚC PHÚC"
        accentColor="#38bdf8"
        scale={1.0}
        onActivate={() => {
          triggerSparkleBurst();
          playCelebrationChime(soundEnabled);
          openHotspotModal(
            { kind: "wedding_cake" },
            { standPos: cakeHs.cameraStandPos, lookAt: cakeHs.lookAtTarget },
          );
        }}
      />
    </group>
  );
}
