import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const TABLE_HEIGHT = 0.76;
export const TABLE_RADIUS = 1.28;
export const LAZY_SUSAN_RADIUS = 0.74;
export const LAZY_SUSAN_TOP_Y = 0.8;
export const VASE_HEIGHT = 0.72;
export const SEATS_PER_TABLE = 8;
export const SEAT_ANGLE_OFFSET = 0.18;
export const CHAIR_RADIUS = 1.66;
export const PLACE_RADIUS = 1.01;

function mergeSafe(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const count = g.getAttribute("position").count;
    if (!g.getAttribute("uv")) {
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!g.getAttribute("color")) {
      const cols = new Float32Array(count * 3);
      cols.fill(1.0);
      g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    }
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  parts.forEach((p) => p.dispose());
  normalized.forEach((n) => n.dispose());
  if (!merged) {
    throw new Error("[banquetTableGeometry] mergeGeometries returned null");
  }
  merged.computeBoundingSphere();
  return merged;
}

function paintVertexAO(
  geo: THREE.BufferGeometry,
  shadeFn: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number,
): THREE.BufferGeometry {
  const pos = geo.getAttribute("position");
  if (!geo.getAttribute("normal")) geo.computeVertexNormals();
  const norm = geo.getAttribute("normal");
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const s = THREE.MathUtils.clamp(
      shadeFn(pos.getX(i), pos.getY(i), pos.getZ(i), norm.getX(i), norm.getY(i), norm.getZ(i)),
      0.52,
      1.05,
    );
    // Slightly warm ivory-sepia ambient shadow tint in crevices
    cols[i * 3] = Math.min(1.05, s * 1.0);
    cols[i * 3 + 1] = Math.min(1.05, s * (0.985 + 0.015 * s));
    cols[i * 3 + 2] = Math.min(1.05, s * (0.96 + 0.04 * s));
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return geo;
}

/**
 * Liquid silk satin draped tablecloth with 128-segment flowing waves starting immediately
 * below the tabletop rim and flaring into deep 17cm scalloped pleats at the floor hem.
 */
export function createDrapedTableclothGeometry(): THREE.BufferGeometry {
  const radSegs = 128;
  const rings: { r: number; y: number; foldWeight: number; uvRad: number }[] = [
    { r: 0.0, y: TABLE_HEIGHT, foldWeight: 0, uvRad: 0.0 },
    { r: 0.36, y: TABLE_HEIGHT, foldWeight: 0, uvRad: 0.14 },
    { r: 0.7, y: TABLE_HEIGHT, foldWeight: 0, uvRad: 0.27 },
    { r: 0.77, y: TABLE_HEIGHT, foldWeight: 0, uvRad: 0.3 },
    { r: 1.01, y: TABLE_HEIGHT, foldWeight: 0, uvRad: 0.39 },
    { r: TABLE_RADIUS - 0.035, y: TABLE_HEIGHT, foldWeight: 0, uvRad: 0.48 },
    { r: TABLE_RADIUS, y: TABLE_HEIGHT - 0.012, foldWeight: 0.04, uvRad: 0.5 },
    { r: TABLE_RADIUS + 0.015, y: TABLE_HEIGHT - 0.038, foldWeight: 0.16, uvRad: 0.53 },
  ];

  const skirtSteps = 18;
  for (let i = 1; i <= skirtSteps; i++) {
    const t = i / skirtSteps;
    const y = THREE.MathUtils.lerp(TABLE_HEIGHT - 0.038, 0.01, t);
    const r = THREE.MathUtils.lerp(TABLE_RADIUS + 0.015, TABLE_RADIUS + 0.055, Math.pow(t, 0.88));
    // Folds form crisp V-pinches right below the rim and deepen smoothly down to the scalloped floor hem
    const foldWeight = 0.16 + 0.84 * Math.pow(t, 0.72);
    const uvRad = 0.53 + t * 0.44;
    rings.push({ r, y, foldWeight, uvRad });
  }

  // Precompute 8 place-setting centers on tabletop so silk cloth has soft baked contact shadows underneath
  const seatShadowPoints: { x: number; z: number; rad: number }[] = [];
  for (let s = 0; s < SEATS_PER_TABLE; s++) {
    const ang = (s * Math.PI * 2) / SEATS_PER_TABLE + SEAT_ANGLE_OFFSET;
    seatShadowPoints.push({
      x: Math.cos(ang) * PLACE_RADIUS,
      z: Math.sin(ang) * PLACE_RADIUS,
      rad: 0.225,
    });
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const stride = radSegs + 1;

  rings.forEach((ring, rIdx) => {
    const tDrop = Math.max(0, (TABLE_HEIGHT - ring.y) / TABLE_HEIGHT);
    const isBottomHem = rIdx === rings.length - 1;
    for (let j = 0; j <= radSegs; j++) {
      const uFrac = j / radSegs;
      const ang = uFrac * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);

      // Multi-frequency organic flowing silk drapery (18 primary + 27 secondary + 11 broad waves)
      const rawWave =
        0.54 * Math.sin(ang * 18.0 + 0.15) +
        0.3 * Math.cos(ang * 27.0 - tDrop * 0.55) +
        0.16 * Math.sin(ang * 11.0 + 1.15);
      // Slight ridge sharpening so silk crests catch luminous satin highlights like real liquid silk
      const wave = Math.sign(rawWave) * Math.pow(Math.abs(rawWave), 0.86);
      const dr = ring.foldWeight * 0.085 * wave;
      const finalR = ring.r + dr;
      const hemScallop = isBottomHem ? Math.max(0, wave) * 0.015 : 0;
      const finalY = ring.y + hemScallop;
      const wx = cosA * finalR;
      const wz = sinA * finalR;

      positions.push(wx, finalY, wz);
      uvs.push(0.5 + cosA * ring.uvRad, 0.5 + sinA * ring.uvRad);

      // High-contrast liquid silk shading: luminous pearl crests + deep soft valleys
      let ao = 1.0;
      if (ring.y >= TABLE_HEIGHT - 0.015) {
        if (finalR < 0.76) {
          const edgeShadow = Math.exp(-Math.pow((finalR - 0.72) / 0.06, 2)) * 0.14;
          ao -= 0.08 + edgeShadow;
        }
        for (let s = 0; s < seatShadowPoints.length; s++) {
          const sp = seatShadowPoints[s];
          const d = Math.hypot(wx - sp.x, wz - sp.z);
          if (d < sp.rad) {
            ao -= (1 - d / sp.rad) * 0.14;
          }
        }
      } else {
        const valleyDark = Math.max(0, -wave) * ring.foldWeight * 0.34;
        const crestBoost = Math.max(0, wave) * ring.foldWeight * 0.06;
        const topRimAO = Math.exp(-Math.pow((tDrop - 0.05) / 0.06, 2)) * 0.07;
        const hemAO = Math.pow(tDrop, 2.4) * 0.1;
        ao = 1.0 + crestBoost - valleyDark - topRimAO - hemAO;
      }
      ao = THREE.MathUtils.clamp(ao, 0.64, 1.06);
      // Crisp cool-pearl silk shadow tint (matches luminous white satin reference!)
      colors.push(ao, ao * (0.992 + 0.008 * ao), ao * (0.985 + 0.015 * ao));
    }
  });

  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Thicker beveled tempered glass Lazy Susan, champagne-gold rim ring & central swivel bearing.
 */
export function createLazySusanGeometries() {
  const swivelBase = new THREE.CylinderGeometry(0.24, 0.29, 0.022, 32);
  swivelBase.translate(0, TABLE_HEIGHT + 0.011, 0);

  // Beveled glass disc (2cm thick beveled crystal slab)
  const glassProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, LAZY_SUSAN_TOP_Y - 0.02),
    new THREE.Vector2(LAZY_SUSAN_RADIUS - 0.014, LAZY_SUSAN_TOP_Y - 0.02),
    new THREE.Vector2(LAZY_SUSAN_RADIUS - 0.004, LAZY_SUSAN_TOP_Y - 0.015),
    new THREE.Vector2(LAZY_SUSAN_RADIUS - 0.004, LAZY_SUSAN_TOP_Y - 0.005),
    new THREE.Vector2(LAZY_SUSAN_RADIUS - 0.014, LAZY_SUSAN_TOP_Y),
    new THREE.Vector2(0.001, LAZY_SUSAN_TOP_Y),
  ];
  const glass = new THREE.LatheGeometry(glassProfile, 48);
  glass.computeVertexNormals();

  const rim = new THREE.TorusGeometry(LAZY_SUSAN_RADIUS, 0.012, 12, 48);
  rim.rotateX(Math.PI / 2);
  rim.translate(0, LAZY_SUSAN_TOP_Y - 0.01, 0);

  return { swivelBase, glass, rim };
}

