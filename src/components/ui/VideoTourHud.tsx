"use client";

import { useEffect } from "react";
import {
  Box,
  Compass,
  Gift,
  HeartHandshake,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { playClickChime, syncAmbientMusic } from "@/audio/weddingSound";
import { STATIONS, WEDDING_INFO } from "@/data/weddingData";
import { resetCameraLookAngle, useWeddingStore } from "@/state/useWeddingStore";

export function VideoTourHud() {
  const hasEntered = useWeddingStore((s) => s.hasEntered);
  const tourMode = useWeddingStore((s) => s.tourMode);
  const uiProgress = useWeddingStore((s) => s.uiProgress);
  const activeStation = useWeddingStore((s) => s.activeStation);
  const wireframeMode = useWeddingStore((s) => s.wireframeMode);
  const soundEnabled = useWeddingStore((s) => s.soundEnabled);
  const hoveredLabel = useWeddingStore((s) => s.hoveredLabel);

  const togglePlayPause = useWeddingStore((s) => s.togglePlayPause);
  const scrubToProgress = useWeddingStore((s) => s.scrubToProgress);
  const jumpToStation = useWeddingStore((s) => s.jumpToStation);
  const openHotspotModal = useWeddingStore((s) => s.openHotspotModal);
  const toggleWireframeMode = useWeddingStore((s) => s.toggleWireframeMode);
  const toggleSound = useWeddingStore((s) => s.toggleSound);

  useEffect(() => {
    syncAmbientMusic(hasEntered && soundEnabled);
    return () => syncAmbientMusic(false);
  }, [hasEntered, soundEnabled]);

  if (!hasEntered) return null;

  const currentStationMeta = STATIONS.find((s) => s.id === activeStation) ?? STATIONS[0];

  return (
    <>
      {/* TOP BAR */}
      <header className="pointer-events-none fixed top-0 right-0 left-0 z-20 flex items-start justify-between gap-3 p-3 sm:p-5">
        {/* Couple Brand Pill */}
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-sky-200/80 bg-white/85 px-4 py-2.5 shadow-sm backdrop-blur-md">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-100 font-serif text-sm font-bold italic text-[#1e3a5f]">
            {WEDDING_INFO.monogram}
          </div>
          <div>
            <div className="text-xs font-bold text-[#1e3a5f] sm:text-sm">
              {WEDDING_INFO.groomName} &amp; {WEDDING_INFO.brideName}
            </div>
            <div className="text-[11px] text-sky-700">
              Đang ở: <strong>{currentStationMeta.label}</strong>
            </div>
          </div>
        </div>

        {/* Dynamic Hover Prompt Pill */}
        {hoveredLabel && (
          <div className="hidden rounded-full border border-sky-300 bg-[#1e3a5f]/92 px-4 py-2 text-xs font-medium text-white shadow-md backdrop-blur-md md:block">
            ✨ {hoveredLabel}
          </div>
        )}

        {/* Quick Action Buttons */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playClickChime(soundEnabled);
              resetCameraLookAngle();
            }}
            title="Đặt lại hướng nhìn chính diện sau khi kéo chuột xoay 360°"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-200 bg-white/90 px-3 py-2 text-xs font-semibold text-[#1e3a5f] shadow-sm backdrop-blur-md transition hover:bg-sky-50"
          >
            <Compass className="h-3.5 w-3.5 text-sky-600" />
            <span className="hidden md:inline">Góc Chính Diện (360°)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClickChime(soundEnabled);
              openHotspotModal({ kind: "gift_qr", qrSide: "groom" });
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#1e3a5f] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-800 sm:px-4"
          >
            <Gift className="h-3.5 w-3.5 text-sky-300" />
            <span>Hòm QR</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClickChime(soundEnabled);
              openHotspotModal({ kind: "couple_stage" });
            }}
            className="hidden cursor-pointer items-center gap-1.5 rounded-full border border-sky-200 bg-white/90 px-3.5 py-2 text-xs font-semibold text-[#1e3a5f] shadow-sm backdrop-blur-md transition hover:bg-sky-50 sm:inline-flex"
          >
            <HeartHandshake className="h-3.5 w-3.5 text-sky-600" />
            <span>Gửi Lời Chúc</span>
          </button>

          <button
            type="button"
            onClick={toggleWireframeMode}
            title="Bật/tắt chế độ xem Lưới Khung Sườn 3D (Dành cho duyệt Template)"
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold shadow-sm backdrop-blur-md transition ${
              wireframeMode
                ? "border-sky-500 bg-sky-100 text-sky-900"
                : "border-sky-200 bg-white/85 text-slate-700 hover:bg-sky-50"
            }`}
          >
            <Box className="h-3.5 w-3.5 text-sky-600" />
            <span className="hidden lg:inline">
              {wireframeMode ? "Khung Lưới: BẬT" : "Khung Sườn"}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleSound}
            aria-label="Bật/tắt âm thanh"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-sky-200 bg-white/85 text-[#1e3a5f] shadow-sm backdrop-blur-md transition hover:bg-sky-50"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
          </button>
        </div>
      </header>

      {/* BOTTOM VIDEO-3D PLAYER TIMELINE & STATION SELECTOR */}
      <footer className="pointer-events-none fixed right-0 bottom-0 left-0 z-20 flex flex-col items-center p-3 sm:p-5">
        <div className="pointer-events-auto w-full max-w-3xl rounded-2xl border border-sky-200/90 bg-white/88 px-4 py-3 shadow-[0_12px_40px_rgba(30,58,95,0.14)] backdrop-blur-md">
          {/* Row 1: Play/Pause + Video Scrubber Bar + Percentage */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlayPause}
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#1e3a5f] text-white shadow-sm transition hover:bg-sky-800"
              title={tourMode === "playing" ? "Tạm dừng Video 3D" : "Phát tiếp Video 3D"}
            >
              {tourMode === "playing" ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 translate-x-0.5 fill-current" />
              )}
            </button>

            <div className="flex flex-1 flex-col gap-1">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
                <span>
                  {tourMode === "playing"
                    ? "🎬 Đang dẫn tour Video 3D (Bạn vẫn có thể kéo chuột xoay 360° quanh sảnh bất cứ lúc nào)"
                    : "🔄 Kéo chuột / vuốt tay để xoay toàn cảnh 360° • Cuộn chuột đi tới/lui • Click đồ vật xem chi tiết"}
                </span>
                <span className="font-semibold text-sky-800">{Math.round(uiProgress * 100)}%</span>
              </div>

              <input
                type="range"
                min={0}
                max={1000}
                value={Math.round(uiProgress * 1000)}
                onChange={(e) => scrubToProgress(Number(e.target.value) / 1000, true)}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-sky-100 accent-[#1e3a5f]"
              />
            </div>
          </div>

          {/* Row 2: 4 Quick Station Jump Pills */}
          <div className="mt-2.5 grid grid-cols-4 gap-1.5 sm:gap-2">
            {STATIONS.map((st) => {
              const isCurrent = activeStation === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    playClickChime(soundEnabled);
                    jumpToStation(st.id);
                  }}
                  className={`cursor-pointer rounded-xl px-2 py-1.5 text-center text-xs font-semibold transition ${
                    isCurrent
                      ? "bg-[#1e3a5f] text-white shadow-sm"
                      : "bg-sky-50/90 text-[#1e3a5f] hover:bg-sky-100"
                  }`}
                >
                  <span className="sm:hidden">{st.shortLabel}</span>
                  <span className="hidden sm:inline">{st.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </footer>
    </>
  );
}
