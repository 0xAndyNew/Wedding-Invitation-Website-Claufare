"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import {
  CAMERA_LOOKAT_CURVE,
  CAMERA_POSITION_CURVE,
  FULL_TOUR_DURATION_SECONDS,
} from "@/world/cameraSpline";

const tmpTargetPos = new THREE.Vector3();
const tmpSplineLook = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpFinalLook = new THREE.Vector3();
const spherical = new THREE.Spherical();

// Expanded waterfront bounds: walk right up to the marble balustrade (~0.85m clearance) on all 4 sides!
const BOUNDS_X = 37.8; // Waterfront railing sits at x = ±38.65
const BOUNDS_Z_MIN = -56.8; // Rear bay railing sits at z = -57.65
const BOUNDS_Z_MAX = 96.8; // Front bay overlook railing sits at z = +97.65
const LEVEL_PHI = Math.PI / 2;
const MIN_PITCH_OFFSET = -0.78; // ~45° looking up at chandeliers & volumetric sky
const MAX_PITCH_OFFSET = 1.28; // ~73° leaning over the railing to inspect waves & banquet dishes
const MIN_PHI = 0.25;
const MAX_PHI = Math.PI - 0.16;

/**
 * Critically-damped 2nd-order spring (Unity SmoothDamp / Game Programming Gems 4).
 * Guarantees C1 continuous velocity: ZERO sudden jerk on mouse wheel ticks or direction changes,
 * and ZERO overshoot when gliding to a stop!
 */
function smoothDamp(
  current: number,
  target: number,
  vel: { v: number },
  smoothTime: number,
  delta: number,
): number {
  const omega = 2 / Math.max(0.0001, smoothTime);
  const x = omega * delta;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (vel.v + omega * change) * delta;
  vel.v = (vel.v - omega * temp) * exp;
  return target + (change + temp) * exp;
}

/** SmoothDamp for angular radians (handles ±PI wrap seamlessly for full 360° rotation!) */
function smoothDampAngle(
  current: number,
  target: number,
  vel: { v: number },
  smoothTime: number,
  delta: number,
): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return smoothDamp(current, current + diff, vel, smoothTime, delta);
}

/**
 * 2D Floor elevation solver distinguishing:
 * - Lower Royal Courtyard & 360° Waterfront Promenade Esplanade (y = -1.76m)
 * - Grand 8-Step Marble Staircase ramp (|x| <= 5.2, z ∈ [44.5, 53.5])
 * - Indoor Ballroom & Upper Entrance Terrace (y = 0.0m, rising to stage 1.36m at z < -35)
 */
function getFloorElevationAtXZ(x: number, z: number): number {
  const absX = Math.abs(x);
  // Outside the palace walls or behind the rear facade -> waterfront promenade esplanade
  if (absX > 28.4 || z < -47.8 || z >= 53.5) {
    return -1.76;
  }
  // Between terrace edge (z = 44.5) and bottom of stairs (z = 53.5)
  if (z > 44.5) {
    if (absX <= 5.2) {
      return -((z - 44.5) / 9.0) * 1.76;
    }
    return -1.76;
  }
  // Inside palace ballroom & grand ceremony stage
  if (z < -35.0) {
    return Math.min(1.36, ((-35.0 - z) / 3.2) * 1.36);
  }
  return 0;
}

/**
 * Smooth sliding venue & waterfront railing bounds:
 * - Allows walking right up to every marble balustrade (x = ±37.8, z = +96.8, z = -56.8)
 * - Allows strolling along the left/right/rear waterfront esplanade outside the palace walls
 * - Prevents clipping through exterior palace stone walls, 4 corner towers, or terrace railing
 */
