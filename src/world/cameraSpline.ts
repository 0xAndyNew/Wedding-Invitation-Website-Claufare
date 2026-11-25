import * as THREE from "three";

/**
 * Continuous 3D walkthrough camera spline through the Crystal Sky Ballroom
 * down the 100% OPEN center marble aisle:
 * - p = 0.00..0.04: Symmetrical wide view of Entrance Floral Arch, Welcome Sign & 3D Gift Box QR
 * - p = 0.20: Gliding right through the Floral Archway (z = +21.8)
 * - p = 0.36: Station 2 (Banquet Hall) — wide elevated view framing BOTH Left & Right rows of clickable Feast Tables
 * - p = 0.67: Station 3 (Ceremony Aisle) — gliding between floral hedges & Love Story frames
 * - p = 0.94..1.00: Station 4 (Main Stage) — Couple Portrait, Champagne Tower & 5-Tier Wedding Cake
 */
export const CAMERA_POSITION_CURVE = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0, 2.25, 30.2),
    new THREE.Vector3(0, 2.15, 28.4),
    new THREE.Vector3(0, 2.18, 21.5),
    new THREE.Vector3(0, 2.65, 16.8),
    new THREE.Vector3(0, 2.25, 8.8),
    new THREE.Vector3(0, 1.95, -1.8),
    new THREE.Vector3(0.28, 2.02, -8.8),
    new THREE.Vector3(0, 2.18, -12.8),
  ],
  false,
  "catmullrom",
  0.45,
);

export const CAMERA_LOOKAT_CURVE = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0, 2.15, 21.8),
    new THREE.Vector3(0, 2.05, 21.8),
    new THREE.Vector3(0, 1.85, 12.0),
    new THREE.Vector3(0, 1.15, 7.5),
    new THREE.Vector3(0, 1.55, -4.0),
    new THREE.Vector3(0, 2.05, -17.5),
    new THREE.Vector3(0.75, 2.0, -18.2),
    new THREE.Vector3(0, 2.25, -19.6),
  ],
  false,
  "catmullrom",
  0.45,
);

export const FULL_TOUR_DURATION_SECONDS = 52;
