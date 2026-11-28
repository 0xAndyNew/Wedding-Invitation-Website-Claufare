"use client";

import { Suspense, useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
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

export function WeddingWorldCanvas() {
  const wireframeMode = useWeddingStore((s) => s.wireframeMode);
  const [isMounted, setIsMounted] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  return (
    <div className="fixed inset-0 h-screen w-screen overflow-hidden bg-[#6eb6f8]">
      {/* Instant static palace backdrop shown only for the brief moments before the first WebGL frame */}
      {!canvasReady && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#6eb6f8] bg-cover bg-center transition-opacity duration-300"
          style={{ backgroundImage: "url('/assets/01-arch-gate-pastel-blue.jpg')" }}
        />
      )}

      {isMounted && (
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
          onCreated={() => {
            window.requestAnimationFrame(() => setCanvasReady(true));
          }}
        >
          <color attach="background" args={["#6eb6f8"]} />
          <fog attach="fog" args={["#c3e6fe", 195, 420]} />

          <QualityScaler />
          <CameraRig />

          {/* Immediate procedural sky, lighting, palace architecture, coastal panorama & atmosphere */}
          <LightingAndPost />
          <HallArchitecture wireframe={wireframeMode} />
          <RoyalWaterfrontWorld wireframe={wireframeMode} />
          <GroundMist />
          <SparkleParticles />

          {/* All 5 zones mount directly in parallel with zero blocking preload gate */}
          <Suspense fallback={null}>
            <RoyalForecourtGarden wireframe={wireframeMode} />
          </Suspense>
          <Suspense fallback={null}>
            <EntranceZone wireframe={wireframeMode} />
          </Suspense>
          <Suspense fallback={null}>
            <BanquetZone wireframe={wireframeMode} />
          </Suspense>
          <Suspense fallback={null}>
            <AisleZone wireframe={wireframeMode} />
          </Suspense>
          <Suspense fallback={null}>
            <StageZone wireframe={wireframeMode} />
          </Suspense>
        </Canvas>
      )}
    </div>
  );
}