function clampHorizontalBounds(pos: [number, number, number], prevX?: number, prevZ?: number) {
  pos[0] = THREE.MathUtils.clamp(pos[0], -BOUNDS_X, BOUNDS_X);
  pos[2] = THREE.MathUtils.clamp(pos[2], BOUNDS_Z_MIN, BOUNDS_Z_MAX);

  const px = prevX ?? pos[0];
  const pz = prevZ ?? pos[2];

  // Determine whether walker started inside the palace/upper terrace or outside on the promenade
  const wasInsideHall = Math.abs(px) < 27.6 && pz >= -47.2 && pz <= 44.5;

  if (wasInsideHall) {
    // Inside ballroom (z < 35.6): keep cleanly inside arched gallery walls & back stage wall
    if (pz < 35.6) {
      pos[0] = THREE.MathUtils.clamp(pos[0], -26.2, 26.2);
      pos[2] = Math.max(pos[2], -40.2);
      // Front interior wing walls (x ∈ ±[6.7..27.3] at z ≈ 35.6) — pass freely through central triumphal arch!
      if (pos[2] > 34.8 && Math.abs(pos[0]) > 6.5) {
        pos[2] = 34.8;
      }
    } else {
      // On Upper Entrance Terrace (z ∈ [35.6, 44.5]): can walk right up to upper balustrade, pass down stairs at |x| <= 4.45
      pos[0] = THREE.MathUtils.clamp(pos[0], -26.5, 26.5);
      if (pos[2] > 43.65 && Math.abs(pos[0]) > 4.45) {
        pos[2] = 43.65;
      }
      // Prevent walking through front facade wings back into ballroom outside the central arch
      if (pos[2] < 38.6 && Math.abs(pos[0]) > 6.5) {
        pos[2] = 38.6;
      }
    }
  } else {
    // Outside on Lower Courtyard, Grand Stairs, or Waterfront Esplanade
    // 1. Keep out of palace solid exterior footprint (slides smoothly along limestone walls & 4 corner towers!)
    const wallX = 29.0;
    const wallZMin = -48.3;
    const wallZMax = 45.35;
    if (Math.abs(pos[0]) < wallX && pos[2] > wallZMin && pos[2] < wallZMax) {
      // Allow walking cleanly up the central grand marble staircase (|x| <= 4.45, z > 43.5)
      const onStairs = Math.abs(pos[0]) <= 4.45 && pz >= 44.2;
      if (!onStairs) {
        const dxOut = wallX - Math.abs(pos[0]);
        const dzFront = wallZMax - pos[2];
        const dzBack = pos[2] - wallZMin;
        if (dxOut <= dzFront && dxOut <= dzBack) {
          pos[0] = (pos[0] >= 0 ? 1 : -1) * wallX;
        } else if (dzFront <= dzBack) {
          pos[2] = wallZMax;
        } else {
          pos[2] = wallZMin;
        }
      }
    }

    // 2. Smoothly slide around the 4 projecting corner castle tower foundations (x = ±28.9, z = 36.7 / -46.7)
    const towers: [number, number][] = [
      [-28.9, 36.7],
      [28.9, 36.7],
      [-28.9, -46.7],
      [28.9, -46.7],
    ];
    const towerHalf = 3.85;
    for (let i = 0; i < towers.length; i++) {
      const [tx, tz] = towers[i];
      const dx = pos[0] - tx;
      const dz = pos[2] - tz;
      if (Math.abs(dx) < towerHalf && Math.abs(dz) < towerHalf) {
        if (towerHalf - Math.abs(dx) < towerHalf - Math.abs(dz)) {
          pos[0] = tx + (dx >= 0 ? towerHalf : -towerHalf);
        } else {
          pos[2] = tz + (dz >= 0 ? towerHalf : -towerHalf);
        }
      }
    }
  }
}

/** Extracts orthonormal horizontal forward/right unit vectors on the XZ ground plane from a world yaw angle. */
function getHorizontalAxesFromYaw(yaw: number) {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  return { fx, fz, rx: -fz, rz: fx };
}