/**
 * Tall 0.72m fluted crystal trumpet vase + internal water column.
 */
export function createCrystalTrumpetVaseGeometries() {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.098, 0.0),
    new THREE.Vector2(0.098, 0.015),
    new THREE.Vector2(0.08, 0.026),
    new THREE.Vector2(0.046, 0.055),
    new THREE.Vector2(0.038, 0.11),
    new THREE.Vector2(0.038, 0.22),
    new THREE.Vector2(0.048, 0.34),
    new THREE.Vector2(0.068, 0.45),
    new THREE.Vector2(0.096, 0.56),
    new THREE.Vector2(0.132, 0.65),
    new THREE.Vector2(0.158, 0.71),
    new THREE.Vector2(0.162, VASE_HEIGHT),
    new THREE.Vector2(0.15, VASE_HEIGHT),
    new THREE.Vector2(0.14, 0.695),
  ];
  const vase = new THREE.LatheGeometry(profile, 42);
  // Subtle 14-flute crystal vertical ribbing along trumpet body so light sparkles down the glass!
  const pos = vase.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (y > 0.12 && y < VASE_HEIGHT - 0.015 && r > 0.01) {
      const a = Math.atan2(z, x);
      const flute = 1.0 + 0.028 * Math.cos(a * 14.0) * Math.sin(((y - 0.12) / (VASE_HEIGHT - 0.13)) * Math.PI);
      pos.setX(i, x * flute);
      pos.setZ(i, z * flute);
    }
  }
  pos.needsUpdate = true;
  vase.computeVertexNormals();

  const waterProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.15),
    new THREE.Vector2(0.033, 0.15),
    new THREE.Vector2(0.033, 0.22),
    new THREE.Vector2(0.042, 0.34),
    new THREE.Vector2(0.061, 0.45),
    new THREE.Vector2(0.082, 0.52),
    new THREE.Vector2(0.001, 0.52),
  ];
  const water = new THREE.LatheGeometry(waterProfile, 24);
  water.computeVertexNormals();

  return { vase, water };
}

/**
 * Authentic 3D White Lacquered Chiavari (Tiffany) Banquet Chair + Pastel Sky-Blue Chiffon Drape:
 *  - `chairFrame`: Turned bamboo-jointed legs, H-stretchers, trapezoid seat rail, 2 tall finial uprights,
 *    3 crossbars & 4 vertical spindles (1.13m tall finial crown, 0.48m wide)
 *  - `chairCushion`: Plump contoured ivory upholstered seat pad (y = 0.45..0.486m)
 *  - `chairDrape`: Flowing pastel sky-blue chiffon hood over crest rail, V-cinched waist wrap,
 *    gathered central knot, soft chiffon bow loops & floor-length pleated tails
 */
