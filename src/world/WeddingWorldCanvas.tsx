"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { detectInitialDpr, liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { CameraRig } from "@/world/CameraRig";
import { QualityScaler } from "@/world/QualityScaler";
import { SceneErrorBoundary } from "@/world/SceneErrorBoundary";
import { LightingAndPost } from "@/world/LightingAndPost";
import { HallArchitecture } from "@/world/HallArchitecture";
import { preloadTierModels } from "@/world/materials/useBotanicalGLB";
import { RoyalWaterfrontWorld } from "@/world/waterfront/RoyalWaterfrontWorld";
import { GroundMist } from "@/world/effects/GroundMist";
import { SparkleParticles } from "@/world/effects/SparkleParticles";
import { RoyalForecourtGarden } from "@/world/zones/RoyalForecourtGarden";
import { EntranceZone } from "@/world/zones/EntranceZone";
import { BanquetZone } from "@/world/zones/BanquetZone";
import { AisleZone } from "@/world/zones/AisleZone";
import { StageZone } from "@/world/zones/StageZone";

THREE.ColorManagement.enabled = true;

function FirstFrameNotifier() {
  const framesRef = useRef(0);
  const notifiedRef = useRef(false);

  useEffect(() => {
    return () => {
      useWeddingStore.getState().setCanvasReady(false);
    };
  }, []);

  useFrame(() => {
    if (notifiedRef.current) return;
    framesRef.current += 1;
    if (framesRef.current >= 2) {
      notifiedRef.current = true;
      useWeddingStore.getState().setCanvasReady(true);
    }
  });

  return null;
}

/**
 * Proximity-based on-demand zone streamer:
 * Instead of downloading & mounting all 5 zones (35 MB of GLBs) during the first 1.7 seconds,
 * preloads each upcoming zone ~10-15s ahead of the camera and mounts it right before arrival.
 * Once mounted, zones stay cached in memory & Service Worker Cache Storage for instant revisits.
 */
function ZoneStreamController({
  hasEntered,
  mountedTier,
  onEnsureTier,
}: {
  hasEntered: boolean;
  mountedTier: number;
  onEnsureTier: (tier: 1 | 2 | 3 | 4) => void;
}) {
  const mountedTierRef = useRef(mountedTier);
  mountedTierRef.current = mountedTier;
  const lastCheckMsRef = useRef(0);

  useFrame((state) => {
    if (!hasEntered || mountedTierRef.current >= 4) return;
    const now = performance.now();
    if (now - lastCheckMsRef.current < 120) return;
    lastCheckMsRef.current = now;

    const p = Math.max(liveTourState.progress, liveTourState.targetProgress);
    const camZ = state.camera.position.z;
    const cur = mountedTierRef.current;

    // Tier 1: Entrance / Dragon-Phoenix Gate (z = 36)
    if (cur < 1) {
      if (p >= 0.03 || camZ <= 59.5) preloadTierModels(1);
      if (p >= 0.05 || camZ <= 57.5) {
        onEnsureTier(1);
        return;
      }
    }

    // Tier 2: Banquet Hall (36 tables, z = 25..-25)
    if (cur < 2) {
      if (p >= 0.13 || camZ <= 49) preloadTierModels(2);
      if (p >= 0.18 || camZ <= 44) {
        onEnsureTier(2);
        return;
      }
    }

    // Tier 3: Mirror Aisle & Love Story (z = 12..-24)
    if (cur < 3) {
      if (p >= 0.34 || camZ <= 30) preloadTierModels(3);
      if (p >= 0.40 || camZ <= 24) {
        onEnsureTier(3);
        return;
      }
    }

    // Tier 4: Ceremony Stage, Wisteria & Wishing Tree (z = -41.5)
    if (cur < 4) {
      if (p >= 0.54 || camZ <= 12) preloadTierModels(4);
      if (p >= 0.62 || camZ <= 4) {
        onEnsureTier(4);
      }
    }
  });

  return null;
}

