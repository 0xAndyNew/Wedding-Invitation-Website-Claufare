"use client";

import { useEffect, useRef, useState } from "react";
import { playCelebrationChime, syncAmbientMusic } from "@/audio/weddingSound";
import { useWeddingStore } from "@/state/useWeddingStore";
import { getCarvedMarbleReliefTextures } from "@/world/fountain/carvedMarbleReliefTextures";
import { getNaturalMeadowTurfPBR } from "@/world/materials/naturalGrassSystem";
import { getWeddingHDRITexture } from "@/world/materials/pbrMaterialHelpers";
import { getProceduralTextureWarmupSlices } from "@/world/materials/proceduralWeddingTextures";
import { getGardenSoilPBR } from "@/world/materials/treePlanterSystem";
import { preloadTierModels } from "@/world/materials/useBotanicalGLB";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";
import { getVolumetricSmokeTexture } from "@/world/stage/ChampagneTowerSmoke";
import { getCoastalTerrainTextures } from "@/world/waterfront/coastalTerrainTextures";

type OpenStage = "sealed" | "flap-open" | "card-rise" | "exiting";

const GOLDEN_MOTES = [
  { left: "12%", top: "22%", size: 5, delay: "0s", duration: "6.4s" },
  { left: "24%", top: "74%", size: 4, delay: "1.1s", duration: "7.2s" },
  { left: "38%", top: "14%", size: 3.5, delay: "2.3s", duration: "5.8s" },
  { left: "64%", top: "18%", size: 5, delay: "0.7s", duration: "6.9s" },
  { left: "78%", top: "28%", size: 4, delay: "1.9s", duration: "7.5s" },
  { left: "86%", top: "68%", size: 5.5, delay: "0.4s", duration: "6.2s" },
  { left: "18%", top: "48%", size: 3.5, delay: "2.8s", duration: "6.6s" },
  { left: "74%", top: "80%", size: 4.5, delay: "1.5s", duration: "7.1s" },
  { left: "50%", top: "86%", size: 3.5, delay: "3.1s", duration: "6.0s" },
  { left: "90%", top: "42%", size: 4, delay: "2.0s", duration: "6.8s" },
] as const;