export function createBanquetChairGeometries() {
  const UP_Y = new THREE.Vector3(0, 1, 0);

  const createTurnedRodBetween = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    baseRadius: number,
    ringFracs: number[],
    ringAmp: number,
    radSegs = 8,
  ): THREE.BufferGeometry => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const steps = 14;
    const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, 0)];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      let swell = 0;
      for (let k = 0; k < ringFracs.length; k++) {
        const dt = (t - ringFracs[k]) / 0.042;
        swell += Math.exp(-dt * dt) * ringAmp;
      }
      pts.push(new THREE.Vector2(baseRadius + swell, t * len));
    }
    pts.push(new THREE.Vector2(0.001, len));

    const rod = new THREE.LatheGeometry(pts, radSegs);
    paintVertexAO(rod, (_x, y) => {
      const t = y / (len || 1);
      // Subtle contact AO darkening near joint sockets
      const endDark = Math.exp(-Math.pow(t / 0.08, 2)) * 0.14 + Math.exp(-Math.pow((1 - t) / 0.08, 2)) * 0.14;
      return 1.02 - endDark;
    });
    const quat = new THREE.Quaternion().setFromUnitVectors(UP_Y, dir.clone().normalize());
    rod.applyQuaternion(quat);
    rod.translate(p0.x, p0.y, p0.z);
    return rod;
  };

  // Backrest tilts smoothly backward 6° from (y=0.432, z=0.195) to (y=1.115, z=0.272)
  const backZAtY = (y: number) => THREE.MathUtils.lerp(0.195, 0.272, (y - 0.432) / (1.115 - 0.432));

  // 1. White Bamboo-Turned Chiavari Frame
  const frameParts: THREE.BufferGeometry[] = [];

  // 4 Tapered Bamboo Legs + Floor Glides
  const legDefs: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(-0.22, 0.006, -0.205), new THREE.Vector3(-0.215, 0.435, -0.195)],
    [new THREE.Vector3(0.22, 0.006, -0.205), new THREE.Vector3(0.215, 0.435, -0.195)],
    [new THREE.Vector3(-0.2, 0.006, 0.205), new THREE.Vector3(-0.195, 0.435, 0.195)],
    [new THREE.Vector3(0.2, 0.006, 0.205), new THREE.Vector3(0.195, 0.435, 0.195)],
  ];
  legDefs.forEach(([b, t]) => {
    frameParts.push(createTurnedRodBetween(b, t, 0.016, [0.25, 0.55, 0.85], 0.0032, 9));
    const glide = new THREE.SphereGeometry(0.015, 8, 6);
    glide.translate(b.x, 0.01, b.z);
    paintVertexAO(glide, () => 0.82);
    frameParts.push(glide);
  });

  // Lower Double Side Stretchers + Front/Rear/Mid Stretchers
  [-1, 1].forEach((side) => {
    frameParts.push(
      createTurnedRodBetween(
        new THREE.Vector3(side * 0.217, 0.21, -0.2),
        new THREE.Vector3(side * 0.197, 0.21, 0.2),
        0.0095,
        [0.35, 0.65],
        0.002,
        7,
      ),
      createTurnedRodBetween(
        new THREE.Vector3(side * 0.218, 0.12, -0.202),
        new THREE.Vector3(side * 0.198, 0.12, 0.202),
        0.0095,
        [0.35, 0.65],
        0.002,
        7,
      ),
    );
  });
  frameParts.push(
    createTurnedRodBetween(
      new THREE.Vector3(-0.218, 0.165, -0.201),
      new THREE.Vector3(0.218, 0.165, -0.201),
      0.0095,
      [0.35, 0.65],
      0.002,
      7,
    ),
    createTurnedRodBetween(
      new THREE.Vector3(-0.198, 0.165, 0.201),
      new THREE.Vector3(0.198, 0.165, 0.201),
      0.0095,
      [0.35, 0.65],
      0.002,
      7,
    ),
    createTurnedRodBetween(
      new THREE.Vector3(-0.208, 0.165, 0.0),
      new THREE.Vector3(0.208, 0.165, 0.0),
      0.009,
      [0.5],
      0.0018,
      6,
    ),
  );

  // Seat Frame Rails (y = 0.432m)
  frameParts.push(
    createTurnedRodBetween(new THREE.Vector3(-0.215, 0.432, -0.195), new THREE.Vector3(0.215, 0.432, -0.195), 0.0185, [], 0, 8),
    createTurnedRodBetween(new THREE.Vector3(-0.195, 0.432, 0.195), new THREE.Vector3(0.195, 0.432, 0.195), 0.0185, [], 0, 8),
    createTurnedRodBetween(new THREE.Vector3(-0.215, 0.432, -0.195), new THREE.Vector3(-0.195, 0.432, 0.195), 0.0185, [], 0, 8),
    createTurnedRodBetween(new THREE.Vector3(0.215, 0.432, -0.195), new THREE.Vector3(0.195, 0.432, 0.195), 0.0185, [], 0, 8),
  );

  // 2 Tall Bamboo-Turned Rear Uprights + Signature Spherical Top Finials
  [-1, 1].forEach((side) => {
    const pBot = new THREE.Vector3(side * 0.195, 0.432, 0.195);
    const pTop = new THREE.Vector3(side * 0.195, 1.115, 0.272);
    frameParts.push(createTurnedRodBetween(pBot, pTop, 0.0165, [0.16, 0.34, 0.52, 0.7, 0.88], 0.0034, 10));

    const finial = new THREE.SphereGeometry(0.023, 10, 8);
    finial.translate(side * 0.195, 1.132, 0.274);
    paintVertexAO(finial, (_x, y) => (y < 1.12 ? 0.86 : 1.03));
    frameParts.push(finial);
  });

  // 3 Horizontal Backrest Crossbars (Top Crest Rail y=1.074, Mid y=0.855, Lower y=0.637)
  [
    { y: 1.074, r: 0.0155 },
    { y: 0.855, r: 0.012 },
    { y: 0.637, r: 0.012 },
  ].forEach((bar) => {
    const z = backZAtY(bar.y);
    frameParts.push(
      createTurnedRodBetween(
        new THREE.Vector3(-0.195, bar.y, z),
        new THREE.Vector3(0.195, bar.y, z),
        bar.r,
        [0.25, 0.5, 0.75],
        0.0024,
        8,
      ),
    );
  });

  // 4 Vertical Bamboo Spindles inside Backrest
  [-0.115, -0.04, 0.04, 0.115].forEach((sx) => {
    frameParts.push(
      createTurnedRodBetween(
        new THREE.Vector3(sx, 0.436, 0.195),
        new THREE.Vector3(sx, 1.074, backZAtY(1.074)),
        0.0082,
        [0.25, 0.5, 0.75],
        0.0018,
        6,
      ),
    );
  });

  const chairFrame = mergeSafe(frameParts);

  // 2. Plump Tufted Ivory Upholstered Seat Cushion (watertight, outward +Y normals!)
  const cSegPerim = 36;
  const cLevels: { y: number; scale: number; ao: number }[] = [
    { y: 0.444, scale: 0.0, ao: 0.78 },
    { y: 0.445, scale: 0.94, ao: 0.84 },
    { y: 0.454, scale: 1.0, ao: 0.92 },
    { y: 0.478, scale: 1.0, ao: 0.98 },
    { y: 0.49, scale: 0.91, ao: 1.01 },
    { y: 0.496, scale: 0.52, ao: 1.02 },
    { y: 0.498, scale: 0.0, ao: 1.03 },
  ];
  const cPos: number[] = [];
  const cUv: number[] = [];
  const cCol: number[] = [];
  const cIdx: number[] = [];
  const cStride = cSegPerim + 1;

  cLevels.forEach((lvl) => {
    for (let j = 0; j <= cSegPerim; j++) {
      const a = (j / cSegPerim) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.32);
      const sz = Math.sign(sa) * Math.pow(Math.abs(sa), 0.32);
      // Taper width slightly toward rear (+Z) to match Chiavari trapezoid seat
      const zNorm = (sz + 1) * 0.5;
      const hw = THREE.MathUtils.lerp(0.214, 0.188, zNorm) * lvl.scale;
      const x = sx * hw;
      const z = -0.008 + sz * 0.188 * lvl.scale;
      cPos.push(x, lvl.y, z);
      cUv.push(0.5 + sx * 0.5, 0.5 + sz * 0.5);
      const backShade = z > 0.12 ? 0.05 : 0;
      const s = lvl.ao - backShade;
      cCol.push(s, s * 0.99, s * 0.96);
    }
  });
  for (let i = 0; i < cLevels.length - 1; i++) {
    for (let j = 0; j < cSegPerim; j++) {
      const a = i * cStride + j;
      const b = (i + 1) * cStride + j;
      const c = (i + 1) * cStride + (j + 1);
      const d = i * cStride + (j + 1);
      // Outward/upward (+Y) winding so top cushion surface is always front-facing!
      cIdx.push(a, b, d, b, c, d);
    }
  }
  const chairCushion = new THREE.BufferGeometry();
  chairCushion.setAttribute("position", new THREE.Float32BufferAttribute(cPos, 3));
  chairCushion.setAttribute("uv", new THREE.Float32BufferAttribute(cUv, 2));
  chairCushion.setAttribute("color", new THREE.Float32BufferAttribute(cCol, 3));
  chairCushion.setIndex(cIdx);
  chairCushion.computeVertexNormals();
  chairCushion.computeBoundingSphere();

  // 3. Flowing Whisper-Soft Pastel Baby-Blue Chiffon Hood, V-Cinched Waist Wrap, Knot & Long Skirt Tails
  const drapeParts: THREE.BufferGeometry[] = [];
  const knotY = 0.675;
  const knotZ = backZAtY(knotY) + 0.05;

  // 3a. Over-Crest-Rail Chiffon Hood Drape (lifted crest arc y=1.106m so white top bar never pokes through!)
  const hoodPathPoints: { y: number; z: number; halfW: number; pleatAmp: number; ao: number }[] = [
    { y: 0.89, z: backZAtY(0.89) - 0.028, halfW: 0.128, pleatAmp: 0.007, ao: 0.9 },
    { y: 0.99, z: backZAtY(0.99) - 0.029, halfW: 0.145, pleatAmp: 0.009, ao: 0.94 },
    { y: 1.074, z: backZAtY(1.074) - 0.029, halfW: 0.156, pleatAmp: 0.007, ao: 0.98 },
    { y: 1.106, z: backZAtY(1.074), halfW: 0.158, pleatAmp: 0.005, ao: 1.03 },
    { y: 1.074, z: backZAtY(1.074) + 0.03, halfW: 0.156, pleatAmp: 0.009, ao: 1.01 },
    { y: 0.98, z: backZAtY(0.98) + 0.034, halfW: 0.132, pleatAmp: 0.013, ao: 0.96 },
    { y: 0.88, z: backZAtY(0.88) + 0.038, halfW: 0.104, pleatAmp: 0.014, ao: 0.93 },
    { y: 0.78, z: backZAtY(0.78) + 0.042, halfW: 0.072, pleatAmp: 0.013, ao: 0.9 },
    { y: knotY, z: knotZ - 0.005, halfW: 0.036, pleatAmp: 0.007, ao: 0.86 },
  ];
  const hSegU = 20;
  const hPos: number[] = [];
  const hCol: number[] = [];
  const hIdx: number[] = [];
  const hStride = hSegU + 1;
  hoodPathPoints.forEach((hp, rowIdx) => {
    const isFront = rowIdx < 3;
    for (let iu = 0; iu <= hSegU; iu++) {
      const u = iu / hSegU;
      const nx = u * 2 - 1;
      const wave = Math.sin(u * Math.PI * 5.0) * 0.65 + Math.cos(u * Math.PI * 9.0) * 0.35;
      const x = nx * hp.halfW;
      const zShift = hp.pleatAmp * wave * (isFront ? -1 : 1);
      const vShade = Math.max(0, -wave) * 0.12;
      const s = THREE.MathUtils.clamp(hp.ao - vShade + Math.max(0, wave) * 0.03, 0.84, 1.03);
      hPos.push(x, hp.y, hp.z + zShift);
      hCol.push(s * 0.98, s * 0.995, s);
    }
  });
  for (let i = 0; i < hoodPathPoints.length - 1; i++) {
    for (let j = 0; j < hSegU; j++) {
      const a = i * hStride + j;
      const b = (i + 1) * hStride + j;
      const c = (i + 1) * hStride + (j + 1);
      const d = i * hStride + (j + 1);
      hIdx.push(a, d, b, b, d, c);
    }
  }
  const hoodGeo = new THREE.BufferGeometry();
  hoodGeo.setAttribute("position", new THREE.Float32BufferAttribute(hPos, 3));
  hoodGeo.setAttribute("color", new THREE.Float32BufferAttribute(hCol, 3));
  hoodGeo.setIndex(hIdx);
  hoodGeo.computeVertexNormals();
  drapeParts.push(hoodGeo);

  // 3b. Horizontal V-Cinched Wrapped Waist Sash around both uprights
  const wSegU = 32;
  const wSegV = 4;
  const wPos: number[] = [];
  const wCol: number[] = [];
  const wIdx: number[] = [];
  const wStride = wSegU + 1;
  for (let iv = 0; iv <= wSegV; iv++) {
    const tv = iv / wSegV;
    const vNorm = tv * 2 - 1;
    const ripple = Math.cos(tv * Math.PI * 3.0) * 0.007;
    for (let iu = 0; iu <= wSegU; iu++) {
      const th = (iu / wSegU) * Math.PI * 2;
      const cosT = Math.cos(th);
      const sinT = Math.sin(th);
      const backPinch = Math.max(0, sinT) * Math.pow(1 - Math.abs(cosT), 1.4);
      const yCenter = THREE.MathUtils.lerp(0.735, knotY, backPinch);
      const bandHalfH = THREE.MathUtils.lerp(0.072, 0.025, backPinch);
      const yy = yCenter + vNorm * bandHalfH;
      const x = cosT * 0.214;
      const zMid = backZAtY(yy);
      const z = zMid + sinT * (0.032 + backPinch * 0.016) + sinT * ripple;
      const s = THREE.MathUtils.clamp(0.94 + Math.max(0, ripple) * 3.0 - Math.abs(vNorm) * 0.06 - backPinch * 0.08, 0.84, 1.03);
      wPos.push(x, yy, z);
      wCol.push(s * 0.98, s * 0.995, s);
    }
  }
  for (let i = 0; i < wSegV; i++) {
    for (let j = 0; j < wSegU; j++) {
      const a = i * wStride + j;
      const b = (i + 1) * wStride + j;
      const c = (i + 1) * wStride + (j + 1);
      const d = i * wStride + (j + 1);
      wIdx.push(a, b, d, b, c, d);
    }
  }
  const waistGeo = new THREE.BufferGeometry();
  waistGeo.setAttribute("position", new THREE.Float32BufferAttribute(wPos, 3));
  waistGeo.setAttribute("color", new THREE.Float32BufferAttribute(wCol, 3));
  waistGeo.setIndex(wIdx);
  waistGeo.computeVertexNormals();
  drapeParts.push(waistGeo);

  // 3c. Gathered Chiffon Center Knot
  const knot = new THREE.SphereGeometry(0.036, 12, 10);
  knot.scale(1.06, 0.92, 0.68);
  knot.translate(0, knotY, knotZ + 0.004);
  paintVertexAO(knot, (x, _y, z) => THREE.MathUtils.clamp(0.88 + Math.max(0, z - knotZ) * 4.0 - Math.abs(x) * 1.4, 0.84, 1.03));
  drapeParts.push(knot);

  // 3d. Delicate Airy Chiffon Bow Loops + Long Flowing Floor-Length Chiffon Tails (0.67m -> 0.05m)
  [-1, 1].forEach((side) => {
    const loopCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(side * 0.016, knotY + 0.008, knotZ),
        new THREE.Vector3(side * 0.092, knotY + 0.044, knotZ + 0.03),
        new THREE.Vector3(side * 0.142, knotY - 0.006, knotZ + 0.018),
        new THREE.Vector3(side * 0.098, knotY - 0.058, knotZ + 0.012),
        new THREE.Vector3(side * 0.018, knotY - 0.016, knotZ - 0.002),
      ],
      false,
    );
    const loopSegs = 14;
    const widthSegs = 5;
    const frames = loopCurve.computeFrenetFrames(loopSegs, false);
    const lPos: number[] = [];
    const lCol: number[] = [];
    const lIdx: number[] = [];
    const pt = new THREE.Vector3();
    for (let i = 0; i <= loopSegs; i++) {
      const t = i / loopSegs;
      loopCurve.getPointAt(t, pt);
      const N = frames.normals[i];
      const B = frames.binormals[i];
      const pinch = 0.25 + 0.75 * Math.sin(t * Math.PI);
      const ribHalfW = 0.038 * pinch;
      for (let j = 0; j <= widthSegs; j++) {
        const w = (j / widthSegs) * 2 - 1;
        const arch = (1 - w * w) * 0.01 * pinch;
        const ao = THREE.MathUtils.clamp(0.86 + 0.16 * Math.sin(t * Math.PI) - Math.abs(w) * 0.07, 0.84, 1.03);
        lPos.push(
          pt.x + B.x * w * ribHalfW + N.x * arch,
          pt.y + B.y * w * ribHalfW + N.y * arch,
          pt.z + B.z * w * ribHalfW + N.z * arch,
        );
        lCol.push(ao * 0.98, ao * 0.995, ao);
      }
    }
    const lStride = widthSegs + 1;
    for (let i = 0; i < loopSegs; i++) {
      for (let j = 0; j < widthSegs; j++) {
        const a = i * lStride + j;
        const b = (i + 1) * lStride + j;
        const c = (i + 1) * lStride + (j + 1);
        const d = i * lStride + (j + 1);
        lIdx.push(a, b, d, b, c, d);
      }
    }
    const loopGeo = new THREE.BufferGeometry();
    loopGeo.setAttribute("position", new THREE.Float32BufferAttribute(lPos, 3));
    loopGeo.setAttribute("color", new THREE.Float32BufferAttribute(lCol, 3));
    loopGeo.setIndex(lIdx);
    loopGeo.computeVertexNormals();
    drapeParts.push(loopGeo);

    // Long Flowing Floor-Length Chiffon Skirt Tail with soft airy folds (y = 0.665 -> 0.045m)
    const tSegY = 12;
    const tSegX = 8;
    const tPos: number[] = [];
    const tCol: number[] = [];
    const tIdx: number[] = [];
    for (let iy = 0; iy <= tSegY; iy++) {
      const ty = iy / tSegY;
      const yy = THREE.MathUtils.lerp(knotY - 0.01, 0.045, ty);
      const centerX = side * THREE.MathUtils.lerp(0.02, 0.072, Math.pow(ty, 0.78));
      const halfW = THREE.MathUtils.lerp(0.024, 0.092, Math.pow(ty, 0.68));
      const zBase = THREE.MathUtils.lerp(knotZ, 0.29, ty) + Math.sin(ty * Math.PI * 1.2) * 0.015;
      for (let ix = 0; ix <= tSegX; ix++) {
        const wx = (ix / tSegX) * 2 - 1;
        const foldWave = Math.sin(wx * Math.PI * 2.5 + side * 0.6) * 0.65 + Math.cos(wx * Math.PI * 4.0) * 0.35;
        const zFold = foldWave * 0.018 * (0.2 + 0.8 * ty);
        const ao = THREE.MathUtils.clamp(0.92 + 0.1 * ty - Math.max(0, -foldWave) * 0.11 - Math.pow(ty, 2) * 0.06, 0.84, 1.03);
        tPos.push(centerX + wx * halfW, yy, zBase + zFold);
        tCol.push(ao * 0.98, ao * 0.995, ao);
      }
    }
    const tStride = tSegX + 1;
    for (let i = 0; i < tSegY; i++) {
      for (let j = 0; j < tSegX; j++) {
        const a = i * tStride + j;
        const b = (i + 1) * tStride + j;
        const c = (i + 1) * tStride + (j + 1);
        const d = i * tStride + (j + 1);
        tIdx.push(a, b, d, b, c, d);
      }
    }
    const tailGeo = new THREE.BufferGeometry();
    tailGeo.setAttribute("position", new THREE.Float32BufferAttribute(tPos, 3));
    tailGeo.setAttribute("color", new THREE.Float32BufferAttribute(tCol, 3));
    tailGeo.setIndex(tIdx);
    tailGeo.computeVertexNormals();
    drapeParts.push(tailGeo);
  });

  const chairDrape = mergeSafe(drapeParts);
  return { chairFrame, chairCushion, chairDrape };
}

