"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { Preload } from "@react-three/drei";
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
          toneMappingExposure: 0.98,
        }}
      >
        <color attach="background" args={["#6eb6f8"]} />
        <fog attach="fog" args={["#c7e5ff", 185, 380]} />

        <QualityScaler />
        <CameraRig />

        <Suspense fallback={null}>
          <LightingAndPost />
          <HallArchitecture wireframe={wireframeMode} />
          <RoyalForecourtGarden wireframe={wireframeMode} />
          <EntranceZone wireframe={wireframeMode} />
          <BanquetZone wireframe={wireframeMode} />
          <AisleZone wireframe={wireframeMode} />
          <StageZone wireframe={wireframeMode} />
          <GroundMist />
          <SparkleParticles />

          <Preload all />
        </Suspense>
      </Canvas>
    </div>
  );
}