export function IntroInvitationOverlay() {
  const hasEntered = useWeddingStore((s) => s.hasEntered);
  const canvasReady = useWeddingStore((s) => s.canvasReady);
  const soundEnabled = useWeddingStore((s) => s.soundEnabled);
  const musicAutoplay = useWeddingStore((s) => s.siteData.info.musicAutoplay);
  const requestWorldLoad = useWeddingStore((s) => s.requestWorldLoad);
  const enterWedding = useWeddingStore((s) => s.enterWedding);
  const setSoundEnabled = useWeddingStore((s) => s.setSoundEnabled);

  const [stage, setStage] = useState<OpenStage>("sealed");
  const [flapBehindCard, setFlapBehindCard] = useState(false);
  const [animFinished, setAnimFinished] = useState(false);
  const [forceReady, setForceReady] = useState(false);

  const timersRef = useRef<number[]>([]);
  const exitingStartedRef = useRef(false);

  const clearAllTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, []);

  // Time-sliced background warmup while the user views the sealed envelope:
  // Generates procedural PBR textures in tiny ~4-8ms slices across animation frames,
  // preloads Tier-0 garden GLBs, and pre-mounts Tier-0 in idle "demand" mode so clicking "Mở" enters 3D immediately.
  useEffect(() => {
    if (hasEntered) return;
    preloadTierModels(0);

    const warmupSteps: (() => void)[] = [
      ...getProceduralTextureWarmupSlices(),
      () => {
        getWeddingHDRITexture(SUN_WORLD_DIRECTION);
      },
      () => {
        getNaturalMeadowTurfPBR();
      },
      () => {
        getGardenSoilPBR();
      },
      () => {
        getCarvedMarbleReliefTextures();
      },
      () => {
        getCoastalTerrainTextures();
      },
      () => {
        getVolumetricSmokeTexture();
      },
      () => {
        useWeddingStore.getState().requestWorldLoad();
      },
    ];

    let cancelled = false;
    let rafId = 0;
    let stepIdx = 0;

    const runNextSlice = () => {
      if (cancelled) return;
      if (stepIdx < warmupSteps.length) {
        try {
          warmupSteps[stepIdx]();
        } catch {
          // Continue warming remaining slices safely
        }
        stepIdx += 1;
        rafId = window.requestAnimationFrame(runNextSlice);
      }
    };

    // Start warming 2 frames after initial paint so the envelope entrance is instant
    rafId = window.requestAnimationFrame(() => {
      rafId = window.requestAnimationFrame(runNextSlice);
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [hasEntered]);

  // Once the card-rise choreography finishes AND WebGL has painted (or fallback triggers), fade smoothly into 3D
  useEffect(() => {
    if (!animFinished || exitingStartedRef.current) return;
    if (!canvasReady && !forceReady) return;

    exitingStartedRef.current = true;
    setStage("exiting");
    const doneTimer = window.setTimeout(() => {
      enterWedding();
    }, 360);
    timersRef.current.push(doneTimer);
  }, [animFinished, canvasReady, forceReady, enterWedding]);

  if (hasEntered) return null;

  const isSealed = stage === "sealed";
  const isFlapOpen = stage !== "sealed";
  const isCardRising = stage === "card-rise" || stage === "exiting";
  const isExiting = stage === "exiting";

  const handleOpenEnvelope = () => {
    if (!isSealed) return;

    const shouldEnableMusic = soundEnabled || musicAutoplay;
    if (shouldEnableMusic && !soundEnabled) {
      setSoundEnabled(true);
    }
    playCelebrationChime(shouldEnableMusic);
    if (shouldEnableMusic) {
      syncAmbientMusic(true);
    }

    setStage("flap-open");

    // Halfway through the crisp 3D flap flip, drop flap behind card & start sliding card up smoothly
    timersRef.current.push(
      window.setTimeout(() => {
        setFlapBehindCard(true);
        setStage("card-rise");
      }, 145),
    );

    // Once the 60/120fps envelope opening choreography finishes, mount the 3D world cleanly with zero prior contention
    timersRef.current.push(
      window.setTimeout(() => {
        requestWorldLoad();
        setAnimFinished(true);
      }, 500),
    );

    // Safety fallback so opening never hangs even if the browser throttles WebGL frames
    timersRef.current.push(
      window.setTimeout(() => {
        setForceReady(true);
      }, 4500),
    );
  };

  return (
    <div
      className={`fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden px-4 transition-[transform,opacity] duration-350 ease-out ${
        isExiting ? "pointer-events-none scale-[1.04] opacity-0" : "scale-100 opacity-100"
      }`}
      style={{ willChange: "transform, opacity" }}
    >
      {/* Static Palace Backdrop (no expensive full-screen CSS blur over live WebGL) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-cover bg-center transition-opacity duration-500 ${
          canvasReady ? "opacity-24" : "opacity-100"
        }`}
        style={{ backgroundImage: "url('/assets/01-arch-gate-pastel-blue.jpg')" }}
      />

      {/* Luminous Pearl-Ivory & Powder-Blue Atmospheric Silk Veil */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          canvasReady ? "opacity-76" : "opacity-92"
        }`}
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(255, 253, 248, 0.86) 0%, rgba(232, 244, 255, 0.86) 48%, rgba(196, 224, 250, 0.92) 100%)",
        }}
      />

      {/* Soft Ambient Golden Halo behind Envelope */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute h-[420px] w-[420px] rounded-full transition-[transform,opacity] duration-500 sm:h-[540px] sm:w-[540px] ${
          isCardRising ? "scale-120 opacity-95" : "scale-100 opacity-65"
        }`}
        style={{
          background:
            "radial-gradient(circle, rgba(255, 242, 206, 0.72) 0%, rgba(226, 200, 134, 0.22) 45%, rgba(255, 255, 255, 0) 72%)",
        }}
      />

      {/* Gentle Floating Champagne-Gold Stardust Motes */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {GOLDEN_MOTES.map((mote, idx) => (
          <span
            key={idx}
            className="absolute rounded-full"
            style={{
              left: mote.left,
              top: mote.top,
              width: `${mote.size}px`,
              height: `${mote.size}px`,
              background:
                "radial-gradient(circle, rgba(255,250,235,0.95) 0%, rgba(223,189,115,0.75) 55%, rgba(223,189,115,0) 100%)",
              animation: `moteFloat ${mote.duration} ease-in-out ${mote.delay} infinite`,
            }}
          />
        ))}
      </div>

      {/* Main Envelope Stage — entire envelope is clickable for effortless instant response */}
      <div className="relative z-10 flex flex-col items-center">
        <div
          onClick={isSealed ? handleOpenEnvelope : undefined}
          className={`relative aspect-[1.45/1] w-[min(88vw,430px)] ${
            isSealed ? "cursor-pointer" : "cursor-default"
          }`}
          style={{
            perspective: "1500px",
            animation: isSealed ? "envelopeFloat 5.6s ease-in-out infinite" : "none",
          }}
        >
          {/* Soft Grounded Shadow under Envelope */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-x-4 -bottom-6 h-10 rounded-full transition-[transform,opacity] duration-400 ${
              isCardRising ? "scale-95 opacity-45" : "scale-100 opacity-75"
            }`}
            style={{
              background:
                "radial-gradient(ellipse at center, rgba(26, 56, 94, 0.26) 0%, rgba(186, 152, 86, 0.12) 52%, rgba(26, 56, 94, 0) 76%)",
            }}
          />

          {/* LAYER 1: Envelope Back Body & Powder-Blue Silk Botanical Liner */}
          <div
            className="absolute inset-0 z-10 overflow-hidden rounded-[14px] border border-[#d9be83]/75 shadow-[0_20px_48px_-14px_rgba(24,52,88,0.26),0_8px_20px_-8px_rgba(182,148,80,0.2)]"
            style={{
              background:
                "linear-gradient(160deg, #d7ebfc 0%, #e7f3fe 45%, #f5f9ff 100%)",
            }}
          >
            {/* Delicate Champagne-Gold Botanical Liner Pattern inside Envelope */}
            <svg
              aria-hidden="true"
              viewBox="0 0 440 304"
              className="h-full w-full opacity-55"
              preserveAspectRatio="none"
            >
              <defs>
                <pattern
                  id="silk-botanical-liner"
                  width="64"
                  height="64"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M32 6 C36 16, 46 22, 56 26 C46 30, 36 36, 32 46 C28 36, 18 30, 8 26 C18 22, 28 16, 32 6 Z"
                    fill="none"
                    stroke="#c9a55c"
                    strokeWidth="0.7"
                    opacity="0.45"
                  />
                  <circle cx="32" cy="26" r="2.2" fill="#d8b66c" opacity="0.45" />
                  <path
                    d="M0 58 Q16 48 32 58 T64 58"
                    fill="none"
                    stroke="#b5d4f1"
                    strokeWidth="0.8"
                    opacity="0.7"
                  />
                </pattern>
              </defs>
              <rect width="440" height="304" fill="url(#silk-botanical-liner)" />
              <rect
                x="10"
                y="10"
                width="420"
                height="284"
                rx="9"
                fill="none"
                stroke="#d6b56d"
                strokeWidth="0.9"
                opacity="0.55"
              />
            </svg>
            {/* Soft Interior Pocket Shadow */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                boxShadow: "inset 0 10px 24px rgba(30, 62, 102, 0.13)",
              }}
            />
          </div>

          {/* LAYER 2: Clean Embossed Pearl-Ivory Inner Card (Zero text — slides smoothly up out of pocket) */}
          <div
            className="pointer-events-none absolute inset-x-[6.5%] top-[9%] bottom-[8%] z-20 rounded-[10px] border border-[#dfc17e]/85 shadow-[0_14px_32px_-8px_rgba(30,58,95,0.2)] transition-transform duration-[440ms]"
            style={{
              background:
                "linear-gradient(155deg, #fffefb 0%, #fcf8ef 52%, #f6efe0 100%)",
              transform: isCardRising
                ? "translate3d(0, -48%, 0) scale(1.03)"
                : isFlapOpen
                  ? "translate3d(0, -4%, 0) scale(0.99)"
                  : "translate3d(0, 2%, 0) scale(0.97)",
              transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
              willChange: "transform",
            }}
          >
            {/* Embossed Double Gold Foil Frame & Minimalist Filigree Ornament (No text/monogram) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 380 250"
              className="absolute inset-0 h-full w-full"
              preserveAspectRatio="none"
            >
              <rect
                x="10"
                y="10"
                width="360"
                height="230"
                rx="7"
                fill="none"
                stroke="#d6b262"
                strokeWidth="1.2"
                opacity="0.82"
              />
              <rect
                x="16"
                y="16"
                width="348"
                height="218"
                rx="4"
                fill="none"
                stroke="#e5ca89"
                strokeWidth="0.7"
                opacity="0.75"
              />
              {/* Delicate Corner Gold Filigree Flourishes */}
              <path
                d="M22 38 C22 26, 26 22, 38 22 M358 38 C358 26, 354 22, 342 22 M22 212 C22 224, 26 228, 38 228 M358 212 C358 224, 354 228, 342 228"
                fill="none"
                stroke="#cfa653"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
              {/* Minimalist Gold Laurel & Star Ornament */}
              <path
                d="M150 62 Q190 42 230 62"
                fill="none"
                stroke="#d6b262"
                strokeWidth="1"
                opacity="0.7"
              />
              <path
                d="M190 46 L193 52 L199 55 L193 58 L190 64 L187 58 L181 55 L187 52 Z"
                fill="#d6b262"
                opacity="0.75"
              />
            </svg>
          </div>

          {/* LAYER 3: Envelope Front Pocket (GPU-lightweight vector shading, no expensive SVG filter) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 440 304"
            className="pointer-events-none absolute inset-0 z-30 h-full w-full rounded-[14px]"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="env-wing-left" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fdfbf6" />
                <stop offset="100%" stopColor="#efe8db" />
              </linearGradient>
              <linearGradient id="env-wing-right" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fcf9f3" />
                <stop offset="100%" stopColor="#ede6d7" />
              </linearGradient>
              <linearGradient id="env-bottom-flap" x1="50%" y1="0%" x2="50%" y2="100%">
                <stop offset="0%" stopColor="#fffefb" />
                <stop offset="55%" stopColor="#faf5eb" />
                <stop offset="100%" stopColor="#f0e7d8" />
              </linearGradient>
              <linearGradient id="env-gold-hairline" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#d8b66c" stopOpacity="0.3" />
                <stop offset="50%" stopColor="#c9a04c" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#d8b66c" stopOpacity="0.3" />
              </linearGradient>
            </defs>

            {/* Left & Right Folded Wings */}
            <polygon points="0,0 220,162 0,304" fill="url(#env-wing-left)" />
            <polygon points="440,0 220,162 440,304" fill="url(#env-wing-right)" />

            {/* Subtle Origami Crease Hairlines */}
            <line x1="0" y1="0" x2="220" y2="162" stroke="#dccbb0" strokeWidth="1" opacity="0.6" />
            <line x1="440" y1="0" x2="220" y2="162" stroke="#dccbb0" strokeWidth="1" opacity="0.6" />

            {/* Lightweight Soft Vector Shadow above Bottom Pocket */}
            <path
              d="M0 304 L188 145 Q220 119 252 145 L440 304 Z"
              fill="#1e3a5f"
              opacity="0.07"
            />

            {/* Bottom Curved V-Pocket Flap */}
            <path
              d="M0 304 L188 150 Q220 124 252 150 L440 304 Z"
              fill="url(#env-bottom-flap)"
            />

            {/* Champagne-Gold Foil Accent Piping along Bottom Pocket Edge */}
            <path
              d="M14 294 L191 154 Q220 132 249 154 L426 294"
              fill="none"
              stroke="url(#env-gold-hairline)"
              strokeWidth="1.2"
            />

            {/* Fine Outer Pearl-Gold Border */}
            <rect
              x="0.75"
              y="0.75"
              width="438.5"
              height="302.5"
              rx="13.5"
              fill="none"
              stroke="#d9be83"
              strokeWidth="1.4"
              opacity="0.78"
            />
          </svg>

          {/* LAYER 4: True 3D Hinged Top Triangular Flap (GPU-composited rotateX, zero SVG filter jank) */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[62%]"
            style={{
              zIndex: flapBehindCard ? 15 : 40,
              transformOrigin: "top center",
              transformStyle: "preserve-3d",
              transform: isFlapOpen ? "rotateX(178deg)" : "rotateX(0deg)",
              transition: "transform 400ms cubic-bezier(0.22, 1, 0.36, 1)",
              willChange: "transform",
            }}
          >
            {/* Front Face of Top Flap (visible while sealed) */}
            <div
              className="absolute inset-0"
              style={{
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
              }}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 440 190"
                className="h-full w-full overflow-visible"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="env-top-flap" x1="50%" y1="0%" x2="50%" y2="100%">
                    <stop offset="0%" stopColor="#fffefd" />
                    <stop offset="58%" stopColor="#faf4e9" />
                    <stop offset="100%" stopColor="#efe5d2" />
                  </linearGradient>
                  <linearGradient id="env-flap-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#e5cb8d" />
                    <stop offset="50%" stopColor="#c79e49" />
                    <stop offset="100%" stopColor="#e5cb8d" />
                  </linearGradient>
                </defs>

                {/* Lightweight Soft Vector Shadow under Top Flap */}
                <path
                  d="M0 16 L440 16 L244 173 Q220 192 196 173 L0 16 Z"
                  fill="#1e3a5f"
                  opacity="0.1"
                />

                {/* Sculpted Top Flap with Graceful Rounded V-Tip */}
                <path
                  d="M0 12 Q0 0 12 0 L428 0 Q440 0 440 12 L440 14 L244 166 Q220 185 196 166 L0 14 Z"
                  fill="url(#env-top-flap)"
                />

                {/* Double Gold Foil V-Trim on Front Flap */}
                <path
                  d="M14 10 L199 156 Q220 172 241 156 L426 10"
                  fill="none"
                  stroke="url(#env-flap-gold)"
                  strokeWidth="1.45"
                  opacity="0.92"
                />
                <path
                  d="M28 10 L203 148 Q220 161 237 148 L412 10"
                  fill="none"
                  stroke="#dfbe73"
                  strokeWidth="0.7"
                  opacity="0.65"
                />
              </svg>
            </div>

            {/* Back Face of Top Flap — Powder-Blue Botanical Silk Lining */}
            <div
              className="absolute inset-0"
              style={{
                transform: "rotateX(180deg)",
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
              }}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 440 190"
                className="h-full w-full overflow-visible"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="env-liner-back" x1="50%" y1="0%" x2="50%" y2="100%">
                    <stop offset="0%" stopColor="#cbe4fb" />
                    <stop offset="60%" stopColor="#e1f0fe" />
                    <stop offset="100%" stopColor="#f3f9ff" />
                  </linearGradient>
                  <pattern
                    id="silk-botanical-liner-flap"
                    width="64"
                    height="64"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M32 6 C36 16, 46 22, 56 26 C46 30, 36 36, 32 46 C28 36, 18 30, 8 26 C18 22, 28 16, 32 6 Z"
                      fill="none"
                      stroke="#c9a55c"
                      strokeWidth="0.7"
                      opacity="0.45"
                    />
                    <circle cx="32" cy="26" r="2.2" fill="#d8b66c" opacity="0.45" />
                  </pattern>
                  <clipPath id="env-liner-clip">
                    <path d="M12 12 L428 12 L240 160 Q220 175 200 160 Z" />
                  </clipPath>
                </defs>
                <path
                  d="M0 12 Q0 0 12 0 L428 0 Q440 0 440 12 L440 14 L244 166 Q220 185 196 166 L0 14 Z"
                  fill="#faf5eb"
                  stroke="#d9be83"
                  strokeWidth="1.2"
                />
                <g clipPath="url(#env-liner-clip)">
                  <rect width="440" height="190" fill="url(#env-liner-back)" />
                  <rect width="440" height="190" fill="url(#silk-botanical-liner-flap)" opacity="0.75" />
                </g>
                <path
                  d="M14 12 L200 158 Q220 173 240 158 L426 12"
                  fill="none"
                  stroke="#d6b56d"
                  strokeWidth="1"
                  opacity="0.85"
                />
              </svg>
            </div>
          </div>

          {/* LAYER 5: Sculpted 3D Champagne-Gold Round "Mở" Wax Seal Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleOpenEnvelope();
            }}
            aria-label="Mở thiệp"
            className={`group absolute left-1/2 top-[56%] z-50 flex h-[78px] w-[78px] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full transition-[transform,opacity] duration-150 ease-out focus:outline-none sm:h-[86px] sm:w-[86px] ${
              isFlapOpen
                ? "pointer-events-none scale-90 opacity-0"
                : "scale-100 opacity-100 hover:scale-108 active:scale-92"
            }`}
            style={{
              background:
                "radial-gradient(circle at 32% 28%, #f8e5b2 0%, #dfc073 36%, #be9440 74%, #9c752b 100%)",
              boxShadow:
                "0 10px 26px rgba(26, 52, 86, 0.34), 0 0 0 6px rgba(235, 204, 134, 0.24), 0 3px 8px rgba(154, 114, 38, 0.45), inset 0 2px 4px rgba(255, 250, 232, 0.85), inset 0 -3px 6px rgba(116, 82, 22, 0.52)",
              willChange: "transform, opacity",
            }}
          >
            {/* Subtle Pulsing Halo inviting click */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-2 rounded-full border border-[#e3c274]/55 animate-pulse"
            />
            {/* Embossed Outer Organic Wax Rim */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-[5px] rounded-full border border-[#fff2cb]/75"
              style={{
                boxShadow:
                  "inset 0 2px 5px rgba(122, 87, 25, 0.36), 0 1px 2px rgba(255, 248, 224, 0.7)",
              }}
            />
            {/* Inner Stamped Wax Medallion */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-[10px] rounded-full border border-[#9d7428]/45"
              style={{
                background:
                  "radial-gradient(circle at 35% 30%, #f1d893 0%, #d2ab58 58%, #b38837 100%)",
              }}
            />
            {/* Subtle Animated Metallic Sheen */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
            >
              <span
                className="block h-full w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent"
                style={{ animation: "sealSheen 4.4s ease-in-out infinite" }}
              />
            </span>
            {/* Clean "Mở" Label */}
            <span className="relative font-serif text-xl font-bold tracking-wider text-[#56390a] drop-shadow-[0_1px_0_rgba(255,244,209,0.8)] sm:text-[22px]">
              Mở
            </span>
          </button>
        </div>

        {/* Subtle status cue shown ONLY during the brief moment WebGL paints its first frame after opening */}
        <div
          aria-live="polite"
          className={`mt-7 flex items-center gap-2 rounded-full border border-[#d9be83]/55 bg-white/75 px-4 py-1.5 text-xs font-medium tracking-wide text-[#5c4824] shadow-sm transition-opacity duration-300 ${
            animFinished && !canvasReady && !isExiting ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#c9a04c]" />
          <span>Đang mở không gian 3D...</span>
        </div>
      </div>
    </div>
  );
}
