"use client";

import * as THREE from "three";

export interface ParabolicJetSpec {
  start: THREE.Vector3;
  end: THREE.Vector3;
  arcHeight: number;
  rStart: number;
  rMid: number;
  rEnd: number;
  phaseOffset: number;
  speedScale: number;
  tubularSegments?: number;
  radialSegments?: number;
}

export interface FountainLayoutConstants {
  basinOuterRadius: number;
  basinInnerRadius: number;
  basinWaterY: number;
  cascade1ImpactRadius: number;
  outerJetNozzleRadius: number;
  outerJetImpactRadius: number;
  outerJetCount: number;
  midJetCount: number;
  crownJetCount: number;
  bowl1: { lipR: number; lipY: number; waterR: number; waterY: number };
  bowl2: { lipR: number; lipY: number; waterR: number; waterY: number };
  bowl3: { lipR: number; lipY: number; waterR: number; waterY: number };
  finialTopY: number;
  spirePeakY: number;
}

export const FOUNTAIN_LAYOUT: FountainLayoutConstants = {
  basinOuterRadius: 6.42,
  basinInnerRadius: 5.84,
  basinWaterY: 0.67,
  cascade1ImpactRadius: 2.94,
  outerJetNozzleRadius: 5.18,
  outerJetImpactRadius: 3.55,
  outerJetCount: 16,
  midJetCount: 8,
  crownJetCount: 8,
  bowl1: { lipR: 2.66, lipY: 2.04, waterR: 2.50, waterY: 1.98 },
  bowl2: { lipR: 1.62, lipY: 3.24, waterR: 1.48, waterY: 3.19 },
  bowl3: { lipR: 0.90, lipY: 4.22, waterR: 0.80, waterY: 4.17 },
  finialTopY: 4.78,
  spirePeakY: 6.22,
};

/**
 * Merges multiple indexed/non-indexed BufferGeometries that share `position`, `normal`, `uv`
 * (plus optional `aJetMeta` vec2 attribute) into a single draw-call geometry.
 */
function mergeSimpleGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  const hasJetMeta = geometries.every((g) => Boolean(g.getAttribute("aJetMeta")));

  for (const g of geometries) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const jetMetas = hasJetMeta ? new Float32Array(totalVerts * 2) : null;
  const indices = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geometries) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const meta = hasJetMeta ? g.getAttribute("aJetMeta") : null;
    const count = pos.count;

    for (let i = 0; i < count; i++) {
      const i3 = (vOffset + i) * 3;
      const i2 = (vOffset + i) * 2;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);
      normals[i3] = norm.getX(i);
      normals[i3 + 1] = norm.getY(i);
      normals[i3 + 2] = norm.getZ(i);
      uvs[i2] = uv.getX(i);
      uvs[i2 + 1] = uv.getY(i);
      if (jetMetas && meta) {
        jetMetas[i2] = meta.getX(i);
        jetMetas[i2 + 1] = meta.getY(i);
      }
    }

    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        indices[iOffset + i] = g.index.getX(i) + vOffset;
      }
      iOffset += g.index.count;
    } else {
      for (let i = 0; i < count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += count;
    }

    vOffset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  if (jetMetas) {
    merged.setAttribute("aJetMeta", new THREE.BufferAttribute(jetMetas, 2));
  }
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Smoothly modulates radial vertices around Y to sculpt deep classical fluting or scalloped gadrooning,
 * with optional gentle vertical scalloping on the outer lip for authentic Baroque stonework.
 */
function applyRadialCarving(
  geo: THREE.BufferGeometry,
  yMin: number,
  yMax: number,
  ribCount: number,
  amplitude: number,
  sharpness = 1.0,
  scallopRimY?: { yCenter: number; yBand: number; ampY: number; rMin: number },
) {
  const pos = geo.attributes.position;
  const span = Math.max(0.001, yMax - yMin);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.001) continue;

    const theta = Math.atan2(x, z);
    let newR = r;

    if (y >= yMin && y <= yMax) {
      const t = (y - yMin) / span;
      const envelope = Math.sin(t * Math.PI);
      const smoothMask = Math.pow(envelope, 1.35);
      const wave = Math.cos(theta * ribCount);
      const shaped = sharpness === 1.0 ? wave : Math.sign(wave) * Math.pow(Math.abs(wave), sharpness);
      newR = r + amplitude * smoothMask * shaped;
    }

    if (scallopRimY && r >= scallopRimY.rMin) {
      const dy = Math.abs(y - scallopRimY.yCenter);
      if (dy < scallopRimY.yBand) {
        const rimMask = Math.cos((dy / scallopRimY.yBand) * Math.PI * 0.5);
        const lobe = Math.cos(theta * (ribCount * 0.5));
        y += scallopRimY.ampY * rimMask * lobe;
        newR += scallopRimY.ampY * 1.15 * rimMask * lobe;
      }
    }

    const scale = newR / r;
    pos.setXYZ(i, x * scale, y, z * scale);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

/**
 * 1. Grand Classical Molded Basin Curb (stepped plinth -> scotia -> coffered dado -> ogee -> bullnose coping -> inner wall).
 */
export function createMoldedBasinCurbGeometry(radialSegments = 72): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(6.42, 0.0),
    new THREE.Vector2(6.42, 0.11),
    new THREE.Vector2(6.37, 0.14),
    new THREE.Vector2(6.35, 0.18),
    new THREE.Vector2(6.29, 0.22),
    new THREE.Vector2(6.26, 0.27),
    new THREE.Vector2(6.24, 0.56),
    new THREE.Vector2(6.28, 0.61),
    new THREE.Vector2(6.26, 0.65),
    new THREE.Vector2(6.31, 0.70),
    new THREE.Vector2(6.33, 0.75),
    new THREE.Vector2(6.30, 0.79),
    new THREE.Vector2(6.23, 0.81),
    new THREE.Vector2(5.96, 0.81),
    new THREE.Vector2(5.88, 0.79),
    new THREE.Vector2(5.84, 0.74),
    new THREE.Vector2(5.84, 0.26),
    new THREE.Vector2(5.78, 0.18),
    new THREE.Vector2(5.72, 0.16),
  ];

  const geo = new THREE.LatheGeometry(pts, radialSegments);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Submerged central stepped & sculpted marble dais anchoring the 3-tier tower inside the main pool.
 */
