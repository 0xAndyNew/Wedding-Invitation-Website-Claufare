"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import { useTexture } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { BANQUET_TABLES, FEAST_COURSES } from "@/data/weddingData";
import type { BanquetTableMeta, FeastCourse } from "@/types/wedding";
import {
  detectInitialQualityTier,
  liveTourState,
  useWeddingStore,
} from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import { CrystalChandelierRig } from "@/world/CrystalChandelierRig";
import {
  HurricaneCandleBatch,
  type HurricaneCandlePlacement,
} from "@/world/materials/HurricaneCandleBatch";
import {
  buildPhotorealDishTextureSet,
  FEAST_DISH_CROP_SPECS,
} from "@/world/materials/feastDishTextures";
import {
  type FloralPlacement,
  LushCeilingCloudBatch,
  LushFloralBatch,
} from "@/world/materials/LushFloralBatch";
import {
  applyCrystalGlassShader,
  applyOrganicTranslucency,
} from "@/world/materials/pbrMaterialHelpers";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { useTableCenterpieceGLB } from "@/world/materials/useBotanicalGLB";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";
import {
  CHAIR_RADIUS,
  createBanquetChairGeometries,
  createCrystalTrumpetVaseGeometries,
  createDrapedTableclothGeometry,
  createFeastBanquetDishesGeometries,
  createLazySusanGeometries,
  createLazySusanPropsGeometries,
  createPlaceSettingGeometries,
  FEAST_PLATTER_SLOTS,
  LAZY_SUSAN_TOP_Y,
  PLACE_RADIUS,
  SEAT_ANGLE_OFFSET,
  SEATS_PER_TABLE,
  TABLE_HEIGHT,
  VASE_HEIGHT,
} from "@/world/zones/banquetTableGeometry";

interface ZoneProps {
  wireframe: boolean;
}

// 20 Delicate Hanging Floral Baskets suspended neatly between coffers & near sunlit arched windows
const CLOUD_CLUSTER_POSITIONS: [number, number, number][] = [
  [-8.8, 10.7, 21.8],  [8.8, 10.7, 21.8],  [-23.2, 10.3, 21.8], [23.2, 10.3, 21.8],
  [-8.8, 10.7, 8.2],   [8.8, 10.7, 8.2],   [-23.2, 10.3, 8.2],  [23.2, 10.3, 8.2],
  [-8.8, 10.7, -5.4],  [8.8, 10.7, -5.4],  [-23.2, 10.3, -5.4], [23.2, 10.3, -5.4],
  [-8.8, 10.7, -19.0], [8.8, 10.7, -19.0], [-23.2, 10.3, -19.0],[23.2, 10.3, -19.0],
  [-8.8, 10.7, -32.6], [8.8, 10.7, -32.6], [-23.2, 10.3, -32.6],[23.2, 10.3, -32.6],
];

// 14 Grand Sparkling Warm Crystal Chandeliers centered directly beneath the Coffered Ceiling Medallions
const HALL_CHANDELIERS: [number, number, number][] = [
  [0, 11.2, 28.6],
  [-17.8, 11.1, 28.6],
  [17.8, 11.1, 28.6],
  [0, 11.2, 15.0],
  [-17.8, 11.1, 15.0],
  [17.8, 11.1, 15.0],
  [-17.8, 11.1, 1.4],
  [17.8, 11.1, 1.4],
  [0, 11.2, -12.2],
  [-17.8, 11.1, -12.2],
  [17.8, 11.1, -12.2],
  [0, 11.2, -25.8],
  [-17.8, 11.1, -25.8],
  [17.8, 11.1, -25.8],
];

const FLORAL_CRYSTAL_PILLARS: [number, number][] = [
  [-10.4, 21.2], [10.4, 21.2],
  [-16.8, 11.8], [16.8, 11.8],
  [-10.4, 2.2],  [10.4, 2.2],
  [-16.8, -7.2], [16.8, -7.2],
  [-10.4, -16.8], [10.4, -16.8],
  [-16.8, -26.2], [16.8, -26.2],
];

const TABLE_COUNT = BANQUET_TABLES.length;
const TOTAL_SEATS = TABLE_COUNT * SEATS_PER_TABLE;
const TOTAL_WINES = TABLE_COUNT * 2;
const PILLAR_COUNT = FLORAL_CRYSTAL_PILLARS.length;

const NOOP_RAYCAST = () => null;
const DISH_IMAGE_URLS = FEAST_DISH_CROP_SPECS.map((s) => s.imageUrl);

interface TableCandlelightOptions {
  timeUniform: { value: number };
  nightMixUniform: { value: number };
  strength: number;
  wrap?: number;
  /** Local Z offset from instance origin to table center (0 for table-centered meshes, -PLACE_RADIUS for place settings) */
  anchorOffsetZ?: number;
  cacheKeySuffix: string;
}

/**
 * Injects per-table analytical warm flickering candlelight into banquet table materials in Night mode
 * (0% active in Day mode, 0 extra WebGL PointLights, works across all 36 tables simultaneously).
 */
