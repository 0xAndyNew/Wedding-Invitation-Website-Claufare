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

  const width = 512;
  const height = 256;
  const data = new Uint16Array(width * height * 4);
  const sun = sunWorldDir.clone().normalize();
  const dir = new THREE.Vector3();

  // Warm chandelier & skylight reflection lobes in upper-mid hemisphere so indoor gold/silver/glass sparkle
  const warmAccents: [number, number, number, number][] = [
    [0.0, 0.78, 0.62, 1.35],
    [-0.55, 0.65, 0.52, 1.1],
    [0.55, 0.65, 0.52, 1.1],
    [0.0, 0.72, -0.69, 1.3],
    [-0.62, 0.6, -0.5, 1.05],
    [0.62, 0.6, -0.5, 1.05],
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

        // Subtle warm architectural chandelier specular lobes
        for (let k = 0; k < warmAccents.length; k++) {
          const [ax, ay, az, strength] = warmAccents[k];
          const len = Math.hypot(ax, ay, az) || 1;
          const d = Math.max(0, (dir.x * ax + dir.y * ay + dir.z * az) / len);
          if (d > 0.88) {
            const spec = Math.pow((d - 0.88) / 0.12, 4) * strength;
            r += spec * 1.0;
            g += spec * 0.86;
            b += spec * 0.62;
          }
        }
      } else {
        // Below horizon: Warm Calacatta marble & French limestone bounce so undersides have rich warm fill
        const down = Math.min(1, -dir.y * 2.8);
        const sDown = down * down * (3 - 2 * down);
        // Horizon bounce [0.62, 0.72, 0.84] -> Warm marble/stone floor bounce [0.34, 0.33, 0.32]
        r = 0.62 + (0.34 - 0.62) * sDown;
        g = 0.72 + (0.33 - 0.72) * sDown;
        b = 0.84 + (0.32 - 0.84) * sDown;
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

  const sampleH = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      // Canvas Y points down whereas OpenGL UV V points up -> invert dY for +Y normal map
      const dY = tl + 2 * t + tr - (bl + 2 * b + br);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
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
