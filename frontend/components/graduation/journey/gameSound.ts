"use client";

import { useSyncExternalStore } from "react";
import { GAME_MUSIC_FILE } from "@/lib/graduation/journey-art";

/**
 * Efeitos 8-bit sintetizados no navegador e a música do pack.
 * Preferência de som e música vale só enquanto a página estiver aberta (nada é salvo).
 */
type SoundState = { sound: boolean; music: boolean };

let state: SoundState = { sound: true, music: false };
const listeners = new Set<() => void>();
let audio: AudioContext | null = null;
let musicEl: HTMLAudioElement | null = null;

function emit() {
  for (const listener of listeners) listener();
}

export function useGameSound(): SoundState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

export function toggleSound() {
  state = { ...state, sound: !state.sound };
  emit();
}

export function toggleMusic() {
  state = { ...state, music: !state.music };
  if (!musicEl) {
    musicEl = new Audio(GAME_MUSIC_FILE);
    musicEl.loop = true;
    musicEl.volume = 0.35;
  }
  if (state.music) musicEl.play().catch(() => undefined);
  else musicEl.pause();
  emit();
}

/** Para a música quando a jornada sai da tela. */
export function stopMusic() {
  musicEl?.pause();
  if (state.music) {
    state = { ...state, music: false };
    emit();
  }
}

function tone(freq: number, duration = 0.08, type: OscillatorType = "square", volume = 0.06, delay = 0, slide = 0) {
  if (!state.sound || typeof window === "undefined") return;
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(freq * slide, t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + duration);
  } catch {
    // Navegador sem áudio: o jogo segue mudo.
  }
}

/** Pequena variação de tom para sons repetidos não cansarem. */
const vary = (freq: number) => freq * (1 + (Math.random() - 0.5) * 0.08);

export const sfx = {
  tap: () => tone(vary(660), 0.05),
  step: () => tone(vary(180), 0.03, "triangle", 0.04),
  jump: () => tone(300, 0.12, "square", 0.04, 0, 2.2),
  land: () => tone(vary(120), 0.06, "triangle", 0.06),
  ok: () => [523, 659, 784].forEach((f, i) => tone(f, 0.09, "square", 0.05, i * 0.06)),
  bad: () => {
    tone(150, 0.18, "sawtooth", 0.05);
    tone(110, 0.2, "sawtooth", 0.04, 0.08);
  },
  star: (i: number) => tone(880 + i * 220, 0.12, "square", 0.05),
  coin: () => {
    tone(988, 0.06, "square", 0.05);
    tone(1319, 0.18, "square", 0.05, 0.06);
  },
  clear: () => [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, "square", 0.05, i * 0.09)),
  block: () => tone(220, 0.08, "square", 0.06, 0, 0.6),
  start: () => [262, 330, 392, 523].forEach((f, i) => tone(f, 0.12, "triangle", 0.07, i * 0.08)),
};
