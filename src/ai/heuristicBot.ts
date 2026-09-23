// A simple scoring bot: estimates where the opponent will end up and values commits accordingly.

import {
  GUARD_FOR_TARGET, attackArc, attackOrigin, enumerateCommits, getCard, hexDistance, hexEquals, hexKey, isCardMove, isLocked, isRest,
  neighbours, onBoard, opponentOf,
} from "../engine";
import type { Area, AttackCard, Commit, DefenseCard, FighterId, GameState, Hex, MovementCard, MovePlay, Target } from "../engine";
import { nextRandom } from "../engine/rng";
import type { Bot } from "./types";

type Dist = Map<string, { hex: Hex; p: number }>;

/** Every tunable number in the bot. `sim/tune` style experiments pit a variant against the defaults. */
export interface BotWeights {
  /** Chance the opponent stays on their hex when touching / at range. */
  stayAdjacent: number;
  stayFar: number;
  /** Attack EV: expected value × this, minus whiff stamina × whiffPenalty on a miss. */
  aggression: number;
  whiffPenalty: number;
  /** Rest value per point of missing stamina fraction (winded uses restWinded). */
  rest: number;
  restWinded: number;
  standUp: number;
  /** Health-lead term: push when ahead, hang back when behind. */
  leadPush: number;
  /** Value of grapples landing (on top of their damage). */
  takedown: number;
  trip: number;
  clinch: number;
  /** Knocking down (breaking an area) standing / in the clinch, and on the ground (debuff only). */
  breakStanding: number;
  breakGround: number;
  /** Punching a downed opponent into mount (half that if their guard stops the mount). */
  downedPunch: number;
  /** Sub: flat finish value + per point of stamina drained. */
  subFlat: number;
  subPerDrain: number;
  /** Positional movement values. */
  passClinch: number;
  passToMount: number;
  escapeMount: number;
  reversal: number;
  getupBottom: number;
  getupMounted: number;
  breakPinned: number;
  /** Guard base scores. */
  guardHigh: number;
  guardBody: number;
  guardCheck: number;
  guardSprawl: number;
  guardSlip: number;
  guardTrip: number;
  guardSub: number;
  guardGnpBottom: number;
  guardGnpMounted: number;
  guardDefendPass: number;
  /** Standing spacing. */
  leavePocket: number;
  endAdjacent: number;
  endTwo: number;
  endFar: number;
  /**
   * Submission defence, scaled by `subDanger` (0 safe → 1 one clean Sub from tapping; see `submissionDanger`):
   * value of holding Sub Block, of getting up / resting out of range, and a penalty on attacking (it drops the guard).
   */
  dangerSubBlock: number;
  dangerGetup: number;
  dangerRest: number;
  dangerAttack: number;
  /** Soft-pick decay among the top 4 (lower = greedier). */
  pickDecay: number;
}

/**
 * A fighting style layered on top of the weights: flat bonuses / penalties per card, and where a standing fighter
 * likes to be at the end of the turn.
 */
export interface BotStyle {
  /** Bonus for playing each card id (attack, defense or movement). Attack bonuses scale with the chance to land. */
  cards: Record<string, number>;
  /** Standing: bonus for ending the turn touching, two hexes away, or further. */
  range: { adjacent: number; two: number; far: number };
}

export const NO_STYLE: BotStyle = { cards: {}, range: { adjacent: 0, two: 0, far: 0 } };

/** Tuned by self-play: this set beat the previous hand-set weights 55% over 1,000 games (seeds 77000+, both seats). */
export const DEFAULT_WEIGHTS: BotWeights = {
  stayAdjacent: 0.6, stayFar: 0.15,
  aggression: 1.4, whiffPenalty: 0.25,
  rest: 1.6, restWinded: 2.4, standUp: 3,
  leadPush: 0.75,
  takedown: 3, trip: 3, clinch: 4,
  breakStanding: 4, breakGround: 2,
  downedPunch: 4,
  subFlat: 4, subPerDrain: 0.4,
  passClinch: 4, passToMount: 3.5, escapeMount: 4.5, reversal: 2.5, getupBottom: 2.2, getupMounted: 3.5, breakPinned: 2.5,
  guardHigh: 1.2, guardBody: 0.9, guardCheck: 0.6, guardSprawl: 0.8, guardSlip: 0.7, guardTrip: 0.8, guardSub: 1.3,
  guardGnpBottom: 1.4, guardGnpMounted: 2.2, guardDefendPass: 2,
  leavePocket: 1.6, endAdjacent: 0.35, endTwo: 0.4, endFar: -0.4,
  // Tuned by self-play: beats the same bot without them 54% over 1,000 games, and gets tapped 6% of fights vs 17%.
  dangerSubBlock: 6, dangerGetup: 2, dangerRest: 1.5, dangerAttack: 0,
  pickDecay: 0.45,
};

/** The sub card's drain: how much stamina one clean Submission takes. */
const SUB_DRAIN = (getCard("sub") as AttackCard).staminaDamage ?? 0;

