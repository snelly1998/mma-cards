// Legality: what a fighter may do given the current state. Pure functions.
import { legalIn } from "./rulesets";

import { getCard } from "./cards";
import {
  directionTo, hexAdd, hexDistance, hexEquals, hexSub, hexToPixel, neighbour, neighbours, onBoard,
} from "./hex";
import type { Hex } from "./hex";
import { isCardMove, isRest, isStandUp } from "./types";
import type { AttackCard, Card, Commit, FighterId, GameState, GuardKind, MovementCard, MovePlay, Sweep, Target } from "./types";

export function opponentOf(id: FighterId): FighterId {
  return id === 0 ? 1 : 0;
}

/** Which guard stops this attack: its own, or the usual one for its target. */
export function guardFor(card: AttackCard): GuardKind | null {
  return card.guardedBy ?? GUARD_FOR_TARGET[card.target];
}

/** Which guard stops an attack aimed at `target`. */
export const GUARD_FOR_TARGET: Record<Target, GuardKind | null> = {
  head: "high", body: "body", legs: "check", takedown: "sprawl", clinch: "sprawl", trip: "trip", gnp: "gnp", sub: "sub",
};

/** Clinch and ground: the fighters are locked together, so attacks always reach and nobody moves hexes. */
export function isLocked(state: GameState): boolean {
  return state.phase !== "standing";
}

/** "top" / "bottom" for the ground and clinch (top = dominant in the clinch); null when standing. */
export function positionOf(state: GameState, id: FighterId): "top" | "bottom" | null {
  return state.top === null ? null : state.top === id ? "top" : "bottom";
}

/** Speed a hobbled fighter (legs broken this round) loses on every attack. */
export const HOBBLED_SPEED_PENALTY = 1;

/** Attack speed after conditions: a hobbled fighter is slower. */
export function effectiveSpeed(state: GameState, id: FighterId, card: AttackCard): number {
  return card.speed - (state.fighters[id].broken.legs ? HOBBLED_SPEED_PENALTY : 0);
}

/**
 * A card's phase and position requirement against the current state, plus the situational bans: a downed fighter
 * plays no attacks or movement cards (they Stand Up or Rest), the bottom of mount can't submit, the top of mount has
 * nowhere further to pass, and mount-only attacks need mount.
 */
export function cardUsable(state: GameState, id: FighterId, card: Card): boolean {
  if (card.phase !== state.phase) return false;
  if (!legalIn(state.config.ruleset, card.id)) return false;
  const pos = positionOf(state, id);
  if (card.requires && pos !== card.requires) return false;
  if (state.fighters[id].downed && card.kind !== "defense") return false;
  if (card.kind === "attack" && card.mountOnly && !(state.phase === "ground" && state.mount && pos === "top")) return false;
  if (card.kind === "attack" && card.crucifix && state.crucifix) return false;
  if (state.phase === "ground" && state.mount) {
    if (card.kind === "attack" && (card.target === "sub" || card.target === "gnp" || card.target === "trip") && pos === "bottom") return false;
    if (card.kind === "movement" && card.move === "pass" && pos === "top") return false;
    // Nobody stands up from under mount: escape to guard with a Pass first.
    if (card.kind === "movement" && card.move === "getup" && pos === "bottom") return false;
  }
  return true;
}

/**
 * The hexes an attack covers, in the order the strike travels: it starts at the anchor and sweeps
 * `width` hexes clockwise or counter-clockwise around the attacker. Each direction extends `range` hexes out.
 */
export function attackArc(attacker: Hex, anchor: Hex, width: 1 | 2 | 3, sweep: Sweep, range = 1): Hex[] {
  const dir = directionTo(attacker, anchor);
  if (dir < 0) return [];
  const rot = sweepRotation(sweep);
  const out: Hex[] = [];
  for (let i = 0; i < width; i++) {
    let h = attacker;
    for (let step = 0; step < range; step++) {
      h = neighbour(h, dir + i * rot);
      out.push(h);
    }
  }
  return out;
}

/**
 * Which way a sweeping strike travels, given where it's thrown from relative to the fighter's facing
 * (facing = toward the opponent). A hook from the right swings counter-clockwise across the front,
 * one from the left swings clockwise. Aimed straight ahead (or behind) it's the thrower's choice.
 */
export function naturalSweeps(me: Hex, opp: Hex, anchor: Hex): Sweep[] {
  const f = hexToPixel(hexSub(opp, me), 1);
  const a = hexToPixel(hexSub(anchor, me), 1);
  const cross = f.x * a.y - f.y * a.x; // >0: anchor is clockwise of facing (the right side on screen)
  if (Math.abs(cross) < 1e-9) return ["cw", "ccw"];
  return cross > 0 ? ["ccw"] : ["cw"];
}

