"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { SceneErrorBoundary } from "@/world/SceneErrorBoundary";
import {
  NightUplightBatch,
  type NightUplightSpec,
} from "@/world/materials/NightUplightBatch";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface PalaceExteriorFacadeProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

const WING_WINDOW_X = [-23.8, -18.9, -14.0, 14.0, 18.9, 23.8];
const WING_PILASTER_X = [-26.2, -21.35, -16.45, -11.75, 11.75, 16.45, 21.35, 26.2];
const PORTICO_COLUMN_X = [-11.1, -8.25, 8.25, 11.1];
const SIDE_PILASTER_Z = [34, 22, 10, -2, -14, -26, -38, -46];
const CORNER_TOWERS: [number, number][] = [
  [-28.9, 36.7],
  [28.9, 36.7],
  [-28.9, -46.7],
  [28.9, -46.7],
];
const DOME_Z = 17.0;

// Gentle architectural column uplights & central portico arch light (strictly active in Night mode)
const PORTICO_COLUMN_UPLIGHTS: NightUplightSpec[] = PORTICO_COLUMN_X.map((cx) => ({
  base: [cx, 1.36, 38.62],
  target: [cx, 11.4, 38.15],
  scale: 1.05,
  beamLength: 6.4,
  beamRadius: 1.12,
  haloSize: 0.48,
}));

/**
 * Gentle European Château Night Lighting tracing the Grand Triumphal Entrance Arch:
 * - Slim recessed warm champagne-gold LED cove rim tucked inside the gilded archivolt
 * - 23 soft warm pin-light glow beads dotted evenly along the elliptical arch curve
 * - Subtle upward column shaft washes + 1 soft warm crown light
 */
function PorticoArchNightLighting({
  wireframe,
  sparkleGlowMap,
}: {
  wireframe: boolean;
  sparkleGlowMap: THREE.Texture;
}) {
  const coveMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const bulbsMatRef = useRef<THREE.PointsMaterial>(null);
  const nightMixRef = useRef(0);
  const warmupFramesRef = useRef(0);

  const archBulbsGeo = useMemo(() => {
    const count = 23;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = THREE.MathUtils.lerp(Math.PI * 0.04, Math.PI * 0.96, i / (count - 1));
      pos[i * 3] = Math.cos(a) * 7.22;
      pos[i * 3 + 1] = 5.4 + Math.sin(a) * 5.66;
      pos[i * 3 + 2] = 37.84;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.computeBoundingSphere();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      archBulbsGeo.dispose();
    };
  }, [archBulbsGeo]);

  useFrame((state, delta) => {
    const targetNight = useWeddingStore.getState().nightMode ? 1 : 0;
    const prev = nightMixRef.current;
    if (Math.abs(targetNight - prev) > 0.0005) {
      let next = prev + (targetNight - prev) * Math.min(1, delta * 2.4);
      if (Math.abs(targetNight - next) < 0.001) next = targetNight;
      nightMixRef.current = next;
    }
    if (warmupFramesRef.current < 2) {
      warmupFramesRef.current += 1;
    }
    const nm = nightMixRef.current;
    const shouldShow = nm > 0.004 || warmupFramesRef.current < 2;
    const pulse = 0.94 + Math.sin(state.clock.elapsedTime * 1.8) * 0.06;

    if (coveMatRef.current) {
      coveMatRef.current.emissiveIntensity = nm * 2.6 * pulse;
      coveMatRef.current.opacity = nm * 0.94;
      coveMatRef.current.visible = shouldShow;
    }
    if (bulbsMatRef.current) {
      bulbsMatRef.current.opacity = nm * 0.95 * pulse;
      bulbsMatRef.current.visible = shouldShow;
    }
  });

  if (wireframe) return null;

  return (
    <group>
      {/* Slim Soft Champagne-Gold Recessed Cove Glow tracing the Triumphal Arch Intrados */}
      <mesh position={[0, 5.4, 37.78]} scale={[1, 5.64 / 7.18, 1]} raycast={NOOP_RAYCAST}>
        <torusGeometry args={[7.18, 0.085, 10, 64, Math.PI]} />
        <meshStandardMaterial
          ref={coveMatRef}
          color="#fff4d6"
          emissive="#ffdd94"
          emissiveIntensity={0}
          roughness={0.2}
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 23 Soft Warm Soffit Accent Glow Beads along the Arch Curve */}
      <points geometry={archBulbsGeo} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <pointsMaterial
          ref={bulbsMatRef}
          map={sparkleGlowMap}
          color="#ffe3a3"
          size={1.45}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
          toneMapped={false}
        />
      </points>

      {/* Subtle Column Base Uplights grazing the Grand Portico Columns */}
      <NightUplightBatch
        items={PORTICO_COLUMN_UPLIGHTS}
        wireframe={wireframe}
        beamColor="#ffdf9e"
        beamOpacity={0.44}
        haloOpacity={0.94}
      />
    </group>
  );
}

