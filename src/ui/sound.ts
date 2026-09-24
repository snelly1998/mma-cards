// Fight sounds, synthesized with Web Audio (no audio files): the bell, the ten-second clapper, and impacts.

import { getCard } from "../engine";
import type { AttackCard, GameEvent } from "../engine";

const MUTE_KEY = "koth-muted";

let ctx: AudioContext | null = null;
let muted = (() => {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
})();

export function isMuted(): boolean {
  return muted;
}

export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(MUTE_KEY, m ? "1" : "0");
  } catch {
    // private mode etc. — muting still works for this visit
  }
}

/** The shared context, created on first use (browsers only allow audio after a click, which every call follows). */
function ac(): AudioContext | null {
  if (muted || typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** A burst of filtered noise with a fast attack and exponential decay. */
function noise(c: AudioContext, at: number, dur: number, gain: number, type: BiquadFilterType, freq: number, q = 1, sweepTo?: number) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, dur);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, at);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, at + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.01, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(at);
  src.stop(at + dur + 0.02);
}

/** A sine that drops in pitch: the body of a thud. */
function thump(c: AudioContext, at: number, from: number, to: number, dur: number, gain: number) {
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** One strike of the ring bell: inharmonic partials with a long ring-out. */
function ding(c: AudioContext, at: number) {
  const base = 830;
  const partials: [number, number, number][] = [
    [1, 0.35, 1.8],
    [2.76, 0.18, 1.2],
    [5.4, 0.09, 0.7],
    [8.93, 0.05, 0.4],
  ];
  for (const [ratio, gain, dur] of partials) {
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.value = base * ratio;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(c.destination);
    o.start(at);
    o.stop(at + dur + 0.05);
  }
  noise(c, at, 0.03, 0.2, "highpass", 3000); // the hammer
}

/** `times` strikes of the bell: one to start a round, three to end one. */
export function playBell(times = 1, delayMs = 0) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + delayMs / 1000;
  for (let i = 0; i < times; i++) ding(c, t0 + i * 0.32);
}

/** The ten-second clapper: wooden sticks clacked together. */
export function playClapper(delayMs = 0) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + delayMs / 1000;
  for (let i = 0; i < 4; i++) {
    const at = t0 + i * 0.16;
    noise(c, at, 0.035, 0.6, "bandpass", 2200, 6);
    thump(c, at, 900, 600, 0.04, 0.15);
  }
}

export type Impact = "hit" | "crit" | "block" | "parry" | "whiff" | "fall";

export function playImpact(kind: Impact, delayMs = 0) {
  const c = ac();
  if (!c) return;
  const at = c.currentTime + delayMs / 1000;
  switch (kind) {
    case "hit":
      thump(c, at, 140, 55, 0.16, 0.6);
      noise(c, at, 0.07, 0.35, "lowpass", 1200);
      break;
    case "crit":
      thump(c, at, 170, 45, 0.24, 0.9);
      noise(c, at, 0.1, 0.55, "lowpass", 2600);
      noise(c, at, 0.04, 0.3, "highpass", 3500); // the crack
      break;
    case "block":
      thump(c, at, 110, 60, 0.12, 0.35);
      noise(c, at, 0.06, 0.2, "lowpass", 450);
      break;
    case "parry":
      noise(c, at, 0.05, 0.45, "bandpass", 1800, 2);
      thump(c, at, 300, 160, 0.06, 0.25);
      break;
    case "whiff":
      noise(c, at, 0.26, 0.18, "bandpass", 450, 1.5, 1600);
      break;
    case "fall":
      thump(c, at, 90, 32, 0.45, 1);
      noise(c, at, 0.25, 0.5, "lowpass", 500);
      break;
  }
}

/**
 * Sounds for a resolved turn, lined up with the board's replay: attack `i` animates at `moveMs + i * gapMs`.
 * Returns when the replay ends (ms from now), so callers can schedule what comes after (bells, the stats sheet).
 */
export function playTurn(events: GameEvent[], moveMs: number, gapMs: number): number {
  let i = 0;
  let last = moveMs;
  for (const e of events) {
    switch (e.type) {
      case "attackLanded": {
        last = moveMs + i++ * gapMs + 100;
        const card = getCard(e.card) as AttackCard;
        // Takedowns and trips hit the mat; tying up in the clinch is a dull thud, not a punch.
        const slam = card.target === "takedown" || card.target === "trip";
        playImpact(slam ? "fall" : card.target === "clinch" ? "block" : e.crit ? "crit" : "hit", slam ? last + 150 : last);
        break;
      }
      case "attackBlocked":
        last = moveMs + i++ * gapMs + 100;
        playImpact("block", last);
        break;
      case "attackParried":
        last = moveMs + i++ * gapMs + 100;
        playImpact(e.mounted ? "block" : "parry", last);
        break;
      case "attackWhiff":
        last = moveMs + i++ * gapMs + 60;
        playImpact("whiff", last);
        break;
      case "attackCancelled":
        i++;
        break;
      case "areaBroken":
        if (e.knockdown) playImpact("fall", last + 180);
        break;
    }
  }
  return moveMs + i * gapMs;
}

/** The crowd booing: a lot of low, wavering "boooo"s through an "oo" formant, with some breath under it. */
export function playBoo(delayMs = 0) {
  const c = ac();
  if (!c) return;
  const at = c.currentTime + delayMs / 1000;
  const dur = 2;
  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, at);
  out.gain.exponentialRampToValueAtTime(0.4, at + 0.35);
  out.gain.setValueAtTime(0.4, at + dur - 0.7);
  out.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  const oo = c.createBiquadFilter();
  oo.type = "lowpass";
  oo.frequency.value = 650;
  oo.Q.value = 4;
  oo.connect(out).connect(c.destination);
  for (let i = 0; i < 10; i++) {
    const o = c.createOscillator();
    o.type = "sawtooth";
    const base = 100 + Math.random() * 100;
    const start = at + Math.random() * 0.2;
    o.frequency.setValueAtTime(base * 1.06, start);
    o.frequency.linearRampToValueAtTime(base * 0.9, at + dur);
    const g = c.createGain();
    g.gain.value = 0.05;
    o.connect(g).connect(oo);
    o.start(start);
    o.stop(at + dur + 0.05);
  }
  noise(c, at, dur, 0.06, "bandpass", 380, 0.7);
}
