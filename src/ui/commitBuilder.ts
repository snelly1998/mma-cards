// Interactive commit construction. UI-only state; the engine only sees the finished Commit.

import { canMoveWith, getCard, hexEquals, isCardMove, isLocked, isRest, isStandUp, legalAttacks, legalDefenses, legalFollowUps, legalMoves, moveCardCost, moveCost, movePlayCard, naturalSweeps, opponentOf } from "../engine";
import type { MovementCard } from "../engine";
import type { AttackCard, Commit, FighterId, GameState, Hex, MovePlay, Sweep } from "../engine";

type Aim = { cardIndex: number; sweep: Sweep; anchor: Hex | null };

export interface BuilderState {
  attack: Aim | null;
  /** A second strike behind a combo opener (the Jab), picked once the opener is aimed. */
  followUp: Aim | null;
  /** Why the card just clicked couldn't follow the Jab (it's kept, not swapped for it). */
  hint?: string;
  moves: MovePlay[];
  pendingMoveCard: number | null;
  defenseIndex: number | null;
}

export const EMPTY_BUILDER: BuilderState = { attack: null, followUp: null, moves: [], pendingMoveCard: null, defenseIndex: null };

/** The strike being aimed right now: the follow-up once there is one, otherwise the opener. */
function aiming(b: BuilderState): Aim | null {
  return b.followUp ?? b.attack;
}

/**
 * Why a strike that can follow a Jab (a punch, or a kick trained to) can't follow this aimed one, or null if it isn't
 * that kind of strike or no Jab's aimed.
 */
function followUpBlocked(state: GameState, id: FighterId, b: BuilderState, card: AttackCard): string | null {
  if (!b.attack?.anchor) return null;
  const opener = getCard(state.fighters[id].hand.attack[b.attack.cardIndex]) as AttackCard;
  if (!opener.combo || !(card.strike === "punch" || card.comboFollow)) return null;
  const move = b.moves[0] ? movePlayCard(state, id, b.moves[0]) : null;
  if (move !== null && !canMoveWith(card, move)) return `${card.name} can't follow a Jab thrown with a ${move === "rest" ? "Rest" : move.name}: only straights can (hooks and kicks need a Circle)`;
  if (positionAfterMoves(state, id, b).staminaLeft < opener.stamina + card.stamina) return `Not enough stamina for the Jab and the ${card.name}`;
  return `The ${card.name} can't reach from there`;
}

/** Whether the opener is aimed and can take this card as its follow-up. */
function canFollowWith(state: GameState, id: FighterId, b: BuilderState, index: number): boolean {
  if (!b.attack?.anchor || index === b.attack.cardIndex) return false;
  const opener = legalAttacks(state, id, strikeOrigin(state, id, b), positionAfterMoves(state, id, b).staminaLeft, b.moves[0] ? movePlayCard(state, id, b.moves[0]) : null)
    .find((a) => a.cardIndex === b.attack!.cardIndex && hexEquals(a.anchor, b.attack!.anchor!));
  return !!opener && followUpOptions(state, id, b, opener.cardIndex, opener.anchor).some((a) => a.cardIndex === index);
}

function followUpOptions(state: GameState, id: FighterId, b: BuilderState, openerIndex: number, openerAnchor: Hex) {
  const { from, staminaLeft } = positionAfterMoves(state, id, b);
  const withMove = b.moves[0] ? movePlayCard(state, id, b.moves[0]) : null;
  const opener = legalAttacks(state, id, from, staminaLeft, withMove).find((a) => a.cardIndex === openerIndex && hexEquals(a.anchor, openerAnchor));
  return opener ? legalFollowUps(state, id, opener, from, staminaLeft, withMove) : [];
}

function movesFull(b: BuilderState): boolean {
  if (b.attack) return b.moves.length >= 1;
  return b.moves.length >= 2 || (b.moves.length === 1 && b.defenseIndex !== null);
}

/**
 * In the clinch and on the ground the fighters are locked together, so a strike's only target is the opponent's hex:
 * aim it straight away instead of asking for a click.
 */
function autoAim(state: GameState, id: FighterId, b: BuilderState): BuilderState {
  if (!isLocked(state) || !b.attack || b.attack.anchor) return b;
  const { hexes, role } = clickableHexes(state, id, b);
  return role === "anchor" && hexes.length === 1 ? clickHex(state, id, b, hexes[0]) : b;
}

