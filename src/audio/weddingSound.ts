"use client";

let audioCtx: AudioContext | null = null;
let ambientTimer: number | null = null;
let noteIndex = 0;

// Gentle romantic harp/piano arpeggio notes (Fmaj7 - Cmaj7 - Dm9 - Bbmaj7)
const ROMANTIC_NOTES_HZ = [
  349.23, 440.0, 523.25, 659.25,
  261.63, 329.63, 392.0, 493.88,
  293.66, 349.23, 440.0, 523.25,
  233.08, 293.66, 349.23, 440.0,
];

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

  playSoftTone(ROMANTIC_NOTES_HZ[noteIndex % ROMANTIC_NOTES_HZ.length], 2.1, 0.032);
  noteIndex += 1;

  ambientTimer = window.setInterval(() => {
    const hz = ROMANTIC_NOTES_HZ[noteIndex % ROMANTIC_NOTES_HZ.length];
    playSoftTone(hz, 2.2, 0.03);
    noteIndex += 1;
  }, 680);
}
