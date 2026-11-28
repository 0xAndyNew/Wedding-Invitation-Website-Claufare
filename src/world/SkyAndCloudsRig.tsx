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

const SKY_DOME_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform float uTime;
  uniform float uNightMix;
  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbmCirrus(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += amp * valueNoise(p);
      p = rot * p * 2.07;
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float up = clamp(dir.y, 0.0, 1.0);
    float dayWeight = 1.0 - uNightMix;

    // Clear photographic cerulean day sky gradient
    vec3 zenithColor   = vec3(0.075, 0.345, 0.800);
    vec3 upperSkyColor = vec3(0.195, 0.545, 0.940);
    vec3 lowerSkyColor = vec3(0.455, 0.740, 0.985);
    vec3 horizonColor  = vec3(0.765, 0.900, 0.995);

    vec3 daySky = mix(horizonColor, lowerSkyColor, smoothstep(0.0, 0.16, up));
    daySky = mix(daySky, upperSkyColor, smoothstep(0.14, 0.48, up));
    daySky = mix(daySky, zenithColor, smoothstep(0.44, 0.96, up));
    if (dir.y < 0.0) {
      daySky = mix(horizonColor, vec3(0.24, 0.54, 0.78), clamp(-dir.y * 5.0, 0.0, 1.0));
    }

    // Royal romantic starry midnight sapphire gradient
    vec3 nZenith  = vec3(0.014, 0.032, 0.088);
    vec3 nUpper   = vec3(0.032, 0.072, 0.175);
    vec3 nHorizon = vec3(0.068, 0.132, 0.265);
    vec3 nightSky = mix(nHorizon, nUpper, smoothstep(0.0, 0.32, up));
    nightSky = mix(nightSky, nZenith, smoothstep(0.28, 0.92, up));
    if (dir.y < 0.0) {
      nightSky = mix(nHorizon, vec3(0.020, 0.048, 0.115), clamp(-dir.y * 4.5, 0.0, 1.0));
    }

    vec3 sky = mix(daySky, nightSky, uNightMix);

    float sunCos = max(dot(dir, uSunDir), 0.0);

    // High-altitude feathery cirrus clouds
    if (dir.y > 0.03) {
      vec2 skyUv = dir.xz / (dir.y + 0.22) * 1.35 + vec2(uTime * 0.0045, uTime * 0.0018);
      float wisp = fbmCirrus(skyUv * vec2(1.0, 1.55));
      float wispDetail = fbmCirrus(skyUv * 2.85 - vec2(uTime * 0.0025, 0.0));
      float cirrusMask = smoothstep(0.48, 0.82, wisp * 0.68 + wispDetail * 0.32)
                       * smoothstep(0.05, 0.25, up)
                       * (1.0 - smoothstep(0.78, 0.98, up));
      vec3 dayCirrus = mix(vec3(0.98, 0.995, 1.0), vec3(1.0, 0.97, 0.88), pow(sunCos, 5.0) * 0.6);
      vec3 nightCirrus = vec3(0.16, 0.24, 0.42);
      sky = mix(sky, mix(dayCirrus, nightCirrus, uNightMix), cirrusMask * mix(0.42, 0.22, uNightMix));
    }

    // Daytime solar corona + crisp golden-white solar disc
    if (dayWeight > 0.005) {
      sky += vec3(1.0, 0.91, 0.70) * pow(sunCos, 10.0) * 0.16 * dayWeight;
      sky += vec3(1.0, 0.95, 0.80) * pow(sunCos, 85.0) * 0.48 * dayWeight;
      sky += vec3(1.0, 0.98, 0.90) * pow(sunCos, 520.0) * 0.95 * dayWeight;
      float sunDisc = smoothstep(0.99945, 0.99982, sunCos);
      sky += vec3(1.0, 0.995, 0.95) * sunDisc * 1.55 * dayWeight;
    }

    // Nighttime crisp twinkling starfield + soft silver full moon aura
    if (uNightMix > 0.005 && dir.y > 0.02) {
      vec2 starGrid = floor((dir.xz / (dir.y + 0.38)) * 115.0);
      vec2 starCell = fract((dir.xz / (dir.y + 0.38)) * 115.0) - vec2(0.5);
      float starRand = hash21(starGrid);
      float isStar = step(0.986, starRand);
      float distStar = length(starCell - (vec2(hash21(starGrid + 13.7), hash21(starGrid + 29.3)) - 0.5) * 0.62);
      float twinkle = 0.65 + 0.35 * sin(uTime * (2.2 + fract(starRand * 19.3) * 3.0) + starRand * 40.0);
      float starCore = exp(-distStar * distStar * 110.0) * isStar * twinkle * smoothstep(0.04, 0.26, up);
      vec3 starTint = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.95, 0.84), fract(starRand * 7.13));
      sky += starTint * starCore * 1.25 * uNightMix;

      vec3 moonDir = normalize(vec3(-0.34, 0.42, -0.84));
      float moonCos = max(dot(dir, moonDir), 0.0);
      sky += vec3(0.45, 0.64, 0.95) * pow(moonCos, 16.0) * 0.14 * uNightMix;
      sky += vec3(0.76, 0.88, 1.0) * pow(moonCos, 140.0) * 0.36 * uNightMix;
      float moonDisc = smoothstep(0.99915, 0.99955, moonCos);
      sky += vec3(0.96, 0.98, 1.0) * moonDisc * 1.15 * uNightMix;
    }

    sky = sky / (vec3(1.0) + max(sky - vec3(0.86), vec3(0.0)) * 0.38);

    gl_FragColor = vec4(sky, 1.0);
  }
