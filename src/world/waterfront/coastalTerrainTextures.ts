"use client";

import * as THREE from "three";
import { heightCanvasToNormalTexture } from "@/world/materials/pbrMaterialHelpers";

export interface CoastalTerrainTextureSuite {
  forestAlbedoMap: THREE.CanvasTexture;
  forestNormalMap: THREE.CanvasTexture;
  rockSandMap: THREE.CanvasTexture;
  catamaranSailMap: THREE.CanvasTexture;
  catamaranSailNormalMap: THREE.CanvasTexture;
}

let cachedSuite: CoastalTerrainTextureSuite | null = null;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates seamless procedural PBR texture suites matching the user's photorealistic references:
 * 1. Dense Tropical Rainforest Canopy (Son Tra Peninsula style: 2,200+ overlapping sun-dappled
 *    emerald/olive-lime tree crowns + matching Sobel normal map for crisp 3D foliage relief)
 * 2. Coastal Granite Cliff & Warm Beach Sand detail texture
 * 3. Full-Battened Catamaran Dacron Sail Cloth (white stitched panels + 5 crisp dark horizontal battens)
 */
export function getCoastalTerrainTextures(): CoastalTerrainTextureSuite {
  if (cachedSuite) return cachedSuite;

  // =========================================================================
  // 1. DENSE TROPICAL RAINFOREST CANOPY PBR SUITE (512x512 Seamless Wrap)
  // =========================================================================
  const fSize = 512;
  const albCanvas = document.createElement("canvas");
  albCanvas.width = fSize;
  albCanvas.height = fSize;
  const aCtx = albCanvas.getContext("2d")!;

  const hCanvas = document.createElement("canvas");
  hCanvas.width = fSize;
  hCanvas.height = fSize;
  const hCtx = hCanvas.getContext("2d")!;

  // Deep cool jungle shadow understory base
  aCtx.fillStyle = "#19351a";
  aCtx.fillRect(0, 0, fSize, fSize);
  hCtx.fillStyle = "#222222";
  hCtx.fillRect(0, 0, fSize, fSize);

  const randF = mulberry32(20260711);

  const drawWrappedCrown = (
    cx: number,
    cy: number,
    r: number,
    litColor: string,
    midColor: string,
    darkColor: string,
    heightPeak: number,
  ) => {
    for (let ox = -fSize; ox <= fSize; ox += fSize) {
      for (let oy = -fSize; oy <= fSize; oy += fSize) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < -r * 1.5 || px > fSize + r * 1.5 || py < -r * 1.5 || py > fSize + r * 1.5) {
          continue;
        }
        // Soft sunlit canopy dome shifted slightly toward upper-right sunlight
        const ag = aCtx.createRadialGradient(
          px + r * 0.24,
          py - r * 0.24,
          r * 0.08,
          px,
          py,
          r,
        );
        ag.addColorStop(0.0, litColor);
        ag.addColorStop(0.55, midColor);
        ag.addColorStop(0.88, darkColor);
        ag.addColorStop(1.0, "rgba(18, 40, 20, 0)");
        aCtx.fillStyle = ag;
        aCtx.beginPath();
        aCtx.arc(px, py, r, 0, Math.PI * 2);
        aCtx.fill();

        const hg = hCtx.createRadialGradient(px, py, r * 0.05, px, py, r);
        const hi = Math.min(255, Math.round(heightPeak));
        const lo = Math.max(20, Math.round(heightPeak * 0.35));
        hg.addColorStop(0.0, `rgba(${hi},${hi},${hi},0.92)`);
        hg.addColorStop(0.7, `rgba(${lo},${lo},${lo},0.55)`);
        hg.addColorStop(1.0, "rgba(24,24,24,0)");
        hCtx.fillStyle = hg;
        hCtx.beginPath();
        hCtx.arc(px, py, r, 0, Math.PI * 2);
        hCtx.fill();
      }
    }
  };

  // Layer A: Broad deep-emerald under-canopy clusters (650 crowns)
  const underPalettes: [string, string, string][] = [
    ["#3a662b", "#2a5222", "#1a3818"],
    ["#426f2f", "#2f5925", "#1c3b19"],
    ["#355f2a", "#254a20", "#173216"],
  ];
  for (let i = 0; i < 650; i++) {
    const p = underPalettes[i % underPalettes.length];
    drawWrappedCrown(
      randF() * fSize,
      randF() * fSize,
      11 + randF() * 14,
      p[0],
      p[1],
      p[2],
      115 + randF() * 45,
    );
  }

  // Layer B: Vibrant mid-canopy tropical emerald & sunlit olive domes (950 crowns)
  const midPalettes: [string, string, string][] = [
    ["#6d973c", "#47732d", "#26491e"],
    ["#7ca445", "#517c32", "#2b5021"],
    ["#5b8736", "#3d692a", "#21421b"],
    ["#84aa4a", "#598336", "#315624"],
    ["#4d7c33", "#325d27", "#1c3d19"],
  ];
  for (let i = 0; i < 950; i++) {
    const p = midPalettes[Math.floor(randF() * midPalettes.length)];
    drawWrappedCrown(
      randF() * fSize,
      randF() * fSize,
      7 + randF() * 10,
      p[0],
      p[1],
      p[2],
      165 + randF() * 55,
    );
  }

  // Layer C: Sun-kissed emergent jungle crown tops & leafy texture flecks (650 crowns)
  const topPalettes: [string, string, string][] = [
    ["#99bc54", "#6e963d", "#3c6228"],
    ["#8ab14c", "#5f8837", "#345925"],
    ["#7ba344", "#507932", "#2b4d21"],
    ["#a8c460", "#779c43", "#42682b"],
  ];
  for (let i = 0; i < 650; i++) {
    const p = topPalettes[Math.floor(randF() * topPalettes.length)];
    drawWrappedCrown(
      randF() * fSize,
      randF() * fSize,
      4.2 + randF() * 6.5,
      p[0],
      p[1],
      p[2],
      215 + randF() * 40,
    );
  }

  const forestAlbedoMap = new THREE.CanvasTexture(albCanvas);
  forestAlbedoMap.colorSpace = THREE.SRGBColorSpace;
  forestAlbedoMap.wrapS = THREE.RepeatWrapping;
  forestAlbedoMap.wrapT = THREE.RepeatWrapping;
  forestAlbedoMap.anisotropy = 8;

  const forestNormalMap = heightCanvasToNormalTexture(hCanvas, 3.4, 1, 1);
  forestNormalMap.wrapS = THREE.RepeatWrapping;
  forestNormalMap.wrapT = THREE.RepeatWrapping;

  // =========================================================================
  // 2. COASTAL GRANITE ROCK & WARM SAND DETAIL TEXTURE (256x256 Seamless)
  // =========================================================================
  const rSize = 256;
  const rockCanvas = document.createElement("canvas");
  rockCanvas.width = rSize;
  rockCanvas.height = rSize;
  const rCtx = rockCanvas.getContext("2d")!;
  rCtx.fillStyle = "#b8ae9b";
  rCtx.fillRect(0, 0, rSize, rSize);

  const randR = mulberry32(441982);
  for (let i = 0; i < 480; i++) {
    const x = randR() * rSize;
    const y = randR() * rSize;
    const rw = 8 + randR() * 26;
    const rh = 3 + randR() * 9;
    const shade = 140 + Math.floor(randR() * 72);
    rCtx.fillStyle = `rgba(${shade}, ${shade - 8}, ${shade - 20}, 0.28)`;
    for (let ox = -rSize; ox <= rSize; ox += rSize) {
      rCtx.fillRect(x + ox, y, rw, rh);
    }
  }
  const rockSandMap = new THREE.CanvasTexture(rockCanvas);
  rockSandMap.colorSpace = THREE.SRGBColorSpace;
  rockSandMap.wrapS = THREE.RepeatWrapping;
  rockSandMap.wrapT = THREE.RepeatWrapping;
  rockSandMap.anisotropy = 4;

  // =========================================================================
  // 3. FULL-BATTENED CATAMARAN DACRON SAIL CLOTH (512x512 sRGB + Normal)
  //    Crisp stitched white panels + 5 dark horizontal batten ribs (Ref 2!)
  // =========================================================================
  const sSize = 512;
  const sailCanvas = document.createElement("canvas");
  sailCanvas.width = sSize;
  sailCanvas.height = sSize;
  const sCtx = sailCanvas.getContext("2d")!;

  const sailHCanvas = document.createElement("canvas");
  sailHCanvas.width = sSize;
  sailHCanvas.height = sSize;
  const shCtx = sailHCanvas.getContext("2d")!;

  // Clean sunlit dacron sail cloth gradient (bright crisp white top -> softly shaded warm-ivory foot)
  const sg = sCtx.createLinearGradient(0, 0, 0, sSize);
  sg.addColorStop(0.0, "#ffffff");
  sg.addColorStop(0.55, "#f8f9fb");
  sg.addColorStop(0.88, "#eef1f6");
  sg.addColorStop(1.0, "#e2e7ef");
  sCtx.fillStyle = sg;
  sCtx.fillRect(0, 0, sSize, sSize);

  shCtx.fillStyle = "#808080";
  shCtx.fillRect(0, 0, sSize, sSize);

  // Subtle horizontal dacron panel stitching seams
  for (let p = 1; p < 12; p++) {
    const py = (p / 12) * sSize;
    sCtx.fillStyle = "rgba(155, 168, 185, 0.22)";
    sCtx.fillRect(0, py, sSize, 1.5);
    shCtx.fillStyle = "#969696";
    shCtx.fillRect(0, py, sSize, 2);
  }

  // 5 Signature Dark Horizontal Full-Batten Pockets (matches Catamaran Reference Image 2!)
  const battenFracs = [0.22, 0.37, 0.52, 0.67, 0.82];
  for (const bf of battenFracs) {
    const by = bf * sSize;
    // Soft underside shadow below each taut batten pocket
    const bShadow = sCtx.createLinearGradient(0, by - 4, 0, by + 11);
    bShadow.addColorStop(0.0, "rgba(95, 108, 128, 0)");
    bShadow.addColorStop(0.45, "rgba(75, 88, 108, 0.42)");
    bShadow.addColorStop(1.0, "rgba(95, 108, 128, 0)");
    sCtx.fillStyle = bShadow;
    sCtx.fillRect(0, by - 4, sSize, 15);

    // Crisp dark batten pocket ribbon
    sCtx.fillStyle = "#525e70";
    sCtx.fillRect(0, by, sSize, 3.2);

    // Raised batten ridge on height map
    shCtx.fillStyle = "#e8e8e8";
    shCtx.fillRect(0, by - 1, sSize, 5);
  }

  // Subtle vertical luff reinforcement tape along mast edge (u ≈ 0)
  sCtx.fillStyle = "rgba(215, 224, 236, 0.55)";
  sCtx.fillRect(0, 0, 14, sSize);

  const catamaranSailMap = new THREE.CanvasTexture(sailCanvas);
  catamaranSailMap.colorSpace = THREE.SRGBColorSpace;
  catamaranSailMap.anisotropy = 8;

  const catamaranSailNormalMap = heightCanvasToNormalTexture(sailHCanvas, 1.8, 1, 1);

  cachedSuite = {
    forestAlbedoMap,
    forestNormalMap,
    rockSandMap,
    catamaranSailMap,
    catamaranSailNormalMap,
  };
  return cachedSuite;
}