export function createCentralSubmergedPlinthGeometry(radialSegments = 64): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(2.14, 0.16),
    new THREE.Vector2(2.14, 0.28),
    new THREE.Vector2(1.98, 0.32),
    new THREE.Vector2(1.96, 0.50),
    new THREE.Vector2(1.74, 0.56),
    new THREE.Vector2(1.68, 0.72),
    new THREE.Vector2(1.58, 0.79),
    new THREE.Vector2(1.48, 0.84),
    new THREE.Vector2(1.36, 0.88),
    new THREE.Vector2(1.18, 0.88),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  applyRadialCarving(geo, 0.30, 0.74, 16, 0.042, 0.85);
  return geo;
}

/**
 * 2. Deeply Fluted Classical Baluster Pedestals for all 3 Tiers.
 */
export function createSculptedTierPedestalGeometry(
  tier: 1 | 2 | 3,
  radialSegments = 64,
): THREE.BufferGeometry {
  let pts: THREE.Vector2[];
  let fluteMinY: number;
  let fluteMaxY: number;
  let fluteCount: number;
  let fluteAmp: number;

  if (tier === 1) {
    pts = [
      new THREE.Vector2(1.38, 0.84),
      new THREE.Vector2(1.36, 0.92),
      new THREE.Vector2(1.24, 0.98),
      new THREE.Vector2(1.28, 1.12),
      new THREE.Vector2(1.18, 1.26),
      new THREE.Vector2(1.00, 1.40),
      new THREE.Vector2(0.94, 1.48),
      new THREE.Vector2(1.06, 1.54),
      new THREE.Vector2(1.18, 1.60),
    ];
    fluteMinY = 0.96;
    fluteMaxY = 1.50;
    fluteCount = 16;
    fluteAmp = 0.062;
  } else if (tier === 2) {
    pts = [
      new THREE.Vector2(0.88, 1.82),
      new THREE.Vector2(0.86, 1.92),
      new THREE.Vector2(0.75, 2.00),
      new THREE.Vector2(0.79, 2.18),
      new THREE.Vector2(0.70, 2.38),
      new THREE.Vector2(0.61, 2.54),
      new THREE.Vector2(0.67, 2.62), // Rosette spout collar ring
      new THREE.Vector2(0.57, 2.70),
      new THREE.Vector2(0.63, 2.78),
      new THREE.Vector2(0.74, 2.86),
    ];
    fluteMinY = 1.98;
    fluteMaxY = 2.54;
    fluteCount = 16;
    fluteAmp = 0.048;
  } else {
    pts = [
      new THREE.Vector2(0.55, 3.04),
      new THREE.Vector2(0.53, 3.12),
      new THREE.Vector2(0.45, 3.20),
      new THREE.Vector2(0.48, 3.38),
      new THREE.Vector2(0.40, 3.58),
      new THREE.Vector2(0.34, 3.74),
      new THREE.Vector2(0.39, 3.82),
      new THREE.Vector2(0.47, 3.90),
    ];
    fluteMinY = 3.18;
    fluteMaxY = 3.76;
    fluteCount = 12;
    fluteAmp = 0.036;
  }

  const geo = new THREE.LatheGeometry(pts, radialSegments);
  applyRadialCarving(geo, fluteMinY, fluteMaxY, fluteCount, fluteAmp, 0.72);
  return geo;
}

/**
 * 3. Deeply Sculpted Concave Gadrooned European Bowls (pronounced scallop flutes + gently lobed classical rim).
 */
