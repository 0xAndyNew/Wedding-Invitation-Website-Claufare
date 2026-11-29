"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";

export interface NightUplightSpec {
  /** Base position of the compact ground/tabletop uplight fixture */
  base: [number, number, number];
  /** Target world/local point that the fixture head aims upward toward */
  target: [number, number, number];
  /** Uniform scale of the physical fixture hardware (default 1.0) */
  scale?: number;
  /** Length of the soft volumetric upward light cone in meters */
  beamLength?: number;
  /** Far-end radius of the soft volumetric light cone in meters */
  beamRadius?: number;
  /** Near-end radius of the soft volumetric light cone in meters */
  beamStartRadius?: number;
  /** Size of the soft glowing lens halo billboard in meters */
  haloSize?: number;
}

export interface NightAccentLightSpec {
  position: [number, number, number];
  nightIntensity: number;
  dayIntensity?: number;
  distance?: number;
  decay?: number;
  color?: string;
}

interface NightUplightBatchProps {
  items: NightUplightSpec[];
  wireframe?: boolean;
  /** Warm light beam & lens tint (default warm champagne-gold "#ffdfa3") */
  beamColor?: string;
  /** Peak opacity of volumetric beam at night (default 0.24) */
  beamOpacity?: number;
  /** Peak opacity of lens halo at night (default 0.72) */
  haloOpacity?: number;
  /** Fixture metal color (default champagne-bronze "#c7a35a") */
  fixtureColor?: string;
  /** Optional strategic night-only real PBR pointLights (0% active in daytime by default) */
  accentLights?: NightAccentLightSpec[];
}

const NOOP_RAYCAST = () => null;
const UP_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Reusable InstancedMesh Architectural Night Uplight System:
 * - Compact champagne-gold / antique-bronze floor or planter spotlight fixture (always neatly seated,
 *   dark lens during daytime, smoothly glowing warm champagne when Night mode is toggled ON)
 * - Soft Fresnel-feathered volumetric upward light cone shader (zero hard cone silhouettes)
 * - Soft radial atmospheric lens halo billboard (zero 4-point star artifacts)
 * - Optional strategic night-only PBR PointLights smoothly crossfading with `nightMode`
 */
