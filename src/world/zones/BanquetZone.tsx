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
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface ZoneProps {
  wireframe: boolean;
}

const CLOUD_CLUSTER_POSITIONS: [number, number, number][] = [
  [-18.0, 9.8, 26.0], [-9.5, 10.1, 26.0], [0, 10.4, 26.0], [9.5, 10.1, 26.0], [18.0, 9.8, 26.0],
  [-18.0, 9.7, 15.0], [-9.5, 10.2, 15.0], [0, 10.5, 15.0], [9.5, 10.2, 15.0], [18.0, 9.7, 15.0],
  [-18.0, 9.8, 4.0],  [-9.5, 10.1, 4.0],  [0, 10.4, 4.0],  [9.5, 10.1, 4.0],  [18.0, 9.8, 4.0],
  [-16.5, 9.8, -8.0], [-8.5, 10.1, -8.0], [8.5, 10.1, -8.0], [16.5, 9.8, -8.0],
  [-16.5, 9.8, -20.0], [-8.5, 10.1, -20.0], [0, 10.4, -20.0], [8.5, 10.1, -20.0], [16.5, 9.8, -20.0],
  [-12.0, 10.0, -30.5], [-5.5, 10.2, -30.5], [5.5, 10.2, -30.5], [12.0, 10.0, -30.5],
];

const SCULPTURAL_LIGHT_TOWERS: [number, number][] = [
  [-10.4, 21.2], [10.4, 21.2],
  [-16.8, 11.8], [16.8, 11.8],
  [-10.4, 2.2],  [10.4, 2.2],
  [-16.8, -7.2], [16.8, -7.2],
  [-10.4, -16.8], [10.4, -16.8],
  [-16.8, -26.2], [16.8, -26.2],
];

