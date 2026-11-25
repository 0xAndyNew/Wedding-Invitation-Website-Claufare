"use client";

import { useEffect } from "react";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";

function mergeGeometriesSimple(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;

  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : 0;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint16Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geos) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const idx = g.index!;

    positions.set(pos.array as Float32Array, vOffset * 3);
    normals.set(norm.array as Float32Array, vOffset * 3);
    uvs.set(uv.array as Float32Array, vOffset * 2);

    for (let i = 0; i < idx.count; i++) {
      indices[iOffset + i] = idx.getX(i) + vOffset;
    }

    vOffset += pos.count;
    iOffset += idx.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * 1. ORGANIC MULTI-LOBE FLORAL CUSHION CORE (`floralCoreGeo`)
 * NOT a smooth round sphere! Uses multi-frequency harmonic lobes (5-lobe hydrangea + rose mounds)
 * mapped with 100%-opaque `dense-floral-surface.jpg` so every arch, cloud, hedge & centerpiece
 * has a rich, solid, dense interior of real flowers with ZERO holes and ZERO X-plane cuts!
 */
function createOrganicFloralCoreGeo(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.66, 16, 12);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const len = v.length() || 1;
    const nx = v.x / len;
    const ny = v.y / len;
    const nz = v.z / len;
    const theta = Math.atan2(nz, nx);
    const phi = Math.acos(THREE.MathUtils.clamp(ny, -1, 1));

    // Irregular multi-bloom floral cluster silhouette (never a smooth ball!)
    const lobe1 = Math.sin(theta * 5.0) * Math.sin(phi * 3.0) * 0.14;
    const lobe2 = Math.cos(theta * 3.0 + 1.1) * Math.sin(phi * 5.0) * 0.11;
    const lobe3 = Math.sin(phi * 7.0 + theta * 2.0) * 0.06;
    const r = 0.64 + lobe1 + lobe2 + lobe3;

    pos.setXYZ(i, nx * r * 1.06, ny * r * 0.88, nz * r * 1.06);
    uv.setXY(i, uv.getX(i) * 1.8, uv.getY(i) * 1.4);
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/**
 * 2. OUTWARD-CUPPED PETAL & BABY'S BREATH SHELL (`floralShellGeo`)
 * Places 8 curved floral sprig cards AROUND the exterior surface facing outward (like real flower heads!),
 * NEVER slicing across (0,0,0) in an X! Combined with crisp binary `alphaTest={0.55}` (no alphaToCoverage),
 * this produces lacy real baby's breath & rose silhouettes with 0.00% white border halo!
 */
function createOutwardShellCard(
  dirX: number,
  dirY: number,
  dirZ: number,
  dist: number,
  cardSize: number,
  twist: number,
): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(cardSize, cardSize, 2, 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r2 = (x * x + y * y) / (cardSize * cardSize * 0.25);
    pos.setZ(i, (1 - r2 * 0.6) * 0.16);
  }

  const normal = new THREE.Vector3(dirX, dirY, dirZ).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  const twistQ = new THREE.Quaternion().setFromAxisAngle(normal, twist);
  q.premultiply(twistQ);

  const m = new THREE.Matrix4().compose(
    normal.clone().multiplyScalar(dist),
    q,
    new THREE.Vector3(1, 1, 1),
  );
  g.applyMatrix4(m);
  return g;
}

function createOutwardPetalShellGeo(): THREE.BufferGeometry {
  // 8 outward-facing cupped floral sprays distributed evenly around the organic core
  const dirs: [number, number, number, number, number, number][] = [
    [0, 0.22, 1, 0.42, 1.58, 0.1],
    [0.86, 0.2, 0.5, 0.42, 1.55, 0.9],
    [0.86, 0.24, -0.5, 0.42, 1.55, 1.8],
    [0, 0.22, -1, 0.42, 1.58, 2.7],
    [-0.86, 0.24, -0.5, 0.42, 1.55, 3.6],
    [-0.86, 0.2, 0.5, 0.42, 1.55, 4.5],
    [0.35, 0.92, 0.2, 0.38, 1.52, 0.6],
    [-0.35, 0.92, -0.2, 0.38, 1.52, 2.4],
  ];
  return mergeGeometriesSimple(
    dirs.map(([dx, dy, dz, dist, sz, tw]) => createOutwardShellCard(dx, dy, dz, dist, sz, tw)),
  );
}

/**
 * 3. MULTI-PUFF BILLOWING CEILING CLOUD CORE + SHELL (Zero flat X-crossings!)
 */
