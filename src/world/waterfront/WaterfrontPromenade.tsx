"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import {
  LOWER_PLAZA_Y,
  PENINSULA_CENTER_Z,
  PENINSULA_HALF_X,
  PENINSULA_HALF_Z,
  PENINSULA_Z_MAX,
  PENINSULA_Z_MIN,
  SEAWALL_BOTTOM_Y,
  createClassicalBalusterGeometry,
  createClassicalNewelUrnGeometry,
} from "@/world/waterfront/coastalLayout";

interface WaterfrontPromenadeProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

const CORNER_TOWERS: [number, number][] = [
  [-28.9, 36.7],
  [28.9, 36.7],
  [-28.9, -46.7],
  [28.9, -46.7],
];

const RAIL_X = PENINSULA_HALF_X - 0.35; // ±38.65
const RAIL_Z_MAX = PENINSULA_Z_MAX - 0.35; // +97.65
const RAIL_Z_MIN = PENINSULA_Z_MIN + 0.35; // -57.65

/**
 * Architectural waterfront foundation & coastal promenade surrounding Palais Royal:
 * 1. Solid limestone & ivory podium foundations beneath all 4 corner castle towers & palace flanks (fixes floating towers)
 * 2. Continuous Carrara marble side & rear waterfront esplanade flush with the lower plaza (y = -1.76m)
 * 3. Stepped classical limestone/granite seawall embankment descending cleanly into the bay (y = -4.25m .. -1.76m)
 * 4. Classical Carrara marble balustrade, stone newel pedestals, sculpted urns & European promenade globe lamps
 */
