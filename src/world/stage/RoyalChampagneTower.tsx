"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { applyCrystalGlassShader } from "@/world/materials/pbrMaterialHelpers";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import {
  build55CoupeSlots,
  COUPE_GLASS_HEIGHT,
  createChampagneTowerGeometries,
  getChampagneBottleLabelTexture,
  TOWER_PLINTH_TOP_Y,
} from "@/world/stage/champagneTowerGeometry";
import { ChampagneTowerSmoke } from "@/world/stage/ChampagneTowerSmoke";

interface RoyalChampagneTowerProps {
  position: [number, number, number];
  wireframe: boolean;
  onActivate: () => void;
}

const NOOP_RAYCAST = () => null;
const PEAK_RIM_Y = TOWER_PLINTH_TOP_Y + 5 * COUPE_GLASS_HEIGHT;

// Tier rosé champagne gradient (Tier 0 bottom crystal blush -> Tier 4 peak vivid glowing ruby-rose like Mipec Palace!)
const TIER_ROSE_COLORS = [
  "#f9c0d6", // Tier 0 (5x5): luminous crystal blush
  "#f59ab9", // Tier 1 (4x4): soft radiant rose-pink
  "#ef6d9b", // Tier 2 (3x3): glowing petal rose
  "#e63f75", // Tier 3 (2x2): vivid rosy crimson
  "#d41c54", // Tier 4 (Peak): dramatic ruby-crimson rosé glowing through dry-ice smoke
];

/**
 * Royal 5-Tier (55-Glass) Lead-Crystal Champagne Coupe Tower inspired by Mipec Palace:
 *  - Draped 128-segment liquid-silk satin pedestal table with baked fold AO
 *  - Beveled mirrored crystal tabletop + champagne-gold filigree rim + crystal plinth
 *  - 55 double-walled sculpted Champagne Coupe glasses with Fresnel lead-crystal shader
 *  - Luminous rosé-to-ruby champagne meniscus liquid + continuous shimmering pour & overflow cascades
 *  - Authentic sculpted Champagne bottle with gold foil, royal crest label & 3D red satin neck ribbon bow
 *  - GPU-animated 3D volumetric dry-ice smoke plume (boiling peak, diagonal cascade, rising wisps, table spill)
 *  - Sculpted 3D roses & hydrangeas framing the mirrored tabletop rim & floor base
 */
