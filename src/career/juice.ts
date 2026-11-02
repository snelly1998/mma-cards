// Steroid cycling: a shady Doc on the Gym tab sells you a cycle, for cash. On it, you train harder (extra training points
// every camp) and you're bigger in the cage (more health). Off it, you crash for a turn or two, and you stay detectable
// for a while: get tested then (or on it) and you're popped. Time it right, clean by fight night, and you'll mostly get
// away with it. Mostly. A turn is one fight or one sat out: two cards, about four months.
//
// Bans follow the UFC's anti-doping rules: a year for a lighter case, two for the standard steroid case, four for a
// second, and a third is for life. CPU fighters cycle too (see the CPU half at the bottom), by the same numbers.

import type { Level } from "./circuit";

export type CycleKind = "light" | "heavy";
export type DocId = "cheap" | "good";

export interface CycleSpec {
  label: string;
  /** Extra training points every camp while you're on it. */
  points: number;
  /** Extra max health in the cage while you're on it. */
  health: number;
  /** Health off for the crash after it, and for how many turns. */
  crash: number;
  crashTurns: number;
  /** A first failed test on it bans you for this many turns. */
  ban: number;
  /** How many of these make your over-35 decline start a year earlier. */
  perYear: number;
  blurb: string;
}

/** Turns on a cycle, either kind. */
export const CYCLE_TURNS = 3;

export const CYCLES: Record<CycleKind, CycleSpec> = {
  light: { label: "Light cycle", points: 1, health: 5, crash: 3, crashTurns: 1, ban: 3, perYear: 2, blurb: "A little something to help you recover. Probably fine." },
  heavy: { label: "Heavy cycle", points: 2, health: 10, crash: 8, crashTurns: 2, ban: 6, perYear: 1, blurb: "The full stack. You'll feel like a god, and look like one on the test." },
};

export interface Doc {
  name: string;
  /** What each cycle costs. */
  price: Record<CycleKind, number>;
  /** Turns you stay detectable after a cycle ends. */
  window: Record<CycleKind, number>;
  blurb: string;
}

export const DOCS: Record<DocId, Doc> = {
  cheap: { name: "Parking Lot Pete", price: { light: 500, heavy: 2_000 }, window: { light: 2, heavy: 4 }, blurb: "Trunk of a Corolla. Cash only. Don't ask what's in it." },
  good: { name: "Dr. Feelgood", price: { light: 5_000, heavy: 20_000 }, window: { light: 1, heavy: 2 }, blurb: "A clinic with no sign on the door. Clears your system fast, and charges for it." },
};

/** Your cycle, while it's on or still in your system: turns left on it, then turns left detectable and crashing. */
export interface Cycle {
  kind: CycleKind;
  doc: DocId;
  /** Turns left on the cycle (0: you're off it). */
  on: number;
  /** Once off: turns left you'd still test positive, and turns left of the crash. */
  window: number;
  crash: number;
}

export interface Juice {
  cycle: Cycle | null;
  /** Cycles taken, of each kind. */
  taken: Record<CycleKind, number>;
  /** Failed tests, ever. */
  busts: number;
  /** Turns left on your ban. */
  suspended: number;
  /** A third failed test: banned for life. */
  banned?: boolean;
}

export function newJuice(): Juice {
  return { cycle: null, taken: { light: 0, heavy: 0 }, busts: 0, suspended: 0 };
}

export function juiceOf(j: Juice | undefined): Juice {
  return j ?? newJuice();
}

/** Whether a test would catch you now: on the cycle, or off it but not clear yet. */
export function detectable(j: Juice | undefined): boolean {
  const c = j?.cycle;
  return !!c && (c.on > 0 || c.window > 0);
}

/** Health your cycle adds in the cage now (less, while you're crashing). */
export function cycleHealth(j: Juice | undefined): number {
  const c = j?.cycle;
  if (!c) return 0;
  if (c.on > 0) return CYCLES[c.kind].health;
  return c.crash > 0 ? -CYCLES[c.kind].crash : 0;
}

/** Why the Doc won't sell you one now, or null if he will. */
export function cantStartCycle(j: Juice | undefined, cash: number, kind: CycleKind, doc: DocId): string | null {
  const juice = juiceOf(j);
  if (juice.banned) return "You're banned for life.";
  if (juice.cycle?.on) return "You're already on one.";
  if (juice.cycle?.crash) return "You're still crashing off the last one. Come back when you're level.";
  if (cash < DOCS[doc].price[kind]) return "You can't afford it.";
  return null;
}

/** Buy a cycle and start it: on for `CYCLE_TURNS`, then the doc's window to clear, crashing for the first turns of it. */
export function startCycle(j: Juice | undefined, kind: CycleKind, doc: DocId): Juice {
  const juice = juiceOf(j);
  return {
    ...juice,
    cycle: { kind, doc, on: CYCLE_TURNS, window: DOCS[doc].window[kind], crash: CYCLES[kind].crashTurns },
    taken: { ...juice.taken, [kind]: juice.taken[kind] + 1 },
  };
}

/** Come off the cycle now: the boost's gone, and the clock to clean starts. */
export function stopCycle(j: Juice | undefined): Juice {
  const juice = juiceOf(j);
  return juice.cycle?.on ? { ...juice, cycle: { ...juice.cycle, on: 0 } } : juice;
}

