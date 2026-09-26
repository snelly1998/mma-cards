// Training: the gym you train out of, what it costs, the purse you fight for, and the points you put into your fighter
// between fights. There's no calendar: a "week" is the stretch between one fight and the next.

import { AREAS, DEFAULT_CONFIG } from "../engine";
import type { Area } from "../engine";
import type { Outcome } from "./circuit";

export type GymId = "davis" | "iron" | "apex";

export interface Gym {
  id: GymId;
  name: string;
  /** Paid once, to join. */
  signUp: number;
  /** Paid after every fight you train there for. */
  fee: number;
  /** Training points it gives you after every fight. */
  points: number;
  blurb: string;
}

export const GYMS: Record<GymId, Gym> = {
  davis: { id: "davis", name: "Coach Davis' Yoga Studio", signUp: 0, fee: 0, points: 1, blurb: "Free. Mostly stretching. Coach Davis believes in you." },
  iron: { id: "iron", name: "Iron Temple MMA", signUp: 1_000, fee: 500, points: 2, blurb: "Real mats, real sparring partners, a coach who yells." },
  apex: { id: "apex", name: "Apex Fight Academy", signUp: 10_000, fee: 1_500, points: 3, blurb: "Where the pros train. Priced like it." },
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

/** The amateur purse: show money for turning up and the same again for winning, both 10% up for every win you have. */
export const PURSE_BASE = 150;
export const PURSE_RAISE = 0.1;

export function purse(wins: number): { show: number; win: number } {
  const amount = Math.round(PURSE_BASE * (1 + PURSE_RAISE) ** wins);
  return { show: amount, win: amount };
}

/** What your last fight paid, what the gym took, and the points it gave. */
export interface Payday {
  show: number;
  /** The win bonus (0 if you didn't win). */
  win: number;
  gym: GymId;
  fee: number;
  points: number;
  /** The gym you were dropped from for not covering its fee, if that happened. */
  droppedFrom?: GymId;
}

/**
 * After a fight: the purse goes in, the gym fee comes out and its points go in. `wins` is your wins going into the
 * fight. Can't cover the fee? You're dropped back to Coach Davis', who trains you for free.
 */
export function payday(t: Training, wins: number, outcome: Outcome): { training: Training; payday: Payday } {
  const p = purse(wins);
  const win = outcome === "win" ? p.win : 0;
  const cash = t.cash + p.show + win;
  const gym = GYMS[t.gym];
  const dropped = cash < gym.fee;
  const now = dropped ? GYMS[FREE_GYM] : gym;
  return {
    training: { ...t, gym: now.id, cash: cash - now.fee, points: t.points + now.points },
    payday: { show: p.show, win, gym: now.id, fee: now.fee, points: now.points, ...(dropped && { droppedFrom: gym.id }) },
  };
}

/** Sign up with a gym (paying its sign-up fee), or null if you can't afford it or are already there. */
export function joinGym(t: Training, id: GymId): Training | null {
  const gym = GYMS[id];
  if (t.gym === id || t.cash < gym.signUp) return null;
  return { ...t, gym: id, cash: t.cash - gym.signUp };
}

/** Put a point into an attribute, or null if there are none to spend. */
export function train(t: Training, attr: Attribute): Training | null {
  if (t.points <= 0) return null;
  return { ...t, points: t.points - 1, trained: { ...t.trained, [attr]: t.trained[attr] + 1 } };
}

export function money(n: number): string {
  return `$${n.toLocaleString("en-US")}`;
}
