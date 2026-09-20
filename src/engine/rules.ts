// Legality: what a fighter may do given the current state. Pure functions.

import { getCard } from "./cards";
import {
  directionTo, hexAdd, hexDistance, hexEquals, hexSub, neighbour, neighbours, onBoard,
} from "./hex";
import type { Hex } from "./hex";
import type { AttackCard, Commit, FighterId, GameState, MovementCard, MovePlay, Sweep } from "./types";

export function opponentOf(id: FighterId): FighterId {
  return id === 0 ? 1 : 0;
}

/** The hexes an attack covers, given the attacker's hex, the anchor neighbour and sweep direction. */
export function attackArc(attacker: Hex, anchor: Hex, width: 1 | 2 | 3, sweep: Sweep): Hex[] {
  const dir = directionTo(attacker, anchor);
  if (dir < 0) return [];
  const rot = sweep === "cw" ? 1 : -1;
  switch (width) {
    case 1:
      return [anchor];
    case 2:
      return [anchor, neighbour(attacker, dir + rot)];
    case 3:
      return [neighbour(attacker, dir - 1), anchor, neighbour(attacker, dir + 1)];
  }
}

/** Legal destinations for a movement card from `from`, with the opponent at `opp`. */
export function legalMoveDests(state: GameState, card: MovementCard, from: Hex, opp: Hex): Hex[] {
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
      return neighbours(from)
        .filter(free)
        .map((mid) => hexAdd(mid, hexSub(mid, from)))
        .filter(free);
  }
}

function canAfford(state: GameState, id: FighterId, cost: number): boolean {
  return state.fighters[id].stamina >= cost;
}

export interface AttackOption {
  cardIndex: number;
  card: AttackCard;
  anchor: Hex;
  sweep: Sweep;
  arc: Hex[];
}

export function legalAttacks(state: GameState, id: FighterId): AttackOption[] {
  const me = state.fighters[id];
  const out: AttackOption[] = [];
  me.hand.attack.forEach((cardId, cardIndex) => {
    const card = getCard(cardId) as AttackCard;
    if (!canAfford(state, id, card.stamina)) return;
    const sweeps: Sweep[] = card.width === 2 ? ["cw", "ccw"] : ["cw"];
    for (const anchor of neighbours(me.hex)) {
      if (!onBoard(anchor, state.config.boardRadius)) continue;
      for (const sweep of sweeps) {
        out.push({ cardIndex, card, anchor, sweep, arc: attackArc(me.hex, anchor, card.width, sweep) });
      }
    }
  });
  return out;
}

export interface MoveOption {
  cardIndex: number;
  card: MovementCard;
  dests: Hex[];
}

/** Movement options from a hypothetical position (used for the second move of a double move). */
export function legalMoves(state: GameState, id: FighterId, from: Hex, staminaLeft: number, excludeIndex?: number): MoveOption[] {
  const me = state.fighters[id];
  const opp = state.fighters[opponentOf(id)].hex;
  const out: MoveOption[] = [];
  me.hand.movement.forEach((cardId, cardIndex) => {
    if (cardIndex === excludeIndex) return;
    const card = getCard(cardId) as MovementCard;
    if (staminaLeft < card.stamina) return;
    const dests = legalMoveDests(state, card, from, opp);
    if (dests.length) out.push({ cardIndex, card, dests });
  });
  return out;
}

export function legalDefenses(state: GameState, id: FighterId, staminaLeft: number): number[] {
  const me = state.fighters[id];
  return me.hand.defense
    .map((cardId, i) => ({ i, cost: getCard(cardId).stamina }))
    .filter((d) => staminaLeft >= d.cost)
    .map((d) => d.i);
}

/** Cheap check for whether any non-rest commit exists. */
export function hasAnyCommit(state: GameState, id: FighterId): boolean {
  const me = state.fighters[id];
  if (legalAttacks(state, id).length) return true;
  const moves = legalMoves(state, id, me.hex, me.stamina);
  if (!moves.length) return false;
  for (const m of moves) {
    const cardCost = m.card.stamina;
    if (legalDefenses(state, id, me.stamina - cardCost).length) return true;
    for (const d of m.dests) {
      if (legalMoves(state, id, d, me.stamina - cardCost, m.cardIndex).length) return true;
    }
  }
  return false;
}

export function validateCommit(state: GameState, id: FighterId, commit: Commit): string | null {
  const me = state.fighters[id];
  const opp = state.fighters[opponentOf(id)].hex;
  switch (commit.type) {
    case "rest":
      return hasAnyCommit(state, id) ? "Rest is only allowed when nothing else is legal" : null;
    case "attack": {
      const ok = legalAttacks(state, id).some(
        (a) => a.cardIndex === commit.cardIndex && hexEquals(a.anchor, commit.anchor) && a.sweep === commit.sweep,
      );
      return ok ? null : "Illegal attack";
    }
    case "moveDefend": {
      const err = validateMove(state, id, commit.move, me.hex, opp, me.stamina);
      if (err) return err;
      const moveCost = getCard(me.hand.movement[commit.move.cardIndex]).stamina;
      if (!legalDefenses(state, id, me.stamina - moveCost).includes(commit.defenseIndex)) return "Illegal defense";
      return null;
    }
    case "doubleMove": {
      const [a, b] = commit.moves;
      if (a.cardIndex === b.cardIndex) return "Cannot play the same movement card twice";
      const err = validateMove(state, id, a, me.hex, opp, me.stamina);
      if (err) return err;
      const costA = getCard(me.hand.movement[a.cardIndex]).stamina;
      return validateMove(state, id, b, a.dest, opp, me.stamina - costA);
    }
  }
}

function validateMove(state: GameState, id: FighterId, play: MovePlay, from: Hex, opp: Hex, stamina: number): string | null {
  const me = state.fighters[id];
  const cardId = me.hand.movement[play.cardIndex];
  if (!cardId) return "No such movement card";
  const card = getCard(cardId) as MovementCard;
  if (stamina < card.stamina) return "Not enough stamina";
  return legalMoveDests(state, card, from, opp).some((h) => hexEquals(h, play.dest)) ? null : "Illegal destination";
}

/** Every legal commit for a fighter. Used by bots and simulations; the UI builds commits interactively. */
export function enumerateCommits(state: GameState, id: FighterId): Commit[] {
  const me = state.fighters[id];
  const out: Commit[] = [];

  for (const a of legalAttacks(state, id)) {
    out.push({ type: "attack", cardIndex: a.cardIndex, anchor: a.anchor, sweep: a.sweep });
  }

  for (const m of legalMoves(state, id, me.hex, me.stamina)) {
    const left = me.stamina - m.card.stamina;
    for (const dest of m.dests) {
      for (const defenseIndex of legalDefenses(state, id, left)) {
        out.push({ type: "moveDefend", move: { cardIndex: m.cardIndex, dest }, defenseIndex });
      }
      for (const m2 of legalMoves(state, id, dest, left, m.cardIndex)) {
        for (const dest2 of m2.dests) {
          out.push({ type: "doubleMove", moves: [{ cardIndex: m.cardIndex, dest }, { cardIndex: m2.cardIndex, dest: dest2 }] });
        }
      }
    }
  }

  if (out.length === 0) out.push({ type: "rest" });
  return out;
}
