// Interactive commit construction. UI-only state; the engine only sees the finished Commit.

import { getCard, hexEquals, legalAttacks, legalDefenses, legalMoves, opponentOf } from "../engine";
import type { AttackCard, Commit, FighterId, GameState, Hex, MovePlay, Sweep } from "../engine";

export interface BuilderState {
  attack: { cardIndex: number; sweep: Sweep; anchor: Hex | null } | null;
  moves: MovePlay[];
  pendingMoveCard: number | null;
  defenseIndex: number | null;
}

export const EMPTY_BUILDER: BuilderState = { attack: null, moves: [], pendingMoveCard: null, defenseIndex: null };

export function clickCard(b: BuilderState, kind: "attack" | "defense" | "movement", index: number): BuilderState {
  switch (kind) {
    case "attack":
      if (b.attack?.cardIndex === index) return EMPTY_BUILDER;
      return { ...EMPTY_BUILDER, attack: { cardIndex: index, sweep: "cw", anchor: null } };
    case "defense":
      if (b.defenseIndex === index) return { ...b, defenseIndex: null };
      return { ...b, attack: null, defenseIndex: index, moves: b.moves.slice(0, 1) };
    case "movement": {
      if (b.moves.some((m) => m.cardIndex === index)) {
        return { ...b, attack: null, moves: b.moves.filter((m) => m.cardIndex !== index), pendingMoveCard: null };
      }
      if (b.pendingMoveCard === index) return { ...b, pendingMoveCard: null };
      if (b.moves.length >= 2) return b;
      if (b.moves.length === 1 && b.defenseIndex !== null) return b; // already a full Move+Defend
      return { ...b, attack: null, pendingMoveCard: index };
    }
  }
}

export function toggleSweep(b: BuilderState): BuilderState {
  if (!b.attack) return b;
  return { ...b, attack: { ...b.attack, sweep: b.attack.sweep === "cw" ? "ccw" : "cw" } };
}

/** Hexes the player may currently click, and what clicking means. */
export function clickableHexes(state: GameState, id: FighterId, b: BuilderState): { hexes: Hex[]; role: "anchor" | "dest" | null } {
  if (b.attack) {
    const opts = legalAttacks(state, id).filter((a) => a.cardIndex === b.attack!.cardIndex);
    return { hexes: opts.map((a) => a.anchor), role: "anchor" };
  }
  if (b.pendingMoveCard !== null) {
    const { from, staminaLeft } = positionAfterMoves(state, id, b);
    const exclude = b.moves[0]?.cardIndex;
    const opt = legalMoves(state, id, from, staminaLeft, exclude).find((m) => m.cardIndex === b.pendingMoveCard);
    return { hexes: opt?.dests ?? [], role: "dest" };
  }
  return { hexes: [], role: null };
}

export function clickHex(state: GameState, id: FighterId, b: BuilderState, hex: Hex): BuilderState {
  const { hexes, role } = clickableHexes(state, id, b);
  if (!hexes.some((h) => hexEquals(h, hex))) return b;
  if (role === "anchor" && b.attack) return { ...b, attack: { ...b.attack, anchor: hex } };
  if (role === "dest" && b.pendingMoveCard !== null) {
    return { ...b, moves: [...b.moves, { cardIndex: b.pendingMoveCard, dest: hex }], pendingMoveCard: null };
  }
  return b;
}

export function positionAfterMoves(state: GameState, id: FighterId, b: BuilderState): { from: Hex; staminaLeft: number } {
  const me = state.fighters[id];
  let staminaLeft = me.stamina;
  for (const m of b.moves) staminaLeft -= getCard(me.hand.movement[m.cardIndex]).stamina;
  const from = b.moves.length ? b.moves[b.moves.length - 1].dest : me.hex;
  return { from, staminaLeft };
}

export function affordableDefenses(state: GameState, id: FighterId, b: BuilderState): number[] {
  return legalDefenses(state, id, positionAfterMoves(state, id, b).staminaLeft);
}

export function buildCommit(b: BuilderState): Commit | null {
  if (b.attack?.anchor) return { type: "attack", cardIndex: b.attack.cardIndex, anchor: b.attack.anchor, sweep: b.attack.sweep };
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
  if (b.attack) {
    const c = getCard(me.hand.attack[b.attack.cardIndex]);
    return b.attack.anchor ? `Attack: ${c.name}` : `${c.name} — pick the hex to aim at`;
  }
  const parts: string[] = [];
  for (const m of b.moves) parts.push(getCard(me.hand.movement[m.cardIndex]).name);
  if (b.pendingMoveCard !== null) parts.push(`${getCard(me.hand.movement[b.pendingMoveCard]).name} → pick destination`);
  if (b.defenseIndex !== null) parts.push(getCard(me.hand.defense[b.defenseIndex]).name);
  if (!parts.length) return "Pick an attack, or a movement card (then another movement or a guard).";
  if (b.moves.length === 1 && b.defenseIndex === null && b.pendingMoveCard === null) parts.push("+ another movement or a guard");
  return parts.join("  ·  ");
}

export { opponentOf };
