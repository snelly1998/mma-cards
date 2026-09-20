// Interactive commit construction. UI-only state; the engine only sees the finished Commit.

import { getCard, hexEquals, isRest, legalAttacks, legalDefenses, legalMoves, moveCost, naturalSweeps, opponentOf } from "../engine";
import type { AttackCard, Commit, FighterId, GameState, Hex, MovePlay, Sweep } from "../engine";

export interface BuilderState {
  attack: { cardIndex: number; sweep: Sweep; anchor: Hex | null } | null;
  moves: MovePlay[];
  pendingMoveCard: number | null;
  defenseIndex: number | null;
}

export const EMPTY_BUILDER: BuilderState = { attack: null, moves: [], pendingMoveCard: null, defenseIndex: null };

/** With an attack in the commit there's room for one movement slot OR one guard; without, two slots or slot + guard. */
function movesFull(b: BuilderState): boolean {
  if (b.attack) return b.moves.length >= 1 || b.defenseIndex !== null;
  return b.moves.length >= 2 || (b.moves.length === 1 && b.defenseIndex !== null);
}

export function clickCard(b: BuilderState, kind: "attack" | "defense" | "movement", index: number): BuilderState {
  switch (kind) {
    case "attack": {
      if (b.attack?.cardIndex === index) return { ...b, attack: null };
      // Keep whatever movement/guard is already chosen, trimmed to what an attack allows: one move OR one guard.
      const moves = b.moves.slice(0, 1);
      const defenseIndex = moves.length ? null : b.defenseIndex;
      return { ...b, attack: { cardIndex: index, sweep: "cw", anchor: null }, moves, defenseIndex, pendingMoveCard: null };
    }
    case "defense":
      if (b.defenseIndex === index) return { ...b, defenseIndex: null };
      if (b.attack) return { ...b, defenseIndex: index, moves: [], pendingMoveCard: null, attack: { ...b.attack, anchor: null } };
      return { ...b, defenseIndex: index, moves: b.moves.slice(0, 1) };
    case "movement": {
      if (b.moves.some((m) => !isRest(m) && m.cardIndex === index)) {
        return { ...b, moves: b.moves.filter((m) => isRest(m) || m.cardIndex !== index), pendingMoveCard: null, attack: b.attack && { ...b.attack, anchor: null } };
      }
      if (b.pendingMoveCard === index) return { ...b, pendingMoveCard: null };
      if (b.attack) {
        // One slot alongside an attack: replace any existing move/guard, and re-aim from the new destination.
        return { ...b, moves: [], defenseIndex: null, pendingMoveCard: index, attack: { ...b.attack, anchor: null } };
      }
      if (movesFull(b)) return b;
      return { ...b, pendingMoveCard: index };
    }
  }
}

/** Rest is always available and takes a movement slot. */
export function clickRest(b: BuilderState): BuilderState {
  if (b.attack) return { ...b, moves: [{ rest: true }], defenseIndex: null, pendingMoveCard: null };
  if (movesFull(b)) return b;
  return { ...b, pendingMoveCard: null, moves: [...b.moves, { rest: true }] };
}

export function removeMove(b: BuilderState, index: number): BuilderState {
  return { ...b, moves: b.moves.filter((_, i) => i !== index) };
}

export function toggleSweep(b: BuilderState): BuilderState {
  if (!b.attack) return b;
  return { ...b, attack: { ...b.attack, sweep: b.attack.sweep === "cw" ? "ccw" : "cw" } };
}

/** Sweep directions the chosen anchor allows; more than one means the player gets a toggle. */
export function sweepChoices(state: GameState, id: FighterId, b: BuilderState): Sweep[] {
  if (!b.attack?.anchor) return [];
  const card = getCard(state.fighters[id].hand.attack[b.attack.cardIndex]) as AttackCard;
  if (card.width === 1) return ["cw"];
  return naturalSweeps(strikeOrigin(state, id, b), state.fighters[opponentOf(id)].hex, b.attack.anchor);
}

/** Hexes the player may currently click, and what clicking means. */
export function clickableHexes(state: GameState, id: FighterId, b: BuilderState): { hexes: Hex[]; role: "anchor" | "dest" | null } {
  if (b.pendingMoveCard !== null) {
    const { from, staminaLeft } = positionAfterMoves(state, id, b);
    const first = b.moves.find((m) => !isRest(m));
    const exclude = first && !isRest(first) ? first.cardIndex : undefined;
    const opt = legalMoves(state, id, from, staminaLeft, exclude).find((m) => m.cardIndex === b.pendingMoveCard);
    return { hexes: opt?.dests ?? [], role: "dest" };
  }
  if (b.attack) {
    const { from, staminaLeft } = positionAfterMoves(state, id, b);
    const opts = legalAttacks(state, id, from, staminaLeft).filter((a) => a.cardIndex === b.attack!.cardIndex);
    return { hexes: opts.map((a) => a.anchor), role: "anchor" };
  }
  return { hexes: [], role: null };
}

/** The hex an attack in this builder would strike from (after its movement slot). */
export function strikeOrigin(state: GameState, id: FighterId, b: BuilderState): Hex {
  return positionAfterMoves(state, id, b).from;
}