export function WaterfrontPromenade({ wireframe }: WaterfrontPromenadeProps) {
  const nightMode = useWeddingStore((s) => s.nightMode);
  const nightMixRef = useRef(nightMode ? 1 : 0);

  const balusterInstRef = useRef<THREE.InstancedMesh>(null);
  const pedestalInstRef = useRef<THREE.InstancedMesh>(null);
  const urnInstRef = useRef<THREE.InstancedMesh>(null);
  const lampPostInstRef = useRef<THREE.InstancedMesh>(null);
  const lampGlobeInstRef = useRef<THREE.InstancedMesh>(null);
  const lampCapInstRef = useRef<THREE.InstancedMesh>(null);
  const buttressInstRef = useRef<THREE.InstancedMesh>(null);
  const lampGlowGroupRef = useRef<THREE.Group>(null);
  const lampGlobeMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    carraraAoMap,
    limestoneAshlarMap,
    limestoneNormalMap,
    limestoneRoughnessMap,
    limestoneAoMap,
    metalRoughnessMap,
    metalNormalMap,
    sparkleGlowMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  // Cloned textures with world-proportioned repeats so esplanade & seawall match courtyard tile density
  const materials = useMemo(() => {
    const sideFloorMap = carraraMarbleMap.clone();
    sideFloorMap.repeat.set(3, 24);
    sideFloorMap.needsUpdate = true;

    const sideFloorNorm = carraraNormalMap.clone();
    sideFloorNorm.repeat.set(3, 24);
    sideFloorNorm.needsUpdate = true;

    const sideFloorRough = carraraRoughnessMap.clone();
    sideFloorRough.repeat.set(3, 24);
    sideFloorRough.needsUpdate = true;

    const rearFloorMap = carraraMarbleMap.clone();
    rearFloorMap.repeat.set(14, 3);
    rearFloorMap.needsUpdate = true;

    const rearFloorNorm = carraraNormalMap.clone();
    rearFloorNorm.repeat.set(14, 3);
    rearFloorNorm.needsUpdate = true;

    const seawallLongMap = limestoneAshlarMap.clone();
    seawallLongMap.repeat.set(22, 0.9);
    seawallLongMap.needsUpdate = true;

    const seawallLongNorm = limestoneNormalMap.clone();
    seawallLongNorm.repeat.set(22, 0.9);
    seawallLongNorm.needsUpdate = true;

    const seawallLongRough = limestoneRoughnessMap.clone();
    seawallLongRough.repeat.set(22, 0.9);
    seawallLongRough.needsUpdate = true;

    const seawallShortMap = limestoneAshlarMap.clone();
    seawallShortMap.repeat.set(11, 0.9);
    seawallShortMap.needsUpdate = true;

    const seawallShortNorm = limestoneNormalMap.clone();
    seawallShortNorm.repeat.set(11, 0.9);
    seawallShortNorm.needsUpdate = true;

    const sideEsplanadeMat = new THREE.MeshStandardMaterial({
      map: sideFloorMap,
      normalMap: sideFloorNorm,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughnessMap: sideFloorRough,
      color: "#eef3f8",
      roughness: 1.0,
      envMapIntensity: 0.9,
    });

    const rearEsplanadeMat = new THREE.MeshStandardMaterial({
      map: rearFloorMap,
      normalMap: rearFloorNorm,
      normalScale: new THREE.Vector2(0.38, 0.38),
      color: "#eef3f8",
      roughness: 0.85,
      envMapIntensity: 0.9,
    });

    const seawallLongMat = new THREE.MeshStandardMaterial({
      map: seawallLongMap,
      normalMap: seawallLongNorm,
      normalScale: new THREE.Vector2(0.82, 0.82),
      roughnessMap: seawallLongRough,
      color: "#ddd8ce",
      roughness: 1.0,
      metalness: 0.02,
    });

    const seawallShortMat = new THREE.MeshStandardMaterial({
      map: seawallShortMap,
      normalMap: seawallShortNorm,
      normalScale: new THREE.Vector2(0.82, 0.82),
      color: "#ddd8ce",
      roughness: 0.96,
      metalness: 0.02,
    });

    const wetGraniteMat = new THREE.MeshStandardMaterial({
      map: limestoneAshlarMap,
      normalMap: limestoneNormalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      color: "#8f989e",
      roughness: 0.42,
      metalness: 0.06,
      envMapIntensity: 1.15,
    });

    const podiumStoneMat = new THREE.MeshStandardMaterial({
      map: limestoneAshlarMap,
      normalMap: limestoneNormalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: limestoneRoughnessMap,
      aoMap: limestoneAoMap,
      aoMapIntensity: 0.65,
      color: "#ecebe6",
      roughness: 1.0,
      metalness: 0.02,
    });

    const carvedMarbleMat = new THREE.MeshStandardMaterial({
      map: carraraMarbleMap,
      normalMap: carraraNormalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: carraraRoughnessMap,
      aoMap: carraraAoMap,
      aoMapIntensity: 0.55,
      color: "#f4f0e8",
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.88,
    });

    const bronzeLampMat = new THREE.MeshStandardMaterial({
      color: "#434c56",
      metalness: 0.84,
      roughness: 0.55,
      roughnessMap: metalRoughnessMap,
      normalMap: metalNormalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      envMapIntensity: 1.15,
    });

    return {
      sideEsplanadeMat,
      rearEsplanadeMat,
      seawallLongMat,
      seawallShortMat,
      wetGraniteMat,
      podiumStoneMat,
      carvedMarbleMat,
      bronzeLampMat,
      disposableTextures: [
        sideFloorMap,
        sideFloorNorm,
        sideFloorRough,
        rearFloorMap,
        rearFloorNorm,
        seawallLongMap,
        seawallLongNorm,
        seawallLongRough,
        seawallShortMap,
        seawallShortNorm,
      ],
    };
  }, [
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    carraraAoMap,
    limestoneAshlarMap,
    limestoneNormalMap,
    limestoneRoughnessMap,
    limestoneAoMap,
    metalRoughnessMap,
    metalNormalMap,
  ]);

  useEffect(() => {
    const mats = [
      materials.sideEsplanadeMat,
      materials.rearEsplanadeMat,
      materials.seawallLongMat,
      materials.seawallShortMat,
      materials.wetGraniteMat,
      materials.podiumStoneMat,
      materials.carvedMarbleMat,
      materials.bronzeLampMat,
    ];
    mats.forEach((m) => {
      m.wireframe = wireframe;
    });
    if (lampGlobeMatRef.current) lampGlobeMatRef.current.wireframe = wireframe;
  }, [materials, wireframe]);

  useEffect(() => {
    return () => {
      materials.sideEsplanadeMat.dispose();
      materials.rearEsplanadeMat.dispose();
      materials.seawallLongMat.dispose();
      materials.seawallShortMat.dispose();
      materials.wetGraniteMat.dispose();
      materials.podiumStoneMat.dispose();
      materials.carvedMarbleMat.dispose();
      materials.bronzeLampMat.dispose();
      materials.disposableTextures.forEach((t) => t.dispose());
    };
  }, [materials]);

  // Shared classical geometries (100% consistent with RoyalForecourtGarden balustrades)
  const geometries = useMemo(() => {
    const baluster = createClassicalBalusterGeometry(10);
    const urn = createClassicalNewelUrnGeometry(14);
    const pedestal = new THREE.BoxGeometry(0.92, 1.08, 0.92);
    const buttress = new THREE.BoxGeometry(0.72, 2.25, 0.72);

    // Turned European promenade lamp post shaft (height 2.55m, base at y = 0)
    const postProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.16, 0.0),
      new THREE.Vector2(0.15, 0.12),
      new THREE.Vector2(0.11, 0.28),
      new THREE.Vector2(0.075, 0.65),
      new THREE.Vector2(0.052, 2.15),
      new THREE.Vector2(0.095, 2.32),
      new THREE.Vector2(0.14, 2.46),
      new THREE.Vector2(0.0, 2.48),
    ];
    const lampPost = new THREE.LatheGeometry(postProfile, 12);
    const lampGlobe = new THREE.SphereGeometry(0.24, 14, 12);
    const lampCap = new THREE.ConeGeometry(0.18, 0.22, 10);

    return { baluster, urn, pedestal, buttress, lampPost, lampGlobe, lampCap };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [geometries]);

  // Deterministic placement tables for promenade balusters, pedestals, urns, lamps & seawall buttresses
  const placements = useMemo(() => {
    const balusterPos: [number, number, number][] = [];
    const pedestalPos: [number, number, number][] = [];
    const urnPos: [number, number, number][] = [];
    const lampPos: [number, number, number][] = [];
    const buttressPos: [number, number, number][] = [];

    const addRun = (
      x0: number,
      z0: number,
      x1: number,
      z1: number,
      baseY: number,
      pedestalSpacing: number,
      includeEndPedestals: boolean,
      balusterStep = 1.28,
      addLamps = true,
    ) => {
      const dx = x1 - x0;
      const dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      const segments = Math.max(1, Math.round(len / pedestalSpacing));

      for (let s = 0; s <= segments; s++) {
        const t = s / segments;
        const px = x0 + dx * t;
        const pz = z0 + dz * t;
        const isEnd = s === 0 || s === segments;

        if (!isEnd || includeEndPedestals) {
          pedestalPos.push([px, baseY + 0.54, pz]);
          if (addLamps) {
            if (isEnd || s % 2 === 0) {
              lampPos.push([px, baseY + 1.08, pz]);
            } else {
              urnPos.push([px, baseY + 1.08, pz]);
            }
          } else {
            urnPos.push([px, baseY + 1.08, pz]);
          }
        }

        if (s < segments) {
          const segLen = len / segments;
          const bCount = Math.max(2, Math.floor((segLen - 1.1) / balusterStep));
          for (let b = 0; b < bCount; b++) {
            const frac = (b + 0.5) / bCount;
            const segT0 = s / segments + 0.55 / len;
            const segT1 = (s + 1) / segments - 0.55 / len;
            const bt = THREE.MathUtils.lerp(segT0, segT1, frac);
            balusterPos.push([x0 + dx * bt, baseY + 0.52, z0 + dz * bt]);
          }
        }
      }
    };

    // 1. Front Bay Overlook Edge (z = +97.65, x ∈ [-38.65, +38.65]) — grand bay promenade
    addRun(-RAIL_X, RAIL_Z_MAX, RAIL_X, RAIL_Z_MAX, LOWER_PLAZA_Y, 12.8, true, 1.24, true);

    // 2. Left & Right Waterfront Sides (x = ±38.65, z ∈ [-57.65, +97.65])
    addRun(-RAIL_X, RAIL_Z_MIN, -RAIL_X, RAIL_Z_MAX, LOWER_PLAZA_Y, 15.5, false, 1.32, true);
    addRun(RAIL_X, RAIL_Z_MIN, RAIL_X, RAIL_Z_MAX, LOWER_PLAZA_Y, 15.5, false, 1.32, true);

    // 3. Rear Bay Promenade Edge (z = -57.65, x ∈ [-38.65, +38.65])
    addRun(-RAIL_X, RAIL_Z_MIN, RAIL_X, RAIL_Z_MIN, LOWER_PLAZA_Y, 15.4, true, 1.38, true);

    // 4. Upper Terrace Side Connectors (y = 0, x = ±27.4, z ∈ [39.6, 44.5]) closing outer edges into front corner towers
    [-1, 1].forEach((side) => {
      const tx = side * 27.4;
      // Corner pedestal at outer edge of upper terrace (z = 44.5)
      pedestalPos.push([tx, 0.54, 44.5]);
      urnPos.push([tx, 1.08, 44.5]);
      for (let b = 0; b < 4; b++) {
        const bz = THREE.MathUtils.lerp(40.15, 43.85, b / 3);
        balusterPos.push([tx, 0.52, bz]);
      }
    });

    // 5. Classical Masonry Seawall Buttress Pilasters around the peninsula perimeter
    const buttressY = (SEAWALL_BOTTOM_Y + LOWER_PLAZA_Y) * 0.5 + 0.08;
    for (let z = PENINSULA_Z_MIN + 4; z <= PENINSULA_Z_MAX - 4; z += 13.0) {
      buttressPos.push([-PENINSULA_HALF_X - 0.18, buttressY, z]);
      buttressPos.push([PENINSULA_HALF_X + 0.18, buttressY, z]);
    }
    for (let x = -PENINSULA_HALF_X + 6; x <= PENINSULA_HALF_X - 6; x += 13.0) {
      buttressPos.push([x, buttressY, PENINSULA_Z_MAX + 0.18]);
      buttressPos.push([x, buttressY, PENINSULA_Z_MIN - 0.18]);
    }

    return { balusterPos, pedestalPos, urnPos, lampPos, buttressPos };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const fill = (mesh: THREE.InstancedMesh | null, list: [number, number, number][], yOff = 0) => {
      if (!mesh) return;
      list.forEach(([x, y, z], idx) => {
        dummy.position.set(x, y + yOff, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    };

    fill(balusterInstRef.current, placements.balusterPos);
    fill(pedestalInstRef.current, placements.pedestalPos);
    fill(urnInstRef.current, placements.urnPos);
    fill(lampPostInstRef.current, placements.lampPos);
    fill(lampGlobeInstRef.current, placements.lampPos, 2.66);
    fill(lampCapInstRef.current, placements.lampPos, 2.94);
    fill(buttressInstRef.current, placements.buttressPos);
  }, [placements]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const targetNight = nightMode ? 1 : 0;
    nightMixRef.current += (targetNight - nightMixRef.current) * Math.min(1, delta * 2.4);
    if (Math.abs(targetNight - nightMixRef.current) < 0.001) nightMixRef.current = targetNight;
    const nm = nightMixRef.current;

    if (lampGlobeMatRef.current) {
      lampGlobeMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(0.65, 2.35, nm);
    }
    if (lampGlowGroupRef.current) {
      const glowVisible = nm > 0.02;
      lampGlowGroupRef.current.visible = glowVisible;
      if (glowVisible) {
        const opacity = 0.62 * nm;
        const scale = 2.1 + nm * 1.1;
        for (let i = 0; i < lampGlowGroupRef.current.children.length; i++) {
          const sp = lampGlowGroupRef.current.children[i] as THREE.Sprite;
          sp.scale.set(scale, scale, 1);
          (sp.material as THREE.SpriteMaterial).opacity = opacity;
        }
      }
    }
  });

  const seawallH = LOWER_PLAZA_Y - SEAWALL_BOTTOM_Y; // 2.49m
  const seawallMidY = (LOWER_PLAZA_Y + SEAWALL_BOTTOM_Y) * 0.5;
  const sideRailLen = RAIL_Z_MAX - RAIL_Z_MIN;
  const frontRearRailLen = RAIL_X * 2;
  const podiumH = Math.abs(LOWER_PLAZA_Y); // 1.76m
  const podiumMidY = LOWER_PLAZA_Y * 0.5; // -0.88m

  return (
    <group>
      {/* =================================================================== */}
      {/* 1. PALACE STONE PODIUM & 4 CORNER TOWER FOUNDATIONS (y=-1.76..0.00) */}
      {/*    Eliminates floating castle corner towers & open upper-terrace    */}
      {/* =================================================================== */}
      <group>
        {/* Solid Masonry Plinth Foundations beneath all 4 Corner Castle Pavilion Towers */}
        {CORNER_TOWERS.map(([tx, tz], idx) => (
          <group key={`tower-base-${idx}`} position={[tx, 0, tz]}>
            <mesh position={[0, podiumMidY, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST} material={materials.podiumStoneMat}>
              <boxGeometry args={[6.05, podiumH + 0.02, 6.05]} />
            </mesh>
            {/* Molded Upper Stone Water-Table Ledge */}
            <mesh position={[0, -0.09, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST} material={materials.carvedMarbleMat}>
              <boxGeometry args={[6.32, 0.2, 6.32]} />
            </mesh>
            {/* Grounded Lower Plinth Skirt meeting the Esplanade cleanly */}
            <mesh position={[0, LOWER_PLAZA_Y + 0.14, 0]} receiveShadow raycast={NOOP_RAYCAST} material={materials.carvedMarbleMat}>
              <boxGeometry args={[6.46, 0.28, 6.46]} />
            </mesh>
          </group>
        ))}

        {/* Left & Right Palace Flank Retaining Podium Walls (x = ±27.7, z = -47.2 .. +44.8) */}
        {[-27.65, 27.65].map((sx, idx) => (
          <group key={`palace-flank-${idx}`}>
            <mesh position={[sx, podiumMidY, -1.2]} castShadow receiveShadow raycast={NOOP_RAYCAST} material={materials.podiumStoneMat}>
              <boxGeometry args={[0.9, podiumH + 0.01, 92.2]} />
            </mesh>
            <mesh position={[sx + (sx < 0 ? -0.1 : 0.1), -0.08, -1.2]} receiveShadow raycast={NOOP_RAYCAST} material={materials.carvedMarbleMat}>
              <boxGeometry args={[1.05, 0.18, 92.5]} />
            </mesh>
            <mesh position={[sx + (sx < 0 ? -0.15 : 0.15), LOWER_PLAZA_Y + 0.12, -1.2]} receiveShadow raycast={NOOP_RAYCAST} material={materials.carvedMarbleMat}>
              <boxGeometry args={[1.15, 0.24, 92.6]} />
            </mesh>
            {/* Upper Terrace Short Side Rail Connectors (z = 39.55 .. 44.5, y = 0) */}
            <mesh position={[sx < 0 ? -27.4 : 27.4, 0.92, 42.0]} castShadow receiveShadow raycast={NOOP_RAYCAST} material={materials.carvedMarbleMat}>
              <boxGeometry args={[0.36, 0.14, 5.1]} />
            </mesh>
            <mesh position={[sx < 0 ? -27.4 : 27.4, 0.12, 42.0]} receiveShadow raycast={NOOP_RAYCAST} material={materials.carvedMarbleMat}>
              <boxGeometry args={[0.42, 0.24, 5.1]} />
            </mesh>
            {/* Fill tiny gap between front terrace retaining wall (±26.8) and outer terrace corner (±28.1) */}
            <mesh position={[sx < 0 ? -27.45 : 27.45, podiumMidY, 44.68]} receiveShadow raycast={NOOP_RAYCAST} material={materials.carvedMarbleMat}>
              <boxGeometry args={[1.4, podiumH, 0.38]} />
            </mesh>
            <mesh position={[sx < 0 ? -27.2 : 27.2, 0.92, 44.5]} receiveShadow raycast={NOOP_RAYCAST} material={materials.carvedMarbleMat}>
              <boxGeometry args={[1.1, 0.14, 0.36]} />
            </mesh>
          </group>
        ))}

        {/* Rear Palace Retaining Podium Wall (z = -47.25) */}
        <mesh position={[0, podiumMidY, -47.25]} receiveShadow raycast={NOOP_RAYCAST} material={materials.podiumStoneMat}>
          <boxGeometry args={[56.4, podiumH + 0.01, 1.0]} />
        </mesh>
      </group>

      {/* =================================================================== */}
      {/* 2. EXTENDED SIDE & REAR WATERFRONT ESPLANADE (y = -1.76m)           */}
      {/*    Flush with existing lower plaza (z=44..98), ZERO overlap!        */}
      {/* =================================================================== */}
      <group position={[0, LOWER_PLAZA_Y, 0]}>
        {/* Left Waterfront Esplanade (x ∈ [-39.0, -27.5], z ∈ [-58.0, +44.0]) */}
        <mesh
          rotation-x={-Math.PI / 2}
          position={[-33.25, 0, -7.0]}
          receiveShadow
          raycast={NOOP_RAYCAST}
          material={materials.sideEsplanadeMat}
        >
          <planeGeometry args={[11.5, 102.0]} />
        </mesh>

        {/* Right Waterfront Esplanade (x ∈ [+27.5, +39.0], z ∈ [-58.0, +44.0]) */}
        <mesh
          rotation-x={-Math.PI / 2}
          position={[33.25, 0, -7.0]}
          receiveShadow
          raycast={NOOP_RAYCAST}
          material={materials.sideEsplanadeMat}
        >
          <planeGeometry args={[11.5, 102.0]} />
        </mesh>

        {/* Rear Waterfront Esplanade (x ∈ [-27.5, +27.5], z ∈ [-58.0, -47.0]) */}
        <mesh
          rotation-x={-Math.PI / 2}
          position={[0, 0, -52.5]}
          receiveShadow
          raycast={NOOP_RAYCAST}
          material={materials.rearEsplanadeMat}
        >
          <planeGeometry args={[55.0, 11.0]} />
        </mesh>
      </group>

      {/* =================================================================== */}
      {/* 3. STEPPED CLASSICAL GRANITE / LIMESTONE SEAWALL QUAY               */}
      {/* =================================================================== */}
      <group>
        {/* Left & Right Long Seawalls (z = -58 .. +98, length = 156m) */}
        {[-PENINSULA_HALF_X, PENINSULA_HALF_X].map((sx, idx) => {
          const out = sx < 0 ? -1 : 1;
          return (
            <group key={`seawall-side-${idx}`}>
              <mesh
                position={[sx + out * 0.25, seawallMidY, PENINSULA_CENTER_Z]}
                receiveShadow
                raycast={NOOP_RAYCAST}
                material={materials.seawallLongMat}
              >
                <boxGeometry args={[0.7, seawallH, PENINSULA_HALF_Z * 2 + 0.8]} />
              </mesh>
              {/* Molded Carrara Promenade Edge Coping Cornice */}
              <mesh
                position={[sx + out * 0.34, LOWER_PLAZA_Y - 0.1, PENINSULA_CENTER_Z]}
                receiveShadow
                raycast={NOOP_RAYCAST}
                material={materials.carvedMarbleMat}
              >
                <boxGeometry args={[0.96, 0.22, PENINSULA_HALF_Z * 2 + 1.1]} />
              </mesh>
              {/* Wet Granite Tidal Splash Ledge right at the waterline (y ≈ -3.52m) */}
              <mesh
                position={[sx + out * 0.62, -3.65, PENINSULA_CENTER_Z]}
                raycast={NOOP_RAYCAST}
                material={materials.wetGraniteMat}
              >
                <boxGeometry args={[0.85, 0.56, PENINSULA_HALF_Z * 2 + 1.55]} />
              </mesh>
            </group>
          );
        })}

        {/* Front (z = +98) & Rear (z = -58) Seawalls (width = 78m) */}
        {[PENINSULA_Z_MAX, PENINSULA_Z_MIN].map((sz, idx) => {
          const out = sz > 0 ? 1 : -1;
          return (
            <group key={`seawall-end-${idx}`}>
              <mesh
                position={[0, seawallMidY, sz + out * 0.25]}
                receiveShadow
                raycast={NOOP_RAYCAST}
                material={materials.seawallShortMat}
              >
                <boxGeometry args={[PENINSULA_HALF_X * 2 + 0.8, seawallH, 0.7]} />
              </mesh>
              <mesh
                position={[0, LOWER_PLAZA_Y - 0.1, sz + out * 0.34]}
                receiveShadow
                raycast={NOOP_RAYCAST}
                material={materials.carvedMarbleMat}
              >
                <boxGeometry args={[PENINSULA_HALF_X * 2 + 1.1, 0.22, 0.96]} />
              </mesh>
              <mesh
                position={[0, -3.65, sz + out * 0.62]}
                raycast={NOOP_RAYCAST}
                material={materials.wetGraniteMat}
              >
                <boxGeometry args={[PENINSULA_HALF_X * 2 + 1.55, 0.56, 0.85]} />
              </mesh>
            </group>
          );
        })}

        {/* Classical Seawall Masonry Buttress Pilasters (1 Instanced Draw Call) */}
        <instancedMesh
          ref={buttressInstRef}
          args={[geometries.buttress, materials.carvedMarbleMat, placements.buttressPos.length]}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        />
      </group>

      {/* =================================================================== */}
      {/* 4. CONTINUOUS MARBLE WATERFRONT BALUSTRADE, URNS & GLOBE LAMPS      */}
      {/* =================================================================== */}
      <group>
        {/* Continuous Bottom Curb & Top Molded Handrail along Left & Right Edges */}
        {[-RAIL_X, RAIL_X].map((rx, idx) => (
          <group key={`rail-side-${idx}`}>
            <mesh position={[rx, LOWER_PLAZA_Y + 0.12, PENINSULA_CENTER_Z]} receiveShadow raycast={NOOP_RAYCAST} material={materials.carvedMarbleMat}>
              <boxGeometry args={[0.42, 0.24, sideRailLen]} />
            </mesh>
            <mesh position={[rx, LOWER_PLAZA_Y + 0.92, PENINSULA_CENTER_Z]} castShadow receiveShadow raycast={NOOP_RAYCAST} material={materials.carvedMarbleMat}>
              <boxGeometry args={[0.38, 0.14, sideRailLen]} />
            </mesh>
          </group>
        ))}

        {/* Continuous Bottom Curb & Top Molded Handrail along Front & Rear Edges */}
        {[RAIL_Z_MAX, RAIL_Z_MIN].map((rz, idx) => (
          <group key={`rail-end-${idx}`}>
            <mesh position={[0, LOWER_PLAZA_Y + 0.12, rz]} receiveShadow raycast={NOOP_RAYCAST} material={materials.carvedMarbleMat}>
              <boxGeometry args={[frontRearRailLen, 0.24, 0.42]} />
            </mesh>
            <mesh position={[0, LOWER_PLAZA_Y + 0.92, rz]} castShadow receiveShadow raycast={NOOP_RAYCAST} material={materials.carvedMarbleMat}>
              <boxGeometry args={[frontRearRailLen, 0.14, 0.38]} />
            </mesh>
          </group>
        ))}

        {/* Turned Classical Balusters (1 Draw Call) */}
        <instancedMesh
          ref={balusterInstRef}
          args={[geometries.baluster, materials.carvedMarbleMat, placements.balusterPos.length]}
          frustumCulled={false}
          receiveShadow
          raycast={NOOP_RAYCAST}
        />

        {/* Carved Newel Pedestals (1 Draw Call) */}
        <instancedMesh
          ref={pedestalInstRef}
          args={[geometries.pedestal, materials.carvedMarbleMat, placements.pedestalPos.length]}
          frustumCulled={false}
          castShadow
          receiveShadow
          raycast={NOOP_RAYCAST}
        />

        {/* Sculpted Classical Marble Urns (1 Draw Call) */}
        <instancedMesh
          ref={urnInstRef}
          args={[geometries.urn, materials.carvedMarbleMat, placements.urnPos.length]}
          frustumCulled={false}
          receiveShadow
          raycast={NOOP_RAYCAST}
        />

        {/* European Promenade Lamp Posts, Warm Glass Globes & Finials (3 Draw Calls) */}
        <instancedMesh
          ref={lampPostInstRef}
          args={[geometries.lampPost, materials.bronzeLampMat, placements.lampPos.length]}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        />
        <instancedMesh
          ref={lampGlobeInstRef}
          args={[geometries.lampGlobe, undefined, placements.lampPos.length]}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        >
          <meshStandardMaterial
            ref={lampGlobeMatRef}
            color="#fff9eb"
            emissive="#ffd68a"
            emissiveIntensity={0.65}
            roughness={0.18}
            metalness={0.0}
            toneMapped={false}
          />
        </instancedMesh>
        <instancedMesh
          ref={lampCapInstRef}
          args={[geometries.lampCap, materials.bronzeLampMat, placements.lampPos.length]}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        />

        {/* Soft Nighttime Golden Halos around Promenade Globe Lamps */}
        <group ref={lampGlowGroupRef} visible={false}>
          {placements.lampPos.map(([lx, ly, lz], idx) => (
            <sprite key={`lamp-glow-${idx}`} position={[lx, ly + 2.66, lz]} scale={[2.4, 2.4, 1]} raycast={NOOP_RAYCAST}>
              <spriteMaterial
                map={sparkleGlowMap}
                color="#ffdfa0"
                transparent
                opacity={0.55}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </sprite>
          ))}
        </group>
      </group>
    </group>
  );
}