export function createGadroonedBowlGeometry(
  tier: 1 | 2 | 3,
  radialSegments = 96,
): THREE.BufferGeometry {
  let pts: THREE.Vector2[];
  let ribMinY: number;
  let ribMaxY: number;
  let ribCount: number;
  let ribAmp: number;
  let rimScallop: { yCenter: number; yBand: number; ampY: number; rMin: number };

  if (tier === 1) {
    pts = [
      new THREE.Vector2(1.06, 1.54),
      new THREE.Vector2(1.36, 1.58),
      new THREE.Vector2(1.78, 1.66),
      new THREE.Vector2(2.18, 1.76),
      new THREE.Vector2(2.48, 1.87),
      new THREE.Vector2(2.62, 1.96),
      new THREE.Vector2(2.68, 2.01),
      new THREE.Vector2(2.66, 2.05),
      new THREE.Vector2(2.58, 2.05),
      new THREE.Vector2(2.50, 2.01),
      new THREE.Vector2(2.34, 1.91),
      new THREE.Vector2(1.88, 1.82),
      new THREE.Vector2(1.18, 1.77),
      new THREE.Vector2(0.76, 1.77),
    ];
    ribMinY = 1.56;
    ribMaxY = 1.96;
    ribCount = 32;
    ribAmp = 0.095;
    rimScallop = { yCenter: 2.03, yBand: 0.075, ampY: 0.018, rMin: 2.48 };
  } else if (tier === 2) {
    pts = [
      new THREE.Vector2(0.64, 2.80),
      new THREE.Vector2(0.86, 2.84),
      new THREE.Vector2(1.14, 2.92),
      new THREE.Vector2(1.40, 3.03),
      new THREE.Vector2(1.56, 3.14),
      new THREE.Vector2(1.64, 3.20),
      new THREE.Vector2(1.62, 3.25),
      new THREE.Vector2(1.55, 3.25),
      new THREE.Vector2(1.48, 3.20),
      new THREE.Vector2(1.34, 3.11),
      new THREE.Vector2(0.98, 3.04),
      new THREE.Vector2(0.46, 3.01),
    ];
    ribMinY = 2.82;
    ribMaxY = 3.17;
    ribCount = 24;
    ribAmp = 0.072;
    rimScallop = { yCenter: 3.23, yBand: 0.065, ampY: 0.015, rMin: 1.46 };
  } else {
    pts = [
      new THREE.Vector2(0.38, 3.86),
      new THREE.Vector2(0.52, 3.90),
      new THREE.Vector2(0.68, 3.98),
      new THREE.Vector2(0.82, 4.08),
      new THREE.Vector2(0.91, 4.18),
      new THREE.Vector2(0.90, 4.23),
      new THREE.Vector2(0.84, 4.23),
      new THREE.Vector2(0.79, 4.18),
      new THREE.Vector2(0.68, 4.10),
      new THREE.Vector2(0.44, 4.04),
      new THREE.Vector2(0.22, 4.03),
    ];
    ribMinY = 3.88;
    ribMaxY = 4.16;
    ribCount = 20;
    ribAmp = 0.048;
    rimScallop = { yCenter: 4.21, yBand: 0.05, ampY: 0.011, rMin: 0.78 };
  }

  const geo = new THREE.LatheGeometry(pts, radialSegments);
  applyRadialCarving(geo, ribMinY, ribMaxY, ribCount, ribAmp, 0.78, rimScallop);
  return geo;
}

/**
 * 4. Classical Sculpted Acorn / Chalice Finial Urn with 4 Baroque Scroll Handles (y = 4.02m -> 4.78m).
 */
export function createFinialUrnGeometry(radialSegments = 56): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.32, 4.02),
    new THREE.Vector2(0.30, 4.10),
    new THREE.Vector2(0.20, 4.18),
    new THREE.Vector2(0.28, 4.30),
    new THREE.Vector2(0.32, 4.42),
    new THREE.Vector2(0.26, 4.54),
    new THREE.Vector2(0.16, 4.63),
    new THREE.Vector2(0.21, 4.69),
    new THREE.Vector2(0.15, 4.75),
    new THREE.Vector2(0.11, 4.78),
    new THREE.Vector2(0.06, 4.78),
    new THREE.Vector2(0.05, 4.71),
  ];
  const urnBody = new THREE.LatheGeometry(pts, radialSegments);
  applyRadialCarving(urnBody, 4.22, 4.58, 12, 0.032, 0.72);

  // Add 4 symmetrical miniature classical scroll handles framing the finial chalice
  const parts: THREE.BufferGeometry[] = [urnBody];
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.20, 4.20, 0),
    new THREE.Vector3(0.38, 4.28, 0),
    new THREE.Vector3(0.42, 4.44, 0),
    new THREE.Vector3(0.32, 4.58, 0),
    new THREE.Vector3(0.19, 4.64, 0),
  ]);
  for (let i = 0; i < 4; i++) {
    const hGeo = new THREE.TubeGeometry(handleCurve, 14, 0.032, 8, false);
    hGeo.rotateY((i * Math.PI) / 2);
    parts.push(hGeo);
  }
  return mergeSimpleGeometries(parts);
}

/**
 * 5A. Sculpted Baroque S-Scroll Volute Corbel Bracket (supports Bowls 1 & 2 around pedestals).
 *     Local origin sits at pedestal centerline radius, extending outward along +Z and upward along +Y.
 */
export function createVoluteCorbelGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.0, 0.0);
  shape.bezierCurveTo(0.18, -0.04, 0.32, 0.08, 0.30, 0.22);
  shape.bezierCurveTo(0.28, 0.34, 0.42, 0.44, 0.56, 0.56);
  shape.bezierCurveTo(0.66, 0.65, 0.64, 0.76, 0.50, 0.78);
  shape.lineTo(0.0, 0.74);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.028,
    bevelSegments: 3,
    curveSegments: 14,
  });
  // Center thickness along X and align bracket outward along +Z
  extrude.translate(0, 0, -0.07);
  extrude.rotateY(-Math.PI / 2);

  // Add upper & lower rolled spiral bosses on the sides of the S-scroll
  const upperRoll = new THREE.CylinderGeometry(0.10, 0.10, 0.24, 14);
  upperRoll.rotateZ(Math.PI / 2);
  upperRoll.translate(0, 0.66, 0.51);

  const lowerRoll = new THREE.CylinderGeometry(0.11, 0.11, 0.23, 14);
  lowerRoll.rotateZ(Math.PI / 2);
  lowerRoll.translate(0, 0.14, 0.20);

  return mergeSimpleGeometries([extrude, upperRoll, lowerRoll]);
}

/**
 * 5B. Sculpted 3D Classical Acanthus Leaf (curved 5-lobe marble leaf cupping pedestal collars).
 *     Extends upward along +Y and curls slightly outward along +Z.
 */
