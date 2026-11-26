"use client";

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { useWeddingStore } from "@/state/useWeddingStore";

export function QualityScaler() {
  const setDpr = useThree((s) => s.setDpr);
  const setQualityTier = useWeddingStore((s) => s.setQualityTier);

  useEffect(() => {
    // Configure stable DPR once on mount; never oscillate back-and-forth during camera movement
    if (typeof window !== "undefined") {
      if (window.innerWidth < 768) {
        setQualityTier("balanced");
        setDpr(1);
      } else {
        setQualityTier("high");
        setDpr(Math.min(1.75, window.devicePixelRatio || 1));
      }
    }
  }, [setDpr, setQualityTier]);

  return (
    <PerformanceMonitor
      ms={800}
      iterations={4}
      flipflops={2}
      onFallback={() => {
        setQualityTier("balanced");
        setDpr(1);
      }}
    />
  );
}
