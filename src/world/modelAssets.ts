export const MODEL_ASSETS = {
  TREE_A: "/models/blossom-tree-a.glb?v=13",
  TREE_B: "/models/blossom-tree-b.glb?v=13",
  DRAGON_PHOENIX_GATE: "/models/dragon-phoenix-gate.glb?v=11",
  CLUMP_A: "/models/floral-clump-a.glb?v=16",
  CLUMP_B: "/models/floral-clump-b.glb?v=14",
  FRENCH_ROSE: "/models/floral-french-rose.glb?v=5",
  AISLE_CLOUD: "/models/floral-aisle-cloud.glb?v=7",
  AISLE_CROWN: "/models/floral-aisle-crown.glb?v=7",
  STAIR_CASCADE: "/models/floral-stair-cascade.glb?v=7",
  CEILING_CLOUD: "/models/ceiling-floral-cloud.glb?v=14",
  TABLE_CENTERPIECE: "/models/table-centerpiece.glb?v=6",
  STAGE_WISTERIA_TREE: "/models/stage-wisteria-tree.glb?v=5",
  WISHING_TREE: "/models/wishing-tree.glb?v=5",
} as const;

/** Tiered 3D model URLs ordered strictly from outdoor opening vista (Tier 0) to indoor ceremony stage (Tier 4). */
export const TIER0_GARDEN_MODEL_URLS: readonly string[] = [
  MODEL_ASSETS.TREE_A,
  MODEL_ASSETS.TREE_B,
  MODEL_ASSETS.CLUMP_A,
  MODEL_ASSETS.CLUMP_B,
  MODEL_ASSETS.STAIR_CASCADE,
  MODEL_ASSETS.AISLE_CLOUD,
  MODEL_ASSETS.AISLE_CROWN,
  MODEL_ASSETS.FRENCH_ROSE,
];

export const TIER1_ENTRANCE_MODEL_URLS: readonly string[] = [
  MODEL_ASSETS.DRAGON_PHOENIX_GATE,
];

export const TIER2_BANQUET_MODEL_URLS: readonly string[] = [
  MODEL_ASSETS.TABLE_CENTERPIECE,
  MODEL_ASSETS.CEILING_CLOUD,
];

export const TIER3_AISLE_MODEL_URLS: readonly string[] = [
  MODEL_ASSETS.AISLE_CROWN,
];

export const TIER4_STAGE_MODEL_URLS: readonly string[] = [
  MODEL_ASSETS.STAGE_WISTERIA_TREE,
  MODEL_ASSETS.WISHING_TREE,
];

/** Complete list of all 3D GLB assets used across the venue. */
export const ALL_MODEL_URLS: readonly string[] = Object.values(MODEL_ASSETS);

