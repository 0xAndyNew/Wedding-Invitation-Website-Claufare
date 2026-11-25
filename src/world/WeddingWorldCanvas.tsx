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

export function WeddingWorldCanvas() {
  const wireframeMode = useWeddingStore((s) => s.wireframeMode);

  return (
    <div className="fixed inset-0 h-screen w-screen overflow-hidden bg-[#e4f3ff]">
      <Canvas
        dpr={[1, 1.35]}
        camera={{ position: [0, 0.95, 61.5], fov: 56, near: 0.25, far: 245 }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          stencil: false,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.94,
        }}
      >
        <color attach="background" args={["#d8ecfd"]} />
        <fog attach="fog" args={["#e4f2fe", 115, 235]} />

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
