"use client";

import { useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";

const TREE_A_GLB = "/models/blossom-tree-a.glb?v=11";
const TREE_B_GLB = "/models/blossom-tree-b.glb?v=11";
const CLUMP_A_GLB = "/models/floral-clump-a.glb?v=12";
const CLUMP_B_GLB = "/models/floral-clump-b.glb?v=12";
const CEILING_CLOUD_GLB = "/models/ceiling-floral-cloud.glb?v=10";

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
  // Boost anisotropy on embedded PBR textures for razor-sharp oblique petals, veins, and bark
  [mat.map, mat.normalMap, mat.roughnessMap, mat.aoMap].forEach((tex) => {
    if (tex) {
      tex.anisotropy = 8;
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
 * and suspended ceiling floral cloud `.glb` models (with embedded macro PBR atlases).
 */
export function useBotanicalFloralGLBs(): {
  clumpA: FloralClumpGLBAsset;
  clumpB: FloralClumpGLBAsset;
  ceilingCloud: CeilingCloudGLBAsset;
} {
  const gltfClumpA = useGLTF(CLUMP_A_GLB);
  const gltfClumpB = useGLTF(CLUMP_B_GLB);
  const gltfCloud = useGLTF(CEILING_CLOUD_GLB);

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
      ceilingCloud: {
        roses: extractNamedMesh(gltfCloud.scene, "CloudRoses"),
        leaves: extractNamedMesh(gltfCloud.scene, "CloudLeaves"),
        garlands: extractNamedMesh(gltfCloud.scene, "CloudGarlands"),
      },
    }),
    [gltfClumpA.scene, gltfClumpB.scene, gltfCloud.scene],
  );
}

useGLTF.preload(TREE_A_GLB);
useGLTF.preload(TREE_B_GLB);
useGLTF.preload(CLUMP_A_GLB);
useGLTF.preload(CLUMP_B_GLB);
useGLTF.preload(CEILING_CLOUD_GLB);