/**
 * Larger, richly sculpted V2 Guest Place Settings with baked AO, hollowed square sauce bowl,
 * tilted beveled menu card, thick 11-pleat fan napkin, and 3-glass crystal cluster.
 */
export function createPlaceSettingGeometries() {
  // 1. Gold Beaded Charger Plate (r = 0.192m, sculpted stepped rim + inner well AO)
  const chargerProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.001),
    new THREE.Vector2(0.18, 0.002),
    new THREE.Vector2(0.192, 0.012),
    new THREE.Vector2(0.186, 0.018),
    new THREE.Vector2(0.148, 0.009),
    new THREE.Vector2(0.122, 0.004),
    new THREE.Vector2(0.001, 0.003),
  ];
  const charger = new THREE.LatheGeometry(chargerProfile, 28);
  charger.computeVertexNormals();
  paintVertexAO(charger, (x, y, z) => {
    const r = Math.hypot(x, z);
    return r < 0.13 ? 0.8 : r > 0.165 ? 1.03 : 0.94;
  });

  // 2. Blue-and-White Patterned Porcelain Dinner Plate (r = 0.152m, deeper well for crisp shading)
  const plateProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.151, 0.019),
    new THREE.Vector2(0.152, 0.027),
    new THREE.Vector2(0.141, 0.026),
    new THREE.Vector2(0.104, 0.015),
    new THREE.Vector2(0.084, 0.009),
    new THREE.Vector2(0.001, 0.0085),
  ];
  const porcelainPlate = new THREE.LatheGeometry(plateProfile, 28);
  const plateUv = porcelainPlate.getAttribute("uv");
  for (let i = 0; i < plateUv.count; i++) {
    plateUv.setY(i, 1.0 - plateUv.getY(i));
  }
  plateUv.needsUpdate = true;
  porcelainPlate.computeVertexNormals();
  paintVertexAO(porcelainPlate, (x, y, z) => {
    const r = Math.hypot(x, z);
    return r < 0.086 ? 0.88 : 1.01;
  });

  // 3. Beveled Standing/Tilted Printed Menu Card propped cleanly against the napkin base (14° angle)
  const menuCard = new THREE.BoxGeometry(0.118, 0.004, 0.165);
  menuCard.rotateX(0.24); // tilts top (-Z) UP and front (+Z) DOWN facing guest!
  menuCard.translate(0, 0.032, 0.028);

  // 4. Sculpted Thick 11-Pleat Standing Cloth Fan Napkin with Deep Fold AO
  const pleatCount = 11;
  const fanPos: number[] = [];
  const fanUv: number[] = [];
  const fanCol: number[] = [];
  const fanIdx: number[] = [];

  for (let i = 0; i <= pleatCount * 2; i++) {
    const t = i / (pleatCount * 2);
    const fanAng = THREE.MathUtils.lerp(-1.26, 1.26, t);
    const rad = 0.175 * (0.9 + 0.1 * Math.cos(fanAng));
    const isPeak = i % 2 === 1;

    const xBase = Math.sin(fanAng) * 0.028;
    const yBase = 0.018;
    const zBase = -0.028 + (isPeak ? 0.011 : -0.011);

    const xTip = Math.sin(fanAng) * rad;
    const yTip = 0.018 + Math.cos(fanAng) * rad * 0.94;
    const zTip = -0.068 + (isPeak ? 0.02 : -0.02);

    const aoBase = isPeak ? 0.88 : 0.68;
    const aoTip = isPeak ? 1.03 : 0.72;

    fanPos.push(xBase, yBase, zBase);
    fanUv.push(t, 0);
    fanCol.push(aoBase, aoBase * 0.985, aoBase * 0.95);

    fanPos.push(xTip, yTip, zTip);
    fanUv.push(t, 1);
    fanCol.push(aoTip, aoTip * 0.99, aoTip * 0.96);
  }
  for (let i = 0; i < pleatCount * 2; i++) {
    const b0 = i * 2;
    const t0 = i * 2 + 1;
    const b1 = (i + 1) * 2;
    const t1 = (i + 1) * 2 + 1;
    fanIdx.push(b0, b1, t0, t0, b1, t1);
  }
  const fanNapkin = new THREE.BufferGeometry();
  fanNapkin.setAttribute("position", new THREE.Float32BufferAttribute(fanPos, 3));
  fanNapkin.setAttribute("uv", new THREE.Float32BufferAttribute(fanUv, 2));
  fanNapkin.setAttribute("color", new THREE.Float32BufferAttribute(fanCol, 3));
  fanNapkin.setIndex(fanIdx);
  fanNapkin.computeVertexNormals();
  fanNapkin.computeBoundingSphere();

  // 5. Merged Silver Cutlery (4-tine Fork, Contoured Steak Knife, & Tea Spoon)
  const forkHandle = new THREE.BoxGeometry(0.012, 0.005, 0.135);
  forkHandle.translate(-0.228, 0.005, 0.06);
  const forkNeck = new THREE.BoxGeometry(0.026, 0.0045, 0.016);
  forkNeck.translate(-0.228, 0.006, -0.012);
  const tineOffsets = [-0.01, -0.0033, 0.0033, 0.01];
  const forkParts = tineOffsets.map((tx) => {
    const tine = new THREE.BoxGeometry(0.003, 0.0035, 0.048);
    tine.translate(-0.228 + tx, 0.006, -0.042);
    return tine;
  });

  const knifeHandle = new THREE.BoxGeometry(0.014, 0.006, 0.115);
  knifeHandle.translate(0.228, 0.005, 0.068);
  const knifeBlade = new THREE.BoxGeometry(0.017, 0.003, 0.108);
  knifeBlade.translate(0.228, 0.0055, -0.04);

  const cutlerySilver = mergeSafe([forkHandle, forkNeck, ...forkParts, knifeHandle, knifeBlade]);

  // 6. Hollowed Square Porcelain Sauce Bowl + Curved Soup Spoon + Sculpted Chopstick Rest
  // Hollowed sauce dish built from bottom + 4 sloped walls (real concave bowl!)
  const dBottom = new THREE.BoxGeometry(0.072, 0.005, 0.072);
  dBottom.translate(-0.245, 0.0025, -0.155);
  paintVertexAO(dBottom, () => 0.76);
  const wallN = new THREE.BoxGeometry(0.096, 0.017, 0.012);
  wallN.translate(-0.245, 0.009, -0.197);
  const wallS = new THREE.BoxGeometry(0.096, 0.017, 0.012);
  wallS.translate(-0.245, 0.009, -0.113);
  const wallW = new THREE.BoxGeometry(0.012, 0.017, 0.072);
  wallW.translate(-0.287, 0.009, -0.155);
  const wallE = new THREE.BoxGeometry(0.012, 0.017, 0.072);
  wallE.translate(-0.203, 0.009, -0.155);

  const spoonBowl = new THREE.SphereGeometry(0.025, 12, 10);
  spoonBowl.scale(0.86, 0.38, 1.32);
  spoonBowl.translate(-0.275, 0.008, -0.048);
  const spoonStem = new THREE.BoxGeometry(0.01, 0.005, 0.105);
  spoonStem.rotateX(-0.14);
  spoonStem.translate(-0.275, 0.014, 0.022);
  const chopRest = new THREE.CylinderGeometry(0.009, 0.012, 0.052, 10);
  chopRest.rotateZ(Math.PI / 2);
  chopRest.translate(0.268, 0.009, -0.045);

  const porcelainSides = mergeSafe([
    dBottom,
    wallN,
    wallS,
    wallW,
    wallE,
    spoonBowl,
    spoonStem,
    chopRest,
  ]);

  // 7. Pair of Ivory-Gold Chopsticks
  const chop1 = new THREE.CylinderGeometry(0.0024, 0.0042, 0.245, 8);
  chop1.rotateX(Math.PI / 2 - 0.04);
  chop1.translate(0.261, 0.014, 0.018);
  const chop2 = new THREE.CylinderGeometry(0.0024, 0.0042, 0.245, 8);
  chop2.rotateX(Math.PI / 2 - 0.04);
  chop2.translate(0.276, 0.014, 0.018);
  const chopsticks = mergeSafe([chop1, chop2]);

  // 8. Single Elegant Crystal Red Wine Goblet per Seat (clean, uncluttered luxury setting)
  const makeGoblet = (height: number, bowlRadius: number, tulipTopRatio: number) => {
    const stemTop = height * 0.5;
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(0.001, 0.001),
      new THREE.Vector2(0.04, 0.001),
      new THREE.Vector2(0.038, 0.0055),
      new THREE.Vector2(0.0065, 0.014),
      new THREE.Vector2(0.005, stemTop),
      new THREE.Vector2(bowlRadius * 0.52, stemTop + 0.02),
      new THREE.Vector2(bowlRadius, stemTop + (height - stemTop) * 0.44),
      new THREE.Vector2(bowlRadius * 0.94, stemTop + (height - stemTop) * 0.78),
      new THREE.Vector2(bowlRadius * tulipTopRatio, height),
      new THREE.Vector2(bowlRadius * (tulipTopRatio - 0.04), height),
      new THREE.Vector2(bowlRadius * 0.9, stemTop + (height - stemTop) * 0.44),
      new THREE.Vector2(0.002, stemTop + 0.018),
    ];
    return new THREE.LatheGeometry(pts, 18);
  };
  const stemware = makeGoblet(0.228, 0.046, 0.82);
  stemware.translate(0.145, 0, -0.205);

  // 9. Ruby-Red Wine Liquid Meniscus Fill inside the Single Wine Goblet
  const liquidPts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.133),
    new THREE.Vector2(0.025, 0.144),
    new THREE.Vector2(0.039, 0.16),
    new THREE.Vector2(0.038, 0.171),
    new THREE.Vector2(0.032, 0.1695),
    new THREE.Vector2(0.001, 0.169),
  ];
  const wineLiquidRed = new THREE.LatheGeometry(liquidPts, 16);
  wineLiquidRed.computeVertexNormals();
  wineLiquidRed.translate(0.145, 0, -0.205);

  return {
    charger,
    porcelainPlate,
    menuCard,
    fanNapkin,
    cutlerySilver,
    porcelainSides,
    chopsticks,
    stemware,
    wineLiquidRed,
  };
}

