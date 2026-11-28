"use client";

import * as THREE from "three";
import {
  MOON_WORLD_DIRECTION,
  OCEAN_FOAM_ISLANDS,
  OCEAN_RADIUS,
  PENINSULA_CENTER_Z,
  PENINSULA_HALF_X,
  PENINSULA_HALF_Z,
  WORLD_PANORAMA_CENTER_Z,
} from "@/world/waterfront/coastalLayout";
import { getCoastalTerrainTextures } from "@/world/waterfront/coastalTerrainTextures";

/**
 * Physical Gerstner/Trochoidal + GGX Photorealistic Ha Long Emerald-Turquoise Ocean Shader:
 * - Subtle vertex swell displacement near the promenade
 * - 6 analytical multi-directional steepened Gerstner-profile waves + micro wind capillary chop
 * - Synchronized Rayleigh sky & sunlit cumulus cloud reflection
 * - Translucent Ha Long emerald-jade shallows with sunlit seabed caustics along seawall & karst bases
 * - GGX microfacet sun/moon glitter + backlit wave-crest subsurface scattering
 * - Organic lacy cellular shoreline foam hugging the seawall & 8 hero foreground karst sea towers
 */
const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying float vRadialDist;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float rDist = length(wp.xz - vec2(0.0, ${WORLD_PANORAMA_CENTER_Z.toFixed(1)}));
    float swellFade = 1.0 - smoothstep(130.0, 275.0, rDist);
    float swell = sin(wp.x * 0.085 + wp.z * 0.062 + uTime * 1.15) * 0.095
                + cos(wp.x * 0.052 - wp.z * 0.110 + uTime * 0.92) * 0.075;
    wp.y += swell * swellFade;

    vWorldPos = wp.xyz;
    vRadialDist = rDist;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightMix;
  uniform float uDetailLevel;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform vec4 uIslands[8]; // x, z, radius, pad

  varying vec3 vWorldPos;
  varying float vRadialDist;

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

  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * noise2(p);
      p = m * p * 2.05;
      a *= 0.5;
    }
    return v;
  }

  float peninsulaBoxSdf(vec2 p) {
    vec2 q = abs(p - vec2(0.0, ${PENINSULA_CENTER_Z.toFixed(2)}))
           - vec2(${(PENINSULA_HALF_X + 0.45).toFixed(2)}, ${(PENINSULA_HALF_Z + 0.45).toFixed(2)});
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  }

  vec3 trochoidalWave(vec2 p, vec2 dir, float freq, float amp, float speed, float sharpness, float t) {
    float phase = dot(p, dir) * freq + t * speed;
    float s = sin(phase);
    float c = cos(phase);
    float u = s * 0.5 + 0.5;
    float h = pow(max(u, 0.0001), sharpness) * amp;
    float dh = sharpness * pow(max(u, 0.0001), sharpness - 1.0) * 0.5 * c * amp * freq;
    return vec3(h, dir.x * dh, dir.y * dh);
  }

  float ggxDistribution(float NdotH, float alpha) {
    float a2 = alpha * alpha;
    float d = (NdotH * NdotH) * (a2 - 1.0) + 1.0;
    return a2 / (3.14159265 * max(d * d, 0.0001));
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float t = uTime;
    vec3 camToPos = vWorldPos - cameraPosition;
    float viewDist = length(camToPos);
    vec3 V = -camToPos / max(viewDist, 0.001);

    float nearDetail = 1.0 - smoothstep(14.0, 125.0, viewDist);
    float midDetail  = 1.0 - smoothstep(40.0, 225.0, viewDist);

    // 1. Multi-directional Gerstner / Trochoidal Ocean Swell Spectrum
    vec3 wSum = vec3(0.0);
    wSum += trochoidalWave(p, normalize(vec2( 0.84,  0.54)), 0.16, 0.34, 1.32, 1.85, t);
    wSum += trochoidalWave(p, normalize(vec2(-0.52,  0.85)), 0.24, 0.23, 1.58, 1.95, t);
    wSum += trochoidalWave(p, normalize(vec2( 0.26, -0.96)), 0.37, 0.15, 1.92, 2.05, t) * (0.35 + 0.65 * midDetail);

    if (uDetailLevel > 0.5 && midDetail > 0.04) {
      wSum += trochoidalWave(p, normalize(vec2(-0.91, -0.41)), 0.58, 0.088, 2.35, 2.1, t) * midDetail;
      wSum += trochoidalWave(p, normalize(vec2( 0.66, -0.75)), 0.96, 0.046, 2.85, 2.0, t) * nearDetail;
      wSum += trochoidalWave(p, normalize(vec2(-0.28,  0.96)), 1.55, 0.024, 3.40, 1.85, t) * nearDetail;
    }

    vec2 chopGrad = vec2(0.0);
    if (nearDetail > 0.02) {
      float eps = 0.14;
      vec2 cp1 = p * 1.45 + vec2(t * 0.62, -t * 0.44);
      vec2 cp2 = mat2(0.8, 0.6, -0.6, 0.8) * (p * 3.15) + vec2(-t * 0.88, t * 0.71);
      float c0 = noise2(cp1) * 0.62 + noise2(cp2) * 0.38;
      float cx = noise2(cp1 + vec2(eps, 0.0)) * 0.62 + noise2(cp2 + vec2(eps * 1.8, 0.0)) * 0.38;
      float cz = noise2(cp1 + vec2(0.0, eps)) * 0.62 + noise2(cp2 + vec2(0.0, eps * 1.8)) * 0.38;
      chopGrad = vec2((cx - c0) / eps, (cz - c0) / eps) * 0.115 * nearDetail;
    }

    float normalFade = mix(0.28, 1.0, 1.0 - smoothstep(25.0, 235.0, viewDist));
    vec2 totalGrad = (wSum.yz + chopGrad) * normalFade;
    vec3 N = normalize(vec3(-totalGrad.x, 1.0, -totalGrad.y));

    float NdotV = max(dot(N, V), 0.004);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 4.4);
    fresnel = clamp(fresnel * 0.76 + 0.03, 0.03, 0.82);

    float shorePeninsula = peninsulaBoxSdf(p);
    float shoreDist = shorePeninsula;
    for (int i = 0; i < 8; i++) {
      vec4 isl = uIslands[i];
      float dIsl = length(p - isl.xy) - isl.z;
      shoreDist = min(shoreDist, dIsl);
    }
    float dPos = max(shoreDist, 0.0);

    // 2. Iconic Ha Long Bay Jade-Emerald -> Teal-Azure Optical Water Palette (Ref 3!)
    float shallowFactor = exp(-dPos * 0.065);
    float deepFactor = smoothstep(22.0, 130.0, dPos);

    vec3 dayShallow = vec3(0.055, 0.58, 0.54); // luminous Ha Long jade-emerald
    vec3 dayMid     = vec3(0.028, 0.40, 0.54); // vibrant tropical teal-cerulean
    vec3 dayDeep    = vec3(0.015, 0.21, 0.42); // deep bay azure
    vec3 dayBody    = mix(dayMid, dayDeep, deepFactor);
    dayBody = mix(dayBody, dayShallow, shallowFactor * 0.84);

    if (dPos < 20.0 && uNightMix < 0.85 && nearDetail > 0.05) {
      vec2 caustUv1 = p * 0.55 + N.xz * 1.15 + vec2(t * 0.22, -t * 0.17);
      vec2 caustUv2 = mat2(0.8, 0.6, -0.6, 0.8) * (p * 0.72) - N.xz * 0.95 + vec2(-t * 0.19, t * 0.24);
      float c1 = noise2(caustUv1);
      float c2 = noise2(caustUv2);
      float causticNet = pow(clamp(1.0 - abs(c1 - c2) * 2.5, 0.0, 1.0), 4.5);
      float caustVis = exp(-dPos * 0.13) * NdotV * (1.0 - uNightMix) * nearDetail;
      dayBody += vec3(0.18, 0.62, 0.56) * causticNet * caustVis * 0.72;
    }

    vec3 nightShallow = vec3(0.016, 0.072, 0.142);
    vec3 nightDeep    = vec3(0.007, 0.025, 0.076);
    vec3 nightBody    = mix(nightDeep, nightShallow, shallowFactor * 0.78);
    vec3 waterBody    = mix(dayBody, nightBody, uNightMix);

    float crestHeight = clamp((wSum.x - 0.18) * 2.2, 0.0, 1.0);
    float sssForward = pow(max(dot(V, normalize(-uSunDir + N * 0.35)), 0.0), 3.0);
    float sssAmbient = clamp(dot(N, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    waterBody += vec3(0.03, 0.40, 0.38) * crestHeight * (sssForward * 0.65 + sssAmbient * 0.35) * (1.0 - uNightMix) * (0.42 + shallowFactor * 0.45);

    // 3. Synchronized Physical Sky & Sunlit Cumulus Cloud Reflection
    vec3 R = reflect(-V, N);
    R.y = max(R.y, 0.01);
    float rUp = clamp(R.y, 0.0, 1.0);

    vec3 dayHorizon = vec3(0.735, 0.875, 0.985);
    vec3 dayLower   = vec3(0.435, 0.725, 0.975);
    vec3 dayUpper   = vec3(0.175, 0.505, 0.905);
    vec3 dayRefl = mix(dayHorizon, dayLower, smoothstep(0.0, 0.16, rUp));
    dayRefl = mix(dayRefl, dayUpper, smoothstep(0.14, 0.58, rUp));

    vec2 reflCloudUv = (R.xz / (rUp + 0.24)) * 0.58 + vec2(t * 0.012, t * 0.005);
    float rCloud = fbm2(reflCloudUv);
    float rCloudMask = smoothstep(0.47, 0.78, rCloud) * smoothstep(0.02, 0.24, rUp) * (1.0 - rUp * 0.35);
    vec3 reflCloudCol = mix(vec3(0.78, 0.86, 0.95), vec3(1.0, 0.995, 0.98), smoothstep(0.54, 0.80, rCloud));
    dayRefl = mix(dayRefl, reflCloudCol, rCloudMask * 0.58);

    vec3 nightHorizon = vec3(0.062, 0.125, 0.255);
    vec3 nightUpper   = vec3(0.022, 0.055, 0.145);
    vec3 nightRefl = mix(nightHorizon, nightUpper, smoothstep(0.0, 0.45, rUp));
    vec3 skyRefl = mix(dayRefl, nightRefl, uNightMix);

    vec3 color = mix(waterBody, skyRefl, fresnel);

    // 4. Photographic GGX Microfacet Sun Glint & Silver Moonpath
    float distRoughBoost = smoothstep(45.0, 260.0, viewDist) * 0.085;
    float dayWeight = 1.0 - uNightMix;
    if (dayWeight > 0.005) {
      vec3 Hsun = normalize(uSunDir + V);
      float NdotH = max(dot(N, Hsun), 0.0);
      float sparkle = ggxDistribution(NdotH, 0.026 + distRoughBoost) * 0.032;
      float broadGlint = ggxDistribution(NdotH, 0.115 + distRoughBoost) * 0.048;
      color += vec3(1.0, 0.96, 0.85) * min(sparkle + broadGlint, 3.2) * dayWeight * (0.45 + 0.55 * fresnel);
    }

    if (uNightMix > 0.005) {
      vec3 Hmoon = normalize(uMoonDir + V);
      float NdotHm = max(dot(N, Hmoon), 0.0);
      float moonSparkle = ggxDistribution(NdotHm, 0.032 + distRoughBoost) * 0.024;
      float moonBroad   = ggxDistribution(NdotHm, 0.13 + distRoughBoost) * 0.032;
      color += vec3(0.76, 0.88, 1.0) * min(moonSparkle + moonBroad, 2.2) * uNightMix;

      float lampShimmer = exp(-max(shorePeninsula, 0.0) * 0.09)
                        * (0.62 + 0.38 * sin(p.x * 0.52 + p.y * 0.46 + t * 1.65));
      float waveFacet = smoothstep(0.0, 0.18, abs(N.x) + abs(N.z));
      color += vec3(1.0, 0.76, 0.38) * lampShimmer * (0.14 + waveFacet * 0.24) * uNightMix;
    }

    // 5. Organic Lacy Cellular Shoreline Foam & Subtle Whitecaps
    float foamFadeDist = 1.0 - smoothstep(145.0, 240.0, viewDist);
    float foamMask = 0.0;
    if (shoreDist > -1.0 && shoreDist < 11.5 && foamFadeDist > 0.01) {
      float f1 = noise2(p * 0.65 + vec2(t * 0.24, -t * 0.19));
      float f2 = noise2(p * 1.85 - vec2(t * 0.42, t * 0.35));
      float f3 = noise2(p * 4.20 + vec2(t * 0.55, t * 0.48));
      float lace = smoothstep(0.32, 0.78, f1 * 0.45 + f2 * 0.35 + f3 * 0.20);
      float webHoles = smoothstep(0.24, 0.58, abs(f2 - f3) * 1.9 + 0.18);
      float cellular = lace * webHoles;

      float surge = sin(dPos * 1.25 - t * 1.75 + f1 * 3.4) * 0.5 + 0.5;
      float washWave = smoothstep(0.64, 0.95, surge) * smoothstep(9.0, 0.4, dPos) * cellular;
      float edgeCling = smoothstep(2.6, 0.0, dPos) * smoothstep(0.22, 0.70, f1 * 0.55 + f2 * 0.45);
      foamMask = clamp((edgeCling * 0.82 + washWave * 0.66) * foamFadeDist, 0.0, 0.88);
    }

    if (dPos > 14.0 && nearDetail > 0.05) {
      float capNoise = noise2(p * 1.45 + vec2(t * 0.32, -t * 0.28));
      float whitecap = smoothstep(0.66, 0.92, crestHeight) * smoothstep(0.56, 0.86, capNoise) * nearDetail * 0.42;
      foamMask = max(foamMask, whitecap);
    }

    vec3 foamCol = mix(vec3(0.95, 0.985, 1.0), vec3(0.32, 0.44, 0.62), uNightMix);
    color = mix(color, foamCol, foamMask);

    // 6. Seamless Photographic Horizon Blend
    vec3 horizonCol = mix(dayHorizon, nightHorizon, uNightMix);
    float radialFade = smoothstep(${(OCEAN_RADIUS * 0.66).toFixed(1)}, ${(OCEAN_RADIUS * 0.975).toFixed(1)}, vRadialDist);
    float distFade   = smoothstep(200.0, 355.0, viewDist);
    float horizonMix = clamp(max(radialFade, distFade * 0.85), 0.0, 1.0);
    color = mix(color, horizonCol, horizonMix);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createCoastalOceanMaterial(
  sunWorldDir: THREE.Vector3,
  qualityTier: "high" | "balanced",
): THREE.ShaderMaterial {
  const islandUniforms = Array.from({ length: 8 }, (_, idx) => {
    const isl = OCEAN_FOAM_ISLANDS[idx];
    return isl
      ? new THREE.Vector4(isl.x, isl.z, isl.scaleXZ * 0.92, 0)
      : new THREE.Vector4(9999, 9999, 1, 0);
  });

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNightMix: { value: 0 },
      uDetailLevel: { value: qualityTier === "high" ? 1.0 : 0.0 },
      uSunDir: { value: sunWorldDir.clone().normalize() },
      uMoonDir: { value: MOON_WORLD_DIRECTION.clone() },
      uIslands: { value: islandUniforms },
    },
    vertexShader: OCEAN_VERTEX_SHADER,
    fragmentShader: OCEAN_FRAGMENT_SHADER,
    transparent: false,
    depthWrite: true,
  });
}

