"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { useWeddingStore } from "@/state/useWeddingStore";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface EuropeanCandelabraBatchProps {
  /** Base floor coordinates [x, y, z] for each tall European 5-arm candelabrum */
  positions: [number, number, number][];
  wireframe?: boolean;
}

const NOOP_RAYCAST = () => null;

interface CandleSocketSpec {
  x: number;
  y: number;
  z: number;
  candleH: number;
  candleR: number;
}

// 5-Arm European Baroque/Chateau Candelabrum Socket Layout (graceful tiered fan + subtle 3D depth)
const SOCKET_SPECS: CandleSocketSpec[] = [
  { x: -0.4, y: 2.06, z: 0.0, candleH: 0.31, candleR: 0.024 },   // Outer left S-scroll arm
  { x: -0.21, y: 2.18, z: 0.11, candleH: 0.32, candleR: 0.024 }, // Mid left S-scroll arm
  { x: 0.0, y: 2.32, z: 0.0, candleH: 0.36, candleR: 0.026 },    // Tall central crown finial
  { x: 0.21, y: 2.18, z: 0.11, candleH: 0.32, candleR: 0.024 },  // Mid right S-scroll arm
  { x: 0.4, y: 2.06, z: 0.0, candleH: 0.31, candleR: 0.024 },    // Outer right S-scroll arm
];

