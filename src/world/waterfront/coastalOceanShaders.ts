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
  varying float vWaveElev;
  varying float vRollerCrest;
  varying float vRollerTrail;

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

  float peninsulaBoxSdf(vec2 p) {
    vec2 q = abs(p - vec2(0.0, ${PENINSULA_CENTER_Z.toFixed(2)}))
           - vec2(${(PENINSULA_HALF_X + 0.45).toFixed(2)}, ${(PENINSULA_HALF_Z + 0.45).toFixed(2)});
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  }

  /**
   * Intermittent Solitary Ocean Wave Roller ("Cơn sóng thi thoảng xuất hiện trên biển êm"):
   * - Long spacing (cycleLen = 145m..185m -> 1 roller every ~17–24s) so most of the sea stays calm!
   * - C1-smooth asymmetric solitary wave profile: steep pitching front wall (wFront=3.0m) + gentle back slope (wBack=8.5m)
   *   with a subtle leading trough dip ahead of the front wall.
   * - Localized arcuate wavefront (finite width along crest) & smooth life-cycle swelling/subsiding.
   * Returns: x = elevation, y = horizontal surge, z = breaking foam crest (0..1), w = trailing foam wake (0..1)
   */
  vec4 sampleSolitaryRoller(vec2 p, vec2 dir, float cycleLen, float speed, float amp, float seed, float t) {
    vec2 ortho = vec2(-dir.y, dir.x);
    float along = dot(p, dir);
    float across = dot(p, ortho);

    float crestBend = sin(across * 0.024 + seed) * 4.5 + (noise2(vec2(across * 0.018 + seed, 1.3)) - 0.5) * 4.2;
    float dist = (along + crestBend) - t * speed + seed * 29.0;
    float waveId = floor(dist / cycleLen + 0.5);
    float xLocal = (fract(dist / cycleLen + 0.5) - 0.5) * cycleLen;

    // Early out when far from the solitary wave crest (calm flat water between wave sets!)
    if (abs(xLocal) > 26.0) return vec4(0.0);

    // Per-wave intermittent occurrence & lateral arc location so waves appear naturally here & there
    float rndOccur = hash21(vec2(waveId, seed * 3.1));
    float occurStrength = smoothstep(0.28, 0.72, rndOccur);
    if (occurStrength < 0.01) return vec4(0.0);

    float arcCenter = (hash21(vec2(waveId, seed * 7.7)) - 0.5) * 190.0;
    float arcHalfWidth = 38.0 + hash21(vec2(waveId, seed * 11.3)) * 34.0;
    float lateralEnv = exp(-pow((across - arcCenter) / arcHalfWidth, 2.0));

    // Temporal wave-set rise & decay envelope (swells up, breaks for ~5-7s, then subsides cleanly)
    float timePulse = smoothstep(0.15, 0.75, sin(t * 0.24 + seed * 2.1 + waveId * 1.7) * 0.5 + 0.5);
    float env = occurStrength * lateralEnv * (0.25 + 0.75 * timePulse);
    if (env < 0.01) return vec4(0.0);

    // C1-smooth asymmetric solitary wave profile (steep front wall xLocal > 0, long back slope xLocal < 0)
    float w = xLocal >= 0.0 ? 2.85 : 8.20;
    float crestBell = exp(-pow(xLocal / w, 2.0));
    float leadTrough = exp(-pow((xLocal - 5.4) / 3.8, 2.0)) * 0.26;
    float h = (crestBell - leadTrough) * amp * env;

    // Gerstner horizontal surge pulling crest vertices forward into the pitching lip
    float surge = exp(-pow((xLocal - 0.6) / 3.4, 2.0)) * amp * 0.65 * env;

    // Breaking white foam lip right at peak crest & trailing aerated bubble mat behind crest (-14m..0m)
    float crestLip = exp(-pow((xLocal - 0.35) / 1.45, 2.0)) * smoothstep(0.32, 0.85, env);
    float wakeZone = smoothstep(1.2, -0.4, xLocal) * exp(-pow(max(0.0, -xLocal) / 7.5, 1.6));
    float foamTrail = wakeZone * smoothstep(0.38, 0.88, env);

    return vec4(h, surge, crestLip, foamTrail);
  }

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec2 p = wp.xz;
    float t = uTime;
    float rDist = length(p - vec2(0.0, ${WORLD_PANORAMA_CENTER_Z.toFixed(1)}));
    float swellFade = 1.0 - smoothstep(185.0, 295.0, rDist);

    // 1. Three staggered intermittent Open-Sea Solitary Wave Rollers (calm water in between!)
    vec2 d1 = normalize(vec2(-0.58, -0.81));
    vec2 d2 = normalize(vec2( 0.52, -0.85));
    vec2 d3 = normalize(vec2(-0.18, -0.98));

    vec4 r1 = sampleSolitaryRoller(p, d1, 152.0, 8.6, 1.08, 1.7, t);
    vec4 r2 = sampleSolitaryRoller(p, d2, 178.0, 7.8, 0.92, 5.3, t);
    vec4 r3 = sampleSolitaryRoller(p, d3, 136.0, 7.2, 0.78, 9.1, t);

    // 2. Intermittent Shoreline Breaker Roller (1 wave rolls in to shore roughly every ~14s, calm in between!)
    float dShore = max(peninsulaBoxSdf(p), 0.0);
    float shoreCycle = 92.0;
    float shoreDistVal = dShore + t * 6.4 + sin(p.x * 0.045 + p.y * 0.04) * 3.5;
    float shoreId = floor(shoreDistVal / shoreCycle + 0.5);
    float sLocal = (fract(shoreDistVal / shoreCycle + 0.5) - 0.5) * shoreCycle;
    float shoreLateral = smoothstep(0.28, 0.82, noise2(vec2(atan(p.y - 20.0, p.x) * 1.8 + shoreId * 2.3, shoreId * 1.1)));
    float shoreZone = smoothstep(46.0, 8.0, dShore) * smoothstep(0.4, 3.8, dShore) * shoreLateral;

    float sw = sLocal <= 0.0 ? 2.4 : 6.8;
    float shoreBell = abs(sLocal) < 20.0 ? exp(-pow(sLocal / sw, 2.0)) : 0.0;
    float shoreH = shoreBell * 0.82 * shoreZone;
    float shoreLip = (abs(sLocal) < 10.0 ? exp(-pow((sLocal + 0.3) / 1.35, 2.0)) : 0.0) * shoreZone;
    float shoreTrail = (abs(sLocal) < 18.0 ? smoothstep(-1.0, 0.5, sLocal) * exp(-pow(max(0.0, sLocal) / 6.2, 1.6)) : 0.0) * shoreZone;

    // Very gentle calm-sea breathing undulation (barely 5cm) so water between waves feels calm & glassy
    float calmBreath = (sin(p.x * 0.065 + p.y * 0.052 + t * 0.85) * 0.045
                      + cos(p.x * 0.048 - p.y * 0.078 + t * 0.72) * 0.035);

    float totalH = (calmBreath + r1.x + r2.x + r3.x + shoreH) * swellFade;
    vec2 totalSurge = (d1 * r1.y + d2 * r2.y + d3 * r3.y) * swellFade;

    wp.y += totalH;
    wp.xz += totalSurge;

    vWorldPos = wp.xyz;
    vRadialDist = rDist;
    vWaveElev = totalH;
    vRollerCrest = clamp(max(max(r1.z, r2.z), max(r3.z, shoreLip)), 0.0, 1.0) * swellFade;
    vRollerTrail = clamp(max(max(r1.w, r2.w), max(r3.w, shoreTrail)), 0.0, 1.0) * swellFade;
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
  varying float vWaveElev;
  varying float vRollerCrest;
  varying float vRollerTrail;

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

  /**
   * Evaluates the exact same intermittent solitary ocean wave roller in fragment space
   * with analytical slope gradient for crisp steep front wave faces & zero foam during calm lulls!
   */
  vec4 evalFragmentSolitaryRoller(vec2 p, vec2 dir, float cycleLen, float speed, float amp, float seed, float t, out vec2 grad) {
    grad = vec2(0.0);
    vec2 ortho = vec2(-dir.y, dir.x);
    float along = dot(p, dir);
    float across = dot(p, ortho);

    float crestBend = sin(across * 0.024 + seed) * 4.5 + (noise2(vec2(across * 0.018 + seed, 1.3)) - 0.5) * 4.2;
    float dist = (along + crestBend) - t * speed + seed * 29.0;
    float waveId = floor(dist / cycleLen + 0.5);
    float xLocal = (fract(dist / cycleLen + 0.5) - 0.5) * cycleLen;

    if (abs(xLocal) > 26.0) return vec4(0.0);

    float rndOccur = hash21(vec2(waveId, seed * 3.1));
    float occurStrength = smoothstep(0.28, 0.72, rndOccur);
    if (occurStrength < 0.01) return vec4(0.0);

    float arcCenter = (hash21(vec2(waveId, seed * 7.7)) - 0.5) * 190.0;
    float arcHalfWidth = 38.0 + hash21(vec2(waveId, seed * 11.3)) * 34.0;
    float lateralEnv = exp(-pow((across - arcCenter) / arcHalfWidth, 2.0));

    float timePulse = smoothstep(0.15, 0.75, sin(t * 0.24 + seed * 2.1 + waveId * 1.7) * 0.5 + 0.5);
    float env = occurStrength * lateralEnv * (0.25 + 0.75 * timePulse);
    if (env < 0.01) return vec4(0.0);

    float w = xLocal >= 0.0 ? 2.85 : 8.20;
    float crestBell = exp(-pow(xLocal / w, 2.0));
    float leadTrough = exp(-pow((xLocal - 5.4) / 3.8, 2.0)) * 0.26;
    float h = (crestBell - leadTrough) * amp * env;

    // Exact analytical derivative dh/dxLocal (steep negative slope on front wall xLocal > 0!)
    float dCrest = (-2.0 * xLocal / (w * w)) * crestBell;
    float dTrough = (-2.0 * (xLocal - 5.4) / (3.8 * 3.8)) * leadTrough;
    float dh = (dCrest - dTrough) * amp * env;
    grad = dir * dh;

    // Front pitching wall mask (xLocal in 0..5m), curling foam crest lip & trailing bubble sheet
    float frontFace = exp(-pow((xLocal - 1.65) / 1.85, 2.0)) * smoothstep(0.25, 0.80, env);
    float crestLip  = exp(-pow((xLocal - 0.35) / 1.45, 2.0)) * smoothstep(0.32, 0.85, env);
    float wakeZone  = smoothstep(1.2, -0.4, xLocal) * exp(-pow(max(0.0, -xLocal) / 7.5, 1.6));
    float foamTrail = wakeZone * smoothstep(0.38, 0.88, env);

    return vec4(h, frontFace, crestLip, foamTrail);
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

    float nearDetail = 1.0 - smoothstep(22.0, 165.0, viewDist);
    float midDetail  = 1.0 - smoothstep(60.0, 250.0, viewDist);

    // 1. Intermittent Solitary Ocean Wave Rollers + Calm Serene Base Ripples
    vec2 d1 = normalize(vec2(-0.58, -0.81));
    vec2 d2 = normalize(vec2( 0.52, -0.85));
    vec2 d3 = normalize(vec2(-0.18, -0.98));

    vec2 g1, g2, g3;
    vec4 r1 = evalFragmentSolitaryRoller(p, d1, 152.0, 8.6, 1.08, 1.7, t, g1);
    vec4 r2 = evalFragmentSolitaryRoller(p, d2, 178.0, 7.8, 0.92, 5.3, t, g2);
    vec4 r3 = evalFragmentSolitaryRoller(p, d3, 136.0, 7.2, 0.78, 9.1, t, g3);

    // Subtle calm water micro-ripples so the sea looks peaceful & glassy whenever no wave roller is passing
    vec3 wCalm = vec3(0.0);
    wCalm += trochoidalWave(p, normalize(vec2( 0.84,  0.54)), 0.24, 0.065, 1.15, 1.75, t) * (0.35 + 0.65 * midDetail);
    wCalm += trochoidalWave(p, normalize(vec2(-0.68,  0.73)), 0.42, 0.042, 1.45, 1.70, t) * midDetail;
    if (uDetailLevel > 0.5 && nearDetail > 0.03) {
      wCalm += trochoidalWave(p, normalize(vec2( 0.55, -0.83)), 0.95, 0.024, 1.95, 1.65, t) * nearDetail;
    }

    float shorePeninsula = peninsulaBoxSdf(p);
    float shoreDist = shorePeninsula;
    for (int i = 0; i < 8; i++) {
      vec4 isl = uIslands[i];
      float dIsl = length(p - isl.xy) - isl.z;
      shoreDist = min(shoreDist, dIsl);
    }
    float dPos = max(shoreDist, 0.0);

    // Intermittent shoreline breaker roller (only 1 rolling wave every ~14s along a localized coastal arc!)
    float shoreCycle = 92.0;
    float shoreDistVal = dPos + t * 6.4 + sin(p.x * 0.045 + p.y * 0.04) * 3.5;
    float shoreId = floor(shoreDistVal / shoreCycle + 0.5);
    float sLocal = (fract(shoreDistVal / shoreCycle + 0.5) - 0.5) * shoreCycle;
    float shoreLateral = smoothstep(0.28, 0.82, noise2(vec2(atan(p.y - 20.0, p.x) * 1.8 + shoreId * 2.3, shoreId * 1.1)));
    float shoreZone = smoothstep(46.0, 6.0, dPos) * smoothstep(0.3, 3.2, dPos) * shoreLateral;

    float sw = sLocal <= 0.0 ? 2.4 : 6.8;
    float shoreBell  = abs(sLocal) < 20.0 ? exp(-pow(sLocal / sw, 2.0)) : 0.0;
    float shoreFront = (abs(sLocal) < 12.0 ? exp(-pow((sLocal + 1.4) / 1.7, 2.0)) : 0.0) * shoreZone;
    float shoreLip   = (abs(sLocal) < 10.0 ? exp(-pow((sLocal + 0.3) / 1.35, 2.0)) : 0.0) * shoreZone;
    float shoreTrail = (abs(sLocal) < 18.0 ? smoothstep(-1.0, 0.5, sLocal) * exp(-pow(max(0.0, sLocal) / 6.2, 1.6)) : 0.0) * shoreZone;

    vec2 shoreDir = normalize(p - vec2(0.0, ${PENINSULA_CENTER_Z.toFixed(1)}) + vec2(0.001));
    float dShoreBell = (-2.0 * sLocal / (sw * sw)) * shoreBell * 0.82 * shoreZone;
    vec2 shoreGrad = shoreDir * dShoreBell;

    float normalFade = mix(0.45, 1.15, 1.0 - smoothstep(45.0, 265.0, viewDist));
    // Amplify roller slopes so each occasional wave roller looks crisp, sculptural & 3D against the calm sea!
    vec2 rollerGrad = (g1 + g2 + g3 + shoreGrad) * 1.65;
    vec2 totalGrad = (rollerGrad + wCalm.yz) * normalFade;
    vec3 N = normalize(vec3(-totalGrad.x, 1.0, -totalGrad.y));

    float NdotV = max(dot(N, V), 0.004);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 4.2);
    fresnel = clamp(fresnel * 0.78 + 0.03, 0.03, 0.84);

    // 2. Calm Tropical Jade-Azure Water Palette + Translucent Emerald Front Face on Passing Wave Rollers
    float shallowFactor = exp(-dPos * 0.062);
    float deepFactor = smoothstep(20.0, 135.0, dPos);

    vec3 dayShallow = vec3(0.055, 0.59, 0.55);
    vec3 dayMid     = vec3(0.026, 0.40, 0.55);
    vec3 dayDeep    = vec3(0.012, 0.19, 0.40);
    vec3 dayBody    = mix(dayMid, dayDeep, deepFactor);
    dayBody = mix(dayBody, dayShallow, shallowFactor * 0.84);

    float rollerH = r1.x + r2.x + r3.x + shoreBell * 0.82 * shoreZone;
    float rollerFrontFace = clamp(r1.y + r2.y + r3.y + shoreFront * 1.15, 0.0, 1.0);
    float rollerLipMask   = clamp(max(vRollerCrest, max(max(r1.z, r2.z), max(r3.z, shoreLip))), 0.0, 1.0);
    float rollerWakeMask  = clamp(max(vRollerTrail, max(max(r1.w, r2.w), max(r3.w, shoreTrail))), 0.0, 1.0);

    // Subtle deep shadow under the front base of a passing roller + glowing translucent jade on its rising wall
    dayBody *= clamp(1.0 + rollerH * 0.28, 0.72, 1.28);
    dayBody = mix(dayBody, vec3(0.03, 0.70, 0.63), rollerFrontFace * 0.62);

    if (dPos < 22.0 && uNightMix < 0.85 && nearDetail > 0.05) {
      vec2 caustUv1 = p * 0.55 + N.xz * 1.15 + vec2(t * 0.22, -t * 0.17);
      vec2 caustUv2 = mat2(0.8, 0.6, -0.6, 0.8) * (p * 0.72) - N.xz * 0.95 + vec2(-t * 0.19, t * 0.24);
      float c1 = noise2(caustUv1);
      float c2 = noise2(caustUv2);
      float causticNet = pow(clamp(1.0 - abs(c1 - c2) * 2.5, 0.0, 1.0), 4.5);
      float caustVis = exp(-dPos * 0.12) * NdotV * (1.0 - uNightMix) * nearDetail;
      dayBody += vec3(0.18, 0.64, 0.58) * causticNet * caustVis * 0.72;
    }

    vec3 nightShallow = vec3(0.016, 0.072, 0.142);
    vec3 nightDeep    = vec3(0.007, 0.025, 0.076);
    vec3 nightBody    = mix(nightDeep, nightShallow, shallowFactor * 0.78);
    vec3 waterBody    = mix(dayBody, nightBody, uNightMix);

    // Subsurface turquoise sunlight glowing ONLY through passing wave roller crests
    float sssForward = pow(max(dot(V, normalize(-uSunDir + N * 0.45)), 0.0), 2.4);
    waterBody += vec3(0.06, 0.64, 0.58) * (rollerFrontFace * 0.85 + rollerLipMask * 0.55) * (0.45 + sssForward * 0.75) * (1.0 - uNightMix);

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

    float rollerFresnel = fresnel * (1.0 - rollerFrontFace * 0.52);
    vec3 color = mix(waterBody, skyRefl, rollerFresnel);

    // 4. Photographic GGX Microfacet Sun Glint & Silver Moonpath
    float distRoughBoost = smoothstep(45.0, 260.0, viewDist) * 0.085;
    float dayWeight = 1.0 - uNightMix;
    if (dayWeight > 0.005) {
      vec3 Hsun = normalize(uSunDir + V);
      float NdotH = max(dot(N, Hsun), 0.0);
      float sparkle = ggxDistribution(NdotH, 0.025 + distRoughBoost) * 0.032;
      float broadGlint = ggxDistribution(NdotH, 0.11 + distRoughBoost) * 0.048;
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

    // 5. Crisp Breaking White Foam ONLY on Active Intermittent Wave Rollers + Gentle Seawall Edge
    float foamFadeDist = 1.0 - smoothstep(185.0, 285.0, viewDist);
    float foamMask = 0.0;

    if (rollerLipMask > 0.01 || rollerWakeMask > 0.01 || (shoreDist > -1.0 && shoreDist < 6.5)) {
      float f1 = noise2(p * 0.52 + vec2(t * 0.36, -t * 0.30));
      float f2 = noise2(p * 1.65 - vec2(t * 0.58, t * 0.46));
      float f3 = noise2(p * 3.60 + vec2(t * 0.78, t * 0.64));
      float foamLace = smoothstep(0.24, 0.76, f1 * 0.45 + f2 * 0.35 + f3 * 0.20);
      float foamWeb  = smoothstep(0.20, 0.58, abs(f2 - f3) * 2.0 + 0.18);
      float cellularFoam = foamLace * foamWeb;

      // Curling whitecap lip + lacy bubble trail ONLY where an intermittent wave roller is currently passing!
      float breakingRollerFoam = rollerLipMask * (0.58 + 0.42 * foamLace) * 1.25
                               + rollerWakeMask * cellularFoam * 0.82;

      // Subtle shoreline contact edge (soft when calm, surges strongly when an intermittent shore breaker hits!)
      float shoreEdgeFoam = 0.0;
      if (shoreDist > -1.0 && shoreDist < 6.5) {
        float calmEdge = smoothstep(1.9, 0.0, dPos) * smoothstep(0.32, 0.76, f1 * 0.55 + f2 * 0.45) * 0.42;
        float breakerSurge = smoothstep(6.2, 0.0, dPos) * (0.45 + 0.55 * foamLace) * shoreLip * 0.92;
        shoreEdgeFoam = max(calmEdge, breakerSurge);
      }

      foamMask = clamp(max(breakingRollerFoam, shoreEdgeFoam) * foamFadeDist, 0.0, 0.96);

      // Luminous turquoise aerated halo directly under the breaking crest
      float subFoamHalo = clamp((rollerLipMask * 0.95 + rollerWakeMask * 0.70 + rollerFrontFace * 0.50) * foamFadeDist, 0.0, 0.85);
      color = mix(color, mix(vec3(0.20, 0.86, 0.82), vec3(0.12, 0.28, 0.44), uNightMix), subFoamHalo * 0.48);
    }

    vec3 foamCol = mix(vec3(0.98, 0.995, 1.0), vec3(0.38, 0.52, 0.70), uNightMix);
    color = mix(color, foamCol, foamMask);

    // 6. Seamless Photographic Horizon Blend
    vec3 horizonCol = mix(dayHorizon, nightHorizon, uNightMix);
    float radialFade = smoothstep(${(OCEAN_RADIUS * 0.66).toFixed(1)}, ${(OCEAN_RADIUS * 0.975).toFixed(1)}, vRadialDist);
    float distFade   = smoothstep(205.0, 355.0, viewDist);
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
  attribute float aRidgeCrest;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vValleyAo;
  varying float vRidgeCrest;

  void main() {
    vValleyAo = aValleyAo;
    vRidgeCrest = aRidgeCrest;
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
  varying float vRidgeCrest;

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

  float fbm3(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * noise2(p);
      p = m * p * 2.08;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 geomN = normalize(vWorldNormal);
    vec3 camToPos = vWorldPos - cameraPosition;
    float viewDist = length(camToPos);
    vec3 V = -camToPos / max(viewDist, 0.001);
    float elevAboveSea = vWorldPos.y - (-3.65);
    float slope = clamp(1.0 - geomN.y, 0.0, 1.0);

    // 1. Multi-scale lush tropical forest canopy sampling (zero tiling, natural tree cluster patches)
    vec2 fUvA = vWorldPos.xz * 0.025;
    vec2 fUvB = mat2(0.80, 0.60, -0.60, 0.80) * (vWorldPos.xz * 0.062);
    vec3 canopyA = texture2D(uForestAlbedo, fUvA).rgb;
    vec3 canopyB = texture2D(uForestAlbedo, fUvB).rgb;
    vec3 forestAlbedo = mix(canopyA, canopyB, 0.46);

    // Multi-biome rainforest elevation & ridge variation:
    // - Deep ravine shadow jungle: dark emerald-pine
    // - Mid-slope tropical rainforest: lush viridian-emerald
    // - High ridge & summit scrub: sun-bleached golden-olive & highland moss
    float macroPatch = fbm3(vWorldPos.xz * 0.022);
    float altFactor  = smoothstep(4.0, 26.0, elevAboveSea);
    vec3 valleyDeep  = vec3(0.075, 0.22, 0.13);
    vec3 midJungle   = vec3(0.18, 0.43, 0.19);
    vec3 ridgeOlive  = vec3(0.40, 0.55, 0.22);

    float ridgeBioMix = clamp(vValleyAo * 0.52 + macroPatch * 0.32 + vRidgeCrest * 0.35, 0.0, 1.0);
    vec3 bioTint = mix(valleyDeep, midJungle, smoothstep(0.18, 0.62, ridgeBioMix));
    bioTint = mix(bioTint, ridgeOlive, smoothstep(0.55, 0.95, ridgeBioMix * 0.7 + altFactor * 0.45));
    forestAlbedo = mix(forestAlbedo * 1.06, bioTint * 1.28, 0.48);

    // Unpack rainforest canopy normal map for 3D leafy crown relief
    vec3 fNormA = texture2D(uForestNormal, fUvA).xyz * 2.0 - 1.0;
    vec3 fNormB = texture2D(uForestNormal, fUvB).xyz * 2.0 - 1.0;
    vec3 fNorm  = normalize(fNormA * 0.65 + fNormB * 0.35);
    float detailFade = 1.0 - smoothstep(185.0, 335.0, viewDist);

    // 2. Photorealistic Exposed Granite / Limestone Peak Crags & Steep Cliff Faces
    //    Lush tropical forest covers ~85% of the mountain; rocky outcrops peek through only on steep cliffs & summit crags!
    vec2 rockUv = vec2(vWorldPos.x * 0.045 + vWorldPos.z * 0.035, elevAboveSea * 0.11);
    vec3 rockTex = texture2D(uRockSandMap, rockUv).rgb;
    float strataNoise = fbm3(vec2(vWorldPos.x * 0.07 - vWorldPos.z * 0.05, elevAboveSea * 0.26));
    float cragFracture = noise2(vWorldPos.xz * 0.16 + vec2(elevAboveSea * 0.22));

    // Only genuinely steep cliff faces (slope > 0.36) and sharp rocky summit crag pockets expose bare granite
    float cliffSlopeMask = smoothstep(0.36, 0.62, slope + (cragFracture - 0.5) * 0.16);
    float summitCragMask = smoothstep(0.66, 0.94, vRidgeCrest * 0.65 + altFactor * 0.35 + (strataNoise - 0.5) * 0.32)
                         * smoothstep(11.0, 22.0, elevAboveSea)
                         * smoothstep(0.20, 0.45, slope);
    float rockMask = clamp(max(cliffSlopeMask * 0.85, summitCragMask * 0.75), 0.0, 0.88);

    vec3 darkGranite = vec3(0.32, 0.31, 0.29);
    vec3 warmCrag    = vec3(0.62, 0.57, 0.49);
    vec3 paleLimestone = vec3(0.74, 0.71, 0.65);
    vec3 rockCol = mix(darkGranite, warmCrag, smoothstep(0.25, 0.72, strataNoise));
    rockCol = mix(rockCol, paleLimestone, smoothstep(0.68, 0.94, cragFracture) * 0.65);
    rockCol = mix(rockCol, rockTex * 1.05, 0.45);

    // Blend canopy normal vs sharp fractured rock cliff normal
    vec3 rockPerturb = vec3((cragFracture - 0.5) * 0.55, (strataNoise - 0.5) * 0.35, (strataNoise - 0.5) * 0.55);
    vec3 surfacePerturb = mix(vec3(fNorm.x, 0.0, fNorm.y) * 0.52, rockPerturb, rockMask);
    vec3 N = normalize(geomN + surfacePerturb * detailFade);

    vec3 terrainAlbedo = mix(forestAlbedo, rockCol, rockMask);

    // 3. Coastal Shoreline Base: Golden Sandy Cove Beaches, Headland Boulders & Breaking White Surf Line
    float coveFlatness = smoothstep(0.34, 0.08, slope);
    vec3 warmSandCol = mix(vec3(0.78, 0.70, 0.55), vec3(0.92, 0.85, 0.68), coveFlatness);
    vec3 headlandRockCol = darkGranite * 0.86;
    vec3 shoreBaseCol = mix(headlandRockCol, warmSandCol, coveFlatness);

    float shoreZone = 1.0 - smoothstep(0.45, 3.1, elevAboveSea);
    float wetTidal  = 1.0 - smoothstep(-0.15, 0.75, elevAboveSea);
    float surfLine  = exp(-pow((elevAboveSea - 0.14) / 0.26, 2.0))
                    * smoothstep(0.22, 0.75, noise2(vWorldPos.xz * 0.38));

    vec3 albedo = mix(terrainAlbedo, shoreBaseCol, shoreZone * 0.84);
    albedo *= mix(1.0, 0.58, wetTidal * (1.0 - surfLine * 0.8));

    // 4. Physical Directional Sunlight, Grazing Ridge Rim-Lighting & Deep Ravine AO
    float ndl = max(dot(N, uSunDir), 0.0);
    float macroNdl = max(dot(geomN, uSunDir), 0.0);
    float hemi = N.y * 0.5 + 0.5;
    float ao = mix(0.48, 1.10, clamp(vValleyAo, 0.0, 1.0));

    // Golden-warm sunlight on exposed peaks & ridge crests; cool shadow in deep drainage gullies
    float sunTerm = ndl * 0.66 + macroNdl * 0.34;
    vec3 sunLight = vec3(1.24, 1.17, 0.99) * sunTerm;
    vec3 skyFill  = mix(vec3(0.18, 0.30, 0.42), vec3(0.52, 0.72, 0.88), hemi) * 0.52;

    // Subtle sunlit ridge-crest rim highlight & rocky cliff micro-specular
    float rimGlow = pow(clamp(1.0 - max(dot(geomN, V), 0.0), 0.0, 1.0), 2.4)
                  * max(dot(geomN, uSunDir) * 0.5 + 0.5, 0.0) * vRidgeCrest;
    vec3 H = normalize(uSunDir + V);
    float rockSpec = pow(max(dot(N, H), 0.0), 24.0) * rockMask * 0.18;

    vec3 dayCol = albedo * (sunLight + skyFill) * ao
                + vec3(0.85, 0.92, 0.62) * rimGlow * 0.14
                + vec3(1.0, 0.96, 0.88) * rockSpec;

    // Crisp white coastal surf foam at water contact
    vec3 surfCol = mix(vec3(0.92, 0.97, 1.0), vec3(0.28, 0.42, 0.58), uNightMix);
    dayCol = mix(dayCol, surfCol, surfLine * 0.72);

    vec3 nightCol = albedo * vec3(0.062, 0.132, 0.225) * (0.38 + hemi * 0.62) * ao;
    nightCol = mix(nightCol, surfCol, surfLine * 0.42);
    vec3 col = mix(dayCol, nightCol, uNightMix);

    // 5. Soft Mid-Mountain Valley Mist & Balanced Aerial Perspective
    // Gentle sunlit mist nestling inside mid-altitude drainage valleys (adds dramatic 3D peak depth!)
    float valleyHollow = (1.0 - vValleyAo) * smoothstep(1.5, 9.0, elevAboveSea) * (1.0 - smoothstep(11.0, 23.0, elevAboveSea));
    float valleyMist = valleyHollow * (0.24 + 0.18 * macroPatch);

    float distHaze = smoothstep(uHazeStart, uHazeEnd, viewDist) * uHazeMax;
    float baseMist = exp(-max(elevAboveSea, 0.0) * 0.12) * smoothstep(175.0, 295.0, viewDist) * 0.22;
    float hazeAmt  = clamp(max(distHaze, baseMist) + valleyMist * 0.42, 0.0, 0.68);

    vec3 dayHaze   = vec3(0.62, 0.83, 0.96);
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
