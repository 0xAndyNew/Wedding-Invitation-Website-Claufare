import { create } from "zustand";
import { DEFAULT_WEDDING_SITE_DATA, INITIAL_WISHES, STATIONS } from "@/data/weddingData";
import type { GuestWish, HotspotKind, StationId, WeddingSiteData } from "@/types/wedding";

export interface ActiveModalState {
  kind: HotspotKind;
  dishId?: number;
  tableName?: string;
  milestoneId?: string;
  qrSide?: "groom" | "bride";
}

/**
 * High-frequency mutable camera & navigation state read at 60-144Hz inside R3F `useFrame`
 * and polled via lightweight DOM refs by HUD (ZERO React re-renders during movement!).
 */
export const liveTourState = {
  progress: 0.02,
  targetProgress: 0.02,
  pointerX: 0,
  pointerY: 0,
  yawOffset: 0,
  targetYawOffset: 0,
  pitchOffset: 0,
  targetPitchOffset: 0,
  isDraggingLook: false,

  // Free-roam 3D walk/dolly state (pure world orientation — zero whiplash!)
  freeRoamActive: false,
  freeTargetPos: [0, 0.95, 61.5] as [number, number, number],
  freeBaseTheta: Math.PI, // Looking toward -Z
  freeBasePhi: Math.PI / 2,

  // Smooth object focus state on click
  manualFocusActive: false,
  focusCamPos: [0, 2.35, 42.0] as [number, number, number],
  focusLookAt: [0, 2.2, 36.0] as [number, number, number],
};

export function resetCameraLookAngle() {
  liveTourState.yawOffset = 0;
  liveTourState.targetYawOffset = 0;
  liveTourState.pitchOffset = 0;
  liveTourState.targetPitchOffset = 0;
  liveTourState.manualFocusActive = false;
  if (liveTourState.freeRoamActive) {
    liveTourState.freeBaseTheta = Math.PI;
    liveTourState.freeBasePhi = Math.PI / 2;
    liveTourState.freeTargetPos[0] = 0;
    // Within main journey span, snap cleanly back onto the center-axis spline rail (x = 0)
    if (liveTourState.freeTargetPos[2] <= 63.0 && liveTourState.freeTargetPos[2] >= -30.0) {
      const railP = Math.max(0, Math.min(1, (61.5 - liveTourState.freeTargetPos[2]) / 89.3));
      liveTourState.progress = railP;
      liveTourState.targetProgress = railP;
      liveTourState.freeRoamActive = false;
    }
  }
}

export function stationFromProgress(p: number): StationId {
  if (liveTourState.freeRoamActive && liveTourState.freeTargetPos[2] > 64.5) return "courtyard";
  if (p <= 0.01 && liveTourState.targetProgress <= 0.01) return "courtyard";
  if (p < 0.16) return "garden";
  if (p < 0.33) return "entrance";
  if (p < 0.63) return "banquet";
  if (p < 0.86) return "aisle";
  return "stage";
}

/**
 * Synchronously detects optimal quality tier before the first 3D render pass
 * so mobile/tablet devices never build "high" geometries and rebuild "balanced" on mount.
 */
export function detectInitialQualityTier(): "high" | "balanced" {
  if (typeof window === "undefined") return "high";
  const isSmallOrTouch =
    window.innerWidth < 1024 ||
    (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches);
  const nav = typeof navigator !== "undefined" ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const lowHardware =
    (nav?.hardwareConcurrency !== undefined && nav.hardwareConcurrency <= 4) ||
    (nav?.deviceMemory !== undefined && nav.deviceMemory <= 4);
  return isSmallOrTouch || lowHardware ? "balanced" : "high";
}

/**
 * Synchronously computes stable initial WebGL Device Pixel Ratio (DPR) for the current device.
 */
export function detectInitialDpr(): number {
  if (typeof window === "undefined") return 1;
  const tier = detectInitialQualityTier();
  const rawDpr = window.devicePixelRatio || 1;
  if (tier === "balanced") {
    return window.innerWidth < 768 ? Math.min(1.25, rawDpr) : Math.min(1.35, rawDpr);
  }
  return Math.min(1.75, rawDpr);
}

