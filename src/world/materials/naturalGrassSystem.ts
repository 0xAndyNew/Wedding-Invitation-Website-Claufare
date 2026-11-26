"use client";

import * as THREE from "three";
import { heightCanvasToNormalTexture } from "@/world/materials/pbrMaterialHelpers";

export interface MeadowTurfPBRSuite {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

export interface MeadowGrassObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface MeadowGrassInstanceData {
  matrices: Float32Array;
  colors: Float32Array;
  count: number;
}

let cachedTurfPBR: MeadowTurfPBRSuite | null = null;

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

function createPeriodicValueNoise(seed: number) {
  const rand = mulberry32(seed);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    vals[i] = rand();
    perm[i] = i;
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

  const lattice = (ix: number, iy: number, px: number, py: number) => {
    const wx = ((ix % px) + px) % px;
    const wy = ((iy % py) + py) % py;
    return vals[perm[(perm[wx & 255] + (wy & 255)) & 255]];
  };

  const sample = (x: number, y: number, px: number, py: number) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const a = lattice(x0, y0, px, py);
    const b = lattice(x0 + 1, y0, px, py);
    const c = lattice(x0, y0 + 1, px, py);
    const d = lattice(x0 + 1, y0 + 1, px, py);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };

  const fbm = (u: number, v: number, fx: number, fy: number, octaves = 4) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let cx = fx;
    let cy = fy;
    for (let o = 0; o < octaves; o++) {
      sum += amp * sample(u * cx, v * cy, cx, cy);
      norm += amp;
      amp *= 0.5;
      cx *= 2;
      cy *= 2;
    }
    return sum / (norm || 1);
  };

  return { fbm };
}

/**
 * Generates a seamless 512x512 Natural Meadow Turf & Root-Soil PBR Texture Suite
 * (BaseColor sRGB + Fibrous Normal + Roughness + Crevice AO) to ground the 3D grass blades.
 */
