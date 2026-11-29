"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { OCEAN_WATER_Y } from "@/world/waterfront/coastalLayout";
import { getCoastalTerrainTextures } from "@/world/waterfront/coastalTerrainTextures";

interface RealisticBayVesselsProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

/** Merges geometries preserving position + normal (and optional UV) into a single instanced BufferGeometry */
function mergeSimpleGeometries(geos: THREE.BufferGeometry[], includeUv = false): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  for (const raw of geos) {
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      if (includeUv) {
        uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      }
    }
    if (g !== raw) g.dispose();
    raw.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  if (includeUv) {
    merged.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  }
  merged.computeBoundingSphere();
  return merged;
}

function makeTube(p0: THREE.Vector3, p1: THREE.Vector3, rad = 0.03, segs = 6): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(rad, rad, Math.max(0.01, len), segs);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5),
    q,
    new THREE.Vector3(1, 1, 1),
  );
  g.applyMatrix4(m);
  return g;
}

/** Builds a curved tubular stainless steel railing with vertical stanchion posts along a polyline */
function buildRailPolyline(
  pts: [number, number, number][],
  railH: number,
  railRad = 0.032,
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y, z] = pts[i];
    parts.push(makeTube(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + railH, z), railRad * 0.85, 5));
    if (i < pts.length - 1) {
      const [nx, ny, nz] = pts[i + 1];
      parts.push(
        makeTube(new THREE.Vector3(x, y + railH, z), new THREE.Vector3(nx, ny + railH, nz), railRad, 5),
      );
      parts.push(
        makeTube(
          new THREE.Vector3(x, y + railH * 0.5, z),
          new THREE.Vector3(nx, ny + railH * 0.5, nz),
          railRad * 0.65,
          5,
        ),
      );
    }
  }
  return parts;
}

/**
 * Lofted sleek naval hull / cabin band with flared bow sheer, hydrodynamic curvature,
 * top deck cap AND bottom cap so every hull and cabin tier looks solid and sculpted from all angles.
 */
