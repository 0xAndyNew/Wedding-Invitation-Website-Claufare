"use client";

import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Text } from "@react-three/drei";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";

interface HotspotMarker3DProps {
  position: [number, number, number];
  label: string;
  badgeText?: string;
  accentColor?: string;
  scale?: number;
  onActivate: () => void;
}

export function HotspotMarker3D({
  position,
  label,
  badgeText = "CLICK XEM",
  accentColor = "#38bdf8",
  scale = 1,
  onActivate,
}: HotspotMarker3DProps) {
  const ringRef = useRef<THREE.Mesh>(null);
  const gemRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (gemRef.current) {
      gemRef.current.rotation.y += delta * 1.4;
      gemRef.current.position.y = Math.sin(t * 2.6) * 0.06;
    }
    if (ringRef.current) {
      const pulse = 1 + Math.sin(t * 3.2) * 0.16 + (hovered ? 0.22 : 0);
      ringRef.current.scale.setScalar(pulse);
    }
  });

  return (
    <group position={position} scale={scale}>
      {/* Lightweight low-poly invisible hit sphere with drag guard */}
      <mesh
        onClick={(e) => {
          if (e.delta > 6 || liveTourState.isDraggingLook) return;
          e.stopPropagation();
          setHovered(false);
          useWeddingStore.getState().setHoveredLabel(null);
          document.body.style.cursor = "";
          playClickChime(useWeddingStore.getState().soundEnabled);
          onActivate();
        }}
        onPointerOver={(e) => {
          if (liveTourState.isDraggingLook) return;
          e.stopPropagation();
          setHovered(true);
          useWeddingStore.getState().setHoveredLabel(label);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          useWeddingStore.getState().setHoveredLabel(null);
          document.body.style.cursor = "";
        }}
      >
        <sphereGeometry args={[0.42, 8, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Pulsing Pastel Sky-Blue Halo Ring */}
      <mesh ref={ringRef} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.18, 0.26, 24]} />
        <meshBasicMaterial
          color={hovered ? "#ffffff" : accentColor}
          transparent
          opacity={hovered ? 0.95 : 0.72}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Floating Pearl-Azure Crystal Octahedron */}
      <mesh ref={gemRef}>
        <octahedronGeometry args={[0.13, 0]} />
        <meshStandardMaterial
          color={hovered ? "#ffffff" : "#bae6fd"}
          emissive={hovered ? "#38bdf8" : "#7dd3fc"}
          emissiveIntensity={hovered ? 1.4 : 0.7}
          roughness={0.15}
          metalness={0.3}
        />
      </mesh>

      {/* Always-facing crisp 3D label pill */}
      <Billboard position={[0, 0.32, 0]}>
        <mesh position={[0, 0, -0.01]}>
          <planeGeometry args={[Math.max(1.22, label.length * 0.062), 0.27]} />
          <meshBasicMaterial
            color={hovered ? "#0f294a" : "#1e3a5f"}
            transparent
            opacity={hovered ? 0.94 : 0.84}
          />
        </mesh>
        <Text
          position={[0, 0.032, 0]}
          fontSize={0.076}
          color="#ffffff"
          anchorX="center"
          anchorY="middle"
        >
          {label}
        </Text>
        <Text
          position={[0, -0.068, 0]}
          fontSize={0.052}
          color="#bae6fd"
          anchorX="center"
          anchorY="middle"
        >
          {badgeText}
        </Text>
      </Billboard>
    </group>
  );
}
