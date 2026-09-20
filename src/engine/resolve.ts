// Turn resolution: takes both commits and produces the next state. Pure.

import { DEFENSES, getCard } from "./cards";
import { drawUpTo } from "./deck";
import { hexAdd, hexEquals, hexSub } from "./hex";
import type { Hex } from "./hex";
import { attackArc, legalMoveDests, opponentOf, validateCommit } from "./rules";
import type {
  AttackCard, Commit, DefenseCard, FighterId, FighterState, GameEvent, GameState, GuardKind, MovementCard, Target,
} from "./types";

const GUARD_FOR_TARGET: Record<Target, GuardKind> = { head: "high", body: "body", legs: "check" };

interface PendingAttack {
  fighter: FighterId;
  card: AttackCard;
  arc: Hex[];
  cancelled: boolean;
}

interface PendingMove {
  card: MovementCard;
  /** Destination as committed (used for step 1) */
  dest: Hex;
  /** Delta relative to the previous committed destination (used for step 2) */
  delta: Hex;
}

export function resolveTurn(input: GameState, commits: [Commit, Commit]): GameState {
  if (input.winner !== null) throw new Error("Game is over");
  for (const id of [0, 1] as FighterId[]) {
    const err = validateCommit(input, id, commits[id]);
    if (err) throw new Error(`Fighter ${id}: ${err}`);
  }

  const state: GameState = structuredClone(input);
  const events: GameEvent[] = [{ type: "turnStart", turn: state.turn }];
  const f = state.fighters;
  const guardPlayedThisTurn: (GuardKind | null)[] = [null, null];
  const attacks: PendingAttack[] = [];
  const moves: PendingMove[][] = [[], []];

  // ---- 1. Pay for cards, discard them, set guards, drop guards for attackers ----
  for (const id of [0, 1] as FighterId[]) {
    const me = f[id];
    const commit = commits[id];
    const playMove = (cardIndex: number, dest: Hex, prev: Hex) => {
      const card = getCard(me.hand.movement[cardIndex]) as MovementCard;
      me.stamina -= card.stamina;
      moves[id].push({ card, dest, delta: hexSub(dest, prev) });
    };

    switch (commit.type) {
      case "attack": {
        const card = getCard(me.hand.attack[commit.cardIndex]) as AttackCard;
        me.stamina -= card.stamina;
        if (me.guard) {
          me.guard = null;
          events.push({ type: "guardDropped", fighter: id, reason: "attacked" });
        }
        attacks.push({ fighter: id, card, arc: attackArc(me.hex, commit.anchor, card.width, commit.sweep), cancelled: false });
        discard(me, "attack", [commit.cardIndex]);
        break;
      }
      case "moveDefend": {
        playMove(commit.move.cardIndex, commit.move.dest, me.hex);
        const def = getCard(me.hand.defense[commit.defenseIndex]) as DefenseCard;
        me.stamina -= def.stamina;
        me.guard = def.guard;
        guardPlayedThisTurn[id] = def.guard;
        events.push({ type: "guardSet", fighter: id, guard: def.guard });
        discard(me, "movement", [commit.move.cardIndex]);
        discard(me, "defense", [commit.defenseIndex]);
        break;
      }
      case "doubleMove": {
        playMove(commit.moves[0].cardIndex, commit.moves[0].dest, me.hex);
        playMove(commit.moves[1].cardIndex, commit.moves[1].dest, commit.moves[0].dest);
        discard(me, "movement", [commit.moves[0].cardIndex, commit.moves[1].cardIndex]);
        break;
      }
      case "rest":
        me.stamina = Math.min(state.config.maxStamina, me.stamina + state.config.restStamina);
        events.push({ type: "rest", fighter: id });
        break;
    }
  }

  // ---- 2 & 3. Movement, two simultaneous steps ----
  for (let step = 0; step < 2; step++) {
    const intents: (Hex | null)[] = [null, null];
    for (const id of [0, 1] as FighterId[]) {
      const mv = moves[id][step];
      if (!mv) continue;
      const me = f[id];
      const opp = f[opponentOf(id)];
      const intended = step === 0 ? mv.dest : hexAdd(me.hex, mv.delta);
      const legal = legalMoveDests(state, mv.card, me.hex, opp.hex).some((h) => hexEquals(h, intended));
      if (!legal) {
        events.push({ type: "moveBlocked", fighter: id, card: mv.card.id, dest: intended, reason: "no longer legal" });
        continue;
      }
      intents[id] = intended;
    }
    if (intents[0] && intents[1] && hexEquals(intents[0], intents[1])) {
      for (const id of [0, 1] as FighterId[]) {
        events.push({ type: "moveBlocked", fighter: id, card: moves[id][step].card.id, dest: intents[id]!, reason: "collision" });
      }
      continue;
    }
    for (const id of [0, 1] as FighterId[]) {
      const to = intents[id];
      if (!to) continue;
      events.push({ type: "move", fighter: id, card: moves[id][step].card.id, from: f[id].hex, to });
      f[id].hex = to;
    }
  }

  // ---- 4-6. Attacks: arc check, defense check, damage — fastest first ----
  attacks.sort((a, b) => b.card.speed - a.card.speed);
  for (const atk of attacks) {
    const me = f[atk.fighter];
    const oppId = opponentOf(atk.fighter);
    const opp = f[oppId];

    if (atk.cancelled) {
      events.push({ type: "attackCancelled", fighter: atk.fighter, card: atk.card.id, reason: "stunned" });
      continue;
    }

    const reaches = atk.arc.some((h) => hexEquals(h, opp.hex));
    if (!reaches) {
      me.stamina -= atk.card.whiffStamina;
      events.push({ type: "attackWhiff", fighter: atk.fighter, card: atk.card.id, arc: atk.arc });
      continue;
    }

    const needed = GUARD_FOR_TARGET[atk.card.target];
    if (guardPlayedThisTurn[oppId] === needed) {
      // Timed parry: no damage, counter, attacker eats a whiff penalty, guard stays.
      const def = findGuardCard(needed);
      me.stamina -= atk.card.whiffStamina;
      me.health -= def.counter;
      events.push({ type: "attackParried", fighter: atk.fighter, card: atk.card.id, counter: def.counter });
      continue;
    }

    let landedClean = false;
    if (opp.guard === needed) {
      const dmg = Math.floor(atk.card.damage * state.config.blockMultiplier);
      opp.health -= dmg;
      events.push({ type: "attackBlocked", fighter: atk.fighter, card: atk.card.id, damage: dmg });
    } else {
      opp.health -= atk.card.damage;
      landedClean = true;
      events.push({ type: "attackLanded", fighter: atk.fighter, card: atk.card.id, damage: atk.card.damage });
    }
    if (opp.guard) {
      opp.guard = null;
      events.push({ type: "guardDropped", fighter: oppId, reason: "hit" });
    }
    if (landedClean && atk.card.stun) {
      for (const other of attacks) {
        if (other.fighter === oppId && other.card.speed < atk.card.speed) other.cancelled = true;
      }
    }
  }

  // ---- 7. Cleanup ----
  for (const id of [0, 1] as FighterId[]) {
    const me = f[id];
    me.stamina = Math.max(0, Math.min(state.config.maxStamina, me.stamina + state.config.staminaRegen));
    me.health = Math.max(0, me.health);
    for (const kind of ["attack", "defense", "movement"] as const) {
      const d = drawUpTo(me.hand[kind], me.piles[kind], state.config.handSize[kind], state.rngState);
      me.hand[kind] = d.hand;
      me.piles[kind] = d.pile;
      state.rngState = d.rngState;
    }
  }
  state.turn += 1;

  const dead = [f[0].health <= 0, f[1].health <= 0];
  if (dead[0] && dead[1]) state.winner = "draw";
  else if (dead[0]) state.winner = 1;
  else if (dead[1]) state.winner = 0;
  else if (state.turn >= state.config.maxTurns) {
    state.winner = f[0].health === f[1].health ? "draw" : f[0].health > f[1].health ? 0 : 1;
  }
  if (state.winner !== null) {
    const reason = dead[0] || dead[1] ? "KO" : "decision";
    events.push({ type: "gameOver", winner: state.winner, reason });
  }

  state.log = [...state.log, ...events];
  return state;
}

function discard(me: FighterState, kind: "attack" | "defense" | "movement", indices: number[]) {
  const sorted = [...indices].sort((a, b) => b - a);
  for (const i of sorted) {
    const [card] = me.hand[kind].splice(i, 1);
    me.piles[kind].discard.push(card);
  }
}

function findGuardCard(guard: GuardKind): DefenseCard {
  const c = DEFENSES.find((d) => d.guard === guard);
  if (!c) throw new Error(`No defense card for guard ${guard}`);
  return c;
}
