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

const BOUNDS_X = 32.0;
const BOUNDS_Z_MIN = -38.5;
const BOUNDS_Z_MAX = 88.0;
const LEVEL_PHI = Math.PI / 2;
const MIN_PITCH_OFFSET = -0.78; // ~45° looking up at chandeliers & sky windows
const MAX_PITCH_OFFSET = 1.25; // ~72° looking down at banquet dishes & chairs
const MIN_PHI = 0.25;
const MAX_PHI = Math.PI - 0.18;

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

function getFloorElevationAtZ(z: number): number {
  if (z < -35.0) {
    return Math.min(1.36, ((-35.0 - z) / 3.2) * 1.36);
  }
  if (z <= 44.5) return 0;
  if (z >= 53.5) return -1.76;
  return -((z - 44.5) / 9.0) * 1.76;
}

function clampHorizontalBounds(pos: [number, number, number]) {
  pos[0] = THREE.MathUtils.clamp(pos[0], -BOUNDS_X, BOUNDS_X);
  pos[2] = THREE.MathUtils.clamp(pos[2], BOUNDS_Z_MIN, BOUNDS_Z_MAX);
}

/** Extracts orthonormal horizontal forward/right unit vectors on the XZ ground plane from lookDir. */
function getHorizontalAxes(lookDir: THREE.Vector3) {
  const hLen = Math.hypot(lookDir.x, lookDir.z) || 1;
  const fx = lookDir.x / hLen;
  const fz = lookDir.z / hLen;
  return { fx, fz, rx: -fz, rz: fx };
}

/** Moves the free-roam target on XZ, clamps venue bounds, and keeps HUD tour progress synced. */
function moveFreeTargetXZ(dxWorld: number, dzWorld: number) {
  liveTourState.freeTargetPos[0] += dxWorld;
  liveTourState.freeTargetPos[2] += dzWorld;
  clampHorizontalBounds(liveTourState.freeTargetPos);

  const approxProgress = THREE.MathUtils.clamp(
    (61.5 - liveTourState.freeTargetPos[2]) / 89.3,
    0,
    1,
  );
  liveTourState.targetProgress = approxProgress;
  liveTourState.progress = approxProgress;
}

export function CameraRig() {
  const { camera, gl } = useThree();
  const currentLookDir = useRef(new THREE.Vector3(0, 0, -1));
  const currentTheta = useRef(Math.PI);
  const currentPhi = useRef(LEVEL_PHI);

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

    // Seamless transition from Spline / Focus into Free-Roam preserving both horizontal & downward look angle!
    const enterFreeRoamSeamlessly = () => {
      if (!liveTourState.freeRoamActive) {
        liveTourState.freeTargetPos = [
          camera.position.x,
          camera.position.y,
          camera.position.z,
        ];
        const preservedPitch = THREE.MathUtils.clamp(
          currentPhi.current - LEVEL_PHI,
          MIN_PITCH_OFFSET,
          MAX_PITCH_OFFSET,
        );
        liveTourState.freeBaseTheta = currentTheta.current;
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
            const { fx, fz } = getHorizontalAxes(currentLookDir.current);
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

      // Gentle, velocity-blended step per wheel notch (smoothDamp turns consecutive notches into pure glide!)
      const rawDelta = e.deltaMode === 1 ? e.deltaY * 28 : e.deltaY;
      const stepDistance = THREE.MathUtils.clamp(-rawDelta * 0.022, -2.4, 2.4);

      const { fx, fz } = getHorizontalAxes(currentLookDir.current);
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
      }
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
      const fwd = currentLookDir.current;
      const hLen = Math.hypot(fwd.x, fwd.z) || 1;
      const step = THREE.MathUtils.clamp(deltaPinch * 0.06, -1.8, 1.8);
      liveTourState.freeTargetPos[0] += (fwd.x / hLen) * step;
      liveTourState.freeTargetPos[2] += (fwd.z / hLen) * step;
      clampHorizontalBounds(liveTourState.freeTargetPos);
    };

    const handleTouchEnd = () => {
      prevPinchDist = null;
    };

    dom.style.cursor = "grab";
    dom.addEventListener("contextmenu", handleContextMenu);
    dom.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerup", handlePointerUp);
    dom.addEventListener("wheel", handleWheel, { passive: false });
    dom.addEventListener("touchstart", handleTouchStart, { passive: true });
    dom.addEventListener("touchmove", handleTouchMove, { passive: false });
    dom.addEventListener("touchend", handleTouchEnd, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      dom.removeEventListener("contextmenu", handleContextMenu);
      dom.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      dom.removeEventListener("wheel", handleWheel);
      dom.removeEventListener("touchstart", handleTouchStart);
      dom.removeEventListener("touchmove", handleTouchMove);
      dom.removeEventListener("touchend", handleTouchEnd);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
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
          liveTourState.freeTargetPos = [
            camera.position.x,
            camera.position.y,
            camera.position.z,
          ];
          const preservedPitch = THREE.MathUtils.clamp(
            currentPhi.current - LEVEL_PHI,
            MIN_PITCH_OFFSET,
            MAX_PITCH_OFFSET,
          );
          liveTourState.freeBaseTheta = currentTheta.current;
          liveTourState.freeBasePhi = LEVEL_PHI;
          liveTourState.yawOffset = 0;
          liveTourState.targetYawOffset = 0;
          liveTourState.pitchOffset = preservedPitch;
          liveTourState.targetPitchOffset = preservedPitch;
          liveTourState.freeRoamActive = true;
        }
        liveTourState.manualFocusActive = false;
        if (store.tourMode === "playing") store.setTourPlaying(false);

        const { fx, fz, rx, rz } = getHorizontalAxes(currentLookDir.current);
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
      const floorY = getFloorElevationAtZ(liveTourState.freeTargetPos[2]);
      liveTourState.freeTargetPos[1] = floorY + 2.38;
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
    currentLookDir.current.copy(tmpDir).normalize();

    tmpFinalLook.copy(camera.position).add(tmpDir);
    camera.lookAt(tmpFinalLook);

    // Only triggers React state update when crossing into a new Station (4 times total in 115m!)
    store.syncActiveStation(liveTourState.progress);
  });

  return null;
}
