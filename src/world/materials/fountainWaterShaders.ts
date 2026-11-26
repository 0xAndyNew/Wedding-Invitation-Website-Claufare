"use client";

import * as THREE from "three";

/**
 * Shared 5-color Soft Crystal Pastel Palette for refined European Night-Mode lighting.
 * Gently glides through Ice Sapphire -> Soft Aqua -> Mist Lavender -> Blush Rose -> Warm Champagne
 * in one seamless, unhurried 360° gradient (elegant & translucent — never harsh neon!).
 */
const NIGHT_PALETTE_GLSL = /* glsl */ `
  vec3 royalNightPalette(float phase) {
    float p = fract(phase) * 5.0;
    vec3 c0 = vec3(0.42, 0.68, 1.00); // Soft Ice Sapphire
    vec3 c1 = vec3(0.42, 0.90, 0.94); // Mist Crystal Aqua
    vec3 c2 = vec3(0.74, 0.60, 1.00); // Delicate Lavender
    vec3 c3 = vec3(1.00, 0.66, 0.84); // Soft Sakura Blush
    vec3 c4 = vec3(1.00, 0.88, 0.64); // Warm Champagne Pearl

    if (p < 1.0) return mix(c0, c1, smoothstep(0.0, 1.0, p));
    if (p < 2.0) return mix(c1, c2, smoothstep(0.0, 1.0, p - 1.0));
    if (p < 3.0) return mix(c2, c3, smoothstep(0.0, 1.0, p - 2.0));
    if (p < 4.0) return mix(c3, c4, smoothstep(0.0, 1.0, p - 3.0));
    return mix(c4, c0, smoothstep(0.0, 1.0, p - 4.0));
  }
`;