function applyTableCandlelight(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  options: TableCandlelightOptions,
): void {
  const {
    timeUniform,
    nightMixUniform,
    strength,
    wrap = 0.38,
    anchorOffsetZ = 0.0,
    cacheKeySuffix,
  } = options;

  const prevCompile = material.onBeforeCompile;
  const prevCacheKey = material.customProgramCacheKey;

  material.customProgramCacheKey = () =>
    `${prevCacheKey ? prevCacheKey.call(material) : material.type}-table-candle-${cacheKeySuffix}`;

  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(material, shader, renderer);

    shader.uniforms.uCandleTime = timeUniform;
    shader.uniforms.uCandleNightMix = nightMixUniform;
    shader.uniforms.uCandleStrength = { value: strength };
    shader.uniforms.uCandleWrap = { value: wrap };
    shader.uniforms.uCandleAnchorOffsetZ = { value: anchorOffsetZ };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform float uCandleAnchorOffsetZ;
        varying vec3 vCandleWorldPos;
        varying vec3 vCandleWorldNorm;
        varying vec3 vCandleFlamePos;
        `,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        #include <begin_vertex>
        vec4 tcLocalPos = vec4( transformed, 1.0 );
        vec3 tcLocalNorm = objectNormal;
        vec3 tcAnchor = vec3( 0.0, 0.0, uCandleAnchorOffsetZ );
        #ifdef USE_INSTANCING
          tcLocalPos = instanceMatrix * tcLocalPos;
          tcLocalNorm = mat3( instanceMatrix ) * tcLocalNorm;
          tcAnchor = ( instanceMatrix * vec4( 0.0, 0.0, uCandleAnchorOffsetZ, 1.0 ) ).xyz;
        #endif
        vCandleWorldPos = ( modelMatrix * tcLocalPos ).xyz;
        vCandleWorldNorm = normalize( mat3( modelMatrix ) * tcLocalNorm );
        vec3 tcTableCenter = ( modelMatrix * vec4( tcAnchor, 1.0 ) ).xyz;
        float tcAisleSign = tcTableCenter.x < 0.0 ? 1.0 : -1.0;
        vCandleFlamePos = vec3( tcTableCenter.x + tcAisleSign * 0.20, 1.08, tcTableCenter.z + 0.19 );
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform float uCandleTime;
        uniform float uCandleNightMix;
        uniform float uCandleStrength;
        uniform float uCandleWrap;
        varying vec3 vCandleWorldPos;
        varying vec3 vCandleWorldNorm;
        varying vec3 vCandleFlamePos;
        `,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `
        #include <emissivemap_fragment>
        if ( uCandleNightMix > 0.002 ) {
          vec3 tcToLight = vCandleFlamePos - vCandleWorldPos;
          float tcDist = length( tcToLight );
          vec3 tcL = tcToLight / max( tcDist, 0.001 );
          vec3 tcN = normalize( vCandleWorldNorm );
          if ( !gl_FrontFacing ) tcN = -tcN;

          float tcNdotL = clamp( ( dot( tcN, tcL ) + uCandleWrap ) / ( 1.0 + uCandleWrap ), 0.0, 1.0 );
          float tcAtten = 1.0 / ( 1.0 + tcDist * tcDist * 1.95 );
          float tcRangeFade = smoothstep( 1.92, 0.16, tcDist );
          float tcVerticalMask = smoothstep( 0.20, 0.76, vCandleWorldPos.y );

          float tcPhase = vCandleFlamePos.x * 3.17 + vCandleFlamePos.z * 2.41 + ( vCandleFlamePos.y - 0.28 ) * 1.3;
          float tcFlick = 0.94 + 0.05 * sin( uCandleTime * 5.8 + tcPhase ) + 0.025 * sin( uCandleTime * 13.1 + tcPhase * 2.3 );

          vec3 tcNearCol = vec3( 1.32, 0.85, 0.34 );
          vec3 tcFarCol  = vec3( 1.18, 0.58, 0.15 );
          vec3 tcLightCol = mix( tcNearCol, tcFarCol, smoothstep( 0.15, 1.18, tcDist ) );

          float tcEnergy = tcAtten * tcRangeFade * tcVerticalMask * ( 0.16 + 0.84 * tcNdotL ) * uCandleStrength * uCandleNightMix * tcFlick;
          totalEmissiveRadiance += diffuseColor.rgb * tcLightCol * tcEnergy;
        }
        `,
      );
  };
}

