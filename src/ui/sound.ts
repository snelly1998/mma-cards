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
      // Two layers a beat apart: the swing's body and the thinner air trailing it.
      swoosh(c, at, 0.32, 0.5, 300, 1400);
      swoosh(c, at + 0.04, 0.26, 0.2, 900, 3200);
      break;
    case "fall":
      thump(c, at, 90, 32, 0.45, 1);
      noise(c, at, 0.25, 0.5, "lowpass", 500);
      break;
  }
}

// ---------- The crowd ----------
//
// Built from voices rather than hiss: each voice is a buzzy tone at a human pitch pushed through three vowel
// formants, "talking" in short syllables with pauses. A couple of dozen of them, spread across the stereo field and
// run through a synthetic arena reverb, blur into murmur. On a knockdown they all jump up in pitch and hold long
// "ohhh / ahhh" yells, with applause and whistles on top.

/** The fight screen wants a crowd (survives muting, so unmuting brings it back). */
let crowdWanted = false;

interface Voice {
  osc: OscillatorNode;
  formants: BiquadFilterNode[];
  gain: GainNode;
  /** Speaking pitch (Hz) and formant scale (higher voices have higher formants). */
  f0: number;
  scale: number;
  /** When this voice's next syllable is due (AudioContext time). */
  next: number;
}

let crowd: { voices: Voice[]; sources: AudioScheduledSourceNode[]; bus: GainNode; room: AudioNode; timer: number } | null = null;
/** The roar window: voices scheduled inside it yell instead of chatter. */
let excitedFrom = 0;
let excitedUntil = 0;

const CROWD_LEVEL = 0.5;
/** How worked up the crowd is (0 settled … 3 on their feet): louder, higher and shoutier the more it is. */
let excitement = 0;
const crowdLevel = () => CROWD_LEVEL * (1 + 0.3 * excitement);

/** Set the crowd's mood; the murmur swells or settles over a second or so. */
export function setCrowdExcitement(level: number) {
  excitement = level;
  if (crowd && ctx) crowd.bus.gain.setTargetAtTime(crowdLevel(), ctx.currentTime, 0.6);
}
const VOICES = 26;
/** F1–F3 (Hz) for a lower voice: a, e, i, o, u, and the neutral "uh". */
const VOWELS: [number, number, number][] = [
  [730, 1090, 2440], [530, 1840, 2480], [300, 2250, 3000], [570, 840, 2410], [320, 870, 2240], [500, 1500, 2500],
];
/** What a roaring crowd holds: "ahh", "ohh", "eh". */
const YELLS = [VOWELS[0], VOWELS[3], VOWELS[1]];
const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];

let arenaImpulse: AudioBuffer | null = null;
/** A big room's reverb tail: stereo noise decaying over a couple of seconds, brighter at the start. */
function arena(c: BaseAudioContext): AudioBuffer {
  if (arenaImpulse && arenaImpulse.sampleRate === c.sampleRate) return arenaImpulse;
  const len = Math.ceil(c.sampleRate * 2.4);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  arenaImpulse = buf;
  return buf;
}

/** Where crowd sounds go: a mostly-wet arena reverb plus a little of the dry sound, into `out`. */
function room(c: AudioContext, out: AudioNode): AudioNode {
  const input = c.createGain();
  const verb = c.createConvolver();
  verb.buffer = arena(c);
  const wet = c.createGain();
  wet.gain.value = 0.55;
  const dry = c.createGain();
  dry.gain.value = 0.45;
  // Far away across the arena: the top end rolls off.
  const tone = c.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 3200;
  input.connect(tone);
  tone.connect(verb).connect(wet).connect(out);
  tone.connect(dry).connect(out);
  return input;
}

function makeVoice(c: AudioContext, dest: AudioNode, sources: AudioScheduledSourceNode[]): Voice {
  const high = Math.random() < 0.35;
  const f0 = high ? 175 + Math.random() * 80 : 90 + Math.random() * 60;
  const osc = c.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.value = f0;
  // A little natural wobble in the pitch.
  const vib = c.createOscillator();
  vib.frequency.value = 4 + Math.random() * 2.5;
  const vibDepth = c.createGain();
  vibDepth.gain.value = f0 * 0.02;
  vib.connect(vibDepth).connect(osc.frequency);
  const gain = c.createGain();
  gain.gain.value = 0;
  const formants = [1, 0.5, 0.2].map((level, k) => {
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = [7, 11, 14][k];
    f.frequency.value = VOWELS[5][k];
    const g = c.createGain();
    g.gain.value = level;
    osc.connect(f).connect(g).connect(gain);
    return f;
  });
  const pan = c.createStereoPanner();
  pan.pan.value = Math.random() * 1.8 - 0.9;
  gain.connect(pan).connect(dest);
  osc.start();
  vib.start();
  sources.push(osc, vib);
  return { osc, formants, gain, f0, scale: high ? 1.17 : 1, next: c.currentTime + Math.random() * 1.5 };
}

