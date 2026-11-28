import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * High-precision procedural 3D geometry builder for a glossy white Concert Grand Piano
 * (Steinway Model D / Yamaha CFX proportions) + matching tufted piano bench + 2-tier white podium.
 *
 * Local piano coordinate convention (y = 0 sits flush on top of the podium):
 *  - `-X`: Straight bass spine (lid hinge axis at x = -0.765)
 *  - `+X`: Sweeping S-curve treble bentside (opens toward audience in 3/4 view)
 *  - `+Z`: Keyboard front (pianist sits at +Z looking toward -Z)
 *  - `-Z`: Rounded grand tail
 */

export const PIANO_PODIUM_HEIGHT = 0.22; // Two 0.11m crisp white circular tiers
export const PIANO_LID_HINGE_X = -0.758;
export const PIANO_LID_HINGE_Y = 1.045;
export const PIANO_LID_OPEN_ANGLE = 0.72; // ~41° concert full-stick lid lift matching PIANO HOUSE reference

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
    throw new Error("[grandPianoGeometry] mergeGeometries returned null");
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
      0.55,
      1.04,
    );
    cols[i * 3] = s;
    cols[i * 3 + 1] = s;
    cols[i * 3 + 2] = Math.min(1.04, s * 1.005);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return geo;
}

/**
 * Builds the iconic 2D Concert Grand Piano S-curve outline in Shape space `(sx = x, sy = -z)`.
 * After `rotateX(-Math.PI / 2)`, `(sx, sy, ez)` maps cleanly to `(x, ez, z)` with outward normals.
 */
function buildGrandPlanShape(inset = 0, frontZ = 0.64): THREE.Shape {
  const leftX = -0.77 + inset;
  const rightX = 0.77 - inset;
  const fY = -frontZ + inset; // sy = -z

  const s = new THREE.Shape();
  // Start at front-left corner of main rim (bass cheek junction)
  s.moveTo(leftX, fY);
  // Front-straight edge across behind the keyboard
  s.lineTo(rightX, fY);
  // Short straight treble side before the sweeping S-bend
  s.lineTo(rightX, -0.34 + inset * 0.5);
  // Iconic concave-to-convex treble S-curve bentside sweeping smoothly toward the tail
  s.bezierCurveTo(
    rightX,
    -0.02,
    0.42 - inset * 0.6,
    0.04,
    0.34 - inset * 0.75,
    0.42 - inset * 0.3,
  );
  s.bezierCurveTo(
    0.26 - inset * 0.8,
    0.78 - inset * 0.4,
    0.28 - inset * 0.85,
    1.18 - inset * 0.9,
    -0.08,
    1.28 - inset,
  );
  // Broad rounded tail curve meeting the straight bass spine
  s.bezierCurveTo(
    -0.46 + inset * 0.6,
    1.34 - inset,
    leftX,
    1.12 - inset * 0.7,
    leftX,
    0.72 - inset * 0.4,
  );
  // Straight bass spine all the way back to the front-left corner
  s.lineTo(leftX, fY);
  return s;
}

/**
 * Builds a classic tapered octagonal/chamfered concert grand piano leg with carved upper
 * mounting block, molded collar ring, tapered column, brass ferrule & twin-wheel brass caster.
 */
function createGrandLegParts(lx: number, lz: number) {
  const whiteParts: THREE.BufferGeometry[] = [];
  const brassParts: THREE.BufferGeometry[] = [];

  // 1. Upper leg mounting block & stepped architectural capital (y = 0.565..0.725)
  const capBlock = new THREE.BoxGeometry(0.155, 0.068, 0.155);
  capBlock.translate(lx, 0.692, lz);
  paintVertexAO(capBlock, (_x, y) => (y > 0.71 ? 0.82 : 0.98));
  whiteParts.push(capBlock);

  const collarProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.056, 0.56),
    new THREE.Vector2(0.072, 0.585),
    new THREE.Vector2(0.065, 0.608),
    new THREE.Vector2(0.084, 0.638),
    new THREE.Vector2(0.088, 0.66),
    new THREE.Vector2(0.074, 0.665),
  ];
  const collar = new THREE.LatheGeometry(collarProfile, 8);
  collar.rotateY(Math.PI / 8);
  collar.translate(lx, 0, lz);
  paintVertexAO(collar, (_x, y) => 0.88 + ((y - 0.56) / 0.11) * 0.12);
  whiteParts.push(collar);

  // 2. Crisp tapered chamfered spade column (y = 0.085..0.568)
  const shaft = new THREE.CylinderGeometry(0.058, 0.036, 0.485, 8);
  shaft.rotateY(Math.PI / 8);
  shaft.translate(lx, 0.326, lz);
  paintVertexAO(shaft, (_x, y) => 0.88 + (y / 0.58) * 0.12);
  whiteParts.push(shaft);

  // Decorative lower cuff ring above brass caster
  const cuff = new THREE.CylinderGeometry(0.041, 0.038, 0.024, 12);
  cuff.translate(lx, 0.095, lz);
  whiteParts.push(cuff);

  // 3. Solid brass socket cup, swivel fork & twin caster wheels seated flush at y = 0
  const ferrule = new THREE.CylinderGeometry(0.037, 0.028, 0.034, 14);
  ferrule.translate(lx, 0.068, lz);
  brassParts.push(ferrule);

  const fork = new THREE.BoxGeometry(0.044, 0.026, 0.032);
  fork.translate(lx, 0.042, lz);
  brassParts.push(fork);

  [-0.015, 0.015].forEach((dx) => {
    const wheel = new THREE.CylinderGeometry(0.024, 0.024, 0.011, 16);
    wheel.rotateZ(Math.PI / 2);
    wheel.translate(lx + dx, 0.024, lz + 0.006);
    brassParts.push(wheel);
  });

  return { whiteParts, brassParts };
}