/** The builder needs the fighter's hand to know whether an attack card is a straight (can move with it). */
export function clickCard(state: GameState, id: FighterId, b: BuilderState, kind: "attack" | "defense" | "movement", index: number): BuilderState {
  // A hint lasts until the next click.
  return autoAim(state, id, pickCard(state, id, { ...b, hint: undefined }, kind, index));
}

function pickCard(state: GameState, id: FighterId, b: BuilderState, kind: "attack" | "defense" | "movement", index: number): BuilderState {
  const me = state.fighters[id];
  switch (kind) {
    case "attack": {
      if (b.followUp?.cardIndex === index) return { ...b, followUp: null };
      if (b.attack?.cardIndex === index) return { ...b, attack: null, followUp: null };
      if (!b.followUp && canFollowWith(state, id, b, index)) return { ...b, followUp: { cardIndex: index, sweep: "cw", anchor: null }, hint: undefined };
      const card = getCard(me.hand.attack[index]) as AttackCard;
      // A strike that could follow a Jab but can't this time: keep the Jab and say why, rather than swapping it out.
      const blocked = !b.followUp && followUpBlocked(state, id, b, card);
      if (blocked) return { ...b, hint: blocked };
      // Keep one already-chosen movement slot if this attack can be thrown with it (straights: any; hooks/sweeps: Circle).
      const first = b.moves[0];
      const moves = first && canMoveWith(card, movePlayCard(state, id, first)) ? [first] : [];
      return { ...b, attack: { cardIndex: index, sweep: "cw", anchor: null }, followUp: null, moves, defenseIndex: null, pendingMoveCard: null };
    }
    case "defense":
      if (b.defenseIndex === index) return { ...b, defenseIndex: null };
      return { ...b, attack: null, followUp: null, defenseIndex: index, moves: b.moves.slice(0, 1) };
    case "movement": {
      if (b.moves.some((m) => isCardMove(m) && m.cardIndex === index)) {
        return { ...b, moves: b.moves.filter((m) => !isCardMove(m) || m.cardIndex !== index), pendingMoveCard: null, attack: b.attack && { ...b.attack, anchor: null }, followUp: null };
      }
      if (b.pendingMoveCard === index) return { ...b, pendingMoveCard: null };
      if (b.attack) {
        const card = getCard(me.hand.attack[b.attack.cardIndex]) as AttackCard;
        const mv = getCard(me.hand.movement[index]) as MovementCard;
        if (!canMoveWith(card, mv)) return { ...b, attack: null, followUp: null, pendingMoveCard: index };
        // One slot with the attack: replace any existing move and re-aim from the new destination.
        return { ...b, moves: [], pendingMoveCard: index, attack: { ...b.attack, anchor: null }, followUp: null };
      }
      if (movesFull(b)) return b;
      return { ...b, pendingMoveCard: index };
    }
  }
}

function slotName(state: GameState, id: FighterId, m: MovePlay): string {
  if (isRest(m)) return "Rest";
  if (isStandUp(m)) return "Stand Up";
  return getCard(state.fighters[id].hand.movement[m.cardIndex]).name;
}

/** Knocked down: Stand Up takes a movement slot (at most once). */
export function clickStandUp(state: GameState, id: FighterId, b: BuilderState): BuilderState {
  if (b.hint) b = { ...b, hint: undefined };
  if (!state.fighters[id].downed) return b;
  if (b.moves.some(isStandUp)) return { ...b, moves: b.moves.filter((m) => !isStandUp(m)) };
  if (movesFull(b)) return b;
  return { ...b, attack: null, followUp: null, pendingMoveCard: null, moves: [...b.moves, { standUp: true }] };
}

/** Rest is always available and takes a movement slot. */
export function clickRest(state: GameState, id: FighterId, b: BuilderState): BuilderState {
  if (b.hint) b = { ...b, hint: undefined };
  if (b.attack) {
    const card = getCard(state.fighters[id].hand.attack[b.attack.cardIndex]) as AttackCard;
    if (!canMoveWith(card, "rest")) return { ...b, attack: null, followUp: null, pendingMoveCard: null, moves: [{ rest: true }] };
    // A follow-up that only worked without a move slot (a hook behind the jab) no longer fits.
    const followUp = b.followUp && canMoveWith(getCard(state.fighters[id].hand.attack[b.followUp.cardIndex]) as AttackCard, "rest") ? b.followUp : null;
    return { ...b, moves: [{ rest: true }], pendingMoveCard: null, followUp };
  }
  if (movesFull(b)) return b;
  return { ...b, pendingMoveCard: null, moves: [...b.moves, { rest: true }] };
}