/**
 * Photorealistic Distant Tropical Green Mountain Range Shader (Son Tra Peninsula style):
 * - Dual-scale rotated rainforest canopy albedo + normal relief (zero tiling!)
 * - Sunlit emerald-olive ridge crests contrasting naturally with cool pine-jade valley gullies
 * - Subtle warm coastal sand/stone waterline skirt hugging the sea edge
 * - Soft coastal aerial perspective that keeps distant ranges clearly lush green while blending
 *   smoothly into the blue horizon (day) and deep twilight bay silhouette (night)
 */
const GREEN_MOUNTAIN_VERTEX_SHADER = /* glsl */ `
  attribute float aValleyAo;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vValleyAo;

  void main() {
    vValleyAo = aValleyAo;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GREEN_MOUNTAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uNightMix;
  uniform float uHazeStart;
  uniform float uHazeEnd;
  uniform float uHazeMax;
  uniform vec3 uSunDir;
  uniform sampler2D uForestAlbedo;
  uniform sampler2D uForestNormal;
  uniform sampler2D uRockSandMap;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vValleyAo;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 19.19);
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
    vec3 geomN = normalize(vWorldNormal);
    float viewDist = length(vWorldPos - cameraPosition);
    float elevAboveSea = vWorldPos.y - (-3.65);

    // 1. Multi-scale lush tropical forest canopy sampling (eliminates texture repetition!)
    vec2 fUvA = vWorldPos.xz * 0.028;
    vec2 fUvB = mat2(0.80, 0.60, -0.60, 0.80) * (vWorldPos.xz * 0.064);
    vec3 canopyA = texture2D(uForestAlbedo, fUvA).rgb;
    vec3 canopyB = texture2D(uForestAlbedo, fUvB).rgb;
    vec3 forestAlbedo = mix(canopyA, canopyB, 0.45);

    // Rich natural tonal variation across mountain ridges: sunlit olive-green crests vs deep emerald valleys
    float macroPatch = noise2(vWorldPos.xz * 0.018);
    vec3 ridgeLush   = vec3(0.26, 0.49, 0.21);
    vec3 valleyDeep  = vec3(0.11, 0.30, 0.16);
    vec3 tint = mix(valleyDeep, ridgeLush, clamp(macroPatch * 0.55 + vValleyAo * 0.45, 0.0, 1.0));
    forestAlbedo = mix(forestAlbedo * 1.08, tint * 1.35, 0.38);

    // Unpack rainforest canopy normal map for crisp 3D leafy crown relief
    vec3 fNormA = texture2D(uForestNormal, fUvA).xyz * 2.0 - 1.0;
    vec3 fNormB = texture2D(uForestNormal, fUvB).xyz * 2.0 - 1.0;
    vec3 fNorm  = normalize(fNormA * 0.65 + fNormB * 0.35);
    float detailFade = 1.0 - smoothstep(190.0, 325.0, viewDist);
    vec3 N = normalize(geomN + vec3(fNorm.x, 0.0, fNorm.y) * 0.46 * detailFade);

    // 2. Subtle warm coastal sand & shoreline rock fringe right at water level (elev < 1.8m)
    vec3 shoreTex = texture2D(uRockSandMap, vWorldPos.xz * 0.055).rgb;
    float shoreMask = (1.0 - smoothstep(0.35, 2.15, elevAboveSea)) * smoothstep(0.35, 0.85, geomN.y);
    float wetEdge = 1.0 - smoothstep(-0.1, 0.55, elevAboveSea);
    vec3 albedo = mix(forestAlbedo, shoreTex * vec3(0.95, 0.90, 0.78), shoreMask * 0.72);
    albedo *= mix(1.0, 0.62, wetEdge);

    // 3. Natural Sunlit Coastal Mountain Lighting + Soft Valley AO
    float ndl = max(dot(N, uSunDir), 0.0);
    float macroNdl = max(dot(geomN, uSunDir), 0.0);
    float hemi = N.y * 0.5 + 0.5;
    float ao = mix(0.68, 1.06, clamp(vValleyAo, 0.0, 1.0));

    vec3 sunLight = vec3(1.18, 1.13, 0.98) * (ndl * 0.68 + macroNdl * 0.32);
    vec3 skyFill  = mix(vec3(0.24, 0.36, 0.46), vec3(0.56, 0.74, 0.88), hemi) * 0.54;
    vec3 dayCol   = albedo * (sunLight + skyFill) * ao;

    vec3 nightCol = albedo * vec3(0.065, 0.135, 0.22) * (0.42 + hemi * 0.58) * ao;
    vec3 col = mix(dayCol, nightCol, uNightMix);

    // 4. Gentle Coastal Aerial Perspective (preserves lush green readability at 230m-280m!)
    float distHaze = smoothstep(uHazeStart, uHazeEnd, viewDist) * uHazeMax;
    float baseMist = exp(-max(elevAboveSea, 0.0) * 0.11) * smoothstep(170.0, 290.0, viewDist) * 0.26;
    float hazeAmt  = clamp(max(distHaze, baseMist), 0.0, 0.72);

    vec3 dayHaze   = vec3(0.60, 0.82, 0.95);
    vec3 nightHaze = vec3(0.062, 0.125, 0.255);
    col = mix(col, mix(dayHaze, nightHaze, uNightMix), hazeAmt);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createGreenMountainMaterial(
  sunWorldDir: THREE.Vector3,
  options?: {
    hazeStart?: number;
    hazeEnd?: number;
    hazeMax?: number;
  },
): THREE.ShaderMaterial {
  const { forestAlbedoMap, forestNormalMap, rockSandMap } = getCoastalTerrainTextures();

  return new THREE.ShaderMaterial({
    uniforms: {
      uNightMix: { value: 0 },
      uHazeStart: { value: options?.hazeStart ?? 165 },
      uHazeEnd: { value: options?.hazeEnd ?? 340 },
      uHazeMax: { value: options?.hazeMax ?? 0.56 },
      uSunDir: { value: sunWorldDir.clone().normalize() },
      uForestAlbedo: { value: forestAlbedoMap },
      uForestNormal: { value: forestNormalMap },
      uRockSandMap: { value: rockSandMap },
    },
    vertexShader: GREEN_MOUNTAIN_VERTEX_SHADER,
    fragmentShader: GREEN_MOUNTAIN_FRAGMENT_SHADER,
    transparent: false,
    depthWrite: true,
  });
}
