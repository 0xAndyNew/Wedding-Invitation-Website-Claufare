"use client";

import { useEffect, useMemo, useRef } from "react";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS, LOVE_STORY_MILESTONES, safeTextureUrl } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import { GardenButterflies } from "@/world/effects/GardenButterflies";
import {
  HurricaneCandleBatch,
  type HurricaneCandlePlacement,
} from "@/world/materials/HurricaneCandleBatch";
import { type FloralPlacement, LushFloralBatch } from "@/world/materials/LushFloralBatch";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface ZoneProps {
  wireframe: boolean;
}

interface AisleSpotlightSpec {
  baseX: number;
  baseZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

interface GoldArchStandSpec {
  x: number;
  z: number;
  scaleY: number;
  rotY: number;
}

// 54 densely overlapping billowing white/pastel-blue floral cloud mounds per side (z = +29.4 -> -32.08)
const HEDGE_Z_LIST = Array.from({ length: 54 }, (_, i) => 29.4 - i * 1.16);

// 9 symmetric pairs of slender tall gold arched floral stands spanning the full extended runway,
// staggered cleanly between the 4 Love Story frames (z = +3.5, -4.0, -11.5, -19.0)
const ARCH_STAND_Z_LIST = [24.8, 16.4, 8.4, 0.2, -7.6, -15.2, -22.6, -27.6, -32.2];
const ARCH_STAND_TOP_Y = 1.92;

const NOOP_RAYCAST = () => null;

const AISLE_BUTTERFLY_ANCHORS: [number, number][] = [
  [-3.82, 21.0],
  [3.82, 21.0],
  [-3.82, 11.0],
  [3.82, 11.0],
  [-3.82, 3.0],
  [3.82, 3.0],
  [-3.82, -5.0],
  [3.82, -5.0],
  [-3.82, -13.0],
  [3.82, -13.0],
  [-3.82, -21.0],
  [3.82, -21.0],
  [-3.82, -29.0],
  [3.82, -29.0],
];
const AISLE_BUTTERFLY_AMP_X: [number, number] = [0.45, 0.95];
const AISLE_BUTTERFLY_AMP_Z: [number, number] = [1.4, 2.6];
const AISLE_BUTTERFLY_HEIGHT: [number, number] = [0.92, 2.18];
const AISLE_BUTTERFLY_SCALE: [number, number] = [1.08, 1.45];

const AISLE_CANDLE_LIGHTS: {
  position: [number, number, number];
  dayIntensity: number;
  nightIntensity: number;
  distance: number;
}[] = [
  { position: [0, 1.4, 17.5], dayIntensity: 4.2, nightIntensity: 14.5, distance: 18 },
  { position: [0, 1.4, -3.5], dayIntensity: 4.2, nightIntensity: 14.5, distance: 16 },
  { position: [0, 1.4, -22.5], dayIntensity: 4.2, nightIntensity: 14.5, distance: 16 },
];

// 6 dedicated crisp pearl-white / soft cool-ice uplights keeping white & periwinkle flowers luminous & pure
const AISLE_FLORAL_UPLIGHTS: [number, number, number][] = [
  [-3.32, 0.96, 18.0],
  [3.32, 0.96, 18.0],
  [-3.32, 0.96, -2.5],
  [3.32, 0.96, -2.5],
  [-3.32, 0.96, -22.5],
  [3.32, 0.96, -22.5],
];

let cachedSpotlightBeamTexture: THREE.CanvasTexture | null = null;
function getSpotlightBeamTexture(): THREE.CanvasTexture {
  if (cachedSpotlightBeamTexture) return cachedSpotlightBeamTexture;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);

  // Crisp luminous pearl-white / soft ice-blue beam falloff for white & pastel-blue florals
  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0.0, "rgba(240, 246, 255, 0.0)");
  grad.addColorStop(0.08, "rgba(244, 249, 255, 0.88)");
  grad.addColorStop(0.36, "rgba(222, 236, 255, 0.46)");
  grad.addColorStop(0.74, "rgba(202, 224, 255, 0.14)");
  grad.addColorStop(1.0, "rgba(194, 218, 255, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  cachedSpotlightBeamTexture = tex;
  return tex;
}

