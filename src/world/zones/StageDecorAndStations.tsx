"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playCelebrationChime, playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS, safeTextureUrl } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import {
  HurricaneCandleBatch,
  type HurricaneCandlePlacement,
} from "@/world/materials/HurricaneCandleBatch";
import { type FloralPlacement, LushFloralBatch } from "@/world/materials/LushFloralBatch";
import {
  NightUplightBatch,
  type NightAccentLightSpec,
  type NightUplightSpec,
} from "@/world/materials/NightUplightBatch";
import { applyBotanicalWindAndSSS } from "@/world/materials/pbrMaterialHelpers";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { getGardenSoilPBR } from "@/world/materials/treePlanterSystem";
import { useStageTreeGLBs, type WishingCardAnchor } from "@/world/materials/useBotanicalGLB";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";

const STAGE_DECK_Y = 1.36;
const NOOP_RAYCAST = () => null;

const ARCH_BAYS = [
  { x: -22.6, w: 3.8, h: 6.4 },
  { x: -17.6, w: 5.8, h: 7.5 },
  { x: -12.0, w: 4.4, h: 7.9 },
  { x: -6.8, w: 4.8, h: 8.6 },
  { x: 0, w: 8.2, h: 9.2 },
  { x: 6.8, w: 4.8, h: 8.6 },
  { x: 12.0, w: 4.4, h: 7.9 },
  { x: 17.6, w: 5.8, h: 7.5 },
  { x: 22.6, w: 3.8, h: 6.4 },
];

interface StageDecorAndStationsProps {
  wireframe: boolean;
}

const STAGE_STEP_CANDLE_LIGHTS: {
  position: [number, number, number];
  dayIntensity: number;
  nightIntensity: number;
  distance: number;
}[] = [
  { position: [-10.2, 1.45, 5.25], dayIntensity: 3.8, nightIntensity: 15.5, distance: 13.5 },
  { position: [-17.2, 1.45, 5.25], dayIntensity: 3.8, nightIntensity: 15.5, distance: 13.5 },
  { position: [10.2, 1.45, 5.25], dayIntensity: 3.8, nightIntensity: 15.5, distance: 13.5 },
  { position: [17.2, 1.45, 5.25], dayIntensity: 3.8, nightIntensity: 15.5, distance: 13.5 },
];

// Soft Night-Only Base Uplights for the 2 Grand Stage Corner White-Blossom Trees
const STAGE_CORNER_TREE_UPLIGHTS: NightUplightSpec[] = [-22.6, 22.6].flatMap((tx) => {
  const dirToCenter = tx < 0 ? 1 : -1;
  return [
    {
      base: [tx + dirToCenter * 0.42, STAGE_DECK_Y + 0.8, 0.6 + 0.34],
      target: [tx, STAGE_DECK_Y + 4.3, 0.6],
      scale: 0.92,
      beamLength: 3.1,
      beamRadius: 1.25,
      haloSize: 0.38,
    },
    {
      base: [tx - dirToCenter * 0.34, STAGE_DECK_Y + 0.8, 0.6 + 0.42],
      target: [tx, STAGE_DECK_Y + 4.3, 0.6],
      scale: 0.92,
      beamLength: 3.1,
      beamRadius: 1.25,
      haloSize: 0.38,
    },
  ];
});

const STAGE_CORNER_TREE_NIGHT_LIGHTS: NightAccentLightSpec[] = [
  { position: [-22.1, STAGE_DECK_Y + 2.3, 1.15], nightIntensity: 12.5, distance: 9.5, color: "#ffe7be" },
  { position: [22.1, STAGE_DECK_Y + 2.3, 1.15], nightIntensity: 12.5, distance: 9.5, color: "#ffe7be" },
];

// Petite Base Uplights seated inside the Right-Wing Wishing Tree Marble Urn (local to [14.8, STAGE_DECK_Y, 1.25])
const WISHING_TREE_UPLIGHTS: NightUplightSpec[] = [
  {
    base: [-0.32, 0.62, 0.24],
    target: [0, 2.5, 0],
    scale: 0.78,
    beamLength: 2.1,
    beamRadius: 0.9,
    haloSize: 0.32,
  },
  {
    base: [0.32, 0.62, 0.24],
    target: [0, 2.5, 0],
    scale: 0.78,
    beamLength: 2.1,
    beamRadius: 0.9,
    haloSize: 0.32,
  },
];

/**
 * Classical molded Carrara marble urn planter (`LatheGeometry`) with stepped plinth,
 * tapered classical dado wall, sculpted bullnose lip, and inner recessed retaining wall.
 */
function createStageUrnPlanterGeometry(outerR: number, height: number, radialSegs = 40): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(outerR * 0.86, 0.0),
    new THREE.Vector2(outerR * 0.86, height * 0.075),
    new THREE.Vector2(outerR * 0.81, height * 0.115),
    new THREE.Vector2(outerR * 0.76, height * 0.16),
    new THREE.Vector2(outerR * 0.88, height * 0.78),
    new THREE.Vector2(outerR * 0.95, height * 0.87),
    new THREE.Vector2(outerR * 1.0, height * 0.94),
    new THREE.Vector2(outerR * 0.99, height * 0.99),
    new THREE.Vector2(outerR * 0.93, height),
    new THREE.Vector2(outerR * 0.86, height * 0.975),
    new THREE.Vector2(outerR * 0.84, height * 0.78),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 0.85);
  }
  uv.needsUpdate = true;
  geo.setAttribute("uv1", uv.clone());
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Gently mounded organic loamy soil bed seated inside a stage marble planter,
 * with subtle vertex AO near the stone inner wall and trunk collar.
 */
