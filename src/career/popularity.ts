// Popularity: how much the fans care about you. It's what gets you offers from Snellator and the UHC. It grows fastest with winning streaks,
// finishes and fights in the bigger leagues, and a loss costs a little of it.

import type { Level, Method, Outcome } from "./circuit";

/** How much a fight counts for in each league: everything below is multiplied by it. */
export const LEAGUE_PROFILE: Record<Level, number> = { amateur: 1, regional: 3, snellator: 6, two: 10, uhc: 16 };
export const WIN_POP = 2;
/** On top of the win, for a KO or a submission. */
export const FINISH_POP = 3;
/** On top of the win, for each fight of the streak before this one, up to STREAK_POP_CAP. */
export const STREAK_POP = 1;
export const STREAK_POP_CAP = 4;
/** On top of the win, for a title fight. */
export const TITLE_POP = 3;
export const LOSS_POP = -1;

export interface Popularity {
  score: number;
  /** What your last fight did to it (null before your first). */
  last: number | null;
}

export function newPopularity(): Popularity {
  return { score: 0, last: null };
}

/**
 * What one fight does to your popularity. `streak` is your winning streak counting this fight (0 if you didn't win it).
 */
export function popularityGain(level: Level, outcome: Outcome, method: Method, title: boolean, streak: number): number {
  const profile = LEAGUE_PROFILE[level];
  if (outcome === "loss") return LOSS_POP * profile;
  if (outcome === "draw") return 0;
  const finish = method === "KO" || method === "submission" || method === "pin" ? FINISH_POP : 0;
  const run = Math.min(STREAK_POP_CAP, Math.max(0, streak - 1)) * STREAK_POP;
  return (WIN_POP + finish + run + (title ? TITLE_POP : 0)) * profile;
}

/** Popularity after a fight, never below 0. */
export function addPopularity(p: Popularity, gain: number): Popularity {
  return { score: Math.max(0, p.score + gain), last: gain };
}

/** How the fans see you. */
export function popularityLabel(score: number): string {
  if (score >= 1500) return "Legend";
  if (score >= 500) return "Star";
  if (score >= 100) return "Big draw";
  if (score >= 30) return "Fan favourite";
  if (score >= 10) return "Local name";
  return "Unknown";
}