export function sweepRotation(sweep: Sweep): 1 | -1 {
  return sweep === "cw" ? 1 : -1;
}

/** +1 if moving from→to travels clockwise around `centre` (screen coordinates), -1 if counter-clockwise, 0 if neither. */
export function angularDirection(centre: Hex, from: Hex, to: Hex): 1 | -1 | 0 {
  const a = hexToPixel(hexSub(from, centre), 1);
  const b = hexToPixel(hexSub(to, centre), 1);
  const cross = a.x * b.y - a.y * b.x; // y points down on screen, so positive = clockwise
  return cross > 1e-9 ? 1 : cross < -1e-9 ? -1 : 0;
}

export interface MovementVsStrike {
  /** The mover crossed an arc hex while travelling against the sweep: the strike catches them mid-move. */
  caughtPassing: boolean;
  /** The mover moved into the strike (closed distance, or moved against the sweep): clean hits crit. */
  intoStrike: boolean;
}

/** How a defender's movement path (start hex first) interacts with an attack. `width` 1 has no sweep. */
export function movementVsStrike(attacker: Hex, arc: Hex[], width: number, sweep: Sweep, path: Hex[]): MovementVsStrike {
  const inArc = (h: Hex) => arc.some((a) => hexEquals(a, h));
  const rot = width > 1 ? sweepRotation(sweep) : 0;
  let caughtPassing = false;
  let against = false;
  for (let i = 1; i < path.length; i++) {
    if (rot === 0) break;
    const ang = angularDirection(attacker, path[i - 1], path[i]);
    if (ang === -rot && inArc(path[i])) {
      against = true;
      if (i < path.length - 1) caughtPassing = true; // ended elsewhere but passed through
    }
  }
  const closed = path.length > 1 && hexDistance(path[path.length - 1], attacker) < hexDistance(path[0], attacker);
  return { caughtPassing, intoStrike: closed || against };
}

/** Legal destinations for a movement card from `from`, with the opponent at `opp`. */
export function legalMoveDests(state: GameState, id: FighterId, card: MovementCard, from: Hex, opp: Hex): Hex[] {
  if (!cardUsable(state, id, card)) return [];
  const radius = state.config.boardRadius;
  const free = (h: Hex) => onBoard(h, radius) && !hexEquals(h, opp);
  const dist = hexDistance(from, opp);
  switch (card.move) {
    case "step":
      return neighbours(from).filter(free);
    case "circle":
      return neighbours(from).filter((h) => free(h) && hexDistance(h, opp) === dist);
    case "retreat":
      return neighbours(from).filter((h) => free(h) && hexDistance(h, opp) > dist);
    case "lunge":
      if (state.fighters[id].broken.legs) return []; // hobbled
      return neighbours(from)
        .filter(free)
        .map((mid) => hexAdd(mid, hexSub(mid, from)))
        .filter(free);
    case "getup":
    case "pass":
    case "break":
      // Non-spatial: you stay on your hex; the phase / position change is resolved by the engine.
      return [from];
  }
}

export interface AttackOption {
  cardIndex: number;
  card: AttackCard;
  anchor: Hex;
  sweep: Sweep;
  arc: Hex[];
}

/**
 * Which movement an attack can be thrown with. Standing: straights go with any movement slot (including Rest);
 * hooks and sweeps only with a Circle — you swing as you come around. On the ground attacks are always solo.
 */
export function canMoveWith(card: AttackCard, move: MovementCard | "rest" | null): boolean {
  if (card.phase !== "standing") return false;
  if (card.width === 1) return true;
  return move !== null && move !== "rest" && move.move === "circle";
}

/** The movement card behind a movement slot, or "rest" for a cardless slot (Rest / Stand Up). */
export function movePlayCard(state: GameState, id: FighterId, play: MovePlay): MovementCard | "rest" {
  return isCardMove(play) ? (getCard(state.fighters[id].hand.movement[play.cardIndex]) as MovementCard) : "rest";
}

/** Where an attack commit strikes from: after its own movement slot, if any. */
export function attackOrigin(state: GameState, id: FighterId, move: MovePlay | undefined): Hex {
  return move && isCardMove(move) ? move.dest : state.fighters[id].hex;
}

/**
 * Attack options from `origin` (the fighter's hex, or the destination of a movement in the same commit)
 * with `staminaLeft` after that movement. With a movement, only straights are offered.
 */