/** Line up this voice's next syllable at `t`: chatter normally, a sustained rising yell inside the roar window. */
function speak(v: Voice, t: number) {
  const excited = t >= excitedFrom && t < excitedUntil;
  let dur: number, vowel: [number, number, number], pitch: number, level: number, glide: number, gap: number;
  if (excited) {
    dur = 0.6 + Math.random() * 1.0;
    vowel = pick(YELLS);
    pitch = v.f0 * (1.45 + Math.random() * 0.35);
    level = 0.45 + Math.random() * 0.3;
    glide = 1.12;
    gap = 0.03 + Math.random() * 0.15;
  } else {
    // Now and then someone stops to listen.
    if (Math.random() < 0.12) {
      v.next = t + 0.6 + Math.random() * 2.4;
      return;
    }
    const shout = Math.random() < 0.015 + excitement * 0.03;
    dur = shout ? 0.35 + Math.random() * 0.3 : 0.08 + Math.random() * 0.2;
    vowel = pick(VOWELS);
    pitch = v.f0 * (shout ? 1.35 : 0.92 + Math.random() * 0.2) * (1 + excitement * 0.05);
    level = shout ? 0.9 : (0.2 + Math.random() * 0.2) * (1 + excitement * 0.25);
    glide = shout ? 1.05 : 0.94;
    gap = 0.03 + Math.random() * 0.16;
  }
  v.formants.forEach((f, k) => f.frequency.setTargetAtTime(vowel[k] * v.scale, t, 0.02));
  v.osc.frequency.setTargetAtTime(pitch, t, 0.02);
  v.osc.frequency.setTargetAtTime(pitch * glide, t + dur * 0.4, dur * 0.3);
  v.gain.gain.setTargetAtTime(level, t, 0.018);
  v.gain.gain.setTargetAtTime(0, t + dur, excited ? 0.12 : 0.03);
  v.next = t + dur + gap;
}

/** Keep every voice's syllables lined up half a second ahead. */
function crowdTick() {
  if (!crowd || !ctx) return;
  const now = ctx.currentTime;
  for (const v of crowd.voices) {
    while (v.next < now + 0.5) speak(v, Math.max(v.next, now));
  }
}

export function startCrowd() {
  crowdWanted = true;
  const c = ac();
  if (!c || crowd) return;
  const bus = c.createGain();
  bus.gain.setValueAtTime(0.0001, c.currentTime);
  bus.gain.exponentialRampToValueAtTime(crowdLevel(), c.currentTime + 2);
  bus.connect(c.destination);
  const into = room(c, bus);
  const sources: AudioScheduledSourceNode[] = [];
  const voices = Array.from({ length: VOICES }, () => makeVoice(c, into, sources));
  // A faint rumble under the voices: the room itself, shuffling feet, air handling.
  const bed = c.createBufferSource();
  bed.buffer = noiseBuffer(c, 4);
  bed.loop = true;
  const bedTone = c.createBiquadFilter();
  bedTone.type = "lowpass";
  bedTone.frequency.value = 400;
  const bedLevel = c.createGain();
  bedLevel.gain.value = 0.05;
  bed.connect(bedTone).connect(bedLevel).connect(into);
  bed.start();
  sources.push(bed);
  crowd = { voices, sources, bus, room: into, timer: window.setInterval(crowdTick, 100) };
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
}

/** One clap: a very short, bright burst of noise. */
function clap(c: AudioContext, dest: AudioNode, at: number, gain: number) {
  const src = c.createBufferSource();
  src.buffer = clapBuffer(c);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = 1100 + Math.random() * 1400;
  f.Q.value = 1.2;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.03 + Math.random() * 0.03);
  const pan = c.createStereoPanner();
  pan.pan.value = Math.random() * 1.8 - 0.9;
  src.connect(f).connect(g).connect(pan).connect(dest);
  src.start(at);
  src.stop(at + 0.08);
}

let clapBuf: AudioBuffer | null = null;
function clapBuffer(c: AudioContext): AudioBuffer {
  if (!clapBuf || clapBuf.sampleRate !== c.sampleRate) clapBuf = noiseBuffer(c, 0.08);
  return clapBuf;
}

/** The place erupts: every voice switches to a rising yell, with applause and whistles on top, then settles. */
export function playRoar(delayMs = 0) {
  const c = ac();
  if (!c) return;
  const at = c.currentTime + delayMs / 1000;
  const dest = crowd ? crowd.room : room(c, c.destination);
  if (crowd) {
    excitedFrom = at;
    excitedUntil = at + 2.6;
    // Throw away any chatter already lined up past the moment it happens, so everyone reacts together.
    for (const v of crowd.voices) {
      v.gain.gain.cancelScheduledValues(at);
      v.osc.frequency.cancelScheduledValues(at);
      for (const f of v.formants) f.frequency.cancelScheduledValues(at);
      v.gain.gain.setTargetAtTime(0, at, 0.02);
      if (v.next > at) v.next = at + Math.random() * 0.15;
    }
  }
  // Applause: thick at first, thinning out over a few seconds.
  for (let t = 0.2; t < 3.4; t += 0.012 + (t / 3.4) * 0.05) clap(c, dest, at + t + Math.random() * 0.01, 0.07 + Math.random() * 0.07);
  // Whistles: thin rising-then-falling tones from somewhere in the stands.
  for (let i = 0; i < 3; i++) {
    const t = at + 0.3 + Math.random() * 1.0;
    const f0 = 1900 + Math.random() * 700;
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(f0, t);
    o.frequency.linearRampToValueAtTime(f0 * 1.25, t + 0.18);
    o.frequency.linearRampToValueAtTime(f0 * 1.1, t + 0.55);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.65);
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
        if (e.knockdown) {
          playImpact("fall", last + 180);
          playRoar(last + 220);
        }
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