const TABLE_COUNT = BANQUET_TABLES.length;                    // 36 tables
const TOTAL_CHAIRS = TABLE_COUNT * 6;                         // 216 chairs
const TOTAL_SETTINGS = TABLE_COUNT * 8;                       // 288 place settings & crystal goblets
const TOTAL_PLATES = TABLE_COUNT * 8;                         // 288 porcelain plates
const TOTAL_TABLE_FLORALS = TABLE_COUNT * 6;                  // 216 delicate floral wreath accents
const CLOUD_WHITE_COUNT = CLOUD_CLUSTER_POSITIONS.length;     // 28
const CLOUD_BLUE_COUNT = CLOUD_CLUSTER_POSITIONS.length * 2;  // 56
const CLOUD_CRYSTAL_STRANDS = CLOUD_CLUSTER_POSITIONS.length * 3; // 84 hanging crystal strands
const TOWER_COUNT = SCULPTURAL_LIGHT_TOWERS.length;           // 12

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
  const {
    hydrangeaBlueMap,
    whiteRoseBabyMap,
    floralBumpMap,
    pleatedSilkMap,
    pleatedSilkBumpMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const tableBodyInstRef = useRef<THREE.InstancedMesh>(null);
  const turntableInstRef = useRef<THREE.InstancedMesh>(null);
  const floorRingInstRef = useRef<THREE.InstancedMesh>(null);
  const chairSeatInstRef = useRef<THREE.InstancedMesh>(null);
  const chairBackInstRef = useRef<THREE.InstancedMesh>(null);
  const chairBowInstRef = useRef<THREE.InstancedMesh>(null);
  const chargerInstRef = useRef<THREE.InstancedMesh>(null);
  const napkinInstRef = useRef<THREE.InstancedMesh>(null);
  const gobletInstRef = useRef<THREE.InstancedMesh>(null);
  const plateInstRef = useRef<THREE.InstancedMesh>(null);
  const tableFloralInstRef = useRef<THREE.InstancedMesh>(null);
  const dishCourseRefs = useRef<(THREE.InstancedMesh | null)[]>([]);

  const cloudWhiteInstRef = useRef<THREE.InstancedMesh>(null);
  const cloudBlueInstRef = useRef<THREE.InstancedMesh>(null);
  const cloudCrystalInstRef = useRef<THREE.InstancedMesh>(null);
  const towerMoundInstRef = useRef<THREE.InstancedMesh>(null);
  const towerWireInstRef = useRef<THREE.InstancedMesh>(null);
  const towerCoreInstRef = useRef<THREE.InstancedMesh>(null);
  const proxyInstRef = useRef<THREE.InstancedMesh>(null);

  const hoverRingRef = useRef<THREE.Mesh>(null);
  const lastLabelRef = useRef<string | null>(null);
  const lastHoverMsRef = useRef(0);

  const geo = useMemo(() => {
    const ring = new THREE.RingGeometry(1.52, 1.66, 28);
    ring.rotateX(-Math.PI / 2);
    const dishCircle = new THREE.CircleGeometry(0.178, 18);
    dishCircle.rotateX(-Math.PI / 2);

    return {
      tableBody: new THREE.CylinderGeometry(1.48, 1.58, 0.92, 28),
      turntable: new THREE.CylinderGeometry(0.96, 0.96, 0.026, 28),
      floorRing: ring,
      chargerPlate: new THREE.CylinderGeometry(0.125, 0.115, 0.014, 12),
      napkin: new THREE.BoxGeometry(0.13, 0.018, 0.092),
      goblet: new THREE.CylinderGeometry(0.036, 0.024, 0.135, 8),
      chairSeat: new THREE.CylinderGeometry(0.21, 0.22, 0.5, 12),
      chairBack: new THREE.BoxGeometry(0.38, 0.54, 0.045),
      chairBow: new THREE.BoxGeometry(0.4, 0.15, 0.03),
      plate: new THREE.CylinderGeometry(0.198, 0.172, 0.038, 16),
      tableFloral: new THREE.SphereGeometry(0.085, 8, 8),
      dishCircle,
      cloudMain: new THREE.SphereGeometry(1.38, 14, 12),
      cloudSub: new THREE.SphereGeometry(0.96, 12, 10),
      crystalStrand: new THREE.CylinderGeometry(0.012, 0.026, 1.55, 6),
      towerMound: new THREE.SphereGeometry(0.88, 12, 10),
      towerWire: new THREE.CylinderGeometry(0.2, 0.52, 9.2, 10, 2, true),
      towerCore: new THREE.CylinderGeometry(0.08, 0.18, 4.8, 8),
      proxyCollider: new THREE.CylinderGeometry(1.56, 1.56, 1.05, 10),
    };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    let chairIdx = 0;
    let settingIdx = 0;
    let plateIdx = 0;
    let tFloralIdx = 0;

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

      dummy.position.set(tx, 0.014, tz);
      dummy.updateMatrix();
      floorRingInstRef.current?.setMatrixAt(tIdx, dummy.matrix);

      dummy.position.set(tx, 0.52, tz);
      dummy.updateMatrix();
      proxyInstRef.current?.setMatrixAt(tIdx, dummy.matrix);

      // 6 Hydrangea floral wreath accents encircling the center hotpot
      for (let f = 0; f < 6; f++) {
        const fa = (f * Math.PI) / 3;
        dummy.position.set(tx + Math.cos(fa) * 0.31, 0.965, tz + Math.sin(fa) * 0.31);
        dummy.scale.set(1, 0.72, 1);
        dummy.updateMatrix();
        tableFloralInstRef.current?.setMatrixAt(tFloralIdx++, dummy.matrix);
      }
      dummy.scale.set(1, 1, 1);

      // 6 Silk-covered chairs with Pastel Baby-Blue satin sash bows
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

      // 8 Place settings + Crystal Wine Goblets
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

      // 8 Porcelain dishes + 8 Gourmet Course Textures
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

    // 28 Lush Textured Baby's Breath & Hydrangea Ceiling Clouds + 84 Hanging Crystal Strands
    let strandIdx = 0;
    CLOUD_CLUSTER_POSITIONS.forEach(([cx, cy, cz], idx) => {
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.scale.set(1.08, 0.66, 1.04);
      dummy.updateMatrix();
      cloudWhiteInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(cx + 1.08, cy - 0.18, cz + 0.34);
      dummy.scale.set(1, 0.68, 1);
      dummy.updateMatrix();
      cloudBlueInstRef.current?.setMatrixAt(idx * 2, dummy.matrix);

      dummy.position.set(cx - 1.02, cy - 0.15, cz - 0.3);
      dummy.updateMatrix();
      cloudBlueInstRef.current?.setMatrixAt(idx * 2 + 1, dummy.matrix);

      [-0.75, 0, 0.75].forEach((sxOff, sIdx) => {
        dummy.position.set(cx + sxOff, cy - 1.25 - (sIdx === 1 ? 0.25 : 0), cz + (sIdx - 1) * 0.22);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, sIdx === 1 ? 1.22 : 0.9, 1);
        dummy.updateMatrix();
        cloudCrystalInstRef.current?.setMatrixAt(strandIdx++, dummy.matrix);
      });
    });

    // 12 Sculptural Crystal Light Towers with Hydrangea Base Mounds
    SCULPTURAL_LIGHT_TOWERS.forEach(([lx, lz], idx) => {
      dummy.position.set(lx, 0.42, lz);
      dummy.rotation.set(0, idx * 0.5, 0);
      dummy.scale.set(1.05, 0.72, 1.05);
      dummy.updateMatrix();
      towerMoundInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lx, 4.9, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      towerWireInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lx, 2.8, lz);
      dummy.updateMatrix();
      towerCoreInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    const allInst = [
      tableBodyInstRef.current,
      turntableInstRef.current,
      floorRingInstRef.current,
      chairSeatInstRef.current,
      chairBackInstRef.current,
      chairBowInstRef.current,
      chargerInstRef.current,
      napkinInstRef.current,
      gobletInstRef.current,
      plateInstRef.current,
      tableFloralInstRef.current,
      cloudWhiteInstRef.current,
      cloudBlueInstRef.current,
      cloudCrystalInstRef.current,
      towerMoundInstRef.current,
      towerWireInstRef.current,
      towerCoreInstRef.current,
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
      {/* Pleated Satin Silk Banquet Tablecloths & Tempered Sky-Glass Turntables */}
      <instancedMesh
        ref={tableBodyInstRef}
        args={[geo.tableBody, undefined, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={pleatedSilkMap}
          bumpMap={pleatedSilkBumpMap}
          bumpScale={0.025}
          color="#ffffff"
          roughness={0.36}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={turntableInstRef}
        args={[geo.turntable, undefined, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial color="#dff2fe" roughness={0.08} metalness={0.1} clearcoat={1} />
      </instancedMesh>
      <instancedMesh
        ref={floorRingInstRef}
        args={[geo.floorRing, undefined, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshBasicMaterial color="#bae6fd" transparent opacity={0.48} side={THREE.DoubleSide} />
      </instancedMesh>

      {/* 216 Pleated White Silk Chairs with Pastel Baby-Blue Satin Bows */}
      <instancedMesh
        ref={chairSeatInstRef}
        args={[geo.chairSeat, undefined, TOTAL_CHAIRS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial map={pleatedSilkMap} color="#f8fafc" roughness={0.38} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh
        ref={chairBackInstRef}
        args={[geo.chairBack, undefined, TOTAL_CHAIRS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial map={pleatedSilkMap} color="#ffffff" roughness={0.36} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh
        ref={chairBowInstRef}
        args={[geo.chairBow, undefined, TOTAL_CHAIRS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#93c5fd" roughness={0.32} metalness={0.12} />
      </instancedMesh>

      {/* 288 Place Settings + Crystal Wine Goblets + Porcelain Dishes + Hydrangea Wreaths */}
      <instancedMesh
        ref={chargerInstRef}
        args={[geo.chargerPlate, undefined, TOTAL_SETTINGS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#f8fafc" roughness={0.15} metalness={0.25} />
      </instancedMesh>
      <instancedMesh
        ref={napkinInstRef}
        args={[geo.napkin, undefined, TOTAL_SETTINGS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#93c5fd" roughness={0.42} />
      </instancedMesh>
      <instancedMesh
        ref={gobletInstRef}
        args={[geo.goblet, undefined, TOTAL_SETTINGS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e0f2fe"
          roughness={0.08}
          metalness={0.25}
          transparent
          opacity={0.7}
        />
      </instancedMesh>
      <instancedMesh
        ref={plateInstRef}
        args={[geo.plate, undefined, TOTAL_PLATES]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial color="#ffffff" roughness={0.14} clearcoat={0.9} />
      </instancedMesh>
      <instancedMesh
        ref={tableFloralInstRef}
        args={[geo.tableFloral, undefined, TOTAL_TABLE_FLORALS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial map={hydrangeaBlueMap} color="#e0f2fe" roughness={0.55} />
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
          <meshBasicMaterial map={dishTextures[cIdx]} />
        </instancedMesh>
      ))}

      {/* Textured Baby's Breath & Hydrangea Ceiling Clouds + Sparkling Crystal Strands */}
      <instancedMesh
        ref={cloudWhiteInstRef}
        args={[geo.cloudMain, undefined, CLOUD_WHITE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={whiteRoseBabyMap}
          bumpMap={floralBumpMap}
          bumpScale={0.045}
          color="#ffffff"
          roughness={0.58}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={cloudBlueInstRef}
        args={[geo.cloudSub, undefined, CLOUD_BLUE_COUNT]}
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
        ref={cloudCrystalInstRef}
        args={[geo.crystalStrand, undefined, CLOUD_CRYSTAL_STRANDS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.68} />
      </instancedMesh>

      {/* 12 Sculptural Crystal Light Towers */}
      <instancedMesh
        ref={towerMoundInstRef}
        args={[geo.towerMound, undefined, TOWER_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={hydrangeaBlueMap}
          bumpMap={floralBumpMap}
          bumpScale={0.04}
          color="#e4f4ff"
          roughness={0.55}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={towerWireInstRef}
        args={[geo.towerWire, undefined, TOWER_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#ffffff" emissive="#bae6fd" emissiveIntensity={0.42} wireframe />
      </instancedMesh>
      <instancedMesh
        ref={towerCoreInstRef}
        args={[geo.towerCore, undefined, TOWER_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshBasicMaterial color="#f0f9ff" />
      </instancedMesh>

      {/* Active Table Highlight Ring */}
      <mesh ref={hoverRingRef} visible={false} rotation-x={-Math.PI / 2} raycast={NOOP_RAYCAST}>
        <ringGeometry args={[1.5, 1.94, 36]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.9} side={THREE.DoubleSide} />
      </mesh>

      {/* Single Batched InstancedMesh Proxy Collider for ALL 36 Banquet Tables */}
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
        position={[vipLeft.position[0], 1.74, vipLeft.position[1]]}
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
        position={[vipRight.position[0], 1.74, vipRight.position[1]]}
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
