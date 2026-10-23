// Achievements: career milestones, each worth XP the first time you reach it. Most are read off the career as it
// stands (your record, belts, rankings, gym, moves), so an old save gets the ones it's already earned; a few need the
// stats of the fight that just happened.

import { PLAYER, champion, levelRank, monthOf, rankOf } from "./circuit";
import type { Level } from "./circuit";
import { MOVE_TIERS, levelOf } from "./moves";
import { GYMS } from "./gyms";
import { abcdGolds } from "./abcd";
import { awardNicknames } from "./nicknames";
import { getCard, maxLevel } from "../engine";
import { beltClasses, fitPerks, heldBelts } from "./store";
import type { Career, FightResult, Notice } from "./store";

export interface Achievement {
  id: string;
  name: string;
  description: string;
  xp: number;
  /** Kept off the list until it's reached. */
  secret?: boolean;
  /** Reached, given the career after whatever just happened (and the fight, if it was a fight). */
  done: (c: Career, fight?: FightResult) => boolean;
}

const wins = (c: Career) => c.history.filter((h) => h.outcome === "win");
const finishes = (c: Career) => wins(c).filter((h) => h.method === "KO" || h.method === "submission" || h.method === "pin").length;
/** Wins in a row, up to your latest fight. */
export function winStreak(c: Career): number {
  const i = c.history.findIndex((h) => h.outcome !== "win");
  return i < 0 ? c.history.length : i;
}
const wonIt = (f?: FightResult) => f?.outcome === "win";
/** You've fought at this level or higher (or signed there). */
const reached = (c: Career, level: Level) =>
  levelRank(c.circuit.level) >= levelRank(level) || c.history.some((h) => !h.shortNotice && levelRank(h.level ?? "amateur") >= levelRank(level));
const heldBelt = (c: Career, level: Level) =>
  champion(c.circuit, level) === PLAYER || c.history.some((h) => h.title && h.outcome === "win" && !h.sport && (h.level ?? "amateur") === level);