/**
 * A turn gone by (a fight, or one sat out): the training points the cycle gave for it, and the cycle a turn further on.
 * A ban serves a turn too.
 */
export function tickJuice(j: Juice | undefined): { juice: Juice; points: number } {
  const juice = juiceOf(j);
  const suspended = Math.max(0, juice.suspended - 1);
  const c = juice.cycle;
  if (!c) return { juice: { ...juice, suspended }, points: 0 };
  if (c.on > 0) return { juice: { ...juice, suspended, cycle: { ...c, on: c.on - 1 } }, points: CYCLES[c.kind].points };
  const next = { ...c, window: Math.max(0, c.window - 1), crash: Math.max(0, c.crash - 1) };
  return { juice: { ...juice, suspended, cycle: next.window || next.crash ? next : null }, points: 0 };
}

/** Turns until you'd pass a test: the rest of the cycle and the doc's window after it (0: clean). */
export function clearsIn(j: Juice | undefined): number {
  const c = j?.cycle;
  return c ? c.on + c.window : 0;
}

/** Years your over-35 decline starts early: one for every heavy cycle, one for every two light ones. */
export function yearsLost(j: Juice | undefined): number {
  const t = juiceOf(j).taken;
  return Math.floor(t.heavy / CYCLES.heavy.perYear + t.light / CYCLES.light.perYear);
}

/** The ban for a failed test, in turns: the cycle's for a first (a year or two), four years for a second, life for a third. */
export const SECOND_BAN = 12;
export function banTurns(busts: number, kind: CycleKind): number {
  return busts <= 1 ? CYCLES[kind].ban : busts === 2 ? SECOND_BAN : Infinity;
}

/** "a year", "2 years", "for life". */
export function banLabel(turns: number): string {
  if (!Number.isFinite(turns)) return "for life";
  const years = turns / 3;
  return years === 1 ? "a year" : Number.isInteger(years) ? `${years} years` : `${turns * 4} months`;
}

// ---------- Drug tests ----------

/** The chance a fight's drug test is done, by league (and for the events off the circuit). Get caught once and they test you more. */
export const TEST_ODDS: Record<Level, number> = { amateur: 0.1, regional: 0.2, snellator: 0.3, two: 0.4, uhc: 0.6 };
export const EVENT_TEST_ODDS = { worlds: 0.7, superfight: 0.5, sport: 0.3, abcd: 0.2 };
export const FLAGGED = 1.5;
/** Out of competition: a random knock on the door, each turn you're still detectable (more in the big leagues). */
export function randomTestOdds(level: Level, busts: number): number {
  const base = level === "amateur" || level === "regional" ? 0.03 : 0.05;
  return base * (busts > 0 ? 2 : 1);
}

export function fightTestOdds(base: number, busts: number): number {
  return Math.min(0.95, base * (busts > 0 ? FLAGGED : 1));
}

/** A roll in [0, 1) from a seed: the same seed, the same roll. */
export function roll(seed: number, salt: number): number {
  let h = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------- CPU fighters ----------

/** A CPU fighter's cycle: like yours, counted in cards (two to a turn). */
export interface CpuCycle {
  kind: CycleKind;
  on: number;
  window: number;
  crash: number;
}

/** The chance a clean CPU fighter starts a cycle on any card: the higher the stakes, the more of them do. */
export const CPU_START: Record<Level, number> = { amateur: 0.003, regional: 0.005, snellator: 0.008, two: 0.01, uhc: 0.012 };
/** Of those, the share who go heavy. */
export const CPU_HEAVY = 0.4;
/** The bigger leagues' gyms can afford the good doc, and time cycles around fight week: they dodge this share of tests. */
export const CPU_TIMING: Record<Level, number> = { amateur: 0, regional: 0.1, snellator: 0.3, two: 0.4, uhc: 0.5 };
export const CARDS_PER_TURN = 2;

export function cpuCycle(level: Level, kind: CycleKind): CpuCycle {
  const doc: DocId = level === "two" || level === "uhc" ? "good" : "cheap";
  return { kind, on: CYCLE_TURNS * CARDS_PER_TURN, window: DOCS[doc].window[kind] * CARDS_PER_TURN, crash: CYCLES[kind].crashTurns * CARDS_PER_TURN };
}

/** A card gone by: the CPU cycle one card further on (null once it's out of their system). */
export function tickCpuCycle(c: CpuCycle): CpuCycle | null {
  if (c.on > 0) return { ...c, on: c.on - 1 };
  const next = { ...c, window: Math.max(0, c.window - 1), crash: Math.max(0, c.crash - 1) };
  return next.window || next.crash ? next : null;
}

export function cpuCycleHealth(c: CpuCycle | null | undefined): number {
  if (!c) return 0;
  if (c.on > 0) return CYCLES[c.kind].health;
  return c.crash > 0 ? -CYCLES[c.kind].crash : 0;
}

/** The chance a CPU fighter's test after a fight catches them (0 if they're clean). */
export function cpuCaughtOdds(c: CpuCycle | null | undefined, level: Level, busts: number): number {
  if (!c || (c.on <= 0 && c.window <= 0)) return 0;
  return fightTestOdds(TEST_ODDS[level], busts) * (1 - CPU_TIMING[level]);
}
