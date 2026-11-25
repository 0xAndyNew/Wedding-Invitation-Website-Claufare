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
const tmpBaseLook = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpRotatedLook = new THREE.Vector3();
const spherical = new THREE.Spherical();

export function CameraRig() {
  const { camera, gl } = useThree();
  const smoothLookAt = useRef(new THREE.Vector3(0, 2.15, 21.8));
  const lastUiSyncTime = useRef(0);

  useEffect(() => {
    const dom = gl.domElement;
    let isPointerDown = false;
    let prevX = 0;
    let prevY = 0;
    let totalDragDist = 0;

    (window as unknown as { __rotate360By?: (yawDeg: number, pitchDeg?: number) => void }).__rotate360By = (
      yawDeg: number,
      pitchDeg = 0,
    ) => {
      liveTourState.targetYawOffset += THREE.MathUtils.degToRad(yawDeg);
      liveTourState.targetPitchOffset = THREE.MathUtils.clamp(
        liveTourState.targetPitchOffset + THREE.MathUtils.degToRad(pitchDeg),
        -0.58,
        0.65,
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      const store = useWeddingStore.getState();
      if (!store.hasEntered || store.activeModal) return;
      isPointerDown = true;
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

      if (!isPointerDown) return;
      const store = useWeddingStore.getState();
      if (!store.hasEntered || store.activeModal) return;

      // Clamp single-frame delta so sudden mouse flicks never spin the camera fast
      const dx = THREE.MathUtils.clamp(e.clientX - prevX, -45, 45);
      const dy = THREE.MathUtils.clamp(e.clientY - prevY, -35, 35);
      prevX = e.clientX;
      prevY = e.clientY;
      totalDragDist += Math.hypot(dx, dy);

      if (totalDragDist > 4) {
        liveTourState.isDraggingLook = true;
        liveTourState.lastDragTimeMs = performance.now();
        // Gentle, slow cinematic 360° panoramic rotation (~3x slower & steadier!)
        liveTourState.targetYawOffset += dx * 0.0021;
        liveTourState.targetPitchOffset = THREE.MathUtils.clamp(
          liveTourState.targetPitchOffset + dy * 0.0015,
          -0.58,
          0.65,
        );
      }
    };

    const handlePointerUp = () => {
      isPointerDown = false;
      dom.style.cursor = "grab";
      window.setTimeout(() => {
        liveTourState.isDraggingLook = false;
      }, 60);
    };

    const handleWheel = (e: WheelEvent) => {
      const store = useWeddingStore.getState();
      if (!store.hasEntered || store.activeModal) return;
      e.preventDefault();
      liveTourState.manualFocusActive = false;
      if (store.tourMode === "playing") {
        store.setTourPlaying(false);
      }
      const next = Math.max(0, Math.min(1, liveTourState.targetProgress + e.deltaY * 0.00024));
      liveTourState.targetProgress = next;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const store = useWeddingStore.getState();
      if (!store.hasEntered || store.activeModal) return;
      if (e.key === "ArrowLeft") liveTourState.targetYawOffset += 0.09;
      if (e.key === "ArrowRight") liveTourState.targetYawOffset -= 0.09;
      if (e.key === "ArrowUp")
        liveTourState.targetPitchOffset = Math.max(-0.58, liveTourState.targetPitchOffset - 0.07);
      if (e.key === "ArrowDown")
        liveTourState.targetPitchOffset = Math.min(0.65, liveTourState.targetPitchOffset + 0.07);
    };

    dom.style.cursor = "grab";
    dom.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    dom.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      dom.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      dom.removeEventListener("wheel", handleWheel);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [gl]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const store = useWeddingStore.getState();

    if (store.hasEntered && store.tourMode === "playing" && !liveTourState.manualFocusActive) {
      const next = Math.min(1, liveTourState.targetProgress + delta / FULL_TOUR_DURATION_SECONDS);
      liveTourState.targetProgress = next;
      if (next >= 0.999) {
        store.setTourPlaying(false);
      }
    }

    liveTourState.progress = THREE.MathUtils.damp(
      liveTourState.progress,
      liveTourState.targetProgress,
      2.8,
      delta,
    );

    // Weighted fluid-tripod damping for calm, steady 360° inspection
    liveTourState.yawOffset = THREE.MathUtils.damp(
      liveTourState.yawOffset,
      liveTourState.targetYawOffset,
      3.8,
      delta,
    );
    liveTourState.pitchOffset = THREE.MathUtils.damp(
      liveTourState.pitchOffset,
      liveTourState.targetPitchOffset,
      3.8,
      delta,
    );

    if (liveTourState.manualFocusActive) {
      tmpTargetPos.set(...liveTourState.focusCamPos);
      tmpBaseLook.set(...liveTourState.focusLookAt);
    } else {
      const t = Math.max(0, Math.min(1, liveTourState.progress));
      CAMERA_POSITION_CURVE.getPointAt(t, tmpTargetPos);
      CAMERA_LOOKAT_CURVE.getPointAt(t, tmpBaseLook);
    }

    const posAlpha = 1 - Math.exp(-2.8 * delta);
    camera.position.lerp(tmpTargetPos, posAlpha);

    tmpDir.subVectors(tmpBaseLook, camera.position);
    if (tmpDir.lengthSq() < 0.001) {
      tmpDir.set(0, 0, -5);
    }
    spherical.setFromVector3(tmpDir);
    spherical.theta += liveTourState.yawOffset;
    spherical.phi = THREE.MathUtils.clamp(
      spherical.phi + liveTourState.pitchOffset,
      0.32,
      Math.PI - 0.32,
    );
    tmpDir.setFromSpherical(spherical);
    tmpRotatedLook.copy(camera.position).add(tmpDir);

    const lookAlpha = 1 - Math.exp(-4.2 * delta);
    smoothLookAt.current.lerp(tmpRotatedLook, lookAlpha);
    camera.lookAt(smoothLookAt.current);

    const elapsed = state.clock.elapsedTime;
    if (elapsed - lastUiSyncTime.current > 0.1) {
      lastUiSyncTime.current = elapsed;
      store.syncUiProgress(liveTourState.progress);
    }
  });

  return null;
}