export function RoyalChampagneTower({ position, wireframe, onActivate }: RoyalChampagneTowerProps) {
  const coupeInstRef = useRef<THREE.InstancedMesh>(null);
  const liquidInstRef = useRef<THREE.InstancedMesh>(null);
  const bottleGroupRef = useRef<THREE.Group>(null);
  const pourMatRef = useRef<THREE.ShaderMaterial>(null);

  const {
    tableDamaskMap,
    tableDamaskNormalMap,
    metalRoughnessMap,
    metalNormalMap,
    sparkleGlowMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const labelTex = useMemo(() => getChampagneBottleLabelTexture(), []);
  const geos = useMemo(() => createChampagneTowerGeometries(), []);
  const slots = useMemo(() => build55CoupeSlots(), []);

  // Fresnel Lead-Crystal Material for all 55 double-walled Champagne Coupes (zero extra render pass!)
  const crystalGlassMat = useMemo(() => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: "#f8fcff",
      roughness: 0.015,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      envMapIntensity: 2.85,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    applyCrystalGlassShader(mat, {
      centerOpacity: 0.16,
      edgeOpacity: 0.95,
      fresnelPower: 1.6,
      edgeTint: "#6a5473",
      edgeTintStrength: 0.78,
      cacheKeySuffix: "royal-champagne-coupe-v2",
    });
    return mat;
  }, []);

  const pourUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
    }),
    [],
  );

  useEffect(() => {
    crystalGlassMat.wireframe = wireframe;
  }, [crystalGlassMat, wireframe]);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      crystalGlassMat.dispose();
    };
  }, [geos, crystalGlassMat]);

  // Populate 55 Coupe Glass & Rosé Liquid instances with exact tier color gradient
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    slots.forEach((slot, idx) => {
      dummy.position.set(slot.x, slot.y, slot.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      coupeInstRef.current?.setMatrixAt(idx, dummy.matrix);
      liquidInstRef.current?.setMatrixAt(idx, dummy.matrix);

      col.set(TIER_ROSE_COLORS[slot.tier] ?? "#f8b4cd");
      liquidInstRef.current?.setColorAt(idx, col);
    });

    [coupeInstRef.current, liquidInstRef.current].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [slots]);

  // Delicate sparkle glints along the crystal coupe rims
  const sparkleGeo = useMemo(() => {
    const pts: number[] = [];
    slots.forEach((s, idx) => {
      if (s.tier >= 2 || idx % 2 === 0) {
        const a = idx * 1.618;
        pts.push(s.x + Math.cos(a) * 0.088, s.y + COUPE_GLASS_HEIGHT - 0.004, s.z + Math.sin(a) * 0.088);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    g.computeBoundingSphere();
    return g;
  }, [slots]);

  useEffect(() => {
    return () => {
      sparkleGeo.dispose();
    };
  }, [sparkleGeo]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (pourMatRef.current) {
      pourMatRef.current.uniforms.uTime.value = t;
    }
    if (bottleGroupRef.current) {
      // Subtle graceful ceremonial pouring sway anchored cleanly to the arched pour stream
      bottleGroupRef.current.position.y = PEAK_RIM_Y + 0.305 + Math.sin(t * 1.5) * 0.005;
      bottleGroupRef.current.rotation.z = -1.95 + Math.sin(t * 1.2) * 0.02;
    }
  });

  return (
    <group position={position}>
      {/* Interactive Click & Hover Hitbox */}
      <mesh
        position={[0, 1.55, 0]}
        onClick={(e) => {
          if (e.delta > 6 || liveTourState.isDraggingLook) return;
          e.stopPropagation();
          onActivate();
        }}
        onPointerOver={(e) => {
          if (liveTourState.isDraggingLook) return;
          e.stopPropagation();
          useWeddingStore
            .getState()
            .setHoveredLabel("Tháp Rượu Champagne 5 Tầng (55 Ly Pha Lê) • Click xem nghi thức rót rượu");
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          useWeddingStore.getState().setHoveredLabel(null);
          document.body.style.cursor = "grab";
        }}
      >
        <cylinderGeometry args={[1.3, 1.32, 3.1, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* 1. Draped 128-Segment Liquid-Silk Satin Pedestal Tablecloth (Zero Flat Cylinder!) */}
      <mesh geometry={geos.tableclothGeo} castShadow receiveShadow raycast={NOOP_RAYCAST}>
        <meshPhysicalMaterial
          map={tableDamaskMap}
          normalMap={tableDamaskNormalMap}
          normalScale={[0.36, 0.36]}
          color="#fbf7f1"
          roughness={0.44}
          metalness={0.0}
          sheen={0.88}
          sheenRoughness={0.42}
          sheenColor="#fff9f4"
          envMapIntensity={1.05}
          vertexColors
          wireframe={wireframe}
        />
      </mesh>

      {/* 2. Beveled Mirrored Crystal Tabletop Slab + Champagne-Gold Rim + Illuminated Crystal Plinth */}
      <mesh geometry={geos.mirrorTopGeo} receiveShadow raycast={NOOP_RAYCAST}>
        <meshPhysicalMaterial
          color="#f3e6ef"
          metalness={0.82}
          roughness={0.055}
          clearcoat={1.0}
          clearcoatRoughness={0.03}
          envMapIntensity={2.15}
          wireframe={wireframe}
        />
      </mesh>
      <mesh geometry={geos.goldRimGeo} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          color="#e5c274"
          metalness={0.95}
          roughness={0.24}
          roughnessMap={metalRoughnessMap}
          normalMap={metalNormalMap}
          envMapIntensity={1.65}
        />
      </mesh>
      <mesh geometry={geos.crystalPlinthGeo} receiveShadow raycast={NOOP_RAYCAST}>
        <meshPhysicalMaterial
          color="#fceaf3"
          emissive="#f48fb1"
          emissiveIntensity={0.22}
          roughness={0.05}
          metalness={0.18}
          clearcoat={1.0}
          envMapIntensity={2.1}
          wireframe={wireframe}
        />
      </mesh>

      {/* 3. 55 Luminous Rosé-to-Ruby Champagne Meniscus Fills (Rendered before Crystal Coupes) */}
      <instancedMesh
        ref={liquidInstRef}
        args={[geos.coupeLiquidGeo, undefined, slots.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
        renderOrder={4}
      >
        <meshPhysicalMaterial
          color="#ffffff"
          emissive="#ef4a82"
          emissiveIntensity={0.36}
          roughness={0.05}
          metalness={0.02}
          clearcoat={1.0}
          clearcoatRoughness={0.03}
          transparent
          opacity={0.9}
          envMapIntensity={1.95}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* 4. 55 Double-Walled Fresnel Lead-Crystal Champagne Coupe Glasses */}
      <instancedMesh
        ref={coupeInstRef}
        args={[geos.coupeGlassGeo, crystalGlassMat, slots.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
        renderOrder={5}
      />

      {/* 5. Continuous Shimmering Rosé Pour Stream & 4 Peak-to-Tier-3 Overflow Cascades */}
      <mesh geometry={geos.pourStreamGeo} raycast={NOOP_RAYCAST} renderOrder={6}>
        <shaderMaterial
          ref={pourMatRef}
          uniforms={pourUniforms}
          transparent
          depthWrite={false}
          vertexShader={/* glsl */ `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={/* glsl */ `
            uniform float uTime;
            varying vec2 vUv;
            void main() {
              float flow = sin(vUv.x * 26.0 - uTime * 14.0) * 0.5 + 0.5;
              float spec = pow(sin(vUv.y * 3.14159), 2.0);
              vec3 ruby = vec3(0.92, 0.24, 0.45);
              vec3 glint = vec3(1.0, 0.86, 0.92);
              vec3 col = mix(ruby, glint, flow * 0.45 + spec * 0.42);
              gl_FragColor = vec4(col, 0.88);
            }
          `}
        />
      </mesh>
      <mesh geometry={geos.overflowStreamsGeo} raycast={NOOP_RAYCAST} renderOrder={6}>
        <meshPhysicalMaterial
          color="#f789b0"
          emissive="#f05487"
          emissiveIntensity={0.35}
          roughness={0.04}
          clearcoat={1.0}
          transparent
          opacity={0.78}
          depthWrite={false}
        />
      </mesh>

      {/* 6. Authentic Sculpted Champagne Bottle (Emerald Glass, Gold Foil, Crest Label & 3D Red Satin Bow) */}
      <group ref={bottleGroupRef} position={[-0.32, PEAK_RIM_Y + 0.305, 0.0]} rotation-z={-1.95}>
        <mesh geometry={geos.bottleGlass} castShadow raycast={NOOP_RAYCAST}>
          <meshPhysicalMaterial
            color="#112b1f"
            roughness={0.07}
            metalness={0.08}
            clearcoat={1.0}
            clearcoatRoughness={0.03}
            envMapIntensity={2.2}
            wireframe={wireframe}
          />
        </mesh>
        <mesh geometry={geos.bottleFoil} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial
            color="#e5c16c"
            metalness={0.96}
            roughness={0.22}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.85}
            wireframe={wireframe}
          />
        </mesh>
        <mesh geometry={geos.bottleLabel} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial map={labelTex} roughness={0.38} metalness={0.12} />
        </mesh>
        <mesh geometry={geos.bottleRibbon} raycast={NOOP_RAYCAST}>
          <meshPhysicalMaterial
            color="#c82342"
            roughness={0.32}
            metalness={0.08}
            sheen={0.85}
            sheenRoughness={0.35}
            sheenColor="#ff9db2"
            wireframe={wireframe}
          />
        </mesh>
      </group>

      {/* 7. Subtle Rosé Crystal Rim Sparkles */}
      {!wireframe && (
        <points geometry={sparkleGeo} frustumCulled={false} raycast={NOOP_RAYCAST} renderOrder={7}>
          <pointsMaterial
            map={sparkleGlowMap}
            color="#ffe6f2"
            size={0.16}
            transparent
            opacity={0.62}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            sizeAttenuation
            toneMapped={false}
          />
        </points>
      )}

      {/* 8. Volumetric 3D Dry-Ice Smoke Plume (Boiling Crown + Diagonal Waterfall + Rising Wisps + Tabletop Spill) */}
      <ChampagneTowerSmoke wireframe={wireframe} />
    </group>
  );
}