// ============================================================================
// 1. MAIN BASIN WATER SURFACE SHADER
// ============================================================================
const WATER_BASIN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vLocalXZ;
  varying vec3 vWorldPos;

  void main() {
    vLocalXZ = position.xy;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_BASIN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightMix;
  uniform vec3 uSunDir;
  uniform vec3 uKeyLightDir;

  varying vec2 vLocalXZ;
  varying vec3 vWorldPos;

  ${NIGHT_PALETTE_GLSL}

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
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

  float nearestJetImpactDist(vec2 p, float ringRadius) {
    float ang = atan(p.y, p.x);
    float sector = 6.28318530718 / 16.0;
    float snapped = floor(ang / sector + 0.5) * sector;
    vec2 target = vec2(cos(snapped), sin(snapped)) * ringRadius;
    return length(p - target);
  }

  float waterHeight(vec2 p, float t) {
    float r = length(p);

    float dCascade = abs(r - 2.94);
    float cascadeWave = sin(r * 10.2 - t * 4.6) * exp(-dCascade * 0.58) * 0.016;
    float cascadeHarm = sin(r * 17.5 - t * 6.6 + 0.7) * exp(-dCascade * 0.85) * 0.007;

    float dJet = nearestJetImpactDist(p, 3.55);
    float jetLocal = sin(dJet * 19.0 - t * 7.2) * exp(-dJet * 1.95) * 0.015;
    float jetLocal2 = sin(dJet * 31.0 - t * 9.8 + 1.2) * exp(-dJet * 2.8) * 0.006;

    float dNozzle = nearestJetImpactDist(p, 5.18);
    float nozzleRipple = sin(dNozzle * 14.0 - t * 3.8) * exp(-dNozzle * 2.4) * 0.005;

    vec2 w1 = vec2(p.x * 2.4 + p.y * 1.5, p.y * 2.2 - p.x * 1.3);
    vec2 w2 = vec2(p.x * 4.6 - p.y * 3.2, p.y * 4.2 + p.x * 2.7);
    vec2 w3 = vec2(p.x * 8.4 + p.y * 6.1, p.y * 7.6 - p.x * 5.8);
    float cap1 = (noise2(w1 + vec2(t * 0.68, -t * 0.52)) - 0.5) * 0.013;
    float cap2 = (noise2(w2 + vec2(-t * 0.98, t * 0.84)) - 0.5) * 0.007;
    float cap3 = (noise2(w3 + vec2(t * 1.35, t * 1.12)) - 0.5) * 0.0032;

    return cascadeWave + cascadeHarm + jetLocal + jetLocal2 + nozzleRipple + cap1 + cap2 + cap3;
  }

  void main() {
    vec2 p = vLocalXZ;
    float r = length(p);
    float t = uTime;

    float eps = 0.036;
    float hC = waterHeight(p, t);
    float hX = waterHeight(p + vec2(eps, 0.0), t);
    float hY = waterHeight(p + vec2(0.0, eps), t);

    vec3 N = normalize(vec3(-(hX - hC) / eps, 1.0, (hY - hC) / eps));
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotV = max(dot(N, V), 0.001);

    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);
    fresnel = clamp(fresnel * 0.90 + 0.05, 0.05, 0.94);

    vec3 R = reflect(-V, N);
    float rUp = clamp(R.y, 0.0, 1.0);

    vec3 dayHorizon = vec3(0.77, 0.90, 0.99);
    vec3 dayMid     = vec3(0.27, 0.58, 0.92);
    vec3 dayZenith  = vec3(0.09, 0.35, 0.77);
    vec3 dayRefl = mix(dayHorizon, dayMid, smoothstep(0.0, 0.34, rUp));
    dayRefl = mix(dayRefl, dayZenith, smoothstep(0.28, 0.92, rUp));

    float cloudNoise = noise2(R.xz / (rUp + 0.36) * 1.85 + vec2(t * 0.015, 0.0));
    dayRefl = mix(dayRefl, vec3(0.97, 0.99, 1.0), smoothstep(0.52, 0.85, cloudNoise) * 0.30 * (1.0 - rUp * 0.45));

    vec3 nightHorizon = vec3(0.06, 0.11, 0.22);
    vec3 nightMid     = vec3(0.025, 0.055, 0.14);
    vec3 nightZenith  = vec3(0.01, 0.025, 0.075);
    vec3 nightRefl = mix(nightHorizon, nightMid, smoothstep(0.0, 0.38, rUp));
    nightRefl = mix(nightRefl, nightZenith, smoothstep(0.32, 0.92, rUp));
    vec3 reflSky = mix(dayRefl, nightRefl, uNightMix);

    float radialDepth = smoothstep(5.84, 3.25, r) * smoothstep(1.48, 2.55, r);
    vec3 dayShallow = vec3(0.48, 0.82, 0.95);
    vec3 dayDeep    = vec3(0.11, 0.46, 0.72);
    vec3 dayBody    = mix(dayShallow, dayDeep, radialDepth * 0.70);

    vec3 nightShallow = vec3(0.04, 0.11, 0.20);
    vec3 nightDeep    = vec3(0.015, 0.05, 0.13);
    vec3 waterBody    = mix(dayBody, mix(nightShallow, nightDeep, radialDepth * 0.75), uNightMix);

    vec2 cUv1 = p * 1.55 + N.xz * 0.58 + vec2(t * 0.36, -t * 0.24);
    vec2 cUv2 = p * 1.95 - N.xz * 0.48 + vec2(-t * 0.29, t * 0.33);
    float c1 = noise2(cUv1 * 2.25);
    float c2 = noise2(cUv2 * 2.25);
    float caustic = pow(clamp(1.0 - abs(c1 - c2) * 2.3, 0.0, 1.0), 4.2);
    waterBody += vec3(0.36, 0.62, 0.74) * caustic * mix(0.44, 0.10, uNightMix);

    // NIGHT MODE ONLY: Delicate, refined pastel multicolor glow shimmering through deep royal water
    if (uNightMix > 0.005) {
      float theta = atan(p.y, p.x);
      // 1 smooth gradual pastel cycle around 360° -> graceful multi-hued elegance without muddy clashes
      float colorPhase = theta / 6.28318530718 + t * 0.038;
      vec3 lampCenter = royalNightPalette(colorPhase);
      vec3 lampOuter  = royalNightPalette(colorPhase + 0.14);
      float lampSector = 0.78 + 0.22 * cos(theta * 8.0 - t * 0.28);

      float centerGlow  = exp(-pow((r - 2.25) / 1.75, 2.0)) * smoothstep(5.6, 2.5, r);
      float cascadeGlow = exp(-pow((r - 2.94) / 0.56, 2.0)) * 0.42;
      float jetPoolGlow = exp(-pow(nearestJetImpactDist(p, 3.55) / 0.50, 2.0)) * 0.36;
      float nozzleGlow  = exp(-pow(nearestJetImpactDist(p, 5.18) / 0.56, 2.0)) * 0.30;

      vec3 innerLight = lampCenter * (centerGlow * lampSector * 0.48 + cascadeGlow * 0.34);
      vec3 outerLight = lampOuter * (jetPoolGlow * 0.36 + nozzleGlow * 0.34);
      waterBody += (innerLight + outerLight) * (0.72 + caustic * 0.85) * uNightMix;
    }

    vec3 color = mix(waterBody, reflSky, fresnel * mix(1.0, 0.86, uNightMix));

    vec3 H1 = normalize(uKeyLightDir + V);
    float specKey = pow(max(dot(N, H1), 0.0), 260.0) * mix(1.55, 0.45, uNightMix);
    float specBroad = pow(max(dot(N, H1), 0.0), 42.0) * mix(0.24, 0.08, uNightMix);

    vec3 H2 = normalize(uSunDir + V);
    float specSky = pow(max(dot(N, H2), 0.0), 190.0) * mix(0.92, 0.22, uNightMix);

    vec3 glintTint = mix(vec3(1.0, 0.98, 0.90), vec3(0.76, 0.88, 1.0), uNightMix);
    color += glintTint * (specKey + specBroad + specSky);

    float foamNoise = noise2(p * 4.2 + vec2(t * 0.72, -t * 0.58)) * 0.62
                    + noise2(p * 9.0 - vec2(t * 1.05, t * 0.82)) * 0.38;

    float cascadeRing = exp(-pow((r - 2.94) / 0.26, 2.0)) * 0.95;
    float dJet = nearestJetImpactDist(p, 3.55);
    float jetSplashFoam = exp(-pow(dJet / 0.24, 2.0)) * 1.05;
    float rimMeniscus = smoothstep(5.64, 5.84, r) * 0.36;
    float plinthMeniscus = smoothstep(1.92, 1.62, r) * 0.34;
    float foamMask = clamp((cascadeRing + jetSplashFoam + rimMeniscus + plinthMeniscus) * smoothstep(0.28, 0.78, foamNoise), 0.0, 0.86);

    vec3 foamCol = mix(vec3(0.97, 0.99, 1.0), vec3(0.78, 0.88, 0.98), uNightMix);
    if (uNightMix > 0.005) {
      float theta = atan(p.y, p.x);
      vec3 nightTint = royalNightPalette(theta / 6.28318530718 + t * 0.038 + (r > 3.25 ? 0.14 : 0.0));
      foamCol = mix(foamCol, mix(vec3(0.94, 0.97, 1.0), nightTint, 0.46), uNightMix * 0.68);
    }
    color = mix(color, foamCol, foamMask * 0.82);

    // Crystal-clear looking down into the basin so colorful swimming fish gleam vividly underneath,
    // while preserving full luminous Fresnel sky reflection at grazing viewing angles!
    float alpha = clamp(mix(0.54, 0.94, fresnel) + foamMask * 0.22, 0.54, 0.96);

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ============================================================================
// 2. SCULPTED BOWL INTERIOR WATER DISC SHADER
// ============================================================================
const BOWL_WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightMix;
  uniform float uBowlRadius;
  uniform float uImpactRadius;
  uniform float uTierIndex;
  uniform vec3 uKeyLightDir;

  varying vec2 vLocalXZ;
  varying vec3 vWorldPos;

  ${NIGHT_PALETTE_GLSL}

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
    vec2 p = vLocalXZ;
    float r = length(p);
    float t = uTime;

    float dImp = abs(r - uImpactRadius);
    float rip = sin(r * 18.0 - t * 6.5) * exp(-dImp * 2.2) * 0.08
              + (noise2(p * 6.0 + vec2(t * 0.9, -t * 0.7)) - 0.5) * 0.07;

    vec3 N = normalize(vec3(rip * (p.x / (r + 0.01)), 1.0, -rip * (p.y / (r + 0.01))));
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = clamp(0.05 + 0.92 * pow(1.0 - max(dot(N, V), 0.001), 4.0), 0.05, 0.92);

    vec3 dayBase = mix(vec3(0.55, 0.86, 0.97), vec3(0.84, 0.95, 1.0), fresnel * 0.75);
    vec3 nightBase = mix(vec3(0.05, 0.12, 0.24), vec3(0.10, 0.18, 0.34), fresnel);
    vec3 color = mix(dayBase, nightBase, uNightMix);

    if (uNightMix > 0.005) {
      float theta = atan(p.y, p.x);
      vec3 lamp = royalNightPalette(theta / 6.28318530718 + t * 0.038 + uTierIndex * 0.12);
      color += lamp * (0.36 + 0.24 * exp(-dImp * 3.0)) * uNightMix;
    }

    vec3 H = normalize(uKeyLightDir + V);
    float spec = pow(max(dot(N, H), 0.0), 120.0) * mix(1.1, 0.35, uNightMix);
    color += vec3(1.0, 0.98, 0.92) * spec;

    float foamNoise = noise2(p * 7.5 + vec2(t * 1.1, -t * 0.9));
    float impactFoam = exp(-pow(dImp / 0.16, 2.0)) * smoothstep(0.25, 0.78, foamNoise);
    float lipFoam = smoothstep(uBowlRadius * 0.86, uBowlRadius, r) * 0.55;
    float foam = clamp(impactFoam * 0.75 + lipFoam, 0.0, 0.85);
    color = mix(color, mix(vec3(0.98, 0.995, 1.0), color * 1.4 + vec3(0.28), uNightMix), foam);

    float alpha = clamp(0.76 + foam * 0.2, 0.76, 0.95);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ============================================================================
// 3. SILKY PARABOLIC WATERFALL CURTAIN SHADER
// ============================================================================
const WATER_CASCADE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    float hang = 1.0 - uv.y;
    float angle = atan(position.z, position.x);
    float shimmer = sin(angle * 14.0 + uTime * 3.6 - uv.y * 5.0) * 0.011
                  + cos(angle * 23.0 - uTime * 4.8 + uv.y * 8.0) * 0.006;
    vec3 displaced = position + normal * shimmer * smoothstep(0.0, 0.35, hang);

    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_CASCADE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightMix;
  uniform float uBaseOpacity;
  uniform float uTierIndex;
  uniform vec3 uKeyLightDir;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  ${NIGHT_PALETTE_GLSL}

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
    float t = uTime;
    float accelY = vUv.y + 0.28 * (1.0 - vUv.y) * (1.0 - vUv.y);

    vec2 uv1 = vec2(vUv.x * 26.0, accelY * 2.1 + t * 2.45);
    vec2 uv2 = vec2(vUv.x * 52.0 + 4.3, accelY * 3.8 + t * 3.65);
    vec2 uv3 = vec2(vUv.x * 84.0 - 2.1, accelY * 6.2 + t * 4.95);
    float s1 = noise2(uv1);
    float s2 = noise2(uv2);
    float s3 = noise2(uv3);
    float ribbons = smoothstep(0.20, 0.84, s1 * 0.50 + s2 * 0.34 + s3 * 0.16);

    float vFade = smoothstep(0.0, 0.10, vUv.y) * smoothstep(1.0, 0.91, vUv.y);
    float lipFoam = smoothstep(0.83, 0.99, vUv.y) * 0.52;
    float bottomMist = smoothstep(0.24, 0.0, vUv.y) * 0.55;

    vec3 N = normalize(gl_FrontFacing ? vNormalWorld : -vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.0);

    vec3 H = normalize(uKeyLightDir + V);
    float spec = pow(max(dot(N, H), 0.0), 64.0) * (0.45 + ribbons * 0.75) * mix(1.0, 0.35, uNightMix);

    vec3 dayTint = mix(vec3(0.58, 0.85, 0.97), vec3(0.98, 0.995, 1.0), clamp(ribbons * 0.72 + lipFoam + bottomMist * 0.7, 0.0, 1.0));
    vec3 nightBase = mix(vec3(0.06, 0.12, 0.24), vec3(0.28, 0.38, 0.54), ribbons * 0.55);

    vec3 color = mix(dayTint, nightBase, uNightMix) + vec3(1.0, 0.98, 0.92) * spec * 0.62;

    if (uNightMix > 0.005) {
      vec3 glowCol = royalNightPalette(vUv.x + t * 0.038 + uTierIndex * 0.14);
      float upFade = mix(0.88, 0.36, vUv.y);
      color += glowCol * (0.32 + ribbons * 0.42 + bottomMist * 0.32 + fresnel * 0.22) * upFade * uNightMix;
    }

    float alpha = (uBaseOpacity * (0.42 + ribbons * 0.72) + fresnel * 0.28 + (lipFoam + bottomMist) * 0.26) * vFade;
    alpha = clamp(alpha, 0.0, 0.88);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ============================================================================
// 4. CONTINUOUS PARABOLIC WATER JET STREAM SHADER
// ============================================================================
const WATER_JET_VERTEX_SHADER = /* glsl */ `
  attribute vec2 aJetMeta;

  uniform float uTime;

  varying vec2 vUv;
  varying vec2 vJetMeta;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vJetMeta = aJetMeta;

    float s = uv.x;
    float flutterEnv = smoothstep(0.05, 0.45, s);
    float pulse = sin(s * 14.0 - uTime * 11.5 * aJetMeta.y + aJetMeta.x * 6.2831) * 0.0055
                + cos(uv.y * 12.566 + uTime * 7.0 + aJetMeta.x * 3.1) * 0.003;

    vec3 displaced = position + normal * (pulse * flutterEnv);

    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_JET_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightMix;
  uniform vec3 uKeyLightDir;

  varying vec2 vUv;
  varying vec2 vJetMeta;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  ${NIGHT_PALETTE_GLSL}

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
    float s = vUv.x;
    float t = uTime * vJetMeta.y;
    float phase = vJetMeta.x;

    float f1 = noise2(vec2(s * 9.5 - t * 5.2 + phase * 3.7, vUv.y * 5.0));
    float f2 = noise2(vec2(s * 22.0 - t * 8.4 + phase * 7.1, vUv.y * 10.0 + 1.9));
    float f3 = noise2(vec2(s * 40.0 - t * 12.2 + phase * 2.3, vUv.y * 14.0));
    float flow = smoothstep(0.18, 0.86, f1 * 0.48 + f2 * 0.34 + f3 * 0.18);

    float aeration = smoothstep(0.10, 0.78, s);
    float endFeather = smoothstep(0.0, 0.035, s) * smoothstep(1.0, 0.92, s);

    vec3 N = normalize(gl_FrontFacing ? vNormalWorld : -vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotV = abs(dot(N, V));
    float rimFresnel = pow(1.0 - NdotV, 1.8);

    vec3 H = normalize(uKeyLightDir + V);
    float spec = pow(max(dot(N, H), 0.0), 42.0) * (0.6 + flow * 0.8) * mix(1.0, 0.35, uNightMix);

    // Daytime: pure crystal-azure core + aerated pure-white sunlit foam
    vec3 coreDay = vec3(0.46, 0.79, 0.96);
    vec3 foamDay = vec3(0.99, 0.998, 1.0);
    float whiteMix = clamp(flow * 0.62 + rimFresnel * 0.55 + aeration * 0.25, 0.0, 1.0);
    vec3 dayCol = mix(coreDay, foamDay, whiteMix) + vec3(1.0, 0.99, 0.94) * spec * 0.75;

    // Nighttime: Translucent moonlit crystal-water streams gently kissed by soft pastel uplighting
    // (~62% luminous clear silver-aqua water + ~38% delicate multicolor pastel tint — refined, never neon!)
    vec3 crystalNight = mix(vec3(0.36, 0.54, 0.74), vec3(0.90, 0.95, 1.0), whiteMix);
    vec3 nightCol = crystalNight;
    if (uNightMix > 0.005) {
      float worldAng = atan(vWorldPos.z - 68.5, vWorldPos.x);
      float rad = length(vWorldPos.xz - vec2(0.0, 68.5));
      float tierOffset = rad < 1.2 ? 0.22 : (rad < 2.6 ? 0.10 : 0.14);
      vec3 lampCol = royalNightPalette(worldAng / 6.28318530718 + uTime * 0.038 + tierOffset + s * 0.08);
      // Color is softest & richest near base/mid-arc, fading into clear moonlit mist near peak & tail
      float tintStrength = mix(0.46, 0.28, s);
      nightCol = mix(crystalNight, lampCol * 1.08, tintStrength) + lampCol * (0.14 + rimFresnel * 0.16);
    }

    vec3 color = mix(dayCol, nightCol, uNightMix);

    float alpha = (0.58 + flow * 0.32 + rimFresnel * 0.24) * endFeather;
    alpha = clamp(alpha, 0.0, 0.94);
    if (alpha < 0.015) discard;

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ============================================================================
// 5. ANIMATED SPLASH FOAM RING SHADER
// ============================================================================
const SPLASH_RING_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SPLASH_RING_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightMix;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  ${NIGHT_PALETTE_GLSL}

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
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
    vec2 centered = vUv - vec2(0.5);
    float rad = length(centered) * 2.0;
    float ang = atan(centered.y, centered.x);

    float band = sin(clamp((rad - 0.55) / 0.45, 0.0, 1.0) * 3.14159);
    float n1 = noise2(vec2(ang * 6.0 + uTime * 0.4, rad * 8.0 - uTime * 2.2));
    float n2 = noise2(vec2(ang * 14.0 - uTime * 0.8, rad * 15.0 - uTime * 3.6));
    float puff = smoothstep(0.24, 0.84, n1 * 0.6 + n2 * 0.4);

    vec3 col = mix(vec3(0.97, 0.99, 1.0), vec3(0.78, 0.88, 1.0), uNightMix);
    if (uNightMix > 0.005) {
      vec3 lamp = royalNightPalette(ang / 6.28318530718 + uTime * 0.038);
      col = mix(col, mix(vec3(0.95, 0.98, 1.0), lamp, 0.48), uNightMix * 0.72);
    }

    float alpha = band * puff * uOpacity;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ============================================================================
// 6. GPU KINEMATIC SPARKLE SPRAY PARTICLES SHADER
// ============================================================================
const SPRAY_PARTICLES_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aOrigin;
  attribute vec3 aVelocity;
  attribute vec4 aMeta;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vLife;
  varying vec3 vWorldPos;

  void main() {
    float lifeSec = aMeta.y;
    float frac = fract(uTime / lifeSec + aMeta.x);
    float age = frac * lifeSec;

    vec3 pos = aOrigin + aVelocity * age + vec3(0.0, -0.5 * aMeta.w * age * age, 0.0);
    pos.y = max(pos.y, 0.66);

    vLife = frac;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vec4 mvPos = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPos;

    float fadeScale = sin(frac * 3.14159);
    float distAtten = clamp(18.0 / max(-mvPos.z, 1.5), 0.35, 3.2);
    gl_PointSize = aMeta.z * uPixelRatio * distAtten * (0.45 + 0.55 * fadeScale);
  }
`;

const SPRAY_PARTICLES_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNightMix;

  varying float vLife;
  varying vec3 vWorldPos;

  ${NIGHT_PALETTE_GLSL}

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d2 = dot(c, c);
    if (d2 > 0.25) discard;

    float soft = exp(-d2 * 14.0);
    float core = exp(-d2 * 42.0);
    float lifeFade = sin(vLife * 3.14159);

    vec3 dayCol = mix(vec3(0.76, 0.93, 1.0), vec3(1.0, 0.995, 0.97), core);
    vec3 col = dayCol;

    if (uNightMix > 0.005) {
      float worldAng = atan(vWorldPos.z - 68.5, vWorldPos.x);
      vec3 lamp = royalNightPalette(worldAng / 6.28318530718 + uTime * 0.038 + 0.12);
      vec3 nightCol = mix(lamp * 1.1, vec3(0.98, 0.99, 1.0), 0.45 + core * 0.45);
      col = mix(dayCol, nightCol, uNightMix);
    }

    float alpha = (soft * 0.62 + core * 0.38) * lifeFade * mix(0.78, 0.95, uNightMix);
    if (alpha < 0.015) discard;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createFountainBasinWaterMaterial(sunWorldDir: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNightMix: { value: 0 },
      uSunDir: { value: sunWorldDir.clone().normalize() },
      uKeyLightDir: { value: new THREE.Vector3(52, 62, 68).normalize() },
    },
    vertexShader: WATER_BASIN_VERTEX_SHADER,
    fragmentShader: WATER_BASIN_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
}

