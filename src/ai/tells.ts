// Tells: now and then a CPU fighter gives away what they're about to do. The line is vague but always true, since
// it's read from the commit they're really going to play. How often it happens is the fighter's tell chance: sloppier
// fighters give more away.

import { getCard, isRest, isStandUp } from "../engine";
import type { AttackCard, Commit, DefenseCard, FighterId, GameState, GuardKind, MovePlay, MovementCard } from "../engine";
import { nextRandom } from "../engine/rng";

/** Whether this turn's tell shows: seeded by the fight, so a reload doesn't reroll it. */
export function tellShows(state: GameState, chance: number): boolean {
  if (chance <= 0) return false;
  return nextRandom(state.rngState ^ (state.turn * 7919) ^ 0x7e11).value < chance;
}

const GUARD_TELLS: Record<GuardKind, string> = {
  high: "Their hands are creeping up to their chin.",
  body: "They're tucking their elbows in.",
  check: "Their lead leg looks light, ready to lift.",
  sprawl: "Their hips are loaded, like they expect a shot.",
  slip: "Their head's starting to bob.",
  trip: "They're widening their stance.",
  gnp: "They're covering up.",
  sub: "They're tucking their arms in tight.",
  getup: "They're getting heavy on the hips.",
  pass: "They're locking the position down.",
};

function attackTell(c: AttackCard): string {
  switch (c.target) {
    case "takedown": return "They're dropping their level.";
    case "clinch": return "They're reaching for a collar tie.";
    case "trip": return "They're hooking a leg behind yours.";
    case "sub": return "They're hunting for a limb.";
    case "gnp": return "They're posting up to strike.";
  }
  const heavy = c.damage >= 6 ? "They're loading up something big" : "They're setting something up";
  const where = { head: "their eyes are on your chin", body: "they keep glancing at your body", legs: "their weight's shifting, like something's going low" }[c.target];
  return `${heavy}: ${where}.`;
}

function moveTell(state: GameState, id: FighterId, m: MovePlay): string {
  if (isRest(m)) return "They're breathing hard: looks like they want a breather.";
  if (isStandUp(m)) return "They're getting a foot under them.";
  const c = getCard(state.fighters[id].hand.movement[m.cardIndex]) as MovementCard;
  switch (c.move) {
    case "getup": return "They're looking to scramble up.";
    case "pass": return state.phase === "clinch" ? "They're trying to turn you." : "They're working to pass.";
    case "break": return "They're looking to break away.";
    default: return "They're light on their feet: looking to move.";
  }
}

/** The tell for a commit: what gives it away, in a line. */
export function describeTell(state: GameState, id: FighterId, commit: Commit): string {
  const hand = state.fighters[id].hand;
  if (commit.type === "attack") return attackTell(getCard(hand.attack[commit.cardIndex]) as AttackCard);
  if (commit.type === "moveDefend") return GUARD_TELLS[(getCard(hand.defense[commit.defenseIndex]) as DefenseCard).guard];
  return moveTell(state, id, commit.moves.find((m) => !isRest(m)) ?? commit.moves[0]);
}
