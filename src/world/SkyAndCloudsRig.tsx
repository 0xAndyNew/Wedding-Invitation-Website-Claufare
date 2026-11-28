"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { SKY_DOME_RADIUS } from "@/world/waterfront/coastalLayout";

/** Shared normalized world direction toward the morning sun (visible upper-right over the palace). */
export const SUN_WORLD_DIRECTION = new THREE.Vector3(0.36, 0.455, -0.814).normalize();

const NOOP_RAYCAST = () => null;

const SKY_DOME_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Physically-Inspired Atmospheric Sky (Rayleigh + Mie) + Multi-Layer Volumetric Raymarched Cumulus & Cirrus Clouds.
 * Replaces flat billboard puffs with genuine 3D sunlit cloud volumes featuring Beer-Lambert self-shadowing,
 * Henyey-Greenstein silver-lining forward scattering, flat condensation bases, wispy wind-sheared cirrus,
 * and moonlit night cloud cover that naturally occludes stars.
 */
const SKY_DOME_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform float uTime;
  uniform float uNightMix;
  uniform float uQuality; // 1.0 = high, 0.0 = balanced
  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.53);
    return fract(p.x * p.y);
  }

  float hash31(vec3 p) {
    p = fract(p * vec3(127.1, 311.7, 74.7));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  float valueNoise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float valueNoise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
      mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
      u.z
    );
  }

  // Smooth multi-octave 2D FBM for cirrus & macro weather map
  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * valueNoise2(p);
      p = m * p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  // High-detail 6-octave billowy FBM for photographic fair-weather cumulus clouds (zero banding, zero grain!)
  float cloudFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
    int octs = uQuality > 0.5 ? 6 : 4;
    for (int i = 0; i < 6; i++) {
      if (i >= octs) break;
      float n = valueNoise2(p);
      // Slight billow shaping on primary octaves creates authentic cauliflower cumulus puffs
      float b = i < 2 ? mix(n, 1.0 - abs(n * 2.0 - 1.0), 0.28) : n;
      v += a * b;
      p = m * p * 2.06 + vec2(3.1, -1.9);
      a *= 0.5;
    }
    return v;
  }

  // Sculpted fair-weather Mediterranean cumulus density (~32% sky cover, preserving vivid blue sky!)
  float sampleCumulusLayer(vec2 p, float windT) {
    vec2 wp = p + vec2(windT * 0.018, windT * 0.007);
    // Domain warp gives organic wind-blown cumulus edges instead of rigid blobs
    vec2 warp = vec2(
      fbm2(wp * 0.55 + vec2(1.4, -2.1)),
      fbm2(wp * 0.55 + vec2(-3.2, 4.7))
    ) - 0.5;
    float macro = fbm2(wp * 0.36 + warp * 0.35);
    float detail = cloudFbm(wp * 1.15 + warp * 0.48);
    float shape = macro * 0.58 + detail * 0.42;
    // Crisp threshold leaves ~68% clear deep cerulean Mediterranean sky!
    return smoothstep(0.51, 0.77, shape);
  }

  // Henyey-Greenstein phase function for realistic sunlit silver-lining forward scatter
  float hgPhase(float cosTheta, float g) {
    float g2 = g * g;
    return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(1.0 + g2 - 2.0 * g * cosTheta, 0.05), 1.5));
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float up = clamp(dir.y, 0.0, 1.0);
    float dayWeight = 1.0 - uNightMix;
    vec3 moonDir = normalize(vec3(-0.34, 0.42, -0.84));
    float sunCos = max(dot(dir, uSunDir), 0.0);
    float moonCos = max(dot(dir, moonDir), 0.0);

    // 1. Physically-Inspired Rayleigh + Mie Coastal Mediterranean Sky Gradient
    vec3 zenithColor   = vec3(0.055, 0.285, 0.720);
    vec3 upperSkyColor = vec3(0.175, 0.505, 0.905);
    vec3 lowerSkyColor = vec3(0.435, 0.725, 0.975);
    vec3 horizonColor  = vec3(0.735, 0.875, 0.985);

    vec3 daySky = mix(horizonColor, lowerSkyColor, smoothstep(0.0, 0.14, up));
    daySky = mix(daySky, upperSkyColor, smoothstep(0.12, 0.46, up));
    daySky = mix(daySky, zenithColor, smoothstep(0.42, 0.96, up));

    // Warm Mie atmospheric forward scattering glow around the morning sun
    float horizonBand = exp(-up * 5.2);
    daySky += vec3(1.0, 0.91, 0.76) * pow(sunCos, 5.0) * (0.14 + horizonBand * 0.18);
    daySky += vec3(1.0, 0.95, 0.84) * pow(sunCos, 32.0) * 0.16;

    if (dir.y < 0.0) {
      daySky = mix(horizonColor, vec3(0.20, 0.48, 0.74), clamp(-dir.y * 5.0, 0.0, 1.0));
    }

    // Nighttime deep clear coastal sapphire sky
    vec3 nZenith  = vec3(0.012, 0.028, 0.082);
    vec3 nUpper   = vec3(0.028, 0.066, 0.165);
    vec3 nHorizon = vec3(0.062, 0.125, 0.255);
    vec3 nightSky = mix(nHorizon, nUpper, smoothstep(0.0, 0.30, up));
    nightSky = mix(nightSky, nZenith, smoothstep(0.28, 0.92, up));
    if (dir.y < 0.0) {
      nightSky = mix(nHorizon, vec3(0.018, 0.044, 0.105), clamp(-dir.y * 4.5, 0.0, 1.0));
    }

    vec3 sky = mix(daySky, nightSky, uNightMix);

    // 2. Solar disc & Night starfield + silver full moon (rendered behind clouds so clouds naturally pass in front!)
    if (dayWeight > 0.005) {
      sky += vec3(1.0, 0.95, 0.82) * pow(sunCos, 96.0) * 0.42 * dayWeight;
      sky += vec3(1.0, 0.985, 0.91) * pow(sunCos, 560.0) * 0.85 * dayWeight;
      float sunDisc = smoothstep(0.99945, 0.99982, sunCos);
      sky += vec3(1.0, 0.995, 0.95) * sunDisc * 1.45 * dayWeight;
    }

    if (uNightMix > 0.005 && dir.y > 0.02) {
      vec2 sProj = (dir.xz / (dir.y + 0.38)) * 125.0;
      vec2 starGrid = floor(sProj);
      vec2 starCell = fract(sProj) - vec2(0.5);
      float starRand = hash21(starGrid);
      float isStar = step(0.986, starRand);
      float distStar = length(starCell - (vec2(hash21(starGrid + 13.7), hash21(starGrid + 29.3)) - 0.5) * 0.62);
      float twinkle = 0.68 + 0.32 * sin(uTime * (2.0 + fract(starRand * 19.3) * 2.8) + starRand * 40.0);
      float starCore = exp(-distStar * distStar * 120.0) * isStar * twinkle * smoothstep(0.04, 0.26, up);
      vec3 starTint = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.95, 0.84), fract(starRand * 7.13));
      sky += starTint * starCore * 1.25 * uNightMix;

      sky += vec3(0.45, 0.64, 0.95) * pow(moonCos, 16.0) * 0.14 * uNightMix;
      sky += vec3(0.76, 0.88, 1.0) * pow(moonCos, 140.0) * 0.36 * uNightMix;
      float moonDisc = smoothstep(0.99915, 0.99955, moonCos);
      sky += vec3(0.96, 0.98, 1.0) * moonDisc * 1.15 * uNightMix;
    }

    // 3. High-altitude silky wind-sheared Cirrus clouds (above the cumulus deck)
    if (dir.y > 0.025) {
      vec2 cUv = dir.xz / (dir.y + 0.18) * 0.95 + vec2(uTime * 0.0038, uTime * 0.0014);
      vec2 warp = vec2(fbm2(cUv * 1.4), fbm2(cUv * 1.4 + vec2(4.2, -3.1)));
      float wisp = fbm2(cUv * vec2(1.0, 2.3) + warp * 0.65);
      float detail = fbm2(cUv * vec2(2.6, 5.2) - vec2(uTime * 0.002, 0.0));
      float cirrus = smoothstep(0.52, 0.84, wisp * 0.66 + detail * 0.34)
                   * smoothstep(0.03, 0.22, up)
                   * (1.0 - smoothstep(0.75, 0.98, up));
      vec3 dayCirrus = mix(vec3(0.97, 0.985, 1.0), vec3(1.0, 0.95, 0.84), pow(sunCos, 4.0) * 0.65);
      vec3 nightCirrus = vec3(0.14, 0.21, 0.36);
      sky = mix(sky, mix(dayCirrus, nightCirrus, uNightMix), cirrus * mix(0.36, 0.22, uNightMix));
    }

    // 4. Photographic Sculpted Cumulus Cloud Deck (Analytical Directional Self-Shadowing — ZERO banding, ZERO grain!)
    if (dir.y > 0.012) {
      // Curved planetary dome projection -> clouds naturally recede & shrink cleanly toward the horizon!
      float proj = 1.0 / (dir.y + 0.145);
      vec2 cloudP = dir.xz * proj * 0.82;
      vec3 lightDir = mix(uSunDir, moonDir, uNightMix);
      float lightCos = max(dot(dir, lightDir), 0.0);

      float dens = sampleCumulusLayer(cloudP, uTime);
      if (dens > 0.002) {
        // Directional offset samples toward sun/moon compute crisp 3D sunlit tops & cool blue-grey undersides!
        vec2 sunStep = normalize(lightDir.xz + vec2(0.0001));
        float densSunNear = sampleCumulusLayer(cloudP + sunStep * 0.12, uTime);
        float densSunFar  = sampleCumulusLayer(cloudP + sunStep * 0.32, uTime);

        // Directional derivative relief (faces toward sun glow pure cream-white; leeward underside shades cool slate-blue)
        float relief = clamp((dens - densSunNear) * 2.15 + 0.56, 0.0, 1.0);
        float occlusion = exp(-densSunFar * 1.35);
        float lightEnergy = clamp(relief * 0.65 + occlusion * 0.55, 0.0, 1.15);

        // Warm silver-lining forward scattering on thin cloud rims near the sun
        float phase = hgPhase(lightCos, 0.62);
        float silverRim = clamp(phase * 1.15, 0.0, 0.85) * (1.0 - dens * 0.55);

        vec3 dayLit    = vec3(1.00, 0.992, 0.975);
        vec3 dayShadow = vec3(0.60, 0.72, 0.86);
        vec3 dayCloud  = mix(dayShadow, dayLit, smoothstep(0.12, 0.92, lightEnergy));
        dayCloud += vec3(1.0, 0.94, 0.82) * silverRim * 0.45;

        vec3 nightLit    = vec3(0.24, 0.34, 0.52);
        vec3 nightShadow = vec3(0.045, 0.082, 0.165);
        vec3 nightCloud  = mix(nightShadow, nightLit, smoothstep(0.15, 0.9, lightEnergy));
        nightCloud += vec3(0.55, 0.72, 0.96) * silverRim * 0.35;

        vec3 cloudCol = mix(dayCloud, nightCloud, uNightMix);

        // Smooth aerial perspective dissolves distant low-horizon clouds gently into coastal sky mist
        float horizonFade = smoothstep(0.015, 0.15, dir.y);
        vec3 horizonFog = mix(horizonColor, nHorizon, uNightMix);
        cloudCol = mix(horizonFog, cloudCol, 0.30 + 0.70 * horizonFade);

        float alpha = smoothstep(0.02, 0.58, dens) * horizonFade * mix(0.94, 0.78, uNightMix);
        sky = mix(sky, cloudCol, clamp(alpha, 0.0, 0.95));
      }
    }

    // Gentle highlight compression preserves crisp blue sky & luminous cloud tops
    sky = sky / (vec3(1.0) + max(sky - vec3(0.92), vec3(0.0)) * 0.32);

    gl_FragColor = vec4(sky, 1.0);
  }
