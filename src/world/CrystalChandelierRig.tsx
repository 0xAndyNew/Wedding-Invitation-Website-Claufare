"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

const NOOP_RAYCAST = () => null;

/** Height of the recessed neoclassical coffer panel ceiling (matches HallArchitecture CEILING_PANEL_Y). */
const VAULT_CROWN_Y = 13.84;
/** World x, z of the grand champagne crystal chandelier anchored to the central coffer medallion. */
const GRAND_X = 0;
const GRAND_Z = 1.4;

function hash01(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

interface DropSpec {
  x: number;
  y: number;
  z: number;
  len: number;
  w: number;
  rotY: number;
}

/** Faceted elongated crystal drop (top vertex at origin, hangs down 1 unit before instance scaling). */
function createDropGeometry(): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(1, 0);
  g.scale(0.06, 0.5, 0.06);
  g.translate(0, -0.5, 0);
  g.computeVertexNormals();
  return g;
}

function CrystalDrops({
  geometry,
  drops,
  children,
}: {
  geometry: THREE.BufferGeometry;
  drops: DropSpec[];
  children: ReactNode;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const d = new THREE.Object3D();
    drops.forEach((s, i) => {
      d.position.set(s.x, s.y, s.z);
      d.rotation.set(0, s.rotY, 0);
      d.scale.set(s.w, s.len, s.w);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [drops]);

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, undefined, drops.length]}
      frustumCulled={false}
      raycast={NOOP_RAYCAST}
    >
      {children}
    </instancedMesh>
  );
}