/**
 * Lazy Susan center props: tall 0.34m Bordeaux wine bottle + foil capsule + label wrap,
 * sculpted porcelain pouring pitchers with curved handles/spouts + shakers, and table sign.
 */
export function createLazySusanPropsGeometries() {
  // 1. Tall Bordeaux Wine Bottle (0.34m) + Gold Neck Foil Capsule
  const bottleProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.043, 0.0),
    new THREE.Vector2(0.044, 0.195),
    new THREE.Vector2(0.037, 0.23),
    new THREE.Vector2(0.017, 0.258),
    new THREE.Vector2(0.016, 0.335),
    new THREE.Vector2(0.018, 0.34),
    new THREE.Vector2(0.001, 0.34),
  ];
  const wineBottle = new THREE.LatheGeometry(bottleProfile, 18);
  wineBottle.computeVertexNormals();

  const wineLabel = new THREE.CylinderGeometry(0.045, 0.045, 0.11, 18, 1, true, -Math.PI * 0.45, Math.PI * 0.9);
  wineLabel.translate(0, 0.115, 0);

  const wineFoil = new THREE.CylinderGeometry(0.0175, 0.0175, 0.056, 14);
  wineFoil.translate(0, 0.312, 0);

  // 2. Sculpted Porcelain Pouring Pitchers with Handles/Spouts + Salt & Pepper Shakers
  const makePitcher = (x: number, z: number, h: number) => {
    const p: THREE.Vector2[] = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.038, 0.0),
      new THREE.Vector2(0.044, h * 0.36),
      new THREE.Vector2(0.02, h * 0.72),
      new THREE.Vector2(0.028, h * 0.94),
      new THREE.Vector2(0.016, h),
      new THREE.Vector2(0.001, h),
    ];
    const body = new THREE.LatheGeometry(p, 14);
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.022, h * 0.82, 0),
      new THREE.Vector3(0.054, h * 0.68, 0),
      new THREE.Vector3(0.038, h * 0.34, 0),
    ]);
    const handle = new THREE.TubeGeometry(handleCurve, 10, 0.0045, 6, false);
    const g = mergeSafe([body, handle]);
    g.translate(x, 0, z);
    return g;
  };
  const cruet1 = makePitcher(-0.062, 0.0, 0.175);
  const cruet2 = makePitcher(0.062, 0.025, 0.155);
  const shaker1 = new THREE.CylinderGeometry(0.024, 0.028, 0.08, 12);
  shaker1.translate(-0.018, 0.04, 0.075);
  const shaker2 = new THREE.CylinderGeometry(0.024, 0.028, 0.08, 12);
  shaker2.translate(0.042, 0.04, -0.062);
  const cruetSet = mergeSafe([cruet1, cruet2, shaker1, shaker2]);

  // 3. Table Number Stand (slim gold pedestal + circular plaque ring) & Double-Sided Card Disc
  const standBase = new THREE.CylinderGeometry(0.05, 0.058, 0.014, 18);
  standBase.translate(0, 0.007, 0);
  const standStem = new THREE.CylinderGeometry(0.008, 0.01, 0.27, 10);
  standStem.translate(0, 0.14, 0);
  const standRing = new THREE.TorusGeometry(0.106, 0.009, 10, 28);
  standRing.translate(0, 0.365, 0);
  const tableSignStand = mergeSafe([standBase, standStem, standRing]);

  const signFront = new THREE.CircleGeometry(0.102, 24);
  signFront.translate(0, 0.365, 0.005);
  const signBack = new THREE.CircleGeometry(0.102, 24);
  signBack.rotateY(Math.PI);
  signBack.translate(0, 0.365, -0.005);
  const tableSignFace = mergeSafe([signFront, signBack]);

  return {
    wineBottle,
    wineLabel,
    wineFoil,
    cruetSet,
    tableSignStand,
    tableSignFace,
  };
}

