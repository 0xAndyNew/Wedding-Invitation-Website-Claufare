"use client";

import { useEffect, useMemo, useRef } from "react";
import { ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { BANQUET_TABLES, LOVE_STORY_MILESTONES } from "@/data/weddingData";
import {
  BLOSSOM_TREES,
  PARTERRE_BEDS,
  PARTERRE_TURF_Y,
  isTreeInParterreBed,
} from "@/world/materials/treePlanterSystem";

interface BlobShadowSpec {
  x: number;
  y: number;
  z: number;
  sx: number;
  sz: number;
  rotY?: number;
  opacityScale?: number;
}

const NOOP_RAYCAST = () => null;

const LOWER_PLAZA_Y = -1.76;
const STAGE_Z = -41.5;
const STAGE_DECK_Y = 1.36;

const FLORAL_CRYSTAL_PILLARS: [number, number][] = [
  [-10.4, 21.2], [10.4, 21.2],
  [-16.8, 11.8], [16.8, 11.8],
  [-10.4, 2.2],  [10.4, 2.2],
  [-16.8, -7.2], [16.8, -7.2],
  [-10.4, -16.8],[10.4, -16.8],
  [-16.8, -26.2],[16.8, -26.2],
];

let cachedRadialAoTex: THREE.CanvasTexture | null = null;
let cachedStripAoTex: THREE.CanvasTexture | null = null;

function createSoftRadialAoTexture(): THREE.CanvasTexture {
  if (cachedRadialAoTex) return cachedRadialAoTex;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, "rgba(12, 22, 38, 0.74)");
  g.addColorStop(0.58, "rgba(14, 25, 42, 0.62)");
  g.addColorStop(0.78, "rgba(18, 32, 52, 0.30)");
  g.addColorStop(0.92, "rgba(20, 36, 58, 0.09)");
  g.addColorStop(1, "rgba(20, 36, 58, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedRadialAoTex = tex;
  return tex;
}

function createSoftStripAoTexture(): THREE.CanvasTexture {
  if (cachedStripAoTex) return cachedStripAoTex;
  const w = 64;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "rgba(12, 22, 38, 0)");
  g.addColorStop(0.24, "rgba(12, 22, 38, 0.30)");
  g.addColorStop(0.5, "rgba(12, 22, 38, 0.58)");
  g.addColorStop(0.76, "rgba(12, 22, 38, 0.30)");
  g.addColorStop(1, "rgba(12, 22, 38, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedStripAoTex = tex;
  return tex;
}

/**
 * Grounds every architectural element, table, chair, pillar, easel, floral hedge, staircase,
 * stage step, fountain, and garden tree across the entire 135m venue using:
 * 1. Baked @react-three/drei ContactShadows (frames={1}) at the Entrance Welcome zone
 * 2. Two ultra-lightweight InstancedMesh batches (radial AO pools + linear crevice AO strips)
 *    with polygonOffset & depthWrite=false -> 0ms per-frame depth render cost, 0 z-fighting.
 */
export function ContactShadowsRig({ wireframe = false }: { wireframe?: boolean }) {
  const qualityTier = useWeddingStore((s) => s.qualityTier);
  const radialInstRef = useRef<THREE.InstancedMesh>(null);
  const stripInstRef = useRef<THREE.InstancedMesh>(null);

  const { radialTex, stripTex, quadGeo } = useMemo(() => {
    const q = new THREE.PlaneGeometry(1, 1);
    q.rotateX(-Math.PI / 2);
    return {
      radialTex: createSoftRadialAoTexture(),
      stripTex: createSoftStripAoTexture(),
      quadGeo: q,
    };
  }, []);

  const { radialSpecs, stripSpecs } = useMemo(() => {
    const radials: BlobShadowSpec[] = [];
    const strips: BlobShadowSpec[] = [];

    // 1. Outdoor Royal Forecourt Garden (y = LOWER_PLAZA_Y + 0.008)
    const gardenFloorY = LOWER_PLAZA_Y + 0.008;
    // Fountain 13m basin base AO
    radials.push({ x: 0, y: gardenFloorY, z: 68.5, sx: 14.8, sz: 14.8, opacityScale: 0.95 });

    // 14 Peach Blossom Trees: planter-base AO on plaza for 8 standalone planters + elevated turf/soil AO for 6 parterre trees
    BLOSSOM_TREES.forEach(([tx, tz]) => {
      if (isTreeInParterreBed(tx, tz)) {
        radials.push({
          x: tx,
          y: LOWER_PLAZA_Y + PARTERRE_TURF_Y + 0.018,
          z: tz,
          sx: 1.75,
          sz: 1.75,
          opacityScale: 0.85,
        });
        radials.push({
          x: tx,
          y: LOWER_PLAZA_Y + PARTERRE_TURF_Y + 0.014,
          z: tz,
          sx: 4.8,
          sz: 4.8,
          opacityScale: 0.36,
        });
      } else {
        // Grounded AO rim around the 2.68m diameter Carrara marble tree planter plinth
        radials.push({ x: tx, y: gardenFloorY, z: tz, sx: 3.12, sz: 3.12, opacityScale: 0.92 });
        radials.push({ x: tx, y: gardenFloorY + 0.001, z: tz, sx: 6.4, sz: 6.4, opacityScale: 0.36 });
      }
    });

    // 6 Parterre garden bed stone borders
    PARTERRE_BEDS.forEach(([bx, bz]) => {
      radials.push({ x: bx, y: gardenFloorY, z: bz, sx: 11.2, sz: 9.8, opacityScale: 0.65 });
    });

    // Staircase riser & balustrade base crevice AO strips
    const stairDepth = (53.5 - 44.5) / 8;
    const stairDrop = Math.abs(LOWER_PLAZA_Y) / 8;
    for (let s = 0; s < 8; s++) {
      const zRiser = 44.5 + (s + 1) * stairDepth;
      const yTread = -(s + 1) * stairDrop + 0.006;
      strips.push({ x: 0, y: yTread, z: zRiser - 0.05, sx: 9.8, sz: 0.42, opacityScale: 0.72 });
    }
    [-15.9, 15.9].forEach((bx) => {
      strips.push({ x: bx, y: 0.008, z: 44.5, sx: 22.0, sz: 0.95, opacityScale: 0.65 });
      strips.push({ x: bx, y: gardenFloorY, z: 44.95, sx: 22.0, sz: 1.25, opacityScale: 0.75 });
    });

    // Grounded base AO shadows beneath outdoor staircase & mid-terrace floral clusters
    [-1, 1].forEach((side) => {
      // Staircase foot, Step 5, Step 2, Top Step 0 floral clusters
      radials.push(
        { x: side * 4.25, y: gardenFloorY, z: 53.85, sx: 1.95, sz: 1.65, opacityScale: 0.64 },
        { x: side * 4.08, y: -5 * stairDrop + 0.009, z: 44.5 + 5.5 * stairDepth, sx: 1.65, sz: 1.4, opacityScale: 0.6 },
        { x: side * 4.08, y: -2 * stairDrop + 0.009, z: 44.5 + 2.5 * stairDepth, sx: 1.7, sz: 1.45, opacityScale: 0.6 },
        { x: side * 4.1, y: 0.009, z: 44.84, sx: 1.75, sz: 1.5, opacityScale: 0.62 },
        // Mid-terrace flanking floral rows leading from top of stairs to Dragon/Phoenix gate (z = 36 + 2.8..7.65)
        { x: side * 4.12, y: 0.009, z: 43.1, sx: 1.55, sz: 2.25, opacityScale: 0.56 },
        { x: side * 4.1, y: 0.009, z: 41.25, sx: 1.85, sz: 1.65, opacityScale: 0.62 },
        { x: side * 4.12, y: 0.009, z: 39.35, sx: 1.55, sz: 2.2, opacityScale: 0.56 },
      );
    });

    // 2. Palace Portico & Front Chateau Facade Plinths (y = 0.008)
    [-11.1, -8.25, 8.25, 11.1].forEach((cx) => {
      radials.push({ x: cx, y: 0.008, z: 38.05, sx: 2.5, sz: 2.5, opacityScale: 0.92 });
    });
    [-9.65, 9.65].forEach((px) => {
      radials.push({ x: px, y: 0.008, z: 36.85, sx: 5.6, sz: 3.4, opacityScale: 0.88 });
    });
    [-19.05, 19.05].forEach((wx) => {
      strips.push({ x: wx, y: 0.008, z: 36.95, sx: 15.4, sz: 1.35, opacityScale: 0.72 });
    });

    // 3. Entrance Zone (offset z = +36.0, floor y = 0.011)
    [-3.38, 3.38].forEach((ax) => {
      radials.push({ x: ax, y: 0.011, z: 36.15, sx: 2.35, sz: 2.35, opacityScale: 0.92 });
      strips.push({
        x: ax < 0 ? ax - 1.3 : ax + 1.3,
        y: 0.011,
        z: 37.2,
        sx: 3.8,
        sz: 1.45,
        rotY: ax < 0 ? 0.38 : -0.38,
        opacityScale: 0.65,
      });
    });
    // Welcome easel, Portrait pedestal, Reception QR table
    radials.push({ x: -3.75, y: 0.011, z: 37.25, sx: 1.6, sz: 1.4, opacityScale: 0.78 });
    radials.push({ x: -5.75, y: 0.011, z: 37.82, sx: 1.85, sz: 1.55, opacityScale: 0.82 });
    radials.push({ x: 3.95, y: 0.011, z: 37.45, sx: 2.75, sz: 1.75, opacityScale: 0.92 });

    // 4. Grand Banquet Hall: 36 Feast Tables + 288 White Chiavari Chairs + 12 Crystal Pillars + Wall Baseboards
    BANQUET_TABLES.forEach((table) => {
      const [tx, tz] = table.position;
      radials.push({ x: tx, y: 0.008, z: tz, sx: 3.4, sz: 3.4, opacityScale: 0.94 });
      for (let c = 0; c < 8; c++) {
        const ang = (c * Math.PI) / 4 + 0.18;
        const chX = tx + Math.cos(ang) * 1.66;
        const chZ = tz + Math.sin(ang) * 1.66;
        radials.push({ x: chX, y: 0.008, z: chZ, sx: 0.74, sz: 0.74, opacityScale: 0.56 });
      }
    });

    FLORAL_CRYSTAL_PILLARS.forEach(([px, pz]) => {
      radials.push({ x: px, y: 0.009, z: pz, sx: 2.35, sz: 2.35, opacityScale: 0.9 });
    });

    // Ballroom Side Gallery Wall & Rear Wall Baseboard Crevice AO
    [-27.15, 27.15].forEach((wx) => {
      strips.push({ x: wx, y: 0.007, z: -5.5, sx: 83.0, sz: 1.35, rotY: Math.PI / 2, opacityScale: 0.72 });
    });
    strips.push({ x: 0, y: 0.007, z: -46.55, sx: 55.0, sz: 1.4, opacityScale: 0.75 });

    // 5. Crystal-Sapphire Mirror Ceremony Aisle Floral Clouds, Candles & Love Story Pedestals
    [-3.68, 3.68].forEach((hx) => {
      strips.push({ x: hx, y: 0.011, z: -1.5, sx: 64.5, sz: 1.48, rotY: Math.PI / 2, opacityScale: 0.44 });
    });
    LOVE_STORY_MILESTONES.forEach((m) => {
      radials.push({ x: m.position[0], y: 0.011, z: m.position[2], sx: 1.55, sz: 1.55, opacityScale: 0.85 });
    });

    // 6. Grand Ceremony Stage Steps & Stage-Deck Objects (STAGE_Z = -41.5)
    // Stage step risers on ballroom floor & intermediate marble treads
    strips.push({ x: 0, y: 0.009, z: STAGE_Z + 6.52, sx: 48.4, sz: 0.85, opacityScale: 0.86 });
    strips.push({ x: 0, y: 0.346, z: STAGE_Z + 5.42, sx: 45.6, sz: 0.55, opacityScale: 0.7 });
    strips.push({ x: 0, y: 0.686, z: STAGE_Z + 4.32, sx: 42.8, sz: 0.55, opacityScale: 0.7 });
    strips.push({ x: 0, y: 1.026, z: STAGE_Z + 3.22, sx: 40.0, sz: 0.55, opacityScale: 0.7 });
    // Circular center stage apron base AO
    radials.push({ x: 0, y: 0.012, z: STAGE_Z + 2.35, sx: 11.8, sz: 11.8, opacityScale: 0.82 });

    // On Stage Deck (y = STAGE_DECK_Y + 0.008)
    const deckY = STAGE_DECK_Y + 0.008;
    // Champagne Tower (-6.8) & Wedding Cake (+6.8) pedestals
    [-6.8, 6.8].forEach((tx) => {
      radials.push({ x: tx, y: deckY, z: STAGE_Z + 1.15, sx: 3.35, sz: 3.35, opacityScale: 0.92 });
    });
    // Grand Piano 2-tier circular podium (-12.0), Right-Wing 3D Wishing Tree (+12.0), Outer Urn Pedestals (±22.6), Center Altar (0)
    radials.push({ x: -12.0, y: deckY, z: STAGE_Z + 0.85, sx: 4.5, sz: 4.5, opacityScale: 0.86 });
    radials.push({ x: 12.0, y: deckY, z: STAGE_Z + 0.85, sx: 1.85, sz: 1.85, opacityScale: 0.88 });
    [-22.6, 22.6].forEach((ux) => {
      radials.push({ x: ux, y: deckY, z: STAGE_Z + 0.6, sx: 2.55, sz: 2.55, opacityScale: 0.9 });
    });
    strips.push({ x: 0, y: deckY, z: STAGE_Z - 1.15, sx: 6.4, sz: 1.85, opacityScale: 0.85 });
    strips.push({ x: 0, y: deckY, z: STAGE_Z - 2.05, sx: 46.0, sz: 1.15, opacityScale: 0.78 });
    [-20.5, -14.6, -9.5, -4.1, 4.1, 9.5, 14.6, 20.5].forEach((cx) => {
      radials.push({ x: cx, y: deckY, z: STAGE_Z - 0.65, sx: 0.95, sz: 0.95, opacityScale: 0.82 });
    });

    return { radialSpecs: radials, stripSpecs: strips };
  }, []);

  useEffect(() => {
    return () => {
      quadGeo.dispose();
    };
  }, [quadGeo]);

  useEffect(() => {
    if (wireframe) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (radialInstRef.current) {
      radialSpecs.forEach((s, idx) => {
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, s.rotY ?? 0, 0);
        dummy.scale.set(s.sx, 1, s.sz);
        dummy.updateMatrix();
        radialInstRef.current!.setMatrixAt(idx, dummy.matrix);

        const shade = 1.0 - (s.opacityScale ?? 1.0) * 0.15;
        color.setRGB(shade, shade, shade);
        radialInstRef.current!.setColorAt(idx, color);
      });
      radialInstRef.current.instanceMatrix.needsUpdate = true;
      if (radialInstRef.current.instanceColor) radialInstRef.current.instanceColor.needsUpdate = true;
      radialInstRef.current.computeBoundingSphere();
    }

    if (stripInstRef.current) {
      stripSpecs.forEach((s, idx) => {
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, s.rotY ?? 0, 0);
        dummy.scale.set(s.sx, 1, s.sz);
        dummy.updateMatrix();
        stripInstRef.current!.setMatrixAt(idx, dummy.matrix);

        const shade = 1.0 - (s.opacityScale ?? 1.0) * 0.15;
        color.setRGB(shade, shade, shade);
        stripInstRef.current!.setColorAt(idx, color);
      });
      stripInstRef.current.instanceMatrix.needsUpdate = true;
      if (stripInstRef.current.instanceColor) stripInstRef.current.instanceColor.needsUpdate = true;
      stripInstRef.current.computeBoundingSphere();
    }
  }, [radialSpecs, stripSpecs, wireframe]);

  if (wireframe) return null;

  return (
    <group>
      {/* Baked silhouette ContactShadows at the Entrance Arch & Reception Focal Zone (high tier only; AO pools cover all tiers) */}
      {qualityTier === "high" && (
        <ContactShadows
          position={[0, 0.012, 36.8]}
          scale={18}
          resolution={512}
          blur={2.2}
          far={6.5}
          opacity={0.38}
          color="#15253b"
          frames={1}
        />
      )}

      {/* Analytical Soft Radial Contact-AO Pools (Columns, 36 Tables, 216 Chairs, Trees, Pedestals) */}
      <instancedMesh
        ref={radialInstRef}
        args={[quadGeo, undefined, radialSpecs.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
        renderOrder={1}
      >
        <meshBasicMaterial
          map={radialTex}
          transparent
          opacity={0.8}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </instancedMesh>

      {/* Analytical Soft Crevice & Riser AO Strips (Stairs, Stage Risers, Wall Baseboards, Hedges) */}
      <instancedMesh
        ref={stripInstRef}
        args={[quadGeo, undefined, stripSpecs.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
        renderOrder={1}
      >
        <meshBasicMaterial
          map={stripTex}
          transparent
          opacity={0.74}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </instancedMesh>
    </group>
  );
}
