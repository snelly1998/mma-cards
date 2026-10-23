// Fight sounds, synthesized with Web Audio (no audio files): the bell, the ten-second clapper, impacts, and an 8-bit crowd.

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
  // The crowd is a running loop rather than one-off sounds, so it has to be switched off and back on explicitly.
  if (m) silenceCrowd();
  else if (crowdWanted) startCrowd();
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

/**
 * Air rushing past: noise through a resonant band-pass that sweeps up and back down, swelling in and fading out
 * (no sharp attack, so it never reads as a hit).
 */
function swoosh(c: AudioContext, at: number, dur: number, gain: number, low: number, high: number) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, dur);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 2.5;
  const peak = at + dur * 0.45;
  f.frequency.setValueAtTime(low, at);
  f.frequency.exponentialRampToValueAtTime(high, peak);
  f.frequency.exponentialRampToValueAtTime(low * 0.8, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, peak);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(at);
  src.stop(at + dur + 0.02);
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

export type Impact = "hit" | "crit" | "block" | "parry" | "whiff" | "fall" | "slam";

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
      // Two layers a beat apart: the swing's body and the thinner air trailing it.
      swoosh(c, at, 0.32, 0.5, 300, 1400);
      swoosh(c, at + 0.04, 0.26, 0.2, 900, 3200);
      break;
    case "fall":
      thump(c, at, 90, 32, 0.45, 1);
      noise(c, at, 0.25, 0.5, "lowpass", 500);
      break;
    case "slam":
      // A body driven into the mat: the whoosh down, a big boom, the canvas slapping, and the cage rattling after.
      swoosh(c, at - 0.18, 0.2, 0.25, 250, 900);
      thump(c, at, 120, 28, 0.6, 1);
      thump(c, at + 0.015, 65, 30, 0.4, 0.6);
      noise(c, at, 0.09, 0.8, "bandpass", 900, 0.8);
      noise(c, at, 0.35, 0.55, "lowpass", 350);
      noise(c, at + 0.05, 0.5, 0.12, "bandpass", 3200, 8); // the fence shaking
      break;
  }
}

/** A limb giving way in a submission: a sharp snap, a couple of splintering cracks, and a sickening crunch. */
export function playSnap(delayMs = 0) {
  const c = ac();
  if (!c) return;
  const at = c.currentTime + delayMs / 1000;
  noise(c, at, 0.025, 0.9, "highpass", 2500);
  thump(c, at, 700, 180, 0.05, 0.4);
  noise(c, at + 0.035, 0.02, 0.6, "bandpass", 4200, 3);
  noise(c, at + 0.06, 0.018, 0.45, "bandpass", 3000, 3);
  noise(c, at + 0.02, 0.16, 0.5, "bandpass", 700, 1.5);
  thump(c, at + 0.01, 160, 60, 0.15, 0.5);
}

// ---------- The crowd ----------
//
// Retro, like the stands in an 8-bit sports game: built the way an NES sound chip would make it. The murmur is the
// noise channel (a 15-bit shift register clocked slowly, so it crunches rather than hisses) with its 4-bit volume
// wandering up and down; claps are short blips of fast noise with a stepped decay; whistles are pulse waves that slide
// in 60 Hz steps. The more worked up the stands are, the louder the murmur and the more clapping and whistling. A
// knockdown sets off a cheer: the noise jumps up in pitch and swells, with a burst of applause and a round of whistles.

/** Crowd noise (the murmur, the cheer and the boos) is switched off for now: it doesn't sound right yet. */
const CROWD_SOUNDS = false;

/** The fight screen wants a crowd (survives muting, so unmuting brings it back). */
let crowdWanted = false;

let crowd: {
  sources: AudioScheduledSourceNode[];
  bus: GainNode;
  bed: AudioBufferSourceNode;
  murmur: GainNode;
  timer: number;
  /** When the murmur's next volume step, the next clap and the next whistle are due (AudioContext time). */
  nextStep: number;
  nextClap: number;
  nextWhistle: number;
} | null = null;

const CROWD_LEVEL = 0.5;
/** How worked up the crowd is (0 settled … 3 on their feet): louder, busier and whistlier the more it is. */
let excitement = 0;
const crowdLevel = () => CROWD_LEVEL * (1 + 0.2 * excitement);
/** Claps and whistles a second from the stands at each level of excitement. */
const CLAPS = [0.4, 1.5, 4, 9];
const WHISTLES = [0.03, 0.08, 0.2, 0.4];
const MURMUR = 0.1;