interface WeddingStore {
  hasEntered: boolean;
  worldLoadRequested: boolean;
  canvasReady: boolean;
  tourMode: "playing" | "paused" | "focusing";
  activeStation: StationId;
  wireframeMode: boolean;
  nightMode: boolean;
  soundEnabled: boolean;
  activeModal: ActiveModalState | null;
  hoveredLabel: string | null;
  sparkleBurstCount: number;
  qualityTier: "high" | "balanced";
  siteData: WeddingSiteData;
  wishes: GuestWish[];

  hydrateSiteData: (data: WeddingSiteData) => void;
  requestWorldLoad: () => void;
  setCanvasReady: (ready: boolean) => void;
  enterWedding: () => void;
  togglePlayPause: () => void;
  setTourPlaying: (playing: boolean) => void;
  scrubToProgress: (progress: number, pauseAuto?: boolean) => void;
  jumpToStation: (stationId: StationId) => void;
  syncActiveStation: (progress: number) => void;
  openHotspotModal: (
    modal: ActiveModalState,
    cameraFocus?: { standPos: [number, number, number]; lookAt: [number, number, number] },
  ) => void;
  closeModal: (resumeTour?: boolean) => void;
  setHoveredLabel: (label: string | null) => void;
  toggleWireframeMode: () => void;
  toggleNightMode: () => void;
  toggleSound: () => void;
  setSoundEnabled: (enabled: boolean) => void;
  triggerSparkleBurst: () => void;
  setQualityTier: (tier: "high" | "balanced") => void;
  addGuestWish: (wish: GuestWish) => void;
}

