"use client";

import { useEffect, useRef } from "react";
import { configureWeddingPlaylist } from "@/audio/weddingSound";
import { WeddingWorldCanvas } from "@/world/WeddingWorldCanvas";
import { IntroInvitationOverlay } from "@/components/ui/IntroInvitationOverlay";
import { VideoTourHud } from "@/components/ui/VideoTourHud";
import { HotspotModalManager } from "@/components/ui/HotspotModalManager";
import { useWeddingStore } from "@/state/useWeddingStore";
import type { WeddingSiteData } from "@/types/wedding";

export function WeddingClientApp({ initialData }: { initialData: WeddingSiteData }) {
  const hydratedOnceRef = useRef(false);
  if (!hydratedOnceRef.current) {
    hydratedOnceRef.current = true;
    useWeddingStore.getState().hydrateSiteData(initialData);
    configureWeddingPlaylist(initialData.musicTracks, initialData.info.musicVolume);
  }

  useEffect(() => {
    useWeddingStore.getState().hydrateSiteData(initialData);
    configureWeddingPlaylist(initialData.musicTracks, initialData.info.musicVolume);
  }, [initialData]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Ignore registration errors in restricted/incognito contexts
    });
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#6eb6f8]">
      <WeddingWorldCanvas />
      <IntroInvitationOverlay />
      <VideoTourHud />
      <HotspotModalManager />
    </main>
  );
}
