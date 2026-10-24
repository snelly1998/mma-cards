// Training: the gym you train out of, what it costs, the purse you fight for, and the points you put into your fighter
// between fights. Fees, purses and points all come once a fight: whatever the calendar says in between.

import { AREAS, DEFAULT_CONFIG } from "../engine";
import type { Area } from "../engine";
import type { Level, Outcome } from "./circuit";
import { DEFENSE_BONUS } from "./contracts";
import { CREW_INDEX, crewFee } from "./crew";
import type { Crew } from "./crew";

export type GymId = "davis" | "iron" | "aka" | "apex" | "jww" | "summit" | "dagestan";

export interface Gym {
  id: GymId;
  name: string;
  /** Paid once, to join. */
  signUp: number;
  /** Paid after every fight you train there for. */
  fee: number;
  /** Training points it gives you after every fight. */
  points: number;
  /** The hardest moves it can teach: a move's tier has to be this or lower (see `MOVE_TIERS`). Two gyms teach each tier past 1. */
  tier: 1 | 2 | 3;
  blurb: string;
}

/**
 * Cheapest first. Each step up buys one thing at a time, so nobody gets strong too fast: Parachute Box opens the tier 2
 * moves for an amateur's budget, the Academy adds a second training point, Kinda Top Team the tier 3 moves, and the
 * Co-operative a third point, priced for the national leagues. Three points is the most any gym gives: the Institute
 * (priced for a UHC star) and Dagestan (for a champion who can afford it) buy extra perk slots instead (see `GYM_PERK_SLOTS`).
 * Joining is cheap; the per-fight fee is what costs you. Ids are the old gyms', so saves still find them.
 */
export const GYMS: Record<GymId, Gym> = {
  davis: { id: "davis", name: "Coach Davis' Yoga Studio", signUp: 0, fee: 0, points: 1, tier: 1, blurb: "Free. Mostly stretching. Coach Davis believes in you." },
  iron: { id: "iron", name: "Parachute Box", signUp: 250, fee: 300, points: 1, tier: 2, blurb: "A boxing gym above a skydiving shop. Cheap, loud, and they know their combinations." },
  aka: { id: "aka", name: "African Karate Academy", signUp: 1_000, fee: 1_500, points: 2, tier: 2, blurb: "Hard floors, harder sensei. Twice the work, and you feel every bit of it." },
  apex: { id: "apex", name: "Kinda Top Team", signUp: 5_000, fee: 5_000, points: 2, tier: 3, blurb: "Where the pros train. Most of them. Some of the time." },
  jww: { id: "jww", name: "Baltic Avenue Laboratory Co-operative", signUp: 15_000, fee: 20_000, points: 3, tier: 3, blurb: "Cheap rent, expensive science. Everyone owns a share, nobody owns a clipboard." },
  summit: { id: "summit", name: "The Hexagon Performance Institute", signUp: 50_000, fee: 150_000, points: 3, tier: 3, blurb: "The league's own facility. Cryo chambers, sleep pods, and a man whose only job is your hydration." },
  dagestan: { id: "dagestan", name: "Dagestan", signUp: 100_000, fee: 500_000, points: 3, tier: 3, blurb: "A mountain, a mat, and a coach who wrestles bears. Nobody leaves until somebody's been taken down." },
};

/** Where every new fighter starts, and where you end up when you can't pay. */
export const FREE_GYM: GymId = "davis";

export type Attribute = "hp" | "stamina" | Area;

/** What each training point can go into: +1 to one of them. */
export const ATTRIBUTES: { id: Attribute; label: string }[] = [
  { id: "hp", label: "HP" },
  { id: "stamina", label: "Stamina" },
  { id: "head", label: "Head" },
  { id: "body", label: "Body" },
  { id: "legs", label: "Legs" },
];

export interface Training {
  gym: GymId;
  cash: number;
  /** Points earned but not put into anything yet. */
  points: number;
  /** Points put into each attribute so far. */
  trained: Record<Attribute, number>;
  /** The coach and cutman you've hired (see `crew.ts`); unset, the gym's own work your corner. */
  crew?: Crew;
}

export function newTraining(): Training {
  return { gym: FREE_GYM, cash: 0, points: 0, trained: { hp: 0, stamina: 0, head: 0, body: 0, legs: 0 } };
}

/** Your fighter as trained: the defaults plus every point put in. */
export interface FighterBuild {
  health: number;
  stamina: number;
  areas: Record<Area, number>;
}

export function buildOf(t: Training): FighterBuild {
  return {
    health: DEFAULT_CONFIG.maxHealth + t.trained.hp,
    stamina: DEFAULT_CONFIG.maxStamina + t.trained.stamina,
    areas: Object.fromEntries(AREAS.map((a) => [a, DEFAULT_CONFIG.areaHealth + t.trained[a]])) as Record<Area, number>,
  };
}

/**
 * The purse: show money for turning up and the same again for winning, both 10% up for every win you have at that level,
 * or more if your popularity earns it. Each league starts you at its base, or at `base` when it matched what you were
 * already making.
 */
export const PURSE_BASE: Record<Level, number> = { amateur: 150, regional: 1_000, snellator: 2_500, two: 5_000, uhc: 10_000 };
export const PURSE_RAISE = 0.1;

/**
 * Pro leagues pay a draw more: their base again for every POPULARITY_STEP popularity you have. That's only ever a raise
 * (what your wins pay you is the least you'll get), and outside the UHC it stops at the league's ceiling, below the
 * UHC's base, so the UHC always pays the most for a star.
 */
