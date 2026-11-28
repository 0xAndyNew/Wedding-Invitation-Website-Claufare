"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface GardenButterfliesProps {
  beds: [number, number][];
  baseY: number;
  qualityTier: "high" | "balanced";
  wireframe?: boolean;
  perBedHigh?: number;
  perBedBalanced?: number;
  spreadX?: number;
  spreadZ?: number;
  ampXRange?: [number, number];
  ampZRange?: [number, number];
  heightRange?: [number, number];
  scaleRange?: [number, number];
  seed?: number;
}

interface ButterflyFlightSpec {
  bedX: number;
  bedZ: number;
  ampX: number;
  ampZ: number;
  freqX: number;
  freqZ: number;
  phaseX: number;
  phaseZ: number;
  baseH: number;
  ampY: number;
  freqY: number;
  phaseY: number;
  scale: number;
  flapPhase: number;
  flapSpeed: number;
  colorHex: string;
}

const NOOP_RAYCAST = () => null;

// 6 Luminous Iridescent & Pastel Butterfly Varieties harmonizing with the Rose Garden
const BUTTERFLY_COLORS = [
  "#2ec4ff", // Vivid Morpho Blue
  "#ff7ab8", // Lotus Pink
  "#ffd03b", // Golden Swallowtail
  "#b48aff", // Lavender
  "#3be3c4", // Jade Aqua
  "#ff9e64", // Sunset Peach-Orange
];

let cachedWingTexture: THREE.CanvasTexture | null = null;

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
 * Generates a crisp 256x256 RGBA Right-Side Butterfly Wing Pair texture (u = 0 at spine hinge -> u = 1 at outer tip):
 * sculpted forewing + scalloped hindwing with velvety dark-plum outer margin, pearl border dots,
 * and fine gossamer veins over a luminous neutral-white wing membrane dyed cleanly by per-instance colors!
 */
function getButterflyWingTexture(): THREE.CanvasTexture {
  if (cachedWingTexture) return cachedWingTexture;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);

  const traceForewing = () => {
    ctx.beginPath();
    ctx.moveTo(6, 124);
    ctx.bezierCurveTo(22, 62, 118, 10, 212, 22);
    ctx.bezierCurveTo(248, 28, 250, 74, 222, 112);
    ctx.bezierCurveTo(196, 140, 128, 148, 10, 134);
    ctx.closePath();
  };

  const traceHindwing = () => {
    ctx.beginPath();
    ctx.moveTo(8, 132);
    ctx.bezierCurveTo(96, 128, 184, 142, 188, 186);
    ctx.bezierCurveTo(190, 218, 152, 240, 116, 236);
    ctx.bezierCurveTo(96, 234, 86, 246, 68, 240); // delicate swallowtail scallop
    ctx.bezierCurveTo(36, 228, 12, 188, 6, 142);
    ctx.closePath();
  };

  const paintWing = (traceFn: () => void, gradCenterY: number) => {
    ctx.save();
    traceFn();
    // Luminous pearlescent white base fading gently toward dark velvet margin
    const grad = ctx.createRadialGradient(54, gradCenterY, 12, 132, gradCenterY, 195);
    grad.addColorStop(0.0, "#ffffff");
    grad.addColorStop(0.62, "#f7fbff");
    grad.addColorStop(0.84, "#dce7f2");
    grad.addColorStop(1.0, "#3a2d44");
    ctx.fillStyle = grad;
    ctx.fill();

    // Clip interior details inside exact wing silhouette
    ctx.clip();

    // Rich dark-velvet outer margin frame
    traceFn();
    ctx.strokeStyle = "rgba(30, 22, 38, 0.95)";
    ctx.lineWidth = 28;
    ctx.stroke();

    // Subtle gossamer radiating wing veins from spine root
    ctx.strokeStyle = "rgba(58, 46, 68, 0.42)";
    ctx.lineWidth = 2.4;
    const veinTargets =
      gradCenterY < 130
        ? [
            [115, 22],
            [175, 24],
            [228, 42],
            [236, 78],
            [212, 112],
            [168, 132],
          ]
        : [
            [168, 154],
            [184, 186],
            [162, 222],
            [122, 234],
            [74, 236],
            [38, 212],
          ];
    veinTargets.forEach(([vx, vy]) => {
      ctx.beginPath();
      ctx.moveTo(10, 130);
      ctx.quadraticCurveTo((10 + vx) * 0.48, (130 + vy) * 0.45, vx, vy);
      ctx.stroke();
    });

    ctx.restore();
  };

  paintWing(traceHindwing, 178);
  paintWing(traceForewing, 82);

  // Delicate pearl-white decorative dots along dark outer wing margins
  const marginDots: [number, number, number][] = [
    [194, 26, 3.6],
    [222, 34, 4.0],
    [237, 56, 3.8],
    [231, 84, 3.6],
    [211, 108, 3.2],
    [176, 176, 3.2],
    [168, 206, 3.4],
    [142, 226, 3.2],
    [108, 229, 3.0],
  ];
  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  marginDots.forEach(([dx, dy, dr]) => {
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();
  });

  // Tiny solid dark-velvet swatch at bottom-left corner (u=0..0.06, v=0.94..1.0) used for the butterfly body
  ctx.fillStyle = "#2b2233";
  ctx.fillRect(0, 240, 16, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedWingTexture = tex;
  return tex;
}