/** Set the crowd's mood; the murmur swells or settles over a second or so. */
export function setCrowdExcitement(level: number) {
  excitement = level;
  if (!crowd || !ctx) return;
  crowd.bus.gain.setTargetAtTime(crowdLevel(), ctx.currentTime, 0.6);
  // Busier stands chatter a little higher.
  crowd.bed.playbackRate.setValueAtTime(1 + 0.08 * excitement, ctx.currentTime);
}

/** One NES video frame: pitch and volume changes land on these, never smoothly in between. */
const FRAME = 1 / 60;
/** The 4-bit volume register: 16 levels. */
const vol = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 15) / 15;
const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
/** Seconds until the next of a random stream of events happening `rate` times a second. */
const wait = (rate: number) => -Math.log(1 - Math.random()) / rate;

/** The noise channel: a 15-bit linear-feedback shift register clocked `rate` times a second, output as ±1. */
function lfsr(c: BaseAudioContext, seconds: number, rate: number, env?: (t: number) => number): AudioBuffer {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  const hold = c.sampleRate / rate;
  let reg = 1;
  let phase = hold;
  for (let i = 0; i < d.length; i++) {
    if (++phase >= hold) {
      phase -= hold;
      const bit = (reg ^ (reg >> 1)) & 1;
      reg = (reg >> 1) | (bit << 14);
    }
    d[i] = (reg & 1 ? 1 : -1) * (env ? env(i / c.sampleRate) : 1);
  }
  return buf;
}

let clapBufs: AudioBuffer[] = [];
/** A few claps, from low and dull to bright: a blip of noise whose volume drops a step every 12 ms. */
function clapBuffers(c: BaseAudioContext): AudioBuffer[] {
  if (!clapBufs.length || clapBufs[0].sampleRate !== c.sampleRate)
    clapBufs = [9000, 13000, 18000, 24000].map((rate) => lfsr(c, 0.07, rate, (t) => vol(Math.exp(-Math.floor(t / 0.012) * 0.75))));
  return clapBufs;
}

let noiseLoop: AudioBuffer | null = null;
/** Slow, crunchy noise: the murmur and the cheer. */
function murmurBuffer(c: BaseAudioContext): AudioBuffer {
  if (!noiseLoop || noiseLoop.sampleRate !== c.sampleRate) noiseLoop = lfsr(c, 3, 3200);
  return noiseLoop;
}

let pulseWave: PeriodicWave | null = null;
/** The pulse channels' 25% duty cycle: thinner and reedier than a square. */
function pulse(c: AudioContext): PeriodicWave {
  if (pulseWave) return pulseWave;
  const n = 32;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  for (let k = 1; k < n; k++) {
    real[k] = Math.sin(2 * Math.PI * k * 0.25) / (Math.PI * k);
    imag[k] = (1 - Math.cos(2 * Math.PI * k * 0.25)) / (Math.PI * k);
  }
  pulseWave = c.createPeriodicWave(real, imag);
  return pulseWave;
}

const pan = (c: AudioContext, dest: AudioNode) => {
  const p = c.createStereoPanner();
  p.pan.value = Math.random() * 1.4 - 0.7;
  p.connect(dest);
  return p;
};

/** One clap from somewhere in the stands. */
function clap(c: AudioContext, dest: AudioNode, at: number, gain: number) {
  const src = c.createBufferSource();
  src.buffer = pick(clapBuffers(c));
  src.playbackRate.value = 0.9 + Math.random() * 0.2;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(g).connect(pan(c, dest));
  src.start(at);
}

/** Whistle shapes: pitch (Hz, 0 for a breath) `t` seconds in, for a whistler whose natural note is `f`. */
const SHAPES: { dur: number; pitch: (t: number, f: number) => number }[] = [
  // The wolf whistle: "whee-wheeoo".
  { dur: 0.62, pitch: (t, f) => (t < 0.18 ? f * (1 + t * 4) : t < 0.26 ? 0 : t < 0.38 ? f * (0.9 + (t - 0.26) * 8) : f * (1.86 - (t - 0.38) * 3.5)) },
  // A long two-finger blast, warbling a frame at a time.
  { dur: 0.5, pitch: (t, f) => f * 1.3 * (1 + t * 0.15) * (Math.floor(t / FRAME / 2) % 2 ? 1.02 : 0.98) },
  // Rising "wheee!"
  { dur: 0.36, pitch: (t, f) => f * (1 + t * 2.8) },
  // Tweet-tweet.
  { dur: 0.3, pitch: (t, f) => (t < 0.1 ? f * 1.5 : t < 0.18 ? 0 : f * 1.6) },
];

