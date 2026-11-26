"use client";

import * as THREE from "three";

const WATER_BASIN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vLocalXZ;
  varying vec3 vWorldPos;

  void main() {
    // CircleGeometry lies in local XY before -PI/2 X rotation -> local position.xy maps to basin radial plane
    vLocalXZ = position.xy;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_BASIN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uKeyLightDir;

  varying vec2 vLocalXZ;
  varying vec3 vWorldPos;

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

  // Analytical heightfield combining concentric fountain cascade ripples + wind capillary waves
  float waterHeight(vec2 p, float t) {
    float r = length(p);

    // Primary concentric wave train radiating outward from the 3rd-tier cascade impact (r ~ 2.85m)
    float dCascade = abs(r - 2.85);
    float cascadeWave = sin(r * 9.5 - t * 4.4) * exp(-dCascade * 0.45) * 0.018;
    float cascadeHarmonic = sin(r * 16.0 - t * 6.2 + 0.8) * exp(-dCascade * 0.65) * 0.008;

    // Secondary concentric ripples from the 12 parabolic water jets landing near r ~ 1.35m & r ~ 4.8m
    float jetInner = sin(r * 13.0 - t * 5.2) * exp(-abs(r - 1.45) * 0.9) * 0.011;
    float jetOuter = sin((r - 4.8) * 14.0 - t * 4.8) * exp(-abs(r - 4.8) * 1.1) * 0.009;

    // Organic cross-directional wind capillary ripples
    vec2 w1 = vec2(p.x * 2.3 + p.y * 1.4, p.y * 2.1 - p.x * 1.2);
    vec2 w2 = vec2(p.x * 4.1 - p.y * 2.9, p.y * 3.7 + p.x * 2.4);
    float cap1 = (noise2(w1 + vec2(t * 0.72, -t * 0.54)) - 0.5) * 0.015;
    float cap2 = (noise2(w2 + vec2(-t * 1.05, t * 0.88)) - 0.5) * 0.009;

    return cascadeWave + cascadeHarmonic + jetInner + jetOuter + cap1 + cap2;
  }

  void main() {
    vec2 p = vLocalXZ;
    float r = length(p);
    float t = uTime;

    // Finite-difference surface normal in world space (basin surface is horizontal XZ, +Y up)
    float eps = 0.045;
    float hC = waterHeight(p, t);
    float hX = waterHeight(p + vec2(eps, 0.0), t);
    float hY = waterHeight(p + vec2(0.0, eps), t);

    // Note: local +Y maps to world -Z after rotation-x = -PI/2
    vec3 N = normalize(vec3(-(hX - hC) / eps, 1.0, (hY - hC) / eps));
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotV = max(dot(N, V), 0.001);

    // Physically-based Schlick Fresnel for clear water (IOR 1.333 -> F0 = 0.02)
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);
    fresnel = clamp(fresnel * 0.92 + 0.05, 0.05, 0.94);

    // Sky reflection gradient aligned with SkyAndCloudsRig cerulean morning sky
    vec3 R = reflect(-V, N);
    float rUp = clamp(R.y, 0.0, 1.0);
    vec3 skyHorizon = vec3(0.76, 0.89, 0.99);
    vec3 skyMid     = vec3(0.26, 0.57, 0.91);
    vec3 skyZenith  = vec3(0.09, 0.34, 0.76);
    vec3 reflSky = mix(skyHorizon, skyMid, smoothstep(0.0, 0.32, rUp));
    reflSky = mix(reflSky, skyZenith, smoothstep(0.28, 0.92, rUp));

    // Soft reflected sunlit cumulus shimmer
    float cloudNoise = noise2(R.xz / (rUp + 0.35) * 1.8 + vec2(t * 0.015, 0.0));
    reflSky = mix(reflSky, vec3(0.96, 0.98, 1.0), smoothstep(0.52, 0.84, cloudNoise) * 0.32 * (1.0 - rUp * 0.5));

    // Shallow marble-tinted turquoise edge -> richer deep cerulean-aqua interior
    float radialDepth = smoothstep(5.95, 3.2, r) * smoothstep(1.05, 2.35, r);
    vec3 shallowCol = vec3(0.42, 0.77, 0.92);
    vec3 deepCol    = vec3(0.09, 0.41, 0.66);
    vec3 waterBody  = mix(shallowCol, deepCol, radialDepth * 0.72);

    // Subtle refracted underwater sunlight caustics dancing on the submerged marble floor
    vec2 cUv1 = p * 1.45 + N.xz * 0.55 + vec2(t * 0.35, -t * 0.25);
    vec2 cUv2 = p * 1.85 - N.xz * 0.45 + vec2(-t * 0.28, t * 0.32);
    float c1 = noise2(cUv1 * 2.2);
    float c2 = noise2(cUv2 * 2.2);
    float caustic = pow(clamp(1.0 - abs(c1 - c2) * 2.2, 0.0, 1.0), 4.0);
    waterBody += vec3(0.32, 0.56, 0.68) * caustic * 0.42;

    // Combine refracted water body with Fresnel sky reflection
    vec3 color = mix(waterBody, reflSky, fresnel);

    // Crisp GGX-like solar specular glints from both key morning sun & sky sun direction
    vec3 H1 = normalize(uKeyLightDir + V);
    float specKey = pow(max(dot(N, H1), 0.0), 220.0) * 1.45;
    float specBroad = pow(max(dot(N, H1), 0.0), 36.0) * 0.22;

    vec3 H2 = normalize(uSunDir + V);
    float specSky = pow(max(dot(N, H2), 0.0), 180.0) * 0.85;

    color += vec3(1.0, 0.97, 0.88) * (specKey + specBroad) + vec3(1.0, 0.95, 0.84) * specSky;

    // Delicate organic aerated foam where water curtains & jets disturb the surface
    float foamNoise = noise2(p * 3.8 + vec2(t * 0.65, -t * 0.5)) * 0.65
                    + noise2(p * 8.2 - vec2(t * 0.9, t * 0.7)) * 0.35;

    float cascadeRing = exp(-pow((r - 2.82) / 0.34, 2.0));
    float innerSplash = exp(-pow((r - 1.38) / 0.28, 2.0)) * 0.65;
    float rimMeniscus = smoothstep(5.68, 5.95, r) * 0.42;
    float foamMask = clamp((cascadeRing + innerSplash + rimMeniscus) * smoothstep(0.32, 0.78, foamNoise), 0.0, 0.82);

    color = mix(color, vec3(0.95, 0.985, 1.0), foamMask * 0.78);

    // Clear crystalline translucency: clearer looking straight down, more opaque at grazing angles & in foam
    float alpha = clamp(mix(0.72, 0.95, fresnel) + foamMask * 0.2, 0.72, 0.96);

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const WATER_CASCADE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_CASCADE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uFlowDir; // +1.0 for downward waterfall sheet, -1.0 for upward plume
  uniform float uBaseOpacity;
  uniform vec3 uKeyLightDir;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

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
    // Vertically stretched flowing streaks mimicking gravity-accelerated falling water filaments
    vec2 flowUv1 = vec2(vUv.x * 18.0, vUv.y * 2.4 + t * 2.15 * uFlowDir);
    vec2 flowUv2 = vec2(vUv.x * 34.0 + 3.7, vUv.y * 4.2 + t * 3.1 * uFlowDir);
    float s1 = noise2(flowUv1);
    float s2 = noise2(flowUv2);
    float streaks = smoothstep(0.24, 0.86, s1 * 0.62 + s2 * 0.38);

    // Soft top & bottom feathering so water curtains blend seamlessly into stone lips & pool splash
    float vFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
    float impactFoam = smoothstep(0.28, 0.0, vUv.y) * 0.45 + smoothstep(0.84, 1.0, vUv.y) * 0.3;

    vec3 N = normalize(gl_FrontFacing ? vNormalWorld : -vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.2);

    // Sunlit sparkling highlights along falling ribbons
    vec3 H = normalize(uKeyLightDir + V);
    float spec = pow(max(dot(N, H), 0.0), 48.0) * (0.45 + streaks * 0.65);

    vec3 waterTint = mix(vec3(0.68, 0.88, 0.98), vec3(0.96, 0.99, 1.0), clamp(streaks * 0.72 + impactFoam, 0.0, 1.0));
    vec3 color = waterTint + vec3(1.0, 0.97, 0.9) * spec * 0.65;

    float alpha = (uBaseOpacity * (0.42 + streaks * 0.68) + fresnel * 0.28 + impactFoam * 0.22) * vFade;
    alpha = clamp(alpha, 0.0, 0.86);

    if (alpha < 0.01) discard;

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createFountainBasinWaterMaterial(sunWorldDir: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunWorldDir.clone().normalize() },
      uKeyLightDir: { value: new THREE.Vector3(52, 62, 68).normalize() },
    },
    vertexShader: WATER_BASIN_VERTEX_SHADER,
    fragmentShader: WATER_BASIN_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
}

export function createFountainCascadeMaterial(
  flowDir: 1 | -1,
  baseOpacity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFlowDir: { value: flowDir },
      uBaseOpacity: { value: baseOpacity },
      uKeyLightDir: { value: new THREE.Vector3(52, 62, 68).normalize() },
    },
    vertexShader: WATER_CASCADE_VERTEX_SHADER,
    fragmentShader: WATER_CASCADE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