export function legalAttacks(state: GameState, id: FighterId, origin?: Hex, staminaLeft?: number, withMove: MovementCard | "rest" | null = null): AttackOption[] {
  const me = state.fighters[id];
  const opp = state.fighters[opponentOf(id)];
  const from = origin ?? me.hex;
  const stamina = staminaLeft ?? me.stamina;
  const out: AttackOption[] = [];
  me.hand.attack.forEach((cardId, cardIndex) => {
    const card = getCard(cardId) as AttackCard;
    if (!cardUsable(state, id, card) || stamina < card.stamina) return;
    if (withMove !== null && !canMoveWith(card, withMove)) return;
    // A downed opponent can only be punched: kicking a grounded fighter is illegal, and they're already down.
    if (opp.downed && card.strike !== "punch") return;
    // Boxing: no hitting a fighter who's down. They get the count instead.
    if (opp.downed && state.config.ruleset === "boxing") return;
    // Clinch / ground: the fighters are locked together, so the only anchor is the opponent's hex.
    const anchors = isLocked(state) ? [opp.hex] : neighbours(from).filter((h) => onBoard(h, state.config.boardRadius));
    for (const anchor of anchors) {
      const sweeps: Sweep[] = card.width > 1 ? naturalSweeps(from, opp.hex, anchor) : ["cw"];
      for (const sweep of sweeps) {
        out.push({ cardIndex, card, anchor, sweep, arc: attackArc(from, anchor, card.width, sweep, card.range) });
      }
    }
  });
  return out;
}

/**
 * Strikes that can follow a combo opener: any other punch in hand (or a kick / knee / elbow trained to follow one),
 * aimed from the same origin, paid for out of what the opener left.
 */
export function legalFollowUps(state: GameState, id: FighterId, opener: AttackOption, origin: Hex, staminaLeft: number, withMove: MovementCard | "rest" | null = null): AttackOption[] {
  if (!opener.card.combo) return [];
  return legalAttacks(state, id, origin, staminaLeft - opener.card.stamina, withMove).filter((a) => a.cardIndex !== opener.cardIndex && (a.card.strike === "punch" || !!a.card.comboFollow));
}

export interface MoveOption {
  cardIndex: number;
  card: MovementCard;
  dests: Hex[];
}

/** Movement card options from a hypothetical position (used for the second move of a double move). Rest is always available on top of these. */
export function legalMoves(state: GameState, id: FighterId, from: Hex, staminaLeft: number, excludeIndex?: number): MoveOption[] {
  const me = state.fighters[id];
  const opp = state.fighters[opponentOf(id)].hex;
  const out: MoveOption[] = [];
  me.hand.movement.forEach((cardId, cardIndex) => {
    if (cardIndex === excludeIndex) return;
    const card = getCard(cardId) as MovementCard;
    if (staminaLeft < moveCardCost(state, id, card)) return;
    const dests = legalMoveDests(state, id, card, from, opp);
    if (dests.length) out.push({ cardIndex, card, dests });
  });
  return out;
}

export function legalDefenses(state: GameState, id: FighterId, staminaLeft: number): number[] {
  const me = state.fighters[id];
  return me.hand.defense
    .map((cardId, i) => ({ i, card: getCard(cardId) }))
    .filter((d) => cardUsable(state, id, d.card) && staminaLeft >= d.card.stamina)
    .map((d) => d.i);
}

export function moveCost(state: GameState, id: FighterId, play: MovePlay): number {
  if (isRest(play)) return 0;
  if (isStandUp(play)) return state.config.standUpStamina;
  return moveCardCost(state, id, getCard(state.fighters[id].hand.movement[play.cardIndex]) as MovementCard);
}

/** Extra stamina every movement card costs a fighter who ate a clean Calf Kick last turn. */
export const CALF_KICK_MOVE_COST = 1;

/** What a movement card costs this fighter right now: its stamina, plus the Calf Kick tax. */
export function moveCardCost(state: GameState, id: FighterId, card: MovementCard): number {
  return card.stamina + (state.fighters[id].calfKicked ? CALF_KICK_MOVE_COST : 0);
}

