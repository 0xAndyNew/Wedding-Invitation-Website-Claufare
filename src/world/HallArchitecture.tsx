"use client";

import { useEffect, useMemo } from "react";
import { MeshReflectorMaterial } from "@react-three/drei";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { CAMERA_POSITION_CURVE } from "@/world/cameraSpline";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface HallArchitectureProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

export function HallArchitecture({ wireframe }: HallArchitectureProps) {
  const qualityTier = useWeddingStore((s) => s.qualityTier);
  const { carraraMarbleMap, carraraTileRunnerMap, pleatedSilkMap } = useMemo(
    () => getWeddingProceduralTextures(),
    [],
  );

  const { guideLine, lineMat } = useMemo(() => {
    const pts = CAMERA_POSITION_CURVE.getPoints(130).map((p) => {
      let floorY = 0.03;
      if (p.z > 53.5) floorY = -1.73;
      else if (p.z > 44.5) floorY = -((p.z - 44.5) / 9.0) * 1.76 + 0.03;
      return new THREE.Vector3(p.x * 0.35, floorY, p.z);
    });
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: "#7dd3fc",
      transparent: true,
      opacity: 0.3,
    });
    const line = new THREE.Line(geo, mat);
    line.raycast = NOOP_RAYCAST;
    return { guideLine: line, lineMat: mat };
  }, []);

  useEffect(() => {
    lineMat.opacity = wireframe ? 0.95 : 0.24;
  }, [wireframe, lineMat]);

  const sideBayZPositions = useMemo(() => [28, 12, -4, -20, -36], []);
  const silkSwagZPositions = useMemo(() => [30, 16, 2, -12, -26, -38], []);

  return (
    <group>
      {/* Indoor Ballroom + Upper Entrance Terrace Italian Calacatta Marble Floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -1.25]} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[56, 91.5, 1, 1]} />
        <meshPhysicalMaterial
          map={carraraMarbleMap}
          color="#ffffff"
          roughness={0.15}
          metalness={0.04}
          clearcoat={0.75}
          clearcoatRoughness={0.12}
          wireframe={wireframe}
        />
      </mesh>

      {/* Wide 6.8m Center Real Mirror-Reflective Ceremony & Terrace Runner! */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.009, 1.5]} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[6.8, 86, 1, 1]} />
        {qualityTier === "high" && !wireframe ? (
          <MeshReflectorMaterial
            map={carraraTileRunnerMap}
            color="#f8fcff"
            resolution={512}
            blur={[0, 0]}
            mixBlur={0}
            mixStrength={0.44}
            mirror={0.38}
            roughness={0.09}
            metalness={0.06}
          />
        ) : (
          <meshPhysicalMaterial
            map={carraraTileRunnerMap}
            color="#ffffff"
            roughness={0.06}
            metalness={0.08}
            clearcoat={1}
            wireframe={wireframe}
          />
        )}
      </mesh>

      {/* Brushed Silver & Pastel Baby-Blue Double Inlay Borders along the 6.8m Mirror Runner */}
      {[-3.44, 3.44].map((x, idx) => (
        <group key={idx}>
          <mesh rotation-x={-Math.PI / 2} position={[x, 0.013, 1.5]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[0.14, 86]} />
            <meshStandardMaterial color="#93c5fd" roughness={0.22} metalness={0.35} />
          </mesh>
          <mesh
            rotation-x={-Math.PI / 2}
            position={[x < 0 ? x + 0.1 : x - 0.1, 0.014, 1.5]}
            raycast={NOOP_RAYCAST}
          >
            <planeGeometry args={[0.04, 86]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.18} metalness={0.75} />
          </mesh>
        </group>
      ))}

      <gridHelper
        args={[150, 100, "#38bdf8", "#bae6fd"]}
        position={[0, 0.018, 12]}
        visible={wireframe}
      />

      <primitive object={guideLine} />

      {/* =================================================================== */}
      {/* CLEAN LUMINOUS FRENCH ARCHED SIDE GALLERIES (Flush at x = ±27.4m)   */}
      {/* =================================================================== */}
      {[-27.4, 27.4].map((xSide, sIdx) => (
        <group key={sIdx}>
          <mesh
            position={[xSide, 6.4, -5.5]}
            rotation-y={xSide < 0 ? Math.PI / 2 : -Math.PI / 2}
            raycast={NOOP_RAYCAST}
          >
            <planeGeometry args={[83.0, 12.8]} />
            <meshBasicMaterial
              map={pleatedSilkMap}
              color="#f9fcff"
              toneMapped={false}
              wireframe={wireframe}
            />
          </mesh>

          {/* Luminous French Arched Sky-Glass Windows with Delicate White Mullions */}
          {sideBayZPositions.map((bz) => (
            <group
              key={bz}
              position={[xSide < 0 ? xSide + 0.07 : xSide - 0.07, 5.6, bz]}
              rotation-y={xSide < 0 ? Math.PI / 2 : -Math.PI / 2}
            >
              <mesh raycast={NOOP_RAYCAST}>
                <planeGeometry args={[10.2, 8.8]} />
                <meshBasicMaterial color="#e4f3ff" toneMapped={false} wireframe={wireframe} />
              </mesh>
              <mesh position={[0, 4.4, 0.01]} raycast={NOOP_RAYCAST}>
                <circleGeometry args={[5.1, 24, 0, Math.PI]} />
                <meshBasicMaterial color="#d6ecff" toneMapped={false} wireframe={wireframe} />
              </mesh>
              {/* Delicate Classical French Window Mullion Bars */}
              {[-2.5, 0, 2.5].map((mx) => (
                <mesh key={mx} position={[mx, 1.2, 0.02]} raycast={NOOP_RAYCAST}>
                  <planeGeometry args={[0.09, 11.2]} />
                  <meshBasicMaterial color="#ffffff" toneMapped={false} />
                </mesh>
              ))}
              {[-1.5, 1.5, 4.3].map((my) => (
                <mesh key={my} position={[0, my, 0.02]} raycast={NOOP_RAYCAST}>
                  <planeGeometry args={[10.2, 0.09]} />
                  <meshBasicMaterial color="#ffffff" toneMapped={false} />
                </mesh>
              ))}
            </group>
          ))}

          {/* Single Outer Corner Marble Pilaster at z = +36.0 */}
          <mesh position={[xSide, 6.4, 36.0]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.8, 12.8, 0.8]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              color="#ffffff"
              roughness={0.24}
              wireframe={wireframe}
            />
          </mesh>
        </group>
      ))}

      {/* Slim Front Sky-Cornice Crown Moulding at z = +36.0 */}
      <mesh position={[0, 12.68, 36.0]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[55.6, 0.28, 0.48]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} wireframe={wireframe} />
      </mesh>

      {/* Back Stage Grand Silk Wall (z = -46.8) */}
      <mesh position={[0, 6.4, -46.8]} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[55.0, 12.8]} />
        <meshBasicMaterial
          map={pleatedSilkMap}
          color="#f7fbff"
          toneMapped={false}
          wireframe={wireframe}
        />
      </mesh>

      {/* Luminous Pearl-White Sky-Silk Canopy + Romantic Draped Chiffon Swags */}
      <mesh rotation-x={Math.PI / 2} position={[0, 12.8, -5.5]} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[55.0, 83]} />
        <meshBasicMaterial color="#f6fbff" toneMapped={false} wireframe={wireframe} />
      </mesh>

      {silkSwagZPositions.map((sz) => (
        <mesh
          key={sz}
          position={[0, 12.42, sz]}
          rotation-x={Math.PI / 2}
          scale={[1, 0.16, 1]}
          raycast={NOOP_RAYCAST}
        >
          <cylinderGeometry args={[27.2, 27.2, 2.2, 24, 1, true, 0, Math.PI]} />
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.72}
            side={THREE.DoubleSide}
            toneMapped={false}
            wireframe={wireframe}
          />
        </mesh>
      ))}
    </group>
  );
}