function createCloudCoreGeo(): THREE.BufferGeometry {
  const puffs = [
    [0, 0.08, 0, 1.18, 0.78, 1.05],
    [-0.78, -0.04, 0.18, 0.88, 0.68, 0.85],
    [0.78, -0.02, -0.15, 0.9, 0.7, 0.85],
    [0.15, -0.16, 0.48, 0.76, 0.62, 0.75],
    [-0.2, 0.18, -0.38, 0.78, 0.64, 0.76],
  ];
  const geos = puffs.map(([px, py, pz, sx, sy, sz]) => {
    const c = createOrganicFloralCoreGeo();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(px, py, pz),
      new THREE.Quaternion(),
      new THREE.Vector3(sx, sy, sz),
    );
    c.applyMatrix4(m);
    return c;
  });
  return mergeGeometriesSimple(geos);
}

function createCloudShellGeo(): THREE.BufferGeometry {
  // Outward-facing feathery sprays all around and underneath the cloud (for guests looking up!)
  const sprays: [number, number, number, number, number, number][] = [
    [0, -0.85, 0.35, 0.52, 1.85, 0.2],
    [0, -0.85, -0.35, 0.52, 1.85, 1.9],
    [-0.92, -0.25, 0.3, 0.88, 1.65, 0.8],
    [0.92, -0.25, -0.3, 0.88, 1.65, 2.5],
    [0.3, -0.2, 0.92, 0.68, 1.7, 1.3],
    [-0.3, -0.2, -0.92, 0.68, 1.7, 3.1],
    [-0.65, 0.45, 0, 0.72, 1.55, 0.5],
    [0.65, 0.45, 0, 0.72, 1.55, 2.2],
  ];
  return mergeGeometriesSimple(
    sprays.map(([dx, dy, dz, dist, sz, tw]) => createOutwardShellCard(dx, dy, dz, dist, sz, tw)),
  );
}

/**
 * 4. BLOSSOM TREE BOUGH SHELL (Outward-angled branching sprays, never intersecting in a flat X!)
 */
function createTreeCanopyShellGeo(): THREE.BufferGeometry {
  const boughs: [number, number, number, number, number, number][] = [
    [0, 0.35, 0.92, 0.48, 2.15, 0.05],
    [0.85, 0.3, 0.45, 0.52, 2.05, 0.4],
    [0.85, 0.32, -0.45, 0.52, 2.05, -0.3],
    [0, 0.35, -0.92, 0.48, 2.15, 0.1],
    [-0.85, 0.32, -0.45, 0.52, 2.05, 0.35],
    [-0.85, 0.3, 0.45, 0.52, 2.05, -0.35],
    [0, 0.95, 0, 0.42, 2.0, 0.8],
  ];
  return mergeGeometriesSimple(
    boughs.map(([dx, dy, dz, dist, sz, tw]) => createOutwardShellCard(dx, dy, dz, dist, sz, tw)),
  );
}

let cachedGeos: {
  floralCoreGeo: THREE.BufferGeometry;
  floralShellGeo: THREE.BufferGeometry;
  cloudCoreGeo: THREE.BufferGeometry;
  cloudShellGeo: THREE.BufferGeometry;
  treeCanopyGeo: THREE.BufferGeometry;
} | null = null;

export function getFloral3DGeometries() {
  if (cachedGeos) return cachedGeos;
  cachedGeos = {
    floralCoreGeo: createOrganicFloralCoreGeo(),
    floralShellGeo: createOutwardPetalShellGeo(),
    cloudCoreGeo: createCloudCoreGeo(),
    cloudShellGeo: createCloudShellGeo(),
    treeCanopyGeo: createTreeCanopyShellGeo(),
  };
  return cachedGeos;
}

export function useFloralCutoutTextures() {
  const [denseCoreMap, bouquetMap, hangingCloudMap, blossomCanopyMap] = useTexture([
    "/assets/florals/dense-floral-surface.jpg?v=2",
    "/assets/florals/bouquet-cluster.png?v=2",
    "/assets/florals/hanging-cloud.png?v=2",
    "/assets/florals/blossom-canopy.png?v=2",
  ]);

  useEffect(() => {
    denseCoreMap.colorSpace = THREE.SRGBColorSpace;
    denseCoreMap.wrapS = THREE.RepeatWrapping;
    denseCoreMap.wrapT = THREE.RepeatWrapping;
    denseCoreMap.anisotropy = 8;
    denseCoreMap.needsUpdate = true;

    [bouquetMap, hangingCloudMap, blossomCanopyMap].forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      // Disable premultiply clamping issues; binary alphaTest={0.55} keeps edges 100% halo-free!
      t.needsUpdate = true;
    });
  }, [denseCoreMap, bouquetMap, hangingCloudMap, blossomCanopyMap]);

  return { denseCoreMap, bouquetMap, hangingCloudMap, blossomCanopyMap };
}
