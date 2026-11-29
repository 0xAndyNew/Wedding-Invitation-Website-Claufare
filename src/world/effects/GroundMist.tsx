"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { getVolumetricSmokeTexture } from "@/world/stage/ChampagneTowerSmoke";

const NOOP_RAYCAST = () => null;
const WAKE_TRAIL_COUNT = 12;

interface WakeNode {
  x: number;
  z: number;
  radius: number;
  strength: number;
  vx: number;
  vz: number;
}

function createRng(seedInit: number) {
  let s = seedInit >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getZoneFloorY(z: number): number {
  if (z < -36.5) return 1.36;
  if (z <= 44.5) return 0.0;
  return -1.76;
}

/**
 * Interactive 3-Layer Volumetric Dry-Ice Ceremony Aisle Mist ("Khói Lễ Đường Bay Bổng"):
 *  - Layer 0: Low mirror-hugging rolling dry-ice carpet drifting softly over the white runway
 *  - Layer 1: Soft floating mid-air billows with pearl-white crests, cool ice-blue depth & candle edge glow
 *  - Layer 2: Ethereal lacy rising wisps lifting slowly upward and dissolving into the air
 *  - Real-time GPU 12-node walker wake trail: smoothly parts smoke sideways, curls billows upward
 *    around footsteps as the viewer walks in, then drifts gently back together behind them.
 */
export function GroundMist() {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const qualityTier = useWeddingStore((s) => s.qualityTier);
  const nightMode = useWeddingStore((s) => s.nightMode);
  const wireframeMode = useWeddingStore((s) => s.wireframeMode);
  const nightMixRef = useRef(nightMode ? 1 : 0);

  const smokeTex = useMemo(() => getVolumetricSmokeTexture(), []);

  // Persistent walker tracking state (zero per-frame allocations!)
  const wakeStateRef = useRef<{
    initialized: boolean;
    prevCamX: number;
    prevCamZ: number;
    smoothVx: number;
    smoothVz: number;
    dropDistAccum: number;
    nextSlot: number;
    liveX: number;
    liveZ: number;
    liveStrength: number;
    nodes: WakeNode[];
  }>({
    initialized: false,
    prevCamX: 0,
    prevCamZ: 61.5,
    smoothVx: 0,
    smoothVz: -1,
    dropDistAccum: 0,
    nextSlot: 1,
    liveX: 0,
    liveZ: 61.5,
    liveStrength: 0,
    nodes: Array.from({ length: WAKE_TRAIL_COUNT }, () => ({
      x: 0,
      z: 999,
      radius: 2.2,
      strength: 0,
      vx: 0,
      vz: -1,
    })),
  });

  const camForwardTmp = useMemo(() => new THREE.Vector3(), []);

  const instGeo = useMemo(() => {
    const isHigh = qualityTier === "high";
    const aisleCarpetCount = isHigh ? 156 : 94;
    const aisleMidCount = isHigh ? 132 : 78;
    const aisleWispCount = isHigh ? 84 : 50;
    const entranceCount = isHigh ? 24 : 16;
    const stageEdgeCount = isHigh ? 28 : 18;
    const totalCount =
      aisleCarpetCount + aisleMidCount + aisleWispCount + entranceCount + stageEdgeCount;

    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.attributes.position = base.attributes.position;
    geo.attributes.uv = base.attributes.uv;
    base.dispose();

    const aAnchor = new Float32Array(totalCount * 3); // baseX, baseY (floor), baseZ
    const aParams = new Float32Array(totalCount * 4); // layer, phase, baseScale, speed
    const aSeed = new Float32Array(totalCount * 4); // swayX, swayZ, spinSeed, zoneFlag (0=aisle, 1=entrance, 2=stage)

    const rng = createRng(20261228);
    const sizeBoost = isHigh ? 1.0 : 1.18;
    let idx = 0;

    const pushPuff = (
      x: number,
      floorY: number,
      z: number,
      layer: number,
      scale: number,
      speed: number,
      zoneFlag: number,
    ) => {
      aAnchor[idx * 3 + 0] = x;
      aAnchor[idx * 3 + 1] = floorY;
      aAnchor[idx * 3 + 2] = z;

      aParams[idx * 4 + 0] = layer;
      aParams[idx * 4 + 1] = rng();
      aParams[idx * 4 + 2] = scale * sizeBoost;
      aParams[idx * 4 + 3] = speed;

      aSeed[idx * 4 + 0] = rng();
      aSeed[idx * 4 + 1] = rng();
      aSeed[idx * 4 + 2] = rng();
      aSeed[idx * 4 + 3] = zoneFlag;
      idx++;
    };

    // 1A. Ceremony Aisle Layer 0: Low mirror-hugging rolling dry-ice carpet (z = +30.5 .. -35.0)
    for (let i = 0; i < aisleCarpetCount; i++) {
      const zFrac = (i + rng() * 0.85) / aisleCarpetCount;
      const z = THREE.MathUtils.lerp(30.5, -35.0, zFrac);
      // Natural bias slightly denser near floral edges so glossy crystal-sapphire center mirror gleams softly through mist
      const lane = (rng() - 0.5) * 2.0;
      const x = Math.sign(lane) * Math.pow(Math.abs(lane), 0.78) * 3.05;
      pushPuff(x, 0.01, z, 0, 2.4 + rng() * 1.15, 0.055 + rng() * 0.032, 0);
    }

    // 1B. Ceremony Aisle Layer 1: Dreamy floating mid-air billowing clouds
    for (let i = 0; i < aisleMidCount; i++) {
      const zFrac = (i + rng() * 0.9) / aisleMidCount;
      const z = THREE.MathUtils.lerp(30.0, -34.8, zFrac);
      const x = (rng() - 0.5) * 5.8;
      pushPuff(x, 0.01, z, 1, 1.82 + rng() * 0.95, 0.068 + rng() * 0.038, 0);
    }

    // 1C. Ceremony Aisle Layer 2: Ethereal lacy rising wisps ("khói nhẹ nhàng bay bổng")
    for (let i = 0; i < aisleWispCount; i++) {
      const zFrac = (i + rng() * 0.9) / aisleWispCount;
      const z = THREE.MathUtils.lerp(29.5, -34.5, zFrac);
      const x = (rng() - 0.5) * 5.4;
      pushPuff(x, 0.01, z, 2, 1.5 + rng() * 0.8, 0.085 + rng() * 0.045, 0);
    }

    // 2. Entrance Floral Arch Dry-Ice Mist (z = +32.0 .. +39.0)
    for (let i = 0; i < entranceCount; i++) {
      const layer = i % 3 === 0 ? 1 : 0;
      const x = (rng() - 0.5) * 5.2;
      const z = 32.0 + (i / entranceCount) * 7.2 + (rng() - 0.5) * 0.8;
      pushPuff(x, 0.01, z, layer, 2.45 + rng() * 1.05, 0.055 + rng() * 0.03, 1);
    }

    // 3. Elevated Grand Stage Front Apron Mist (z = -38.6 .. -40.8, floorY = 1.36)
    for (let i = 0; i < stageEdgeCount; i++) {
      const layer = i % 3 === 0 ? 1 : 0;
      const ratio = (i + rng() * 0.6) / stageEdgeCount - 0.5;
      const x = ratio * 32.0;
      const z = -38.7 - rng() * 2.1;
      pushPuff(x, 1.36, z, layer, 2.65 + rng() * 1.2, 0.05 + rng() * 0.028, 2);
    }

    geo.setAttribute("aAnchor", new THREE.InstancedBufferAttribute(aAnchor, 3));
    geo.setAttribute("aParams", new THREE.InstancedBufferAttribute(aParams, 4));
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(aSeed, 4));
    geo.instanceCount = totalCount;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.0, 0), 52);
    return geo;
  }, [qualityTier]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSmokeTex: { value: smokeTex },
      uNightMix: { value: 0 },
      uWakeTrail: {
        value: Array.from({ length: WAKE_TRAIL_COUNT }, () => new THREE.Vector4(0, 999, 2.4, 0)),
      },
      uWakeVel: {
        value: Array.from({ length: WAKE_TRAIL_COUNT }, () => new THREE.Vector2(0, -1)),
      },
    }),
    [smokeTex],
  );

  useEffect(() => {
    return () => {
      instGeo.dispose();
    };
  }, [instGeo]);

  useFrame((state, rawDelta) => {
    const mat = matRef.current;
    if (!mat) return;

    const delta = Math.min(rawDelta, 0.05);
    const targetNight = nightMode ? 1 : 0;
    nightMixRef.current += (targetNight - nightMixRef.current) * Math.min(1, delta * 2.5);

    const cam = state.camera;
    const camX = cam.position.x;
    const camY = cam.position.y;
    const camZ = cam.position.z;
    const ws = wakeStateRef.current;

    if (!ws.initialized) {
      ws.initialized = true;
      ws.prevCamX = camX;
      ws.prevCamZ = camZ;
      ws.liveX = camX;
      ws.liveZ = camZ;
    }

    const dx = camX - ws.prevCamX;
    const dz = camZ - ws.prevCamZ;
    const stepDist = Math.hypot(dx, dz);
    const speed = delta > 0.0001 ? stepDist / delta : 0;
    ws.prevCamX = camX;
    ws.prevCamZ = camZ;

    // Horizontal forward look vector (used for slight bow-wave offset so parting is visibly felt right ahead of footsteps!)
    cam.getWorldDirection(camForwardTmp);
    const fLen = Math.hypot(camForwardTmp.x, camForwardTmp.z) || 1;
    const fwdX = camForwardTmp.x / fLen;
    const fwdZ = camForwardTmp.z / fLen;

    if (stepDist > 0.004) {
      const ndx = dx / stepDist;
      const ndz = dz / stepDist;
      const blend = Math.min(1, delta * 8.0);
      ws.smoothVx += (ndx - ws.smoothVx) * blend;
      ws.smoothVz += (ndz - ws.smoothVz) * blend;
      const vLen = Math.hypot(ws.smoothVx, ws.smoothVz) || 1;
      ws.smoothVx /= vLen;
      ws.smoothVz /= vLen;
    } else {
      const blend = Math.min(1, delta * 3.0);
      ws.smoothVx += (fwdX - ws.smoothVx) * blend;
      ws.smoothVz += (fwdZ - ws.smoothVz) * blend;
    }

    // Check if the viewer is walking inside a mist zone at ground level
    const floorY = getZoneFloorY(camZ);
    const inMistAltitude = camY - floorY < 4.0;
    const inAisleX = Math.abs(camX) < 5.2 && camZ < 32.5 && camZ > -38.5;
    const inEntrance = Math.abs(camX) < 4.8 && camZ > 29.0 && camZ < 42.0;
    const inStageEdge = Math.abs(camX) < 18.0 && camZ <= -37.0 && camZ > -42.5;
    const inMistZone = inMistAltitude && (inAisleX || inEntrance || inStageEdge);

    // Subtle forward bow-wave offset when walking forward so the viewer watches smoke part smoothly ahead of their steps
    const moveFactor = THREE.MathUtils.clamp(speed / 4.0, 0, 1);
    const bowOffset = inMistZone ? 1.15 + moveFactor * 1.05 : 0.0;
    const targetWakeX = camX + ws.smoothVx * bowOffset;
    const targetWakeZ = camZ + ws.smoothVz * bowOffset;

    const liveDamp = Math.min(1, delta * 7.5);
    ws.liveX += (targetWakeX - ws.liveX) * liveDamp;
    ws.liveZ += (targetWakeZ - ws.liveZ) * liveDamp;

    // Gentle standing halo (0.58) that intensifies smoothly (up to 1.0) when walking through the mist
    const targetLiveStrength = inMistZone ? 0.62 + moveFactor * 0.38 : 0.0;
    ws.liveStrength += (targetLiveStrength - ws.liveStrength) * Math.min(1, delta * 4.5);

    // Slot 0 = continuous live walker wake
    const liveNode = ws.nodes[0];
    liveNode.x = ws.liveX;
    liveNode.z = ws.liveZ;
    liveNode.radius = 2.65 + moveFactor * 0.75;
    liveNode.strength = ws.liveStrength;
    liveNode.vx = ws.smoothVx;
    liveNode.vz = ws.smoothVz;

    // Drop trailing footstep wake nodes behind the walker as they move through the mist
    if (inMistZone && stepDist > 0.002 && stepDist < 4.5) {
      ws.dropDistAccum += stepDist;
      if (ws.dropDistAccum >= 0.95) {
        ws.dropDistAccum = 0;
        const slot = ws.nodes[ws.nextSlot];
        slot.x = camX + ws.smoothVx * 0.35;
        slot.z = camZ + ws.smoothVz * 0.35;
        slot.radius = 2.15 + moveFactor * 0.45;
        slot.strength = Math.min(0.95, 0.58 + moveFactor * 0.37);
        slot.vx = ws.smoothVx;
        slot.vz = ws.smoothVz;
        ws.nextSlot = ws.nextSlot >= WAKE_TRAIL_COUNT - 1 ? 1 : ws.nextSlot + 1;
      }
    }

    // Decay & gently expand trailing wake ripples so mist naturally refills behind the walker over ~4s
    const decay = Math.exp(-delta * 0.48);
    const wakeTrailUniform = mat.uniforms.uWakeTrail.value as THREE.Vector4[];
    const wakeVelUniform = mat.uniforms.uWakeVel.value as THREE.Vector2[];

    for (let i = 0; i < WAKE_TRAIL_COUNT; i++) {
      const n = ws.nodes[i];
      if (i > 0 && n.strength > 0.005) {
        n.strength *= decay;
        n.radius = Math.min(3.55, n.radius + delta * 0.32);
        if (n.strength < 0.006) n.strength = 0;
      }
      wakeTrailUniform[i].set(n.x, n.z, n.radius, n.strength);
      wakeVelUniform[i].set(n.vx, n.vz);
    }

    mat.uniforms.uTime.value = state.clock.elapsedTime;
    mat.uniforms.uNightMix.value = nightMixRef.current;
  });

  if (wireframeMode) return null;

  return (
    <mesh geometry={instGeo} frustumCulled={false} raycast={NOOP_RAYCAST} renderOrder={4}>
      <shaderMaterial
        ref={matRef}
        uniforms={uniforms}
        transparent
        depthTest
        depthWrite={false}
        blending={THREE.NormalBlending}
        vertexShader={/* glsl */ `
          attribute vec3 aAnchor;
          attribute vec4 aParams;
          attribute vec4 aSeed;

          uniform float uTime;
          uniform vec4 uWakeTrail[12];
          uniform vec2 uWakeVel[12];

          varying vec2 vUv;
          varying float vLife;
          varying float vLayer;
          varying float vWorldX;
          varying float vWorldY;
          varying float vFloorY;
          varying float vZone;
          varying vec2 vNoiseShift;
          varying float vWakeClear;
          varying float vWakeRim;

          void main() {
            vUv = uv;
            float layer = aParams.x;
            float phase = aParams.y;
            float baseScale = aParams.z;
            float speed = aParams.w;
            vLayer = layer;
            vFloorY = aAnchor.y;
            vZone = aSeed.w;

            float life = fract(uTime * speed + phase);
            vLife = life;

            // Organic gentle ambient drift across the ceremony aisle (slow rolling air currents)
            float tSlow = uTime * (0.28 + aSeed.x * 0.16) + aSeed.z * 6.2831853;
            float driftX = sin(tSlow) * (0.42 + layer * 0.22);
            float driftZ = cos(tSlow * 0.82 + aSeed.y * 5.0) * (0.58 + layer * 0.18) - (life - 0.5) * 0.65;

            vec3 pos = aAnchor;
            pos.x += driftX;
            pos.z += driftZ;

            // Layer-specific vertical floating height & graceful aspect ratios
            float wScale = baseScale;
            float hScale = baseScale;

            if (layer < 0.5) {
              // LAYER 0: Low rolling dry-ice carpet hugging the glossy mirror runway
              pos.y += 0.12 + sin(tSlow * 0.9 + phase * 6.28) * 0.05 + life * 0.08;
              wScale = baseScale * mix(0.86, 1.24, life) * 1.42;
              hScale = baseScale * mix(0.68, 0.92, life) * 0.58;
            } else if (layer < 1.5) {
              // LAYER 1: Soft billowing mid-air clouds drifting lazily above the carpet
              pos.y += 0.28 + sin(life * 3.14159) * 0.22 + sin(tSlow * 1.1) * 0.08;
              wScale = baseScale * mix(0.78, 1.28, life) * 1.25;
              hScale = baseScale * mix(0.74, 1.06, life) * 0.78;
            } else {
              // LAYER 2: Ethereal rising wisps lifting gently upward ("khói nhẹ nhàng bay bổng")
              float riseT = pow(life, 0.85);
              pos.x += sin(tSlow * 1.35 + riseT * 3.2) * 0.34;
              pos.y += 0.34 + riseT * (0.72 + aSeed.y * 0.32);
              wScale = baseScale * mix(0.66, 1.34, riseT) * 1.12;
              hScale = baseScale * mix(0.72, 1.28, riseT) * 0.96;
            }

            // Real-time 12-node walker wake parting & vortex curl physics
            vec2 wakePushXZ = vec2(0.0);
            float wakeLiftY = 0.0;
            float wakeSwirl = 0.0;
            float wakeClear = 0.0;
            float wakeRim = 0.0;

            for (int i = 0; i < 12; i++) {
              vec4 wk = uWakeTrail[i];
              float str = wk.w;
              if (str > 0.008) {
                vec2 diff = pos.xz - wk.xy;
                float d = length(diff);
                float rad = wk.z;
                if (d < rad) {
                  float falloff = smoothstep(rad, 0.0, d);
                  float falloffSoft = falloff * falloff;

                  // Safe outward direction (never NaN at exact center)
                  vec2 outDir = d > 0.02 ? (diff / d) : vec2(aSeed.x > 0.5 ? 1.0 : -1.0, 0.0);

                  // Perpendicular lateral direction relative to walker velocity -> parts mist cleanly left & right!
                  vec2 vel = uWakeVel[i];
                  vec2 perp = vec2(-vel.y, vel.x);
                  float sideSign = dot(outDir, perp) >= 0.0 ? 1.0 : -1.0;
                  vec2 sideDir = perp * sideSign;

                  vec2 combinedDir = normalize(outDir * 0.48 + sideDir * 0.52);
                  float pushMag = falloff * str * (layer < 0.5 ? 1.48 : layer < 1.5 ? 1.72 : 1.95);
                  wakePushXZ += combinedDir * pushMag;

                  // Gentle vortex curl upward along the parted rim (air swirling around walking feet/hem)
                  float rimRing = sin(falloff * 3.14159);
                  wakeLiftY += rimRing * str * (0.24 + layer * 0.14);
                  wakeSwirl += falloff * str * 1.75 * sideSign;

                  // Clear center core right underfoot while slightly curling/thickening the pushed edge
                  float coreClear = smoothstep(rad * 0.84, rad * 0.12, d) * str;
                  wakeClear = max(wakeClear, coreClear);
                  wakeRim = max(wakeRim, rimRing * str);
                }
              }
            }

            // Clamp horizontal push gently so aisle smoke curls cleanly along floral borders rather than clipping far outside
            pos.xz += wakePushXZ;
            if (vZone < 0.5) {
              pos.x = clamp(pos.x, -3.55, 3.55);
            }
            pos.y += wakeLiftY;

            vWakeClear = wakeClear;
            vWakeRim = wakeRim;
            vWorldX = pos.x;
            vNoiseShift = vec2(aSeed.z * 2.7 + uTime * 0.032, aSeed.y * 2.1 - uTime * 0.025);

            // Gentle slow billowing spin + extra swirling curl when parted by a walker
            float spinDir = aSeed.z > 0.5 ? 1.0 : -1.0;
            float rot = aSeed.z * 6.2831853 + (uTime * 0.12 + life * 0.75) * spinDir + wakeSwirl;
            float c = cos(rot);
            float s = sin(rot);

            // Shift billboard upward slightly relative to floor anchor so bottom edge never hard-clips floor
            vec2 localQuad = vec2(position.x, position.y + 0.24);
            vec2 rotated = vec2(
              localQuad.x * c - localQuad.y * s,
              localQuad.x * s + localQuad.y * c
            );
            vec2 corner = vec2(rotated.x * wScale, rotated.y * hScale);

            // Estimate world Y of each vertex for soft seamless ground-plane feathering (zero hard floor seam!)
            vWorldY = pos.y + corner.y * 0.65;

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
          varying float vWorldX;
          varying float vWorldY;
          varying float vFloorY;
          varying float vZone;
          varying vec2 vNoiseShift;
          varying float vWakeClear;
          varying float vWakeRim;

          void main() {
            vec4 baseSample = texture2D(uSmokeTex, vUv);
            vec2 scrollUv = fract(vUv * 1.28 + vNoiseShift);
            vec4 detailSample = texture2D(uSmokeTex, scrollUv);

            float cloudBody = baseSample.r;
            float wispDetail = mix(baseSample.g, detailSample.g, 0.52);
            float radialMask = baseSample.b;

            // Smooth birth & wispy organic dissolution
            float fadeIn = smoothstep(0.0, 0.22, vLife);
            float fadeOut = 1.0 - smoothstep(0.56, 1.0, vLife);
            float lifeEnv = fadeIn * fadeOut;

            float combined = cloudBody * (0.58 + 0.68 * wispDetail);
            float erodeEdge = mix(0.14, 0.44, smoothstep(0.42, 1.0, vLife));
            float alpha = smoothstep(erodeEdge, erodeEdge + 0.42, combined) * radialMask * lifeEnv;

            // Seamless ground-height feathering -> ZERO sharp floor intersection lines!
            float groundFeather = smoothstep(vFloorY - 0.04, vFloorY + 0.18, vWorldY);
            alpha *= groundFeather;

            // Layer-tuned dreamy airy opacity (soft mist in daytime so runway doesn't white-out; richer in night mode)
            float layerOpacity = vLayer < 0.5 ? 0.26 : (vLayer < 1.5 ? 0.21 : 0.14);
            // Slightly softer at entrance/stage edges, richer gently in night mode
            float zoneScale = vZone > 0.5 ? 0.78 : 1.0;
            alpha *= layerOpacity * zoneScale * (1.0 + uNightMix * 0.48);

            // Physical wake thinning right at walker's path + soft billow swell along parted rims
            float wakeAlphaMod = (1.0 - clamp(vWakeClear, 0.0, 0.86)) * (1.0 + clamp(vWakeRim, 0.0, 1.0) * 0.24);
            alpha *= wakeAlphaMod;

            if (alpha < 0.008) discard;

            // Soft pearl-white billowing cloud crests + delicate cool ice-blue depth (no blinding whiteout glare)
            float lightRamp = clamp(vUv.y * 0.52 + wispDetail * 0.48, 0.0, 1.0);

            vec3 dayCrest = vec3(0.95, 0.97, 1.00);
            vec3 dayShadow = vec3(0.80, 0.87, 0.95);
            vec3 nightCrest = vec3(0.97, 0.98, 1.00);
            vec3 nightShadow = vec3(0.66, 0.74, 0.89);

            vec3 crestCol = mix(dayCrest, nightCrest, uNightMix);
            vec3 shadowCol = mix(dayShadow, nightShadow, uNightMix);
            vec3 smokeCol = mix(shadowCol, crestCol, smoothstep(0.15, 0.88, lightRamp));

            // Warm golden candlelight scatter near the left & right aisle candle clusters (|x| > 1.8m)
            if (vZone < 0.5) {
              float candleEdge = smoothstep(1.75, 3.25, abs(vWorldX)) * (1.0 - smoothstep(0.65, 1.15, vWorldY - vFloorY));
              vec3 candleWarm = mix(vec3(1.00, 0.94, 0.82), vec3(1.00, 0.85, 0.60), uNightMix);
              smokeCol = mix(smokeCol, candleWarm, candleEdge * (0.36 + uNightMix * 0.26));
            }

            gl_FragColor = vec4(smokeCol, alpha);
          }
        `}
      />
    </mesh>
  );
}
