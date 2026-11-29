"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";

/** Symmetric X coordinates (meters, mirrored Left/Right) for the 10 ceiling spotlights washing the horizontal stage floral rows */
export const STAGE_FLORAL_SPOT_XS = [7.0, 11.1, 15.2, 19.3, 23.4] as const;

// StageZone sits at world z = -41.5; HallArchitecture transverse ceiling beam sits at world z = -32.6, y = 12.68
const CEILING_BEAM_SOFFIT_Y = 12.68;
const CEILING_BEAM_LOCAL_Z = 8.9; // -41.5 + 8.9 = -32.6 (flush with transverse ceiling beam soffit)
const FLORAL_ROW_TARGET_Y = 0.65;
const FLORAL_ROW_TARGET_LOCAL_Z = 5.15; // -41.5 + 5.15 = -36.35 (centered across all 3 steps + floor foot cascades)

const NOOP_RAYCAST = () => null;
const UP_AXIS = new THREE.Vector3(0, 1, 0);

/** Shared smooth Day <-> Night mix uniform driven once per frame by StageCeilingSpotlights */
export const stageCeilingSpotNightMix = { value: 0 };

export interface StageCeilingSpotlightShaderOptions {
  /** Peak spotlight intensity in Night mode (e.g. 1.15 for floral petals, 0.58 for marble stairs) */
  strength: number;
  /** Soft wrap diffuse factor (higher for petals/leaves, lower for marble) */
  wrap?: number;
  cacheKeySuffix: string;
}

/**
 * Injects top-down architectural ceiling spotlight shading from the 10 symmetric stage ceiling beams
 * into floral or marble materials in Night mode (0% active in Day, 0 extra WebGL PointLights).
 */
export function applyStageCeilingSpotlight(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  options: StageCeilingSpotlightShaderOptions,
): void {
  const { strength, wrap = 0.48, cacheKeySuffix } = options;
  const prevCompile = material.onBeforeCompile;
  const prevCacheKey = material.customProgramCacheKey;

  material.customProgramCacheKey = () =>
    `${prevCacheKey ? prevCacheKey.call(material) : material.type}-stage-ceil-spot-${cacheKeySuffix}`;

  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(material, shader, renderer);

    shader.uniforms.uStageSpotNightMix = stageCeilingSpotNightMix;
    shader.uniforms.uStageSpotStrength = { value: strength };
    shader.uniforms.uStageSpotWrap = { value: wrap };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        varying vec3 vStageSpotWorldPos;
        varying vec3 vStageSpotWorldNorm;
        `,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        #include <begin_vertex>
        vec4 scsLocalPos = vec4( transformed, 1.0 );
        vec3 scsLocalNorm = objectNormal;
        #ifdef USE_INSTANCING
          scsLocalPos = instanceMatrix * scsLocalPos;
          scsLocalNorm = mat3( instanceMatrix ) * scsLocalNorm;
        #endif
        vStageSpotWorldPos = ( modelMatrix * scsLocalPos ).xyz;
        vStageSpotWorldNorm = normalize( mat3( modelMatrix ) * scsLocalNorm );
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform float uStageSpotNightMix;
        uniform float uStageSpotStrength;
        uniform float uStageSpotWrap;
        varying vec3 vStageSpotWorldPos;
        varying vec3 vStageSpotWorldNorm;
        `,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `
        #include <emissivemap_fragment>
        if ( uStageSpotNightMix > 0.002 ) {
          vec3 symPos = vec3( abs( vStageSpotWorldPos.x ), vStageSpotWorldPos.y, vStageSpotWorldPos.z );
          vec3 spotAxis = normalize( vec3( 0.0, 0.65 - 12.68, -36.35 - ( -32.6 ) ) );
          vec3 nW = normalize( vStageSpotWorldNorm );
          if ( !gl_FrontFacing ) nW = -nW;
          vec3 symN = vec3( vStageSpotWorldPos.x < 0.0 ? -nW.x : nW.x, nW.y, nW.z );

          float totalSpot = 0.0;
          vec3 bestDir = -spotAxis;
          float maxCone = 0.0;
          float heightMask = smoothstep( 3.8, 1.2, symPos.y );

          for ( int i = 0; i < 5; i++ ) {
            float sx = i == 0 ? 7.0 : ( i == 1 ? 11.1 : ( i == 2 ? 15.2 : ( i == 3 ? 19.3 : 23.4 ) ) );
            vec3 origin = vec3( sx, 12.68, -32.6 );
            vec3 toFrag = symPos - origin;
            float dist = length( toFrag );
            vec3 dir = toFrag / max( dist, 0.001 );
            float cosA = dot( dir, spotAxis );

            // Wide seamless flood cone blanketing 100% of the floral row, outer flanks & floor foot cascades
            float core = smoothstep( 0.955, 0.991, cosA );
            float soft = smoothstep( 0.932, 0.978, cosA );
            float contrib = ( core * 0.72 + soft * 0.28 ) * heightMask;
            totalSpot += contrib;
            if ( contrib > maxCone ) {
              maxCone = contrib;
              bestDir = -dir;
            }
          }

          if ( totalSpot > 0.001 ) {
            totalSpot = min( totalSpot, 1.05 );
            float ndl = clamp( ( dot( symN, bestDir ) + uStageSpotWrap ) / ( 1.0 + uStageSpotWrap ), 0.0, 1.0 );
            float topCrown = clamp( symN.y * 0.5 + 0.5, 0.0, 1.0 );
            float energy = totalSpot * ( 0.14 + 0.70 * ndl + 0.16 * topCrown ) * uStageSpotStrength * uStageSpotNightMix;

            // Gentle warm champagne-ivory gallery tint keeps pastel-blue hydrangeas & blush roses velvety and vivid
            vec3 spotTint = vec3( 1.12, 1.02, 0.87 );
            totalEmissiveRadiance += diffuseColor.rgb * spotTint * energy;
          }
        }
        `,
      );
  };
}

