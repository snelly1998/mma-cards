// Injuries: wars and hard camps hurt fighters. A minor injury can be fought through, at a cost (and it may get worse);
// a serious one keeps you out until it heals. Sitting out heals faster. CPU fighters get hurt the same way: they fight
// through the minor ones, sit out the serious ones, and their opponents get a short-notice replacement.
// Pure and seeded, like the circuit: a roll is a number in [0, 1) handed in.

import type { Area } from "../engine";
import type { Method, Outcome } from "./circuit";

export type InjuryKind = "hand" | "ribs" | "knee" | "concussion" | "acl";

export interface InjuryInfo {
  label: string;
  /** In a sentence (see `aInjury`, `thatInjury`). */
  noun: string;
  plural?: boolean;
  /** Turns it takes to heal (a turn is two cards: one fight). */
  turns: number;
  /** Too bad to fight on: you sit out until it heals. */
  out: boolean;
  /** What it costs you in a fight: health, stamina, head/body/legs, and damage on every attack. */
  health: number;
  stamina: number;
  areas: Partial<Record<Area, number>>;
  power: number;
  /** In the coach's words, what it does. */
  blurb: string;
}

export const INJURIES: Record<InjuryKind, InjuryInfo> = {
  hand: { label: "Broken hand", noun: "broken hand", turns: 2, out: false, health: 0, stamina: 0, areas: {}, power: 1, blurb: "every strike hits for less" },
  ribs: { label: "Cracked ribs", noun: "cracked ribs", plural: true, turns: 2, out: false, health: 0, stamina: 2, areas: { body: 3 }, power: 0, blurb: "a weaker body and less gas" },
  knee: { label: "Sprained knee", noun: "sprained knee", turns: 1, out: false, health: 0, stamina: 3, areas: { legs: 3 }, power: 0, blurb: "weaker legs and less gas" },
  concussion: { label: "Concussion", noun: "concussion", turns: 1, out: true, health: 5, stamina: 0, areas: { head: 3 }, power: 0, blurb: "a medical suspension: no fighting until it clears" },
  acl: { label: "Torn ACL", noun: "torn ACL", turns: 4, out: true, health: 0, stamina: 0, areas: { legs: 4 }, power: 0, blurb: "surgery and a long layoff" },
};

/** "a broken hand", "cracked ribs". */
export function aInjury(kind: InjuryKind): string {
  const k = INJURIES[kind];
  return k.plural ? k.noun : `a ${k.noun}`;
}

/** "that broken hand", "those cracked ribs". */
export function thatInjury(kind: InjuryKind): string {
  const k = INJURIES[kind];
  return `${k.plural ? "those" : "that"} ${k.noun}`;
}

/**
 * One fighter's injury: what it is, the card it happened on (or the last card before the camp it happened in), and the
 * first card it's healed by: it's there for every card before that.
 */
export interface Injury {
  kind: InjuryKind;
  at: number;
  heals: number;
  /** It's already got worse once from being fought on: it won't again. */
  worse?: boolean;
}

/** Cards in a turn: a fight every other card. */
export const TURN_CARDS = 2;

/** The injury still bothering a fighter on card `card`, or null if it's healed by then. */
export function activeInjury(i: Injury | null | undefined, card: number): Injury | null {
  return i && i.heals > card ? i : null;
}

/** Fights it'll still be there for, from one on card `next` on (a fight every `TURN_CARDS`). */
export function turnsLeft(i: Injury, next: number): number {
  return Math.max(0, Math.ceil((i.heals - next) / TURN_CARDS));
}

/** Out of action on card `card`: a serious injury that keeps a fighter from fighting until it heals. */
export function sidelined(i: Injury | null | undefined, card: number): boolean {
  const a = activeInjury(i, card);
  return !!a && INJURIES[a.kind].out;
}

/** An injury from card `card` on: there for the next `turns` fights (whichever of the next two cards each is on). */
export function newInjury(kind: InjuryKind, card: number): Injury {
  return { kind, at: card, heals: card + INJURIES[kind].turns * TURN_CARDS + 1 };
}

/** A turn sat out heals a turn's worth on top of the time going by: twice as fast. */
export function rested(i: Injury | null | undefined): Injury | null {
  return i ? { ...i, heals: i.heals - TURN_CARDS } : null;
}

/** A build with an injury's penalties taken off (never below 1 of anything). */
export function injuredBuild<B extends { health: number; stamina: number; areas: Record<Area, number> }>(b: B, i: Injury | null): B {
  if (!i) return b;
  const k = INJURIES[i.kind];
  const areas = { ...b.areas };
  for (const [a, n] of Object.entries(k.areas) as [Area, number][]) areas[a] = Math.max(1, areas[a] - n);
  return { ...b, health: Math.max(1, b.health - k.health), stamina: Math.max(1, b.stamina - k.stamina), areas };
}