export function getNaturalMeadowTurfPBR(): MeadowTurfPBRSuite {
  if (cachedTurfPBR) return cachedTurfPBR;

  const size = 512;
  const colCanvas = document.createElement("canvas");
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext("2d")!;

  const hCanvas = document.createElement("canvas");
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext("2d")!;

  const rCanvas = document.createElement("canvas");
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext("2d")!;

  const aoCanvas = document.createElement("canvas");
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aoCtx = aoCanvas.getContext("2d")!;

  const colImg = colCtx.createImageData(size, size);
  const hImg = hCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const aoImg = aoCtx.createImageData(size, size);

  const nMacro = createPeriodicValueNoise(73109);
  const nDetail = createPeriodicValueNoise(28411);
  const nThatch = createPeriodicValueNoise(91823);

  // 1. Rich soil + moss + sunlit meadow turf pixel base
  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;

      const patch = nMacro.fbm(u, v, 4, 4, 3);
      const micro = nDetail.fbm(u, v, 18, 18, 3);
      const grain = nThatch.fbm(u, v, 36, 36, 2);

      // Soil crevice peeking between roots when micro < 0.34
      const soilMask = Math.max(0, Math.min(1, (0.38 - micro) / 0.24));
      // Warm sunlit dry thatch / clover-warmth highlights
      const warmSun = Math.max(0, Math.min(1, (patch - 0.42) * 1.9));

      // Natural chlorophyll meadow turf (never artificial teal/mint!)
      let r = 46 + warmSun * 34 + (micro - 0.5) * 28 + (grain - 0.5) * 18;
      let g = 88 + warmSun * 38 + (micro - 0.5) * 34 + (grain - 0.5) * 20;
      let b = 26 + warmSun * 12 + (micro - 0.5) * 14 + (grain - 0.5) * 10;

      // Blend rich loamy dark garden earth in root crevices (#3d3420)
      r = r * (1 - soilMask * 0.65) + 64 * (soilMask * 0.65);
      g = g * (1 - soilMask * 0.65) + 54 * (soilMask * 0.65);
      b = b * (1 - soilMask * 0.65) + 33 * (soilMask * 0.65);

      const hVal = Math.round(Math.max(20, Math.min(240, 75 + micro * 115 + (grain - 0.5) * 45 - soilMask * 55)));
      const roughVal = Math.round(Math.max(175, Math.min(248, 198 + soilMask * 44 - warmSun * 14)));
      const aoVal = Math.round(Math.max(115, Math.min(252, 232 - soilMask * 95 - (1 - micro) * 25)));

      const idx = (py * size + px) * 4;
      colImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      colImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      colImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      colImg.data[idx + 3] = 255;

      hImg.data[idx] = hVal;
      hImg.data[idx + 1] = hVal;
      hImg.data[idx + 2] = hVal;
      hImg.data[idx + 3] = 255;

      rImg.data[idx] = roughVal;
      rImg.data[idx + 1] = roughVal;
      rImg.data[idx + 2] = roughVal;
      rImg.data[idx + 3] = 255;

      aoImg.data[idx] = aoVal;
      aoImg.data[idx + 1] = aoVal;
      aoImg.data[idx + 2] = aoVal;
      aoImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  // 2. Paint thousands of seamless crisp fibrous turf blades & thatch strokes onto Color + Height
  const rand = mulberry32(449911);
  const strokeColors = [
    "rgba(42, 78, 22, 0.72)",
    "rgba(58, 102, 29, 0.72)",
    "rgba(76, 122, 36, 0.68)",
    "rgba(96, 138, 44, 0.62)",
    "rgba(33, 62, 17, 0.76)",
    "rgba(116, 134, 54, 0.42)", // subtle sunlit dry meadow wisp
  ];

  const drawWrappedStroke = (
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    cx: number,
    cy: number,
  ) => {
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        const bx = x0 + ox;
        const by = y0 + oy;
        if (bx < -24 || bx > size + 24 || by < -24 || by > size + 24) continue;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(cx + ox, cy + oy, x1 + ox, y1 + oy);
        ctx.stroke();
      }
    }
  };

  for (let i = 0; i < 4200; i++) {
    const x0 = rand() * size;
    const y0 = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 6 + rand() * 14;
    const bend = (rand() - 0.5) * 6;
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;
    const cx = (x0 + x1) * 0.5 - Math.sin(ang) * bend;
    const cy = (y0 + y1) * 0.5 + Math.cos(ang) * bend;
    const lw = 0.8 + rand() * 1.4;

    colCtx.strokeStyle = strokeColors[Math.floor(rand() * strokeColors.length)];
    colCtx.lineWidth = lw;
    colCtx.lineCap = "round";
    drawWrappedStroke(colCtx, x0, y0, x1, y1, cx, cy);

    const hv = 148 + Math.floor(rand() * 92);
    hCtx.strokeStyle = `rgba(${hv},${hv},${hv},0.55)`;
    hCtx.lineWidth = lw;
    hCtx.lineCap = "round";
    drawWrappedStroke(hCtx, x0, y0, x1, y1, cx, cy);
  }

  const repeatX = 5;
  const repeatY = 4;

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 8;

  const normalMap = heightCanvasToNormalTexture(hCanvas, 2.15, repeatX, repeatY);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = 8;

  const aoMap = new THREE.CanvasTexture(aoCanvas);
  aoMap.colorSpace = THREE.NoColorSpace;
  aoMap.wrapS = THREE.RepeatWrapping;
  aoMap.wrapT = THREE.RepeatWrapping;
  aoMap.repeat.set(repeatX, repeatY);
  aoMap.anisotropy = 4;

  cachedTurfPBR = { map, normalMap, roughnessMap, aoMap };
  return cachedTurfPBR;
}

/**
 * Builds a single natural 3D Meadow Grass Tuft BufferGeometry composed of 7 organically varied,
 * gracefully arching tapered 3D blades (base height ~15-22cm) with baked root-to-tip vertex colors
 * and soft upward-blended normals for silky dappled shadow reception.
 */