function createStageSoilMoundGeometry(innerR: number, edgeY: number, centerY: number, radialSegs = 28, rings = 6): THREE.BufferGeometry {
  const outerR = innerR + 0.015;
  const positions: number[] = [0, centerY, 0];
  const uvs: number[] = [0.5, 0.5];
  const colors: number[] = [0.78, 0.77, 0.76];
  const indices: number[] = [];

  for (let ri = 1; ri <= rings; ri++) {
    const frac = ri / rings;
    const r = outerR * frac;
    const bell = 1 - frac * frac * (3 - 2 * frac);
    const baseY = edgeY + (centerY - edgeY) * bell;
    const wallAo = frac > 0.78 ? THREE.MathUtils.lerp(1.0, 0.72, (frac - 0.78) / 0.22) : 1.0;
    const trunkAo = frac < 0.4 ? THREE.MathUtils.lerp(0.78, 1.0, frac / 0.4) : 1.0;
    const shade = wallAo * trunkAo;

    for (let si = 0; si < radialSegs; si++) {
      const ang = (si / radialSegs) * Math.PI * 2;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const bump = Math.sin(ang * 3 + r * 5) * 0.006 * (1 - frac * frac);
      positions.push(x, baseY + bump, z);
      uvs.push(0.5 + x / (outerR * 2), 0.5 + z / (outerR * 2));
      colors.push(shade, shade, shade);
    }
  }

  for (let si = 0; si < radialSegs; si++) {
    const next = (si + 1) % radialSegs;
    indices.push(0, 1 + next, 1 + si);
  }
  for (let ri = 1; ri < rings; ri++) {
    const ringStart = 1 + (ri - 1) * radialSegs;
    const nextRingStart = 1 + ri * radialSegs;
    for (let si = 0; si < radialSegs; si++) {
      const next = (si + 1) % radialSegs;
      indices.push(
        ringStart + si,
        ringStart + next,
        nextRingStart + next,
        ringStart + si,
        nextRingStart + next,
        nextRingStart + si,
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("uv1", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

const cachedCardTextures: { ivory?: THREE.CanvasTexture; blue?: THREE.CanvasTexture } = {};
function getWishingCardTexture(isBlue: boolean): THREE.CanvasTexture {
  const key = isBlue ? "blue" : "ivory";
  if (cachedCardTextures[key]) return cachedCardTextures[key]!;

  const w = 160;
  const h = 224;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  // Fine cotton stationery base gradient
  const bg = ctx.createLinearGradient(0, 0, w, h);
  if (isBlue) {
    bg.addColorStop(0, "#f2f8ff");
    bg.addColorStop(1, "#d9ecff");
  } else {
    bg.addColorStop(0, "#fffdf8");
    bg.addColorStop(1, "#f7efe0");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle gold-foil double stationery border
  ctx.strokeStyle = "#d4af59";
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = "rgba(212, 175, 89, 0.45)";
  ctx.lineWidth = 1.2;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  // Top gold eyelet ring
  ctx.beginPath();
  ctx.arc(w / 2, 26, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = "#e6c778";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w / 2, 26, 2.8, 0, Math.PI * 2);
  ctx.fillStyle = "#5c4a24";
  ctx.fill();

  // Miniature embossed heart crest
  ctx.fillStyle = isBlue ? "#60a5fa" : "#d4af59";
  ctx.beginPath();
  ctx.moveTo(w / 2, 62);
  ctx.bezierCurveTo(w / 2 + 12, 50, w / 2 + 16, 38, w / 2 + 7, 38);
  ctx.bezierCurveTo(w / 2 + 2, 38, w / 2, 43, w / 2, 45);
  ctx.bezierCurveTo(w / 2, 43, w / 2 - 2, 38, w / 2 - 7, 38);
  ctx.bezierCurveTo(w / 2 - 16, 38, w / 2 - 12, 50, w / 2, 62);
  ctx.fill();

  // Delicate faux cursive wish lines
  ctx.strokeStyle = isBlue ? "rgba(56, 98, 148, 0.42)" : "rgba(122, 94, 48, 0.38)";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  const lineYs = [86, 106, 126, 146, 168];
  const lineLens = [92, 104, 86, 98, 62];
  lineYs.forEach((ly, idx) => {
    const half = lineLens[idx] / 2;
    ctx.beginPath();
    ctx.moveTo(w / 2 - half, ly);
    ctx.quadraticCurveTo(w / 2 - half * 0.3, ly - 3, w / 2, ly);
    ctx.quadraticCurveTo(w / 2 + half * 0.35, ly + 3, w / 2 + half, ly - 1);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedCardTextures[key] = tex;
  return tex;
}

/**
 * Photorealistic Tall Symmetric White & Pastel-Blue Wisteria/Blossom Trees framing both
 * outer corners of the 48m stage (`stage-wisteria-tree.glb`):
 *  - Natural bleached/whitewashed 1K PBR bark with organic multi-level connected limbs & roots
 *  - Macro photographic white cherry blossoms, pastel-blue hydrangeas, ~15–20% fresh spring green leaves,
 *    and crossed 3D weeping wisteria racemes with gentle indoor breeze & sunlit petal SSS
 */
function StageCornerBlossomTrees({ wireframe }: { wireframe: boolean }) {
  const { wisteriaTree } = useStageTreeGLBs();
  const { carraraMarbleMap, carraraNormalMap, carraraRoughnessMap, metalRoughnessMap, metalNormalMap } =
    useMemo(() => getWeddingProceduralTextures(), []);
  const gardenSoilPBR = useMemo(() => getGardenSoilPBR(), []);
  const windTimeUniform = useMemo(() => ({ value: 0 }), []);
  const nightMixUniform = useMemo(() => ({ value: 0 }), []);

  const { urnGeo, soilGeo } = useMemo(
    () => ({
      urnGeo: createStageUrnPlanterGeometry(0.86, 0.88, 40),
      soilGeo: createStageSoilMoundGeometry(0.73, 0.78, 0.83, 28, 6),
    }),
    [],
  );

  const { woodMat, cloudMat, canopyMat, leafMat } = useMemo(() => {
    const wMat = wisteriaTree.wood.material.clone();
    wMat.envMapIntensity = 0.75;
    applyBotanicalWindAndSSS(wMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      timeUniform: windTimeUniform,
      boughSwayAmp: 0.022,
      clusterFlutterAmp: 0.0,
      tipFlutterAmp: 0.0,
      enableSSS: false,
      nightUplight: {
        nightMixUniform,
        color: "#ffe4b5",
        strength: 0.44,
        maxHeight: 5.5,
        radius: 3.4,
      },
      cacheKeySuffix: "stage-wisteria-bark-v1",
    });

    const clMat = wisteriaTree.cloud.material.clone();
    clMat.alphaTest = 0.44;
    clMat.side = THREE.DoubleSide;
    clMat.envMapIntensity = 0.82;
    applyBotanicalWindAndSSS(clMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      timeUniform: windTimeUniform,
      boughSwayAmp: 0.022,
      clusterFlutterAmp: 0.015,
      tipFlutterAmp: 0.008,
      enableSSS: true,
      wrapAmount: 0.65,
      translucencyStrength: 0.46,
      tintColor: "#fffdf6",
      innerOcclusionStrength: 0.12,
      nightUplight: {
        nightMixUniform,
        color: "#ffe8bf",
        strength: 0.64,
        maxHeight: 6.2,
        radius: 4.0,
      },
      cacheKeySuffix: "stage-wisteria-cloud-v2",
    });

    const cMat = wisteriaTree.canopy.material.clone();
    cMat.side = THREE.DoubleSide;
    cMat.envMapIntensity = 0.84;
    applyBotanicalWindAndSSS(cMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      timeUniform: windTimeUniform,
      boughSwayAmp: 0.022,
      clusterFlutterAmp: 0.016,
      tipFlutterAmp: 0.009,
      enableSSS: true,
      wrapAmount: 0.66,
      translucencyStrength: 0.48,
      tintColor: "#fffcf0",
      innerOcclusionStrength: 0.11,
      nightUplight: {
        nightMixUniform,
        color: "#ffe8bf",
        strength: 0.68,
        maxHeight: 6.2,
        radius: 4.0,
      },
      cacheKeySuffix: "stage-wisteria-blossom-v2",
    });

    const lMat = wisteriaTree.leaves.material.clone();
    lMat.side = THREE.DoubleSide;
    lMat.envMapIntensity = 0.78;
    applyBotanicalWindAndSSS(lMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      timeUniform: windTimeUniform,
      boughSwayAmp: 0.022,
      clusterFlutterAmp: 0.018,
      tipFlutterAmp: 0.01,
      enableSSS: true,
      wrapAmount: 0.58,
      translucencyStrength: 0.48,
      tintColor: "#c9f28b",
      innerOcclusionStrength: 0.13,
      nightUplight: {
        nightMixUniform,
        color: "#ffebb8",
        strength: 0.52,
        maxHeight: 6.0,
        radius: 3.8,
      },
      cacheKeySuffix: "stage-wisteria-leaf-v2",
    });

    return { woodMat: wMat, cloudMat: clMat, canopyMat: cMat, leafMat: lMat };
  }, [
    wisteriaTree.wood.material,
    wisteriaTree.cloud.material,
    wisteriaTree.canopy.material,
    wisteriaTree.leaves.material,
    windTimeUniform,
    nightMixUniform,
  ]);

  useEffect(() => {
    woodMat.wireframe = wireframe;
    cloudMat.wireframe = wireframe;
    canopyMat.wireframe = wireframe;
    leafMat.wireframe = wireframe;
  }, [woodMat, cloudMat, canopyMat, leafMat, wireframe]);

  useEffect(() => {
    return () => {
      urnGeo.dispose();
      soilGeo.dispose();
      woodMat.dispose();
      cloudMat.dispose();
      canopyMat.dispose();
      leafMat.dispose();
    };
  }, [urnGeo, soilGeo, woodMat, cloudMat, canopyMat, leafMat]);

  useFrame((_, delta) => {
    windTimeUniform.value += Math.min(delta, 0.05);
    const targetNight = useWeddingStore.getState().nightMode ? 1 : 0;
    const prev = nightMixUniform.value;
    if (Math.abs(targetNight - prev) > 0.0005) {
      let next = prev + (targetNight - prev) * Math.min(1, delta * 2.4);
      if (Math.abs(targetNight - next) < 0.001) next = targetNight;
      nightMixUniform.value = next;
    }
  });

  const cornerSpecs: { tx: number; rotY: number; scale: [number, number, number] }[] = [
    { tx: -22.6, rotY: 0.22, scale: [0.91, 1.0, 0.91] },
    { tx: 22.6, rotY: Math.PI - 0.26, scale: [0.9, 0.99, 0.9] },
  ];

  return (
    <group>
      {cornerSpecs.map(({ tx, rotY, scale }) => (
        <group key={tx} position={[tx, STAGE_DECK_Y, 0.6]}>
          {/* Classical Molded Carrara Marble Urn Planter + Brushed Champagne-Gold Collar */}
          <mesh geometry={urnGeo} receiveShadow raycast={NOOP_RAYCAST}>
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              roughnessMap={carraraRoughnessMap}
              color="#f8f4ec"
              roughness={0.72}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[0, 0.85, 0]} rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[0.855, 0.026, 12, 40]} />
            <meshStandardMaterial
              color="#e2be70"
              metalness={0.95}
              roughness={0.4}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              envMapIntensity={1.55}
              wireframe={wireframe}
            />
          </mesh>
          {/* Recessed Rich Loamy Garden Soil Mound */}
          <mesh geometry={soilGeo} receiveShadow raycast={NOOP_RAYCAST}>
            <meshStandardMaterial
              map={gardenSoilPBR.map}
              normalMap={gardenSoilPBR.normalMap}
              roughnessMap={gardenSoilPBR.roughnessMap}
              aoMap={gardenSoilPBR.aoMap}
              aoMapIntensity={0.65}
              vertexColors
              roughness={1.0}
              wireframe={wireframe}
            />
          </mesh>

          {/* Photorealistic Bleached-Wood Wisteria & White-Blue Blossom Tree */}
          <group position={[0, 0.82, 0]} rotation-y={rotY} scale={scale}>
            <mesh geometry={wisteriaTree.wood.geometry} material={woodMat} receiveShadow raycast={NOOP_RAYCAST} />
            <mesh geometry={wisteriaTree.cloud.geometry} material={cloudMat} raycast={NOOP_RAYCAST} />
            <mesh geometry={wisteriaTree.canopy.geometry} material={canopyMat} raycast={NOOP_RAYCAST} />
            <mesh geometry={wisteriaTree.leaves.geometry} material={leafMat} raycast={NOOP_RAYCAST} />
          </group>
        </group>
      ))}

      {/* Soft Night-Mode Planter Base Uplights shining upward into both Stage Corner Trees */}
      <NightUplightBatch
        items={STAGE_CORNER_TREE_UPLIGHTS}
        accentLights={STAGE_CORNER_TREE_NIGHT_LIGHTS}
        wireframe={wireframe}
        beamColor="#ffe6b8"
        beamOpacity={0.2}
        haloOpacity={0.68}
      />
    </group>
  );
}

/**
 * Delicate Fairy-Light LED Curtain draping behind the 9 gold neoclassical arches.
 */
function ArchFairyLightCurtain({ wireframe }: { wireframe: boolean }) {
  const pointsMatRef = useRef<THREE.PointsMaterial>(null);
  const { sparkleGlowMap } = useMemo(() => getWeddingProceduralTextures(), []);

  const { pointsGeo, lineGeo } = useMemo(() => {
    const pts: number[] = [];
    const lines: number[] = [];

    ARCH_BAYS.forEach((bay, bIdx) => {
      const isCenter = bIdx === 4;
      const strandCount = isCenter ? 15 : 9;
      const archR = bay.w / 2 - 0.18;
      const archScaleY = isCenter ? 0.62 : 0.78;

      for (let s = 0; s < strandCount; s++) {
        const u = (s + 0.5) / strandCount;
        const localX = -archR + u * archR * 2;
        const normX = Math.max(-0.98, Math.min(0.98, localX / archR));
        const topY = STAGE_DECK_Y + bay.h + Math.sqrt(1 - normX * normX) * archR * archScaleY - 0.08;
        const botY = STAGE_DECK_Y + (isCenter ? 5.8 : 4.9) - (s % 3) * 0.45;
        const fx = bay.x + localX;
        const fz = -2.02;

        lines.push(fx, topY, fz, fx, botY, fz);

        const bulbs = 7;
        for (let b = 0; b < bulbs; b++) {
          const t = b / (bulbs - 1);
          const by = THREE.MathUtils.lerp(topY - 0.12, botY, t);
          pts.push(fx, by, fz + 0.03);
        }
      }
    });

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    pGeo.computeBoundingSphere();

    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
    lGeo.computeBoundingSphere();

    return { pointsGeo: pGeo, lineGeo: lGeo };
  }, []);

  useEffect(() => {
    return () => {
      pointsGeo.dispose();
      lineGeo.dispose();
    };
  }, [pointsGeo, lineGeo]);

  useFrame((state) => {
    if (pointsMatRef.current) {
      pointsMatRef.current.opacity = 0.72 + Math.sin(state.clock.elapsedTime * 2.1) * 0.18;
    }
  });

  if (wireframe) return null;

  return (
    <group>
      <lineSegments geometry={lineGeo} raycast={NOOP_RAYCAST}>
        <lineBasicMaterial color="#f5e3b3" transparent opacity={0.28} />
      </lineSegments>
      <points geometry={pointsGeo} frustumCulled={false} raycast={NOOP_RAYCAST}>
        <pointsMaterial
          ref={pointsMatRef}
          map={sparkleGlowMap}
          color="#ffe8a8"
          size={0.32}
          transparent
          opacity={0.82}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
          toneMapped={false}
        />
      </points>
    </group>
  );
}

/**
 * Symmetric overflowing pastel rose/peony (`stair-cascade`) + billowing hydrangea (`aisle-cloud`)
 * cascades & photorealistic crystal hurricane candles stepping down all 4 tiers of the stage stairs
 * onto the ballroom floor (both outer ends and inner flanks beside the center circular apron).
 */
function StageStepEdgeAccents({ wireframe }: { wireframe: boolean }) {
  const { stepBouquets, stepCandles, stepFlowerUplights } = useMemo(() => {
    const bouquets: FloralPlacement[] = [];
    const candles: HurricaneCandlePlacement[] = [];
    const uplights: NightUplightSpec[] = [];

    // 4 stair tiers: top deck to bottom step (matching StageZone 4-step marble geometry)
    const tiers = [
      { y: 1.36, z: 2.98, bridgeZ: 2.56, outerX: 19.32, outerCompX: 18.78, outerBridgeX: 19.62, innerX: 5.26, innerCompX: 5.76, innerBridgeX: 5.18, outerS: 0.8, innerS: 0.76, cloudS: 0.78 },
      { y: 1.02, z: 4.02, bridgeZ: 3.66, outerX: 20.68, outerCompX: 20.12, outerBridgeX: 20.42, innerX: 5.88, innerCompX: 6.4, innerBridgeX: 5.62, outerS: 0.78, innerS: 0.76, cloudS: 0.86 },
      { y: 0.68, z: 5.1, bridgeZ: 4.74, outerX: 22.02, outerCompX: 21.44, outerBridgeX: 21.78, innerX: 6.46, innerCompX: 7.0, innerBridgeX: 6.18, outerS: 0.82, innerS: 0.8, cloudS: 0.88 },
      { y: 0.34, z: 6.18, bridgeZ: 5.8, outerX: 23.38, outerCompX: 22.78, outerBridgeX: 23.12, innerX: 7.06, innerCompX: 7.62, innerBridgeX: 6.76, outerS: 0.84, innerS: 0.82, cloudS: 0.9 },
    ];

    [-1, 1].forEach((side) => {
      const sidePhase = side < 0 ? 0.35 : 2.55;

      tiers.forEach((tier, tIdx) => {
        const tierPhase = sidePhase + tIdx * 1.25;

        // 1. Outer stair flank: hydrangea cloud bridge + pastel peony/rose mother & low companion
        bouquets.push(
          {
            x: side * tier.outerBridgeX,
            y: tier.y + tier.cloudS * 0.075,
            z: tier.bridgeZ,
            s: tier.cloudS,
            ry: tierPhase + 0.85,
            variant: "aisle-cloud",
          },
          {
            x: side * tier.outerX,
            y: tier.y + 0.02,
            z: tier.z,
            s: tier.outerS,
            ry: tierPhase,
            variant: "stair-cascade",
          },
          {
            x: side * tier.outerCompX,
            y: tier.y + 0.01,
            z: tier.z + 0.12,
            s: 0.48 + tIdx * 0.015,
            ry: tierPhase + 1.95,
            variant: "stair-cascade",
          },
        );

        // Crystal hurricane candle pair tucked cleanly inward of the outer floral cascade
        const outerCandleBaseX = side * tier.outerCompX;
        candles.push(
          { x: outerCandleBaseX - side * 0.54, y: tier.y, z: tier.z + 0.12, glassR: 0.085, glassH: 0.42, waxH: 0.31 },
          { x: outerCandleBaseX - side * 0.82, y: tier.y, z: tier.z - 0.04, glassR: 0.075, glassH: 0.28, waxH: 0.2 },
        );

        // 2. Inner stair flank hugging the center circular stage apron
        const innerCloudS = tier.cloudS - 0.04;
        bouquets.push(
          {
            x: side * tier.innerBridgeX,
            y: tier.y + innerCloudS * 0.075,
            z: tier.bridgeZ,
            s: innerCloudS,
            ry: tierPhase + 2.35,
            variant: "aisle-cloud",
          },
          {
            x: side * tier.innerX,
            y: tier.y + 0.02,
            z: tier.z,
            s: tier.innerS,
            ry: tierPhase + 1.1,
            variant: "stair-cascade",
          },
          {
            x: side * tier.innerCompX,
            y: tier.y + 0.01,
            z: tier.z + 0.12,
            s: 0.46 + tIdx * 0.015,
            ry: tierPhase + 3.1,
            variant: "stair-cascade",
          },
        );

        const innerTall = tIdx % 2 === 1;
        const innerCandleOffset = tIdx === 0 ? 0.72 : 0.56;
        candles.push({
          x: side * tier.innerCompX + side * innerCandleOffset,
          y: tier.y,
          z: tier.z + 0.12,
          glassR: innerTall ? 0.084 : 0.078,
          glassH: innerTall ? 0.41 : 0.33,
          waxH: innerTall ? 0.3 : 0.24,
        });
      });

      // 3. Full Continuous Horizontal Floral & Candlelight Waterfall spanning the entire stair width
      //    (both Left & Right symmetric wings, keeping the central circular ceremonial apron open)
      const horizontalRows = [
        // Step 2 (upper-mid tread y = 1.02, z = 3.20..4.30)
        { y: 1.02, flowerZ: 3.68, candleZ: 4.12, xStart: 7.45, xEnd: 18.85, step: 1.42, cloudS: 0.86, cascadeEvery: 2 },
        // Step 1 (lower-mid tread y = 0.68, z = 4.30..5.40)
        { y: 0.68, flowerZ: 4.78, candleZ: 5.2, xStart: 8.0, xEnd: 20.1, step: 1.4, cloudS: 0.88, cascadeEvery: 2 },
        // Step 0 (bottom tread y = 0.34, z = 5.40..6.50)
        { y: 0.34, flowerZ: 5.86, candleZ: 6.28, xStart: 8.55, xEnd: 21.45, step: 1.38, cloudS: 0.9, cascadeEvery: 2 },
      ];

      horizontalRows.forEach((row, rIdx) => {
        let idx = 0;
        for (let ax = row.xStart; ax <= row.xEnd; ax += row.step) {
          const wx = side * ax;
          const phase = sidePhase + rIdx * 1.7 + idx * 1.13;
          const zJitter = Math.sin(phase) * 0.07;

          // Billowing pastel hydrangea & white rose cloud filling the horizontal step continuously
          bouquets.push({
            x: wx,
            y: row.y + row.cloudS * 0.075,
            z: row.flowerZ + zJitter,
            s: row.cloudS + ((idx + rIdx) % 3) * 0.04,
            ry: phase,
            variant: "aisle-cloud",
          });

          // Sculpted tiered rose/peony crown mounds interleaved along the horizontal span
          if ((idx + rIdx) % row.cascadeEvery === 0) {
            bouquets.push({
              x: wx + side * 0.24,
              y: row.y + 0.015,
              z: row.flowerZ - 0.08,
              s: 0.56 + (idx % 2) * 0.12,
              ry: phase + 2.1,
              variant: "stair-cascade",
            });
          }

          // Staggered crystal hurricane pillar candles nestled right in front of the step florals
          const tallFirst = (idx + rIdx) % 2 === 0;
          candles.push({
            x: wx - side * 0.16,
            y: row.y,
            z: row.candleZ,
            glassR: tallFirst ? 0.084 : 0.074,
            glassH: tallFirst ? 0.42 : 0.29,
            waxH: tallFirst ? 0.31 : 0.21,
          });
          if (idx % 2 === 0) {
            candles.push({
              x: wx + side * 0.26,
              y: row.y,
              z: row.candleZ + 0.06,
              glassR: tallFirst ? 0.072 : 0.082,
              glassH: tallFirst ? 0.26 : 0.37,
              waxH: tallFirst ? 0.18 : 0.27,
            });
          }

          // Warm golden flower uplights casting luminous glow upward onto the horizontal floral rows
          if (rIdx === 2 && idx % 2 === 0) {
            uplights.push({
              base: [wx, 0.0, 6.72],
              target: [wx, 1.05, 4.9],
              scale: 0.88,
              beamLength: 2.35,
              beamRadius: 0.92,
              haloSize: 0.34,
            });
          }
          idx++;
        }
      });

      // Floor-level warm candle row lining the base of the horizontal floral waterfall
      for (let fx = 8.9; fx <= 21.8; fx += 1.6) {
        const isTall = Math.round(fx) % 2 === 0;
        candles.push({
          x: side * fx,
          y: 0.0,
          z: 6.74,
          glassR: isTall ? 0.086 : 0.076,
          glassH: isTall ? 0.44 : 0.31,
          waxH: isTall ? 0.32 : 0.22,
        });
      }

      // 4. Ballroom floor foot cascades anchoring both outer & inner stair flanks cleanly onto y = 0
      bouquets.push(
        // Outer foot spill
        { x: side * 24.16, y: 0.88 * 0.075, z: 6.66, s: 0.88, ry: sidePhase + 2.1, variant: "aisle-cloud" },
        { x: side * 23.62, y: 0.02, z: 6.86, s: 0.92, ry: sidePhase + 0.45, variant: "stair-cascade" },
        { x: side * 22.96, y: 0.01, z: 7.0, s: 0.56, ry: sidePhase + 2.4, variant: "stair-cascade" },
        // Inner foot spill
        { x: side * 6.9, y: 0.84 * 0.075, z: 6.72, s: 0.84, ry: sidePhase + 3.5, variant: "aisle-cloud" },
        { x: side * 7.46, y: 0.02, z: 6.86, s: 0.88, ry: sidePhase + 1.45, variant: "stair-cascade" },
        { x: side * 8.08, y: 0.01, z: 6.98, s: 0.54, ry: sidePhase + 3.7, variant: "stair-cascade" },
      );
    });

    return {
      stepBouquets: bouquets,
      stepCandles: candles,
      stepFlowerUplights: uplights,
    };
  }, []);

  return (
    <group>
      <LushFloralBatch
        items={stepBouquets}
        wireframe={wireframe}
        withFairyLights
        fairyLightOpacity={0.38}
        castShadows={false}
      />
      <HurricaneCandleBatch
        items={stepCandles}
        wireframe={wireframe}
        accentLights={STAGE_STEP_CANDLE_LIGHTS}
      />
      {/* Warm Candle-Gold Uplights shining upward directly onto the Horizontal Step Floral Rows */}
      <NightUplightBatch
        items={stepFlowerUplights}
        wireframe={wireframe}
        beamColor="#ffd68a"
        beamOpacity={0.22}
        haloOpacity={0.62}
      />
    </group>
  );
}

/**
 * Left Wing Interactive Gallery & Love Story Easels flanking the left panorama screen.
 */
function LeftWingGalleryEasels() {
  const firstGalleryUrl = useWeddingStore((s) => s.siteData.galleryPhotos[0]?.url);
  const firstStoryUrl = useWeddingStore((s) => s.siteData.loveStoryMilestones[0]?.imageUrl);
  const [albumTex, storyTex] = useTexture([
    safeTextureUrl(firstGalleryUrl, "/assets/07-couple-portrait-sample.jpg"),
    safeTextureUrl(firstStoryUrl, "/assets/05-mirror-aisle-and-stage.jpg"),
  ]);

  useEffect(() => {
    [albumTex, storyTex].forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.needsUpdate = true;
    });
  }, [albumTex, storyTex]);

  const { metalRoughnessMap, metalNormalMap } = useMemo(() => getWeddingProceduralTextures(), []);
  const galleryHs = HOTSPOTS.find((h) => h.id === "hs-photo-easel")!;
  const aisleHs = HOTSPOTS.find((h) => h.id === "hs-love-story-aisle")!;

  const easels = [
    {
      x: -15.0,
      z: 1.35,
      rotY: 0.24,
      tex: albumTex,
      title: "ALBUM ẢNH CƯỚI",
      hoverLabel: "Giá Tranh Ảnh Cưới • Click mở Album Ảnh HD",
      onClick: () => {
        const s = useWeddingStore.getState();
        playClickChime(s.soundEnabled);
        s.openHotspotModal(
          { kind: "photo_gallery" },
          { standPos: galleryHs.cameraStandPos, lookAt: galleryHs.lookAtTarget },
        );
      },
    },
    {
      x: -19.8,
      z: 1.35,
      rotY: 0.34,
      tex: storyTex,
      title: "CHUYỆN TÌNH YÊU",
      hoverLabel: "Kệ Timeline Kỷ Niệm • Click xem Câu Chuyện Tình Yêu",
      onClick: () => {
        const s = useWeddingStore.getState();
        playClickChime(s.soundEnabled);
        s.openHotspotModal(
          { kind: "love_story", milestoneId: "story-1" },
          { standPos: aisleHs.cameraStandPos, lookAt: aisleHs.lookAtTarget },
        );
      },
    },
  ];

  return (
    <group>
      {easels.map((e, idx) => (
        <group key={idx} position={[e.x, STAGE_DECK_Y, e.z]} rotation-y={e.rotY}>
          {/* Slim Brushed Champagne-Gold Tripod Easel */}
          {[
            { pos: [-0.34, 0.96, -0.08] as [number, number, number], rz: -0.08, rx: 0 },
            { pos: [0.34, 0.96, -0.08] as [number, number, number], rz: 0.08, rx: 0 },
            { pos: [0, 0.94, -0.36] as [number, number, number], rz: 0, rx: 0.24 },
          ].map((leg, lIdx) => (
            <mesh key={lIdx} position={leg.pos} rotation-x={leg.rx} rotation-z={leg.rz} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.022, 0.022, 1.98, 10]} />
              <meshStandardMaterial
                color="#e2be70"
                metalness={0.95}
                roughness={0.45}
                roughnessMap={metalRoughnessMap}
                normalMap={metalNormalMap}
                envMapIntensity={1.55}
              />
            </mesh>
          ))}

          {/* Interactive Gold-Framed Portrait */}
          <mesh
            position={[0, 1.38, 0.02]}
            onClick={(ev) => {
              if (ev.delta > 6 || liveTourState.isDraggingLook) return;
              ev.stopPropagation();
              e.onClick();
            }}
            onPointerOver={(ev) => {
              if (liveTourState.isDraggingLook) return;
              ev.stopPropagation();
              useWeddingStore.getState().setHoveredLabel(e.hoverLabel);
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              useWeddingStore.getState().setHoveredLabel(null);
              document.body.style.cursor = "grab";
            }}
          >
            <boxGeometry args={[1.18, 0.86, 0.055]} />
            <meshStandardMaterial
              color="#e2be70"
              metalness={0.95}
              roughness={0.42}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              envMapIntensity={1.55}
            />
          </mesh>
          <mesh position={[0, 1.38, 0.052]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[1.08, 0.76]} />
            <meshStandardMaterial map={e.tex} roughness={0.26} metalness={0.02} />
          </mesh>
          <Text position={[0, 1.96, 0.04]} fontSize={0.11} color="#5c4318" anchorX="center" anchorY="middle">
            {e.title}
          </Text>
        </group>
      ))}
    </group>
  );
}

