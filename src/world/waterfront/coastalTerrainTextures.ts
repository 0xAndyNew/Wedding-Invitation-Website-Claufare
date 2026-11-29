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
  // 2. COASTAL GRANITE CLIFF STRATA & WARM GOLDEN SAND TEXTURE (512x512 Seamless)
  // =========================================================================
  const rSize = 512;
  const rockCanvas = document.createElement("canvas");
  rockCanvas.width = rSize;
  rockCanvas.height = rSize;
  const rCtx = rockCanvas.getContext("2d")!;

  // Base warm weathered granite-limestone tone
  rCtx.fillStyle = "#9e9383";
  rCtx.fillRect(0, 0, rSize, rSize);

  const randR = mulberry32(441982);
  // Stratified geological rock layers & diagonal cliff fissures
  for (let i = 0; i < 640; i++) {
    const x = randR() * rSize;
    const y = randR() * rSize;
    const rw = 14 + randR() * 48;
    const rh = 3 + randR() * 14;
    const warm = randR() > 0.45;
    const shade = 112 + Math.floor(randR() * 96);
    const rCol = warm ? shade + 10 : shade - 4;
    const gCol = warm ? shade + 2 : shade - 6;
    const bCol = warm ? shade - 14 : shade - 8;
    rCtx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, 0.34)`;
    for (let ox = -rSize; ox <= rSize; ox += rSize) {
      rCtx.fillRect(x + ox, y, rw, rh);
    }
  }
  // Crisp dark rock crag crevices & ledges
  for (let i = 0; i < 220; i++) {
    const x = randR() * rSize;
    const y = randR() * rSize;
    const len = 18 + randR() * 55;
    const thick = 1.2 + randR() * 3.0;
    rCtx.fillStyle = `rgba(48, 44, 38, ${0.28 + randR() * 0.26})`;
    for (let ox = -rSize; ox <= rSize; ox += rSize) {
      rCtx.fillRect(x + ox, y, len, thick);
    }
  }
  const rockSandMap = new THREE.CanvasTexture(rockCanvas);
  rockSandMap.colorSpace = THREE.SRGBColorSpace;
  rockSandMap.wrapS = THREE.RepeatWrapping;
  rockSandMap.wrapT = THREE.RepeatWrapping;
  rockSandMap.anisotropy = 8;

  // =========================================================================
  // 3. FULL-BATTENED RESORT CATAMARAN DACRON SAIL CLOTH (512x512 sRGB + Normal)
  //    Warm sunlit cream-ivory cloth + vibrant coastal resort stripes + 5 battens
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

  // Warm sunlit cream-ivory woven Dacron sail cloth gradient
  const sg = sCtx.createLinearGradient(0, 0, sSize * 0.35, sSize);
  sg.addColorStop(0.0, "#fffdf9");
  sg.addColorStop(0.45, "#fcf8f0");
  sg.addColorStop(0.82, "#f4ede0");
  sg.addColorStop(1.0, "#e8dfd0");
  sCtx.fillStyle = sg;
  sCtx.fillRect(0, 0, sSize, sSize);

  shCtx.fillStyle = "#808080";
  shCtx.fillRect(0, 0, sSize, sSize);

  // Vibrant coastal resort diagonal/horizontal color bands (Sunset Coral, Golden Amber & Royal Navy)
  sCtx.save();
  // Lower-mid graphic stripe triad across the belly of the sail
  sCtx.fillStyle = "rgba(226, 92, 46, 0.88)"; // Vibrant Sunset Terracotta-Coral band
  sCtx.fillRect(0, sSize * 0.56, sSize, sSize * 0.055);
  sCtx.fillStyle = "rgba(242, 174, 48, 0.90)"; // Warm Golden-Amber band
  sCtx.fillRect(0, sSize * 0.625, sSize, sSize * 0.042);
  sCtx.fillStyle = "rgba(22, 68, 148, 0.90)"; // Deep Royal Marine Blue band
  sCtx.fillRect(0, sSize * 0.678, sSize, sSize * 0.048);

  // Upper racing class chevron / coastal emblem stripe near top quarter
  sCtx.fillStyle = "rgba(24, 132, 168, 0.82)"; // Aegean Turquoise-Teal upper accent
  sCtx.fillRect(0, sSize * 0.255, sSize, sSize * 0.032);
  sCtx.restore();

  // Subtle horizontal dacron panel stitching seams
  for (let p = 1; p < 12; p++) {
    const py = (p / 12) * sSize;
    sCtx.fillStyle = "rgba(145, 136, 122, 0.25)";
    sCtx.fillRect(0, py, sSize, 1.6);
    shCtx.fillStyle = "#989898";
    shCtx.fillRect(0, py, sSize, 2);
  }

  // 5 Signature Dark Horizontal Full-Batten Pockets
  const battenFracs = [0.20, 0.36, 0.52, 0.75, 0.88];
  for (const bf of battenFracs) {
    const by = bf * sSize;
    // Soft underside shadow below each taut batten pocket
    const bShadow = sCtx.createLinearGradient(0, by - 4, 0, by + 12);
    bShadow.addColorStop(0.0, "rgba(85, 78, 68, 0)");
    bShadow.addColorStop(0.45, "rgba(65, 75, 92, 0.44)");
    bShadow.addColorStop(1.0, "rgba(85, 78, 68, 0)");
    sCtx.fillStyle = bShadow;
    sCtx.fillRect(0, by - 4, sSize, 16);

    // Crisp slate-navy batten pocket ribbon
    sCtx.fillStyle = "#36455c";
    sCtx.fillRect(0, by, sSize, 3.5);

    // Raised batten ridge on height map
    shCtx.fillStyle = "#ececec";
    shCtx.fillRect(0, by - 1, sSize, 5);
  }

  // Royal Navy UV protective leech & foot trim border along trailing edge (u ≈ 0.93..1.0)
  sCtx.fillStyle = "rgba(20, 58, 128, 0.88)";
  sCtx.fillRect(sSize - 26, 0, 26, sSize);
  sCtx.fillStyle = "rgba(218, 86, 42, 0.85)";
  sCtx.fillRect(sSize - 34, 0, 8, sSize);

  // Subtle vertical luff reinforcement tape along mast edge (u ≈ 0)
  sCtx.fillStyle = "rgba(210, 202, 188, 0.65)";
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
