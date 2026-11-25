"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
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

export function RoyalForecourtGarden({ wireframe }: GardenProps) {
  const waterJetInstRef = useRef<THREE.InstancedMesh>(null);
  const waterRingsRef = useRef<THREE.Group>(null);
  const centralPlumeRef = useRef<THREE.Mesh>(null);

  const balusterInstRef = useRef<THREE.InstancedMesh>(null);
  const bushBlueInstRef = useRef<THREE.InstancedMesh>(null);
  const bushWhiteInstRef = useRef<THREE.InstancedMesh>(null);
  const trunkInstRef = useRef<THREE.InstancedMesh>(null);

  const {
    hydrangeaBlueMap,
    whiteRoseBabyMap,
    floralBumpMap,
    carraraMarbleMap,
    carraraTileRunnerMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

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

  const { balusters, blueBushes, whiteBushes, geo } = useMemo(() => {
    const bList: [number, number, number][] = [];
    [-1, 1].forEach((side) => {
      for (let bIdx = 0; bIdx < 18; bIdx++) {
        bList.push([side * (5.5 + bIdx * 1.2), 0.52, STAIR_START_Z]);
      }
    });

    const blues: [number, number, number, number][] = [];
    const whites: [number, number, number, number][] = [];

    // 1. Fountain Outer Hydrangea & White Rose Floral Ring
    for (let fIdx = 0; fIdx < 20; fIdx++) {
      const ang = (fIdx * Math.PI * 2) / 20;
      const item: [number, number, number, number] = [
        Math.cos(ang) * 6.55,
        LOWER_PLAZA_Y + 0.48,
        68.5 + Math.sin(ang) * 6.55,
        0.54,
      ];
      if (fIdx % 2 === 0) blues.push(item);
      else whites.push(item);
    }

    // 2. 6 French Parterre Flower Beds
    PARTERRE_BEDS.forEach(([bx, bz], bIdx) => {
      [-2.8, 0, 2.8].forEach((gx, gi) => {
        [-2.2, 0, 2.2].forEach((gz, gj) => {
          const s = gi === 1 && gj === 1 ? 0.94 : 0.68;
          const item: [number, number, number, number] = [bx + gx, LOWER_PLAZA_Y + 0.56, bz + gz, s];
          if ((gi + gj + bIdx) % 2 === 0) blues.push(item);
          else whites.push(item);
        });
      });
    });

    // 3. 14 Lush Organic Blossom Tree Canopies
    BLOSSOM_TREES.forEach(([tx, tz]) => {
      whites.push([tx, LOWER_PLAZA_Y + 4.15, tz, 1.55]);
      blues.push([tx + 0.82, LOWER_PLAZA_Y + 3.75, tz + 0.42, 1.12]);
      whites.push([tx - 0.78, LOWER_PLAZA_Y + 3.8, tz - 0.38, 1.08]);
      blues.push([tx, LOWER_PLAZA_Y + 3.65, tz + 0.72, 0.98]);
    });

    // 4. Low Royal Staircase Floral Urns
    [-5.1, 5.1].forEach((sx) => {
      blues.push([sx, 1.48, STAIR_START_Z, 0.58]);
      whites.push([sx + (sx < 0 ? 0.22 : -0.22), 1.38, STAIR_START_Z + 0.18, 0.42]);
      whites.push([sx, LOWER_PLAZA_Y + 1.52, STAIR_END_Z, 0.58]);
      blues.push([sx + (sx < 0 ? 0.22 : -0.22), LOWER_PLAZA_Y + 1.42, STAIR_END_Z + 0.18, 0.42]);
    });

    return {
      balusters: bList,
      blueBushes: blues,
      whiteBushes: whites,
      geo: {
        baluster: new THREE.CylinderGeometry(0.06, 0.08, 0.68, 8),
        bush: new THREE.SphereGeometry(1.0, 14, 12),
        trunk: new THREE.CylinderGeometry(0.14, 0.24, 3.8, 10),
        droplet: new THREE.SphereGeometry(0.11, 6, 6),
      },
    };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    balusters.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      balusterInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    blueBushes.forEach(([x, y, z, s], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, idx * 0.65, 0);
      dummy.scale.set(s * 1.08, s * 0.84, s * 1.04);
      dummy.updateMatrix();
      bushBlueInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    whiteBushes.forEach(([x, y, z, s], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, idx * 0.55, 0);
      dummy.scale.set(s * 1.08, s * 0.84, s * 1.04);
      dummy.updateMatrix();
      bushWhiteInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    BLOSSOM_TREES.forEach(([tx, tz], idx) => {
      dummy.position.set(tx, LOWER_PLAZA_Y + 1.9, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunkInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    [
      balusterInstRef.current,
      bushBlueInstRef.current,
      bushWhiteInstRef.current,
      trunkInstRef.current,
    ].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [balusters, blueBushes, whiteBushes]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;

    if (waterJetInstRef.current) {
      for (let idx = 0; idx < jetDroplets.length; idx++) {
        const meta = jetDroplets[idx];
        const cycle = (t * 0.65 + meta.phase) % 1;
        const r = THREE.MathUtils.lerp(4.8, 1.35, cycle);
        const y = Math.sin(cycle * Math.PI) * 2.35 + 1.0;
        const s = 0.75 + Math.sin(cycle * Math.PI) * 0.55;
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

  const stepDepth = (STAIR_END_Z - STAIR_START_Z) / STAIR_COUNT;
  const stepDrop = Math.abs(LOWER_PLAZA_Y) / STAIR_COUNT;

  return (
    <group>
      {/* Batched Balusters, Textured Hydrangea/Rose Gardens & Blossom Trees */}
      <instancedMesh
        ref={balusterInstRef}
        args={[geo.baluster, undefined, balusters.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.25} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh
        ref={bushBlueInstRef}
        args={[geo.bush, undefined, blueBushes.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={hydrangeaBlueMap}
          bumpMap={floralBumpMap}
          bumpScale={0.045}
          color="#e4f4ff"
          roughness={0.56}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={bushWhiteInstRef}
        args={[geo.bush, undefined, whiteBushes.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={whiteRoseBabyMap}
          bumpMap={floralBumpMap}
          bumpScale={0.045}
          color="#ffffff"
          roughness={0.56}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={trunkInstRef}
        args={[geo.trunk, undefined, BLOSSOM_TREES.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#e2e8f0" roughness={0.48} wireframe={wireframe} />
      </instancedMesh>

      {/* Upper Terrace Calacatta Marble Balustrade Rails & Retaining Wall */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 15.9, 0.92, STAIR_START_Z]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[21.8, 0.14, 0.36]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              color="#ffffff"
              roughness={0.22}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[side * 15.9, 0.12, STAIR_START_Z]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[21.8, 0.24, 0.42]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.26} wireframe={wireframe} />
          </mesh>
          <mesh position={[side * 15.9, LOWER_PLAZA_Y / 2, STAIR_START_Z + 0.18]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[21.8, Math.abs(LOWER_PLAZA_Y), 0.36]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              color="#f2f8ff"
              roughness={0.3}
              wireframe={wireframe}
            />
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
                <meshStandardMaterial color="#f0f9ff" roughness={0.22} />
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
              <meshStandardMaterial
                map={carraraMarbleMap}
                color="#ffffff"
                roughness={0.22}
                wireframe={wireframe}
              />
            </mesh>
            <mesh position={[sideX, LOWER_PLAZA_Y + 0.58, STAIR_END_Z]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.94, 1.16, 0.94]} />
              <meshStandardMaterial
                map={carraraMarbleMap}
                color="#ffffff"
                roughness={0.22}
                wireframe={wireframe}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Lower Royal Courtyard Plaza & 3-Tier Marble Water Fountain */}
      <group position={[0, LOWER_PLAZA_Y, 0]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0, 71.0]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[78, 54]} />
          <meshStandardMaterial
            map={carraraMarbleMap}
            color="#f2f8ff"
            roughness={0.28}
            wireframe={wireframe}
          />
        </mesh>

        <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 68.0]} raycast={NOOP_RAYCAST}>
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
          <mesh position={[0, 0.38, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[6.2, 6.5, 0.76, 36]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              color="#ffffff"
              roughness={0.2}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, 0.68, 0]} rotation-x={-Math.PI / 2} raycast={NOOP_RAYCAST}>
            <circleGeometry args={[5.95, 36]} />
            <meshPhysicalMaterial
              color="#7dd3fc"
              emissive="#38bdf8"
              emissiveIntensity={0.26}
              roughness={0.04}
              metalness={0.15}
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
            <coneGeometry args={[0.38, 1.85, 14]} />
            <meshBasicMaterial color="#e0f2fe" transparent opacity={0.82} />
          </mesh>

          <mesh position={[0, 3.35, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.76, 0.84, 0.95, 18, 1, true]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.44} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 2.15, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[1.52, 1.68, 1.15, 20, 1, true]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.4} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 1.15, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[2.62, 2.85, 1.0, 24, 1, true]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.36} side={THREE.DoubleSide} />
          </mesh>

          <instancedMesh
            ref={waterJetInstRef}
            args={[geo.droplet, undefined, jetDroplets.length]}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          >
            <meshBasicMaterial color="#f0f9ff" transparent opacity={0.88} />
          </instancedMesh>
        </group>

        {PARTERRE_BEDS.map(([bx, bz], bIdx) => (
          <group key={bIdx} position={[bx, 0, bz]}>
            <mesh position={[0, 0.14, 0]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[9.4, 0.28, 8.2]} />
              <meshStandardMaterial
                map={carraraMarbleMap}
                color="#ffffff"
                roughness={0.24}
                wireframe={wireframe}
              />
            </mesh>
            <mesh position={[0, 0.29, 0]} rotation-x={-Math.PI / 2} raycast={NOOP_RAYCAST}>
              <planeGeometry args={[8.8, 7.6]} />
              <meshStandardMaterial color="#dbeafe" roughness={0.75} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