interface StageCeilingSpotlightsProps {
  wireframe?: boolean;
}

/**
 * 10 Architectural Champagne-Gold Ceiling Spotlights mounted cleanly along the underside of the
 * front stage transverse ceiling beam (y = 12.68m, z = 8.9m), projecting silky warm champagne-gold
 * volumetric downward light shafts onto the left & right horizontal stage floral rows in Night mode.
 */
export function StageCeilingSpotlights({ wireframe = false }: StageCeilingSpotlightsProps) {
  const canopyInstRef = useRef<THREE.InstancedMesh>(null);
  const bodyInstRef = useRef<THREE.InstancedMesh>(null);
  const lensInstRef = useRef<THREE.InstancedMesh>(null);
  const beamInstRef = useRef<THREE.InstancedMesh>(null);
  const haloInstRef = useRef<THREE.InstancedMesh>(null);
  const warmupFramesRef = useRef(0);

  const timeUniform = useMemo(() => ({ value: 0 }), []);

  const spots = useMemo(
    () =>
      [-1, 1].flatMap((side) =>
        STAGE_FLORAL_SPOT_XS.map((ax) => ({
          x: side * ax,
          originY: CEILING_BEAM_SOFFIT_Y,
          originZ: CEILING_BEAM_LOCAL_Z,
          targetY: FLORAL_ROW_TARGET_Y,
          targetZ: FLORAL_ROW_TARGET_LOCAL_Z,
        })),
      ),
    [],
  );

  const geos = useMemo(() => {
    // Sleek recessed ceiling mounting canopy flush against beam soffit (y = 0..-0.07)
    const canopy = new THREE.CylinderGeometry(0.145, 0.12, 0.075, 16);
    canopy.translate(0, -0.0375, 0);

    // Architectural champagne-gold spotlight barrel extending along local +Y (aligned downward via aimQuat)
    const body = new THREE.CylinderGeometry(0.115, 0.095, 0.34, 16);
    body.translate(0, 0.17, 0);

    // Glowing LED lens seated inside barrel mouth at y = 0.342
    const lens = new THREE.CircleGeometry(0.102, 16);
    lens.rotateX(-Math.PI / 2);
    lens.translate(0, 0.342, 0);

    // Tapered open volumetric downward cone: narrow at lens mouth (y = 0, r = 0.036) -> wide fan covering full floral row (y = 1, r = 1.0)
    const beam = new THREE.CylinderGeometry(1.0, 0.036, 1.0, 28, 1, true);
    beam.translate(0, 0.5, 0);

    const halo = new THREE.PlaneGeometry(1, 1);

    return { canopy, body, lens, beam, halo };
  }, []);

  const mats = useMemo(() => {
    const canopyMat = new THREE.MeshStandardMaterial({
      color: "#d4af62",
      metalness: 0.9,
      roughness: 0.34,
      envMapIntensity: 1.4,
    });

    const bodyMat = new THREE.MeshStandardMaterial({
      color: "#d8b468",
      metalness: 0.93,
      roughness: 0.28,
      envMapIntensity: 1.55,
    });

    const lensMat = new THREE.MeshStandardMaterial({
      color: "#fff8e8",
      emissive: new THREE.Color("#ffe7b3"),
      emissiveIntensity: 0.45,
      roughness: 0.1,
      metalness: 0.05,
      toneMapped: false,
    });

    // Silky Fresnel-feathered volumetric theatrical light shafts descending from ceiling beam onto floral row
    const beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uNightMix: stageCeilingSpotNightMix,
        uTime: timeUniform,
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying float vH;
        varying float vAngle;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;

        void main() {
          vH = clamp( position.y, 0.0, 1.0 );
          vAngle = atan( position.z, position.x );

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
        uniform float uTime;
        varying float vH;
        varying float vAngle;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;

        void main() {
          if ( uNightMix < 0.004 ) discard;

          float ndv = clamp( abs( dot( normalize( vViewNormal ), normalize( vViewDir ) ) ), 0.0, 1.0 );
          // Soft double-power Fresnel eliminates cone silhouettes while giving a luminous silky center shaft
          float edgeSoft = pow( ndv, 1.7 ) * 0.66 + pow( ndv, 3.4 ) * 0.44;

          // Smooth emergence at ceiling lens, soft translucent shaft down to the floral row
          float nearFade = smoothstep( 0.0, 0.032, vH );
          float farFade = smoothstep( 1.0, 0.84, vH );
          float axialFalloff = mix( 1.0, 0.60, pow( vH, 0.66 ) );

          // Ultra-gentle atmospheric shimmer across the descending light rays
          float shimmer = 0.94 + 0.06 * sin( vAngle * 4.0 + uTime * 0.55 + vH * 2.5 );

          float alpha = clamp( nearFade * farFade * axialFalloff * edgeSoft * shimmer * 0.21 * uNightMix, 0.0, 0.36 );
          if ( alpha < 0.002 ) discard;

          vec3 topTint = vec3( 1.22, 1.10, 0.86 );
          vec3 floralTint = vec3( 1.10, 0.94, 0.67 );
          vec3 col = mix( topTint, floralTint, smoothstep( 0.08, 0.92, vH ) );

          gl_FragColor = vec4( col, alpha );
          #include <colorspace_fragment>
        }
      `,
    });

    // Soft radial starlight halo at each ceiling spotlight lens mouth
    const haloMat = new THREE.ShaderMaterial({
      uniforms: {
        uNightMix: stageCeilingSpotNightMix,
        uTime: timeUniform,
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
          vPulse = 0.96 + 0.04 * sin( uTime * 1.9 + instOrigin.x * 0.45 );

          vec4 mvCenter = modelViewMatrix * vec4( instOrigin, 1.0 );
          mvCenter.xy += position.xy * ( instScale * vPulse );
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightMix;
        varying vec2 vUv;
        varying float vPulse;

        void main() {
          if ( uNightMix < 0.004 ) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float d = length( p );
          if ( d >= 1.0 ) discard;

          float core = exp( -d * d * 12.0 );
          float outer = pow( max( 0.0, 1.0 - d ), 2.2 );
          float alpha = clamp( ( core * 0.70 + outer * 0.32 ) * 0.72 * uNightMix * vPulse, 0.0, 0.8 );
          if ( alpha < 0.004 ) discard;

          vec3 col = mix( vec3( 1.18, 0.98, 0.66 ), vec3( 1.55, 1.42, 1.15 ), core );
          gl_FragColor = vec4( col, alpha );
          #include <colorspace_fragment>
        }
      `,
    });

    return { canopyMat, bodyMat, lensMat, beamMat, haloMat };
  }, [timeUniform]);

  useEffect(() => {
    mats.canopyMat.wireframe = wireframe;
    mats.bodyMat.wireframe = wireframe;
    mats.lensMat.wireframe = wireframe;
  }, [mats, wireframe]);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [geos, mats]);

  // Initialize night mix immediately on mount so late-mounted StageZone starts lit if Night mode is already ON
  useEffect(() => {
    stageCeilingSpotNightMix.value = useWeddingStore.getState().nightMode ? 1 : 0;
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const aimVec = new THREE.Vector3();
    const aimQuat = new THREE.Quaternion();

    spots.forEach((sp, idx) => {
      const pivotY = sp.originY - 0.07;

      // 1. Ceiling mounting canopy seated flush against beam soffit (y = 12.68)
      dummy.position.set(sp.x, sp.originY, sp.originZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      canopyInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // Compute exact downward aim direction from ceiling beam toward floral row center
      aimVec.set(0, sp.targetY - pivotY, sp.targetZ - sp.originZ);
      const dist = aimVec.length();
      aimVec.normalize();
      aimQuat.setFromUnitVectors(UP_AXIS, aimVec);

      // 2. Angled architectural spotlight barrel & recessed LED lens
      dummy.position.set(sp.x, pivotY, sp.originZ);
      dummy.quaternion.copy(aimQuat);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bodyInstRef.current?.setMatrixAt(idx, dummy.matrix);
      lensInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // 3. Wide silky volumetric downward light shaft fanning gracefully across the entire floral row
      const lensOffset = 0.34;
      const beamLen = Math.max(4.0, dist - lensOffset + 0.65);
      const beamRad = 3.05;
      dummy.position.set(
        sp.x + aimVec.x * lensOffset,
        pivotY + aimVec.y * lensOffset,
        sp.originZ + aimVec.z * lensOffset,
      );
      dummy.quaternion.copy(aimQuat);
      dummy.scale.set(beamRad, beamLen, beamRad);
      dummy.updateMatrix();
      beamInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // 4. Soft glowing lens halo billboard just below the lens mouth
      const haloOffset = 0.37;
      dummy.position.set(
        sp.x + aimVec.x * haloOffset,
        pivotY + aimVec.y * haloOffset,
        sp.originZ + aimVec.z * haloOffset,
      );
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1.05);
      dummy.updateMatrix();
      haloInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    [
      canopyInstRef.current,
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
  }, [spots, wireframe, geos, mats]);

  useFrame((state, delta) => {
    timeUniform.value = state.clock.elapsedTime;
    const targetNight = useWeddingStore.getState().nightMode ? 1 : 0;
    const prev = stageCeilingSpotNightMix.value;
    if (Math.abs(targetNight - prev) > 0.0005) {
      let next = prev + (targetNight - prev) * Math.min(1, delta * 2.4);
      if (Math.abs(targetNight - next) < 0.001) next = targetNight;
      stageCeilingSpotNightMix.value = next;
    }

    const nm = stageCeilingSpotNightMix.value;
    mats.lensMat.emissiveIntensity = 0.38 + nm * 3.6;

    if (warmupFramesRef.current < 2) {
      warmupFramesRef.current += 1;
    }

    const active = nm > 0.004 || warmupFramesRef.current < 2;
    if (beamInstRef.current && beamInstRef.current.visible !== active) {
      beamInstRef.current.visible = active;
    }
    if (haloInstRef.current && haloInstRef.current.visible !== active) {
      haloInstRef.current.visible = active;
    }
  });

  return (
    <group>
      <instancedMesh
        ref={canopyInstRef}
        args={[geos.canopy, mats.canopyMat, spots.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={bodyInstRef}
        args={[geos.body, mats.bodyMat, spots.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={lensInstRef}
        args={[geos.lens, mats.lensMat, spots.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      {!wireframe && (
        <>
          <instancedMesh
            ref={beamInstRef}
            args={[geos.beam, mats.beamMat, spots.length]}
            frustumCulled={false}
            renderOrder={11}
            raycast={NOOP_RAYCAST}
          />
          <instancedMesh
            ref={haloInstRef}
            args={[geos.halo, mats.haloMat, spots.length]}
            frustumCulled={false}
            renderOrder={13}
            raycast={NOOP_RAYCAST}
          />
        </>
      )}
    </group>
  );
}