export function validateCommit(state: GameState, id: FighterId, commit: Commit): string | null {
  const me = state.fighters[id];
  const opp = state.fighters[opponentOf(id)].hex;
  switch (commit.type) {
    case "attack": {
      let left = me.stamina;
      if (commit.move) {
        const err = validateMove(state, id, commit.move, me.hex, opp, left);
        if (err) return err;
        left -= moveCost(state, id, commit.move);
        const card = getCard(me.hand.attack[commit.cardIndex]) as AttackCard | undefined;
        if (card && !canMoveWith(card, movePlayCard(state, id, commit.move))) {
          return card.phase !== "standing" ? "Clinch and ground attacks can't be paired with a movement" : "Hooks and sweeps can only be thrown while circling";
        }
      }
      const origin = attackOrigin(state, id, commit.move);
      const withMove = commit.move ? movePlayCard(state, id, commit.move) : null;
      const opener = legalAttacks(state, id, origin, left, withMove).find(
        (a) => a.cardIndex === commit.cardIndex && hexEquals(a.anchor, commit.anchor) && a.sweep === commit.sweep,
      );
      if (!opener) return "Illegal attack";
      if (commit.followUp) {
        const f = commit.followUp;
        if (!opener.card.combo) return "Only a Jab, a 209 Slap or a Feint can be followed by another strike";
        const ok = legalFollowUps(state, id, opener, origin, left, withMove).some((a) => a.cardIndex === f.cardIndex && hexEquals(a.anchor, f.anchor) && a.sweep === f.sweep);
        if (!ok) return "Illegal follow-up strike";
      }
      return null;
    }
    case "moveDefend": {
      const err = validateMove(state, id, commit.move, me.hex, opp, me.stamina);
      if (err) return err;
      const left = me.stamina - moveCost(state, id, commit.move);
      if (!legalDefenses(state, id, left).includes(commit.defenseIndex)) return "Illegal defense";
      return null;
    }
    case "doubleMove": {
      const [a, b] = commit.moves;
      if (isCardMove(a) && isCardMove(b) && a.cardIndex === b.cardIndex) return "Cannot play the same movement card twice";
      if (isStandUp(a) && isStandUp(b)) return "You only need to stand up once";
      const err = validateMove(state, id, a, me.hex, opp, me.stamina);
      if (err) return err;
      const from = isCardMove(a) ? a.dest : me.hex;
      return validateMove(state, id, b, from, opp, me.stamina - moveCost(state, id, a));
    }
  }
}

function validateMove(state: GameState, id: FighterId, play: MovePlay, from: Hex, opp: Hex, stamina: number): string | null {
  if (isRest(play)) return null;
  const me = state.fighters[id];
  if (isStandUp(play)) {
    if (!me.downed) return "You're not down";
    return stamina < state.config.standUpStamina ? "Not enough stamina to stand up" : null;
  }
  const cardId = me.hand.movement[play.cardIndex];
  if (!cardId) return "No such movement card";
  const card = getCard(cardId) as MovementCard;
  if (stamina < moveCardCost(state, id, card)) return "Not enough stamina";
  return legalMoveDests(state, id, card, from, opp).some((h) => hexEquals(h, play.dest)) ? null : "Illegal destination";
}

/** Every legal commit for a fighter. Used by bots and simulations; the UI builds commits interactively. */
export function enumerateCommits(state: GameState, id: FighterId): Commit[] {
  const me = state.fighters[id];
  const out: Commit[] = [];

  /** An attack, plus every combo it can open. */
  const pushAttack = (a: AttackOption, origin: Hex, left: number, move?: MovePlay) => {
    const base: Commit = { type: "attack", cardIndex: a.cardIndex, anchor: a.anchor, sweep: a.sweep, ...(move ? { move } : {}) };
    out.push(base);
    for (const f of legalFollowUps(state, id, a, origin, left, move ? movePlayCard(state, id, move) : null)) {
      out.push({ ...base, followUp: { cardIndex: f.cardIndex, anchor: f.anchor, sweep: f.sweep } });
    }
  };

  for (const a of legalAttacks(state, id)) pushAttack(a, me.hex, me.stamina);

  // First slot: rest, or any movement card on any legal destination.
  const firsts: { play: MovePlay; from: Hex; left: number; exclude?: number }[] = [
    { play: { rest: true }, from: me.hex, left: me.stamina },
  ];
  if (me.downed && me.stamina >= state.config.standUpStamina) {
    firsts.push({ play: { standUp: true }, from: me.hex, left: me.stamina - state.config.standUpStamina });
  }
  for (const m of legalMoves(state, id, me.hex, me.stamina)) {
    for (const dest of m.dests) {
      firsts.push({ play: { cardIndex: m.cardIndex, dest }, from: dest, left: me.stamina - moveCardCost(state, id, m.card), exclude: m.cardIndex });
    }
  }

  for (const f of firsts) {
    // Straight + movement slot: strike from the destination
    for (const a of legalAttacks(state, id, f.from, f.left, movePlayCard(state, id, f.play))) pushAttack(a, f.from, f.left, f.play);
    for (const defenseIndex of legalDefenses(state, id, f.left)) {
      out.push({ type: "moveDefend", move: f.play, defenseIndex });
    }
    out.push({ type: "doubleMove", moves: [f.play, { rest: true }] });
    if (me.downed && isRest(f.play) && f.left >= state.config.standUpStamina) out.push({ type: "doubleMove", moves: [f.play, { standUp: true }] });
    for (const m2 of legalMoves(state, id, f.from, f.left, f.exclude)) {
      for (const dest2 of m2.dests) {
        out.push({ type: "doubleMove", moves: [f.play, { cardIndex: m2.cardIndex, dest: dest2 }] });
      }
    }
  }
  return out;
}
