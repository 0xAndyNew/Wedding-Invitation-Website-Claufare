"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";

export interface HurricaneCandlePlacement {
  x: number;
  y: number;
  z: number;
  /** Outer radius of the cylindrical glass hurricane vase (meters). Default 0.084 */
  glassR?: number;
  /** Total height of the glass hurricane vase (meters). Default 0.36 */
  glassH?: number;
  /** Height of the ivory wax pillar seated inside the glass (meters). Default glassH * 0.72 */
  waxH?: number;
}

interface HurricaneCandleBatchProps {
  items: HurricaneCandlePlacement[];
  wireframe?: boolean;
  /** Evening/night radiance multiplier (1.0 = default; >1.0 adds wider additive bloom & stronger warm glow at night) */
  nightRadiance?: number;
  /** Optional warm golden accent point lights (automatically adapt between Day & Night mode) */
  accentLights?: {
    position: [number, number, number];
    dayIntensity?: number;
    nightIntensity?: number;
    distance?: number;
  }[];
}

const NOOP_RAYCAST = () => null;
const GLASS_BASE_RATIO = 0.05; // Solid thick crystal glass bottom (~5% of vase height)
const WAX_TO_GLASS_RADIUS = 0.74; // Plump pillar candle filling ~74% of hurricane diameter

/**
 * Builds a closed double-walled blown-glass hurricane cylinder (outer wall -> rounded fire-polished
 * top lip -> inner wall -> flat inner floor -> solid heavy glass base at y = 0).
 * Normalized radius = 1.0, height = 1.0.
 */
function createHurricaneGlassGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    // Solid flat glass bottom resting cleanly at y = 0 (avoid r=0 pole NaN normals)
    new THREE.Vector2(0.002, 0.0),
    new THREE.Vector2(0.95, 0.0),
    new THREE.Vector2(1.0, 0.02),
    // Smooth cylindrical outer wall
    new THREE.Vector2(1.0, 0.978),
    // Fire-polished softly rounded top rim (catches bright specular ring highlight)
    new THREE.Vector2(0.985, 1.0),
    new THREE.Vector2(0.945, 1.0),
    new THREE.Vector2(0.928, 0.978),
    // Smooth cylindrical inner wall descending to thick glass floor
    new THREE.Vector2(0.928, 0.068),
    new THREE.Vector2(0.86, GLASS_BASE_RATIO),
    new THREE.Vector2(0.002, GLASS_BASE_RATIO),
  ];

  const geo = new THREE.LatheGeometry(pts, 18);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a plump, smooth ivory pillar wax candle with a softly rounded bottom chamfer,
 * natural melted shoulder, and concave molten wax pool crater around the central wick.
 * Normalized radius = 1.0, outer lip height = 1.0, center crater floor = 0.916.
 */
function createSculptedWaxGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.002, 0.0),
    new THREE.Vector2(0.95, 0.0),
    new THREE.Vector2(1.0, 0.04),
    new THREE.Vector2(0.994, 0.935),
    // Rounded melted top lip
    new THREE.Vector2(0.96, 0.982),
    new THREE.Vector2(0.84, 1.0),
    new THREE.Vector2(0.7, 0.982),
    // Concave molten wax crater dipping gently toward the wick
    new THREE.Vector2(0.38, 0.932),
    new THREE.Vector2(0.002, 0.916),
  ];

  const geo = new THREE.LatheGeometry(pts, 16);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a slightly curved charred cotton wick with vertex colors (charcoal base -> glowing ember tip).
 */
function createCurvedWickGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.0005, 0.007, 0.0003),
    new THREE.Vector3(0.0018, 0.0145, 0.0006),
  ]);
  const geo = new THREE.TubeGeometry(curve, 6, 0.0018, 6, false);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const darkBase = new THREE.Color("#1c1510");
  const emberTip = new THREE.Color("#ff6a12");
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(pos.getY(i) / 0.0145, 0, 1);
    const emberMix = THREE.MathUtils.smoothstep(t, 0.68, 1.0);
    tmp.copy(darkBase).lerp(emberTip, emberMix);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Builds a realistic organic teardrop candle flame (pinched neck -> plump lower belly -> tapered tip).
 * Normalized max radius ~1.0, height = 1.0 (base at y = 0).
 */
function createTeardropFlameGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const rawR = Math.sin(Math.pow(t, 0.62) * Math.PI) * Math.pow(Math.max(0, 1 - t), 0.34);
    const r = Math.max(0.002, rawR * 1.24);
    pts.push(new THREE.Vector2(r, t));
  }
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Reusable high-realism InstancedMesh Hurricane Pillar Candle system matching real wedding glass
 * cylinder candles: thick clear blown-glass cylinder sitting directly on the surface, plump ivory
 * wax pillar with melted crater & warm golden subsurface scattering (SSS), curved charred wick,
 * GPU-animated teardrop flame, anti-white-clip warm golden atmospheric halo, and floor light spill.
 */
export function HurricaneCandleBatch({
  items,
  wireframe = false,
  nightRadiance = 1.0,
  accentLights = [],
}: HurricaneCandleBatchProps) {
  const waxInstRef = useRef<THREE.InstancedMesh>(null);
  const wickInstRef = useRef<THREE.InstancedMesh>(null);
  const flameInstRef = useRef<THREE.InstancedMesh>(null);
  const glassInstRef = useRef<THREE.InstancedMesh>(null);
  const nightAuraInstRef = useRef<THREE.InstancedMesh>(null);
  const haloInstRef = useRef<THREE.InstancedMesh>(null);
  const spillInstRef = useRef<THREE.InstancedMesh>(null);
  const accentLightRefs = useRef<(THREE.PointLight | null)[]>([]);
  const warmupFramesRef = useRef(0);

  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const nightMixUniform = useMemo(() => ({ value: useWeddingStore.getState().nightMode ? 1 : 0 }), []);
  const nightRadianceUniform = useMemo(() => ({ value: nightRadiance }), []);
  const hasNightAura = nightRadiance > 1.02;

  useEffect(() => {
    nightRadianceUniform.value = nightRadiance;
  }, [nightRadiance, nightRadianceUniform]);

  const geos = useMemo(() => {
    const spillPlane = new THREE.PlaneGeometry(1, 1);
    spillPlane.rotateX(-Math.PI / 2);

    return {
      wax: createSculptedWaxGeometry(),
      wick: createCurvedWickGeometry(),
      flame: createTeardropFlameGeometry(),
      glass: createHurricaneGlassGeometry(),
      halo: new THREE.PlaneGeometry(1, 1),
      spill: spillPlane,
    };
  }, []);

  const mats = useMemo(() => {
    // 1. Translucent Ivory Wax Pillar PBR + Warm Golden Internal Subsurface Scattering (SSS)
    const waxMat = new THREE.MeshStandardMaterial({
      color: "#f4ede0",
      roughness: 0.44,
      metalness: 0.0,
      envMapIntensity: 0.72,
    });
    waxMat.customProgramCacheKey = () => "wedding-hurricane-wax-sss-v2";
    waxMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.uniforms.uNightMix = nightMixUniform;
      shader.uniforms.uNightRadiance = nightRadianceUniform;
      shader.uniforms.uSssAmber = { value: new THREE.Color("#ff9b1c") };
      shader.uniforms.uSssGold = { value: new THREE.Color("#ffd466") };
      shader.uniforms.uSssCore = { value: new THREE.Color("#ffeba0") };

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          /* glsl */ `
          #include <common>
          varying float vWaxY;
          varying float vWaxR;
          varying float vInstPhase;
          `,
        )
        .replace(
          "#include <begin_vertex>",
          /* glsl */ `
          #include <begin_vertex>
          vWaxY = clamp( position.y, 0.0, 1.0 );
          vWaxR = length( position.xz );
          vec3 instPosW = vec3( 0.0 );
          #ifdef USE_INSTANCING
            instPosW = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
          #endif
          vInstPhase = instPosW.x * 3.17 + instPosW.z * 2.41 + instPosW.y * 1.3;
          `,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `
          #include <common>
          uniform float uTime;
          uniform float uNightMix;
          uniform float uNightRadiance;
          uniform vec3 uSssAmber;
          uniform vec3 uSssGold;
          uniform vec3 uSssCore;
          varying float vWaxY;
          varying float vWaxR;
          varying float vInstPhase;
          `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          /* glsl */ `
          #include <roughnessmap_fragment>
          // Smooth glossy molten wax pool inside the concave top crater
          float moltenMask = smoothstep( 0.90, 0.96, vWaxY ) * ( 1.0 - smoothstep( 0.45, 0.85, vWaxR ) );
          roughnessFactor = mix( roughnessFactor, 0.14, moltenMask );
          `,
        )
        .replace(
          "#include <emissivemap_fragment>",
          /* glsl */ `
          #include <emissivemap_fragment>
          // Natural subtle bottom grounding shade inside the thick glass base
          float baseAo = mix( 0.82, 1.0, smoothstep( 0.0, 0.22, vWaxY ) );
          diffuseColor.rgb *= baseAo;

          // Synchronized organic candlelight breathing inside the translucent wax
          float flick = 0.94 + 0.05 * sin( uTime * 5.8 + vInstPhase ) + 0.025 * sin( uTime * 13.1 + vInstPhase * 2.3 );
          float extraRad = max( 0.0, uNightRadiance - 1.0 );

          // Upper-third translucent wax subsurface scattering (warm honey-amber -> butter-gold)
          float upperTransmit = pow( smoothstep( 0.22, 1.0, vWaxY ), 2.0 );
          float deepWarmth = ( ( 0.08 + extraRad * 0.16 ) * uNightMix ) + pow( smoothstep( 0.06, 0.90, vWaxY ), 2.3 ) * ( 0.52 + extraRad * 0.24 * uNightMix );

          // Molten crater core directly beneath the flame glows brightest warm gold
          float craterGlow = smoothstep( 0.88, 0.955, vWaxY ) * exp( -vWaxR * vWaxR * 2.6 );

          // Subtle edge translucency where wax wall is thinner near the top lip
          float ndvWax = clamp( abs( dot( normal, normalize( vViewPosition ) ) ), 0.0, 1.0 );
          float rimGlow = pow( 1.0 - ndvWax, 1.8 ) * smoothstep( 0.48, 0.99, vWaxY ) * 0.34;

          vec3 waxSss = uSssAmber * ( deepWarmth + upperTransmit * 0.72 );
          waxSss += uSssGold * ( upperTransmit * 0.66 + rimGlow );
          waxSss += uSssCore * ( craterGlow * 1.35 );

          float sssScale = mix( 1.0, 1.62 * ( 1.0 + extraRad * 0.48 ), uNightMix ) * flick;
          totalEmissiveRadiance += waxSss * sssScale;
          `,
        );
    };

    // 2. Charred Cotton Wick with subtle glowing orange ember tip
    const wickMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.0,
      emissive: "#ff6e14",
      emissiveIntensity: 0.22,
    });

    // 3. Sculpted Animated 3D Teardrop Flame (GPU flicker + physical blackbody gold gradient)
    const flameMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeUniform,
        uNightMix: nightMixUniform,
        uNightRadiance: nightRadianceUniform,
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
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
          float phase = instOrigin.x * 3.17 + instOrigin.z * 2.41 + instOrigin.y * 1.3;

          float w1 = sin( uTime * 5.8 + phase );
          float w2 = sin( uTime * 13.1 + phase * 2.3 );
          float w3 = cos( uTime * 8.4 + phase * 1.7 );
          vFlicker = 0.94 + 0.05 * w1 + 0.025 * w2;

          // Organic gentle draft sway anchored strictly at y = 0 (wick tip)
          float tipWeight = pow( vH, 1.35 );
          vec3 pos = position;
          pos.x += ( w1 * 0.16 + w2 * 0.07 ) * tipWeight;
          pos.z += ( w3 * 0.12 + w2 * 0.05 ) * tipWeight;
          pos.y *= ( 0.95 + 0.08 * w1 + 0.04 * w2 );

          vec4 localPos = vec4( pos, 1.0 );
          vec3 localNormal = normal;
          #ifdef USE_INSTANCING
            localPos = instanceMatrix * localPos;
            localNormal = mat3( instanceMatrix ) * localNormal;
          #endif

          vec4 mvPos = modelViewMatrix * localPos;
          vViewNormal = normalize( normalMatrix * localNormal );
          vViewDir = normalize( -mvPos.xyz );
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightMix;
        uniform float uNightRadiance;
        varying float vH;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying float vFlicker;

        void main() {
          float ndv = clamp( abs( dot( normalize( vViewNormal ), normalize( vViewDir ) ) ), 0.0, 1.0 );
          float coreMask = pow( ndv, 1.15 );

          // Physical candle flame color bands (linear RGB -> crisp incandescent gold heart under NeutralToneMapping)
          vec3 blueBase = vec3( 0.14, 0.28, 0.92 );
          vec3 hotCore  = vec3( 3.85, 2.95, 1.18 );
          vec3 midGold  = vec3( 2.45, 1.18, 0.12 );
          vec3 tipAmber = vec3( 1.45, 0.42, 0.03 );

          // Vertical color progression from wick oxygen zone -> luminous golden body -> amber tip
          vec3 col = mix( hotCore, midGold, smoothstep( 0.24, 0.70, vH ) );
          col = mix( col, tipAmber, smoothstep( 0.68, 0.96, vH ) );

          // Vivid incandescent inner heart vs saturated amber-gold flame edge
          col = mix( midGold * 0.96, col * 1.25, coreMask );

          // Delicate translucent blue oxygen collar right at base
          float blueBand = ( 1.0 - smoothstep( 0.0, 0.15, vH ) ) * ( 0.45 + 0.55 * ( 1.0 - ndv ) );
          col = mix( col, blueBase, blueBand * 0.52 );

          float extraRad = max( 0.0, uNightRadiance - 1.0 );
          col *= vFlicker * mix( 1.05, 1.32 * ( 1.0 + extraRad * 0.42 ), uNightMix );

          // Crisp yet organically feathered teardrop silhouette
          float baseFade = smoothstep( 0.0, 0.06, vH );
          float tipFade = 1.0 - smoothstep( 0.84, 1.0, vH );
          float edgeFade = smoothstep( 0.02, 0.36, ndv );
          float alpha = clamp( baseFade * tipFade * ( 0.68 + 0.32 * edgeFade ), 0.0, 0.99 );

          if ( alpha < 0.01 ) discard;
          gl_FragColor = vec4( col, alpha );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    // 4. Thick-Walled Crystal Clear Hurricane Glass Cylinder (Fresnel + Rim Highlight + Warm Flame Sheen)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: "#fffdf8",
      roughness: 0.025,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.3,
      transparent: true,
      opacity: 0.25,
      side: THREE.FrontSide,
      depthWrite: false,
    });
    glassMat.customProgramCacheKey = () => "wedding-hurricane-glass-v2";
    glassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.uniforms.uNightMix = nightMixUniform;
      shader.uniforms.uNightRadiance = nightRadianceUniform;
      shader.uniforms.uRimContrastTint = { value: new THREE.Color("#6a6860") };
      shader.uniforms.uWarmReflectTint = { value: new THREE.Color("#ffae28") };

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          /* glsl */ `
          #include <common>
          varying float vGlassY;
          varying float vInstPhase;
          `,
        )
        .replace(
          "#include <begin_vertex>",
          /* glsl */ `
          #include <begin_vertex>
          vGlassY = clamp( position.y, 0.0, 1.0 );
          vec3 instPosG = vec3( 0.0 );
          #ifdef USE_INSTANCING
            instPosG = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
          #endif
          vInstPhase = instPosG.x * 3.17 + instPosG.z * 2.41 + instPosG.y * 1.3;
          `,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `
          #include <common>
          uniform float uTime;
          uniform float uNightMix;
          uniform float uNightRadiance;
          uniform vec3 uRimContrastTint;
          uniform vec3 uWarmReflectTint;
          varying float vGlassY;
          varying float vInstPhase;
          `,
        )
        .replace(
          "#include <opaque_fragment>",
          /* glsl */ `
          float glassNdotV = clamp( abs( dot( geometryNormal, geometryViewDir ) ), 0.0, 1.0 );
          float glassFresnel = pow( 1.0 - glassNdotV, 2.35 );
          float topLipMask = smoothstep( 0.962, 0.998, vGlassY );
          float heavyBaseMask = 1.0 - smoothstep( 0.012, 0.068, vGlassY );

          // Ultra-clear glass face in center (0.045), crisp refractive rim & solid base
          float glassAlpha = mix( 0.045, 0.56, glassFresnel );
          glassAlpha += topLipMask * 0.28 + heavyBaseMask * 0.22;

          // Subtle refractive edge contrast so clear crystal cylinder reads sharply against bright marble
          float edgeMix = glassFresnel * 0.44 + heavyBaseMask * 0.25;
          outgoingLight = mix(
            outgoingLight,
            uRimContrastTint * ( 0.42 + length( totalSpecular ) * 0.65 ) + totalSpecular * 1.05,
            clamp( edgeMix, 0.0, 0.72 )
          );

          // Warm golden flame reflection & glowing upper rim caught on the hurricane glass cylinder
          float flickG = 0.94 + 0.05 * sin( uTime * 5.8 + vInstPhase ) + 0.025 * sin( uTime * 13.1 + vInstPhase * 2.3 );
          float extraRadG = max( 0.0, uNightRadiance - 1.0 );
          float bandSpread = mix( 0.22, 0.22 + extraRadG * 0.10, uNightMix );
          float flameHeightBand = exp( -pow( ( vGlassY - 0.80 ) / bandSpread, 2.0 ) );
          float warmCatch = flameHeightBand * ( 0.26 + 0.74 * glassFresnel ) + topLipMask * 0.78;
          outgoingLight += uWarmReflectTint * warmCatch * 0.52 * flickG * mix( 1.0, 1.45 * ( 1.0 + extraRadG * 0.65 ), uNightMix );

          // Keep subtle golden sheen visible across the upper glass around the flame
          glassAlpha += flameHeightBand * 0.09 * mix( 1.0, 1.35 * ( 1.0 + extraRadG * 0.35 ), uNightMix );
          diffuseColor.a = clamp( glassAlpha, 0.04, 0.88 );
          #include <opaque_fragment>
          `,
        );
    };

    // 5. Anti-White-Clip Warm Golden Atmospheric Halo (Instanced Camera-Facing Billboard Quad)
    const haloMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeUniform,
        uNightMix: nightMixUniform,
        uNightRadiance: nightRadianceUniform,
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uNightMix;
        uniform float uNightRadiance;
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

          float phase = instOrigin.x * 3.17 + instOrigin.z * 2.41 + instOrigin.y * 1.3;
          vFlicker = 0.94 + 0.05 * sin( uTime * 5.8 + phase ) + 0.025 * sin( uTime * 13.1 + phase * 2.3 );

          vec4 mvCenter = modelViewMatrix * vec4( instOrigin, 1.0 );
          // Slight vertical stretch & gentle breathing of the golden candlelight aura (expands at night when boosted)
          float extraRad = max( 0.0, uNightRadiance - 1.0 );
          float nightExpand = mix( 1.0, 1.0 + extraRad * 0.45, uNightMix );
          float pulse = instScale * nightExpand * ( 0.96 + 0.06 * vFlicker );
          mvCenter.xy += position.xy * vec2( pulse, pulse * 1.12 );
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightMix;
        uniform float uNightRadiance;
        varying vec2 vUv;
        varying float vFlicker;

        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float d = length( p );
          if ( d >= 1.0 ) discard;

          // Multi-zone smooth radial falloff (NO 4-point star cross!)
          float core  = exp( -d * d * 20.0 );
          float mid   = exp( -d * d * 5.2 );
          float outer = pow( max( 0.0, 1.0 - d ), 2.6 );

          // Saturated warm golden-amber palette (linear RGB) -> tints bright marble golden instead of clipping white
          vec3 coreGold  = vec3( 1.55, 1.06, 0.26 );
          vec3 midAmber  = vec3( 1.18, 0.62, 0.08 );
          vec3 outerGlow = vec3( 0.98, 0.46, 0.04 );

          vec3 col = outerGlow;
          col = mix( col, midAmber, smoothstep( 0.10, 0.62, mid ) );
          col = mix( col, coreGold, smoothstep( 0.16, 0.90, core ) );
          float extraRad = max( 0.0, uNightRadiance - 1.0 );
          col *= vFlicker * mix( 1.04, 1.38 * ( 1.0 + extraRad * 0.36 ), uNightMix );

          // Smooth alpha calibrated for both sunlit cream marble (Day) & dark romantic ambiance (Night)
          float dayAlpha = core * 0.48 + mid * 0.34 + outer * 0.18;
          float nightAlpha = core * ( 0.66 + extraRad * 0.10 ) + mid * ( 0.50 + extraRad * 0.14 ) + outer * ( 0.30 + extraRad * 0.12 );
          float alpha = mix( dayAlpha, nightAlpha, uNightMix ) * smoothstep( 1.0, 0.64, d );

          if ( alpha < 0.005 ) discard;
          gl_FragColor = vec4( col, clamp( alpha, 0.0, 0.84 ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    // 5b. Night-Only Wide Radiant Additive Bloom Aura (strictly 0% in Day, velvety golden glow at Night!)
    const nightAuraMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeUniform,
        uNightMix: nightMixUniform,
        uNightRadiance: nightRadianceUniform,
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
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

          float phase = instOrigin.x * 3.17 + instOrigin.z * 2.41 + instOrigin.y * 1.3;
          vFlicker = 0.94 + 0.05 * sin( uTime * 5.8 + phase ) + 0.025 * sin( uTime * 13.1 + phase * 2.3 );

          vec4 mvCenter = modelViewMatrix * vec4( instOrigin, 1.0 );
          float pulse = instScale * ( 0.96 + 0.055 * vFlicker );
          mvCenter.xy += position.xy * vec2( pulse, pulse * 1.08 );
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightMix;
        uniform float uNightRadiance;
        varying vec2 vUv;
        varying float vFlicker;

        void main() {
          if ( uNightMix < 0.004 ) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float d = length( p );
          if ( d >= 1.0 ) discard;

          float extraRad = clamp( uNightRadiance - 1.0, 0.0, 2.0 );
          float inner = exp( -d * d * 12.0 );
          float mid   = exp( -d * d * 3.9 );
          float wide  = pow( max( 0.0, 1.0 - d ), 2.9 );

          vec3 col = mix( vec3( 0.95, 0.44, 0.07 ), vec3( 1.38, 0.92, 0.34 ), smoothstep( 0.05, 0.85, inner * 0.75 + mid * 0.25 ) );
          float energy = ( inner * 0.34 + mid * 0.24 + wide * 0.13 ) * smoothstep( 1.0, 0.72, d );
          float alpha = clamp( energy * extraRad * uNightMix * vFlicker, 0.0, 0.72 );
          if ( alpha < 0.003 ) discard;

          gl_FragColor = vec4( col, alpha );
          #include <colorspace_fragment>
        }
      `,
    });

    // 6. Ground Contact AO Ring & Warm Golden Candlelight Surface Spill Disc
    const spillMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeUniform,
        uNightMix: nightMixUniform,
        uNightRadiance: nightRadianceUniform,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uNightMix;
        uniform float uNightRadiance;
        varying vec2 vUv;
        varying float vFlicker;

        void main() {
          vUv = uv;
          vec3 instOrigin = vec3( 0.0 );
          #ifdef USE_INSTANCING
            instOrigin = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
          #endif
          float phase = instOrigin.x * 3.17 + instOrigin.z * 2.41 + instOrigin.y * 1.3;
          vFlicker = 0.95 + 0.04 * sin( uTime * 5.8 + phase ) + 0.02 * sin( uTime * 13.1 + phase * 2.3 );

          float extraRad = clamp( uNightRadiance - 1.0, 0.0, 2.0 );
          float nightSpillExpand = mix( 1.0, 1.0 + extraRad * 0.68, uNightMix );
          vec3 scaledPos = vec3( position.x * nightSpillExpand, position.y, position.z * nightSpillExpand );
          vec4 localPos = vec4( scaledPos, 1.0 );
          #ifdef USE_INSTANCING
            localPos = instanceMatrix * localPos;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * localPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightMix;
        uniform float uNightRadiance;
        varying vec2 vUv;
        varying float vFlicker;

        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float d = length( p );
          if ( d >= 1.0 ) discard;

          float extraRad = clamp( uNightRadiance - 1.0, 0.0, 2.0 );
          float nightSpillExpand = mix( 1.0, 1.0 + extraRad * 0.68, uNightMix );
          // Keep contact shadow locked to physical glass foot radius even as warm glow expands at night
          float dFoot = d * nightSpillExpand;
          float baseShadow = ( 1.0 - smoothstep( 0.13, 0.24, dFoot ) ) * 0.24 * ( 1.0 - uNightMix * 0.55 );

          // Soft warm golden light pool radiating onto the surrounding Lazy Susan / marble surface (feathered seamlessly to 0)
          float radialFalloff = exp( -d * d * 4.4 ) * smoothstep( 1.0, 0.42, d );
          float glowRing = smoothstep( 0.09, 0.22, dFoot ) * radialFalloff;
          float glowAlpha = glowRing * mix( 0.25, 0.48 + extraRad * 0.18, uNightMix ) * vFlicker;

          vec3 shadowCol = vec3( 0.055, 0.042, 0.028 );
          vec3 spillGold = vec3( 1.22, 0.68, 0.12 ) * mix( 1.0, 1.32 + extraRad * 0.42, uNightMix );

          float totalAlpha = clamp( baseShadow + glowAlpha, 0.0, 0.78 );
          if ( totalAlpha < 0.004 ) discard;
          vec3 finalCol = ( shadowCol * baseShadow + spillGold * glowAlpha ) / max( totalAlpha, 0.0001 );

          gl_FragColor = vec4( finalCol, totalAlpha );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    return { waxMat, wickMat, flameMat, glassMat, haloMat, nightAuraMat, spillMat };
  }, [timeUniform, nightMixUniform, nightRadianceUniform]);

  // Sync wireframe toggle
  useEffect(() => {
    mats.waxMat.wireframe = wireframe;
    mats.wickMat.wireframe = wireframe;
    mats.glassMat.wireframe = wireframe;
  }, [mats, wireframe]);

  // Clean GPU disposal on unmount
  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [geos, mats]);

  // Populate instance transforms for all 6 candle layers
  useEffect(() => {
    const dummy = new THREE.Object3D();

    items.forEach((c, idx) => {
      const glassR = c.glassR ?? 0.084;
      const glassH = c.glassH ?? 0.36;
      const waxH = c.waxH ?? glassH * 0.72;
      const waxR = glassR * WAX_TO_GLASS_RADIUS;
      const innerFloorY = c.y + glassH * (GLASS_BASE_RATIO + 0.002);
      const craterY = innerFloorY + waxH * 0.916;

      // Flame sits organically inside the upper quarter of the hurricane glass
      const flameR = glassR * 0.155;
      const flameH = Math.min(0.074, Math.max(0.046, glassH * 0.18));
      const flameBaseY = craterY + 0.008;

      dummy.rotation.set(0, 0, 0);

      // 1. Sculpted Ivory Wax Pillar
      dummy.position.set(c.x, innerFloorY, c.z);
      dummy.scale.set(waxR, waxH, waxR);
      dummy.updateMatrix();
      waxInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // 2. Curved Charred Cotton Wick (deterministic slight yaw variation)
      dummy.position.set(c.x, craterY - 0.001, c.z);
      dummy.rotation.set(0, idx * 2.1, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wickInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // 3. Animated 3D Teardrop Flame
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(c.x, flameBaseY, c.z);
      dummy.scale.set(flameR, flameH, flameR);
      dummy.updateMatrix();
      flameInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // 4. Thick-Walled Crystal Hurricane Glass Cylinder (sits directly on surface c.y)
      dummy.position.set(c.x, c.y, c.z);
      dummy.scale.set(glassR, glassH, glassR);
      dummy.updateMatrix();
      glassInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // 5. Warm Golden Atmospheric Halo Billboard (centered on upper flame core)
      const haloSize = glassR * 7.4;
      dummy.position.set(c.x, flameBaseY + flameH * 0.46, c.z);
      dummy.scale.set(haloSize, haloSize, haloSize);
      dummy.updateMatrix();
      haloInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // 5b. Night-Only Wide Radiant Additive Bloom Aura (centered on flame/upper glass)
      const auraSize = glassR * 17.8;
      dummy.position.set(c.x, flameBaseY + flameH * 0.35, c.z);
      dummy.scale.set(auraSize, auraSize, auraSize);
      dummy.updateMatrix();
      nightAuraInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // 6. Base Contact AO & Warm Golden Floor Spill Disc
      const spillSize = glassR * 6.8;
      dummy.position.set(c.x, c.y + 0.004, c.z);
      dummy.scale.set(spillSize, 1, spillSize);
      dummy.updateMatrix();
      spillInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    [
      waxInstRef.current,
      wickInstRef.current,
      flameInstRef.current,
      glassInstRef.current,
      nightAuraInstRef.current,
      haloInstRef.current,
      spillInstRef.current,
    ].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [items, hasNightAura, wireframe, geos, mats]);

  // Single lightweight GPU uniform & optional cluster pointLight update per frame
  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    timeUniform.value = t;

    const targetNight = useWeddingStore.getState().nightMode ? 1 : 0;
    const prev = nightMixUniform.value;
    if (Math.abs(targetNight - prev) > 0.0005) {
      let next = prev + (targetNight - prev) * Math.min(1, delta * 2.4);
      if (Math.abs(targetNight - next) < 0.001) next = targetNight;
      nightMixUniform.value = next;
    }

    if (warmupFramesRef.current < 2) {
      warmupFramesRef.current += 1;
    }

    const nm = nightMixUniform.value;
    if (nightAuraInstRef.current) {
      const auraVisible = nm > 0.004 || warmupFramesRef.current < 2;
      if (nightAuraInstRef.current.visible !== auraVisible) {
        nightAuraInstRef.current.visible = auraVisible;
      }
    }
    for (let i = 0; i < accentLights.length; i++) {
      const light = accentLightRefs.current[i];
      if (!light) continue;
      const spec = accentLights[i];
      const baseIntensity = THREE.MathUtils.lerp(
        spec.dayIntensity ?? 3.8,
        spec.nightIntensity ?? 13.5,
        nm,
      );
      const flick = 0.94 + Math.sin(t * 5.4 + i * 2.1) * 0.04 + Math.sin(t * 11.7 + i * 3.4) * 0.02;
      light.intensity = baseIntensity * flick;
    }
  });

  if (items.length === 0) return null;

  return (
    <group>
      {/* 1. Base Contact AO & Warm Golden Surface Light Pool */}
      {!wireframe && (
        <instancedMesh
          ref={spillInstRef}
          args={[geos.spill, mats.spillMat, items.length]}
          frustumCulled={false}
          renderOrder={2}
          raycast={NOOP_RAYCAST}
        />
      )}

      {/* 2. Sculpted Translucent Ivory Wax Pillar with Internal Golden SSS */}
      <instancedMesh
        ref={waxInstRef}
        args={[geos.wax, mats.waxMat, items.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />

      {/* 3. Curved Charred Cotton Wick with Glowing Ember Tip */}
      <instancedMesh
        ref={wickInstRef}
        args={[geos.wick, mats.wickMat, items.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />

      {/* 4. Thick-Walled Crystal Clear Hurricane Glass Cylinder */}
      <instancedMesh
        ref={glassInstRef}
        args={[geos.glass, mats.glassMat, items.length]}
        frustumCulled={false}
        renderOrder={10}
        raycast={NOOP_RAYCAST}
      />

      {/* 5a. Night-Only Wide Additive Golden Atmospheric Bloom Aura (table candles in Evening/Night) */}
      {!wireframe && hasNightAura && (
        <instancedMesh
          ref={nightAuraInstRef}
          args={[geos.halo, mats.nightAuraMat, items.length]}
          frustumCulled={false}
          renderOrder={11}
          raycast={NOOP_RAYCAST}
        />
      )}

      {/* 5b. Anti-White-Clip Warm Golden Atmospheric Glow Halo (drawn behind crisp flame core) */}
      {!wireframe && (
        <instancedMesh
          ref={haloInstRef}
          args={[geos.halo, mats.haloMat, items.length]}
          frustumCulled={false}
          renderOrder={12}
          raycast={NOOP_RAYCAST}
        />
      )}

      {/* 6. GPU-Animated 3D Teardrop Candle Flame (crisp luminous heart on top of soft halo) */}
      {!wireframe && (
        <instancedMesh
          ref={flameInstRef}
          args={[geos.flame, mats.flameMat, items.length]}
          frustumCulled={false}
          renderOrder={14}
          raycast={NOOP_RAYCAST}
        />
      )}

      {/* Optional Strategic Warm Golden Accent PointLights for Real Bounce on Nearby Roses & Marble */}
      {!wireframe &&
        accentLights.map((light, idx) => (
          <pointLight
            key={idx}
            ref={(el) => {
              accentLightRefs.current[idx] = el;
            }}
            position={light.position}
            color="#ffaa2e"
            intensity={light.dayIntensity ?? 3.8}
            distance={light.distance ?? 11}
            decay={2}
          />
        ))}
    </group>
  );
}
