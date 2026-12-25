"use client";

import { useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import {
  MODEL_ASSETS,
  TIER0_GARDEN_MODEL_URLS,
  TIER1_ENTRANCE_MODEL_URLS,
  TIER2_BANQUET_MODEL_URLS,
  TIER3_AISLE_MODEL_URLS,
  TIER4_STAGE_MODEL_URLS,
} from "@/world/modelAssets";

const TREE_A_GLB = MODEL_ASSETS.TREE_A;
const TREE_B_GLB = MODEL_ASSETS.TREE_B;
const CLUMP_A_GLB = MODEL_ASSETS.CLUMP_A;
const CLUMP_B_GLB = MODEL_ASSETS.CLUMP_B;
const FRENCH_ROSE_GLB = MODEL_ASSETS.FRENCH_ROSE;
const AISLE_CLOUD_GLB = MODEL_ASSETS.AISLE_CLOUD;
const AISLE_CROWN_GLB = MODEL_ASSETS.AISLE_CROWN;
const STAIR_CASCADE_GLB = MODEL_ASSETS.STAIR_CASCADE;
const CEILING_CLOUD_GLB = MODEL_ASSETS.CEILING_CLOUD;
const TABLE_CENTERPIECE_GLB = MODEL_ASSETS.TABLE_CENTERPIECE;
const STAGE_WISTERIA_TREE_GLB = MODEL_ASSETS.STAGE_WISTERIA_TREE;
const WISHING_TREE_GLB = MODEL_ASSETS.WISHING_TREE;

export interface ExtractedGLBMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

export interface TreeGLBAsset {
  wood: ExtractedGLBMesh;
  cloud: ExtractedGLBMesh;
  canopy: ExtractedGLBMesh;
  leaves: ExtractedGLBMesh;
  woodLod1: ExtractedGLBMesh;
  cloudLod1: ExtractedGLBMesh;
  canopyLod1: ExtractedGLBMesh;
  leavesLod1: ExtractedGLBMesh;
}

export interface FloralClumpGLBAsset {
  stems: ExtractedGLBMesh;
  roses: ExtractedGLBMesh;
  leaves: ExtractedGLBMesh;
}

export interface CeilingCloudGLBAsset {
  roses: ExtractedGLBMesh;
  leaves: ExtractedGLBMesh;
  garlands: ExtractedGLBMesh;
}

export interface TableCenterpieceGLBAsset {
  whiteRoses: ExtractedGLBMesh;
  ivyLeaves: ExtractedGLBMesh;
  goldLeaves: ExtractedGLBMesh;
  vaseStems: ExtractedGLBMesh;
}

export interface WishingCardAnchor {
  pos: [number, number, number];
  rotY: number;
}

export interface StageTreeGLBAsset {
  wood: ExtractedGLBMesh;
  cloud: ExtractedGLBMesh;
  canopy: ExtractedGLBMesh;
  leaves: ExtractedGLBMesh;
  cardAnchors?: WishingCardAnchor[];
}

function extractNamedMesh(root: THREE.Object3D, meshName: string): ExtractedGLBMesh {
  let found: THREE.Mesh | null = null;
  root.traverse((obj) => {
    if (
      !found &&
      (obj as THREE.Mesh).isMesh &&
      (obj.name === meshName || obj.parent?.name === meshName)
    ) {
      found = obj as THREE.Mesh;
    }
  });
  if (!found) {
    throw new Error(`[useBotanicalGLB] Mesh "${meshName}" not found in GLB asset.`);
  }
  const mesh: THREE.Mesh = found;
  const geo = mesh.geometry;
  if (!geo.boundingSphere) {
    geo.computeBoundingSphere();
  }
  const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
  // Cap anisotropy at 4 to keep oblique petals/bark sharp while halving texture fetch bandwidth on mobile/iGPU
  [mat.map, mat.normalMap, mat.roughnessMap, mat.aoMap].forEach((tex) => {
    if (tex) {
      tex.anisotropy = 4;
    }
  });
  return { geometry: geo, material: mat };
}

/**
 * Loads the two distinct ultra-realistic 3D Cherry/Peach Blossom Tree `.glb` models
 * (1K `sakura_bark` PBR + sculpted individual 3D 5-petal/double blossoms & stamens + 3D spring leaves, LOD0 & LOD1).
 */
export function useBotanicalTreeGLBs(): {
  treeA: TreeGLBAsset;
  treeB: TreeGLBAsset;
} {
  const gltfA = useGLTF(TREE_A_GLB);
  const gltfB = useGLTF(TREE_B_GLB);

  return useMemo(
    () => ({
      treeA: {
        wood: extractNamedMesh(gltfA.scene, "Wood"),
        cloud: extractNamedMesh(gltfA.scene, "Cloud"),
        canopy: extractNamedMesh(gltfA.scene, "Canopy"),
        leaves: extractNamedMesh(gltfA.scene, "Leaves"),
        woodLod1: extractNamedMesh(gltfA.scene, "WoodLOD1"),
        cloudLod1: extractNamedMesh(gltfA.scene, "CloudLOD1"),
        canopyLod1: extractNamedMesh(gltfA.scene, "CanopyLOD1"),
        leavesLod1: extractNamedMesh(gltfA.scene, "LeavesLOD1"),
      },
      treeB: {
        wood: extractNamedMesh(gltfB.scene, "Wood"),
        cloud: extractNamedMesh(gltfB.scene, "Cloud"),
        canopy: extractNamedMesh(gltfB.scene, "Canopy"),
        leaves: extractNamedMesh(gltfB.scene, "Leaves"),
        woodLod1: extractNamedMesh(gltfB.scene, "WoodLOD1"),
        cloudLod1: extractNamedMesh(gltfB.scene, "CloudLOD1"),
        canopyLod1: extractNamedMesh(gltfB.scene, "CanopyLOD1"),
        leavesLod1: extractNamedMesh(gltfB.scene, "LeavesLOD1"),
      },
    }),
    [gltfA.scene, gltfB.scene],
  );
}

/**
 * Loads the photorealistic 3D David Austin Rose + Sky-Blue Hydrangea + Gypsophila flower clump
 * `.glb` models (with embedded macro PBR atlases).
 */
export function useBotanicalFloralGLBs(): {
  clumpA: FloralClumpGLBAsset;
  clumpB: FloralClumpGLBAsset;
  frenchRose: FloralClumpGLBAsset;
  aisleCloud: FloralClumpGLBAsset;
  aisleCrown: FloralClumpGLBAsset;
  stairCascade: FloralClumpGLBAsset;
} {
  const gltfClumpA = useGLTF(CLUMP_A_GLB);
  const gltfClumpB = useGLTF(CLUMP_B_GLB);
  const gltfFrenchRose = useGLTF(FRENCH_ROSE_GLB);
  const gltfAisleCloud = useGLTF(AISLE_CLOUD_GLB);
  const gltfAisleCrown = useGLTF(AISLE_CROWN_GLB);
  const gltfStairCascade = useGLTF(STAIR_CASCADE_GLB);

  return useMemo(
    () => ({
      clumpA: {
        stems: extractNamedMesh(gltfClumpA.scene, "Stems"),
        roses: extractNamedMesh(gltfClumpA.scene, "Roses"),
        leaves: extractNamedMesh(gltfClumpA.scene, "Leaves"),
      },
      clumpB: {
        stems: extractNamedMesh(gltfClumpB.scene, "Stems"),
        roses: extractNamedMesh(gltfClumpB.scene, "Roses"),
        leaves: extractNamedMesh(gltfClumpB.scene, "Leaves"),
      },
      frenchRose: {
        stems: extractNamedMesh(gltfFrenchRose.scene, "Stems"),
        roses: extractNamedMesh(gltfFrenchRose.scene, "Roses"),
        leaves: extractNamedMesh(gltfFrenchRose.scene, "Leaves"),
      },
      aisleCloud: {
        stems: extractNamedMesh(gltfAisleCloud.scene, "Stems"),
        roses: extractNamedMesh(gltfAisleCloud.scene, "Roses"),
        leaves: extractNamedMesh(gltfAisleCloud.scene, "Leaves"),
      },
      aisleCrown: {
        stems: extractNamedMesh(gltfAisleCrown.scene, "Stems"),
        roses: extractNamedMesh(gltfAisleCrown.scene, "Roses"),
        leaves: extractNamedMesh(gltfAisleCrown.scene, "Leaves"),
      },
      stairCascade: {
        stems: extractNamedMesh(gltfStairCascade.scene, "Stems"),
        roses: extractNamedMesh(gltfStairCascade.scene, "Roses"),
        leaves: extractNamedMesh(gltfStairCascade.scene, "Leaves"),
      },
    }),
    [
      gltfClumpA.scene,
      gltfClumpB.scene,
      gltfFrenchRose.scene,
      gltfAisleCloud.scene,
      gltfAisleCrown.scene,
      gltfStairCascade.scene,
    ],
  );
}

/**
 * Loads the suspended indoor ballroom ceiling floral cloud `.glb` model independently
 * so outdoor Tier 0 garden rendering never blocks waiting for indoor ceiling clouds.
 */
export function useCeilingCloudGLB(): CeilingCloudGLBAsset {
  const gltfCloud = useGLTF(CEILING_CLOUD_GLB);

  return useMemo(
    () => ({
      roses: extractNamedMesh(gltfCloud.scene, "CloudRoses"),
      leaves: extractNamedMesh(gltfCloud.scene, "CloudLeaves"),
      garlands: extractNamedMesh(gltfCloud.scene, "CloudGarlands"),
    }),
    [gltfCloud.scene],
  );
}

/**
 * Loads the luxury white-ivory rose, baby's breath, cascading ivy & gold-leaf
 * banquet table centerpiece `.glb` (with embedded PBR textures & internal vase stems).
 */
export function useTableCenterpieceGLB(): TableCenterpieceGLBAsset {
  const gltf = useGLTF(TABLE_CENTERPIECE_GLB);

  return useMemo(
    () => ({
      whiteRoses: extractNamedMesh(gltf.scene, "WhiteRoses"),
      ivyLeaves: extractNamedMesh(gltf.scene, "IvyLeaves"),
      goldLeaves: extractNamedMesh(gltf.scene, "GoldLeaves"),
      vaseStems: extractNamedMesh(gltf.scene, "VaseStems"),
    }),
    [gltf.scene],
  );
}

/**
 * Loads the photorealistic bleached-wood Stage Corner Wisteria/Blossom Tree
 * and Right-Wing 3D Wishing Tree `.glb` models (with embedded 1K PBR bark,
 * macro blossom/hydrangea/wisteria atlas, and sculpted 3D flowers & leaves).
 */
export function useStageTreeGLBs(): {
  wisteriaTree: StageTreeGLBAsset;
  wishingTree: StageTreeGLBAsset;
} {
  const gltfWisteria = useGLTF(STAGE_WISTERIA_TREE_GLB);
  const gltfWishing = useGLTF(WISHING_TREE_GLB);

  return useMemo(() => {
    const rawAnchors = gltfWishing.scene.userData?.cardAnchors;
    const cardAnchors = Array.isArray(rawAnchors) ? (rawAnchors as WishingCardAnchor[]) : undefined;

    return {
      wisteriaTree: {
        wood: extractNamedMesh(gltfWisteria.scene, "Wood"),
        cloud: extractNamedMesh(gltfWisteria.scene, "Cloud"),
        canopy: extractNamedMesh(gltfWisteria.scene, "Canopy"),
        leaves: extractNamedMesh(gltfWisteria.scene, "Leaves"),
      },
      wishingTree: {
        wood: extractNamedMesh(gltfWishing.scene, "Wood"),
        cloud: extractNamedMesh(gltfWishing.scene, "Cloud"),
        canopy: extractNamedMesh(gltfWishing.scene, "Canopy"),
        leaves: extractNamedMesh(gltfWishing.scene, "Leaves"),
        cardAnchors,
      },
    };
  }, [gltfWisteria.scene, gltfWishing.scene]);
}

const preloadedTiers = new Set<number>();

/**
 * Staged, non-competing GLB preloader:
 * Preloads only the 3D models belonging to the requested tier so initial page load
 * prioritizes the outdoor garden (Tier 0) instead of downloading all 37MB simultaneously.
 */
export function preloadTierModels(tier: 0 | 1 | 2 | 3 | 4): void {
  if (typeof window === "undefined" || preloadedTiers.has(tier)) return;
  preloadedTiers.add(tier);

  const tierMap: Record<number, readonly string[]> = {
    0: TIER0_GARDEN_MODEL_URLS,
    1: TIER1_ENTRANCE_MODEL_URLS,
    2: TIER2_BANQUET_MODEL_URLS,
    3: TIER3_AISLE_MODEL_URLS,
    4: TIER4_STAGE_MODEL_URLS,
  };
  const urls = tierMap[tier] ?? [];
  urls.forEach((url) => {
    useGLTF.preload(url);
  });
}
