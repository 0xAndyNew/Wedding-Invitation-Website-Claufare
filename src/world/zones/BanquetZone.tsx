"use client";

import { useEffect, useMemo, useRef } from "react";
import { useTexture } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { BANQUET_TABLES, FEAST_COURSES } from "@/data/weddingData";
import type { BanquetTableMeta, FeastCourse } from "@/types/wedding";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import { CrystalChandelierRig } from "@/world/CrystalChandelierRig";
import {
  type FloralPlacement,
  LushCeilingCloudBatch,
  LushFloralBatch,
} from "@/world/materials/LushFloralBatch";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface ZoneProps {
  wireframe: boolean;
}

const CLOUD_CLUSTER_POSITIONS: [number, number, number][] = [
  [-20.0, 9.7, 29.5], [-10.5, 10.0, 29.5], [0, 10.3, 29.5], [10.5, 10.0, 29.5], [20.0, 9.7, 29.5],
  [-18.5, 9.8, 21.0], [-9.2, 10.1, 21.0],  [0, 10.4, 21.0], [9.2, 10.1, 21.0],  [18.5, 9.8, 21.0],
  [-18.5, 9.7, 11.5], [-9.2, 10.2, 11.5],  [0, 10.5, 11.5], [9.2, 10.2, 11.5],  [18.5, 9.7, 11.5],
  [-18.5, 9.8, 2.0],  [-9.2, 10.1, 2.0],   [9.2, 10.1, 2.0],   [18.5, 9.8, 2.0],
  [-17.0, 9.8, -8.5], [-8.5, 10.1, -8.5],  [0, 10.3, -8.5], [8.5, 10.1, -8.5],  [17.0, 9.8, -8.5],
  [-17.0, 9.8, -19.5],[-8.5, 10.1, -19.5], [0, 10.4, -19.5],[8.5, 10.1, -19.5], [17.0, 9.8, -19.5],
  [-13.5, 9.9, -29.5],[-5.8, 10.1, -29.5], [5.8, 10.1, -29.5],[13.5, 9.9, -29.5],
];

// 10 Grand Sparkling Crystal Chandeliers nestled down the Ballroom Ceiling
const HALL_CHANDELIERS: [number, number, number][] = [
  [0, 10.2, 25.5],
  [-13.6, 10.0, 16.5],
  [13.6, 10.0, 16.5],
  [0, 10.2, 7.0],
  [-13.6, 10.0, -2.5],
  [13.6, 10.0, -2.5],
  [0, 10.2, -13.5],
  [-13.6, 10.0, -21.5],
  [13.6, 10.0, -21.5],
  [0, 10.2, -26.5],
];

const FLORAL_CRYSTAL_PILLARS: [number, number][] = [
  [-10.4, 21.2], [10.4, 21.2],
  [-16.8, 11.8], [16.8, 11.8],
  [-10.4, 2.2],  [10.4, 2.2],
  [-16.8, -7.2], [16.8, -7.2],
  [-10.4, -16.8], [10.4, -16.8],
  [-16.8, -26.2], [16.8, -26.2],
];

const TABLE_COUNT = BANQUET_TABLES.length;
const TOTAL_CHAIRS = TABLE_COUNT * 6;
const TOTAL_SETTINGS = TABLE_COUNT * 8;
const TOTAL_PLATES = TABLE_COUNT * 8;
const PILLAR_COUNT = FLORAL_CRYSTAL_PILLARS.length;

const NOOP_RAYCAST = () => null;

function resolveClickedCourse(localX: number, localZ: number): FeastCourse | null {
  const dist = Math.hypot(localX, localZ);
  if (dist <= 0.25) {
    return FEAST_COURSES.find((c) => c.angleRad < 0) ?? null;
  }
  if (dist >= 0.38 && dist <= 0.88) {
    let hitAngle = Math.atan2(localZ, localX);
    if (hitAngle < 0) hitAngle += Math.PI * 2;
    let bestCourse: FeastCourse | null = null;
    let bestDiff = 0.48;
    for (const c of FEAST_COURSES) {
      if (c.angleRad < 0) continue;
      let diff = Math.abs(hitAngle - c.angleRad);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < bestDiff) {
        bestDiff = diff;
        bestCourse = c;
      }
    }
    return bestCourse;
  }
  return null;
}

