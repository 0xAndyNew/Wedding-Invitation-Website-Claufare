"use client";

import * as THREE from "three";

/**
 * Shared architectural & coastal bay layout constants so
 * `WaterfrontPromenade`, `DistantGreenMountains`, `coastalOceanShaders`,
 * and `RoyalForecourtGarden` align cleanly with zero gaps or collisions.
 */
export const LOWER_PLAZA_Y = -1.76;
export const OCEAN_WATER_Y = -3.65;
export const SEAWALL_BOTTOM_Y = -4.25;

/** Peninsula esplanade bounds (78m x 156m Royal Peninsula surrounding Palais Royal) */
export const PENINSULA_HALF_X = 39.0;
export const PENINSULA_Z_MIN = -58.0;
export const PENINSULA_Z_MAX = 98.0;
export const PENINSULA_CENTER_Z = (PENINSULA_Z_MIN + PENINSULA_Z_MAX) * 0.5; // 20.0
export const PENINSULA_HALF_Z = (PENINSULA_Z_MAX - PENINSULA_Z_MIN) * 0.5; // 78.0

/** Sky dome & ocean center (matches SkyAndCloudsRig `[0, 0, 12]`) */
export const WORLD_PANORAMA_CENTER_Z = 12.0;
export const SKY_DOME_RADIUS = 318.0;
export const OCEAN_RADIUS = 308.0;

/** Shared normalized moon direction (matches SkyAndCloudsRig night moon) */
export const MOON_WORLD_DIRECTION = new THREE.Vector3(-0.34, 0.42, -0.84).normalize();

export interface GreenMountainRangeSpec {
  id: string;
  x: number;
  z: number;
  length: number;
  depth: number;
  height: number;
  rotY: number;
  seed: number;
}

/**
 * 4 sweeping distant coastal green mountain ranges (232m..252m offshore):
 * Framed gracefully along far horizon corners (like Son Tra Peninsula in the distance),
 * leaving >60% of the 360° sea completely wide-open shimmering ocean to the horizon.
 */
export const DISTANT_GREEN_MOUNTAINS: GreenMountainRangeSpec[] = [
  // East-Northeast sweeping coastal green mountain range (tangential to horizon, gentle realistic slope!)
  { id: "ene-green-range", x: 224, z: -56, length: 168, depth: 56, height: 22, rotY: 1.86, seed: 11.4 },
  // Far Southeast rolling green mountain headland (frames right corner of southern bay overlook)
  { id: "se-green-range", x: 168, z: 198, length: 158, depth: 52, height: 20, rotY: 0.74, seed: 27.8 },
  // Far Southwest gentle green coastal range (frames left corner of southern bay overlook)
  { id: "sw-green-range", x: -172, z: 194, length: 152, depth: 52, height: 19, rotY: -0.76, seed: 43.2 },
  // Far West-Northwest sweeping lush green ridge (tangential to horizon, visible from left windows & rear)
  { id: "wnw-green-range", x: -208, z: -96, length: 168, depth: 56, height: 23, rotY: 1.09, seed: 61.9 },
];

/** Coastal foot points passed to ocean shader for gentle emerald-teal shallows along distant capes */
export const OCEAN_FOAM_ISLANDS = DISTANT_GREEN_MOUNTAINS.map((m) => ({
  x: m.x,
  z: m.z,
  scaleXZ: Math.max(m.length, m.depth) * 0.28,
}));

/** Turned neoclassical vase-profile marble baluster (height = 0.72m, centered at y = 0 -> [-0.36, +0.36]) */
export function createClassicalBalusterGeometry(segments = 12): THREE.BufferGeometry {
  const profile = [
    new THREE.Vector2(0.0, -0.36),
    new THREE.Vector2(0.095, -0.36),
    new THREE.Vector2(0.095, -0.30),
    new THREE.Vector2(0.072, -0.24),
    new THREE.Vector2(0.108, -0.10),
    new THREE.Vector2(0.112, -0.02),
    new THREE.Vector2(0.082, 0.11),
    new THREE.Vector2(0.056, 0.21),
    new THREE.Vector2(0.078, 0.29),
    new THREE.Vector2(0.095, 0.32),
    new THREE.Vector2(0.095, 0.36),
    new THREE.Vector2(0.0, 0.36),
  ];
  const geo = new THREE.LatheGeometry(profile, segments);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Royal neoclassical sculpted Carrara marble urn finial (height = 0.90m, base at y = 0) */
export function createClassicalNewelUrnGeometry(segments = 16): THREE.BufferGeometry {
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.23, 0.0),
    new THREE.Vector2(0.23, 0.06),
    new THREE.Vector2(0.18, 0.11),
    new THREE.Vector2(0.10, 0.21),
    new THREE.Vector2(0.14, 0.27),
    new THREE.Vector2(0.28, 0.44),
    new THREE.Vector2(0.31, 0.56),
    new THREE.Vector2(0.25, 0.65),
    new THREE.Vector2(0.28, 0.70),
    new THREE.Vector2(0.17, 0.75),
    new THREE.Vector2(0.08, 0.83),
    new THREE.Vector2(0.04, 0.88),
    new THREE.Vector2(0.0, 0.90),
  ];
  const geo = new THREE.LatheGeometry(profile, segments);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