export function PalaceExteriorFacade({ wireframe }: PalaceExteriorFacadeProps) {
  const monogram = useWeddingStore((s) => s.siteData.info.monogram);
  const balusterInstRef = useRef<THREE.InstancedMesh>(null);
  const urnInstRef = useRef<THREE.InstancedMesh>(null);
  const dentilInstRef = useRef<THREE.InstancedMesh>(null);
  const quoinInstRef = useRef<THREE.InstancedMesh>(null);

  const {
    limestoneAshlarMap,
    limestoneNormalMap,
    limestoneRoughnessMap,
    limestoneAoMap,
    royalSlateRoofMap,
    royalSlateNormalMap,
    royalSlateRoughnessMap,
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    carraraAoMap,
    metalRoughnessMap,
    metalNormalMap,
    extSideAlphaPlusX,
    extSideAlphaMinusX,
    sparkleGlowMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const { materials, sideBoxMaterials, clonedTextures } = useMemo(() => {
    const wingStoneMap = limestoneAshlarMap.clone();
    wingStoneMap.repeat.set(4, 3.2);

    const wingNormMap = limestoneNormalMap.clone();
    wingNormMap.repeat.set(4, 3.2);

    const wingRoughMap = limestoneRoughnessMap.clone();
    wingRoughMap.repeat.set(4, 3.2);

    const wingAoMap = limestoneAoMap.clone();
    wingAoMap.repeat.set(4, 3.2);

    const sideStoneMap = limestoneAshlarMap.clone();
    sideStoneMap.repeat.set(16, 3.2);

    const sideNormMap = limestoneNormalMap.clone();
    sideNormMap.repeat.set(16, 3.2);

    const sideRoughMap = limestoneRoughnessMap.clone();
    sideRoughMap.repeat.set(16, 3.2);

    const limestone = new THREE.MeshStandardMaterial({
      map: wingStoneMap,
      normalMap: wingNormMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: wingRoughMap,
      aoMap: wingAoMap,
      aoMapIntensity: 0.65,
      color: "#f4f4f2",
      roughness: 1.0,
      metalness: 0.02,
    });

    const sideLimestone = new THREE.MeshStandardMaterial({
      map: sideStoneMap,
      normalMap: sideNormMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: sideRoughMap,
      color: "#f2f2f0",
      roughness: 1.0,
      metalness: 0.02,
    });

    const sideLimestonePlusX = sideLimestone.clone();
    sideLimestonePlusX.alphaMap = extSideAlphaPlusX;
    sideLimestonePlusX.alphaTest = 0.5;

    const sideLimestoneMinusX = sideLimestone.clone();
    sideLimestoneMinusX.alphaMap = extSideAlphaMinusX;
    sideLimestoneMinusX.alphaTest = 0.5;

    const carvedIvory = new THREE.MeshStandardMaterial({
      map: carraraMarbleMap,
      normalMap: carraraNormalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: carraraRoughnessMap,
      aoMap: carraraAoMap,
      aoMapIntensity: 0.5,
      color: "#f8f8f7",
      roughness: 1.15,
      metalness: 0.02,
    });

    const slateRoof = new THREE.MeshStandardMaterial({
      map: royalSlateRoofMap,
      normalMap: royalSlateNormalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: royalSlateRoughnessMap,
      color: "#3d5878",
      roughness: 1.0,
      metalness: 0.08,
      envMapIntensity: 1.05,
    });

    // True PBR Architectural Champagne / Royal Gold (metalness = 0.96, satin-brushed micro-roughness)
    const royalGold = new THREE.MeshStandardMaterial({
      color: "#e6c37a",
      roughness: 0.95,
      metalness: 0.96,
      roughnessMap: metalRoughnessMap,
      normalMap: metalNormalMap,
      normalScale: new THREE.Vector2(0.3, 0.3),
      envMapIntensity: 1.4,
    });

    // Single-pass Architectural Glass: deep chateau interior tint + crisp sky/cloud Fresnel reflections
    const palaceGlass = new THREE.MeshStandardMaterial({
      color: "#2b4b6e",
      metalness: 0.08,
      roughness: 0.025,
      transparent: true,
      opacity: 0.82,
      envMapIntensity: 2.05,
    });

    return {
      materials: {
        limestone,
        sideLimestone,
        sideLimestonePlusX,
        sideLimestoneMinusX,
        carvedIvory,
        slateRoof,
        royalGold,
        palaceGlass,
      },
      // BoxGeometry material groups: +X (0), -X (1), +Y (2), -Y (3), +Z (4), -Z (5)
      sideBoxMaterials: [
        sideLimestonePlusX,
        sideLimestoneMinusX,
        sideLimestone,
        sideLimestone,
        sideLimestone,
        sideLimestone,
      ],
      clonedTextures: [
        wingStoneMap,
        wingNormMap,
        wingRoughMap,
        wingAoMap,
        sideStoneMap,
        sideNormMap,
        sideRoughMap,
      ],
    };
  }, [
    limestoneAshlarMap,
    limestoneNormalMap,
    limestoneRoughnessMap,
    limestoneAoMap,
    royalSlateRoofMap,
    royalSlateNormalMap,
    royalSlateRoughnessMap,
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    carraraAoMap,
    metalRoughnessMap,
    metalNormalMap,
    extSideAlphaPlusX,
    extSideAlphaMinusX,
  ]);

  useEffect(() => {
    Object.values(materials).forEach((m) => {
      m.wireframe = wireframe;
    });
  }, [materials, wireframe]);

  const geometries = useMemo(() => {
    // 1. Clean Open French Triumphal Arch Spandrel (single continuous arch contour -> ZERO horizontal transom bar!)
    const spandrelShape = new THREE.Shape();
    spandrelShape.moveTo(-7.7, 5.4);
    spandrelShape.lineTo(-7.35, 5.4);
    spandrelShape.absellipse(0, 5.4, 7.35, 5.75, Math.PI, 0, true, 0);
    spandrelShape.lineTo(7.7, 5.4);
    spandrelShape.lineTo(7.7, 13.0);
    spandrelShape.lineTo(-7.7, 13.0);
    spandrelShape.closePath();

    const triumphalSpandrel = new THREE.ExtrudeGeometry(spandrelShape, {
      depth: 1.55,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.04,
      bevelThickness: 0.04,
      curveSegments: 36,
    });
    triumphalSpandrel.translate(0, 0, -0.775);

    // 2. Neo-Classical Triangular Pediment Tympanum
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-12.3, 0);
    pedShape.lineTo(12.3, 0);
    pedShape.lineTo(0, 3.95);
    pedShape.closePath();

    const pedimentTympanum = new THREE.ExtrudeGeometry(pedShape, {
      depth: 0.95,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.06,
      bevelThickness: 0.06,
    });
    pedimentTympanum.translate(0, 0, -0.475);

    // 3. Classical Sculpted Stone Urn (LatheGeometry)
    const urnProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.22, 0.14),
      new THREE.Vector2(0.11, 0.28),
      new THREE.Vector2(0.32, 0.58),
      new THREE.Vector2(0.35, 0.82),
      new THREE.Vector2(0.25, 0.98),
      new THREE.Vector2(0.30, 1.06),
      new THREE.Vector2(0.14, 1.16),
      new THREE.Vector2(0.06, 1.32),
      new THREE.Vector2(0.0, 1.36),
    ];
    const urnGeo = new THREE.LatheGeometry(urnProfile, 16);

    // 4. Classical Roofline Baluster (LatheGeometry)
    const balProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.11, 0.0),
      new THREE.Vector2(0.09, 0.14),
      new THREE.Vector2(0.14, 0.36),
      new THREE.Vector2(0.07, 0.68),
      new THREE.Vector2(0.11, 0.86),
      new THREE.Vector2(0.0, 0.86),
    ];
    const balusterGeo = new THREE.LatheGeometry(balProfile, 10);

    const dentilGeo = new THREE.BoxGeometry(0.24, 0.22, 0.32);
    const quoinGeo = new THREE.BoxGeometry(0.75, 0.52, 0.75);

    // 5. Axis-Aligned Château Slate Mansard Roof (rotate 45° BEFORE non-uniform scaling so corners sit flush inside walls!)
    const mansardRoofGeo = new THREE.CylinderGeometry(0.84, 1.0, 3.5, 4, 1, true);
    mansardRoofGeo.rotateY(Math.PI / 4);
    mansardRoofGeo.scale(54.8 / Math.SQRT2, 1, 82.6 / Math.SQRT2);
    mansardRoofGeo.computeVertexNormals();
    mansardRoofGeo.computeBoundingSphere();

    return {
      triumphalSpandrel,
      pedimentTympanum,
      urnGeo,
      balusterGeo,
      dentilGeo,
      quoinGeo,
      mansardRoofGeo,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
      clonedTextures.forEach((t) => t.dispose());
    };
  }, [geometries, materials, clonedTextures]);

  const instances = useMemo(() => {
    const balusterPositions: [number, number, number][] = [];
    for (let x = -25.8; x <= -12.4; x += 0.62) {
      balusterPositions.push([x, 14.48, 36.68]);
    }
    for (let x = 12.4; x <= 25.8; x += 0.62) {
      balusterPositions.push([x, 14.48, 36.68]);
    }

    const urnPositions: [number, number, number][] = [
      [-26.1, 15.62, 36.68],
      [-21.35, 15.62, 36.68],
      [-16.45, 15.62, 36.68],
      [-12.2, 15.1, 37.85],
      [12.2, 15.1, 37.85],
      [16.45, 15.62, 36.68],
      [21.35, 15.62, 36.68],
      [26.1, 15.62, 36.68],
      [-31.3, 16.55, 39.1],
      [-26.5, 16.55, 39.1],
      [26.5, 16.55, 39.1],
      [31.3, 16.55, 39.1],
    ];

    const dentils: [number, number, number][] = [];
    for (let x = -26.2; x <= 26.2; x += 0.68) {
      const z = Math.abs(x) <= 12.1 ? 38.28 : 36.92;
      dentils.push([x, 14.04, z]);
    }

    const quoins: [number, number, number][] = [];
    [-28.9, 28.9].forEach((tx) => {
      [-2.58, 2.58].forEach((dx) => {
        for (let y = 1.6; y <= 15.2; y += 1.08) {
          quoins.push([tx + dx, y, 36.7 + 2.58]);
        }
      });
    });

    return { balusterPositions, urnPositions, dentils, quoins };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    instances.balusterPositions.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      balusterInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    instances.urnPositions.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1.05);
      dummy.updateMatrix();
      urnInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    instances.dentils.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      dentilInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    instances.quoins.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      quoinInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    [
      balusterInstRef.current,
      urnInstRef.current,
      dentilInstRef.current,
      quoinInstRef.current,
    ].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [instances]);

  const domeRibAngles = useMemo(() => Array.from({ length: 16 }, (_, i) => (i * Math.PI * 2) / 16), []);

  return (
    <group>
      {/* =================================================================== */}
      {/* 1. GRAND CENTRAL TRIUMPHAL PORTICO & NEO-CLASSICAL PEDIMENT (z=+37) */}
      {/* =================================================================== */}
      <group>
        {[-9.65, 9.65].map((px, idx) => (
          <group key={idx} position={[px, 0, 36.85]}>
            <mesh position={[0, 0.72, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[4.4, 1.44, 2.2]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
            <mesh position={[0, 7.2, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[4.15, 11.6, 1.9]} />
              <primitive object={materials.limestone} attach="material" />
            </mesh>
            <mesh position={[0, 5.2, 0.97]} receiveShadow raycast={NOOP_RAYCAST}>
              <planeGeometry args={[1.5, 3.2]} />
              <meshStandardMaterial color="#dfd4c0" roughness={0.68} />
            </mesh>
            <mesh position={[0, 6.8, 0.98]} receiveShadow raycast={NOOP_RAYCAST}>
              <circleGeometry args={[0.75, 18, 0, Math.PI]} />
              <meshStandardMaterial color="#d6cab4" roughness={0.7} />
            </mesh>
            {/* Glowing Bronze Lantern Sconce */}
            <group position={[0, 4.15, 1.18]}>
              <mesh castShadow raycast={NOOP_RAYCAST}>
                <cylinderGeometry args={[0.24, 0.16, 0.56, 6]} />
                <meshStandardMaterial
                  color="#fff5d6"
                  emissive="#ffdf9a"
                  emissiveIntensity={1.25}
                  roughness={0.12}
                />
              </mesh>
              <mesh position={[0, 0.36, 0]} castShadow raycast={NOOP_RAYCAST}>
                <coneGeometry args={[0.3, 0.28, 6]} />
                <primitive object={materials.royalGold} attach="material" />
              </mesh>
              <sprite scale={[1.5, 1.5, 1]} raycast={NOOP_RAYCAST}>
                <spriteMaterial
                  map={sparkleGlowMap}
                  color="#ffe8a3"
                  transparent
                  opacity={0.55}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                />
              </sprite>
            </group>
          </group>
        ))}

        {/* Solid Carved Triumphal Arch Spandrel Above the Central Opening */}
        <mesh
          geometry={geometries.triumphalSpandrel}
          position={[0, 0, 36.9]}
          castShadow
          receiveShadow
          raycast={NOOP_RAYCAST}
        >
          <primitive object={materials.limestone} attach="material" />
        </mesh>

        {/* Classic French Double-Stepped White Archivolt, Impost Mouldings & Sculpted Keystone */}
        <mesh position={[0, 5.4, 37.74]} scale={[1, 5.95 / 7.64, 1]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <torusGeometry args={[7.64, 0.24, 14, 56, Math.PI]} />
          <meshStandardMaterial color="#ffffff" roughness={0.42} metalness={0.02} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 5.4, 37.68]} scale={[1, 5.76 / 7.38, 1]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <torusGeometry args={[7.38, 0.16, 12, 56, Math.PI]} />
          <meshStandardMaterial color="#fcfcfb" roughness={0.38} metalness={0.02} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 5.4, 37.8]} scale={[1, 5.66 / 7.22, 1]} raycast={NOOP_RAYCAST}>
          <torusGeometry args={[7.22, 0.06, 10, 56, Math.PI]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>
        {/* French Arch Springing Impost Capitals at Pier Shoulders */}
        {[-7.52, 7.52].map((ix, iIdx) => (
          <mesh key={iIdx} position={[ix, 5.36, 37.15]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.72, 0.32, 2.05]} />
            <meshStandardMaterial color="#ffffff" roughness={0.4} metalness={0.02} wireframe={wireframe} />
          </mesh>
        ))}
        {/* Carved French Crown Keystone */}
        <mesh position={[0, 11.34, 37.84]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.96, 1.32, 0.56]} />
          <meshStandardMaterial color="#ffffff" roughness={0.38} metalness={0.02} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 11.98, 37.92]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[1.18, 0.22, 0.68]} />
          <meshStandardMaterial color="#ffffff" roughness={0.38} metalness={0.02} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 11.32, 38.14]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.48, 0.78, 0.07]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>

        {/* Gentle Night-Mode Architectural Lighting along the Triumphal Entrance Arch */}
        <PorticoArchNightLighting wireframe={wireframe} sparkleGlowMap={sparkleGlowMap} />

        {/* Monumental Fluted Corinthian Portico Columns (Paired Flanking Columns, z = +38.05) */}
        {PORTICO_COLUMN_X.map((cx, cIdx) => (
          <group key={cIdx} position={[cx, 0, 38.05]}>
            <mesh position={[0, 0.68, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[1.38, 1.36, 1.38]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
            <mesh position={[0, 1.44, 0]} raycast={NOOP_RAYCAST}>
              <torusGeometry args={[0.52, 0.09, 10, 24]} />
              <primitive object={materials.royalGold} attach="material" />
            </mesh>
            <mesh position={[0, 6.82, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.43, 0.5, 10.65, 24]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
            <mesh position={[0, 12.38, 0]} castShadow raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.64, 0.44, 0.56, 18]} />
              <primitive object={materials.royalGold} attach="material" />
            </mesh>
            <mesh position={[0, 12.76, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[1.36, 0.24, 1.36]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
          </group>
        ))}

        {/* Avant-Corps Classical Entablature */}
        <mesh position={[0, 13.38, 37.35]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[24.8, 1.02, 2.35]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>
        <mesh position={[0, 13.52, 38.55]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[24.2, 0.14, 0.08]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>
        <mesh position={[0, 14.24, 37.55]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[25.8, 0.42, 2.75]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>

        {/* Grand Neo-Classical Triangular Pediment + Gilded "H & M" Royal Crest */}
        <group position={[0, 14.42, 37.45]}>
          <mesh geometry={geometries.pedimentTympanum} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <primitive object={materials.limestone} attach="material" />
          </mesh>
          {[-1, 1].map((dir) => (
            <mesh
              key={dir}
              position={[dir * 6.35, 2.08, 0.22]}
              rotation-z={-dir * Math.atan2(3.95, 12.3)}
              castShadow
              receiveShadow
              raycast={NOOP_RAYCAST}
            >
              <boxGeometry args={[13.25, 0.38, 1.48]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
          ))}
          <group position={[0, 1.58, 0.56]}>
            <mesh raycast={NOOP_RAYCAST}>
              <torusGeometry args={[1.05, 0.11, 12, 36]} />
              <primitive object={materials.royalGold} attach="material" />
            </mesh>
            <mesh rotation-x={Math.PI / 2} receiveShadow raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.98, 0.98, 0.1, 32]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
            <SceneErrorBoundary>
              <Suspense fallback={null}>
                <Text position={[0, 0, 0.08]} fontSize={0.58} color="#70521a" anchorX="center" anchorY="middle">
                  {monogram}
                </Text>
              </Suspense>
            </SceneErrorBoundary>
          </group>
          <mesh position={[0, 4.48, 0.2]} castShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.12, 0.34, 0.95, 14]} />
            <primitive object={materials.royalGold} attach="material" />
          </mesh>
          <mesh position={[0, 5.1, 0.2]} raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[0.26, 16, 16]} />
            <primitive object={materials.royalGold} attach="material" />
          </mesh>
        </group>
      </group>

      {/* =================================================================== */}
      {/* 2. SYMMETRIC LEFT & RIGHT FRENCH CHATEAU WINGS (x = ±11.7..±26.4)   */}
      {/* =================================================================== */}
      {[-19.05, 19.05].map((wingCenterX, wIdx) => (
        <group key={wIdx}>
          <mesh position={[wingCenterX, 0.68, 36.25]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[14.9, 1.36, 1.35]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          <mesh position={[wingCenterX, 7.15, 36.15]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[14.8, 11.6, 1.05]} />
            <primitive object={materials.limestone} attach="material" />
          </mesh>
          <mesh position={[wingCenterX, 2.55, 36.72]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[14.95, 0.26, 0.28]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          <mesh position={[wingCenterX, 13.45, 36.35]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[15.0, 1.05, 1.55]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          <mesh position={[wingCenterX, 14.22, 36.58]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[15.2, 0.38, 1.95]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          <mesh position={[wingCenterX, 14.52, 36.68]} receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[14.6, 0.18, 0.44]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          <mesh position={[wingCenterX, 15.44, 36.68]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[14.7, 0.2, 0.48]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
        </group>
      ))}

      {/* Fluted Limestone Facade Pilasters */}
      {WING_PILASTER_X.map((px, idx) => (
        <group key={idx} position={[px, 0, 36.72]}>
          <mesh position={[0, 7.1, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.78, 11.4, 0.34]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          <mesh position={[0, 12.68, 0.05]} castShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.94, 0.36, 0.42]} />
            <primitive object={materials.royalGold} attach="material" />
          </mesh>
        </group>
      ))}

      {/* 6 Grand Arched French Chateau Windows on Front Wings */}
      {WING_WINDOW_X.map((wx, idx) => (
        <group key={idx} position={[wx, 6.35, 36.7]}>
          {/* Refractive Architectural Glass Pane + Semicircular Arch Fanlight */}
          <mesh raycast={NOOP_RAYCAST}>
            <planeGeometry args={[2.8, 5.8]} />
            <primitive object={materials.palaceGlass} attach="material" />
          </mesh>
          <mesh position={[0, 2.9, 0.01]} raycast={NOOP_RAYCAST}>
            <circleGeometry args={[1.4, 24, 0, Math.PI]} />
            <primitive object={materials.palaceGlass} attach="material" />
          </mesh>
          {/* Carved Stone Window Surround, Arch Ring & Keystone */}
          {[-1.48, 1.48].map((jx, jIdx) => (
            <mesh key={jIdx} position={[jx, 0, 0.08]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.22, 5.9, 0.24]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
          ))}
          <mesh position={[0, 2.9, 0.08]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <torusGeometry args={[1.48, 0.13, 10, 28, Math.PI]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          <mesh position={[0, 4.44, 0.14]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.38, 0.52, 0.26]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          {/* Gilded French Mullions */}
          {[-0.68, 0, 0.68].map((mx) => (
            <mesh key={mx} position={[mx, 0.55, 0.04]} castShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.055, 6.9, 0.05]} />
              <primitive object={materials.royalGold} attach="material" />
            </mesh>
          ))}
          {[-1.2, 0.6, 2.85].map((my) => (
            <mesh key={my} position={[0, my, 0.04]} castShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[2.8, 0.06, 0.05]} />
              <primitive object={materials.royalGold} attach="material" />
            </mesh>
          ))}
          {/* Juliet Stone Sill Balcony */}
          <mesh position={[0, -3.05, 0.24]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[3.35, 0.26, 0.58]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
        </group>
      ))}

      {/* =================================================================== */}
      {/* 3. FOUR CORNER CASTLE PAVILION TOWERS & CHATEAU SLATE SPIRES        */}
      {/* =================================================================== */}
      {CORNER_TOWERS.map(([tx, tz], tIdx) => (
        <group key={tIdx} position={[tx, 0, tz]}>
          <mesh position={[0, 0.85, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[5.7, 1.7, 5.7]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          <mesh position={[0, 8.85, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[5.2, 14.6, 5.2]} />
            <primitive object={materials.limestone} attach="material" />
          </mesh>
          {tz > 0 && (
            <group position={[0, 8.6, 2.63]}>
              <mesh raycast={NOOP_RAYCAST}>
                <planeGeometry args={[2.1, 6.4]} />
                <primitive object={materials.palaceGlass} attach="material" />
              </mesh>
              <mesh position={[0, 3.2, 0.01]} raycast={NOOP_RAYCAST}>
                <circleGeometry args={[1.05, 20, 0, Math.PI]} />
                <primitive object={materials.palaceGlass} attach="material" />
              </mesh>
              <mesh position={[0, 3.2, 0.08]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                <torusGeometry args={[1.12, 0.12, 10, 24, Math.PI]} />
                <primitive object={materials.carvedIvory} attach="material" />
              </mesh>
              <mesh position={[0, -3.32, 0.22]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                <boxGeometry args={[2.75, 0.26, 0.54]} />
                <primitive object={materials.carvedIvory} attach="material" />
              </mesh>
            </group>
          )}
          <mesh position={[0, 16.25, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[5.95, 0.52, 5.95]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          <mesh position={[0, 18.55, 0]} rotation-y={Math.PI / 4} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[2.55, 4.15, 4.1, 4]} />
            <primitive object={materials.slateRoof} attach="material" />
          </mesh>
          <mesh position={[0, 20.65, 0]} rotation-y={Math.PI / 4} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[2.62, 2.62, 0.22, 4]} />
            <primitive object={materials.royalGold} attach="material" />
          </mesh>
          <mesh position={[0, 23.35, 0]} rotation-y={Math.PI / 4} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <coneGeometry args={[2.58, 5.2, 4]} />
            <primitive object={materials.slateRoof} attach="material" />
          </mesh>
          {tz > 0 && (
            <group position={[0, 18.3, 2.75]}>
              <mesh castShadow receiveShadow raycast={NOOP_RAYCAST}>
                <boxGeometry args={[1.25, 1.75, 0.85]} />
                <primitive object={materials.carvedIvory} attach="material" />
              </mesh>
              <mesh position={[0, 1.15, 0]} rotation-y={Math.PI / 4} castShadow raycast={NOOP_RAYCAST}>
                <coneGeometry args={[0.98, 0.9, 4]} />
                <primitive object={materials.slateRoof} attach="material" />
              </mesh>
            </group>
          )}
          <mesh position={[0, 26.85, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.04, 0.14, 2.3, 10]} />
            <primitive object={materials.royalGold} attach="material" />
          </mesh>
          <mesh position={[0, 26.2, 0]} raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[0.24, 14, 14]} />
            <primitive object={materials.royalGold} attach="material" />
          </mesh>
        </group>
      ))}

      {/* =================================================================== */}
      {/* 4. EXTERIOR SIDE & REAR PALACE WALLS + FULL SLATE MANSARD ROOF      */}
      {/* =================================================================== */}
      {[-27.85, 27.85].map((sx, idx) => (
        <group key={idx}>
          <mesh
            position={[sx, 6.8, -5.5]}
            material={sideBoxMaterials}
            castShadow
            receiveShadow
            raycast={NOOP_RAYCAST}
          >
            <boxGeometry args={[0.65, 13.6, 83.6]} />
          </mesh>
          <mesh position={[sx, 14.1, -5.5]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[1.25, 0.55, 84.2]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          {SIDE_PILASTER_Z.map((pz) => (
            <mesh
              key={pz}
              position={[sx < 0 ? sx - 0.38 : sx + 0.38, 6.8, pz]}
              castShadow
              receiveShadow
              raycast={NOOP_RAYCAST}
            >
              <boxGeometry args={[0.32, 13.2, 0.85]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
          ))}
        </group>
      ))}

      {/* Exterior Rear Palace Facade Wall (z = -47.2) */}
      <mesh position={[0, 7.1, -47.25]} receiveShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[56.2, 14.2, 0.7]} />
        <primitive object={materials.sideLimestone} attach="material" />
      </mesh>

      {/* Enclosing Sloped Château Slate Mansard Roof over the Grand Ballroom */}
      <mesh
        geometry={geometries.mansardRoofGeo}
        position={[0, 16.05, -5.45]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <primitive object={materials.slateRoof} attach="material" />
      </mesh>
      <mesh position={[0, 17.92, -5.45]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[46.2, 0.28, 69.5]} />
        <primitive object={materials.royalGold} attach="material" />
      </mesh>

      {/* =================================================================== */}
      {/* 5. CENTRAL IMPERIAL PALACE DOME (Cupola, y = 17.2..39.1, no columns) */}
      {/* =================================================================== */}
      <group position={[0, 0, DOME_Z]}>
        <mesh position={[0, 18.4, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[9.6, 10.2, 2.4, 8]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>
        {/* Solid Carved Ivory Tambour Drum Base */}
        <mesh position={[0, 21.0, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[8.6, 8.8, 3.2, 48]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>
        <mesh position={[0, 22.75, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[9.35, 8.95, 0.65, 48]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>
        <mesh position={[0, 23.15, 0]} rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
          <torusGeometry args={[9.25, 0.13, 10, 48]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>

        <mesh position={[0, 23.0, 0]} scale={[1, 1.02, 1]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <sphereGeometry args={[8.7, 48, 28, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <primitive object={materials.slateRoof} attach="material" />
        </mesh>
        {domeRibAngles.map((ang, rIdx) => (
          <mesh
            key={rIdx}
            position={[0, 23.0, 0]}
            rotation-y={ang}
            scale={[1, 1.025, 1]}
            raycast={NOOP_RAYCAST}
          >
            <torusGeometry args={[8.74, 0.09, 8, 28, Math.PI * 0.5]} />
            <primitive object={materials.royalGold} attach="material" />
          </mesh>
        ))}

        <mesh position={[0, 32.7, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.75, 1.98, 2.4, 16]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>
        <mesh position={[0, 33.9, 0]} scale={[1, 1.1, 1]} raycast={NOOP_RAYCAST}>
          <sphereGeometry args={[1.72, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>
        <mesh position={[0, 37.55, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.04, 0.16, 3.1, 10]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>
        <mesh position={[0, 36.1, 0]} raycast={NOOP_RAYCAST}>
          <sphereGeometry args={[0.34, 16, 16]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>
      </group>

      {/* =================================================================== */}
      {/* 6. INSTANCED ARCHITECTURAL ORNAMENTS (Balusters, Urns, Dentils...)  */}
      {/* =================================================================== */}
      <instancedMesh
        ref={balusterInstRef}
        args={[geometries.balusterGeo, materials.carvedIvory, instances.balusterPositions.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={urnInstRef}
        args={[geometries.urnGeo, materials.carvedIvory, instances.urnPositions.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={dentilInstRef}
        args={[geometries.dentilGeo, materials.carvedIvory, instances.dentils.length]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={quoinInstRef}
        args={[geometries.quoinGeo, materials.carvedIvory, instances.quoins.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />
    </group>
  );
}