/** One whistle from somewhere in the stands, stepping through its pitches a frame at a time. */
function whistle(c: AudioContext, dest: AudioNode, at: number, gain: number) {
  const { dur, pitch } = pick(SHAPES);
  const f = 1100 + Math.random() * 450;
  const o = c.createOscillator();
  o.setPeriodicWave(pulse(c));
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  for (let t = 0; t < dur; t += FRAME) {
    const p = pitch(t, f);
    if (p) o.frequency.setValueAtTime(p, at + t);
    g.gain.setValueAtTime(p ? gain * vol(1 - (0.5 * t) / dur) : 0, at + t);
  }
  g.gain.setValueAtTime(0, at + dur);
  o.connect(g).connect(pan(c, dest));
  o.start(at);
  o.stop(at + dur + 0.05);
}

/** Keep the murmur's volume steps, the claps and the whistles lined up half a second ahead. */
function crowdTick() {
  if (!crowd || !ctx) return;
  const c = ctx;
  const ahead = c.currentTime + 0.5;
  while (crowd.nextStep < ahead) {
    const t = Math.max(crowd.nextStep, c.currentTime);
    crowd.murmur.gain.setValueAtTime(MURMUR * vol((0.35 + 0.17 * excitement) * (0.65 + 0.35 * Math.random())), t);
    crowd.nextStep = t + FRAME * (4 + Math.floor(Math.random() * 8));
  }
  while (crowd.nextClap < ahead) {
    const t = Math.max(crowd.nextClap, c.currentTime);
    clap(c, crowd.bus, t, 0.1 + Math.random() * 0.1);
    crowd.nextClap = t + wait(CLAPS[excitement] ?? CLAPS[0]);
  }
  while (crowd.nextWhistle < ahead) {
    const t = Math.max(crowd.nextWhistle, c.currentTime);
    if (t > c.currentTime + 0.01) whistle(c, crowd.bus, t, 0.035);
    crowd.nextWhistle = t + wait(WHISTLES[excitement] ?? WHISTLES[0]);
  }
}

export function startCrowd() {
  if (!CROWD_SOUNDS) return;
  crowdWanted = true;
  const c = ac();
  if (!c || crowd) return;
  const bus = c.createGain();
  bus.gain.setValueAtTime(0.0001, c.currentTime);
  bus.gain.exponentialRampToValueAtTime(crowdLevel(), c.currentTime + 2);
  bus.connect(c.destination);
  const bed = c.createBufferSource();
  bed.buffer = murmurBuffer(c);
  bed.loop = true;
  bed.playbackRate.value = 1 + 0.08 * excitement;
  // Take the very top off so it sits back behind the fight.
  const tone = c.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 2600;
  const murmur = c.createGain();
  murmur.gain.value = 0;
  bed.connect(tone).connect(murmur).connect(bus);
  bed.start();
  const now = c.currentTime;
  crowd = {
    sources: [bed],
    bus,
    bed,
    murmur,
    timer: window.setInterval(crowdTick, 100),
    nextStep: now,
    nextClap: now + wait(CLAPS[excitement] ?? CLAPS[0]),
    nextWhistle: now + 1 + wait(WHISTLES[excitement] ?? WHISTLES[0]),
  };
  crowdTick();
}

/** Leaving the fight: fade the crowd out and forget it. */
export function stopCrowd() {
  crowdWanted = false;
  silenceCrowd();
}

function silenceCrowd() {
  if (!crowd || !ctx) return;
  const { sources, bus, timer } = crowd;
  crowd = null;
  window.clearInterval(timer);
  const t = ctx.currentTime;
  // Hold the level wherever the fade-in has got to (reading `.value` mid-ramp isn't reliable), then fade from there.
  if (bus.gain.cancelAndHoldAtTime) bus.gain.cancelAndHoldAtTime(t);
  else {
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(crowdLevel(), t);
  }
  bus.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  for (const s of sources) s.stop(t + 0.7);
  // Claps and whistles already lined up just play out into the faded bus.
  window.setTimeout(() => bus.disconnect(), 1500);
}