export function createFountainBowlWaterMaterial(
  bowlRadius: number,
  impactRadius: number,
  tierIndex: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNightMix: { value: 0 },
      uBowlRadius: { value: bowlRadius },
      uImpactRadius: { value: impactRadius },
      uTierIndex: { value: tierIndex },
      uKeyLightDir: { value: new THREE.Vector3(52, 62, 68).normalize() },
    },
    vertexShader: WATER_BASIN_VERTEX_SHADER,
    fragmentShader: BOWL_WATER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
}

export function createFountainCascadeMaterial(
  baseOpacity: number,
  tierIndex: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNightMix: { value: 0 },
      uBaseOpacity: { value: baseOpacity },
      uTierIndex: { value: tierIndex },
      uKeyLightDir: { value: new THREE.Vector3(52, 62, 68).normalize() },
    },
    vertexShader: WATER_CASCADE_VERTEX_SHADER,
    fragmentShader: WATER_CASCADE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createFountainJetStreamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNightMix: { value: 0 },
      uKeyLightDir: { value: new THREE.Vector3(52, 62, 68).normalize() },
    },
    vertexShader: WATER_JET_VERTEX_SHADER,
    fragmentShader: WATER_JET_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createFountainSplashRingMaterial(opacity = 0.56): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNightMix: { value: 0 },
      uOpacity: { value: opacity },
    },
    vertexShader: SPLASH_RING_VERTEX_SHADER,
    fragmentShader: SPLASH_RING_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createFountainSprayPointsMaterial(pixelRatio = 1.25): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNightMix: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: SPRAY_PARTICLES_VERTEX_SHADER,
    fragmentShader: SPRAY_PARTICLES_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
}
