"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { detectInitialDpr, useWeddingStore } from "@/state/useWeddingStore";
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

export function WeddingWorldCanvas() {
  const hasEntered = useWeddingStore((s) => s.hasEntered);
  const wireframeMode = useWeddingStore((s) => s.wireframeMode);
  const worldLoadRequested = useWeddingStore((s) => s.worldLoadRequested);
  const canvasReady = useWeddingStore((s) => s.canvasReady);
  const activeStation = useWeddingStore((s) => s.activeStation);
  const activeModal = useWeddingStore((s) => s.activeModal);

  const [isMounted, setIsMounted] = useState(false);
  // Progressive staged zone mounting:
  // Tier 0 (immediate): Courtyard garden, fountain, palace exterior, waterfront ocean & sky
  // Tier 1..4 (staggered smoothly after user enters): Entrance -> Banquet -> Aisle -> Stage
  const [mountedTier, setMountedTier] = useState(0);
  const initialDpr = useMemo(() => detectInitialDpr(), []);

  useEffect(() => {
    setIsMounted(true);
    return () => {
      document.body.style.cursor = "";
    };
  }, []);

  // Quietly pre-fetch Tier 1..4 GLB binaries over the network once Tier 0 has rendered
  useEffect(() => {
    if (!worldLoadRequested || !canvasReady) return;
    const preloadTimers = [
      window.setTimeout(() => preloadTierModels(1), 120),
      window.setTimeout(() => preloadTierModels(2), 480),
      window.setTimeout(() => preloadTierModels(3), 840),
      window.setTimeout(() => preloadTierModels(4), 1200),
    ];
    return () => {
      preloadTimers.forEach((id) => window.clearTimeout(id));
    };
  }, [worldLoadRequested, canvasReady]);

  // Immediately mount all interior zones if the user jumps straight to an indoor station or modal
  useEffect(() => {
    if (!worldLoadRequested) return;
    if (activeModal !== null || (activeStation !== "garden" && activeStation !== "courtyard")) {
      preloadTierModels(1);
      preloadTierModels(2);
      preloadTierModels(3);
      preloadTierModels(4);
      setMountedTier(4);
    }
  }, [worldLoadRequested, activeStation, activeModal]);

  // Gently stagger mounting the 4 interior zones AFTER the user has entered the 3D world
  // so the envelope opening transition runs with zero contention
  useEffect(() => {
    if (!worldLoadRequested || !canvasReady || !hasEntered) return;
    const timers = [
      window.setTimeout(() => setMountedTier((t) => Math.max(t, 1)), 280),
      window.setTimeout(() => setMountedTier((t) => Math.max(t, 2)), 750),
      window.setTimeout(() => setMountedTier((t) => Math.max(t, 3)), 1250),
      window.setTimeout(() => setMountedTier((t) => Math.max(t, 4)), 1750),
    ];
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [worldLoadRequested, canvasReady, hasEntered]);

  // Notify Service Worker to quietly cache any remaining models only after all 4 interior tiers are mounted
  useEffect(() => {
    if (mountedTier < 4 || typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    const timer = window.setTimeout(() => {
      navigator.serviceWorker.controller?.postMessage({ type: "WARM_REMAINING_MODELS" });
    }, 2000);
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

          {/* Tiers 1-4: Staggered interior zones mounted smoothly behind the scenes after opening */}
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
