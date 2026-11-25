"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { Environment, Lightformer, Preload } from "@react-three/drei";
import { useWeddingStore } from "@/state/useWeddingStore";
import { CameraRig } from "@/world/CameraRig";
import { HallArchitecture } from "@/world/HallArchitecture";
import { EntranceZone } from "@/world/zones/EntranceZone";
import { BanquetZone } from "@/world/zones/BanquetZone";
import { AisleZone } from "@/world/zones/AisleZone";
import { StageZone } from "@/world/zones/StageZone";

export function WeddingWorldCanvas() {
  const wireframeMode = useWeddingStore((s) => s.wireframeMode);

  return (
    <div className="fixed inset-0 h-screen w-screen overflow-hidden bg-[#eaf5ff]">
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ position: [0, 2.08, 27.8], fov: 50, near: 0.1, far: 110 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <color attach="background" args={["#eef7ff"]} />
        <fog attach="fog" args={["#eef7ff", 22, 62]} />

        {/* Unified Crystal Sky Ballroom Lighting (Serene Pastel Baby-Blue & Warm Pearl-White) */}
        <ambientLight intensity={1.15} color="#f8fcff" />
        <hemisphereLight args={["#e0f2fe", "#ffffff", 0.95]} />
        <directionalLight
          position={[8, 16, 14]}
          intensity={1.75}
          color="#ffffff"
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-16}
          shadow-camera-right={16}
          shadow-camera-top={28}
          shadow-camera-bottom={-28}
          shadow-bias={-0.0002}
        />

        <CameraRig />

        <Suspense fallback={null}>
          <Environment resolution={256}>
            <Lightformer
              form="rect"
              intensity={2.2}
              color="#ffffff"
              position={[0, 8, 5]}
              scale={[16, 8, 1]}
              rotation-x={Math.PI / 2}
            />
            <Lightformer
              form="rect"
              intensity={1.4}
              color="#bae6fd"
              position={[-10, 4, 0]}
              scale={[20, 4, 1]}
              rotation-y={Math.PI / 2}
            />
            <Lightformer
              form="rect"
              intensity={1.4}
              color="#bae6fd"
              position={[10, 4, 0]}
              scale={[20, 4, 1]}
              rotation-y={-Math.PI / 2}
            />
          </Environment>

          <HallArchitecture wireframe={wireframeMode} />
          <EntranceZone wireframe={wireframeMode} />
          <BanquetZone wireframe={wireframeMode} />
          <AisleZone wireframe={wireframeMode} />
          <StageZone wireframe={wireframeMode} />

          <Preload all />
        </Suspense>
      </Canvas>
    </div>
  );
}
