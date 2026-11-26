"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getFloral3DGeometries, useFloralCutoutTextures } from "@/world/materials/floralGeometries";
import { type FloralPlacement, LushFloralBatch } from "@/world/materials/LushFloralBatch";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface GardenProps {
  wireframe: boolean;
}

const STAIR_COUNT = 8;
const STAIR_START_Z = 44.5;
const STAIR_END_Z = 53.5;
const LOWER_PLAZA_Y = -1.76;

const PARTERRE_BEDS: [number, number][] = [
  [-15.5, 57.5],
  [15.5, 57.5],
  [-15.5, 69.5],
  [15.5, 69.5],
  [-15.5, 81.5],
  [15.5, 81.5],
];

const BLOSSOM_TREES: [number, number][] = [
  [-12.5, 55.5], [12.5, 55.5],
  [-23.0, 54.0], [23.0, 54.0],
  [-11.8, 66.0], [11.8, 66.0],
  [-23.0, 68.0], [23.0, 68.0],
  [-11.8, 77.0], [11.8, 77.0],
  [-23.0, 82.0], [23.0, 82.0],
  [-7.0, 85.0],  [7.0, 85.0],
];

const dummyJet = new THREE.Object3D();
const NOOP_RAYCAST = () => null;
const BRIGHT_NATURAL_TINT = new THREE.Color(0.98, 0.99, 1.0);

