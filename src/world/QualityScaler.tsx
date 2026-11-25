"use client";

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { useWeddingStore } from "@/state/useWeddingStore";

export function QualityScaler() {
  const setDpr = useThree((s) => s.setDpr);
  const setQualityTier = useWeddingStore((s) => s.setQualityTier);

  useEffect(() => {
    // Automatically use balanced mode on mobile / Zalo WebView small screens so QR & 3D stay 60fps
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setQualityTier("balanced");
      setDpr(1);
    }
  }, [setDpr, setQualityTier]);

  return (
    <PerformanceMonitor
      ms={350}
      iterations={3}
      onDecline={() => {
        setQualityTier("balanced");
        setDpr(1);
      }}
      onIncline={() => {
        if (typeof window !== "undefined" && window.innerWidth >= 900) {
          setQualityTier("high");
          setDpr(Math.min(1.35, window.devicePixelRatio || 1));
        }
      }}
    />
  );
}
