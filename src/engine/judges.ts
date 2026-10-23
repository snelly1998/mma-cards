// The judges: three scorecards on the 10-point must system, used when a fight goes the distance.
//
// Every judge gives each round 10 to the fighter who won it and 9 (or 8 for a beating) to the other; a truly even
// round is 10-10. A round is won on the first of these that separates the fighters by a real margin: knockdowns
// (unless the damage went hugely the other way), damage, strikes landed, control time, striking accuracy. Each judge
// has a bias on top of that, and M'al Mamato sometimes just gets it wrong.

import { SHOWBOAT_DAMAGE, SHOWBOAT_STRIKES } from "./perks";
import { nextRandom } from "./rng";
import { sb } from "./tune";
import { computeStats } from "./stats";
import type { FighterStats } from "./stats";
import type { FighterId, GameState } from "./types";

export type JudgeStyle = "damage" | "grappling" | "mamato";

export interface Judge {
  name: string;
  style: JudgeStyle;
  /** What they look for, for the announcer's card. */
  blurb: string;
}

export const JUDGES: Judge[] = [
  { name: "Rex Knuckles", style: "damage", blurb: "Loves damage: splits hairs on it, and enough of it outweighs a knockdown." },
  { name: "Greta Grappleton", style: "grappling", blurb: "Loves the ground game: takedowns, passes, sub attempts and control come right after knockdowns." },
  { name: "M'al Mamato", style: "mamato", blurb: "Goes by the book. Mostly. Sometimes he scores a fight nobody else saw." },
];

/** One thing a judge compares, and how big a gap counts. */
interface Criterion {
  value: (s: FighterStats) => number;
  margin: number;
}

const DAMAGE: Criterion = { value: (s) => s.damage, margin: 2 };
const STRIKES: Criterion = { value: (s) => s.strikesLanded, margin: 1 };
const CONTROL: Criterion = { value: (s) => s.control, margin: 15 };
const ACCURACY: Criterion = { value: (s) => (s.strikesThrown ? s.strikesLanded / s.strikesThrown : 0), margin: 0.05 };
/** Ground work in seconds of control: takedowns, passes and sub attempts count as time on top. */
const GRAPPLING: Criterion = { value: (s) => s.control + 30 * s.takedownsLanded + 20 * s.passes + 15 * s.subAttempts, margin: 15 };

/** Each judge's order after knockdowns, and how much damage it takes to outweigh a knockdown. */
const BIAS: Record<JudgeStyle, { order: Criterion[]; outweighKnockdown: (kdSideDamage: number) => number }> = {
  mamato: { order: [DAMAGE, STRIKES, CONTROL, ACCURACY], outweighKnockdown: (d) => Math.max(10, 2 * d) },
  damage: { order: [{ ...DAMAGE, margin: 1 }, STRIKES, CONTROL, ACCURACY], outweighKnockdown: (d) => Math.max(6, 1.5 * d) },
  grappling: { order: [GRAPPLING, DAMAGE, STRIKES, CONTROL, ACCURACY], outweighKnockdown: (d) => Math.max(10, 2 * d) },
};

export interface Scorecard {
  judge: string;
  style: JudgeStyle;
  /** Per round, [fighter 0, fighter 1]. */
  rounds: [number, number][];
  total: [number, number];
  /** Rounds this judge gave to the wrong fighter (M'al Mamato only, and only on a bad night). */
  botched: number[];
}

export type Verdict = "unanimous" | "split" | "majority" | "unanimous draw" | "majority draw" | "split draw";

export interface Decision {
  cards: Scorecard[];
  winner: FighterId | "draw";
  verdict: Verdict;
}

/** Who takes the round on this judge's card, or null for a dead-even round. */
function roundWinner(a: FighterStats, b: FighterStats, style: JudgeStyle): FighterId | null {
  const bias = BIAS[style];
  const kd = a.knockdowns - b.knockdowns;
  if (kd !== 0) {
    const [w, l] = kd > 0 ? [a, b] : [b, a];
    const outweighed = l.damage - w.damage >= bias.outweighKnockdown(w.damage);
    const side: FighterId = kd > 0 ? 0 : 1;
    return outweighed ? (side === 0 ? 1 : 0) : side;
  }
  for (const c of bias.order) {
    const d = c.value(a) - c.value(b);
    if (Math.abs(d) >= c.margin) return d > 0 ? 0 : 1;
  }
  return null;
}

/** One judge's score for one round. */
export function scoreRound(round: [FighterStats, FighterStats], style: JudgeStyle): [number, number] {
  const winner = roundWinner(round[0], round[1], style);
  if (winner === null) return [10, 10];
  const loser: FighterId = winner === 0 ? 1 : 0;
  const [w, l] = [round[winner], round[loser]];
  // A beating: two more knockdowns, or more than double the damage by a wide margin.
  const lopsided = w.knockdowns - l.knockdowns >= 2 || (w.damage >= 2 * l.damage && w.damage - l.damage >= 12);
  const score: [number, number] = [10, 10];
  score[loser] = lopsided ? 8 : 9;
  return score;
}

/** The three judges' cards for a fight that went the distance. Uses (and advances) `rngState` for M'al Mamato. */
export function judgeFight(state: GameState, rngState: number): { decision: Decision; rngState: number } {
  // A Showboat plays to the judges: every round, they see a bit more damage and one more strike than there was.
  const show = (s: FighterStats, id: FighterId): FighterStats =>
    state.fighters[id].perks?.includes("showboat") ? { ...s, damage: s.damage + sb(SHOWBOAT_DAMAGE), strikesLanded: s.strikesLanded + SHOWBOAT_STRIKES } : s;
  const rounds = computeStats(state).slice(1).map(([a, b]): [FighterStats, FighterStats] => [show(a, 0), show(b, 1)]);
  let rng = rngState;
  const roll = () => {
    const r = nextRandom(rng);
    rng = r.state;
    return r.value;
  };

  const cards = JUDGES.map((j): Scorecard => {
    const scores = rounds.map((r) => scoreRound(r, j.style));
    const botched: number[] = [];
    // A bad night for M'al Mamato: a coin flip decides whether he watches a different fight.
    if (j.style === "mamato" && roll() < 0.5) {
      for (let i = 0; i < scores.length; i++) if (roll() < 0.5) botched.push(i);
      if (botched.length === 0) botched.push(Math.floor(roll() * scores.length));
      for (const i of botched) {
        const [x, y] = scores[i];
        // Hand the round to the other fighter; an even round goes to whoever he thinks he saw.
        scores[i] = x === y ? (roll() < 0.5 ? [10, 9] : [9, 10]) : [y, x];
      }
    }
    const total = scores.reduce<[number, number]>((t, s) => [t[0] + s[0], t[1] + s[1]], [0, 0]);
    return { judge: j.name, style: j.style, rounds: scores, total, botched };
  });

  const votes = cards.map((c): FighterId | "draw" => (c.total[0] === c.total[1] ? "draw" : c.total[0] > c.total[1] ? 0 : 1));
  const count = (v: FighterId | "draw") => votes.filter((x) => x === v).length;
  let winner: FighterId | "draw" = "draw";
  let verdict: Verdict;
  if (count(0) >= 2 || count(1) >= 2) {
    winner = count(0) >= 2 ? 0 : 1;
    const other = winner === 0 ? 1 : 0;
    verdict = count(winner) === 3 ? "unanimous" : count(other) === 1 ? "split" : "majority";
  } else {
    verdict = count("draw") === 3 ? "unanimous draw" : count("draw") === 2 ? "majority draw" : "split draw";
  }
  return { decision: { cards, winner, verdict }, rngState: rng };
}
