"use client";

import * as THREE from "three";

export interface WeddingProceduralTextures {
  hydrangeaBlueMap: THREE.CanvasTexture;
  whiteRoseBabyMap: THREE.CanvasTexture;
  floralBumpMap: THREE.CanvasTexture;
  carraraMarbleMap: THREE.CanvasTexture;
  carraraTileRunnerMap: THREE.CanvasTexture;
  pleatedSilkMap: THREE.CanvasTexture;
  pleatedSilkBumpMap: THREE.CanvasTexture;
  mistCloudMap: THREE.CanvasTexture;
  petalSpriteMap: THREE.CanvasTexture;
  sparkleGlowMap: THREE.CanvasTexture;
}

let cachedTextures: WeddingProceduralTextures | null = null;

/** Deterministic pseudo-random generator so SSR/CSR & instances stay consistent */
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

function drawFourPetalFloret(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rot: number,
  petalColor: string,
  centerColor: string,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  // Soft shadow under floret for 3D depth
  ctx.fillStyle = "rgba(30, 58, 95, 0.12)";
  ctx.beginPath();
  ctx.arc(1.5, 2.0, radius * 0.95, 0, Math.PI * 2);
  ctx.fill();

  for (let p = 0; p < 4; p++) {
    const ang = (p * Math.PI) / 2;
    const px = Math.cos(ang) * radius * 0.46;
    const py = Math.sin(ang) * radius * 0.46;
    const grad = ctx.createRadialGradient(px, py, radius * 0.05, px, py, radius * 0.58);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.55, petalColor);
    grad.addColorStop(1, petalColor);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(px, py, radius * 0.52, radius * 0.42, ang, 0, Math.PI * 2);
    ctx.fill();
  }

  // Delicate stamen pearl center
  ctx.fillStyle = centerColor;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.4, radius * 0.15), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRoseBloom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  tint: string,
) {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.fillStyle = "rgba(100, 140, 180, 0.13)";
  ctx.beginPath();
  ctx.arc(1.8, 2.2, radius * 1.02, 0, Math.PI * 2);
  ctx.fill();

  // Concentric swirled rose petals from outer to inner heart
  for (let ring = 4; ring >= 0; ring--) {
    const r = radius * (0.28 + ring * 0.18);
    const count = 5 + ring;
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count + ring * 0.55;
      const ox = Math.cos(a) * r * 0.34;
      const oy = Math.sin(a) * r * 0.34;
      const g = ctx.createRadialGradient(ox, oy, 1, ox, oy, r * 0.75);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.7, ring % 2 === 0 ? "#f8fcff" : tint);
      g.addColorStop(1, "rgba(186, 230, 253, 0.55)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(ox, oy, r * 0.65, r * 0.5, a + 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function getWeddingProceduralTextures(): WeddingProceduralTextures {
  if (cachedTextures) return cachedTextures;

  // =========================================================================
  // 1. PASTEL BABY-BLUE HYDRANGEA & BABY'S BREATH BOUQUET TEXTURE (512x512)
  // =========================================================================
  const blueCanvas = document.createElement("canvas");
  blueCanvas.width = 512;
  blueCanvas.height = 512;
  const bCtx = blueCanvas.getContext("2d")!;
  bCtx.fillStyle = "#bfe6fe";
  bCtx.fillRect(0, 0, 512, 512);

  // Subtle eucalyptus / sage-silver undertone leaves tucked deep inside
  const rand1 = mulberry32(20261220);
  const bluePalette = ["#bae6fd", "#93c5fd", "#e0f2fe", "#d0ecff", "#ffffff", "#7dd3fc"];
  for (let i = 0; i < 45; i++) {
    bCtx.fillStyle = "rgba(148, 185, 205, 0.28)";
    bCtx.beginPath();
    bCtx.ellipse(rand1() * 512, rand1() * 512, 22, 11, rand1() * Math.PI, 0, Math.PI * 2);
    bCtx.fill();
  }
  // 340 Layered 4-petal Hydrangea florets (wrapping seamlessly across edges)
  for (let i = 0; i < 340; i++) {
    const x = rand1() * 512;
    const y = rand1() * 512;
    const r = 13 + rand1() * 14;
    const rot = rand1() * Math.PI;
    const col = bluePalette[Math.floor(rand1() * bluePalette.length)];
    drawFourPetalFloret(bCtx, x, y, r, rot, col, "#e0f2fe");
    if (x < 32) drawFourPetalFloret(bCtx, x + 512, y, r, rot, col, "#e0f2fe");
    if (y < 32) drawFourPetalFloret(bCtx, x, y + 512, r, rot, col, "#e0f2fe");
  }
  // Tiny pure-white Baby's Breath (Gypsophila) star clusters
  for (let i = 0; i < 220; i++) {
    bCtx.fillStyle = "#ffffff";
    bCtx.beginPath();
    bCtx.arc(rand1() * 512, rand1() * 512, 2.2 + rand1() * 2.6, 0, Math.PI * 2);
    bCtx.fill();
  }

  const hydrangeaBlueMap = new THREE.CanvasTexture(blueCanvas);
  hydrangeaBlueMap.colorSpace = THREE.SRGBColorSpace;
  hydrangeaBlueMap.wrapS = THREE.RepeatWrapping;
  hydrangeaBlueMap.wrapT = THREE.RepeatWrapping;
  hydrangeaBlueMap.anisotropy = 4;

  // =========================================================================
  // 2. PEARL-WHITE ENGLISH ROSE, PEONY & BABY'S BREATH TEXTURE (512x512)
  // =========================================================================
  const whiteCanvas = document.createElement("canvas");
  whiteCanvas.width = 512;
  whiteCanvas.height = 512;
  const wCtx = whiteCanvas.getContext("2d")!;
  wCtx.fillStyle = "#eef7ff";
  wCtx.fillRect(0, 0, 512, 512);

  const rand2 = mulberry32(888899);
  for (let i = 0; i < 68; i++) {
    const x = rand2() * 512;
    const y = rand2() * 512;
    const r = 24 + rand2() * 18;
    const tint = i % 4 === 0 ? "#e0f2fe" : "#f4faff";
    drawRoseBloom(wCtx, x, y, r, tint);
    if (x < 44) drawRoseBloom(wCtx, x + 512, y, r, tint);
    if (y < 44) drawRoseBloom(wCtx, x, y + 512, r, tint);
  }
  // Abundant Baby's Breath cloud puffs
  for (let i = 0; i < 420; i++) {
    wCtx.fillStyle = i % 5 === 0 ? "#e0f2fe" : "#ffffff";
    wCtx.beginPath();
    wCtx.arc(rand2() * 512, rand2() * 512, 2.5 + rand2() * 3.8, 0, Math.PI * 2);
    wCtx.fill();
  }

  const whiteRoseBabyMap = new THREE.CanvasTexture(whiteCanvas);
  whiteRoseBabyMap.colorSpace = THREE.SRGBColorSpace;
  whiteRoseBabyMap.wrapS = THREE.RepeatWrapping;
  whiteRoseBabyMap.wrapT = THREE.RepeatWrapping;
  whiteRoseBabyMap.anisotropy = 4;

  // =========================================================================
  // 3. ORGANIC FLORAL PETAL BUMP MAP (256x256 Linear)
  // =========================================================================
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bmpCtx = bumpCanvas.getContext("2d")!;
  bmpCtx.fillStyle = "#666666";
  bmpCtx.fillRect(0, 0, 256, 256);
  const rand3 = mulberry32(13579);
  for (let i = 0; i < 480; i++) {
    const x = rand3() * 256;
    const y = rand3() * 256;
    const r = 5 + rand3() * 11;
    const g = bmpCtx.createRadialGradient(x, y, 0.5, x, y, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.65, "#b8b8b8");
    g.addColorStop(1, "rgba(60,60,60,0)");
    bmpCtx.fillStyle = g;
    bmpCtx.beginPath();
    bmpCtx.arc(x, y, r, 0, Math.PI * 2);
    bmpCtx.fill();
  }
  const floralBumpMap = new THREE.CanvasTexture(bumpCanvas);
  floralBumpMap.wrapS = THREE.RepeatWrapping;
  floralBumpMap.wrapT = THREE.RepeatWrapping;

  // =========================================================================
  // 4. ITALIAN CALACATTA PEARL-AZURE MARBLE FLOOR TEXTURE (512x512 Tiled)
  // =========================================================================
  const marbleCanvas = document.createElement("canvas");
  marbleCanvas.width = 512;
  marbleCanvas.height = 512;
  const mCtx = marbleCanvas.getContext("2d")!;
  mCtx.fillStyle = "#f4f9fe";
  mCtx.fillRect(0, 0, 512, 512);

  const randM = mulberry32(445566);
  // Soft cloudy blue-grey Calacatta mineral washes (matching Phase 1 photos!)
  for (let i = 0; i < 28; i++) {
    const x = randM() * 512;
    const y = randM() * 512;
    const r = 65 + randM() * 115;
    const g = mCtx.createRadialGradient(x, y, 5, x, y, r);
    g.addColorStop(0, "rgba(182, 210, 236, 0.38)");
    g.addColorStop(1, "rgba(244, 249, 254, 0)");
    mCtx.fillStyle = g;
    mCtx.fillRect(0, 0, 512, 512);
  }
  // Distinct Calacatta slate-azure diagonal marble veins
  for (let v = 0; v < 18; v++) {
    mCtx.strokeStyle = v % 2 === 0 ? "rgba(132, 168, 204, 0.52)" : "rgba(164, 184, 206, 0.42)";
    mCtx.lineWidth = 1.1 + randM() * 2.4;
    mCtx.beginPath();
    let vx = randM() * 512;
    let vy = 0;
    mCtx.moveTo(vx, vy);
    for (let step = 1; step <= 8; step++) {
      vx += (randM() - 0.38) * 72;
      vy = (step / 8) * 512;
      mCtx.lineTo(vx, vy);
    }
    mCtx.stroke();
  }
  // Rectified luxury marble tile joints
  mCtx.strokeStyle = "rgba(160, 194, 224, 0.5)";
  mCtx.lineWidth = 1.4;
  mCtx.strokeRect(0.5, 0.5, 511, 511);
  mCtx.beginPath();
  mCtx.moveTo(256, 0);
  mCtx.lineTo(256, 512);
  mCtx.moveTo(0, 256);
  mCtx.lineTo(512, 256);
  mCtx.stroke();

  const carraraMarbleMap = new THREE.CanvasTexture(marbleCanvas);
  carraraMarbleMap.colorSpace = THREE.SRGBColorSpace;
  carraraMarbleMap.wrapS = THREE.RepeatWrapping;
  carraraMarbleMap.wrapT = THREE.RepeatWrapping;
  carraraMarbleMap.repeat.set(14, 22);
  carraraMarbleMap.anisotropy = 4;

  const carraraTileRunnerMap = carraraMarbleMap.clone();
  carraraTileRunnerMap.needsUpdate = true;
  carraraTileRunnerMap.repeat.set(2, 18);

  // =========================================================================
  // 5. PLEATED SATIN SILK DRAPERY TEXTURE + BUMP (256x256)
  // =========================================================================
  const silkCanvas = document.createElement("canvas");
  silkCanvas.width = 256;
  silkCanvas.height = 256;
  const sCtx = silkCanvas.getContext("2d")!;
  for (let x = 0; x < 256; x++) {
    const wave = Math.sin((x / 256) * Math.PI * 28) * 0.5 + 0.5;
    const r = Math.round(244 + wave * 11);
    const g = Math.round(249 + wave * 6);
    const b = 255;
    sCtx.fillStyle = `rgb(${r},${g},${b})`;
    sCtx.fillRect(x, 0, 1, 256);
  }
  const pleatedSilkMap = new THREE.CanvasTexture(silkCanvas);
  pleatedSilkMap.colorSpace = THREE.SRGBColorSpace;
  pleatedSilkMap.wrapS = THREE.RepeatWrapping;
  pleatedSilkMap.wrapT = THREE.RepeatWrapping;
  pleatedSilkMap.repeat.set(3, 1);

  const silkBumpCanvas = document.createElement("canvas");
  silkBumpCanvas.width = 256;
  silkBumpCanvas.height = 64;
  const sbCtx = silkBumpCanvas.getContext("2d")!;
  for (let x = 0; x < 256; x++) {
    const v = Math.round((Math.sin((x / 256) * Math.PI * 28) * 0.5 + 0.5) * 255);
    sbCtx.fillStyle = `rgb(${v},${v},${v})`;
    sbCtx.fillRect(x, 0, 1, 64);
  }
  const pleatedSilkBumpMap = new THREE.CanvasTexture(silkBumpCanvas);
  pleatedSilkBumpMap.wrapS = THREE.RepeatWrapping;
  pleatedSilkBumpMap.wrapT = THREE.RepeatWrapping;
  pleatedSilkBumpMap.repeat.set(3, 1);

  // =========================================================================
  // 6. DRY-ICE GROUND MIST CLOUD ALPHA TEXTURE (256x256)
  // =========================================================================
  const mistCanvas = document.createElement("canvas");
  mistCanvas.width = 256;
  mistCanvas.height = 256;
  const mistCtx = mistCanvas.getContext("2d")!;
  const randMist = mulberry32(771122);
  for (let i = 0; i < 18; i++) {
    const ox = 128 + (randMist() - 0.5) * 90;
    const oy = 128 + (randMist() - 0.5) * 90;
    const rad = 52 + randMist() * 54;
    const mg = mistCtx.createRadialGradient(ox, oy, 4, ox, oy, rad);
    mg.addColorStop(0, "rgba(242, 250, 255, 0.26)");
    mg.addColorStop(0.55, "rgba(218, 240, 255, 0.12)");
    mg.addColorStop(1, "rgba(224, 242, 254, 0)");
    mistCtx.fillStyle = mg;
    mistCtx.beginPath();
    mistCtx.arc(ox, oy, rad, 0, Math.PI * 2);
    mistCtx.fill();
  }
  const mistCloudMap = new THREE.CanvasTexture(mistCanvas);
  mistCloudMap.colorSpace = THREE.SRGBColorSpace;

  // =========================================================================
  // 7. DELICATE FLOWER PETAL SPRITE TEXTURE (128x128)
  // =========================================================================
  const petalCanvas = document.createElement("canvas");
  petalCanvas.width = 128;
  petalCanvas.height = 128;
  const pCtx = petalCanvas.getContext("2d")!;
  const pg = pCtx.createRadialGradient(64, 58, 6, 64, 64, 54);
  pg.addColorStop(0, "rgba(255, 255, 255, 0.98)");
  pg.addColorStop(0.65, "rgba(214, 239, 255, 0.92)");
  pg.addColorStop(1, "rgba(186, 230, 253, 0)");
  pCtx.fillStyle = pg;
  pCtx.beginPath();
  pCtx.moveTo(64, 14);
  pCtx.bezierCurveTo(106, 26, 110, 86, 64, 114);
  pCtx.bezierCurveTo(18, 86, 22, 26, 64, 14);
  pCtx.fill();
  const petalSpriteMap = new THREE.CanvasTexture(petalCanvas);
  petalSpriteMap.colorSpace = THREE.SRGBColorSpace;

  // =========================================================================
  // 8. 4-POINT CRYSTAL STARLIGHT GLOW HALO TEXTURE (128x128)
  // =========================================================================
  const starCanvas = document.createElement("canvas");
  starCanvas.width = 128;
  starCanvas.height = 128;
  const stCtx = starCanvas.getContext("2d")!;
  const sg = stCtx.createRadialGradient(64, 64, 1, 64, 64, 62);
  sg.addColorStop(0, "rgba(255, 255, 255, 1)");
  sg.addColorStop(0.22, "rgba(224, 242, 254, 0.72)");
  sg.addColorStop(0.55, "rgba(125, 211, 252, 0.22)");
  sg.addColorStop(1, "rgba(125, 211, 252, 0)");
  stCtx.fillStyle = sg;
  stCtx.fillRect(0, 0, 128, 128);

  // Subtle 4-point optical diffraction cross
  stCtx.fillStyle = "rgba(255, 255, 255, 0.65)";
  stCtx.beginPath();
  stCtx.ellipse(64, 64, 56, 2.2, 0, 0, Math.PI * 2);
  stCtx.fill();
  stCtx.beginPath();
  stCtx.ellipse(64, 64, 2.2, 56, 0, 0, Math.PI * 2);
  stCtx.fill();

  const sparkleGlowMap = new THREE.CanvasTexture(starCanvas);
  sparkleGlowMap.colorSpace = THREE.SRGBColorSpace;

  cachedTextures = {
    hydrangeaBlueMap,
    whiteRoseBabyMap,
    floralBumpMap,
    carraraMarbleMap,
    carraraTileRunnerMap,
    pleatedSilkMap,
    pleatedSilkBumpMap,
    mistCloudMap,
    petalSpriteMap,
    sparkleGlowMap,
  };

  return cachedTextures;
}