export function createMeadowGrassTuftGeometry(): THREE.BufferGeometry {
  const rand = mulberry32(202607);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cRoot = new THREE.Color("#1c3910");
  const cMidLow = new THREE.Color("#3b6e20");
  const cMidHigh = new THREE.Color("#639c32");
  const cTipLush = new THREE.Color("#93bf47");
  const cTipWarm = new THREE.Color("#a8c250");
  const cTmp = new THREE.Color();

  // 7 blades per tuft: 2 tall graceful meadow stems + 3 mid-tier arching blades + 2 lush low filler blades
  const bladeSpecs = [
    { h: 0.225, w: 0.021, lean: 0.088, spread: 0.014, ang: 0.15, warm: false },
    { h: 0.21, w: 0.02, lean: 0.095, spread: 0.018, ang: 2.35, warm: true },
    { h: 0.185, w: 0.022, lean: 0.082, spread: 0.028, ang: 4.15, warm: false },
    { h: 0.175, w: 0.021, lean: 0.09, spread: 0.032, ang: 1.22, warm: false },
    { h: 0.165, w: 0.022, lean: 0.078, spread: 0.03, ang: 3.3, warm: true },
    { h: 0.145, w: 0.024, lean: 0.068, spread: 0.038, ang: 5.25, warm: false },
    { h: 0.135, w: 0.024, lean: 0.062, spread: 0.036, ang: 0.72, warm: false },
  ];

  const up = new THREE.Vector3(0, 1, 0);
  const nTmp = new THREE.Vector3();

  bladeSpecs.forEach((b) => {
    const yaw = b.ang + (rand() - 0.5) * 0.28;
    const ca = Math.cos(yaw);
    const sa = Math.sin(yaw);
    // Outward lean direction (ca, 0, sa); blade width tangent (-sa, 0, ca)
    const ox = ca * b.spread;
    const oz = sa * b.spread;
    const tx = -sa;
    const tz = ca;

    const tipColor = b.warm ? cTipWarm : cTipLush;
    const baseIdx = positions.length / 3;

    // 3 paired rings (t = 0.0, 0.36, 0.72) + 1 sharp pointed apex (t = 1.0) = 7 verts, 5 tris
    const rings: [number, number, number][] = [
      [0.0, 1.0, -0.014], // buried slightly into turf so roots never float
      [0.36, 0.78, b.h * 0.37],
      [0.72, 0.44, b.h * 0.74],
    ];

    rings.forEach(([t, wFrac, yPos], rIdx) => {
      const bend = t * t * b.lean;
      const halfW = b.w * 0.5 * wFrac;
      const cx = ox + ca * bend;
      const cz = oz + sa * bend;

      if (rIdx === 0) cTmp.copy(cRoot);
      else if (rIdx === 1) cTmp.copy(cMidLow);
      else cTmp.copy(cMidHigh);

      // Soft normal blended 62% upward + 38% outward so meadow catches smooth sunlight & shadows
      nTmp.set(ca * 0.38, 0.92, sa * 0.38).lerp(up, 0.42).normalize();

      // Left vertex
      positions.push(cx - tx * halfW, yPos, cz - tz * halfW);
      normals.push(nTmp.x, nTmp.y, nTmp.z);
      uvs.push(0, t);
      colors.push(cTmp.r, cTmp.g, cTmp.b);

      // Right vertex
      positions.push(cx + tx * halfW, yPos, cz + tz * halfW);
      normals.push(nTmp.x, nTmp.y, nTmp.z);
      uvs.push(1, t);
      colors.push(cTmp.r, cTmp.g, cTmp.b);
    });

    // Pointed gracefully drooping meadow tip (t = 1.0)
    const tipBend = b.lean * 1.18;
    positions.push(ox + ca * tipBend, b.h * 0.96, oz + sa * tipBend);
    nTmp.set(ca * 0.25, 0.96, sa * 0.25).normalize();
    normals.push(nTmp.x, nTmp.y, nTmp.z);
    uvs.push(0.5, 1.0);
    colors.push(tipColor.r, tipColor.g, tipColor.b);

    // 2 quads (4 tris) + 1 tip triangle = 5 triangles per blade
    indices.push(
      baseIdx + 0, baseIdx + 1, baseIdx + 3,
      baseIdx + 0, baseIdx + 3, baseIdx + 2,
      baseIdx + 2, baseIdx + 3, baseIdx + 5,
      baseIdx + 2, baseIdx + 5, baseIdx + 4,
      baseIdx + 4, baseIdx + 5, baseIdx + 6,
    );
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Creates a GPU-animated, sunlit backlit-translucent MeshStandardMaterial for instanced 3D meadow grass.
 * Shares `timeUniform` with the courtyard sakura trees so the entire garden breathes in one breeze.
 */
export function createNaturalGrassBladeMaterial(
  sunWorldDir: THREE.Vector3,
  timeUniform: { value: number },
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.62,
  });

  const sunVec = sunWorldDir.clone().normalize();
  const sssTint = new THREE.Color("#d9f27a");

  mat.customProgramCacheKey = () => "wedding-natural-meadow-grass-v1";
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = timeUniform;
    shader.uniforms.uSunWorldDir = { value: sunVec };
    shader.uniforms.uGrassSssTint = { value: sssTint };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform float uWindTime;
        uniform vec3 uSunWorldDir;
        varying vec3 vGrassSunViewDir;
        varying float vBladeTip;
        `,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        #include <begin_vertex>
        vec3 grassOriginW = vec3( 0.0 );
        #ifdef USE_INSTANCING
          grassOriginW = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
        #endif

        // Smooth rolling wind ripples sweeping diagonally across all 6 meadow beds
        float tipMask = pow( clamp( uv.y, 0.0, 1.0 ), 1.65 );
        float waveA = sin( uWindTime * 1.45 + grassOriginW.x * 0.42 + grassOriginW.z * 0.31 );
        float waveB = sin( uWindTime * 2.35 - grassOriginW.x * 0.78 + grassOriginW.z * 0.62 + 1.4 );
        float flutter = sin( uWindTime * 4.2 + grassOriginW.x * 2.1 + grassOriginW.z * 1.9 ) * 0.18;
        float gust = waveA * 0.58 + waveB * 0.32 + flutter;

        // Bend tip gracefully with slight realistic vertical droop when flexing in the breeze
        float swayX = gust * 0.068 * tipMask;
        float swayZ = ( waveA * 0.45 - waveB * 0.25 ) * 0.048 * tipMask;
        transformed.x += swayX;
        transformed.z += swayZ;
        transformed.y -= ( swayX * swayX + swayZ * swayZ ) * 1.65;

        vGrassSunViewDir = normalize( ( viewMatrix * vec4( uSunWorldDir, 0.0 ) ).xyz );
        vBladeTip = clamp( uv.y, 0.0, 1.0 );
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform vec3 uGrassSssTint;
        varying vec3 vGrassSunViewDir;
        varying float vBladeTip;
        `,
      )
      .replace(
        "vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;",
        /* glsl */ `
        vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;

        // Warm morning sunlight glowing translucently through thin upper meadow grass blades
        vec3 gSunDir = normalize( vGrassSunViewDir );
        float backGlow = pow( clamp( dot( -geometryViewDir, gSunDir ), 0.0, 1.0 ), 2.2 );
        float wrapLight = clamp( ( dot( geometryNormal, gSunDir ) + 0.55 ) / 1.55, 0.0, 1.0 );
        float tipSunMask = smoothstep( 0.18, 1.0, vBladeTip );
        totalDiffuse += diffuseColor.rgb * uGrassSssTint * ( backGlow * 0.42 + wrapLight * 0.16 ) * tipSunMask * 0.55;
        `,
      );
  };

  return mat;
}