export function removeMove(b: BuilderState, index: number): BuilderState {
  return { ...b, moves: b.moves.filter((_, i) => i !== index) };
}

export function toggleSweep(b: BuilderState): BuilderState {
  const a = aiming(b);
  if (!a) return b;
  const flipped = { ...a, sweep: a.sweep === "cw" ? ("ccw" as const) : ("cw" as const) };
  return b.followUp ? { ...b, followUp: flipped } : { ...b, attack: flipped };
}

/** Sweep directions the chosen anchor allows; more than one means the player gets a toggle. */
export function sweepChoices(state: GameState, id: FighterId, b: BuilderState): Sweep[] {
  const a = aiming(b);
  if (!a?.anchor) return [];
  const card = getCard(state.fighters[id].hand.attack[a.cardIndex]) as AttackCard;
  if (card.width === 1) return ["cw"];
  return naturalSweeps(strikeOrigin(state, id, b), state.fighters[opponentOf(id)].hex, a.anchor);
}

/** Hexes the player may currently click, and what clicking means. */
export function clickableHexes(state: GameState, id: FighterId, b: BuilderState): { hexes: Hex[]; role: "anchor" | "dest" | null } {
  if (b.pendingMoveCard !== null) {
    const { from, staminaLeft } = positionAfterMoves(state, id, b);
    const first = b.moves.find(isCardMove);
    const exclude = first?.cardIndex;
    const opt = legalMoves(state, id, from, staminaLeft, exclude).find((m) => m.cardIndex === b.pendingMoveCard);
    return { hexes: opt?.dests ?? [], role: "dest" };
  }
  if (b.followUp && b.attack?.anchor) {
    const opts = followUpOptions(state, id, b, b.attack.cardIndex, b.attack.anchor).filter((a) => a.cardIndex === b.followUp!.cardIndex);
    return { hexes: opts.map((a) => a.anchor), role: "anchor" };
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
  if (b.hint) b = { ...b, hint: undefined };
  const { hexes, role } = clickableHexes(state, id, b);
  if (!hexes.some((h) => hexEquals(h, hex))) return b;
  const a = aiming(b);
  if (role === "anchor" && a) {
    // Straights have no sweep; the engine expects the "cw" placeholder for them.
    const card = getCard(state.fighters[id].hand.attack[a.cardIndex]) as AttackCard;
    const sweep = card.width > 1 ? naturalSweeps(strikeOrigin(state, id, b), state.fighters[opponentOf(id)].hex, hex)[0] : "cw";
    const aimed = { ...a, anchor: hex, sweep };
    return b.followUp ? { ...b, followUp: aimed } : { ...b, attack: aimed };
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
    if (isCardMove(m)) from = m.dest;
  }
  return { from, staminaLeft };
}

export function affordableDefenses(state: GameState, id: FighterId, b: BuilderState): number[] {
  return legalDefenses(state, id, positionAfterMoves(state, id, b).staminaLeft);
}

export function buildCommit(b: BuilderState): Commit | null {
  if (b.attack?.anchor) {
    // A follow-up that's picked but not aimed yet isn't a finished play.
    if (b.followUp && !b.followUp.anchor) return null;
    return {
      type: "attack", cardIndex: b.attack.cardIndex, anchor: b.attack.anchor, sweep: b.attack.sweep,
      ...(b.moves[0] ? { move: b.moves[0] } : {}),
      ...(b.followUp?.anchor ? { followUp: { cardIndex: b.followUp.cardIndex, anchor: b.followUp.anchor, sweep: b.followUp.sweep } } : {}),
    };
  }
  if (b.moves.length === 2) return { type: "doubleMove", moves: [b.moves[0], b.moves[1]] };
  if (b.moves.length === 1 && b.defenseIndex !== null) return { type: "moveDefend", move: b.moves[0], defenseIndex: b.defenseIndex };
  return null;
}

/** The strike being aimed (the follow-up once picked), for the arc preview and the sweep toggle. */
export function selectedAttackCard(state: GameState, id: FighterId, b: BuilderState): AttackCard | null {
  const a = aiming(b);
  if (!a) return null;
  return getCard(state.fighters[id].hand.attack[a.cardIndex]) as AttackCard;
}

export function aimingAttack(b: BuilderState): Aim | null {
  return aiming(b);
}

/** Whether any movement slot (a movement card or Rest) can go with this attack and still be paid for. */
function pairableMoves(state: GameState, id: FighterId, card: AttackCard): boolean {
  const me = state.fighters[id];
  const spare = me.stamina - card.stamina;
  if (canMoveWith(card, "rest")) return true;
  return me.hand.movement.some((mid) => {
    const mv = getCard(mid) as MovementCard;
    return canMoveWith(card, mv) && spare >= moveCardCost(state, id, mv);
  });
}

export function describeBuilder(state: GameState, id: FighterId, b: BuilderState): string {
  const me = state.fighters[id];
  const parts: string[] = [];
  if (b.attack) {
    const c = getCard(me.hand.attack[b.attack.cardIndex]) as AttackCard;
    for (const m of b.moves) parts.push(slotName(state, id, m));
    if (b.pendingMoveCard !== null) parts.push(`${getCard(me.hand.movement[b.pendingMoveCard]).name} → pick destination`);
    else parts.push(b.attack.anchor ? c.name : `${c.name} — pick the hex to aim at${b.moves.length && isCardMove(b.moves[0]) ? " (from where you'll land)" : ""}`);
    if (b.followUp) {
      const f = getCard(me.hand.attack[b.followUp.cardIndex]);
      parts.push(b.followUp.anchor ? `then ${f.name}` : `then ${f.name} — pick the hex to aim at`);
    } else if (b.attack.anchor && c.combo && followUpOptions(state, id, b, b.attack.cardIndex, b.attack.anchor).length) parts.push("+ optionally another strike");
    // Only offer a movement slot the attack can really take: never in the clinch or on the ground, only a Circle for hooks and
    // sweeps. Not once a combo's follow-up is picked either: a movement goes first, so adding one now would throw the combo
    // away to re-aim (move first, then Jab and the follow-up, to do all three).
    if (!b.moves.length && b.pendingMoveCard === null && !b.followUp && pairableMoves(state, id, c)) parts.push(c.width === 1 ? "+ optionally a movement" : "+ optionally a Circle");
    if (b.hint && !b.followUp) parts.push(`⚠ ${b.hint}`);
    return parts.join("  ·  ");
  }
  for (const m of b.moves) parts.push(isRest(m) ? `Rest (+${state.config.restStamina} stamina)` : slotName(state, id, m));
  if (b.pendingMoveCard !== null) parts.push(`${getCard(me.hand.movement[b.pendingMoveCard]).name} → pick destination`);
  if (b.defenseIndex !== null) parts.push(getCard(me.hand.defense[b.defenseIndex]).name);
  if (!parts.length && me.downed) {
    return state.config.ruleset === "boxing"
      ? "You're down! Stand Up before the count: stay down this turn and you're counted out."
      : "You're down! Stand Up, or Rest and cover up — stay down and a punch puts them on top of you.";
  }
  if (!parts.length) return state.phase !== "standing" ? "Pick an attack, or a move / rest — then another move, rest, or a guard." : "Pick an attack, or a move / rest — then another move, rest, a guard, or a straight.";
  if (b.moves.length === 1 && b.defenseIndex === null && b.pendingMoveCard === null) {
    // What can still follow this slot: on the ground never an attack; standing, a Circle opens up any attack, other moves only straights.
    const first = b.moves[0];
    const isCircle = isCardMove(first) && (getCard(me.hand.movement[first.cardIndex]) as MovementCard).move === "circle";
    const { from, staminaLeft } = positionAfterMoves(state, id, b);
    const canAttack = !me.downed && legalAttacks(state, id, from, staminaLeft, movePlayCard(state, id, first)).length > 0;
    const attackPart = !canAttack ? "" : isCircle ? ", or an attack" : ", or a straight";
    parts.push(`+ another movement, rest, a guard${attackPart}`);
  }
  return parts.join("  ·  ");
}
