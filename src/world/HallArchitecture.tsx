"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { CAMERA_POSITION_CURVE } from "@/world/cameraSpline";
import { PalaceExteriorFacade } from "@/world/PalaceExteriorFacade";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import {
  createVaultSkyMuralTexture,
  createVaultStarrySkyTexture,
} from "@/world/materials/vaultSkyMural";

interface HallArchitectureProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

const SIDE_BAY_Z = [28, 14, 0, -14, -28, -40];
const VAULT_RIB_Z = [32, 20, 8, -4, -16, -28, -40];
const VAULT_RADIUS = 27.3;
const VAULT_RISE = 2.0;

/** Switch ceiling mural between starry night sky ("starry") and pastel day sky ("day"). */
const CEILING_SKY: "starry" | "day" = "starry";

function hashStar(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** 300 gently twinkling star points hugging the curved barrel-vault ceiling in 3 staggered phases. */
function VaultTwinkleStars({ sparkleMap }: { sparkleMap: THREE.Texture }) {
  const matRefs = useRef<(THREE.PointsMaterial | null)[]>([]);

  const layers = useMemo(() => {
    const buckets: number[][] = [[], [], []];
    const total = 300;
    for (let i = 0; i < total; i++) {
      const theta = 0.08 + hashStar(i, 1) * (Math.PI - 0.16);
      const x = -Math.cos(theta) * (VAULT_RADIUS - 0.18);
      const y = 12.8 + Math.sin(theta) * (VAULT_RISE - 0.08);
      const z = -46.2 + hashStar(i, 2) * 81.4;
      buckets[i % 3].push(x, y, z);
    }
    return buckets.map((arr) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
      return g;
    });
  }, []);

  useEffect(() => {
    return () => {
      layers.forEach((g) => g.dispose());
    };
  }, [layers]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    matRefs.current.forEach((m, idx) => {
      if (!m) return;
      const pulse = 0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.7 + idx * 2.1), 2.2);
      m.opacity = 0.68 * pulse;
    });
  });

  const colors = ["#ffffff", "#fff3d6", "#e4edf8"];
  const sizes = [0.3, 0.28, 0.25];

  return (
    <group>
      {layers.map((geo, idx) => (
        <points key={idx} geometry={geo} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <pointsMaterial
            ref={(m: THREE.PointsMaterial | null) => {
              matRefs.current[idx] = m;
            }}
            map={sparkleMap}
            color={colors[idx]}
            size={sizes[idx]}
            transparent
            opacity={0.75}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            sizeAttenuation
            toneMapped={false}
          />
        </points>
      ))}
    </group>
  );
}

