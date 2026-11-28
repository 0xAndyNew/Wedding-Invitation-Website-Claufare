"use client";

import * as THREE from "three";
import {
  COASTAL_ISLANDS,
  MOON_WORLD_DIRECTION,
  OCEAN_RADIUS,
  PENINSULA_CENTER_Z,
  PENINSULA_HALF_X,
  PENINSULA_HALF_Z,
  WORLD_PANORAMA_CENTER_Z,
} from "@/world/waterfront/coastalLayout";

/**
 * Physical Gerstner/Trochoidal + GGX Photorealistic Ocean Shader:
 * - Subtle vertex swell displacement near the promenade
 * - 6 analytical multi-directional steepened Gerstner-profile ocean waves + 3-octave wind capillary chop
 * - Analytical distance roughness/normal anti-aliasing (zero horizon grain!)
 * - Synchronized Rayleigh sky & volumetric cloud reflection
 * - Translucent emerald-turquoise shallows with animated sunlit caustics along the granite seawall
 * - Physically-based GGX microfacet sun/moon glitter + backlit wave-crest subsurface scattering
 * - Organic lacy cellular shoreline foam & subtle deep-water whitecaps
 */
const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying float vRadialDist;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float rDist = length(wp.xz - vec2(0.0, ${WORLD_PANORAMA_CENTER_Z.toFixed(1)}));
    // Gentle physical sea swell displacement (smoothly damped toward far horizon)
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
  uniform float uDetailLevel; // 1.0 = high, 0.0 = balanced
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform vec4 uIslands[6];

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

  // Signed distance from the royal peninsula granite seawall
  float peninsulaBoxSdf(vec2 p) {
    vec2 q = abs(p - vec2(0.0, ${PENINSULA_CENTER_Z.toFixed(2)}))
           - vec2(${(PENINSULA_HALF_X + 0.45).toFixed(2)}, ${(PENINSULA_HALF_Z + 0.45).toFixed(2)});
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  }

  // Single steepened Trochoidal / Gerstner wave returning (height, dH/dx, dH/dz) analytically!
  vec3 trochoidalWave(vec2 p, vec2 dir, float freq, float amp, float speed, float sharpness, float t) {
    float phase = dot(p, dir) * freq + t * speed;
    float s = sin(phase);
    float c = cos(phase);
    float u = s * 0.5 + 0.5;
    float h = pow(max(u, 0.0001), sharpness) * amp;
    // Exact derivative: d/dphase [ ((sin+1)/2)^k ] = k * ((sin+1)/2)^(k-1) * 0.5 * cos
    float dh = sharpness * pow(max(u, 0.0001), sharpness - 1.0) * 0.5 * c * amp * freq;
    return vec3(h, dir.x * dh, dir.y * dh);
  }

  // GGX Microfacet Normal Distribution Function for photographic sparkling sunlight on waves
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

    // Distance-based frequency attenuation (eliminates horizon noise while keeping railing close-ups ultra crisp!)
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

    // Fine wind-driven capillary ripples (gives water real crystalline sparkle when standing at the railing!)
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
    // Physically accurate water Fresnel (F0 = 0.02) — clear looking down over railing, mirror-sky toward horizon!
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 4.4);
    fresnel = clamp(fresnel * 0.82 + 0.03, 0.03, 0.86);

    // Distance to nearest shoreline (granite seawall + 6 coastal islands)
    float shorePeninsula = peninsulaBoxSdf(p);
    float shoreDist = shorePeninsula;
    for (int i = 0; i < 6; i++) {
      vec4 isl = uIslands[i];
      float dIsl = length(p - isl.xy) - isl.z;
      shoreDist = min(shoreDist, dIsl);
    }
    float dPos = max(shoreDist, 0.0);

    // 2. Physical Optical Absorption & Shallow Seabed Caustics near the Seawall
    float shallowFactor = exp(-dPos * 0.085);
    float deepFactor = smoothstep(14.0, 105.0, dPos);

    vec3 dayShallow = vec3(0.09, 0.56, 0.66); // crystal turquoise over limestone shelf
    vec3 dayMid     = vec3(0.032, 0.27, 0.52); // rich Mediterranean azure
    vec3 dayDeep    = vec3(0.014, 0.14, 0.36); // deep cobalt ocean
    vec3 dayBody    = mix(dayMid, dayDeep, deepFactor);
    dayBody = mix(dayBody, dayShallow, shallowFactor * 0.88);

    // Animated sunlit seabed caustics visible when looking down near the granite seawall!
    if (dPos < 18.0 && uNightMix < 0.85 && nearDetail > 0.05) {
      vec2 caustUv1 = p * 0.55 + N.xz * 1.15 + vec2(t * 0.22, -t * 0.17);
      vec2 caustUv2 = mat2(0.8, 0.6, -0.6, 0.8) * (p * 0.72) - N.xz * 0.95 + vec2(-t * 0.19, t * 0.24);
      float c1 = noise2(caustUv1);
      float c2 = noise2(caustUv2);
      float causticNet = pow(clamp(1.0 - abs(c1 - c2) * 2.5, 0.0, 1.0), 4.5);
      float caustVis = exp(-dPos * 0.14) * NdotV * (1.0 - uNightMix) * nearDetail;
      dayBody += vec3(0.22, 0.58, 0.60) * causticNet * caustVis * 0.75;
    }

    vec3 nightShallow = vec3(0.018, 0.072, 0.145);
    vec3 nightDeep    = vec3(0.007, 0.025, 0.076);
    vec3 nightBody    = mix(nightDeep, nightShallow, shallowFactor * 0.78);
    vec3 waterBody    = mix(dayBody, nightBody, uNightMix);

    // Backlit emerald-turquoise Subsurface Scattering (SSS) through thin sunlit wave crests
    float crestHeight = clamp((wSum.x - 0.18) * 2.2, 0.0, 1.0);
    float sssForward = pow(max(dot(V, normalize(-uSunDir + N * 0.35)), 0.0), 3.0);
    float sssAmbient = clamp(dot(N, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    waterBody += vec3(0.04, 0.36, 0.42) * crestHeight * (sssForward * 0.65 + sssAmbient * 0.35) * (1.0 - uNightMix) * (0.42 + shallowFactor * 0.45);

    // 3. Synchronized Physical Sky & Volumetric Cloud Reflection on Rippling Waves
    vec3 R = reflect(-V, N);
    R.y = max(R.y, 0.01);
    float rUp = clamp(R.y, 0.0, 1.0);

    vec3 dayHorizon = vec3(0.735, 0.875, 0.985);
    vec3 dayLower   = vec3(0.435, 0.725, 0.975);
    vec3 dayUpper   = vec3(0.175, 0.505, 0.905);
    vec3 dayRefl = mix(dayHorizon, dayLower, smoothstep(0.0, 0.16, rUp));
    dayRefl = mix(dayRefl, dayUpper, smoothstep(0.14, 0.58, rUp));

    // Reflect drifting Mediterranean cumulus clouds across the wave surface
    vec2 reflCloudUv = (R.xz / (rUp + 0.24)) * 0.58 + vec2(t * 0.012, t * 0.005);
    float rCloud = fbm2(reflCloudUv);
    float rCloudMask = smoothstep(0.48, 0.80, rCloud) * smoothstep(0.02, 0.24, rUp) * (1.0 - rUp * 0.35);
    vec3 reflCloudCol = mix(vec3(0.76, 0.85, 0.95), vec3(1.0, 0.99, 0.96), smoothstep(0.55, 0.82, rCloud));
    dayRefl = mix(dayRefl, reflCloudCol, rCloudMask * 0.55);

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

      // Warm golden promenade lamp shimmer dancing on dark water beside the seawall
      float lampShimmer = exp(-max(shorePeninsula, 0.0) * 0.09)
                        * (0.62 + 0.38 * sin(p.x * 0.52 + p.y * 0.46 + t * 1.65));
      float waveFacet = smoothstep(0.0, 0.18, abs(N.x) + abs(N.z));
      color += vec3(1.0, 0.76, 0.38) * lampShimmer * (0.14 + waveFacet * 0.24) * uNightMix;
    }

    // 5. Organic Lacy Cellular Shoreline Foam & Breaking Wave Wash + Subtle Ocean Whitecaps
    float foamFadeDist = 1.0 - smoothstep(135.0, 230.0, viewDist);
    float foamMask = 0.0;
    if (shoreDist > -1.0 && shoreDist < 11.5 && foamFadeDist > 0.01) {
      float f1 = noise2(p * 0.65 + vec2(t * 0.24, -t * 0.19));
      float f2 = noise2(p * 1.85 - vec2(t * 0.42, t * 0.35));
      float f3 = noise2(p * 4.20 + vec2(t * 0.55, t * 0.48));
      // Lacy webbed sea-foam pattern (not solid painted white!)
      float lace = smoothstep(0.32, 0.78, f1 * 0.45 + f2 * 0.35 + f3 * 0.20);
      float webHoles = smoothstep(0.24, 0.58, abs(f2 - f3) * 1.9 + 0.18);
      float cellular = lace * webHoles;

      // Rhythmic surging wave wash hugging the granite seawall & coastal rocks
      float surge = sin(dPos * 1.25 - t * 1.75 + f1 * 3.4) * 0.5 + 0.5;
      float washWave = smoothstep(0.64, 0.95, surge) * smoothstep(9.5, 0.4, dPos) * cellular;
      float edgeCling = smoothstep(2.6, 0.0, dPos) * smoothstep(0.22, 0.70, f1 * 0.55 + f2 * 0.45);
      foamMask = clamp((edgeCling * 0.82 + washWave * 0.68) * foamFadeDist, 0.0, 0.88);
    }

    // Subtle wind-blown whitecap flecks on the highest open-sea swells
    if (dPos > 14.0 && nearDetail > 0.05) {
      float capNoise = noise2(p * 1.45 + vec2(t * 0.32, -t * 0.28));
      float whitecap = smoothstep(0.66, 0.92, crestHeight) * smoothstep(0.56, 0.86, capNoise) * nearDetail * 0.42;
      foamMask = max(foamMask, whitecap);
    }

    vec3 foamCol = mix(vec3(0.95, 0.985, 1.0), vec3(0.32, 0.44, 0.62), uNightMix);
    color = mix(color, foamCol, foamMask);

    // 6. Seamless Photographic Horizon Blend (100% matched to SkyAndCloudsRig!)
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
  const islandUniforms = COASTAL_ISLANDS.map(
    (isl) => new THREE.Vector4(isl.x, isl.z, (isl.radiusX + isl.radiusZ) * 0.48, 0),
  );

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
 * Photorealistic Eroded Coastal Cliff, Forested Island & Alpine Mountain Shader:
 * - World-space procedural detail normal perturbation (craggy limestone strata on cliffs + textured forest canopies)
 * - Wet dark glossy tide-zone band right at sea level (-3.65m .. -2.7m)
 * - Layered coastal valley mist & aerial perspective separating 3 mountain ranges naturally
 * - Organic twinkling coastal harbor village clusters along mainland foothills in night mode
 */
const COASTAL_LAND_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aColor;
  varying vec3 vColor;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vColor = aColor;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const COASTAL_LAND_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightMix;
  uniform float uHazeStart;
  uniform float uHazeEnd;
  uniform float uHazeMax;
  uniform float uEnableTownLights;
  uniform float uDetailStrength;
  uniform vec3 uSunDir;

  varying vec3 vColor;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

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

  float terrainDetailFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = m * p * 2.12;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 geomN = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float viewDist = length(vWorldPos - cameraPosition);
    float elevAboveSea = vWorldPos.y - (-3.65);

    // 1. Procedural World-Space Micro-Relief Normal Perturbation (breaks smooth polygon surfaces into craggy rock & forest!)
    float slope = clamp(1.0 - geomN.y, 0.0, 1.0);
    float rockMask = smoothstep(0.24, 0.62, slope);

    vec2 rockUv = vec2(vWorldPos.x * 0.14 + vWorldPos.z * 0.14, vWorldPos.y * 0.42);
    vec2 forestUv = vWorldPos.xz * 0.24;

    float dRock = terrainDetailFbm(rockUv);
    float dForest = terrainDetailFbm(forestUv);
    float dMix = mix(dForest, dRock, rockMask);

    // Perturb shading normal using hardware derivatives (crisp strata & canopy micro-shadows!)
    vec3 dPosX = dFdx(vWorldPos);
    vec3 dPosY = dFdy(vWorldPos);
    float dValX = dFdx(dMix);
    float dValY = dFdy(dMix);
    vec3 surfGrad = normalize(cross(dPosX, dPosY) + vec3(0.0001));
    vec3 bumpVec = (dPosX * dValX + dPosY * dValY) * (1.8 + rockMask * 1.4) * uDetailStrength;
    float distBumpFade = 1.0 - smoothstep(140.0, 290.0, viewDist);
    vec3 N = normalize(geomN - clamp(bumpVec, vec3(-0.45), vec3(0.45)) * distBumpFade);
    // Guard against degenerate derivative flips
    if (dot(N, geomN) < 0.25) N = geomN;

    // 2. Natural Multi-Biome Albedo: Mediterranean Limestone Cliffs + Stratified Scrub + Deep Pine Forest
    float strata = sin(vWorldPos.y * 1.85 + dRock * 4.2) * 0.5 + 0.5;
    vec3 cliffWarm = vec3(0.72, 0.67, 0.58) * (0.82 + strata * 0.24);
    vec3 cliffGrey = vec3(0.54, 0.53, 0.50) * (0.85 + dRock * 0.28);
    vec3 cliffCol = mix(cliffWarm, cliffGrey, smoothstep(4.0, 28.0, elevAboveSea) * 0.65);

    // Dappled Mediterranean olive/pine/cypress foliage variation
    float treeClump = noise2(vWorldPos.xz * 0.48 + vec2(3.2, -1.9));
    vec3 forestBase = vColor * (0.76 + dForest * 0.30 + treeClump * 0.14);
    vec3 albedo = mix(forestBase, cliffCol, rockMask * 0.72);

    // Subtle sunlit sandy/pebble cove right above waterline on gentle slopes
    float beachMask = smoothstep(2.4, 0.35, elevAboveSea) * (1.0 - smoothstep(0.18, 0.45, slope));
    albedo = mix(albedo, vec3(0.76, 0.71, 0.59) * (0.88 + dRock * 0.18), beachMask * 0.68);

    // Realistic wet darkened tidal splash zone right at sea level (elev ∈ [0..0.95m])
    float wetBand = 1.0 - smoothstep(0.15, 1.05, elevAboveSea);
    albedo *= mix(1.0, 0.56, wetBand);

    // 3. Direct Sunlight Chiaroscuro + Sky Bounce + Wet Shoreline Glint
    float ndl = max(dot(N, uSunDir), 0.0);
    float hemi = N.y * 0.5 + 0.5;
    // Ambient occlusion darkening inside carved erosion crevices
    float cavityAo = 0.78 + 0.22 * smoothstep(0.22, 0.75, dMix);

    vec3 sunLight = vec3(1.12, 1.04, 0.92) * ndl * 0.88;
    vec3 skyFill  = mix(vec3(0.28, 0.44, 0.66), vec3(0.56, 0.76, 0.96), hemi) * 0.48;
    vec3 dayCol   = albedo * (sunLight + skyFill) * cavityAo;

    // Subtle glossy wet-rock sunlight reflection right at the waterline
    if (wetBand > 0.05) {
      vec3 H = normalize(uSunDir + V);
      float wetSpec = pow(max(dot(N, H), 0.0), 48.0) * wetBand * 0.32;
      dayCol += vec3(1.0, 0.96, 0.88) * wetSpec;
    }

    vec3 nightCol = albedo * vec3(0.08, 0.135, 0.26) * (0.48 + hemi * 0.52) * cavityAo;
    vec3 col = mix(dayCol, nightCol, uNightMix);

    // 4. Natural Clustered Coastal Harbor Lights along Distant Mainland Foothills at Night
    if (uNightMix > 0.02 && uEnableTownLights > 0.5) {
      float shoreBand = smoothstep(0.5, 1.5, elevAboveSea) * (1.0 - smoothstep(2.8, 5.8, elevAboveSea));
      if (shoreBand > 0.01) {
        float az = atan(vWorldPos.z - 12.0, vWorldPos.x);
        vec2 uvL = vec2(az * 240.0, elevAboveSea * 1.1 + sin(az * 23.0) * 0.5);
        vec2 grid = floor(uvL);
        vec2 cell = fract(uvL) - 0.5;
        float rnd = hash21(grid);
        vec2 jitter = (vec2(hash21(grid + 17.3), hash21(grid + 41.9)) - 0.5) * 0.72;
        float cluster = smoothstep(0.42, 0.86, sin(az * 5.0 + 1.1) * 0.5 + 0.5);
        float isLight = step(0.87 - cluster * 0.17, rnd);
        float d2 = dot(cell - jitter, cell - jitter);
        float glow = exp(-d2 * 48.0) * isLight * shoreBand;
        float twinkle = 0.80 + 0.20 * sin(uTime * (1.6 + fract(rnd * 13.7) * 2.2) + rnd * 30.0);
        vec3 warmLamp = mix(vec3(1.0, 0.76, 0.40), vec3(1.0, 0.92, 0.72), fract(rnd * 9.3));
        col += warmLamp * glow * twinkle * 1.15 * uNightMix;
      }
    }

    // 5. Layered Aerial Perspective + Coastal Valley Mist separating the 3 mountain rings
    float distHaze = smoothstep(uHazeStart, uHazeEnd, viewDist);
    float valleyMist = exp(-max(elevAboveSea, 0.0) * 0.085) * smoothstep(105.0, 265.0, viewDist) * 0.46;
    float hazeAmt = clamp(max(distHaze * uHazeMax, valleyMist), 0.0, 0.93);

    vec3 dayHaze   = vec3(0.69, 0.855, 0.985);
    vec3 nightHaze = vec3(0.062, 0.125, 0.255);
    vec3 hazeCol   = mix(dayHaze, nightHaze, uNightMix);
    col = mix(col, hazeCol, hazeAmt);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createCoastalLandMaterial(
  sunWorldDir: THREE.Vector3,
  options: {
    hazeStart: number;
    hazeEnd: number;
    hazeMax: number;
    enableTownLights?: boolean;
    detailStrength?: number;
  },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNightMix: { value: 0 },
      uHazeStart: { value: options.hazeStart },
      uHazeEnd: { value: options.hazeEnd },
      uHazeMax: { value: options.hazeMax },
      uEnableTownLights: { value: options.enableTownLights ? 1.0 : 0.0 },
      uDetailStrength: { value: options.detailStrength ?? 1.0 },
      uSunDir: { value: sunWorldDir.clone().normalize() },
    },
    vertexShader: COASTAL_LAND_VERTEX_SHADER,
    fragmentShader: COASTAL_LAND_FRAGMENT_SHADER,
    transparent: false,
    depthWrite: true,
  });
}