/** Returns the exact intended world yaw (eliminates smoothDamp lag when steering & moving together). */
function getDesiredWorldYaw(): number {
  if (liveTourState.manualFocusActive) {
    const dx = liveTourState.focusLookAt[0] - liveTourState.focusCamPos[0];
    const dz = liveTourState.focusLookAt[2] - liveTourState.focusCamPos[2];
    const base = Math.hypot(dx, dz) > 0.0001 ? Math.atan2(dx, dz) : Math.PI;
    return base + liveTourState.targetYawOffset;
  }
  if (liveTourState.freeRoamActive) {
    return liveTourState.freeBaseTheta + liveTourState.targetYawOffset;
  }
  return Math.PI + liveTourState.targetYawOffset;
}

/** Moves the free-roam target on XZ, clamps venue bounds, and keeps HUD tour progress synced. */
function moveFreeTargetXZ(dxWorld: number, dzWorld: number) {
  const prevX = liveTourState.freeTargetPos[0];
  const prevZ = liveTourState.freeTargetPos[2];
  liveTourState.freeTargetPos[0] += dxWorld;
  liveTourState.freeTargetPos[2] += dzWorld;
  clampHorizontalBounds(liveTourState.freeTargetPos, prevX, prevZ);

  const approxProgress = THREE.MathUtils.clamp(
    (61.5 - liveTourState.freeTargetPos[2]) / 89.3,
    0,
    1,
  );
  liveTourState.targetProgress = approxProgress;
  liveTourState.progress = approxProgress;
}

