// Fight Night bonuses: the promotion pays extra for the fight of the night and for a finish worth talking about.

import type { Method, Outcome } from "./circuit";
import type { FighterStats } from "../engine/stats";

export type BonusKind = "fight" | "performance";

export const BONUS_NAMES: Record<BonusKind, string> = { fight: "Fight of the Night", performance: "Performance of the Night" };
/** Fight of the Night: both fighters dealt at least this much damage (a fighter starts on 30 health): about one fight in four. */
export const FOTN_DAMAGE = 20;
/** Popularity for each bonus, times the league's profile (see `LEAGUE_PROFILE`). */
export const BONUS_POP = 2;

/**
 * The bonuses a fight earned. Fight of the Night goes to a real war, win or lose: both of you dealt `FOTN_DAMAGE`.
 * Performance of the Night goes to a finish inside the first round, or a comeback finish (they'd done more damage).
 */
export function fightBonuses(r: { outcome: Outcome; method: Method; round?: number; mine?: FighterStats; theirs?: FighterStats }): BonusKind[] {
  if (r.method === "towel") return [];
  const kinds: BonusKind[] = [];
  if (r.mine && r.theirs && r.mine.damage >= FOTN_DAMAGE && r.theirs.damage >= FOTN_DAMAGE) kinds.push("fight");
  const finish = r.outcome === "win" && (r.method === "KO" || r.method === "submission" || r.method === "pin");
  if (finish && (r.round === 1 || (r.mine && r.theirs && r.theirs.damage > r.mine.damage))) kinds.push("performance");
  return kinds;
}