export const ACHIEVEMENTS: Achievement[] = [
  // Winning
  { id: "first_win", name: "First Blood", description: "Win your first fight.", xp: 1, done: (c) => wins(c).length >= 1 },
  { id: "first_ko", name: "Lights Out", description: "Win by KO.", xp: 1, done: (c) => wins(c).some((h) => h.method === "KO") },
  { id: "first_sub", name: "Tap, Tap", description: "Win by submission.", xp: 1, done: (c) => wins(c).some((h) => h.method === "submission") },
  { id: "finisher", name: "Finisher", description: "Finish 5 opponents (KO or submission).", xp: 2, done: (c) => finishes(c) >= 5 },
  { id: "wins_10", name: "Double Digits", description: "Win 10 fights.", xp: 1, done: (c) => wins(c).length >= 10 },
  { id: "wins_25", name: "Veteran", description: "Win 25 fights.", xp: 2, done: (c) => wins(c).length >= 25 },
  // In the fight
  { id: "untouchable", name: "Untouchable", description: "Win a fight taking 5 damage or less.", xp: 2, done: (_, f) => wonIt(f) && !!f!.theirs && f!.theirs.damage <= 5 },
  { id: "comeback", name: "Back From the Brink", description: "Win a fight after being knocked down.", xp: 2, done: (_, f) => wonIt(f) && !!f!.theirs && f!.theirs.knockdowns > 0 },
  // Streaks
  { id: "streak_3", name: "On a Roll", description: "Win 3 fights in a row.", xp: 1, done: (c) => winStreak(c) >= 3 },
  { id: "streak_5", name: "Hot Streak", description: "Win 5 fights in a row.", xp: 2, done: (c) => winStreak(c) >= 5 },
  { id: "streak_10", name: "Unstoppable", description: "Win 10 fights in a row.", xp: 3, done: (c) => winStreak(c) >= 10 },
  // Climbing
  { id: "contender", name: "Contender", description: "Break into the top 5 of your division.", xp: 1, done: (c) => { const r = rankOf(c.circuit, PLAYER); return r >= 0 && r < 5; } },
  { id: "amateur_champ", name: "Amateur Champion", description: "Win the amateur belt.", xp: 2, done: (c) => heldBelt(c, "amateur") },
  { id: "signed", name: "Signed", description: "Sign with the regional promotion.", xp: 1, done: (c) => reached(c, "regional") },
  { id: "regional_champ", name: "Regional Champion", description: "Win the regional belt.", xp: 3, done: (c) => heldBelt(c, "regional") },
  { id: "national", name: "National Stage", description: "Sign with a national league: Snellator, TWO FC or the UHC.", xp: 2, done: (c) => reached(c, "snellator") },
  { id: "uhc", name: "The Show", description: "Sign with the UHC.", xp: 3, done: (c) => reached(c, "uhc") },
  { id: "uhc_champ", name: "King of the Hexagon", description: "Win the UHC belt.", xp: 3, done: (c) => heldBelt(c, "uhc") },
  { id: "defended", name: "Defended", description: "Defend a belt.", xp: 1, done: (c) => champion(c.circuit) === PLAYER && c.circuit.divisions[c.circuit.level].defenses >= 1 },
  { id: "dynasty", name: "Dynasty", description: "Defend a belt 3 times in a row.", xp: 3, done: (c) => champion(c.circuit) === PLAYER && c.circuit.divisions[c.circuit.level].defenses >= 3 },
  { id: "double_champ", name: "Double Champ", description: "Hold belts in two weight classes at once.", xp: 3, done: (c) => heldBelts(c).length >= 2 },
  { id: "triple_champ", name: "Triple Champ", description: "Win belts in three different weight classes.", xp: 3, done: (c) => beltClasses(c).length >= 3 },
  // Training
  { id: "apex", name: "Big Leagues", description: "Train at Kinda Top Team or better.", xp: 1, done: (c) => GYMS[c.training.gym].tier >= 3 },
  { id: "jww", name: "Lab Rat", description: "Train at the Baltic Avenue Laboratory Co-operative.", xp: 2, done: (c) => c.training.gym === "jww" },
  { id: "summit", name: "Top Shelf", description: "Train at the Hexagon Performance Institute.", xp: 2, done: (c) => c.training.gym === "summit" },
  { id: "dagestan", name: "Send Me to Dagestan", description: "Train in Dagestan.", xp: 2, done: (c) => c.training.gym === "dagestan" },
  { id: "student", name: "Student of the Game", description: "Learn 5 new moves.", xp: 1, done: (c) => c.moves.known.filter((id) => id in MOVE_TIERS).length >= 5 },
  { id: "mastered", name: "Mastered", description: "Train an attack or defense to level 3.", xp: 1, done: (c) => c.moves.known.some((id) => maxLevel(getCard(id)) >= 3 && levelOf(c.moves, id) >= 3) },
  { id: "signature", name: "Signature Move", description: "Train an attack or defense all the way to level 5.", xp: 2, done: (c) => c.moves.known.some((id) => levelOf(c.moves, id) >= 5) },
  // The fans
  { id: "fan_favourite", name: "Fan Favourite", description: "Reach 30 popularity.", xp: 1, done: (c) => c.popularity.score >= 30 },
  { id: "money", name: "Money Fight", description: "Beat Money Maywezzer.", xp: 3, secret: true, done: (c) => !!c.sport?.belt && c.sport.sport === "boxing" },
  { id: "pound_for_pound", name: "Pound for Pound", description: "Beat Money Maywezzer in a superfight.", xp: 3, secret: true, done: (c) => c.superfights?.maywezzer === "win" },
  { id: "gold", name: "Gold Medal", description: "Beat Joniel Cormes for Olympic gold.", xp: 3, secret: true, done: (c) => !!c.sport?.belt && c.sport.sport === "wrestling" },
  { id: "world_medal", name: "On the Podium", description: "Win a medal at the World Wrestling Championships.", xp: 2, secret: true, done: (c) => (c.worldsResults ?? []).some((r) => r.finish >= 2) },
  { id: "world_champ", name: "World Champion", description: "Win gold at the World Wrestling Championships.", xp: 3, secret: true, done: (c) => (c.worldsResults ?? []).some((r) => r.finish === 4) },
  { id: "superfight", name: "Superfight", description: "Tap Rolles Royce.", xp: 3, secret: true, done: (c) => !!c.sport?.belt && c.sport.sport === "bjj" },
  { id: "abcd_medal", name: "ABCD Podium", description: "Win a medal at the ABCD.", xp: 2, secret: true, done: (c) => (c.abcd?.results ?? []).some((r) => r.won >= 2) },
  { id: "abcd_gold", name: "ABCD Champion", description: "Win the ABCD.", xp: 3, secret: true, done: (c) => abcdGolds(c.abcd) > 0 },
  { id: "star", name: "Star Power", description: "Reach 500 popularity.", xp: 2, done: (c) => c.popularity.score >= 500 },
];

export const ACHIEVEMENT_INDEX: Record<string, Achievement> = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

/**
 * The career with every achievement it's newly reached marked, its XP paid, and a notice saying so; and any nickname it's
 * earned, and its perks cut back to its slots if its gym's changed (this runs after everything that can change either).
 */
export function awardAchievements(before: Career, fight?: FightResult): Career {
  const c = awardNicknames(fitPerks(before), fight);
  const earned = ACHIEVEMENTS.filter((a) => !(a.id in c.achievements) && a.done(c, fight));
  if (!earned.length) return c;
  const xp = earned.reduce((n, a) => n + a.xp, 0);
  // The in-game month: the last card held (the one you just fought on, after a fight).
  const at = monthOf(c.circuit, c.circuit.held);
  const notice: Notice = {
    from: earned.length > 1 ? "🏅 Achievements" : "🏅 Achievement",
    text: `${earned.map((a) => `${a.name}: ${a.description.replace(/\.$/, "")} (+${a.xp} XP)`).join(". ")}.`,
  };
  return {
    ...c,
    achievements: { ...c.achievements, ...Object.fromEntries(earned.map((a) => [a.id, at])) },
    moves: { ...c.moves, xp: c.moves.xp + xp },
    notices: [...c.notices, notice],
  };
}
