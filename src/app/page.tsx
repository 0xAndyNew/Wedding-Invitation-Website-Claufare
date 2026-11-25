"use client";

import dynamic from "next/dynamic";
import { IntroInvitationOverlay } from "@/components/ui/IntroInvitationOverlay";
import { VideoTourHud } from "@/components/ui/VideoTourHud";
import { HotspotModalManager } from "@/components/ui/HotspotModalManager";

const WeddingWorldCanvas = dynamic(
  () => import("@/world/WeddingWorldCanvas").then((m) => m.WeddingWorldCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#eef7ff] text-[#1e3a5f]">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-sky-200 border-t-[#1e3a5f]" />
        <p className="mt-4 font-serif text-lg font-medium">
          Đang chuẩn bị không gian Đại Sảnh 3D Xanh - Trắng...
        </p>
      </div>
    ),
  },
);

export default function WeddingHomePage() {
  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <WeddingWorldCanvas />
      <IntroInvitationOverlay />
      <VideoTourHud />
      <HotspotModalManager />
    </main>
  );
}