/**
 * Generates deterministic, organically clustered 3D meadow grass instance transforms and
 * macro-patch + contact-AO instance colors across all parterre garden beds.
 */
export function generateParterreGrassInstances(
  beds: [number, number][],
  baseY: number,
  bedWidth: number,
  bedDepth: number,
  obstacles: MeadowGrassObstacle[],
  qualityTier: "high" | "balanced",
): MeadowGrassInstanceData {
  const rand = mulberry32(998877);
  const cols = qualityTier === "high" ? 44 : 31;
  const rows = qualityTier === "high" ? 38 : 27;
  const maxTotal = beds.length * cols * rows;

  const matrices = new Float32Array(maxTotal * 16);
  const colors = new Float32Array(maxTotal * 3);

  const innerW = bedWidth - 0.16;
  const innerD = bedDepth - 0.16;
  const cellW = innerW / cols;
  const cellD = innerD / rows;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const cMeadowRich = new THREE.Color("#ffffff");
  const cMeadowSun = new THREE.Color("#f6ffd6");
  const cMeadowCool = new THREE.Color("#dff2d8");
  const cMeadowWarm = new THREE.Color("#fff7cf");

  let count = 0;

  beds.forEach(([bx, bz], bedIdx) => {
    // Filter obstacles belonging to this bed for fast distance checks
    const localObs = obstacles.filter(
      (o) => Math.abs(o.x - bx) < bedWidth * 0.7 && Math.abs(o.z - bz) < bedDepth * 0.7,
    );

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Jittered stratified grid prevents bare bald patches AND eliminates any grid pattern
        const lx = -innerW * 0.5 + (c + 0.1 + rand() * 0.8) * cellW;
        const lz = -innerD * 0.5 + (r + 0.1 + rand() * 0.8) * cellD;
        const wx = bx + lx;
        const wz = bz + lz;

        // Check proximity to large rose clumps for organic thinning inside solid cores & contact AO at skirts
        let minRatio = 999;
        for (let k = 0; k < localObs.length; k++) {
          const ob = localObs[k];
          const dx = wx - ob.x;
          const dz = wz - ob.z;
          const dist = Math.hypot(dx, dz);
          const ratio = dist / ob.radius;
          if (ratio < minRatio) minRatio = ratio;
        }

        // Skip dead-center inside opaque flower bush hearts (saves GPU tris for visible meadow)
        if (minRatio < 0.36 && rand() < 0.82) continue;

        // Smooth macro-meadow variation (sunlit patches, taller flowing drifts, border trimming)
        const macroPatch =
          0.5 +
          0.28 * Math.sin(wx * 0.48 + wz * 0.36 + bedIdx * 1.3) +
          0.22 * Math.cos(wx * 0.85 - wz * 0.72);

        // Slightly softer/shorter right next to the carved marble curb so blades frame stone neatly
        const edgeDistX = innerW * 0.5 - Math.abs(lx);
        const edgeDistZ = innerD * 0.5 - Math.abs(lz);
        const edgeFactor = Math.min(1, Math.min(edgeDistX, edgeDistZ) / 0.35);

        // Balanced mode uses slightly wider tufts so visual density stays lush with half the instances
        const widthBoost = qualityTier === "high" ? 1.0 : 1.32;
        const sx = (0.9 + rand() * 0.45) * widthBoost;
        const sz = (0.9 + rand() * 0.45) * widthBoost;
        // Flowing 15-22cm meadow height profile (slightly taller in organic mid-meadow & around rose skirts)
        const skirtLift = minRatio < 1.15 ? 1.08 : 1.0;
        const sy = (0.82 + macroPatch * 0.26 + rand() * 0.24) * (0.78 + 0.22 * edgeFactor) * skirtLift;

        dummy.position.set(wx, baseY, wz);
        dummy.rotation.set(
          (rand() - 0.5) * 0.14,
          rand() * Math.PI * 2,
          (rand() - 0.5) * 0.14,
        );
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        dummy.matrix.toArray(matrices, count * 16);

        // Organic meadow tinting + subtle grounded contact-AO darkening around rose bush skirts & marble curb
        if (macroPatch > 0.7) {
          col.copy(cMeadowSun).lerp(cMeadowWarm, (macroPatch - 0.7) * 1.4);
        } else if (macroPatch < 0.35) {
          col.copy(cMeadowCool);
        } else {
          col.copy(cMeadowRich).lerp(cMeadowSun, (macroPatch - 0.35) * 0.8);
        }

        const clumpAo = minRatio < 1.15 ? THREE.MathUtils.lerp(0.68, 1.0, THREE.MathUtils.clamp((minRatio - 0.3) / 0.85, 0, 1)) : 1.0;
        const curbAo = 0.86 + 0.14 * edgeFactor;
        const microShade = 0.92 + rand() * 0.14;
        col.multiplyScalar(clumpAo * curbAo * microShade);

        colors[count * 3] = col.r;
        colors[count * 3 + 1] = col.g;
        colors[count * 3 + 2] = col.b;
        count++;
      }
    }
  });

  return {
    matrices: matrices.subarray(0, count * 16),
    colors: colors.subarray(0, count * 3),
    count,
  };
}
