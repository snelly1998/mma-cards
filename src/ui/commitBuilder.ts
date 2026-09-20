// Interactive commit construction. UI-only state; the engine only sees the finished Commit.

import { canMoveWith, getCard, hexEquals, isRest, legalAttacks, legalDefenses, legalMoves, moveCost, movePlayCard, naturalSweeps, opponentOf } from "../engine";
import type { MovementCard } from "../engine";
import type { AttackCard, Commit, FighterId, GameState, Hex, MovePlay, Sweep } from "../engine";

export interface BuilderState {
  attack: { cardIndex: number; sweep: Sweep; anchor: Hex | null } | null;
  moves: MovePlay[];
  pendingMoveCard: number | null;
  defenseIndex: number | null;
}

export const EMPTY_BUILDER: BuilderState = { attack: null, moves: [], pendingMoveCard: null, defenseIndex: null };

function movesFull(b: BuilderState): boolean {
  if (b.attack) return b.moves.length >= 1;
  return b.moves.length >= 2 || (b.moves.length === 1 && b.defenseIndex !== null);
}

/** The builder needs the fighter's hand to know whether an attack card is a straight (can move with it). */
export function clickCard(state: GameState, id: FighterId, b: BuilderState, kind: "attack" | "defense" | "movement", index: number): BuilderState {
  const me = state.fighters[id];
  switch (kind) {
    case "attack": {
      if (b.attack?.cardIndex === index) return { ...b, attack: null };
      const card = getCard(me.hand.attack[index]) as AttackCard;
      // Keep one already-chosen movement slot if this attack can be thrown with it (straights: any; hooks/sweeps: Circle).
      const first = b.moves[0];
      const moves = first && canMoveWith(card, movePlayCard(state, id, first)) ? [first] : [];
      return { ...b, attack: { cardIndex: index, sweep: "cw", anchor: null }, moves, defenseIndex: null, pendingMoveCard: null };
    }
    case "defense":
      if (b.defenseIndex === index) return { ...b, defenseIndex: null };
      return { ...b, attack: null, defenseIndex: index, moves: b.moves.slice(0, 1) };
    case "movement": {
      if (b.moves.some((m) => !isRest(m) && m.cardIndex === index)) {
        return { ...b, moves: b.moves.filter((m) => isRest(m) || m.cardIndex !== index), pendingMoveCard: null, attack: b.attack && { ...b.attack, anchor: null } };
      }
      if (b.pendingMoveCard === index) return { ...b, pendingMoveCard: null };
      if (b.attack) {
        const card = getCard(me.hand.attack[b.attack.cardIndex]) as AttackCard;
        const mv = getCard(me.hand.movement[index]) as MovementCard;
        if (!canMoveWith(card, mv)) return { ...b, attack: null, pendingMoveCard: index };
        // One slot with the attack: replace any existing move and re-aim from the new destination.
        return { ...b, moves: [], pendingMoveCard: index, attack: { ...b.attack, anchor: null } };
      }
      if (movesFull(b)) return b;
      return { ...b, pendingMoveCard: index };
    }
  }
}

/** Rest is always available and takes a movement slot. */
export function clickRest(state: GameState, id: FighterId, b: BuilderState): BuilderState {
  if (b.attack) {
    const card = getCard(state.fighters[id].hand.attack[b.attack.cardIndex]) as AttackCard;
    if (!canMoveWith(card, "rest")) return { ...b, attack: null, pendingMoveCard: null, moves: [{ rest: true }] };
    return { ...b, moves: [{ rest: true }], pendingMoveCard: null };
  }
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
    const opts = legalAttacks(state, id, from, staminaLeft, b.moves[0] ? movePlayCard(state, id, b.moves[0]) : null).filter((a) => a.cardIndex === b.attack!.cardIndex);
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
    const sweep = card.width > 1 ? naturalSweeps(strikeOrigin(state, id, b), state.fighters[opponentOf(id)].hex, hex)[0] : "cw";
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
  return { from, staminaLeft };
}

export function affordableDefenses(state: GameState, id: FighterId, b: BuilderState): number[] {
  return legalDefenses(state, id, positionAfterMoves(state, id, b).staminaLeft);
}

export function buildCommit(b: BuilderState): Commit | null {
  if (b.attack?.anchor) {
    return { type: "attack", cardIndex: b.attack.cardIndex, anchor: b.attack.anchor, sweep: b.attack.sweep, ...(b.moves[0] ? { move: b.moves[0] } : {}) };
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
    const c = getCard(me.hand.attack[b.attack.cardIndex]) as AttackCard;
    for (const m of b.moves) parts.push(isRest(m) ? "Rest" : getCard(me.hand.movement[m.cardIndex]).name);
    if (b.pendingMoveCard !== null) parts.push(`${getCard(me.hand.movement[b.pendingMoveCard]).name} → pick destination`);
    else parts.push(b.attack.anchor ? c.name : `${c.name} — pick the hex to aim at${b.moves.length && !isRest(b.moves[0]) ? " (from where you'll land)" : ""}`);
    if (!b.moves.length && b.pendingMoveCard === null && c.phase !== "ground") parts.push(c.width === 1 ? "+ optionally a movement" : "+ optionally a Circle");
    return parts.join("  ·  ");
  }
  for (const m of b.moves) parts.push(isRest(m) ? "Rest (+1 stamina)" : getCard(me.hand.movement[m.cardIndex]).name);
  if (b.pendingMoveCard !== null) parts.push(`${getCard(me.hand.movement[b.pendingMoveCard]).name} → pick destination`);
  if (b.defenseIndex !== null) parts.push(getCard(me.hand.defense[b.defenseIndex]).name);
  if (!parts.length) return state.phase === "ground" ? "Pick an attack, or a movement / rest (then another movement, rest, or a guard)." : "Pick an attack, or a movement / rest (then another movement, rest, a guard, or a straight — a Circle lets you follow with any attack).";
  if (b.moves.length === 1 && b.defenseIndex === null && b.pendingMoveCard === null) {
    // What can still follow this slot: on the ground never an attack; standing, a Circle opens up any attack, other moves only straights.
    const first = b.moves[0];
    const isCircle = !isRest(first) && (getCard(me.hand.movement[first.cardIndex]) as MovementCard).move === "circle";
    const attackPart = state.phase === "ground" ? "" : isCircle ? ", or an attack" : ", or a straight";
    parts.push(`+ another movement, rest, a guard${attackPart}`);
  }
  return parts.join("  ·  ");
}