/**
 * How close `id` is to being submitted, from public information only (never the opponent's hand): 0 when the
 * opponent can't submit right now (not on the ground, stuck under mount, or too tired to pay for it), 1 when a single
 * clean Sub would tap them, 0.5 when they're within four stamina of that.
 */
export function submissionDanger(state: GameState, id: FighterId): number {
  if (state.phase !== "ground") return 0;
  const opp = opponentOf(id);
  if (state.mount && state.top === id) return 0; // they're under mount: no subs from there
  if (state.fighters[opp].stamina < (getCard("sub") as AttackCard).stamina) return 0;
  const sta = state.fighters[id].stamina;
  return sta <= SUB_DRAIN ? 1 : sta <= SUB_DRAIN + 4 ? 0.5 : 0;
}

const AREA_OF: Partial<Record<Target, Area>> = { head: "head", body: "body", legs: "legs", gnp: "head" };

/** Probability distribution over the opponent's final hex: stays put, or steps to a free neighbour. */
function opponentDistribution(state: GameState, oppId: FighterId, W: BotWeights): Dist {
  const opp = state.fighters[oppId];
  const me = state.fighters[opponentOf(oppId)];
  const dist: Dist = new Map();
  // Locked together (clinch / ground), or knocked down: they aren't going anywhere.
  if (isLocked(state) || opp.downed) {
    dist.set(hexKey(opp.hex), { hex: opp.hex, p: 1 });
    return dist;
  }
  const free = neighbours(opp.hex).filter((h) => onBoard(h, state.config.boardRadius) && !hexEquals(h, me.hex));
  const stayP = hexDistance(opp.hex, me.hex) === 1 ? W.stayAdjacent : W.stayFar;
  dist.set(hexKey(opp.hex), { hex: opp.hex, p: stayP });
  for (const h of free) dist.set(hexKey(h), { hex: h, p: (1 - stayP) / free.length });
  return dist;
}

