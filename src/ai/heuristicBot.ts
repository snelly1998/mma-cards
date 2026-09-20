// A simple scoring bot: estimates where the opponent will end up and values commits accordingly.

import {
  attackArc, enumerateCommits, getCard, hexDistance, hexEquals, hexKey, neighbours, onBoard, opponentOf,
} from "../engine";
import type { AttackCard, Commit, DefenseCard, FighterId, GameState, GuardKind, Hex, Target } from "../engine";
import { nextRandom } from "../engine/rng";
import type { Bot } from "./types";

const GUARD_FOR_TARGET: Record<Target, GuardKind> = { head: "high", body: "body", legs: "check" };

/** Probability distribution over the opponent's final hex: stays put, or steps to a free neighbour. */
function opponentDistribution(state: GameState, oppId: FighterId): Map<string, { hex: Hex; p: number }> {
  const opp = state.fighters[oppId];
  const me = state.fighters[opponentOf(oppId)];
  const free = neighbours(opp.hex).filter((h) => onBoard(h, state.config.boardRadius) && !hexEquals(h, me.hex));
  const dist = new Map<string, { hex: Hex; p: number }>();
  const stayP = hexDistance(opp.hex, me.hex) === 1 ? 0.4 : 0.15;
  dist.set(hexKey(opp.hex), { hex: opp.hex, p: stayP });
  for (const h of free) dist.set(hexKey(h), { hex: h, p: (1 - stayP) / free.length });
  return dist;
}

function scoreCommit(state: GameState, id: FighterId, commit: Commit, oppDist: Map<string, { hex: Hex; p: number }>): number {
  const me = state.fighters[id];
  const opp = state.fighters[opponentOf(id)];
  const hpRatio = me.health / state.config.maxHealth;

  switch (commit.type) {
    case "rest":
      return 0;
    case "attack": {
      const card = getCard(me.hand.attack[commit.cardIndex]) as AttackCard;
      const arc = attackArc(me.hex, commit.anchor, card.width, commit.sweep);
      let pHit = 0;
      for (const cell of oppDist.values()) if (arc.some((h) => hexEquals(h, cell.hex))) pHit += cell.p;
      const guardFactor = opp.guard === GUARD_FOR_TARGET[card.target] ? 0.5 : 1;
      const ev = pHit * card.damage * guardFactor * 1.4 - (1 - pHit) * card.whiffStamina * 0.5;
      // Push harder when ahead on health; hang back when badly behind.
      return ev + (hpRatio - opp.health / state.config.maxHealth) * 1.5;
    }
    case "moveDefend": {
      const def = getCard(me.hand.defense[commit.defenseIndex]) as DefenseCard;
      const endDist = hexDistance(commit.move.dest, opp.hex);
      // Guard value: cover heads by default, more so when low on health.
      let s = def.guard === "high" ? 1.2 : def.guard === "body" ? 0.9 : 0.6;
      s += me.guard === def.guard ? -0.6 : 0.4; // re-upping the same guard is a parry gamble
      s += endDist === 1 ? (hpRatio > 0.4 ? 0.4 : -0.5) : endDist === 2 ? 0.3 : -0.8;
      return s;
    }
    case "doubleMove": {
      const endDist = hexDistance(commit.moves[1].dest, opp.hex);
      const startDist = hexDistance(me.hex, opp.hex);
      let s = 0;
      if (startDist === 1) s += 1.0; // leaving the pocket dodges an attack
      s += endDist === 1 ? 0.7 : endDist === 2 ? 0.4 : -0.8;
      if (hpRatio < 0.3 && endDist >= 2) s += 0.8;
      s -= 0.2 * (commit.moves[0].cardIndex === commit.moves[1].cardIndex ? 1 : 0);
      return s;
    }
  }
}

export const heuristicBot: Bot = {
  name: "Heuristic",
  choose(state, id) {
    const options = enumerateCommits(state, id);
    const oppDist = opponentDistribution(state, opponentOf(id));
    const scored = options.map((c) => ({ c, s: scoreCommit(state, id, c, oppDist) }));
    scored.sort((a, b) => b.s - a.s);
    // Soft pick among the top few so the bot isn't fully predictable.
    const top = scored.slice(0, Math.min(4, scored.length));
    let rng = state.rngState ^ (state.turn * 104729) ^ (id + 1) * 31;
    const r = nextRandom(rng);
    const weights = top.map((_, i) => Math.pow(0.45, i));
    const total = weights.reduce((a, b) => a + b, 0);
    let x = r.value * total;
    for (let i = 0; i < top.length; i++) {
      x -= weights[i];
      if (x <= 0) return top[i].c;
    }
    return top[0].c;
  },
};