export function BanquetZone({ wireframe }: ZoneProps) {
  const dishTextures = useTexture(FEAST_COURSES.map((c) => c.imageUrl));

  useEffect(() => {
    dishTextures.forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
    });
  }, [dishTextures]);

  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    pleatedSilkMap,
    pleatedSilkNormalMap,
    metalRoughnessMap,
    metalNormalMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const tableBodyInstRef = useRef<THREE.InstancedMesh>(null);
  const turntableInstRef = useRef<THREE.InstancedMesh>(null);
  const centerpieceStemInstRef = useRef<THREE.InstancedMesh>(null);
  const floorRingInstRef = useRef<THREE.InstancedMesh>(null);
  const chairSeatInstRef = useRef<THREE.InstancedMesh>(null);
  const chairBackInstRef = useRef<THREE.InstancedMesh>(null);
  const chairBowInstRef = useRef<THREE.InstancedMesh>(null);
  const chargerInstRef = useRef<THREE.InstancedMesh>(null);
  const napkinInstRef = useRef<THREE.InstancedMesh>(null);
  const gobletInstRef = useRef<THREE.InstancedMesh>(null);
  const plateInstRef = useRef<THREE.InstancedMesh>(null);
  const dishCourseRefs = useRef<(THREE.InstancedMesh | null)[]>([]);

  const pillarShaftInstRef = useRef<THREE.InstancedMesh>(null);
  const pillarBaseInstRef = useRef<THREE.InstancedMesh>(null);
  const proxyInstRef = useRef<THREE.InstancedMesh>(null);

  const hoverRingRef = useRef<THREE.Mesh>(null);
  const lastLabelRef = useRef<string | null>(null);
  const lastHoverMsRef = useRef(0);

  const { hallBouquets, ceilingClouds } = useMemo(() => {
    const bouquets: FloralPlacement[] = [];
    BANQUET_TABLES.forEach((t, idx) => {
      const [tx, tz] = t.position;
      bouquets.push({ x: tx, y: 1.56, z: tz, s: 0.48, ry: idx * 0.9 });
    });

    FLORAL_CRYSTAL_PILLARS.forEach(([px, pz], idx) => {
      bouquets.push({ x: px, y: 0.55, z: pz, s: 0.85, ry: idx * 0.7 });
      bouquets.push({ x: px, y: 5.05, z: pz, s: 1.05, ry: idx * 1.3 });
    });

    const clouds: FloralPlacement[] = CLOUD_CLUSTER_POSITIONS.map(([cx, cy, cz], idx) => ({
      x: cx,
      y: cy,
      z: cz,
      s: 1.15,
      ry: idx * 0.85,
    }));

    return { hallBouquets: bouquets, ceilingClouds: clouds };
  }, []);

  const geo = useMemo(() => {
    const ring = new THREE.RingGeometry(1.52, 1.66, 28);
    ring.rotateX(-Math.PI / 2);
    const dishCircle = new THREE.CircleGeometry(0.178, 18);
    dishCircle.rotateX(-Math.PI / 2);

    return {
      tableBody: new THREE.CylinderGeometry(1.48, 1.58, 0.92, 28),
      turntable: new THREE.CylinderGeometry(0.96, 0.96, 0.026, 28),
      centerStem: new THREE.CylinderGeometry(0.055, 0.022, 0.52, 10),
      floorRing: ring,
      chargerPlate: new THREE.CylinderGeometry(0.125, 0.115, 0.014, 12),
      napkin: new THREE.BoxGeometry(0.13, 0.018, 0.092),
      goblet: new THREE.CylinderGeometry(0.036, 0.024, 0.135, 10),
      chairSeat: new THREE.CylinderGeometry(0.21, 0.22, 0.5, 12),
      chairBack: new THREE.BoxGeometry(0.38, 0.54, 0.045),
      chairBow: new THREE.BoxGeometry(0.4, 0.15, 0.03),
      plate: new THREE.CylinderGeometry(0.198, 0.172, 0.038, 16),
      dishCircle,
      pillarBase: new THREE.BoxGeometry(0.88, 0.52, 0.88),
      pillarShaft: new THREE.CylinderGeometry(0.14, 0.2, 4.4, 16),
      proxyCollider: new THREE.CylinderGeometry(1.56, 1.56, 1.05, 10),
    };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    let chairIdx = 0;
    let settingIdx = 0;
    let plateIdx = 0;

    BANQUET_TABLES.forEach((table, tIdx) => {
      const [tx, tz] = table.position;

      dummy.position.set(tx, 0.46, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tableBodyInstRef.current?.setMatrixAt(tIdx, dummy.matrix);

      dummy.position.set(tx, 0.935, tz);
      dummy.updateMatrix();
      turntableInstRef.current?.setMatrixAt(tIdx, dummy.matrix);

      dummy.position.set(tx, 1.26, tz);
      dummy.updateMatrix();
      centerpieceStemInstRef.current?.setMatrixAt(tIdx, dummy.matrix);

      dummy.position.set(tx, 0.014, tz);
      dummy.updateMatrix();
      floorRingInstRef.current?.setMatrixAt(tIdx, dummy.matrix);

      dummy.position.set(tx, 0.52, tz);
      dummy.updateMatrix();
      proxyInstRef.current?.setMatrixAt(tIdx, dummy.matrix);

      for (let c = 0; c < 6; c++) {
        const ang = (c * Math.PI) / 3 + 0.52;
        const chX = tx + Math.cos(ang) * 1.88;
        const chZ = tz + Math.sin(ang) * 1.88;
        const rotY = -ang + Math.PI / 2;

        dummy.position.set(chX, 0.25, chZ);
        dummy.rotation.set(0, rotY, 0);
        dummy.updateMatrix();
        chairSeatInstRef.current?.setMatrixAt(chairIdx, dummy.matrix);

        dummy.position.set(chX - Math.sin(rotY) * 0.18, 0.67, chZ - Math.cos(rotY) * 0.18);
        dummy.updateMatrix();
        chairBackInstRef.current?.setMatrixAt(chairIdx, dummy.matrix);

        dummy.position.set(chX - Math.sin(rotY) * 0.215, 0.65, chZ - Math.cos(rotY) * 0.215);
        dummy.updateMatrix();
        chairBowInstRef.current?.setMatrixAt(chairIdx, dummy.matrix);
        chairIdx++;
      }

      for (let s = 0; s < 8; s++) {
        const ang = (s * Math.PI) / 4 + 0.2;
        const px = tx + Math.cos(ang) * 1.22;
        const pz = tz + Math.sin(ang) * 1.22;

        dummy.position.set(px, 0.93, pz);
        dummy.rotation.set(0, -ang, 0);
        dummy.updateMatrix();
        chargerInstRef.current?.setMatrixAt(settingIdx, dummy.matrix);

        dummy.position.set(px, 0.946, pz);
        dummy.updateMatrix();
        napkinInstRef.current?.setMatrixAt(settingIdx, dummy.matrix);

        const gx = tx + Math.cos(ang + 0.16) * 1.09;
        const gz = tz + Math.sin(ang + 0.16) * 1.09;
        dummy.position.set(gx, 0.995, gz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        gobletInstRef.current?.setMatrixAt(settingIdx, dummy.matrix);

        settingIdx++;
      }

      FEAST_COURSES.forEach((course, cIdx) => {
        const isCenter = course.angleRad < 0;
        const dx = isCenter ? 0 : Math.cos(course.angleRad) * 0.64;
        const dz = isCenter ? 0 : Math.sin(course.angleRad) * 0.64;

        dummy.position.set(tx + dx, 0.965, tz + dz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(isCenter ? 1.22 : 1, isCenter ? 2.2 : 1, isCenter ? 1.22 : 1);
        dummy.updateMatrix();
        plateInstRef.current?.setMatrixAt(plateIdx++, dummy.matrix);

        dummy.position.set(tx + dx, isCenter ? 1.012 : 0.986, tz + dz);
        dummy.scale.set(isCenter ? 1.2 : 1, 1, isCenter ? 1.2 : 1);
        dummy.updateMatrix();
        dishCourseRefs.current[cIdx]?.setMatrixAt(tIdx, dummy.matrix);
      });
    });

    FLORAL_CRYSTAL_PILLARS.forEach(([lx, lz], idx) => {
      dummy.position.set(lx, 0.26, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pillarBaseInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lx, 2.7, lz);
      dummy.updateMatrix();
      pillarShaftInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    const allInst = [
      tableBodyInstRef.current,
      turntableInstRef.current,
      centerpieceStemInstRef.current,
      floorRingInstRef.current,
      chairSeatInstRef.current,
      chairBackInstRef.current,
      chairBowInstRef.current,
      chargerInstRef.current,
      napkinInstRef.current,
      gobletInstRef.current,
      plateInstRef.current,
      pillarBaseInstRef.current,
      pillarShaftInstRef.current,
      proxyInstRef.current,
      ...dishCourseRefs.current,
    ];
    allInst.forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, []);

  const updateHoverUi = (e: ThreeEvent<PointerEvent>) => {
    if (liveTourState.isDraggingLook || e.instanceId === undefined) return;
    const now = performance.now();
    if (now - lastHoverMsRef.current < 45) return;
    lastHoverMsRef.current = now;

    const table: BanquetTableMeta | undefined = BANQUET_TABLES[e.instanceId];
    if (!table) return;
    const [tx, tz] = table.position;
    if (hoverRingRef.current) {
      hoverRingRef.current.visible = true;
      hoverRingRef.current.position.set(tx, 0.022, tz);
    }
    const course = resolveClickedCourse(e.point.x - tx, e.point.z - tz);
    const nextLabel = course
      ? `${table.name} • ${course.code}: ${course.name} (Click xem món)`
      : `${table.name} • ${table.guestGroup} (Click xem Mâm Cỗ 8 Món)`;

    if (lastLabelRef.current !== nextLabel) {
      lastLabelRef.current = nextLabel;
      useWeddingStore.getState().setHoveredLabel(nextLabel);
    }
    document.body.style.cursor = "pointer";
  };

  const clearHoverUi = () => {
    if (hoverRingRef.current) {
      hoverRingRef.current.visible = false;
    }
    if (lastLabelRef.current !== null) {
      lastLabelRef.current = null;
      useWeddingStore.getState().setHoveredLabel(null);
    }
    document.body.style.cursor = "grab";
  };

  const handleTableClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || liveTourState.isDraggingLook || e.instanceId === undefined) return;
    const table = BANQUET_TABLES[e.instanceId];
    if (!table) return;
    e.stopPropagation();
    const store = useWeddingStore.getState();
    playClickChime(store.soundEnabled);

    const [tx, tz] = table.position;
    const fullTableTitle = `${table.name} • ${table.guestGroup}`;
    const standOffset = table.side === "left" ? 3.5 : -3.5;
    const cameraStandPos: [number, number, number] = [tx + standOffset, 2.45, tz + 3.4];

    const course = resolveClickedCourse(e.point.x - tx, e.point.z - tz);
    if (course) {
      store.openHotspotModal(
        { kind: "feast_dish", dishId: course.id, tableName: fullTableTitle },
        { standPos: cameraStandPos, lookAt: [tx, 0.96, tz] },
      );
    } else {
      store.openHotspotModal(
        { kind: "feast_menu", tableName: fullTableTitle },
        { standPos: cameraStandPos, lookAt: [tx, 0.96, tz] },
      );
    }
  };

  const vipLeft = BANQUET_TABLES[0];
  const vipRight = BANQUET_TABLES[1];

  return (
    <group>
      {/* 36 Pleated Damask Silk Banquet Tables */}
      <instancedMesh
        ref={tableBodyInstRef}
        args={[geo.tableBody, undefined, TABLE_COUNT]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          map={pleatedSilkMap}
          normalMap={pleatedSilkNormalMap}
          normalScale={[0.45, 0.45]}
          color="#f4f7fb"
          roughness={0.48}
          sheen={0.5}
          sheenRoughness={0.5}
          sheenColor="#ffffff"
          wireframe={wireframe}
        />
      </instancedMesh>
      {/* Tempered Lazy-Susan Glass Turntables */}
      <instancedMesh
        ref={turntableInstRef}
        args={[geo.turntable, undefined, TABLE_COUNT]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          color="#e4f3fd"
          roughness={0.04}
          metalness={0.0}
          ior={1.52}
          clearcoat={1}
          envMapIntensity={1.45}
        />
      </instancedMesh>
      {/* Brushed Champagne-Silver Trumpet Vase Stems */}
      <instancedMesh
        ref={centerpieceStemInstRef}
        args={[geo.centerStem, undefined, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e6ecf2"
          metalness={0.96}
          roughness={0.85}
          roughnessMap={metalRoughnessMap}
          normalMap={metalNormalMap}
          envMapIntensity={1.4}
        />
      </instancedMesh>
      <instancedMesh
        ref={floorRingInstRef}
        args={[geo.floorRing, undefined, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#dfc07a"
          metalness={0.94}
          roughness={0.92}
          roughnessMap={metalRoughnessMap}
          transparent
          opacity={0.42}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

      {/* 216 Upholstered Satin Banquet Chairs & Pastel-Blue Organza Bows */}
      <instancedMesh
        ref={chairSeatInstRef}
        args={[geo.chairSeat, undefined, TOTAL_CHAIRS]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          map={pleatedSilkMap}
          normalMap={pleatedSilkNormalMap}
          normalScale={[0.35, 0.35]}
          color="#f3f6fa"
          roughness={0.46}
          sheen={0.48}
          sheenColor="#ffffff"
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={chairBackInstRef}
        args={[geo.chairBack, undefined, TOTAL_CHAIRS]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          map={pleatedSilkMap}
          normalMap={pleatedSilkNormalMap}
          normalScale={[0.35, 0.35]}
          color="#f5f8fc"
          roughness={0.44}
          sheen={0.48}
          sheenColor="#ffffff"
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={chairBowInstRef}
        args={[geo.chairBow, undefined, TOTAL_CHAIRS]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          color="#89c2fa"
          roughness={0.34}
          metalness={0.0}
          sheen={0.7}
          sheenRoughness={0.42}
          sheenColor="#e0f2fe"
        />
      </instancedMesh>

      {/* 288 Silver Charger Plates, Linen Napkins, Crystal Goblets & Bone-China Plates */}
      <instancedMesh
        ref={chargerInstRef}
        args={[geo.chargerPlate, undefined, TOTAL_SETTINGS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e8eef4"
          metalness={0.95}
          roughness={0.86}
          roughnessMap={metalRoughnessMap}
          normalMap={metalNormalMap}
          envMapIntensity={1.38}
        />
      </instancedMesh>
      <instancedMesh
        ref={napkinInstRef}
        args={[geo.napkin, undefined, TOTAL_SETTINGS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial color="#8ec3fa" roughness={0.52} sheen={0.55} sheenColor="#dbeafe" />
      </instancedMesh>
      <instancedMesh
        ref={gobletInstRef}
        args={[geo.goblet, undefined, TOTAL_SETTINGS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          color="#eef8ff"
          roughness={0.035}
          metalness={0.0}
          ior={1.54}
          clearcoat={1.0}
          specularIntensity={1.0}
          envMapIntensity={1.65}
          transparent
          opacity={0.52}
        />
      </instancedMesh>
      <instancedMesh
        ref={plateInstRef}
        args={[geo.plate, undefined, TOTAL_PLATES]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial color="#f6f9fc" roughness={0.12} clearcoat={0.92} clearcoatRoughness={0.06} />
      </instancedMesh>

      {FEAST_COURSES.map((course, cIdx) => (
        <instancedMesh
          key={course.id}
          ref={(el) => {
            dishCourseRefs.current[cIdx] = el;
          }}
          args={[geo.dishCircle, undefined, TABLE_COUNT]}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        >
          <meshStandardMaterial map={dishTextures[cIdx]} roughness={0.28} metalness={0.02} />
        </instancedMesh>
      ))}

      {/* 12 Refractive Crystal Floral Pillars */}
      <instancedMesh
        ref={pillarBaseInstRef}
        args={[geo.pillarBase, undefined, PILLAR_COUNT]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          roughnessMap={carraraRoughnessMap}
          color="#f4f1ea"
          roughness={1.0}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={pillarShaftInstRef}
        args={[geo.pillarShaft, undefined, PILLAR_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          color="#e4f3ff"
          metalness={0.04}
          roughness={0.03}
          transparent
          opacity={0.36}
          ior={1.56}
          reflectivity={0.98}
          clearcoat={1.0}
          clearcoatRoughness={0.02}
          specularIntensity={1.0}
          envMapIntensity={1.9}
          depthWrite={false}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* 10 Grand Sparkling Lead-Crystal Ballroom Chandeliers */}
      {HALL_CHANDELIERS.map(([cx, cy, cz], idx) => (
        <group key={idx} position={[cx, cy, cz]}>
          <mesh position={[0, 1.3, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.02, 0.02, 2.6, 8]} />
            <meshStandardMaterial
              color="#e5c278"
              metalness={0.96}
              roughness={0.88}
              roughnessMap={metalRoughnessMap}
              envMapIntensity={1.4}
            />
          </mesh>
          {[
            { r: 1.25, y: 0, h: 0.36 },
            { r: 0.85, y: -0.38, h: 0.32 },
            { r: 0.48, y: -0.74, h: 0.28 },
          ].map((tier, tIdx) => (
            <mesh key={tIdx} position={[0, tier.y, 0]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[tier.r, tier.r * 0.88, tier.h, 20, 1, true]} />
              <meshPhysicalMaterial
                color={tIdx % 2 === 0 ? "#ffffff" : "#eef7ff"}
                emissive="#f4f8ff"
                emissiveIntensity={0.3}
                roughness={0.05}
                metalness={0.0}
                ior={1.56}
                clearcoat={1.0}
                envMapIntensity={1.8}
                transparent
                opacity={0.6}
                side={THREE.DoubleSide}
                wireframe={wireframe}
              />
            </mesh>
          ))}
          <mesh position={[0, -1.04, 0]} raycast={NOOP_RAYCAST}>
            <octahedronGeometry args={[0.22, 0]} />
            <meshPhysicalMaterial
              color="#ffffff"
              emissive="#f4f8ff"
              emissiveIntensity={0.75}
              roughness={0.03}
              ior={1.58}
              clearcoat={1}
              envMapIntensity={2.0}
            />
          </mesh>
        </group>
      ))}

      {/* Sparkling crystal drops on every chandelier + Grand Clear Crystal Chandelier at the hall center */}
      <CrystalChandelierRig chandeliers={HALL_CHANDELIERS} wireframe={wireframe} />

      {/* PBR Lit 36 Table Centerpieces, 12 Pillar Plumes & 34 Ceiling Floral Clouds */}
      <LushFloralBatch items={hallBouquets} wireframe={wireframe} withFairyLights castShadows={false} />
      <LushCeilingCloudBatch items={ceilingClouds} wireframe={wireframe} />

      <mesh ref={hoverRingRef} visible={false} rotation-x={-Math.PI / 2} raycast={NOOP_RAYCAST}>
        <ringGeometry args={[1.5, 1.94, 36]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.9} side={THREE.DoubleSide} />
      </mesh>

      <instancedMesh
        ref={proxyInstRef}
        args={[geo.proxyCollider, undefined, TABLE_COUNT]}
        frustumCulled={false}
        onClick={handleTableClick}
        onPointerMove={(e) => {
          e.stopPropagation();
          updateHoverUi(e);
        }}
        onPointerOut={clearHoverUi}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </instancedMesh>

      <HotspotMarker3D
        position={[vipLeft.position[0], 2.15, vipLeft.position[1]]}
        label="Dãy 18 Bàn Tiệc Cánh Trái"
        badgeText="BÀN NÀO CŨNG CLICK ĐƯỢC"
        accentColor="#0284c7"
        scale={0.98}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "feast_menu", tableName: `${vipLeft.name} • ${vipLeft.guestGroup}` },
            {
              standPos: [vipLeft.position[0] + 3.5, 2.45, vipLeft.position[1] + 3.4],
              lookAt: [vipLeft.position[0], 0.96, vipLeft.position[1]],
            },
          )
        }
      />
      <HotspotMarker3D
        position={[vipRight.position[0], 2.15, vipRight.position[1]]}
        label="Dãy 18 Bàn Tiệc Cánh Phải"
        badgeText="BÀN NÀO CŨNG CLICK ĐƯỢC"
        accentColor="#0284c7"
        scale={0.98}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "feast_menu", tableName: `${vipRight.name} • ${vipRight.guestGroup}` },
            {
              standPos: [vipRight.position[0] - 3.5, 2.45, vipRight.position[1] + 3.4],
              lookAt: [vipRight.position[0], 0.96, vipRight.position[1]],
            },
          )
        }
      />
    </group>
  );
}