/** The place erupts: the noise leaps up in pitch and swells into a cheer, with applause and whistles on top. */
export function playRoar(delayMs = 0) {
  if (!CROWD_SOUNDS) return;
  const c = ac();
  if (!c) return;
  const at = c.currentTime + delayMs / 1000;
  let dest: AudioNode = crowd?.bus ?? c.destination;
  if (!crowd) {
    const g = c.createGain();
    g.gain.value = CROWD_LEVEL;
    g.connect(c.destination);
    dest = g;
  }
  // The cheer: stepped up fast, held, then let down a notch at a time as the pitch sinks back.
  const dur = 2.8;
  const src = c.createBufferSource();
  src.buffer = murmurBuffer(c);
  src.loop = true;
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  for (let t = 0; t < dur; t += FRAME) {
    const level = t < 0.15 ? t / 0.15 : t < 0.8 ? 1 : 1 - (t - 0.8) / (dur - 0.8);
    g.gain.setValueAtTime(0.2 * vol(level), at + t);
    src.playbackRate.setValueAtTime(1.2 + 0.6 * Math.min(1, t / 0.3) - 0.5 * Math.max(0, (t - 0.8) / (dur - 0.8)), at + t);
  }
  g.gain.setValueAtTime(0, at + dur);
  src.connect(g).connect(dest);
  src.start(at);
  src.stop(at + dur + 0.05);
  // Applause: thick at first, thinning out over a few seconds.
  for (let t = 0.1; t < 3.2; t += 0.015 + Math.random() * 0.02 + (t / 3.2) * 0.06) clap(c, dest, at + t, 0.1 + Math.random() * 0.1);
  // A round of whistles.
  for (let i = 0; i < 4; i++) whistle(c, dest, at + 0.2 + Math.random() * 1.4, 0.045);
}

/**
 * Sounds for a resolved turn, lined up with the board's replay: attack `i` animates at `moveMs + i * gapMs`.
 * Returns when the replay ends (ms from now), so callers can schedule what comes after (bells, the stats sheet).
 */
export function playTurn(events: GameEvent[], moveMs: number, gapMs: number): number {
  let i = 0;
  let last = moveMs;
  // Both went for the takedown (or the tie-up) at once: one crack as they run into each other, nobody hits the mat.
  const clash = events.some((e) => e.type === "stalemate" && e.what === "takedown");
  let clashAt: number | null = null;
  for (const e of events) {
    switch (e.type) {
      case "attackLanded": {
        last = moveMs + i++ * gapMs + 100;
        const card = getCard(e.card) as AttackCard;
        if (clash && (card.target === "takedown" || card.target === "trip" || card.target === "clinch")) {
          if (clashAt === null) playImpact("crit", (clashAt = last + 100));
          break;
        }
        // Takedowns and trips hit the mat; tying up in the clinch is a dull thud, not a punch.
        const slam = card.target === "takedown" || card.target === "trip";
        playImpact(slam ? "slam" : card.target === "clinch" ? "block" : e.crit ? "crit" : "hit", slam ? last + 150 : last);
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
        if (e.knockdown) {
          playImpact("fall", last + 180);
          playRoar(last + 220);
        }
        break;
    }
  }
  return moveMs + i * gapMs;
}

/** The crowd booing: a few low square waves sagging downward in frame steps, with a slow wobble and a crunch of noise. */
export function playBoo(delayMs = 0) {
  if (!CROWD_SOUNDS) return;
  const c = ac();
  if (!c) return;
  const at = c.currentTime + delayMs / 1000;
  const dur = 2;
  const out = c.createGain();
  out.gain.value = CROWD_LEVEL;
  // Round off the squares a little so it reads as "ooo" rather than a buzzer.
  const oo = c.createBiquadFilter();
  oo.type = "lowpass";
  oo.frequency.value = 900;
  oo.connect(out).connect(c.destination);
  const level = (t: number) => vol(t < 0.2 ? t / 0.2 : t < dur - 0.6 ? 1 : (dur - t) / 0.6);
  for (const base of [98, 110, 131]) {
    const o = c.createOscillator();
    o.type = "square";
    const g = c.createGain();
    for (let t = 0; t < dur; t += FRAME) {
      o.frequency.setValueAtTime(base * (1.05 - 0.15 * (t / dur)) * (Math.floor(t / FRAME / 4) % 2 ? 1.015 : 0.985), at + t);
      g.gain.setValueAtTime(0.09 * level(t), at + t);
    }
    g.gain.setValueAtTime(0, at + dur);
    o.connect(g).connect(oo);
    o.start(at);
    o.stop(at + dur + 0.05);
  }
  const src = c.createBufferSource();
  src.buffer = murmurBuffer(c);
  src.playbackRate.value = 0.6;
  const g = c.createGain();
  for (let t = 0; t < dur; t += FRAME) g.gain.setValueAtTime(0.05 * level(t), at + t);
  g.gain.setValueAtTime(0, at + dur);
  src.connect(g).connect(oo);
  src.start(at);
  src.stop(at + dur + 0.05);
}
