export const MODEL_ASSETS = {
  TREE_A: "/models/blossom-tree-a.glb?v=13",
  TREE_B: "/models/blossom-tree-b.glb?v=13",
  DRAGON_PHOENIX_GATE: "/models/dragon-phoenix-gate.glb?v=11",
  CLUMP_A: "/models/floral-clump-a.glb?v=14",
  CLUMP_B: "/models/floral-clump-b.glb?v=14",
  FRENCH_ROSE: "/models/floral-french-rose.glb?v=3",
  AISLE_CLOUD: "/models/floral-aisle-cloud.glb?v=5",
  AISLE_CROWN: "/models/floral-aisle-crown.glb?v=5",
  STAIR_CASCADE: "/models/floral-stair-cascade.glb?v=5",
  CEILING_CLOUD: "/models/ceiling-floral-cloud.glb?v=12",
  TABLE_CENTERPIECE: "/models/table-centerpiece.glb?v=4",
  STAGE_WISTERIA_TREE: "/models/stage-wisteria-tree.glb?v=5",
  WISHING_TREE: "/models/wishing-tree.glb?v=5",
} as const;

/** Models immediately visible from the opening camera (forecourt garden & entrance gate). */
export const HERO_PRELOAD_MODELS: readonly string[] = [
  MODEL_ASSETS.TREE_A,
  MODEL_ASSETS.TREE_B,
  MODEL_ASSETS.DRAGON_PHOENIX_GATE,
  MODEL_ASSETS.CLUMP_A,
  MODEL_ASSETS.CLUMP_B,
  MODEL_ASSETS.AISLE_CLOUD,
  MODEL_ASSETS.STAIR_CASCADE,
];

/** Complete list of all 3D GLB assets used across the venue. */
export const ALL_MODEL_URLS: readonly string[] = Object.values(MODEL_ASSETS);
