"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { OCEAN_WATER_Y } from "@/world/waterfront/coastalLayout";

interface RealisticBayVesselsProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;

/**
 * Merges an array of non-indexed or indexed BufferGeometries into one single BufferGeometry
 * (position + normal) so multi-part realistic yacht assemblies render in minimal instanced draw calls.
 */
function mergeSimpleGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];

  for (const raw of geos) {
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
    }
    if (g !== raw) g.dispose();
    raw.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds a sleek lofted 3D yacht hull with curved hydrodynamic bow sheer, flared freeboard & transom stern.
 * `yMin..yMax` allows slicing upper white freeboard from lower navy waterline stripe seamlessly!
 */
function createLoftedHullBand(
  length: number,
  maxBeam: number,
  yBottom: number,
  yTop: number,
  bottomScale: number,
  bowSheerRise: number,
): THREE.BufferGeometry {
  const stations = 14;
  const positions: number[] = [];
  const indices: number[] = [];

  const halfBeamAt = (u: number) => {
    // u = 0 (stern) .. 1 (pointed bow)
    if (u < 0.25) return maxBeam * (0.72 + 0.28 * Math.sin((u / 0.25) * (Math.PI * 0.5)));
    const bowT = (u - 0.25) / 0.75;
    return maxBeam * Math.pow(Math.max(0, 1.0 - bowT * bowT), 0.72);
  };

  for (let i = 0; i <= stations; i++) {
    const u = i / stations;
    const z = THREE.MathUtils.lerp(-length * 0.48, length * 0.52, u);
    const sheer = Math.pow(u, 2.2) * bowSheerRise;
    const hbTop = halfBeamAt(u);
    const hbBot = hbTop * bottomScale;
    const yt = yTop + sheer;
    const yb = yBottom + sheer * 0.45;

    // 4 vertices per station: port-bottom (0), port-top (1), stbd-top (2), stbd-bottom (3)
    positions.push(
      -hbBot, yb, z,
      -hbTop, yt, z,
      hbTop, yt, z,
      hbBot, yb, z,
    );
  }

  for (let i = 0; i < stations; i++) {
    const r0 = i * 4;
    const r1 = (i + 1) * 4;
    // Port side
    indices.push(r0 + 0, r1 + 0, r1 + 1, r0 + 0, r1 + 1, r0 + 1);
    // Starboard side
    indices.push(r0 + 3, r0 + 2, r1 + 2, r0 + 3, r1 + 2, r1 + 3);
    // Bottom keel strip
    indices.push(r0 + 0, r0 + 3, r1 + 3, r0 + 0, r1 + 3, r1 + 0);
  }
  // Stern transom cap (i = 0)
  indices.push(0, 1, 2, 0, 2, 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a curved wind-billowing triangular sail mesh with realistic camber & 4 horizontal batten ribs */
function createBillowingSail(
  tack: [number, number, number],
  head: [number, number, number],
  clew: [number, number, number],
  camberX: number,
  segsU = 7,
  segsV = 10,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const grid: number[][] = [];

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV; // 0 = foot, 1 = head
    const rowCols = Math.max(1, Math.round((1 - v) * segsU));
    const row: number[] = [];
    for (let iu = 0; iu <= rowCols; iu++) {
      const u = rowCols === 0 ? 0 : iu / rowCols; // 0 = luff (mast edge), 1 = leech (trailing edge)
      // Barycentric interpolation on (tack, clew, head)
      const wHead = v;
      const wClew = (1 - v) * u;
      const wTack = (1 - v) * (1 - u);

      const xBase = tack[0] * wTack + clew[0] * wClew + head[0] * wHead;
      const yBase = tack[1] * wTack + clew[1] * wClew + head[1] * wHead;
      const zBase = tack[2] * wTack + clew[2] * wClew + head[2] * wHead;

      // Aerodynamic airfoil belly (peaks ~38% back from luff, tapers smoothly to 0 at edges)
      const belly = Math.sin(u * Math.PI) * Math.sin(Math.pow(1 - v, 0.72) * Math.PI);
      // Subtle horizontal batten rib ridges across the sail cloth
      const battenWave = Math.sin(v * Math.PI * 8.0) * 0.018 * Math.sin(u * Math.PI);
      const x = xBase + camberX * belly + battenWave;

      row.push(positions.length / 3);
      positions.push(x, yBase, zBase);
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
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Multi-material Luxury European Sailing Yacht geometry suite (~11.5m real-world length)
 */
function buildSailingYachtSuite() {
  // 1. Glossy White Upper Hull + Raised Coachroof Cabin + Cockpit Coaming
  const upperHull = createLoftedHullBand(11.4, 1.72, 0.22, 1.18, 0.90, 0.34);
  const cabinRoof = new THREE.BoxGeometry(1.75, 0.44, 4.1);
  cabinRoof.translate(0, 1.42, -0.35);
  const cabinFrontSlope = new THREE.BoxGeometry(1.56, 0.32, 1.15);
  cabinFrontSlope.rotateX(0.32);
  cabinFrontSlope.translate(0, 1.38, 1.75);
  const helmPedestal = new THREE.CylinderGeometry(0.14, 0.18, 0.78, 8);
  helmPedestal.translate(0, 1.48, -3.55);
  const whiteHullAndCabin = mergeSimpleGeometries([upperHull, cabinRoof, cabinFrontSlope, helmPedestal]);

  // 2. Dark Royal Navy Lower Hull & Waterline Stripe
  const lowerHull = createLoftedHullBand(11.1, 1.56, -0.45, 0.26, 0.55, 0.16);

  // 3. Warm Teak Wood Deck & Cockpit Floor
  const deckShape = new THREE.Shape();
  deckShape.moveTo(0, 5.7);
  deckShape.quadraticCurveTo(1.72, 2.5, 1.52, -5.2);
  deckShape.lineTo(-1.52, -5.2);
  deckShape.quadraticCurveTo(-1.72, 2.5, 0, 5.7);
  const teakDeck = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.1,
    bevelEnabled: false,
    curveSegments: 12,
  });
  teakDeck.rotateX(Math.PI / 2);
  teakDeck.translate(0, 1.24, 0);
  teakDeck.computeVertexNormals();

  // 4. Dark Reflective Smoked Cabin Windows
  const winL = new THREE.BoxGeometry(0.08, 0.24, 3.45);
  winL.translate(-0.88, 1.45, -0.2);
  const winR = new THREE.BoxGeometry(0.08, 0.24, 3.45);
  winR.translate(0.88, 1.45, -0.2);
  const winFront = new THREE.BoxGeometry(1.38, 0.22, 0.12);
  winFront.rotateX(0.32);
  winFront.translate(0, 1.45, 2.22);
  const cabinGlass = mergeSimpleGeometries([winL, winR, winFront]);

  // 5. Brushed Aluminum Mast, Boom, Spreaders, Forestay, Backstay & Bow Pulpit Rail
  const mast = new THREE.CylinderGeometry(0.065, 0.105, 12.6, 8);
  mast.translate(0, 7.45, 0.65);

  const boom = new THREE.CylinderGeometry(0.055, 0.068, 4.95, 7);
  boom.rotateX(Math.PI / 2);
  boom.translate(0, 2.22, -1.8);

  const spreader1 = new THREE.CylinderGeometry(0.025, 0.03, 1.95, 6);
  spreader1.rotateZ(Math.PI / 2);
  spreader1.translate(0, 6.8, 0.65);

  const spreader2 = new THREE.CylinderGeometry(0.022, 0.026, 1.35, 6);
  spreader2.rotateZ(Math.PI / 2);
  spreader2.translate(0, 10.1, 0.65);

  // Taut forestay cable from masthead (0, 13.4, 0.65) to bow tip (0, 1.48, 5.65)
  const makeCable = (p0: THREE.Vector3, p1: THREE.Vector3, rad = 0.016) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const g = new THREE.CylinderGeometry(rad, rad, len, 5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5),
      q,
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(m);
    return g;
  };

  const forestay = makeCable(new THREE.Vector3(0, 13.4, 0.65), new THREE.Vector3(0, 1.48, 5.65));
  const backstay = makeCable(new THREE.Vector3(0, 13.4, 0.65), new THREE.Vector3(0, 1.24, -5.1));
  const shroudL = makeCable(new THREE.Vector3(0, 12.8, 0.65), new THREE.Vector3(-1.45, 1.25, 0.25));
  const shroudR = makeCable(new THREE.Vector3(0, 12.8, 0.65), new THREE.Vector3(1.45, 1.25, 0.25));
  const rigging = mergeSimpleGeometries([mast, boom, spreader1, spreader2, forestay, backstay, shroudL, shroudR]);

  // 6. Wind-Billowing Curved Canvas Mainsail + Genoa Foresail
  const mainsail = createBillowingSail(
    [0, 2.28, 0.56],
    [0, 13.35, 0.58],
    [0, 2.25, -4.25],
    0.76,
  );
  const genoa = createBillowingSail(
    [0, 1.62, 5.52],
    [0, 12.85, 0.72],
    [0, 1.72, 0.85],
    0.58,
  );
  const sails = mergeSimpleGeometries([mainsail, genoa]);

  // 7. Small Royal Pennant Burgee fluttering at masthead
  const pennant = new THREE.ConeGeometry(0.14, 0.92, 3);
  pennant.rotateX(-Math.PI / 2);
  pennant.translate(0, 13.68, 0.16);

  return { whiteHullAndCabin, lowerHull, teakDeck, cabinGlass, rigging, sails, pennant };
}

/**
 * Multi-material Sleek Mediterranean Luxury Motor Yacht geometry suite (~15.5m real-world length)
 */
function buildMotorYachtSuite() {
  // 1. Sleek White Sport Hull + 2-Tier Superstructure + Flybridge Radar Arch
  const upperHull = createLoftedHullBand(15.2, 2.38, 0.34, 1.62, 0.88, 0.42);
  const mainDeckhouse = new THREE.BoxGeometry(3.42, 1.32, 7.6);
  mainDeckhouse.translate(0, 2.22, -0.55);
  const bowSlope = new THREE.BoxGeometry(3.15, 0.92, 2.4);
  bowSlope.rotateX(0.42);
  bowSlope.translate(0, 2.12, 3.6);
  const flyDeck = new THREE.BoxGeometry(2.85, 0.32, 5.1);
  flyDeck.translate(0, 3.04, -1.1);
  const radarArchL = new THREE.BoxGeometry(0.24, 1.55, 0.58);
  radarArchL.rotateX(-0.28);
  radarArchL.translate(-1.26, 3.85, -2.2);
  const radarArchR = new THREE.BoxGeometry(0.24, 1.55, 0.58);
  radarArchR.rotateX(-0.28);
  radarArchR.translate(1.26, 3.85, -2.2);
  const radarTop = new THREE.BoxGeometry(2.76, 0.22, 0.72);
  radarTop.translate(0, 4.58, -2.42);
  const radarDome = new THREE.CylinderGeometry(0.28, 0.32, 0.22, 10);
  radarDome.translate(0, 4.82, -2.42);

  const whiteBody = mergeSimpleGeometries([
    upperHull,
    mainDeckhouse,
    bowSlope,
    flyDeck,
    radarArchL,
    radarArchR,
    radarTop,
    radarDome,
  ]);

  // 2. Dark Royal Navy Lower Chine Hull
  const lowerHull = createLoftedHullBand(14.8, 2.16, -0.52, 0.38, 0.58, 0.18);

  // 3. Warm Teak Aft Deck & Swim Platform
  const swimPlatform = new THREE.BoxGeometry(3.45, 0.16, 1.85);
  swimPlatform.translate(0, 0.48, -7.85);
  const aftDeck = new THREE.BoxGeometry(3.55, 0.14, 3.2);
  aftDeck.translate(0, 1.65, -5.65);
  const bowDeck = new THREE.BoxGeometry(2.4, 0.12, 3.6);
  bowDeck.translate(0, 1.72, 4.7);
  const teakDecks = mergeSimpleGeometries([swimPlatform, aftDeck, bowDeck]);

  // 4. Smoked Panorama Salon Windows & Flybridge Windscreen
  const sideWinL = new THREE.BoxGeometry(0.1, 0.72, 6.8);
  sideWinL.translate(-1.72, 2.34, -0.35);
  const sideWinR = new THREE.BoxGeometry(0.1, 0.72, 6.8);
  sideWinR.translate(1.72, 2.34, -0.35);
  const frontGlass = new THREE.BoxGeometry(2.96, 0.72, 0.16);
  frontGlass.rotateX(0.42);
  frontGlass.translate(0, 2.36, 4.18);
  const hullPortL = new THREE.BoxGeometry(0.1, 0.34, 4.6);
  hullPortL.translate(-2.22, 1.05, 0.2);
  const hullPortR = new THREE.BoxGeometry(0.1, 0.34, 4.6);
  hullPortR.translate(2.22, 1.05, 0.2);
  const flyWindscreen = new THREE.BoxGeometry(2.68, 0.48, 0.14);
  flyWindscreen.rotateX(0.36);
  flyWindscreen.translate(0, 3.42, 1.26);

  const smokedGlass = mergeSimpleGeometries([
    sideWinL,
    sideWinR,
    frontGlass,
    hullPortL,
    hullPortR,
    flyWindscreen,
  ]);

  return { whiteBody, lowerHull, teakDecks, smokedGlass };
}

/** Animated Kelvin V-Wake & turbulent stern prop-wash foam shader trailing behind moving yachts */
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
    // vUv.y = 0 at yacht stern -> 1 far behind stern; vUv.x = 0.5 along centerline
    float back = vUv.y;
    float side = abs(vUv.x - 0.5) * 2.0;

    // Classic Kelvin 19.5° diverging V-wake arms expanding backward from the hull
    float vEdge = 0.09 + back * 0.72;
    float armDist = abs(side - vEdge);
    float armWidth = mix(0.075, 0.19, back);
    float armMask = exp(-pow(armDist / armWidth, 2.0));

    // Turbulent bubbly center prop-wash right behind the stern
    float centerWash = exp(-pow(side / mix(0.14, 0.36, back), 2.0)) * (1.0 - smoothstep(0.0, 0.65, back));

    // Scrolling lacy foam texture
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

const SAILING_YACHT_ROUTES: VesselRoute[] = [
  // Right-front glittering sun channel (prime view from right courtyard railing!)
  { cx: 74, cz: 14, rx: 16, rz: 30, speed: 0.020, phase: 0.35, scale: 1.0, dir: 1 },
  { cx: 98, cz: 36, rx: 14, rz: 22, speed: 0.016, phase: 2.15, scale: 0.92, dir: -1 },
  // Southern bay overlook right in front of the promenade railing (z = +98)
  { cx: 64, cz: 132, rx: 22, rz: 14, speed: 0.018, phase: 1.05, scale: 1.04, dir: 1 },
  { cx: -14, cz: 144, rx: 28, rz: 12, speed: 0.015, phase: 3.7, scale: 1.08, dir: -1 },
  // Left courtyard & ballroom window sea channel
  { cx: -76, cz: 22, rx: 15, rz: 32, speed: 0.017, phase: 1.75, scale: 0.98, dir: -1 },
  // Far right-north channel past lighthouse headland
  { cx: 88, cz: -84, rx: 18, rz: 16, speed: 0.015, phase: 5.2, scale: 0.95, dir: 1 },
];

const MOTOR_YACHT_ROUTES: VesselRoute[] = [
  // Gliding sleekly across the front-right bay channel
  { cx: 68, cz: 82, rx: 14, rz: 22, speed: 0.014, phase: 4.1, scale: 0.96, dir: 1 },
  // Cruising gracefully across the south-west bay
  { cx: -72, cz: 124, rx: 18, rz: 14, speed: 0.013, phase: 2.5, scale: 1.0, dir: -1 },
  // Anchored / drifting gently off the western villa island cove
  { cx: -86, cz: -66, rx: 5, rz: 5, speed: 0.005, phase: 0.8, scale: 0.95, dir: 1 },
];

const dummyObj = new THREE.Object3D();

/**
 * Photorealistic Instanced Fleet of Luxury European Sailing Yachts & Mediterranean Motor Yachts
 * with lofted hulls, warm teak decks, smoked glass cabins, rigging, billowing canvas sails,
 * night cabin/navigation lights, and animated diverging Kelvin V-wake foam trails.
 */
export function RealisticBayVessels({ wireframe }: RealisticBayVesselsProps) {
  const qualityTier = useWeddingStore((s) => s.qualityTier);
  const nightMode = useWeddingStore((s) => s.nightMode);
  const nightMixRef = useRef(nightMode ? 1 : 0);

  // Sailing yacht instanced refs
  const sWhiteRef = useRef<THREE.InstancedMesh>(null);
  const sNavyRef = useRef<THREE.InstancedMesh>(null);
  const sTeakRef = useRef<THREE.InstancedMesh>(null);
  const sGlassRef = useRef<THREE.InstancedMesh>(null);
  const sRigRef = useRef<THREE.InstancedMesh>(null);
  const sSailRef = useRef<THREE.InstancedMesh>(null);
  const sPennantRef = useRef<THREE.InstancedMesh>(null);

  // Motor yacht instanced refs
  const mWhiteRef = useRef<THREE.InstancedMesh>(null);
  const mNavyRef = useRef<THREE.InstancedMesh>(null);
  const mTeakRef = useRef<THREE.InstancedMesh>(null);
  const mGlassRef = useRef<THREE.InstancedMesh>(null);

  // Shared animated V-wake & night cabin glows
  const wakeInstRef = useRef<THREE.InstancedMesh>(null);
  const nightGlowGroupRef = useRef<THREE.Group>(null);

  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const sailSuite = useMemo(() => buildSailingYachtSuite(), []);
  const motorSuite = useMemo(() => buildMotorYachtSuite(), []);

  const wakeGeo = useMemo(() => {
    // Plane spanning z = -4.5 back to -32.5 behind each yacht's stern
    const g = new THREE.PlaneGeometry(11.5, 28.0);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, -18.0);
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
      Object.values(sailSuite).forEach((g) => g.dispose());
      Object.values(motorSuite).forEach((g) => g.dispose());
      wakeGeo.dispose();
      wakeMat.dispose();
    };
  }, [sailSuite, motorSuite, wakeGeo, wakeMat]);

  const activeSailCount = qualityTier === "high" ? SAILING_YACHT_ROUTES.length : 4;
  const activeMotorCount = qualityTier === "high" ? MOTOR_YACHT_ROUTES.length : 2;
  const totalVessels = activeSailCount + activeMotorCount;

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

    // 1. Update Sailing Yachts (with authentic wind heel angle + gentle ocean swell pitch/roll)
    for (let i = 0; i < activeSailCount; i++) {
      const r = SAILING_YACHT_ROUTES[i];
      const ang = r.phase + t * r.speed * r.dir;
      const bx = r.cx + Math.cos(ang) * r.rx;
      const bz = r.cz + Math.sin(ang) * r.rz;
      const vx = -Math.sin(ang) * r.rx * r.dir;
      const vz = Math.cos(ang) * r.rz * r.dir;
      const heading = Math.atan2(vx, vz);

      const bobY = OCEAN_WATER_Y - 0.04 + Math.sin(t * 1.25 + r.phase * 3.0) * 0.12;
      // Subtle realistic sailing heel (leaning slightly away from sea breeze!) + swell rock
      const roll = 0.055 + Math.sin(t * 1.05 + r.phase * 2.1) * 0.038;
      const pitch = Math.cos(t * 0.92 + r.phase * 1.7) * 0.025;

      dummyObj.position.set(bx, bobY, bz);
      dummyObj.rotation.set(pitch, heading, roll);
      dummyObj.scale.setScalar(r.scale);
      dummyObj.updateMatrix();

      sWhiteRef.current?.setMatrixAt(i, dummyObj.matrix);
      sNavyRef.current?.setMatrixAt(i, dummyObj.matrix);
      sTeakRef.current?.setMatrixAt(i, dummyObj.matrix);
      sGlassRef.current?.setMatrixAt(i, dummyObj.matrix);
      sRigRef.current?.setMatrixAt(i, dummyObj.matrix);
      sSailRef.current?.setMatrixAt(i, dummyObj.matrix);
      sPennantRef.current?.setMatrixAt(i, dummyObj.matrix);

      // Trailing flat Kelvin V-wake right on ocean surface
      if (wakeInstRef.current) {
        dummyObj.position.set(bx, OCEAN_WATER_Y + 0.055, bz);
        dummyObj.rotation.set(0, heading, 0);
        dummyObj.scale.set(r.scale * 0.85, 1, r.scale * 0.92);
        dummyObj.updateMatrix();
        wakeInstRef.current.setMatrixAt(wakeIdx, dummyObj.matrix);
      }

      if (nightGlowGroupRef.current) {
        const sp = nightGlowGroupRef.current.children[wakeIdx] as THREE.Sprite | undefined;
        if (sp) {
          sp.position.set(bx, bobY + 1.85 * r.scale, bz);
          sp.visible = nm > 0.04;
          if (sp.visible) {
            const s = 3.2 + Math.sin(t * 1.8 + i) * 0.25;
            sp.scale.set(s, s, 1);
            (sp.material as THREE.SpriteMaterial).opacity = 0.68 * nm;
          }
        }
      }
      wakeIdx++;
    }

    // 2. Update Sleek Motor Yachts
    for (let i = 0; i < activeMotorCount; i++) {
      const r = MOTOR_YACHT_ROUTES[i];
      const ang = r.phase + t * r.speed * r.dir;
      const bx = r.cx + Math.cos(ang) * r.rx;
      const bz = r.cz + Math.sin(ang) * r.rz;
      const vx = -Math.sin(ang) * r.rx * r.dir;
      const vz = Math.cos(ang) * r.rz * r.dir;
      const heading = Math.atan2(vx, vz);

      const bobY = OCEAN_WATER_Y - 0.06 + Math.sin(t * 1.15 + r.phase * 2.7) * 0.10;
      const roll = Math.sin(t * 0.95 + r.phase * 1.9) * 0.028;
      const pitch = -0.015 + Math.cos(t * 0.88 + r.phase * 1.5) * 0.018;

      dummyObj.position.set(bx, bobY, bz);
      dummyObj.rotation.set(pitch, heading, roll);
      dummyObj.scale.setScalar(r.scale);
      dummyObj.updateMatrix();

      mWhiteRef.current?.setMatrixAt(i, dummyObj.matrix);
      mNavyRef.current?.setMatrixAt(i, dummyObj.matrix);
      mTeakRef.current?.setMatrixAt(i, dummyObj.matrix);
      mGlassRef.current?.setMatrixAt(i, dummyObj.matrix);

      if (wakeInstRef.current) {
        const wakeScale = r.speed > 0.008 ? r.scale * 1.12 : 0.001;
        dummyObj.position.set(bx, OCEAN_WATER_Y + 0.055, bz);
        dummyObj.rotation.set(0, heading, 0);
        dummyObj.scale.set(wakeScale, 1, wakeScale);
        dummyObj.updateMatrix();
        wakeInstRef.current.setMatrixAt(wakeIdx, dummyObj.matrix);
      }

      if (nightGlowGroupRef.current) {
        const sp = nightGlowGroupRef.current.children[wakeIdx] as THREE.Sprite | undefined;
        if (sp) {
          sp.position.set(bx, bobY + 2.4 * r.scale, bz);
          sp.visible = nm > 0.04;
          if (sp.visible) {
            const s = 4.2 + Math.sin(t * 1.6 + i * 2.1) * 0.3;
            sp.scale.set(s, s, 1);
            (sp.material as THREE.SpriteMaterial).opacity = 0.78 * nm;
          }
        }
      }
      wakeIdx++;
    }

    [
      sWhiteRef.current,
      sNavyRef.current,
      sTeakRef.current,
      sGlassRef.current,
      sRigRef.current,
      sSailRef.current,
      sPennantRef.current,
      mWhiteRef.current,
      mNavyRef.current,
      mTeakRef.current,
      mGlassRef.current,
      wakeInstRef.current,
    ].forEach((inst) => {
      if (inst) inst.instanceMatrix.needsUpdate = true;
    });
  });

  return (
    <group>
      {/* === 1. CLASSIC EUROPEAN LUXURY SAILING YACHTS === */}
      <instancedMesh ref={sWhiteRef} args={[sailSuite.whiteHullAndCabin, undefined, activeSailCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#f6f7f9" roughness={0.22} metalness={0.08} envMapIntensity={1.25} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={sNavyRef} args={[sailSuite.lowerHull, undefined, activeSailCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#183458" roughness={0.28} metalness={0.14} envMapIntensity={1.15} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={sTeakRef} args={[sailSuite.teakDeck, undefined, activeSailCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#a6794b" roughness={0.74} metalness={0.02} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={sGlassRef} args={[sailSuite.cabinGlass, undefined, activeSailCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#102033" roughness={0.06} metalness={0.32} envMapIntensity={2.1} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={sRigRef} args={[sailSuite.rigging, undefined, activeSailCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#d2dbe4" roughness={0.26} metalness={0.86} envMapIntensity={1.4} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={sSailRef} args={[sailSuite.sails, undefined, activeSailCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          color="#fdfcf8"
          emissive="#f4efe3"
          emissiveIntensity={0.08}
          roughness={0.68}
          metalness={0.0}
          side={THREE.DoubleSide}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh ref={sPennantRef} args={[sailSuite.pennant, undefined, activeSailCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#c83e3b" roughness={0.62} metalness={0.0} wireframe={wireframe} />
      </instancedMesh>

      {/* === 2. SLEEK MEDITERRANEAN LUXURY MOTOR YACHTS === */}
      <instancedMesh ref={mWhiteRef} args={[motorSuite.whiteBody, undefined, activeMotorCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#f7f9fb" roughness={0.18} metalness={0.1} envMapIntensity={1.35} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={mNavyRef} args={[motorSuite.lowerHull, undefined, activeMotorCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#142d4c" roughness={0.24} metalness={0.16} envMapIntensity={1.2} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={mTeakRef} args={[motorSuite.teakDecks, undefined, activeMotorCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#9e7144" roughness={0.72} metalness={0.02} wireframe={wireframe} />
      </instancedMesh>
      <instancedMesh ref={mGlassRef} args={[motorSuite.smokedGlass, undefined, activeMotorCount]} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial color="#0e1e30" roughness={0.05} metalness={0.35} envMapIntensity={2.2} wireframe={wireframe} />
      </instancedMesh>

      {/* === 3. ANIMATED KELVIN V-WAKE FOAM TRAILS (1 Instanced Draw Call) === */}
      <instancedMesh
        ref={wakeInstRef}
        args={[wakeGeo, wakeMat, totalVessels]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
        renderOrder={-5}
      />

      {/* === 4. WARM NIGHTTIME YACHT CABIN & DECK GLOWS === */}
      <group ref={nightGlowGroupRef}>
        {Array.from({ length: totalVessels }).map((_, idx) => (
          <sprite key={`yacht-glow-${idx}`} visible={false} scale={[3.4, 3.4, 1]} raycast={NOOP_RAYCAST}>
            <spriteMaterial
              map={sparkleGlowMap}
              color="#ffd68a"
              transparent
              opacity={0.7}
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
