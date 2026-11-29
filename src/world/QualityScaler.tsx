"use client";

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import {
  detectInitialDpr,
  detectInitialQualityTier,
  useWeddingStore,
} from "@/state/useWeddingStore";

export function QualityScaler() {
  const setDpr = useThree((s) => s.setDpr);
  const setQualityTier = useWeddingStore((s) => s.setQualityTier);

  useEffect(() => {
    // Synchronize DPR once on mount matching the synchronously detected device tier (zero double rebuild)
    if (typeof window !== "undefined") {
      setQualityTier(detectInitialQualityTier());
      setDpr(detectInitialDpr());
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
