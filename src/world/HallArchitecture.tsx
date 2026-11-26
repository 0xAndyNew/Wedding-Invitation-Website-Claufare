"use client";

import { useEffect, useMemo } from "react";
import { MeshReflectorMaterial } from "@react-three/drei";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { CAMERA_POSITION_CURVE } from "@/world/cameraSpline";
import { PalaceExteriorFacade } from "@/world/PalaceExteriorFacade";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface HallArchitectureProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

const SIDE_BAY_Z = [28, 14, 0, -14, -28, -40];
const VAULT_RIB_Z = [32, 20, 8, -4, -16, -28, -40];

export function HallArchitecture({ wireframe }: HallArchitectureProps) {
  const qualityTier = useWeddingStore((s) => s.qualityTier);
  const { carraraMarbleMap, carraraTileRunnerMap, pleatedSilkMap, pleatedSilkBumpMap } = useMemo(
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
    lineMat.opacity = wireframe ? 0.95 : 0.22;
  }, [wireframe, lineMat]);

  return (
    <group>
      {/* Grand Neo-Classical European Royal Palace & Castle Exterior */}
      <PalaceExteriorFacade wireframe={wireframe} />

      {/* Indoor Ballroom + Upper Entrance Terrace Italian Calacatta Marble Floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -1.25]} receiveShadow raycast={NOOP_RAYCAST}>
        <planeGeometry args={[56, 91.5, 1, 1]} />
        <meshPhysicalMaterial
          map={carraraMarbleMap}
          color="#ffffff"
          roughness={0.16}
          metalness={0.04}
          clearcoat={0.72}
          clearcoatRoughness={0.12}
          wireframe={wireframe}
        />
      </mesh>

      {/* Wide 6.8m Center Mirror-Reflective Ceremony & Terrace Runner */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.009, 1.5]} receiveShadow raycast={NOOP_RAYCAST}>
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

      {/* Brushed Gold & Pastel Baby-Blue Double Inlay Borders along the 6.8m Mirror Runner */}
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
            <meshStandardMaterial color="#dfc07a" roughness={0.2} metalness={0.8} />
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
      {/* INTERIOR ROYAL BALLROOM ARCHED GALLERIES (x = ±27.3m)               */}
      {/* =================================================================== */}
      {[-27.3, 27.3].map((xSide, sIdx) => {
        const inwardSign = xSide < 0 ? 1 : -1;
        return (
          <group key={sIdx}>
            <mesh
              position={[xSide, 6.4, -5.5]}
              rotation-y={xSide < 0 ? Math.PI / 2 : -Math.PI / 2}
              receiveShadow
              raycast={NOOP_RAYCAST}
            >
              <planeGeometry args={[83.0, 12.8]} />
              <meshStandardMaterial
                map={pleatedSilkMap}
                bumpMap={pleatedSilkBumpMap}
                bumpScale={0.02}
                color="#fbfdff"
                roughness={0.42}
                wireframe={wireframe}
              />
            </mesh>

            {/* Interior Sculpted Cornice Band */}
            <mesh position={[xSide + inwardSign * 0.22, 12.55, -5.5]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.48, 0.44, 83.0]} />
              <meshStandardMaterial map={carraraMarbleMap} color="#fdfaf3" roughness={0.3} wireframe={wireframe} />
            </mesh>

            {/* Sunlit Arched French Gallery Windows + Interior Fluted Pilasters */}
            {SIDE_BAY_Z.map((bz) => (
              <group
                key={bz}
                position={[xSide + inwardSign * 0.08, 5.5, bz]}
                rotation-y={xSide < 0 ? Math.PI / 2 : -Math.PI / 2}
              >
                <mesh raycast={NOOP_RAYCAST}>
                  <planeGeometry args={[8.4, 8.2]} />
                  <meshPhysicalMaterial
                    color="#d8eeff"
                    emissive="#bae6fd"
                    emissiveIntensity={0.28}
                    roughness={0.08}
                    clearcoat={0.9}
                    wireframe={wireframe}
                  />
                </mesh>
                <mesh position={[0, 4.1, 0.01]} raycast={NOOP_RAYCAST}>
                  <circleGeometry args={[4.2, 24, 0, Math.PI]} />
                  <meshPhysicalMaterial
                    color="#c5e4ff"
                    emissive="#93c5fd"
                    emissiveIntensity={0.26}
                    roughness={0.08}
                    clearcoat={0.9}
                    wireframe={wireframe}
                  />
                </mesh>
                {[-2.1, 0, 2.1].map((mx) => (
                  <mesh key={mx} position={[mx, 1.0, 0.03]} raycast={NOOP_RAYCAST}>
                    <planeGeometry args={[0.09, 10.4]} />
                    <meshStandardMaterial color="#fdfaf3" roughness={0.3} />
                  </mesh>
                ))}
                {[-1.4, 1.4, 4.05].map((my) => (
                  <mesh key={my} position={[0, my, 0.03]} raycast={NOOP_RAYCAST}>
                    <planeGeometry args={[8.4, 0.09]} />
                    <meshStandardMaterial color="#fdfaf3" roughness={0.3} />
                  </mesh>
                ))}
                {/* Flanking Interior Corinthian Pilaster */}
                <mesh position={[5.6, 0.8, 0.14]} raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[0.72, 12.2, 0.32]} />
                  <meshStandardMaterial map={carraraMarbleMap} color="#fdfaf3" roughness={0.28} wireframe={wireframe} />
                </mesh>
              </group>
            ))}
          </group>
        );
      })}

      {/* Back Stage Interior Palace Wall (z = -46.8) */}
      <mesh position={[0, 6.4, -46.8]} receiveShadow raycast={NOOP_RAYCAST}>
        <planeGeometry args={[55.0, 12.8]} />
        <meshStandardMaterial
          map={pleatedSilkMap}
          color="#f8fbff"
          roughness={0.4}
          wireframe={wireframe}
        />
      </mesh>

      {/* =================================================================== */}
      {/* COFFERED BARREL-VAULTED PALACE CEILING (Strictly under y = 15.2m!)  */}
      {/* =================================================================== */}
      <mesh rotation-x={Math.PI / 2} position={[0, 13.85, -5.5]} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[55.0, 83.2]} />
        <meshStandardMaterial
          map={carraraMarbleMap}
          color="#f7fbff"
          emissive="#e0f2fe"
          emissiveIntensity={0.22}
          roughness={0.38}
          wireframe={wireframe}
        />
      </mesh>

      {/* Transverse Sculpted Ivory & Gold Coffered Ceiling Vault Arches */}
      {VAULT_RIB_Z.map((vz) => (
        <group key={vz} position={[0, 12.5, vz]}>
          <mesh scale={[1, 1.25 / 27.1, 1]} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[27.1, 0.24, 10, 48, Math.PI]} />
            <meshStandardMaterial map={carraraMarbleMap} color="#fdfaf3" roughness={0.3} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, -0.06, 0]} scale={[1, 1.22 / 26.85, 1]} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[26.85, 0.065, 8, 48, Math.PI]} />
            <meshStandardMaterial color="#dfc07a" metalness={0.82} roughness={0.24} wireframe={wireframe} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