/**
 * Shared 7-Course Photorealistic Banquet Platter Layout around the Lazy Susan (R = 0.485m,
 * 51.4° spacing, full life-sized platters with zero overlap against each other, the center
 * crystal vase, wine bottles, or gold rim).
 * Exported so BanquetZone uses the exact same positions for click/hover course resolution.
 */
export interface FeastPlatterSlot {
  angle: number;
  radius: number;
  courseId: number;
  hitRadius: number;
  rx: number;
  rz: number;
  kind: "plate" | "hotpot";
  reliefHeight: number;
}

export const FEAST_PLATTER_SLOTS: FeastPlatterSlot[] = [
  { angle: 0.22, radius: 0.485, courseId: 1, hitRadius: 0.17, rx: 0.152, rz: 0.152, kind: "plate", reliefHeight: 0.022 }, // MÓN 01: Khai vị tam hợp
  { angle: 1.118, radius: 0.485, courseId: 2, hitRadius: 0.185, rx: 0.175, rz: 0.132, kind: "plate", reliefHeight: 0.026 }, // MÓN 02: Tôm hùm bỏ lò phô mai
  { angle: 2.015, radius: 0.485, courseId: 3, hitRadius: 0.185, rx: 0.178, rz: 0.126, kind: "plate", reliefHeight: 0.024 }, // MÓN 03: Cá tầm hấp Hồng Kông
  { angle: 2.913, radius: 0.485, courseId: 4, hitRadius: 0.17, rx: 0.15, rz: 0.15, kind: "plate", reliefHeight: 0.024 }, // MÓN 04: Bò Mỹ áp chảo sốt tiêu xanh
  { angle: 3.81, radius: 0.485, courseId: 5, hitRadius: 0.185, rx: 0.175, rz: 0.132, kind: "plate", reliefHeight: 0.025 }, // MÓN 05: Gà hấp da vàng & xôi hạt sen
  { angle: 4.708, radius: 0.48, courseId: 6, hitRadius: 0.175, rx: 0.15, rz: 0.15, kind: "hotpot", reliefHeight: 0.015 }, // MÓN 06: Thố lẩu hải sản nấm tuyết 2 quai bạc
  { angle: 5.606, radius: 0.485, courseId: 7, hitRadius: 0.165, rx: 0.144, rz: 0.144, kind: "plate", reliefHeight: 0.02 }, // MÓN 07: Bánh Mousse việt quất xanh pastel
];

