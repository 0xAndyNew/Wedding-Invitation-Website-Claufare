"use client";

import * as THREE from "three";

export type FishSpeciesId = "kohaku" | "sanke" | "ogon" | "asagi" | "oranda" | "calico";

function mergeFishParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of parts) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint16Array(totalIndices);

  let vOff = 0;
  let iOff = 0;

  for (const g of parts) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const i3 = (vOff + i) * 3;
      const i2 = (vOff + i) * 2;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);
      normals[i3] = norm.getX(i);
      normals[i3 + 1] = norm.getY(i);
      normals[i3 + 2] = norm.getZ(i);
      uvs[i2] = uv.getX(i);
      uvs[i2 + 1] = uv.getY(i);
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        indices[iOff + i] = g.index.getX(i) + vOff;
      }
      iOff += g.index.count;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOff + i] = vOff + i;
      }
      iOff += pos.count;
    }
    vOff += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds a smooth sculpted organic fish fuselage along local Z (+Z nose -> -Z tail peduncle).
 * UV convention:
 * - u: 0.0 (tail) -> 1.0 (nose)
 * - v: 0.5 = top dorsal spine (center of texture), 0.25/0.75 = left/right flanks, 0/1 = belly
 */
function buildOrganicFishBody(
  profile: [number, number, number, number][], // [z, halfWidthX, halfHeightY, yCenterOffset]
  ringSegments = 16,
): THREE.BufferGeometry {
  const sliceCount = profile.length;
  const vertCount = sliceCount * (ringSegments + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const zMin = profile[0][0];
  const zMax = profile[sliceCount - 1][0];
  const zSpan = Math.max(0.001, zMax - zMin);

  let vIdx = 0;
  for (let s = 0; s < sliceCount; s++) {
    const [z, rx, ry, yOff] = profile[s];
    const u = (z - zMin) / zSpan;
    for (let r = 0; r <= ringSegments; r++) {
      const v = r / ringSegments;
      // v = 0 -> belly (-PI), v = 0.5 -> dorsal top (0), v = 1 -> belly (+PI)
      const theta = (v - 0.5) * Math.PI * 2;
      const x = Math.sin(theta) * rx;
      const y = Math.cos(theta) * ry + yOff;

      const i3 = vIdx * 3;
      const i2 = vIdx * 2;
      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = z;
      uvs[i2] = 0.22 + u * 0.78; // reserve u in [0..0.22] for translucent flowing fins/tail
      uvs[i2 + 1] = v;
      vIdx++;
    }
  }

  const stride = ringSegments + 1;
  for (let s = 0; s < sliceCount - 1; s++) {
    for (let r = 0; r < ringSegments; r++) {
      const a = s * stride + r;
      const b = (s + 1) * stride + r;
      const c = (s + 1) * stride + (r + 1);
      const d = s * stride + (r + 1);
      indices.push(a, c, b, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to create a graceful sculpted double-sided fin patch mapped into the fin UV strip (u in [0.02..0.20]).
 */
function buildFinMesh(
  verts: [number, number, number][],
  uvCoords: [number, number][],
  tris: [number, number, number][],
): THREE.BufferGeometry {
  const n = verts.length;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    positions[i * 3] = verts[i][0];
    positions[i * 3 + 1] = verts[i][1];
    positions[i * 3 + 2] = verts[i][2];
    uvs[i * 2] = uvCoords[i][0];
    uvs[i * 2 + 1] = uvCoords[i][1];

    const b = n + i;
    positions[b * 3] = verts[i][0];
    positions[b * 3 + 1] = verts[i][1];
    positions[b * 3 + 2] = verts[i][2];
    uvs[b * 2] = uvCoords[i][0];
    uvs[b * 2 + 1] = uvCoords[i][1];
  }

  for (const [a, b, c] of tris) {
    indices.push(a, b, c);
    indices.push(n + a, n + c, n + b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 1. Graceful Sleek Japanese/Royal Koi Geometry (length ~1.06 units along Z, broad pectorals & forked caudal tail).
 */
export function createKoiFishGeometry(): THREE.BufferGeometry {
  const body = buildOrganicFishBody(
    [
      [-0.35, 0.012, 0.028, 0.0],
      [-0.28, 0.026, 0.046, 0.0],
      [-0.18, 0.052, 0.072, 0.004],
      [-0.06, 0.082, 0.098, 0.006],
      [0.08, 0.104, 0.112, 0.006],
      [0.20, 0.106, 0.108, 0.003],
      [0.31, 0.088, 0.088, -0.002],
      [0.40, 0.058, 0.060, -0.006],
      [0.46, 0.026, 0.030, -0.010],
      [0.49, 0.004, 0.008, -0.012],
    ],
    16,
  );

  // Forked fan caudal tail fin (z: -0.32 -> -0.58)
  const tail = buildFinMesh(
    [
      [0, 0.028, -0.32],
      [0, -0.028, -0.32],
      [0, 0.135, -0.56],
      [0, 0.012, -0.45],
      [0, -0.125, -0.56],
      [0.012, 0.075, -0.44],
      [-0.012, -0.07, -0.44],
    ],
    [
      [0.19, 0.56],
      [0.19, 0.44],
      [0.02, 0.88],
      [0.09, 0.50],
      [0.02, 0.12],
      [0.10, 0.72],
      [0.10, 0.28],
    ],
    [
      [0, 5, 2],
      [0, 3, 5],
      [0, 1, 3],
      [1, 6, 3],
      [1, 4, 6],
    ],
  );

  // Swept dorsal fin along top spine
  const dorsal = buildFinMesh(
    [
      [0, 0.108, 0.14],
      [0, 0.094, -0.04],
      [0, 0.064, -0.20],
      [0, 0.195, 0.05],
      [0, 0.165, -0.15],
    ],
    [
      [0.19, 0.50],
      [0.16, 0.50],
      [0.14, 0.50],
      [0.04, 0.72],
      [0.03, 0.62],
    ],
    [
      [0, 3, 1],
      [1, 3, 4],
      [1, 4, 2],
    ],
  );

  // Broad graceful twin pectoral fins (super visible from overhead!)
  const makePectoral = (side: 1 | -1) =>
    buildFinMesh(
      [
        [side * 0.088, -0.028, 0.24],
        [side * 0.086, -0.042, 0.11],
        [side * 0.245, -0.055, 0.15],
        [side * 0.255, -0.072, 0.01],
        [side * 0.165, -0.068, -0.04],
      ],
      [
        [0.19, 0.50],
        [0.19, 0.44],
        [0.05, 0.72],
        [0.02, 0.55],
        [0.06, 0.35],
      ],
      [
        [0, 2, 1],
        [1, 2, 3],
        [1, 3, 4],
      ],
    );

  // Smaller rear pelvic fins
  const makePelvic = (side: 1 | -1) =>
    buildFinMesh(
      [
        [side * 0.045, -0.068, -0.02],
        [side * 0.032, -0.062, -0.14],
        [side * 0.135, -0.095, -0.10],
        [side * 0.115, -0.095, -0.19],
      ],
      [
        [0.19, 0.45],
        [0.17, 0.42],
        [0.04, 0.58],
        [0.03, 0.38],
      ],
      [
        [0, 2, 1],
        [1, 2, 3],
      ],
    );

  return mergeFishParts([
    body,
    tail,
    dorsal,
    makePectoral(1),
    makePectoral(-1),
    makePelvic(1),
    makePelvic(-1),
  ]);
}

/**
 * 2. Plump Ornate Fantail Goldfish (Oranda / Ryukin / Calico) with Double Flowing Veil Tail!
 */
export function createFantailGoldfishGeometry(): THREE.BufferGeometry {
  const body = buildOrganicFishBody(
    [
      [-0.22, 0.018, 0.036, 0.0],
      [-0.14, 0.068, 0.092, 0.006],
      [-0.02, 0.128, 0.146, 0.012],
      [0.11, 0.148, 0.156, 0.008],
      [0.23, 0.124, 0.126, 0.0],
      [0.32, 0.074, 0.078, -0.008],
      [0.37, 0.024, 0.032, -0.012],
      [0.39, 0.004, 0.008, -0.014],
    ],
    16,
  );

  // Twin splayed butterfly veil-tail lobes (super recognizable fluttering goldfish tail!)
  const makeVeilLobe = (side: 1 | -1) =>
    buildFinMesh(
      [
        [0, 0.035, -0.20],
        [0, -0.035, -0.20],
        [side * 0.09, 0.12, -0.38],
        [side * 0.08, -0.11, -0.38],
        [side * 0.18, 0.16, -0.58],
        [side * 0.13, 0.01, -0.50],
        [side * 0.17, -0.15, -0.57],
      ],
      [
        [0.19, 0.56],
        [0.19, 0.44],
        [0.10, 0.78],
        [0.10, 0.22],
        [0.02, 0.90],
        [0.06, 0.50],
        [0.02, 0.12],
      ],
      [
        [0, 2, 1],
        [1, 2, 3],
        [2, 4, 5],
        [2, 5, 3],
        [3, 5, 6],
      ],
    );

  // Tall flowing dorsal sail fin
  const dorsal = buildFinMesh(
    [
      [0, 0.148, 0.14],
      [0, 0.140, -0.02],
      [0, 0.088, -0.15],
      [0, 0.275, 0.04],
      [0, 0.235, -0.14],
    ],
    [
      [0.19, 0.50],
      [0.16, 0.50],
      [0.14, 0.50],
      [0.03, 0.78],
      [0.02, 0.62],
    ],
    [
      [0, 3, 1],
      [1, 3, 4],
      [1, 4, 2],
    ],
  );

  // Broad delicate twin pectorals
  const makePectoral = (side: 1 | -1) =>
    buildFinMesh(
      [
        [side * 0.115, -0.045, 0.18],
        [side * 0.105, -0.065, 0.05],
        [side * 0.285, -0.082, 0.08],
        [side * 0.265, -0.105, -0.08],
        [side * 0.165, -0.095, -0.10],
      ],
      [
        [0.19, 0.50],
        [0.19, 0.42],
        [0.04, 0.72],
        [0.02, 0.52],
        [0.06, 0.34],
      ],
      [
        [0, 2, 1],
        [1, 2, 3],
        [1, 3, 4],
      ],
    );

  return mergeFishParts([
    body,
    makeVeilLobe(1),
    makeVeilLobe(-1),
    dorsal,
    makePectoral(1),
    makePectoral(-1),
  ]);
}

function drawScales(ctx: CanvasRenderingContext2D, w: number, h: number, strokeStyle: string) {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = 1.2;
  const xStart = Math.floor(w * 0.24);
  const xEnd = Math.floor(w * 0.84);
  const stepX = 16;
  const stepY = 14;
  for (let row = 0; row * stepY < h; row++) {
    const y = row * stepY;
    const xOff = (row % 2) * (stepX * 0.5);
    for (let x = xStart + xOff; x < xEnd; x += stepX) {
      ctx.beginPath();
      ctx.arc(x, y, 8, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawFishEyes(ctx: CanvasRenderingContext2D, w: number, h: number, irisColor = "#ffd966") {
  // Symmetric eyes near nose (u ~ 0.87) on upper-flanks (v ~ 0.36 & 0.64)
  const ex = w * 0.87;
  for (const ey of [h * 0.35, h * 0.65]) {
    ctx.fillStyle = irisColor;
    ctx.beginPath();
    ctx.arc(ex, ey, 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#0e121a";
    ctx.beginPath();
    ctx.arc(ex + 1, ey, 4.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ex + 2.5, ey - 1.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFinRays(ctx: CanvasRenderingContext2D, w: number, h: number, baseCol: string, tipCol: string, rayCol: string) {
  const finW = Math.floor(w * 0.22);
  const g = ctx.createLinearGradient(0, 0, finW, 0);
  g.addColorStop(0, tipCol);
  g.addColorStop(0.65, baseCol);
  g.addColorStop(1, baseCol);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, finW, h);

  ctx.strokeStyle = rayCol;
  ctx.lineWidth = 1.5;
  for (let y = 8; y < h; y += 11) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(finW, y + Math.sin(y * 0.08) * 6);
    ctx.stroke();
  }
}

function buildSpeciesTexture(species: FishSpeciesId): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  if (species === "kohaku") {
    // Snow-white pearl base + bold vivid vermilion-red Kohaku dorsal saddles & crown spot
    ctx.fillStyle = "#fbfdff";
    ctx.fillRect(0, 0, w, h);
    drawFinRays(ctx, w, h, "#fff7f2", "#ffd5c4", "rgba(255,140,95,0.35)");

    const patches: [number, number, number, number, number][] = [
      [w * 0.86, h * 0.50, 34, 24, 0.0], // Iconic Tancho crown patch
      [w * 0.66, h * 0.48, 66, 62, 0.15],
      [w * 0.47, h * 0.53, 56, 56, -0.2],
      [w * 0.30, h * 0.49, 34, 34, 0.1],
    ];
    for (const [px, py, rx, ry, rot] of patches) {
      const grad = ctx.createRadialGradient(px, py, 6, px, py, Math.max(rx, ry));
      grad.addColorStop(0, "#ff2b12");
      grad.addColorStop(0.78, "#f0220a");
      grad.addColorStop(1, "rgba(240, 34, 10, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    }
    drawScales(ctx, w, h, "rgba(180, 195, 215, 0.25)");
    drawFishEyes(ctx, w, h, "#ffe082");
  } else if (species === "sanke") {
    // Classic 3-color Taisho Sanke: snow white + scarlet-orange + jet-black sumi markings
    ctx.fillStyle = "#fafcff";
    ctx.fillRect(0, 0, w, h);
    drawFinRays(ctx, w, h, "#fff9f5", "#ffe0cc", "rgba(35,40,55,0.32)");

    const reds: [number, number, number, number][] = [
      [w * 0.78, h * 0.50, 48, 44],
      [w * 0.55, h * 0.47, 58, 56],
      [w * 0.34, h * 0.52, 42, 40],
    ];
    for (const [px, py, rx, ry] of reds) {
      ctx.fillStyle = "#ff3b14";
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    const blacks: [number, number, number, number][] = [
      [w * 0.70, h * 0.40, 22, 18],
      [w * 0.62, h * 0.61, 26, 20],
      [w * 0.46, h * 0.43, 24, 17],
      [w * 0.38, h * 0.58, 20, 16],
      [w * 0.28, h * 0.47, 16, 14],
    ];
    for (const [px, py, rx, ry] of blacks) {
      ctx.fillStyle = "#171c26";
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, -0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    drawScales(ctx, w, h, "rgba(160, 175, 195, 0.24)");
    drawFishEyes(ctx, w, h, "#ffd54f");
  } else if (species === "ogon") {
    // Luminous Imperial Yamabuki Gold Koi
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#fff2a6");
    g.addColorStop(0.28, "#ffc629");
    g.addColorStop(0.5, "#ffae00");
    g.addColorStop(0.72, "#ffc629");
    g.addColorStop(1, "#fff2a6");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    drawFinRays(ctx, w, h, "#ffd859", "#fff4c2", "rgba(210,130,0,0.38)");
    drawScales(ctx, w, h, "rgba(180, 105, 0, 0.32)");
    drawFishEyes(ctx, w, h, "#fff5cc");
  } else if (species === "asagi") {
    // Elegant Asagi Koi: Sky-sapphire blue diamond dorsal scales + fiery tangerine-orange flanks & fins
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#ff7824");
    g.addColorStop(0.24, "#ff5b14");
    g.addColorStop(0.36, "#3b92f5");
    g.addColorStop(0.5, "#1f5fd6");
    g.addColorStop(0.64, "#3b92f5");
    g.addColorStop(0.76, "#ff5b14");
    g.addColorStop(1, "#ff7824");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    drawFinRays(ctx, w, h, "#ff7a29", "#ffd0a6", "rgba(220,70,0,0.4)");

    // Silver-white head nose tip
    ctx.fillStyle = "#e6f2ff";
    ctx.beginPath();
    ctx.ellipse(w * 0.90, h * 0.50, 42, 44, 0, 0, Math.PI * 2);
    ctx.fill();

    drawScales(ctx, w, h, "rgba(210, 238, 255, 0.42)");
    drawFishEyes(ctx, w, h, "#ffe082");
  } else if (species === "oranda") {
    // Vivid Crimson-Tangerine & Pearl-White Oranda Fantail Goldfish
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#fff5eb");
    g.addColorStop(0.25, "#ff7a1f");
    g.addColorStop(0.5, "#ff3b0f");
    g.addColorStop(0.75, "#ff7a1f");
    g.addColorStop(1, "#fff5eb");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    drawFinRays(ctx, w, h, "#fff0e6", "#ffb085", "rgba(255,100,40,0.42)");

    // Pearl white saddle contrast
    ctx.fillStyle = "rgba(255, 252, 248, 0.88)";
    ctx.beginPath();
    ctx.ellipse(w * 0.54, h * 0.50, 42, 56, 0.1, 0, Math.PI * 2);
    ctx.fill();
    // Bright cherry-red crown wen
    ctx.fillStyle = "#ff1f0a";
    ctx.beginPath();
    ctx.ellipse(w * 0.87, h * 0.50, 32, 30, 0, 0, Math.PI * 2);
    ctx.fill();

    drawScales(ctx, w, h, "rgba(255, 225, 190, 0.34)");
    drawFishEyes(ctx, w, h, "#ffe699");
  } else {
    // Shubunkin / Calico Multicolor Mosaic: Turquoise Blue + Tangerine + Gold + Pearl + Black Speckles
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#eef9ff");
    g.addColorStop(0.32, "#42c8f5");
    g.addColorStop(0.5, "#1e9de8");
    g.addColorStop(0.68, "#42c8f5");
    g.addColorStop(1, "#eef9ff");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    drawFinRays(ctx, w, h, "#c8f0ff", "#ffcf9e", "rgba(40,120,180,0.35)");

    const blotches: [number, number, number, number, string][] = [
      [w * 0.78, h * 0.47, 46, 36, "#ff6814"],
      [w * 0.58, h * 0.56, 44, 38, "#ffd029"],
      [w * 0.42, h * 0.44, 48, 36, "#ff4726"],
      [w * 0.66, h * 0.38, 32, 26, "#ffffff"],
      [w * 0.32, h * 0.54, 36, 30, "#ff9e22"],
    ];
    for (const [px, py, rx, ry, col] of blotches) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const speckles: [number, number, number][] = [
      [w * 0.72, h * 0.52, 11],
      [w * 0.61, h * 0.42, 13],
      [w * 0.51, h * 0.59, 12],
      [w * 0.44, h * 0.51, 10],
      [w * 0.36, h * 0.42, 11],
      [w * 0.28, h * 0.50, 9],
      [w * 0.82, h * 0.58, 8],
    ];
    ctx.fillStyle = "#181e2c";
    for (const [sx, sy, sr] of speckles) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    drawScales(ctx, w, h, "rgba(255, 255, 255, 0.28)");
    drawFishEyes(ctx, w, h, "#ffe082");
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

let cachedFishTextures: Record<FishSpeciesId, THREE.CanvasTexture> | null = null;

export function getFountainFishTextures(): Record<FishSpeciesId, THREE.CanvasTexture> {
  if (cachedFishTextures) return cachedFishTextures;
  cachedFishTextures = {
    kohaku: buildSpeciesTexture("kohaku"),
    sanke: buildSpeciesTexture("sanke"),
    ogon: buildSpeciesTexture("ogon"),
    asagi: buildSpeciesTexture("asagi"),
    oranda: buildSpeciesTexture("oranda"),
    calico: buildSpeciesTexture("calico"),
  };
  return cachedFishTextures;
}
