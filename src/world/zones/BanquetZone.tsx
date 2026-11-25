"use client";

import { useState } from "react";
import { Billboard, Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { BANQUET_TABLES, FEAST_COURSES } from "@/data/weddingData";
import { useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";

interface ZoneProps {
  wireframe: boolean;
}

const CLOUD_CLUSTER_POSITIONS: [number, number, number][] = [
  [-2.8, 6.9, 14.0],
  [2.8, 7.1, 14.0],
  [0, 7.25, 9.5],
  [-3.2, 6.8, 5.5],
  [3.2, 6.8, 5.5],
  [0, 7.05, 1.8],
];

export function BanquetZone({ wireframe }: ZoneProps) {
  const openHotspotModal = useWeddingStore((s) => s.openHotspotModal);
  const setHoveredLabel = useWeddingStore((s) => s.setHoveredLabel);
  const soundEnabled = useWeddingStore((s) => s.soundEnabled);

  const [hoveredTableId, setHoveredTableId] = useState<string | null>(null);
  const [hoveredDishKey, setHoveredDishKey] = useState<string | null>(null);

  const dishTextures = useTexture(FEAST_COURSES.map((c) => c.imageUrl));

  return (
    <group>
      {/* Overhead Floating Baby's Breath & Pastel Baby-Blue Hydrangea Cloud Installations */}
      {CLOUD_CLUSTER_POSITIONS.map(([cx, cy, cz], idx) => (
        <group key={idx} position={[cx, cy, cz]}>
          <mesh>
            <dodecahedronGeometry args={[0.95, 1]} />
            <meshStandardMaterial color="#ffffff" roughness={0.65} wireframe={wireframe} />
          </mesh>
          <mesh position={[0.72, -0.18, 0.25]}>
            <dodecahedronGeometry args={[0.68, 1]} />
            <meshStandardMaterial color="#bae6fd" roughness={0.6} wireframe={wireframe} />
          </mesh>
          <mesh position={[-0.68, -0.14, -0.2]}>
            <dodecahedronGeometry args={[0.62, 1]} />
            <meshStandardMaterial color="#e0f2fe" roughness={0.6} wireframe={wireframe} />
          </mesh>
          <pointLight color="#e0f2fe" intensity={18} distance={9} decay={2} position={[0, -0.6, 0]} />
        </group>
      ))}

      {/* ===================================================================== */}
      {/* TWO SYMMETRICAL ROWS OF BANQUET FEAST TABLES (LEFT & RIGHT SIDES ONLY) */}
      {/* Center aisle (x = 0) is 100% OPEN. EVERY SINGLE TABLE IS CLICKABLE!   */}
      {/* ===================================================================== */}
      {BANQUET_TABLES.map((table, tIdx) => {
        const [tx, tz] = table.position;
        const isTableHovered = hoveredTableId === table.id;
        const fullTableTitle = `${table.name} • ${table.guestGroup}`;

        // Camera stand position in the open walkway looking smoothly toward this clicked table
        const standX = table.side === "left" ? Math.min(0, tx + 2.95) : Math.max(0, tx - 2.95);
        const cameraStandPos: [number, number, number] = [standX, 2.32, tz + 2.85];
        const lookAtTarget: [number, number, number] = [tx, 0.96, tz];

        return (
          <group key={table.id} position={[tx, 0, tz]}>
            {/* Interactive Pastel Sky-Blue Floor Ring Halo under every table */}
            <mesh rotation-x={-Math.PI / 2} position={[0, 0.014, 0]}>
              <ringGeometry args={[1.34, isTableHovered ? 1.66 : 1.52, 40]} />
              <meshBasicMaterial
                color={isTableHovered ? "#38bdf8" : "#bae6fd"}
                transparent
                opacity={isTableHovered ? 0.85 : 0.45}
                side={THREE.DoubleSide}
              />
            </mesh>

            {/* Round Banquet Table Base & Crisp Floor-Length White Damask Linen */}
            <mesh
              position={[0, 0.45, 0]}
              castShadow
              receiveShadow
              onClick={(e) => {
                if (e.delta > 6) return;
                e.stopPropagation();
                playClickChime(soundEnabled);
                openHotspotModal(
                  { kind: "feast_menu", tableName: fullTableTitle },
                  { standPos: cameraStandPos, lookAt: lookAtTarget },
                );
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredTableId(table.id);
                setHoveredLabel(`${fullTableTitle} • Click xem Mâm Cỗ 8 Món`);
                document.body.style.cursor = "pointer";
              }}
              onPointerOut={() => {
                setHoveredTableId(null);
                setHoveredLabel(null);
                document.body.style.cursor = "auto";
              }}
            >
              <cylinderGeometry args={[1.32, 1.38, 0.9, 36]} />
              <meshStandardMaterial
                color={isTableHovered ? "#f0f9ff" : "#ffffff"}
                emissive={isTableHovered ? "#7dd3fc" : "#000000"}
                emissiveIntensity={isTableHovered ? 0.22 : 0}
                roughness={0.35}
                wireframe={wireframe}
              />
            </mesh>

            {/* Glass Lazy-Susan Turntable */}
            <mesh
              position={[0, 0.915, 0]}
              receiveShadow
              onClick={(e) => {
                if (e.delta > 6) return;
                e.stopPropagation();
                playClickChime(soundEnabled);
                openHotspotModal(
                  { kind: "feast_menu", tableName: fullTableTitle },
                  { standPos: cameraStandPos, lookAt: lookAtTarget },
                );
              }}
            >
              <cylinderGeometry args={[0.86, 0.86, 0.022, 32]} />
              <meshPhysicalMaterial
                color="#e0f2fe"
                roughness={0.08}
                metalness={0.1}
                clearcoat={1}
                transparent
                opacity={0.8}
              />
            </mesh>

            {/* 8 Folded Pastel Baby-Blue Guest Napkins & Place Settings */}
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
              const ang = (i * Math.PI) / 4 + 0.2;
              const px = Math.cos(ang) * 1.08;
              const pz = Math.sin(ang) * 1.08;
              return (
                <group key={i} position={[px, 0.91, pz]} rotation-y={-ang}>
                  <mesh>
                    <cylinderGeometry args={[0.11, 0.11, 0.012, 16]} />
                    <meshStandardMaterial color="#ffffff" roughness={0.2} />
                  </mesh>
                  <mesh position={[0, 0.013, 0]}>
                    <boxGeometry args={[0.12, 0.015, 0.085]} />
                    <meshStandardMaterial color="#93c5fd" roughness={0.45} />
                  </mesh>
                </group>
              );
            })}

            {/* ALL 8 GOURMET COURSES ON EVERY SINGLE BANQUET TABLE (Individually Clickable!) */}
            {FEAST_COURSES.map((course, idx) => {
              const isCenterHotpot = course.angleRad < 0;
              const radius = 0.56;
              const dx = isCenterHotpot ? 0 : Math.cos(course.angleRad) * radius;
              const dz = isCenterHotpot ? 0 : Math.sin(course.angleRad) * radius;
              const dishKey = `${table.id}-${course.id}`;
              const isDishHovered = hoveredDishKey === dishKey;
              const plateRadius = isCenterHotpot ? 0.21 : 0.175;

              return (
                <group
                  key={course.id}
                  position={[dx, 0.94, dz]}
                  scale={isDishHovered ? 1.18 : 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    playClickChime(soundEnabled);
                    openHotspotModal(
                      {
                        kind: "feast_dish",
                        dishId: course.id,
                        tableName: fullTableTitle,
                      },
                      { standPos: cameraStandPos, lookAt: [tx + dx * 0.4, 0.96, tz + dz * 0.4] },
                    );
                  }}
                  onPointerOver={(e) => {
                    e.stopPropagation();
                    setHoveredTableId(table.id);
                    setHoveredDishKey(dishKey);
                    setHoveredLabel(`${table.name} • ${course.code}: ${course.name} (Click xem món)`);
                    document.body.style.cursor = "pointer";
                  }}
                  onPointerOut={() => {
                    setHoveredDishKey(null);
                    setHoveredTableId(null);
                    setHoveredLabel(null);
                    document.body.style.cursor = "auto";
                  }}
                >
                  <mesh castShadow>
                    <cylinderGeometry
                      args={[plateRadius, plateRadius * 0.86, isCenterHotpot ? 0.1 : 0.03, 24]}
                    />
                    <meshStandardMaterial
                      color={isDishHovered ? "#e0f2fe" : "#ffffff"}
                      emissive={isDishHovered ? "#38bdf8" : "#000000"}
                      emissiveIntensity={isDishHovered ? 0.5 : 0}
                      roughness={0.18}
                      metalness={0.2}
                    />
                  </mesh>

                  <mesh
                    rotation-x={-Math.PI / 2}
                    position={[0, isCenterHotpot ? 0.053 : 0.017, 0]}
                  >
                    <circleGeometry args={[plateRadius * 0.88, 24]} />
                    <meshBasicMaterial map={dishTextures[idx]} />
                  </mesh>
                </group>
              );
            })}

            {/* 6 White Chiavari Chairs with Pastel Baby-Blue Satin Bows around Each Table */}
            {[0, 1, 2, 3, 4, 5].map((cIdx) => {
              const ang = (cIdx * Math.PI) / 3 + 0.52;
              const chX = Math.cos(ang) * 1.66;
              const chZ = Math.sin(ang) * 1.66;
              return (
                <group key={cIdx} position={[chX, 0, chZ]} rotation-y={-ang + Math.PI / 2}>
                  <mesh position={[0, 0.25, 0]} castShadow>
                    <cylinderGeometry args={[0.2, 0.2, 0.5, 12]} />
                    <meshStandardMaterial color="#f8fafc" roughness={0.35} wireframe={wireframe} />
                  </mesh>
                  <mesh position={[0, 0.66, -0.17]} castShadow>
                    <boxGeometry args={[0.36, 0.5, 0.045]} />
                    <meshStandardMaterial color="#ffffff" roughness={0.35} wireframe={wireframe} />
                  </mesh>
                  <mesh position={[0, 0.64, -0.205]}>
                    <boxGeometry args={[0.37, 0.13, 0.028]} />
                    <meshStandardMaterial color="#93c5fd" roughness={0.4} />
                  </mesh>
                </group>
              );
            })}

            {/* Subtle Floating Table Name Card on Every Table (Click-enabled!) */}
            {tIdx < 2 ? (
              <HotspotMarker3D
                position={[0, 1.55, 0]}
                label={`${table.name} • Click Xem Mâm Cỗ`}
                badgeText={table.side === "left" ? "DÃY BÀN NHÀ TRAI" : "DÃY BÀN NHÀ GÁI"}
                accentColor="#0284c7"
                scale={0.92}
                onActivate={() =>
                  openHotspotModal(
                    { kind: "feast_menu", tableName: fullTableTitle },
                    { standPos: cameraStandPos, lookAt: lookAtTarget },
                  )
                }
              />
            ) : (
              <Billboard position={[0, 1.38, 0]}>
                <mesh
                  onClick={(e) => {
                    e.stopPropagation();
                    playClickChime(soundEnabled);
                    openHotspotModal(
                      { kind: "feast_menu", tableName: fullTableTitle },
                      { standPos: cameraStandPos, lookAt: lookAtTarget },
                    );
                  }}
                  onPointerOver={(e) => {
                    e.stopPropagation();
                    setHoveredTableId(table.id);
                    setHoveredLabel(`${fullTableTitle} • Click xem Mâm Cỗ 8 Món`);
                    document.body.style.cursor = "pointer";
                  }}
                  onPointerOut={() => {
                    setHoveredTableId(null);
                    setHoveredLabel(null);
                    document.body.style.cursor = "auto";
                  }}
                >
                  <planeGeometry args={[1.26, 0.24]} />
                  <meshBasicMaterial
                    color={isTableHovered ? "#0284c7" : "#1e3a5f"}
                    transparent
                    opacity={isTableHovered ? 0.95 : 0.78}
                  />
                </mesh>
                <Text
                  position={[0, 0.025, 0.01]}
                  fontSize={0.072}
                  color="#ffffff"
                  anchorX="center"
                  anchorY="middle"
                >
                  {table.name}
                </Text>
                <Text
                  position={[0, -0.062, 0.01]}
                  fontSize={0.046}
                  color="#bae6fd"
                  anchorX="center"
                  anchorY="middle"
                >
                  CLICK XEM MÂM CỖ
                </Text>
              </Billboard>
            )}
          </group>
        );
      })}
    </group>
  );
}