`;

const CLOUD_PUFF_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aAnchor;
  attribute vec2 aScale;
  attribute vec3 aTint;
  attribute vec3 aMeta; // x: alpha, y: roll, z: windSpeed

  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vTint;
  varying float vAlpha;

  void main() {
    vUv = uv;
    vTint = aTint;
    vAlpha = aMeta.x;

    vec3 worldCenter = aAnchor;
    worldCenter.x = mod(aAnchor.x + uTime * aMeta.z + 240.0, 480.0) - 240.0;

    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

    float c = cos(aMeta.y);
    float s = sin(aMeta.y);
    vec2 rotated = vec2(
      position.x * c - position.y * s,
      position.x * s + position.y * c
    ) * aScale;

    vec3 worldPos = worldCenter + camRight * rotated.x + camUp * rotated.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const CLOUD_PUFF_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uCloudMap;
  uniform float uNightMix;

  varying vec2 vUv;
  varying vec3 vTint;
  varying float vAlpha;

  void main() {
    vec4 tex = texture(uCloudMap, vUv);
    float alpha = tex.a * vAlpha * mix(1.0, 0.48, uNightMix);
    if (alpha < 0.008) discard;

    vec3 dayCol = tex.rgb * vTint;
    vec3 nightCol = dayCol * vec3(0.16, 0.25, 0.42);
    vec3 col = mix(dayCol, nightCol, uNightMix);
    gl_FragColor = vec4(col, alpha);
  }
`;

interface CloudBankSpec {
  x: number;
  y: number;
  z: number;
  scale: number;
  speed: number;
}

const CLOUD_BANKS: CloudBankSpec[] = [
  // Forward palace sky panorama (gracefully framing left, above-dome, and far-right around the sun)
  { x: -108, y: 58, z: -152, scale: 1.55, speed: 0.52 },
  { x: -56, y: 68, z: -162, scale: 1.65, speed: 0.46 },
  { x: -6, y: 74, z: -168, scale: 1.52, speed: 0.50 },
  { x: 128, y: 56, z: -146, scale: 1.58, speed: 0.48 },
  { x: 32, y: 46, z: -158, scale: 1.22, speed: 0.58 },
  { x: -152, y: 46, z: -122, scale: 1.48, speed: 0.55 },
  { x: 164, y: 48, z: -112, scale: 1.42, speed: 0.44 },
  { x: -78, y: 44, z: -138, scale: 1.28, speed: 0.60 },
  // 360° lateral & courtyard horizon clouds
  { x: -172, y: 54, z: -38, scale: 1.55, speed: 0.44 },
  { x: 175, y: 56, z: -28, scale: 1.50, speed: 0.51 },
  { x: -178, y: 48, z: 44, scale: 1.45, speed: 0.53 },
  { x: 178, y: 50, z: 54, scale: 1.46, speed: 0.47 },
  { x: -126, y: 58, z: 132, scale: 1.52, speed: 0.49 },
  { x: -46, y: 64, z: 162, scale: 1.60, speed: 0.45 },
  { x: 40, y: 62, z: 164, scale: 1.54, speed: 0.54 },
  { x: 124, y: 54, z: 136, scale: 1.44, speed: 0.50 },
  { x: -32, y: 86, z: -130, scale: 1.32, speed: 0.38 },
  { x: 108, y: 86, z: -126, scale: 1.28, speed: 0.41 },
];

// Wide, airy 10-lobe cumulus clusters for soft photographic fluffiness
const PUFF_LOBES: [number, number, number, number, number, "base" | "mid" | "crown"][] = [
  [-15.5, -2.8, 1.5, 32, 18, "base"],
  [-5.0, -3.2, -1.2, 36, 19, "base"],
  [6.0, -3.0, 1.0, 36, 19, "base"],
  [16.0, -2.5, -0.8, 31, 17, "base"],
  [-10.2, 2.2, 0.8, 31, 22, "mid"],
  [0.5, 2.8, -0.6, 34, 24, "mid"],
  [10.8, 2.4, 0.6, 30, 21, "mid"],
  [-4.5, 6.8, 0.4, 28, 22, "crown"],
  [4.2, 7.2, 0.9, 27, 21, "crown"],
  [0.2, 9.2, 0.0, 23, 18, "crown"],
];