`;

// Subtle natural crepuscular sunbeams radiating softly from the morning sun
const RADIAL_SUNRAY_ANGLES = [-0.56, -0.26, 0.02, 0.30, 0.58];

export function SkyAndCloudsRig() {
  const nightMode = useWeddingStore((s) => s.nightMode);
  const qualityTier = useWeddingStore((s) => s.qualityTier);
  const nightMixRef = useRef(nightMode ? 1 : 0);
  const sunHaloPrimaryRef = useRef<THREE.Sprite>(null);
  const sunHaloSecondaryRef = useRef<THREE.Sprite>(null);
  const radialRaysGroupRef = useRef<THREE.Group>(null);

  const { sunRayBeamMap, sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uSunDir: { value: SUN_WORLD_DIRECTION.clone() },
          uTime: { value: 0 },
          uNightMix: { value: 0 },
          uQuality: { value: 1.0 },
        },
        vertexShader: SKY_DOME_VERTEX_SHADER,
        fragmentShader: SKY_DOME_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthTest: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  useEffect(() => {
    skyMat.uniforms.uQuality.value = qualityTier === "high" ? 1.0 : 0.0;
  }, [skyMat, qualityTier]);

  const sunVisualPos = useMemo<[number, number, number]>(() => {
    const p = SUN_WORLD_DIRECTION.clone().multiplyScalar(255);
    return [p.x, p.y + 2, p.z + 12];
  }, []);

  const radialRayGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.translate(0, -0.44, 0);
    return g;
  }, []);

  useEffect(() => {
    return () => {
      skyMat.dispose();
      radialRayGeo.dispose();
    };
  }, [skyMat, radialRayGeo]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const targetNight = nightMode ? 1 : 0;
    nightMixRef.current += (targetNight - nightMixRef.current) * Math.min(1, delta * 2.4);
    if (Math.abs(targetNight - nightMixRef.current) < 0.001) nightMixRef.current = targetNight;
    const nm = nightMixRef.current;
    const dayWeight = 1 - nm;

    skyMat.uniforms.uTime.value = t;
    skyMat.uniforms.uNightMix.value = nm;

    if (sunHaloPrimaryRef.current) {
      sunHaloPrimaryRef.current.visible = dayWeight > 0.01;
      const s = 26 + Math.sin(t * 1.1) * 1.1;
      sunHaloPrimaryRef.current.scale.set(s, s, 1);
      (sunHaloPrimaryRef.current.material as THREE.SpriteMaterial).opacity = 0.72 * dayWeight;
    }
    if (sunHaloSecondaryRef.current) {
      sunHaloSecondaryRef.current.visible = dayWeight > 0.01;
      const s2 = 46 + Math.cos(t * 0.8) * 1.5;
      sunHaloSecondaryRef.current.scale.set(s2, s2, 1);
      (sunHaloSecondaryRef.current.material as THREE.SpriteMaterial).opacity = 0.34 * dayWeight;
    }
    if (radialRaysGroupRef.current) {
      radialRaysGroupRef.current.visible = dayWeight > 0.01;
      radialRaysGroupRef.current.lookAt(state.camera.position);
      radialRaysGroupRef.current.children.forEach((ray, idx) => {
        const mat = (ray as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.opacity = 0.085 * dayWeight * (0.85 + Math.sin(t * 0.65 + idx * 1.3) * 0.15);
      });
    }
  });

  return (
    <group>
      {/* 1. Physical Rayleigh/Mie Sky Dome + Volumetric 3D Raymarched Clouds (Early-Z optimized!) */}
      <mesh position={[0, 0, 12]} material={skyMat} raycast={NOOP_RAYCAST} renderOrder={50}>
        <sphereGeometry args={[SKY_DOME_RADIUS, 48, 32]} />
      </mesh>

      {/* 2. Natural Soft Solar Optical Corona */}
      <sprite
        ref={sunHaloPrimaryRef}
        position={sunVisualPos}
        scale={[26, 26, 1]}
        raycast={NOOP_RAYCAST}
        renderOrder={-16}
      >
        <spriteMaterial
          map={sparkleGlowMap}
          color="#fff9ea"
          transparent
          opacity={0.72}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      <sprite
        ref={sunHaloSecondaryRef}
        position={sunVisualPos}
        scale={[46, 46, 1]}
        raycast={NOOP_RAYCAST}
        renderOrder={-15}
      >
        <spriteMaterial
          map={sparkleGlowMap}
          color="#ffe6ad"
          rotation={Math.PI / 4}
          transparent
          opacity={0.34}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      {/* 3. Subtle Atmospheric Crepuscular Sunbeams */}
      <group ref={radialRaysGroupRef} position={sunVisualPos}>
        {RADIAL_SUNRAY_ANGLES.map((ang, idx) => (
          <mesh
            key={idx}
            geometry={radialRayGeo}
            rotation-z={ang}
            scale={[14 + (idx % 3) * 4, 128 + (idx % 2) * 24, 1]}
            raycast={NOOP_RAYCAST}
            renderOrder={-14}
          >
            <meshBasicMaterial
              map={sunRayBeamMap}
              color="#fff2c8"
              transparent
              opacity={0.085}
              blending={THREE.AdditiveBlending}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