function mergeSafe(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const count = g.getAttribute("position").count;
    if (!g.getAttribute("uv")) {
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  parts.forEach((p) => p.dispose());
  normalized.forEach((n) => n.dispose());
  if (!merged) {
    throw new Error("[EuropeanCandelabraBatch] mergeGeometries returned null");
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds one museum-grade European Baroque / Neoclassical 5-arm gilded brass floor candelabrum:
 * - Stepped ornate circular Baroque plinth, bell dome foot, urn baluster, ribbed mid-knop,
 *   slender reeded classical shaft, and flared acanthus capital hub
 * - 4 gracefully sweeping S-scroll Rococo arms with decorative lower scroll volutes
 * - 5 sculpted fluted bobeches (wax drip saucers) & flared tulip candle sockets
 */
function createEuropeanMetalCandelabraGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Ornate Turned Neoclassical Pedestal Column & Central Crown Stem (y = 0 .. 2.32m)
  const pedestalProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.002, 0.0),
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.28, 0.035),
    new THREE.Vector2(0.258, 0.048),
    new THREE.Vector2(0.25, 0.072),
    // Stepped ogee plinth molding
    new THREE.Vector2(0.222, 0.095),
    new THREE.Vector2(0.232, 0.118),
    new THREE.Vector2(0.195, 0.15),
    // Bell-domed Baroque foot
    new THREE.Vector2(0.155, 0.21),
    new THREE.Vector2(0.112, 0.275),
    new THREE.Vector2(0.072, 0.32),
    // Lower collar ring
    new THREE.Vector2(0.098, 0.345),
    new THREE.Vector2(0.07, 0.37),
    // Classical turned urn baluster
    new THREE.Vector2(0.064, 0.42),
    new THREE.Vector2(0.112, 0.52),
    new THREE.Vector2(0.122, 0.6),
    new THREE.Vector2(0.088, 0.7),
    new THREE.Vector2(0.052, 0.77),
    // Waist bead collar
    new THREE.Vector2(0.076, 0.795),
    new THREE.Vector2(0.05, 0.82),
    // Lower slender tapered column
    new THREE.Vector2(0.046, 1.16),
    // Sculpted mid-shaft Baroque knop (orb & double collars)
    new THREE.Vector2(0.068, 1.19),
    new THREE.Vector2(0.046, 1.215),
    new THREE.Vector2(0.078, 1.265),
    new THREE.Vector2(0.084, 1.3),
    new THREE.Vector2(0.074, 1.335),
    new THREE.Vector2(0.044, 1.365),
    new THREE.Vector2(0.062, 1.39),
    new THREE.Vector2(0.042, 1.415),
    // Upper tapered classical shaft
    new THREE.Vector2(0.036, 1.84),
    // Flared acanthus branch hub calyx
    new THREE.Vector2(0.052, 1.88),
    new THREE.Vector2(0.088, 1.96),
    new THREE.Vector2(0.094, 2.02),
    new THREE.Vector2(0.064, 2.075),
    new THREE.Vector2(0.042, 2.11),
    // Central finial neck rising to center bobeche (y = 2.32)
    new THREE.Vector2(0.032, 2.19),
    new THREE.Vector2(0.056, 2.235),
    new THREE.Vector2(0.034, 2.275),
    new THREE.Vector2(0.038, 2.31),
    new THREE.Vector2(0.002, 2.31),
  ];
  const pedestal = new THREE.LatheGeometry(pedestalProfile, 30);
  parts.push(pedestal);

  // Decorative stepped bead rings around the hub & base
  [0.118, 0.59, 1.3, 1.99].forEach((ry, idx) => {
    const r = [0.232, 0.123, 0.085, 0.095][idx];
    const ring = new THREE.TorusGeometry(r, 0.011, 8, 28);
    ring.rotateX(Math.PI / 2);
    ring.translate(0, ry, 0);
    parts.push(ring);
  });

  // 2. Four Gracefully Sweeping S-Scroll Baroque Arms + Lower Scroll Volutes
  const addBaroqueArm = (sx: number, sy: number, sz: number) => {
    const dirX = Math.sign(sx);
    const absX = Math.abs(sx);
    const isOuter = absX > 0.3;

    // Main sweeping S-curve branch from calyx hub out -> graceful dip -> sweeping rise to bobeche
    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dirX * 0.065, isOuter ? 1.94 : 2.0, sz * 0.18),
      new THREE.Vector3(dirX * (absX * 0.48), sy - 0.25, sz * 0.58),
      new THREE.Vector3(dirX * (absX * 0.88), sy - 0.23, sz * 0.92),
      new THREE.Vector3(dirX * (absX * 1.07), sy - 0.11, sz * 1.04),
      new THREE.Vector3(sx, sy - 0.01, sz),
    ]);
    parts.push(new THREE.TubeGeometry(mainCurve, 24, 0.0155, 10, false));

    // Secondary delicate inner Rococo C-scroll flourish tucked gracefully beneath the arm
    const scrollCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dirX * 0.055, isOuter ? 1.85 : 1.91, sz * 0.12),
      new THREE.Vector3(dirX * (absX * 0.34), sy - 0.31, sz * 0.42),
      new THREE.Vector3(dirX * (absX * 0.56), sy - 0.27, sz * 0.64),
      new THREE.Vector3(dirX * (absX * 0.47), sy - 0.21, sz * 0.55),
    ]);
    parts.push(new THREE.TubeGeometry(scrollCurve, 14, 0.0095, 8, false));

    // Tiny sculpted gold finial bead hanging under the lowest elbow of the S-scroll
    const dropBead = new THREE.SphereGeometry(0.018, 10, 10);
    dropBead.scale(0.85, 1.35, 0.85);
    dropBead.translate(dirX * (absX * 0.68), sy - 0.26, sz * 0.76);
    parts.push(dropBead);
  };

  // Add the 4 side arms (indices 0, 1, 3, 4)
  [SOCKET_SPECS[0], SOCKET_SPECS[1], SOCKET_SPECS[3], SOCKET_SPECS[4]].forEach((s) => {
    addBaroqueArm(s.x, s.y, s.z);
  });

  // 3. Five Fluted Bobeches (Drip Saucers) & Flared Tulip Candle Cups
  const bobecheProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.002, -0.025),
    new THREE.Vector2(0.024, -0.02),
    new THREE.Vector2(0.036, -0.005),
    // Wide flared scalloped drip saucer
    new THREE.Vector2(0.072, 0.006),
    new THREE.Vector2(0.078, 0.018),
    new THREE.Vector2(0.068, 0.024),
    new THREE.Vector2(0.044, 0.014),
    // Flared tulip candle holder cup rising around candle base
    new THREE.Vector2(0.03, 0.022),
    new THREE.Vector2(0.034, 0.056),
    new THREE.Vector2(0.042, 0.072),
    new THREE.Vector2(0.036, 0.076),
    new THREE.Vector2(0.028, 0.052),
    new THREE.Vector2(0.024, 0.016),
    new THREE.Vector2(0.002, 0.016),
  ];

  SOCKET_SPECS.forEach((s) => {
    const cup = new THREE.LatheGeometry(bobecheProfile, 22);
    cup.translate(s.x, s.y, s.z);
    parts.push(cup);
  });

  return mergeSafe(parts);
}

/**
 * Faceted cut-crystal teardrop prism dangling delicately beneath each European bobeche saucer.
 */
function createCrystalPrismGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Tiny top bead
  const bead = new THREE.OctahedronGeometry(0.01, 0);
  bead.translate(0, -0.018, 0);
  parts.push(bead);

  // Elongated faceted teardrop crystal prism
  const drop = new THREE.OctahedronGeometry(0.014, 0);
  drop.scale(0.85, 2.3, 0.85);
  drop.translate(0, -0.062, 0);
  parts.push(drop);

  return mergeSafe(parts);
}

/**
 * Sculpted European Ivory Taper/Pillar Wax Candle with gentle organic taper,
 * softly melted top shoulder, and concave molten wax pool around the wick.
 * Normalized radius = 1.0, height = 1.0.
 */
function createEuropeanWaxCandleGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.002, 0.0),
    new THREE.Vector2(0.98, 0.0),
    new THREE.Vector2(1.0, 0.05),
    new THREE.Vector2(0.97, 0.35),
    new THREE.Vector2(0.93, 0.68),
    new THREE.Vector2(0.89, 0.92),
    // Gently melted scalloped crown lip
    new THREE.Vector2(0.85, 0.98),
    new THREE.Vector2(0.76, 1.0),
    new THREE.Vector2(0.62, 0.982),
    // Concave molten wax crater
    new THREE.Vector2(0.4, 0.95),
    new THREE.Vector2(0.18, 0.935),
    new THREE.Vector2(0.002, 0.93),
  ];
  const geo = new THREE.LatheGeometry(pts, 22);
  geo.computeVertexNormals();
  return geo;
}

function createCurvedWickGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.0005, 0.0065, 0.0002),
    new THREE.Vector3(0.0016, 0.0135, 0.0005),
  ]);
  return new THREE.TubeGeometry(curve, 5, 0.0015, 5, false);
}

function createTeardropFlameGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const rawR = Math.sin(Math.pow(t, 0.62) * Math.PI) * Math.pow(Math.max(0, 1 - t), 0.34);
    pts.push(new THREE.Vector2(Math.max(0.002, rawR * 1.2), t));
  }
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.computeVertexNormals();
  return geo;
}

const PRISMS_PER_SOCKET = 4;

/**
 * Instanced European Baroque 5-Arm Floor Candelabra Batch (8 stands = 40 animated candles,
 * 160 hanging cut-crystal prisms, realistic warm wax SSS, GPU flickering teardrop flames & halos).
 */