/** The damage an injury takes off every attack. */
export function injuryPower(i: Injury | null): number {
  return i ? INJURIES[i.kind].power : 0;
}

// ---------- Getting hurt ----------

/** The chance of getting hurt in any fight... */
export const FIGHT_INJURY = 0.03;
/** ...more for being knocked out, for every knockdown you took, and for every round past the third. */
export const KO_INJURY = 0.12;
export const KNOCKDOWN_INJURY = 0.05;
export const LONG_FIGHT_INJURY = 0.04;
/** Fighting through an injury: the chance it gets worse (another turn to heal). Only the once. */
export const AGGRAVATE = 0.25;
/** A hard camp: one more training point, at this chance of getting hurt in camp. */
export const HARD_CAMP_INJURY = 0.15;
export const HARD_CAMP_POINTS = 1;
/**
 * A CPU fighter's chance of getting hurt in camp before a fight they're booked for: they pull out, and their opponent
 * gets a short-notice replacement.
 */
export const WITHDRAW_ODDS = 0.05;

/** How a fight went for one fighter, for the chance they came out of it hurt. */
export interface Toll {
  outcome: Outcome;
  method: Method;
  /** The round it ended in. */
  round?: number;
  /** Knockdowns they took (unknown for fights decided at a glance). */
  knockdowns?: number;
  /** Where they were hit hardest, if known. */
  hitMost?: Area;
}

/** The chance a fight leaves a fighter hurt. */
export function injuryChance(t: Toll): number {
  const koed = t.outcome === "loss" && (t.method === "KO" || t.method === "towel");
  const extraRounds = Math.max(0, (t.round ?? 3) - 3);
  return Math.min(0.6, FIGHT_INJURY + (koed ? KO_INJURY : 0) + (t.knockdowns ?? 0) * KNOCKDOWN_INJURY + extraRounds * LONG_FIGHT_INJURY);
}

/** Which injury, from a roll in [0, 1): knocked out is mostly a concussion; otherwise wherever they took it. */
export function injuryKind(t: Toll, roll: number): InjuryKind {
  const koed = t.outcome === "loss" && t.method === "KO";
  if (koed && roll < 0.6) return "concussion";
  const r = koed ? (roll - 0.6) / 0.4 : roll;
  // The rare one first, then where they were hit most leans the odds.
  if (r < 0.06) return "acl";
  const weights: Record<Exclude<InjuryKind, "acl">, number> = { hand: 3, ribs: 3, knee: 3, concussion: 1 };
  if (t.hitMost === "body") weights.ribs += 3;
  if (t.hitMost === "legs") weights.knee += 3;
  if (t.hitMost === "head") weights.concussion += 2;
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let at = ((r - 0.06) / 0.94) * total;
  for (const [k, w] of Object.entries(weights) as [InjuryKind, number][]) {
    if (at < w) return k;
    at -= w;
  }
  return "hand";
}

/** A camp injury: never a concussion, mostly knees, hands and ribs, now and then an ACL. */
export function campInjuryKind(roll: number): InjuryKind {
  return roll < 0.08 ? "acl" : roll < 0.4 ? "knee" : roll < 0.7 ? "hand" : "ribs";
}

/**
 * What a fight on card `card` did to a fighter who went into it `carried`-ing an injury (or null): a new one, the old one
 * worse for fighting on it (another turn to heal), or the same. A new one wins out over a smaller one they had.
 */
export function afterFightInjury(carried: Injury | null, t: Toll, card: number, rolls: [number, number, number]): { injury: Injury | null; fresh: boolean; worse: boolean } {
  if (rolls[0] < injuryChance(t)) {
    const fresh = newInjury(injuryKind(t, rolls[1]), card);
    if (!carried || fresh.heals >= carried.heals) return { injury: fresh, fresh: true, worse: false };
  }
  if (carried && !carried.worse && rolls[2] < AGGRAVATE) return { injury: { ...carried, heals: Math.max(carried.heals, card + 1) + TURN_CARDS, worse: true }, fresh: false, worse: true };
  return { injury: carried, fresh: false, worse: false };
}

/** "1 fight", "3 fights": how long it'll be there, from a fight on card `next` on. */
export function healsIn(i: Injury, next: number): string {
  const n = turnsLeft(i, next);
  return n <= 1 ? "1 fight" : `${n} fights`;
}
