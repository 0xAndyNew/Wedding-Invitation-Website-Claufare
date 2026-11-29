"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CAMERA_POSITION_CURVE } from "@/world/cameraSpline";
import { PalaceExteriorFacade } from "@/world/PalaceExteriorFacade";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface HallArchitectureProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

const SIDE_BAY_Z = [28, 14, 0, -14, -28, -40];

// Coffered Neoclassical Ceiling Grid (3 columns x 6 rows aligned with the 6 side arched windows)
// Entire assembly sits cleanly within y = 12.60m .. 13.95m (well below exterior Mansard roof y = 14.30m)
const COFFER_COL_SPECS = [
  { x: -17.8, w: 16.8 },
  { x: 0.0, w: 16.4 },
  { x: 17.8, w: 16.8 },
] as const;

const COFFER_ROW_Z = [28.6, 15.0, 1.4, -12.2, -25.8, -39.4] as const;
const COFFER_ROW_DEPTH = 12.5;
const TRANSVERSE_BEAM_Z = [35.4, 21.8, 8.2, -5.4, -19.0, -32.6, -46.2] as const;
const LONGITUDINAL_BEAM_X = [-26.75, -8.8, 8.8, 26.75] as const;

const CEILING_BEAM_BOTTOM_Y = 12.68;
const CEILING_BEAM_H = 0.56;
const CEILING_COVE_Y = 13.48;
const CEILING_PANEL_Y = 13.84;