export function WeddingWorldCanvas() {
  const hasEntered = useWeddingStore((s) => s.hasEntered);
  const wireframeMode = useWeddingStore((s) => s.wireframeMode);
  const worldLoadRequested = useWeddingStore((s) => s.worldLoadRequested);
  const canvasReady = useWeddingStore((s) => s.canvasReady);
  const activeStation = useWeddingStore((s) => s.activeStation);
  const activeModal = useWeddingStore((s) => s.activeModal);

  const [isMounted, setIsMounted] = useState(false);
  // On-demand progressive zone mounting:
  // Tier 0 (immediate): Courtyard garden, fountain, palace exterior, waterfront ocean & sky
  // Tier 1..4 (streamed on approach or station jump): Entrance -> Banquet -> Aisle -> Stage
  const [mountedTier, setMountedTier] = useState(0);
  const initialDpr = useMemo(() => detectInitialDpr(), []);

  const ensureTier = useCallback((tier: 1 | 2 | 3 | 4) => {
    for (let t = 1; t <= tier; t++) {
      preloadTierModels(t as 1 | 2 | 3 | 4);
    }
    setMountedTier((prev) => (prev >= tier ? prev : tier));
  }, []);

  useEffect(() => {
    setIsMounted(true);
    return () => {
      document.body.style.cursor = "";
    };
  }, []);

  // After entering the 3D world, gently pre-warm ONLY Tier 1 (the visible front Dragon-Phoenix Gate)
  // after a short pause so the opening courtyard view never stalls loading indoor banquet/stage models.
  useEffect(() => {
    if (!worldLoadRequested || !canvasReady || !hasEntered) return;
    const preloadGateTimer = window.setTimeout(() => preloadTierModels(1), 800);
    const mountGateTimer = window.setTimeout(() => ensureTier(1), 1600);
    return () => {
      window.clearTimeout(preloadGateTimer);
      window.clearTimeout(mountGateTimer);
    };
  }, [worldLoadRequested, canvasReady, hasEntered, ensureTier]);

  // Immediately stream up to the requested tier when the user jumps to a station or opens a modal
  useEffect(() => {
    if (!worldLoadRequested) return;
    if (activeModal !== null) {
      ensureTier(4);
      return;
    }
    if (activeStation === "entrance") {
      ensureTier(1);
      preloadTierModels(2);
    } else if (activeStation === "banquet") {
      ensureTier(2);
      preloadTierModels(3);
    } else if (activeStation === "aisle") {
      ensureTier(3);
      preloadTierModels(4);
    } else if (activeStation === "stage") {
      ensureTier(4);
    }
  }, [worldLoadRequested, activeStation, activeModal, ensureTier]);

  // Notify Service Worker to quietly cache any remaining models only after all 4 interior tiers are mounted
  useEffect(() => {
    if (mountedTier < 4 || typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    const timer = window.setTimeout(() => {
      navigator.serviceWorker.controller?.postMessage({ type: "WARM_REMAINING_MODELS" });
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [mountedTier]);

  return (
    <div className="fixed inset-0 h-dvh w-screen overflow-hidden bg-[#6eb6f8]">
      {isMounted && worldLoadRequested && (
        <Canvas
          frameloop={hasEntered || !canvasReady ? "always" : "demand"}
          shadows="percentage"
          dpr={initialDpr}
          camera={{ position: [0, 0.95, 61.5], fov: 56, near: 0.25, far: 540 }}
          gl={{
            antialias: true,
            powerPreference: "high-performance",
            stencil: false,
            outputColorSpace: THREE.SRGBColorSpace,
            toneMapping: THREE.NeutralToneMapping,
            toneMappingExposure: 1.04,
          }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            canvas.addEventListener(
              "webglcontextlost",
              (e) => {
                e.preventDefault();
              },
              false,
            );
          }}
        >
          <color attach="background" args={["#6eb6f8"]} />
          <fog attach="fog" args={["#bbdffb", 195, 430]} />

          <QualityScaler />
          <FirstFrameNotifier />
          <ZoneStreamController
            hasEntered={hasEntered}
            mountedTier={mountedTier}
            onEnsureTier={ensureTier}
          />
          <CameraRig />

          {/* Tier 0: Immediate opening vista (sky, lighting, palace architecture, ocean & front garden) */}
          <LightingAndPost shadowBakeKey={mountedTier >= 1 ? 1 : 0} />
          <HallArchitecture wireframe={wireframeMode} />
          <RoyalWaterfrontWorld wireframe={wireframeMode} />
          <GroundMist />
          <SparkleParticles />

          <SceneErrorBoundary>
            <Suspense fallback={null}>
              <RoyalForecourtGarden wireframe={wireframeMode} />
            </Suspense>
          </SceneErrorBoundary>

          {/* Tiers 1-4: On-demand interior zones streamed smoothly as the camera approaches */}
          {mountedTier >= 1 && (
            <SceneErrorBoundary>
              <Suspense fallback={null}>
                <EntranceZone wireframe={wireframeMode} />
              </Suspense>
            </SceneErrorBoundary>
          )}
          {mountedTier >= 2 && (
            <SceneErrorBoundary>
              <Suspense fallback={null}>
                <BanquetZone wireframe={wireframeMode} />
              </Suspense>
            </SceneErrorBoundary>
          )}
          {mountedTier >= 3 && (
            <SceneErrorBoundary>
              <Suspense fallback={null}>
                <AisleZone wireframe={wireframeMode} />
              </Suspense>
            </SceneErrorBoundary>
          )}
          {mountedTier >= 4 && (
            <SceneErrorBoundary>
              <Suspense fallback={null}>
                <StageZone wireframe={wireframeMode} />
              </Suspense>
            </SceneErrorBoundary>
          )}
        </Canvas>
      )}
    </div>
  );
}