export function RoyalForecourtGarden({ wireframe }: GardenProps) {
  const waterJetInstRef = useRef<THREE.InstancedMesh>(null);
  const waterRingsRef = useRef<THREE.Group>(null);
  const centralPlumeRef = useRef<THREE.Mesh>(null);

  const balusterInstRef = useRef<THREE.InstancedMesh>(null);
  const treeCoreInstRef = useRef<THREE.InstancedMesh>(null);
  const treeCanopyInstRef = useRef<THREE.InstancedMesh>(null);
  const trunkInstRef = useRef<THREE.InstancedMesh>(null);
  const branchInstRef = useRef<THREE.InstancedMesh>(null);

  const { carraraMarbleMap, carraraTileRunnerMap } = useMemo(
    () => getWeddingProceduralTextures(),
    [],
  );
  const { floralCoreGeo, treeCanopyGeo } = useMemo(() => getFloral3DGeometries(), []);
  const { denseCoreMap, blossomCanopyMap } = useFloralCutoutTextures();

  const jetDroplets = useMemo(() => {
    const items: { angle: number; phase: number }[] = [];
    for (let j = 0; j < 12; j++) {
      const angle = (j * Math.PI * 2) / 12;
      for (let p = 0; p < 4; p++) {
        items.push({ angle, phase: p / 4 });
      }
    }
    return items;
  }, []);

  const stepDepth = (STAIR_END_Z - STAIR_START_Z) / STAIR_COUNT;
  const stepDrop = Math.abs(LOWER_PLAZA_Y) / STAIR_COUNT;

  const { balusters, bouquets, treeCrowns, branches, geo } = useMemo(() => {
    const bList: [number, number, number][] = [];
    [-1, 1].forEach((side) => {
      for (let bIdx = 0; bIdx < 18; bIdx++) {
        bList.push([side * (5.5 + bIdx * 1.2), 0.52, STAIR_START_Z]);
      }
    });

    const bqList: FloralPlacement[] = [];

    // 1. 28 Dense Hydrangea, Ivory Rose & Baby's Breath Clusters encircling Fountain Rim
    for (let fIdx = 0; fIdx < 28; fIdx++) {
      const ang = (fIdx * Math.PI * 2) / 28;
      bqList.push({
        x: Math.cos(ang) * 6.52,
        y: LOWER_PLAZA_Y + 0.56,
        z: 68.5 + Math.sin(ang) * 6.52,
        s: 0.62,
        ry: fIdx * 0.9,
      });
    }

    // 2. 6 Overflowing French Parterre Flower Gardens (13 lush bushes per bed!)
    PARTERRE_BEDS.forEach(([bx, bz], bedIdx) => {
      [-3.0, -1.0, 1.0, 3.0].forEach((gx, gi) => {
        [-2.3, 0, 2.3].forEach((gz, gj) => {
          const isCenter = (gi === 1 || gi === 2) && gj === 1;
          bqList.push({
            x: bx + gx,
            y: LOWER_PLAZA_Y + (isCenter ? 0.78 : 0.62),
            z: bz + gz,
            s: isCenter ? 0.92 : 0.72,
            ry: (bedIdx + gi * 3 + gj) * 1.1,
          });
        });
      });
    });

    // 3. Cascading Floral Garlands down BOTH sides of the Grand 8-Step Marble Staircase & Terrace Balustrade!
    [-5.1, 5.1].forEach((sx) => {
      bqList.push({ x: sx, y: 1.5, z: STAIR_START_Z, s: 0.72 });
      bqList.push({ x: sx, y: LOWER_PLAZA_Y + 1.52, z: STAIR_END_Z, s: 0.72 });
      for (let s = 1; s < STAIR_COUNT; s += 2) {
        bqList.push({
          x: sx,
          y: -s * stepDrop + 0.45,
          z: STAIR_START_Z + (s + 0.5) * stepDepth,
          s: 0.54,
          ry: s * 0.8,
        });
      }
    });
    for (let tx = -24; tx <= 24; tx += 4.0) {
      if (Math.abs(tx) < 6.0) continue;
      bqList.push({ x: tx, y: 1.15, z: STAIR_START_Z, s: 0.48, ry: tx });
    }

    // 4. 14 Spreading Flowering Blossom Trees (Core + Zero-Halo Outward Bough Shells)
    const crowns: [number, number, number, number, number][] = [];
    const boughList: { x: number; y: number; z: number; rx: number; rz: number }[] = [];

    BLOSSOM_TREES.forEach(([tx, tz], idx) => {
      crowns.push([tx, LOWER_PLAZA_Y + 4.35, tz, 1.55, idx * 0.8]);
      crowns.push([tx + 1.05, LOWER_PLAZA_Y + 3.75, tz + 0.45, 1.12, idx * 1.3 + 0.9]);
      crowns.push([tx - 1.02, LOWER_PLAZA_Y + 3.82, tz - 0.42, 1.1, idx * 1.1 + 2.1]);

      boughList.push({ x: tx + 0.42, y: LOWER_PLAZA_Y + 2.95, z: tz + 0.18, rx: 0.22, rz: -0.48 });
      boughList.push({ x: tx - 0.42, y: LOWER_PLAZA_Y + 3.0, z: tz - 0.16, rx: -0.2, rz: 0.46 });
    });

    return {
      balusters: bList,
      bouquets: bqList,
      treeCrowns: crowns,
      branches: boughList,
      geo: {
        baluster: new THREE.CylinderGeometry(0.06, 0.08, 0.68, 8),
        trunk: new THREE.CylinderGeometry(0.11, 0.23, 2.9, 10),
        branch: new THREE.CylinderGeometry(0.045, 0.095, 1.45, 8),
        droplet: new THREE.SphereGeometry(0.1, 6, 6),
      },
    };
  }, [stepDepth, stepDrop]);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    balusters.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      balusterInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    treeCrowns.forEach(([x, y, z, s, ry], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, ry, 0);

      dummy.scale.set(s * 0.88, s * 0.72, s * 0.88);
      dummy.updateMatrix();
      treeCoreInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.scale.set(s * 1.12, s * 0.95, s * 1.12);
      dummy.updateMatrix();
      treeCanopyInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    BLOSSOM_TREES.forEach(([tx, tz], idx) => {
      dummy.position.set(tx, LOWER_PLAZA_Y + 1.45, tz);
      dummy.rotation.set(0, idx * 0.5, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunkInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    branches.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(b.rx, 0, b.rz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      branchInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    [
      balusterInstRef.current,
      treeCoreInstRef.current,
      treeCanopyInstRef.current,
      trunkInstRef.current,
      branchInstRef.current,
    ].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [balusters, treeCrowns, branches]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;

    if (waterJetInstRef.current) {
      for (let idx = 0; idx < jetDroplets.length; idx++) {
        const meta = jetDroplets[idx];
        const cycle = (t * 0.65 + meta.phase) % 1;
        const r = THREE.MathUtils.lerp(4.8, 1.35, cycle);
        const y = Math.sin(cycle * Math.PI) * 2.35 + 1.0;
        const s = 0.75 + Math.sin(cycle * Math.PI) * 0.5;
        dummyJet.position.set(Math.cos(meta.angle) * r, y, Math.sin(meta.angle) * r);
        dummyJet.scale.setScalar(s);
        dummyJet.updateMatrix();
        waterJetInstRef.current.setMatrixAt(idx, dummyJet.matrix);
      }
      waterJetInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (centralPlumeRef.current) {
      centralPlumeRef.current.scale.y = 1 + Math.sin(t * 4.2) * 0.12;
    }

    if (waterRingsRef.current) {
      waterRingsRef.current.children.forEach((ring, idx) => {
        const p = (t * 0.38 + idx * 0.33) % 1;
        const scale = 0.35 + p * 0.95;
        ring.scale.set(scale, scale, 1);
      });
    }
  });

  return (
    <group>
      {/* Zero-Halo, Fairy-Lit Garden Flower Beds, Fountain Rim & Staircase Cascades! */}
      <LushFloralBatch items={bouquets} wireframe={wireframe} withFairyLights />

      {/* Solid Core + Zero-Halo Outward Blossom Tree Canopies */}
      <instancedMesh
        ref={treeCoreInstRef}
        args={[floralCoreGeo, undefined, treeCrowns.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshBasicMaterial
          map={denseCoreMap}
          color={BRIGHT_NATURAL_TINT}
          toneMapped={false}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={treeCanopyInstRef}
        args={[treeCanopyGeo, undefined, treeCrowns.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshBasicMaterial
          map={blossomCanopyMap}
          color={BRIGHT_NATURAL_TINT}
          alphaTest={0.55}
          side={THREE.DoubleSide}
          toneMapped={false}
          wireframe={wireframe}
        />
      </instancedMesh>

      <instancedMesh
        ref={trunkInstRef}
        args={[geo.trunk, undefined, BLOSSOM_TREES.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#8b837a" roughness={0.78} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh
        ref={branchInstRef}
        args={[geo.branch, undefined, branches.length]}
        frustumCulled={false}
        castShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#7d756c" roughness={0.8} wireframe={wireframe} />
      </instancedMesh>

      <instancedMesh
        ref={balusterInstRef}
        args={[geo.baluster, undefined, balusters.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.25} wireframe={wireframe} />
      </instancedMesh>

      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 15.9, 0.92, STAIR_START_Z]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[21.8, 0.14, 0.36]} />
            <meshStandardMaterial map={carraraMarbleMap} color="#ffffff" roughness={0.22} wireframe={wireframe} />
          </mesh>
          <mesh position={[side * 15.9, 0.12, STAIR_START_Z]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[21.8, 0.24, 0.42]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.26} wireframe={wireframe} />
          </mesh>
          <mesh position={[side * 15.9, LOWER_PLAZA_Y / 2, STAIR_START_Z + 0.18]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[21.8, Math.abs(LOWER_PLAZA_Y), 0.36]} />
            <meshStandardMaterial map={carraraMarbleMap} color="#eef5fc" roughness={0.3} wireframe={wireframe} />
          </mesh>
        </group>
      ))}

      {/* Grand 8-Step Royal Calacatta Marble Staircase */}
      <group>
        {Array.from({ length: STAIR_COUNT }).map((_, sIdx) => {
          const zCenter = STAIR_START_Z + (sIdx + 0.5) * stepDepth;
          const stepTopY = -(sIdx + 1) * stepDrop;
          const boxH = Math.abs(LOWER_PLAZA_Y) - sIdx * stepDrop;
          return (
            <group key={sIdx}>
              <mesh position={[0, LOWER_PLAZA_Y + boxH / 2, zCenter]} raycast={NOOP_RAYCAST}>
                <boxGeometry args={[9.6, boxH, stepDepth + 0.04]} />
                <meshPhysicalMaterial
                  map={carraraMarbleMap}
                  color="#ffffff"
                  roughness={0.18}
                  clearcoat={0.7}
                  wireframe={wireframe}
                />
              </mesh>
              <mesh position={[0, stepTopY + 0.012, zCenter]} rotation-x={-Math.PI / 2} raycast={NOOP_RAYCAST}>
                <planeGeometry args={[5.4, stepDepth + 0.02]} />
                <meshBasicMaterial color="#f5fbff" toneMapped={false} />
              </mesh>
              {[-2.72, 2.72].map((rx, rIdx) => (
                <mesh
                  key={rIdx}
                  position={[rx, stepTopY + 0.016, zCenter]}
                  rotation-x={-Math.PI / 2}
                  raycast={NOOP_RAYCAST}
                >
                  <planeGeometry args={[0.12, stepDepth + 0.02]} />
                  <meshStandardMaterial color="#7dd3fc" roughness={0.26} metalness={0.25} />
                </mesh>
              ))}
            </group>
          );
        })}

        {[-5.1, 5.1].map((sideX, idx) => (
          <group key={idx}>
            <mesh position={[sideX, 0.55, STAIR_START_Z]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.94, 1.1, 0.94]} />
              <meshStandardMaterial map={carraraMarbleMap} color="#ffffff" roughness={0.22} wireframe={wireframe} />
            </mesh>
            <mesh position={[sideX, LOWER_PLAZA_Y + 0.58, STAIR_END_Z]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.94, 1.16, 0.94]} />
              <meshStandardMaterial map={carraraMarbleMap} color="#ffffff" roughness={0.22} wireframe={wireframe} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Lower Royal Courtyard Plaza & 3-Tier Marble Water Fountain */}
      <group position={[0, LOWER_PLAZA_Y, 0]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0, 71.0]} receiveShadow raycast={NOOP_RAYCAST}>
          <planeGeometry args={[78, 54]} />
          <meshStandardMaterial map={carraraMarbleMap} color="#eef6fd" roughness={0.28} wireframe={wireframe} />
        </mesh>

        <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 68.0]} receiveShadow raycast={NOOP_RAYCAST}>
          <planeGeometry args={[9.6, 36]} />
          <meshPhysicalMaterial
            map={carraraTileRunnerMap}
            color="#ffffff"
            roughness={0.12}
            clearcoat={0.85}
            wireframe={wireframe}
          />
        </mesh>

        <group position={[0, 0, 68.5]}>
          <mesh position={[0, 0.38, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[6.2, 6.5, 0.76, 36]} />
            <meshStandardMaterial map={carraraMarbleMap} color="#ffffff" roughness={0.2} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, 0.68, 0]} rotation-x={-Math.PI / 2} raycast={NOOP_RAYCAST}>
            <circleGeometry args={[5.95, 36]} />
            <meshPhysicalMaterial
              color="#59b8f5"
              emissive="#0284c7"
              emissiveIntensity={0.16}
              roughness={0.05}
              metalness={0.12}
              clearcoat={1}
            />
          </mesh>

          <group ref={waterRingsRef} position={[0, 0.7, 0]}>
            {[0, 1, 2].map((rIdx) => (
              <mesh key={rIdx} rotation-x={-Math.PI / 2} raycast={NOOP_RAYCAST}>
                <ringGeometry args={[4.2, 4.42, 32]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.46} side={THREE.DoubleSide} />
              </mesh>
            ))}
          </group>

          <mesh position={[0, 1.15, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[1.1, 1.4, 0.95, 22]} />
            <meshStandardMaterial map={carraraMarbleMap} color="#f8fafc" roughness={0.2} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, 1.72, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[2.65, 1.35, 0.36, 28]} />
            <meshStandardMaterial map={carraraMarbleMap} color="#ffffff" roughness={0.18} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, 2.35, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.65, 0.85, 1.05, 18]} />
            <meshStandardMaterial map={carraraMarbleMap} color="#f8fafc" roughness={0.2} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, 2.92, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[1.55, 0.75, 0.3, 24]} />
            <meshStandardMaterial map={carraraMarbleMap} color="#ffffff" roughness={0.18} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, 3.48, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.35, 0.48, 0.9, 16]} />
            <meshStandardMaterial map={carraraMarbleMap} color="#ffffff" roughness={0.2} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, 3.98, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.78, 0.36, 0.24, 20]} />
            <meshStandardMaterial map={carraraMarbleMap} color="#ffffff" roughness={0.18} wireframe={wireframe} />
          </mesh>

          <mesh ref={centralPlumeRef} position={[0, 4.85, 0]} raycast={NOOP_RAYCAST}>
            <coneGeometry args={[0.36, 1.8, 14]} />
            <meshBasicMaterial color="#e0f2fe" transparent opacity={0.82} toneMapped={false} />
          </mesh>

          <mesh position={[0, 3.35, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.76, 0.84, 0.95, 18, 1, true]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.4} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          <mesh position={[0, 2.15, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[1.52, 1.68, 1.15, 20, 1, true]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.36} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          <mesh position={[0, 1.15, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[2.62, 2.85, 1.0, 24, 1, true]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.34} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>

          <instancedMesh
            ref={waterJetInstRef}
            args={[geo.droplet, undefined, jetDroplets.length]}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          >
            <meshBasicMaterial color="#f0f9ff" transparent opacity={0.88} toneMapped={false} />
          </instancedMesh>
        </group>

        {PARTERRE_BEDS.map(([bx, bz], bIdx) => (
          <group key={bIdx} position={[bx, 0, bz]}>
            <mesh position={[0, 0.14, 0]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[9.4, 0.28, 8.2]} />
              <meshStandardMaterial map={carraraMarbleMap} color="#ffffff" roughness={0.24} wireframe={wireframe} />
            </mesh>
            <mesh position={[0, 0.29, 0]} rotation-x={-Math.PI / 2} raycast={NOOP_RAYCAST}>
              <planeGeometry args={[8.8, 7.6]} />
              <meshStandardMaterial color="#86b097" roughness={0.85} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
