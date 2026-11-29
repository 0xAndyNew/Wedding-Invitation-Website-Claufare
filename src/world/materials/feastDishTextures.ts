"use client";

import * as THREE from "three";

export interface FeastDishCropSpec {
  courseId: number;
  imageUrl: string;
  /** Center X/Y in normalized [0..1] image coordinates */
  cx: number;
  cy: number;
  /** Half-width / half-height of the inner dish well in normalized [0..1] image coordinates */
  rx: number;
  ry: number;
  /** Optional clockwise rotation in degrees to align angled oval platters horizontally */
  rotDeg?: number;
  /** Soft edge blend color so the 3D relief edge melts seamlessly into the porcelain well or broth */
  edgeHex: string;
  /** Bump depth multiplier tailored per dish */
  bumpScale: number;
}

export const FEAST_DISH_CROP_SPECS: FeastDishCropSpec[] = [
  {
    courseId: 1,
    imageUrl: "/assets/04-feast-menu/01-appetizer.jpg",
    cx: 0.5,
    cy: 0.5,
    rx: 0.215,
    ry: 0.375,
    edgeHex: "#faf8f4",
    bumpScale: 0.018,
  },
  {
    courseId: 2,
    imageUrl: "/assets/04-feast-menu/02-baked-lobster.jpg",
    cx: 0.495,
    cy: 0.51,
    rx: 0.268,
    ry: 0.34,
    edgeHex: "#faf8f4",
    bumpScale: 0.022,
  },
  {
    courseId: 3,
    imageUrl: "/assets/04-feast-menu/03-steamed-sturgeon-fish.jpg",
    cx: 0.52,
    cy: 0.49,
    rx: 0.272,
    ry: 0.325,
    rotDeg: 14,
    edgeHex: "#f7f5f0",
    bumpScale: 0.02,
  },
  {
    courseId: 4,
    imageUrl: "/assets/04-feast-menu/04-beef-tenderloin.jpg",
    cx: 0.495,
    cy: 0.5,
    rx: 0.208,
    ry: 0.362,
    edgeHex: "#faf8f4",
    bumpScale: 0.02,
  },
  {
    courseId: 5,
    imageUrl: "/assets/04-feast-menu/05-steamed-chicken-rice.jpg",
    cx: 0.5,
    cy: 0.505,
    rx: 0.265,
    ry: 0.335,
    edgeHex: "#faf8f4",
    bumpScale: 0.019,
  },
  {
    courseId: 6,
    imageUrl: "/assets/04-feast-menu/06-seafood-hotpot.jpg",
    cx: 0.495,
    cy: 0.452,
    rx: 0.145,
    ry: 0.255,
    edgeHex: "#c9a468",
    bumpScale: 0.016,
  },
  {
    courseId: 7,
    imageUrl: "/assets/04-feast-menu/07-pastel-blueberry-mousse.jpg",
    cx: 0.505,
    cy: 0.495,
    rx: 0.202,
    ry: 0.352,
    edgeHex: "#faf8f4",
    bumpScale: 0.014,
  },
];

export interface PhotorealDishTextureSet {
  courseId: number;
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpScale: number;
}

const cachedDishTextureSets = new Map<string, PhotorealDishTextureSet>();

/**
 * Processes an overhead real dish photograph into a cleanly cropped inner-dish
 * colorMap (zero outer tablecloth/forks), plus a photometric bumpMap & roughnessMap derived
 * from the real food luminance/saturation so sauces gleam while herbs, rice & pastries stay natural.
 * Cached at module level so textures are never recomputed across re-renders.
 */
export function buildPhotorealDishTextureSet(
  rawTex: THREE.Texture,
  spec: FeastDishCropSpec,
  size = 384,
): PhotorealDishTextureSet {
  const cacheKey = `${spec.courseId}-${size}`;
  const existing = cachedDishTextureSets.get(cacheKey);
  if (existing) return existing;

  const img = rawTex.image as HTMLImageElement | ImageBitmap | HTMLCanvasElement;
  const imgW = img.width || 1024;
  const imgH = img.height || 576;

  // 1. Crop & optionally straighten the real food photo onto a 512x512 square canvas
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext("2d")!;
  ctx.fillStyle = spec.edgeHex;
  ctx.fillRect(0, 0, size, size);

  const srcW = spec.rx * 2 * imgW;
  const srcH = spec.ry * 2 * imgH;
  const scaleX = size / srcW;
  const scaleY = size / srcH;

  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);
  ctx.scale(scaleX, scaleY);
  if (spec.rotDeg) {
    ctx.rotate((spec.rotDeg * Math.PI) / 180);
  }
  ctx.drawImage(img, -spec.cx * imgW, -spec.cy * imgH, imgW, imgH);
  ctx.restore();

  // Gentle circular edge feather into porcelain white / broth so the 3D seam is invisible
  const edgeGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.43,
    size * 0.5,
    size * 0.5,
    size * 0.5,
  );
  const edgeCol = new THREE.Color(spec.edgeHex);
  const er = Math.round(edgeCol.r * 255);
  const eg = Math.round(edgeCol.g * 255);
  const eb = Math.round(edgeCol.b * 255);
  edgeGrad.addColorStop(0, `rgba(${er},${eg},${eb},0)`);
  edgeGrad.addColorStop(0.7, `rgba(${er},${eg},${eb},0.35)`);
  edgeGrad.addColorStop(1, `rgba(${er},${eg},${eb},1)`);
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, size, size);

  // 2. Derive photometric BumpMap (food surface micro-relief) & RoughnessMap (glossy sauces vs matte crusts)
  const srcData = ctx.getImageData(0, 0, size, size).data;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext("2d")!;
  const bumpImg = bumpCtx.createImageData(size, size);
  const bData = bumpImg.data;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d")!;
  const roughImg = roughCtx.createImageData(size, size);
  const rData = roughImg.data;

  for (let i = 0; i < srcData.length; i += 4) {
    const r = srcData[i] / 255;
    const g = srcData[i + 1] / 255;
    const b = srcData[i + 2] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0.001 ? (maxC - minC) / maxC : 0;

    // Food items have stronger chroma/darker contrast against bright white porcelain well -> raise relief!
    const isPorcelain = lum > 0.85 && sat < 0.12;
    const bumpVal = isPorcelain
      ? 48
      : Math.round(THREE.MathUtils.clamp((0.28 + (1.0 - lum) * 0.45 + sat * 0.42) * 255, 50, 255));
    bData[i] = bumpVal;
    bData[i + 1] = bumpVal;
    bData[i + 2] = bumpVal;
    bData[i + 3] = 255;

    // Glossy porcelain (0.16), wet dark sauces/seafood glaze (0.24-0.36), crisp crusts/herbs/cake (0.56-0.72)
    let rough = 0.56;
    if (isPorcelain) {
      rough = 0.16;
    } else if (lum < 0.36) {
      // Dark soy sauce, pepper sauce, glossy seared meat or blueberries
      rough = 0.26;
    } else if (sat > 0.38) {
      // Glazed lobster, orange prawns, honey-gold chicken
      rough = 0.34;
    } else {
      rough = 0.62;
    }
    const rByte = Math.round(THREE.MathUtils.clamp(rough * 255, 32, 220));
    rData[i] = rByte;
    rData[i + 1] = rByte;
    rData[i + 2] = rByte;
    rData[i + 3] = 255;
  }

  bumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 8;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  const result: PhotorealDishTextureSet = {
    courseId: spec.courseId,
    colorMap,
    bumpMap,
    roughnessMap,
    bumpScale: spec.bumpScale,
  };
  cachedDishTextureSets.set(cacheKey, result);
  return result;
}
