// Turn resolution: takes both commits and produces the next state. Pure.

import { DEFENSES, getCard } from "./cards";
import { drawUpTo } from "./deck";
import { directionTo, hexAdd, hexDistance, hexEquals, hexSub, neighbour, onBoard } from "./hex";
import type { Hex } from "./hex";
import { GUARD_FOR_TARGET, attackArc, attackOrigin, legalMoveDests, movementVsStrike, opponentOf, validateCommit } from "./rules";
import { isRest } from "./types";
import type {
  AttackCard, Commit, DefenseCard, FighterId, FighterState, GameEvent, GameState, GuardKind, MovementCard, MovePlay, Phase, Sweep,
} from "./types";

interface PendingAttack {
  fighter: FighterId;
  card: AttackCard;
  /** Direction index of the aimed hex from the strike origin; the arc is rebuilt after movement. */
  dir: number;
  sweep: Sweep;
  arc: Hex[];
  cancelled: boolean;
  /** Set once this strike has been worked out, so a later knockback doesn't rewrite a finished arc. */
  resolved: boolean;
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
  /** Every hex each fighter occupies this turn, start first (lunges include the hex they pass over). */
  const paths: Hex[][] = [[f[0].hex], [f[1].hex]];
  const wantsPass: boolean[] = [false, false];

  const dropGuard = (id: FighterId, reason: string) => {
    if (f[id].guard) {
      f[id].guard = null;
      events.push({ type: "guardDropped", fighter: id, reason });
    }
  };
  /**
   * Shove a fighter straight back along the line from the attacker. Only lands from touching range: a push kick
   * thrown at reach just hits, it doesn't open more distance. The cage stops the shove.
   */
  const pushBack = (byId: FighterId, victimId: FighterId, hexes: number) => {
    const by = f[byId];
    const victim = f[victimId];
    if (hexDistance(by.hex, victim.hex) !== 1) return;
    const dir = directionTo(by.hex, victim.hex);
    if (dir < 0) return;
    const from = victim.hex;
    let to = from;
    for (let i = 0; i < hexes; i++) {
      const next = neighbour(to, dir);
      if (!onBoard(next, state.config.boardRadius)) break; // backed into the cage
      to = next;
    }
    const moved = !hexEquals(to, from);
    events.push({ type: "knockback", fighter: victimId, from, to: moved ? to : null });
    if (!moved) return;
    victim.hex = to;
    // They throw from where they end up: re-aim any strike of theirs still waiting to resolve.
    for (const other of attacks) {
      if (other.fighter !== victimId || other.resolved) continue;
      const anchor = state.phase === "ground" ? f[byId].hex : neighbour(to, other.dir);
      other.arc = attackArc(to, anchor, other.card.width, other.sweep, other.card.range);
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
        const origin = attackOrigin(state, id, commit.move);
        const dir = state.phase === "ground" ? 0 : directionTo(origin, commit.anchor);
        attacks.push({ fighter: id, card, dir, sweep: commit.sweep, arc: [], cancelled: false, resolved: false });
        if (commit.move) {
          queueMove(commit.move, me.hex);
          discard(me, "movement", cardIndices([commit.move]));
        }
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
      if (mv.card.move === "lunge") paths[id].push(hexAdd(f[id].hex, { q: (to.q - f[id].hex.q) / 2, r: (to.r - f[id].hex.r) / 2 }));
      paths[id].push(to);
      f[id].hex = to;
    }
  }

  // ---- 4-6. Attacks: arc check, defense check, damage — fastest first ----
  // Arcs are built now, from wherever the attacker actually ended up (on the ground: the opponent's hex).
  for (const atk of attacks) {
    const me = f[atk.fighter];
    const anchor = state.phase === "ground" ? f[opponentOf(atk.fighter)].hex : neighbour(me.hex, atk.dir);
    atk.arc = attackArc(me.hex, anchor, atk.card.width, atk.sweep, atk.card.range);
  }
  attacks.sort((a, b) => b.card.speed - a.card.speed);
  const takedownBy: FighterId[] = [];
  const cleanSubs: { by: FighterId; drain: number }[] = [];
  const submittedBy: FighterId[] = [];
  for (const atk of attacks) {
    const me = f[atk.fighter];
    const oppId = opponentOf(atk.fighter);
    const opp = f[oppId];

    if (atk.cancelled) {
      atk.resolved = true;
      events.push({ type: "attackCancelled", fighter: atk.fighter, card: atk.card.id, reason: "stunned", arc: atk.arc });
      continue;
    }

    const mvs = movementVsStrike(me.hex, atk.arc, atk.card.width, atk.sweep, paths[oppId]);
    const reaches = atk.arc.some((h) => hexEquals(h, opp.hex)) || mvs.caughtPassing;
    atk.resolved = true;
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
      events.push({ type: "attackParried", fighter: atk.fighter, card: atk.card.id, counter: def.counter, arc: atk.arc, at: opp.hex });
      continue;
    }

