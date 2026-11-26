"use client";

import { useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";

const TREE_A_GLB = "/models/blossom-tree-a.glb?v=4";
const TREE_B_GLB = "/models/blossom-tree-b.glb?v=4";
const CLUMP_A_GLB = "/models/floral-clump-a.glb?v=3";
const CLUMP_B_GLB = "/models/floral-clump-b.glb?v=3";
const CEILING_CLOUD_GLB = "/models/ceiling-floral-cloud.glb?v=3";

export interface ExtractedGLBMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

export interface TreeGLBAsset {
  wood: ExtractedGLBMesh;
  canopy: ExtractedGLBMesh;
}

export interface FloralClumpGLBAsset {
  stems: ExtractedGLBMesh;
  floral: ExtractedGLBMesh;
}

export interface CeilingCloudGLBAsset {
  body: ExtractedGLBMesh;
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
 * Loads the two distinct 3D Sakura/Crabapple Blossom Tree `.glb` models (with embedded
 * Poly Haven CC0 `sakura_bark` PBR maps & macro cherry blossom / serrated leaf / hydrangea PBR atlas).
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
        canopy: extractNamedMesh(gltfA.scene, "Canopy"),
      },
      treeB: {
        wood: extractNamedMesh(gltfB.scene, "Wood"),
        canopy: extractNamedMesh(gltfB.scene, "Canopy"),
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
        floral: extractNamedMesh(gltfClumpA.scene, "Floral"),
      },
      clumpB: {
        stems: extractNamedMesh(gltfClumpB.scene, "Stems"),
        floral: extractNamedMesh(gltfClumpB.scene, "Floral"),
      },
      ceilingCloud: {
        body: extractNamedMesh(gltfCloud.scene, "CloudBody"),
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
