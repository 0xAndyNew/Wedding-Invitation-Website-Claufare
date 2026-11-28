"use client";

import { useEffect, useRef, useState } from "react";
import { playCelebrationChime, syncAmbientMusic } from "@/audio/weddingSound";
import { useWeddingStore } from "@/state/useWeddingStore";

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
  const info = useWeddingStore((s) => s.siteData.info);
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

  // Once the card-rise animation finishes AND the first 3D WebGL frame is painted, fade smoothly into the 3D palace
  useEffect(() => {
    if (!animFinished || exitingStartedRef.current) return;
    if (!canvasReady && !forceReady) return;

    exitingStartedRef.current = true;
    setStage("exiting");
    const doneTimer = window.setTimeout(() => {
      enterWedding();
    }, 680);
    timersRef.current.push(doneTimer);
  }, [animFinished, canvasReady, forceReady, enterWedding]);

  if (hasEntered) return null;

  const isSealed = stage === "sealed";
  const isFlapOpen = stage !== "sealed";
  const isCardRising = stage === "card-rise" || stage === "exiting";
  const isExiting = stage === "exiting";

  const handleOpenEnvelope = () => {
    if (!isSealed) return;

    const shouldEnableMusic = soundEnabled || info.musicAutoplay;
    if (shouldEnableMusic && !soundEnabled) {
      setSoundEnabled(true);
    }
    playCelebrationChime(shouldEnableMusic);
    if (shouldEnableMusic) {
      syncAmbientMusic(true);
    }

    setStage("flap-open");

    // Halfway through the 3D flap hinge (~90deg), drop flap behind inner card so the card glides cleanly in front
    timersRef.current.push(
      window.setTimeout(() => {
        setFlapBehindCard(true);
      }, 240),
    );

    // Slide the embossed ivory inner card gracefully up out of the envelope pocket
    timersRef.current.push(
      window.setTimeout(() => {
        setStage("card-rise");
      }, 420),
    );

    // Mark the opening choreography complete; overlay fades immediately if 3D is already ready
    timersRef.current.push(
      window.setTimeout(() => {
        setAnimFinished(true);
      }, 1180),
    );

    // Safety fallback so opening never hangs even if the browser throttles WebGL frames
    timersRef.current.push(
      window.setTimeout(() => {
        setForceReady(true);
      }, 7500),
    );
  };

  return (
    <div
      className={`fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden px-4 transition-all duration-700 ease-out ${
        isExiting ? "pointer-events-none scale-[1.05] opacity-0" : "scale-100 opacity-100"
      }`}
    >
      {/* Dreamy Palace Static Backdrop — masks WebGL cold start completely, softly yields once 3D canvas is ready */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 scale-105 bg-cover bg-center blur-[9px] transition-opacity duration-1000 ${
          canvasReady ? "opacity-28" : "opacity-100"
        }`}
        style={{ backgroundImage: "url('/assets/01-arch-gate-pastel-blue.jpg')" }}
      />

      {/* Luminous Pearl-Ivory & Powder-Blue Atmospheric Silk Veil */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-1000 ${
          canvasReady ? "opacity-78" : "opacity-92"
        }`}
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(255, 253, 248, 0.84) 0%, rgba(232, 244, 255, 0.84) 48%, rgba(196, 224, 250, 0.9) 100%)",
        }}
      />

      {/* Soft Ambient Golden Halo behind Envelope */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute h-[420px] w-[420px] rounded-full transition-all duration-1000 sm:h-[540px] sm:w-[540px] ${
          isCardRising ? "scale-125 opacity-95" : "scale-100 opacity-65"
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
              boxShadow: "0 0 10px rgba(230, 196, 122, 0.6)",
              animation: `moteFloat ${mote.duration} ease-in-out ${mote.delay} infinite`,
            }}
          />
        ))}
      </div>

      {/* Main Envelope Stage */}
      <div className="relative z-10 flex flex-col items-center">
        {/* 3D Perspective Luxury Wedding Envelope */}
        <div
          className="relative w-[min(88vw,430px)] aspect-[1.45/1]"
          style={{
            perspective: "1500px",
            animation: isSealed ? "envelopeFloat 5.6s ease-in-out infinite" : "none",
          }}
        >
          {/* Soft Grounded Shadow under Envelope */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-x-4 -bottom-7 h-12 rounded-full blur-2xl transition-all duration-700 ${
              isCardRising ? "scale-95 opacity-45" : "scale-100 opacity-70"
            }`}
            style={{
              background:
                "radial-gradient(ellipse at center, rgba(26, 56, 94, 0.34) 0%, rgba(186, 152, 86, 0.16) 55%, rgba(26, 56, 94, 0) 78%)",
            }}
          />

          {/* LAYER 1: Envelope Back Body & Powder-Blue Silk Botanical Liner */}
          <div
            className="absolute inset-0 z-10 overflow-hidden rounded-[14px] border border-[#d9be83]/75 shadow-[0_26px_64px_-14px_rgba(24,52,88,0.28),0_10px_24px_-8px_rgba(182,148,80,0.22)]"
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
                boxShadow: "inset 0 10px 26px rgba(30, 62, 102, 0.14)",
              }}
            />
          </div>

          {/* LAYER 2: Clean Embossed Pearl-Ivory Inner Card (slides gracefully up out of the pocket!) */}
          <div
            className="pointer-events-none absolute inset-x-[6.5%] top-[9%] bottom-[8%] z-20 rounded-[10px] border border-[#dfc17e]/85 transition-all duration-[820ms]"
            style={{
              background:
                "linear-gradient(155deg, #fffefb 0%, #fcf8ef 52%, #f6efe0 100%)",
              transform: isCardRising
                ? "translateY(-48%) scale(1.03)"
                : isFlapOpen
                  ? "translateY(-6%) scale(0.99)"
                  : "translateY(2%) scale(0.97)",
              boxShadow: isCardRising
                ? "0 20px 46px -8px rgba(30, 58, 95, 0.24), 0 0 36px rgba(235, 202, 126, 0.45)"
                : "0 6px 16px rgba(30, 58, 95, 0.12)",
              transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            {/* Embossed Double Gold Foil Frame & Minimalist Monogram Crest (Zero event info text) */}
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
              {/* Subtle Laurel Arc Crown above Crest */}
              <path
                d="M150 56 Q190 36 230 56"
                fill="none"
                stroke="#d6b262"
                strokeWidth="1"
                opacity="0.7"
              />
              <circle cx="190" cy="44" r="2.2" fill="#d6b262" opacity="0.85" />
            </svg>

            <div className="relative flex h-full w-full flex-col items-center justify-center">
              <div
                className="flex h-16 w-16 items-center justify-center rounded-full border border-[#d6b262]/70 bg-gradient-to-b from-[#fffdf7] to-[#f4ebd6] shadow-[inset_0_1px_4px_rgba(255,255,255,0.9),0_4px_14px_rgba(196,158,82,0.2)] sm:h-[74px] sm:w-[74px]"
              >
                <span className="font-serif text-xl font-semibold italic tracking-wide text-[#9f7a32] sm:text-2xl">
                  {info.monogram}
                </span>
              </div>
              <div className="mt-3.5 h-px w-20 bg-gradient-to-r from-transparent via-[#d4af60] to-transparent" />
            </div>
          </div>

          {/* LAYER 3: Envelope Front Pocket (Left, Right & Curved Bottom Origami Flaps) */}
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
              <filter id="env-pocket-shadow" x="-10%" y="-10%" width="120%" height="120%">
                <feDropShadow dx="0" dy="-3" stdDeviation="4.5" floodColor="#1e3a5f" floodOpacity="0.13" />
              </filter>
            </defs>

            {/* Left & Right Folded Wings */}
            <polygon points="0,0 220,162 0,304" fill="url(#env-wing-left)" />
            <polygon points="440,0 220,162 440,304" fill="url(#env-wing-right)" />

            {/* Subtle Origami Crease Hairlines */}
            <line x1="0" y1="0" x2="220" y2="162" stroke="#dccbb0" strokeWidth="1" opacity="0.6" />
            <line x1="440" y1="0" x2="220" y2="162" stroke="#dccbb0" strokeWidth="1" opacity="0.6" />

            {/* Bottom Curved V-Pocket Flap */}
            <path
              d="M0 304 L188 150 Q220 124 252 150 L440 304 Z"
              fill="url(#env-bottom-flap)"
              filter="url(#env-pocket-shadow)"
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

          {/* LAYER 4: True 3D Hinged Top Triangular Flap (Front Ivory-Gold + Back Powder-Blue Silk Liner) */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[62%]"
            style={{
              zIndex: flapBehindCard ? 15 : 40,
              transformOrigin: "top center",
              transformStyle: "preserve-3d",
              transform: isFlapOpen ? "rotateX(178deg)" : "rotateX(0deg)",
              transition: "transform 740ms cubic-bezier(0.24, 0.94, 0.34, 1)",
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
                  <filter id="env-top-shadow" x="-10%" y="-10%" width="120%" height="135%">
                    <feDropShadow dx="0" dy="7" stdDeviation="6.5" floodColor="#1e3a5f" floodOpacity="0.18" />
                  </filter>
                </defs>

                {/* Sculpted Top Flap with Graceful Rounded V-Tip */}
                <path
                  d="M0 12 Q0 0 12 0 L428 0 Q440 0 440 12 L440 14 L244 166 Q220 185 196 166 L0 14 Z"
                  fill="url(#env-top-flap)"
                  filter="url(#env-top-shadow)"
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

            {/* Back Face of Top Flap — Powder-Blue Botanical Silk Lining (revealed as flap flips open!) */}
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
            onClick={handleOpenEnvelope}
            aria-label="Mở thiệp"
            className={`group absolute left-1/2 top-[56%] z-50 flex h-[78px] w-[78px] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full transition-all duration-200 focus:outline-none sm:h-[86px] sm:w-[86px] ${
              isFlapOpen
                ? "pointer-events-none scale-115 opacity-0"
                : "scale-100 opacity-100 hover:scale-108 active:scale-95"
            }`}
            style={{
              background:
                "radial-gradient(circle at 32% 28%, #f8e5b2 0%, #dfc073 36%, #be9440 74%, #9c752b 100%)",
              boxShadow:
                "0 10px 26px rgba(26, 52, 86, 0.34), 0 0 0 6px rgba(235, 204, 134, 0.24), 0 3px 8px rgba(154, 114, 38, 0.45), inset 0 2px 4px rgba(255, 250, 232, 0.85), inset 0 -3px 6px rgba(116, 82, 22, 0.52)",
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
      </div>
    </div>
  );
}