/** Three additive point layers whose opacity pulses out of phase, so crystal glints twinkle. */
function TwinkleLayers({
  positions,
  size,
  color,
  map,
  baseOpacity,
}: {
  positions: Float32Array;
  size: number;
  color: string;
  map: THREE.Texture;
  baseOpacity: number;
}) {
  const matRefs = useRef<(THREE.PointsMaterial | null)[]>([]);

  const layers = useMemo(() => {
    const buckets: number[][] = [[], [], []];
    for (let i = 0; i < positions.length / 3; i++) {
      buckets[i % 3].push(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    }
    return buckets.map((arr) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
      return g;
    });
  }, [positions]);

  useEffect(() => {
    return () => {
      layers.forEach((g) => g.dispose());
    };
  }, [layers]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    matRefs.current.forEach((m, i) => {
      if (!m) return;
      const s = Math.sin(t * 2.4 + i * 2.1);
      m.opacity = baseOpacity * (0.15 + 0.85 * Math.pow(Math.max(0, s), 2.5));
    });
  });

  return (
    <group>
      {layers.map((g, i) => (
        <points key={i} geometry={g} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <pointsMaterial
            ref={(m: THREE.PointsMaterial | null) => {
              matRefs.current[i] = m;
            }}
            map={map}
            color={color}
            size={size}
            transparent
            opacity={baseOpacity}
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

// Rim rings of the 10 existing ballroom chandeliers (matching BanquetZone tier geometry)
const SMALL_RINGS = [
  { n: 20, r: 1.1, y: -0.18 },
  { n: 14, r: 0.75, y: -0.54 },
  { n: 8, r: 0.42, y: -0.88 },
];

// Tier layout of the grand champagne crystal chandelier (local to a group hung from the central coffer rose)
const GRAND_TIERS = [
  { r: 3.1, y: -2.05, arms: 10, bulbs: 14 },
  { r: 2.5, y: -2.72, arms: 8, bulbs: 12 },
  { r: 1.88, y: -3.34, arms: 8, bulbs: 8 },
  { r: 1.25, y: -3.9, arms: 6, bulbs: 0 },
  { r: 0.68, y: -4.42, arms: 5, bulbs: 0 },
];

function GrandCrystalChandelier({
  dropGeo,
  wireframe,
}: {
  dropGeo: THREE.BufferGeometry;
  wireframe: boolean;
}) {
  const armRef = useRef<THREE.InstancedMesh>(null);
  const bulbRef = useRef<THREE.InstancedMesh>(null);
  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const armGeo = useMemo(() => new THREE.CylinderGeometry(0.03, 0.03, 1, 6), []);
  const bulbGeo = useMemo(() => new THREE.SphereGeometry(0.08, 10, 8), []);

  useEffect(() => {
    return () => {
      armGeo.dispose();
      bulbGeo.dispose();
    };
  }, [armGeo, bulbGeo]);

  const arms = useMemo(() => {
    const list: { mid: THREE.Vector3; quat: THREE.Quaternion; len: number }[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    GRAND_TIERS.forEach((t, tIdx) => {
      for (let k = 0; k < t.arms; k++) {
        const a = (k * Math.PI * 2) / t.arms + tIdx * 0.3;
        const p0 = new THREE.Vector3(0, t.y + 0.35, 0);
        const p1 = new THREE.Vector3(Math.cos(a) * t.r, t.y + 0.03, Math.sin(a) * t.r);
        const dir = p1.clone().sub(p0);
        const len = dir.length();
        list.push({
          mid: p0.clone().add(p1).multiplyScalar(0.5),
          quat: new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()),
          len,
        });
      }
    });
    return list;
  }, []);

  const bulbs = useMemo(() => {
    const list: [number, number, number][] = [];
    GRAND_TIERS.forEach((t) => {
      for (let k = 0; k < t.bulbs; k++) {
        const a = (k * Math.PI * 2) / t.bulbs;
        list.push([Math.cos(a) * t.r, t.y + 0.12, Math.sin(a) * t.r]);
      }
    });
    return list;
  }, []);

  const { drops, sparkles } = useMemo(() => {
    const dropList: DropSpec[] = [];
    const pts: number[] = [];

    GRAND_TIERS.forEach((t, tIdx) => {
      const n = Math.round(t.r * 10);
      const rimR = t.r * 0.86;
      const rimY = t.y - 0.45;
      for (let row = 0; row < 2; row++) {
        for (let k = 0; k < n; k++) {
          const a = ((k + row * 0.5) * Math.PI * 2) / n;
          const idx = tIdx * 200 + row * 100 + k;
          const len = (row === 0 ? 0.45 : 0.26) + hash01(idx, 1) * (row === 0 ? 0.25 : 0.14);
          const x = Math.cos(a) * rimR;
          const z = Math.sin(a) * rimR;
          dropList.push({ x, y: rimY, z, len, w: 1.4 + hash01(idx, 2) * 0.5, rotY: a });
          pts.push(x, rimY - len, z);
        }
      }
    });

    // Large terminal teardrop + 5 long pendants beneath the lowest tier
    dropList.push({ x: 0, y: -4.84, z: 0, len: 0.92, w: 4.4, rotY: 0.4 });
    pts.push(0, -4.84 - 0.92, 0);
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5 + 0.3;
      const x = Math.cos(a) * 0.48;
      const z = Math.sin(a) * 0.48;
      dropList.push({ x, y: -4.82, z, len: 0.68, w: 2.3, rotY: a });
      pts.push(x, -4.82 - 0.68, z);
    }

    // Extra glints scattered through the tiers
    for (let i = 0; i < 140; i++) {
      const t = GRAND_TIERS[Math.floor(hash01(i, 5) * GRAND_TIERS.length)];
      const a = hash01(i, 6) * Math.PI * 2;
      const rr = t.r * (0.4 + hash01(i, 7) * 0.6);
      pts.push(Math.cos(a) * rr, t.y + (hash01(i, 8) - 0.5) * 0.9, Math.sin(a) * rr);
    }

    return { drops: dropList, sparkles: new Float32Array(pts) };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const armMesh = armRef.current;
    if (armMesh) {
      arms.forEach((a, i) => {
        dummy.position.copy(a.mid);
        dummy.quaternion.copy(a.quat);
        dummy.scale.set(1, a.len, 1);
        dummy.updateMatrix();
        armMesh.setMatrixAt(i, dummy.matrix);
      });
      armMesh.instanceMatrix.needsUpdate = true;
      armMesh.computeBoundingSphere();
    }
    const bulbMesh = bulbRef.current;
    if (bulbMesh) {
      dummy.quaternion.identity();
      dummy.scale.set(1, 1, 1);
      bulbs.forEach((b, i) => {
        dummy.position.set(b[0], b[1], b[2]);
        dummy.updateMatrix();
        bulbMesh.setMatrixAt(i, dummy.matrix);
      });
      bulbMesh.instanceMatrix.needsUpdate = true;
      bulbMesh.computeBoundingSphere();
    }
  }, [arms, bulbs]);

  const goldProps = {
    color: "#e6c37a",
    metalness: 0.96,
    roughness: 0.32,
    envMapIntensity: 1.7,
  };

  return (
    <group position={[GRAND_X, VAULT_CROWN_Y, GRAND_Z]}>
      {/* Ceiling rose + suspension chain */}
      <mesh position={[0, -0.08, 0]} raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.5, 0.72, 0.2, 32]} />
        <meshStandardMaterial {...goldProps} wireframe={wireframe} />
      </mesh>
      <mesh position={[0, -0.95, 0]} raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.035, 0.035, 1.7, 8]} />
        <meshStandardMaterial {...goldProps} wireframe={wireframe} />
      </mesh>

      {/* Central gold column with knops */}
      <mesh position={[0, -2.85, 0]} raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.13, 0.13, 3.2, 16]} />
        <meshStandardMaterial {...goldProps} wireframe={wireframe} />
      </mesh>
      {[-1.65, -2.6, -3.55].map((ky) => (
        <mesh key={ky} position={[0, ky, 0]} raycast={NOOP_RAYCAST}>
          <sphereGeometry args={[0.24, 16, 12]} />
          <meshStandardMaterial {...goldProps} wireframe={wireframe} />
        </mesh>
      ))}

      {/* 5 warm champagne crystal tiers with gold rim rings */}
      {GRAND_TIERS.map((t, i) => (
        <group key={i}>
          <mesh position={[0, t.y + 0.03, 0]} rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[t.r, 0.048, 10, 72]} />
            <meshStandardMaterial {...goldProps} wireframe={wireframe} />
          </mesh>
          <mesh position={[0, t.y - 0.22, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[t.r, t.r * 0.86, 0.5, 56, 1, true]} />
            <meshPhysicalMaterial
              color="#fffaf0"
              emissive="#ffe2a3"
              emissiveIntensity={0.34}
              roughness={0.04}
              metalness={0.0}
              ior={1.56}
              clearcoat={1}
              envMapIntensity={2.2}
              transparent
              opacity={0.42}
              side={THREE.DoubleSide}
              depthWrite={false}
              wireframe={wireframe}
            />
          </mesh>
        </group>
      ))}

      {/* Gold arms from the column to every tier */}
      <instancedMesh
        ref={armRef}
        args={[armGeo, undefined, arms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial {...goldProps} wireframe={wireframe} />
      </instancedMesh>

      {/* Glowing warm golden candle bulbs on the upper tiers */}
      <instancedMesh
        ref={bulbRef}
        args={[bulbGeo, undefined, bulbs.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#fff9e8"
          emissive="#ffda82"
          emissiveIntensity={2.1}
          roughness={0.18}
          toneMapped={false}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Faceted warm champagne crystal drops */}
      <CrystalDrops geometry={dropGeo} drops={drops}>
        <meshPhysicalMaterial
          color="#fffbf2"
          emissive="#ffe2a6"
          emissiveIntensity={0.32}
          roughness={0.03}
          metalness={0.0}
          ior={1.65}
          clearcoat={1}
          envMapIntensity={2.6}
          transparent
          opacity={0.78}
          flatShading
          depthWrite={false}
          wireframe={wireframe}
        />
      </CrystalDrops>

      {/* Twinkling warm gold glints, soft champagne glow & warm light cast down the center aisle */}
      {!wireframe && (
        <>
          <TwinkleLayers positions={sparkles} size={0.4} color="#fff3cc" map={sparkleGlowMap} baseOpacity={0.95} />
          <sprite position={[0, -3.2, 0]} scale={[9.0, 9.0, 1]} raycast={NOOP_RAYCAST}>
            <spriteMaterial
              map={sparkleGlowMap}
              color="#ffe6a8"
              transparent
              opacity={0.28}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
        </>
      )}
      <pointLight position={[0, -3.3, 0]} color="#ffe5b2" intensity={68} distance={34} decay={2} />
    </group>
  );
}

/**
 * Adds crystal sparkle to the ballroom ceiling:
 * - Hundreds of faceted crystal drops + twinkling glints around the 10 existing chandeliers
 * - One large amethyst-purple crystal chandelier at the center of the hall ceiling
 */
export function CrystalChandelierRig({
  chandeliers,
  wireframe,
}: {
  chandeliers: readonly (readonly [number, number, number])[];
  wireframe: boolean;
}) {
  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);
  const dropGeo = useMemo(() => createDropGeometry(), []);

  useEffect(() => {
    return () => {
      dropGeo.dispose();
    };
  }, [dropGeo]);

  const { smallDrops, smallSparkles } = useMemo(() => {
    const list: DropSpec[] = [];
    const pts: number[] = [];

    chandeliers.forEach(([cx, cy, cz], cIdx) => {
      SMALL_RINGS.forEach((ring, rIdx) => {
        for (let k = 0; k < ring.n; k++) {
          const a = (k * Math.PI * 2) / ring.n + cIdx * 0.4;
          const idx = cIdx * 100 + rIdx * 30 + k;
          const len = 0.17 + hash01(idx, 3) * 0.13;
          const x = cx + Math.cos(a) * ring.r;
          const z = cz + Math.sin(a) * ring.r;
          const y = cy + ring.y;
          list.push({ x, y, z, len, w: 0.55 + hash01(idx, 4) * 0.25, rotY: a });
          pts.push(x, y - len, z);
        }
      });
      // Heart glint under each chandelier
      pts.push(cx, cy - 1.04, cz);
    });

    return { smallDrops: list, smallSparkles: new Float32Array(pts) };
  }, [chandeliers]);

  return (
    <group>
      <CrystalDrops geometry={dropGeo} drops={smallDrops}>
        <meshPhysicalMaterial
          color="#fffaf0"
          emissive="#ffe2a3"
          emissiveIntensity={0.38}
          roughness={0.02}
          metalness={0.0}
          ior={1.62}
          clearcoat={1}
          envMapIntensity={2.4}
          transparent
          opacity={0.86}
          flatShading
          depthWrite={false}
          wireframe={wireframe}
        />
      </CrystalDrops>

      {!wireframe && (
        <TwinkleLayers
          positions={smallSparkles}
          size={0.28}
          color="#fff3cc"
          map={sparkleGlowMap}
          baseOpacity={0.92}
        />
      )}

      <GrandCrystalChandelier dropGeo={dropGeo} wireframe={wireframe} />
    </group>
  );
}