// Radially fanned golden sunbeams originating directly from the Sun across the sky!
const RADIAL_SUNRAY_ANGLES = [-0.68, -0.42, -0.18, 0.05, 0.28, 0.52, 0.78];

export function SkyAndCloudsRig() {
  const nightMode = useWeddingStore((s) => s.nightMode);
  const nightMixRef = useRef(0);
  const sunHaloPrimaryRef = useRef<THREE.Sprite>(null);
  const sunHaloSecondaryRef = useRef<THREE.Sprite>(null);
  const radialRaysGroupRef = useRef<THREE.Group>(null);
  const cloudInstRef = useRef<THREE.InstancedMesh>(null);

  const { cumulusCloudMap, sunRayBeamMap, sparkleGlowMap } = useMemo(
    () => getWeddingProceduralTextures(),
    [],
  );

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uSunDir: { value: SUN_WORLD_DIRECTION.clone() },
          uTime: { value: 0 },
          uNightMix: { value: 0 },
        },
        vertexShader: SKY_DOME_VERTEX_SHADER,
        fragmentShader: SKY_DOME_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  const { cloudGeo, cloudMat, puffCount } = useMemo(() => {
    const total = CLOUD_BANKS.length * PUFF_LOBES.length;
    const basePlane = new THREE.PlaneGeometry(1, 1);
    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = basePlane.index;
    instGeo.attributes.position = basePlane.attributes.position;
    instGeo.attributes.uv = basePlane.attributes.uv;
    instGeo.instanceCount = total;

    const anchors = new Float32Array(total * 3);
    const scales = new Float32Array(total * 2);
    const tints = new Float32Array(total * 3);
    const metas = new Float32Array(total * 3);

    const tmpDir = new THREE.Vector3();
    let idx = 0;

    CLOUD_BANKS.forEach((bank, bIdx) => {
      tmpDir.set(bank.x, bank.y, bank.z).normalize();
      const sunProximity = Math.pow(Math.max(tmpDir.dot(SUN_WORLD_DIRECTION), 0), 3);

      PUFF_LOBES.forEach(([ox, oy, oz, sw, sh, layer], lIdx) => {
        const i3 = idx * 3;
        const i2 = idx * 2;

        anchors[i3] = bank.x + ox * bank.scale;
        anchors[i3 + 1] = bank.y + oy * bank.scale;
        anchors[i3 + 2] = bank.z + oz * bank.scale;

        scales[i2] = sw * bank.scale;
        scales[i2 + 1] = sh * bank.scale;

        // Luminous snow-white tops + soft airy sky-blue tint on undersides (zero grey outline!)
        if (layer === "crown") {
          tints[i3] = 1.0;
          tints[i3 + 1] = 0.996;
          tints[i3 + 2] = 0.985 - sunProximity * 0.04;
          metas[i3] = 0.95;
        } else if (layer === "mid") {
          tints[i3] = 0.97 + sunProximity * 0.03;
          tints[i3 + 1] = 0.988;
          tints[i3 + 2] = 1.0 - sunProximity * 0.04;
          metas[i3] = 0.88;
        } else {
          tints[i3] = 0.91 + sunProximity * 0.08;
          tints[i3 + 1] = 0.955 + sunProximity * 0.03;
          tints[i3 + 2] = 1.0;
          metas[i3] = 0.78;
        }

        metas[i3 + 1] = ((bIdx * 5 + lIdx * 3) % 7 - 3) * 0.08;
        metas[i3 + 2] = bank.speed;
        idx++;
      });
    });

    instGeo.setAttribute("aAnchor", new THREE.InstancedBufferAttribute(anchors, 3));
    instGeo.setAttribute("aScale", new THREE.InstancedBufferAttribute(scales, 2));
    instGeo.setAttribute("aTint", new THREE.InstancedBufferAttribute(tints, 3));
    instGeo.setAttribute("aMeta", new THREE.InstancedBufferAttribute(metas, 3));
    basePlane.dispose();

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uCloudMap: { value: cumulusCloudMap },
        uTime: { value: 0 },
        uNightMix: { value: 0 },
      },
      vertexShader: CLOUD_PUFF_VERTEX_SHADER,
      fragmentShader: CLOUD_PUFF_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });

    return { cloudGeo: instGeo, cloudMat: mat, puffCount: total };
  }, [cumulusCloudMap]);

  const sunVisualPos = useMemo<[number, number, number]>(() => {
    const p = SUN_WORLD_DIRECTION.clone().multiplyScalar(225);
    return [p.x, p.y + 2, p.z + 12];
  }, []);

  // Geometry shifted downward from origin so rotating around Z fans sunbeams outward from the Sun core!
  const radialRayGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.translate(0, -0.44, 0);
    return g;
  }, []);

  const dummyMatrix = useMemo(() => new THREE.Matrix4(), []);

  useEffect(() => {
    if (cloudInstRef.current) {
      for (let i = 0; i < puffCount; i++) {
        cloudInstRef.current.setMatrixAt(i, dummyMatrix);
      }
      cloudInstRef.current.instanceMatrix.needsUpdate = true;
    }
    return () => {
      skyMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      radialRayGeo.dispose();
    };
  }, [skyMat, cloudGeo, cloudMat, radialRayGeo, puffCount, dummyMatrix]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const targetNight = nightMode ? 1 : 0;
    nightMixRef.current += (targetNight - nightMixRef.current) * Math.min(1, delta * 2.4);
    if (Math.abs(targetNight - nightMixRef.current) < 0.001) nightMixRef.current = targetNight;
    const nm = nightMixRef.current;
    const dayWeight = 1 - nm;

    skyMat.uniforms.uTime.value = t;
    skyMat.uniforms.uNightMix.value = nm;
    cloudMat.uniforms.uTime.value = t;
    cloudMat.uniforms.uNightMix.value = nm;

    if (sunHaloPrimaryRef.current) {
      sunHaloPrimaryRef.current.visible = dayWeight > 0.01;
      const s = 28 + Math.sin(t * 1.3) * 1.4;
      sunHaloPrimaryRef.current.scale.set(s, s, 1);
      (sunHaloPrimaryRef.current.material as THREE.SpriteMaterial).opacity = 0.92 * dayWeight;
    }
    if (sunHaloSecondaryRef.current) {
      sunHaloSecondaryRef.current.visible = dayWeight > 0.01;
      const s2 = 42 + Math.cos(t * 0.9) * 1.8;
      sunHaloSecondaryRef.current.scale.set(s2, s2, 1);
      (sunHaloSecondaryRef.current.material as THREE.SpriteMaterial).opacity = 0.55 * dayWeight;
    }
    if (radialRaysGroupRef.current) {
      radialRaysGroupRef.current.visible = dayWeight > 0.01;
      radialRaysGroupRef.current.lookAt(state.camera.position);
      radialRaysGroupRef.current.children.forEach((ray, idx) => {
        const mat = (ray as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.opacity = 0.24 * dayWeight * (0.85 + Math.sin(t * 0.8 + idx * 1.1) * 0.15);
      });
    }
  });

  return (
    <group>
      {/* 1. Physical Clear Cerulean Sky Dome + Tight Solar Corona + Wispy Cirrus */}
      <mesh position={[0, 0, 12]} material={skyMat} raycast={NOOP_RAYCAST} renderOrder={-20}>
        <sphereGeometry args={[SKY_DOME_RADIUS, 48, 32]} />
      </mesh>

      {/* 2. Crisp 8-Point Optical Sunstar & Warm Golden Corona */}
      <sprite
        ref={sunHaloPrimaryRef}
        position={sunVisualPos}
        scale={[28, 28, 1]}
        raycast={NOOP_RAYCAST}
        renderOrder={-16}
      >
        <spriteMaterial
          map={sparkleGlowMap}
          color="#fff9e6"
          transparent
          opacity={0.92}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      <sprite
        ref={sunHaloSecondaryRef}
        position={sunVisualPos}
        scale={[42, 42, 1]}
        raycast={NOOP_RAYCAST}
        renderOrder={-15}
      >
        <spriteMaterial
          map={sparkleGlowMap}
          color="#ffe7a8"
          rotation={Math.PI / 4}
          transparent
          opacity={0.55}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      {/* 3. Radially Fanned Golden Crepuscular Sunbeams Streaming Across the Palace Sky */}
      <group ref={radialRaysGroupRef} position={sunVisualPos}>
        {RADIAL_SUNRAY_ANGLES.map((ang, idx) => (
          <mesh
            key={idx}
            geometry={radialRayGeo}
            rotation-z={ang}
            scale={[18 + (idx % 3) * 5, 138 + (idx % 2) * 26, 1]}
            raycast={NOOP_RAYCAST}
            renderOrder={-14}
          >
            <meshBasicMaterial
              map={sunRayBeamMap}
              color="#fff0be"
              transparent
              opacity={0.24}
              blending={THREE.AdditiveBlending}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* 4. Volumetric 3D Feathery White Cumulus Cloud Banks (1 Instanced Draw Call) */}
      <instancedMesh
        ref={cloudInstRef}
        args={[cloudGeo, cloudMat, puffCount]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
        renderOrder={-10}
      />
    </group>
  );
}
