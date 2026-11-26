"use client";

import { useEffect, useMemo, useRef } from "react";
import { Text } from "@react-three/drei";
import * as THREE from "three";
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

export function PalaceExteriorFacade({ wireframe }: PalaceExteriorFacadeProps) {
  const balusterInstRef = useRef<THREE.InstancedMesh>(null);
  const urnInstRef = useRef<THREE.InstancedMesh>(null);
  const dentilInstRef = useRef<THREE.InstancedMesh>(null);
  const drumColInstRef = useRef<THREE.InstancedMesh>(null);
  const quoinInstRef = useRef<THREE.InstancedMesh>(null);

  const {
    limestoneAshlarMap,
    limestoneBumpMap,
    royalSlateRoofMap,
    royalSlateBumpMap,
    carraraMarbleMap,
    sparkleGlowMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const materials = useMemo(() => {
    const wingStoneMap = limestoneAshlarMap.clone();
    wingStoneMap.needsUpdate = true;
    wingStoneMap.repeat.set(4, 3.2);

    const wingBumpMap = limestoneBumpMap.clone();
    wingBumpMap.needsUpdate = true;
    wingBumpMap.repeat.set(4, 3.2);

    const sideStoneMap = limestoneAshlarMap.clone();
    sideStoneMap.needsUpdate = true;
    sideStoneMap.repeat.set(16, 3.2);

    const sideBumpMap = limestoneBumpMap.clone();
    sideBumpMap.needsUpdate = true;
    sideBumpMap.repeat.set(16, 3.2);

    const limestone = new THREE.MeshStandardMaterial({
      map: wingStoneMap,
      bumpMap: wingBumpMap,
      bumpScale: 0.035,
      color: "#fbf6ee",
      roughness: 0.56,
      metalness: 0.04,
    });

    const sideLimestone = new THREE.MeshStandardMaterial({
      map: sideStoneMap,
      bumpMap: sideBumpMap,
      bumpScale: 0.035,
      color: "#faf4eb",
      roughness: 0.58,
      metalness: 0.04,
    });

    const carvedIvory = new THREE.MeshStandardMaterial({
      map: carraraMarbleMap,
      color: "#fdfaf3",
      roughness: 0.36,
      metalness: 0.05,
    });

    const slateRoof = new THREE.MeshStandardMaterial({
      map: royalSlateRoofMap,
      bumpMap: royalSlateBumpMap,
      bumpScale: 0.04,
      color: "#415d7e",
      roughness: 0.42,
      metalness: 0.18,
    });

    const royalGold = new THREE.MeshStandardMaterial({
      color: "#dfc07a",
      roughness: 0.24,
      metalness: 0.84,
    });

    const palaceGlass = new THREE.MeshPhysicalMaterial({
      color: "#b8dcfb",
      emissive: "#fff4d4",
      emissiveIntensity: 0.16,
      roughness: 0.08,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });

    return { limestone, sideLimestone, carvedIvory, slateRoof, royalGold, palaceGlass };
  }, [limestoneAshlarMap, limestoneBumpMap, royalSlateRoofMap, royalSlateBumpMap, carraraMarbleMap]);

  useEffect(() => {
    Object.values(materials).forEach((m) => {
      m.wireframe = wireframe;
    });
  }, [materials, wireframe]);

  const geometries = useMemo(() => {
    // 1. Solid Carved Triumphal Arch Spandrel (15.4m wide, semicircular portal cut cleanly out!)
    const spandrelShape = new THREE.Shape();
    spandrelShape.moveTo(-7.7, 5.4);
    spandrelShape.lineTo(7.7, 5.4);
    spandrelShape.lineTo(7.7, 13.0);
    spandrelShape.lineTo(-7.7, 13.0);
    spandrelShape.closePath();

    const archHole = new THREE.Path();
    archHole.absellipse(0, 5.4, 7.35, 5.75, 0, Math.PI, false, 0);
    archHole.lineTo(7.35, 5.4);
    spandrelShape.holes.push(archHole);

    const triumphalSpandrel = new THREE.ExtrudeGeometry(spandrelShape, {
      depth: 1.55,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.05,
      bevelThickness: 0.05,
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
    const drumColGeo = new THREE.CylinderGeometry(0.22, 0.25, 4.1, 14);
    const quoinGeo = new THREE.BoxGeometry(0.75, 0.52, 0.75);

    // Axis-aligned square frustum so non-uniform XZ scaling stays 100% orthogonal!
    const mansardRoofGeo = new THREE.CylinderGeometry(0.84 * Math.SQRT2, Math.SQRT2, 3.5, 4);
    mansardRoofGeo.rotateY(Math.PI / 4);

    return {
      triumphalSpandrel,
      pedimentTympanum,
      urnGeo,
      balusterGeo,
      dentilGeo,
      drumColGeo,
      quoinGeo,
      mansardRoofGeo,
    };
  }, []);

  const instances = useMemo(() => {
    // Roofline balusters along both front wings
    const balusterPositions: [number, number, number][] = [];
    for (let x = -25.8; x <= -12.4; x += 0.62) {
      balusterPositions.push([x, 14.48, 36.68]);
    }
    for (let x = 12.4; x <= 25.8; x += 0.62) {
      balusterPositions.push([x, 14.48, 36.68]);
    }

    // Classical rooftop stone urns crowning wing piers & tower corners
    const urnPositions: [number, number, number][] = [
      [-26.1, 15.62, 36.68],
      [-21.35, 15.62, 36.68],
      [-16.45, 15.62, 36.68],
      [-12.2, 15.1, 37.85],
      [12.2, 15.1, 37.85],
      [16.45, 15.62, 36.68],
      [21.35, 15.62, 36.68],
      [26.1, 15.62, 36.68],
      // Front corner tower parapet urns
      [-31.3, 16.55, 39.1],
      [-26.5, 16.55, 39.1],
      [26.5, 16.55, 39.1],
      [31.3, 16.55, 39.1],
    ];

    // Carved cornice dentils across front palace facade
    const dentils: [number, number, number][] = [];
    for (let x = -26.2; x <= 26.2; x += 0.68) {
      const z = Math.abs(x) <= 12.1 ? 38.28 : 36.92;
      dentils.push([x, 14.04, z]);
    }

    // 16 Corinthian columns encircling the Central Imperial Dome Tambour (x = 0, z = +16.5, elevated!)
    const drumCols: [number, number, number][] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI * 2) / 16;
      drumCols.push([Math.cos(a) * 9.05, 22.85, 16.5 + Math.sin(a) * 9.05]);
    }

    // Alternating rusticated corner quoins on the two front Castle Towers
    const quoins: [number, number, number][] = [];
    [-28.9, 28.9].forEach((tx) => {
      [-2.58, 2.58].forEach((dx) => {
        for (let y = 1.6; y <= 15.2; y += 1.08) {
          quoins.push([tx + dx, y, 36.7 + 2.58]);
        }
      });
    });

    return { balusterPositions, urnPositions, dentils, drumCols, quoins };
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

    instances.drumCols.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      drumColInstRef.current?.setMatrixAt(idx, dummy.matrix);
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
      drumColInstRef.current,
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
        {/* Twin Monumental Ashlar Triumphal Piers (x = ±9.65m, leaving 15.1m center portal open!) */}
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
            {/* Arched Sculptural Niche & Warm Royal Bronze Palace Lantern */}
            <mesh position={[0, 5.2, 0.97]} raycast={NOOP_RAYCAST}>
              <planeGeometry args={[1.5, 3.2]} />
              <meshStandardMaterial color="#e8decb" roughness={0.65} />
            </mesh>
            <mesh position={[0, 6.8, 0.98]} raycast={NOOP_RAYCAST}>
              <circleGeometry args={[0.75, 18, 0, Math.PI]} />
              <meshStandardMaterial color="#dfd3bc" roughness={0.68} />
            </mesh>
            {/* Glowing Bronze Lantern Sconce */}
            <group position={[0, 4.15, 1.18]}>
              <mesh castShadow raycast={NOOP_RAYCAST}>
                <cylinderGeometry args={[0.24, 0.16, 0.56, 6]} />
                <meshBasicMaterial color="#fff3c4" toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.36, 0]} raycast={NOOP_RAYCAST}>
                <coneGeometry args={[0.3, 0.28, 6]} />
                <primitive object={materials.royalGold} attach="material" />
              </mesh>
              <sprite scale={[1.9, 1.9, 1]} raycast={NOOP_RAYCAST}>
                <spriteMaterial
                  map={sparkleGlowMap}
                  color="#ffe8a3"
                  transparent
                  opacity={0.72}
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

        {/* Sculpted Triumphal Archivolts Moulding & Gilded Scroll Keystone */}
        <mesh position={[0, 5.4, 37.72]} scale={[1, 5.75 / 7.42, 1]} raycast={NOOP_RAYCAST}>
          <torusGeometry args={[7.42, 0.22, 12, 48, Math.PI]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>
        <mesh position={[0, 5.4, 37.78]} scale={[1, 5.75 / 7.18, 1]} raycast={NOOP_RAYCAST}>
          <torusGeometry args={[7.18, 0.075, 10, 48, Math.PI]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>
        <mesh position={[0, 11.28, 37.82]} castShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.92, 1.25, 0.54]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>
        <mesh position={[0, 11.28, 38.11]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.52, 0.82, 0.08]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>

        {/* Monumental Fluted Corinthian Portico Columns (Paired Flanking Columns, z = +38.05) */}
        {PORTICO_COLUMN_X.map((cx, cIdx) => (
          <group key={cIdx} position={[cx, 0, 38.05]}>
            {/* Stepped Limestone Pedestal */}
            <mesh position={[0, 0.68, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[1.38, 1.36, 1.38]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
            <mesh position={[0, 1.44, 0]} raycast={NOOP_RAYCAST}>
              <torusGeometry args={[0.52, 0.09, 10, 24]} />
              <primitive object={materials.royalGold} attach="material" />
            </mesh>
            {/* Tall Tapered Fluted Marble/Limestone Column Shaft */}
            <mesh position={[0, 6.82, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.43, 0.5, 10.65, 24]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
            {/* Gilded Corinthian Capital & Abacus */}
            <mesh position={[0, 12.38, 0]} castShadow raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.64, 0.44, 0.56, 18]} />
              <primitive object={materials.royalGold} attach="material" />
            </mesh>
            <mesh position={[0, 12.76, 0]} castShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[1.36, 0.24, 1.36]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
          </group>
        ))}

        {/* Avant-Corps Classical Entablature (Architrave + Gilded Frieze + Projecting Cornice) */}
        <mesh position={[0, 13.38, 37.35]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[24.8, 1.02, 2.35]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>
        <mesh position={[0, 13.52, 38.55]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[24.2, 0.14, 0.08]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>
        <Text
          position={[0, 13.45, 38.58]}
          fontSize={0.44}
          letterSpacing={0.18}
          color="#8a6928"
          anchorX="center"
          anchorY="middle"
        >
          PALAIS ROYAL  •  XUÂN HIẾU & MINH ANH
        </Text>
        <mesh position={[0, 14.24, 37.55]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[25.8, 0.42, 2.75]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>

        {/* Grand Neo-Classical Triangular Pediment + Gilded "H & M" Royal Crest */}
        <group position={[0, 14.42, 37.45]}>
          <mesh geometry={geometries.pedimentTympanum} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <primitive object={materials.limestone} attach="material" />
          </mesh>
          {/* Left & Right Sloped Raking Gable Cornices */}
          {[-1, 1].map((dir) => (
            <mesh
              key={dir}
              position={[dir * 6.35, 2.08, 0.22]}
              rotation-z={-dir * Math.atan2(3.95, 12.3)}
              castShadow
              raycast={NOOP_RAYCAST}
            >
              <boxGeometry args={[13.25, 0.38, 1.48]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
          ))}
          {/* Gilded Royal Coat-of-Arms Medallion */}
          <group position={[0, 1.58, 0.56]}>
            <mesh raycast={NOOP_RAYCAST}>
              <torusGeometry args={[1.05, 0.11, 12, 36]} />
              <primitive object={materials.royalGold} attach="material" />
            </mesh>
            <mesh rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.98, 0.98, 0.1, 32]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
            <Text position={[0, 0, 0.08]} fontSize={0.58} color="#7c5c20" anchorX="center" anchorY="middle">
              H & M
            </Text>
          </group>
          {/* Apex Gilded Acroterion Finial */}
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
          {/* Rusticated Ground Plinth */}
          <mesh position={[wingCenterX, 0.68, 36.25]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[14.9, 1.36, 1.35]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          {/* Main Carved Limestone Ashlar Facade Wall */}
          <mesh position={[wingCenterX, 7.15, 36.15]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[14.8, 11.6, 1.05]} />
            <primitive object={materials.limestone} attach="material" />
          </mesh>
          {/* Horizontal Stringcourse Belt Moulding */}
          <mesh position={[wingCenterX, 2.55, 36.72]} castShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[14.95, 0.26, 0.28]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          {/* Wing Entablature & Projecting Cornice */}
          <mesh position={[wingCenterX, 13.45, 36.35]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[15.0, 1.05, 1.55]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          <mesh position={[wingCenterX, 14.22, 36.58]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[15.2, 0.38, 1.95]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          {/* Roofline Stone Balustrade Top & Bottom Rails */}
          <mesh position={[wingCenterX, 14.52, 36.68]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[14.6, 0.18, 0.44]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          <mesh position={[wingCenterX, 15.44, 36.68]} castShadow raycast={NOOP_RAYCAST}>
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
          <mesh position={[0, 12.68, 0.05]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.94, 0.36, 0.42]} />
            <primitive object={materials.royalGold} attach="material" />
          </mesh>
        </group>
      ))}

      {/* 6 Grand Arched French Chateau Windows on Front Wings */}
      {WING_WINDOW_X.map((wx, idx) => (
        <group key={idx} position={[wx, 6.35, 36.7]}>
          {/* Reflective Sky-and-Chandelier Glass Pane + Semicircular Arch Fanlight */}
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
            <mesh key={jIdx} position={[jx, 0, 0.08]} castShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.22, 5.9, 0.24]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
          ))}
          <mesh position={[0, 2.9, 0.08]} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[1.48, 0.13, 10, 28, Math.PI]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          <mesh position={[0, 4.44, 0.14]} castShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.38, 0.52, 0.26]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          {/* Gilded French Mullions */}
          {[-0.68, 0, 0.68].map((mx) => (
            <mesh key={mx} position={[mx, 0.55, 0.04]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.055, 6.9, 0.05]} />
              <primitive object={materials.royalGold} attach="material" />
            </mesh>
          ))}
          {[-1.2, 0.6, 2.85].map((my) => (
            <mesh key={my} position={[0, my, 0.04]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[2.8, 0.06, 0.05]} />
              <primitive object={materials.royalGold} attach="material" />
            </mesh>
          ))}
          {/* Juliet Stone Sill Balcony */}
          <mesh position={[0, -3.05, 0.24]} castShadow raycast={NOOP_RAYCAST}>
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
          {/* Rusticated Tower Base */}
          <mesh position={[0, 0.85, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[5.7, 1.7, 5.7]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          {/* Tower Ashlar Stone Shaft (rising to y = 16.2m) */}
          <mesh position={[0, 8.85, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[5.2, 14.6, 5.2]} />
            <primitive object={materials.limestone} attach="material" />
          </mesh>
          {/* Front Belvedere Arched Window (on Front Towers) */}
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
              {[-1.12, 1.12].map((jx) => (
                <mesh key={jx} position={[jx, 0, 0.08]} castShadow raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[0.18, 6.5, 0.22]} />
                  <primitive object={materials.carvedIvory} attach="material" />
                </mesh>
              ))}
              <mesh position={[0, 3.2, 0.08]} raycast={NOOP_RAYCAST}>
                <torusGeometry args={[1.12, 0.12, 10, 24, Math.PI]} />
                <primitive object={materials.carvedIvory} attach="material" />
              </mesh>
              <mesh position={[0, 4.38, 0.14]} castShadow raycast={NOOP_RAYCAST}>
                <boxGeometry args={[0.34, 0.46, 0.24]} />
                <primitive object={materials.carvedIvory} attach="material" />
              </mesh>
              {[-0.52, 0, 0.52].map((mx) => (
                <mesh key={mx} position={[mx, 0.5, 0.04]} raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[0.05, 7.3, 0.05]} />
                  <primitive object={materials.royalGold} attach="material" />
                </mesh>
              ))}
              {[-1.4, 0.8, 3.15].map((my) => (
                <mesh key={my} position={[0, my, 0.04]} raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[2.1, 0.055, 0.05]} />
                  <primitive object={materials.royalGold} attach="material" />
                </mesh>
              ))}
              <mesh position={[0, -3.32, 0.22]} castShadow raycast={NOOP_RAYCAST}>
                <boxGeometry args={[2.75, 0.26, 0.54]} />
                <primitive object={materials.carvedIvory} attach="material" />
              </mesh>
            </group>
          )}
          {/* Projecting Corbel Tower Cornice */}
          <mesh position={[0, 16.25, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[5.95, 0.52, 5.95]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          {/* Steep French Château Slate Mansard Lower Tier */}
          <mesh position={[0, 18.55, 0]} rotation-y={Math.PI / 4} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[2.55, 4.15, 4.1, 4]} />
            <primitive object={materials.slateRoof} attach="material" />
          </mesh>
          {/* Gilded Mansard Crown Trim */}
          <mesh position={[0, 20.65, 0]} rotation-y={Math.PI / 4} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[2.62, 2.62, 0.22, 4]} />
            <primitive object={materials.royalGold} attach="material" />
          </mesh>
          {/* Soaring Château Pyramidal Turret Spire */}
          <mesh position={[0, 23.35, 0]} rotation-y={Math.PI / 4} castShadow raycast={NOOP_RAYCAST}>
            <coneGeometry args={[2.58, 5.2, 4]} />
            <primitive object={materials.slateRoof} attach="material" />
          </mesh>
          {/* Dormer Lucarne Window facing front */}
          {tz > 0 && (
            <group position={[0, 18.3, 2.75]}>
              <mesh castShadow raycast={NOOP_RAYCAST}>
                <boxGeometry args={[1.28, 1.78, 0.85]} />
                <primitive object={materials.carvedIvory} attach="material" />
              </mesh>
              <mesh position={[0, -0.05, 0.44]} raycast={NOOP_RAYCAST}>
                <planeGeometry args={[0.76, 1.18]} />
                <meshPhysicalMaterial color="#274060" roughness={0.12} metalness={0.35} clearcoat={1} />
              </mesh>
              <mesh position={[0, -0.05, 0.45]} raycast={NOOP_RAYCAST}>
                <boxGeometry args={[0.045, 1.18, 0.03]} />
                <primitive object={materials.royalGold} attach="material" />
              </mesh>
              <mesh position={[0, 1.15, 0]} rotation-y={Math.PI / 4} raycast={NOOP_RAYCAST}>
                <coneGeometry args={[1.02, 0.92, 4]} />
                <primitive object={materials.slateRoof} attach="material" />
              </mesh>
            </group>
          )}
          {/* Gilded Royal Spire Finial (reaching y = 28.1m) */}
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
          <mesh position={[sx, 6.8, -5.5]} receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.65, 13.6, 83.6]} />
            <primitive object={materials.sideLimestone} attach="material" />
          </mesh>
          <mesh position={[sx, 14.1, -5.5]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[1.25, 0.55, 84.2]} />
            <primitive object={materials.carvedIvory} attach="material" />
          </mesh>
          {SIDE_PILASTER_Z.map((pz) => (
            <mesh
              key={pz}
              position={[sx < 0 ? sx - 0.38 : sx + 0.38, 6.8, pz]}
              raycast={NOOP_RAYCAST}
            >
              <boxGeometry args={[0.32, 13.2, 0.85]} />
              <primitive object={materials.carvedIvory} attach="material" />
            </mesh>
          ))}
        </group>
      ))}

      {/* Exterior Rear Palace Facade Wall (z = -47.2) */}
      <mesh position={[0, 7.1, -47.25]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[56.2, 14.2, 0.7]} />
        <primitive object={materials.sideLimestone} attach="material" />
      </mesh>

      {/* Enclosing Sloped Château Slate Mansard Roof over the Grand Ballroom */}
      <mesh
        geometry={geometries.mansardRoofGeo}
        position={[0, 16.05, -5.2]}
        scale={[27.9, 1, 41.9]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <primitive object={materials.slateRoof} attach="material" />
      </mesh>
      {/* Gilded Palace Roof Ridge Perimeter Cresting */}
      {[-23.4, 23.4].map((rx) => (
        <mesh key={rx} position={[rx, 17.88, -5.2]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.24, 0.28, 70.4]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>
      ))}
      {[-40.4, 30.0].map((rz) => (
        <mesh key={rz} position={[0, 17.88, rz]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[47.0, 0.28, 0.24]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>
      ))}

      {/* =================================================================== */}
      {/* 5. CENTRAL COLONNADED IMPERIAL PALACE DOME (Cupola, y = 18..34.8m)  */}
      {/* =================================================================== */}
      <group position={[0, 2.5, 16.5]}>
        {/* Octagonal Sculpted Limestone Dome Podium */}
        <mesh position={[0, 16.85, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[9.8, 10.5, 3.3, 8]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>
        {/* Circular Tambour Drum with Clerestory Palace Glass */}
        <mesh position={[0, 20.35, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[8.55, 8.65, 4.1, 48]} />
          <primitive object={materials.palaceGlass} attach="material" />
        </mesh>
        {/* Tambour Upper Entablature & Gold Cornice Ring */}
        <mesh position={[0, 22.62, 0]} castShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[9.35, 8.95, 0.62, 48]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>
        <mesh position={[0, 22.98, 0]} rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
          <torusGeometry args={[9.25, 0.12, 10, 48]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>

        {/* Smooth 48-Segment Ribbed Château Slate Imperial Dome */}
        <mesh position={[0, 22.85, 0]} scale={[1, 0.72, 1]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <sphereGeometry args={[8.55, 48, 28, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <primitive object={materials.slateRoof} attach="material" />
        </mesh>
        {/* 16 Gleaming Gilded Meridian Ribs */}
        {domeRibAngles.map((ang, rIdx) => (
          <mesh
            key={rIdx}
            position={[0, 22.85, 0]}
            rotation-y={ang}
            scale={[1, 0.725, 1]}
            raycast={NOOP_RAYCAST}
          >
            <torusGeometry args={[8.58, 0.085, 8, 28, Math.PI * 0.5]} />
            <primitive object={materials.royalGold} attach="material" />
          </mesh>
        ))}

        {/* Belvedere Crown Lantern & Soaring Gilded Imperial Spire (y = 28.8..32.2m) */}
        <mesh position={[0, 29.35, 0]} castShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.65, 1.85, 1.9, 16]} />
          <primitive object={materials.carvedIvory} attach="material" />
        </mesh>
        <mesh position={[0, 30.3, 0]} raycast={NOOP_RAYCAST}>
          <sphereGeometry args={[1.62, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>
        <mesh position={[0, 32.15, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.04, 0.16, 2.2, 10]} />
          <primitive object={materials.royalGold} attach="material" />
        </mesh>
        <mesh position={[0, 31.35, 0]} raycast={NOOP_RAYCAST}>
          <sphereGeometry args={[0.3, 16, 16]} />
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
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={urnInstRef}
        args={[geometries.urnGeo, materials.carvedIvory, instances.urnPositions.length]}
        frustumCulled={false}
        castShadow
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={dentilInstRef}
        args={[geometries.dentilGeo, materials.carvedIvory, instances.dentils.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={drumColInstRef}
        args={[geometries.drumColGeo, materials.carvedIvory, instances.drumCols.length]}
        frustumCulled={false}
        castShadow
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