/**
 * Builds a single 3D Butterfly BufferGeometry with hinged Left & Right gently arched wings
 * (articulated smoothly around `x = 0` in the GPU vertex shader) plus a slender dark body.
 */
function createButterflyGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const wingSpan = 0.132;
  const halfLen = 0.118;
  const hingeGap = 0.007;

  // Build mirrored Left (-1) and Right (+1) 2x2 subtly curved wing sheets
  [-1, 1].forEach((side) => {
    const baseIdx = positions.length / 3;
    const segX = 2;
    const segZ = 2;
    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ; // 0 = rear hindwing tip, 1 = front forewing tip
      const z = THREE.MathUtils.lerp(-halfLen, halfLen, tz);
      // Canvas Y=0 (forewing top) maps to UV v=1 in Three.js CanvasTexture (flipY=true)
      const v = tz;
      for (let ix = 0; ix <= segX; ix++) {
        const tx = ix / segX; // 0 = spine hinge -> 1 = outer wing tip
        const x = side * (hingeGap + tx * wingSpan);
        // Subtle natural wing camber arch
        const y = Math.sin(tx * Math.PI) * 0.009 + Math.sin(tz * Math.PI) * 0.004;
        positions.push(x, y, z);
        normals.push(0, 1, 0);
        uvs.push(tx, v);
      }
    }
    const stride = segX + 1;
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = baseIdx + iz * stride + ix;
        const b = baseIdx + (iz + 1) * stride + ix;
        const c = baseIdx + (iz + 1) * stride + (ix + 1);
        const d = baseIdx + iz * stride + (ix + 1);
        if (side > 0) indices.push(a, c, b, a, d, c);
        else indices.push(a, b, c, a, c, d);
      }
    }
  });

  // Slender tapered 3D butterfly thorax/abdomen body along Z-axis (mapped to dark velvet corner swatch u=0.02, v=0.02)
  const bBase = positions.length / 3;
  const bw = 0.0066;
  const bh = 0.0062;
  const bodyVerts: [number, number, number][] = [
    [0, 0, 0.064], // 0: head tip (+Z forward)
    [-bw, bh, 0.016], // 1: thorax left-top
    [bw, bh, 0.016], // 2: thorax right-top
    [0, -bh, 0.016], // 3: thorax bottom
    [0, 0.001, -0.07], // 4: tail tip
  ];
  bodyVerts.forEach(([x, y, z]) => {
    positions.push(x, y, z);
    normals.push(0, 1, 0);
    uvs.push(0.02, 0.02);
  });
  indices.push(
    bBase + 0, bBase + 1, bBase + 2,
    bBase + 0, bBase + 3, bBase + 1,
    bBase + 0, bBase + 2, bBase + 3,
    bBase + 4, bBase + 2, bBase + 1,
    bBase + 4, bBase + 1, bBase + 3,
    bBase + 4, bBase + 3, bBase + 2,
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Renders a vibrant flock of animated 3D multi-colored butterflies fluttering gracefully
 * above all 6 Royal Forecourt Garden rose beds in a single GPU-instanced draw call.
 */
export function GardenButterflies({
  beds,
  baseY,
  qualityTier,
  wireframe = false,
  perBedHigh = 16,
  perBedBalanced = 9,
  spreadX = 2.6,
  spreadZ = 2.2,
  ampXRange = [1.55, 3.5],
  ampZRange = [1.35, 3.0],
  heightRange = [0.72, 1.85],
  scaleRange = [1.25, 1.72],
  seed = 20261126,
}: GardenButterfliesProps) {
  const instRef = useRef<THREE.InstancedMesh>(null);
  const flapTimeUniform = useMemo(() => ({ value: 0 }), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const perBed = qualityTier === "high" ? perBedHigh : perBedBalanced;

  const { flights, geo, mat } = useMemo(() => {
    const rand = mulberry32(seed);
    const list: ButterflyFlightSpec[] = [];
    const [ampXMin, ampXMax] = ampXRange;
    const [ampZMin, ampZMax] = ampZRange;
    const [hMin, hMax] = heightRange;
    const [sMin, sMax] = scaleRange;

    beds.forEach(([bx, bz], bIdx) => {
      for (let i = 0; i < perBed; i++) {
        list.push({
          bedX: bx + (rand() - 0.5) * spreadX,
          bedZ: bz + (rand() - 0.5) * spreadZ,
          ampX: ampXMin + rand() * (ampXMax - ampXMin),
          ampZ: ampZMin + rand() * (ampZMax - ampZMin),
          freqX: 0.24 + rand() * 0.2,
          freqZ: 0.31 + rand() * 0.22,
          phaseX: rand() * Math.PI * 2,
          phaseZ: rand() * Math.PI * 2,
          baseH: baseY + hMin + rand() * (hMax - hMin),
          ampY: 0.24 + rand() * 0.28,
          freqY: 0.75 + rand() * 0.55,
          phaseY: rand() * Math.PI * 2,
          scale: sMin + rand() * (sMax - sMin),
          flapPhase: rand() * Math.PI * 2,
          flapSpeed: 10.5 + rand() * 4.5,
          colorHex: BUTTERFLY_COLORS[(bIdx * 3 + i) % BUTTERFLY_COLORS.length],
        });
      }
    });

    const bGeo = createButterflyGeometry();
    const flapMetaArr = new Float32Array(list.length * 2);
    list.forEach((f, idx) => {
      flapMetaArr[idx * 2] = f.flapPhase;
      flapMetaArr[idx * 2 + 1] = f.flapSpeed;
    });
    bGeo.setAttribute("aFlapMeta", new THREE.InstancedBufferAttribute(flapMetaArr, 2));

    const wingTex = getButterflyWingTexture();
    const bMat = new THREE.MeshStandardMaterial({
      map: wingTex,
      color: "#ffffff",
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: wingTex,
      emissiveIntensity: 0.36,
      alphaTest: 0.42,
      roughness: 0.42,
      metalness: 0.04,
      side: THREE.DoubleSide,
      envMapIntensity: 0.9,
    });

    bMat.customProgramCacheKey = () => "wedding-garden-butterflies-v1";
    bMat.onBeforeCompile = (shader) => {
      shader.uniforms.uFlapTime = flapTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          /* glsl */ `
          #include <common>
          attribute vec2 aFlapMeta;
          uniform float uFlapTime;
          `,
        )
        .replace(
          "#include <begin_vertex>",
          /* glsl */ `
          #include <begin_vertex>
          float absX = abs( transformed.x );
          if ( absX > 0.0068 ) {
            float signX = transformed.x >= 0.0 ? 1.0 : -1.0;
            float arm = absX - 0.0068;
            float tFlap = uFlapTime * aFlapMeta.y + aFlapMeta.x;
            // Realistic fluttering bursts with brief smooth gliding pauses
            float glideMod = 0.68 + 0.32 * sin( uFlapTime * 0.95 + aFlapMeta.x * 2.1 );
            float flapAngle = ( sin( tFlap ) * 0.98 + 0.16 ) * glideMod;
            float cF = cos( flapAngle );
            float sF = sin( flapAngle );
            transformed.x = signX * ( 0.0068 + arm * cF );
            transformed.y += arm * sF;
          }
          `,
        );
    };

    return { flights: list, geo: bGeo, mat: bMat };
  }, [
    beds,
    baseY,
    perBed,
    spreadX,
    spreadZ,
    ampXRange,
    ampZRange,
    heightRange,
    scaleRange,
    seed,
    flapTimeUniform,
  ]);

  useEffect(() => {
    mat.wireframe = wireframe;
  }, [mat, wireframe]);

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useEffect(() => {
    const inst = instRef.current;
    if (!inst) return;
    const col = new THREE.Color();
    flights.forEach((f, idx) => {
      col.set(f.colorHex);
      inst.setColorAt(idx, col);
    });
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }, [flights]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    flapTimeUniform.value = t;
    const inst = instRef.current;
    if (!inst) return;

    for (let i = 0; i < flights.length; i++) {
      const f = flights[i];
      const ax = t * f.freqX + f.phaseX;
      const az = t * f.freqZ + f.phaseZ;
      const ay = t * f.freqY + f.phaseY;

      // Meandering organic Lissajous / figure-8 garden dance hovering above the rose bushes
      const x = f.bedX + Math.sin(ax) * f.ampX + Math.sin(ax * 2.1 + 0.7) * 0.35;
      const z = f.bedZ + Math.cos(az) * f.ampZ + Math.sin(az * 1.7 - 0.5) * 0.32;
      const y = f.baseH + Math.sin(ay) * f.ampY + Math.cos(t * 2.4 + f.flapPhase) * 0.06;

      // Analytical velocity tangent so butterfly head (+Z) always points cleanly into flight direction
      const vx = Math.cos(ax) * f.ampX * f.freqX + Math.cos(ax * 2.1 + 0.7) * 0.35 * f.freqX * 2.1;
      const vz = -Math.sin(az) * f.ampZ * f.freqZ + Math.cos(az * 1.7 - 0.5) * 0.32 * f.freqZ * 1.7;
      const vy = Math.cos(ay) * f.ampY * f.freqY;

      const yaw = Math.atan2(vx, vz);
      const speedH = Math.hypot(vx, vz) || 0.001;
      const pitch = THREE.MathUtils.clamp(-Math.atan2(vy, speedH) * 0.48, -0.35, 0.35);
      const bank = Math.sin(ax - az) * 0.24;

      dummy.position.set(x, y, z);
      dummy.rotation.set(pitch, yaw, bank, "YXZ");
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      key={`garden-butterflies-${flights.length}`}
      ref={instRef}
      args={[geo, mat, flights.length]}
      frustumCulled={false}
      raycast={NOOP_RAYCAST}
    />
  );
}
