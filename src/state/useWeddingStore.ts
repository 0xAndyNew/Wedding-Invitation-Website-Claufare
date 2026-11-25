import { create } from "zustand";
import { INITIAL_WISHES, STATIONS } from "@/data/weddingData";
import type { GuestWish, HotspotKind, StationId } from "@/types/wedding";

export interface ActiveModalState {
  kind: HotspotKind;
  dishId?: number;
  tableName?: string;
  milestoneId?: string;
  qrSide?: "groom" | "bride";
}

/**
 * High-frequency mutable state read directly inside R3F `useFrame` at 60-120Hz
 * without triggering React component tree re-renders on every animation frame.
 */
export const liveTourState = {
  progress: 0.03,
  targetProgress: 0.03,
  pointerX: 0,
  pointerY: 0,
  yawOffset: 0,
  targetYawOffset: 0,
  pitchOffset: 0,
  targetPitchOffset: 0,
  isDraggingLook: false,
  lastDragTimeMs: 0,
  manualFocusActive: false,
  focusCamPos: [0, 2.0, 25.0] as [number, number, number],
  focusLookAt: [0, 1.6, 20.0] as [number, number, number],
};

export function resetCameraLookAngle() {
  liveTourState.targetYawOffset = 0;
  liveTourState.targetPitchOffset = 0;
}

interface WeddingStore {
  hasEntered: boolean;
  tourMode: "playing" | "paused" | "focusing";
  uiProgress: number;
  activeStation: StationId;
  wireframeMode: boolean;
  soundEnabled: boolean;
  activeModal: ActiveModalState | null;
  hoveredLabel: string | null;
  sparkleBurstCount: number;
  wishes: GuestWish[];

  enterWedding: () => void;
  togglePlayPause: () => void;
  setTourPlaying: (playing: boolean) => void;
  scrubToProgress: (progress: number, pauseAuto?: boolean) => void;
  jumpToStation: (stationId: StationId) => void;
  syncUiProgress: (progress: number) => void;
  openHotspotModal: (
    modal: ActiveModalState,
    cameraFocus?: { standPos: [number, number, number]; lookAt: [number, number, number] },
  ) => void;
  closeModal: (resumeTour?: boolean) => void;
  setHoveredLabel: (label: string | null) => void;
  toggleWireframeMode: () => void;
  toggleSound: () => void;
  triggerSparkleBurst: () => void;
  addGuestWish: (wish: GuestWish) => void;
}

function stationFromProgress(p: number): StationId {
  if (p < 0.24) return "entrance";
  if (p < 0.54) return "banquet";
  if (p < 0.81) return "aisle";
  return "stage";
}

export const useWeddingStore = create<WeddingStore>((set, get) => ({
  hasEntered: false,
  tourMode: "paused",
  uiProgress: 0.03,
  activeStation: "entrance",
  wireframeMode: false,
  soundEnabled: true,
  activeModal: null,
  hoveredLabel: null,
  sparkleBurstCount: 0,
  wishes: INITIAL_WISHES,

  enterWedding: () => {
    liveTourState.manualFocusActive = false;
    set({ hasEntered: true, tourMode: "playing" });
  },

  togglePlayPause: () => {
    const { tourMode, uiProgress } = get();
    liveTourState.manualFocusActive = false;
    if (tourMode === "playing") {
      set({ tourMode: "paused" });
    } else {
      if (uiProgress >= 0.985) {
        liveTourState.progress = 0.02;
        liveTourState.targetProgress = 0.02;
        set({ uiProgress: 0.02, activeStation: "entrance" });
      }
      set({ activeModal: null, tourMode: "playing" });
    }
  },

  setTourPlaying: (playing) => {
    liveTourState.manualFocusActive = false;
    set({ tourMode: playing ? "playing" : "paused" });
  },

  scrubToProgress: (progress, pauseAuto = true) => {
    const clamped = Math.max(0, Math.min(1, progress));
    liveTourState.targetProgress = clamped;
    liveTourState.manualFocusActive = false;
    set((state) => ({
      uiProgress: clamped,
      activeStation: stationFromProgress(clamped),
      tourMode: pauseAuto ? "paused" : state.tourMode,
    }));
  },

  jumpToStation: (stationId) => {
    const found = STATIONS.find((s) => s.id === stationId);
    if (!found) return;
    liveTourState.targetProgress = found.progress;
    liveTourState.targetYawOffset = 0;
    liveTourState.targetPitchOffset = 0;
    liveTourState.manualFocusActive = false;
    set({
      activeStation: stationId,
      uiProgress: found.progress,
      activeModal: null,
      tourMode: "paused",
    });
  },

  syncUiProgress: (progress) => {
    const station = stationFromProgress(progress);
    const prev = get();
    if (Math.abs(prev.uiProgress - progress) > 0.008 || prev.activeStation !== station) {
      set({ uiProgress: progress, activeStation: station });
    }
  },

  openHotspotModal: (modal, cameraFocus) => {
    if (cameraFocus) {
      liveTourState.manualFocusActive = true;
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
    liveTourState.manualFocusActive = false;
    set({
      activeModal: null,
      tourMode: resumeTour ? "playing" : "paused",
    });
  },

  setHoveredLabel: (label) => set({ hoveredLabel: label }),

  toggleWireframeMode: () => set((s) => ({ wireframeMode: !s.wireframeMode })),

  toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),

  triggerSparkleBurst: () => set((s) => ({ sparkleBurstCount: s.sparkleBurstCount + 1 })),

  addGuestWish: (wish) => set((s) => ({ wishes: [wish, ...s.wishes] })),
}));