/**
 * Merges an array of indexed BufferGeometries (all sharing position/normal/uv) into one
 * compact geometry so all 12 slender gold arched floral stands render in a single InstancedMesh draw call.
 */
function mergeSimpleGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  geos.forEach((g) => {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;
  geos.forEach((g) => {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    positions.set(pos.array as Float32Array, vOffset * 3);
    normals.set(norm.array as Float32Array, vOffset * 3);
    if (uv) {
      uvs.set(uv.array as Float32Array, vOffset * 2);
    }
    if (g.index) {
      const idxArr = g.index.array;
      for (let k = 0; k < idxArr.length; k++) {
        indices[iOffset + k] = idxArr[k] + vOffset;
      }
      iOffset += idxArr.length;
    } else {
      for (let k = 0; k < pos.count; k++) {
        indices[iOffset + k] = k + vOffset;
      }
      iOffset += pos.count;
    }
    vOffset += pos.count;
    g.dispose();
  });

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds one luxury slender Champagne-Gold Arched Floral Stand (`y = 0` base to `y = 2.48m` halo hoop,
 * floral crown tray seated at `y = ARCH_STAND_TOP_Y = 1.92m`) matching the reference ceremony arches:
 *  - Circular gold floor base ring hidden inside the low floral cloud
 *  - 2 intersecting slender arched wire-frame hoops supporting the floral tray
 *  - 1 graceful tall outer framing arch hoop rising behind/around the floral crown
 *  - Recessed circular gold tray cup holding the overflowing white-plumed floral arrangement
 */
function createGoldArchStandGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tubeR = 0.017;

  // Helper: slender inverted-U arch tube spanning [-halfSpan, +halfSpan] up to `peakY`
  const makeArchTube = (
    halfSpan: number,
    springY: number,
    peakY: number,
    rotY: number,
    offsetZ = 0,
    radius = tubeR,
  ) => {
    const pts: THREE.Vector3[] = [];
    const steps = 20;
    const archH = peakY - springY;
    pts.push(new THREE.Vector3(-halfSpan, 0.02, offsetZ));
    pts.push(new THREE.Vector3(-halfSpan, springY * 0.52, offsetZ));
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI - (i / steps) * Math.PI;
      pts.push(
        new THREE.Vector3(
          Math.cos(a) * halfSpan,
          springY + Math.sin(a) * archH,
          offsetZ,
        ),
      );
    }
    pts.push(new THREE.Vector3(halfSpan, springY * 0.52, offsetZ));
    pts.push(new THREE.Vector3(halfSpan, 0.02, offsetZ));

    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 32, radius, 8, false);
    if (rotY !== 0) tube.rotateY(rotY);
    parts.push(tube);
  };

  // 1. Twin intersecting structural arches rising to the floral crown tray (y = 1.92m)
  makeArchTube(0.32, 1.48, ARCH_STAND_TOP_Y, 0, 0, 0.017);
  makeArchTube(0.32, 1.48, ARCH_STAND_TOP_Y, Math.PI / 2, 0, 0.017);

  // 2. Taller delicate decorative outer framing arch hoop (seen rising gracefully around the side bouquets in reference)
  makeArchTube(0.44, 1.62, 2.48, Math.PI / 2, -0.14, 0.014);

  // 3. Slender mid-level decorative gold stabilizer rings (y = 0.03m base & y = 1.18m waist)
  const baseRing = new THREE.TorusGeometry(0.32, 0.018, 8, 24);
  baseRing.rotateX(Math.PI / 2);
  baseRing.translate(0, 0.025, 0);
  parts.push(baseRing);

  const waistRing = new THREE.TorusGeometry(0.32, 0.013, 8, 24);
  waistRing.rotateX(Math.PI / 2);
  waistRing.translate(0, 1.18, 0);
  parts.push(waistRing);

  // 4. Elevated floral tray saucer + rim ring at y = ARCH_STAND_TOP_Y
  const trayRing = new THREE.TorusGeometry(0.24, 0.016, 8, 24);
  trayRing.rotateX(Math.PI / 2);
  trayRing.translate(0, ARCH_STAND_TOP_Y - 0.02, 0);
  parts.push(trayRing);

  const trayDisc = new THREE.CylinderGeometry(0.24, 0.16, 0.055, 18);
  trayDisc.translate(0, ARCH_STAND_TOP_Y - 0.045, 0);
  parts.push(trayDisc);

  return mergeSimpleGeometries(parts);
}

