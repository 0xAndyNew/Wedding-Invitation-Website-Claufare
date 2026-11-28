"use client";

import { DEFAULT_MUSIC_TRACKS } from "@/data/weddingData";
import type { MusicTrackItem } from "@/types/wedding";

let audioCtx: AudioContext | null = null;
let ambientTimer: number | null = null;
let htmlAudio: HTMLAudioElement | null = null;
let noteIndex = 0;
let currentTrackIndex = 0;
let isMusicShouldPlay = false;
let configuredVolume = 0.65;
let playlist: MusicTrackItem[] = DEFAULT_MUSIC_TRACKS;

interface SynthPresetSpec {
  intervalMs: number;
  notesHz: number[];
}

const SYNTH_PRESETS: Record<string, SynthPresetSpec> = {
  crystal: {
    intervalMs: 680,
    notesHz: [
      349.23, 440.0, 523.25, 659.25,
      261.63, 329.63, 392.0, 493.88,
      293.66, 349.23, 440.0, 523.25,
      233.08, 293.66, 349.23, 440.0,
    ],
  },
  canon: {
    intervalMs: 620,
    notesHz: [
      587.33, 440.0, 369.99, 587.33,
      554.37, 440.0, 329.63, 554.37,
      493.88, 369.99, 293.66, 493.88,
      440.0, 369.99, 277.18, 440.0,
      392.0, 293.66, 493.88, 392.0,
      369.99, 293.66, 440.0, 369.99,
      392.0, 493.88, 587.33, 493.88,
      440.0, 554.37, 659.25, 554.37,
    ],
  },
  waltz: {
    intervalMs: 720,
    notesHz: [
      523.25, 659.25, 783.99, 987.77,
      440.0, 523.25, 659.25, 783.99,
      349.23, 440.0, 523.25, 659.25,
      392.0, 493.88, 587.33, 659.25,
    ],
  },
};

export function configureWeddingPlaylist(tracks: MusicTrackItem[], volume = 0.65) {
  const active = tracks.filter((t) => t.isActive);
  playlist = active.length > 0 ? active : DEFAULT_MUSIC_TRACKS;
  configuredVolume = Math.max(0.05, Math.min(1, Number(volume || 0.65)));

  const defaultIdx = playlist.findIndex((t) => t.isDefault);
  currentTrackIndex = defaultIdx >= 0 ? defaultIdx : 0;

  if (htmlAudio) {
    htmlAudio.volume = configuredVolume;
  }
}

function getActiveTrack(): MusicTrackItem {
  if (playlist.length === 0) return DEFAULT_MUSIC_TRACKS[0];
  return playlist[currentTrackIndex % playlist.length];
}

export function getCurrentTrackName(): string {
  return getActiveTrack().name;
}

function stopSynthLoop() {
  if (ambientTimer !== null && typeof window !== "undefined") {
    window.clearInterval(ambientTimer);
    ambientTimer = null;
  }
}

function stopHtmlAudio() {
  if (htmlAudio) {
    htmlAudio.pause();
  }
}

export function playPianoFlourish(enabled: boolean) {
  if (!enabled) return;
  const flourish = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
  flourish.forEach((hz, idx) => {
    window.setTimeout(() => playSoftTone(hz, 1.35, 0.046), idx * 70);
  });
}

export function cycleWeddingTrack(): string {
  if (playlist.length > 0) {
    currentTrackIndex = (currentTrackIndex + 1) % playlist.length;
  }
  noteIndex = 0;
  stopSynthLoop();
  if (htmlAudio) {
    htmlAudio.pause();
    htmlAudio.currentTime = 0;
  }
  syncAmbientMusic(true);
  return getCurrentTrackName();
}

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playSoftTone(freq: number, duration = 1.4, gainPeak = 0.045) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const sub = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, now);

  sub.type = "triangle";
  sub.frequency.setValueAtTime(freq * 2, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.18, now);

  osc.connect(gain);
  sub.connect(subGain);
  subGain.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  sub.start(now);
  osc.stop(now + duration + 0.05);
  sub.stop(now + duration + 0.05);
}

export function playClickChime(enabled: boolean) {
  if (!enabled) return;
  playSoftTone(587.33, 0.55, 0.05);
  window.setTimeout(() => playSoftTone(880.0, 0.75, 0.038), 75);
}

export function playCelebrationChime(enabled: boolean) {
  if (!enabled) return;
  const chord = [523.25, 659.25, 783.99, 1046.5];
  chord.forEach((hz, idx) => {
    window.setTimeout(() => playSoftTone(hz, 1.1, 0.048), idx * 90);
  });
}

function startSynthTrack(presetKey: string) {
  getCtx();
  if (ambientTimer !== null) return;

  const spec = SYNTH_PRESETS[presetKey] ?? SYNTH_PRESETS.crystal;
  const peak = 0.045 * configuredVolume;
  playSoftTone(spec.notesHz[noteIndex % spec.notesHz.length], 2.1, peak);
  noteIndex += 1;

  ambientTimer = window.setInterval(() => {
    const active = getActiveTrack();
    const activeSpec = SYNTH_PRESETS[active.synthPreset] ?? SYNTH_PRESETS.crystal;
    const hz = activeSpec.notesHz[noteIndex % activeSpec.notesHz.length];
    playSoftTone(hz, 2.2, 0.042 * configuredVolume);
    noteIndex += 1;
  }, spec.intervalMs);
}

export function syncAmbientMusic(shouldPlay: boolean) {
  isMusicShouldPlay = shouldPlay;
  if (!shouldPlay || typeof window === "undefined") {
    stopSynthLoop();
    stopHtmlAudio();
    return;
  }

  const track = getActiveTrack();

  if (track.kind === "audio" && track.audioUrl.trim() !== "") {
    stopSynthLoop();
    if (!htmlAudio) {
      htmlAudio = new Audio();
      htmlAudio.preload = "auto";
      htmlAudio.onended = () => {
        if (!isMusicShouldPlay) return;
        if (playlist.length > 1) {
          cycleWeddingTrack();
        } else if (htmlAudio) {
          htmlAudio.currentTime = 0;
          htmlAudio.play().catch(() => {});
        }
      };
      htmlAudio.onerror = () => {
        if (isMusicShouldPlay) {
          startSynthTrack("crystal");
        }
      };
    }

    const resolvedTarget = new URL(track.audioUrl, window.location.origin).href;
    if (htmlAudio.src !== resolvedTarget) {
      htmlAudio.src = track.audioUrl;
    }
    htmlAudio.loop = playlist.length <= 1;
    htmlAudio.volume = configuredVolume;
    htmlAudio.play().catch(() => {});
    return;
  }

  stopHtmlAudio();
  startSynthTrack(track.synthPreset || "crystal");
}
