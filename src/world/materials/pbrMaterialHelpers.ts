"use client";

import * as THREE from "three";

let cachedHdriTexture: THREE.DataTexture | null = null;

/**
 * Generates a physically-scaled 16-bit HalfFloat Equirectangular HDRI Environment Map (512x256)
 * tailored to a luxury classical indoor/outdoor wedding venue:
 * - Upper hemisphere: Rayleigh cerulean zenith, luminous morning sky, Mie solar corona & crisp HDR sun disc
 * - Horizon & lower hemisphere: Warm French limestone & Italian Calacatta marble bounce
 * - Interior accents: Soft warm champagne chandelier highlights for lively metal/crystal reflections
 */
export function getWeddingHDRITexture(sunWorldDir: THREE.Vector3): THREE.DataTexture {
  if (cachedHdriTexture) return cachedHdriTexture;

  const width = 256;
  const height = 128;
  const data = new Uint16Array(width * height * 4);
  const sun = sunWorldDir.clone().normalize();
  const dir = new THREE.Vector3();

  // Rich warm champagne chandelier & skylight reflection lobes so indoor gold/crystal/marble gleam
  const warmAccents: [number, number, number, number][] = [
    [0.0, 0.78, 0.62, 1.85],
    [-0.55, 0.65, 0.52, 1.5],
    [0.55, 0.65, 0.52, 1.5],
    [0.0, 0.72, -0.69, 1.8],
    [-0.62, 0.6, -0.5, 1.45],
    [0.62, 0.6, -0.5, 1.45],
    [0.0, 0.96, 0.0, 1.35],
  ];

  const toHalf = THREE.DataUtils.toHalfFloat;

  for (let y = 0; y < height; y++) {
    // v = 0 at bottom (-PI/2), v = 1 at top (+PI/2) when flipY is false
    const v = (y + 0.5) / height;
    const lat = (v - 0.5) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      // Equirectangular convention matching Three.js EquirectangularReflectionMapping
      const lon = (u - 0.5) * Math.PI * 2;
      dir.set(-cosLat * Math.sin(lon), sinLat, -cosLat * Math.cos(lon)).normalize();

      let r = 0;
      let g = 0;
      let b = 0;

      if (dir.y >= 0) {
        const up = dir.y;
        // Linear-space clear morning sky gradient (cerulean zenith -> soft azure -> warm-ivory horizon)
        const tLow = Math.min(1, up / 0.22);
        const sLow = tLow * tLow * (3 - 2 * tLow);
        const tHigh = Math.max(0, Math.min(1, (up - 0.16) / 0.84));
        const sHigh = tHigh * tHigh * (3 - 2 * tHigh);

        // Horizon: [0.68, 0.80, 0.94] -> Mid: [0.20, 0.44, 0.82] -> Zenith: [0.065, 0.21, 0.58]
        const mr = 0.68 + (0.20 - 0.68) * sLow;
        const mg = 0.80 + (0.44 - 0.80) * sLow;
        const mb = 0.94 + (0.82 - 0.94) * sLow;

        r = mr + (0.065 - mr) * sHigh;
        g = mg + (0.21 - mg) * sHigh;
        b = mb + (0.58 - mb) * sHigh;

        // Soft sunlit cumulus horizon band for natural architectural glass reflections
        const cloudBand = Math.exp(-Math.pow((up - 0.14) / 0.11, 2)) * (0.22 + 0.14 * Math.sin(lon * 5.0 + 0.8));
        r += cloudBand * 0.52;
        g += cloudBand * 0.54;
        b += cloudBand * 0.56;

        // True HDR Solar Mie Scattering & Crisp Morning Sun Disc
        const sunDot = Math.max(0, dir.dot(sun));
        const glowWide = Math.pow(sunDot, 6) * 0.45;
        const glowMid = Math.pow(sunDot, 36) * 1.65;
        const sunCore = Math.pow(sunDot, 320) * 6.8;

        r += (glowWide + glowMid + sunCore) * 1.05;
        g += (glowWide * 0.92 + glowMid * 0.9 + sunCore * 0.94);
        b += (glowWide * 0.74 + glowMid * 0.72 + sunCore * 0.82);

        // Warm architectural champagne chandelier specular lobes
        for (let k = 0; k < warmAccents.length; k++) {
          const [ax, ay, az, strength] = warmAccents[k];
          const len = Math.hypot(ax, ay, az) || 1;
          const d = Math.max(0, (dir.x * ax + dir.y * ay + dir.z * az) / len);
          if (d > 0.85) {
            const spec = Math.pow((d - 0.85) / 0.15, 3.6) * strength;
            r += spec * 1.05;
            g += spec * 0.88;
            b += spec * 0.58;
          }
        }
      } else {
        // Below horizon: Warm ivory Calacatta marble & French limestone bounce so undersides stay warm
        const down = Math.min(1, -dir.y * 2.8);
        const sDown = down * down * (3 - 2 * down);
        // Horizon bounce [0.74, 0.70, 0.64] -> Warm marble/stone floor bounce [0.44, 0.40, 0.34]
        r = 0.74 + (0.44 - 0.74) * sDown;
        g = 0.70 + (0.40 - 0.70) * sDown;
        b = 0.64 + (0.34 - 0.64) * sDown;
      }

      const idx = (y * width + x) * 4;
      data[idx] = toHalf(r);
      data[idx + 1] = toHalf(g);
      data[idx + 2] = toHalf(b);
      data[idx + 3] = toHalf(1.0);
    }
  }

  const hdrTex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  hdrTex.colorSpace = THREE.LinearSRGBColorSpace;
  hdrTex.mapping = THREE.EquirectangularReflectionMapping;
  hdrTex.magFilter = THREE.LinearFilter;
  hdrTex.minFilter = THREE.LinearFilter;
  hdrTex.wrapS = THREE.RepeatWrapping;
  hdrTex.wrapT = THREE.ClampToEdgeWrapping;
  hdrTex.generateMipmaps = false;
  hdrTex.needsUpdate = true;

  cachedHdriTexture = hdrTex;
  return hdrTex;
}

