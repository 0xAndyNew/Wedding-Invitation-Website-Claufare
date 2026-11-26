"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { CameraRig } from "@/world/CameraRig";
import { QualityScaler } from "@/world/QualityScaler";
import { LightingAndPost } from "@/world/LightingAndPost";
import { HallArchitecture } from "@/world/HallArchitecture";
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

  return (
    <div className="fixed inset-0 h-screen w-screen overflow-hidden bg-[#6eb6f8]">
      <Canvas
        shadows="percentage"
        dpr={[1, 1.75]}
        camera={{ position: [0, 0.95, 61.5], fov: 56, near: 0.25, far: 420 }}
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
        <fog attach="fog" args={["#c7e5ff", 185, 380]} />

        <QualityScaler />
        <CameraRig />

        {/* Immediate procedural sky, lighting, palace architecture & atmosphere */}
        <LightingAndPost />
        <HallArchitecture wireframe={wireframeMode} />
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
    </div>
  );
}
