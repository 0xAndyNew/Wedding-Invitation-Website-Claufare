"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { CAMERA_POSITION_CURVE } from "@/world/cameraSpline";

interface HallArchitectureProps {
  wireframe: boolean;
}

export function HallArchitecture({ wireframe }: HallArchitectureProps) {
  const { guideLine, lineMat } = useMemo(() => {
    const pts = CAMERA_POSITION_CURVE.getPoints(90).map(
      (p) => new THREE.Vector3(p.x * 0.35, 0.03, p.z),
    );
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: "#7dd3fc",
      transparent: true,
      opacity: 0.4,
    });
    const line = new THREE.Line(geo, mat);
    return { guideLine: line, lineMat: mat };
  }, []);

  useEffect(() => {
    lineMat.opacity = wireframe ? 0.95 : 0.35;
  }, [wireframe, lineMat]);

  const wallArchZPositions = useMemo(
    () => [30, 24, 18, 12, 6, 0, -6, -12, -18],
    [],
  );

  return (
    <group>
      {/* Main Pearl-White Blue-Veined Marble Ballroom Floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 5]} receiveShadow>
        <planeGeometry args={[24, 64, 24, 52]} />
        <meshPhysicalMaterial
          color="#f5faff"
          roughness={0.14}
          metalness={0.06}
          clearcoat={0.85}
          clearcoatRoughness={0.12}
          wireframe={wireframe}
        />
      </mesh>

      {/* Center Glossy Mirror-White Ceremony & Entrance Runner */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.008, 6]} receiveShadow>
        <planeGeometry args={[4.2, 58]} />
        <meshPhysicalMaterial
          color="#ffffff"
          roughness={0.06}
          metalness={0.1}
          clearcoat={1}
          clearcoatRoughness={0.05}
          wireframe={wireframe}
        />
      </mesh>

      {/* Pastel Baby-Blue Border Trim along the White Carpet Runner */}
      {[-2.12, 2.12].map((x, idx) => (
        <mesh key={idx} rotation-x={-Math.PI / 2} position={[x, 0.012, 6]}>
          <planeGeometry args={[0.09, 58]} />
          <meshStandardMaterial color="#93c5fd" roughness={0.3} metalness={0.25} />
        </mesh>
      ))}

      {/* Optional Architectural Grid Helper */}
      <gridHelper
        args={[66, 66, "#38bdf8", "#bae6fd"]}
        position={[0, 0.016, 5]}
        visible={wireframe}
      />

      {/* Subtle Glowing Camera Path Guide Line on Floor */}
      <primitive object={guideLine} />

      {/* =============================================================== */}
      {/* FULL 360-DEGREE ENCLOSED BALLROOM PERIMETER WALLS & ARCHED BAYS */}
      {/* =============================================================== */}
      {wallArchZPositions.map((z) => (
        <group key={z} position={[0, 0, z]}>
          {[-10.8, 10.8].map((xSide, idx) => (
            <group key={idx} position={[xSide, 0, 0]}>
              <mesh position={[0, 4.2, -2.8]} castShadow receiveShadow>
                <cylinderGeometry args={[0.32, 0.36, 8.4, 16]} />
                <meshStandardMaterial color="#ffffff" roughness={0.32} wireframe={wireframe} />
              </mesh>
              <mesh
                position={[xSide < 0 ? 0.04 : -0.04, 4.2, 0]}
                rotation-y={xSide < 0 ? Math.PI / 2 : -Math.PI / 2}
              >
                <planeGeometry args={[6.0, 8.4]} />
                <meshStandardMaterial color="#f8fcff" roughness={0.4} wireframe={wireframe} />
              </mesh>
              <mesh
                position={[xSide < 0 ? 0.12 : -0.12, 3.8, 0]}
                rotation-y={xSide < 0 ? Math.PI / 2 : -Math.PI / 2}
              >
                <planeGeometry args={[3.8, 6.4]} />
                <meshBasicMaterial color="#e0f2fe" transparent opacity={0.78} wireframe={wireframe} />
              </mesh>
            </group>
          ))}

          <mesh position={[0, 8.5, -2.8]}>
            <boxGeometry args={[22.0, 0.32, 0.45]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} wireframe={wireframe} />
          </mesh>
        </group>
      ))}

      {/* Back Stage Ballroom Wall (z = -21.8) for complete 360° enclosure */}
      <group position={[0, 4.4, -21.8]}>
        <mesh>
          <planeGeometry args={[22.0, 8.8]} />
          <meshStandardMaterial color="#f4f9ff" roughness={0.38} wireframe={wireframe} />
        </mesh>
      </group>

      {/* Grand Entrance Lobby Wall & Arched Glass Doors behind Viewer (z = +34.5) when turning 180°/360°! */}
      <group position={[0, 0, 34.5]} rotation-y={Math.PI}>
        <mesh position={[0, 4.4, 0]}>
          <planeGeometry args={[22.0, 8.8]} />
          <meshStandardMaterial color="#f4f9ff" roughness={0.38} wireframe={wireframe} />
        </mesh>
        {[-6.5, 0, 6.5].map((doorX, dIdx) => (
          <group key={dIdx} position={[doorX, 0, 0.08]}>
            <mesh position={[0, 3.2, 0]}>
              <planeGeometry args={[dIdx === 1 ? 4.4 : 3.0, 6.4]} />
              <meshBasicMaterial color="#dbeafe" wireframe={wireframe} />
            </mesh>
            {[-1, 1].map((s, sIdx) => (
              <mesh
                key={sIdx}
                position={[s * (dIdx === 1 ? 2.3 : 1.6), 3.4, 0.08]}
                castShadow
              >
                <cylinderGeometry args={[0.24, 0.28, 6.8, 16]} />
                <meshStandardMaterial color="#ffffff" roughness={0.3} wireframe={wireframe} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* Overhead Coffered Sky-Blue Luminous Ceiling Canopy */}
      <mesh rotation-x={Math.PI / 2} position={[0, 8.85, 5]}>
        <planeGeometry args={[22.2, 60]} />
        <meshBasicMaterial color="#eef8ff" wireframe={wireframe} />
      </mesh>
    </group>
  );
}
