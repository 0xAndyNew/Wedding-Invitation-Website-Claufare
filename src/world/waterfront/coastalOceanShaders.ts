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

const OCEAN_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying float vRadialDist;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vRadialDist = length(wp.xz - vec2(0.0, ${WORLD_PANORAMA_CENTER_Z.toFixed(1)}));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightMix;
  uniform float uDetailLevel; // 1.0 = high, 0.0 = balanced
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform vec4 uIslands[6]; // x, z, avgRadius, pad

  varying vec3 vWorldPos;
  varying float vRadialDist;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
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

  // Signed distance from the royal peninsula seawall rectangle
  float peninsulaBoxSdf(vec2 p) {
    vec2 q = abs(p - vec2(0.0, ${PENINSULA_CENTER_Z.toFixed(2)}))
           - vec2(${(PENINSULA_HALF_X + 0.45).toFixed(2)}, ${(PENINSULA_HALF_Z + 0.45).toFixed(2)});
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  }

  // Multi-directional Mediterranean bay wave height (non-repeating rotated octaves)
  float oceanHeight(vec2 p, float t, float detailAtten) {
    // Primary gentle ocean swell
    vec2 p1 = p * 0.095;
    float h = (noise2(p1 + vec2(t * 0.19, -t * 0.14)) - 0.5) * 0.24;

    // Cross-swell
    mat2 rot1 = mat2(0.80, 0.60, -0.60, 0.80);
    vec2 p2 = (rot1 * p) * 0.21;
    h += (noise2(p2 + vec2(-t * 0.32, t * 0.23)) - 0.5) * 0.115;

    // Medium wind ripples (attenuated in far distance for zero horizon sparkle aliasing)
    if (detailAtten > 0.08) {
      mat2 rot2 = mat2(0.60, -0.80, 0.80, 0.60);
      vec2 p3 = (rot2 * p) * 0.48;
      h += (noise2(p3 + vec2(t * 0.56, t * 0.39)) - 0.5) * 0.048 * detailAtten;

      if (uDetailLevel > 0.5 && detailAtten > 0.25) {
        vec2 p4 = p * 1.05;
        h += (noise2(p4 + vec2(-t * 0.82, -t * 0.64)) - 0.5) * 0.019 * detailAtten;
      }
    }

    // Subtle harmonic swell cadence
    h += sin(p.x * 0.11 + p.y * 0.08 + t * 0.95) * 0.032;
    h += cos(p.x * 0.07 - p.y * 0.13 + t * 0.72) * 0.026;
    return h;
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float t = uTime;
    vec3 camToPos = vWorldPos - cameraPosition;
    float viewDist = length(camToPos);
    vec3 V = -camToPos / max(viewDist, 0.001);

    // Distance-based wave detail attenuation keeps distant horizon silky smooth (no noisy grain)
    float detailAtten = 1.0 - smoothstep(45.0, 220.0, viewDist);
    float normalStrength = mix(0.28, 1.0, 1.0 - smoothstep(30.0, 230.0, viewDist));

    float eps = mix(0.32, 1.15, smoothstep(35.0, 220.0, viewDist));
    float hC = oceanHeight(p, t, detailAtten);
    float hX = oceanHeight(p + vec2(eps, 0.0), t, detailAtten);
    float hZ = oceanHeight(p + vec2(0.0, eps), t, detailAtten);

    vec3 N = normalize(vec3(
      -(hX - hC) / eps * normalStrength,
      1.0,
      -(hZ - hC) / eps * normalStrength
    ));

    float NdotV = max(dot(N, V), 0.004);
    // Balanced Schlick Fresnel: keeps vibrant turquoise-cerulean Mediterranean water body visible at grazing courtyard angles
    float fresnel = 0.03 + 0.97 * pow(1.0 - NdotV, 3.8);
    fresnel = clamp(fresnel * 0.60 + 0.05, 0.05, 0.72);

    // Compute nearest shoreline distance (peninsula seawall + 6 coastal islands)
    float shorePeninsula = peninsulaBoxSdf(p);
    float shoreDist = shorePeninsula;
    for (int i = 0; i < 6; i++) {
      vec4 isl = uIslands[i];
      float dIsl = length(p - isl.xy) - isl.z;
      shoreDist = min(shoreDist, dIsl);
    }

    // 1. Water body absorption color: luminous Mediterranean turquoise shallows -> deep royal cerulean bay
    float shallowFactor = 1.0 - smoothstep(0.0, 26.0, max(shoreDist, 0.0));
    float midBayFactor = smoothstep(16.0, 110.0, max(shoreDist, 0.0));

    vec3 dayShallow = vec3(0.14, 0.68, 0.80);
    vec3 dayMid     = vec3(0.055, 0.38, 0.67);
    vec3 dayDeep    = vec3(0.032, 0.22, 0.50);
    vec3 dayBody    = mix(dayMid, dayDeep, midBayFactor);
    dayBody = mix(dayBody, dayShallow, shallowFactor * 0.82);

    vec3 nightShallow = vec3(0.030, 0.105, 0.195);
    vec3 nightDeep    = vec3(0.010, 0.038, 0.105);
    vec3 nightBody    = mix(nightDeep, nightShallow, shallowFactor * 0.75);

    vec3 waterBody = mix(dayBody, nightBody, uNightMix);

    // Rich sunlit wave-facet contrast & turquoise subsurface scatter on wave crests
    float waveCrest = smoothstep(-0.09, 0.17, hC);
    float waveSlope = clamp(dot(N, normalize(vec3(uSunDir.x, 0.55, uSunDir.z))), 0.0, 1.0);
    float sssSun = pow(max(dot(-V, uSunDir), 0.0), 2.5) * 0.45 + 0.55;
    waterBody += vec3(0.07, 0.32, 0.40) * waveCrest * sssSun * (1.0 - uNightMix) * (0.34 + shallowFactor * 0.42);
    waterBody *= mix(0.84, 1.14, waveSlope);

    // 2. Sky reflection matching SkyAndCloudsRig exact day & night palettes
    vec3 R = reflect(-V, N);
    float rUp = clamp(R.y, 0.0, 1.0);

    vec3 daySkyHorizon = vec3(0.755, 0.895, 0.995);
    vec3 daySkyLower   = vec3(0.455, 0.740, 0.985);
    vec3 daySkyUpper   = vec3(0.195, 0.545, 0.940);
    vec3 dayRefl = mix(daySkyHorizon, daySkyLower, smoothstep(0.0, 0.18, rUp));
    dayRefl = mix(dayRefl, daySkyUpper, smoothstep(0.16, 0.65, rUp));

    // Soft reflected sunlit cloud wisps dancing gently on the water
    float cloudWisp = noise2(R.xz / (rUp + 0.34) * 1.45 + vec2(t * 0.012, 0.006 * t));
    dayRefl = mix(dayRefl, vec3(0.97, 0.99, 1.0), smoothstep(0.56, 0.86, cloudWisp) * 0.26 * (1.0 - rUp * 0.5));

    vec3 nightSkyHorizon = vec3(0.068, 0.132, 0.265);
    vec3 nightSkyUpper   = vec3(0.028, 0.066, 0.165);
    vec3 nightRefl = mix(nightSkyHorizon, nightSkyUpper, smoothstep(0.0, 0.48, rUp));

    vec3 skyRefl = mix(dayRefl, nightRefl, uNightMix);

    vec3 color = mix(waterBody, skyRefl, fresnel);

    // 3. Sparkling Sun Glint Path (Day) & Romantic Silver Moonpath (Night)
    float dayWeight = 1.0 - uNightMix;
    if (dayWeight > 0.005) {
      vec3 Hsun = normalize(uSunDir + V);
      float NdotH = max(dot(N, Hsun), 0.0);
      float glintTight = pow(NdotH, 320.0) * 2.15;
      float glintMid   = pow(NdotH, 68.0) * 0.42;
      float glintBroad = pow(NdotH, 14.0) * 0.09;
      color += vec3(1.0, 0.965, 0.86) * (glintTight + glintMid + glintBroad) * dayWeight;
    }

    if (uNightMix > 0.005) {
      vec3 Hmoon = normalize(uMoonDir + V);
      float NdotHm = max(dot(N, Hmoon), 0.0);
      float moonTight = pow(NdotHm, 240.0) * 1.15;
      float moonBroad = pow(NdotHm, 36.0) * 0.24;
      color += vec3(0.76, 0.88, 1.0) * (moonTight + moonBroad) * uNightMix;

      // Subtle warm golden reflection of palace & promenade lamps on nearby dark water
      float lampPool = exp(-max(shorePeninsula, 0.0) * 0.095) * (0.65 + 0.35 * sin(p.x * 0.48 + p.y * 0.42 + t * 1.4));
      color += vec3(1.0, 0.78, 0.42) * lampPool * (0.14 + waveCrest * 0.16) * uNightMix;
    }

    // 4. Organic Animated Shoreline Wave Lapping & Soft White Foam along Seawall & Islands
    if (shoreDist > -1.2 && shoreDist < 9.5) {
      float foamNoise = noise2(p * 0.55 + vec2(t * 0.28, -t * 0.22)) * 0.62
                      + noise2(p * 1.35 - vec2(t * 0.44, t * 0.36)) * 0.38;
      float dPos = max(shoreDist, 0.0);
      // Primary meniscus foam clinging right to the granite seawall
      float wallFoam = smoothstep(2.4, 0.0, dPos) * smoothstep(0.28, 0.74, foamNoise + 0.16);
      // Gentle rhythmic wave crest washing inward toward the seawall
      float waveBand = sin(dPos * 1.45 - t * 1.85 + foamNoise * 3.1) * 0.5 + 0.5;
      float lapFoam = smoothstep(0.68, 0.95, waveBand) * smoothstep(7.5, 0.4, dPos) * smoothstep(0.32, 0.76, foamNoise);

      float foamMask = clamp(wallFoam * 0.82 + lapFoam * 0.58, 0.0, 0.88) * (1.0 - smoothstep(130.0, 215.0, viewDist));
      vec3 foamCol = mix(vec3(0.95, 0.985, 1.0), vec3(0.36, 0.48, 0.66), uNightMix);
      color = mix(color, foamCol, foamMask);
    }

    // 5. Seamless Atmospheric Horizon Blend (matches SkyAndCloudsRig horizon exactly!)
    vec3 horizonDay   = vec3(0.765, 0.900, 0.995);
    vec3 horizonNight = vec3(0.068, 0.132, 0.265);
    vec3 horizonCol = mix(horizonDay, horizonNight, uNightMix);

    float radialFade = smoothstep(${(OCEAN_RADIUS * 0.66).toFixed(1)}, ${(OCEAN_RADIUS * 0.975).toFixed(1)}, vRadialDist);
    float distFade   = smoothstep(195.0, 345.0, viewDist);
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
 * Atmospheric coastal terrain & distant mountain range shader:
 * blends sunlit Mediterranean limestone/cypress slopes seamlessly into
 * horizon aerial perspective haze + subtle twinkling coastal harbor lights at night.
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
  uniform vec3 uSunDir;

  varying vec3 vColor;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 19.19);
    return fract(p.x * p.y);
  }

  float noise2Land(vec2 p) {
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
    vec3 N = normalize(vWorldNormal);
    float ndl = max(dot(N, uSunDir), 0.0);
    float hemi = N.y * 0.5 + 0.5;
    float elevAboveSea = vWorldPos.y - (-3.65);

    // Organic micro-terrain foliage & limestone cliff strata variation (breaks up smooth low-poly look!)
    float nMacro = noise2Land(vWorldPos.xz * 0.085 + vec2(vWorldPos.y * 0.18, 0.0));
    float nFine  = noise2Land(vWorldPos.xz * 0.26 - vec2(0.0, vWorldPos.y * 0.35));
    float slopeRock = smoothstep(0.52, 0.86, 1.0 - N.y);
    vec3 rockTint = vec3(0.76, 0.72, 0.63) * (0.86 + nFine * 0.26);
    vec3 organicBase = vColor * (0.82 + nMacro * 0.24 + nFine * 0.12);
    // Expose warm sunlit limestone outcrops on steeper coastal cliffs
    organicBase = mix(organicBase, rockTint, slopeRock * 0.52 * smoothstep(26.0, 1.5, elevAboveSea));

    // Warm sunlit coastal hillsides vs cool cerulean shadow faces
    vec3 sunLight = vec3(1.08, 1.02, 0.92) * (0.36 + ndl * 0.78);
    vec3 skyFill  = mix(vec3(0.36, 0.52, 0.72), vec3(0.66, 0.84, 0.98), hemi) * 0.36;
    vec3 dayCol   = organicBase * (sunLight + skyFill);

    // Nighttime deep moonlit sapphire coastal silhouette
    vec3 nightCol = organicBase * vec3(0.09, 0.15, 0.28) * (0.50 + hemi * 0.50);
    vec3 col = mix(dayCol, nightCol, uNightMix);

    // Natural organically scattered coastal harbor lights nestled right along distant mainland bays in night mode
    if (uNightMix > 0.02 && uEnableTownLights > 0.5) {
      float shoreBand = smoothstep(0.4, 1.4, elevAboveSea) * (1.0 - smoothstep(2.6, 5.8, elevAboveSea));
      if (shoreBand > 0.01) {
        float az = atan(vWorldPos.z - 12.0, vWorldPos.x);
        vec2 uvL = vec2(az * 220.0, elevAboveSea * 1.15 + sin(az * 19.0) * 0.45);
        vec2 grid = floor(uvL);
        vec2 cell = fract(uvL) - 0.5;
        float rnd = hash21(grid);
        vec2 jitter = (vec2(hash21(grid + 17.3), hash21(grid + 41.9)) - 0.5) * 0.68;
        float cluster = smoothstep(0.38, 0.85, sin(az * 6.0 + 1.4) * 0.5 + 0.5);
        float isLight = step(0.86 - cluster * 0.16, rnd);
        float d2 = dot(cell - jitter, cell - jitter);
        float glow = exp(-d2 * 42.0) * isLight * shoreBand;
        float twinkle = 0.80 + 0.20 * sin(uTime * (1.6 + fract(rnd * 13.7) * 2.2) + rnd * 30.0);
        vec3 warmLamp = mix(vec3(1.0, 0.78, 0.42), vec3(1.0, 0.92, 0.72), fract(rnd * 9.3));
        col += warmLamp * glow * twinkle * 1.15 * uNightMix;
      }
    }

    // Smooth atmospheric aerial perspective blending mountains gracefully into coastal mist
    float viewDist = length(vWorldPos - cameraPosition);
    float distHaze = smoothstep(uHazeStart, uHazeEnd, viewDist);
    // Low shoreline mist kisses the base of distant mountains for romantic depth
    float lowMist = (1.0 - smoothstep(-3.5, 16.0, vWorldPos.y)) * smoothstep(125.0, 265.0, viewDist) * 0.36;
    float hazeAmt = clamp(max(distHaze * uHazeMax, lowMist), 0.0, 0.92);

    vec3 dayHaze   = vec3(0.68, 0.85, 0.985);
    vec3 nightHaze = vec3(0.068, 0.132, 0.265);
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
      uSunDir: { value: sunWorldDir.clone().normalize() },
    },
    vertexShader: COASTAL_LAND_VERTEX_SHADER,
    fragmentShader: COASTAL_LAND_FRAGMENT_SHADER,
    transparent: false,
    depthWrite: true,
  });
}