export function AisleZone({ wireframe }: ZoneProps) {
  const spotBaseInstRef = useRef<THREE.InstancedMesh>(null);
  const spotBodyInstRef = useRef<THREE.InstancedMesh>(null);
  const spotLensInstRef = useRef<THREE.InstancedMesh>(null);
  const spotBeamInstRef = useRef<THREE.InstancedMesh>(null);
  const goldArchInstRef = useRef<THREE.InstancedMesh>(null);

  const qualityTier = useWeddingStore((s) => s.qualityTier);
  const nightMode = useWeddingStore((s) => s.nightMode);
  const storeMilestones = useWeddingStore((s) => s.siteData.loveStoryMilestones);
  const aisleMilestones = useMemo(() => {
    return LOVE_STORY_MILESTONES.map((base, idx) => {
      const dynamicItem = storeMilestones[idx];
      if (!dynamicItem) return base;
      return {
        ...dynamicItem,
        position: base.position,
        side: base.side,
      };
    });
  }, [storeMilestones]);

  const storyTextures = useTexture(
    aisleMilestones.map((m, idx) =>
      safeTextureUrl(m.imageUrl, LOVE_STORY_MILESTONES[idx].imageUrl),
    ),
  );

  useEffect(() => {
    storyTextures.forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.needsUpdate = true;
    });
  }, [storyTextures]);

  const aisleHs = HOTSPOTS.find((h) => h.id === "hs-love-story-aisle")!;

  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    metalRoughnessMap,
    metalNormalMap,
    sparkleGlowMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const spotBeamTex = useMemo(() => getSpotlightBeamTexture(), []);

  const {
    bouquets,
    candles,
    spotlights,
    goldStands,
    goldArchGeo,
    archFairyGeo,
    spotBaseGeo,
    spotBodyGeo,
    spotLensGeo,
    spotBeamGeo,
    spotHaloGeo,
    flowerGlowGeo,
  } = useMemo(() => {
    const bList: FloralPlacement[] = [];
    const cList: HurricaneCandlePlacement[] = [];
    const sList: AisleSpotlightSpec[] = [];
    const standList: GoldArchStandSpec[] = [];

    // TIER 1: Continuous billowing low white + pastel periwinkle/sky-blue + fresh lime-green floral clouds
    HEDGE_Z_LIST.forEach((z, idx) => {
      const wave = Math.sin(idx * 0.72) * 0.08;
      [-3.82, 3.82].forEach((xSide) => {
        const inward = xSide < 0 ? 1 : -1;
        const sideKey = xSide < 0 ? "left" : "right";

        // Keep floral clouds gracefully lower right in front of the 4 Love Story portrait frames (bottom y = 1.33m)
        const nearMilestone = LOVE_STORY_MILESTONES.some(
          (m) => m.side === sideKey && Math.abs(m.position[2] - z) < 1.45,
        );

        const staggerX = xSide - inward * ((idx % 2) * 0.09);
        const scale = nearMilestone ? 0.78 : 1.04 + wave + (idx % 3 === 0 ? 0.08 : 0);
        const baseY = scale * 0.08;

        bList.push({
          x: staggerX,
          y: baseY,
          z,
          s: scale,
          ry: idx * 1.37 + (xSide < 0 ? 0.25 : 2.35),
          variant: "aisle-cloud",
        });

        // Staggered 3-height crystal hurricane pillar candle clusters resting directly on the white mirror runway
        if (idx % 3 === 0) {
          const baseX = xSide + inward * 0.66;
          cList.push(
            { x: baseX, y: 0, z: z + 0.36, glassR: 0.092, glassH: 0.52, waxH: 0.38 },
            { x: baseX + inward * 0.16, y: 0, z: z + 0.12, glassR: 0.084, glassH: 0.39, waxH: 0.28 },
            { x: baseX - inward * 0.06, y: 0, z: z + 0.62, glassR: 0.078, glassH: 0.28, waxH: 0.2 },
          );

          // Miniature champagne-gold flower spotlight tucked cleanly between candle clusters, angled into the clouds
          sList.push({
            baseX: baseX - inward * 0.02,
            baseZ: z - 0.24,
            targetX: staggerX,
            targetY: nearMilestone ? 0.52 : 0.74,
            targetZ: z + 0.04,
          });
        }
      });
    });

    // TIER 2: 6 symmetric pairs of slender tall champagne-gold arched floral stands topped with plumed crowns
    ARCH_STAND_Z_LIST.forEach((sz, idx) => {
      const standScaleY = idx % 2 === 0 ? 1.04 : 0.96;
      [-4.12, 4.12].forEach((sx) => {
        const rotY = sx < 0 ? 0.08 : Math.PI - 0.08;
        standList.push({ x: sx, z: sz, scaleY: standScaleY, rotY });

        // Overflowing white-blue-lime + white ostrich-plume floral crown seated cleanly on top of the gold arch tray
        bList.push({
          x: sx,
          y: ARCH_STAND_TOP_Y * standScaleY + 0.03,
          z: sz,
          s: 1.08 + (idx % 2) * 0.06,
          ry: idx * 1.15 + (sx < 0 ? 0.4 : 2.6),
          variant: "aisle-crown",
        });
      });
    });

    // Soft white-blue cloud collars hugging the base of each Love Story marble pedestal
    LOVE_STORY_MILESTONES.forEach((m, idx) => {
      const [mx, , mz] = m.position;
      bList.push({
        x: mx,
        y: 0.06,
        z: mz,
        s: 0.56,
        ry: idx * 1.5 + 0.8,
        variant: "aisle-cloud",
      });
    });

    // Warm twinkling fairy light droplets weaving along the 12 slender gold arched stands
    const fairyPerStand = 8;
    const archFairyPos = new Float32Array(standList.length * fairyPerStand * 3);
    standList.forEach((st, sIdx) => {
      for (let k = 0; k < fairyPerStand; k++) {
        const a = (k / fairyPerStand) * Math.PI * 2 + sIdx * 0.7;
        const h = 0.55 + (k / (fairyPerStand - 1)) * (ARCH_STAND_TOP_Y * st.scaleY - 0.5);
        const r = 0.31 + (k % 2) * 0.05;
        const i3 = (sIdx * fairyPerStand + k) * 3;
        archFairyPos[i3] = st.x + Math.cos(a) * r;
        archFairyPos[i3 + 1] = h;
        archFairyPos[i3 + 2] = st.z + Math.sin(a) * r;
      }
    });
    const aFairyGeo = new THREE.BufferGeometry();
    aFairyGeo.setAttribute("position", new THREE.BufferAttribute(archFairyPos, 3));
    aFairyGeo.computeBoundingSphere();

    // Instanced mini spotlight geometries aligned along local +Y from origin (y=0) for exact aim-vector orientation
    const baseGeo = new THREE.CylinderGeometry(0.048, 0.056, 0.036, 12);
    const bodyGeo = new THREE.CylinderGeometry(0.044, 0.032, 0.125, 12);
    bodyGeo.translate(0, 0.0625, 0);
    const lensGeo = new THREE.CircleGeometry(0.036, 12);
    lensGeo.rotateX(-Math.PI / 2);
    lensGeo.translate(0, 0.126, 0);
    const beamGeo = new THREE.CylinderGeometry(0.46, 0.042, 1.24, 14, 1, true);
    beamGeo.translate(0, 0.62, 0);

    // Crisp luminous shimmer points at each spotlight lens + soft pearl highlight pools nestled in the floral clouds
    const haloPositions = new Float32Array(sList.length * 3);
    const flowerGlowPositions = new Float32Array(sList.length * 3);
    const dirTmp = new THREE.Vector3();
    sList.forEach((sp, i) => {
      dirTmp.set(sp.targetX - sp.baseX, sp.targetY - 0.06, sp.targetZ - sp.baseZ).normalize();
      haloPositions[i * 3] = sp.baseX + dirTmp.x * 0.14;
      haloPositions[i * 3 + 1] = 0.06 + dirTmp.y * 0.14;
      haloPositions[i * 3 + 2] = sp.baseZ + dirTmp.z * 0.14;

      flowerGlowPositions[i * 3] = sp.targetX;
      flowerGlowPositions[i * 3 + 1] = sp.targetY * 0.92;
      flowerGlowPositions[i * 3 + 2] = sp.targetZ;
    });

    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute("position", new THREE.BufferAttribute(haloPositions, 3));
    haloGeo.computeBoundingSphere();

    const fgGeo = new THREE.BufferGeometry();
    fgGeo.setAttribute("position", new THREE.BufferAttribute(flowerGlowPositions, 3));
    fgGeo.computeBoundingSphere();

    return {
      bouquets: bList,
      candles: cList,
      spotlights: sList,
      goldStands: standList,
      goldArchGeo: createGoldArchStandGeometry(),
      archFairyGeo: aFairyGeo,
      spotBaseGeo: baseGeo,
      spotBodyGeo: bodyGeo,
      spotLensGeo: lensGeo,
      spotBeamGeo: beamGeo,
      spotHaloGeo: haloGeo,
      flowerGlowGeo: fgGeo,
    };
  }, []);

  useEffect(() => {
    return () => {
      goldArchGeo.dispose();
      archFairyGeo.dispose();
      spotBaseGeo.dispose();
      spotBodyGeo.dispose();
      spotLensGeo.dispose();
      spotBeamGeo.dispose();
      spotHaloGeo.dispose();
      flowerGlowGeo.dispose();
    };
  }, [goldArchGeo, archFairyGeo, spotBaseGeo, spotBodyGeo, spotLensGeo, spotBeamGeo, spotHaloGeo, flowerGlowGeo]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const upVec = new THREE.Vector3(0, 1, 0);
    const aimVec = new THREE.Vector3();
    const aimQuat = new THREE.Quaternion();

    // Populate the 12 slender gold arched floral stands
    goldStands.forEach((st, idx) => {
      dummy.position.set(st.x, 0, st.z);
      dummy.rotation.set(0, st.rotY, 0);
      dummy.scale.set(1, st.scaleY, 1);
      dummy.updateMatrix();
      goldArchInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    if (goldArchInstRef.current) {
      goldArchInstRef.current.instanceMatrix.needsUpdate = true;
      goldArchInstRef.current.computeBoundingSphere();
    }

    spotlights.forEach((sp, idx) => {
      // 1. Flat brass floor base puck
      dummy.position.set(sp.baseX, 0.018, sp.baseZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      spotBaseInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // Compute exact aim direction from mini lamp mount up into the floral cloud
      aimVec.set(sp.targetX - sp.baseX, sp.targetY - 0.06, sp.targetZ - sp.baseZ).normalize();
      aimQuat.setFromUnitVectors(upVec, aimVec);

      // 2. Tilted champagne-gold spotlight housing & glowing LED lens
      dummy.position.set(sp.baseX, 0.06, sp.baseZ);
      dummy.quaternion.copy(aimQuat);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      spotBodyInstRef.current?.setMatrixAt(idx, dummy.matrix);
      spotLensInstRef.current?.setMatrixAt(idx, dummy.matrix);

      // 3. Soft additive spotlight cone extending directly from the lens mouth into the floral cloud
      dummy.position.set(
        sp.baseX + aimVec.x * 0.12,
        0.06 + aimVec.y * 0.12,
        sp.baseZ + aimVec.z * 0.12,
      );
      dummy.quaternion.copy(aimQuat);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      spotBeamInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    [
      spotBaseInstRef.current,
      spotBodyInstRef.current,
      spotLensInstRef.current,
      spotBeamInstRef.current,
    ].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [goldStands, spotlights, wireframe]);

  return (
    <group>
      {/* Two-Tier White, Pastel Periwinkle-Blue & Fresh Lime-Green Aisle Floral Clouds + Plumed Stand Crowns */}
      <LushFloralBatch
        items={bouquets}
        wireframe={wireframe}
        withFairyLights
        fairyLightOpacity={nightMode ? 0.42 : 0.24}
        castShadows={false}
      />

      {/* 6 Symmetric Pairs of Slender Champagne-Gold Arched Floral Stands */}
      <instancedMesh
        ref={goldArchInstRef}
        args={[goldArchGeo, undefined, goldStands.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e5c476"
          metalness={0.95}
          roughness={0.28}
          roughnessMap={metalRoughnessMap}
          normalMap={metalNormalMap}
          normalScale={[0.2, 0.2]}
          envMapIntensity={1.75}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Delicate Warm Golden Twinkling Fairy Lights Weaving Through the Gold Arched Stands */}
      {!wireframe && (
        <points geometry={archFairyGeo} frustumCulled={false} raycast={NOOP_RAYCAST}>
          <pointsMaterial
            map={sparkleGlowMap}
            color="#ffe5a3"
            size={nightMode ? 0.34 : 0.24}
            transparent
            opacity={nightMode ? 0.88 : 0.64}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            sizeAttenuation
            toneMapped={false}
          />
        </points>
      )}

      {/* Graceful Animated 3D Butterflies Fluttering Along Both White-Blue Floral Cloud Rows */}
      <GardenButterflies
        beds={AISLE_BUTTERFLY_ANCHORS}
        baseY={0.32}
        qualityTier={qualityTier}
        wireframe={wireframe}
        perBedHigh={4}
        perBedBalanced={2}
        spreadX={0.55}
        spreadZ={2.8}
        ampXRange={AISLE_BUTTERFLY_AMP_X}
        ampZRange={AISLE_BUTTERFLY_AMP_Z}
        heightRange={AISLE_BUTTERFLY_HEIGHT}
        scaleRange={AISLE_BUTTERFLY_SCALE}
        seed={20261201}
      />

      {/* Miniature Champagne-Gold Aisle Flower Spotlights (Base, Housing, Luminous Pearl-Ice Lens & Soft Beams) */}
      <instancedMesh
        ref={spotBaseInstRef}
        args={[spotBaseGeo, undefined, spotlights.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#d8b263"
          metalness={0.92}
          roughness={0.34}
          envMapIntensity={1.5}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={spotBodyInstRef}
        args={[spotBodyGeo, undefined, spotlights.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e4c274"
          metalness={0.94}
          roughness={0.28}
          envMapIntensity={1.65}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={spotLensInstRef}
        args={[spotLensGeo, undefined, spotlights.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#f8fbff"
          emissive={nightMode ? "#c8dfff" : "#eef6ff"}
          emissiveIntensity={nightMode ? 2.4 : 1.5}
          roughness={0.12}
          toneMapped={false}
          wireframe={wireframe}
        />
      </instancedMesh>
      {!wireframe && (
        <>
          <instancedMesh
            ref={spotBeamInstRef}
            args={[spotBeamGeo, undefined, spotlights.length]}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          >
            <meshBasicMaterial
              map={spotBeamTex}
              color={nightMode ? "#bfd8ff" : "#e8f2ff"}
              transparent
              opacity={nightMode ? 0.18 : 0.06}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </instancedMesh>
          <points geometry={spotHaloGeo} frustumCulled={false} raycast={NOOP_RAYCAST}>
            <pointsMaterial
              map={sparkleGlowMap}
              color={nightMode ? "#cce0ff" : "#f0f6ff"}
              size={nightMode ? 0.38 : 0.26}
              transparent
              opacity={nightMode ? 0.65 : 0.42}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              sizeAttenuation
              toneMapped={false}
            />
          </points>
          <points geometry={flowerGlowGeo} frustumCulled={false} raycast={NOOP_RAYCAST}>
            <pointsMaterial
              map={sparkleGlowMap}
              color={nightMode ? "#c8ddff" : "#eef5ff"}
              size={nightMode ? 0.96 : 0.72}
              transparent
              opacity={nightMode ? 0.12 : 0.04}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              sizeAttenuation
              toneMapped={false}
            />
          </points>
        </>
      )}

      {/* Gentle Low-Angle Accent Lights Highlighting Both White-Blue Floral Clouds Without Washing Out Colors */}
      {AISLE_FLORAL_UPLIGHTS.map((pos, idx) => (
        <pointLight
          key={`floral-uplight-${idx}`}
          position={pos}
          color={nightMode ? "#cfe0ff" : "#f4f8ff"}
          intensity={nightMode ? 9.5 : 2.4}
          distance={14.5}
          decay={1.9}
        />
      ))}

      {/* Photorealistic Crystal Hurricane Pillar Candles with Warm Golden Glow Reflecting on White Mirror Floor */}
      <HurricaneCandleBatch items={candles} wireframe={wireframe} accentLights={AISLE_CANDLE_LIGHTS} />

      {/* 4 Warm Calacatta Marble & Brushed Champagne-Gold Love Story Portrait Pedestals */}
      {aisleMilestones.map((milestone, idx) => {
        const [mx, , mz] = milestone.position;
        const rotY = milestone.side === "left" ? 0.38 : -0.38;

        return (
          <group key={milestone.id} position={[mx, 0, mz]} rotation-y={rotY}>
            <mesh position={[0, 0.72, 0]} receiveShadow raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.16, 0.25, 1.44, 16]} />
              <meshStandardMaterial
                map={carraraMarbleMap}
                normalMap={carraraNormalMap}
                roughnessMap={carraraRoughnessMap}
                color="#f7f1e5"
                roughness={0.85}
                wireframe={wireframe}
              />
            </mesh>
            <mesh
              position={[0, 1.82, 0]}
              receiveShadow
              onClick={(e) => {
                if (e.delta > 6 || liveTourState.isDraggingLook) return;
                e.stopPropagation();
                const s = useWeddingStore.getState();
                playClickChime(s.soundEnabled);
                s.openHotspotModal(
                  { kind: "love_story", milestoneId: milestone.id },
                  { standPos: [mx * 0.35, 2.25, mz + 4.5], lookAt: [mx, 1.75, mz] },
                );
              }}
              onPointerOver={(e) => {
                if (liveTourState.isDraggingLook) return;
                e.stopPropagation();
                useWeddingStore.getState().setHoveredLabel(
                  `${milestone.year} • ${milestone.title} (Click xem câu chuyện)`,
                );
                document.body.style.cursor = "pointer";
              }}
              onPointerOut={() => {
                useWeddingStore.getState().setHoveredLabel(null);
                document.body.style.cursor = "grab";
              }}
            >
              <boxGeometry args={[1.42, 0.98, 0.065]} />
              <meshStandardMaterial
                color="#e2be70"
                metalness={0.95}
                roughness={0.86}
                roughnessMap={metalRoughnessMap}
                normalMap={metalNormalMap}
                envMapIntensity={1.5}
              />
            </mesh>
            <mesh position={[0, 1.82, 0.036]} raycast={NOOP_RAYCAST}>
              <planeGeometry args={[1.28, 0.84]} />
              <meshStandardMaterial map={storyTextures[idx]} roughness={0.28} metalness={0.02} />
            </mesh>
            <Text position={[0, 2.55, 0]} fontSize={0.098} color="#5c4318" anchorX="center" anchorY="middle">
              {`${milestone.year} • ${milestone.title}`}
            </Text>
          </group>
        );
      })}

      <HotspotMarker3D
        position={[-4.35, 3.0, 3.5]}
        label="Đại Lộ Chuyện Tình Yêu"
        badgeText="4 CỘT MỐC KỶ NIỆM"
        scale={1.06}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "love_story", milestoneId: "story-1" },
            { standPos: aisleHs.cameraStandPos, lookAt: aisleHs.lookAtTarget },
          )
        }
      />
    </group>
  );
}