/**
 * Converts a grayscale height HTMLCanvasElement into a seamless Tangent-Space Normal Map
 * using a wrapped 3x3 Sobel operator (OpenGL +Y tangent convention).
 * Scalar data texture: keeps THREE.NoColorSpace as required by Three.js ColorManagement.
 */
export function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength = 2.0,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext("2d")!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext("2d")!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const inv255 = 1 / 255;
  const scale = strength * inv255;

  for (let y = 0; y < h; y++) {
    const row = y * w;
    const rowPrev = (y === 0 ? h - 1 : y - 1) * w;
    const rowNext = (y === h - 1 ? 0 : y + 1) * w;

    for (let x = 0; x < w; x++) {
      const xm1 = x === 0 ? w - 1 : x - 1;
      const xp1 = x === w - 1 ? 0 : x + 1;

      const tl = srcData[(rowPrev + xm1) << 2];
      const t = srcData[(rowPrev + x) << 2];
      const tr = srcData[(rowPrev + xp1) << 2];
      const l = srcData[(row + xm1) << 2];
      const r = srcData[(row + xp1) << 2];
      const bl = srcData[(rowNext + xm1) << 2];
      const b = srcData[(rowNext + x) << 2];
      const br = srcData[(rowNext + xp1) << 2];

      const nx = -(tr + (r << 1) + br - (tl + (l << 1) + bl)) * scale;
      // Canvas Y points down whereas OpenGL UV V points up -> invert dY for +Y normal map
      const ny = -(tl + (t << 1) + tr - (bl + (b << 1) + br)) * scale;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + 1.0);

      const idx = (row + x) << 2;
      dst[idx] = ((nx * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      dst[idx + 1] = ((ny * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      dst[idx + 2] = ((invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);

  const normalTex = new THREE.CanvasTexture(outCanvas);
  normalTex.colorSpace = THREE.NoColorSpace;
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.repeat.set(repeatX, repeatY);
  normalTex.anisotropy = 8;
  normalTex.needsUpdate = true;
  return normalTex;
}

export interface OrganicTranslucencyOptions {
  sunWorldDir: THREE.Vector3;
  wrapAmount?: number;
  translucencyStrength?: number;
  tintColor?: THREE.ColorRepresentation;
  innerOcclusionStrength?: number;
  cacheKeySuffix: string;
}

/**
 * Injects physically-inspired thin-petal / foliage subsurface scattering (SSS wrap diffuse +
 * warm backlit sun transmittance + subtle inner-cluster self-occlusion) into MeshStandardMaterial
 * or MeshPhysicalMaterial. Works seamlessly with InstancedMesh and binary alphaTest cutouts
 * in a single opaque pass with zero transparency sorting artifacts.
 */
export function applyOrganicTranslucency(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  options: OrganicTranslucencyOptions,
): void {
  const {
    sunWorldDir,
    wrapAmount = 0.45,
    translucencyStrength = 0.36,
    tintColor = "#fff6e6",
    innerOcclusionStrength = 0.22,
    cacheKeySuffix,
  } = options;

  const tint = new THREE.Color(tintColor);
  const sunVec = sunWorldDir.clone().normalize();

  material.customProgramCacheKey = () => `wedding-organic-sss-${cacheKeySuffix}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSunWorldDir = { value: sunVec };
    shader.uniforms.uSssWrap = { value: wrapAmount };
    shader.uniforms.uSssStrength = { value: translucencyStrength };
    shader.uniforms.uSssTint = { value: tint };
    shader.uniforms.uInnerAoStrength = { value: innerOcclusionStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform vec3 uSunWorldDir;
        varying vec3 vSunViewDir;
        varying float vOrganicRadial;
        `,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        #include <begin_vertex>
        vSunViewDir = normalize( ( viewMatrix * vec4( uSunWorldDir, 0.0 ) ).xyz );
        vOrganicRadial = clamp( length( position ) * 0.85 + position.y * 0.25, 0.0, 1.25 );
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform float uSssWrap;
        uniform float uSssStrength;
        uniform vec3 uSssTint;
        uniform float uInnerAoStrength;
        varying vec3 vSunViewDir;
        varying float vOrganicRadial;
        `,
      )
      .replace(
        "vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;",
        /* glsl */ `
        // Subtle organic self-occlusion inside deep flower/foliage cushion cores
        float organicClusterAo = mix( 1.0 - uInnerAoStrength, 1.0, smoothstep( 0.25, 0.95, vOrganicRadial ) );
        vec3 totalDiffuse = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * organicClusterAo;

        // Thin-petal / blossom leaf subsurface wrap & backlit sun translucency
        vec3 sssSunDir = normalize( vSunViewDir );
        float wrapNdotL = clamp( ( dot( geometryNormal, sssSunDir ) + uSssWrap ) / ( 1.0 + uSssWrap ), 0.0, 1.0 );
        float backTrans = pow( clamp( dot( -geometryViewDir, sssSunDir ), 0.0, 1.0 ), 2.4 );
        float grazingRim = pow( 1.0 - clamp( abs( dot( geometryNormal, geometryViewDir ) ), 0.0, 1.0 ), 2.2 );
        vec3 sssLight = diffuseColor.rgb * uSssTint * ( backTrans * 0.58 + wrapNdotL * 0.24 + grazingRim * 0.18 ) * uSssStrength;
        totalDiffuse += sssLight;
        `,
      );
  };
}

export interface CrystalGlassShaderOptions {
  centerOpacity?: number;
  edgeOpacity?: number;
  fresnelPower?: number;
  edgeTint?: THREE.ColorRepresentation;
  edgeTintStrength?: number;
  cacheKeySuffix: string;
}

/**
 * Injects physically-inspired Fresnel rim refraction contrast into MeshPhysicalMaterial
 * (zero extra transmission render pass!) so clear crystal wine glasses, trumpet vases,
 * and glass turntables show crisp specular/dark refractive edges even over bright ivory linens.
 */
export function applyCrystalGlassShader(
  material: THREE.MeshPhysicalMaterial,
  options: CrystalGlassShaderOptions,
): void {
  const {
    centerOpacity = 0.16,
    edgeOpacity = 0.86,
    fresnelPower = 2.1,
    edgeTint = "#5d7185",
    edgeTintStrength = 0.62,
    cacheKeySuffix,
  } = options;

  const tintCol = new THREE.Color(edgeTint);
  material.customProgramCacheKey = () => `wedding-crystal-glass-${cacheKeySuffix}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCenterOpacity = { value: centerOpacity };
    shader.uniforms.uEdgeOpacity = { value: edgeOpacity };
    shader.uniforms.uFresnelPower = { value: fresnelPower };
    shader.uniforms.uEdgeTint = { value: tintCol };
    shader.uniforms.uEdgeTintStrength = { value: edgeTintStrength };

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform float uCenterOpacity;
        uniform float uEdgeOpacity;
        uniform float uFresnelPower;
        uniform vec3 uEdgeTint;
        uniform float uEdgeTintStrength;
        `,
      )
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        float glassNdotV = clamp( abs( dot( geometryNormal, geometryViewDir ) ), 0.0, 1.0 );
        float glassFresnel = pow( 1.0 - glassNdotV, uFresnelPower );
        diffuseColor.a = clamp( mix( uCenterOpacity, uEdgeOpacity, glassFresnel ), 0.06, 0.96 );
        outgoingLight = mix(
          outgoingLight,
          uEdgeTint * ( 0.45 + length( totalSpecular ) * 0.6 ) + totalSpecular * 0.9,
          glassFresnel * uEdgeTintStrength
        );
        #include <opaque_fragment>
        `,
      );
  };
}

export interface BotanicalWindAndSSSOptions {
  sunWorldDir: THREE.Vector3;
  timeUniform: { value: number };
  /** Shared bough sway amplitude (must match identically between Wood, Canopy, and Leaves so flowers/leaves stay glued to branches!) */
  boughSwayAmp?: number;
  /** Mid-tier cluster breeze wave amplitude (0 for Wood, small for Canopy/Leaves) */
  clusterFlutterAmp?: number;
  /** High-frequency individual petal/leaf tip tremor weighted by uv.y (0 for Wood) */
  tipFlutterAmp?: number;
  /** Enable thin-petal / leaf translucent subsurface scattering (false for opaque bark Wood) */
  enableSSS?: boolean;
  wrapAmount?: number;
  translucencyStrength?: number;
  tintColor?: THREE.ColorRepresentation;
  innerOcclusionStrength?: number;
  /** Optional warm night-mode ground uplight shining softly from tree root upward into trunk & canopy */
  nightUplight?: {
    nightMixUniform: { value: number };
    color?: THREE.ColorRepresentation;
    strength?: number;
    maxHeight?: number;
    radius?: number;
  };
  cacheKeySuffix: string;
}

/**
 * Injects synchronized 3-tier GPU environmental wind animation + physically-inspired
 * translucent petal/leaf subsurface scattering into MeshStandardMaterial.
 * Because Wood, Canopy (3D sculpted blossoms), and Leaves share the EXACT same Tier-1
 * trunk/bough sway displacement function driven by the shared `timeUniform`, flower
 * clusters and leaves remain 100% anchored to swaying branches with zero detachment.
 */
export function applyBotanicalWindAndSSS(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  options: BotanicalWindAndSSSOptions,
): void {
  const {
    sunWorldDir,
    timeUniform,
    boughSwayAmp = 0.055,
    clusterFlutterAmp = 0.0,
    tipFlutterAmp = 0.0,
    enableSSS = false,
    wrapAmount = 0.62,
    translucencyStrength = 0.52,
    tintColor = "#ffebf4",
    innerOcclusionStrength = 0.14,
    nightUplight,
    cacheKeySuffix,
  } = options;

  const tint = new THREE.Color(tintColor);
  const sunVec = sunWorldDir.clone().normalize();
  const hasUplight = Boolean(nightUplight);
  const uplightColor = new THREE.Color(nightUplight?.color ?? "#ffe2ad");
  const uplightStrength = nightUplight?.strength ?? 0.55;
  const uplightMaxHeight = nightUplight?.maxHeight ?? 5.6;
  const uplightRadius = nightUplight?.radius ?? 3.6;

  material.customProgramCacheKey = () =>
    `wedding-botanical-wind-sss-${cacheKeySuffix}${hasUplight ? "-uplight" : ""}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = timeUniform;
    shader.uniforms.uBoughSwayAmp = { value: boughSwayAmp };
    shader.uniforms.uClusterFlutterAmp = { value: clusterFlutterAmp };
    shader.uniforms.uTipFlutterAmp = { value: tipFlutterAmp };
    shader.uniforms.uSunWorldDir = { value: sunVec };
    shader.uniforms.uSssWrap = { value: wrapAmount };
    shader.uniforms.uSssStrength = { value: enableSSS ? translucencyStrength : 0.0 };
    shader.uniforms.uSssTint = { value: tint };
    shader.uniforms.uInnerAoStrength = { value: enableSSS ? innerOcclusionStrength : 0.0 };
    if (nightUplight) {
      shader.uniforms.uNightUplightMix = nightUplight.nightMixUniform;
      shader.uniforms.uUplightColor = { value: uplightColor };
      shader.uniforms.uUplightStrength = { value: uplightStrength };
      shader.uniforms.uUplightMaxH = { value: uplightMaxHeight };
      shader.uniforms.uUplightRadius = { value: uplightRadius };
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform float uWindTime;
        uniform float uBoughSwayAmp;
        uniform float uClusterFlutterAmp;
        uniform float uTipFlutterAmp;
        uniform vec3 uSunWorldDir;
        varying vec3 vSunViewDir;
        varying float vOrganicRadial;
        ${hasUplight ? "varying vec3 vTreeLocalPos;\nvarying vec3 vTreeLocalNorm;" : ""}
        `,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        #include <begin_vertex>
        // Compute per-instance world anchor phase so neighboring trees sway asynchronously in the breeze
        vec3 instOriginW = vec3( 0.0 );
        #ifdef USE_INSTANCING
          instOriginW = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
        #endif
        float treePhase = instOriginW.x * 0.23 + instOriginW.z * 0.19;

        // Tier 1: Shared trunk & bough sway (strictly 0.0 at roots/lower trunk y < 1.25m, smooth cubic ramp upward/outward)
        float hFactor = smoothstep( 1.25, 5.4, position.y );
        float rFactor = smoothstep( 0.35, 3.6, length( position.xz ) );
        float boughWeight = hFactor * ( 0.42 + 0.58 * rFactor );
        float gust = sin( uWindTime * 0.85 + treePhase ) * 0.65 + sin( uWindTime * 1.48 + treePhase * 1.7 + 1.1 ) * 0.35;
        vec3 sharedBoughOffset = vec3(
          gust * uBoughSwayAmp * boughWeight,
          -abs( gust ) * uBoughSwayAmp * 0.16 * boughWeight,
          cos( uWindTime * 0.72 + treePhase * 1.3 ) * uBoughSwayAmp * 0.58 * boughWeight
        );
        transformed += sharedBoughOffset;

        // Tier 2: Branch-cluster organic breeze wave (spatial phase across canopy)
        if ( uClusterFlutterAmp > 0.0 ) {
          float clPhase = position.x * 1.65 + position.z * 1.42 + position.y * 0.85 + treePhase * 2.1;
          float clWave = sin( uWindTime * 2.15 + clPhase ) * 0.6 + cos( uWindTime * 3.1 - clPhase * 0.8 ) * 0.4;
          transformed += vec3( clWave * 0.85, clWave * 0.42, sin( uWindTime * 1.85 + clPhase ) * 0.7 ) * uClusterFlutterAmp * boughWeight;
        }

        // Tier 3: Delicate individual petal & leaf tip micro-tremor weighted by uv.y (0 at base stem -> 1 at petal/leaf tip)
        if ( uTipFlutterAmp > 0.0 ) {
          float tipWeight = smoothstep( 0.12, 0.92, uv.y );
          float microPhase = position.x * 9.5 + position.y * 7.2 + position.z * 8.8 + treePhase * 3.0;
          float tremor = sin( uWindTime * 4.4 + microPhase ) * 0.65 + sin( uWindTime * 6.8 + microPhase * 1.4 ) * 0.35;
          transformed += normal * ( tremor * uTipFlutterAmp * tipWeight * ( 0.45 + 0.55 * hFactor ) );
        }

        vSunViewDir = normalize( ( viewMatrix * vec4( uSunWorldDir, 0.0 ) ).xyz );
        vOrganicRadial = clamp( length( position - vec3( 0.0, 3.55, 0.0 ) ) * 0.42, 0.0, 1.25 );
        ${hasUplight ? "vTreeLocalPos = position;\nvTreeLocalNorm = normal;" : ""}
        `,
      );

    if (enableSSS) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `
          #include <common>
          uniform float uSssWrap;
          uniform float uSssStrength;
          uniform vec3 uSssTint;
          uniform float uInnerAoStrength;
          varying vec3 vSunViewDir;
          varying float vOrganicRadial;
          `,
        )
        .replace(
          "vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;",
          /* glsl */ `
          float organicClusterAo = mix( 1.0 - uInnerAoStrength, 1.0, smoothstep( 0.2, 0.95, vOrganicRadial ) );
          vec3 totalDiffuse = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * organicClusterAo;

          // Translucent thin-petal / spring-leaf subsurface scattering & backlit sun glow
          vec3 sssSunDir = normalize( vSunViewDir );
          float wrapNdotL = clamp( ( dot( geometryNormal, sssSunDir ) + uSssWrap ) / ( 1.0 + uSssWrap ), 0.0, 1.0 );
          float backTrans = pow( clamp( dot( -geometryViewDir, sssSunDir ), 0.0, 1.0 ), 2.2 );
          float grazingRim = pow( 1.0 - clamp( abs( dot( geometryNormal, geometryViewDir ) ), 0.0, 1.0 ), 2.0 );
          vec3 sssLight = diffuseColor.rgb * uSssTint * ( backTrans * 0.6 + wrapNdotL * 0.25 + grazingRim * 0.18 ) * uSssStrength;
          totalDiffuse += sssLight;
          `,
        );
    }

    if (hasUplight) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `
          #include <common>
          uniform float uNightUplightMix;
          uniform vec3 uUplightColor;
          uniform float uUplightStrength;
          uniform float uUplightMaxH;
          uniform float uUplightRadius;
          varying vec3 vTreeLocalPos;
          varying vec3 vTreeLocalNorm;
          `,
        )
        .replace(
          "#include <emissivemap_fragment>",
          /* glsl */ `
          #include <emissivemap_fragment>
          if ( uNightUplightMix > 0.002 ) {
            float upH = clamp( vTreeLocalPos.y / max( uUplightMaxH, 0.5 ), 0.0, 1.0 );
            // Strongest along lower trunk & lower/mid blossom canopy, tapering gently toward crown tips
            float hFalloff = mix( 1.0, 0.24, pow( upH, 0.82 ) ) * smoothstep( -0.15, 0.22, vTreeLocalPos.y );
            float radDist = length( vTreeLocalPos.xz );
            float rFalloff = exp( -pow( radDist / max( uUplightRadius, 0.5 ), 2.0 ) * 0.62 );
            // Underside & inward-facing surfaces catch the ground uplight beam warmest
            vec3 fromLight = normalize( vec3( vTreeLocalPos.x * 0.45, max( vTreeLocalPos.y, 0.25 ), vTreeLocalPos.z * 0.45 ) );
            float undersideCatch = clamp( dot( normalize( vTreeLocalNorm ), -fromLight ) * 0.48 + 0.62, 0.25, 1.0 );
            float upGlow = hFalloff * rFalloff * undersideCatch * uUplightStrength * uNightUplightMix;
            totalEmissiveRadiance += diffuseColor.rgb * uUplightColor * upGlow;
          }
          `,
        );
    }
  };
}
