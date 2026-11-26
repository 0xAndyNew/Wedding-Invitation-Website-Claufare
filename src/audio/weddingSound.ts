"use client";

let audioCtx: AudioContext | null = null;
let ambientTimer: number | null = null;
let noteIndex = 0;
let currentTrackIndex = 0;

interface WeddingTrack {
  name: string;
  intervalMs: number;
  notesHz: number[];
}

const WEDDING_TRACKS: WeddingTrack[] = [
  {
    name: "Dạ Khúc Pha Lê (Romantic Arpeggio)",
    intervalMs: 680,
    // Fmaj7 - Cmaj7 - Dm9 - Bbmaj7
    notesHz: [
      349.23, 440.0, 523.25, 659.25,
      261.63, 329.63, 392.0, 493.88,
      293.66, 349.23, 440.0, 523.25,
      233.08, 293.66, 349.23, 440.0,
    ],
  },
  {
    name: "Khúc Hôn Lễ (Canon in D)",
    intervalMs: 620,
    // D - A - Bm - F#m - G - D - G - A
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
  {
    name: "Trăm Năm Viên Mãn (Pastel Waltz)",
    intervalMs: 720,
    // Cmaj9 - Am7 - Fmaj7 - G6
    notesHz: [
      523.25, 659.25, 783.99, 987.77,
      440.0, 523.25, 659.25, 783.99,
      349.23, 440.0, 523.25, 659.25,
      392.0, 493.88, 587.33, 659.25,
    ],
  },
];

export function getCurrentTrackName(): string {
  return WEDDING_TRACKS[currentTrackIndex % WEDDING_TRACKS.length].name;
}

export function playPianoFlourish(enabled: boolean) {
  if (!enabled) return;
  const flourish = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
  flourish.forEach((hz, idx) => {
    window.setTimeout(() => playSoftTone(hz, 1.35, 0.046), idx * 70);
  });
}

export function cycleWeddingTrack(): string {
  currentTrackIndex = (currentTrackIndex + 1) % WEDDING_TRACKS.length;
  noteIndex = 0;
  if (ambientTimer !== null) {
    window.clearInterval(ambientTimer);
    ambientTimer = null;
  }
  syncAmbientMusic(true);
  return getCurrentTrackName();
}

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

export function syncAmbientMusic(shouldPlay: boolean) {
  if (!shouldPlay) {
    if (ambientTimer !== null) {
      window.clearInterval(ambientTimer);
      ambientTimer = null;
    }
    return;
  }

  getCtx();
  if (ambientTimer !== null) return;

  const track = WEDDING_TRACKS[currentTrackIndex % WEDDING_TRACKS.length];
  playSoftTone(track.notesHz[noteIndex % track.notesHz.length], 2.1, 0.032);
  noteIndex += 1;

  ambientTimer = window.setInterval(() => {
    const activeTrack = WEDDING_TRACKS[currentTrackIndex % WEDDING_TRACKS.length];
    const hz = activeTrack.notesHz[noteIndex % activeTrack.notesHz.length];
    playSoftTone(hz, 2.2, 0.03);
    noteIndex += 1;
  }, track.intervalMs);
}
