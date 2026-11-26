"use client";

import * as THREE from "three";

/** Deterministic PRNG so the ceiling sky looks identical on every load. */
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
 * Soft pastel sky mural for the barrel-vault ceiling.
 * Texture width maps across the vault (wall to wall), height maps along the hall length,
 * at ~18.5 px per metre both ways so cloud puffs stay round.
 * Deepest pastel blue at the crown, fading to pearl white at the walls, with soft white clouds.
 */
export function createVaultSkyMuralTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 1536;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const sky = ctx.createLinearGradient(0, 0, w, 0);
  sky.addColorStop(0, "#f3f8fe");
  sky.addColorStop(0.22, "#d8eafa");
  sky.addColorStop(0.5, "#bddcf7");
  sky.addColorStop(0.78, "#d8eafa");
  sky.addColorStop(1, "#f3f8fe");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const rand = mulberry32(20261126);

  // Soft cumulus clouds: each cloud is a cluster of overlapping feathered white puffs
  for (let c = 0; c < 46; c++) {
    const cx = 80 + rand() * (w - 160);
    const cy = rand() * h;
    const scale = 0.7 + rand() * 0.9;
    const puffs = 6 + Math.floor(rand() * 5);
    for (let p = 0; p < puffs; p++) {
      const px = cx + (rand() - 0.5) * 170 * scale;
      const py = cy + (rand() - 0.5) * 46 * scale;
      const pr = (34 + rand() * 46) * scale;
      const g = ctx.createRadialGradient(px, py, pr * 0.08, px, py, pr);
      g.addColorStop(0, "rgba(255,255,255,0.62)");
      g.addColorStop(0.55, "rgba(255,255,255,0.26)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Deep Refined Midnight Navy Starry Ceiling Mural:
 * - Desaturated, velvety Midnight Navy depth (no bright electric-blue glare!) so the
 *   white-and-blue wedding stage below stays the clear visual hero
 * - Subtle dusty-indigo & champagne stardust Milky Way ribbon
 * - ~1,500 crisp diamond-white & warm champagne-gold stars
 */
export function createVaultStarrySkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 1536;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  // Refined deep Midnight Navy gradient (muted navy near wall cornice -> velvety obsidian-navy crown)
  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0.0, "#172542");
  bg.addColorStop(0.22, "#0e1a33");
  bg.addColorStop(0.5, "#081124");
  bg.addColorStop(0.78, "#0e1a33");
  bg.addColorStop(1.0, "#172542");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const rand = mulberry32(20261299);

  // Subtle muted indigo-silver & warm champagne stardust Milky Way ribbon (never electric neon)
  for (let i = 0; i < 64; i++) {
    const t = i / 64;
    const ny = t * h;
    const meander = Math.sin(t * Math.PI * 2.4 + 0.6) * 110 + (rand() - 0.5) * 90;
    const nx = w * 0.5 + meander;
    const r = 95 + rand() * 145;

    const neb = ctx.createRadialGradient(nx, ny, r * 0.05, nx, ny, r);
    if (i % 3 === 0) {
      neb.addColorStop(0, "rgba(148, 166, 206, 0.09)");
      neb.addColorStop(0.5, "rgba(86, 108, 152, 0.045)");
      neb.addColorStop(1, "rgba(14, 26, 51, 0)");
    } else if (i % 3 === 1) {
      neb.addColorStop(0, "rgba(222, 206, 172, 0.065)");
      neb.addColorStop(0.5, "rgba(164, 150, 128, 0.03)");
      neb.addColorStop(1, "rgba(14, 26, 51, 0)");
    } else {
      neb.addColorStop(0, "rgba(132, 146, 188, 0.075)");
      neb.addColorStop(0.55, "rgba(68, 86, 128, 0.035)");
      neb.addColorStop(1, "rgba(8, 17, 36, 0)");
    }
    ctx.fillStyle = neb;
    ctx.beginPath();
    ctx.arc(nx, ny, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Refined diamond-white & warm champagne starlight palette (no harsh electric cyan)
  const starColors = [
    [255, 255, 255],
    [255, 248, 232],
    [244, 232, 206],
    [226, 236, 250],
    [248, 244, 238],
  ];

  // 1. 1,220 fine crisp stardust pinpoints (concentrated gently near Milky Way + scattered everywhere)
  for (let i = 0; i < 1220; i++) {
    const inBand = rand() < 0.45;
    const sy = rand() * h;
    const bandCenter = w * 0.5 + Math.sin((sy / h) * Math.PI * 2.4 + 0.6) * 115;
    const sx = inBand
      ? bandCenter + (rand() + rand() - 1.0) * 260
      : rand() * w;
    if (sx < 0 || sx > w) continue;

    const r = 0.55 + rand() * 0.95;
    const alpha = 0.38 + rand() * 0.62;
    const [cr, cg, cb] = starColors[Math.floor(rand() * starColors.length)];
    ctx.fillStyle = `rgba(${cr},${cg},${cb},${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. 260 medium bright stars with delicate soft radial halo
  for (let i = 0; i < 260; i++) {
    const sx = 24 + rand() * (w - 48);
    const sy = 24 + rand() * (h - 48);
    const r = 1.4 + rand() * 1.1;
    const [cr, cg, cb] = starColors[Math.floor(rand() * starColors.length)];

    const halo = ctx.createRadialGradient(sx, sy, r * 0.2, sx, sy, r * 4.2);
    halo.addColorStop(0, `rgba(${cr},${cg},${cb},0.95)`);
    halo.addColorStop(0.35, `rgba(${cr},${cg},${cb},0.35)`);
    halo.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. 42 Hero Stars with crisp 4-point starlight cross-diffraction rays
  for (let i = 0; i < 42; i++) {
    const sx = 50 + rand() * (w - 100);
    const sy = 40 + rand() * (h - 80);
    const spikeLen = 7 + rand() * 8;
    const [cr, cg, cb] = starColors[i % starColors.length];

    const aura = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, spikeLen * 1.1);
    aura.addColorStop(0, "rgba(255,255,255,1)");
    aura.addColorStop(0.25, `rgba(${cr},${cg},${cb},0.55)`);
    aura.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(sx, sy, spikeLen * 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Subtle 4-point diamond starlight cross
    ctx.strokeStyle = `rgba(${cr},${cg},${cb},0.65)`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(sx - spikeLen, sy);
    ctx.lineTo(sx + spikeLen, sy);
    ctx.moveTo(sx, sy - spikeLen);
    ctx.lineTo(sx, sy + spikeLen);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