/**
 * Photorealistic Right Wing 3D Wishing Tree (`wishing-tree.glb`) — bleached natural 1K wood bark,
 * pure white & pastel-blue blossoms with minimal leaves, dynamically hanging gold-bordered cotton
 * stationery blessing cards pinned directly to real branch coordinates!
 */
function RightWingWishingTree({ wireframe }: { wireframe: boolean }) {
  const wishes = useWeddingStore((s) => s.wishes);
  const cardsGroupRef = useRef<THREE.Group>(null);
  const coupleHs = HOTSPOTS.find((h) => h.id === "hs-couple-stage")!;
  const { wishingTree } = useStageTreeGLBs();
  const { carraraMarbleMap, carraraNormalMap, carraraRoughnessMap, metalRoughnessMap, metalNormalMap } =
    useMemo(() => getWeddingProceduralTextures(), []);
  const gardenSoilPBR = useMemo(() => getGardenSoilPBR(), []);
  const windTimeUniform = useMemo(() => ({ value: 0 }), []);
  const nightMixUniform = useMemo(() => ({ value: 0 }), []);

  const { urnGeo, soilGeo, ivoryCardTex, blueCardTex } = useMemo(
    () => ({
      urnGeo: createStageUrnPlanterGeometry(0.62, 0.68, 36),
      soilGeo: createStageSoilMoundGeometry(0.52, 0.6, 0.64, 24, 5),
      ivoryCardTex: getWishingCardTexture(false),
      blueCardTex: getWishingCardTexture(true),
    }),
    [],
  );

  const { woodMat, cloudMat, canopyMat, leafMat } = useMemo(() => {
    const wMat = wishingTree.wood.material.clone();
    wMat.envMapIntensity = 0.78;
    applyBotanicalWindAndSSS(wMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      timeUniform: windTimeUniform,
      boughSwayAmp: 0.016,
      clusterFlutterAmp: 0.0,
      tipFlutterAmp: 0.0,
      enableSSS: false,
      nightUplight: {
        nightMixUniform,
        color: "#ffe4b5",
        strength: 0.44,
        maxHeight: 3.8,
        radius: 2.2,
      },
      cacheKeySuffix: "stage-wishing-bark-v1",
    });

    const clMat = wishingTree.cloud.material.clone();
    clMat.alphaTest = 0.44;
    clMat.side = THREE.DoubleSide;
    clMat.envMapIntensity = 0.84;
    applyBotanicalWindAndSSS(clMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      timeUniform: windTimeUniform,
      boughSwayAmp: 0.016,
      clusterFlutterAmp: 0.012,
      tipFlutterAmp: 0.007,
      enableSSS: true,
      wrapAmount: 0.68,
      translucencyStrength: 0.48,
      tintColor: "#fffdf6",
      innerOcclusionStrength: 0.1,
      nightUplight: {
        nightMixUniform,
        color: "#ffe8bf",
        strength: 0.64,
        maxHeight: 3.8,
        radius: 2.3,
      },
      cacheKeySuffix: "stage-wishing-cloud-v2",
    });

    const cMat = wishingTree.canopy.material.clone();
    cMat.side = THREE.DoubleSide;
    cMat.envMapIntensity = 0.86;
    applyBotanicalWindAndSSS(cMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      timeUniform: windTimeUniform,
      boughSwayAmp: 0.016,
      clusterFlutterAmp: 0.013,
      tipFlutterAmp: 0.008,
      enableSSS: true,
      wrapAmount: 0.68,
      translucencyStrength: 0.5,
      tintColor: "#fffcf0",
      innerOcclusionStrength: 0.09,
      nightUplight: {
        nightMixUniform,
        color: "#ffe8bf",
        strength: 0.68,
        maxHeight: 3.8,
        radius: 2.3,
      },
      cacheKeySuffix: "stage-wishing-blossom-v2",
    });

    const lMat = wishingTree.leaves.material.clone();
    lMat.side = THREE.DoubleSide;
    lMat.envMapIntensity = 0.78;
    applyBotanicalWindAndSSS(lMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      timeUniform: windTimeUniform,
      boughSwayAmp: 0.016,
      clusterFlutterAmp: 0.014,
      tipFlutterAmp: 0.008,
      enableSSS: true,
      wrapAmount: 0.58,
      translucencyStrength: 0.48,
      tintColor: "#c9f28b",
      innerOcclusionStrength: 0.12,
      nightUplight: {
        nightMixUniform,
        color: "#ffebb8",
        strength: 0.52,
        maxHeight: 3.8,
        radius: 2.2,
      },
      cacheKeySuffix: "stage-wishing-leaf-v2",
    });

    return { woodMat: wMat, cloudMat: clMat, canopyMat: cMat, leafMat: lMat };
  }, [
    wishingTree.wood.material,
    wishingTree.cloud.material,
    wishingTree.canopy.material,
    wishingTree.leaves.material,
    windTimeUniform,
    nightMixUniform,
  ]);

  useEffect(() => {
    woodMat.wireframe = wireframe;
    cloudMat.wireframe = wireframe;
    canopyMat.wireframe = wireframe;
    leafMat.wireframe = wireframe;
  }, [woodMat, cloudMat, canopyMat, leafMat, wireframe]);

  useEffect(() => {
    return () => {
      urnGeo.dispose();
      soilGeo.dispose();
      woodMat.dispose();
      cloudMat.dispose();
      canopyMat.dispose();
      leafMat.dispose();
    };
  }, [urnGeo, soilGeo, woodMat, cloudMat, canopyMat, leafMat]);

  // Exact branch-mounted hanging anchor slots exported from `wishing-tree.glb`
  const cardSlots = useMemo<WishingCardAnchor[]>(() => {
    if (wishingTree.cardAnchors && wishingTree.cardAnchors.length > 0) {
      return wishingTree.cardAnchors;
    }
    const fallback: WishingCardAnchor[] = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + (i % 2) * 0.25;
      const r = 0.55 + (i % 3) * 0.22;
      const y = 1.38 + (i % 4) * 0.18;
      fallback.push({
        pos: [Math.cos(a) * r, y, Math.sin(a) * r],
        rotY: -a + Math.PI / 2,
      });
    }
    return fallback;
  }, [wishingTree.cardAnchors]);

  useFrame((state, delta) => {
    windTimeUniform.value += Math.min(delta, 0.05);
    const targetNight = useWeddingStore.getState().nightMode ? 1 : 0;
    const prev = nightMixUniform.value;
    if (Math.abs(targetNight - prev) > 0.0005) {
      let next = prev + (targetNight - prev) * Math.min(1, delta * 2.4);
      if (Math.abs(targetNight - next) < 0.001) next = targetNight;
      nightMixUniform.value = next;
    }
    if (!cardsGroupRef.current) return;
    const t = state.clock.elapsedTime;
    cardsGroupRef.current.children.forEach((child, idx) => {
      child.rotation.z = Math.sin(t * 1.35 + idx * 0.9) * 0.075;
    });
  });

  const openWishes = () => {
    const s = useWeddingStore.getState();
    playClickChime(s.soundEnabled);
    s.openHotspotModal(
      { kind: "couple_stage" },
      { standPos: coupleHs.cameraStandPos, lookAt: coupleHs.lookAtTarget },
    );
  };

  return (
    <group position={[14.8, STAGE_DECK_Y, 1.25]}>
      {/* Invisible Click Hitbox */}
      <mesh
        position={[0, 1.7, 0]}
        onClick={(e) => {
          if (e.delta > 6 || liveTourState.isDraggingLook) return;
          e.stopPropagation();
          openWishes();
        }}
        onPointerOver={(e) => {
          if (liveTourState.isDraggingLook) return;
          e.stopPropagation();
          useWeddingStore.getState().setHoveredLabel(
            `Cây Chúc Phúc (${wishes.length} thiệp lời chúc) • Click treo thiệp mới`,
          );
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          useWeddingStore.getState().setHoveredLabel(null);
          document.body.style.cursor = "grab";
        }}
      >
        <cylinderGeometry args={[1.35, 1.1, 3.4, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Classical Molded Carrara Marble Planter + Champagne-Gold Collar + Soil Mound */}
      <mesh geometry={urnGeo} receiveShadow raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          roughnessMap={carraraRoughnessMap}
          color="#faf6ee"
          roughness={0.72}
          wireframe={wireframe}
        />
      </mesh>
      <mesh position={[0, 0.655, 0]} rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
        <torusGeometry args={[0.618, 0.02, 10, 36]} />
        <meshStandardMaterial
          color="#e2be70"
          metalness={0.95}
          roughness={0.4}
          roughnessMap={metalRoughnessMap}
          normalMap={metalNormalMap}
          envMapIntensity={1.55}
          wireframe={wireframe}
        />
      </mesh>
      <mesh geometry={soilGeo} receiveShadow raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          map={gardenSoilPBR.map}
          normalMap={gardenSoilPBR.normalMap}
          roughnessMap={gardenSoilPBR.roughnessMap}
          aoMap={gardenSoilPBR.aoMap}
          aoMapIntensity={0.65}
          vertexColors
          roughness={1.0}
          wireframe={wireframe}
        />
      </mesh>

      {/* Photorealistic Bleached-Wood White & Pastel-Blue Wishing Tree + Exact Branch-Mounted Cards */}
      <group position={[0, 0.63, 0]}>
        <mesh geometry={wishingTree.wood.geometry} material={woodMat} receiveShadow raycast={NOOP_RAYCAST} />
        <mesh geometry={wishingTree.cloud.geometry} material={cloudMat} raycast={NOOP_RAYCAST} />
        <mesh geometry={wishingTree.canopy.geometry} material={canopyMat} raycast={NOOP_RAYCAST} />
        <mesh geometry={wishingTree.leaves.geometry} material={leafMat} raycast={NOOP_RAYCAST} />

        {/* Reactive Hanging Blessing Cards pivoting directly from exact wooden branch knots */}
        <group ref={cardsGroupRef}>
          {wishes.slice(0, cardSlots.length).map((wish, idx) => {
            const slot = cardSlots[idx];
            const isBlue = idx % 2 === 1;
            const ribbonLen = 0.2 + (idx % 3) * 0.055;
            return (
              <group key={wish.id} position={slot.pos} rotation-y={slot.rotY}>
                {/* Gold Knot Clasp directly on branch */}
                <mesh position={[0, 0, 0]} raycast={NOOP_RAYCAST}>
                  <torusGeometry args={[0.011, 0.003, 6, 12]} />
                  <meshStandardMaterial color="#e2be70" metalness={0.95} roughness={0.28} />
                </mesh>
                {/* Fine Champagne-Gold Ribbon String hanging down from knot */}
                <mesh position={[0, -ribbonLen * 0.5, 0]} raycast={NOOP_RAYCAST}>
                  <cylinderGeometry args={[0.003, 0.003, ribbonLen, 6]} />
                  <meshStandardMaterial color="#e2be70" metalness={0.95} roughness={0.3} />
                </mesh>
                {/* Fine Cotton Stationery Blessing Card with Gold Foil Border */}
                <mesh position={[0, -ribbonLen - 0.11, 0]} raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[0.155, 0.22, 0.006]} />
                  <meshStandardMaterial
                    map={isBlue ? blueCardTex : ivoryCardTex}
                    color="#ffffff"
                    emissive={isBlue ? "#bae6fd" : "#fef3c7"}
                    emissiveIntensity={0.12}
                    roughness={0.48}
                    metalness={0.04}
                  />
                </mesh>
              </group>
            );
          })}
        </group>
      </group>

      {/* Soft Night-Mode Planter Base Uplights shining upward into the Wishing Tree */}
      <NightUplightBatch
        items={WISHING_TREE_UPLIGHTS}
        wireframe={wireframe}
        beamColor="#ffe6b8"
        beamOpacity={0.2}
        haloOpacity={0.65}
      />

      <HotspotMarker3D
        position={[0, 3.72, 0]}
        label="Cây Chúc Phúc 3D"
        badgeText={`TREO THIỆP (${wishes.length} LỜI CHÚC)`}
        accentColor="#38bdf8"
        scale={0.96}
        onActivate={openWishes}
      />
    </group>
  );
}