export function HallArchitecture({ wireframe }: HallArchitectureProps) {
  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    carraraAoMap,
    carraraTileRunnerMap,
    carraraRunnerNormalMap,
    carraraRunnerRoughnessMap,
    pleatedSilkMap,
    pleatedSilkNormalMap,
    metalRoughnessMap,
    metalNormalMap,
    galleryAlphaLeftMap,
    galleryAlphaRightMap,
    sparkleGlowMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const skyMuralMap = useMemo(
    () => (CEILING_SKY === "starry" ? createVaultStarrySkyTexture() : createVaultSkyMuralTexture()),
    [],
  );

  useEffect(() => {
    return () => {
      skyMuralMap.dispose();
    };
  }, [skyMuralMap]);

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
      opacity: 0.2,
    });
    const line = new THREE.Line(geo, mat);
    line.raycast = NOOP_RAYCAST;
    return { guideLine: line, lineMat: mat };
  }, []);

  useEffect(() => {
    lineMat.opacity = wireframe ? 0.95 : 0.16;
  }, [wireframe, lineMat]);

  // Shared single-pass architectural clear glass material for the 12 Arched French Gallery Windows
  const galleryGlassMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: "#dff0ff",
        metalness: 0.04,
        roughness: 0.025,
        transparent: true,
        opacity: 0.28,
        ior: 1.52,
        reflectivity: 0.95,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        specularIntensity: 1.0,
        envMapIntensity: 1.85,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    galleryGlassMat.wireframe = wireframe;
  }, [galleryGlassMat, wireframe]);

  return (
    <group>
      {/* Grand Neo-Classical European Royal Palace & Castle Exterior */}
      <PalaceExteriorFacade wireframe={wireframe} />

      {/* Indoor Ballroom + Upper Entrance Terrace Italian Calacatta Marble Floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -1.25]} receiveShadow raycast={NOOP_RAYCAST}>
        <planeGeometry args={[56, 91.5, 1, 1]} />
        <meshPhysicalMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          normalScale={[0.38, 0.38]}
          roughnessMap={carraraRoughnessMap}
          aoMap={carraraAoMap}
          aoMapIntensity={0.65}
          color="#f6f9fc"
          roughness={0.95}
          metalness={0.02}
          clearcoat={0.55}
          clearcoatRoughness={0.14}
          envMapIntensity={0.95}
          wireframe={wireframe}
        />
      </mesh>

      {/* Wide 6.8m Center Mirror-Glazed Calacatta Ceremony & Terrace Runner (Single-Pass PBR) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.009, 1.5]} receiveShadow raycast={NOOP_RAYCAST}>
        <planeGeometry args={[6.8, 86, 1, 1]} />
        <meshPhysicalMaterial
          map={carraraTileRunnerMap}
          normalMap={carraraRunnerNormalMap}
          normalScale={[0.18, 0.18]}
          roughnessMap={carraraRunnerRoughnessMap}
          aoMap={carraraAoMap}
          aoMapIntensity={0.42}
          color="#f6fafe"
          roughness={0.72}
          metalness={0.03}
          reflectivity={0.9}
          clearcoat={1.0}
          clearcoatRoughness={0.04}
          envMapIntensity={1.35}
          wireframe={wireframe}
        />
      </mesh>

      {/* Brushed Champagne Gold & Pastel Azure Double Inlay Borders along the 6.8m Mirror Runner */}
      {[-3.44, 3.44].map((x, idx) => (
        <group key={idx}>
          <mesh rotation-x={-Math.PI / 2} position={[x, 0.013, 1.5]} receiveShadow raycast={NOOP_RAYCAST}>
            <planeGeometry args={[0.14, 86]} />
            <meshStandardMaterial
              color="#8cc0f6"
              roughness={0.24}
              metalness={0.15}
              envMapIntensity={1.0}
            />
          </mesh>
          <mesh
            rotation-x={-Math.PI / 2}
            position={[x < 0 ? x + 0.1 : x - 0.1, 0.014, 1.5]}
            receiveShadow
            raycast={NOOP_RAYCAST}
          >
            <planeGeometry args={[0.04, 86]} />
            <meshStandardMaterial
              color="#e6c37a"
              metalness={0.96}
              roughness={0.92}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              normalScale={[0.25, 0.25]}
              envMapIntensity={1.4}
            />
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
        const wallAlphaMap = xSide < 0 ? galleryAlphaLeftMap : galleryAlphaRightMap;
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
                normalMap={pleatedSilkNormalMap}
                normalScale={[0.45, 0.45]}
                alphaMap={wallAlphaMap}
                alphaTest={0.5}
                side={THREE.DoubleSide}
                color="#f2f6fa"
                roughness={0.52}
                metalness={0.02}
                wireframe={wireframe}
              />
            </mesh>

            {/* Interior Sculpted Cornice Band */}
            <mesh position={[xSide + inwardSign * 0.22, 12.55, -5.5]} receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.48, 0.44, 83.0]} />
              <meshStandardMaterial
                map={carraraMarbleMap}
                normalMap={carraraNormalMap}
                normalScale={[0.3, 0.3]}
                roughnessMap={carraraRoughnessMap}
                color="#f8f8f7"
                roughness={1.1}
                wireframe={wireframe}
              />
            </mesh>

            {/* Transparent Architectural French Arched Gallery Windows + Interior Fluted Pilasters */}
            {SIDE_BAY_Z.map((bz) => (
              <group
                key={bz}
                position={[xSide + inwardSign * 0.08, 5.5, bz]}
                rotation-y={xSide < 0 ? Math.PI / 2 : -Math.PI / 2}
              >
                <mesh raycast={NOOP_RAYCAST} material={galleryGlassMat}>
                  <planeGeometry args={[8.4, 8.2]} />
                </mesh>
                <mesh position={[0, 4.1, 0.01]} raycast={NOOP_RAYCAST} material={galleryGlassMat}>
                  <circleGeometry args={[4.2, 24, 0, Math.PI]} />
                </mesh>
                {[-2.1, 0, 2.1].map((mx) => (
                  <mesh key={mx} position={[mx, 1.0, 0.03]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                    <planeGeometry args={[0.09, 10.4]} />
                    <meshStandardMaterial
                      color="#f1ece3"
                      roughness={0.38}
                      metalness={0.05}
                    />
                  </mesh>
                ))}
                {[-1.4, 1.4, 4.05].map((my) => (
                  <mesh key={my} position={[0, my, 0.03]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                    <planeGeometry args={[8.4, 0.09]} />
                    <meshStandardMaterial
                      color="#f1ece3"
                      roughness={0.38}
                      metalness={0.05}
                    />
                  </mesh>
                ))}
                {/* Flanking Interior Corinthian Pilaster */}
                <mesh position={[5.6, 0.8, 0.14]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[0.72, 12.2, 0.32]} />
                  <meshStandardMaterial
                    map={carraraMarbleMap}
                    normalMap={carraraNormalMap}
                    normalScale={[0.32, 0.32]}
                    roughnessMap={carraraRoughnessMap}
                    color="#f4efe7"
                    roughness={1.05}
                    wireframe={wireframe}
                  />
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
          normalMap={pleatedSilkNormalMap}
          normalScale={[0.45, 0.45]}
          color="#f1f6fb"
          roughness={0.5}
          wireframe={wireframe}
        />
      </mesh>

      {/* =================================================================== */}
      {/* CURVED BARREL-VAULT PURE WHITE FRENCH PLASTER CEILING               */}
      {/* Spring line y = 12.8 (wall top), crown y = 14.8 (< 15.2 roof limit) */}
      {/* =================================================================== */}
      <mesh
        position={[0, 12.8, -5.5]}
        rotation-x={Math.PI / 2}
        scale={[1, 1, VAULT_RISE / VAULT_RADIUS]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <cylinderGeometry args={[VAULT_RADIUS, VAULT_RADIUS, 83.2, 64, 1, true, Math.PI / 2, Math.PI]} />
        <meshStandardMaterial
          map={skyMuralMap}
          color="#ffffff"
          emissiveMap={skyMuralMap}
          emissive="#ffffff"
          emissiveIntensity={CEILING_SKY === "starry" ? 0.78 : 0.85}
          roughness={0.94}
          metalness={0.0}
          envMapIntensity={CEILING_SKY === "starry" ? 0.05 : 0.2}
          side={THREE.BackSide}
          wireframe={wireframe}
        />
      </mesh>

      {CEILING_SKY === "starry" && !wireframe && (
        <VaultTwinkleStars sparkleMap={sparkleGlowMap} />
      )}

      {/* Champagne Gold Perimeter Cornice & Coffer Framing Around All 4 Sides of the Vault */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Primary wall-to-vault Champagne Gold cornice border */}
          <mesh position={[side * 27.02, 12.82, -5.5]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.24, 0.14, 83.2]} />
            <meshStandardMaterial
              color="#e6c37a"
              metalness={0.95}
              roughness={0.86}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              normalScale={[0.25, 0.25]}
              envMapIntensity={1.5}
              wireframe={wireframe}
            />
          </mesh>
          {/* Secondary inner Champagne Gold fillet inset along the vault shoulder */}
          <mesh position={[side * 26.74, 13.06, -5.5]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.09, 0.08, 83.2]} />
            <meshStandardMaterial
              color="#ecd08e"
              metalness={0.95}
              roughness={0.84}
              roughnessMap={metalRoughnessMap}
              envMapIntensity={1.5}
              wireframe={wireframe}
            />
          </mesh>
          {/* Longitudinal Champagne Gold coffer trim line framing the central chandelier aisle */}
          <mesh position={[side * 11.5, 14.53, -5.5]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.09, 0.08, 82.6]} />
            <meshStandardMaterial
              color="#e6c37a"
              metalness={0.95}
              roughness={0.86}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              normalScale={[0.24, 0.24]}
              envMapIntensity={1.5}
              wireframe={wireframe}
            />
          </mesh>
        </group>
      ))}

      {/* Front (Entrance) & Rear (Stage) Curved Champagne Gold Vault Perimeter Arch Borders */}
      {[35.85, -46.65].map((endZ) => (
        <mesh
          key={endZ}
          position={[0, 12.8, endZ]}
          scale={[1, (VAULT_RISE - 0.08) / (VAULT_RADIUS - 0.35), 1]}
          raycast={NOOP_RAYCAST}
        >
          <torusGeometry args={[VAULT_RADIUS - 0.35, 0.095, 10, 64, Math.PI]} />
          <meshStandardMaterial
            color="#e6c37a"
            metalness={0.95}
            roughness={0.86}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            normalScale={[0.26, 0.26]}
            envMapIntensity={1.55}
            wireframe={wireframe}
          />
        </mesh>
      ))}

      {/* Transverse White Vault Ribs + Champagne Gold Lines following the curved ceiling */}
      {VAULT_RIB_Z.map((vz) => (
        <group key={vz} position={[0, 12.8, vz]}>
          <mesh scale={[1, (VAULT_RISE - 0.01) / (VAULT_RADIUS - 0.08), 1]} receiveShadow raycast={NOOP_RAYCAST}>
            <torusGeometry args={[VAULT_RADIUS - 0.08, 0.24, 10, 64, Math.PI]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive="#ffffff"
              emissiveIntensity={0.4}
              roughness={0.7}
              metalness={0.0}
              envMapIntensity={0.25}
              wireframe={wireframe}
            />
          </mesh>
          <mesh scale={[1, (VAULT_RISE - 0.1) / (VAULT_RADIUS - 0.4), 1]} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[VAULT_RADIUS - 0.4, 0.065, 8, 64, Math.PI]} />
            <meshStandardMaterial
              color="#e6c37a"
              metalness={0.96}
              roughness={0.92}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              normalScale={[0.28, 0.28]}
              envMapIntensity={1.4}
              wireframe={wireframe}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