export function EuropeanCandelabraBatch({
  positions,
  wireframe = false,
}: EuropeanCandelabraBatchProps) {
  const metalInstRef = useRef<THREE.InstancedMesh>(null);
  const crystalInstRef = useRef<THREE.InstancedMesh>(null);
  const waxInstRef = useRef<THREE.InstancedMesh>(null);
  const wickInstRef = useRef<THREE.InstancedMesh>(null);
  const flameInstRef = useRef<THREE.InstancedMesh>(null);
  const haloInstRef = useRef<THREE.InstancedMesh>(null);

  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const nightMixUniform = useMemo(() => ({ value: 0 }), []);

  const { metalRoughnessMap, metalNormalMap } = useMemo(
    () => getWeddingProceduralTextures(),
    [],
  );

  const totalStands = positions.length;
  const totalCandles = totalStands * SOCKET_SPECS.length;
  const totalPrisms = totalCandles * PRISMS_PER_SOCKET;

  const geos = useMemo(
    () => ({
      metal: createEuropeanMetalCandelabraGeometry(),
      crystal: createCrystalPrismGeometry(),
      wax: createEuropeanWaxCandleGeometry(),
      wick: createCurvedWickGeometry(),
      flame: createTeardropFlameGeometry(),
      halo: new THREE.PlaneGeometry(1, 1),
    }),
    [],
  );

  const mats = useMemo(() => {
    // 1. Rich Antique Champagne-Gold Gilded Brass PBR
    const metalMat = new THREE.MeshStandardMaterial({
      color: "#e6c373",
      metalness: 0.96,
      roughness: 0.42,
      roughnessMap: metalRoughnessMap,
      normalMap: metalNormalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      envMapIntensity: 1.75,
    });

    // 2. Sparkling Faceted Lead-Crystal Hanging Prisms
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: "#fffcf5",
      emissive: "#ffe4a8",
      emissiveIntensity: 0.18,
      roughness: 0.03,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.4,
      transparent: true,
      opacity: 0.86,
    });

    // 3. Ivory Beeswax Pillar/Taper with Warm Internal Subsurface Scattering (SSS)
    const waxMat = new THREE.MeshStandardMaterial({
      color: "#f7f0e2",
      roughness: 0.42,
      metalness: 0.0,
      envMapIntensity: 0.72,
    });
    waxMat.customProgramCacheKey = () => "wedding-european-candelabra-wax-v1";
    waxMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.uniforms.uNightMix = nightMixUniform;
      shader.uniforms.uSssAmber = { value: new THREE.Color("#ff9b1c") };
      shader.uniforms.uSssGold = { value: new THREE.Color("#ffd66b") };

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          /* glsl */ `
          #include <common>
          varying float vWaxY;
          varying float vInstPhase;
          `,
        )
        .replace(
          "#include <begin_vertex>",
          /* glsl */ `
          #include <begin_vertex>
          vWaxY = clamp( position.y, 0.0, 1.0 );
          vec3 instW = vec3( 0.0 );
          #ifdef USE_INSTANCING
            instW = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
          #endif
          vInstPhase = instW.x * 3.4 + instW.z * 2.7 + instW.y * 1.9;
          `,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `
          #include <common>
          uniform float uTime;
          uniform float uNightMix;
          uniform vec3 uSssAmber;
          uniform vec3 uSssGold;
          varying float vWaxY;
          varying float vInstPhase;
          `,
        )
        .replace(
          "#include <emissivemap_fragment>",
          /* glsl */ `
          #include <emissivemap_fragment>
          float flick = 0.94 + 0.045 * sin( uTime * 6.1 + vInstPhase ) + 0.025 * sin( uTime * 13.7 + vInstPhase * 2.1 );
          float upperGlow = pow( smoothstep( 0.35, 1.0, vWaxY ), 2.0 );
          float coreTop = smoothstep( 0.86, 1.0, vWaxY );
          vec3 sss = uSssAmber * ( upperGlow * 0.78 + 0.06 * uNightMix ) + uSssGold * ( coreTop * 1.15 );
          totalEmissiveRadiance += sss * mix( 0.95, 1.55, uNightMix ) * flick;
          `,
        );
    };

    const wickMat = new THREE.MeshStandardMaterial({
      color: "#221811",
      emissive: "#ff6e14",
      emissiveIntensity: 0.25,
      roughness: 0.88,
    });

    // 4. GPU-Animated 3D Teardrop Candle Flame
    const flameMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeUniform,
        uNightMix: nightMixUniform,
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying float vH;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying float vFlicker;

        void main() {
          vH = clamp( position.y, 0.0, 1.0 );
          vec3 instOrigin = vec3( 0.0 );
          #ifdef USE_INSTANCING
            instOrigin = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
          #endif
          float phase = instOrigin.x * 3.7 + instOrigin.z * 2.5 + instOrigin.y * 1.6;
          float w1 = sin( uTime * 6.1 + phase );
          float w2 = sin( uTime * 13.7 + phase * 2.1 );
          float w3 = cos( uTime * 8.9 + phase * 1.5 );
          vFlicker = 0.94 + 0.05 * w1 + 0.025 * w2;

          float tipWeight = pow( vH, 1.35 );
          vec3 pos = position;
          pos.x += ( w1 * 0.15 + w2 * 0.06 ) * tipWeight;
          pos.z += ( w3 * 0.11 + w2 * 0.05 ) * tipWeight;
          pos.y *= ( 0.95 + 0.08 * w1 + 0.035 * w2 );

          vec4 localPos = vec4( pos, 1.0 );
          vec3 localNorm = normal;
          #ifdef USE_INSTANCING
            localPos = instanceMatrix * localPos;
            localNorm = mat3( instanceMatrix ) * localNorm;
          #endif
          vec4 mvPos = modelViewMatrix * localPos;
          vViewNormal = normalize( normalMatrix * localNorm );
          vViewDir = normalize( -mvPos.xyz );
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightMix;
        varying float vH;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying float vFlicker;

        void main() {
          float ndv = clamp( abs( dot( normalize( vViewNormal ), normalize( vViewDir ) ) ), 0.0, 1.0 );
          float coreMask = pow( ndv, 1.15 );

          vec3 blueBase = vec3( 0.15, 0.30, 0.94 );
          vec3 hotCore  = vec3( 3.85, 2.95, 1.22 );
          vec3 midGold  = vec3( 2.45, 1.20, 0.14 );
          vec3 tipAmber = vec3( 1.48, 0.44, 0.04 );

          vec3 col = mix( hotCore, midGold, smoothstep( 0.24, 0.70, vH ) );
          col = mix( col, tipAmber, smoothstep( 0.68, 0.96, vH ) );
          col = mix( midGold * 0.96, col * 1.24, coreMask );

          float blueBand = ( 1.0 - smoothstep( 0.0, 0.15, vH ) ) * ( 0.45 + 0.55 * ( 1.0 - ndv ) );
          col = mix( col, blueBase, blueBand * 0.5 );
          col *= vFlicker * mix( 1.05, 1.35, uNightMix );

          float alpha = clamp(
            smoothstep( 0.0, 0.06, vH ) * ( 1.0 - smoothstep( 0.84, 1.0, vH ) ) * ( 0.68 + 0.32 * smoothstep( 0.02, 0.36, ndv ) ),
            0.0,
            0.99
          );
          if ( alpha < 0.01 ) discard;
          gl_FragColor = vec4( col, alpha );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    // 5. Anti-White-Clip Warm Golden Atmospheric Flame Halo
    const haloMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeUniform,
        uNightMix: nightMixUniform,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying float vFlicker;

        void main() {
          vUv = uv;
          vec3 instOrigin = vec3( 0.0 );
          float instScale = 1.0;
          #ifdef USE_INSTANCING
            instOrigin = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
            instScale = length( ( instanceMatrix * vec4( 1.0, 0.0, 0.0, 0.0 ) ).xyz );
          #endif
          float phase = instOrigin.x * 3.7 + instOrigin.z * 2.5 + instOrigin.y * 1.6;
          vFlicker = 0.94 + 0.05 * sin( uTime * 6.1 + phase ) + 0.025 * sin( uTime * 13.7 + phase * 2.1 );

          vec4 mvCenter = modelViewMatrix * vec4( instOrigin, 1.0 );
          float pulse = instScale * ( 0.96 + 0.06 * vFlicker );
          mvCenter.xy += position.xy * vec2( pulse, pulse * 1.14 );
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightMix;
        varying vec2 vUv;
        varying float vFlicker;

        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float d = length( p );
          if ( d >= 1.0 ) discard;

          float core = exp( -d * d * 20.0 );
          float mid = exp( -d * d * 5.2 );
          float outer = pow( max( 0.0, 1.0 - d ), 2.6 );

          vec3 coreGold = vec3( 1.58, 1.1, 0.28 );
          vec3 midAmber = vec3( 1.2, 0.64, 0.09 );
          vec3 outerGlow = vec3( 0.98, 0.46, 0.04 );

          vec3 col = mix( outerGlow, midAmber, smoothstep( 0.1, 0.62, mid ) );
          col = mix( col, coreGold, smoothstep( 0.16, 0.9, core ) );
          col *= vFlicker * mix( 1.05, 1.42, uNightMix );

          float dayA = core * 0.46 + mid * 0.32 + outer * 0.16;
          float nightA = core * 0.68 + mid * 0.52 + outer * 0.30;
          float alpha = mix( dayA, nightA, uNightMix ) * smoothstep( 1.0, 0.64, d );
          if ( alpha < 0.005 ) discard;
          gl_FragColor = vec4( col, clamp( alpha, 0.0, 0.78 ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    return { metalMat, crystalMat, waxMat, wickMat, flameMat, haloMat };
  }, [metalRoughnessMap, metalNormalMap, timeUniform, nightMixUniform]);

  useEffect(() => {
    mats.metalMat.wireframe = wireframe;
    mats.crystalMat.wireframe = wireframe;
    mats.waxMat.wireframe = wireframe;
    mats.wickMat.wireframe = wireframe;
  }, [mats, wireframe]);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [geos, mats]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    let candleIdx = 0;
    let prismIdx = 0;

    positions.forEach(([px, py, pz], standIdx) => {
      // 1. Gilded Baroque 5-Arm Metal Frame
      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      metalInstRef.current?.setMatrixAt(standIdx, dummy.matrix);

      // 2. Five Candles, Wicks, Flames, Halos & 20 Hanging Cut-Crystal Prisms per Stand
      SOCKET_SPECS.forEach((sock, sIdx) => {
        const cx = px + sock.x;
        const baseCupY = py + sock.y + 0.022;
        const cz = pz + sock.z;
        const craterY = baseCupY + sock.candleH * 0.93;

        // Wax candle seated cleanly inside tulip socket
        dummy.position.set(cx, baseCupY, cz);
        dummy.rotation.set(0, standIdx * 0.7 + sIdx * 1.1, 0);
        dummy.scale.set(sock.candleR, sock.candleH, sock.candleR);
        dummy.updateMatrix();
        waxInstRef.current?.setMatrixAt(candleIdx, dummy.matrix);

        // Curved charred wick
        dummy.position.set(cx, craterY - 0.001, cz);
        dummy.rotation.set(0, candleIdx * 1.9, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wickInstRef.current?.setMatrixAt(candleIdx, dummy.matrix);

        // GPU-animated 3D teardrop flame
        const flameR = 0.0135;
        const flameH = 0.064;
        const flameY = craterY + 0.008;
        dummy.position.set(cx, flameY, cz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(flameR, flameH, flameR);
        dummy.updateMatrix();
        flameInstRef.current?.setMatrixAt(candleIdx, dummy.matrix);

        // Warm golden atmospheric halo
        const haloS = 0.44;
        dummy.position.set(cx, flameY + flameH * 0.46, cz);
        dummy.scale.set(haloS, haloS, haloS);
        dummy.updateMatrix();
        haloInstRef.current?.setMatrixAt(candleIdx, dummy.matrix);

        candleIdx++;

        // 4 dangling faceted crystal prisms around each bobeche saucer rim
        for (let k = 0; k < PRISMS_PER_SOCKET; k++) {
          const ang = (k / PRISMS_PER_SOCKET) * Math.PI * 2 + Math.PI * 0.25;
          const prR = 0.064;
          dummy.position.set(cx + Math.cos(ang) * prR, py + sock.y + 0.004, cz + Math.sin(ang) * prR);
          dummy.rotation.set(0, ang, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          crystalInstRef.current?.setMatrixAt(prismIdx, dummy.matrix);
          prismIdx++;
        }
      });
    });

    [
      metalInstRef.current,
      crystalInstRef.current,
      waxInstRef.current,
      wickInstRef.current,
      flameInstRef.current,
      haloInstRef.current,
    ].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [positions, wireframe, geos, mats]);

  useFrame((state, delta) => {
    timeUniform.value = state.clock.elapsedTime;
    const targetNight = useWeddingStore.getState().nightMode ? 1 : 0;
    const prev = nightMixUniform.value;
    if (Math.abs(targetNight - prev) > 0.0005) {
      let next = prev + (targetNight - prev) * Math.min(1, delta * 2.4);
      if (Math.abs(targetNight - next) < 0.001) next = targetNight;
      nightMixUniform.value = next;
      mats.crystalMat.emissiveIntensity = THREE.MathUtils.lerp(0.16, 0.58, next);
    }
  });

  if (totalStands === 0) return null;

  return (
    <group>
      {/* 1. Ornate Turned Champagne-Gold Baroque 5-Arm Candelabrum Frames */}
      <instancedMesh
        ref={metalInstRef}
        args={[geos.metal, mats.metalMat, totalStands]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      {/* 2. Dangling Cut-Crystal Teardrop Prisms */}
      <instancedMesh
        ref={crystalInstRef}
        args={[geos.crystal, mats.crystalMat, totalPrisms]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      {/* 3. Sculpted Ivory Wax Candles with Warm Subsurface Scattering */}
      <instancedMesh
        ref={waxInstRef}
        args={[geos.wax, mats.waxMat, totalCandles]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      {/* 4. Curved Charred Cotton Wicks */}
      <instancedMesh
        ref={wickInstRef}
        args={[geos.wick, mats.wickMat, totalCandles]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      {/* 5. Warm Golden Atmospheric Flame Halos */}
      {!wireframe && (
        <instancedMesh
          ref={haloInstRef}
          args={[geos.halo, mats.haloMat, totalCandles]}
          frustumCulled={false}
          renderOrder={12}
          raycast={NOOP_RAYCAST}
        />
      )}
      {/* 6. GPU-Animated 3D Teardrop Candle Flames */}
      {!wireframe && (
        <instancedMesh
          ref={flameInstRef}
          args={[geos.flame, mats.flameMat, totalCandles]}
          frustumCulled={false}
          renderOrder={14}
          raycast={NOOP_RAYCAST}
        />
      )}
    </group>
  );
}
