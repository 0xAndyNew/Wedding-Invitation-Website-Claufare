"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import {
  COUPE_GLASS_HEIGHT,
  TOWER_MIRROR_TOP_Y,
  TOWER_PLINTH_TOP_Y,
} from "@/world/stage/champagneTowerGeometry";

interface ChampagneTowerSmokeProps {
  wireframe: boolean;
}

const NOOP_RAYCAST = () => null;
const SMOKE_PUFF_COUNT = 168;

// Peak glass rim sits at TOWER_PLINTH_TOP_Y + 5 * COUPE_GLASS_HEIGHT ≈ 2.49m
const PEAK_RIM_Y = TOWER_PLINTH_TOP_Y + 5 * COUPE_GLASS_HEIGHT;

let cachedVolumetricSmokeTex: THREE.CanvasTexture | null = null;

/**
 * Generates a high-detail 512x512 organic FBM/turbulence dry-ice smoke puff texture
 * (channel R = soft cloud body density, channel G = wispy filament detail, channel B = radial falloff).
 * Zero hard circular borders — every puff breaks up like genuine photographed CO2 vapor.
 */
export function getVolumetricSmokeTexture(): THREE.CanvasTexture {
  if (cachedVolumetricSmokeTex) return cachedVolumetricSmokeTex;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const dst = img.data;

  // Deterministic fast periodic value noise
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  let seed = 884217;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 256; i++) {
    vals[i] = rand();
    perm[i] = i;
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

  const vNoise = (x: number, y: number, p: number) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const wrap = (n: number) => ((n % p) + p) % p;
    const ix0 = wrap(x0) & 255;
    const ix1 = wrap(x0 + 1) & 255;
    const iy0 = wrap(y0) & 255;
    const iy1 = wrap(y0 + 1) & 255;
    const a = vals[perm[(perm[ix0] + iy0) & 255]];
    const b = vals[perm[(perm[ix1] + iy0) & 255]];
    const c = vals[perm[(perm[ix0] + iy1) & 255]];
    const d = vals[perm[(perm[ix1] + iy1) & 255]];
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };

  const fbm = (u: number, v: number, baseFreq: number, octaves: number) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let f = baseFreq;
    for (let o = 0; o < octaves; o++) {
      sum += amp * vNoise(u * f, v * f, f);
      norm += amp;
      amp *= 0.52;
      f *= 2;
    }
    return sum / norm;
  };

  for (let py = 0; py < size; py++) {
    const v = py / size;
    const dy = (v - 0.5) * 2.0;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const dx = (u - 0.5) * 2.0;
      const dist = Math.hypot(dx, dy);

      // Domain-warped organic cloud curl
      const warpX = fbm(u + 0.13, v + 0.27, 3, 3) - 0.5;
      const warpY = fbm(u + 0.61, v + 0.43, 3, 3) - 0.5;
      const wu = u + warpX * 0.24;
      const wv = v + warpY * 0.24;

      const bodyNoise = fbm(wu, wv, 4, 4);
      const wispNoise = fbm(wu * 1.4 + 0.2, wv * 1.4 - 0.15, 6, 4);

      // Soft radial mask warped gently by FBM so silhouette is ragged and cloudy, never round!
      const warpedDist = dist + (bodyNoise - 0.5) * 0.34;
      const radial = Math.max(0, 1.0 - warpedDist * warpedDist);
      const smoothRadial = radial * radial * (3.0 - 2.0 * radial);

      const density = THREE.MathUtils.clamp(smoothRadial * (0.48 + bodyNoise * 0.82), 0, 1);
      const wisp = THREE.MathUtils.clamp(wispNoise, 0, 1);

      const idx = (py * size + px) * 4;
      dst[idx] = Math.round(density * 255);
      dst[idx + 1] = Math.round(wisp * 255);
      dst[idx + 2] = Math.round(smoothRadial * 255);
      dst[idx + 3] = Math.round(density * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  cachedVolumetricSmokeTex = tex;
  return tex;
}

/**
 * Photorealistic GPU-animated 3D Volumetric Dry-Ice Smoke System for the Champagne Tower
 * inspired directly by the Mipec Palace photograph:
 *  - Layer 0 (28 puffs): Boiling dense dry-ice crown erupting from the peak & 2nd-tier coupes
 *  - Layer 1 (56 puffs): Iconic dramatic diagonal smoke waterfall spilling right-front down the flank
 *  - Layer 2 (26 puffs): Ethereal wispy CO2 plumes rising & fanning upward above the pouring stream
 *  - Layer 3 (26 puffs): Soft dry-ice blanket rolling horizontally across the mirrored tabletop & roses
 */
export function ChampagneTowerSmoke({ wireframe }: ChampagneTowerSmokeProps) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const nightMode = useWeddingStore((s) => s.nightMode);
  const nightMixRef = useRef(nightMode ? 1 : 0);

  const smokeTex = useMemo(() => getVolumetricSmokeTexture(), []);

  const instGeo = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.attributes.position = base.attributes.position;
    geo.attributes.uv = base.attributes.uv;
    base.dispose();

    const aLayer = new Float32Array(SMOKE_PUFF_COUNT);
    const aPhase = new Float32Array(SMOKE_PUFF_COUNT);
    const aSeed = new Float32Array(SMOKE_PUFF_COUNT * 4);

    let s = 314901;
    const rng = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < SMOKE_PUFF_COUNT; i++) {
      let layer = 0;
      if (i < 36) layer = 0; // Boiling dry-ice crown erupting from peak & tier 3
      else if (i < 104) layer = 1; // Iconic dramatic diagonal cascading dry-ice waterfall
      else if (i < 138) layer = 2; // Rising ethereal vapor wisps ("khói bốc lên")
      else layer = 3; // Mirrored tabletop blanket

      aLayer[i] = layer;
      aPhase[i] = rng();
      aSeed[i * 4 + 0] = rng(); // spread / angle seed
      aSeed[i * 4 + 1] = rng(); // scale variance
      aSeed[i * 4 + 2] = rng(); // swirl / curl frequency
      aSeed[i * 4 + 3] = rng(); // initial spin angle
    }

    geo.setAttribute("aLayer", new THREE.InstancedBufferAttribute(aLayer, 1));
    geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(aPhase, 1));
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(aSeed, 4));
    geo.instanceCount = SMOKE_PUFF_COUNT;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.25, 2.0, 0.15), 2.4);
    return geo;
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSmokeTex: { value: smokeTex },
      uPeakY: { value: PEAK_RIM_Y },
      uTableY: { value: TOWER_MIRROR_TOP_Y + 0.04 },
      uNightMix: { value: 0 },
    }),
    [smokeTex],
  );

  useEffect(() => {
    return () => {
      instGeo.dispose();
    };
  }, [instGeo]);

  useFrame((state, delta) => {
    const targetNight = nightMode ? 1 : 0;
    nightMixRef.current += (targetNight - nightMixRef.current) * Math.min(1, delta * 2.5);
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = state.clock.elapsedTime;
      matRef.current.uniforms.uNightMix.value = nightMixRef.current;
    }
  });

  if (wireframe) return null;

  return (
    <mesh geometry={instGeo} frustumCulled={false} raycast={NOOP_RAYCAST} renderOrder={8}>
      <shaderMaterial
        ref={matRef}
        uniforms={uniforms}
        transparent
        depthTest
        depthWrite={false}
        blending={THREE.NormalBlending}
        vertexShader={/* glsl */ `
          attribute float aLayer;
          attribute float aPhase;
          attribute vec4 aSeed;

          uniform float uTime;
          uniform float uPeakY;
          uniform float uTableY;

          varying vec2 vUv;
          varying float vLife;
          varying float vLayer;
          varying float vRoseGlow;
          varying vec2 vNoiseShift;
          varying float vRot;

          void main() {
            vUv = uv;
            vLayer = aLayer;

            float speed = 0.19;
            if (aLayer < 0.5) speed = 0.26;
            else if (aLayer < 1.5) speed = 0.15 + aSeed.z * 0.06;
            else if (aLayer < 2.5) speed = 0.21 + aSeed.z * 0.07;
            else speed = 0.13 + aSeed.z * 0.05;

            float life = fract(uTime * speed + aPhase);
            vLife = life;

            float ang = aSeed.x * 6.2831853;
            float swirl = uTime * (0.45 + aSeed.z * 0.45) + aSeed.w * 6.2831853;
            vec3 pos = vec3(0.0);
            float puffSize = 0.36;
            float roseProximity = 0.0;

            if (aLayer < 0.5) {
              // LAYER 0: Dense boiling dry-ice vapor directly erupting from Peak (Tier 4) & Tier 3 rims
              float isUpper = step(0.35, aSeed.y);
              float startY = mix(uPeakY - 0.24, uPeakY + 0.01, isUpper);
              float startR = mix(0.14, 0.05, isUpper);
              float outR = startR + life * (0.28 + aSeed.z * 0.14);
              // Bias slightly toward +X (right cascade start) while wrapping around top glass
              float biasX = life * 0.16;
              pos = vec3(
                cos(ang + swirl * 0.25) * outR + biasX,
                startY + sin(life * 3.14159) * 0.11 - life * 0.08,
                sin(ang + swirl * 0.25) * outR * 0.85 + 0.04
              );
              puffSize = mix(0.18, 0.48, life) * (0.8 + aSeed.y * 0.45);
              roseProximity = 0.92 * (1.0 - life * 0.45);
            } else if (aLayer < 1.5) {
              // LAYER 1: Dramatic diagonal billowing dry-ice waterfall pouring down right-front flank (Mipec Palace hero look!)
              float curveT = pow(life, 0.88);
              float fanSpread = (aSeed.x - 0.38) * 0.52;
              float cascadeX = 0.06 + curveT * (0.86 + aSeed.y * 0.42) + sin(swirl + life * 4.0) * (0.06 + life * 0.09);
              float cascadeY = mix(uPeakY + 0.02, uTableY + 0.05, pow(life, 1.08))
                + cos(swirl * 0.8 + life * 3.0) * 0.05;
              float cascadeZ = 0.06 + fanSpread * (0.35 + curveT * 1.05) + cos(swirl * 0.7 + aSeed.w * 5.0) * (0.06 + life * 0.08);
              pos = vec3(cascadeX, cascadeY, cascadeZ);
              puffSize = mix(0.24, 0.78, pow(life, 0.72)) * (0.78 + aSeed.y * 0.52);
              roseProximity = smoothstep(0.95, 0.08, life) * 0.65;
            } else if (aLayer < 2.5) {
              // LAYER 2: Rising wispy CO2 vapor trails lifting upward from pouring top glass ("khói bốc lên")
              float liftX = 0.04 + life * (0.42 + aSeed.x * 0.45) + sin(swirl * 0.9 + life * 4.2) * (0.05 + life * 0.12);
              float liftY = uPeakY - 0.04 + life * (0.64 + aSeed.y * 0.26);
              float liftZ = (aSeed.z - 0.45) * (0.18 + life * 0.48) + cos(swirl * 0.75) * 0.07;
              pos = vec3(liftX, liftY, liftZ);
              puffSize = mix(0.22, 0.66, pow(life, 0.8)) * (0.8 + aSeed.y * 0.42);
              roseProximity = (1.0 - life) * 0.55;
            } else {
              // LAYER 3: Heavy dry-ice mist blanket rolling outward over mirrored tabletop & roses
              float tableAng = aSeed.x * 6.2831853;
              // Slightly denser on the right-front where the cascade lands
              float rStart = 0.36 + aSeed.z * 0.16;
              float rEnd = 1.02 + aSeed.y * 0.26;
              float rNow = mix(rStart, rEnd, pow(life, 0.78));
              float spillDrop = smoothstep(0.94, 1.24, rNow) * 0.18;
              pos = vec3(
                cos(tableAng) * rNow + 0.16,
                uTableY + 0.04 + sin(life * 3.14159) * 0.12 - spillDrop,
                sin(tableAng) * rNow + 0.06
              );
              puffSize = mix(0.32, 0.74, life) * (0.82 + aSeed.y * 0.38);
              roseProximity = (1.0 - life * 0.6) * 0.45;
            }

            vRoseGlow = roseProximity;
            vNoiseShift = vec2(aSeed.w * 2.3 + uTime * 0.06, aSeed.z * 1.9 - uTime * 0.05);

            // Spin each smoke billow gently as it travels
            float spinDir = aSeed.w > 0.5 ? 1.0 : -1.0;
            float rot = aSeed.w * 6.2831853 + life * 1.35 * spinDir;
            vRot = rot;

            float c = cos(rot);
            float s = sin(rot);
            vec2 corner = vec2(
              position.x * c - position.y * s,
              position.x * s + position.y * c
            ) * puffSize;

            // True view-space camera billboarding (looks fully 3D from every 360° camera angle!)
            vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
            mvPos.xy += corner;
            gl_Position = projectionMatrix * mvPos;
          }
        `}
        fragmentShader={/* glsl */ `
          uniform sampler2D uSmokeTex;
          uniform float uNightMix;

          varying vec2 vUv;
          varying float vLife;
          varying float vLayer;
          varying float vRoseGlow;
          varying vec2 vNoiseShift;
          varying float vRot;

          void main() {
            // Sample primary billowing cloud shape + counter-scrolling internal FBM wisps
            vec4 baseSample = texture2D(uSmokeTex, vUv);
            vec2 scrollUv = fract(vUv * 1.35 + vNoiseShift);
            vec4 detailSample = texture2D(uSmokeTex, scrollUv);

            float cloudBody = baseSample.r;
            float wispDetail = mix(baseSample.g, detailSample.g, 0.55);
            float radialMask = baseSample.b;

            // Organic noise-driven dissipation: wispy trails break apart into lacy CO2 strands as they age
            float fadeIn = smoothstep(0.0, 0.16, vLife);
            float fadeOut = 1.0 - smoothstep(0.54, 1.0, vLife);
            float lifeEnv = fadeIn * fadeOut;

            float combined = cloudBody * (0.56 + 0.72 * wispDetail);
            float erodeEdge = mix(0.14, 0.48, smoothstep(0.45, 1.0, vLife));
            float alpha = smoothstep(erodeEdge, erodeEdge + 0.36, combined) * radialMask * lifeEnv;

            // Layer-tuned photographic opacity (crisp billowing curl-wisps clearly readable in day & night!)
            float layerOpacity = 0.64;
            if (vLayer < 0.5) layerOpacity = 0.72;
            else if (vLayer < 1.5) layerOpacity = 0.66;
            else if (vLayer < 2.5) layerOpacity = 0.52;
            else layerOpacity = 0.46;

            alpha *= layerOpacity;
            if (alpha < 0.012) discard;

            // Volumetric 3D puff shading: luminous pure-white dry-ice crest + cool-lavender/rosé shadow depth
            // Gives photographic billowing cloud relief even over bright daytime ivory walls!
            float lightRamp = clamp(vUv.y * 0.5 + wispDetail * 0.5, 0.0, 1.0);

            vec3 dayCrest = vec3(1.00, 1.00, 1.00);
            vec3 dayShadow = vec3(0.76, 0.78, 0.88);
            vec3 dayRoseTint = vec3(0.99, 0.68, 0.82);

            vec3 nightCrest = vec3(0.96, 0.97, 1.00);
            vec3 nightShadow = vec3(0.58, 0.52, 0.74);
            vec3 nightRoseTint = vec3(1.00, 0.52, 0.76);

            vec3 crestCol = mix(dayCrest, nightCrest, uNightMix);
            vec3 shadowCol = mix(dayShadow, nightShadow, uNightMix);
            vec3 roseCol = mix(dayRoseTint, nightRoseTint, uNightMix);

            vec3 smokeCol = mix(shadowCol, crestCol, smoothstep(0.14, 0.86, lightRamp));
            // Rosé champagne internal glow scattering softly through nearby dry-ice vapor
            smokeCol = mix(smokeCol, roseCol, vRoseGlow * (0.42 + 0.18 * uNightMix) * (1.0 - lightRamp * 0.3));

            gl_FragColor = vec4(smokeCol, alpha);
          }
        `}
      />
    </mesh>
  );
}