    let landedClean = false;
    if (needed && opp.guard === needed) {
      const dmg = Math.floor(atk.card.damage * state.config.blockMultiplier);
      opp.health -= dmg;
      events.push({ type: "attackBlocked", fighter: atk.fighter, card: atk.card.id, damage: dmg, arc: atk.arc, at: opp.hex });
    } else {
      const staminaDamage = atk.card.staminaDamage ?? 0;
      const crit = mvs.intoStrike;
      const damage = crit ? Math.round(atk.card.damage * state.config.critMultiplier) : atk.card.damage;
      opp.health -= damage;
      landedClean = true;
      events.push({ type: "attackLanded", fighter: atk.fighter, card: atk.card.id, damage, staminaDamage, crit, caughtPassing: mvs.caughtPassing, arc: atk.arc, at: opp.hex });
      if (atk.card.target === "takedown") takedownBy.push(atk.fighter);
      if (atk.card.target === "sub") cleanSubs.push({ by: atk.fighter, drain: staminaDamage });
      else opp.stamina -= staminaDamage;
    }
    dropGuard(oppId, "hit");
    if (landedClean && atk.card.knockback) pushBack(atk.fighter, oppId, atk.card.knockback);
    if (landedClean && atk.card.stun) {
      for (const other of attacks) {
        if (other.fighter === oppId && other.card.speed < atk.card.speed) other.cancelled = true;
      }
    }
  }

  // ---- 7. Phase / position transitions ----
  // Simultaneous conflicting state changes are a stalemate: damage already traded, but nothing else happens.

  // Submissions: the drain (and tap) only applies if exactly one fighter landed a clean Sub.
  if (cleanSubs.length === 2) {
    for (const e of events) if (e.type === "attackLanded" && getCard(e.card).kind === "attack" && (getCard(e.card) as AttackCard).target === "sub") e.staminaDamage = 0;
    events.push({ type: "stalemate", what: "submission" });
  } else if (cleanSubs.length === 1) {
    // The drain applies first; if it leaves the victim at 0 (before end-of-turn regen), they tap.
    const { by, drain } = cleanSubs[0];
    const victim = f[opponentOf(by)];
    victim.stamina = Math.max(0, victim.stamina - drain);
    if (victim.stamina <= 0) submittedBy.push(by);
  }

  // Takedowns
  if (takedownBy.length === 2) {
    events.push({ type: "stalemate", what: "takedown" });
  } else if (takedownBy.length === 1) {
    changePhase("ground", "takedown");
    state.top = takedownBy[0];
    events.push({ type: "positionChange", top: takedownBy[0], reason: "takedown" });
  }

  // Getups and passes: first see which attempts get past the opponent's guard, then reconcile.
  if (state.phase === "ground") {
    const getupOk: boolean[] = [false, false];
    const passOk: boolean[] = [false, false];
    for (const id of [0, 1] as FighterId[]) {
      const oppId = opponentOf(id);
      if (wantsUp[id]) {
        if (guardPlayedThisTurn[oppId] === "getup") {
          f[id].stamina -= findGuardCard("getup").counterStamina ?? 0;
          events.push({ type: "getupBlocked", fighter: id, timed: true });
        } else if (f[oppId].guard === "getup") {
          events.push({ type: "getupBlocked", fighter: id, timed: false });
          dropGuard(oppId, "used");
        } else getupOk[id] = true;
      }
      if (wantsPass[id]) {
        if (guardPlayedThisTurn[oppId] === "pass") {
          f[id].stamina -= findGuardCard("pass").counterStamina ?? 0;
          events.push({ type: "passBlocked", fighter: id, timed: true });
        } else if (f[oppId].guard === "pass") {
          events.push({ type: "passBlocked", fighter: id, timed: false });
          dropGuard(oppId, "used");
        } else passOk[id] = true;
      }
    }
    const anyUp = getupOk[0] || getupOk[1];
    const passer = passOk[0] ? 0 : passOk[1] ? 1 : null;
    if (anyUp && passer !== null) {
      events.push({ type: "stalemate", what: "position" });
    } else if (anyUp) {
      changePhase("standing", "getup");
      state.top = null;
    } else if (passer !== null) {
      state.top = passer;
      events.push({ type: "positionChange", top: passer, reason: "pass" });
    }
  }

  // ---- 8. Cleanup ----
  for (const id of [0, 1] as FighterId[]) {
    const me = f[id];
    me.stamina = Math.max(0, Math.min(state.config.maxStamina, me.stamina + state.config.staminaRegen));
    me.health = Math.max(0, me.health);
    for (const kind of ["attack", "defense", "movement"] as const) {
      const d = drawUpTo(me.hand[kind], me.piles[state.phase][kind], state.config.handSize[kind], state.rngState, { distinct: kind !== "attack" });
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