/**
 * Generates high-detail 3D geometries for the White Concert Grand Piano, matching bench & podium.
 */
export function createConcertGrandPianoGeometries() {
  const whiteLacquerParts: THREE.BufferGeometry[] = [];
  const brassHardwareParts: THREE.BufferGeometry[] = [];
  const harpGoldParts: THREE.BufferGeometry[] = [];
  const stringMetalParts: THREE.BufferGeometry[] = [];
  const bassCopperStringParts: THREE.BufferGeometry[] = [];

  // =========================================================================
  // 1. HOLLOW S-CURVE GRAND PIANO CASE (OUTER RIM + BEVELED MOLDING + BELLY)
  // =========================================================================
  const outerShape = buildGrandPlanShape(0, 0.64);
  const innerHole = buildGrandPlanShape(0.065, 0.575);
  outerShape.holes.push(innerHole);

  const rimGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.315,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.009,
    bevelSegments: 3,
    curveSegments: 36,
  });
  rimGeo.rotateX(-Math.PI / 2);
  rimGeo.translate(0, 0.725, 0);
  paintVertexAO(rimGeo, (_x, y) => (y < 0.75 ? 0.86 : y > 1.02 ? 1.02 : 0.96));
  whiteLacquerParts.push(rimGeo);

  // Lower structural belly floor under the soundboard (y = 0.70..0.745)
  const bellyShape = buildGrandPlanShape(0.02, 0.62);
  const bellyGeo = new THREE.ExtrudeGeometry(bellyShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 32,
  });
  bellyGeo.rotateX(-Math.PI / 2);
  bellyGeo.translate(0, 0.7, 0);
  paintVertexAO(bellyGeo, (_x, y) => (y < 0.72 ? 0.82 : 0.94));
  whiteLacquerParts.push(bellyGeo);

  // Lower recessed decorative rim bead molding around the bottom perimeter
  const rimBeadShape = buildGrandPlanShape(-0.008, 0.648);
  rimBeadShape.holes.push(buildGrandPlanShape(0.03, 0.61));
  const rimBead = new THREE.ExtrudeGeometry(rimBeadShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 32,
  });
  rimBead.rotateX(-Math.PI / 2);
  rimBead.translate(0, 0.71, 0);
  whiteLacquerParts.push(rimBead);

  // =========================================================================
  // 2. KEYBED, SCULPTED CHEEK BLOCKS, FALLBOARD & MUSIC DESK
  // =========================================================================
  // Extended beveled keybed table supporting the 88 keys
  const keybed = new THREE.BoxGeometry(1.54, 0.068, 0.44);
  keybed.translate(0, 0.708, 0.81);
  paintVertexAO(keybed, (_x, y) => (y < 0.69 ? 0.82 : 0.98));
  whiteLacquerParts.push(keybed);

  // Front keyslip rail right in front of the white keys
  const keyslip = new THREE.BoxGeometry(1.52, 0.032, 0.026);
  keyslip.translate(0, 0.752, 1.018);
  whiteLacquerParts.push(keyslip);

  // Sculpted S-profile left & right cheek blocks framing the keyboard
  const cheekShape = new THREE.Shape();
  cheekShape.moveTo(0, 0);
  cheekShape.lineTo(0.39, 0);
  cheekShape.lineTo(0.39, 0.072);
  cheekShape.bezierCurveTo(0.34, 0.092, 0.25, 0.095, 0.18, 0.145);
  cheekShape.bezierCurveTo(0.11, 0.195, 0.06, 0.285, 0, 0.305);
  cheekShape.lineTo(0, 0);

  [-0.77, 0.695].forEach((cx) => {
    const cheek = new THREE.ExtrudeGeometry(cheekShape, {
      depth: 0.074,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 3,
      curveSegments: 20,
    });
    // Extrude along +Z -> rotateY(-PI/2) so shape X goes to +Z (forward) and depth goes along +X
    cheek.rotateY(-Math.PI / 2);
    cheek.translate(cx + 0.074, 0.735, 0.635);
    paintVertexAO(cheek, (_x, y) => 0.9 + Math.min(0.12, (y - 0.73) * 0.4));
    whiteLacquerParts.push(cheek);
  });

  // Curved open fallboard (key lid standing upright behind the keyboard)
  const fallboard = new THREE.BoxGeometry(1.39, 0.155, 0.026);
  fallboard.rotateX(-0.14);
  fallboard.translate(0, 0.845, 0.665);
  paintVertexAO(fallboard, (_x, y) => (y < 0.79 ? 0.84 : 1.0));
  whiteLacquerParts.push(fallboard);

  // Upper nameboard shelf behind fallboard
  const upperShelf = new THREE.BoxGeometry(1.48, 0.032, 0.16);
  upperShelf.translate(0, 0.975, 0.59);
  whiteLacquerParts.push(upperShelf);

  // Delicate brass emblem bar centered on fallboard
  const emblemBar = new THREE.BoxGeometry(0.18, 0.012, 0.006);
  emblemBar.rotateX(-0.14);
  emblemBar.translate(0, 0.855, 0.681);
  brassHardwareParts.push(emblemBar);

  // Ornate open-frame Music Desk resting at concert angle
  const deskGroupParts: THREE.BufferGeometry[] = [];
  const deskLedge = new THREE.BoxGeometry(0.92, 0.018, 0.055);
  deskLedge.translate(0, 0, 0.02);
  deskGroupParts.push(deskLedge);
  const deskTopRail = new THREE.BoxGeometry(0.86, 0.022, 0.016);
  deskTopRail.translate(0, 0.255, 0);
  deskGroupParts.push(deskTopRail);
  const deskBotRail = new THREE.BoxGeometry(0.86, 0.022, 0.016);
  deskBotRail.translate(0, 0.022, 0);
  deskGroupParts.push(deskBotRail);
  [-0.42, -0.18, 0.18, 0.42].forEach((dx) => {
    const stile = new THREE.BoxGeometry(0.024, 0.25, 0.016);
    stile.translate(dx, 0.138, 0);
    deskGroupParts.push(stile);
  });
  const deskCenterPanel = new THREE.BoxGeometry(0.32, 0.21, 0.012);
  deskCenterPanel.translate(0, 0.138, 0);
  deskGroupParts.push(deskCenterPanel);

  const musicDesk = mergeSafe(deskGroupParts);
  musicDesk.rotateX(-0.34);
  musicDesk.translate(0, 0.992, 0.575);
  whiteLacquerParts.push(musicDesk);

  // Open double-page sheet music resting cleanly on the angled music desk
  const leftPage = new THREE.BoxGeometry(0.245, 0.31, 0.005);
  leftPage.rotateY(0.06);
  leftPage.translate(-0.124, 0.168, 0.022);
  const rightPage = new THREE.BoxGeometry(0.245, 0.31, 0.005);
  rightPage.rotateY(-0.06);
  rightPage.translate(0.124, 0.168, 0.022);
  const sheetMusicGeo = mergeSafe([leftPage, rightPage]);
  sheetMusicGeo.rotateX(-0.34);
  sheetMusicGeo.translate(0, 0.992, 0.575);

  // =========================================================================
  // 3. AUTHENTIC 88-KEY IVORY WHITE & EBONY BLACK KEYBOARD + RED FELT STRIP
  // =========================================================================
  const whiteKeyParts: THREE.BufferGeometry[] = [];
  const blackKeyParts: THREE.BufferGeometry[] = [];
  const keySpanW = 1.36;
  const whiteCount = 52;
  const whitePitch = keySpanW / whiteCount;
  const whiteW = whitePitch * 0.89;
  const startX = -keySpanW / 2 + whitePitch / 2;

  for (let i = 0; i < whiteCount; i++) {
    const kx = startX + i * whitePitch;
    const wk = new THREE.BoxGeometry(whiteW, 0.024, 0.285);
    wk.translate(kx, 0.755, 0.858);
    paintVertexAO(wk, (_x, y, z) => {
      const backDark = z < 0.74 ? 0.88 : 1.0;
      return y < 0.748 ? 0.82 : backDark;
    });
    whiteKeyParts.push(wk);

    // Real 88-key piano starts on A0 (idx 0 = A, 1 = B, 2 = C, 3 = D, 4 = E, 5 = F, 6 = G...)
    // Sharp/black key exists to the right of A, C, D, F, G (not after B or E, and not after last C8)
    const noteInOctave = (i + 5) % 7; // 0=C, 1=D, 2=E, 3=F, 4=G, 5=A, 6=B
    const hasBlackRight =
      i < whiteCount - 1 && (noteInOctave === 0 || noteInOctave === 1 || noteInOctave === 3 || noteInOctave === 4 || noteInOctave === 5);

    if (hasBlackRight) {
      const bk = new THREE.BoxGeometry(whitePitch * 0.56, 0.022, 0.172);
      bk.translate(kx + whitePitch * 0.5, 0.774, 0.802);
      paintVertexAO(bk, (_x, y) => (y > 0.78 ? 1.02 : 0.72));
      blackKeyParts.push(bk);
    }
  }

  const whiteKeysGeo = mergeSafe(whiteKeyParts);
  const blackKeysGeo = mergeSafe(blackKeyParts);

  const redFeltGeo = new THREE.BoxGeometry(1.38, 0.012, 0.018);
  redFeltGeo.translate(0, 0.77, 0.708);

  // =========================================================================
  // 4. INTERIOR ACOUSTIC CHAMBER: SPRUCE SOUNDBOARD, GILDED HARP & STRINGS
  // =========================================================================
  const soundboardShape = buildGrandPlanShape(0.072, 0.565);
  const soundboardGeo = new THREE.ExtrudeGeometry(soundboardShape, {
    depth: 0.022,
    bevelEnabled: false,
    curveSegments: 30,
  });
  soundboardGeo.rotateX(-Math.PI / 2);
  soundboardGeo.translate(0, 0.775, 0);

  // Cast-iron gilded harp plate with 4 circular acoustic soundholes
  const harpShape = buildGrandPlanShape(0.088, 0.545);
  const soundholes: [number, number, number][] = [
    [-0.36, 0.94, 0.135],
    [-0.08, 0.76, 0.115],
    [0.06, 0.44, 0.095],
    [0.24, 0.16, 0.082],
  ];
  soundholes.forEach(([hx, hy, hr]) => {
    const hole = new THREE.Path();
    hole.absarc(hx, hy, hr, 0, Math.PI * 2, true);
    harpShape.holes.push(hole);
  });

  const harpPlate = new THREE.ExtrudeGeometry(harpShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 28,
  });
  harpPlate.rotateX(-Math.PI / 2);
  harpPlate.translate(0, 0.858, 0);
  paintVertexAO(harpPlate, (_x, y) => (y < 0.865 ? 0.82 : 1.02));
  harpGoldParts.push(harpPlate);

  // Diagonal structural cast-iron struts across the harp plate
  const strutSpecs: [[number, number], [number, number], number][] = [
    [[-0.62, 0.46], [-0.58, -1.04], 0.036],
    [[-0.24, 0.46], [-0.36, -1.1], 0.038],
    [[0.16, 0.46], [-0.04, -1.08], 0.036],
    [[0.52, 0.46], [0.22, -0.58], 0.032],
    [[-0.64, 0.48], [0.64, 0.48], 0.045], // Pinblock front capo bar
  ];
  strutSpecs.forEach(([p0, p1, w]) => {
    const dx = p1[0] - p0[0];
    const dz = p1[1] - p0[1];
    const len = Math.hypot(dx, dz);
    const bar = new THREE.BoxGeometry(w, 0.032, len);
    bar.rotateY(Math.atan2(dx, dz));
    bar.translate((p0[0] + p1[0]) / 2, 0.892, (p0[1] + p1[1]) / 2);
    harpGoldParts.push(bar);
  });

  // Curved acoustic wooden bridge on top of harp/soundboard
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.56, 0.875, -0.82),
    new THREE.Vector3(-0.18, 0.875, -0.58),
    new THREE.Vector3(0.18, 0.875, -0.22),
    new THREE.Vector3(0.56, 0.875, 0.12),
  ]);
  const bridgeGeo = new THREE.TubeGeometry(bridgeCurve, 24, 0.018, 8, false);
  harpGoldParts.push(bridgeGeo);

  // 42 Bright Steel Treble/Mid Strings + Tuning Pin Row
  for (let i = 0; i < 42; i++) {
    const t = i / 41;
    const xStart = THREE.MathUtils.lerp(-0.42, 0.62, t);
    const zStart = 0.46;
    const xEnd = THREE.MathUtils.lerp(-0.52, 0.62, t);
    // Longer strings on the bass side, curving shorter along the treble S-bend
    const zEnd = THREE.MathUtils.lerp(-1.08, -0.18, Math.pow(t, 0.72));
    const dx = xEnd - xStart;
    const dz = zEnd - zStart;
    const len = Math.hypot(dx, dz);

    const str = new THREE.CylinderGeometry(0.0022, 0.0022, len, 5);
    str.rotateX(Math.PI / 2);
    str.rotateY(Math.atan2(dx, dz));
    str.translate((xStart + xEnd) / 2, 0.888, (zStart + zEnd) / 2);
    stringMetalParts.push(str);

    // Tuning pin on pinblock
    if (i % 2 === 0) {
      const pin = new THREE.CylinderGeometry(0.005, 0.005, 0.024, 6);
      pin.translate(xStart, 0.905, zStart + 0.03);
      stringMetalParts.push(pin);
    }
  }

  // 16 Overstrung Warm Copper-Bronze Bass Strings sweeping diagonally over the mid strings
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const xStart = THREE.MathUtils.lerp(-0.66, -0.34, t);
    const zStart = 0.44;
    const xEnd = THREE.MathUtils.lerp(-0.14, 0.14, t);
    const zEnd = THREE.MathUtils.lerp(-1.12, -0.78, t);
    const dx = xEnd - xStart;
    const dz = zEnd - zStart;
    const len = Math.hypot(dx, dz);

    const bStr = new THREE.CylinderGeometry(0.0038, 0.0038, len, 5);
    bStr.rotateX(Math.PI / 2);
    bStr.rotateY(Math.atan2(dx, dz));
    bStr.translate((xStart + xEnd) / 2, 0.908, (zStart + zEnd) / 2);
    bassCopperStringParts.push(bStr);
  }

  // =========================================================================
  // 5. CURVED S-SHAPE OPEN GRAND PIANO LID (SEPARATE GROUP AROUND HINGE AXIS)
  // =========================================================================
  // Built in lid-local space where origin is at the hinge `(PIANO_LID_HINGE_X, PIANO_LID_HINGE_Y, 0)`
  const lidShape = buildGrandPlanShape(-0.012, 0.65);
  const mainLid = new THREE.ExtrudeGeometry(lidShape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 3,
    curveSegments: 36,
  });
  mainLid.rotateX(-Math.PI / 2);
  mainLid.translate(-PIANO_LID_HINGE_X, 0, 0);

  // Subtle underside acoustic molding rim on the bottom face of the lid (seen by audience!)
  const lidUnderRimShape = buildGrandPlanShape(0.035, 0.59);
  lidUnderRimShape.holes.push(buildGrandPlanShape(0.085, 0.53));
  const lidUnderRim = new THREE.ExtrudeGeometry(lidUnderRimShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 32,
  });
  lidUnderRim.rotateX(-Math.PI / 2);
  lidUnderRim.translate(-PIANO_LID_HINGE_X, -0.01, 0);

  // Concert folded front lid flap resting neatly atop the front edge of the open lid
  const frontFlap = new THREE.BoxGeometry(1.56, 0.024, 0.28);
  frontFlap.translate(-PIANO_LID_HINGE_X, 0.042, 0.48);

  const lidWhiteGeo = mergeSafe([mainLid, lidUnderRim, frontFlap]);

  // 3 Brass Piano Hinges along the straight bass spine
  [-0.86, -0.22, 0.4].forEach((hz) => {
    const hinge = new THREE.CylinderGeometry(0.01, 0.01, 0.085, 10);
    hinge.rotateX(Math.PI / 2);
    hinge.translate(PIANO_LID_HINGE_X - 0.014, PIANO_LID_HINGE_Y + 0.004, hz);
    brassHardwareParts.push(hinge);
  });

  // Geometrically exact Lid Prop Stick connecting treble rim socket to underside of lifted lid
  // Base sits on inner treble rim: (0.61, 0.90, 0.16)
  // Target point on lifted lid: lid-local `(lx = 1.24, ly = -0.006, lz = 0.16)` rotated by +PIANO_LID_OPEN_ANGLE around Z
  const propLocalX = 1.24;
  const propZ = 0.16;
  const propTop = new THREE.Vector3(
    PIANO_LID_HINGE_X + propLocalX * Math.cos(PIANO_LID_OPEN_ANGLE),
    PIANO_LID_HINGE_Y + propLocalX * Math.sin(PIANO_LID_OPEN_ANGLE) - 0.012,
    propZ,
  );
  const propBase = new THREE.Vector3(0.64, 0.915, propZ);
  const propDir = new THREE.Vector3().subVectors(propTop, propBase);
  const propLen = propDir.length();
  const propStick = new THREE.CylinderGeometry(0.012, 0.016, propLen, 12);
  propStick.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), propDir.clone().normalize()));
  propStick.translate((propBase.x + propTop.x) / 2, (propBase.y + propTop.y) / 2, (propBase.z + propTop.z) / 2);
  whiteLacquerParts.push(propStick);

  const propTip = new THREE.CylinderGeometry(0.015, 0.014, 0.042, 12);
  propTip.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), propDir.clone().normalize()));
  propTip.translate(propTop.x, propTop.y, propTop.z);
  brassHardwareParts.push(propTip);

  // =========================================================================
  // 6. THREE SCULPTED TAPERED GRAND LEGS + BRASS CASTERS + PEDAL LYRE
  // =========================================================================
  [
    [-0.62, 0.65],
    [0.62, 0.65],
    [-0.14, -0.96],
  ].forEach(([lx, lz]) => {
    const leg = createGrandLegParts(lx, lz);
    whiteLacquerParts.push(...leg.whiteParts);
    brassHardwareParts.push(...leg.brassParts);
  });

  // Pedal Lyre Assembly centered beneath keybed at (0, 0, 0.42)
  const lyreZ = 0.42;
  const lyreBox = new THREE.BoxGeometry(0.28, 0.088, 0.115);
  lyreBox.translate(0, 0.105, lyreZ);
  paintVertexAO(lyreBox, (_x, y) => (y < 0.09 ? 0.8 : 0.98));
  whiteLacquerParts.push(lyreBox);

  // Two vertical white columns + 3 inner brass push rods
  [-0.1, 0.1].forEach((px) => {
    const col = new THREE.CylinderGeometry(0.022, 0.018, 0.56, 10);
    col.translate(px, 0.425, lyreZ);
    whiteLacquerParts.push(col);
  });
  [-0.045, 0, 0.045].forEach((rx) => {
    const rod = new THREE.CylinderGeometry(0.005, 0.005, 0.55, 8);
    rod.translate(rx, 0.425, lyreZ);
    brassHardwareParts.push(rod);
  });

  // Two diagonal stay braces connecting lyre back to belly
  [-0.085, 0.085].forEach((bx) => {
    const p0 = new THREE.Vector3(bx, 0.125, lyreZ - 0.04);
    const p1 = new THREE.Vector3(bx * 1.4, 0.7, lyreZ - 0.52);
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const stay = new THREE.CylinderGeometry(0.01, 0.01, dir.length(), 8);
    stay.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
    stay.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2);
    whiteLacquerParts.push(stay);
  });

  // 3 Sculpted Curved Solid Brass Pedals (Soft, Sostenuto, Sustain)
  [-0.072, 0, 0.072].forEach((px) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(px, 0.095, lyreZ + 0.04),
      new THREE.Vector3(px, 0.082, lyreZ + 0.115),
      new THREE.Vector3(px, 0.092, lyreZ + 0.175),
    ]);
    const pedal = new THREE.TubeGeometry(curve, 12, 0.011, 8, false);
    pedal.scale(1.15, 0.52, 1);
    brassHardwareParts.push(pedal);
  });

  // =========================================================================
  // 7. MATCHING GLOSSY WHITE CONCERT PIANO BENCH + TUFTED LEATHER CUSHION
  // =========================================================================
  const benchZ = 1.38;
  const benchFrame = new THREE.BoxGeometry(0.84, 0.078, 0.39);
  benchFrame.translate(0, 0.435, benchZ);
  paintVertexAO(benchFrame, (_x, y) => (y < 0.41 ? 0.84 : 0.99));
  whiteLacquerParts.push(benchFrame);

  // 4 Tapered glossy white bench legs with brass foot ferrules
  [
    [-0.37, benchZ - 0.155],
    [0.37, benchZ - 0.155],
    [-0.37, benchZ + 0.155],
    [0.37, benchZ + 0.155],
  ].forEach(([bx, bz]) => {
    const leg = new THREE.CylinderGeometry(0.025, 0.016, 0.405, 8);
    leg.rotateY(Math.PI / 8);
    leg.translate(bx, 0.205, bz);
    paintVertexAO(leg, (_x, y) => 0.88 + (y / 0.41) * 0.12);
    whiteLacquerParts.push(leg);

    const cap = new THREE.CylinderGeometry(0.017, 0.015, 0.026, 10);
    cap.translate(bx, 0.013, bz);
    brassHardwareParts.push(cap);
  });

  // Side brass height-adjustment knobs on bench apron
  [-0.435, 0.435].forEach((kx) => {
    const knob = new THREE.CylinderGeometry(0.024, 0.024, 0.022, 14);
    knob.rotateZ(Math.PI / 2);
    knob.translate(kx, 0.435, benchZ);
    brassHardwareParts.push(knob);
  });

  // Plump tufted ivory leather bench cushion (sculpted rounded pillow grid with subtle diamond button dimples!)
  const cSegX = 28;
  const cSegZ = 16;
  const cushionGeo = new THREE.BoxGeometry(0.85, 0.072, 0.4, cSegX, 4, cSegZ);
  const cPos = cushionGeo.getAttribute("position");
  const cCols = new Float32Array(cPos.count * 3);
  const tuftCenters: [number, number][] = [
    [-0.27, -0.075],
    [-0.09, -0.075],
    [0.09, -0.075],
    [0.27, -0.075],
    [-0.27, 0.075],
    [-0.09, 0.075],
    [0.09, 0.075],
    [0.27, 0.075],
  ];
  for (let i = 0; i < cPos.count; i++) {
    const vx = cPos.getX(i);
    let vy = cPos.getY(i);
    const vz = cPos.getZ(i);
    const nx = Math.abs(vx) / 0.425;
    const nz = Math.abs(vz) / 0.2;
    const edgeRound = Math.max(0, 1 - Math.pow(nx, 4) * 0.42 - Math.pow(nz, 4) * 0.42);
    let dimple = 0;
    if (vy > 0.01) {
      for (let k = 0; k < tuftCenters.length; k++) {
        const d = Math.hypot(vx - tuftCenters[k][0], vz - tuftCenters[k][1]);
        dimple += Math.exp(-Math.pow(d / 0.032, 2)) * 0.013;
      }
      vy = vy * (0.72 + 0.44 * edgeRound) - dimple;
      cPos.setY(i, vy);
    }
    const ao = THREE.MathUtils.clamp(0.98 - dimple * 14.0 - (vy < 0 ? 0.14 : 0), 0.72, 1.02);
    cCols[i * 3] = ao;
    cCols[i * 3 + 1] = ao * 0.992;
    cCols[i * 3 + 2] = ao * 0.978;
  }
  cPos.needsUpdate = true;
  cushionGeo.setAttribute("color", new THREE.BufferAttribute(cCols, 3));
  cushionGeo.computeVertexNormals();
  cushionGeo.translate(0, 0.506, benchZ);

  // =========================================================================
  // 8. 2-TIER WHITE CIRCULAR STAGE PODIUM (PIANO HOUSE SIGNATURE)
  // =========================================================================
  const podiumProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(2.04, 0.0),
    new THREE.Vector2(2.04, 0.098),
    new THREE.Vector2(2.022, 0.11),
    new THREE.Vector2(1.70, 0.11),
    new THREE.Vector2(1.70, 0.208),
    new THREE.Vector2(1.682, PIANO_PODIUM_HEIGHT),
    new THREE.Vector2(0.001, PIANO_PODIUM_HEIGHT),
  ];
  const podiumGeo = new THREE.LatheGeometry(podiumProfile, 64);
  podiumGeo.computeVertexNormals();
  paintVertexAO(podiumGeo, (x, y, z) => {
    const r = Math.hypot(x, z);
    const stepCrevice = Math.exp(-Math.pow((r - 1.70) / 0.06, 2)) * (y < 0.13 ? 0.15 : 0);
    const floorAo = y < 0.02 ? 0.12 : 0;
    return 1.0 - stepCrevice - floorAo;
  });

  // Subtle champagne-gold hairline trim rings inset along the 2 podium step risers
  const trim1 = new THREE.TorusGeometry(2.038, 0.006, 8, 72);
  trim1.rotateX(Math.PI / 2);
  trim1.translate(0, 0.102, 0);
  const trim2 = new THREE.TorusGeometry(1.698, 0.006, 8, 64);
  trim2.rotateX(Math.PI / 2);
  trim2.translate(0, 0.212, 0);
  const podiumTrimGeo = mergeSafe([trim1, trim2]);

  return {
    whiteLacquerGeo: mergeSafe(whiteLacquerParts),
    lidWhiteGeo,
    brassHardwareGeo: mergeSafe(brassHardwareParts),
    harpGoldGeo: mergeSafe(harpGoldParts),
    stringMetalGeo: mergeSafe(stringMetalParts),
    bassCopperStringGeo: mergeSafe(bassCopperStringParts),
    soundboardGeo,
    whiteKeysGeo,
    blackKeysGeo,
    redFeltGeo,
    sheetMusicGeo,
    cushionGeo,
    podiumGeo,
    podiumTrimGeo,
  };
}