/**
 * Builds a 3D domed/organic relief surface inside a round or oval platter well with crisp
 * outward (+Y) normals and clean circular/elliptical UV mapping onto [0..1] for real food photos.
 */
function createFoodReliefCap(
  rx: number,
  rz: number,
  baseY: number,
  reliefHeight: number,
  rings = 8,
  segs = 32,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const stride = segs + 1;

  for (let i = 0; i <= rings; i++) {
    const rFrac = i / rings;
    // Smooth 3D mound profile rising gently from plate well to organic food crown
    const dome = Math.pow(Math.max(0, 1 - rFrac * rFrac), 0.72);
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const micro = rFrac > 0.05 && rFrac < 0.92 ? (0.0022 * Math.sin(a * 5 + rFrac * 4) + 0.0014 * Math.cos(a * 9)) * dome : 0;
      const x = rx * rFrac * ca;
      const z = rz * rFrac * sa;
      const y = baseY + reliefHeight * dome + micro;

      pos.push(x, y, z);
      // v = 0.5 - sa * 0.48 aligns top of overhead photograph with -Z (right-side-up)
      uv.push(0.5 + ca * rFrac * 0.485, 0.5 - sa * rFrac * 0.485);
    }
  }

  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      // (d - a) x (b - a) = (+Z) x (+X) = +Y (upward outward normal!)
      idx.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 7 Life-Sized Photorealistic 3D Banquet Dishes on the Lazy Susan:
 *  - Bright snow-white glazed porcelain platters + elevated 2-handled hotpot tureen & saucer
 *  - Hairline metallic silver plate rims + hotpot handles
 *  - 7 dedicated 3D relief food surfaces UV-mapped 1-to-1 to real overhead food photography
 */