export function NightUplightBatch({
  items,
  wireframe = false,
  beamColor = "#ffdfa3",
  beamOpacity = 0.52,
  haloOpacity = 0.95,
  fixtureColor = "#d4af62",
  accentLights = [],
}: NightUplightBatchProps) {
  const baseInstRef = useRef<THREE.InstancedMesh>(null);
  const bodyInstRef = useRef<THREE.InstancedMesh>(null);
  const lensInstRef = useRef<THREE.InstancedMesh>(null);
  const beamInstRef = useRef<THREE.InstancedMesh>(null);
  const haloInstRef = useRef<THREE.InstancedMesh>(null);
  const accentLightRefs = useRef<(THREE.PointLight | null)[]>([]);
  const warmupFramesRef = useRef(0);

  const nightMixUniform = useMemo(() => ({ value: 0 }), []);
  const timeUniform = useMemo(() => ({ value: 0 }), []);

  const geos = useMemo(() => {
    // Ground puck base seated cleanly at y = 0..0.036
    const base = new THREE.CylinderGeometry(0.064, 0.082, 0.036, 14);
    base.translate(0, 0.018, 0);

    // Sleek architectural spotlight hood extending along local +Y from pivot y = 0
    const body = new THREE.CylinderGeometry(0.064, 0.044, 0.165, 14);
    body.translate(0, 0.0825, 0);

    // Bright glass LED lens seated inside the hood mouth at y = 0.166
    const lens = new THREE.CircleGeometry(0.056, 14);
    lens.rotateX(-Math.PI / 2);
    lens.translate(0, 0.166, 0);

    // Unit open cone along +Y (0..1) scaled per instance by (beamRadius, beamLength, beamRadius)
    const beam = new THREE.CylinderGeometry(1.0, 0.14, 1.0, 18, 1, true);
    beam.translate(0, 0.5, 0);

    const halo = new THREE.PlaneGeometry(1, 1);

    return { base, body, lens, beam, halo };
  }, []);

  const mats = useMemo(() => {
    const tint = new THREE.Color(beamColor);

    const baseMat = new THREE.MeshStandardMaterial({
      color: fixtureColor,
      metalness: 0.88,
      roughness: 0.36,
      envMapIntensity: 1.35,
    });

    const bodyMat = new THREE.MeshStandardMaterial({
      color: fixtureColor,
      metalness: 0.92,
      roughness: 0.3,
      envMapIntensity: 1.5,
    });

    const lensMat = new THREE.MeshStandardMaterial({
      color: "#36383e",
      emissive: tint,
      emissiveIntensity: 0.0,
      roughness: 0.12,
      metalness: 0.08,
      toneMapped: false,
    });

    // Soft Fresnel-feathered volumetric light beam cone (strictly 0% visible in daytime, unmistakably luminous at night)
    const beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uNightMix: nightMixUniform,
        uColor: { value: tint },
        uOpacity: { value: beamOpacity },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying float vH;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;

        void main() {
          vH = clamp( position.y, 0.0, 1.0 );
          vec4 localPos = vec4( position, 1.0 );
          vec3 localNorm = normal;
          #ifdef USE_INSTANCING
            localPos = instanceMatrix * localPos;
            localNorm = mat3( instanceMatrix ) * localNorm;
          #endif
          vec4 mvPos = modelViewMatrix * localPos;
          vViewNormal = normalize( normalMatrix * localNorm );
          vViewDir = normalize( -mvPos.xyz );
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightMix;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vH;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;

        void main() {
          if ( uNightMix < 0.004 ) discard;
          // Soft Fresnel edge fade eliminates hard cone borders while preserving vivid center luminance
          float ndv = clamp( abs( dot( normalize( vViewNormal ), normalize( vViewDir ) ) ), 0.0, 1.0 );
          float edgeSoft = pow( ndv, 1.05 );
          // Emerges brightly at lens mouth and projects gracefully up into targets/foliage
          float alongFade = smoothstep( 0.0, 0.06, vH ) * pow( max( 0.0, 1.0 - vH ), 1.08 );
          float alpha = clamp( alongFade * edgeSoft * uOpacity * uNightMix, 0.0, 0.92 );
          if ( alpha < 0.003 ) discard;
          vec3 col = mix( uColor * 1.65, uColor * 1.05, vH );
          gl_FragColor = vec4( col, alpha );
          #include <colorspace_fragment>
        }
      `,
    });

    // Camera-facing soft radial lens glow halo (strictly 0% visible in daytime)
    const haloMat = new THREE.ShaderMaterial({
      uniforms: {
        uNightMix: nightMixUniform,
        uTime: timeUniform,
        uColor: { value: tint },
        uOpacity: { value: haloOpacity },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying float vPulse;

        void main() {
          vUv = uv;
          vec3 instOrigin = vec3( 0.0 );
          float instScale = 1.0;
          #ifdef USE_INSTANCING
            instOrigin = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
            instScale = length( ( instanceMatrix * vec4( 1.0, 0.0, 0.0, 0.0 ) ).xyz );
          #endif
          float phase = instOrigin.x * 1.7 + instOrigin.z * 2.1;
          vPulse = 0.96 + 0.04 * sin( uTime * 2.1 + phase );

          vec4 mvCenter = modelViewMatrix * vec4( instOrigin, 1.0 );
          mvCenter.xy += position.xy * ( instScale * vPulse );
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightMix;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying float vPulse;

        void main() {
          if ( uNightMix < 0.004 ) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float d = length( p );
          if ( d >= 1.0 ) discard;
          float core = exp( -d * d * 10.0 );
          float outer = pow( max( 0.0, 1.0 - d ), 2.0 );
          float alpha = clamp( ( core * 0.72 + outer * 0.36 ) * uOpacity * uNightMix * vPulse, 0.0, 0.95 );
          if ( alpha < 0.004 ) discard;
          vec3 col = mix( uColor * 1.15, vec3( 1.5, 1.32, 0.96 ), core );
          gl_FragColor = vec4( col, alpha );
          #include <colorspace_fragment>
        }
      `,
    });

    return { baseMat, bodyMat, lensMat, beamMat, haloMat };
  }, [beamColor, beamOpacity, haloOpacity, fixtureColor, nightMixUniform, timeUniform]);

  useEffect(() => {
    mats.baseMat.wireframe = wireframe;
    mats.bodyMat.wireframe = wireframe;
    mats.lensMat.wireframe = wireframe;
  }, [mats, wireframe]);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [geos, mats]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const aimVec = new THREE.Vector3();
    const aimQuat = new THREE.Quaternion();

    items.forEach((sp, idx) => {
      const s = sp.scale ?? 1.0;
      const bx = sp.base[0];
      const by = sp.base[1];
      const bz = sp.base[2];
      const pivotY = by + 0.036 * s;

      // 1. Flat brass ground/tabletop mounting base
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      baseInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // Compute exact aim direction toward target
      aimVec.set(sp.target[0] - bx, sp.target[1] - pivotY, sp.target[2] - bz);
      const dist = Math.max(0.2, aimVec.length());
      aimVec.normalize();
      aimQuat.setFromUnitVectors(UP_AXIS, aimVec);

      // 2. Angled hooded spotlight barrel & LED lens
      dummy.position.set(bx, pivotY, bz);
      dummy.quaternion.copy(aimQuat);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      bodyInstRef.current?.setMatrixAt(idx, dummy.matrix);
      lensInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // 3. Soft volumetric upward beam cone emerging right from the lens mouth
      const lensOffset = 0.165 * s;
      const beamLen = sp.beamLength ?? THREE.MathUtils.clamp(dist * 0.95, 1.0, 4.0);
      const beamRad = sp.beamRadius ?? THREE.MathUtils.clamp(beamLen * 0.36, 0.42, 1.45);
      dummy.position.set(
        bx + aimVec.x * lensOffset,
        pivotY + aimVec.y * lensOffset,
        bz + aimVec.z * lensOffset,
      );
      dummy.quaternion.copy(aimQuat);
      dummy.scale.set(beamRad, beamLen, beamRad);
      dummy.updateMatrix();
      beamInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // 4. Soft glowing lens halo centered just in front of lens face
      const haloSize = (sp.haloSize ?? 0.44 * s) * 1.25;
      const haloOffset = 0.18 * s;
      dummy.position.set(
        bx + aimVec.x * haloOffset,
        pivotY + aimVec.y * haloOffset,
        bz + aimVec.z * haloOffset,
      );
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(haloSize);
      dummy.updateMatrix();
      haloInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    [
      baseInstRef.current,
      bodyInstRef.current,
      lensInstRef.current,
      beamInstRef.current,
      haloInstRef.current,
    ].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [items, wireframe, geos, mats]);

  useFrame((state, delta) => {
    timeUniform.value = state.clock.elapsedTime;
    const targetNight = useWeddingStore.getState().nightMode ? 1 : 0;
    const prev = nightMixUniform.value;
    if (Math.abs(targetNight - prev) > 0.0005) {
      let next = prev + (targetNight - prev) * Math.min(1, delta * 2.4);
      if (Math.abs(targetNight - next) < 0.001) next = targetNight;
      nightMixUniform.value = next;

      // Sync lens emissive brightness smoothly with night transition
      mats.lensMat.emissiveIntensity = next * 4.2;
    }

    if (warmupFramesRef.current < 2) {
      warmupFramesRef.current += 1;
    }

    const nm = nightMixUniform.value;
    // Keep visible for first 2 frames at startup (uNightMix=0 discards cleanly) so WebGL compiles
    // & caches beam/halo shaders upfront instead of stalling when user toggles Night mode!
    const active = nm > 0.004 || warmupFramesRef.current < 2;
    if (beamInstRef.current && beamInstRef.current.visible !== active) {
      beamInstRef.current.visible = active;
    }
    if (haloInstRef.current && haloInstRef.current.visible !== active) {
      haloInstRef.current.visible = active;
    }
    for (let i = 0; i < accentLights.length; i++) {
      const light = accentLightRefs.current[i];
      if (!light) continue;
      const spec = accentLights[i];
      light.intensity = THREE.MathUtils.lerp(spec.dayIntensity ?? 0, spec.nightIntensity, nm);
    }
  });

  if (items.length === 0 && accentLights.length === 0) return null;

  return (
    <group>
      {items.length > 0 && (
        <>
          <instancedMesh
            ref={baseInstRef}
            args={[geos.base, mats.baseMat, items.length]}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={bodyInstRef}
            args={[geos.body, mats.bodyMat, items.length]}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={lensInstRef}
            args={[geos.lens, mats.lensMat, items.length]}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          />
          {!wireframe && (
            <>
              <instancedMesh
                ref={beamInstRef}
                args={[geos.beam, mats.beamMat, items.length]}
                frustumCulled={false}
                renderOrder={11}
                raycast={NOOP_RAYCAST}
              />
              <instancedMesh
                ref={haloInstRef}
                args={[geos.halo, mats.haloMat, items.length]}
                frustumCulled={false}
                renderOrder={13}
                raycast={NOOP_RAYCAST}
              />
            </>
          )}
        </>
      )}

      {!wireframe &&
        accentLights.map((light, idx) => (
          <pointLight
            key={idx}
            ref={(el) => {
              accentLightRefs.current[idx] = el;
            }}
            position={light.position}
            color={light.color ?? beamColor}
            intensity={light.dayIntensity ?? 0}
            distance={light.distance ?? 8.5}
            decay={light.decay ?? 2}
          />
        ))}
    </group>
  );
}