let cachedPianoTextures: {
  spruceMap: THREE.CanvasTexture;
  sheetMusicMap: THREE.CanvasTexture;
} | null = null;

/**
 * Generates crisp procedural textures for the Sitka spruce soundboard grain and open sheet music score.
 */
export function getConcertPianoTextures() {
  if (cachedPianoTextures) return cachedPianoTextures;

  // 1. Warm Sitka Spruce Acoustic Soundboard Grain (256x256)
  const spCanvas = document.createElement("canvas");
  spCanvas.width = 256;
  spCanvas.height = 256;
  const spCtx = spCanvas.getContext("2d")!;
  spCtx.fillStyle = "#d8a863";
  spCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x++) {
    const wave =
      Math.sin(x * 0.65) * 0.5 +
      Math.sin(x * 1.9 + 0.7) * 0.3 +
      Math.sin(x * 4.3) * 0.2;
    const r = Math.round(212 + wave * 18);
    const g = Math.round(166 + wave * 15);
    const b = Math.round(100 + wave * 12);
    spCtx.fillStyle = `rgb(${r},${g},${b})`;
    spCtx.fillRect(x, 0, 1, 256);
  }
  const spruceMap = new THREE.CanvasTexture(spCanvas);
  spruceMap.colorSpace = THREE.SRGBColorSpace;
  spruceMap.wrapS = THREE.RepeatWrapping;
  spruceMap.wrapT = THREE.RepeatWrapping;
  spruceMap.repeat.set(3, 3);
  spruceMap.needsUpdate = true;

  // 2. Open Classical Wedding Sheet Music Texture (512x384)
  const smCanvas = document.createElement("canvas");
  smCanvas.width = 512;
  smCanvas.height = 384;
  const ctx = smCanvas.getContext("2d")!;
  const bg = ctx.createLinearGradient(0, 0, 512, 0);
  bg.addColorStop(0, "#faf6ee");
  bg.addColorStop(0.47, "#fdfaf3");
  bg.addColorStop(0.5, "#e2d9c8");
  bg.addColorStop(0.53, "#fdfaf3");
  bg.addColorStop(1, "#f7f2e8");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 384);

  ctx.fillStyle = "#2b2520";
  ctx.font = "italic 16px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("Canon in D", 128, 36);
  ctx.fillText("Wedding Nocturne", 384, 36);

  // Draw 6 grand staves per page with delicate notes & beams
  for (let page = 0; page < 2; page++) {
    const x0 = page === 0 ? 28 : 284;
    const x1 = page === 0 ? 228 : 484;
    for (let s = 0; s < 6; s++) {
      const yTop = 58 + s * 52;
      ctx.strokeStyle = "rgba(45, 38, 32, 0.58)";
      ctx.lineWidth = 1;
      for (let line = 0; line < 5; line++) {
        ctx.beginPath();
        ctx.moveTo(x0, yTop + line * 5);
        ctx.lineTo(x1, yTop + line * 5);
        ctx.stroke();
      }
      // Musical notes along each staff
      ctx.fillStyle = "#231e19";
      for (let n = 0; n < 9; n++) {
        const nx = x0 + 18 + n * 20;
        const ny = yTop + ((s * 7 + n * 5 + page * 3) % 5) * 4.5 + 1;
        ctx.beginPath();
        ctx.ellipse(nx, ny, 3.2, 2.3, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(nx + 2.4, ny - 13, 1.1, 13);
      }
    }
  }

  const sheetMusicMap = new THREE.CanvasTexture(smCanvas);
  sheetMusicMap.colorSpace = THREE.SRGBColorSpace;
  sheetMusicMap.anisotropy = 4;
  sheetMusicMap.needsUpdate = true;

  cachedPianoTextures = { spruceMap, sheetMusicMap };
  return cachedPianoTextures;
}
