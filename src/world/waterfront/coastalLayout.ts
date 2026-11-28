"use client";

import * as THREE from "three";

/**
 * Shared architectural & coastal layout constants so `WaterfrontPromenade`,
 * `CoastalVistaLandscape`, `coastalOceanShaders`, and `RoyalForecourtGarden`
 * align to the millimeter with zero gaps or z-fighting.
 */
export const LOWER_PLAZA_Y = -1.76;
export const OCEAN_WATER_Y = -3.65;
export const SEAWALL_BOTTOM_Y = -4.25;

/** Peninsula esplanade bounds (matches the existing 78m-wide lower courtyard x ∈ [-39, +39], z ∈ [44, 98], extended around palace flanks to z = -58) */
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

export interface CoastalIslandSpec {
  id: string;
  x: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  height: number;
  rotY: number;
  seed: number;
  hasLighthouse?: boolean;
  hasVillas?: boolean;
}

/**
 * 6 curated Mediterranean / Lake Como coastal islands & rocky promontories framing
 * open sparkling sea channels in every direction (courtyard, staircase, side ballroom windows).
 */
export const COASTAL_ISLANDS: CoastalIslandSpec[] = [
  // 1. Scenic Lighthouse Headland (right-forward sector — frames the right side of the sun channel)
  {
    id: "lighthouse-headland",
    x: 126,
    z: -34,
    radiusX: 29,
    radiusZ: 22,
    height: 15.5,
    rotY: 0.42,
    seed: 11.7,
    hasLighthouse: true,
  },
  // 2. Cypress Islet off right flank (visible from right courtyard & ballroom right windows)
  {
    id: "east-cypress-islet",
    x: 146,
    z: 56,
    radiusX: 24,
    radiusZ: 18,
    height: 13.8,
    rotY: -0.58,
    seed: 23.4,
    hasVillas: true,
  },
  // 3. Villa Point Island off left flank (visible from left courtyard & ballroom left windows)
  {
    id: "west-villa-island",
    x: -138,
    z: -18,
    radiusX: 31,
    radiusZ: 23,
    height: 17.5,
    rotY: 0.35,
    seed: 37.9,
    hasVillas: true,
  },
  // 4. Pine Cove Islet (left-south bay)
  {
    id: "southwest-pine-islet",
    x: -136,
    z: 84,
    radiusX: 23,
    radiusZ: 19,
    height: 12.6,
    rotY: -0.22,
    seed: 51.2,
  },
  // 5. Distant South-East Framing Headland (leaves wide open sea channel directly south at x = 0)
  {
    id: "southeast-headland",
    x: 112,
    z: 182,
    radiusX: 34,
    radiusZ: 24,
    height: 16.2,
    rotY: 0.78,
    seed: 64.8,
    hasVillas: true,
  },
  // 6. Distant North-West Bay Islet behind palace
  {
    id: "northwest-bay-islet",
    x: -88,
    z: -146,
    radiusX: 28,
    radiusZ: 21,
    height: 14.4,
    rotY: -0.64,
    seed: 79.3,
  },
];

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