export function createFeastBanquetDishesGeometries() {
  const porcelainParts: THREE.BufferGeometry[] = [];
  const silverParts: THREE.BufferGeometry[] = [];
  const dishReliefGeos: { courseId: number; geometry: THREE.BufferGeometry }[] = [];

  const transformToSlot = (g: THREE.BufferGeometry, slot: FeastPlatterSlot) => {
    const tangentYaw = Math.PI / 2 - slot.angle;
    g.rotateY(tangentYaw);
    g.translate(Math.cos(slot.angle) * slot.radius, 0, Math.sin(slot.angle) * slot.radius);
    return g;
  };

  // Bright, thin-rimmed snow-white fine porcelain platter (gentle upward lip -> no dark grey rim shading!)
  const addBrightPlatter = (slot: FeastPlatterSlot, rx: number, rz: number, depth = 0.017) => {
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.68, 0.0),
      new THREE.Vector2(0.84, depth * 0.35),
      new THREE.Vector2(1.0, depth),
      new THREE.Vector2(0.975, depth + 0.0022),
      new THREE.Vector2(0.82, depth * 0.56),
      new THREE.Vector2(0.68, depth * 0.32),
      new THREE.Vector2(0.001, depth * 0.28),
    ];
    const plate = new THREE.LatheGeometry(profile, 32);
    plate.scale(rx, 1, rz);
    plate.computeVertexNormals();
    paintVertexAO(plate, (x, _y, z) => {
      const rn = Math.hypot(x / rx, z / rz);
      return rn < 0.72 ? 0.96 : 1.03;
    });
    porcelainParts.push(transformToSlot(plate, slot));

    // Delicate hairline silver rim accent
    const rim = new THREE.TorusGeometry(0.985, 0.002 / Math.max(rx, rz), 6, 32);
    rim.rotateX(Math.PI / 2);
    rim.scale(rx, 1, rz);
    rim.translate(0, depth + 0.0024, 0);
    silverParts.push(transformToSlot(rim, slot));
  };

  FEAST_PLATTER_SLOTS.forEach((slot) => {
    if (slot.kind === "hotpot") {
      // Saucer underneath + Tall Snow-White Porcelain Hotpot Tureen with 2 Curved Silver Handles
      addBrightPlatter(slot, slot.rx, slot.rz, 0.015);

      const tureenProfile: THREE.Vector2[] = [
        new THREE.Vector2(0.001, 0.005),
        new THREE.Vector2(0.08, 0.005),
        new THREE.Vector2(0.088, 0.022),
        new THREE.Vector2(0.118, 0.056),
        new THREE.Vector2(0.126, 0.098),
        new THREE.Vector2(0.117, 0.101),
        new THREE.Vector2(0.11, 0.08),
        new THREE.Vector2(0.001, 0.076),
      ];
      const tureen = new THREE.LatheGeometry(tureenProfile, 28);
      tureen.computeVertexNormals();
      paintVertexAO(tureen, (_x, y) => (y < 0.025 ? 0.92 : 1.03));
      porcelainParts.push(transformToSlot(tureen, slot));

      const mouthRim = new THREE.TorusGeometry(0.122, 0.0042, 8, 28);
      mouthRim.rotateX(Math.PI / 2);
      mouthRim.translate(0, 0.1, 0);
      silverParts.push(transformToSlot(mouthRim, slot));

      const footRim = new THREE.TorusGeometry(0.084, 0.0036, 7, 24);
      footRim.rotateX(Math.PI / 2);
      footRim.translate(0, 0.013, 0);
      silverParts.push(transformToSlot(footRim, slot));

      [-1, 1].forEach((side) => {
        const hCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.12, 0.088, 0),
          new THREE.Vector3(side * 0.148, 0.092, 0),
          new THREE.Vector3(side * 0.142, 0.068, 0),
          new THREE.Vector3(side * 0.114, 0.064, 0),
        ]);
        const handle = new THREE.TubeGeometry(hCurve, 10, 0.0045, 7, false);
        silverParts.push(transformToSlot(handle, slot));
      });

      // Slightly domed real-photo seafood soup surface inside the porcelain pot mouth
      const soupCap = createFoodReliefCap(0.112, 0.112, 0.085, slot.reliefHeight, 7, 28);
      dishReliefGeos.push({ courseId: slot.courseId, geometry: transformToSlot(soupCap, slot) });
    } else {
      addBrightPlatter(slot, slot.rx, slot.rz, 0.017);
      // 3D domed relief food mesh nestled cleanly inside the porcelain platter rim (85% of outer radius)
      const foodCap = createFoodReliefCap(
        slot.rx * 0.85,
        slot.rz * 0.85,
        0.0085,
        slot.reliefHeight,
        8,
        32,
      );
      dishReliefGeos.push({ courseId: slot.courseId, geometry: transformToSlot(foodCap, slot) });
    }
  });

  return {
    feastPorcelain: mergeSafe(porcelainParts),
    feastSilverTrim: mergeSafe(silverParts),
    dishReliefGeos,
  };
}