function createLoftedHullBand(
  length: number,
  maxBeam: number,
  yBottom: number,
  yTop: number,
  bottomScale: number,
  bowSheerRise: number,
  bowSharpness = 0.72,
  offsetX = 0,
  topScale = 1.0,
): THREE.BufferGeometry {
  const stations = 18;
  const positions: number[] = [];
  const indices: number[] = [];

  const halfBeamAt = (u: number) => {
    if (u < 0.22) return maxBeam * (0.76 + 0.24 * Math.sin((u / 0.22) * (Math.PI * 0.5)));
    const bowT = (u - 0.22) / 0.78;
    return maxBeam * Math.pow(Math.max(0, 1.0 - bowT * bowT), bowSharpness);
  };

  for (let i = 0; i <= stations; i++) {
    const u = i / stations;
    const z = THREE.MathUtils.lerp(-length * 0.48, length * 0.52, u);
    const sheer = Math.pow(u, 2.2) * bowSheerRise;
    const hbBase = halfBeamAt(u);
    const hbTop = hbBase * topScale;
    const hbBot = hbBase * bottomScale;
    const yt = yTop + sheer;
    const yb = yBottom + sheer * 0.35;

    positions.push(
      offsetX - hbBot, yb, z,
      offsetX - hbTop, yt, z,
      offsetX + hbTop, yt, z,
      offsetX + hbBot, yb, z,
    );
  }

  for (let i = 0; i < stations; i++) {
    const r0 = i * 4;
    const r1 = (i + 1) * 4;
    // Left hull side
    indices.push(r0 + 0, r1 + 0, r1 + 1, r0 + 0, r1 + 1, r0 + 1);
    // Right hull side
    indices.push(r0 + 3, r0 + 2, r1 + 2, r0 + 3, r1 + 2, r1 + 3);
    // Top deck cap
    indices.push(r0 + 1, r1 + 1, r1 + 2, r0 + 1, r1 + 2, r0 + 2);
    // Bottom hull cap
    indices.push(r0 + 0, r0 + 3, r1 + 3, r0 + 0, r1 + 3, r1 + 0);
  }
  // Transom stern cap
  indices.push(0, 1, 2, 0, 2, 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved wind-billowing triangular sail with clean UVs (u = chord 0..1, v = height 0..1)
 * so the coastal resort stripes & 5 dark horizontal batten ribs in `catamaranSailMap` align across the sail.
 */
function createUVBillowingSail(
  tack: [number, number, number],
  head: [number, number, number],
  clew: [number, number, number],
  camberX: number,
  segsU = 9,
  segsV = 14,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const grid: number[][] = [];

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV;
    const rowCols = Math.max(1, Math.round((1 - v) * segsU));
    const row: number[] = [];
    for (let iu = 0; iu <= rowCols; iu++) {
      const u = rowCols === 0 ? 0 : iu / rowCols;
      const wHead = v;
      const wClew = (1 - v) * u;
      const wTack = (1 - v) * (1 - u);

      const xBase = tack[0] * wTack + clew[0] * wClew + head[0] * wHead;
      const yBase = tack[1] * wTack + clew[1] * wClew + head[1] * wHead;
      const zBase = tack[2] * wTack + clew[2] * wClew + head[2] * wHead;

      const belly = Math.sin(u * Math.PI) * Math.sin(Math.pow(1 - v, 0.72) * Math.PI);
      const x = xBase + camberX * belly;

      row.push(positions.length / 3);
      positions.push(x, yBase, zBase);
      uvs.push(u, v);
    }
    grid.push(row);
  }

  for (let iv = 0; iv < segsV; iv++) {
    const r0 = grid[iv];
    const r1 = grid[iv + 1];
    let i0 = 0;
    let i1 = 0;
    while (i0 < r0.length - 1 || i1 < r1.length - 1) {
      const f0 = r0.length > 1 ? (i0 + 0.5) / (r0.length - 1) : 2;
      const f1 = r1.length > 1 ? (i1 + 0.5) / (r1.length - 1) : 2;
      if (i0 < r0.length - 1 && (i1 >= r1.length - 1 || f0 <= f1)) {
        indices.push(r0[i0], r0[i0 + 1], r1[i1]);
        i0++;
      } else {
        indices.push(r0[i0], r1[i1 + 1], r1[i1]);
        i1++;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// A. LUXURY RESORT SAILING CATAMARAN SUITE (Sunreef / Lagoon 55 Style — ~15.2m x 7.2m)
//    Wave-piercing twin hulls, streamlined teardrop panoramic coachroof,
//    per-vessel colorful hull cove stripes & boom lazy-bag, warm honey-teak decks
//    & gunwale rails, coral-terracotta sunpads, sapphire tinted glass & resort sails!
// ============================================================================
function buildSailingCatamaranSuite() {
  const hullOffsetX = 2.45;

  // 1. Sculpted Pearl-Ivory Wave-Piercing Twin Hulls + Aerodynamic Gull-Wing Bridgedeck & Coachroof
  const hullL = createLoftedHullBand(14.8, 0.98, -0.38, 1.58, 0.64, 0.34, 0.62, -hullOffsetX, 0.94);
  const hullR = createLoftedHullBand(14.8, 0.98, -0.38, 1.58, 0.64, 0.34, 0.62, hullOffsetX, 0.94);

  // Streamlined tapered bridgedeck platform (no flat blocky front face!)
  const bridgedeck = createLoftedHullBand(9.6, 2.38, 1.05, 1.62, 0.86, 0.14, 0.72, 0, 0.98);
  bridgedeck.translate(0, 0, -0.45);

  // Sculpted aerodynamic coachroof cabin base & overhanging sun-canopy roof
  const coachroofBase = createLoftedHullBand(6.6, 2.08, 1.58, 2.02, 0.96, 0.08, 0.76, 0, 0.92);
  coachroofBase.translate(0, 0, -0.55);
  const saloonRoof = createLoftedHullBand(7.4, 2.15, 2.86, 3.12, 0.94, 0.06, 0.78, 0, 0.88);
  saloonRoof.translate(0, 0, -0.85);
  const flybridgeHardtop = createLoftedHullBand(4.5, 1.65, 3.88, 4.06, 0.95, 0.04, 0.80, 0, 0.92);
  flybridgeHardtop.translate(0, 0, -1.15);

  // Forward crossbeam & bowsprit A-frame
  const fwdCrossbeam = new THREE.CylinderGeometry(0.14, 0.14, 5.1, 8);
  fwdCrossbeam.rotateZ(Math.PI / 2);
  fwdCrossbeam.translate(0, 1.54, 5.9);

  // Raked aerodynamic mullions & flybridge hardtop supports
  const pillarCoords: [number, number, number, number][] = [
    [-1.88, 2.42, 1.65, -0.25],
    [1.88, 2.42, 1.65, -0.25],
    [-1.96, 2.42, -1.55, 0.0],
    [1.96, 2.42, -1.55, 0.0],
    [-1.85, 2.42, -3.85, 0.18],
    [1.85, 2.42, -3.85, 0.18],
    [-1.35, 3.52, -1.85, -0.15],
    [1.35, 3.52, -1.85, -0.15],
  ];
  const pillars = pillarCoords.map(([px, py, pz, tiltX]) => {
    const p = new THREE.BoxGeometry(0.16, 1.15, 0.22);
    p.rotateX(tiltX);
    p.translate(px, py, pz);
    return p;
  });

  const whiteBody = mergeSimpleGeometries([
    hullL,
    hullR,
    bridgedeck,
    coachroofBase,
    saloonRoof,
    flybridgeHardtop,
    fwdCrossbeam,
    ...pillars,
  ]);

  // 2. Per-Vessel Colored Livery Accents (Hull Sheer Stripes, Waterline Boot-Top, Coachroof Trim & Boom Lazy-Bag)
  const hullStripeL = createLoftedHullBand(14.5, 1.01, 0.88, 1.24, 0.98, 0.32, 0.62, -hullOffsetX, 0.99);
  const hullStripeR = createLoftedHullBand(14.5, 1.01, 0.88, 1.24, 0.98, 0.32, 0.62, hullOffsetX, 0.99);
  const waterlineL = createLoftedHullBand(14.3, 0.84, -0.05, 0.18, 0.94, 0.14, 0.62, -hullOffsetX, 0.98);
  const waterlineR = createLoftedHullBand(14.3, 0.84, -0.05, 0.18, 0.94, 0.14, 0.62, hullOffsetX, 0.98);
  const roofTrim = createLoftedHullBand(7.45, 2.18, 2.94, 3.06, 0.99, 0.06, 0.78, 0, 0.96);
  roofTrim.translate(0, 0, -0.85);

  // Colored triangle lazy-bag hugging the boom foot of the mainsail + masthead pennant
  const bagShape = new THREE.Shape();
  bagShape.moveTo(0, 0);
  bagShape.lineTo(-6.2, 0);
  bagShape.lineTo(-5.95, 0.34);
  bagShape.lineTo(0, 1.18);
  bagShape.closePath();
  const boomBag = new THREE.ExtrudeGeometry(bagShape, { depth: 0.28, bevelEnabled: false });
  boomBag.rotateY(Math.PI / 2);
  boomBag.translate(-0.14, 3.65, 0.72);

  const pennant = new THREE.ConeGeometry(0.24, 1.45, 4);
  pennant.rotateX(-Math.PI / 2);
  pennant.translate(0, 18.2, 0.05);

  const royalBlueAccents = mergeSimpleGeometries([
    hullStripeL,
    hullStripeR,
    waterlineL,
    waterlineR,
    roofTrim,
    boomBag,
    pennant,
  ]);

  // 3. Tinted Sapphire-Teal Wrap-Around Saloon Panorama Glass & Hull Windows
  const salGlassCore = createLoftedHullBand(5.9, 1.96, 1.88, 2.88, 0.98, 0.06, 0.76, 0, 0.90);
  salGlassCore.translate(0, 0, -0.42);
  const hullWinL = new THREE.BoxGeometry(0.14, 0.26, 4.6);
  hullWinL.translate(-hullOffsetX - 0.92, 0.62, -0.4);
  const hullWinR = new THREE.BoxGeometry(0.14, 0.26, 4.6);
  hullWinR.translate(hullOffsetX + 0.92, 0.62, -0.4);
  const darkGlass = mergeSimpleGeometries([salGlassCore, hullWinL, hullWinR]);

  // 4. Warm Honey-Teak Decks, Raised Outer Gunwale Cap-Rails & Stepped Transom Swim Stairs
  const aftTeak = new THREE.BoxGeometry(4.6, 0.14, 3.1);
  aftTeak.translate(0, 1.62, -4.15);
  const flyTeak = new THREE.BoxGeometry(3.1, 0.12, 3.2);
  flyTeak.translate(0, 3.14, -1.1);
  const trampNet = new THREE.BoxGeometry(3.8, 0.08, 2.9);
  trampNet.translate(0, 1.48, 4.2);
  // Visible warm teak outer gunwale cap-rails along both hulls + stern swim steps
  const gunwaleTeakL = createLoftedHullBand(14.4, 0.96, 1.54, 1.68, 0.95, 0.34, 0.62, -hullOffsetX, 0.92);
  const gunwaleTeakR = createLoftedHullBand(14.4, 0.96, 1.54, 1.68, 0.95, 0.34, 0.62, hullOffsetX, 0.92);
  const sternStepL = new THREE.BoxGeometry(1.45, 0.24, 1.35);
  sternStepL.translate(-hullOffsetX, 0.45, -7.1);
  const sternStepR = new THREE.BoxGeometry(1.45, 0.24, 1.35);
  sternStepR.translate(hullOffsetX, 0.45, -7.1);
  const decks = mergeSimpleGeometries([
    aftTeak,
    flyTeak,
    trampNet,
    gunwaleTeakL,
    gunwaleTeakR,
    sternStepL,
    sternStepR,
  ]);

  // 5. Gleaming Anodized Mast, Boom, Spreaders, Twin Forestays & Perimeter Railings
  const mast = new THREE.CylinderGeometry(0.09, 0.135, 15.2, 10);
  mast.translate(0, 10.7, 0.78);
  const boom = new THREE.CylinderGeometry(0.08, 0.09, 6.4, 8);
  boom.rotateX(Math.PI / 2);
  boom.translate(0, 3.72, -2.42);
  const spread1 = new THREE.CylinderGeometry(0.03, 0.035, 2.7, 6);
  spread1.rotateZ(Math.PI / 2);
  spread1.translate(0, 9.2, 0.78);
  const spread2 = new THREE.CylinderGeometry(0.025, 0.03, 1.9, 6);
  spread2.rotateZ(Math.PI / 2);
  spread2.translate(0, 13.4, 0.78);

  const forestay = makeTube(new THREE.Vector3(0, 17.8, 0.78), new THREE.Vector3(0, 1.72, 6.75), 0.022, 5);
  const innerStay = makeTube(new THREE.Vector3(0, 14.8, 0.78), new THREE.Vector3(0, 1.68, 4.95), 0.018, 5);
  const shroudL = makeTube(new THREE.Vector3(0, 17.1, 0.78), new THREE.Vector3(-3.2, 1.68, 0.1), 0.022, 5);
  const shroudR = makeTube(new THREE.Vector3(0, 17.1, 0.78), new THREE.Vector3(3.2, 1.68, 0.1), 0.022, 5);
  const bowsprit = makeTube(new THREE.Vector3(0, 1.54, 5.7), new THREE.Vector3(0, 1.72, 6.95), 0.055, 6);

  const railL = buildRailPolyline(
    [
      [-3.15, 1.66, -6.2],
      [-3.22, 1.66, -2.6],
      [-3.22, 1.66, 1.6],
      [-3.02, 1.74, 4.8],
      [-2.48, 1.84, 6.8],
    ],
    0.74,
    0.03,
  );
  const railR = buildRailPolyline(
    [
      [3.15, 1.66, -6.2],
      [3.22, 1.66, -2.6],
      [3.22, 1.66, 1.6],
      [3.02, 1.74, 4.8],
      [2.48, 1.84, 6.8],
    ],
    0.74,
    0.03,
  );
  const metalRigAndRails = mergeSimpleGeometries([
    mast,
    boom,
    spread1,
    spread2,
    forestay,
    innerStay,
    shroudL,
    shroudR,
    bowsprit,
    ...railL,
    ...railR,
  ]);

  // 6. Sunset-Coral Resort Sunpad Cushions, Aft Lounge Daybed & SOLAS Rescue Lifebuoys
  const fwdSunpad = new THREE.BoxGeometry(3.2, 0.26, 1.65);
  fwdSunpad.translate(0, 1.76, 2.25);
  const aftDaybed = new THREE.BoxGeometry(3.4, 0.32, 1.35);
  aftDaybed.translate(0, 1.82, -4.85);
  const flySunpad = new THREE.BoxGeometry(2.3, 0.24, 1.7);
  flySunpad.translate(0, 3.28, -1.25);
  const buoyL = new THREE.TorusGeometry(0.38, 0.10, 8, 16);
  buoyL.rotateY(Math.PI / 2);
  buoyL.translate(-3.24, 2.02, -5.35);
  const buoyR = new THREE.TorusGeometry(0.38, 0.10, 8, 16);
  buoyR.rotateY(Math.PI / 2);
  buoyR.translate(3.24, 2.02, -5.35);
  const orangeLifebuoy = mergeSimpleGeometries([fwdSunpad, aftDaybed, flySunpad, buoyL, buoyR]);

  // 7. Full-Battened Resort Mainsail + Overlapping Genoa + Forward Staysail (UV-mapped with colorful bands!)
  const mainsail = createUVBillowingSail(
    [0, 4.02, 0.68],
    [0, 18.0, 0.72],
    [0, 3.78, -5.55],
    0.96,
  );
  const genoa = createUVBillowingSail(
    [0, 1.88, 6.72],
    [0, 17.3, 0.88],
    [0, 2.15, 1.15],
    0.74,
  );
  const staysail = createUVBillowingSail(
    [0, 1.82, 4.85],
    [0, 14.3, 0.84],
    [0, 2.05, 1.75],
    0.52,
  );
  const battenedSails = mergeSimpleGeometries([mainsail, genoa, staysail], true);

  return {
    whiteBody,
    royalBlueAccents,
    darkGlass,
    decks,
    metalRigAndRails,
    orangeLifebuoy,
    battenedSails,
  };
}

// ============================================================================
// B. 35m LUXURY TRI-DECK SUPERYACHT SUITE (Italian Benetti / Riva Style — ~35m x 7.4m)
//    Painted deep-marine lower hull livery, coral-gold boot stripe, pearl-ivory
//    streamlined 3-deck superstructure, visible honey-teak gunwales & beach club,
//    sapphire tinted panorama glass, coral-terracotta sunpads, aqua Jacuzzi pool
//    & live rotating radar scanner!
// ============================================================================
function buildTriDeckSuperyachtSuite() {
  // 1. Per-Yacht Painted Lower Hull Band & Fashion-Plate Accent Arch (Colored via setColorAt!)
  const lowerPaintedHull = createLoftedHullBand(34.2, 3.55, -0.25, 2.25, 0.72, 0.95, 0.64, 0, 0.98);
  const radarArchAccent = createLoftedHullBand(7.5, 2.35, 8.95, 9.22, 0.98, 0.05, 0.78, 0, 0.94);
  radarArchAccent.translate(0, 0, -4.8);
  const coloredHullLivery = mergeSimpleGeometries([lowerPaintedHull, radarArchAccent]);

  // 2. Sculpted Pearl-Ivory Upper Hull Bulwark & Streamlined 3-Deck Superstructure
  const upperIvoryHull = createLoftedHullBand(34.8, 3.68, 2.22, 3.25, 0.97, 1.25, 0.64, 0, 1.0);

  // Main Deck (Deck 1) streamlined overhanging superstructure
  const deck1Base = createLoftedHullBand(24.5, 3.35, 3.18, 3.62, 0.98, 0.14, 0.74, 0, 0.97);
  deck1Base.translate(0, 0, -2.6);
  const deck1Roof = createLoftedHullBand(23.8, 3.32, 4.98, 5.45, 0.97, 0.14, 0.76, 0, 0.94);
  deck1Roof.translate(0, 0, -3.1);

  // Sweeping Signature Curved S-Arch Side Superstructure Wings (Benetti/Riva Fashion Plates)
  const makeSideWing = (side: -1 | 1) => {
    const s = new THREE.Shape();
    s.moveTo(-15.5, 2.95);
    s.lineTo(-11.2, 3.15);
    s.bezierCurveTo(-7.5, 4.6, -3.8, 5.4, 2.8, 5.45);
    s.lineTo(6.2, 5.45);
    s.lineTo(6.2, 5.05);
    s.bezierCurveTo(-1.2, 5.0, -6.0, 4.65, -9.6, 2.95);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false, curveSegments: 16 });
    g.rotateY(Math.PI / 2);
    g.translate(side * 3.12 - 0.18, 0, 0);
    return g;
  };
  const wingL = makeSideWing(-1);
  const wingR = makeSideWing(1);

  // Upper Bridge Deck (Deck 2) streamlined cabin & overhanging sundeck slab
  const deck2Body = createLoftedHullBand(16.4, 2.75, 5.42, 7.18, 0.96, 0.10, 0.78, 0, 0.90);
  deck2Body.translate(0, 0, -3.5);
  const deck2Roof = createLoftedHullBand(17.6, 2.88, 7.14, 7.62, 0.96, 0.08, 0.78, 0, 0.92);
  deck2Roof.translate(0, 0, -4.1);

  // Deck 3 (Sundeck) cantilevered aerodynamic hardtop canopy + angled wing masts
  const deck3Hardtop = createLoftedHullBand(10.8, 2.28, 9.18, 9.52, 0.96, 0.06, 0.80, 0, 0.88);
  deck3Hardtop.translate(0, 0, -4.6);
  const archSupL = new THREE.BoxGeometry(0.34, 1.95, 1.55);
  archSupL.rotateX(-0.26);
  archSupL.translate(-2.05, 8.38, -5.8);
  const archSupR = new THREE.BoxGeometry(0.34, 1.95, 1.55);
  archSupR.rotateX(-0.26);
  archSupR.translate(2.05, 8.38, -5.8);

  // Twin Satellite Communication Radome Spheres + Pedestals + Central Mast Tower
  const radomeBaseL = new THREE.CylinderGeometry(0.36, 0.50, 0.75, 12);
  radomeBaseL.translate(-1.45, 9.82, -4.1);
  const radomeBallL = new THREE.SphereGeometry(0.72, 14, 12);
  radomeBallL.translate(-1.45, 10.62, -4.1);
  const radomeBaseR = new THREE.CylinderGeometry(0.36, 0.50, 0.75, 12);
  radomeBaseR.translate(1.45, 9.82, -4.1);
  const radomeBallR = new THREE.SphereGeometry(0.72, 14, 12);
  radomeBallR.translate(1.45, 10.62, -4.1);
  const mastPedestal = new THREE.CylinderGeometry(0.24, 0.45, 2.4, 10);
  mastPedestal.translate(0, 10.6, -4.55);

  // Structural Mullions dividing the Deck 1 & Deck 2 Panorama Glass
  const mullions: THREE.BufferGeometry[] = [];
  [-1, 1].forEach((side) => {
    [-8.6, -5.6, -2.5, 0.6, 3.4].forEach((mz) => {
      const m1 = new THREE.BoxGeometry(0.18, 1.68, 0.26);
      m1.translate(side * 3.08, 4.25, mz);
      mullions.push(m1);
    });
    [-7.4, -4.5, -1.6, 1.3].forEach((mz) => {
      const m2 = new THREE.BoxGeometry(0.18, 1.56, 0.24);
      m2.translate(side * 2.56, 6.32, mz);
      mullions.push(m2);
    });
  });

  const whiteSuperstructure = mergeSimpleGeometries([
    upperIvoryHull,
    deck1Base,
    deck1Roof,
    wingL,
    wingR,
    deck2Body,
    deck2Roof,
    deck3Hardtop,
    archSupL,
    archSupR,
    radomeBaseL,
    radomeBallL,
    radomeBaseR,
    radomeBallR,
    mastPedestal,
    ...mullions,
  ]);

  // 3. Coral-Gold Boot-Top Waterline Stripe, Sunpads, Cushions & Stern Yacht Ensign Flag
  const bootStripe = createLoftedHullBand(34.3, 3.34, -0.35, 0.24, 0.96, 0.35, 0.64, 0, 0.99);
  const goldChineStripe = createLoftedHullBand(34.7, 3.64, 2.12, 2.34, 0.99, 1.15, 0.64, 0, 1.0);
  const fwdSunpad = createLoftedHullBand(6.2, 1.85, 3.35, 3.85, 0.95, 0.18, 0.72, 0, 0.86);
  fwdSunpad.translate(0, 0, 10.8);
  const upperSunpad = new THREE.BoxGeometry(3.5, 0.45, 2.3);
  upperSunpad.translate(0, 5.68, 3.1);
  const aftLoungePad = new THREE.BoxGeometry(3.8, 0.48, 2.2);
  aftLoungePad.translate(0, 3.32, -13.2);
  const sundeckPad = new THREE.BoxGeometry(3.2, 0.42, 2.4);
  sundeckPad.translate(0, 7.82, -7.8);
  // Stern crimson-coral yacht ensign flag
  const sternFlag = new THREE.BoxGeometry(0.08, 0.95, 1.55);
  sternFlag.rotateX(0.18);
  sternFlag.translate(0, 4.15, -17.2);

  const coralGoldAccents = mergeSimpleGeometries([
    bootStripe,
    goldChineStripe,
    fwdSunpad,
    upperSunpad,
    aftLoungePad,
    sundeckPad,
    sternFlag,
  ]);

  // 4. Warm Golden Honey-Teak Decks, Raised Outer Gunwale Cap-Rails & Beach-Club Transom Steps
  const gunwaleTeakCap = createLoftedHullBand(34.9, 3.74, 3.18, 3.38, 0.99, 1.25, 0.64, 0, 0.97);
  const deck1TeakBelt = createLoftedHullBand(24.0, 3.38, 5.38, 5.54, 0.99, 0.14, 0.76, 0, 0.97);
  deck1TeakBelt.translate(0, 0, -3.1);
  const foredeckTeak = createLoftedHullBand(11.5, 2.95, 3.12, 3.36, 0.95, 0.45, 0.66, 0, 0.92);
  foredeckTeak.translate(0, 0, 10.4);
  const mainAftTeak = new THREE.BoxGeometry(5.9, 0.22, 5.6);
  mainAftTeak.translate(0, 3.05, -12.8);
  const swimStepMid = new THREE.BoxGeometry(5.8, 0.35, 1.8);
  swimStepMid.translate(0, 1.65, -15.6);
  const swimPlatformTeak = new THREE.BoxGeometry(6.1, 0.28, 2.8);
  swimPlatformTeak.translate(0, 0.58, -16.8);
  const upperTerraceTeak = new THREE.BoxGeometry(5.1, 0.18, 4.8);
  upperTerraceTeak.translate(0, 5.48, 3.4);
  const sunDeckTeak = new THREE.BoxGeometry(4.6, 0.18, 8.2);
  sunDeckTeak.translate(0, 7.64, -4.6);

  const teakDecks = mergeSimpleGeometries([
    gunwaleTeakCap,
    deck1TeakBelt,
    foredeckTeak,
    mainAftTeak,
    swimStepMid,
    swimPlatformTeak,
    upperTerraceTeak,
    sunDeckTeak,
  ]);

  // 5. Reflective Sapphire-Teal Tinted Marine Glass, Raked Bridge Windshield & Sundeck Jacuzzi Pool
  const deck1Glass = createLoftedHullBand(16.8, 3.02, 3.55, 5.02, 0.98, 0.10, 0.76, 0, 0.94);
  deck1Glass.translate(0, 0, -2.2);
  const bridgeGlass = createLoftedHullBand(13.2, 2.52, 5.55, 7.16, 0.98, 0.10, 0.78, 0, 0.88);
  bridgeGlass.translate(0, 0, -3.0);
  const deck3LoungeGlass = createLoftedHullBand(6.8, 2.02, 7.62, 9.18, 0.98, 0.06, 0.80, 0, 0.92);
  deck3LoungeGlass.translate(0, 0, -4.8);
  // Luminous sundeck Jacuzzi pool basin
  const jacuzziWater = new THREE.CylinderGeometry(1.35, 1.25, 0.55, 14);
  jacuzziWater.translate(0, 7.88, -1.2);

  // Recessed rectangular lower-deck hull portholes along both sides
  const hullWindows: THREE.BufferGeometry[] = [];
  [-1, 1].forEach((side) => {
    [-9.2, -4.6, -0.6, 3.8, 7.8, 11.2].forEach((wz, idx) => {
      const wLen = idx < 2 ? 2.65 : idx < 4 ? 1.75 : 0.95;
      const wH = idx < 2 ? 0.74 : 0.48;
      const hw = new THREE.BoxGeometry(0.22, wH, wLen);
      const xAtZ = side * (idx < 3 ? 3.52 : idx === 3 ? 3.32 : idx === 4 ? 2.86 : 2.24);
      hw.translate(xAtZ, 1.38 + (idx > 3 ? 0.26 : 0), wz);
      hullWindows.push(hw);
    });
  });

  const smokedGlass = mergeSimpleGeometries([
    deck1Glass,
    bridgeGlass,
    deck3LoungeGlass,
    jacuzziWater,
    ...hullWindows,
  ]);

  // 6. Gleaming Stainless Steel Curved Bow Guardrails, Upper Deck Balcony Railings & VHF Antennas
  const bowRailL = buildRailPolyline(
    [
      [-3.35, 3.35, 5.2],
      [-3.05, 3.55, 9.2],
      [-2.32, 3.92, 13.0],
      [-1.18, 4.30, 15.8],
      [0.0, 4.52, 17.6],
    ],
    0.82,
    0.038,
  );
  const bowRailR = buildRailPolyline(
    [
      [3.35, 3.35, 5.2],
      [3.05, 3.55, 9.2],
      [2.32, 3.92, 13.0],
      [1.18, 4.30, 15.8],
      [0.0, 4.52, 17.6],
    ],
    0.82,
    0.038,
  );
  const upperBalconyRail = buildRailPolyline(
    [
      [-2.75, 5.52, 1.6],
      [-2.58, 5.52, 4.8],
      [-1.55, 5.55, 6.05],
      [0.0, 5.58, 6.45],
      [1.55, 5.55, 6.05],
      [2.58, 5.52, 4.8],
      [2.75, 5.52, 1.6],
    ],
    0.84,
    0.034,
  );
  const vhfL = makeTube(new THREE.Vector3(-1.92, 9.5, -2.8), new THREE.Vector3(-1.92, 14.4, -2.8), 0.025, 5);
  const vhfR = makeTube(new THREE.Vector3(1.92, 9.5, -2.8), new THREE.Vector3(1.92, 14.4, -2.8), 0.025, 5);
  const flagStaff = makeTube(new THREE.Vector3(0, 3.05, -16.2), new THREE.Vector3(0, 4.75, -16.8), 0.035, 5);
  // Open-array marine radar scanner cross-bars
  const radarBar = new THREE.BoxGeometry(2.6, 0.22, 0.34);
  radarBar.translate(0, 11.95, -4.55);
  const stainlessMetals = mergeSimpleGeometries([
    ...bowRailL,
    ...bowRailR,
    ...upperBalconyRail,
    vhfL,
    vhfR,
    flagStaff,
    radarBar,
  ]);

  return {
    whiteSuperstructure,
    coloredHullLivery,
    coralGoldAccents,
    teakDecks,
    smokedGlass,
    stainlessMetals,
  };
}

/** Animated Bow Spray Wave + Kelvin V-Wake & turbulent turquoise-white stern prop-wash foam shader */
const WAKE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const WAKE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightMix;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.53);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    // vUv.y = 0 at bow stem (+14m ahead), vUv.y = 1 at far stern wake (-44m behind)
    float back = vUv.y;
    float side = abs(vUv.x - 0.5) * 2.0;

    // Expanding Kelvin V-wake arms starting right at the bow cutwater (back ≈ 0.08)
    float vEdge = 0.05 + back * 0.82;
    float armDist = abs(side - vEdge);
    float armWidth = mix(0.055, 0.21, back);
    float armMask = exp(-pow(armDist / armWidth, 2.0));

    // Bright churning bow wave splash right around the hull bow (back = 0.05..0.32)
    float bowSplash = exp(-pow((back - 0.16) / 0.11, 2.0)) * exp(-pow((side - 0.18) / 0.14, 2.0));

    // Turbulent aerated prop-wash center ribbon trailing behind the stern
    float centerWash = exp(-pow(side / mix(0.13, 0.38, back), 2.0))
                     * smoothstep(0.14, 0.28, back)
                     * (1.0 - smoothstep(0.28, 0.88, back));

    // Fast-streaming water foam advection (visibly flowing backward as the boat cruises!)
    float n1 = noise2(vec2(vUv.x * 13.0, back * 18.0 - uTime * 3.8));
    float n2 = noise2(vec2(vUv.x * 28.0 + 3.1, back * 34.0 - uTime * 5.9));
    float foamTex = smoothstep(0.20, 0.78, n1 * 0.60 + n2 * 0.40);

    float fadeEnds = smoothstep(0.01, 0.09, back) * (1.0 - smoothstep(0.32, 1.0, back));
    float intensity = (armMask * 0.82 + centerWash * 0.74 + bowSplash * 1.15);
    float alpha = clamp(intensity * (0.35 + 0.65 * foamTex) * fadeEnds * mix(0.84, 0.42, uNightMix), 0.0, 0.92);
    if (alpha < 0.015) discard;

    // Blend aerated turquoise-mint subsurface water glow into crisp white surface foam
    vec3 dayAquaFoam = mix(vec3(0.42, 0.92, 0.90), vec3(0.98, 0.995, 1.0), clamp(intensity * foamTex, 0.0, 1.0));
    vec3 nightFoam   = vec3(0.36, 0.52, 0.72);
    vec3 col = mix(dayAquaFoam, nightFoam, uNightMix);
    gl_FragColor = vec4(col, alpha);
  }
`;

interface VesselRoute {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
  scale: number;
  dir: 1 | -1;
  wobbleAmp: number;
  wobbleFreq: number;
  accentColor: string;
}

/**
 * Wide, Sweeping Open-Sea Cruising Routes:
 * - Large radii (`rx`/`rz` = 45m..115m) + realistic cruising angular speeds (`0.052..0.078 rad/s`)
 *   give linear speeds of ~4.8 to 7.6 m/s (10–15 knots!) so boats visibly glide across the horizon
 *   instead of sitting stationary in one spot!
 * - Every route stays safely outside the 78m x 156m peninsula promenade buffer (>75m offshore).
 */
const CATAMARAN_ROUTES: VesselRoute[] = [
  // 1. Southern Panoramic Bay Cruiser (sweeps 190m wide across the southern ocean horizon!)
  {
    cx: -14,
    cz: 168,
    rx: 96,
    rz: 26,
    speed: 0.068,
    phase: 0.35,
    scale: 1.06,
    dir: 1,
    wobbleAmp: 9,
    wobbleFreq: 2,
    accentColor: "#1658c0", // Royal Aegean Blue
  },
  // 2. East-Southeast Coastal Regatta Catamaran (cruises along the eastern bay channel)
  {
    cx: 138,
    cz: 42,
    rx: 32,
    rz: 92,
    speed: 0.064,
    phase: 1.85,
    scale: 1.04,
    dir: -1,
    wobbleAmp: 8,
    wobbleFreq: 2,
    accentColor: "#e04f26", // Sunset Terracotta-Coral
  },
  // 3. West-Southwest Bay Cruiser (glides across the western sea & past the green mountain cape)
  {
    cx: -136,
    cz: 36,
    rx: 34,
    rz: 94,
    speed: 0.066,
    phase: 3.10,
    scale: 1.05,
    dir: 1,
    wobbleAmp: 8,
    wobbleFreq: 2,
    accentColor: "#0e8a88", // Tropical Emerald-Teal
  },
  // 4. Far Southern Horizon Spinnaker Cruiser (long East-West passage across the open sea)
  {
    cx: 28,
    cz: 204,
    rx: 112,
    rz: 28,
    speed: 0.058,
    phase: 4.55,
    scale: 1.02,
    dir: -1,
    wobbleAmp: 10,
    wobbleFreq: 3,
    accentColor: "#c4283c", // Venetian Crimson-Red
  },
  // 5. Northern Bay Channel Cruiser (sweeps behind the palace across the northern sea)
  {
    cx: 12,
    cz: -144,
    rx: 98,
    rz: 26,
    speed: 0.062,
    phase: 5.45,
    scale: 1.02,
    dir: 1,
    wobbleAmp: 7,
    wobbleFreq: 2,
    accentColor: "#d98c1f", // Golden Amber-Ochre
  },
];

// 3 Tri-Deck 35m Luxury Superyachts cruising majestically on long open-bay passages
const SUPERYACHT_ROUTES: VesselRoute[] = [
  // 1. Hero Southern Bay Flagship Superyacht (sweeps broadly across the front ocean panorama)
  {
    cx: 18,
    cz: 184,
    rx: 108,
    rz: 28,
    speed: 0.052,
    phase: 1.15,
    scale: 0.98,
    dir: -1,
    wobbleAmp: 7,
    wobbleFreq: 2,
    accentColor: "#143462", // Deep Royal Navy Livery
  },
  // 2. Eastern Open-Bay Superyacht (cruises North-South along the eastern horizon)
  {
    cx: 152,
    cz: -12,
    rx: 34,
    rz: 96,
    speed: 0.048,
    phase: 2.75,
    scale: 0.96,
    dir: 1,
    wobbleAmp: 8,
    wobbleFreq: 2,
    accentColor: "#145668", // Metallic Aegean Teal-Blue Livery
  },
  // 3. Western Open-Bay Superyacht (cruises along the western bay overlook)
  {
    cx: -148,
    cz: -18,
    rx: 32,
    rz: 92,
    speed: 0.050,
    phase: 4.85,
    scale: 0.96,
    dir: -1,
    wobbleAmp: 7,
    wobbleFreq: 2,
    accentColor: "#5e2230", // Classic Venetian Burgundy-Bronze Livery
  },
];

const dummyObj = new THREE.Object3D();
const tempColor = new THREE.Color();

/**
 * Photorealistic Colorful & Actively Cruising Bay Fleet:
 * - 5 Luxury Resort Sailing Catamarans with colorful hull liveries, warm honey-teak decks,
 *   coral sunpads, tinted sapphire glass & multi-band resort Dacron sails
 * - 3 Tri-Deck 35m Luxury Superyachts with Royal Navy / Aegean Teal / Burgundy painted lower hulls,
 *   coral-gold waterline stripes, pearl-ivory superstructures, honey-teak beach clubs & aqua Jacuzzis
 * - Wide open-sea cruising trajectories (10–15 knots visible motion) + foaming bow spray & Kelvin V-wakes
 */
export function RealisticBayVessels({ wireframe }: RealisticBayVesselsProps) {
  const qualityTier = useWeddingStore((s) => s.qualityTier);
  const nightMode = useWeddingStore((s) => s.nightMode);
  const nightMixRef = useRef(nightMode ? 1 : 0);

  // Catamaran instanced refs
  const cWhiteRef = useRef<THREE.InstancedMesh>(null);
  const cBlueRef = useRef<THREE.InstancedMesh>(null);
  const cGlassRef = useRef<THREE.InstancedMesh>(null);
  const cDeckRef = useRef<THREE.InstancedMesh>(null);
  const cMetalRef = useRef<THREE.InstancedMesh>(null);
  const cBuoyRef = useRef<THREE.InstancedMesh>(null);
  const cSailRef = useRef<THREE.InstancedMesh>(null);

  // Tri-Deck Superyacht instanced refs
  const yWhiteRef = useRef<THREE.InstancedMesh>(null);
  const yLiveryRef = useRef<THREE.InstancedMesh>(null);
  const yCoralGoldRef = useRef<THREE.InstancedMesh>(null);
  const yTeakRef = useRef<THREE.InstancedMesh>(null);
  const yGlassRef = useRef<THREE.InstancedMesh>(null);
  const yMetalRef = useRef<THREE.InstancedMesh>(null);

  // Shared animated V-wakes & night glows
  const wakeInstRef = useRef<THREE.InstancedMesh>(null);
  const nightGlowGroupRef = useRef<THREE.Group>(null);

  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);
  const { catamaranSailMap, catamaranSailNormalMap } = useMemo(() => getCoastalTerrainTextures(), []);

  const catSuite = useMemo(() => buildSailingCatamaranSuite(), []);
  const yachtSuite = useMemo(() => buildTriDeckSuperyachtSuite(), []);

  const wakeGeo = useMemo(() => {
    // Extends from +12m at bow cutwater (bow wave splash) back to -44m behind stern (Kelvin V-wake)
    const g = new THREE.PlaneGeometry(16.5, 56.0);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, -16.0);
    return g;
  }, []);

  const wakeMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uNightMix: { value: 0 },
        },
        vertexShader: WAKE_VERTEX_SHADER,
        fragmentShader: WAKE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  const activeCatCount = qualityTier === "high" ? CATAMARAN_ROUTES.length : 4;
  const activeYachtCount = qualityTier === "high" ? SUPERYACHT_ROUTES.length : 2;
  const totalVessels = activeCatCount + activeYachtCount;

  // Assign distinct realistic nautical livery colors per catamaran & superyacht instance
  useEffect(() => {
    if (cBlueRef.current) {
      for (let i = 0; i < activeCatCount; i++) {
        tempColor.set(CATAMARAN_ROUTES[i].accentColor);
        cBlueRef.current.setColorAt(i, tempColor);
      }
      if (cBlueRef.current.instanceColor) {
        cBlueRef.current.instanceColor.needsUpdate = true;
      }
    }
    if (yLiveryRef.current) {
      for (let i = 0; i < activeYachtCount; i++) {
        tempColor.set(SUPERYACHT_ROUTES[i].accentColor);
        yLiveryRef.current.setColorAt(i, tempColor);
      }
      if (yLiveryRef.current.instanceColor) {
        yLiveryRef.current.instanceColor.needsUpdate = true;
      }
    }
  }, [activeCatCount, activeYachtCount]);

  useEffect(() => {
    wakeMat.wireframe = wireframe;
  }, [wakeMat, wireframe]);

  useEffect(() => {
    return () => {
      Object.values(catSuite).forEach((g) => g.dispose());
      Object.values(yachtSuite).forEach((g) => g.dispose());
      wakeGeo.dispose();
      wakeMat.dispose();
    };
  }, [catSuite, yachtSuite, wakeGeo, wakeMat]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const targetNight = nightMode ? 1 : 0;
    nightMixRef.current += (targetNight - nightMixRef.current) * Math.min(1, delta * 2.4);
    if (Math.abs(targetNight - nightMixRef.current) < 0.001) nightMixRef.current = targetNight;
    const nm = nightMixRef.current;

    wakeMat.uniforms.uTime.value = t;
    wakeMat.uniforms.uNightMix.value = nm;

    let wakeIdx = 0;

    // 1. Animate Sailing Catamarans (active open-sea cruising with natural wind-heel & wave pitch!)
    for (let i = 0; i < activeCatCount; i++) {
      const r = CATAMARAN_ROUTES[i];
      const ang = r.phase + t * r.speed * r.dir;
      const wobAngle = ang * r.wobbleFreq + r.phase;
      const bx = r.cx + Math.cos(ang) * r.rx + Math.sin(wobAngle) * r.wobbleAmp;
      const bz = r.cz + Math.sin(ang) * r.rz + Math.cos(wobAngle) * (r.wobbleAmp * 0.65);

      // Analytical tangent velocity for exact forward heading along the curved route
      const dAng = r.speed * r.dir;
      const vx = -Math.sin(ang) * r.rx * dAng + Math.cos(wobAngle) * r.wobbleAmp * r.wobbleFreq * dAng;
      const vz = Math.cos(ang) * r.rz * dAng - Math.sin(wobAngle) * (r.wobbleAmp * 0.65) * r.wobbleFreq * dAng;
      const heading = Math.atan2(vx, vz);

      const bobY = OCEAN_WATER_Y - 0.02 + Math.sin(t * 1.65 + r.phase * 3.0) * 0.14;
      // Subtle windward sailing heel + wave swell roll & pitch
      const windHeel = Math.sin(heading) * 0.042;
      const roll = windHeel + Math.sin(t * 1.35 + r.phase * 2.1) * 0.032;
      const pitch = -0.012 + Math.cos(t * 1.18 + r.phase * 1.7) * 0.026;

      dummyObj.position.set(bx, bobY, bz);
      dummyObj.rotation.set(pitch, heading, roll);
      dummyObj.scale.setScalar(r.scale);
      dummyObj.updateMatrix();

      cWhiteRef.current?.setMatrixAt(i, dummyObj.matrix);
      cBlueRef.current?.setMatrixAt(i, dummyObj.matrix);
      cGlassRef.current?.setMatrixAt(i, dummyObj.matrix);
      cDeckRef.current?.setMatrixAt(i, dummyObj.matrix);
      cMetalRef.current?.setMatrixAt(i, dummyObj.matrix);
      cBuoyRef.current?.setMatrixAt(i, dummyObj.matrix);
      cSailRef.current?.setMatrixAt(i, dummyObj.matrix);

      if (wakeInstRef.current) {
        dummyObj.position.set(bx, OCEAN_WATER_Y + 0.06, bz);
        dummyObj.rotation.set(0, heading, 0);
        dummyObj.scale.set(r.scale * 0.92, 1, r.scale * 0.88);
        dummyObj.updateMatrix();
        wakeInstRef.current.setMatrixAt(wakeIdx, dummyObj.matrix);
      }

      if (nightGlowGroupRef.current) {
        const sp = nightGlowGroupRef.current.children[wakeIdx] as THREE.Sprite | undefined;
        if (sp) {
          sp.position.set(bx, bobY + 2.4 * r.scale, bz);
          sp.visible = nm > 0.04;
          if (sp.visible) {
            const s = 4.2 + Math.sin(t * 1.8 + i) * 0.28;
            sp.scale.set(s, s, 1);
            (sp.material as THREE.SpriteMaterial).opacity = 0.72 * nm;
          }
        }
      }
      wakeIdx++;
    }

    // 2. Animate 35m Tri-Deck Luxury Superyachts (majestic open-bay cruising + turn banking!)
    for (let i = 0; i < activeYachtCount; i++) {
      const r = SUPERYACHT_ROUTES[i];
      const ang = r.phase + t * r.speed * r.dir;
      const wobAngle = ang * r.wobbleFreq + r.phase;
      const bx = r.cx + Math.cos(ang) * r.rx + Math.sin(wobAngle) * r.wobbleAmp;
      const bz = r.cz + Math.sin(ang) * r.rz + Math.cos(wobAngle) * (r.wobbleAmp * 0.65);

      const dAng = r.speed * r.dir;
      const vx = -Math.sin(ang) * r.rx * dAng + Math.cos(wobAngle) * r.wobbleAmp * r.wobbleFreq * dAng;
      const vz = Math.cos(ang) * r.rz * dAng - Math.sin(wobAngle) * (r.wobbleAmp * 0.65) * r.wobbleFreq * dAng;
      const heading = Math.atan2(vx, vz);

      const bobY = OCEAN_WATER_Y - 0.04 + Math.sin(t * 1.25 + r.phase * 2.5) * 0.11;
      const roll = Math.sin(t * 0.95 + r.phase * 1.8) * 0.022;
      // Slight dynamic bow rise as the superyacht powers through the water
      const pitch = -0.015 + Math.cos(t * 0.88 + r.phase * 1.5) * 0.016;

      dummyObj.position.set(bx, bobY, bz);
      dummyObj.rotation.set(pitch, heading, roll);
      dummyObj.scale.setScalar(r.scale);
      dummyObj.updateMatrix();

      yWhiteRef.current?.setMatrixAt(i, dummyObj.matrix);
      yLiveryRef.current?.setMatrixAt(i, dummyObj.matrix);
      yCoralGoldRef.current?.setMatrixAt(i, dummyObj.matrix);
      yTeakRef.current?.setMatrixAt(i, dummyObj.matrix);
      yGlassRef.current?.setMatrixAt(i, dummyObj.matrix);
      yMetalRef.current?.setMatrixAt(i, dummyObj.matrix);

      if (wakeInstRef.current) {
        dummyObj.position.set(bx, OCEAN_WATER_Y + 0.065, bz);
        dummyObj.rotation.set(0, heading, 0);
        dummyObj.scale.set(r.scale * 1.48, 1, r.scale * 1.42);
        dummyObj.updateMatrix();
        wakeInstRef.current.setMatrixAt(wakeIdx, dummyObj.matrix);
      }

      if (nightGlowGroupRef.current) {
        const sp = nightGlowGroupRef.current.children[wakeIdx] as THREE.Sprite | undefined;
        if (sp) {
          sp.position.set(bx, bobY + 4.5 * r.scale, bz);
          sp.visible = nm > 0.04;
          if (sp.visible) {
            const s = 7.6 + Math.sin(t * 1.4 + i * 2.1) * 0.45;
            sp.scale.set(s, s, 1);
            (sp.material as THREE.SpriteMaterial).opacity = 0.82 * nm;
          }
        }
      }
      wakeIdx++;
    }

    [
      cWhiteRef.current,
      cBlueRef.current,
      cGlassRef.current,
      cDeckRef.current,
      cMetalRef.current,
      cBuoyRef.current,
      cSailRef.current,
      yWhiteRef.current,
      yLiveryRef.current,
      yCoralGoldRef.current,
      yTeakRef.current,
      yGlassRef.current,
      yMetalRef.current,
      wakeInstRef.current,
    ].forEach((inst) => {
      if (inst) inst.instanceMatrix.needsUpdate = true;
    });
  });

  return (
    <group>
      {/* ================================================================= */}
      {/* 1. LUXURY RESORT SAILING CATAMARAN FLEET (Multi-Color Livery)     */}
      {/* ================================================================= */}
      <instancedMesh ref={cWhiteRef} args={[catSuite.whiteBody, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#faf7f0" roughness={0.18} metalness={0.08} envMapIntensity={1.35} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={cBlueRef} args={[catSuite.royalBlueAccents, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#ffffff" roughness={0.26} metalness={0.16} envMapIntensity={1.25} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={cGlassRef} args={[catSuite.darkGlass, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          color="#1d5478"
          emissive="#103650"
          emissiveIntensity={0.32}
          roughness={0.06}
          metalness={0.55}
          envMapIntensity={2.4}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh ref={cDeckRef} args={[catSuite.decks, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#c48244" roughness={0.62} metalness={0.04} envMapIntensity={1.1} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={cMetalRef} args={[catSuite.metalRigAndRails, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#e4ebf2" roughness={0.18} metalness={0.92} envMapIntensity={1.65} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={cBuoyRef} args={[catSuite.orangeLifebuoy, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#eb5e28" roughness={0.42} metalness={0.05} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={cSailRef} args={[catSuite.battenedSails, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          map={catamaranSailMap}
          normalMap={catamaranSailNormalMap}
          normalScale={[0.5, 0.5]}
          color="#fffdf8"
          emissive="#fdf6e8"
          emissiveIntensity={0.14}
          roughness={0.52}
          metalness={0.02}
          side={THREE.DoubleSide}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* ================================================================= */}
      {/* 2. 35m TRI-DECK LUXURY SUPERYACHT FLEET (Multi-Color Livery)      */}
      {/* ================================================================= */}
      <instancedMesh ref={yWhiteRef} args={[yachtSuite.whiteSuperstructure, undefined, activeYachtCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#faf8f2" roughness={0.15} metalness={0.12} envMapIntensity={1.45} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={yLiveryRef} args={[yachtSuite.coloredHullLivery, undefined, activeYachtCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#ffffff" roughness={0.20} metalness={0.28} envMapIntensity={1.55} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={yCoralGoldRef} args={[yachtSuite.coralGoldAccents, undefined, activeYachtCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#e0582e" roughness={0.34} metalness={0.18} envMapIntensity={1.25} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={yTeakRef} args={[yachtSuite.teakDecks, undefined, activeYachtCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#c6803e" roughness={0.58} metalness={0.05} envMapIntensity={1.15} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={yGlassRef} args={[yachtSuite.smokedGlass, undefined, activeYachtCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          color="#1b5478"
          emissive="#123a56"
          emissiveIntensity={0.35}
          roughness={0.05}
          metalness={0.62}
          envMapIntensity={2.5}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh ref={yMetalRef} args={[yachtSuite.stainlessMetals, undefined, activeYachtCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#e6edf5" roughness={0.16} metalness={0.94} envMapIntensity={1.75} wireframe={wireframe} />
      </instancedMesh>

      {/* ================================================================= */}
      {/* 3. ANIMATED BOW SPRAY & KELVIN V-WAKE FOAM + NIGHT DECK GLOWS     */}
      {/* ================================================================= */}
      <instancedMesh
        ref={wakeInstRef}
        args={[wakeGeo, wakeMat, totalVessels]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
        renderOrder={-5}
      />

      <group ref={nightGlowGroupRef}>
        {Array.from({ length: totalVessels }).map((_, idx) => (
          <sprite key={`vessel-glow-${idx}`} visible={false} scale={[4.5, 4.5, 1]} raycast={NOOP_RAYCAST}>
            <spriteMaterial
              map={sparkleGlowMap}
              color="#ffd68a"
              transparent
              opacity={0.76}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
        ))}
      </group>
    </group>
  );
}
