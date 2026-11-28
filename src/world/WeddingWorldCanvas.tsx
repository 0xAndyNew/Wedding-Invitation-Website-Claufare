"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { CameraRig } from "@/world/CameraRig";
import { QualityScaler } from "@/world/QualityScaler";
import { LightingAndPost } from "@/world/LightingAndPost";
import { HallArchitecture } from "@/world/HallArchitecture";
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
  const wireframeMode = useWeddingStore((s) => s.wireframeMode);
  const worldLoadRequested = useWeddingStore((s) => s.worldLoadRequested);
  const canvasReady = useWeddingStore((s) => s.canvasReady);
  const activeStation = useWeddingStore((s) => s.activeStation);
  const activeModal = useWeddingStore((s) => s.activeModal);

  const [isMounted, setIsMounted] = useState(false);
  // Progressive staged zone mounting:
  // Tier 0 (immediate): Courtyard garden, fountain, palace exterior, waterfront ocean & sky
  // Tier 1..4 (staggered after first frame): Entrance -> Banquet -> Aisle -> Stage
  const [mountedTier, setMountedTier] = useState(0);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Immediately mount all interior zones if the user jumps straight to an indoor station or modal
  useEffect(() => {
    if (!worldLoadRequested) return;
    if (activeModal !== null || (activeStation !== "garden" && activeStation !== "courtyard")) {
      setMountedTier(4);
    }
  }, [worldLoadRequested, activeStation, activeModal]);

  // Gently stagger mounting the 4 interior zones after the opening outdoor frame is already visible
  useEffect(() => {
    if (!worldLoadRequested || !canvasReady) return;
    const timers = [
      window.setTimeout(() => setMountedTier((t) => Math.max(t, 1)), 250),
      window.setTimeout(() => setMountedTier((t) => Math.max(t, 2)), 600),
      window.setTimeout(() => setMountedTier((t) => Math.max(t, 3)), 950),
      window.setTimeout(() => setMountedTier((t) => Math.max(t, 4)), 1300),
    ];
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [worldLoadRequested, canvasReady]);

  return (
    <div className="fixed inset-0 h-screen w-screen overflow-hidden bg-[#6eb6f8]">
      {isMounted && worldLoadRequested && (
        <Canvas
          shadows="percentage"
          dpr={[1, 1.75]}
          camera={{ position: [0, 0.95, 61.5], fov: 56, near: 0.25, far: 540 }}
          gl={{
            antialias: true,
            powerPreference: "high-performance",
            stencil: false,
            outputColorSpace: THREE.SRGBColorSpace,
            toneMapping: THREE.NeutralToneMapping,
            toneMappingExposure: 1.04,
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

          <Suspense fallback={null}>
            <RoyalForecourtGarden wireframe={wireframeMode} />
          </Suspense>

          {/* Tiers 1-4: Staggered interior zones mounted smoothly behind the scenes after opening */}
          {mountedTier >= 1 && (
            <Suspense fallback={null}>
              <EntranceZone wireframe={wireframeMode} />
            </Suspense>
          )}
          {mountedTier >= 2 && (
            <Suspense fallback={null}>
              <BanquetZone wireframe={wireframeMode} />
            </Suspense>
          )}
          {mountedTier >= 3 && (
            <Suspense fallback={null}>
              <AisleZone wireframe={wireframeMode} />
            </Suspense>
          )}
          {mountedTier >= 4 && (
            <Suspense fallback={null}>
              <StageZone wireframe={wireframeMode} />
            </Suspense>
          )}
        </Canvas>
      )}
    </div>
  );
}
