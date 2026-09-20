// A simple scoring bot: estimates where the opponent will end up and values commits accordingly.

import {
  GUARD_FOR_TARGET, attackArc, attackOrigin, enumerateCommits, getCard, hexDistance, hexEquals, hexKey, isRest, neighbours, onBoard, opponentOf,
} from "../engine";
import type { AttackCard, Commit, DefenseCard, FighterId, GameState, Hex, MovementCard, MovePlay } from "../engine";
import { nextRandom } from "../engine/rng";
import type { Bot } from "./types";

type Dist = Map<string, { hex: Hex; p: number }>;

/** Probability distribution over the opponent's final hex: stays put, or steps to a free neighbour. */
function opponentDistribution(state: GameState, oppId: FighterId): Dist {
  const opp = state.fighters[oppId];
  const me = state.fighters[opponentOf(oppId)];
  const dist: Dist = new Map();
  if (state.phase === "ground") {
    dist.set(hexKey(opp.hex), { hex: opp.hex, p: 1 });
    return dist;
  }
  const free = neighbours(opp.hex).filter((h) => onBoard(h, state.config.boardRadius) && !hexEquals(h, me.hex));
  const stayP = hexDistance(opp.hex, me.hex) === 1 ? 0.4 : 0.15;
  dist.set(hexKey(opp.hex), { hex: opp.hex, p: stayP });
  for (const h of free) dist.set(hexKey(h), { hex: h, p: (1 - stayP) / free.length });
  return dist;
}

function scoreCommit(state: GameState, id: FighterId, commit: Commit, oppDist: Dist): number {
  const me = state.fighters[id];
  const opp = state.fighters[opponentOf(id)];
  const hpRatio = me.health / state.config.maxHealth;
  const staminaNeed = (state.config.maxStamina - me.stamina) / state.config.maxStamina;

  const endHex = (plays: MovePlay[]): Hex => {
    let h = me.hex;
    for (const p of plays) if (!isRest(p)) h = p.dest;
    return h;
  };
  const scoreMove = (p: MovePlay): number => {
    if (isRest(p)) return staminaNeed * 1.6;
    const card = getCard(me.hand.movement[p.cardIndex]) as MovementCard;
    const onBottom = state.top !== null && state.top !== id;
    if (card.move === "getup") return onBottom ? 1.3 : hpRatio < opp.health / state.config.maxHealth ? 0.8 : 0.2;
    if (card.move === "pass") return 1.6;
    return 0;
  };

  switch (commit.type) {
    case "attack": {
      const card = getCard(me.hand.attack[commit.cardIndex]) as AttackCard;
      const origin = attackOrigin(state, id, commit.move);
      const arc = attackArc(origin, commit.anchor, card.width, commit.sweep, card.range);
      let pHit = 0;
      for (const cell of oppDist.values()) if (arc.some((h) => hexEquals(h, cell.hex))) pHit += cell.p;
      const needed = GUARD_FOR_TARGET[card.target];
      const guardFactor = needed && opp.guard === needed ? 0.5 : 1;
      // A clean Sub is (near) certain to finish, so value it like a big chunk of health rather than by its stamina number.
      const subValue = card.target === "sub" ? Math.min(opp.stamina, card.staminaDamage ?? 0) * 0.8 + 4 : 0;
      const value = card.damage + subValue + (card.target === "takedown" ? 3 : 0);
      const ev = pHit * value * guardFactor * 1.4 - (1 - pHit) * card.whiffStamina * 0.5;
      // Pairing a guard or a step with the strike is cheap insurance; value it modestly.
      let extra = 0;
      if (commit.move) extra += scoreMove(commit.move) * 0.6 + 0.2;
      if (commit.defenseIndex !== undefined) extra += 0.6;
      // Push harder when ahead on health; hang back when badly behind.
      return ev + extra + (hpRatio - opp.health / state.config.maxHealth) * 1.5;
    }
    case "moveDefend": {
      const def = getCard(me.hand.defense[commit.defenseIndex]) as DefenseCard;
      const endDist = hexDistance(endHex([commit.move]), opp.hex);
      const onBottom = state.top !== null && state.top !== id;
      let s = { high: 1.2, body: 0.9, check: 0.6, sprawl: 0.8, gnp: onBottom ? 1.4 : 0.2, sub: 1.3, getup: onBottom ? 0.3 : 1.0, pass: onBottom ? 0.2 : 1.0 }[def.guard];
      s += me.guard === def.guard ? -0.6 : 0.4; // re-upping the same guard is a parry gamble
      if (state.phase === "standing") s += endDist === 1 ? (hpRatio > 0.4 ? 0.4 : -0.5) : endDist === 2 ? 0.3 : -0.8;
      return s + scoreMove(commit.move);
    }
    case "doubleMove": {
      let s = scoreMove(commit.moves[0]) + scoreMove(commit.moves[1]);
      if (state.phase === "standing") {
        const endDist = hexDistance(endHex(commit.moves), opp.hex);
        const startDist = hexDistance(me.hex, opp.hex);
        if (startDist === 1 && endDist > 1) s += 1.0; // leaving the pocket dodges an attack
        s += endDist === 1 ? 0.7 : endDist === 2 ? 0.4 : -0.8;
        if (hpRatio < 0.3 && endDist >= 2) s += 0.8;
      }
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
    const r = nextRandom(state.rngState ^ (state.turn * 104729) ^ (id + 1) * 31);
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