export function createAcanthusLeafGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.16, 0.03, 0.24, 0.12, 0.20, 0.24);
  shape.bezierCurveTo(0.25, 0.31, 0.22, 0.42, 0.14, 0.48);
  shape.bezierCurveTo(0.16, 0.56, 0.08, 0.66, 0.0, 0.72);
  shape.bezierCurveTo(-0.08, 0.66, -0.16, 0.56, -0.14, 0.48);
  shape.bezierCurveTo(-0.22, 0.42, -0.25, 0.31, -0.20, 0.24);
  shape.bezierCurveTo(-0.24, 0.12, -0.16, 0.03, 0, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2,
    curveSegments: 10,
  });

  // Sculpt graceful outward baroque leaf curl & central spine ridge
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const hFrac = Math.max(0, y / 0.72);
    const curlOut = Math.pow(hFrac, 1.9) * 0.22;
    const cupBack = -x * x * 1.45;
    const midrib = Math.exp(-x * x * 90.0) * 0.025 * (1 - hFrac * 0.5);
    pos.setZ(i, z + curlOut + cupBack + midrib);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 5C. Carved Marble Bead-and-Pearl Molding Rings hugging the underside of all 3 bowl rims (1 merged mesh!).
 */
export function createAllBowlBeadRingsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rings: { r: number; y: number; count: number; beadR: number }[] = [
    { r: 2.57, y: 1.95, count: 48, beadR: 0.056 },
    { r: 1.54, y: 3.16, count: 36, beadR: 0.044 },
    { r: 0.85, y: 4.15, count: 24, beadR: 0.032 },
  ];

  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const ang = (i * Math.PI * 2) / ring.count;
      const bead = new THREE.SphereGeometry(ring.beadR, 8, 6);
      bead.scale(1.15, 0.88, 1.15);
      bead.translate(Math.cos(ang) * ring.r, ring.y, Math.sin(ang) * ring.r);
      parts.push(bead);
    }
  }
  return mergeSimpleGeometries(parts);
}

/**
 * 5D. Sculpted Classical Stone Festoon / Laurel Garland Swag draping between the 16 outer basin pilasters.
 */
