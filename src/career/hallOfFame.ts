// The Hall of Fame: the greats of the circuit once they've retired, your own fighters among them, read off the circuit's
// books like the record books. Your retired fighters (`Legend`) also keep what the circuit doesn't: their boxing or
// wrestling, popularity and achievements.

import { LEVELS, NATIONAL, ageOf, fighter, monthOf, shownRecordOf } from "./circuit";
import type { Circuit, FighterRecord, Level } from "./circuit";
import { titleHistory } from "./records";
import type { Home } from "./places";
import type { CareerPath, Sport } from "./sport";
import type { FaceLook } from "../sprites/face";

/** One of your fighters, retired: their id on the circuit's books, and the career the circuit doesn't keep. */
export interface Legend {
  id: string;
  name: string;
  look: FaceLook;
  home?: Home;
  path?: CareerPath;
  /** Their boxing or wrestling, if they started out that way. */
  sport?: { sport: Sport; wins: number; losses: number; draws: number; belt: boolean };
  /** Every fight they had, boxing and wrestling included. */
  wins: number;
  losses: number;
  draws: number;
  popularity: number;
  achievements: number;
  /** How it ended: at the retirement age, cut by the regional promotion, or of their own accord. */
  ended: "retired" | "cut" | "quit";
}

/** Into the Hall: a belt in a national league, or this many successful defenses of the regional one. */
export const HALL_OF_FAME = { regionalDefenses: 3 };

/** The belts someone held at one level: how many times they won it, and their successful defenses. */
export interface Belt {
  level: Level;
  reigns: number;
  defenses: number;
}

export interface Inductee {
  id: string;
  name: string;
  look: FaceLook;
  /** The highest belt first. */
  belts: Belt[];
  /** The highest league they fought in. */
  peak: Level;
  record: FighterRecord;
  /** The month they retired (counted from year 0), and their age then. */
  month: number;
  age: number;
  /** Yours: their career, and whether it earned them a place in the Hall. */
  legend?: Legend;
  inducted: boolean;
  /** On the books of the circuit asked about (one of yours may only have fought in another weight class). */
  here: boolean;
}

/** Everyone's belts, by id, from every league's title history. */
function beltsOf(c: Circuit): Map<string, Belt[]> {
  const all = new Map<string, Belt[]>();
  for (const level of LEVELS.slice().reverse()) {
    const mine = new Map<string, Belt>();
    for (const r of titleHistory(c, level)) {
      const b = mine.get(r.champion) ?? { level, reigns: 0, defenses: 0 };
      mine.set(r.champion, { ...b, reigns: b.reigns + 1, defenses: b.defenses + r.defenses });
    }
    for (const [id, b] of mine) all.set(id, [...(all.get(id) ?? []), b]);
  }
  return all;
}

/** Whether a career's belts (and, for one of yours, a boxing or wrestling legend's belt) earn a place in the Hall. */
export function earnsInduction(belts: Belt[], legend?: Legend): boolean {
  return belts.some((b) => NATIONAL.includes(b.level) || (b.level === "regional" && b.defenses >= HALL_OF_FAME.regionalDefenses)) || !!legend?.sport?.belt;
}

/** Belts added up, level by level, the highest first. */
function combine(belts: Belt[]): Belt[] {
  return LEVELS.slice().reverse().flatMap((level) => {
    const at = belts.filter((b) => b.level === level);
    return at.length === 0 ? [] : [{ level, reigns: at.reduce((n, b) => n + b.reigns, 0), defenses: at.reduce((n, b) => n + b.defenses, 0) }];
  });
}

/** A retired fighter on a circuit's books, with `belts` (theirs there, unless they're yours: everywhere). */
function inductee(c: Circuit, id: string, belts: Belt[], legend: Legend | undefined, here: boolean): Inductee {
  const f = fighter(c, id)!;
  const fought = LEVELS.filter((l) => c.divisions[l].records[id]);
  return {
    id,
    name: f.name,
    look: f.look,
    belts,
    peak: fought[fought.length - 1] ?? f.level,
    record: shownRecordOf(c, id),
    month: monthOf(c, f.retired!),
    age: ageOf(c, id, f.retired),
    legend,
    inducted: earnsInduction(belts, legend),
    here,
  };
}

/**
 * The Hall of Fame of a circuit (one weight class): every retired fighter whose career there earned it, most recently
 * retired first (`inducted`); and every one of your retired fighters, inducted or not, the latest first (`yours`). Yours
 * count what they did in every weight class in `all` (the world's circuits), and show from whichever one has them.
 */
export function hallOfFame(c: Circuit, legends: Legend[] = [], all: Circuit[] = [c]): { inducted: Inductee[]; yours: Inductee[] } {
  const belts = beltsOf(c);
  const everywhere = all.map(beltsOf);
  const byId = new Map(legends.map((l) => [l.id, l]));
  const latest = (a: Inductee, b: Inductee) => b.month - a.month;
  const yours = legends.flatMap((l) => {
    const k = [c, ...all].find((x) => fighter(x, l.id));
    return k ? [inductee(k, l.id, combine(everywhere.flatMap((b) => b.get(l.id) ?? [])), l, k === c)] : [];
  }).sort(latest);
  const won = new Map(yours.map((i) => [i.id, i.inducted]));
  const inducted = c.fighters
    .filter((f) => f.retired !== undefined)
    .map((f) => (f.yours ? yours.find((i) => i.id === f.id) ?? inductee(c, f.id, belts.get(f.id) ?? [], byId.get(f.id), true) : inductee(c, f.id, belts.get(f.id) ?? [], undefined, true)))
    .filter((i) => (i.legend ? won.get(i.id) ?? i.inducted : i.inducted))
    .sort(latest);
  return { inducted, yours };
}