function scoreCommit(state: GameState, id: FighterId, commit: Commit, oppDist: Dist, W: BotWeights, style: BotStyle): number {
  const me = state.fighters[id];
  const opp = state.fighters[opponentOf(id)];
  const hpRatio = me.health / me.maxHealth;
  const staminaNeed = (state.config.maxStamina - me.stamina) / state.config.maxStamina;
  const onTop = state.top === id;
  const onBottom = state.top !== null && !onTop;
  const clinch = state.phase === "clinch";
  const mount = state.phase === "ground" && state.mount;
  const danger = submissionDanger(state, id);

  const bias = (cardId: string) => style.cards[cardId] ?? 0;
  const rangeBonus = (h: Hex): number => {
    if (state.phase !== "standing" || me.downed || opp.downed) return 0;
    const d = hexDistance(h, opp.hex);
    return d === 1 ? style.range.adjacent : d === 2 ? style.range.two : style.range.far;
  };
  const endHex = (plays: MovePlay[]): Hex => {
    let h = me.hex;
    for (const p of plays) if (isCardMove(p)) h = p.dest;
    return h;
  };
  const scoreMove = (p: MovePlay): number => {
    // Winded: Rest is the only stamina coming back, so it's worth more.
    if (isRest(p)) return staminaNeed * (me.broken.body ? W.restWinded : W.rest) + danger * W.dangerRest;
    if (!isCardMove(p)) return W.standUp; // stand up from a knockdown before they punch you into mount
    const card = getCard(me.hand.movement[p.cardIndex]) as MovementCard;
    return scoreCardMove(card) + bias(card.id);
  };
  const scoreCardMove = (card: MovementCard): number => {
    // Positional moves are scored against attacks worth ~5, so a good position has to be worth about as much.
    if (card.move === "getup") return (onBottom ? (mount ? W.getupMounted : W.getupBottom) : hpRatio < opp.health / opp.maxHealth ? 0.8 : 0.2) + danger * W.dangerGetup;
    if (card.move === "pass") {
      if (clinch) return W.passClinch; // turn them: dominant strikes crit
      if (onTop) return W.passToMount; // to mount: every GnP crits from here
      return mount ? W.escapeMount : W.reversal; // escape mount / reverse
    }
    if (card.move === "break") return onBottom ? W.breakPinned : 0.1;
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
      let factor = needed && opp.guard === needed ? 0.5 : 1;
      // Head movement is public: head strikes slip, everything else crits.
      if (opp.guard === "slip" && !opp.downed) factor = card.target === "head" ? 0 : 1.5;
      if (card.strike === "punch" && opp.broken.head) factor *= 1.5;
      if (me.counterReady && !(needed && opp.guard === needed)) factor *= 1.5; // slipped last turn: clean hits crit
      if (mount && onTop && card.target === "gnp") factor *= 1.5;
      if (clinch && onTop) factor *= 1.5;
      const dmg = card.damage * factor;
      // A clean Sub is (near) certain to finish, so value it like a big chunk of health rather than by its stamina number.
      const subValue = card.target === "sub" ? Math.min(opp.stamina, card.staminaDamage ?? 0) * W.subPerDrain + W.subFlat : 0;
      // Breaking an area knocks them down (standing / clinch) and debuffs them for the round.
      const area = AREA_OF[card.target];
      const breakValue = area && opp.areas[area] <= dmg ? (state.phase === "ground" ? W.breakGround : W.breakStanding) : 0;
      // Punching a downed fighter who stays down: into mount, or just on top if their guard takes it.
      const downedValue = opp.downed ? W.downedPunch * (needed && opp.guard === needed ? 0.5 : 1) : 0;
      const grapple = card.target === "takedown" ? W.takedown : card.target === "trip" ? W.trip : card.target === "clinch" ? W.clinch : 0;
      const value = dmg + subValue + breakValue + downedValue + grapple * factor;
      const ev = pHit * value * W.aggression - (1 - pHit) * card.whiffStamina * W.whiffPenalty;
      const extra = commit.move ? scoreMove(commit.move) * 0.6 + 0.2 : 0;
      // Push harder when ahead on health; hang back when badly behind.
      const styled = bias(card.id) * pHit + rangeBonus(origin);
      return ev + extra + styled + (hpRatio - opp.health / opp.maxHealth) * W.leadPush - danger * W.dangerAttack;
    }
    case "moveDefend": {
      const def = getCard(me.hand.defense[commit.defenseIndex]) as DefenseCard;
      const endDist = hexDistance(endHex([commit.move]), opp.hex);
      const scores: Record<DefenseCard["guard"], number> = {
        high: W.guardHigh + (me.broken.head ? 0.4 : 0),
        body: W.guardBody,
        check: W.guardCheck,
        sprawl: W.guardSprawl,
        // Slipping is a read: good vs head hunting, but it's public and body shots crit through it.
        slip: me.areas.body <= 4 ? -0.5 : W.guardSlip + (me.broken.head ? 0.6 : 0),
        trip: W.guardTrip,
        gnp: onBottom ? (mount ? W.guardGnpMounted : W.guardGnpBottom) : 0.2,
        sub: W.guardSub + danger * W.dangerSubBlock,
        getup: onBottom ? 0.3 : 1.0,
        pass: onBottom ? 0.2 : clinch ? W.guardDefendPass : mount ? 1.5 : 1.2,
      };
      let s = scores[def.guard];
      s += me.guard === def.guard ? -0.6 : 0.4; // re-upping the same guard is a parry gamble
      if (state.phase === "standing" && !me.downed) s += endDist === 1 ? (hpRatio > 0.4 ? 0.4 : -0.5) : endDist === 2 ? 0.3 : -0.8;
      return s + scoreMove(commit.move) + bias(def.id) + rangeBonus(endHex([commit.move]));
    }
    case "doubleMove": {
      const [a, b] = commit.moves;
      // Two position changes in one commit (getup + pass, break + pass) collide with each other: a self-stalemate.
      const positional = (p: MovePlay) => isCardMove(p) && ["getup", "pass", "break"].includes((getCard(me.hand.movement[p.cardIndex]) as MovementCard).move);
      if (positional(a) && positional(b)) return -5;
      let s = scoreMove(a) + scoreMove(b);
      if (state.phase === "standing" && !me.downed) {
        const endDist = hexDistance(endHex(commit.moves), opp.hex);
        const startDist = hexDistance(me.hex, opp.hex);
        if (opp.downed) s += endDist === 1 ? 0.8 : -0.4; // get over them before they stand
        else if (startDist === 1 && endDist > 1) s += W.leavePocket; // leaving the pocket dodges an attack
        s += endDist === 1 ? W.endAdjacent : endDist === 2 ? W.endTwo : W.endFar;
        if (hpRatio < 0.3 && endDist >= 2) s += 0.8;
      }
      return s + rangeBonus(endHex(commit.moves));
    }
  }
}

export function makeHeuristicBot(W: BotWeights = DEFAULT_WEIGHTS, name = "Heuristic", style: BotStyle = NO_STYLE): Bot {
  return { name, choose: (state, id) => choose(state, id, W, style) };
}

export const heuristicBot: Bot = makeHeuristicBot();

function choose(state: GameState, id: FighterId, W: BotWeights, style: BotStyle): Commit {
  const options = enumerateCommits(state, id);
  const oppDist = opponentDistribution(state, opponentOf(id), W);
  const scored = options.map((c) => ({ c, s: scoreCommit(state, id, c, oppDist, W, style) }));
  scored.sort((a, b) => b.s - a.s);
  // Soft pick among the top few so the bot isn't fully predictable.
  const top = scored.slice(0, Math.min(4, scored.length));
  const r = nextRandom(state.rngState ^ (state.turn * 104729) ^ (id + 1) * 31);
  const weights = top.map((_, i) => Math.pow(W.pickDecay, i));
  const total = weights.reduce((a, b) => a + b, 0);
  let x = r.value * total;
  for (let i = 0; i < top.length; i++) {
    x -= weights[i];
    if (x <= 0) return top[i].c;
  }
  return top[0].c;
}