/** After picking a movement card: if its only destination is "stay here" (e.g. Getup), no hex click is needed. */
export function autoCompleteMove(state: GameState, id: FighterId, b: BuilderState): BuilderState {
  if (b.pendingMoveCard === null) return b;
  const { hexes, role } = clickableHexes(state, id, b);
  const { from } = positionAfterMoves(state, id, b);
  if (role === "dest" && hexes.length === 1 && hexEquals(hexes[0], from)) return clickHex(state, id, b, hexes[0]);
  return b;
}

export function clickHex(state: GameState, id: FighterId, b: BuilderState, hex: Hex): BuilderState {
  const { hexes, role } = clickableHexes(state, id, b);
  if (!hexes.some((h) => hexEquals(h, hex))) return b;
  if (role === "anchor" && b.attack) {
    // Straights have no sweep; the engine expects the "cw" placeholder for them.
    const card = getCard(state.fighters[id].hand.attack[b.attack.cardIndex]) as AttackCard;
    const origin = strikeOrigin(state, id, b);
    const sweep = card.width > 1 ? naturalSweeps(origin, state.fighters[opponentOf(id)].hex, hex)[0] : "cw";
    return { ...b, attack: { ...b.attack, anchor: hex, sweep } };
  }
  if (role === "dest" && b.pendingMoveCard !== null) {
    return { ...b, moves: [...b.moves, { cardIndex: b.pendingMoveCard, dest: hex }], pendingMoveCard: null };
  }
  return b;
}

export function positionAfterMoves(state: GameState, id: FighterId, b: BuilderState): { from: Hex; staminaLeft: number } {
  const me = state.fighters[id];
  let staminaLeft = me.stamina;
  let from = me.hex;
  for (const m of b.moves) {
    staminaLeft -= moveCost(state, id, m);
    if (!isRest(m)) from = m.dest;
  }
  if (b.defenseIndex !== null) staminaLeft -= getCard(me.hand.defense[b.defenseIndex]).stamina;
  return { from, staminaLeft };
}

export function affordableDefenses(state: GameState, id: FighterId, b: BuilderState): number[] {
  const me = state.fighters[id];
  let left = positionAfterMoves(state, id, { ...b, defenseIndex: null }).staminaLeft;
  if (b.attack) left -= getCard(me.hand.attack[b.attack.cardIndex]).stamina;
  return legalDefenses(state, id, left);
}

export function buildCommit(b: BuilderState): Commit | null {
  if (b.attack?.anchor) {
    return {
      type: "attack", cardIndex: b.attack.cardIndex, anchor: b.attack.anchor, sweep: b.attack.sweep,
      ...(b.moves[0] ? { move: b.moves[0] } : {}),
      ...(b.defenseIndex !== null ? { defenseIndex: b.defenseIndex } : {}),
    };
  }
  if (b.moves.length === 2) return { type: "doubleMove", moves: [b.moves[0], b.moves[1]] };
  if (b.moves.length === 1 && b.defenseIndex !== null) return { type: "moveDefend", move: b.moves[0], defenseIndex: b.defenseIndex };
  return null;
}

export function selectedAttackCard(state: GameState, id: FighterId, b: BuilderState): AttackCard | null {
  if (!b.attack) return null;
  return getCard(state.fighters[id].hand.attack[b.attack.cardIndex]) as AttackCard;
}

export function describeBuilder(state: GameState, id: FighterId, b: BuilderState): string {
  const me = state.fighters[id];
  const parts: string[] = [];
  if (b.attack) {
    const c = getCard(me.hand.attack[b.attack.cardIndex]);
    for (const m of b.moves) parts.push(isRest(m) ? "Rest" : getCard(me.hand.movement[m.cardIndex]).name);
    if (b.pendingMoveCard !== null) parts.push(`${getCard(me.hand.movement[b.pendingMoveCard]).name} → pick destination`);
    if (b.defenseIndex !== null) parts.push(getCard(me.hand.defense[b.defenseIndex]).name);
    if (b.pendingMoveCard === null) parts.push(b.attack.anchor ? c.name : `${c.name} — pick the hex to aim at${b.moves.length && !isRest(b.moves[0]) ? " (from where you'll land)" : ""}`);
    if (!b.moves.length && b.defenseIndex === null && b.pendingMoveCard === null) parts.push("+ optionally a movement or a guard");
    return parts.join("  ·  ");
  }
  for (const m of b.moves) parts.push(isRest(m) ? "Rest (+1 stamina)" : getCard(me.hand.movement[m.cardIndex]).name);
  if (b.pendingMoveCard !== null) parts.push(`${getCard(me.hand.movement[b.pendingMoveCard]).name} → pick destination`);
  if (b.defenseIndex !== null) parts.push(getCard(me.hand.defense[b.defenseIndex]).name);
  if (!parts.length) return "Pick an attack, or a movement / rest (then another movement, rest, or a guard).";
  if (b.moves.length === 1 && b.defenseIndex === null && b.pendingMoveCard === null) parts.push("+ another movement, rest, or a guard");
  return parts.join("  ·  ");
}