export const useWeddingStore = create<WeddingStore>((set, get) => ({
  hasEntered: false,
  worldLoadRequested: false,
  canvasReady: false,
  tourMode: "playing",
  activeStation: "garden",
  wireframeMode: false,
  nightMode: false,
  soundEnabled: false,
  activeModal: null,
  hoveredLabel: null,
  sparkleBurstCount: 0,
  qualityTier: detectInitialQualityTier(),
  siteData: DEFAULT_WEDDING_SITE_DATA,
  wishes: INITIAL_WISHES,

  hydrateSiteData: (data) => {
    set({
      siteData: data,
      wishes: data.wishes,
    });
  },

  requestWorldLoad: () => {
    if (get().worldLoadRequested) return;
    set({ worldLoadRequested: true });
  },

  setCanvasReady: (ready) => {
    if (get().canvasReady === ready) return;
    set({ canvasReady: ready });
  },

  enterWedding: () => {
    liveTourState.manualFocusActive = false;
    liveTourState.freeRoamActive = false;
    set({ hasEntered: true, worldLoadRequested: true, tourMode: "playing" });
  },

  togglePlayPause: () => {
    const { tourMode } = get();
    liveTourState.manualFocusActive = false;
    liveTourState.freeRoamActive = false;
    liveTourState.targetYawOffset = 0;
    liveTourState.targetPitchOffset = 0;
    if (tourMode === "playing") {
      set({ tourMode: "paused" });
    } else {
      if (liveTourState.progress >= 0.985) {
        liveTourState.progress = 0.02;
        liveTourState.targetProgress = 0.02;
        set({ activeStation: "garden" });
      }
      set({ activeModal: null, tourMode: "playing" });
    }
  },

  setTourPlaying: (playing) => {
    liveTourState.manualFocusActive = false;
    if (playing) liveTourState.freeRoamActive = false;
    set({ tourMode: playing ? "playing" : "paused" });
  },

  scrubToProgress: (progress, pauseAuto = true) => {
    const clamped = Math.max(0, Math.min(1, progress));
    liveTourState.targetProgress = clamped;
    liveTourState.manualFocusActive = false;
    liveTourState.freeRoamActive = false;
    const station = stationFromProgress(clamped);
    set((state) => ({
      activeStation: station,
      tourMode: pauseAuto ? "paused" : state.tourMode,
    }));
  },

  jumpToStation: (stationId) => {
    const found = STATIONS.find((s) => s.id === stationId);
    if (!found) return;

    if (stationId === "courtyard") {
      liveTourState.freeRoamActive = true;
      liveTourState.manualFocusActive = false;
      liveTourState.freeTargetPos = [0, 0.62, 83.0];
      liveTourState.freeBaseTheta = Math.PI;
      liveTourState.freeBasePhi = Math.PI / 2;
      liveTourState.yawOffset = 0;
      liveTourState.targetYawOffset = 0;
      liveTourState.pitchOffset = 0;
      liveTourState.targetPitchOffset = 0;
      liveTourState.progress = 0;
      liveTourState.targetProgress = 0;
      set({
        activeStation: "courtyard",
        activeModal: null,
        tourMode: "paused",
      });
      return;
    }

    const targetMap: Record<StationId, number> = {
      courtyard: 0.0,
      garden: 0.02,
      entrance: 0.24,
      banquet: 0.48,
      aisle: 0.72,
      stage: 0.98,
    };
    const nextP = targetMap[stationId] ?? found.progress;
    liveTourState.targetProgress = nextP;
    liveTourState.targetYawOffset = 0;
    liveTourState.targetPitchOffset = 0;
    liveTourState.manualFocusActive = false;
    liveTourState.freeRoamActive = false;
    set({
      activeStation: stationId,
      activeModal: null,
      tourMode: "paused",
    });
  },

  syncActiveStation: (progress) => {
    const station = stationFromProgress(progress);
    if (get().activeStation !== station) {
      set({ activeStation: station });
    }
  },

  openHotspotModal: (modal, cameraFocus) => {
    if (typeof document !== "undefined") {
      document.body.style.cursor = "";
    }
    if (cameraFocus) {
      liveTourState.manualFocusActive = true;
      liveTourState.freeRoamActive = false;
      liveTourState.targetYawOffset = 0;
      liveTourState.targetPitchOffset = 0;
      liveTourState.focusCamPos = cameraFocus.standPos;
      liveTourState.focusLookAt = cameraFocus.lookAt;
    }
    set({
      activeModal: modal,
      tourMode: cameraFocus ? "focusing" : "paused",
    });
  },

  closeModal: (resumeTour = false) => {
    if (liveTourState.manualFocusActive) {
      const dx = liveTourState.focusLookAt[0] - liveTourState.focusCamPos[0];
      const dy = liveTourState.focusLookAt[1] - liveTourState.focusCamPos[1];
      const dz = liveTourState.focusLookAt[2] - liveTourState.focusCamPos[2];
      const dist = Math.hypot(dx, dy, dz) || 1;
      const focusPhi = Math.acos(Math.max(-1, Math.min(1, dy / dist)));
      const preservedPitch = Math.max(-0.78, Math.min(1.25, focusPhi - Math.PI / 2));

      liveTourState.freeTargetPos = [...liveTourState.focusCamPos];
      liveTourState.freeBaseTheta = Math.atan2(dx, dz);
      liveTourState.freeBasePhi = Math.PI / 2;
      liveTourState.yawOffset = 0;
      liveTourState.targetYawOffset = 0;
      liveTourState.pitchOffset = preservedPitch;
      liveTourState.targetPitchOffset = preservedPitch;
      liveTourState.freeRoamActive = !resumeTour;
      liveTourState.manualFocusActive = false;
    }
    set({
      activeModal: null,
      tourMode: resumeTour ? "playing" : "paused",
    });
  },

  setHoveredLabel: (label) => {
    if (get().hoveredLabel !== label) {
      set({ hoveredLabel: label });
    }
  },

  toggleWireframeMode: () => set((s) => ({ wireframeMode: !s.wireframeMode })),

  toggleNightMode: () => set((s) => ({ nightMode: !s.nightMode })),

  toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),

  setSoundEnabled: (enabled) => set({ soundEnabled: enabled }),

  triggerSparkleBurst: () => set((s) => ({ sparkleBurstCount: s.sparkleBurstCount + 1 })),

  setQualityTier: (tier) => {
    if (get().qualityTier !== tier) {
      set({ qualityTier: tier });
    }
  },

  addGuestWish: (wish) => set((s) => ({ wishes: [wish, ...s.wishes] })),
}));
