"use client";

import { useEffect, useRef, useState } from "react";
import {
  Box,
  ChevronDown,
  ChevronUp,
  Compass,
  Gift,
  HeartHandshake,
  MapPin,
  Moon,
  Pause,
  Play,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import { playClickChime, syncAmbientMusic } from "@/audio/weddingSound";
import { STATIONS } from "@/data/weddingData";
import { liveTourState, resetCameraLookAngle, useWeddingStore } from "@/state/useWeddingStore";

export function VideoTourHud() {
  const hasEntered = useWeddingStore((s) => s.hasEntered);
  const tourMode = useWeddingStore((s) => s.tourMode);
  const activeStation = useWeddingStore((s) => s.activeStation);
  const wireframeMode = useWeddingStore((s) => s.wireframeMode);
  const nightMode = useWeddingStore((s) => s.nightMode);
  const soundEnabled = useWeddingStore((s) => s.soundEnabled);
  const hoveredLabel = useWeddingStore((s) => s.hoveredLabel);
  const info = useWeddingStore((s) => s.siteData.info);

  const togglePlayPause = useWeddingStore((s) => s.togglePlayPause);
  const scrubToProgress = useWeddingStore((s) => s.scrubToProgress);
  const jumpToStation = useWeddingStore((s) => s.jumpToStation);
  const openHotspotModal = useWeddingStore((s) => s.openHotspotModal);
  const toggleWireframeMode = useWeddingStore((s) => s.toggleWireframeMode);
  const toggleNightMode = useWeddingStore((s) => s.toggleNightMode);
  const toggleSound = useWeddingStore((s) => s.toggleSound);

  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Direct DOM refs for progress slider & percentage (ZERO React re-renders during movement!)
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const rangeInputRef = useRef<HTMLInputElement>(null);
  const percentTextRef = useRef<HTMLSpanElement>(null);
  const isScrubbingRef = useRef(false);

  useEffect(() => {
    syncAmbientMusic(hasEntered && soundEnabled);
    return () => syncAmbientMusic(false);
  }, [hasEntered, soundEnabled]);

  useEffect(() => {
    if (!isMenuOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMenuOpen(false);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

  useEffect(() => {
    if (!hasEntered || !isMenuOpen) return;
    let rafId = 0;
    let lastPermille = -1;

    const tick = () => {
      const permille = Math.round(liveTourState.progress * 1000);
      if (permille !== lastPermille) {
        lastPermille = permille;
        if (!isScrubbingRef.current && rangeInputRef.current) {
          rangeInputRef.current.value = String(permille);
        }
        if (percentTextRef.current) {
          percentTextRef.current.textContent = `${Math.round(permille / 10)}%`;
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [hasEntered, isMenuOpen]);

  if (!hasEntered) return null;

  const currentStationMeta = STATIONS.find((s) => s.id === activeStation) ?? STATIONS[0];
  const initialPermille = Math.round(liveTourState.progress * 1000);

  return (
    <>
      {/* TOP BAR (No costly backdrop-blur over live WebGL framebuffer!) */}
      <header className="pointer-events-none fixed top-0 right-0 left-0 z-20 flex items-start justify-between gap-3 p-3 sm:p-5">
        {/* Couple Brand Pill */}
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-sky-200 bg-white/95 px-4 py-2.5 shadow-sm">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-100 font-serif text-sm font-bold italic text-[#1e3a5f]">
            {info.monogram}
          </div>
          <div>
            <div className="text-xs font-bold text-[#1e3a5f] sm:text-sm">
              {info.groomName} &amp; {info.brideName}
            </div>
            <div className="text-[11px] text-sky-700">
              Đang ở: <strong>{currentStationMeta.label}</strong>
            </div>
          </div>
        </div>

        {/* Dynamic Hover Prompt Pill */}
        {hoveredLabel && (
          <div className="hidden rounded-full border border-sky-300 bg-[#1e3a5f] px-4 py-2 text-xs font-medium text-white shadow-md md:block">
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
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-200 bg-white/95 px-3 py-2 text-xs font-semibold text-[#1e3a5f] shadow-sm transition hover:bg-sky-50"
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
            className="hidden cursor-pointer items-center gap-1.5 rounded-full border border-sky-200 bg-white/95 px-3.5 py-2 text-xs font-semibold text-[#1e3a5f] shadow-sm transition hover:bg-sky-50 sm:inline-flex"
          >
            <HeartHandshake className="h-3.5 w-3.5 text-sky-600" />
            <span>Gửi Lời Chúc</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClickChime(soundEnabled);
              toggleNightMode();
            }}
            title="Chuyển chế độ Ban Ngày tự nhiên / Ban Đêm đèn đài phun đa sắc"
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold shadow-sm transition ${
              nightMode
                ? "border-indigo-400 bg-[#132142] text-sky-100 hover:bg-[#1b2f5e]"
                : "border-sky-200 bg-white/95 text-[#1e3a5f] hover:bg-sky-50"
            }`}
          >
            {nightMode ? (
              <Moon className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-500" />
            )}
            <span className="hidden md:inline">
              {nightMode ? "Ban Đêm" : "Ban Ngày"}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleWireframeMode}
            title="Bật/tắt chế độ xem Lưới Khung Sườn 3D (Dành cho duyệt Template)"
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold shadow-sm transition ${
              wireframeMode
                ? "border-sky-500 bg-sky-100 text-sky-900"
                : "border-sky-200 bg-white/95 text-slate-700 hover:bg-sky-50"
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
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-sky-200 bg-white/95 text-[#1e3a5f] shadow-sm transition hover:bg-sky-50"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
          </button>
        </div>
      </header>

      {/* BOTTOM-LEFT COLLAPSIBLE TOUR AREA MENU (Minimized by default) */}
      <div
        ref={menuContainerRef}
        className="fixed bottom-3 left-3 z-20 flex flex-col items-start sm:bottom-5 sm:left-5"
      >
        {isMenuOpen && (
          <div
            role="menu"
            className="mb-2 w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border border-sky-200 bg-white/95 p-3 shadow-[0_12px_36px_rgba(30,58,95,0.16)]"
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <div>
                <div className="text-[11px] font-bold tracking-wide text-sky-700 uppercase">
                  Khu vực tham quan
                </div>
                <div className="text-[10px] font-medium text-slate-500">
                  {tourMode === "playing" ? "Đang dẫn tour 3D" : "Đang tạm dừng"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClickChime(soundEnabled);
                  setIsMenuOpen(false);
                }}
                title="Thu nhỏ menu"
                aria-label="Thu nhỏ menu"
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1e3a5f] transition hover:bg-sky-100"
              >
                <span>Thu nhỏ</span>
                <ChevronDown className="h-3.5 w-3.5 text-sky-600" />
              </button>
            </div>

            <div className="flex flex-col gap-1">
              {STATIONS.map((st) => {
                const isCurrent = activeStation === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      playClickChime(soundEnabled);
                      jumpToStation(st.id);
                      setIsMenuOpen(false);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                      isCurrent
                        ? "bg-[#1e3a5f] text-white shadow-sm"
                        : "bg-sky-50/70 text-[#1e3a5f] hover:bg-sky-100"
                    }`}
                  >
                    <span>{st.label}</span>
                    {isCurrent && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-sky-300" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Compact Timeline Scrubber */}
            <div className="mt-3 border-t border-sky-100 pt-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-600">
                <span>Tiến trình tham quan</span>
                <span ref={percentTextRef} className="font-semibold text-sky-800">
                  {Math.round(initialPermille / 10)}%
                </span>
              </div>
              <input
                ref={rangeInputRef}
                type="range"
                min={0}
                max={1000}
                defaultValue={initialPermille}
                onPointerDown={() => {
                  isScrubbingRef.current = true;
                }}
                onPointerUp={() => {
                  isScrubbingRef.current = false;
                }}
                onChange={(e) => scrubToProgress(Number(e.target.value) / 1000, true)}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-sky-100 accent-[#1e3a5f]"
              />
            </div>

            {/* Controls Hint */}
            <p className="mt-2.5 border-t border-sky-100 pt-2 text-[11px] leading-relaxed text-slate-500">
              🖱️ Lăn chuột: Tiến/lùi • Kéo trái: Xoay 360° • Kéo phải: Tiến/lùi &amp; rẽ lái • WASD: Đi 4 hướng
            </p>
          </div>
        )}

        {/* Minimized Corner Pill: Play/Pause + Khu vực ▲ */}
        <div className="flex items-center gap-1.5 rounded-full border border-sky-200 bg-white/95 p-1.5 pr-3 shadow-[0_8px_24px_rgba(30,58,95,0.14)]">
          <button
            type="button"
            onClick={() => {
              playClickChime(soundEnabled);
              togglePlayPause();
            }}
            aria-label={tourMode === "playing" ? "Tạm dừng Video 3D" : "Phát tiếp Video 3D"}
            title={tourMode === "playing" ? "Tạm dừng Video 3D" : "Phát tiếp Video 3D"}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#1e3a5f] text-white shadow-sm transition hover:bg-sky-800 sm:h-9 sm:w-9"
          >
            {tourMode === "playing" ? (
              <Pause className="h-3.5 w-3.5 fill-current sm:h-4 sm:w-4" />
            ) : (
              <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current sm:h-4 sm:w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              playClickChime(soundEnabled);
              setIsMenuOpen((prev) => !prev);
            }}
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            title={isMenuOpen ? "Thu nhỏ menu khu vực" : "Mở menu chọn khu vực tham quan"}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-1.5 py-1 text-xs font-semibold text-[#1e3a5f] transition hover:bg-sky-50"
          >
            <MapPin className="h-3.5 w-3.5 text-sky-600" />
            <span>Khu vực</span>
            <ChevronUp
              className={`h-3.5 w-3.5 text-sky-600 transition-transform duration-200 ${
                isMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      </div>
    </>
  );
}