export function createStoneFestoonSwagGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rWall = 6.26;
  const baySpan = (Math.PI * 2) / FOUNTAIN_LAYOUT.outerJetCount;
  const halfSpan = baySpan * 0.42;

  const pts: THREE.Vector3[] = [];
  const segs = 12;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0..1 across bay
    const ang = (t - 0.5) * 2 * halfSpan;
    const sag = Math.sin(t * Math.PI);
    const y = 0.56 - sag * 0.22;
    const r = rWall + 0.045 + sag * 0.025;
    pts.push(new THREE.Vector3(Math.sin(ang) * r, y, Math.cos(ang) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const swag = new THREE.TubeGeometry(curve, 16, 0.058, 7, false);
  parts.push(swag);

  // Carved central cluster knot & side rosettes along the swag
  const centerNode = new THREE.SphereGeometry(0.082, 10, 8);
  centerNode.scale(1.35, 0.95, 0.85);
  centerNode.translate(0, 0.34, rWall + 0.075);
  parts.push(centerNode);

  for (const side of [-1, 1]) {
    const a = side * halfSpan * 0.52;
    const leafCluster = new THREE.SphereGeometry(0.068, 8, 6);
    leafCluster.scale(1.25, 0.88, 0.82);
    leafCluster.translate(Math.sin(a) * (rWall + 0.06), 0.41, Math.cos(a) * (rWall + 0.06));
    parts.push(leafCluster);
  }

  return mergeSimpleGeometries(parts);
}

/**
 * 5E. Sculpted Pure-White Marble Outer Basin Pilaster with Fluted Shaft & 8-Petal Rosette Medallion.
 */
export function createBasinPilasterGeometry(): THREE.BufferGeometry {
  const block = new THREE.BoxGeometry(0.36, 0.56, 0.15);
  block.translate(0, 0.42, 0);
  const cap = new THREE.BoxGeometry(0.45, 0.09, 0.20);
  cap.translate(0, 0.67, 0.015);
  const base = new THREE.BoxGeometry(0.44, 0.10, 0.19);
  base.translate(0, 0.14, 0.015);
  // Central sculpted medallion ring + raised boss
  const ring = new THREE.TorusGeometry(0.10, 0.024, 8, 16);
  ring.translate(0, 0.42, 0.085);
  const boss = new THREE.SphereGeometry(0.068, 10, 8);
  boss.scale(1, 1, 0.65);
  boss.translate(0, 0.42, 0.085);
  return mergeSimpleGeometries([block, cap, base, ring, boss]);
}

// Exact coaxial launch constants shared by the 16 sculpted marble lotus nozzles & 16 outer parabolic water jets
const OUTER_NOZZLE_PIVOT_Y = 0.70;
const OUTER_NOZZLE_CHALICE_LEN = 0.19;
const OUTER_JET_ARC_HEIGHT = 1.82;
// Solve exact launch tangent angle from vertical (+Y) inward toward center (+Z in nozzle local space)
const OUTER_NOZZLE_TILT_RAD = Math.atan2(
  FOUNTAIN_LAYOUT.outerJetNozzleRadius - FOUNTAIN_LAYOUT.outerJetImpactRadius - 0.04,
  FOUNTAIN_LAYOUT.basinWaterY - (OUTER_NOZZLE_PIVOT_Y + OUTER_NOZZLE_CHALICE_LEN) + 4.0 * OUTER_JET_ARC_HEIGHT,
);
const OUTER_JET_START_RADIUS =
  FOUNTAIN_LAYOUT.outerJetNozzleRadius - Math.sin(OUTER_NOZZLE_TILT_RAD) * (OUTER_NOZZLE_CHALICE_LEN - 0.025);
const OUTER_JET_START_Y =
  OUTER_NOZZLE_PIVOT_Y + Math.cos(OUTER_NOZZLE_TILT_RAD) * (OUTER_NOZZLE_CHALICE_LEN - 0.025);

/**
 * Builds one continuous, smooth, parametrically-curved 3D European Scallop Shell cradle (no sticks!).
 */
function createSmoothScallopShellGeometry(uSegs = 28, vSegs = 16): THREE.BufferGeometry {
  const vertCount = (uSegs + 1) * (vSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  let idx = 0;
  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = base hinge -> 1 = fluted scalloped fan rim
    const spread = 0.18 + Math.pow(v, 0.72) * 0.88; // radial half-angle fan
    const radius = 0.035 + v * 0.23;

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs; // 0..1 left -> right across shell fan
      const s = u * 2 - 1; // -1..1
      const fanAng = s * spread;

      // 9 soft continuous sinusoidal shell flutes fading smoothly near hinge
      const ribWave = Math.cos(s * Math.PI * 4.5);
      const fluteDepth = ribWave * 0.014 * Math.sin(v * Math.PI * 0.88);
      // Graceful scalloped edge contour along the upper rim
      const edgeLobe = 1.0 + ribWave * 0.042 * v * v;
      const rEff = radius * edgeLobe;

      const x = Math.sin(fanAng) * rEff;
      // Cup forward along +Z slightly at sides, arching gracefully upward & slightly back behind the lotus spout
      const y = Math.cos(fanAng) * rEff * 0.94;
      const cupZ = (s * s * 0.048 - Math.pow(v, 1.45) * 0.095) + fluteDepth;

      const i3 = idx * 3;
      const i2 = idx * 2;
      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = cupZ;
      uvs[i2] = u;
      uvs[i2 + 1] = v;
      idx++;
    }
  }

  // Build double-sided closed solid shell thickness (front concave face + offset back convex face)
  const stride = uSegs + 1;
  const frontCount = vertCount;
  const fullPositions = new Float32Array(frontCount * 2 * 3);
  const fullUvs = new Float32Array(frontCount * 2 * 2);

  fullPositions.set(positions, 0);
  fullUvs.set(uvs, 0);
  for (let i = 0; i < frontCount; i++) {
    const i3 = i * 3;
    const dst3 = (frontCount + i) * 3;
    fullPositions[dst3] = positions[i3];
    fullPositions[dst3 + 1] = positions[i3 + 1];
    fullPositions[dst3 + 2] = positions[i3 + 2] - 0.024;
    fullUvs[(frontCount + i) * 2] = uvs[i * 2];
    fullUvs[(frontCount + i) * 2 + 1] = uvs[i * 2 + 1];
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu + 1;
      const d = (iv + 1) * stride + iu;
      // Front face (+Z)
      indices.push(a, b, c, a, c, d);
      // Back face (-Z, reversed winding)
      const ba = frontCount + a;
      const bb = frontCount + b;
      const bc = frontCount + c;
      const bd = frontCount + d;
      indices.push(ba, bc, bb, ba, bd, bc);
    }
  }

  // Stitch outer rim edge between front & back with outward (+Y) normals
  const topRow = vSegs * stride;
  for (let iu = 0; iu < uSegs; iu++) {
    const f0 = topRow + iu;
    const f1 = topRow + iu + 1;
    const b0 = frontCount + f0;
    const b1 = frontCount + f1;
    indices.push(f0, b1, b0, f0, f1, b1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(fullPositions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(fullUvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 5F. Sculpted Pure-White Marble Classical Baluster Pedestal + Smooth Scallop Shell Cradle
 *     + Coaxial Carved Lotus-Bud Nozzle Chalice (aligned 100% coaxially with the parabolic jet!).
 */
export function createMarbleNozzlePlinthGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. High-resolution classical molded baluster pedestal emerging smoothly from the pool floor
  const pedPts: THREE.Vector2[] = [
    new THREE.Vector2(0.28, 0.15),
    new THREE.Vector2(0.28, 0.22),
    new THREE.Vector2(0.24, 0.26),
    new THREE.Vector2(0.22, 0.34),
    new THREE.Vector2(0.16, 0.48),
    new THREE.Vector2(0.15, 0.58),
    new THREE.Vector2(0.19, 0.63),
    new THREE.Vector2(0.23, 0.67),
    new THREE.Vector2(0.235, 0.70),
    new THREE.Vector2(0.21, 0.72),
    new THREE.Vector2(0.12, 0.72),
    new THREE.Vector2(0.06, 0.70),
  ];
  const pedestal = new THREE.LatheGeometry(pedPts, 32);
  applyRadialCarving(pedestal, 0.28, 0.60, 12, 0.011, 0.85);
  parts.push(pedestal);

  // 2. Smooth 1-piece sculpted European Scallop Shell rising gracefully behind the lotus spout
  const shell = createSmoothScallopShellGeometry(28, 16);
  shell.translate(0, 0.69, -0.055);
  parts.push(shell);

  // 3. Sculpted Fluted Lotus-Bud Nozzle Chalice tilted at EXACT coaxial launch angle OUTER_NOZZLE_TILT_RAD
  const lotusPts: THREE.Vector2[] = [
    new THREE.Vector2(0.088, 0.0),
    new THREE.Vector2(0.092, 0.03),
    new THREE.Vector2(0.072, 0.065),
    new THREE.Vector2(0.078, 0.115),
    new THREE.Vector2(0.064, 0.155),
    new THREE.Vector2(0.072, 0.182), // Flared sculpted lotus lip
    new THREE.Vector2(0.062, 0.194),
    new THREE.Vector2(0.044, 0.194), // Crisp circular nozzle mouth rim
    new THREE.Vector2(0.034, 0.175), // Hollow recessed throat so water stream emerges cleanly from center!
    new THREE.Vector2(0.028, 0.135),
  ];
  const lotusChalice = new THREE.LatheGeometry(lotusPts, 24);
  applyRadialCarving(lotusChalice, 0.04, 0.17, 8, 0.008, 0.85);
  // Tilt +Y axis forward toward +Z (inward toward fountain center) by EXACT launch tangent angle!
  lotusChalice.rotateX(OUTER_NOZZLE_TILT_RAD);
  lotusChalice.translate(0, OUTER_NOZZLE_PIVOT_Y, 0);
  parts.push(lotusChalice);

  return mergeSimpleGeometries(parts);
}

/**
 * Sculpted 8-petal Lion/Rosette Spout Head on Tier-2 pedestal collar.
 */
export function createMarbleRosetteSpoutGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const disc = new THREE.CylinderGeometry(0.125, 0.145, 0.06, 16);
  disc.rotateX(Math.PI / 2);
  parts.push(disc);

  const ring = new THREE.TorusGeometry(0.105, 0.024, 8, 16);
  ring.translate(0, 0, 0.032);
  parts.push(ring);

  const snout = new THREE.CylinderGeometry(0.034, 0.058, 0.13, 12);
  snout.rotateX(Math.PI / 2 + 0.14);
  snout.translate(0, -0.01, 0.065);
  parts.push(snout);

  return mergeSimpleGeometries(parts);
}

/**
 * 6. Physically-curved Parabolic Falling Water Sheet (Nappe Curtain) between tiers.
 */
export function createParabolicNappeGeometry(
  topRadius: number,
  topY: number,
  bottomRadius: number,
  bottomY: number,
  radialSegments = 56,
  verticalSegments = 18,
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const drop = topY - bottomY;
  const drTotal = bottomRadius - topRadius;

  for (let i = 0; i <= verticalSegments; i++) {
    const u = i / verticalSegments;
    const fallFrac = 1.0 - u;
    const curve = Math.pow(fallFrac, 0.62);
    const r = topRadius + drTotal * curve;
    const lipCurl = u > 0.92 ? -((u - 0.92) / 0.08) * 0.045 : 0;
    const y = bottomY + u * drop;
    pts.push(new THREE.Vector2(r + lipCurl, y));
  }

  const geo = new THREE.LatheGeometry(pts, radialSegments);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds one variable-radius parabolic water jet tube with UVs & per-jet animation metadata.
 */
function buildVariableParabolicTube(spec: ParabolicJetSpec): THREE.BufferGeometry {
  const tubularSegs = spec.tubularSegments ?? 28;
  const radialSegs = spec.radialSegments ?? 8;

  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= tubularSegs; i++) {
    const s = i / tubularSegs;
    const x = THREE.MathUtils.lerp(spec.start.x, spec.end.x, s);
    const z = THREE.MathUtils.lerp(spec.start.z, spec.end.z, s);
    const baseY = THREE.MathUtils.lerp(spec.start.y, spec.end.y, s);
    const y = baseY + 4.0 * spec.arcHeight * s * (1.0 - s);
    points.push(new THREE.Vector3(x, y, z));
  }

  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);

  const vertCount = (tubularSegs + 1) * (radialSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const jetMeta = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const dir = new THREE.Vector3();

  let vIdx = 0;
  for (let i = 0; i <= tubularSegs; i++) {
    const s = i / tubularSegs;
    curve.getPointAt(s, P);
    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);

    const r =
      s < 0.5
        ? THREE.MathUtils.lerp(spec.rStart, spec.rMid, Math.sin(s * Math.PI))
        : THREE.MathUtils.lerp(spec.rMid, spec.rEnd, (s - 0.5) * 2.0);

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const angle = v * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      dir.set(
        cosA * N.x + sinA * B.x,
        cosA * N.y + sinA * B.y,
        cosA * N.z + sinA * B.z,
      ).normalize();

      const i3 = vIdx * 3;
      const i2 = vIdx * 2;
      positions[i3] = P.x + dir.x * r;
      positions[i3 + 1] = P.y + dir.y * r;
      positions[i3 + 2] = P.z + dir.z * r;

      normals[i3] = dir.x;
      normals[i3 + 1] = dir.y;
      normals[i3 + 2] = dir.z;

      uvs[i2] = s;
      uvs[i2 + 1] = v;

      jetMeta[i2] = spec.phaseOffset;
      jetMeta[i2 + 1] = spec.speedScale;

      vIdx++;
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("aJetMeta", new THREE.BufferAttribute(jetMeta, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Vertical Central Fountain Spire (rising column + blooming aerated crown apex).
 */
export function createCentralSpireJetGeometry(radialSegments = 24, heightSegments = 22): THREE.BufferGeometry {
  const baseY = FOUNTAIN_LAYOUT.finialTopY - 0.02;
  const peakY = FOUNTAIN_LAYOUT.spirePeakY;
  const height = peakY - baseY;

  const vertCount = (heightSegments + 1) * (radialSegments + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const jetMeta = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  let vIdx = 0;
  for (let i = 0; i <= heightSegments; i++) {
    const s = i / heightSegments;
    const y = baseY + s * height;
    let r: number;
    if (s < 0.78) {
      r = THREE.MathUtils.lerp(0.052, 0.115, Math.pow(s / 0.78, 1.15));
    } else {
      const topT = (s - 0.78) / 0.22;
      r = 0.115 * Math.cos(topT * Math.PI * 0.46) + 0.022;
    }

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const nx = Math.cos(theta);
      const nz = Math.sin(theta);

      const i3 = vIdx * 3;
      const i2 = vIdx * 2;
      positions[i3] = nx * r;
      positions[i3 + 1] = y;
      positions[i3 + 2] = nz * r;

      normals[i3] = nx;
      normals[i3 + 1] = s > 0.85 ? (s - 0.85) * 3.0 : 0.08;
      normals[i3 + 2] = nz;

      uvs[i2] = s;
      uvs[i2 + 1] = v;
      jetMeta[i2] = 0.0;
      jetMeta[i2 + 1] = 1.18;
      vIdx++;
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < heightSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("aJetMeta", new THREE.BufferAttribute(jetMeta, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 7. Merges ALL 3 Layers of Parabolic Water Jets into 1 GPU-animated draw call.
 */
export function createAllWaterJetsGeometry(highQuality: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tubular = highQuality ? 42 : 28;
  const radial = highQuality ? 9 : 7;

  parts.push(createCentralSpireJetGeometry(highQuality ? 24 : 16, highQuality ? 22 : 16));

  for (let k = 0; k < FOUNTAIN_LAYOUT.crownJetCount; k++) {
    const ang = (k * Math.PI * 2) / FOUNTAIN_LAYOUT.crownJetCount;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    parts.push(
      buildVariableParabolicTube({
        start: new THREE.Vector3(ca * 0.08, FOUNTAIN_LAYOUT.finialTopY - 0.04, sa * 0.08),
        end: new THREE.Vector3(ca * 0.64, FOUNTAIN_LAYOUT.bowl3.waterY, sa * 0.64),
        arcHeight: 1.08 + (k % 2) * 0.06,
        rStart: 0.022,
        rMid: 0.032,
        rEnd: 0.044,
        phaseOffset: k * 0.37,
        speedScale: 1.15,
        tubularSegments: highQuality ? 30 : 20,
        radialSegments: radial,
      }),
    );
  }

  for (let k = 0; k < FOUNTAIN_LAYOUT.outerJetCount; k++) {
    const ang = (k * Math.PI * 2) / FOUNTAIN_LAYOUT.outerJetCount;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    parts.push(
      buildVariableParabolicTube({
        start: new THREE.Vector3(
          ca * OUTER_JET_START_RADIUS,
          OUTER_JET_START_Y,
          sa * OUTER_JET_START_RADIUS,
        ),
        end: new THREE.Vector3(
          ca * FOUNTAIN_LAYOUT.outerJetImpactRadius,
          FOUNTAIN_LAYOUT.basinWaterY,
          sa * FOUNTAIN_LAYOUT.outerJetImpactRadius,
        ),
        arcHeight: OUTER_JET_ARC_HEIGHT + (k % 2) * 0.04,
        rStart: 0.024,
        rMid: 0.037,
        rEnd: 0.052,
        phaseOffset: k * 0.29,
        speedScale: 1.0 + (k % 3) * 0.04,
        tubularSegments: tubular,
        radialSegments: radial,
      }),
    );
  }

  for (let k = 0; k < FOUNTAIN_LAYOUT.midJetCount; k++) {
    const ang = ((k + 0.5) * Math.PI * 2) / FOUNTAIN_LAYOUT.midJetCount;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    parts.push(
      buildVariableParabolicTube({
        start: new THREE.Vector3(ca * 0.68, 2.52, sa * 0.68),
        end: new THREE.Vector3(ca * 2.22, FOUNTAIN_LAYOUT.bowl1.waterY, sa * 2.22),
        arcHeight: 0.36,
        rStart: 0.020,
        rMid: 0.029,
        rEnd: 0.042,
        phaseOffset: k * 0.53 + 1.1,
        speedScale: 1.08,
        tubularSegments: highQuality ? 22 : 16,
        radialSegments: radial,
      }),
    );
  }

  return mergeSimpleGeometries(parts);
}

/**
 * 8. GPU-Driven Fine Sparkle Spray & Splash Droplet Particles.
 */
export function createSprayParticleGeometry(highQuality: boolean): THREE.BufferGeometry {
  const crownCount = highQuality ? 160 : 75;
  const outerArcCount = highQuality ? 260 : 120;
  const splashBounceCount = highQuality ? 220 : 95;
  const total = crownCount + outerArcCount + splashBounceCount;

  const positions = new Float32Array(total * 3);
  const origins = new Float32Array(total * 3);
  const velocities = new Float32Array(total * 3);
  const metas = new Float32Array(total * 4);

  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let idx = 0;
  const pushParticle = (
    ox: number,
    oy: number,
    oz: number,
    vx: number,
    vy: number,
    vz: number,
    phase: number,
    life: number,
    size: number,
    gravity: number,
  ) => {
    const i3 = idx * 3;
    const i4 = idx * 4;
    positions[i3] = ox;
    positions[i3 + 1] = oy;
    positions[i3 + 2] = oz;
    origins[i3] = ox;
    origins[i3 + 1] = oy;
    origins[i3 + 2] = oz;
    velocities[i3] = vx;
    velocities[i3 + 1] = vy;
    velocities[i3 + 2] = vz;
    metas[i4] = phase;
    metas[i4 + 1] = life;
    metas[i4 + 2] = size;
    metas[i4 + 3] = gravity;
    idx++;
  };

  for (let i = 0; i < crownCount; i++) {
    const ang = rand() * Math.PI * 2;
    const isApex = i < crownCount * 0.6;
    if (isApex) {
      const spreadR = 0.04 + rand() * 0.08;
      const radialSpeed = 0.35 + rand() * 0.65;
      pushParticle(
        Math.cos(ang) * spreadR,
        FOUNTAIN_LAYOUT.spirePeakY - 0.15 + rand() * 0.2,
        Math.sin(ang) * spreadR,
        Math.cos(ang) * radialSpeed,
        0.55 + rand() * 0.95,
        Math.sin(ang) * radialSpeed,
        rand(),
        0.75 + rand() * 0.45,
        2.4 + rand() * 2.8,
        5.8,
      );
    } else {
      const k = i % FOUNTAIN_LAYOUT.crownJetCount;
      const jAng = (k * Math.PI * 2) / FOUNTAIN_LAYOUT.crownJetCount + (rand() - 0.5) * 0.18;
      const r0 = 0.25 + rand() * 0.36;
      pushParticle(
        Math.cos(jAng) * r0,
        5.15 + rand() * 0.48,
        Math.sin(jAng) * r0,
        Math.cos(jAng) * (0.3 + rand() * 0.4),
        0.35 + rand() * 0.6,
        Math.sin(jAng) * (0.3 + rand() * 0.4),
        rand(),
        0.55 + rand() * 0.35,
        2.0 + rand() * 2.2,
        5.4,
      );
    }
  }

  for (let i = 0; i < outerArcCount; i++) {
    const k = i % FOUNTAIN_LAYOUT.outerJetCount;
    const ang = (k * Math.PI * 2) / FOUNTAIN_LAYOUT.outerJetCount;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const s = 0.22 + rand() * 0.72;
    const r = THREE.MathUtils.lerp(FOUNTAIN_LAYOUT.outerJetNozzleRadius, FOUNTAIN_LAYOUT.outerJetImpactRadius, s);
    const y = THREE.MathUtils.lerp(0.83, FOUNTAIN_LAYOUT.basinWaterY, s) + 4.0 * 1.82 * s * (1.0 - s);
    const tangentOut = (rand() - 0.5) * 0.38;
    const inSpeed = -0.65 - rand() * 0.55;
    pushParticle(
      ca * r + (rand() - 0.5) * 0.08,
      y + (rand() - 0.5) * 0.06,
      sa * r + (rand() - 0.5) * 0.08,
      ca * inSpeed - sa * tangentOut,
      0.35 + rand() * 0.75,
      sa * inSpeed + ca * tangentOut,
      rand(),
      0.48 + rand() * 0.38,
      2.1 + rand() * 2.4,
      6.4,
    );
  }

  for (let i = 0; i < splashBounceCount; i++) {
    const bucket = i % 3;
    if (bucket === 0) {
      const k = Math.floor(rand() * FOUNTAIN_LAYOUT.outerJetCount);
      const ang = (k * Math.PI * 2) / FOUNTAIN_LAYOUT.outerJetCount;
      const jitterAng = rand() * Math.PI * 2;
      const rImpact = FOUNTAIN_LAYOUT.outerJetImpactRadius;
      const spd = 0.25 + rand() * 0.55;
      pushParticle(
        Math.cos(ang) * rImpact + Math.cos(jitterAng) * 0.09,
        FOUNTAIN_LAYOUT.basinWaterY + 0.03,
        Math.sin(ang) * rImpact + Math.sin(jitterAng) * 0.09,
        Math.cos(jitterAng) * spd,
        0.95 + rand() * 0.95,
        Math.sin(jitterAng) * spd,
        rand(),
        0.42 + rand() * 0.32,
        2.3 + rand() * 2.5,
        7.2,
      );
    } else if (bucket === 1) {
      const ang = rand() * Math.PI * 2;
      const r = FOUNTAIN_LAYOUT.cascade1ImpactRadius + (rand() - 0.5) * 0.16;
      const outSpd = 0.25 + rand() * 0.55;
      pushParticle(
        Math.cos(ang) * r,
        FOUNTAIN_LAYOUT.basinWaterY + 0.02,
        Math.sin(ang) * r,
        Math.cos(ang) * outSpd,
        0.72 + rand() * 0.78,
        Math.sin(ang) * outSpd,
        rand(),
        0.42 + rand() * 0.30,
        2.1 + rand() * 2.4,
        6.8,
      );
    } else {
      const onBowl1 = rand() > 0.42;
      const ang = rand() * Math.PI * 2;
      const r = onBowl1 ? 1.84 + (rand() - 0.5) * 0.24 : 1.06 + (rand() - 0.5) * 0.14;
      const y = onBowl1 ? FOUNTAIN_LAYOUT.bowl1.waterY + 0.02 : FOUNTAIN_LAYOUT.bowl2.waterY + 0.02;
      const spd = 0.2 + rand() * 0.42;
      pushParticle(
        Math.cos(ang) * r,
        y,
        Math.sin(ang) * r,
        Math.cos(ang) * spd,
        0.6 + rand() * 0.65,
        Math.sin(ang) * spd,
        rand(),
        0.38 + rand() * 0.28,
        1.9 + rand() * 2.0,
        6.5,
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aOrigin", new THREE.BufferAttribute(origins, 3));
  geo.setAttribute("aVelocity", new THREE.BufferAttribute(velocities, 3));
  geo.setAttribute("aMeta", new THREE.BufferAttribute(metas, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3.2, 0), 7.5);
  return geo;
}
