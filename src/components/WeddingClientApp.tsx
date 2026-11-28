"use client";

import { useEffect, useRef } from "react";
import { configureWeddingPlaylist, syncAmbientMusic } from "@/audio/weddingSound";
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

  // Unlock background wedding music on the first user gesture when musicAutoplay is enabled
  useEffect(() => {
    if (!initialData.info.musicAutoplay) return;

    const unlockMusic = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[aria-label="Bật/tắt âm thanh"]')) return;
      const store = useWeddingStore.getState();
      if (!store.hasEntered) return;
      if (!store.soundEnabled) {
        store.setSoundEnabled(true);
        syncAmbientMusic(true);
      }
    };

    window.addEventListener("pointerdown", unlockMusic);
    window.addEventListener("keydown", unlockMusic);
    return () => {
      window.removeEventListener("pointerdown", unlockMusic);
      window.removeEventListener("keydown", unlockMusic);
    };
  }, [initialData.info.musicAutoplay]);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((reg) => reg.unregister())))
        .catch(() => {});
      if ("caches" in window) {
        caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((k) => k.startsWith("wedding-3d-assets-"))
                .map((k) => caches.delete(k)),
            ),
          )
          .catch(() => {});
      }
      return;
    }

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