/**
 * Right Wing Mini Reception Table with Sculpted 3D Heart Gift Box & Standing Gold-Framed QR Sign.
 */
function RightWingMiniQrTable({ wireframe }: { wireframe: boolean }) {
  const heartRef = useRef<THREE.Group>(null);
  const groomQrUrl = useWeddingStore(
    (s) => s.siteData.bankQrAccounts.find((a) => a.side === "groom")?.qrImageUrl,
  );
  const qrTex = useTexture(safeTextureUrl(groomQrUrl, "/assets/02b-qr-nha-trai.png"));
  const giftHs = HOTSPOTS.find((h) => h.id === "hs-gift-qr-box")!;

  useEffect(() => {
    qrTex.colorSpace = THREE.SRGBColorSpace;
    qrTex.anisotropy = 8;
    qrTex.needsUpdate = true;
  }, [qrTex]);

  const { pleatedSilkMap, pleatedSilkNormalMap, metalRoughnessMap, metalNormalMap } = useMemo(
    () => getWeddingProceduralTextures(),
    [],
  );

  // Sculpted 3D Heart Geometry for the Wedding Gift Box
  const heartGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.18);
    s.bezierCurveTo(0.24, 0.02, 0.28, 0.24, 0.12, 0.28);
    s.bezierCurveTo(0.04, 0.3, 0, 0.22, 0, 0.17);
    s.bezierCurveTo(0, 0.22, -0.04, 0.3, -0.12, 0.28);
    s.bezierCurveTo(-0.28, 0.24, -0.24, 0.02, 0, -0.18);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 3,
    });
    g.center();
    return g;
  }, []);

  useEffect(() => {
    return () => {
      heartGeo.dispose();
    };
  }, [heartGeo]);

  useFrame((state) => {
    if (heartRef.current) {
      const t = state.clock.elapsedTime;
      heartRef.current.rotation.y = Math.sin(t * 1.1) * 0.22 - 0.15;
      heartRef.current.position.y = 1.24 + Math.sin(t * 1.8) * 0.025;
    }
  });

  const openQr = () => {
    const s = useWeddingStore.getState();
    s.triggerSparkleBurst();
    playCelebrationChime(s.soundEnabled);
    s.openHotspotModal(
      { kind: "gift_qr" },
      { standPos: giftHs.cameraStandPos, lookAt: giftHs.lookAtTarget },
    );
  };

  return (
    <group position={[19.8, STAGE_DECK_Y, 1.35]} rotation-y={-0.34}>
      {/* Clickable Hitbox */}
      <mesh
        position={[0, 0.95, 0]}
        onClick={(e) => {
          if (e.delta > 6 || liveTourState.isDraggingLook) return;
          e.stopPropagation();
          openQr();
        }}
        onPointerOver={(e) => {
          if (liveTourState.isDraggingLook) return;
          e.stopPropagation();
          useWeddingStore.getState().setHoveredLabel(
            "Bàn Lễ Tân Mini & Hòm Trái Tim QR • Click gửi quà mừng cưới",
          );
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          useWeddingStore.getState().setHoveredLabel(null);
          document.body.style.cursor = "grab";
        }}
      >
        <boxGeometry args={[1.65, 1.95, 1.1]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Compact White Pleated-Silk Reception Table + Baby-Blue Runner */}
      <mesh position={[0, 0.48, 0]} receiveShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[1.42, 0.96, 0.78]} />
        <meshStandardMaterial
          map={pleatedSilkMap}
          normalMap={pleatedSilkNormalMap}
          normalScale={[0.45, 0.45]}
          color="#f7f9fc"
          roughness={0.44}
          wireframe={wireframe}
        />
      </mesh>
      <mesh position={[0, 0.49, 0]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[0.42, 0.98, 0.8]} />
        <meshStandardMaterial color="#b4dcfb" roughness={0.42} />
      </mesh>

      {/* Sculpted 3D Heart Wedding Gift Box */}
      <group ref={heartRef} position={[-0.3, 1.24, 0.04]}>
        <mesh geometry={heartGeo} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial
            color="#f5f9ff"
            emissive="#bae6fd"
            emissiveIntensity={0.18}
            roughness={0.22}
            wireframe={wireframe}
          />
        </mesh>
        {/* Envelope Slot Gold Trim on Heart Top */}
        <mesh position={[0, 0.22, 0]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.22, 0.025, 0.06]} />
          <meshStandardMaterial
            color="#e2be70"
            metalness={0.96}
            roughness={0.35}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
          />
        </mesh>
      </group>

      {/* Standing Gold-Framed QR Sign */}
      <group position={[0.32, 1.32, 0.02]} rotation-x={-0.12}>
        <mesh raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.52, 0.68, 0.036]} />
          <meshStandardMaterial
            color="#e2be70"
            metalness={0.95}
            roughness={0.42}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
          />
        </mesh>
        <mesh position={[0, 0, 0.022]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[0.45, 0.6]} />
          <meshStandardMaterial map={qrTex} roughness={0.25} />
        </mesh>
      </group>

      <HotspotMarker3D
        position={[0, 2.18, 0]}
        label="Hòm Mừng Cưới & QR"
        badgeText="HÒM TRÁI TIM • MÃ QR"
        accentColor="#f59e0b"
        scale={0.94}
        onActivate={openQr}
      />
    </group>
  );
}

export function StageDecorAndStations({ wireframe }: StageDecorAndStationsProps) {
  return (
    <group>
      <StageCornerBlossomTrees wireframe={wireframe} />
      <ArchFairyLightCurtain wireframe={wireframe} />
      <StageStepEdgeAccents wireframe={wireframe} />
      <LeftWingGalleryEasels />
      <RightWingWishingTree wireframe={wireframe} />
      <RightWingMiniQrTable wireframe={wireframe} />
    </group>
  );
}
