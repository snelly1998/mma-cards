// Turn resolution: takes both commits and produces the next state. Pure.

import { DEFENSES, getCard } from "./cards";
import { drawUpTo } from "./deck";
import { nextRandom } from "./rng";
import { hexAdd, hexEquals, hexSub } from "./hex";
import type { Hex } from "./hex";
import { GUARD_FOR_TARGET, attackArc, legalMoveDests, opponentOf, validateCommit } from "./rules";
import { isRest } from "./types";
import type {
  AttackCard, Commit, DefenseCard, FighterId, FighterState, GameEvent, GameState, GuardKind, MovementCard, MovePlay, Phase,
} from "./types";

interface PendingAttack {
  fighter: FighterId;
  card: AttackCard;
  arc: Hex[];
  cancelled: boolean;
}

type PendingMove =
  | { rest: true }
  | {
      card: MovementCard;
      /** Destination as committed (used for step 1) */
      dest: Hex;
      /** Delta relative to the previous committed position (used for step 2) */
      delta: Hex;
    };

function isRestMove(m: PendingMove): m is { rest: true } {
  return "rest" in m;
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
  const wantsUp: boolean[] = [false, false];
  const wantsPass: boolean[] = [false, false];

  const dropGuard = (id: FighterId, reason: string) => {
    if (f[id].guard) {
      f[id].guard = null;
      events.push({ type: "guardDropped", fighter: id, reason });
    }
  };
  const changePhase = (phase: Phase, reason: string) => {
    if (state.phase === phase) return;
    const old = state.phase;
    state.phase = phase;
    dropGuard(0, "phase change");
    dropGuard(1, "phase change");
    // Hands are phase-specific: discard everything into the old phase's piles and draw fresh from the new one.
    for (const me of f) {
      for (const kind of ["attack", "defense", "movement"] as const) {
        me.piles[old][kind].discard.push(...me.hand[kind]);
        me.hand[kind] = [];
      }
    }
    events.push({ type: "phaseChange", phase, reason });
  };

  // ---- 1. Pay for cards, discard them, set guards, drop guards for attackers ----
  for (const id of [0, 1] as FighterId[]) {
    const me = f[id];
    const commit = commits[id];
    const queueMove = (play: MovePlay, prev: Hex): Hex => {
      if (isRest(play)) {
        moves[id].push({ rest: true });
        return prev;
      }
      const card = getCard(me.hand.movement[play.cardIndex]) as MovementCard;
      me.stamina -= card.stamina;
      if (card.move === "getup") wantsUp[id] = true;
      if (card.move === "pass") wantsPass[id] = true;
      moves[id].push({ card, dest: play.dest, delta: hexSub(play.dest, prev) });
      return play.dest;
    };
    const cardIndices = (plays: MovePlay[]) => plays.flatMap((p) => (isRest(p) ? [] : [p.cardIndex]));

    switch (commit.type) {
      case "attack": {
        const card = getCard(me.hand.attack[commit.cardIndex]) as AttackCard;
        me.stamina -= card.stamina;
        dropGuard(id, "attacked");
        attacks.push({ fighter: id, card, arc: attackArc(me.hex, commit.anchor, card.width, commit.sweep), cancelled: false });
        discard(me, "attack", [commit.cardIndex]);
        break;
      }
      case "moveDefend": {
        queueMove(commit.move, me.hex);
        const def = getCard(me.hand.defense[commit.defenseIndex]) as DefenseCard;
        me.stamina -= def.stamina;
        me.guard = def.guard;
        guardPlayedThisTurn[id] = def.guard;
        events.push({ type: "guardSet", fighter: id, guard: def.guard });
        discard(me, "movement", cardIndices([commit.move]));
        discard(me, "defense", [commit.defenseIndex]);
        break;
      }
      case "doubleMove": {
        const after = queueMove(commit.moves[0], me.hex);
        queueMove(commit.moves[1], after);
        discard(me, "movement", cardIndices(commit.moves));
        break;
      }
    }
  }

  // ---- 2 & 3. Movement, two simultaneous steps ----
  for (let step = 0; step < 2; step++) {
    const intents: (Hex | null)[] = [null, null];
    for (const id of [0, 1] as FighterId[]) {
      const mv = moves[id][step];
      if (!mv) continue;
      const me = f[id];
      if (isRestMove(mv)) {
        me.stamina = Math.min(state.config.maxStamina, me.stamina + state.config.restStamina);
        events.push({ type: "rest", fighter: id, stamina: state.config.restStamina });
        continue;
      }
      const opp = f[opponentOf(id)];
      const intended = step === 0 ? mv.dest : hexAdd(me.hex, mv.delta);
      const legal = legalMoveDests(state, id, mv.card, me.hex, opp.hex).some((h) => hexEquals(h, intended));
      if (!legal) {
        events.push({ type: "moveBlocked", fighter: id, card: mv.card.id, dest: intended, reason: "no longer legal" });
        continue;
      }
      if (hexEquals(intended, me.hex)) continue; // non-spatial move (getup / pass)
      intents[id] = intended;
    }
    if (intents[0] && intents[1] && hexEquals(intents[0], intents[1])) {
      for (const id of [0, 1] as FighterId[]) {
        const mv = moves[id][step];
        if (!isRestMove(mv)) events.push({ type: "moveBlocked", fighter: id, card: mv.card.id, dest: intents[id]!, reason: "collision" });
      }
      continue;
    }
    for (const id of [0, 1] as FighterId[]) {
      const to = intents[id];
      const mv = moves[id][step];
      if (!to || isRestMove(mv)) continue;
      events.push({ type: "move", fighter: id, card: mv.card.id, from: f[id].hex, to });
      f[id].hex = to;
    }
  }

  // ---- 4-6. Attacks: arc check, defense check, damage — fastest first ----
  // Fastest first; on the ground the top fighter wins speed ties.
  attacks.sort((a, b) => b.card.speed - a.card.speed || (a.fighter === state.top ? -1 : b.fighter === state.top ? 1 : 0));
  const takedownBy: FighterId[] = [];
  const submittedBy: FighterId[] = [];
  for (const atk of attacks) {
    const me = f[atk.fighter];
    const oppId = opponentOf(atk.fighter);
    const opp = f[oppId];

    if (atk.cancelled) {
      const reason = submittedBy.includes(oppId) ? "submitted" : "stunned";
      events.push({ type: "attackCancelled", fighter: atk.fighter, card: atk.card.id, reason });
      continue;
    }

    const reaches = atk.arc.some((h) => hexEquals(h, opp.hex));
    if (!reaches) {
      me.stamina -= atk.card.whiffStamina;
      events.push({ type: "attackWhiff", fighter: atk.fighter, card: atk.card.id, arc: atk.arc });
      continue;
    }

    const needed = GUARD_FOR_TARGET[atk.card.target];
    if (needed && guardPlayedThisTurn[oppId] === needed) {
      // Timed parry: no damage, counter, attacker eats a whiff penalty, guard stays.
      const def = findGuardCard(needed);
      me.stamina -= atk.card.whiffStamina;
      me.health -= def.counter;
      events.push({ type: "attackParried", fighter: atk.fighter, card: atk.card.id, counter: def.counter });
      continue;
    }

    let landedClean = false;
    if (needed && opp.guard === needed) {
      const dmg = Math.floor(atk.card.damage * state.config.blockMultiplier);
      opp.health -= dmg;
      events.push({ type: "attackBlocked", fighter: atk.fighter, card: atk.card.id, damage: dmg });
    } else {
      const staminaDamage = atk.card.staminaDamage ?? 0;
      opp.health -= atk.card.damage;
      opp.stamina -= staminaDamage;
      landedClean = true;
      events.push({ type: "attackLanded", fighter: atk.fighter, card: atk.card.id, damage: atk.card.damage, staminaDamage });
      if (atk.card.target === "takedown") takedownBy.push(atk.fighter);
      if (atk.card.target === "sub" && opp.stamina <= 0) {
        submittedBy.push(atk.fighter);
        for (const other of attacks) if (other.fighter === oppId && !other.cancelled) other.cancelled = true;
      }
    }
    dropGuard(oppId, "hit");
    if (landedClean && atk.card.stun) {
      for (const other of attacks) {
        if (other.fighter === oppId && other.card.speed < atk.card.speed) other.cancelled = true;
      }
    }
  }

  // ---- 7. Phase / position transitions ----
  if (takedownBy.length) {
    changePhase("ground", "takedown");
    // Both landed at once (equal speed): coin flip for top.
    let top = takedownBy[0];
    if (takedownBy.length === 2) {
      const r = nextRandom(state.rngState);
      state.rngState = r.state;
      top = r.value < 0.5 ? 0 : 1;
    }
    state.top = top;
    events.push({ type: "positionChange", top, reason: "takedown" });
  }
  if (state.phase === "ground" && (wantsUp[0] || wantsUp[1])) {
    let anyoneUp = false;
    for (const id of [0, 1] as FighterId[]) {
      if (!wantsUp[id]) continue;
      const oppId = opponentOf(id);
      if (guardPlayedThisTurn[oppId] === "getup") {
        // Timed block: getup fails and the riser is drained; blocker keeps the guard.
        f[id].stamina -= findGuardCard("getup").counterStamina ?? 0;
        events.push({ type: "getupBlocked", fighter: id, timed: true });
      } else if (f[oppId].guard === "getup") {
        events.push({ type: "getupBlocked", fighter: id, timed: false });
        dropGuard(oppId, "used");
      } else {
        anyoneUp = true;
      }
    }
    if (anyoneUp) {
      changePhase("standing", "getup");
      state.top = null;
    }
  }
  if (state.phase === "ground") {
    for (const id of [0, 1] as FighterId[]) {
      if (!wantsPass[id]) continue;
      const oppId = opponentOf(id);
      if (guardPlayedThisTurn[oppId] === "pass") {
        f[id].stamina -= findGuardCard("pass").counterStamina ?? 0;
        events.push({ type: "passBlocked", fighter: id, timed: true });
      } else if (f[oppId].guard === "pass") {
        events.push({ type: "passBlocked", fighter: id, timed: false });
        dropGuard(oppId, "used");
      } else {
        state.top = id;
        events.push({ type: "positionChange", top: id, reason: "pass" });
      }
    }
  }

  // ---- 8. Cleanup ----
  for (const id of [0, 1] as FighterId[]) {
    const me = f[id];
    me.stamina = Math.max(0, Math.min(state.config.maxStamina, me.stamina + state.config.staminaRegen));
    me.health = Math.max(0, me.health);
    for (const kind of ["attack", "defense", "movement"] as const) {
      const d = drawUpTo(me.hand[kind], me.piles[state.phase][kind], state.config.handSize[kind], state.rngState);
      me.hand[kind] = d.hand;
      me.piles[state.phase][kind] = d.pile;
      state.rngState = d.rngState;
    }
  }
  state.turn += 1;

  const dead = [f[0].health <= 0, f[1].health <= 0];
  let reason = "";
  if (dead[0] && dead[1]) (state.winner = "draw"), (reason = "KO");
  else if (dead[0]) (state.winner = 1), (reason = "KO");
  else if (dead[1]) (state.winner = 0), (reason = "KO");
  else if (submittedBy.length === 2) (state.winner = "draw"), (reason = "submission");
  else if (submittedBy.length === 1) (state.winner = submittedBy[0]), (reason = "submission");
  else if (state.turn >= state.config.maxTurns) {
    state.winner = f[0].health === f[1].health ? "draw" : f[0].health > f[1].health ? 0 : 1;
    reason = "decision";
  }
  if (state.winner !== null) events.push({ type: "gameOver", winner: state.winner, reason });

  state.log = [...state.log, ...events];
  return state;
}

function discard(me: FighterState, kind: "attack" | "defense" | "movement", indices: number[]) {
  const sorted = [...indices].sort((a, b) => b - a);
  for (const i of sorted) {
    const [card] = me.hand[kind].splice(i, 1);
    me.piles[getCard(card).phase][kind].discard.push(card);
  }
}

function findGuardCard(guard: GuardKind): DefenseCard {
  const c = DEFENSES.find((d) => d.guard === guard);
  if (!c) throw new Error(`No defense card for guard ${guard}`);
  return c;
}
