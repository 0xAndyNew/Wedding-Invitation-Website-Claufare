"use client";

import { Gift, Play, Sparkles } from "lucide-react";
import { playCelebrationChime, syncAmbientMusic } from "@/audio/weddingSound";
import { useWeddingStore } from "@/state/useWeddingStore";

export function IntroInvitationOverlay() {
  const hasEntered = useWeddingStore((s) => s.hasEntered);
  const soundEnabled = useWeddingStore((s) => s.soundEnabled);
  const info = useWeddingStore((s) => s.siteData.info);
  const enterWedding = useWeddingStore((s) => s.enterWedding);
  const setSoundEnabled = useWeddingStore((s) => s.setSoundEnabled);
  const openHotspotModal = useWeddingStore((s) => s.openHotspotModal);

  if (hasEntered) return null;

  const handleStartTour = () => {
    const shouldEnableMusic = soundEnabled || info.musicAutoplay;
    if (shouldEnableMusic && !soundEnabled) {
      setSoundEnabled(true);
    }
    playCelebrationChime(shouldEnableMusic);
    if (shouldEnableMusic) {
      syncAmbientMusic(true);
    }
    enterWedding();
  };

  const handleQuickQr = () => {
    enterWedding();
    useWeddingStore.getState().setTourPlaying(false);
    openHotspotModal({ kind: "gift_qr", qrSide: "groom" });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-sky-950/32 p-4">
      <div className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-sky-200/90 bg-white/92 p-7 text-center shadow-[0_24px_70px_rgba(30,58,95,0.18)] sm:p-10">
        {/* Soft Pastel Baby-Blue Decorative Glows */}
        <div className="pointer-events-none absolute -top-20 -left-20 h-52 w-52 rounded-full bg-sky-200/50 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 -bottom-20 h-52 w-52 rounded-full bg-sky-100/70 blur-3xl" />

        <div className="relative">
          <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-4 py-1 text-xs font-semibold tracking-[0.2em] text-sky-700 uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            Thiệp Mời Tiệc Cưới 3D Tương Tác
          </div>

          <div className="mx-auto my-3 flex h-16 w-16 items-center justify-center rounded-full border-2 border-sky-200 bg-sky-50/80 font-serif text-xl font-bold italic text-[#1e3a5f]">
            {info.monogram}
          </div>

          <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1e3a5f] sm:text-5xl">
            {info.groomName} <span className="font-normal text-sky-400">&amp;</span>{" "}
            {info.brideName}
          </h1>

          <p className="mt-3 text-sm font-semibold tracking-wider text-sky-800 sm:text-base">
            {info.weddingDateDisplay}
          </p>
          <p className="mt-0.5 text-xs italic text-slate-500">{info.lunarDateDisplay}</p>

          <div className="mx-auto my-5 h-px w-44 bg-gradient-to-r from-transparent via-sky-300 to-transparent" />

          <p className="text-sm font-medium text-[#1e3a5f]">{info.venueName}</p>
          <p className="text-xs text-slate-500">{info.hallName}</p>

          <p className="mx-auto mt-4 max-w-md text-xs leading-relaxed text-slate-600 sm:text-sm">
            Mời Quý khách bước vào không gian tiệc cưới 3D từ{" "}
            <strong className="text-sky-800">Cổng Vòm Hoa</strong>,{" "}
            <strong className="text-sky-800">Mâm Cỗ 8 Món</strong> đến{" "}
            <strong className="text-sky-800">Lễ Đường &amp; Bánh Cưới</strong> — mọi vật thể đều có
            thể chạm để xem chi tiết.
          </p>

          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleStartTour}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-[#1e3a5f] px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-sky-900/20 transition hover:bg-sky-800 sm:w-auto"
            >
              <Play className="h-4 w-4 fill-current" />
              Mở Thiệp &amp; Xem Video 3D
            </button>

            <button
              type="button"
              onClick={handleQuickQr}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-sky-300 bg-sky-50 px-5 py-3.5 text-sm font-semibold text-[#1e3a5f] transition hover:bg-sky-100 sm:w-auto"
            >
              <Gift className="h-4 w-4 text-sky-600" />
              Mừng Cưới Mã QR
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