function NeoclassicalCofferedCeiling({
  wireframe,
  cofferPanelMap,
  cofferNormalMap,
  metalRoughnessMap,
  metalNormalMap,
}: {
  wireframe: boolean;
  cofferPanelMap: THREE.Texture;
  cofferNormalMap: THREE.Texture;
  metalRoughnessMap: THREE.Texture;
  metalNormalMap: THREE.Texture;
}) {
  const stepFrameRef = useRef<THREE.InstancedMesh>(null);
  const goldTrimRef = useRef<THREE.InstancedMesh>(null);
  const coveLedRef = useRef<THREE.InstancedMesh>(null);

  // Build 4-edge frame strips for all 18 coffers (72 instances each -> 3 draw calls total)
  const { stepTransforms, goldTransforms, ledTransforms, unitBoxGeo } = useMemo(() => {
    const steps: { pos: [number, number, number]; scale: [number, number, number] }[] = [];
    const golds: { pos: [number, number, number]; scale: [number, number, number] }[] = [];
    const leds: { pos: [number, number, number]; scale: [number, number, number] }[] = [];

    COFFER_ROW_Z.forEach((rz) => {
      COFFER_COL_SPECS.forEach((col) => {
        const innerW = col.w - 0.55;
        const innerD = COFFER_ROW_DEPTH - 0.55;
        const halfW = innerW / 2;
        const halfD = innerD / 2;

        // Tier-2 recessed plaster lip (4 edges per coffer)
        steps.push(
          { pos: [col.x, 13.34, rz - halfD], scale: [innerW + 0.36, 0.28, 0.42] },
          { pos: [col.x, 13.34, rz + halfD], scale: [innerW + 0.36, 0.28, 0.42] },
          { pos: [col.x - halfW, 13.34, rz], scale: [0.42, 0.28, innerD] },
          { pos: [col.x + halfW, 13.34, rz], scale: [0.42, 0.28, innerD] },
        );

        // Champagne-gold beaded molding along the lower soffit edge of every coffer
        const gHalfW = col.w / 2 - 0.08;
        const gHalfD = COFFER_ROW_DEPTH / 2 - 0.08;
        golds.push(
          { pos: [col.x, CEILING_BEAM_BOTTOM_Y + 0.04, rz - gHalfD], scale: [col.w - 0.1, 0.09, 0.12] },
          { pos: [col.x, CEILING_BEAM_BOTTOM_Y + 0.04, rz + gHalfD], scale: [col.w - 0.1, 0.09, 0.12] },
          { pos: [col.x - gHalfW, CEILING_BEAM_BOTTOM_Y + 0.04, rz], scale: [0.12, 0.09, COFFER_ROW_DEPTH - 0.1] },
          { pos: [col.x + gHalfW, CEILING_BEAM_BOTTOM_Y + 0.04, rz], scale: [0.12, 0.09, COFFER_ROW_DEPTH - 0.1] },
        );

        // Warm indirect recessed LED cove lighting strip lining all 4 inner edges of every coffer
        const ledHalfW = halfW - 0.24;
        const ledHalfD = halfD - 0.24;
        leds.push(
          { pos: [col.x, CEILING_COVE_Y, rz - ledHalfD], scale: [innerW - 0.48, 0.14, 0.18] },
          { pos: [col.x, CEILING_COVE_Y, rz + ledHalfD], scale: [innerW - 0.48, 0.14, 0.18] },
          { pos: [col.x - ledHalfW, CEILING_COVE_Y, rz], scale: [0.18, 0.14, innerD - 0.48] },
          { pos: [col.x + ledHalfW, CEILING_COVE_Y, rz], scale: [0.18, 0.14, innerD - 0.48] },
        );
      });
    });

    return {
      stepTransforms: steps,
      goldTransforms: golds,
      ledTransforms: leds,
      unitBoxGeo: new THREE.BoxGeometry(1, 1, 1),
    };
  }, []);

  useEffect(() => {
    return () => {
      unitBoxGeo.dispose();
    };
  }, [unitBoxGeo]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const fill = (
      mesh: THREE.InstancedMesh | null,
      list: { pos: [number, number, number]; scale: [number, number, number] }[],
    ) => {
      if (!mesh) return;
      list.forEach((item, idx) => {
        dummy.position.set(item.pos[0], item.pos[1], item.pos[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(item.scale[0], item.scale[1], item.scale[2]);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    };

    fill(stepFrameRef.current, stepTransforms);
    fill(goldTrimRef.current, goldTransforms);
    fill(coveLedRef.current, ledTransforms);
  }, [stepTransforms, goldTransforms, ledTransforms]);

  return (
    <group>
      {/* Solid Warm-Ivory Upper Sealing Slab (y = 13.94, below 14.30m Mansard roof limit) */}
      <mesh
        position={[0, 13.94, -5.4]}
        rotation-x={Math.PI / 2}
        raycast={NOOP_RAYCAST}
      >
        <planeGeometry args={[55.2, 83.2]} />
        <meshStandardMaterial
          color="#f3eadb"
          emissive="#f7e6c4"
          emissiveIntensity={0.22}
          roughness={0.86}
          metalness={0.0}
          wireframe={wireframe}
        />
      </mesh>

      {/* 18 Ornate Recessed Coffer Ceiling Panels (Baroque Corner Relief + Central Medallion PBR) */}
      {COFFER_ROW_Z.map((rz, rIdx) =>
        COFFER_COL_SPECS.map((col, cIdx) => (
          <mesh
            key={`${rIdx}-${cIdx}`}
            position={[col.x, CEILING_PANEL_Y, rz]}
            rotation-x={Math.PI / 2}
            raycast={NOOP_RAYCAST}
          >
            <planeGeometry args={[col.w - 0.5, COFFER_ROW_DEPTH - 0.5]} />
            <meshStandardMaterial
              map={cofferPanelMap}
              normalMap={cofferNormalMap}
              normalScale={[0.75, 0.75]}
              color="#fffcf7"
              emissive="#ffefd1"
              emissiveIntensity={0.34}
              roughness={0.78}
              metalness={0.04}
              wireframe={wireframe}
            />
          </mesh>
        )),
      )}

      {/* Primary Longitudinal Neoclassical Plaster Beams */}
      {LONGITUDINAL_BEAM_X.map((bx, idx) => (
        <mesh
          key={`lbeam-${idx}`}
          position={[bx, CEILING_BEAM_BOTTOM_Y + CEILING_BEAM_H / 2, -5.4]}
          receiveShadow
          raycast={NOOP_RAYCAST}
        >
          <boxGeometry args={[1.15, CEILING_BEAM_H, 83.0]} />
          <meshStandardMaterial
            color="#f2e8d7"
            emissive="#f5e3c2"
            emissiveIntensity={0.14}
            roughness={0.74}
            metalness={0.02}
            wireframe={wireframe}
          />
        </mesh>
      ))}

      {/* Primary Transverse Neoclassical Plaster Beams */}
      {TRANSVERSE_BEAM_Z.map((bz, idx) => (
        <mesh
          key={`tbeam-${idx}`}
          position={[0, CEILING_BEAM_BOTTOM_Y + CEILING_BEAM_H / 2, bz]}
          receiveShadow
          raycast={NOOP_RAYCAST}
        >
          <boxGeometry args={[54.8, CEILING_BEAM_H, 1.1]} />
          <meshStandardMaterial
            color="#f2e8d7"
            emissive="#f5e3c2"
            emissiveIntensity={0.14}
            roughness={0.74}
            metalness={0.02}
            wireframe={wireframe}
          />
        </mesh>
      ))}

      {/* Stepped Tier-2 Coffer Recessed Plaster Lips (Instanced) */}
      <instancedMesh
        ref={stepFrameRef}
        args={[unitBoxGeo, undefined, stepTransforms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#f5ede0"
          emissive="#ffe7ba"
          emissiveIntensity={0.28}
          roughness={0.72}
          metalness={0.02}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Champagne-Gold Coffer Soffit Moldings (Instanced) */}
      <instancedMesh
        ref={goldTrimRef}
        args={[unitBoxGeo, undefined, goldTransforms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e2be70"
          metalness={0.94}
          roughness={0.84}
          roughnessMap={metalRoughnessMap}
          normalMap={metalNormalMap}
          normalScale={[0.25, 0.25]}
          envMapIntensity={1.55}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Warm Indirect Recessed Cove LED Strips inside all 18 Coffers (Instanced) */}
      <instancedMesh
        ref={coveLedRef}
        args={[unitBoxGeo, undefined, ledTransforms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#fff4d6"
          emissive="#ffd678"
          emissiveIntensity={1.75}
          roughness={0.25}
          metalness={0.0}
          toneMapped={false}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Front & Rear Ceiling End-Cap Seals */}
      {[35.9, -46.7].map((endZ) => (
        <mesh key={endZ} position={[0, 13.35, endZ]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[55.0, 1.3, 0.22]} />
          <meshStandardMaterial color="#f2e8d7" roughness={0.78} wireframe={wireframe} />
        </mesh>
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
    whiteAisleRunnerMap,
    whiteAisleRunnerNormalMap,
    whiteAisleRunnerRoughnessMap,
    metalRoughnessMap,
    metalNormalMap,
    cofferCeilingPanelMap,
    cofferCeilingNormalMap,
    neoclassicalWallPanelMap,
    neoclassicalWallNormalMap,
    galleryAlphaLeftMap,
    galleryAlphaRightMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  // Cloned neoclassical wall textures with repeat scaled for the 20m-wide front interior wing walls
  const { frontWallMap, frontWallNormalMap, frontArchSpandrelGeo } = useMemo(() => {
    const fwMap = neoclassicalWallPanelMap.clone();
    fwMap.repeat.set(3, 1);

    const fwNorm = neoclassicalWallNormalMap.clone();
    fwNorm.repeat.set(3, 1);

    // Exact interior spandrel above the central triumphal entrance arch (rx = 7.35, ry = 5.75 at y = 5.4)
    const shape = new THREE.Shape();
    shape.moveTo(-7.35, 5.4);
    shape.absellipse(0, 5.4, 7.35, 5.75, Math.PI, 0, true, 0);
    shape.lineTo(7.35, 12.8);
    shape.lineTo(-7.35, 12.8);
    shape.closePath();
    const spandrelGeo = new THREE.ShapeGeometry(shape, 40);

    return {
      frontWallMap: fwMap,
      frontWallNormalMap: fwNorm,
      frontArchSpandrelGeo: spandrelGeo,
    };
  }, [neoclassicalWallPanelMap, neoclassicalWallNormalMap]);

  useEffect(() => {
    return () => {
      frontWallMap.dispose();
      frontWallNormalMap.dispose();
      frontArchSpandrelGeo.dispose();
    };
  }, [frontWallMap, frontWallNormalMap, frontArchSpandrelGeo]);

  const { guideLine, lineMat } = useMemo(() => {
    const pts = CAMERA_POSITION_CURVE.getPoints(130).map((p) => {
      let floorY = 0.03;
      if (p.z > 53.5) floorY = -1.73;
      else if (p.z > 44.5) floorY = -((p.z - 44.5) / 9.0) * 1.76 + 0.03;
      return new THREE.Vector3(p.x * 0.35, floorY, p.z);
    });
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: "#d9b466",
      transparent: true,
      opacity: 0.12,
    });
    const line = new THREE.Line(geo, mat);
    line.raycast = NOOP_RAYCAST;
    return { guideLine: line, lineMat: mat };
  }, []);

  useEffect(() => {
    lineMat.opacity = wireframe ? 0.95 : 0.08;
  }, [wireframe, lineMat]);

  // Crisp bright daylight-clear architectural glass for the 12 Arched French Gallery Windows
  const galleryGlassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#fffdf8",
        emissive: "#fff8eb",
        emissiveIntensity: 0.18,
        metalness: 0.02,
        roughness: 0.03,
        transparent: true,
        opacity: 0.2,
        envMapIntensity: 1.65,
        depthWrite: false,
      }),
    [],
  );

  const windowFrameMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#fbf8f1",
        roughness: 0.34,
        metalness: 0.04,
      }),
    [],
  );

  const champagneGoldMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#e2be70",
        metalness: 0.95,
        roughness: 0.85,
        roughnessMap: metalRoughnessMap,
        normalMap: metalNormalMap,
        normalScale: new THREE.Vector2(0.25, 0.25),
        envMapIntensity: 1.55,
      }),
    [metalRoughnessMap, metalNormalMap],
  );

  // Split 91.5m marble slab at the palace threshold (z = +35.5) with continuous UVs:
  // - Indoor Ballroom (z = -47.0..+35.5): no outdoor roof/wall sun-shadow blotches darkening banquet tables
  // - Outdoor Upper Terrace (z = +35.5..+44.5): keeps crisp outdoor sunlight shadows from gate, flowers & balusters
  const { ballroomFloorGeo, terraceFloorGeo, marbleFloorMat } = useMemo(() => {
    const vSplit = 9.0 / 91.5;

    const indoorGeo = new THREE.PlaneGeometry(56, 82.5, 1, 1);
    const inUv = indoorGeo.attributes.uv;
    for (let i = 0; i < inUv.count; i++) {
      inUv.setY(i, vSplit + inUv.getY(i) * (1 - vSplit));
    }
    inUv.needsUpdate = true;

    const outdoorGeo = new THREE.PlaneGeometry(56, 9.0, 1, 1);
    const outUv = outdoorGeo.attributes.uv;
    for (let i = 0; i < outUv.count; i++) {
      outUv.setY(i, outUv.getY(i) * vSplit);
    }
    outUv.needsUpdate = true;

    const floorMat = new THREE.MeshStandardMaterial({
      map: carraraMarbleMap,
      normalMap: carraraNormalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: carraraRoughnessMap,
      aoMap: carraraAoMap,
      aoMapIntensity: 0.45,
      color: "#faf6ee",
      roughness: 0.46,
      metalness: 0.03,
      envMapIntensity: 1.2,
    });

    return { ballroomFloorGeo: indoorGeo, terraceFloorGeo: outdoorGeo, marbleFloorMat: floorMat };
  }, [carraraMarbleMap, carraraNormalMap, carraraRoughnessMap, carraraAoMap]);

  useEffect(() => {
    galleryGlassMat.wireframe = wireframe;
    windowFrameMat.wireframe = wireframe;
    champagneGoldMat.wireframe = wireframe;
    marbleFloorMat.wireframe = wireframe;
  }, [galleryGlassMat, windowFrameMat, champagneGoldMat, marbleFloorMat, wireframe]);

  useEffect(() => {
    return () => {
      guideLine.geometry.dispose();
      lineMat.dispose();
      galleryGlassMat.dispose();
      windowFrameMat.dispose();
      champagneGoldMat.dispose();
      ballroomFloorGeo.dispose();
      terraceFloorGeo.dispose();
      marbleFloorMat.dispose();
    };
  }, [
    guideLine,
    lineMat,
    galleryGlassMat,
    windowFrameMat,
    champagneGoldMat,
    ballroomFloorGeo,
    terraceFloorGeo,
    marbleFloorMat,
  ]);

  return (
    <group>
      {/* Grand Neo-Classical European Royal Palace & Castle Exterior (UNCHANGED) */}
      <PalaceExteriorFacade wireframe={wireframe} />

      {/* Indoor Ballroom Warm Cream Italian Calacatta Marble Floor (evenly sunlit, zero dark roof shadows) */}
      <mesh
        geometry={ballroomFloorGeo}
        material={marbleFloorMat}
        rotation-x={-Math.PI / 2}
        position={[0, 0, -5.75]}
        raycast={NOOP_RAYCAST}
      />

      {/* Outdoor Upper Entrance Terrace Warm Cream Marble Floor (keeps crisp outdoor shadows) */}
      <mesh
        geometry={terraceFloorGeo}
        material={marbleFloorMat}
        rotation-x={-Math.PI / 2}
        position={[0, 0, 40.0]}
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* Wide 6.8m Center Satin-Sapphire Ceremony Runway (consistent non-glare satin finish across all angles & FPS!) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.009, 1.5]} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[6.8, 86, 1, 1]} />
        <meshStandardMaterial
          map={whiteAisleRunnerMap}
          normalMap={whiteAisleRunnerNormalMap}
          normalScale={[0.08, 0.08]}
          roughnessMap={whiteAisleRunnerRoughnessMap}
          color="#86a2c2"
          roughness={0.82}
          metalness={0.02}
          envMapIntensity={0.38}
          wireframe={wireframe}
        />
      </mesh>

      {/* Pearl-Ice Satin & Brushed Champagne-Gold Inlay Borders along the 6.8m Mirror Runway */}
      {[-3.44, 3.44].map((x, idx) => {
        const inward = x < 0 ? 1 : -1;
        return (
          <group key={idx}>
            {/* Satin pearl-ice border strip framing the ceremony runway */}
            <mesh rotation-x={-Math.PI / 2} position={[x, 0.013, 1.5]} raycast={NOOP_RAYCAST}>
              <planeGeometry args={[0.14, 86]} />
              <meshStandardMaterial
                color="#dce5f0"
                roughness={0.42}
                metalness={0.04}
                envMapIntensity={0.65}
              />
            </mesh>
            {/* Inner Champagne Gold metallic pinstripe */}
            <mesh
              rotation-x={-Math.PI / 2}
              position={[x + inward * 0.085, 0.014, 1.5]}
              raycast={NOOP_RAYCAST}
              material={champagneGoldMat}
            >
              <planeGeometry args={[0.052, 86]} />
            </mesh>
            {/* Outer Champagne Gold metallic hairline */}
            <mesh
              rotation-x={-Math.PI / 2}
              position={[x - inward * 0.082, 0.014, 1.5]}
              raycast={NOOP_RAYCAST}
              material={champagneGoldMat}
            >
              <planeGeometry args={[0.032, 86]} />
            </mesh>
          </group>
        );
      })}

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
            {/* Warm Ivory Neoclassical Wainscoting Wall with Arched Window Cutouts */}
            <mesh
              position={[xSide, 6.4, -5.5]}
              rotation-y={xSide < 0 ? Math.PI / 2 : -Math.PI / 2}
              receiveShadow
              raycast={NOOP_RAYCAST}
            >
              <planeGeometry args={[83.0, 12.8]} />
              <meshStandardMaterial
                map={neoclassicalWallPanelMap}
                normalMap={neoclassicalWallNormalMap}
                normalScale={[0.6, 0.6]}
                alphaMap={wallAlphaMap}
                alphaTest={0.5}
                side={THREE.DoubleSide}
                color="#f8f2e7"
                roughness={0.62}
                metalness={0.02}
                wireframe={wireframe}
              />
            </mesh>

            {/* Interior Sculpted Warm-Ivory Cornice Band + Gilded Frieze Trim */}
            <mesh position={[xSide + inwardSign * 0.24, 12.52, -5.5]} receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.52, 0.46, 83.0]} />
              <meshStandardMaterial color="#f2e8d6" roughness={0.68} wireframe={wireframe} />
            </mesh>
            <mesh
              position={[xSide + inwardSign * 0.5, 12.32, -5.5]}
              raycast={NOOP_RAYCAST}
              material={champagneGoldMat}
            >
              <boxGeometry args={[0.06, 0.1, 83.0]} />
            </mesh>

            {/* 12 Tall Arched French Windows (exact cutout match: w=8.24, sill=1.45, spring=9.55, ry=2.75) */}
            {SIDE_BAY_Z.map((bz) => (
              <group
                key={bz}
                position={[xSide + inwardSign * 0.08, 5.5, bz]}
                rotation-y={xSide < 0 ? Math.PI / 2 : -Math.PI / 2}
              >
                {/* Clear Bright Daylight Glass Panes (lower rectangle + elliptical arched fanlight) */}
                <mesh raycast={NOOP_RAYCAST} material={galleryGlassMat}>
                  <planeGeometry args={[8.24, 8.1]} />
                </mesh>
                <mesh
                  position={[0, 4.05, 0.01]}
                  scale={[1, 2.75 / 4.12, 1]}
                  raycast={NOOP_RAYCAST}
                  material={galleryGlassMat}
                >
                  <circleGeometry args={[4.12, 32, 0, Math.PI]} />
                </mesh>

                {/* 3D White Arch Window Surround: Jambs, Sill, Transom & Elliptical Archivolt */}
                {[-4.14, 4.14].map((jx, jIdx) => (
                  <mesh
                    key={`jamb-${jIdx}`}
                    position={[jx, 0, 0.06]}
                    receiveShadow
                    raycast={NOOP_RAYCAST}
                    material={windowFrameMat}
                  >
                    <boxGeometry args={[0.2, 8.2, 0.22]} />
                  </mesh>
                ))}
                <mesh
                  position={[0, -4.08, 0.12]}
                  receiveShadow
                  raycast={NOOP_RAYCAST}
                  material={windowFrameMat}
                >
                  <boxGeometry args={[8.65, 0.22, 0.34]} />
                </mesh>
                <mesh
                  position={[0, 4.05, 0.06]}
                  scale={[1, 2.78 / 4.16, 1]}
                  raycast={NOOP_RAYCAST}
                  material={windowFrameMat}
                >
                  <torusGeometry args={[4.16, 0.14, 10, 36, Math.PI]} />
                </mesh>
                {/* Thin Champagne-Gold Outer Arch Accent Molding */}
                <mesh
                  position={[0, 4.05, 0.12]}
                  scale={[1, 2.94 / 4.32, 1]}
                  raycast={NOOP_RAYCAST}
                  material={champagneGoldMat}
                >
                  <torusGeometry args={[4.32, 0.045, 8, 36, Math.PI]} />
                </mesh>

                {/* Crisp 3D French Grid Mullions */}
                {[-2.06, 0, 2.06].map((mx) => (
                  <mesh
                    key={`vm-${mx}`}
                    position={[mx, 0, 0.04]}
                    raycast={NOOP_RAYCAST}
                    material={windowFrameMat}
                  >
                    <boxGeometry args={[0.1, 8.1, 0.09]} />
                  </mesh>
                ))}
                {[-2.0, 0.0, 2.0, 4.04].map((my) => (
                  <mesh
                    key={`hm-${my}`}
                    position={[0, my, 0.04]}
                    raycast={NOOP_RAYCAST}
                    material={windowFrameMat}
                  >
                    <boxGeometry args={[8.24, my > 3.9 ? 0.14 : 0.09, 0.09]} />
                  </mesh>
                ))}

                {/* Semicircular Arched Fanlight Radial Spokes + Inner Concentric Ring */}
                <group position={[0, 4.05, 0.05]} scale={[1, 2.75 / 4.12, 1]}>
                  <mesh raycast={NOOP_RAYCAST} material={windowFrameMat}>
                    <torusGeometry args={[2.05, 0.065, 8, 28, Math.PI]} />
                  </mesh>
                  {[-Math.PI / 3, 0, Math.PI / 3].map((ang, spIdx) => (
                    <mesh
                      key={`sp-${spIdx}`}
                      position={[Math.sin(ang) * 2.05, Math.cos(ang) * 2.05, 0]}
                      rotation-z={-ang}
                      raycast={NOOP_RAYCAST}
                      material={windowFrameMat}
                    >
                      <boxGeometry args={[0.085, 4.08, 0.08]} />
                    </mesh>
                  ))}
                </group>

                {/* Flanking Interior Corinthian Pilaster with Plinth Base & Gilded Capital */}
                <group position={[5.6, 0.85, 0.16]}>
                  <mesh receiveShadow raycast={NOOP_RAYCAST}>
                    <boxGeometry args={[0.78, 12.1, 0.34]} />
                    <meshStandardMaterial
                      map={carraraMarbleMap}
                      normalMap={carraraNormalMap}
                      normalScale={[0.25, 0.25]}
                      roughnessMap={carraraRoughnessMap}
                      color="#f3eadb"
                      roughness={0.78}
                      wireframe={wireframe}
                    />
                  </mesh>
                  {/* Pilaster Plinth Base */}
                  <mesh position={[0, -5.75, 0.06]} receiveShadow raycast={NOOP_RAYCAST}>
                    <boxGeometry args={[0.98, 0.72, 0.44]} />
                    <meshStandardMaterial color="#ece1ce" roughness={0.7} wireframe={wireframe} />
                  </mesh>
                  {/* Pilaster Gilded Capital & Abacus */}
                  <mesh position={[0, 5.72, 0.06]} raycast={NOOP_RAYCAST} material={champagneGoldMat}>
                    <boxGeometry args={[0.96, 0.36, 0.42]} />
                  </mesh>
                  <mesh position={[0, 5.98, 0.08]} raycast={NOOP_RAYCAST}>
                    <boxGeometry args={[1.08, 0.18, 0.48]} />
                    <meshStandardMaterial color="#f5ede0" roughness={0.65} wireframe={wireframe} />
                  </mesh>
                </group>
              </group>
            ))}
          </group>
        );
      })}

      {/* Back Stage Interior Palace Wall (z = -46.8) in Warm Ivory Neoclassical Plaster */}
      <mesh position={[0, 6.4, -46.8]} receiveShadow raycast={NOOP_RAYCAST}>
        <planeGeometry args={[55.0, 12.8]} />
        <meshStandardMaterial
          map={neoclassicalWallPanelMap}
          normalMap={neoclassicalWallNormalMap}
          normalScale={[0.5, 0.5]}
          color="#f8f2e7"
          roughness={0.62}
          wireframe={wireframe}
        />
      </mesh>

      {/* =================================================================== */}
      {/* FRONT ENTRANCE INTERIOR WALL CLADDING, ARCH REVEAL & 4 CORNER PIERS */}
      {/* Ensures 360-degree uniform warm ivory neoclassical walls inside hall */}
      {/* =================================================================== */}
      <group>
        {/* Left & Right Front Interior Wing Walls (z = +35.46, facing -Z into ballroom) */}
        {[-17.35, 17.35].map((wx, wIdx) => (
          <mesh
            key={`front-wing-${wIdx}`}
            position={[wx, 6.4, 35.46]}
            rotation-y={Math.PI}
            receiveShadow
            raycast={NOOP_RAYCAST}
          >
            <planeGeometry args={[20.0, 12.8]} />
            <meshStandardMaterial
              map={frontWallMap}
              normalMap={frontWallNormalMap}
              normalScale={[0.6, 0.6]}
              color="#f8f2e7"
              roughness={0.62}
              metalness={0.02}
              wireframe={wireframe}
            />
          </mesh>
        ))}

        {/* Interior Spandrel Wall Above the Central Triumphal Entrance Arch */}
        <mesh
          geometry={frontArchSpandrelGeo}
          position={[0, 0, 35.46]}
          rotation-y={Math.PI}
          receiveShadow
          raycast={NOOP_RAYCAST}
        >
          <meshStandardMaterial color="#f6efe2" roughness={0.62} metalness={0.02} wireframe={wireframe} />
        </mesh>

        {/* Interior Front Top Cornice & Gilded Frieze Trim */}
        <mesh position={[0, 12.52, 35.22]} receiveShadow raycast={NOOP_RAYCAST}>
          <boxGeometry args={[54.8, 0.46, 0.52]} />
          <meshStandardMaterial color="#f2e8d6" roughness={0.68} wireframe={wireframe} />
        </mesh>
        <mesh position={[0, 12.32, 34.96]} raycast={NOOP_RAYCAST} material={champagneGoldMat}>
          <boxGeometry args={[54.8, 0.1, 0.06]} />
        </mesh>

        {/* Interior Sculpted Ivory & Champagne-Gold Entrance Arch Moulding */}
        <mesh
          position={[0, 5.4, 35.42]}
          scale={[1, 5.8 / 7.42, 1]}
          raycast={NOOP_RAYCAST}
          material={windowFrameMat}
        >
          <torusGeometry args={[7.42, 0.16, 12, 48, Math.PI]} />
        </mesh>
        <mesh
          position={[0, 5.4, 35.38]}
          scale={[1, 5.68 / 7.28, 1]}
          raycast={NOOP_RAYCAST}
          material={champagneGoldMat}
        >
          <torusGeometry args={[7.28, 0.055, 10, 48, Math.PI]} />
        </mesh>

        {/* Smooth Warm-Ivory Arch Jamb Reveals, Plinths & Curved Soffit Lining (z = 35.46..37.56) */}
        {[-1, 1].map((side) => (
          <group key={`arch-jamb-${side}`}>
            <mesh
              position={[side * 7.34, 2.7, 36.52]}
              rotation-y={side < 0 ? Math.PI / 2 : -Math.PI / 2}
              receiveShadow
              raycast={NOOP_RAYCAST}
            >
              <planeGeometry args={[2.14, 5.4]} />
              <meshStandardMaterial color="#f5eee0" roughness={0.62} metalness={0.02} wireframe={wireframe} />
            </mesh>
            <mesh position={[side * 7.42, 0.72, 36.52]} receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.24, 1.44, 2.24]} />
              <meshStandardMaterial color="#ece1ce" roughness={0.68} wireframe={wireframe} />
            </mesh>
            <mesh position={[side * 7.42, 5.36, 36.52]} receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.28, 0.3, 2.24]} />
              <meshStandardMaterial color="#f5ede0" roughness={0.6} wireframe={wireframe} />
            </mesh>
          </group>
        ))}
        <mesh
          position={[0, 5.4, 36.52]}
          rotation-x={Math.PI / 2}
          scale={[1, 1, 5.73 / 7.33]}
          raycast={NOOP_RAYCAST}
        >
          <cylinderGeometry args={[7.33, 7.33, 2.14, 48, 1, true, Math.PI / 2, Math.PI]} />
          <meshStandardMaterial
            color="#f5eee0"
            roughness={0.62}
            metalness={0.02}
            side={THREE.BackSide}
            wireframe={wireframe}
          />
        </mesh>

        {/* 4 Neoclassical Interior Corner Piers (neatly cladding the 4 protruding exterior corner towers) */}
        {[
          { x: -26.62, z: 34.62, d: 1.66 },
          { x: 26.62, z: 34.62, d: 1.66 },
          { x: -26.62, z: -45.28, d: 2.98 },
          { x: 26.62, z: -45.28, d: 2.98 },
        ].map((pier, pIdx) => (
          <group key={`corner-pier-${pIdx}`} position={[pier.x, 0, pier.z]}>
            {/* Warm-ivory neoclassical pier shaft */}
            <mesh position={[0, 6.4, 0]} receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[1.42, 12.6, pier.d]} />
              <meshStandardMaterial color="#f5eee0" roughness={0.64} metalness={0.02} wireframe={wireframe} />
            </mesh>
            {/* Matching wainscoting plinth base */}
            <mesh position={[0, 0.86, 0]} receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[1.5, 1.72, pier.d + 0.08]} />
              <meshStandardMaterial color="#ece1ce" roughness={0.7} wireframe={wireframe} />
            </mesh>
            {/* Chair-rail gold accent band */}
            <mesh position={[0, 1.74, 0]} raycast={NOOP_RAYCAST} material={champagneGoldMat}>
              <boxGeometry args={[1.52, 0.07, pier.d + 0.1]} />
            </mesh>
            {/* Gilded capital collar & upper cornice abacus */}
            <mesh position={[0, 12.22, 0]} raycast={NOOP_RAYCAST} material={champagneGoldMat}>
              <boxGeometry args={[1.52, 0.24, pier.d + 0.1]} />
            </mesh>
            <mesh position={[0, 12.52, 0]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[1.58, 0.4, pier.d + 0.16]} />
              <meshStandardMaterial color="#f2e8d6" roughness={0.66} wireframe={wireframe} />
            </mesh>
          </group>
        ))}
      </group>

      {/* =================================================================== */}
      {/* NEOCLASSICAL COFFERED CEILING WITH WARM INDIRECT LED COVE LIGHTING  */}
      {/* =================================================================== */}
      <NeoclassicalCofferedCeiling
        wireframe={wireframe}
        cofferPanelMap={cofferCeilingPanelMap}
        cofferNormalMap={cofferCeilingNormalMap}
        metalRoughnessMap={metalRoughnessMap}
        metalNormalMap={metalNormalMap}
      />
    </group>
  );
}
