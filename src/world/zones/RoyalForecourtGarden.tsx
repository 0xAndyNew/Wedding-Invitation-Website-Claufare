"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { GardenButterflies } from "@/world/effects/GardenButterflies";
import { EuropeanRoyalFountain } from "@/world/fountain/EuropeanRoyalFountain";
import { type FloralPlacement, LushFloralBatch } from "@/world/materials/LushFloralBatch";
import {
  NightUplightBatch,
  type NightUplightSpec,
} from "@/world/materials/NightUplightBatch";
import {
  createMeadowGrassTuftGeometry,
  createNaturalGrassBladeMaterial,
  generateParterreGrassInstances,
  getNaturalMeadowTurfPBR,
  type MeadowGrassObstacle,
} from "@/world/materials/naturalGrassSystem";
import { applyBotanicalWindAndSSS } from "@/world/materials/pbrMaterialHelpers";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import {
  BLOSSOM_TREES,
  PARTERRE_BEDS,
  PARTERRE_TREE_BASE_Y,
  PLANTER_SOIL_EDGE_Y,
  PLANTER_TREE_BASE_Y,
  createParterreTreeSoilMoundGeometry,
  createTreePlanterCurbGeometry,
  createTreePlanterSoilGeometry,
  generateTreePlanterGrassInstances,
  getGardenSoilPBR,
  isTreeInParterreBed,
  resolveGardenPetalPlacement,
} from "@/world/materials/treePlanterSystem";
import { useBotanicalTreeGLBs } from "@/world/materials/useBotanicalGLB";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";
import {
  createClassicalBalusterGeometry,
  createClassicalNewelUrnGeometry,
} from "@/world/waterfront/coastalLayout";

interface GardenProps {
  wireframe: boolean;
}

const STAIR_COUNT = 8;
const STAIR_START_Z = 44.5;
const STAIR_END_Z = 53.5;
const LOWER_PLAZA_Y = -1.76;

const dummyPetal = new THREE.Object3D();
const NOOP_RAYCAST = () => null;

// Soft pastel sakura pink & natural spring green tint variations across the 14 courtyard trees
const CANOPY_ORGANIC_TINTS = ["#ffffff", "#fff5f9", "#ffecf3", "#fff9fb"];
const LEAF_ORGANIC_TINTS = ["#ffffff", "#f4fae8", "#eaf5dc", "#f7fceb"];
const PETAL_COLORS = ["#ffd2e4", "#ffe6f0", "#ffc2db", "#fff2f7", "#fbb6d1"];

interface TreePlacementInstance {
  pos: THREE.Vector3;
  matrix: THREE.Matrix4;
  canopyTint: THREE.Color;
  leafTint: THREE.Color;
}

