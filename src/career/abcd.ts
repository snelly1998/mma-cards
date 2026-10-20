// The ABCD: the world's biggest submission grappling tournament, held every four years. Start your career in BJJ and
// you're invited to every one, ladder or cage. Four rounds under BJJ rules, the same weekend, against a field that runs
// from regional standouts in the first round to world champions, and now and then a unicorn, in the final. Lose and
// you're out with what your finish pays; win all four and it's ABCD gold.
// Pure and seeded: the same career always meets the same field.

import { nextRandom } from "../engine/rng";
import { randomLook } from "../sprites/face";
import { SPORT_STYLES } from "./sport";
import type { SportOpponent } from "./sport";
import type { Level } from "./circuit";

/** Held in every year that leaves this over four (2027, 2031, ...). */
export const ABCD_EVERY = 4;
export const ABCD_OFFSET = 3;

export function isAbcdYear(year: number): boolean {
  return ((year % ABCD_EVERY) + ABCD_EVERY) % ABCD_EVERY === ABCD_OFFSET;
}

/** The next year it's held, this one included. */
export function nextAbcdYear(year: number): number {
  let y = year;
  while (!isAbcdYear(y)) y++;
  return y;
}

/** How good an entrant is, from a regional standout to a once-in-a-generation unicorn. */
export type Tier = "regional" | "national" | "elite" | "world" | "unicorn";

export const TIERS: Record<Tier, { label: string; health: number; tell: number; /** The league whose fights count as much for popularity. */ profile: Level }> = {
  regional: { label: "Regional standout", health: 22, tell: 0.4, profile: "regional" },
  national: { label: "National champion", health: 32, tell: 0.3, profile: "snellator" },
  elite: { label: "Elite black belt", health: 42, tell: 0.2, profile: "two" },
  world: { label: "World champion", health: 52, tell: 0.1, profile: "uhc" },
  unicorn: { label: "Unicorn", health: 68, tell: 0.03, profile: "uhc" },
};

/** The rounds, first to last. */
export const ROUNDS = ["Round of 16", "Quarter-final", "Semi-final", "Final"];

/** Who you can draw in each round: a pick from these, so a quarter-final is usually a national champion. */
const DRAW: Tier[][] = [
  ["regional", "regional", "national"],
  ["national", "national", "elite"],
  ["elite", "elite", "world"],
  ["world", "world", "unicorn"],
];

/** What your finish pays: out in the first round, the second, the semis (bronze), the final (silver), or gold. */
export const PRIZES = [3_000, 8_000, 20_000, 40_000, 100_000];
export const MEDALS = ["", "", "🥉", "🥈", "🥇"];

/** How a finish reads: "Semi-finalist (bronze)". */
export function finishLabel(won: number): string {
  return ["Out in the round of 16", "Quarter-finalist", "Bronze medal", "Silver medal", "ABCD champion"][won];
}

export interface AbcdOpponent extends SportOpponent {
  tier: Tier;
}

/** Your ABCDs: the last invite, the one you're in, and how every one you entered went. */
export interface Abcd {
  /** The year of the last invitation, answered or not. */
  invited?: number;
  /** An invitation waiting on your answer (the year it's for). */
  invite?: number | null;
  /** The tournament you're in: which year, how many rounds you've won, and who you meet in each. */
  run?: { year: number; won: number; field: AbcdOpponent[] } | null;
  /** Every one you entered, oldest first: the year, and the rounds you won (4 is gold). */
  results: { year: number; won: number }[];
}

const FIRST = ["Rafa", "Lucas", "Kade", "Tye", "Mica", "Nicky", "Felipe", "Andre", "Gabi", "Roberto", "Ffion", "Diego", "Mikey", "Craig", "Levi", "Yuri"];
const LAST = ["Mendez", "Lepri", "Ruotolo", "Pena", "Galvao", "Almeida", "Musumeci", "Tonon", "Abreu", "Jones", "Ribeiro", "Davies", "Kemp", "Barbosa", "Souza", "Ishii"];
/** The unicorns: if you draw one in the final, it's one of these. */
const UNICORNS = ["Gordan Ryne", "Buchecha Prime", "Roger Graceful"];

/** Who you'd meet in each round of `year`'s ABCD. */
export function abcdField(seed: number, year: number): AbcdOpponent[] {
  let s = (seed ^ Math.imul(year, 0x85ebca6b)) >>> 0;
  const next = () => {
    const r = nextRandom(s);
    s = r.state;
    return r.value;
  };
  const style = SPORT_STYLES.bjj;
  const between = ([lo, hi]: [number, number]) => lo + Math.floor(next() * (hi - lo + 1));
  return DRAW.map((pool, round) => {
    const tier = pool[Math.floor(next() * pool.length)];
    const name = tier === "unicorn"
      ? UNICORNS[Math.floor(next() * UNICORNS.length)]
      : `${FIRST[Math.floor(next() * FIRST.length)]} ${LAST[Math.floor(next() * LAST.length)]}`;
    const t = TIERS[tier];
    return {
      id: `abcd-${year}-${round}`,
      name,
      look: { ...randomLook(s).look, height: between(style.height), weight: between(style.weight) },
      health: t.health,
      tell: t.tell,
      rounds: round === ROUNDS.length - 1 ? 5 : 3,
      tier,
    };
  });
}

/** The tournament you're in now, if you are. */
export function abcdRun(a: Abcd | undefined) {
  return a?.run ?? null;
}

/** Who you meet next in the tournament you're in. */
export function abcdNext(a: Abcd | undefined): AbcdOpponent | null {
  const run = abcdRun(a);
  return run ? run.field[run.won] : null;
}

/** ABCD golds won. */
export function abcdGolds(a: Abcd | undefined): number {
  return (a?.results ?? []).filter((r) => r.won === ROUNDS.length).length;
}