export const POPULARITY_STEP = 100;
export const PURSE_CEILING: Record<Level, number> = { amateur: 0, regional: 4_000, snellator: 7_500, two: 9_500, uhc: Infinity };

/** What a league would pay you for your popularity alone (0 in the amateurs). */
export function starPurse(level: Level, popularity: number): number {
  if (level === "amateur") return 0;
  return Math.min(PURSE_CEILING[level], Math.round(PURSE_BASE[level] * (1 + popularity / POPULARITY_STEP)));
}

export function purse(wins: number, level: Level = "amateur", base?: number, popularity = 0): { show: number; win: number } {
  const amount = Math.max(Math.round((base ?? PURSE_BASE[level]) * (1 + PURSE_RAISE) ** wins), starPurse(level, popularity));
  return { show: amount, win: amount };
}

/** What your last fight paid, what the gym took, and the points it gave. */
export interface Payday {
  show: number;
  /** The win bonus (0 if you didn't win). */
  win: number;
  /** A pro champion's bonus for keeping the belt (none on saves from before). */
  bonus?: number;
  /** Fight Night bonuses: Fight or Performance of the Night (see `fightBonuses`). */
  fightBonus?: number;
  gym: GymId;
  fee: number;
  points: number;
  /** The gym you were dropped from for not covering its fee, if that happened. */
  droppedFrom?: GymId;
  /** What your hired crew took (none on saves from before). */
  crewFee?: number;
  /** The hired crew who walked because you couldn't pay them, by id. */
  crewLeft?: string[];
}

/**
 * After a fight: the purse goes in, the gym fee comes out and its points go in. `wins` is your wins at the level you
 * fought at, going into the fight, `base` the purse that level started you on and `popularity` yours going into it; a pro
 * champion who `defended` the belt gets half the purse again. Can't cover
 * the fee? You're dropped back to Coach Davis', who trains you for free.
 */
export function payday(t: Training, wins: number, outcome: Outcome, o: { level?: Level; defended?: boolean; base?: number; popularity?: number } = {}): { training: Training; payday: Payday } {
  const p = purse(wins, o.level, o.base, o.popularity);
  const win = outcome === "win" ? p.win : 0;
  const bonus = o.defended ? Math.round((p.show + win) * DEFENSE_BONUS) : 0;
  const c = camp({ ...t, cash: t.cash + p.show + win + bonus });
  return {
    training: c.training,
    payday: {
      show: p.show, win, bonus, gym: c.gym, fee: c.fee, points: c.points, crewFee: c.crewFee,
      ...(c.droppedFrom && { droppedFrom: c.droppedFrom }), ...(c.crewLeft.length && { crewLeft: c.crewLeft }),
    },
  };
}

/**
 * A fight camp, fought after or sat out: the gym fee and your hired crew's come out, and the gym's points go in. Can't
 * cover the gym and the crew? The crew walk (the gym's own take their jobs back). Can't cover the gym on its own either?
 * You're dropped back to Coach Davis', who trains you for free.
 */
export function camp(t: Training): { training: Training; gym: GymId; fee: number; points: number; droppedFrom?: GymId; crewFee: number; crewLeft: string[] } {
  const gym = GYMS[t.gym];
  const dropped = t.cash < gym.fee;
  const now = dropped ? GYMS[FREE_GYM] : gym;
  const owed = crewFee(t);
  const walk = owed > 0 && t.cash - now.fee < owed;
  const crewLeft = walk ? [t.crew?.coach, t.crew?.cutman].filter((id): id is string => !!id && !!CREW_INDEX[id]) : [];
  const paid = walk ? 0 : owed;
  return {
    training: { ...t, gym: now.id, cash: t.cash - now.fee - paid, points: t.points + now.points, ...(walk && { crew: {} }) },
    gym: now.id,
    fee: now.fee,
    points: now.points,
    crewFee: paid,
    crewLeft,
    ...(dropped && { droppedFrom: gym.id }),
  };
}

/** Sign up with a gym (paying its sign-up fee), or null if you can't afford it or are already there. */
export function joinGym(t: Training, id: GymId): Training | null {
  const gym = GYMS[id];
  if (t.gym === id || t.cash < gym.signUp) return null;
  return { ...t, gym: id, cash: t.cash - gym.signUp };
}

/** From this age, every January takes this much off your HP and stamina, never below `AGE_FLOOR` of either. */
export const DECLINE_AGE = 35;
export const DECLINE = { hp: 1, stamina: 1 };
export const AGE_FLOOR = 10;

/** Your training after a year of getting older: `DECLINE` off your HP and stamina (what's lost comes off what you trained). */
export function age(t: Training): Training {
  const hp = Math.max(AGE_FLOOR - DEFAULT_CONFIG.maxHealth, t.trained.hp - DECLINE.hp);
  const stamina = Math.max(AGE_FLOOR - DEFAULT_CONFIG.maxStamina, t.trained.stamina - DECLINE.stamina);
  return { ...t, trained: { ...t.trained, hp, stamina } };
}

/** Put a point into an attribute, or null if there are none to spend. */
export function train(t: Training, attr: Attribute): Training | null {
  if (t.points <= 0) return null;
  return { ...t, points: t.points - 1, trained: { ...t.trained, [attr]: t.trained[attr] + 1 } };
}

export function money(n: number): string {
  return `$${n.toLocaleString("en-US")}`;
}