function createCurvedPeachPetalGeometry(): THREE.BufferGeometry {
  // Sculpted 3D cupped peach-blossom petal shape (12 tris) so ground & drifting petals catch sunlight naturally
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.055);
  shape.bezierCurveTo(0.042, -0.032, 0.052, 0.025, 0.016, 0.058);
  shape.lineTo(0, 0.044); // Authentic sakura/peach apical notch
  shape.lineTo(-0.016, 0.058);
  shape.bezierCurveTo(-0.052, 0.025, -0.042, -0.032, 0, -0.055);

  const geo = new THREE.ShapeGeometry(shape, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const cupZ = (x * x * 5.5 + y * y * 2.2) * 0.45;
    pos.setZ(i, cupZ);
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createStairCheekWallGeometry(): THREE.BufferGeometry {
  // Solid sloped marble closed stringer / cheek wall connecting terrace retaining wall (z=44.5) to lower plaza (z=53.5)
  const wallWidth = 0.48;
  const shape = new THREE.Shape();
  shape.moveTo(STAIR_START_Z, LOWER_PLAZA_Y);
  shape.lineTo(STAIR_END_Z, LOWER_PLAZA_Y);
  shape.lineTo(STAIR_END_Z, LOWER_PLAZA_Y + 0.14);
  shape.lineTo(STAIR_START_Z, 0.14);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: wallWidth,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -wallWidth / 2);
  // rotateY(-PI/2) maps 2D X -> world +Z, 2D Y -> world +Y, extrude Z -> world X
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export function RoyalForecourtGarden({ wireframe }: GardenProps) {
  const qualityTier = useWeddingStore((s) => s.qualityTier);
  const groundPetalInstRef = useRef<THREE.InstancedMesh>(null);
  const driftingPetalInstRef = useRef<THREE.InstancedMesh>(null);
  const meadowGrassInstRef = useRef<THREE.InstancedMesh>(null);
  const planterGrassInstRef = useRef<THREE.InstancedMesh>(null);

  const balusterInstRef = useRef<THREE.InstancedMesh>(null);
  const planterCurbInstRef = useRef<THREE.InstancedMesh>(null);
  const planterSoilInstRef = useRef<THREE.InstancedMesh>(null);
  const parterreSoilInstRef = useRef<THREE.InstancedMesh>(null);
  // LOD0 (High-Detail: 1K Bark + Volumetric Sakura Cloud + Individual 3D Flowers/Stamens + 3D Spring Leaves)
  const treeWoodA0Ref = useRef<THREE.InstancedMesh>(null);
  const treeCloudA0Ref = useRef<THREE.InstancedMesh>(null);
  const treeCanopyA0Ref = useRef<THREE.InstancedMesh>(null);
  const treeLeavesA0Ref = useRef<THREE.InstancedMesh>(null);
  const treeWoodB0Ref = useRef<THREE.InstancedMesh>(null);
  const treeCloudB0Ref = useRef<THREE.InstancedMesh>(null);
  const treeCanopyB0Ref = useRef<THREE.InstancedMesh>(null);
  const treeLeavesB0Ref = useRef<THREE.InstancedMesh>(null);
  // LOD1 (Distance / Mobile optimized Hybrid Sakura Trees)
  const treeWoodA1Ref = useRef<THREE.InstancedMesh>(null);
  const treeCloudA1Ref = useRef<THREE.InstancedMesh>(null);
  const treeCanopyA1Ref = useRef<THREE.InstancedMesh>(null);
  const treeLeavesA1Ref = useRef<THREE.InstancedMesh>(null);
  const treeWoodB1Ref = useRef<THREE.InstancedMesh>(null);
  const treeCloudB1Ref = useRef<THREE.InstancedMesh>(null);
  const treeCanopyB1Ref = useRef<THREE.InstancedMesh>(null);
  const treeLeavesB1Ref = useRef<THREE.InstancedMesh>(null);
  const lastLodCamPosRef = useRef(new THREE.Vector3(Infinity, Infinity, Infinity));
  const lastLodTierRef = useRef<string>("");

  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    carraraAoMap,
    carraraTileRunnerMap,
    carraraRunnerNormalMap,
    carraraRunnerRoughnessMap,
    pleatedSilkMap,
    pleatedSilkNormalMap,
    metalRoughnessMap,
    metalNormalMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const meadowTurfPBR = useMemo(() => getNaturalMeadowTurfPBR(), []);
  const gardenSoilPBR = useMemo(() => getGardenSoilPBR(), []);

  const { treeA: treeVarA, treeB: treeVarB } = useBotanicalTreeGLBs();

  // Partition 14 courtyard peach blossom trees into 8 standalone plaza planters + 6 parterre-bed trees
  const { treeListA, treeListB, plazaPlanterTrees, parterreTrees, gardenTreeUplights } = useMemo(() => {
    const a: TreePlacementInstance[] = [];
    const b: TreePlacementInstance[] = [];
    const plazaTrees: [number, number][] = [];
    const bedTrees: [number, number][] = [];
    const uplights: NightUplightSpec[] = [];
    const dummy = new THREE.Object3D();

    BLOSSOM_TREES.forEach(([tx, tz], origIdx) => {
      const inParterre = isTreeInParterreBed(tx, tz);
      if (inParterre) bedTrees.push([tx, tz]);
      else plazaTrees.push([tx, tz]);

      const rotY = origIdx * 1.72 + (origIdx % 3) * 0.48;
      const leanX = Math.sin(origIdx * 2.3) * 0.032;
      const leanZ = Math.cos(origIdx * 1.9) * 0.032;
      const sHoriz = 0.94 + ((origIdx * 7) % 5) * 0.04;
      const sVert = 0.95 + ((origIdx * 3) % 5) * 0.038;
      const baseY = LOWER_PLAZA_Y + (inParterre ? PARTERRE_TREE_BASE_Y : PLANTER_TREE_BASE_Y);

      dummy.position.set(tx, baseY, tz);
      dummy.rotation.set(leanX, rotY, leanZ);
      dummy.scale.set(sHoriz, sVert, sHoriz);
      dummy.updateMatrix();

      const spec: TreePlacementInstance = {
        pos: new THREE.Vector3(tx, baseY + 2.8, tz),
        matrix: dummy.matrix.clone(),
        canopyTint: new THREE.Color(CANOPY_ORGANIC_TINTS[origIdx % CANOPY_ORGANIC_TINTS.length]),
        leafTint: new THREE.Color(LEAF_ORGANIC_TINTS[origIdx % LEAF_ORGANIC_TINTS.length]),
      };

      // Pair of subtle brass landscape uplights seated at each outdoor tree root collar,
      // angled upward into trunk & blossom canopy (28 total instanced fixtures, active only at Night)
      const lampY = LOWER_PLAZA_Y + (inParterre ? PARTERRE_TREE_BASE_Y + 0.025 : PLANTER_SOIL_EDGE_Y + 0.025);
      const inwardX = tx < 0 ? 1 : -1;
      uplights.push(
        {
          base: [tx + inwardX * 0.56, lampY, tz + 0.34],
          target: [tx, baseY + 3.45, tz],
          scale: 1.02,
          beamLength: 3.15,
          beamRadius: 1.28,
          haloSize: 0.42,
        },
        {
          base: [tx - inwardX * 0.42, lampY, tz + 0.48],
          target: [tx, baseY + 3.45, tz],
          scale: 1.02,
          beamLength: 3.15,
          beamRadius: 1.28,
          haloSize: 0.42,
        },
      );

      if (origIdx % 2 === 0) a.push(spec);
      else b.push(spec);
    });
    return {
      treeListA: a,
      treeListB: b,
      plazaPlanterTrees: plazaTrees,
      parterreTrees: bedTrees,
      gardenTreeUplights: uplights,
    };
  }, []);

  // Shared GPU wind clock & night-uplight uniform synchronized across Wood, Sculpted 3D Flowers & 3D Spring Leaves
  const windTimeUniform = useMemo(() => ({ value: 0 }), []);
  const nightMixUniform = useMemo(() => ({ value: 0 }), []);

  // Embedded-PBR `.glb` Hybrid AAA Botanical Tree Materials (1K Bark + Volumetric Cloud + 3D Hero Flowers + 3D Leaves)
  // All 4 layers share the EXACT same synchronized 3-tier spring breeze sway clock & bough displacement!
  const { barkMat, treeCloudMat, treeCanopyMat, treeLeafMat, petalMat, grassBladeMat } = useMemo(() => {
    const bMat = treeVarA.wood.material.clone();
    bMat.envMapIntensity = 0.78;
    applyBotanicalWindAndSSS(bMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      timeUniform: windTimeUniform,
      boughSwayAmp: 0.135,
      clusterFlutterAmp: 0.0,
      tipFlutterAmp: 0.0,
      enableSSS: false,
      nightUplight: {
        nightMixUniform,
        color: "#ffd996",
        strength: 0.88,
        maxHeight: 6.0,
        radius: 3.8,
      },
      cacheKeySuffix: "glb-v9-bark-wind",
    });

    const clMat = treeVarA.cloud.material.clone();
    clMat.alphaTest = 0.46;
    clMat.side = THREE.DoubleSide;
    clMat.envMapIntensity = 0.78;
    applyBotanicalWindAndSSS(clMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      timeUniform: windTimeUniform,
      boughSwayAmp: 0.135,
      clusterFlutterAmp: 0.044,
      tipFlutterAmp: 0.016,
      enableSSS: true,
      wrapAmount: 0.68,
      translucencyStrength: 0.58,
      tintColor: "#fff0f7",
      innerOcclusionStrength: 0.13,
      nightUplight: {
        nightMixUniform,
        color: "#ffdfa8",
        strength: 1.28,
        maxHeight: 6.6,
        radius: 4.4,
      },
      cacheKeySuffix: "glb-v9-volumetric-cloud-wind-sss",
    });

    const cMat = treeVarA.canopy.material.clone();
    cMat.side = THREE.DoubleSide;
    cMat.envMapIntensity = 0.78;
    applyBotanicalWindAndSSS(cMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      timeUniform: windTimeUniform,
      boughSwayAmp: 0.135,
      clusterFlutterAmp: 0.048,
      tipFlutterAmp: 0.022,
      enableSSS: true,
      wrapAmount: 0.68,
      translucencyStrength: 0.58,
      tintColor: "#fff0f7",
      innerOcclusionStrength: 0.13,
      nightUplight: {
        nightMixUniform,
        color: "#ffdfa8",
        strength: 1.35,
        maxHeight: 6.6,
        radius: 4.4,
      },
      cacheKeySuffix: "glb-v9-sculpted-blossoms-wind-sss",
    });

    const lMat = treeVarA.leaves.material.clone();
    lMat.side = THREE.DoubleSide;
    lMat.envMapIntensity = 0.74;
    applyBotanicalWindAndSSS(lMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      timeUniform: windTimeUniform,
      boughSwayAmp: 0.135,
      clusterFlutterAmp: 0.056,
      tipFlutterAmp: 0.028,
      enableSSS: true,
      wrapAmount: 0.58,
      translucencyStrength: 0.46,
      tintColor: "#dcf5ae",
      innerOcclusionStrength: 0.15,
      nightUplight: {
        nightMixUniform,
        color: "#ffe19e",
        strength: 0.98,
        maxHeight: 6.4,
        radius: 4.2,
      },
      cacheKeySuffix: "glb-v9-sculpted-leaves-wind-sss",
    });

    const pMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      emissive: new THREE.Color("#ffdfee"),
      emissiveIntensity: 0.2,
      roughness: 0.54,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.82,
    });

    const gMat = createNaturalGrassBladeMaterial(SUN_WORLD_DIRECTION, windTimeUniform);

    return {
      barkMat: bMat,
      treeCloudMat: clMat,
      treeCanopyMat: cMat,
      treeLeafMat: lMat,
      petalMat: pMat,
      grassBladeMat: gMat,
    };
  }, [treeVarA.wood.material, treeVarA.cloud.material, treeVarA.canopy.material, treeVarA.leaves.material, windTimeUniform, nightMixUniform]);

  useEffect(() => {
    barkMat.wireframe = wireframe;
    treeCloudMat.wireframe = wireframe;
    treeCanopyMat.wireframe = wireframe;
    treeLeafMat.wireframe = wireframe;
    petalMat.wireframe = wireframe;
    grassBladeMat.wireframe = wireframe;
  }, [barkMat, treeCloudMat, treeCanopyMat, treeLeafMat, petalMat, grassBladeMat, wireframe]);

  useEffect(() => {
    return () => {
      barkMat.dispose();
      treeCloudMat.dispose();
      treeCanopyMat.dispose();
      treeLeafMat.dispose();
      petalMat.dispose();
      grassBladeMat.dispose();
    };
  }, [barkMat, treeCloudMat, treeCanopyMat, treeLeafMat, petalMat, grassBladeMat]);

  const stepDepth = (STAIR_END_Z - STAIR_START_Z) / STAIR_COUNT;
  const stepDrop = Math.abs(LOWER_PLAZA_Y) / STAIR_COUNT;
  const stairRunZ = STAIR_END_Z - STAIR_START_Z;
  const stairSlopeLen = Math.hypot(stairRunZ, Math.abs(LOWER_PLAZA_Y));
  const stairSlopeAngle = Math.atan2(Math.abs(LOWER_PLAZA_Y), stairRunZ);
  const stairMidZ = (STAIR_START_Z + STAIR_END_Z) * 0.5;
  const stairMidFloorY = LOWER_PLAZA_Y * 0.5;

  const { balusters, bouquets, stairBouquets, grassObstacles, groundPetals, driftingPetals, geo } = useMemo(() => {
    const bList: [number, number, number][] = [];
    // Horizontal terrace balustrade balusters (z = STAIR_START_Z)
    [-1, 1].forEach((side) => {
      for (let bIdx = 0; bIdx < 18; bIdx++) {
        bList.push([side * (5.5 + bIdx * 1.2), 0.52, STAIR_START_Z]);
      }
      // Vertical classical balusters marching smoothly down BOTH sloped staircase balustrades (x = ±5.1)
      const stairBalusterCount = 13;
      for (let sb = 0; sb < stairBalusterCount; sb++) {
        const zPos = THREE.MathUtils.lerp(STAIR_START_Z + 0.72, STAIR_END_Z - 0.72, sb / (stairBalusterCount - 1));
        const t = (zPos - STAIR_START_Z) / stairRunZ;
        const floorY = -t * Math.abs(LOWER_PLAZA_Y);
        bList.push([side * 5.1, floorY + 0.54, zPos]);
      }
    });

    const bqList: FloralPlacement[] = [];
    const stairBqList: FloralPlacement[] = [];
    const grassObsList: MeadowGrassObstacle[] = [];

    // 1. 6 Royal Parterre Gardens with Cleanly Separated Rose Drifts & Hydrangea Drifts
    //    (each bed is partitioned into 4 distinct botanical quadrants: 2 pure Rose patches + 2 pure Hydrangea patches
    //     arranged in an alternating checkerboard so every flower type reads unmistakably at a glance!)
    const bedOffsets: [number, number, number][] = [
      // Lush central floral heart (5 tall layered hero clusters, cleanly offset from quadrant dividers)
      [-1.15, -0.58, 1.32],
      [1.02, -0.52, 1.32],
      [-0.65, 0.62, 1.28],
      [-0.68, -1.52, 1.24],
      [0.72, 1.38, 1.24],
      // Sweeping mid-tier drifts radiating outward into distinct Rose vs Hydrangea mounds (8 clusters)
      [-2.45, -1.25, 1.22],
      [-2.75, 0.45, 1.2],
      [-2.15, 1.48, 1.18],
      [2.35, -1.15, 1.22],
      [2.75, 0.48, 1.2],
      [2.1, 1.55, 1.18],
      [-1.55, -2.45, 1.16],
      [1.45, -2.35, 1.16],
      // Welcoming border & corner clusters framing the meadow margins (6 clusters)
      [-3.35, -2.35, 1.08],
      [3.3, -2.15, 1.08],
      [-3.25, 2.15, 1.06],
      [-1.18, 2.52, 1.14],
      [1.28, 2.48, 1.12],
      [3.2, 2.1, 1.06],
    ];
    PARTERRE_BEDS.forEach(([bx, bz], bedIdx) => {
      const flip = bedIdx % 2 === 0 ? 1 : -1;
      bedOffsets.forEach(([ox, oz, scale], k) => {
        const jx = Math.sin(bedIdx * 7.3 + k * 2.9) * 0.16;
        const jz = Math.cos(bedIdx * 5.1 + k * 3.7) * 0.15;
        let wx = bx + ox * flip + jx;
        let wz = bz + oz + jz;
        // Gently nudge away if a bush falls right on top of a parterre tree trunk collar
        for (const [tx, tz] of parterreTrees) {
          const dx = wx - tx;
          const dz = wz - tz;
          const dist = Math.hypot(dx, dz);
          if (dist < 1.15 && dist > 1e-4) {
            const push = (1.15 - dist) / dist;
            wx += dx * push;
            wz += dz * push;
          }
        }
        // Keep nudged bushes neatly inside the 8.8m x 7.6m inner lawn
        wx = THREE.MathUtils.clamp(wx, bx - 3.65, bx + 3.65);
        wz = THREE.MathUtils.clamp(wz, bz - 3.05, bz + 3.05);
        // Clean quadrant checkerboard per bed: 2 pure Rose drifts alternating with 2 pure Hydrangea drifts!
        const sameQuadSign = (ox >= 0) === (oz >= 0);
        const variant: "rose" | "hydrangea" =
          bedIdx % 2 === 0
            ? sameQuadSign
              ? "rose"
              : "hydrangea"
            : sameQuadSign
              ? "hydrangea"
              : "rose";
        // Anchor stems snugly inside the meadow turf (y = 0.288) so blooms rise cleanly above grass
        const yOff = 0.288 + scale * 0.31;
        bqList.push({
          x: wx,
          y: LOWER_PLAZA_Y + yOff,
          z: wz,
          s: scale,
          ry: bedIdx * 1.9 + k * 1.37,
          variant,
        });
        grassObsList.push({ x: wx, z: wz, radius: scale * 0.56 });
      });
    });

    // Clear 3D meadow grass blades cleanly around the 6 parterre tree root collars
    parterreTrees.forEach(([tx, tz]) => {
      grassObsList.push({ x: tx, z: tz, radius: 0.78 });
    });

    // 3. Sculptural Separated Pyramidal Wedding Rose/Peony Clusters along BOTH Sides of the Staircase
    //    (4 distinct mother-and-companion floral sculptures per side with clean marble step breathing space!)
    [-1, 1].forEach((side) => {
      const sidePhase = side < 0 ? 0.35 : 2.55;

      // Cluster 1: Grand Foot Sculpture wrapping front-inner base of Bottom Pedestal (z = 53.8, lower plaza)
      stairBqList.push(
        { x: side * 4.44, y: LOWER_PLAZA_Y + 0.02, z: STAIR_END_Z + 0.32, s: 0.98, ry: sidePhase + 0.4, variant: "stair-cascade" },
        { x: side * 3.74, y: LOWER_PLAZA_Y + 0.01, z: STAIR_END_Z + 0.46, s: 0.54, ry: sidePhase + 2.2, variant: "stair-cascade" },
      );

      // Cluster 2: Lower-Mid Stair Sculpture on Step 5 (leaves Steps 7 & 6 cleanly exposed as marble breathing space!)
      const s5Y = -5 * stepDrop;
      const s5Z = STAIR_START_Z + 5.5 * stepDepth;
      stairBqList.push(
        { x: side * 4.22, y: s5Y + 0.02, z: s5Z, s: 0.8, ry: sidePhase + 1.5, variant: "stair-cascade" },
        { x: side * 3.72, y: s5Y + 0.01, z: s5Z + 0.28, s: 0.45, ry: sidePhase + 3.4, variant: "stair-cascade" },
      );

      // Cluster 3: Upper-Mid Stair Sculpture on Step 2 (leaves Steps 4 & 3 cleanly exposed between Clusters 2 & 3!)
      const s2Y = -2 * stepDrop;
      const s2Z = STAIR_START_Z + 2.5 * stepDepth;
      stairBqList.push(
        { x: side * 4.22, y: s2Y + 0.02, z: s2Z, s: 0.84, ry: sidePhase + 2.8, variant: "stair-cascade" },
        { x: side * 3.72, y: s2Y + 0.01, z: s2Z + 0.28, s: 0.47, ry: sidePhase + 4.7, variant: "stair-cascade" },
      );

      // Cluster 4: Top Pedestal Foot Sculpture at Top Step 0 (leaves Step 1 exposed between Clusters 3 & 4!)
      const s0Z = STAIR_START_Z + 0.34;
      stairBqList.push(
        { x: side * 4.26, y: 0.02, z: s0Z, s: 0.88, ry: sidePhase + 4.1, variant: "stair-cascade" },
        { x: side * 3.72, y: 0.01, z: s0Z + 0.28, s: 0.48, ry: sidePhase + 0.9, variant: "stair-cascade" },
      );

      // Lush Indoor-Aisle Cloud Cushions (`aisle-cloud`) scaled proportionally to bridge the marble step pockets
      // smoothly between the tall rose/peony towers (flush on step via y = stepSurfaceY + s * 0.075, well inside x = ±4.99 balusters!)
      const cloudStepPockets: { step: number; zFrac: number; xOff: number; s: number; ryOff: number }[] = [
        // Pocket 1 (Steps 6–7 between Bottom Foot Cluster 1 & Lower-Mid Cluster 2)
        { step: 6, zFrac: 0.45, xOff: 4.1, s: 0.94, ryOff: 0.8 },
        { step: 7, zFrac: 0.38, xOff: 4.14, s: 0.84, ryOff: 2.6 },
        // Pocket 2 (Steps 3–4 between Lower-Mid Cluster 2 & Upper-Mid Cluster 3)
        { step: 4, zFrac: 0.48, xOff: 4.1, s: 0.92, ryOff: 1.7 },
        { step: 3, zFrac: 0.52, xOff: 4.12, s: 0.88, ryOff: 3.9 },
        // Pocket 3 (Step 1 between Upper-Mid Cluster 3 & Top Cluster 4)
        { step: 1, zFrac: 0.48, xOff: 4.12, s: 0.9, ryOff: 2.9 },
      ];
      cloudStepPockets.forEach((cp) => {
        const stepSurfaceY = -cp.step * stepDrop;
        stairBqList.push({
          x: side * cp.xOff,
          y: stepSurfaceY + cp.s * 0.075,
          z: STAIR_START_Z + (cp.step + cp.zFrac) * stepDepth,
          s: cp.s,
          ry: sidePhase + cp.ryOff,
          variant: "aisle-cloud",
        });
      });
    });

    // 4. Scattered Pink Peach Blossom Petals around each of the 14 tree bases (soil mound, rim, turf & marble plaza)
    const groundPetals: { x: number; y: number; z: number; ry: number; s: number; colIdx: number }[] = [];
    BLOSSOM_TREES.forEach(([tx, tz], tIdx) => {
      const inParterre = isTreeInParterreBed(tx, tz);
      const perTree = 48;
      for (let p = 0; p < perTree; p++) {
        const h1 = Math.sin(tIdx * 19.3 + p * 7.13) * 43758.5453;
        const r1 = h1 - Math.floor(h1);
        const h2 = Math.sin(tIdx * 31.7 + p * 11.41) * 43758.5453;
        const r2 = h2 - Math.floor(h2);
        const h3 = Math.sin(tIdx * 47.1 + p * 3.89) * 43758.5453;
        const r3 = h3 - Math.floor(h3);

        const ang = r1 * Math.PI * 2;
        // Dense soft pink petal halo near root flare (0.42m..1.9m) plus scattered outer petals up to 3.1m
        const dist = 0.42 + Math.pow(r2, 0.7) * 2.65;
        const resolved = resolveGardenPetalPlacement(
          tx + Math.cos(ang) * dist,
          tz + Math.sin(ang) * dist,
          tx,
          tz,
          inParterre,
        );
        groundPetals.push({
          x: resolved.x,
          y: resolved.y,
          z: resolved.z,
          ry: r3 * Math.PI * 2,
          s: 1.05 + r3 * 0.95,
          colIdx: (tIdx + p) % PETAL_COLORS.length,
        });
      }
    });

    // 5. Gentle Drifting / Falling Pink Peach Blossom Petals floating through the Royal Forecourt Garden
    const driftingPetals: {
      baseX: number;
      baseZ: number;
      maxH: number;
      speed: number;
      phase: number;
      swayAmp: number;
      swayFreq: number;
      spinSpeed: number;
      scale: number;
      colIdx: number;
    }[] = [];
    BLOSSOM_TREES.forEach(([tx, tz], tIdx) => {
      const perTree = 36;
      for (let p = 0; p < perTree; p++) {
        const h1 = Math.sin(tIdx * 23.1 + p * 13.7) * 43758.5453;
        const r1 = h1 - Math.floor(h1);
        const h2 = Math.sin(tIdx * 41.3 + p * 5.9) * 43758.5453;
        const r2 = h2 - Math.floor(h2);
        const h3 = Math.sin(tIdx * 59.9 + p * 9.3) * 43758.5453;
        const r3 = h3 - Math.floor(h3);

        const ang = r1 * Math.PI * 2;
        const rad = 0.5 + r2 * 4.2;
        driftingPetals.push({
          baseX: tx + Math.cos(ang) * rad,
          baseZ: tz + Math.sin(ang) * rad,
          maxH: 3.4 + r3 * 2.4,
          speed: 0.1 + r2 * 0.09,
          phase: r1,
          swayAmp: 0.55 + r3 * 0.85,
          swayFreq: 0.7 + r2 * 0.8,
          spinSpeed: 0.95 + r3 * 1.45,
          scale: 1.08 + r2 * 0.82,
          colIdx: (tIdx * 3 + p) % PETAL_COLORS.length,
        });
      }
    });

    return {
      balusters: bList,
      bouquets: bqList,
      stairBouquets: stairBqList,
      grassObstacles: grassObsList,
      groundPetals,
      driftingPetals,
      geo: {
        baluster: createClassicalBalusterGeometry(),
        newelUrn: createClassicalNewelUrnGeometry(),
        stairCheekWall: createStairCheekWallGeometry(),
        petal: createCurvedPeachPetalGeometry(),
        grassTuft: createMeadowGrassTuftGeometry(),
        planterCurb: createTreePlanterCurbGeometry(48),
        planterSoil: createTreePlanterSoilGeometry(36, 8),
        parterreSoil: createParterreTreeSoilMoundGeometry(28, 6),
      },
    };
  }, [parterreTrees, stairRunZ, stepDepth, stepDrop]);

  const meadowGrassData = useMemo(
    () =>
      generateParterreGrassInstances(
        PARTERRE_BEDS,
        LOWER_PLAZA_Y + 0.288,
        8.8,
        7.6,
        grassObstacles,
        qualityTier,
      ),
    [grassObstacles, qualityTier],
  );

  const planterGrassData = useMemo(
    () => generateTreePlanterGrassInstances(plazaPlanterTrees, LOWER_PLAZA_Y, qualityTier),
    [plazaPlanterTrees, qualityTier],
  );

  useEffect(() => {
    return () => {
      geo.baluster.dispose();
      geo.newelUrn.dispose();
      geo.stairCheekWall.dispose();
      geo.petal.dispose();
      geo.grassTuft.dispose();
      geo.planterCurb.dispose();
      geo.planterSoil.dispose();
      geo.parterreSoil.dispose();
    };
  }, [geo]);

  const syncTreeLodInstances = useMemo(() => {
    return (camPos: THREE.Vector3, lodThreshold: number) => {
      const lodDistSq = lodThreshold * lodThreshold;
      const updateVariant = (
        list: TreePlacementInstance[],
        w0: THREE.InstancedMesh | null,
        cl0: THREE.InstancedMesh | null,
        c0: THREE.InstancedMesh | null,
        l0: THREE.InstancedMesh | null,
        w1: THREE.InstancedMesh | null,
        cl1: THREE.InstancedMesh | null,
        c1: THREE.InstancedMesh | null,
        l1: THREE.InstancedMesh | null,
      ) => {
        if (!w0 || !cl0 || !c0 || !l0 || !w1 || !cl1 || !c1 || !l1) return;
        let n0 = 0;
        let n1 = 0;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          const d2 = item.pos.distanceToSquared(camPos);
          if (d2 < lodDistSq) {
            w0.setMatrixAt(n0, item.matrix);
            cl0.setMatrixAt(n0, item.matrix);
            c0.setMatrixAt(n0, item.matrix);
            l0.setMatrixAt(n0, item.matrix);
            cl0.setColorAt(n0, item.canopyTint);
            c0.setColorAt(n0, item.canopyTint);
            l0.setColorAt(n0, item.leafTint);
            n0++;
          } else {
            w1.setMatrixAt(n1, item.matrix);
            cl1.setMatrixAt(n1, item.matrix);
            c1.setMatrixAt(n1, item.matrix);
            l1.setMatrixAt(n1, item.matrix);
            cl1.setColorAt(n1, item.canopyTint);
            c1.setColorAt(n1, item.canopyTint);
            l1.setColorAt(n1, item.leafTint);
            n1++;
          }
        }
        w0.count = n0;
        cl0.count = n0;
        c0.count = n0;
        l0.count = n0;
        w1.count = n1;
        cl1.count = n1;
        c1.count = n1;
        l1.count = n1;
        [w0, cl0, c0, l0, w1, cl1, c1, l1].forEach((m) => {
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        });
      };

      updateVariant(
        treeListA,
        treeWoodA0Ref.current,
        treeCloudA0Ref.current,
        treeCanopyA0Ref.current,
        treeLeavesA0Ref.current,
        treeWoodA1Ref.current,
        treeCloudA1Ref.current,
        treeCanopyA1Ref.current,
        treeLeavesA1Ref.current,
      );
      updateVariant(
        treeListB,
        treeWoodB0Ref.current,
        treeCloudB0Ref.current,
        treeCanopyB0Ref.current,
        treeLeavesB0Ref.current,
        treeWoodB1Ref.current,
        treeCloudB1Ref.current,
        treeCanopyB1Ref.current,
        treeLeavesB1Ref.current,
      );
    };
  }, [treeListA, treeListB]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const tintColor = new THREE.Color();

    balusters.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      balusterInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    // Populate classical circular marble tree planters & recessed soil mounds for the 8 plaza trees
    plazaPlanterTrees.forEach(([tx, tz], idx) => {
      dummy.position.set(tx, LOWER_PLAZA_Y, tz);
      dummy.rotation.set(0, idx * 1.15, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      planterCurbInstRef.current?.setMatrixAt(idx, dummy.matrix);
      planterSoilInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    // Populate feathered root-collar soil mounds for the 6 trees nestled inside parterre meadow beds
    parterreTrees.forEach(([tx, tz], idx) => {
      dummy.position.set(tx, LOWER_PLAZA_Y, tz);
      dummy.rotation.set(0, idx * 1.4, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      parterreSoilInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    // Initial LOD0/LOD1 split from starting courtyard camera position so static shadows bake all 14 trees immediately
    syncTreeLodInstances(new THREE.Vector3(0, 1.0, 61.5), qualityTier === "high" ? 14 : 7);
    lastLodCamPosRef.current.set(Infinity, Infinity, Infinity);

    // Populate scattered fallen pink petals around all 14 tree bases (soil mound, coping rim, turf & marble plaza)
    if (groundPetalInstRef.current) {
      groundPetals.forEach((gp, idx) => {
        dummy.position.set(gp.x, LOWER_PLAZA_Y + gp.y, gp.z);
        dummy.rotation.set((idx % 3 - 1) * 0.06, gp.ry, ((idx + 1) % 3 - 1) * 0.06);
        dummy.scale.setScalar(gp.s);
        dummy.updateMatrix();
        groundPetalInstRef.current!.setMatrixAt(idx, dummy.matrix);
        tintColor.set(PETAL_COLORS[gp.colIdx]);
        groundPetalInstRef.current!.setColorAt(idx, tintColor);
      });
    }

    // Initialize drifting breeze petal colors
    if (driftingPetalInstRef.current) {
      driftingPetals.forEach((dp, idx) => {
        tintColor.set(PETAL_COLORS[dp.colIdx]);
        driftingPetalInstRef.current!.setColorAt(idx, tintColor);
      });
    }

    [
      balusterInstRef.current,
      planterCurbInstRef.current,
      planterSoilInstRef.current,
      parterreSoilInstRef.current,
      groundPetalInstRef.current,
      driftingPetalInstRef.current,
    ].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [
    balusters,
    plazaPlanterTrees,
    parterreTrees,
    groundPetals,
    driftingPetals,
    syncTreeLodInstances,
    qualityTier,
    treeVarA,
    treeVarB,
  ]);

  // Populate 3D flowing natural meadow grass instances across all 6 parterre beds
  useEffect(() => {
    const inst = meadowGrassInstRef.current;
    if (!inst) return;
    const mat4 = new THREE.Matrix4();
    const col = new THREE.Color();
    for (let i = 0; i < meadowGrassData.count; i++) {
      mat4.fromArray(meadowGrassData.matrices, i * 16);
      inst.setMatrixAt(i, mat4);
      col.setRGB(
        meadowGrassData.colors[i * 3],
        meadowGrassData.colors[i * 3 + 1],
        meadowGrassData.colors[i * 3 + 2],
      );
      inst.setColorAt(i, col);
    }
    inst.count = meadowGrassData.count;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [meadowGrassData]);

  // Populate low 3D green grass rings inside all 8 circular marble tree planters
  useEffect(() => {
    const inst = planterGrassInstRef.current;
    if (!inst) return;
    const mat4 = new THREE.Matrix4();
    const col = new THREE.Color();
    for (let i = 0; i < planterGrassData.count; i++) {
      mat4.fromArray(planterGrassData.matrices, i * 16);
      inst.setMatrixAt(i, mat4);
      col.setRGB(
        planterGrassData.colors[i * 3],
        planterGrassData.colors[i * 3 + 1],
        planterGrassData.colors[i * 3 + 2],
      );
      inst.setColorAt(i, col);
    }
    inst.count = planterGrassData.count;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [planterGrassData]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    windTimeUniform.value = t;

    const targetNight = useWeddingStore.getState().nightMode ? 1 : 0;
    const prevNm = nightMixUniform.value;
    if (Math.abs(targetNight - prevNm) > 0.0005) {
      let nextNm = prevNm + (targetNight - prevNm) * Math.min(1, delta * 2.4);
      if (Math.abs(targetNight - nextNm) < 0.001) nextNm = targetNight;
      nightMixUniform.value = nextNm;
    }

    // Update instanced LOD0/LOD1 partition when camera moves > 1.2m or quality tier changes
    const camPos = state.camera.position;
    if (
      lastLodTierRef.current !== qualityTier ||
      lastLodCamPosRef.current.distanceToSquared(camPos) > 1.44
    ) {
      lastLodCamPosRef.current.copy(camPos);
      lastLodTierRef.current = qualityTier;
      syncTreeLodInstances(camPos, qualityTier === "high" ? 14 : 7);
    }

    // Skip per-frame drifting petal matrix updates when the outdoor garden is hidden behind the palace walls
    if (driftingPetalInstRef.current && camPos.z > 22) {
      for (let idx = 0; idx < driftingPetals.length; idx++) {
        const dp = driftingPetals[idx];
        const cycle = (t * dp.speed + dp.phase) % 1;
        const y = LOWER_PLAZA_Y + 0.08 + (1 - cycle) * dp.maxH;
        const breezeDrift = cycle * 2.4;
        const swayX = Math.sin(t * dp.swayFreq + dp.phase * 12.0) * dp.swayAmp;
        const swayZ = Math.cos(t * dp.swayFreq * 0.8 + dp.phase * 9.0) * dp.swayAmp * 0.75;
        // Fade petal scale gently right at spawn (top) and landing (ground) for seamless looping
        const edgeFade = Math.min(1, cycle * 8, (1 - cycle) * 8);
        const s = Math.max(1e-4, dp.scale * edgeFade);

        dummyPetal.position.set(dp.baseX + breezeDrift + swayX, y, dp.baseZ + breezeDrift * 0.38 + swayZ);
        dummyPetal.rotation.set(
          Math.sin(t * dp.spinSpeed + dp.phase * 6.0) * 0.9,
          t * dp.spinSpeed * 0.7 + dp.phase * Math.PI * 2,
          Math.cos(t * dp.spinSpeed * 0.85 + dp.phase * 4.0) * 0.85,
        );
        dummyPetal.scale.setScalar(s);
        dummyPetal.updateMatrix();
        driftingPetalInstRef.current.setMatrixAt(idx, dummyPetal.matrix);
      }
      driftingPetalInstRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* PBR Lit Garden Flower Beds (grounded by ContactShadowsRig AO pools -> skip expensive shadow pass) */}
      <LushFloralBatch items={bouquets} wireframe={wireframe} withFairyLights castShadows={false} />

      {/* Ultra-Lush Pastel Wedding Floral Cascades on Both Sides of the Grand 8-Step Marble Staircase */}
      <LushFloralBatch
        items={stairBouquets}
        wireframe={wireframe}
        withFairyLights
        fairyLightOpacity={0.32}
        castShadows={false}
      />

      {/* Animated Multi-Color 3D Butterflies fluttering gracefully around all 6 Parterre Rose Gardens */}
      <GardenButterflies
        beds={PARTERRE_BEDS}
        baseY={LOWER_PLAZA_Y + 0.288}
        qualityTier={qualityTier}
        wireframe={wireframe}
      />

      {/* 3D Natural Wild Meadow Grass Blades (15-22cm, GPU breeze & backlit sunlight) across all 6 Parterre Beds */}
      <instancedMesh
        key={`meadow-grass-${meadowGrassData.count}`}
        ref={meadowGrassInstRef}
        args={[geo.grassTuft, grassBladeMat, meadowGrassData.count]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* Low 3D Green Grass Rings (7-13cm, shared wind & backlit sunlight) framing the 8 Circular Marble Tree Planters */}
      <instancedMesh
        key={`planter-grass-${planterGrassData.count}`}
        ref={planterGrassInstRef}
        args={[geo.grassTuft, grassBladeMat, planterGrassData.count]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* LOD0: Hybrid AAA Full-Bloom Sakura Trees (Wood + Volumetric Cloud cast full canopy shadow; 65K flower petals skip shadow pass) */}
      <instancedMesh ref={treeWoodA0Ref} args={[treeVarA.wood.geometry, barkMat, treeListA.length]} frustumCulled={false} castShadow receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeCloudA0Ref} args={[treeVarA.cloud.geometry, treeCloudMat, treeListA.length]} frustumCulled={false} castShadow receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeCanopyA0Ref} args={[treeVarA.canopy.geometry, treeCanopyMat, treeListA.length]} frustumCulled={false} receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeLeavesA0Ref} args={[treeVarA.leaves.geometry, treeLeafMat, treeListA.length]} frustumCulled={false} receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeWoodB0Ref} args={[treeVarB.wood.geometry, barkMat, treeListB.length]} frustumCulled={false} castShadow receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeCloudB0Ref} args={[treeVarB.cloud.geometry, treeCloudMat, treeListB.length]} frustumCulled={false} castShadow receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeCanopyB0Ref} args={[treeVarB.canopy.geometry, treeCanopyMat, treeListB.length]} frustumCulled={false} receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeLeavesB0Ref} args={[treeVarB.leaves.geometry, treeLeafMat, treeListB.length]} frustumCulled={false} receiveShadow raycast={NOOP_RAYCAST} />

      {/* LOD1: Distance & Mobile Optimized Hybrid Full-Bloom Sakura Trees (Seamless Lush Silhouette & Wind Sync) */}
      <instancedMesh ref={treeWoodA1Ref} args={[treeVarA.woodLod1.geometry, barkMat, treeListA.length]} frustumCulled={false} castShadow receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeCloudA1Ref} args={[treeVarA.cloudLod1.geometry, treeCloudMat, treeListA.length]} frustumCulled={false} castShadow receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeCanopyA1Ref} args={[treeVarA.canopyLod1.geometry, treeCanopyMat, treeListA.length]} frustumCulled={false} receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeLeavesA1Ref} args={[treeVarA.leavesLod1.geometry, treeLeafMat, treeListA.length]} frustumCulled={false} receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeWoodB1Ref} args={[treeVarB.woodLod1.geometry, barkMat, treeListB.length]} frustumCulled={false} castShadow receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeCloudB1Ref} args={[treeVarB.cloudLod1.geometry, treeCloudMat, treeListB.length]} frustumCulled={false} castShadow receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeCanopyB1Ref} args={[treeVarB.canopyLod1.geometry, treeCanopyMat, treeListB.length]} frustumCulled={false} receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={treeLeavesB1Ref} args={[treeVarB.leavesLod1.geometry, treeLeafMat, treeListB.length]} frustumCulled={false} receiveShadow raycast={NOOP_RAYCAST} />

      {/* Soft Night-Mode Base Uplights beneath all 14 Courtyard Sakura Trees */}
      <NightUplightBatch
        items={gardenTreeUplights}
        wireframe={wireframe}
        beamColor="#ffdc9a"
        beamOpacity={0.48}
        haloOpacity={0.95}
      />

      {/* Classical Molded Carrara Marble Tree Planter Curbs & Loamy Soil Mounds (8 Plaza Trees + 6 Parterre Tree Collars) */}
      <instancedMesh
        ref={planterCurbInstRef}
        args={[geo.planterCurb, undefined, plazaPlanterTrees.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          normalScale={[0.32, 0.32]}
          roughnessMap={carraraRoughnessMap}
          aoMap={carraraAoMap}
          aoMapIntensity={0.65}
          color="#f4f0e9"
          roughness={0.95}
          envMapIntensity={0.85}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={planterSoilInstRef}
        args={[geo.planterSoil, undefined, plazaPlanterTrees.length]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={gardenSoilPBR.map}
          normalMap={gardenSoilPBR.normalMap}
          normalScale={[0.9, 0.9]}
          roughnessMap={gardenSoilPBR.roughnessMap}
          aoMap={gardenSoilPBR.aoMap}
          aoMapIntensity={0.75}
          vertexColors
          color="#ffffff"
          roughness={0.98}
          metalness={0.0}
          envMapIntensity={0.42}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={parterreSoilInstRef}
        args={[geo.parterreSoil, undefined, parterreTrees.length]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={gardenSoilPBR.map}
          normalMap={gardenSoilPBR.normalMap}
          normalScale={[0.85, 0.85]}
          roughnessMap={gardenSoilPBR.roughnessMap}
          aoMap={gardenSoilPBR.aoMap}
          aoMapIntensity={0.75}
          vertexColors
          color="#ffffff"
          roughness={0.98}
          metalness={0.0}
          envMapIntensity={0.42}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Scattered Fallen Pink Peach Blossom Petals around all 14 Tree Bases */}
      <instancedMesh
        ref={groundPetalInstRef}
        args={[geo.petal, petalMat, groundPetals.length]}
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* Gentle Breeze-Drifting Pink Peach Blossom Petals Falling Across the Forecourt Garden */}
      <instancedMesh
        ref={driftingPetalInstRef}
        args={[geo.petal, petalMat, driftingPetals.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />

      <instancedMesh
        ref={balusterInstRef}
        args={[geo.baluster, undefined, balusters.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          normalScale={[0.25, 0.25]}
          color="#f3eee6"
          roughness={0.34}
          wireframe={wireframe}
        />
      </instancedMesh>

      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 15.9, 0.92, STAIR_START_Z]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[21.8, 0.14, 0.36]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              normalScale={[0.3, 0.3]}
              roughnessMap={carraraRoughnessMap}
              color="#f4efe8"
              roughness={1.0}
              wireframe={wireframe}
            />
          </mesh>
          <mesh position={[side * 15.9, 0.12, STAIR_START_Z]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[21.8, 0.24, 0.42]} />
            <meshStandardMaterial color="#f1ede6" roughness={0.36} wireframe={wireframe} />
          </mesh>
          <mesh
            position={[side * 15.9, LOWER_PLAZA_Y / 2, STAIR_START_Z + 0.18]}
            castShadow
            receiveShadow
            raycast={NOOP_RAYCAST}
          >
            <boxGeometry args={[21.8, Math.abs(LOWER_PLAZA_Y), 0.36]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              normalMap={carraraNormalMap}
              normalScale={[0.32, 0.32]}
              roughnessMap={carraraRoughnessMap}
              color="#ebeef2"
              roughness={1.05}
              wireframe={wireframe}
            />
          </mesh>
        </group>
      ))}

      {/* Grand 8-Step Royal Calacatta Marble Staircase */}
      <group>
        {Array.from({ length: STAIR_COUNT }).map((_, sIdx) => {
          const zCenter = STAIR_START_Z + (sIdx + 0.5) * stepDepth;
          const stepTopY = -(sIdx + 1) * stepDrop;
          const boxH = Math.abs(LOWER_PLAZA_Y) - sIdx * stepDrop;
          return (
            <group key={sIdx}>
              <mesh position={[0, LOWER_PLAZA_Y + boxH / 2, zCenter]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                <boxGeometry args={[9.6, boxH, stepDepth + 0.04]} />
                <meshStandardMaterial
                  map={carraraMarbleMap}
                  normalMap={carraraNormalMap}
                  normalScale={[0.32, 0.32]}
                  roughnessMap={carraraRoughnessMap}
                  aoMap={carraraAoMap}
                  aoMapIntensity={0.6}
                  color="#f5f8fc"
                  roughness={0.95}
                  wireframe={wireframe}
                />
              </mesh>
              <mesh
                position={[0, stepTopY + 0.012, zCenter]}
                rotation-x={-Math.PI / 2}
                receiveShadow
                raycast={NOOP_RAYCAST}
              >
                <planeGeometry args={[5.4, stepDepth + 0.02]} />
                <meshStandardMaterial
                  map={pleatedSilkMap}
                  normalMap={pleatedSilkNormalMap}
                  normalScale={[0.35, 0.35]}
                  color="#edf4fb"
                  roughness={0.58}
                  wireframe={wireframe}
                />
              </mesh>
              {[-2.72, 2.72].map((rx, rIdx) => (
                <mesh
                  key={rIdx}
                  position={[rx, stepTopY + 0.016, zCenter]}
                  rotation-x={-Math.PI / 2}
                  receiveShadow
                  raycast={NOOP_RAYCAST}
                >
                  <planeGeometry args={[0.12, stepDepth + 0.02]} />
                  <meshStandardMaterial
                    color="#dfc07a"
                    metalness={0.95}
                    roughness={0.92}
                    roughnessMap={metalRoughnessMap}
                    normalMap={metalNormalMap}
                    envMapIntensity={1.35}
                  />
                </mesh>
              ))}
            </group>
          );
        })}

        {/* Symmetric Royal Neoclassical Marble Staircase Balustrades & 4 Molded Newel Pedestals with Classical Stone Urns */}
        {[-1, 1].map((side) => {
          const sideX = side * 5.1;
          const postSpecs = [
            { key: "top", z: STAIR_START_Z, baseY: 0 },
            { key: "bottom", z: STAIR_END_Z, baseY: LOWER_PLAZA_Y },
          ];
          return (
            <group key={side}>
              {/* 1. Solid Sloped Carrara Marble Closed Stringer / Cheek Wall (zero gaps under railing) */}
              <mesh
                geometry={geo.stairCheekWall}
                position={[sideX, 0, 0]}
                castShadow
                receiveShadow
                raycast={NOOP_RAYCAST}
              >
                <meshStandardMaterial
                  map={carraraMarbleMap}
                  normalMap={carraraNormalMap}
                  normalScale={[0.32, 0.32]}
                  roughnessMap={carraraRoughnessMap}
                  aoMap={carraraAoMap}
                  aoMapIntensity={0.55}
                  color="#eceef2"
                  roughness={1.0}
                  wireframe={wireframe}
                />
              </mesh>

              {/* 2. Sloped Molded Bottom Curb Rail supporting the 13 Classical Vertical Balusters */}
              <group position={[sideX, stairMidFloorY + 0.14, stairMidZ]} rotation-x={stairSlopeAngle}>
                <mesh castShadow receiveShadow raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[0.44, 0.22, stairSlopeLen]} />
                  <meshStandardMaterial
                    map={carraraMarbleMap}
                    normalMap={carraraNormalMap}
                    normalScale={[0.3, 0.3]}
                    roughnessMap={carraraRoughnessMap}
                    color="#f2ede6"
                    roughness={0.95}
                    wireframe={wireframe}
                  />
                </mesh>
                <mesh position={[0, 0.11, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[0.48, 0.055, stairSlopeLen]} />
                  <meshStandardMaterial color="#f5f1ea" roughness={0.42} wireframe={wireframe} />
                </mesh>
              </group>

              {/* 3. Sloped Molded Classical Top Handrail seamlessly joining Terrace Rail to Bottom Newel Post */}
              <group position={[sideX, stairMidFloorY + 0.92, stairMidZ]} rotation-x={stairSlopeAngle}>
                <mesh castShadow receiveShadow raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[0.4, 0.14, stairSlopeLen]} />
                  <meshStandardMaterial
                    map={carraraMarbleMap}
                    normalMap={carraraNormalMap}
                    normalScale={[0.3, 0.3]}
                    roughnessMap={carraraRoughnessMap}
                    color="#f5f0e9"
                    roughness={0.92}
                    wireframe={wireframe}
                  />
                </mesh>
                <mesh position={[0, -0.09, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[0.3, 0.05, stairSlopeLen]} />
                  <meshStandardMaterial color="#efeae2" roughness={0.44} wireframe={wireframe} />
                </mesh>
                <mesh position={[0, 0.08, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[0.44, 0.048, stairSlopeLen]} />
                  <meshStandardMaterial color="#f8f4ee" roughness={0.38} wireframe={wireframe} />
                </mesh>
              </group>

              {/* 4. Top & Bottom Classical Molded Newel Pedestals crowned with Sculpted Stone Urns */}
              {postSpecs.map((post) => (
                <group key={post.key} position={[sideX, post.baseY, post.z]}>
                  {/* Base Plinth */}
                  <mesh position={[0, 0.08, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                    <boxGeometry args={[1.12, 0.16, 1.12]} />
                    <meshStandardMaterial
                      map={carraraMarbleMap}
                      normalMap={carraraNormalMap}
                      normalScale={[0.28, 0.28]}
                      roughnessMap={carraraRoughnessMap}
                      color="#f1ece4"
                      roughness={0.96}
                      wireframe={wireframe}
                    />
                  </mesh>
                  {/* Lower Plinth Molding */}
                  <mesh position={[0, 0.19, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                    <boxGeometry args={[1.02, 0.08, 1.02]} />
                    <meshStandardMaterial color="#f4efe8" roughness={0.46} wireframe={wireframe} />
                  </mesh>
                  {/* Pedestal Dado Shaft */}
                  <mesh position={[0, 0.58, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                    <boxGeometry args={[0.9, 0.72, 0.9]} />
                    <meshStandardMaterial
                      map={carraraMarbleMap}
                      normalMap={carraraNormalMap}
                      normalScale={[0.3, 0.3]}
                      roughnessMap={carraraRoughnessMap}
                      aoMap={carraraAoMap}
                      aoMapIntensity={0.5}
                      color="#f5f0e8"
                      roughness={0.95}
                      wireframe={wireframe}
                    />
                  </mesh>
                  {/* Necking Collar */}
                  <mesh position={[0, 0.97, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                    <boxGeometry args={[1.0, 0.08, 1.0]} />
                    <meshStandardMaterial color="#f3eee6" roughness={0.44} wireframe={wireframe} />
                  </mesh>
                  {/* Cornice Cap Slab */}
                  <mesh position={[0, 1.07, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
                    <boxGeometry args={[1.14, 0.12, 1.14]} />
                    <meshStandardMaterial
                      map={carraraMarbleMap}
                      normalMap={carraraNormalMap}
                      normalScale={[0.28, 0.28]}
                      roughnessMap={carraraRoughnessMap}
                      color="#f7f3ec"
                      roughness={0.88}
                      wireframe={wireframe}
                    />
                  </mesh>
                  {/* Classical Sculpted Carrara Marble Urn Finial */}
                  <mesh
                    geometry={geo.newelUrn}
                    position={[0, 1.13, 0]}
                    castShadow
                    receiveShadow
                    raycast={NOOP_RAYCAST}
                  >
                    <meshStandardMaterial
                      map={carraraMarbleMap}
                      normalMap={carraraNormalMap}
                      normalScale={[0.26, 0.26]}
                      roughnessMap={carraraRoughnessMap}
                      aoMap={carraraAoMap}
                      aoMapIntensity={0.5}
                      color="#f7f4ee"
                      roughness={0.72}
                      metalness={0.02}
                      wireframe={wireframe}
                    />
                  </mesh>
                </group>
              ))}
            </group>
          );
        })}
      </group>

      {/* Lower Royal Courtyard Plaza & 3-Tier Marble Water Fountain */}
      <group position={[0, LOWER_PLAZA_Y, 0]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0, 71.0]} receiveShadow raycast={NOOP_RAYCAST}>
          <planeGeometry args={[78, 54]} />
          <meshStandardMaterial
            map={carraraMarbleMap}
            normalMap={carraraNormalMap}
            normalScale={[0.42, 0.42]}
            roughnessMap={carraraRoughnessMap}
            aoMap={carraraAoMap}
            aoMapIntensity={0.7}
            color="#eef3f8"
            roughness={1.05}
            envMapIntensity={0.88}
            wireframe={wireframe}
          />
        </mesh>

        <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 68.0]} receiveShadow raycast={NOOP_RAYCAST}>
          <planeGeometry args={[9.6, 36]} />
          <meshStandardMaterial
            map={carraraTileRunnerMap}
            normalMap={carraraRunnerNormalMap}
            normalScale={[0.25, 0.25]}
            roughnessMap={carraraRunnerRoughnessMap}
            color="#f4f8fc"
            roughness={0.85}
            envMapIntensity={1.05}
            wireframe={wireframe}
          />
        </mesh>

        {/* Sculpted Pure-White European Classical 3-Tier Fountain with 3-Layer Jets & Night Multicolor Uplights */}
        <EuropeanRoyalFountain position={[0, 0, 68.5]} wireframe={wireframe} qualityTier={qualityTier} />

        {PARTERRE_BEDS.map(([bx, bz], bIdx) => (
          <group key={bIdx} position={[bx, 0, bz]}>
            <mesh position={[0, 0.14, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <boxGeometry args={[9.4, 0.28, 8.2]} />
              <meshStandardMaterial
                map={carraraMarbleMap}
                normalMap={carraraNormalMap}
                normalScale={[0.3, 0.3]}
                roughnessMap={carraraRoughnessMap}
                color="#f3efe8"
                roughness={1.0}
                wireframe={wireframe}
              />
            </mesh>
            <mesh position={[0, 0.288, 0]} rotation-x={-Math.PI / 2} receiveShadow raycast={NOOP_RAYCAST}>
              <planeGeometry args={[8.8, 7.6]} />
              <meshStandardMaterial
                map={meadowTurfPBR.map}
                normalMap={meadowTurfPBR.normalMap}
                normalScale={[0.85, 0.85]}
                roughnessMap={meadowTurfPBR.roughnessMap}
                aoMap={meadowTurfPBR.aoMap}
                aoMapIntensity={0.75}
                color="#ffffff"
                roughness={0.96}
                metalness={0.0}
                envMapIntensity={0.55}
                wireframe={wireframe}
              />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