export function BanquetZone({ wireframe }: ZoneProps) {
  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    metalRoughnessMap,
    metalNormalMap,
    porcelainPlateMap,
    wineLabelMap,
    tableNumberSignMap,
    tableMenuCardMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const centerpiece = useTableCenterpieceGLB();
  const rawDishTextures = useTexture(DISH_IMAGE_URLS);
  const dishTexSize = useMemo(
    () => (detectInitialQualityTier() === "balanced" ? 256 : 384),
    [],
  );

  const dishTextureSets = useMemo(
    () =>
      FEAST_DISH_CROP_SPECS.map((spec, idx) =>
        buildPhotorealDishTextureSet(rawDishTextures[idx], spec, dishTexSize),
      ),
    [rawDishTextures, dishTexSize],
  );

  // Tablecloth, Lazy Susan & Crystal Trumpet Vase
  const tableclothInstRef = useRef<THREE.InstancedMesh>(null);
  const swivelBaseInstRef = useRef<THREE.InstancedMesh>(null);
  const turntableGlassInstRef = useRef<THREE.InstancedMesh>(null);
  const turntableRimInstRef = useRef<THREE.InstancedMesh>(null);
  const vaseGlassInstRef = useRef<THREE.InstancedMesh>(null);
  const vaseWaterInstRef = useRef<THREE.InstancedMesh>(null);

  // Centerpiece White Rose / Ivy / Gold Leaf / Vase Stems
  const cpRosesInstRef = useRef<THREE.InstancedMesh>(null);
  const cpIvyInstRef = useRef<THREE.InstancedMesh>(null);
  const cpGoldLeavesInstRef = useRef<THREE.InstancedMesh>(null);
  const cpStemsInstRef = useRef<THREE.InstancedMesh>(null);

  // Lazy Susan Center Props (2 Wine Bottles + Foil, Porcelain Pitchers/Cruets, Table Sign)
  const wineBottleInstRef = useRef<THREE.InstancedMesh>(null);
  const wineLabelInstRef = useRef<THREE.InstancedMesh>(null);
  const wineFoilInstRef = useRef<THREE.InstancedMesh>(null);
  const cruetSetInstRef = useRef<THREE.InstancedMesh>(null);
  const tableSignStandInstRef = useRef<THREE.InstancedMesh>(null);
  const tableSignFaceInstRef = useRef<THREE.InstancedMesh>(null);

  // 7 Life-Sized Photorealistic 3D Feast Dishes on all 36 Lazy Susans
  const feastPorcelainInstRef = useRef<THREE.InstancedMesh>(null);
  const feastSilverTrimInstRef = useRef<THREE.InstancedMesh>(null);
  const feastDishInstRefs = useRef<(THREE.InstancedMesh | null)[]>([]);

  // 288 White Lacquered Chiavari Chairs with Pastel Sky-Blue Chiffon Drape (8 per table)
  const chairFrameInstRef = useRef<THREE.InstancedMesh>(null);
  const chairCushionInstRef = useRef<THREE.InstancedMesh>(null);
  const chairDrapeInstRef = useRef<THREE.InstancedMesh>(null);

  // 288 Complete Luxury Guest Place Settings (8 per table, 1 wine glass per seat)
  const chargerInstRef = useRef<THREE.InstancedMesh>(null);
  const porcelainPlateInstRef = useRef<THREE.InstancedMesh>(null);
  const menuCardInstRef = useRef<THREE.InstancedMesh>(null);
  const fanNapkinInstRef = useRef<THREE.InstancedMesh>(null);
  const cutlerySilverInstRef = useRef<THREE.InstancedMesh>(null);
  const porcelainSidesInstRef = useRef<THREE.InstancedMesh>(null);
  const chopsticksInstRef = useRef<THREE.InstancedMesh>(null);
  const stemwareInstRef = useRef<THREE.InstancedMesh>(null);
  const wineLiquidRedInstRef = useRef<THREE.InstancedMesh>(null);

  // Ballroom Crystal Pillars, Hanging Floral Clouds & Hover/Click Collider
  const pillarShaftInstRef = useRef<THREE.InstancedMesh>(null);
  const pillarBaseInstRef = useRef<THREE.InstancedMesh>(null);
  const cloudCordInstRef = useRef<THREE.InstancedMesh>(null);
  const proxyInstRef = useRef<THREE.InstancedMesh>(null);

  const lastLabelRef = useRef<string | null>(null);
  const lastHoverMsRef = useRef(0);

  const { pillarBouquets, ceilingClouds, tableCandles } = useMemo(() => {
    const bouquets: FloralPlacement[] = [];
    FLORAL_CRYSTAL_PILLARS.forEach(([px, pz], idx) => {
      bouquets.push({ x: px, y: 0.48, z: pz, s: 0.62, ry: idx * 0.7 });
      bouquets.push({ x: px, y: 4.82, z: pz, s: 0.78, ry: idx * 1.3 });
    });

    const clouds: FloralPlacement[] = CLOUD_CLUSTER_POSITIONS.map(([cx, cy, cz], idx) => ({
      x: cx,
      y: cy,
      z: cz,
      s: 0.68,
      ry: idx * 0.85,
    }));

    // 1 Prominent Glowing Crystal Hurricane Candle seated on the aisle-facing center quadrant
    // of every banquet table's Lazy Susan (clear of vase & dishes, unmistakably glowing at Night!)
    const tCandles: HurricaneCandlePlacement[] = BANQUET_TABLES.map((table) => {
      const [tx, tz] = table.position;
      const aisleSign = table.side === "left" ? 1 : -1;
      return {
        x: tx + aisleSign * 0.2,
        y: LAZY_SUSAN_TOP_Y,
        z: tz + 0.19,
        glassR: 0.072,
        glassH: 0.34,
        waxH: 0.245,
      };
    });

    return { pillarBouquets: bouquets, ceilingClouds: clouds, tableCandles: tCandles };
  }, []);

  const geo = useMemo(() => {
    const tablecloth = createDrapedTableclothGeometry();
    const lazySusan = createLazySusanGeometries();
    const vase = createCrystalTrumpetVaseGeometries();
    const chair = createBanquetChairGeometries();
    const place = createPlaceSettingGeometries();
    const centerProps = createLazySusanPropsGeometries();
    const feastDishes = createFeastBanquetDishesGeometries();

    return {
      tablecloth,
      swivelBase: lazySusan.swivelBase,
      turntableGlass: lazySusan.glass,
      turntableRim: lazySusan.rim,
      vaseGlass: vase.vase,
      vaseWater: vase.water,
      chairFrame: chair.chairFrame,
      chairCushion: chair.chairCushion,
      chairDrape: chair.chairDrape,
      charger: place.charger,
      porcelainPlate: place.porcelainPlate,
      menuCard: place.menuCard,
      fanNapkin: place.fanNapkin,
      cutlerySilver: place.cutlerySilver,
      porcelainSides: place.porcelainSides,
      chopsticks: place.chopsticks,
      stemware: place.stemware,
      wineLiquidRed: place.wineLiquidRed,
      wineBottle: centerProps.wineBottle,
      wineLabel: centerProps.wineLabel,
      wineFoil: centerProps.wineFoil,
      cruetSet: centerProps.cruetSet,
      tableSignStand: centerProps.tableSignStand,
      tableSignFace: centerProps.tableSignFace,
      feastPorcelain: feastDishes.feastPorcelain,
      feastSilverTrim: feastDishes.feastSilverTrim,
      dishReliefGeos: feastDishes.dishReliefGeos,
      pillarBase: new THREE.BoxGeometry(0.64, 0.44, 0.64),
      pillarShaft: new THREE.CylinderGeometry(0.095, 0.135, 4.25, 16),
      cloudCord: new THREE.CylinderGeometry(0.012, 0.012, 1.0, 6),
      proxyCollider: new THREE.CylinderGeometry(1.42, 1.42, 0.95, 12),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geo).forEach((v) => {
        if (Array.isArray(v)) {
          v.forEach((item) => item.geometry.dispose());
        } else {
          v.dispose();
        }
      });
    };
  }, [geo]);

  const candleTimeUniform = useMemo(() => ({ value: 0 }), []);
  const candleNightMixUniform = useMemo(
    () => ({ value: useWeddingStore.getState().nightMode ? 1 : 0 }),
    [],
  );

  useFrame((state, delta) => {
    candleTimeUniform.value = state.clock.elapsedTime;
    const targetNight = useWeddingStore.getState().nightMode ? 1 : 0;
    const prev = candleNightMixUniform.value;
    if (Math.abs(targetNight - prev) > 0.0005) {
      let next = prev + (targetNight - prev) * Math.min(1, delta * 2.4);
      if (Math.abs(targetNight - next) < 0.001) next = targetNight;
      candleNightMixUniform.value = next;
    }
  });

  // Fresnel Crystal Glass Materials + Centerpiece & Candlelit Table PBR Materials
  const customMats = useMemo(() => {
    const lazySusanGlassMat = new THREE.MeshPhysicalMaterial({
      color: "#d9d0bd",
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 0.65,
      clearcoatRoughness: 0.08,
      envMapIntensity: 0.95,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    applyCrystalGlassShader(lazySusanGlassMat, {
      centerOpacity: 0.24,
      edgeOpacity: 0.88,
      fresnelPower: 2.0,
      edgeTint: "#70664d",
      edgeTintStrength: 0.56,
      cacheKeySuffix: "lazy-susan-v2",
    });
    applyTableCandlelight(lazySusanGlassMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.48,
      wrap: 0.55,
      cacheKeySuffix: "lazy-susan",
    });

    const vaseGlassMat = new THREE.MeshPhysicalMaterial({
      color: "#f4faf8",
      roughness: 0.02,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.6,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    applyCrystalGlassShader(vaseGlassMat, {
      centerOpacity: 0.15,
      edgeOpacity: 0.86,
      fresnelPower: 1.8,
      edgeTint: "#5a6e82",
      edgeTintStrength: 0.62,
      cacheKeySuffix: "crystal-vase-v2",
    });
    applyTableCandlelight(vaseGlassMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.52,
      wrap: 0.6,
      cacheKeySuffix: "crystal-vase",
    });

    const stemwareGlassMat = new THREE.MeshPhysicalMaterial({
      color: "#eef4fa",
      roughness: 0.02,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.75,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    applyCrystalGlassShader(stemwareGlassMat, {
      centerOpacity: 0.17,
      edgeOpacity: 0.9,
      fresnelPower: 1.7,
      edgeTint: "#4a5f73",
      edgeTintStrength: 0.7,
      cacheKeySuffix: "crystal-stemware-v2",
    });

    const roseMat = centerpiece.whiteRoses.material.clone();
    roseMat.side = THREE.DoubleSide;
    roseMat.envMapIntensity = 1.25;
    roseMat.aoMapIntensity = 0.22;
    roseMat.roughness = Math.max(0.38, (roseMat.roughness ?? 0.55) - 0.06);
    applyOrganicTranslucency(roseMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.72,
      translucencyStrength: 0.58,
      tintColor: "#fffdf8",
      innerOcclusionStrength: 0.0,
      cacheKeySuffix: "table-white-roses-v3",
    });
    applyTableCandlelight(roseMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.95,
      wrap: 0.62,
      cacheKeySuffix: "roses",
    });

    const ivyMat = centerpiece.ivyLeaves.material.clone();
    ivyMat.side = THREE.DoubleSide;
    ivyMat.envMapIntensity = 0.72;
    applyOrganicTranslucency(ivyMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.52,
      translucencyStrength: 0.38,
      tintColor: "#dcf5a6",
      innerOcclusionStrength: 0.12,
      cacheKeySuffix: "table-ivy-leaves-v2",
    });
    applyTableCandlelight(ivyMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.92,
      wrap: 0.62,
      cacheKeySuffix: "ivy",
    });

    const goldLeafMat = centerpiece.goldLeaves.material.clone();
    goldLeafMat.side = THREE.DoubleSide;
    goldLeafMat.envMapIntensity = 1.65;
    applyTableCandlelight(goldLeafMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.78,
      wrap: 0.55,
      cacheKeySuffix: "gold-leaves",
    });

    const stemMat = centerpiece.vaseStems.material.clone();
    stemMat.envMapIntensity = 0.6;

    const tableclothMat = new THREE.MeshPhysicalMaterial({
      color: "#ded7ca",
      roughness: 0.82,
      metalness: 0.0,
      clearcoat: 0.0,
      sheen: 0.22,
      sheenRoughness: 0.74,
      sheenColor: "#f2ece0",
      envMapIntensity: 0.4,
      vertexColors: true,
    });
    applyTableCandlelight(tableclothMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.96,
      wrap: 0.42,
      cacheKeySuffix: "tablecloth",
    });

    const turntableRimMat = new THREE.MeshStandardMaterial({
      color: "#e2be70",
      metalness: 0.95,
      roughness: 0.24,
      roughnessMap: metalRoughnessMap,
      normalMap: metalNormalMap,
      envMapIntensity: 1.45,
    });
    applyTableCandlelight(turntableRimMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.62,
      wrap: 0.45,
      cacheKeySuffix: "turntable-rim",
    });

    const feastPorcelainMat = new THREE.MeshPhysicalMaterial({
      color: "#ebe7df",
      roughness: 0.26,
      metalness: 0.01,
      clearcoat: 0.35,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.58,
      vertexColors: true,
    });
    applyTableCandlelight(feastPorcelainMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.88,
      wrap: 0.42,
      cacheKeySuffix: "feast-porcelain",
    });

    const chargerMat = new THREE.MeshStandardMaterial({
      color: "#e0bc6c",
      metalness: 0.93,
      roughness: 0.26,
      roughnessMap: metalRoughnessMap,
      normalMap: metalNormalMap,
      envMapIntensity: 1.35,
      vertexColors: true,
    });
    applyTableCandlelight(chargerMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.65,
      wrap: 0.45,
      anchorOffsetZ: -PLACE_RADIUS,
      cacheKeySuffix: "charger",
    });

    const porcelainPlateMat = new THREE.MeshStandardMaterial({
      map: porcelainPlateMap,
      color: "#ece9e2",
      roughness: 0.24,
      metalness: 0.02,
      envMapIntensity: 0.55,
      vertexColors: true,
    });
    applyTableCandlelight(porcelainPlateMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.88,
      wrap: 0.42,
      anchorOffsetZ: -PLACE_RADIUS,
      cacheKeySuffix: "porcelain-plate",
    });

    const menuCardMat = new THREE.MeshStandardMaterial({
      map: tableMenuCardMap,
      color: "#ebe7df",
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });
    applyTableCandlelight(menuCardMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.84,
      wrap: 0.42,
      anchorOffsetZ: -PLACE_RADIUS,
      cacheKeySuffix: "menu-card",
    });

    const fanNapkinMat = new THREE.MeshPhysicalMaterial({
      color: "#e3dccd",
      roughness: 0.76,
      metalness: 0.0,
      sheen: 0.24,
      sheenRoughness: 0.7,
      sheenColor: "#f2ece0",
      envMapIntensity: 0.42,
      side: THREE.DoubleSide,
      vertexColors: true,
    });
    applyTableCandlelight(fanNapkinMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.92,
      wrap: 0.52,
      anchorOffsetZ: -PLACE_RADIUS,
      cacheKeySuffix: "fan-napkin",
    });

    const porcelainSidesMat = new THREE.MeshStandardMaterial({
      color: "#e6e1d7",
      roughness: 0.26,
      metalness: 0.02,
      envMapIntensity: 0.52,
      vertexColors: true,
    });
    applyTableCandlelight(porcelainSidesMat, {
      timeUniform: candleTimeUniform,
      nightMixUniform: candleNightMixUniform,
      strength: 0.84,
      wrap: 0.42,
      anchorOffsetZ: -PLACE_RADIUS,
      cacheKeySuffix: "porcelain-sides",
    });

    return {
      lazySusanGlassMat,
      vaseGlassMat,
      stemwareGlassMat,
      roseMat,
      ivyMat,
      goldLeafMat,
      stemMat,
      tableclothMat,
      turntableRimMat,
      feastPorcelainMat,
      chargerMat,
      porcelainPlateMat,
      menuCardMat,
      fanNapkinMat,
      porcelainSidesMat,
    };
  }, [
    centerpiece,
    candleTimeUniform,
    candleNightMixUniform,
    metalRoughnessMap,
    metalNormalMap,
    porcelainPlateMap,
    tableMenuCardMap,
  ]);

  const dishMats = useMemo(
    () =>
      dishTextureSets.map((texSet, idx) => {
        const mat = new THREE.MeshStandardMaterial({
          map: texSet.colorMap,
          bumpMap: texSet.bumpMap,
          bumpScale: texSet.bumpScale,
          roughnessMap: texSet.roughnessMap,
          roughness: 1.0,
          metalness: 0.02,
          envMapIntensity: 1.15,
        });
        applyTableCandlelight(mat, {
          timeUniform: candleTimeUniform,
          nightMixUniform: candleNightMixUniform,
          strength: 0.86,
          wrap: 0.45,
          cacheKeySuffix: `feast-dish-${idx}`,
        });
        return mat;
      }),
    [dishTextureSets, candleTimeUniform, candleNightMixUniform],
  );

  useEffect(() => {
    Object.values(customMats).forEach((m) => {
      m.wireframe = wireframe;
    });
    dishMats.forEach((m) => {
      m.wireframe = wireframe;
    });
  }, [customMats, dishMats, wireframe]);

  useEffect(() => {
    return () => {
      Object.values(customMats).forEach((m) => m.dispose());
    };
  }, [customMats]);

  useEffect(() => {
    return () => {
      dishMats.forEach((m) => m.dispose());
    };
  }, [dishMats]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    let seatIdx = 0;
    let wineIdx = 0;

    BANQUET_TABLES.forEach((table, tIdx) => {
      const [tx, tz] = table.position;
      const tableYaw = table.side === "left" ? 0.55 : -0.55;
      const sinY = Math.sin(tableYaw);
      const cosY = Math.cos(tableYaw);
      const placeCenterProp = (lx: number, ly: number, lz: number, ryLocal = 0) => {
        const wx = tx + lx * cosY + lz * sinY;
        const wz = tz - lx * sinY + lz * cosY;
        dummy.position.set(wx, ly, wz);
        dummy.rotation.set(0, tableYaw + ryLocal, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
      };

      // 1. Tablecloth (rotation 0 so baked 8 plate AO pools match place settings!), Lazy Susan & Vase
      dummy.position.set(tx, 0, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tableclothInstRef.current?.setMatrixAt(tIdx, dummy.matrix);
      swivelBaseInstRef.current?.setMatrixAt(tIdx, dummy.matrix);
      turntableGlassInstRef.current?.setMatrixAt(tIdx, dummy.matrix);
      turntableRimInstRef.current?.setMatrixAt(tIdx, dummy.matrix);

      dummy.position.set(tx, LAZY_SUSAN_TOP_Y, tz);
      dummy.updateMatrix();
      vaseGlassInstRef.current?.setMatrixAt(tIdx, dummy.matrix);
      vaseWaterInstRef.current?.setMatrixAt(tIdx, dummy.matrix);

      // Fuller 1.22x Centerpiece Bouquet seated atop the 0.72m Crystal Trumpet Vase
      dummy.position.set(tx, LAZY_SUSAN_TOP_Y + VASE_HEIGHT - 0.01, tz);
      dummy.rotation.set(0, tIdx * 1.15, 0);
      dummy.scale.set(1.22, 1.18, 1.22);
      dummy.updateMatrix();
      cpRosesInstRef.current?.setMatrixAt(tIdx, dummy.matrix);
      cpIvyInstRef.current?.setMatrixAt(tIdx, dummy.matrix);
      cpGoldLeavesInstRef.current?.setMatrixAt(tIdx, dummy.matrix);
      cpStemsInstRef.current?.setMatrixAt(tIdx, dummy.matrix);
      dummy.scale.set(1, 1, 1);

      // 2. 7 Life-Sized Photorealistic 3D Feast Dishes on Lazy Susan
      dummy.position.set(tx, LAZY_SUSAN_TOP_Y, tz);
      dummy.rotation.set(0, tableYaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      feastPorcelainInstRef.current?.setMatrixAt(tIdx, dummy.matrix);
      feastSilverTrimInstRef.current?.setMatrixAt(tIdx, dummy.matrix);
      feastDishInstRefs.current.forEach((dishInst) => {
        dishInst?.setMatrixAt(tIdx, dummy.matrix);
      });

      // 2b. Two Tall Bordeaux Wine Bottles, Porcelain Pitchers & Gold Table Sign in clear inner ring around vase
      [
        { x: -0.18, z: 0.11, ry: 0.24 },
        { x: -0.09, z: 0.19, ry: 0.12 },
      ].forEach((b) => {
        placeCenterProp(b.x, LAZY_SUSAN_TOP_Y, b.z, b.ry);
        wineBottleInstRef.current?.setMatrixAt(wineIdx, dummy.matrix);
        wineLabelInstRef.current?.setMatrixAt(wineIdx, dummy.matrix);
        wineFoilInstRef.current?.setMatrixAt(wineIdx, dummy.matrix);
        wineIdx++;
      });

      placeCenterProp(0.185, LAZY_SUSAN_TOP_Y, 0.085, -0.35);
      cruetSetInstRef.current?.setMatrixAt(tIdx, dummy.matrix);

      placeCenterProp(0.16, LAZY_SUSAN_TOP_Y, -0.165, 0.25);
      tableSignStandInstRef.current?.setMatrixAt(tIdx, dummy.matrix);
      tableSignFaceInstRef.current?.setMatrixAt(tIdx, dummy.matrix);

      // 3. Click/Hover Collider
      dummy.position.set(tx, 0.48, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      proxyInstRef.current?.setMatrixAt(tIdx, dummy.matrix);

      // 4. 8 Larger Ergonomic Banquet Chairs & Full Luxury Place Settings
      for (let s = 0; s < SEATS_PER_TABLE; s++) {
        const ang = (s * Math.PI * 2) / SEATS_PER_TABLE + SEAT_ANGLE_OFFSET;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const rotY = Math.PI / 2 - ang;

        const chX = tx + cosA * CHAIR_RADIUS;
        const chZ = tz + sinA * CHAIR_RADIUS;
        dummy.position.set(chX, 0, chZ);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        chairFrameInstRef.current?.setMatrixAt(seatIdx, dummy.matrix);
        chairCushionInstRef.current?.setMatrixAt(seatIdx, dummy.matrix);
        chairDrapeInstRef.current?.setMatrixAt(seatIdx, dummy.matrix);

        const px = tx + cosA * PLACE_RADIUS;
        const pz = tz + sinA * PLACE_RADIUS;
        dummy.position.set(px, TABLE_HEIGHT, pz);
        dummy.rotation.set(0, rotY, 0);
        dummy.updateMatrix();
        chargerInstRef.current?.setMatrixAt(seatIdx, dummy.matrix);
        porcelainPlateInstRef.current?.setMatrixAt(seatIdx, dummy.matrix);
        menuCardInstRef.current?.setMatrixAt(seatIdx, dummy.matrix);
        fanNapkinInstRef.current?.setMatrixAt(seatIdx, dummy.matrix);
        cutlerySilverInstRef.current?.setMatrixAt(seatIdx, dummy.matrix);
        porcelainSidesInstRef.current?.setMatrixAt(seatIdx, dummy.matrix);
        chopsticksInstRef.current?.setMatrixAt(seatIdx, dummy.matrix);
        stemwareInstRef.current?.setMatrixAt(seatIdx, dummy.matrix);
        wineLiquidRedInstRef.current?.setMatrixAt(seatIdx, dummy.matrix);

        seatIdx++;
      }
    });

    FLORAL_CRYSTAL_PILLARS.forEach(([lx, lz], idx) => {
      dummy.position.set(lx, 0.22, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pillarBaseInstRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lx, 2.55, lz);
      dummy.updateMatrix();
      pillarShaftInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    CLOUD_CLUSTER_POSITIONS.forEach(([cx, cy, cz], idx) => {
      const topY = 13.0;
      const cordLen = Math.max(0.5, topY - cy);
      dummy.position.set(cx, cy + cordLen / 2, cz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, cordLen, 1);
      dummy.updateMatrix();
      cloudCordInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    dummy.scale.set(1, 1, 1);

    const allInst = [
      tableclothInstRef.current,
      swivelBaseInstRef.current,
      turntableGlassInstRef.current,
      turntableRimInstRef.current,
      vaseGlassInstRef.current,
      vaseWaterInstRef.current,
      cpRosesInstRef.current,
      cpIvyInstRef.current,
      cpGoldLeavesInstRef.current,
      cpStemsInstRef.current,
      wineBottleInstRef.current,
      wineLabelInstRef.current,
      wineFoilInstRef.current,
      cruetSetInstRef.current,
      tableSignStandInstRef.current,
      tableSignFaceInstRef.current,
      feastPorcelainInstRef.current,
      feastSilverTrimInstRef.current,
      ...feastDishInstRefs.current,
      chairFrameInstRef.current,
      chairCushionInstRef.current,
      chairDrapeInstRef.current,
      chargerInstRef.current,
      porcelainPlateInstRef.current,
      menuCardInstRef.current,
      fanNapkinInstRef.current,
      cutlerySilverInstRef.current,
      porcelainSidesInstRef.current,
      chopsticksInstRef.current,
      stemwareInstRef.current,
      wineLiquidRedInstRef.current,
      pillarBaseInstRef.current,
      pillarShaftInstRef.current,
      cloudCordInstRef.current,
      proxyInstRef.current,
    ];
    allInst.forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [geo, centerpiece, customMats, dishMats]);

  const resolveClickedCourse = (table: BanquetTableMeta, hitPoint: THREE.Vector3): FeastCourse | null => {
    const [tx, tz] = table.position;
    const dx = hitPoint.x - tx;
    const dz = hitPoint.z - tz;
    const tableYaw = table.side === "left" ? 0.55 : -0.55;
    const cosY = Math.cos(tableYaw);
    const sinY = Math.sin(tableYaw);
    // Inverse rotateY(tableYaw) from world offset to table-local (lx, lz)
    const lx = dx * cosY - dz * sinY;
    const lz = dx * sinY + dz * cosY;

    let bestCourseId: number | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < FEAST_PLATTER_SLOTS.length; i++) {
      const slot = FEAST_PLATTER_SLOTS[i];
      const sx = Math.cos(slot.angle) * slot.radius;
      const sz = Math.sin(slot.angle) * slot.radius;
      const d = Math.hypot(lx - sx, lz - sz);
      if (d <= slot.hitRadius && d < bestDist) {
        bestDist = d;
        bestCourseId = slot.courseId;
      }
    }
    if (bestCourseId === null) {
      // Check wine bottles cluster -> Course 8 (Rượu Vang & Champagne)
      if (Math.hypot(lx + 0.135, lz - 0.15) <= 0.14) {
        bestCourseId = 8;
      }
    }
    if (bestCourseId === null) return null;
    const courses = useWeddingStore.getState().siteData.feastCourses;
    return (
      courses.find((c) => c.id === bestCourseId) ??
      FEAST_COURSES.find((c) => c.id === bestCourseId) ??
      null
    );
  };

  const dynamicTables = useWeddingStore((s) => s.siteData.banquetTables);
  const resolvedTables = useMemo(
    () =>
      BANQUET_TABLES.map((base, idx) => {
        const custom = dynamicTables.find((t) => t.id === base.id) ?? dynamicTables[idx];
        return custom
          ? {
              ...base,
              name: custom.name || base.name,
              guestGroup: custom.guestGroup || base.guestGroup,
            }
          : base;
      }),
    [dynamicTables],
  );
  const resolvedTablesRef = useRef(resolvedTables);
  resolvedTablesRef.current = resolvedTables;

  const updateHoverUi = (e: ThreeEvent<PointerEvent>) => {
    if (liveTourState.isDraggingLook || e.instanceId === undefined) return;
    const now = performance.now();
    if (now - lastHoverMsRef.current < 45) return;
    lastHoverMsRef.current = now;

    const table = resolvedTablesRef.current[e.instanceId];
    if (!table) return;
    const course = resolveClickedCourse(table, e.point);
    const nextLabel = course
      ? `${course.code} • ${course.name} (${table.name})`
      : `${table.name} • ${table.guestGroup} (Click xem Thực Đơn 8 Món)`;
    if (lastLabelRef.current !== nextLabel) {
      lastLabelRef.current = nextLabel;
      useWeddingStore.getState().setHoveredLabel(nextLabel);
    }
    document.body.style.cursor = "pointer";
  };

  const clearHoverUi = () => {
    if (lastLabelRef.current !== null) {
      lastLabelRef.current = null;
      useWeddingStore.getState().setHoveredLabel(null);
    }
    document.body.style.cursor = "";
  };

  const handleTableClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || liveTourState.isDraggingLook || e.instanceId === undefined) return;
    const table = resolvedTablesRef.current[e.instanceId];
    if (!table) return;
    e.stopPropagation();
    clearHoverUi();
    const store = useWeddingStore.getState();
    playClickChime(store.soundEnabled);

    const [tx, tz] = table.position;
    const fullTableTitle = `${table.name} • ${table.guestGroup}`;
    const standOffset = table.side === "left" ? 3.45 : -3.45;
    const cameraStandPos: [number, number, number] = [tx + standOffset, 1.88, tz + 3.35];
    const course = resolveClickedCourse(table, e.point);

    store.openHotspotModal(
      course
        ? { kind: "feast_dish", dishId: course.id, tableName: fullTableTitle }
        : { kind: "feast_menu", tableName: fullTableTitle },
      { standPos: cameraStandPos, lookAt: [tx, 0.84, tz] },
    );
  };

  const vipLeft = resolvedTables[0];
  const vipRight = resolvedTables[1];

  return (
    <group>
      {/* 1. 36 Luminous Draped Tablecloths (evenly lit indoors; grounded by ContactShadowsRig) */}
      <instancedMesh
        ref={tableclothInstRef}
        args={[geo.tablecloth, customMats.tableclothMat, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />

      {/* 2. Brushed Champagne Swivel Pedestal, Fresnel Tempered Glass Lazy Susan & Gold Rim */}
      <instancedMesh
        ref={swivelBaseInstRef}
        args={[geo.swivelBase, undefined, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#dfc17a"
          metalness={0.92}
          roughness={0.28}
          envMapIntensity={1.55}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={turntableGlassInstRef}
        args={[geo.turntableGlass, customMats.lazySusanGlassMat, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={turntableRimInstRef}
        args={[geo.turntableRim, customMats.turntableRimMat, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />

      {/* 3. Tall 0.72m Fluted Fresnel Crystal Trumpet Vases & Internal Water Column */}
      <instancedMesh
        ref={vaseWaterInstRef}
        args={[geo.vaseWater, undefined, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e2efea"
          roughness={0.05}
          metalness={0.0}
          envMapIntensity={1.6}
          transparent
          opacity={0.3}
          depthWrite={false}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={vaseGlassInstRef}
        args={[geo.vaseGlass, customMats.vaseGlassMat, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />

      {/* 4. Fuller 1.22x White-Ivory Rose, Baby's Breath, Cascading Ivy & Gold-Leaf Centerpiece GLB */}
      <instancedMesh
        ref={cpStemsInstRef}
        args={[centerpiece.vaseStems.geometry, customMats.stemMat, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={cpIvyInstRef}
        args={[centerpiece.ivyLeaves.geometry, customMats.ivyMat, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={cpRosesInstRef}
        args={[centerpiece.whiteRoses.geometry, customMats.roseMat, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={cpGoldLeavesInstRef}
        args={[centerpiece.goldLeaves.geometry, customMats.goldLeafMat, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />

      {/* 5. 72 Tall Bordeaux Wine Bottles + Foil + Labels, 36 Porcelain Pitchers & 36 Table Signs */}
      <instancedMesh
        ref={wineBottleInstRef}
        args={[geo.wineBottle, undefined, TOTAL_WINES]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#13261b"
          roughness={0.12}
          metalness={0.14}
          envMapIntensity={2.0}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={wineLabelInstRef}
        args={[geo.wineLabel, undefined, TOTAL_WINES]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={wineLabelMap}
          roughness={0.42}
          metalness={0.15}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={wineFoilInstRef}
        args={[geo.wineFoil, undefined, TOTAL_WINES]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#dfc076"
          metalness={0.92}
          roughness={0.28}
          envMapIntensity={1.6}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={cruetSetInstRef}
        args={[geo.cruetSet, undefined, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e4dfd4"
          roughness={0.24}
          metalness={0.02}
          envMapIntensity={0.55}
          vertexColors
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={tableSignStandInstRef}
        args={[geo.tableSignStand, undefined, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e2be70"
          metalness={0.94}
          roughness={0.26}
          envMapIntensity={1.65}
          vertexColors
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={tableSignFaceInstRef}
        args={[geo.tableSignFace, undefined, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial map={tableNumberSignMap} roughness={0.36} wireframe={wireframe} />
      </instancedMesh>

      {/* 5b. 7 Life-Sized Photorealistic 3D Feast Dishes on all 36 Lazy Susans (real photography + bump/roughness + 3D relief) */}
      <instancedMesh
        ref={feastPorcelainInstRef}
        args={[geo.feastPorcelain, customMats.feastPorcelainMat, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={feastSilverTrimInstRef}
        args={[geo.feastSilverTrim, undefined, TABLE_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e8edf2"
          metalness={0.94}
          roughness={0.18}
          envMapIntensity={1.7}
          wireframe={wireframe}
        />
      </instancedMesh>
      {geo.dishReliefGeos.map((item, idx) => (
        <instancedMesh
          key={item.courseId}
          ref={(el) => {
            feastDishInstRefs.current[idx] = el;
          }}
          args={[item.geometry, undefined, TABLE_COUNT]}
          material={dishMats[idx]}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        />
      ))}

      {/* 6. 288 White Lacquered Chiavari Chairs with Solid Ivory Cushion & Whisper-Soft Pastel Blue Chiffon */}
      <instancedMesh
        ref={chairFrameInstRef}
        args={[geo.chairFrame, undefined, TOTAL_SEATS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          color="#ece8e0"
          roughness={0.32}
          metalness={0.03}
          clearcoat={0.3}
          clearcoatRoughness={0.24}
          envMapIntensity={0.62}
          vertexColors
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={chairCushionInstRef}
        args={[geo.chairCushion, undefined, TOTAL_SEATS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          color="#e2dacb"
          roughness={0.72}
          metalness={0.0}
          sheen={0.25}
          sheenRoughness={0.68}
          sheenColor="#f2ece0"
          envMapIntensity={0.45}
          vertexColors
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={chairDrapeInstRef}
        args={[geo.chairDrape, undefined, TOTAL_SEATS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          color="#cfe7fb"
          roughness={0.46}
          metalness={0.01}
          sheen={0.85}
          sheenRoughness={0.42}
          sheenColor="#f7fbff"
          envMapIntensity={0.98}
          side={THREE.DoubleSide}
          vertexColors
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* 7. 288 Complete Luxury Guest Place Settings with Baked AO & 3-Glass Fresnel Stemware */}
      <instancedMesh
        ref={chargerInstRef}
        args={[geo.charger, customMats.chargerMat, TOTAL_SEATS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={porcelainPlateInstRef}
        args={[geo.porcelainPlate, customMats.porcelainPlateMat, TOTAL_SEATS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={menuCardInstRef}
        args={[geo.menuCard, customMats.menuCardMat, TOTAL_SEATS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={fanNapkinInstRef}
        args={[geo.fanNapkin, customMats.fanNapkinMat, TOTAL_SEATS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={cutlerySilverInstRef}
        args={[geo.cutlerySilver, undefined, TOTAL_SEATS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#e8edf2"
          metalness={0.96}
          roughness={0.16}
          envMapIntensity={1.75}
          vertexColors
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={porcelainSidesInstRef}
        args={[geo.porcelainSides, customMats.porcelainSidesMat, TOTAL_SEATS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={chopsticksInstRef}
        args={[geo.chopsticks, undefined, TOTAL_SEATS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#f2e6cc"
          roughness={0.34}
          metalness={0.05}
          vertexColors
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={wineLiquidRedInstRef}
        args={[geo.wineLiquidRed, undefined, TOTAL_SEATS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshPhysicalMaterial
          color="#4f0a17"
          roughness={0.08}
          metalness={0.05}
          clearcoat={1.0}
          clearcoatRoughness={0.04}
          envMapIntensity={1.6}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={stemwareInstRef}
        args={[geo.stemware, customMats.stemwareGlassMat, TOTAL_SEATS]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />

      {/* 8. 12 Slender Crystal Floral Pillars */}
      <instancedMesh
        ref={pillarBaseInstRef}
        args={[geo.pillarBase, undefined, PILLAR_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          roughnessMap={carraraRoughnessMap}
          color="#f6efe3"
          roughness={0.85}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={pillarShaftInstRef}
        args={[geo.pillarShaft, undefined, PILLAR_COUNT]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#fffcf5"
          metalness={0.06}
          roughness={0.03}
          transparent
          opacity={0.34}
          envMapIntensity={1.9}
          depthWrite={false}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* 9. 14 Grand Sparkling Warm Champagne Crystal Ballroom Chandeliers */}
      {HALL_CHANDELIERS.map(([cx, cy, cz], idx) => (
        <group key={idx} position={[cx, cy, cz]}>
          <mesh position={[0, 1.32, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.022, 0.022, 2.65, 8]} />
            <meshStandardMaterial
              color="#e5c278"
              metalness={0.96}
              roughness={0.86}
              roughnessMap={metalRoughnessMap}
              envMapIntensity={1.5}
            />
          </mesh>
          {[
            { r: 1.25, y: 0, h: 0.36 },
            { r: 0.85, y: -0.38, h: 0.32 },
            { r: 0.48, y: -0.74, h: 0.28 },
          ].map((tier, tIdx) => (
            <group key={tIdx}>
              <mesh position={[0, tier.y + tier.h / 2, 0]} rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
                <torusGeometry args={[tier.r, 0.028, 8, 32]} />
                <meshStandardMaterial
                  color="#e3be6d"
                  metalness={0.95}
                  roughness={0.35}
                  envMapIntensity={1.65}
                />
              </mesh>
              <mesh position={[0, tier.y, 0]} raycast={NOOP_RAYCAST}>
                <cylinderGeometry args={[tier.r, tier.r * 0.88, tier.h, 20, 1, true]} />
                <meshStandardMaterial
                  color={tIdx % 2 === 0 ? "#fffaf0" : "#fff5de"}
                  emissive="#ffdf94"
                  emissiveIntensity={0.46}
                  roughness={0.04}
                  metalness={0.0}
                  envMapIntensity={1.9}
                  transparent
                  opacity={0.68}
                  side={THREE.DoubleSide}
                  wireframe={wireframe}
                />
              </mesh>
            </group>
          ))}
          <mesh position={[0, -1.04, 0]} raycast={NOOP_RAYCAST}>
            <octahedronGeometry args={[0.22, 0]} />
            <meshStandardMaterial
              color="#fffaf0"
              emissive="#ffe29c"
              emissiveIntensity={0.9}
              roughness={0.03}
              envMapIntensity={2.1}
            />
          </mesh>
        </group>
      ))}

      <CrystalChandelierRig chandeliers={HALL_CHANDELIERS} wireframe={wireframe} />

      {/* 10. 12 Pillar Floral Plumes & 20 Hanging Floral Baskets with Gold Cords */}
      <instancedMesh
        ref={cloudCordInstRef}
        args={[geo.cloudCord, undefined, CLOUD_CLUSTER_POSITIONS.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial color="#e2be70" metalness={0.94} roughness={0.35} envMapIntensity={1.5} />
      </instancedMesh>
      <LushFloralBatch
        items={pillarBouquets}
        wireframe={wireframe}
        withFairyLights
        castShadows={false}
        receiveShadows={false}
      />
      <Suspense fallback={null}>
        <LushCeilingCloudBatch items={ceilingClouds} wireframe={wireframe} />
      </Suspense>

      {/* 36 Center-Table Crystal Hurricane Candles glowing softly in Day & radiantly at Night */}
      <HurricaneCandleBatch items={tableCandles} wireframe={wireframe} nightRadiance={2.15} />

      <instancedMesh
        ref={proxyInstRef}
        args={[geo.proxyCollider, undefined, TABLE_COUNT]}
        frustumCulled={false}
        onClick={handleTableClick}
        onPointerMove={(e) => {
          e.stopPropagation();
          updateHoverUi(e);
        }}
        onPointerOut={clearHoverUi}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </instancedMesh>

      <HotspotMarker3D
        position={[vipLeft.position[0], 2.15, vipLeft.position[1]]}
        label="Dãy 18 Bàn Tiệc Cánh Trái"
        badgeText="BÀN NÀO CŨNG CLICK ĐƯỢC"
        accentColor="#0284c7"
        scale={0.98}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "feast_menu", tableName: `${vipLeft.name} • ${vipLeft.guestGroup}` },
            {
              standPos: [vipLeft.position[0] + 3.45, 1.88, vipLeft.position[1] + 3.35],
              lookAt: [vipLeft.position[0], 0.84, vipLeft.position[1]],
            },
          )
        }
      />
      <HotspotMarker3D
        position={[vipRight.position[0], 2.15, vipRight.position[1]]}
        label="Dãy 18 Bàn Tiệc Cánh Phải"
        badgeText="BÀN NÀO CŨNG CLICK ĐƯỢC"
        accentColor="#0284c7"
        scale={0.98}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "feast_menu", tableName: `${vipRight.name} • ${vipRight.guestGroup}` },
            {
              standPos: [vipRight.position[0] - 3.45, 1.88, vipRight.position[1] + 3.35],
              lookAt: [vipRight.position[0], 0.84, vipRight.position[1]],
            },
          )
        }
      />
    </group>
  );
}
