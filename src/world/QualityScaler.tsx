"use client";

import { useEffect, useRef } from "react";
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
  const currentDprRef = useRef<number>(1);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const initialTier = detectInitialQualityTier();
      const initialDpr = detectInitialDpr();
      currentDprRef.current = initialDpr;
      setQualityTier(initialTier);
      setDpr(initialDpr);
    }
  }, [setDpr, setQualityTier]);

  return (
    <PerformanceMonitor
      ms={500}
      iterations={3}
      flipflops={2}
      bounds={() => [32, 55]}
      onDecline={() => {
        const nextDpr = Math.max(0.85, Number((currentDprRef.current - 0.15).toFixed(2)));
        if (nextDpr !== currentDprRef.current) {
          currentDprRef.current = nextDpr;
          setDpr(nextDpr);
        }
        if (nextDpr <= 1.0) {
          setQualityTier("balanced");
        }
      }}
      onFallback={() => {
        setQualityTier("balanced");
        currentDprRef.current = 0.85;
        setDpr(0.85);
      }}
    />
  );
}