export function CameraRig() {
  const { camera, gl, size } = useThree();
  const currentTheta = useRef(Math.PI);
  const currentPhi = useRef(LEVEL_PHI);

  // Adapt vertical FOV on narrow portrait viewports (mobile/tablet portrait) so the full width
  // of the Dragon-Phoenix Gate, Royal Fountain, Banquet Hall & Stage remains framed naturally
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const aspect = size.height > 0 ? size.width / size.height : 1;
    const targetFov =
      aspect < 1
        ? THREE.MathUtils.clamp(56 + (1 - aspect) * 28, 56, 72)
        : 56;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height]);

  // Continuous spring velocities (never resets abruptly!)
  const velPosX = useRef({ v: 0 });
  const velPosY = useRef({ v: 0 });
  const velPosZ = useRef({ v: 0 });
  const velProgress = useRef({ v: 0 });
  const velTheta = useRef({ v: 0 });
  const velPhi = useRef({ v: 0 });

  const pressedKeys = useRef<Set<string>>(new Set());

  useEffect(() => {
    const dom = gl.domElement;
    let activeButton: number | null = null;
    let activePointerId: number | null = null;
    let prevX = 0;
    let prevY = 0;
    let totalDragDist = 0;
    let prevPinchDist: number | null = null;

    // Seamless transition from Spline / Focus into Free-Roam preserving exact intended yaw & pitch (zero angle drop!)
    const enterFreeRoamSeamlessly = () => {
      if (!liveTourState.freeRoamActive) {
        const targetYaw = getDesiredWorldYaw();
        const preservedPitch = THREE.MathUtils.clamp(
          liveTourState.manualFocusActive
            ? currentPhi.current - LEVEL_PHI
            : liveTourState.targetPitchOffset,
          MIN_PITCH_OFFSET,
          MAX_PITCH_OFFSET,
        );
        liveTourState.freeTargetPos = [
          camera.position.x,
          camera.position.y,
          camera.position.z,
        ];
        liveTourState.freeBaseTheta = targetYaw;
        liveTourState.freeBasePhi = LEVEL_PHI;
        liveTourState.yawOffset = 0;
        liveTourState.targetYawOffset = 0;
        liveTourState.pitchOffset = preservedPitch;
        liveTourState.targetPitchOffset = preservedPitch;
        liveTourState.freeRoamActive = true;
      }
      liveTourState.manualFocusActive = false;
      const store = useWeddingStore.getState();
      if (store.tourMode === "playing") {
        store.setTourPlaying(false);
      }
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    const handlePointerDown = (e: PointerEvent) => {
      const store = useWeddingStore.getState();
      if (!store.hasEntered || store.activeModal) return;
      activeButton = e.button;
      activePointerId = e.pointerId;
      prevX = e.clientX;
      prevY = e.clientY;
      totalDragDist = 0;
      dom.style.cursor = "grabbing";
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        liveTourState.pointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        liveTourState.pointerY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      }

      if (activeButton === null || (activePointerId !== null && e.pointerId !== activePointerId)) {
        return;
      }
      const store = useWeddingStore.getState();
      if (!store.hasEntered || store.activeModal) return;

      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      totalDragDist += Math.hypot(dx, dy);

      if (totalDragDist > 3) {
        liveTourState.isDraggingLook = true;

        if (activeButton === 2 || e.shiftKey) {
          enterFreeRoamSeamlessly();
          if (dy !== 0) {
            const { fx, fz } = getHorizontalAxesFromYaw(getDesiredWorldYaw());
            // Drag up (dy < 0) moves straight forward; drag down (dy > 0) moves straight back
            const forwardStep = -dy * 0.055;
            moveFreeTargetXZ(fx * forwardStep, fz * forwardStep);
          }
          // Steer view direction directly with horizontal drag (drag right turns right)
          liveTourState.targetYawOffset -= dx * 0.0022;
        } else {
          // Consistent 360° grab-the-scene rotation: drag up pulls tabletop into view (pitch down)
          liveTourState.targetYawOffset += dx * 0.0023;
          liveTourState.targetPitchOffset = THREE.MathUtils.clamp(
            liveTourState.targetPitchOffset - dy * 0.0024,
            MIN_PITCH_OFFSET,
            MAX_PITCH_OFFSET,
          );
        }
      }
    };

    const handlePointerUp = () => {
      activeButton = null;
      activePointerId = null;
      dom.style.cursor = "grab";
      if (liveTourState.isDraggingLook) {
        window.setTimeout(() => {
          liveTourState.isDraggingLook = false;
        }, 40);
      }
    };

    const handleWheel = (e: WheelEvent) => {
      const store = useWeddingStore.getState();
      if (!store.hasEntered || store.activeModal) return;
      e.preventDefault();

      enterFreeRoamSeamlessly();

      // Gentle, velocity-blended step strictly along the exact aimed direction (zero lag, zero angle drift!)
      const rawDelta = e.deltaMode === 1 ? e.deltaY * 28 : e.deltaY;
      const stepDistance = THREE.MathUtils.clamp(-rawDelta * 0.022, -2.4, 2.4);
      const { fx, fz } = getHorizontalAxesFromYaw(getDesiredWorldYaw());
      moveFreeTargetXZ(fx * stepDistance, fz * stepDistance);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const store = useWeddingStore.getState();
      if (!store.hasEntered || store.activeModal) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      pressedKeys.current.add(e.code);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      pressedKeys.current.delete(e.code);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        prevPinchDist = Math.hypot(dx, dy);
        activeButton = null;
        activePointerId = null;
        liveTourState.isDraggingLook = false;
      }
    };

    const handleWindowBlur = () => {
      pressedKeys.current.clear();
      activeButton = null;
      activePointerId = null;
      prevPinchDist = null;
      liveTourState.isDraggingLook = false;
      dom.style.cursor = "grab";
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || prevPinchDist === null) return;
      const store = useWeddingStore.getState();
      if (!store.hasEntered || store.activeModal) return;
      e.preventDefault();

      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const deltaPinch = dist - prevPinchDist;
      prevPinchDist = dist;

      enterFreeRoamSeamlessly();
      const { fx, fz } = getHorizontalAxesFromYaw(getDesiredWorldYaw());
      const step = THREE.MathUtils.clamp(deltaPinch * 0.06, -1.8, 1.8);
      moveFreeTargetXZ(fx * step, fz * step);
    };

    const handleTouchEnd = () => {
      prevPinchDist = null;
    };

    dom.style.cursor = "grab";
    dom.style.touchAction = "none";
    dom.addEventListener("contextmenu", handleContextMenu);
    dom.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    dom.addEventListener("wheel", handleWheel, { passive: false });
    dom.addEventListener("touchstart", handleTouchStart, { passive: true });
    dom.addEventListener("touchmove", handleTouchMove, { passive: false });
    dom.addEventListener("touchend", handleTouchEnd, { passive: true });
    dom.addEventListener("touchcancel", handleTouchEnd, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleWindowBlur);

    return () => {
      dom.removeEventListener("contextmenu", handleContextMenu);
      dom.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      dom.removeEventListener("wheel", handleWheel);
      dom.removeEventListener("touchstart", handleTouchStart);
      dom.removeEventListener("touchmove", handleTouchMove);
      dom.removeEventListener("touchend", handleTouchEnd);
      dom.removeEventListener("touchcancel", handleTouchEnd);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [camera, gl]);

  useFrame((_, rawDelta) => {
    // Clamp outlier spikes while preserving exact frame pacing on 60Hz / 120Hz / 144Hz monitors
    const delta = Math.min(rawDelta, 0.05);
    const store = useWeddingStore.getState();

    // 1. Continuous WASD / Arrow walking
    if (store.hasEntered && !store.activeModal && pressedKeys.current.size > 0) {
      const keys = pressedKeys.current;
      const moveFwd =
        (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) -
        (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
      const moveStrafe =
        (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) -
        (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
      if (moveFwd !== 0 || moveStrafe !== 0) {
        if (!liveTourState.freeRoamActive) {
          const targetYaw = getDesiredWorldYaw();
          const preservedPitch = THREE.MathUtils.clamp(
            liveTourState.manualFocusActive
              ? currentPhi.current - LEVEL_PHI
              : liveTourState.targetPitchOffset,
            MIN_PITCH_OFFSET,
            MAX_PITCH_OFFSET,
          );
          liveTourState.freeTargetPos = [
            camera.position.x,
            camera.position.y,
            camera.position.z,
          ];
          liveTourState.freeBaseTheta = targetYaw;
          liveTourState.freeBasePhi = LEVEL_PHI;
          liveTourState.yawOffset = 0;
          liveTourState.targetYawOffset = 0;
          liveTourState.pitchOffset = preservedPitch;
          liveTourState.targetPitchOffset = preservedPitch;
          liveTourState.freeRoamActive = true;
        }
        liveTourState.manualFocusActive = false;
        if (store.tourMode === "playing") store.setTourPlaying(false);

        const { fx, fz, rx, rz } = getHorizontalAxesFromYaw(getDesiredWorldYaw());
        const len = Math.hypot(moveFwd, moveStrafe) || 1;
        const speed = (10.0 / len) * delta;

        moveFreeTargetXZ(
          (fx * moveFwd + rx * moveStrafe) * speed,
          (fz * moveFwd + rz * moveStrafe) * speed,
        );
      }
    }

    // 2. Advance Auto-Tour spline progress smoothly
    if (
      store.hasEntered &&
      store.tourMode === "playing" &&
      !liveTourState.manualFocusActive &&
      !liveTourState.freeRoamActive
    ) {
      const next = Math.min(1, liveTourState.targetProgress + delta / FULL_TOUR_DURATION_SECONDS);
      liveTourState.targetProgress = next;
      if (next >= 0.999) {
        store.setTourPlaying(false);
      }
    }

    liveTourState.progress = smoothDamp(
      liveTourState.progress,
      liveTourState.targetProgress,
      velProgress.current,
      store.tourMode === "playing" ? 0.22 : 0.32,
      delta,
    );

    // 3. Determine Target Position & Desired World Look Angles (ZERO camera.position subtraction whiplash!)
    let desiredTheta: number;
    let desiredPhi: number;
    let posSmoothTime = 0.26;

    if (liveTourState.manualFocusActive) {
      tmpTargetPos.set(...liveTourState.focusCamPos);
      tmpSplineLook.set(...liveTourState.focusLookAt);
      // Subtract tmpTargetPos (NOT lagging camera.position!) so rotation doesn't whiplash while flying in
      tmpDir.subVectors(tmpSplineLook, tmpTargetPos);
      if (tmpDir.lengthSq() < 0.0001) tmpDir.set(0, 0, -1);
      spherical.setFromVector3(tmpDir);
      desiredTheta = spherical.theta + liveTourState.targetYawOffset;
      desiredPhi = THREE.MathUtils.clamp(
        spherical.phi + liveTourState.targetPitchOffset,
        MIN_PHI,
        MAX_PHI,
      );
      posSmoothTime = 0.34;
    } else if (liveTourState.freeRoamActive) {
      const floorY = getFloorElevationAtXZ(
        liveTourState.freeTargetPos[0],
        liveTourState.freeTargetPos[2],
      );
      liveTourState.freeTargetPos[1] = floorY + 2.32;
      tmpTargetPos.set(...liveTourState.freeTargetPos);

      // PURE world angles — scrolling or walking NEVER perturbs look direction!
      desiredTheta = liveTourState.freeBaseTheta + liveTourState.targetYawOffset;
      desiredPhi = THREE.MathUtils.clamp(
        liveTourState.freeBasePhi + liveTourState.targetPitchOffset,
        MIN_PHI,
        MAX_PHI,
      );
      posSmoothTime = 0.26;
    } else {
      // C2-continuous cubic polynomial evaluation (`getPoint`, NOT piecewise `getPointAt`!)
      const t = THREE.MathUtils.clamp(liveTourState.progress, 0, 1);
      CAMERA_POSITION_CURVE.getPoint(t, tmpTargetPos);
      CAMERA_LOOKAT_CURVE.getPoint(t, tmpSplineLook);

      // Compute spline orientation from (tmpSplineLook - tmpTargetPos) at the SAME `t`!
      tmpDir.subVectors(tmpSplineLook, tmpTargetPos);
      if (tmpDir.lengthSq() < 0.0001) tmpDir.set(0, 0, -1);
      spherical.setFromVector3(tmpDir);
      desiredTheta = spherical.theta + liveTourState.targetYawOffset;
      desiredPhi = THREE.MathUtils.clamp(
        LEVEL_PHI + liveTourState.targetPitchOffset,
        MIN_PHI,
        MAX_PHI,
      );
      posSmoothTime = store.tourMode === "playing" ? 0.16 : 0.3;
    }

    // 4. Critically-damped spring position & rotation update (butter-smooth 60-144Hz!)
    camera.position.x = smoothDamp(camera.position.x, tmpTargetPos.x, velPosX.current, posSmoothTime, delta);
    camera.position.y = smoothDamp(camera.position.y, tmpTargetPos.y, velPosY.current, posSmoothTime, delta);
    camera.position.z = smoothDamp(camera.position.z, tmpTargetPos.z, velPosZ.current, posSmoothTime, delta);

    currentTheta.current = smoothDampAngle(
      currentTheta.current,
      desiredTheta,
      velTheta.current,
      0.13,
      delta,
    );
    currentPhi.current = smoothDamp(
      currentPhi.current,
      desiredPhi,
      velPhi.current,
      0.13,
      delta,
    );

    spherical.set(10.0, currentPhi.current, currentTheta.current);
    tmpDir.setFromSpherical(spherical);

    tmpFinalLook.copy(camera.position).add(tmpDir);
    camera.lookAt(tmpFinalLook);

    // Only triggers React state update when crossing into a new Station (4 times total in 115m!)
    store.syncActiveStation(liveTourState.progress);
  });

  return null;
}
