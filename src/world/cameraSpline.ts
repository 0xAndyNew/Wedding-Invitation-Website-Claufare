import * as THREE from "three";

/**
 * Evenly-spaced 9-point Royal Wedding Journey Spline (~11.2m per segment)
 * so cubic `getPoint(t)` is C2-continuous with naturally uniform velocity and zero lookup-table kinks!
 * - t = 0.00 (z = +61.5): Lower Courtyard before the 3-Tier Fountain & Flower Gardens
 * - t = 0.125 (z = +50.2): Ascending the 8-Step Grand Marble Staircase
 * - t = 0.25 (z = +39.8): Upper Terrace before Welcome Sign, H&M Arch & QR Gift Box
 * - t = 0.375 (z = +28.5): Entering the 56m-wide Crystal Sky Ballroom
 * - t = 0.50 (z = +16.5): Gliding between the 36 Banquet Feast Tables (Front half)
 * - t = 0.625 (z = +4.5): Gliding between the 36 Banquet Feast Tables (Rear half) & Aisle entrance
 * - t = 0.75 (z = -7.0): Walking down the 6.8m-wide Mirror Ceremony Aisle
 * - t = 0.875 (z = -17.8): Approaching the 48m-wide Grand Ceremony Stage
 * - t = 1.00 (z = -27.8): Panoramic view of the Cathedral Stage, 55-Glass Champagne Tower & 5-Tier Cake
 */
export const CAMERA_POSITION_CURVE = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0, 0.95, 61.5),
    new THREE.Vector3(0, 1.35, 50.2),
    new THREE.Vector3(0, 2.38, 39.8),
    new THREE.Vector3(0, 2.65, 28.5),
    new THREE.Vector3(0, 2.85, 16.5),
    new THREE.Vector3(0, 2.65, 4.5),
    new THREE.Vector3(0, 2.55, -7.0),
    new THREE.Vector3(0, 2.9, -17.8),
    new THREE.Vector3(0, 3.35, -27.8),
  ],
  false,
  "centripetal",
  0.5,
);

export const CAMERA_LOOKAT_CURVE = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0, 1.95, 45.0),
    new THREE.Vector3(0, 2.25, 38.5),
    new THREE.Vector3(0, 2.35, 31.0),
    new THREE.Vector3(0, 2.05, 18.0),
    new THREE.Vector3(0, 1.85, 5.5),
    new THREE.Vector3(0, 2.05, -7.5),
    new THREE.Vector3(0, 2.65, -22.0),
    new THREE.Vector3(0, 3.85, -36.5),
    new THREE.Vector3(0, 4.75, -42.8),
  ],
  false,
  "centripetal",
  0.5,
);

export const FULL_TOUR_DURATION_SECONDS = 74;
