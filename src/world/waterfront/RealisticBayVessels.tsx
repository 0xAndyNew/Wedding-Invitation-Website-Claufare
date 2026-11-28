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
    // Vertical stanchion post
    parts.push(makeTube(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + railH, z), railRad * 0.85, 5));
    if (i < pts.length - 1) {
      const [nx, ny, nz] = pts[i + 1];
      // Top handrail
      parts.push(
        makeTube(new THREE.Vector3(x, y + railH, z), new THREE.Vector3(nx, ny + railH, nz), railRad, 5),
      );
      // Mid lifeline wire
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

/** Lofted sleek hull band with flared bow sheer, hydrodynamic curvature & transom cap */
function createLoftedHullBand(
  length: number,
  maxBeam: number,
  yBottom: number,
  yTop: number,
  bottomScale: number,
  bowSheerRise: number,
  bowSharpness = 0.72,
  offsetX = 0,
): THREE.BufferGeometry {
  const stations = 16;
  const positions: number[] = [];
  const indices: number[] = [];

  const halfBeamAt = (u: number) => {
    if (u < 0.24) return maxBeam * (0.78 + 0.22 * Math.sin((u / 0.24) * (Math.PI * 0.5)));
    const bowT = (u - 0.24) / 0.76;
    return maxBeam * Math.pow(Math.max(0, 1.0 - bowT * bowT), bowSharpness);
  };

  for (let i = 0; i <= stations; i++) {
    const u = i / stations;
    const z = THREE.MathUtils.lerp(-length * 0.48, length * 0.52, u);
    const sheer = Math.pow(u, 2.3) * bowSheerRise;
    const hbTop = halfBeamAt(u);
    const hbBot = hbTop * bottomScale;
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
    indices.push(r0 + 0, r1 + 0, r1 + 1, r0 + 0, r1 + 1, r0 + 1);
    indices.push(r0 + 3, r0 + 2, r1 + 2, r0 + 3, r1 + 2, r1 + 3);
    indices.push(r0 + 0, r0 + 3, r1 + 3, r0 + 0, r1 + 3, r1 + 0);
  }
  indices.push(0, 1, 2, 0, 2, 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved wind-billowing triangular sail with clean UVs (u = chord 0..1, v = height 0..1)
 * so the 5 crisp dark horizontal batten stripes in `catamaranSailMap` align horizontally across the sail!
 */
function createUVBillowingSail(
  tack: [number, number, number],
  head: [number, number, number],
  clew: [number, number, number],
  camberX: number,
  segsU = 8,
  segsV = 12,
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
      // Map v = 1 at head -> top of texture (vUv.y = 1), v = 0 at foot -> bottom (vUv.y = 0)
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
// A. SAILING CATAMARAN GEOMETRY SUITE (Reference Image 2 — ~13.8m x 6.4m)
//    Twin white hulls, bridgedeck tunnel, blue hull stripe & boom sail-bag,
//    wrap-around glass saloon, stainless railings, orange stern lifebuoy,
//    full-battened horizontal-striped white mainsail & genoa jib!
// ============================================================================
function buildSailingCatamaranSuite() {
  const hullOffsetX = 2.25;

  // 1. Glossy White Twin Hulls + Wide Bridgedeck + Raised Saloon Roof + Aft Support Pillars
  const hullL = createLoftedHullBand(13.6, 0.92, -0.35, 1.55, 0.72, 0.28, 0.65, -hullOffsetX);
  const hullR = createLoftedHullBand(13.6, 0.92, -0.35, 1.55, 0.72, 0.28, 0.65, hullOffsetX);
  // Bridgedeck connecting twin hulls high above water (leaves open tunnel underneath like Ref 2!)
  const bridgedeck = new THREE.BoxGeometry(4.6, 0.55, 8.6);
  bridgedeck.translate(0, 1.25, -0.6);
  // Forward crossbeam supporting trampoline & forestay
  const fwdCrossbeam = new THREE.BoxGeometry(4.8, 0.28, 0.45);
  fwdCrossbeam.translate(0, 1.48, 5.5);
  // Flat white saloon hardtop cabin roof with aft cockpit overhang
  const saloonRoof = new THREE.BoxGeometry(4.45, 0.22, 6.2);
  saloonRoof.translate(0, 2.95, -0.95);
  // Corner window pillars & aft roof supports
  const pillarCoords: [number, number, number][] = [
    [-2.05, 2.2, 1.45],
    [2.05, 2.2, 1.45],
    [-2.05, 2.2, -1.65],
    [2.05, 2.2, -1.65],
    [-2.05, 2.2, -3.75],
    [2.05, 2.2, -3.75],
  ];
  const pillars = pillarCoords.map(([px, py, pz]) => {
    const p = new THREE.BoxGeometry(0.18, 1.42, 0.22);
    p.translate(px, py, pz);
    return p;
  });
  const whiteBody = mergeSimpleGeometries([hullL, hullR, bridgedeck, fwdCrossbeam, saloonRoof, ...pillars]);

  // 2. Signature Royal-Blue Hull Window Accent Strip & Deep Royal-Blue Boom Lazy-Bag Cover (Ref 2!)
  const blueBandL = new THREE.BoxGeometry(0.12, 0.36, 3.1);
  blueBandL.translate(-hullOffsetX - 0.88, 1.05, 0.8);
  const blueBandR = new THREE.BoxGeometry(0.12, 0.36, 3.1);
  blueBandR.translate(hullOffsetX + 0.88, 1.05, 0.8);
  // Iconic blue triangle lazy-bag hugging the boom foot of the mainsail (Ref 2!)
  const bagShape = new THREE.Shape();
  bagShape.moveTo(0, 0);
  bagShape.lineTo(-5.8, 0);
  bagShape.lineTo(-5.6, 0.28);
  bagShape.lineTo(0, 1.08);
  bagShape.closePath();
  const boomBag = new THREE.ExtrudeGeometry(bagShape, { depth: 0.26, bevelEnabled: false });
  boomBag.rotateY(Math.PI / 2);
  boomBag.translate(-0.13, 3.32, 0.68);
  const royalBlueAccents = mergeSimpleGeometries([blueBandL, blueBandR, boomBag]);

  // 3. Dark Smoked Saloon Panorama Glass & Recessed Hull Side Windows
  const salGlassMain = new THREE.BoxGeometry(3.98, 1.15, 3.4);
  salGlassMain.translate(0, 2.22, -0.05);
  const hullWinL1 = new THREE.BoxGeometry(0.12, 0.36, 2.8);
  hullWinL1.translate(-hullOffsetX - 0.88, 1.05, -2.5);
  const hullWinR1 = new THREE.BoxGeometry(0.12, 0.36, 2.8);
  hullWinR1.translate(hullOffsetX + 0.88, 1.05, -2.5);
  const hullWinL2 = new THREE.BoxGeometry(0.12, 0.32, 1.6);
  hullWinL2.translate(-hullOffsetX - 0.86, 1.05, 3.4);
  const hullWinR2 = new THREE.BoxGeometry(0.12, 0.32, 1.6);
  hullWinR2.translate(hullOffsetX + 0.86, 1.05, 3.4);
  const darkGlass = mergeSimpleGeometries([salGlassMain, hullWinL1, hullWinR1, hullWinL2, hullWinR2]);

  // 4. Warm Teak Aft Cockpit Deck & Forward Bow Trampoline Net
  const aftTeak = new THREE.BoxGeometry(4.4, 0.1, 2.6);
  aftTeak.translate(0, 1.54, -4.4);
  const trampNet = new THREE.BoxGeometry(3.7, 0.06, 2.8);
  trampNet.translate(0, 1.44, 4.15);
  const decks = mergeSimpleGeometries([aftTeak, trampNet]);

  // 5. Stainless Steel Mast, Boom, Spreaders, Stays & Full Deck Safety Railings
  const mast = new THREE.CylinderGeometry(0.085, 0.125, 14.4, 10);
  mast.translate(0, 10.1, 0.78);
  const boom = new THREE.CylinderGeometry(0.075, 0.085, 6.0, 8);
  boom.rotateX(Math.PI / 2);
  boom.translate(0, 3.38, -2.22);
  const spread1 = new THREE.CylinderGeometry(0.028, 0.032, 2.5, 6);
  spread1.rotateZ(Math.PI / 2);
  spread1.translate(0, 8.8, 0.78);
  const spread2 = new THREE.CylinderGeometry(0.024, 0.028, 1.75, 6);
  spread2.rotateZ(Math.PI / 2);
  spread2.translate(0, 12.6, 0.78);

  const forestay = makeTube(new THREE.Vector3(0, 16.9, 0.78), new THREE.Vector3(0, 1.65, 6.0), 0.02, 5);
  const shroudL = makeTube(new THREE.Vector3(0, 16.2, 0.78), new THREE.Vector3(-3.0, 1.6, 0.2), 0.02, 5);
  const shroudR = makeTube(new THREE.Vector3(0, 16.2, 0.78), new THREE.Vector3(3.0, 1.6, 0.2), 0.02, 5);
  const bowsprit = makeTube(new THREE.Vector3(0, 1.52, 5.5), new THREE.Vector3(0, 1.65, 6.25), 0.045, 6);

  const railL = buildRailPolyline(
    [
      [-3.0, 1.62, -5.9],
      [-3.05, 1.62, -2.8],
      [-3.05, 1.62, 1.4],
      [-2.85, 1.68, 4.6],
      [-2.35, 1.78, 6.4],
    ],
    0.72,
    0.028,
  );
  const railR = buildRailPolyline(
    [
      [3.0, 1.62, -5.9],
      [3.05, 1.62, -2.8],
      [3.05, 1.62, 1.4],
      [2.85, 1.68, 4.6],
      [2.35, 1.78, 6.4],
    ],
    0.72,
    0.028,
  );
  const metalRigAndRails = mergeSimpleGeometries([
    mast,
    boom,
    spread1,
    spread2,
    forestay,
    shroudL,
    shroudR,
    bowsprit,
    ...railL,
    ...railR,
  ]);

  // 6. Signature Bright Orange Rescue Lifebuoy Ring mounted on stern railing (Ref 2!)
  const buoyL = new THREE.TorusGeometry(0.36, 0.095, 8, 16);
  buoyL.rotateY(Math.PI / 2);
  buoyL.translate(-3.08, 1.98, -5.15);
  const buoyR = new THREE.TorusGeometry(0.36, 0.095, 8, 16);
  buoyR.rotateY(Math.PI / 2);
  buoyR.translate(3.08, 1.98, -5.15);
  const orangeLifebuoy = mergeSimpleGeometries([buoyL, buoyR]);

  // 7. Full-Battened Curved White Mainsail + Genoa Jib (UV-mapped with 5 dark horizontal battens!)
  const mainsail = createUVBillowingSail(
    [0, 3.72, 0.68],
    [0, 17.0, 0.72],
    [0, 3.45, -5.15],
    0.85,
  );
  const genoa = createUVBillowingSail(
    [0, 1.85, 5.95],
    [0, 16.4, 0.88],
    [0, 2.05, 1.15],
    0.62,
  );
  const battenedSails = mergeSimpleGeometries([mainsail, genoa], true);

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
// B. LUXURY TRI-DECK SUPERYACHT SUITE (Reference Image 3 — ~32m x 7.0m)
//    Tall flared raked bow, black waterline & anchor pocket, hull portholes,
//    sunken teak foredeck w/ white sofa, 3 sweeping curved S-arch decks,
//    wrap-around smoked panorama glass, stainless steel balcony railings,
//    cantilevered hardtop, twin white satcom radomes & dark graphite radar mast!
// ============================================================================
function buildTriDeckSuperyachtSuite() {
  // 1. Sculpted Glossy White 3-Deck Superyacht Hull & Sweeping Curved Superstructure
  const hullMain = createLoftedHullBand(32.0, 3.45, 0.35, 3.05, 0.84, 1.25, 0.66);

  // Main Deck (Deck 1) recessed cabin structure & overhanging curved roof deck slab
  const deck1Roof = createLoftedHullBand(22.5, 3.22, 4.95, 5.38, 0.96, 0.12, 0.78);
  deck1Roof.translate(0, 0, -3.2);
  const deck1FwdWall = new THREE.BoxGeometry(5.2, 1.85, 1.2);
  deck1FwdWall.translate(0, 4.05, 4.5);

  // Sweeping Signature Curved S-Arch Side Superstructure Wings (Deck 1 -> Deck 2 -> Aft, Ref 3!)
  const makeSideWing = (side: -1 | 1) => {
    const s = new THREE.Shape();
    s.moveTo(-14.5, 2.85);
    s.lineTo(-10.5, 3.05);
    s.bezierCurveTo(-7.2, 4.4, -3.8, 5.3, 2.6, 5.35);
    s.lineTo(5.6, 5.35);
    s.lineTo(5.6, 5.02);
    s.bezierCurveTo(-1.2, 4.95, -5.8, 4.6, -9.2, 2.85);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: false, curveSegments: 14 });
    g.rotateY(Math.PI / 2);
    g.translate(side * 3.02 - 0.17, 0, 0);
    return g;
  };
  const wingL = makeSideWing(-1);
  const wingR = makeSideWing(1);

  // Upper Deck (Deck 2) sculpted bridge & curved white roof overhang
  const deck2Body = new THREE.BoxGeometry(4.85, 1.75, 11.4);
  deck2Body.translate(0, 6.22, -3.4);
  const deck2Roof = createLoftedHullBand(16.8, 2.75, 7.15, 7.56, 0.95, 0.08, 0.8);
  deck2Roof.translate(0, 0, -4.0);

  // Deck 3 (Sundeck) cantilevered sleek white hardtop canopy + twin angled radar arch supports
  const deck3Hardtop = new THREE.BoxGeometry(4.2, 0.28, 8.6);
  deck3Hardtop.translate(0, 9.18, -4.3);
  const hardtopLip = new THREE.BoxGeometry(4.45, 0.14, 9.2);
  hardtopLip.translate(0, 9.3, -4.1);
  const archSupL = new THREE.BoxGeometry(0.32, 1.85, 1.35);
  archSupL.rotateX(-0.24);
  archSupL.translate(-1.95, 8.32, -5.6);
  const archSupR = new THREE.BoxGeometry(0.32, 1.85, 1.35);
  archSupR.rotateX(-0.24);
  archSupR.translate(1.95, 8.32, -5.6);

  // Twin Large White Satellite Communication Radome Spheres + Pedestals on Roof (Iconic Ref 3 feature!)
  const radomeBaseL = new THREE.CylinderGeometry(0.35, 0.48, 0.72, 12);
  radomeBaseL.translate(-1.42, 9.72, -3.85);
  const radomeBallL = new THREE.SphereGeometry(0.68, 14, 12);
  radomeBallL.translate(-1.42, 10.48, -3.85);
  const radomeBaseR = new THREE.CylinderGeometry(0.35, 0.48, 0.72, 12);
  radomeBaseR.translate(1.42, 9.72, -3.85);
  const radomeBallR = new THREE.SphereGeometry(0.68, 14, 12);
  radomeBallR.translate(1.42, 10.48, -3.85);

  // Built-in White Cushioned Foredeck Lounge Sofa & Upper Deck Lounge
  const fwdSofa = new THREE.BoxGeometry(3.2, 0.65, 2.4);
  fwdSofa.translate(0, 3.25, 11.4);
  const upperSofa = new THREE.BoxGeometry(3.4, 0.55, 1.8);
  upperSofa.translate(0, 5.65, 2.8);

  // Vertical White Structural Mullions dividing the Deck 1 & Deck 2 Panorama Glass
  const mullions: THREE.BufferGeometry[] = [];
  [-1, 1].forEach((side) => {
    [-8.2, -5.4, -2.4, 0.6, 3.2].forEach((mz) => {
      const m1 = new THREE.BoxGeometry(0.16, 1.82, 0.24);
      m1.translate(side * 2.95, 4.08, mz);
      mullions.push(m1);
    });
    [-7.2, -4.4, -1.5, 1.2].forEach((mz) => {
      const m2 = new THREE.BoxGeometry(0.16, 1.62, 0.22);
      m2.translate(side * 2.48, 6.24, mz);
      mullions.push(m2);
    });
  });

  const whiteSuperstructure = mergeSimpleGeometries([
    hullMain,
    deck1Roof,
    deck1FwdWall,
    wingL,
    wingR,
    deck2Body,
    deck2Roof,
    deck3Hardtop,
    hardtopLip,
    archSupL,
    archSupR,
    radomeBaseL,
    radomeBallL,
    radomeBaseR,
    radomeBallR,
    fwdSofa,
    upperSofa,
    ...mullions,
  ]);

  // 2. Glossy Black Lower Waterline Hull Chine, Bow Anchor Pockets & Central Dark Graphite Radar Mast
  const blackWaterline = createLoftedHullBand(31.4, 3.05, -0.75, 0.42, 0.62, 0.22, 0.64);
  const bootStripe = createLoftedHullBand(31.8, 3.20, 0.48, 0.68, 0.98, 0.25, 0.65);

  // Dark graphite central radar mast + twin radar scanner cross-arms (Ref 3!)
  const radarMast = new THREE.CylinderGeometry(0.14, 0.34, 2.9, 8);
  radarMast.translate(0, 10.65, -4.35);
  const radarCross1 = new THREE.BoxGeometry(2.1, 0.14, 0.22);
  radarCross1.translate(0, 11.45, -4.35);
  const radarCross2 = new THREE.BoxGeometry(1.35, 0.12, 0.18);
  radarCross2.translate(0, 12.05, -4.35);
  const radarSpire = new THREE.CylinderGeometry(0.03, 0.06, 1.2, 6);
  radarSpire.translate(0, 12.65, -4.35);

  const blackHullAndMast = mergeSimpleGeometries([
    blackWaterline,
    bootStripe,
    radarMast,
    radarCross1,
    radarCross2,
    radarSpire,
  ]);

  // 3. Warm Golden Teak Wood Decks (Sunken Foredeck, Main Aft Deck, Upper Viewing Terrace, Swim Platform)
  const foredeckTeak = new THREE.BoxGeometry(4.4, 0.14, 7.2);
  foredeckTeak.translate(0, 2.88, 9.2);
  const mainAftTeak = new THREE.BoxGeometry(5.6, 0.14, 5.2);
  mainAftTeak.translate(0, 2.95, -12.6);
  const swimTeak = new THREE.BoxGeometry(5.4, 0.18, 2.2);
  swimTeak.translate(0, 0.65, -15.9);
  const upperTerraceTeak = new THREE.BoxGeometry(4.9, 0.12, 4.4);
  upperTerraceTeak.translate(0, 5.42, 3.2);
  const sunDeckTeak = new THREE.BoxGeometry(4.3, 0.12, 6.2);
  sunDeckTeak.translate(0, 7.62, -4.4);
  const teakDecks = mergeSimpleGeometries([
    foredeckTeak,
    mainAftTeak,
    swimTeak,
    upperTerraceTeak,
    sunDeckTeak,
  ]);

  // 4. Reflective Dark Smoked Panorama Salon Glass, Swept Bridge Windshield & Hull Portholes (Ref 3!)
  const deck1Glass = new THREE.BoxGeometry(5.78, 1.72, 14.2);
  deck1Glass.translate(0, 4.06, -2.5);
  const deck1FwdGlass = new THREE.BoxGeometry(4.65, 1.65, 0.2);
  deck1FwdGlass.translate(0, 4.06, 5.12);
  const deck2Glass = new THREE.BoxGeometry(4.94, 1.56, 10.6);
  deck2Glass.translate(0, 6.25, -3.2);
  const bridgeWindshield = new THREE.BoxGeometry(4.55, 1.48, 0.25);
  bridgeWindshield.rotateX(0.42);
  bridgeWindshield.translate(0, 6.28, 2.48);
  const deck3LoungeGlass = new THREE.BoxGeometry(3.85, 1.38, 4.2);
  deck3LoungeGlass.translate(0, 8.35, -5.2);

  // Recessed rectangular lower-deck hull portholes & anchor pockets along both sides
  const hullWindows: THREE.BufferGeometry[] = [];
  [-1, 1].forEach((side) => {
    [-8.6, -4.2, -0.5, 3.8, 7.5, 10.6].forEach((wz, idx) => {
      const wLen = idx < 2 ? 2.45 : idx < 4 ? 1.55 : 0.85;
      const wH = idx < 2 ? 0.68 : 0.44;
      const hw = new THREE.BoxGeometry(0.18, wH, wLen);
      const xAtZ = side * (idx < 3 ? 3.36 : idx === 3 ? 3.18 : idx === 4 ? 2.75 : 2.15);
      hw.translate(xAtZ, 1.72 + (idx > 3 ? 0.28 : 0), wz);
      hullWindows.push(hw);
    });
  });

  const smokedGlass = mergeSimpleGeometries([
    deck1Glass,
    deck1FwdGlass,
    deck2Glass,
    bridgeWindshield,
    deck3LoungeGlass,
    ...hullWindows,
  ]);

  // 5. Gleaming Stainless Steel Curved Bow Guardrails, Upper Deck Balcony Railings & Tall VHF Whip Antennas
  const bowRailL = buildRailPolyline(
    [
      [-3.18, 3.12, 4.8],
      [-2.88, 3.32, 8.6],
      [-2.18, 3.65, 12.2],
      [-1.08, 4.02, 14.9],
      [0.0, 4.22, 16.3],
    ],
    0.78,
    0.036,
  );
  const bowRailR = buildRailPolyline(
    [
      [3.18, 3.12, 4.8],
      [2.88, 3.32, 8.6],
      [2.18, 3.65, 12.2],
      [1.08, 4.02, 14.9],
      [0.0, 4.22, 16.3],
    ],
    0.78,
    0.036,
  );
  const upperBalconyRail = buildRailPolyline(
    [
      [-2.62, 5.42, 1.5],
      [-2.48, 5.42, 4.5],
      [-1.45, 5.45, 5.65],
      [0.0, 5.48, 5.95],
      [1.45, 5.45, 5.65],
      [2.48, 5.42, 4.5],
      [2.62, 5.42, 1.5],
    ],
    0.82,
    0.032,
  );
  // Twin tall slender VHF whip antennas rising above the radomes (Ref 3!)
  const vhfL = makeTube(new THREE.Vector3(-1.85, 9.3, -2.6), new THREE.Vector3(-1.85, 13.8, -2.6), 0.022, 5);
  const vhfR = makeTube(new THREE.Vector3(1.85, 9.3, -2.6), new THREE.Vector3(1.85, 13.8, -2.6), 0.022, 5);
  const stainlessMetals = mergeSimpleGeometries([...bowRailL, ...bowRailR, ...upperBalconyRail, vhfL, vhfR]);

  return {
    whiteSuperstructure,
    blackHullAndMast,
    teakDecks,
    smokedGlass,
    stainlessMetals,
  };
}

/** Animated Kelvin V-Wake & turbulent stern prop-wash foam shader trailing behind moving vessels */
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
    float back = vUv.y;
    float side = abs(vUv.x - 0.5) * 2.0;

    float vEdge = 0.09 + back * 0.72;
    float armDist = abs(side - vEdge);
    float armWidth = mix(0.075, 0.19, back);
    float armMask = exp(-pow(armDist / armWidth, 2.0));

    float centerWash = exp(-pow(side / mix(0.14, 0.36, back), 2.0)) * (1.0 - smoothstep(0.0, 0.65, back));

    float n1 = noise2(vec2(vUv.x * 12.0, back * 14.0 - uTime * 2.2));
    float n2 = noise2(vec2(vUv.x * 26.0 + 3.1, back * 28.0 - uTime * 3.6));
    float foamTex = smoothstep(0.24, 0.80, n1 * 0.62 + n2 * 0.38);

    float fadeEnds = smoothstep(0.0, 0.08, back) * (1.0 - smoothstep(0.28, 1.0, back));
    float alpha = (armMask * 0.72 + centerWash * 0.58) * foamTex * fadeEnds * mix(0.68, 0.34, uNightMix);
    if (alpha < 0.015) discard;

    vec3 col = mix(vec3(0.95, 0.985, 1.0), vec3(0.38, 0.50, 0.68), uNightMix);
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
}

// 5 Sailing Catamarans cruising comfortably offshore (~75m–115m away from the nearest railing!)
const CATAMARAN_ROUTES: VesselRoute[] = [
  // East-Northeast open-water channel (min x = 118 -> ~79m off right railing)
  { cx: 132, cz: -14, rx: 14, rz: 24, speed: 0.015, phase: 0.55, scale: 1.0, dir: 1 },
  // East-Southeast open-water channel (min x = 128 -> ~89m off right railing)
  { cx: 142, cz: 78, rx: 14, rz: 20, speed: 0.013, phase: 2.35, scale: 0.98, dir: -1 },
  // Wide Southern bay overlook (min z = 174 -> ~76m off front railing)
  { cx: -32, cz: 186, rx: 24, rz: 12, speed: 0.013, phase: 3.65, scale: 1.0, dir: -1 },
  // Western sea channel visible from left railing & ballroom windows (max x = -120 -> ~81m off left railing)
  { cx: -134, cz: 32, rx: 14, rz: 26, speed: 0.014, phase: 1.75, scale: 0.98, dir: -1 },
  // Northern bay horizon behind the palace (max z = -134 -> ~76m off rear railing)
  { cx: 36, cz: -146, rx: 22, rz: 12, speed: 0.012, phase: 5.1, scale: 0.96, dir: 1 },
];

// 3 Tri-Deck Luxury Superyachts (~32m class) cruising gracefully well offshore (~84m–110m from railing!)
const SUPERYACHT_ROUTES: VesselRoute[] = [
  // East open-bay hero yacht (min x = 132 -> ~93m off right railing — stately & never crowded!)
  { cx: 148, cz: 36, rx: 16, rz: 26, speed: 0.009, phase: 1.45, scale: 0.92, dir: 1 },
  // Southern open-bay horizon yacht (min z = 182 -> ~84m off front railing)
  { cx: 58, cz: 194, rx: 22, rz: 12, speed: 0.0085, phase: 4.05, scale: 0.94, dir: -1 },
  // Western open-bay yacht (max x = -128 -> ~89m off left railing)
  { cx: -142, cz: -46, rx: 14, rz: 22, speed: 0.008, phase: 0.75, scale: 0.92, dir: 1 },
];

const dummyObj = new THREE.Object3D();

/**
 * Reference-Matched Instanced Fleet:
 * - 5 Sailing Catamarans (Twin hulls, blue hull stripe & boom sail-bag, glass saloon, orange lifebuoy, 5-batten white sails)
 * - 3 Tri-Deck Luxury Superyachts (32m flared bow, black waterline, teak foredeck sofa, curved 3-deck balconies, twin white radomes)
 * - Animated Kelvin V-wake foam trails + warm nighttime cabin & underwater stern glows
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
  const yBlackRef = useRef<THREE.InstancedMesh>(null);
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
    const g = new THREE.PlaneGeometry(12.5, 32.0);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, -20.0);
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

  const activeCatCount = qualityTier === "high" ? CATAMARAN_ROUTES.length : 3;
  const activeYachtCount = qualityTier === "high" ? SUPERYACHT_ROUTES.length : 2;
  const totalVessels = activeCatCount + activeYachtCount;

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

    // 1. Animate Sailing Catamarans (stable twin-hull ride with gentle swell bobbing!)
    for (let i = 0; i < activeCatCount; i++) {
      const r = CATAMARAN_ROUTES[i];
      const ang = r.phase + t * r.speed * r.dir;
      const bx = r.cx + Math.cos(ang) * r.rx;
      const bz = r.cz + Math.sin(ang) * r.rz;
      const vx = -Math.sin(ang) * r.rx * r.dir;
      const vz = Math.cos(ang) * r.rz * r.dir;
      const heading = Math.atan2(vx, vz);

      const bobY = OCEAN_WATER_Y - 0.02 + Math.sin(t * 1.25 + r.phase * 3.0) * 0.11;
      // Catamarans stay much flatter than monohulls (subtle 2° stability roll!)
      const roll = Math.sin(t * 1.05 + r.phase * 2.1) * 0.028;
      const pitch = Math.cos(t * 0.92 + r.phase * 1.7) * 0.022;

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
        dummyObj.position.set(bx, OCEAN_WATER_Y + 0.055, bz);
        dummyObj.rotation.set(0, heading, 0);
        dummyObj.scale.set(r.scale * 0.95, 1, r.scale * 0.85);
        dummyObj.updateMatrix();
        wakeInstRef.current.setMatrixAt(wakeIdx, dummyObj.matrix);
      }

      if (nightGlowGroupRef.current) {
        const sp = nightGlowGroupRef.current.children[wakeIdx] as THREE.Sprite | undefined;
        if (sp) {
          sp.position.set(bx, bobY + 2.3 * r.scale, bz);
          sp.visible = nm > 0.04;
          if (sp.visible) {
            const s = 3.8 + Math.sin(t * 1.8 + i) * 0.25;
            sp.scale.set(s, s, 1);
            (sp.material as THREE.SpriteMaterial).opacity = 0.68 * nm;
          }
        }
      }
      wakeIdx++;
    }

    // 2. Animate Tri-Deck Luxury Superyachts (stately smooth displacement glide!)
    for (let i = 0; i < activeYachtCount; i++) {
      const r = SUPERYACHT_ROUTES[i];
      const ang = r.phase + t * r.speed * r.dir;
      const bx = r.cx + Math.cos(ang) * r.rx;
      const bz = r.cz + Math.sin(ang) * r.rz;
      const vx = -Math.sin(ang) * r.rx * r.dir;
      const vz = Math.cos(ang) * r.rz * r.dir;
      const heading = Math.atan2(vx, vz);

      const bobY = OCEAN_WATER_Y - 0.05 + Math.sin(t * 0.95 + r.phase * 2.5) * 0.08;
      const roll = Math.sin(t * 0.82 + r.phase * 1.8) * 0.016;
      const pitch = -0.008 + Math.cos(t * 0.76 + r.phase * 1.5) * 0.012;

      dummyObj.position.set(bx, bobY, bz);
      dummyObj.rotation.set(pitch, heading, roll);
      dummyObj.scale.setScalar(r.scale);
      dummyObj.updateMatrix();

      yWhiteRef.current?.setMatrixAt(i, dummyObj.matrix);
      yBlackRef.current?.setMatrixAt(i, dummyObj.matrix);
      yTeakRef.current?.setMatrixAt(i, dummyObj.matrix);
      yGlassRef.current?.setMatrixAt(i, dummyObj.matrix);
      yMetalRef.current?.setMatrixAt(i, dummyObj.matrix);

      if (wakeInstRef.current) {
        dummyObj.position.set(bx, OCEAN_WATER_Y + 0.055, bz);
        dummyObj.rotation.set(0, heading, 0);
        dummyObj.scale.set(r.scale * 1.45, 1, r.scale * 1.35);
        dummyObj.updateMatrix();
        wakeInstRef.current.setMatrixAt(wakeIdx, dummyObj.matrix);
      }

      if (nightGlowGroupRef.current) {
        const sp = nightGlowGroupRef.current.children[wakeIdx] as THREE.Sprite | undefined;
        if (sp) {
          sp.position.set(bx, bobY + 4.4 * r.scale, bz);
          sp.visible = nm > 0.04;
          if (sp.visible) {
            const s = 7.2 + Math.sin(t * 1.4 + i * 2.1) * 0.4;
            sp.scale.set(s, s, 1);
            (sp.material as THREE.SpriteMaterial).opacity = 0.78 * nm;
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
      yBlackRef.current,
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
      {/* 1. SAILING CATAMARAN FLEET (Matched to Reference Image 2)         */}
      {/* ================================================================= */}
      <instancedMesh ref={cWhiteRef} args={[catSuite.whiteBody, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#f8f9fb" roughness={0.20} metalness={0.08} envMapIntensity={1.25} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={cBlueRef} args={[catSuite.royalBlueAccents, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#1846b0" roughness={0.34} metalness={0.08} envMapIntensity={1.1} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={cGlassRef} args={[catSuite.darkGlass, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#101f30" roughness={0.05} metalness={0.34} envMapIntensity={2.15} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={cDeckRef} args={[catSuite.decks, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#b38c62" roughness={0.76} metalness={0.02} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={cMetalRef} args={[catSuite.metalRigAndRails, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#d8e0e8" roughness={0.22} metalness={0.90} envMapIntensity={1.55} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={cBuoyRef} args={[catSuite.orangeLifebuoy, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#e85826" roughness={0.48} metalness={0.04} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={cSailRef} args={[catSuite.battenedSails, undefined, activeCatCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          map={catamaranSailMap}
          normalMap={catamaranSailNormalMap}
          normalScale={[0.45, 0.45]}
          color="#ffffff"
          emissive="#f4f6fa"
          emissiveIntensity={0.09}
          roughness={0.62}
          metalness={0.0}
          side={THREE.DoubleSide}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* ================================================================= */}
      {/* 2. TRI-DECK LUXURY SUPERYACHT FLEET (Matched to Reference Image 3)*/}
      {/* ================================================================= */}
      <instancedMesh ref={yWhiteRef} args={[yachtSuite.whiteSuperstructure, undefined, activeYachtCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#f7f9fc" roughness={0.16} metalness={0.10} envMapIntensity={1.38} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={yBlackRef} args={[yachtSuite.blackHullAndMast, undefined, activeYachtCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#121922" roughness={0.22} metalness={0.22} envMapIntensity={1.45} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={yTeakRef} args={[yachtSuite.teakDecks, undefined, activeYachtCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#a97a49" roughness={0.70} metalness={0.02} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={yGlassRef} args={[yachtSuite.smokedGlass, undefined, activeYachtCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#0d1826" roughness={0.04} metalness={0.38} envMapIntensity={2.35} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={yMetalRef} args={[yachtSuite.stainlessMetals, undefined, activeYachtCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#e0e7ee" roughness={0.18} metalness={0.92} envMapIntensity={1.65} wireframe={wireframe} />
      </instancedMesh>

      {/* ================================================================= */}
      {/* 3. ANIMATED KELVIN V-WAKE FOAM TRAILS & NIGHT DECK GLOWS          */}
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
              opacity={0.72}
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
