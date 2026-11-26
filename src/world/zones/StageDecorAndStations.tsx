"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playCelebrationChime, playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import { type FloralPlacement, LushFloralBatch } from "@/world/materials/LushFloralBatch";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

const STAGE_DECK_Y = 1.36;
const NOOP_RAYCAST = () => null;

const ARCH_BAYS = [
  { x: -22.6, w: 3.8, h: 6.4 },
  { x: -17.6, w: 5.8, h: 7.5 },
  { x: -12.0, w: 4.4, h: 7.9 },
  { x: -6.8, w: 4.8, h: 8.6 },
  { x: 0, w: 8.2, h: 9.2 },
  { x: 6.8, w: 4.8, h: 8.6 },
  { x: 12.0, w: 4.4, h: 7.9 },
  { x: 17.6, w: 5.8, h: 7.5 },
  { x: 22.6, w: 3.8, h: 6.4 },
];

interface StageDecorAndStationsProps {
  wireframe: boolean;
  pianoPulse: number;
}

interface StepCandleSpec {
  x: number;
  y: number;
  z: number;
  standH: number;
  waxH: number;
  glassH: number;
}

function hash01(i: number, salt: number) {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * Tall Symmetric White & Pastel-Blue Wisteria/Blossom Trees framing both outer corners of the 48m stage.
 * Uses InstancedMesh for blossoms & draping pastel-blue wisteria strands so FPS stays ultra-smooth.
 */
function StageCornerBlossomTrees({ wireframe }: { wireframe: boolean }) {
  const blossomInstRef = useRef<THREE.InstancedMesh>(null);
  const wisteriaInstRef = useRef<THREE.InstancedMesh>(null);
  const { carraraMarbleMap, carraraNormalMap, carraraRoughnessMap, metalRoughnessMap, metalNormalMap } =
    useMemo(() => getWeddingProceduralTextures(), []);

  const { branches, blossoms, wisteriaStrands, geo } = useMemo(() => {
    const branchList: {
      treeX: number;
      pos: [number, number, number];
      rot: [number, number, number];
      rTop: number;
      rBot: number;
      len: number;
    }[] = [];
    const blossomList: { x: number; y: number; z: number; s: number; color: string }[] = [];
    const strandList: { x: number; y: number; z: number; sx: number; sy: number; color: string }[] = [];

    const palette = ["#ffffff", "#f7fbff", "#e2f2ff", "#cde7ff", "#f8f4ec", "#b8ddfc"];

    [-22.6, 22.6].forEach((treeX, tIdx) => {
      const inward = treeX < 0 ? 1 : -1;
      const baseY = STAGE_DECK_Y + 0.92;
      const baseZ = 0.6;

      // 6 graceful arching boughs fanning slightly inward to frame the sunlit window & stage
      const boughAngles = [
        { yaw: inward * 0.2, tilt: 0.42, len: 2.85, yOff: 2.55 },
        { yaw: inward * 0.78, tilt: 0.52, len: 2.65, yOff: 2.35 },
        { yaw: inward * -0.55, tilt: 0.48, len: 2.35, yOff: 2.45 },
        { yaw: inward * 1.35, tilt: 0.56, len: 2.4, yOff: 2.2 },
        { yaw: inward * -1.25, tilt: 0.45, len: 2.1, yOff: 2.6 },
        { yaw: inward * 0.12, tilt: 0.24, len: 2.55, yOff: 2.95 },
      ];

      boughAngles.forEach((b, bIdx) => {
        const dx = Math.cos(b.yaw) * Math.sin(b.tilt) * (b.len * 0.5) * inward;
        const dy = Math.cos(b.tilt) * (b.len * 0.5);
        const dz = Math.sin(b.yaw) * Math.sin(b.tilt) * (b.len * 0.5);

        branchList.push({
          treeX,
          pos: [dx, b.yOff + dy, dz],
          rot: [dz * 0.35, 0, -dx * 0.38],
          rTop: 0.045,
          rBot: 0.11,
          len: b.len,
        });

        // Canopy blossom puffs along each bough tip
        const tipX = treeX + dx * 1.95;
        const tipY = baseY + b.yOff + dy * 1.92;
        const tipZ = baseZ + dz * 1.95;

        for (let k = 0; k < 16; k++) {
          const seed = tIdx * 300 + bIdx * 31 + k;
          const a1 = hash01(seed, 1) * Math.PI * 2;
          const rad = 0.28 + hash01(seed, 2) * 1.05;
          const ySpread = (hash01(seed, 3) - 0.35) * 0.85;
          const bx = tipX + Math.cos(a1) * rad;
          const by = tipY + ySpread;
          const bz = tipZ + Math.sin(a1) * rad * 0.85;
          blossomList.push({
            x: bx,
            y: by,
            z: bz,
            s: 0.28 + hash01(seed, 4) * 0.26,
            color: palette[seed % palette.length],
          });

          // Delicate hanging pastel-blue & ivory wisteria strands draping beneath the canopy
          if (k % 3 === 0) {
            const strandLen = 0.65 + hash01(seed, 5) * 0.95;
            strandList.push({
              x: bx,
              y: by - strandLen * 0.55,
              z: bz,
              sx: 0.075 + hash01(seed, 6) * 0.045,
              sy: strandLen,
              color: k % 2 === 0 ? "#d9eeff" : "#fffdf8",
            });
          }
        }
      });

      // Crown cap blossoms
      for (let c = 0; c < 18; c++) {
        const seed = tIdx * 500 + c * 17;
        const a = (c / 18) * Math.PI * 2;
        const r = 0.35 + hash01(seed, 7) * 1.35;
        blossomList.push({
          x: treeX + Math.cos(a) * r + inward * 0.35,
          y: baseY + 4.95 + (hash01(seed, 8) - 0.4) * 0.72,
          z: baseZ + Math.sin(a) * r * 0.8,
          s: 0.34 + hash01(seed, 9) * 0.24,
          color: palette[(seed + 2) % palette.length],
        });
      }
    });

    return {
      branches: branchList,
      blossoms: blossomList,
      wisteriaStrands: strandList,
      geo: {
        blossom: new THREE.IcosahedronGeometry(1, 1),
        strand: new THREE.ConeGeometry(1, 1, 7),
      },
    };
  }, []);

  useEffect(() => {
    return () => {
      geo.blossom.dispose();
      geo.strand.dispose();
    };
  }, [geo]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    blossoms.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(idx * 0.3, idx * 0.5, 0);
      dummy.scale.set(b.s * 1.15, b.s * 0.82, b.s * 1.15);
      dummy.updateMatrix();
      blossomInstRef.current?.setMatrixAt(idx, dummy.matrix);
      blossomInstRef.current?.setColorAt(idx, color.set(b.color));
    });

    wisteriaStrands.forEach((w, idx) => {
      dummy.position.set(w.x, w.y, w.z);
      dummy.rotation.set(Math.PI, idx * 0.6, 0);
      dummy.scale.set(w.sx, w.sy, w.sx);
      dummy.updateMatrix();
      wisteriaInstRef.current?.setMatrixAt(idx, dummy.matrix);
      wisteriaInstRef.current?.setColorAt(idx, color.set(w.color));
    });

    [blossomInstRef.current, wisteriaInstRef.current].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [blossoms, wisteriaStrands]);

  return (
    <group>
      {[-22.6, 22.6].map((tx, tIdx) => (
        <group key={tx} position={[tx, STAGE_DECK_Y, 0.6]}>
          {/* Tall Sculpted Carrara Marble Planter + Champagne-Gold Collar */}
          <mesh position={[0, 0.46, 0]} receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.82, 0.68, 0.92, 24]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              roughnessMap={carraraRoughnessMap}
              color="#f8f4ec"
              roughness={0.78}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, 0.92, 0]} rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[0.82, 0.04, 10, 32]} />
            <meshStandardMaterial
              color="#e2be70"
              metalness={0.95}
              roughness={0.45}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              envMapIntensity={1.55}
            />
          </mesh>

          {/* Sculptural Ivory-Pearl Tree Trunk */}
          <mesh position={[0, 2.35, 0]} receiveShadow raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.14, 0.25, 2.95, 14]} />
            <meshStandardMaterial color="#f0e8dc" roughness={0.62} metalness={0.04} wireframe={wireframe} />
          </mesh>

          {/* Arching Ivory Branches */}
          {branches
            .filter((br) => br.treeX === tx)
            .map((br, bIdx) => (
              <mesh
                key={`${tIdx}-${bIdx}`}
                position={[br.pos[0], br.pos[1] + 0.92, br.pos[2]]}
                rotation={br.rot}
                raycast={NOOP_RAYCAST}
              >
                <cylinderGeometry args={[br.rTop, br.rBot, br.len, 10]} />
                <meshStandardMaterial color="#f2ebe0" roughness={0.58} wireframe={wireframe} />
              </mesh>
            ))}
        </group>
      ))}

      {/* Instanced Soft White & Baby-Blue Blossoms */}
      <instancedMesh
        ref={blossomInstRef}
        args={[geo.blossom, undefined, blossoms.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#ffffff"
          emissive="#dff0ff"
          emissiveIntensity={0.14}
          roughness={0.42}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Instanced Draping Pastel-Blue & Ivory Wisteria Strands */}
      <instancedMesh
        ref={wisteriaInstRef}
        args={[geo.strand, undefined, wisteriaStrands.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#ffffff"
          emissive="#cce8ff"
          emissiveIntensity={0.22}
          roughness={0.35}
          transparent
          opacity={0.92}
          wireframe={wireframe}
        />
      </instancedMesh>
    </group>
  );
}

/**
 * Delicate Fairy-Light LED Curtain draping behind the 9 gold neoclassical arches.
 */
function ArchFairyLightCurtain({ wireframe }: { wireframe: boolean }) {
  const pointsMatRef = useRef<THREE.PointsMaterial>(null);
  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const { pointsGeo, lineGeo } = useMemo(() => {
    const pts: number[] = [];
    const lines: number[] = [];

    ARCH_BAYS.forEach((bay, bIdx) => {
      const isCenter = bIdx === 4;
      const strandCount = isCenter ? 15 : 9;
      const archR = bay.w / 2 - 0.18;
      const archScaleY = isCenter ? 0.62 : 0.78;

      for (let s = 0; s < strandCount; s++) {
        const u = (s + 0.5) / strandCount;
        const localX = -archR + u * archR * 2;
        const normX = Math.max(-0.98, Math.min(0.98, localX / archR));
        const topY = STAGE_DECK_Y + bay.h + Math.sqrt(1 - normX * normX) * archR * archScaleY - 0.08;
        const botY = STAGE_DECK_Y + (isCenter ? 5.8 : 4.9) - (s % 3) * 0.45;
        const fx = bay.x + localX;
        const fz = -2.02;

        lines.push(fx, topY, fz, fx, botY, fz);

        const bulbs = 7;
        for (let b = 0; b < bulbs; b++) {
          const t = b / (bulbs - 1);
          const by = THREE.MathUtils.lerp(topY - 0.12, botY, t);
          pts.push(fx, by, fz + 0.03);
        }
      }
    });

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    pGeo.computeBoundingSphere();

    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
    lGeo.computeBoundingSphere();

    return { pointsGeo: pGeo, lineGeo: lGeo };
  }, []);

  useEffect(() => {
    return () => {
      pointsGeo.dispose();
      lineGeo.dispose();
    };
  }, [pointsGeo, lineGeo]);

  useFrame((state) => {
    if (pointsMatRef.current) {
      pointsMatRef.current.opacity = 0.72 + Math.sin(state.clock.elapsedTime * 2.1) * 0.18;
    }
  });

  if (wireframe) return null;

  return (
    <group>
      <lineSegments geometry={lineGeo} raycast={NOOP_RAYCAST}>
        <lineBasicMaterial color="#f5e3b3" transparent opacity={0.28} />
      </lineSegments>
      <points geometry={pointsGeo} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <pointsMaterial
          ref={pointsMatRef}
          map={sparkleGlowMap}
          color="#ffe8a8"
          size={0.32}
          transparent
          opacity={0.82}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
          toneMapped={false}
        />
      </points>
    </group>
  );
}

/**
 * Symmetric low floral clusters + crystal hurricane candles stepping down both ends of the 4-tier stage stairs.
 */
function StageStepEdgeAccents({ wireframe }: { wireframe: boolean }) {
  const standInstRef = useRef<THREE.InstancedMesh>(null);
  const waxInstRef = useRef<THREE.InstancedMesh>(null);
  const flameInstRef = useRef<THREE.InstancedMesh>(null);
  const glassInstRef = useRef<THREE.InstancedMesh>(null);

  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const { stepBouquets, stepCandles, geo, glowGeo } = useMemo(() => {
    const bouquets: FloralPlacement[] = [];
    const candles: StepCandleSpec[] = [];

    // 4 stair tiers: top deck to bottom floor
    const tiers = [
      { y: 1.36, z: 3.02, outerX: 19.4, innerX: 5.55 },
      { y: 1.02, z: 4.12, outerX: 20.7, innerX: 6.15 },
      { y: 0.68, z: 5.18, outerX: 22.0, innerX: 6.75 },
      { y: 0.34, z: 6.24, outerX: 23.2, innerX: 7.35 },
    ];

    [-1, 1].forEach((side) => {
      tiers.forEach((tier, tIdx) => {
        // Outer stair-end floral + crystal candle pair
        const ox = side * tier.outerX;
        bouquets.push({
          x: ox,
          y: tier.y + 0.16,
          z: tier.z,
          s: 0.42 - tIdx * 0.02,
          ry: side * 0.8 + tIdx * 1.1,
        });
        candles.push(
          { x: ox - side * 0.52, y: tier.y, z: tier.z + 0.08, standH: 0.18, waxH: 0.3, glassH: 0.44 },
          { x: ox - side * 0.78, y: tier.y, z: tier.z - 0.1, standH: 0.08, waxH: 0.22, glassH: 0.34 },
        );

        // Inner stair-edge accent flanking the center round podium
        const ix = side * tier.innerX;
        if (tIdx % 2 === 0) {
          bouquets.push({
            x: ix,
            y: tier.y + 0.15,
            z: tier.z + 0.08,
            s: 0.38,
            ry: tIdx * 1.4,
          });
        }
        candles.push({
          x: ix + side * 0.48,
          y: tier.y,
          z: tier.z + 0.12,
          standH: 0.14 + (tIdx % 2) * 0.12,
          waxH: 0.26,
          glassH: 0.4,
        });
      });
    });

    const glowPts = new Float32Array(candles.length * 3);
    candles.forEach((c, idx) => {
      glowPts[idx * 3] = c.x;
      glowPts[idx * 3 + 1] = c.y + c.standH + c.waxH + 0.05;
      glowPts[idx * 3 + 2] = c.z;
    });
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute("position", new THREE.BufferAttribute(glowPts, 3));
    gGeo.computeBoundingSphere();

    return {
      stepBouquets: bouquets,
      stepCandles: candles,
      glowGeo: gGeo,
      geo: {
        stand: new THREE.CylinderGeometry(0.075, 0.095, 1.0, 12),
        wax: new THREE.CylinderGeometry(0.052, 0.052, 1.0, 10),
        flame: new THREE.ConeGeometry(0.024, 0.08, 8),
        glass: new THREE.CylinderGeometry(0.09, 0.09, 1.0, 14, 1, true),
      },
    };
  }, []);

  useEffect(() => {
    return () => {
      geo.stand.dispose();
      geo.wax.dispose();
      geo.flame.dispose();
      geo.glass.dispose();
      glowGeo.dispose();
    };
  }, [geo, glowGeo]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    stepCandles.forEach((c, idx) => {
      dummy.rotation.set(0, 0, 0);

      dummy.position.set(c.x, c.y + c.standH / 2, c.z);
      dummy.scale.set(1, c.standH, 1);
      dummy.updateMatrix();
      standInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(c.x, c.y + c.standH + c.waxH / 2, c.z);
      dummy.scale.set(1, c.waxH, 1);
      dummy.updateMatrix();
      waxInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(c.x, c.y + c.standH + c.waxH + 0.045, c.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      flameInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(c.x, c.y + c.standH + c.glassH / 2, c.z);
      dummy.scale.set(1, c.glassH, 1);
      dummy.updateMatrix();
      glassInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    [standInstRef.current, waxInstRef.current, flameInstRef.current, glassInstRef.current].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [stepCandles]);

  return (
    <group>
      <LushFloralBatch items={stepBouquets} wireframe={wireframe} withFairyLights castShadows={false} />

      <instancedMesh
        ref={standInstRef}
        args={[geo.stand, undefined, stepCandles.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#e2be70" metalness={0.94} roughness={0.35} envMapIntensity={1.6} />
      </instancedMesh>

      <instancedMesh
        ref={waxInstRef}
        args={[geo.wax, undefined, stepCandles.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#fff7e2" emissive="#ffd275" emissiveIntensity={1.0} roughness={0.32} />
      </instancedMesh>

      <instancedMesh
        ref={flameInstRef}
        args={[geo.flame, undefined, stepCandles.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#fff7da"
          emissive="#ffca57"
          emissiveIntensity={2.5}
          roughness={0.1}
          toneMapped={false}
        />
      </instancedMesh>

      <instancedMesh
        ref={glassInstRef}
        args={[geo.glass, undefined, stepCandles.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#fffdf8"
          transparent
          opacity={0.34}
          roughness={0.04}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </instancedMesh>

      {!wireframe && (
        <points geometry={glowGeo} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <pointsMaterial
            map={sparkleGlowMap}
            color="#ffe099"
            size={0.5}
            transparent
            opacity={0.76}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            sizeAttenuation
            toneMapped={false}
          />
        </points>
      )}
    </group>
  );
}

/**
 * Floating 3D golden & baby-blue musical notes drifting gently above the White Grand Piano.
 */
function PianoFloatingNotes({ pianoPulse }: { pianoPulse: number }) {
  const groupRef = useRef<THREE.Group>(null);
  const soundEnabled = useWeddingStore((s) => s.soundEnabled);
  const burstTimerRef = useRef(0);

  useEffect(() => {
    if (pianoPulse > 0) {
      burstTimerRef.current = 1.0;
    }
  }, [pianoPulse]);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    const t = state.clock.elapsedTime;
    burstTimerRef.current = Math.max(0, burstTimerRef.current - delta * 0.25);
    const speedBoost = 1 + burstTimerRef.current * 1.4;
    const active = soundEnabled || burstTimerRef.current > 0.02;

    groupRef.current.visible = active;
    if (!active) return;

    groupRef.current.children.forEach((child, idx) => {
      const cycle = (t * 0.42 * speedBoost + idx * 0.14) % 1;
      child.position.y = 1.45 + cycle * 2.4;
      child.position.x = Math.sin(t * 1.4 + idx * 1.7) * 0.58;
      child.position.z = Math.cos(t * 1.1 + idx * 1.3) * 0.35;
      child.rotation.y = t * 0.9 + idx;
      const scaleFade = Math.sin(cycle * Math.PI);
      child.scale.setScalar(0.55 + scaleFade * 0.55);
    });
  });

  return (
    <group ref={groupRef} position={[-12.0, STAGE_DECK_Y, 0.85]}>
      {Array.from({ length: 7 }).map((_, idx) => {
        const isBlue = idx % 2 === 1;
        const noteColor = isBlue ? "#93c5fd" : "#e8c474";
        const emissive = isBlue ? "#60a5fa" : "#f5c451";
        return (
          <group key={idx}>
            {/* Note Head */}
            <mesh position={[0, 0, 0]} rotation-z={0.35} raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[0.09, 10, 10]} />
              <meshStandardMaterial
                color={noteColor}
                emissive={emissive}
                emissiveIntensity={0.85}
                metalness={0.65}
                roughness={0.22}
              />
            </mesh>
            {/* Note Stem */}
            <mesh position={[0.075, 0.18, 0]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.014, 0.014, 0.36, 8]} />
              <meshStandardMaterial
                color={noteColor}
                emissive={emissive}
                emissiveIntensity={0.75}
                metalness={0.7}
                roughness={0.25}
              />
            </mesh>
            {/* Note Flag */}
            <mesh position={[0.145, 0.31, 0]} rotation-z={-0.55} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.16, 0.045, 0.024]} />
              <meshStandardMaterial
                color={noteColor}
                emissive={emissive}
                emissiveIntensity={0.75}
                metalness={0.7}
                roughness={0.25}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Left Wing Interactive Gallery & Love Story Easels flanking the left panorama screen.
 */
function LeftWingGalleryEasels() {
  const [albumTex, storyTex] = useTexture([
    "/assets/07-couple-portrait-sample.jpg",
    "/assets/05-mirror-aisle-and-stage.jpg",
  ]);

  useEffect(() => {
    [albumTex, storyTex].forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.needsUpdate = true;
    });
  }, [albumTex, storyTex]);

  const { metalRoughnessMap, metalNormalMap } = useMemo(() => getWeddingProceduralTextures(), []);
  const galleryHs = HOTSPOTS.find((h) => h.id === "hs-photo-easel")!;
  const aisleHs = HOTSPOTS.find((h) => h.id === "hs-love-story-aisle")!;

  const easels = [
    {
      x: -15.0,
      z: 1.35,
      rotY: 0.24,
      tex: albumTex,
      title: "ALBUM ẢNH CƯỚI",
      hoverLabel: "Giá Tranh Ảnh Cưới • Click mở Album Ảnh HD",
      onClick: () => {
        const s = useWeddingStore.getState();
        playClickChime(s.soundEnabled);
        s.openHotspotModal(
          { kind: "photo_gallery" },
          { standPos: galleryHs.cameraStandPos, lookAt: galleryHs.lookAtTarget },
        );
      },
    },
    {
      x: -19.8,
      z: 1.35,
      rotY: 0.34,
      tex: storyTex,
      title: "CHUYỆN TÌNH YÊU",
      hoverLabel: "Kệ Timeline Kỷ Niệm • Click xem Câu Chuyện Tình Yêu",
      onClick: () => {
        const s = useWeddingStore.getState();
        playClickChime(s.soundEnabled);
        s.openHotspotModal(
          { kind: "love_story", milestoneId: "story-1" },
          { standPos: aisleHs.cameraStandPos, lookAt: aisleHs.lookAtTarget },
        );
      },
    },
  ];

  return (
    <group>
      {easels.map((e, idx) => (
        <group key={idx} position={[e.x, STAGE_DECK_Y, e.z]} rotation-y={e.rotY}>
          {/* Slim Brushed Champagne-Gold Tripod Easel */}
          {[
            { pos: [-0.34, 0.96, -0.08] as [number, number, number], rz: -0.08, rx: 0 },
            { pos: [0.34, 0.96, -0.08] as [number, number, number], rz: 0.08, rx: 0 },
            { pos: [0, 0.94, -0.36] as [number, number, number], rz: 0, rx: 0.24 },
          ].map((leg, lIdx) => (
            <mesh key={lIdx} position={leg.pos} rotation-x={leg.rx} rotation-z={leg.rz} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.022, 0.022, 1.98, 10]} />
              <meshStandardMaterial
                color="#e2be70"
                metalness={0.95}
                roughness={0.45}
                roughnessMap={metalRoughnessMap}
                normalMap={metalNormalMap}
                envMapIntensity={1.55}
              />
            </mesh>
          ))}

          {/* Interactive Gold-Framed Portrait */}
          <mesh
            position={[0, 1.38, 0.02]}
            onClick={(ev) => {
              if (ev.delta > 6 || liveTourState.isDraggingLook) return;
              ev.stopPropagation();
              e.onClick();
            }}
            onPointerOver={(ev) => {
              if (liveTourState.isDraggingLook) return;
              ev.stopPropagation();
              useWeddingStore.getState().setHoveredLabel(e.hoverLabel);
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              useWeddingStore.getState().setHoveredLabel(null);
              document.body.style.cursor = "grab";
            }}
          >
            <boxGeometry args={[1.18, 0.86, 0.055]} />
            <meshStandardMaterial
              color="#e2be70"
              metalness={0.95}
              roughness={0.42}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              envMapIntensity={1.55}
            />
          </mesh>
          <mesh position={[0, 1.38, 0.052]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[1.08, 0.76]} />
            <meshStandardMaterial map={e.tex} roughness={0.26} metalness={0.02} />
          </mesh>
          <Text position={[0, 1.96, 0.04]} fontSize={0.11} color="#5c4318" anchorX="center" anchorY="middle">
            {e.title}
          </Text>
        </group>
      ))}
    </group>
  );
}

/**
 * Right Wing 3D Wishing Tree — dynamically hangs ivory & baby-blue blessing cards
 * for every wish in `useWeddingStore.wishes` (auto-updates when guests submit a new wish!).
 */
function RightWingWishingTree({ wireframe }: { wireframe: boolean }) {
  const wishes = useWeddingStore((s) => s.wishes);
  const cardsGroupRef = useRef<THREE.Group>(null);
  const coupleHs = HOTSPOTS.find((h) => h.id === "hs-couple-stage")!;
  const { carraraMarbleMap, carraraNormalMap, carraraRoughnessMap, metalRoughnessMap, metalNormalMap } =
    useMemo(() => getWeddingProceduralTextures(), []);

  // Deterministic hanging anchor slots on the Wishing Tree branches
  const cardSlots = useMemo(() => {
    const slots: { pos: [number, number, number]; rotY: number }[] = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + (i % 2) * 0.25;
      const r = 0.62 + (i % 3) * 0.28;
      const y = 1.95 + (i % 4) * 0.28;
      slots.push({
        pos: [Math.cos(a) * r, y, Math.sin(a) * r],
        rotY: -a + Math.PI / 2,
      });
    }
    return slots;
  }, []);

  useFrame((state) => {
    if (!cardsGroupRef.current) return;
    const t = state.clock.elapsedTime;
    cardsGroupRef.current.children.forEach((child, idx) => {
      child.rotation.z = Math.sin(t * 1.4 + idx * 0.9) * 0.09;
    });
  });

  const openWishes = () => {
    const s = useWeddingStore.getState();
    playClickChime(s.soundEnabled);
    s.openHotspotModal(
      { kind: "couple_stage" },
      { standPos: coupleHs.cameraStandPos, lookAt: coupleHs.lookAtTarget },
    );
  };

  return (
    <group position={[14.8, STAGE_DECK_Y, 1.25]}>
      {/* Invisible Click Hitbox */}
      <mesh
        position={[0, 1.7, 0]}
        onClick={(e) => {
          if (e.delta > 6 || liveTourState.isDraggingLook) return;
          e.stopPropagation();
          openWishes();
        }}
        onPointerOver={(e) => {
          if (liveTourState.isDraggingLook) return;
          e.stopPropagation();
          useWeddingStore.getState().setHoveredLabel(
            `Cây Chúc Phúc (${wishes.length} thiệp lời chúc) • Click treo thiệp mới`,
          );
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          useWeddingStore.getState().setHoveredLabel(null);
          document.body.style.cursor = "grab";
        }}
      >
        <cylinderGeometry args={[1.35, 1.1, 3.4, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Marble Planter & Gold Trim */}
      <mesh position={[0, 0.34, 0]} receiveShadow raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.58, 0.48, 0.68, 22]} />
        <meshStandardMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          roughnessMap={carraraRoughnessMap}
          color="#faf6ee"
          roughness={0.78}
          wireframe={wireframe}
        />
      </mesh>
      <mesh position={[0, 0.68, 0]} rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
        <torusGeometry args={[0.58, 0.03, 10, 28]} />
        <meshStandardMaterial
          color="#e2be70"
          metalness={0.95}
          roughness={0.42}
          roughnessMap={metalRoughnessMap}
          normalMap={metalNormalMap}
        />
      </mesh>

      {/* Sculptural White-Ivory Trunk & Branches */}
      <mesh position={[0, 1.48, 0]} raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.08, 0.14, 1.85, 12]} />
        <meshStandardMaterial color="#f5efe6" roughness={0.5} wireframe={wireframe} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((bIdx) => {
        const ang = (bIdx / 6) * Math.PI * 2;
        return (
          <group key={bIdx} position={[0, 2.25, 0]} rotation={[0, ang, 0]}>
            <mesh position={[0.42, 0.38, 0]} rotation-z={-0.78} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.025, 0.055, 1.25, 8]} />
              <meshStandardMaterial color="#f5efe6" roughness={0.5} wireframe={wireframe} />
            </mesh>
            {/* Delicate White/Baby-Blue Canopy Blossom Accent */}
            <mesh position={[0.85, 0.82, 0]} raycast={NOOP_RAYCAST}>
              <icosahedronGeometry args={[0.32, 1]} />
              <meshStandardMaterial
                color={bIdx % 2 === 0 ? "#ffffff" : "#dceeff"}
                emissive="#cce8ff"
                emissiveIntensity={0.2}
                roughness={0.38}
                wireframe={wireframe}
              />
            </mesh>
          </group>
        );
      })}
      <mesh position={[0, 3.15, 0]} raycast={NOOP_RAYCAST}>
        <icosahedronGeometry args={[0.42, 1]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#e6f3ff"
          emissiveIntensity={0.22}
          roughness={0.38}
          wireframe={wireframe}
        />
      </mesh>

      {/* Reactive Hanging Blessing Cards (auto-updates when guests submit wishes!) */}
      <group ref={cardsGroupRef}>
        {wishes.slice(0, cardSlots.length).map((wish, idx) => {
          const slot = cardSlots[idx];
          const isBlue = idx % 2 === 1;
          return (
            <group key={wish.id} position={slot.pos} rotation-y={slot.rotY}>
              {/* Gold Ribbon String */}
              <mesh position={[0, 0.16, 0]} raycast={NOOP_RAYCAST}>
                <cylinderGeometry args={[0.005, 0.005, 0.32, 6]} />
                <meshStandardMaterial color="#e2be70" metalness={0.95} roughness={0.3} />
              </mesh>
              {/* Hanging Blessing Card */}
              <mesh position={[0, -0.06, 0]} raycast={NOOP_RAYCAST}>
                <boxGeometry args={[0.17, 0.24, 0.012]} />
                <meshStandardMaterial
                  color={isBlue ? "#dbeeff" : "#fffbf2"}
                  emissive={isBlue ? "#93c5fd" : "#fde68a"}
                  emissiveIntensity={0.22}
                  roughness={0.35}
                />
              </mesh>
            </group>
          );
        })}
      </group>

      <HotspotMarker3D
        position={[0, 3.72, 0]}
        label="Cây Chúc Phúc 3D"
        badgeText={`TREO THIỆP (${wishes.length} LỜI CHÚC)`}
        accentColor="#38bdf8"
        scale={0.96}
        onActivate={openWishes}
      />
    </group>
  );
}

/**
 * Right Wing Mini Reception Table with Sculpted 3D Heart Gift Box & Standing Gold-Framed QR Sign.
 */
function RightWingMiniQrTable({ wireframe }: { wireframe: boolean }) {
  const heartRef = useRef<THREE.Group>(null);
  const qrTex = useTexture("/assets/02b-qr-nha-trai.png");
  const giftHs = HOTSPOTS.find((h) => h.id === "hs-gift-qr-box")!;

  useEffect(() => {
    qrTex.colorSpace = THREE.SRGBColorSpace;
    qrTex.anisotropy = 8;
    qrTex.needsUpdate = true;
  }, [qrTex]);

  const { pleatedSilkMap, pleatedSilkNormalMap, metalRoughnessMap, metalNormalMap } = useMemo(
    () => getWeddingProceduralTextures(),
    [],
  );

  // Sculpted 3D Heart Geometry for the Wedding Gift Box
  const heartGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.18);
    s.bezierCurveTo(0.24, 0.02, 0.28, 0.24, 0.12, 0.28);
    s.bezierCurveTo(0.04, 0.3, 0, 0.22, 0, 0.17);
    s.bezierCurveTo(0, 0.22, -0.04, 0.3, -0.12, 0.28);
    s.bezierCurveTo(-0.28, 0.24, -0.24, 0.02, 0, -0.18);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 3,
    });
    g.center();
    return g;
  }, []);

  useEffect(() => {
    return () => {
      heartGeo.dispose();
    };
  }, [heartGeo]);

  useFrame((state) => {
    if (heartRef.current) {
      const t = state.clock.elapsedTime;
      heartRef.current.rotation.y = Math.sin(t * 1.1) * 0.22 - 0.15;
      heartRef.current.position.y = 1.24 + Math.sin(t * 1.8) * 0.025;
    }
  });

  const openQr = () => {
    const s = useWeddingStore.getState();
    s.triggerSparkleBurst();
    playCelebrationChime(s.soundEnabled);
    s.openHotspotModal(
      { kind: "gift_qr" },
      { standPos: giftHs.cameraStandPos, lookAt: giftHs.lookAtTarget },
    );
  };

  return (
    <group position={[19.8, STAGE_DECK_Y, 1.35]} rotation-y={-0.34}>
      {/* Clickable Hitbox */}
      <mesh
        position={[0, 0.95, 0]}
        onClick={(e) => {
          if (e.delta > 6 || liveTourState.isDraggingLook) return;
          e.stopPropagation();
          openQr();
        }}
        onPointerOver={(e) => {
          if (liveTourState.isDraggingLook) return;
          e.stopPropagation();
          useWeddingStore.getState().setHoveredLabel(
            "Bàn Lễ Tân Mini & Hòm Trái Tim QR • Click gửi quà mừng cưới",
          );
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          useWeddingStore.getState().setHoveredLabel(null);
          document.body.style.cursor = "grab";
        }}
      >
        <boxGeometry args={[1.65, 1.95, 1.1]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Compact White Pleated-Silk Reception Table + Baby-Blue Runner */}
      <mesh position={[0, 0.48, 0]} receiveShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[1.42, 0.96, 0.78]} />
        <meshStandardMaterial
          map={pleatedSilkMap}
          normalMap={pleatedSilkNormalMap}
          normalScale={[0.45, 0.45]}
          color="#f7f9fc"
          roughness={0.44}
          wireframe={wireframe}
        />
      </mesh>
      <mesh position={[0, 0.49, 0]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[0.42, 0.98, 0.8]} />
        <meshStandardMaterial color="#b4dcfb" roughness={0.42} />
      </mesh>

      {/* Sculpted 3D Heart Wedding Gift Box */}
      <group ref={heartRef} position={[-0.3, 1.24, 0.04]}>
        <mesh geometry={heartGeo} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial
            color="#f5f9ff"
            emissive="#bae6fd"
            emissiveIntensity={0.18}
            roughness={0.22}
            wireframe={wireframe}
          />
        </mesh>
        {/* Envelope Slot Gold Trim on Heart Top */}
        <mesh position={[0, 0.22, 0]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.22, 0.025, 0.06]} />
          <meshStandardMaterial
            color="#e2be70"
            metalness={0.96}
            roughness={0.35}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
          />
        </mesh>
      </group>

      {/* Standing Gold-Framed QR Sign */}
      <group position={[0.32, 1.32, 0.02]} rotation-x={-0.12}>
        <mesh raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.52, 0.68, 0.036]} />
          <meshStandardMaterial
            color="#e2be70"
            metalness={0.95}
            roughness={0.42}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
          />
        </mesh>
        <mesh position={[0, 0, 0.022]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[0.45, 0.6]} />
          <meshStandardMaterial map={qrTex} roughness={0.25} />
        </mesh>
      </group>

      <HotspotMarker3D
        position={[0, 2.18, 0]}
        label="Hòm Mừng Cưới & QR"
        badgeText="HÒM TRÁI TIM • MÃ QR"
        accentColor="#f59e0b"
        scale={0.94}
        onActivate={openQr}
      />
    </group>
  );
}

export function StageDecorAndStations({ wireframe, pianoPulse }: StageDecorAndStationsProps) {
  return (
    <group>
      <StageCornerBlossomTrees wireframe={wireframe} />
      <ArchFairyLightCurtain wireframe={wireframe} />
      <StageStepEdgeAccents wireframe={wireframe} />
      <PianoFloatingNotes pianoPulse={pianoPulse} />
      <LeftWingGalleryEasels />
      <RightWingWishingTree wireframe={wireframe} />
      <RightWingMiniQrTable wireframe={wireframe} />
    </group>
  );
}
