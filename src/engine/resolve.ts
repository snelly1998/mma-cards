// Turn resolution: takes both commits and produces the next state. Pure.

import { baseId, getCard } from "./cards";
import { drawUpTo } from "./deck";
import {
  CAGE_GRABBER_CHANCE, EYE_POKES_CHANCE, GAS_TANK_REST, KILLER_CRIT, MARATHON_REGEN, NEVER_TAP_RESIST, NUT_SHOT_CHANCE, NUT_SHOT_STAMINA,
  SECOND_WIND_AREAS, SECOND_WIND_STAMINA, STEROIDS_REGEN, TRASH_TALK_STAMINA,
} from "./perks";
import { nextRandom } from "./rng";
import { PIN_COUNT } from "./rulesets";
import { judgeFight } from "./judges";
import type { Decision } from "./judges";
import { roundOf, startHexes, totalTurns } from "./game";
import { directionTo, hexAdd, hexDistance, hexEquals, hexRing, hexSub, neighbour, onBoard } from "./hex";
import type { Hex } from "./hex";
import {
  attackArc, guardFor, attackOrigin, effectiveSpeed, isLocked, legalMoveDests, moveCardCost, movementVsStrike, opponentOf, validateCommit,
} from "./rules";
import { AREAS, isRest, isStandUp } from "./types";
import type {
  Area, AttackCard, Commit, CornerGain, DefenseCard, FighterId, FighterState, GameEvent, GameState, MovementCard, MovePlay, Phase, RoundEndView, Sweep, Target,
} from "./types";

interface PendingAttack {
  fighter: FighterId;
  card: AttackCard;
  /** Speed after conditions (hobbled legs are -1). */
  speed: number;
  /** Direction index of the aimed hex from the strike origin; the arc is rebuilt after movement. */
  dir: number;
  sweep: Sweep;
  arc: Hex[];
  cancelled: string | null;
  /** What cancelled it, when a faster clean hit stunned it: that strike and its speed. */
  cancelledBy?: { card: string; speed: number };
  /** Set once this strike has been worked out, so a later knockback doesn't rewrite a finished arc. */
  resolved: boolean;
  /** The second strike of a combo: they walked into the opener, not this one, so walking in doesn't crit it. */
  followUp?: boolean;
}

type PendingMove =
  | { rest: true }
  | { standUp: true }
  | {
      card: MovementCard;
      /** Destination as committed (used for step 1) */
      dest: Hex;
      /** Delta relative to the previous committed position (used for step 2) */
      delta: Hex;
    };

/** Which body area a target damages; null for grapples and submissions. Ground and pound is to the head. */
const AREA_FOR_TARGET: Record<Target, Area | null> = {
  head: "head", body: "body", legs: "legs", gnp: "head", takedown: null, clinch: null, trip: null, sub: null,
};

/** An attack as a fighter throws it, with their `power` added to its damage: never below 1 when it had any. */
function powered(card: AttackCard, power = 0): AttackCard {
  return power && card.damage > 0 ? { ...card, damage: Math.max(1, card.damage + power) } : card;
}

/** Max stamina a clean strike to the body takes away for the rest of the fight; a liver shot takes more. */
export const BODY_WEAR = 1;
export const LIVER_WEAR = 2;
/** The most max stamina body work can take away in one fight. */
export const BODY_WEAR_MAX = 6;

/** Attacks that change position when they land clean. */
const GRAPPLES: Partial<Record<Target, true>> = { takedown: true, clinch: true, trip: true };

export function resolveTurn(input: GameState, commits: [Commit, Commit]): GameState {
  if (input.winner !== null) throw new Error("Game is over");
  for (const id of [0, 1] as FighterId[]) {
    const err = validateCommit(input, id, commits[id]);
    if (err) throw new Error(`Fighter ${id}: ${err}`);
  }

  const state: GameState = structuredClone(input);
  const events: GameEvent[] = [{ type: "turnStart", turn: state.turn }];
  const f = state.fighters;
  const radius = state.config.boardRadius;
  /** The phase the cards were played in; position changes from movement cards only count if it's unchanged. */
  const startPhase = state.phase;
  /** The defense card each fighter played this turn (a matching one parries). */
  const timedGuard: (DefenseCard | null)[] = [null, null];
  const attacks: PendingAttack[] = [];
  const moves: PendingMove[][] = [[], []];
  const wantsUp: boolean[] = [false, false];
  const wantsPass: boolean[] = [false, false];
  const wantsBreak: boolean[] = [false, false];
  /** Every hex each fighter occupies this turn, start first (lunges include the hex they pass over). */
  const paths: Hex[][] = [[f[0].hex], [f[1].hex]];

  const dropGuard = (id: FighterId, reason: string) => {
    if (f[id].guard) {
      f[id].guard = null;
      events.push({ type: "guardDropped", fighter: id, reason });
    }
  };
  /** Re-aim a fighter's not-yet-resolved strikes from where they now stand (after a shove or a pin). */
  const reaim = (id: FighterId) => {
    for (const other of attacks) {
      if (other.fighter !== id || other.resolved) continue;
      const anchor = isLocked(state) ? f[opponentOf(id)].hex : neighbour(f[id].hex, other.dir);
      other.arc = attackArc(f[id].hex, anchor, other.card.width, other.sweep, other.card.range);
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
      if (!onBoard(next, radius)) break; // backed into the cage
      to = next;
    }
    const moved = !hexEquals(to, from);
    events.push({ type: "knockback", fighter: victimId, from, to: moved ? to : null });
    if (!moved) return;
    victim.hex = to;
    reaim(victimId);
  };
  /** Clinch entry: drive the victim straight back until their back is on the cage; the clincher follows. */
  const pinToCage = (domId: FighterId) => {
    const vicId = opponentOf(domId);
    const dom = f[domId];
    const vic = f[vicId];
    const dir = directionTo(dom.hex, vic.hex);
    if (dir >= 0) {
      let to = vic.hex;
      while (hexRing(to) < radius && onBoard(neighbour(to, dir), radius)) to = neighbour(to, dir);
      if (!hexEquals(to, vic.hex)) {
        vic.hex = to;
        dom.hex = neighbour(to, dir + 3);
      }
    }
    events.push({ type: "pinned", fighter: vicId, hexes: [f[0].hex, f[1].hex] });
  };
  const changePhase = (phase: Phase, reason: string) => {
    if (state.phase === phase) return;
    const old = state.phase;
    const was = { phase: old, top: state.top, mount: state.mount };
    delete state.crucifix;
    state.phase = phase;
    state.top = null;
    state.mount = false;
    dropGuard(0, "phase change");
    dropGuard(1, "phase change");
    for (const me of f) me.downed = false;
    // Hands are phase-specific: discard everything into the old phase's piles and draw fresh from the new one.
    for (const me of f) {
      for (const kind of ["attack", "defense", "movement"] as const) {
        me.piles[old][kind].discard.push(...me.hand[kind]);
        me.hand[kind] = [];
      }
    }
    events.push({ type: "phaseChange", phase, reason, was });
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
      if (isStandUp(play)) {
        me.stamina -= state.config.standUpStamina;
        moves[id].push({ standUp: true });
        return prev;
      }
      const card = getCard(me.hand.movement[play.cardIndex]) as MovementCard;
      me.stamina -= moveCardCost(input, id, card);
      if (card.move === "getup") wantsUp[id] = true;
      if (card.move === "pass") wantsPass[id] = true;
      if (card.move === "break") wantsBreak[id] = true;
      moves[id].push({ card, dest: play.dest, delta: hexSub(play.dest, prev) });
      return play.dest;
    };
    const cardIndices = (plays: MovePlay[]) => plays.flatMap((p) => ("cardIndex" in p ? [p.cardIndex] : []));

    switch (commit.type) {
      case "attack": {
        const card = powered(getCard(me.hand.attack[commit.cardIndex]) as AttackCard, me.power);
        me.stamina -= card.stamina;
        dropGuard(id, "attacked");
        const origin = attackOrigin(state, id, commit.move);
        const dir = isLocked(state) ? 0 : directionTo(origin, commit.anchor);
        attacks.push({ fighter: id, card, speed: effectiveSpeed(state, id, card), dir, sweep: commit.sweep, arc: [], cancelled: null, resolved: false });
        // A combo: the second strike is its own attack, at its own speed, aimed from the same spot.
        const f = commit.followUp;
        if (f) {
          const second = powered(getCard(me.hand.attack[f.cardIndex]) as AttackCard, me.power);
          me.stamina -= second.stamina;
          attacks.push({ fighter: id, card: second, speed: effectiveSpeed(state, id, second), dir: directionTo(origin, f.anchor), sweep: f.sweep, arc: [], cancelled: null, resolved: false, followUp: true });
        }
        if (commit.move) {
          queueMove(commit.move, me.hex);
          discard(me, "movement", cardIndices([commit.move]));
        }
        discard(me, "attack", f ? [commit.cardIndex, f.cardIndex] : [commit.cardIndex]);
        break;
      }
      case "moveDefend": {
        queueMove(commit.move, me.hex);
        const def = getCard(me.hand.defense[commit.defenseIndex]) as DefenseCard;
        me.stamina -= def.stamina;
        me.guard = def.guard;
        timedGuard[id] = def;
        events.push({ type: "guardSet", fighter: id, guard: def.guard, card: def.id });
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
      if ("rest" in mv) {
        const rest = state.config.restStamina + (me.perks?.includes("gas_tank") ? GAS_TANK_REST : 0);
        me.stamina = Math.min(me.maxStamina, me.stamina + rest);
        events.push({ type: "rest", fighter: id, stamina: rest });
        continue;
      }
      if ("standUp" in mv) {
        me.downed = false;
        events.push({ type: "standUp", fighter: id });
        continue;
      }
      const opp = f[opponentOf(id)];
      const intended = step === 0 ? mv.dest : hexAdd(me.hex, mv.delta);
      const legal = legalMoveDests(state, id, mv.card, me.hex, opp.hex).some((h) => hexEquals(h, intended));
      if (!legal) {
        events.push({ type: "moveBlocked", fighter: id, card: mv.card.id, dest: intended, reason: "no longer legal" });
        continue;
      }
      if (hexEquals(intended, me.hex)) continue; // non-spatial move (getup / pass / break)
      intents[id] = intended;
    }
    if (intents[0] && intents[1] && hexEquals(intents[0], intents[1])) {
      for (const id of [0, 1] as FighterId[]) {
        const mv = moves[id][step];
        if ("card" in mv) events.push({ type: "moveBlocked", fighter: id, card: mv.card.id, dest: intents[id]!, reason: "collision" });
      }
      continue;
    }
    for (const id of [0, 1] as FighterId[]) {
      const to = intents[id];
      const mv = moves[id][step];
      if (!to || !("card" in mv)) continue;
      events.push({ type: "move", fighter: id, card: mv.card.id, from: f[id].hex, to });
      if (mv.card.move === "lunge") paths[id].push(hexAdd(f[id].hex, { q: (to.q - f[id].hex.q) / 2, r: (to.r - f[id].hex.r) / 2 }));
      paths[id].push(to);
      f[id].hex = to;
    }
  }

  // ---- 4-6. Attacks: arc check, defense check, damage — fastest first ----
  // A slip last turn primes this turn's counter; a slip this turn primes the next one.
  const countering = [f[0].counterReady, f[1].counterReady];
  // Last turn's Calf Kick tax has been paid; a clean one this turn sets it again.
  for (const me of f) me.calfKicked = false;
  for (const me of f) me.counterReady = false;
  // Arcs are built now, from wherever the attacker actually ended up (clinch / ground: the opponent's hex).
  /** A chance perk's roll, off the fight's seed so a replay rolls the same. */
  const chance = (p: number) => {
    const r = nextRandom(state.rngState);
    state.rngState = r.state;
    return r.value < p;
  };

  for (const atk of attacks) {
    const me = f[atk.fighter];
    const anchor = isLocked(state) ? f[opponentOf(atk.fighter)].hex : neighbour(me.hex, atk.dir);
    atk.arc = attackArc(me.hex, anchor, atk.card.width, atk.sweep, atk.card.range);
  }
  attacks.sort((a, b) => b.speed - a.speed);
  const grapples: { by: FighterId; target: Target; card: AttackCard }[] = [];
  const cleanSubs: { by: FighterId; drain: number }[] = [];
  const submittedBy: FighterId[] = [];
  /** Punched a downed opponent who stayed down: follow them to the ground — into mount if it landed clean, on top if they guarded it. */
  let finishedDowned: { by: FighterId; mount: boolean } | null = null;

  /** Damage to a body area; at 0 the area breaks (a debuff for the round) and a standing / clinched fighter goes down. */
  const hurtArea = (victimId: FighterId, target: Target, dmg: number, override?: Area) => {
    const area = override ?? AREA_FOR_TARGET[target];
    const victim = f[victimId];
    if (!area || dmg <= 0) return;
    victim.areas[area] = Math.max(0, victim.areas[area] - dmg);
    if (victim.areas[area] > 0) return;
    victim.areas[area] = state.config.areaKnockdownReset;
    victim.broken[area] = true;
    const knockdown = state.phase !== "ground" && !victim.downed;
    events.push({ type: "areaBroken", fighter: victimId, area, knockdown });
    if (!knockdown) return;
    if (state.phase === "clinch") changePhase("standing", "knockdown");
    victim.downed = true;
    dropGuard(victimId, "knocked down");
    for (const other of attacks) {
      if (other.resolved) continue;
      if (other.fighter === victimId) other.cancelled = "knocked down";
      // The rest of a combo pulls up: no pouncing on a fighter who went down this very turn.
      else other.cancelled = "they're down";
    }
  };

  for (const atk of attacks) {
    const me = f[atk.fighter];
    const oppId = opponentOf(atk.fighter);
    const opp = f[oppId];

    if (atk.cancelled) {
      atk.resolved = true;
      events.push({ type: "attackCancelled", fighter: atk.fighter, card: atk.card.id, reason: atk.cancelled, arc: atk.arc, speed: atk.speed, ...(atk.cancelledBy && { by: atk.cancelledBy }) });
      continue;
    }

    const mvs = movementVsStrike(me.hex, atk.arc, atk.card.width, atk.sweep, paths[oppId]);
    // A grapple shot from reach (the Lunging Takedown) crosses the hex in between: a strike there meets it on the way in.
    const shooting = attacks.find((o) => o.fighter === oppId && !o.resolved && !o.cancelled && GRAPPLES[o.card.target] && hexDistance(opp.hex, me.hex) > 1);
    const meetsShot = !!shooting && atk.arc.some((h) => hexEquals(h, shooting.arc[0]));
    const reaches = atk.arc.some((h) => hexEquals(h, opp.hex)) || mvs.caughtPassing || meetsShot;
    atk.resolved = true;
    // A leaping strike (Flying Knee, Superman Punch) carries the attacker a hex along its aim, landed or not. It's
    // not footwork, so it doesn't count as walking into anything; it does put them where a slower strike can land.
    if (atk.card.leaps && !isLocked(state)) {
      const from = me.hex;
      const to = neighbour(from, atk.dir);
      if (onBoard(to, radius) && !hexEquals(to, opp.hex)) {
        me.hex = to;
        events.push({ type: "leap", fighter: atk.fighter, card: atk.card.id, from, to });
        reaim(atk.fighter);
      }
    }
    if (!reaches) {
      me.stamina -= atk.card.whiffStamina;
      events.push({ type: "attackWhiff", fighter: atk.fighter, card: atk.card.id, arc: atk.arc });
      continue;
    }

    const downed = opp.downed;
    // A Feint: nothing lands, but a fighter with a guard up bites on it and drops it, timed or not.
    if (atk.card.feint) {
      const bit = !!opp.guard && !downed;
      if (bit) {
        timedGuard[oppId] = null;
        dropGuard(oppId, "feint");
      }
      events.push({ type: "attackWhiff", fighter: atk.fighter, card: atk.card.id, arc: atk.arc, bit });
      continue;
    }
    // Head movement: head strikes slip past (a whiff for the attacker); the guard stays up. Not from the canvas.
    if (!downed && opp.guard === "slip" && atk.card.target === "head") {
      me.stamina -= atk.card.whiffStamina;
      opp.counterReady = true;
      events.push({ type: "attackWhiff", fighter: atk.fighter, card: atk.card.id, arc: atk.arc, slipped: true });
      continue;
    }

    // In the crucifix an arm's trapped: nothing stops the top fighter's ground and pound.
    const needed = state.crucifix && state.top === atk.fighter && atk.card.target === "gnp" ? null : guardFor(atk.card);
    const parry = timedGuard[oppId];
    if (needed && parry?.guard === needed && state.phase === "ground" && state.mount && state.top === atk.fighter) {
      // Stuck under mount there's no hitting back: the timed guard just blocks it. Nothing else happens, guard stays.
      events.push({ type: "attackParried", fighter: atk.fighter, card: atk.card.id, counter: 0, arc: atk.arc, at: opp.hex, mounted: true, defense: parry.id });
      continue;
    }
    if (needed && parry?.guard === needed) {
      // Timed counter (the engine calls it a parry): no damage, attacker eats a whiff penalty, guard stays.
      me.stamina -= atk.card.whiffStamina;
      me.health -= parry.counter;
      me.stamina -= parry.counterStamina ?? 0;
      events.push({ type: "attackParried", fighter: atk.fighter, card: atk.card.id, counter: parry.counter, arc: atk.arc, at: opp.hex, defense: parry.id });
      if (downed) finishedDowned = { by: atk.fighter, mount: false };
      continue;
    }

    let landedClean = false;
    // Cage Grabber: back on the cage, a hand on the fence can stuff a takedown that would have landed. It goes as a block.
    const stuffed = !(needed && opp.guard === needed) && !downed && state.phase === "standing" && atk.card.target === "takedown"
      && !!opp.perks?.includes("cage_grabber") && hexRing(opp.hex) === radius && chance(CAGE_GRABBER_CHANCE);
    if (stuffed) events.push({ type: "perkProc", fighter: oppId, perk: "cage_grabber" });
    if ((needed && opp.guard === needed) || stuffed) {
      const dmg = Math.floor(atk.card.damage * state.config.blockMultiplier);
      opp.health -= dmg;
      events.push({ type: "attackBlocked", fighter: atk.fighter, card: atk.card.id, damage: dmg, arc: atk.arc, at: opp.hex });
      dropGuard(oppId, "hit");
      if (downed) finishedDowned = { by: atk.fighter, mount: false };
      hurtArea(oppId, atk.card.target, dmg, atk.card.area);
    } else {
      const staminaDamage = atk.card.staminaDamage ?? 0;
      const critWhy = mvs.intoStrike && !atk.followUp
        ? "they walked into it"
        : countering[atk.fighter]
          ? "a counter off the slip"
          : opp.guard === "slip"
            ? "head movement leaves the body open"
            : opp.broken.head && atk.card.strike === "punch"
              ? "they're rocked"
              : state.phase === "ground" && state.mount && state.top === atk.fighter && atk.card.target === "gnp"
                ? "from mount"
                : state.phase === "clinch" && state.top === atk.fighter && hexRing(opp.hex) === radius
                  ? "pinned against the cage"
                  : undefined;
      const crit = critWhy !== undefined;
      const multiplier = me.perks?.includes("killer_instinct") ? KILLER_CRIT : state.config.critMultiplier;
      const damage = crit ? Math.round(atk.card.damage * multiplier) : atk.card.damage;
      opp.health -= damage;
      landedClean = true;
      // Body work adds up: a clean strike to the body takes max stamina away for the rest of the fight. A crit to the
      // body on the feet (a punch or a kick, not a knee on the cage) finds the liver: they fold.
      const toBody = !!atk.card.strike && (atk.card.area ?? AREA_FOR_TARGET[atk.card.target]) === "body";
      // Iron Liver: body shots still hurt, but they don't wear the tank down or fold them.
      const ironLiver = !!opp.perks?.includes("iron_liver");
      const liver = toBody && crit && !ironLiver && !downed && state.phase === "standing" && (atk.card.strike === "punch" || atk.card.strike === "kick");
      const wear = toBody && !ironLiver ? Math.min(liver ? LIVER_WEAR : BODY_WEAR, BODY_WEAR_MAX - (opp.bodyWear ?? 0)) : 0;
      if (wear > 0) {
        opp.bodyWear = (opp.bodyWear ?? 0) + wear;
        opp.maxStamina -= wear;
        opp.stamina = Math.min(opp.stamina, opp.maxStamina);
      }
      events.push({ type: "attackLanded", fighter: atk.fighter, card: atk.card.id, damage, staminaDamage, crit, critWhy, caughtPassing: mvs.caughtPassing, arc: atk.arc, at: opp.hex, ...(wear > 0 && { wear }) });
      if (liver) events.push({ type: "liverShot", fighter: atk.fighter, card: atk.card.id });
      if (GRAPPLES[atk.card.target]) grapples.push({ by: atk.fighter, target: atk.card.target, card: atk.card });
      if (atk.card.hobbles) opp.calfKicked = true;
      if (atk.card.crucifix && state.phase === "ground" && state.mount && state.top === atk.fighter) {
        state.crucifix = true;
        events.push({ type: "positionChange", top: atk.fighter, reason: "crucifix" });
      }
      if (atk.card.target === "sub" || atk.card.submits) cleanSubs.push({ by: atk.fighter, drain: staminaDamage });
      else opp.stamina -= staminaDamage;
      dropGuard(oppId, "hit");
      if (downed) finishedDowned = { by: atk.fighter, mount: true };
      hurtArea(oppId, atk.card.target, liver ? Math.max(damage, opp.areas.body) : damage, atk.card.area);
    }
    if (landedClean && atk.card.knockback && !isLocked(state)) pushBack(atk.fighter, oppId, atk.card.knockback);
    // Eye Pokes: a clean jab can catch an eye, and that stuns like any heavier shot.
    const poked = landedClean && !atk.card.stun && baseId(atk.card.id) === "jab" && !!me.perks?.includes("eye_pokes") && chance(EYE_POKES_CHANCE);
    if (poked) events.push({ type: "perkProc", fighter: atk.fighter, perk: "eye_pokes" });
    // Nut Shot: a clean kick can land low. They double over: it drains them, and stuns like any heavier shot.
    const low = landedClean && atk.card.strike === "kick" && !!me.perks?.includes("nut_shot") && chance(NUT_SHOT_CHANCE);
    if (low) {
      opp.stamina = Math.max(0, opp.stamina - NUT_SHOT_STAMINA);
      opp.broken.body = true;
      events.push({ type: "perkProc", fighter: atk.fighter, perk: "nut_shot" });
    }
    if (landedClean && (atk.card.stun || poked || low)) {
      for (const other of attacks) {
        if (other.fighter === oppId && other.speed < atk.speed && !other.cancelled) {
          other.cancelled = "stunned";
          other.cancelledBy = { card: atk.card.id, speed: atk.speed };
        }
      }
    }
  }

  // ---- 7. Phase / position transitions ----
  // Simultaneous conflicting state changes are a stalemate: damage already traded, but nothing else happens.

  // Submissions: the drain (and tap) only applies if exactly one fighter landed a clean Sub.
  if (cleanSubs.length === 2) {
    // Both lock one up at once: a struggle that drains both of them (a flat amount, not the Sub's drain), but nobody taps.
    for (const { by } of cleanSubs) {
      const victim = f[opponentOf(by)];
      victim.stamina = Math.max(0, victim.stamina - state.config.subStruggleStamina);
    }
    events.push({ type: "stalemate", what: "submission", stamina: state.config.subStruggleStamina });
  } else if (cleanSubs.length === 1) {
    // The drain applies first; if it leaves the victim at 0 (before end-of-turn regen), they tap.
    const { by, drain } = cleanSubs[0];
    const victim = f[opponentOf(by)];
    const resist = victim.perks?.includes("never_tap") ? NEVER_TAP_RESIST : 0;
    victim.stamina = Math.max(0, victim.stamina - Math.max(1, drain - resist));
    if (victim.stamina <= 0) submittedBy.push(by);
  }

  let swept = false;
  if (finishedDowned !== null) {
    // Punching a fighter who stayed down follows them to the canvas: straight into mount, or just on top if they guarded it.
    changePhase("ground", "knockdown");
    state.top = finishedDowned.by;
    state.mount = finishedDowned.mount;
    events.push({ type: "positionChange", top: finishedDowned.by, reason: finishedDowned.mount ? "knockdown" : "knockdownGuarded" });
  } else if (grapples.length === 2) {
    events.push({ type: "stalemate", what: "takedown" });
  } else if (grapples.length === 1) {
    const { by, target, card } = grapples[0];
    // A grapple landed from reach (the Lunging Takedown) carries the shooter in: they end up next to their opponent.
    if (hexDistance(f[by].hex, f[opponentOf(by)].hex) > 1) {
      const from = f[by].hex;
      const beside = [0, 1, 2, 3, 4, 5].map((dir) => neighbour(f[opponentOf(by)].hex, dir)).filter((h) => onBoard(h, radius));
      f[by].hex = beside.sort((a, b) => hexDistance(from, a) - hexDistance(from, b))[0];
    }
    if (target === "clinch") {
      changePhase("clinch", "clinch");
      state.top = by;
      events.push({ type: "positionChange", top: by, reason: "clinch" });
      pinToCage(by);
    } else if (state.phase === "ground") {
      // Already down there (the Sweep): the bottom fighter rolls through and comes up on top, in guard. That settles
      // this turn's position: nobody's getup or pass goes through on top of it.
      swept = true;
      state.top = by;
      state.mount = false;
      events.push({ type: "positionChange", top: by, reason: "pass" });
    } else {
      changePhase("ground", target);
      state.top = by;
      events.push({ type: "positionChange", top: by, reason: target });
      if (card.toMount) {
        state.mount = true;
        events.push({ type: "positionChange", top: by, reason: "mount" });
      }
    }
  }

  // Getups, passes and breaks: only if the phase they were played in still holds. First see which attempts get past
  // the opponent's guard, then reconcile.
  if (state.phase === startPhase && isLocked(state) && !swept) {
    const upOk: boolean[] = [false, false];
    const passOk: boolean[] = [false, false];
    for (const id of [0, 1] as FighterId[]) {
      const oppId = opponentOf(id);
      if (wantsUp[id]) {
        if (timedGuard[oppId]?.guard === "getup") {
          f[id].stamina -= timedGuard[oppId]!.counterStamina ?? 0;
          events.push({ type: "getupBlocked", fighter: id, timed: true });
        } else if (f[oppId].guard === "getup") {
          events.push({ type: "getupBlocked", fighter: id, timed: false });
          dropGuard(oppId, "used");
        } else upOk[id] = true;
      }
      if (wantsBreak[id]) upOk[id] = true; // nothing holds a break
      if (wantsPass[id]) {
        if (timedGuard[oppId]?.guard === "pass") {
          f[id].stamina -= timedGuard[oppId]!.counterStamina ?? 0;
          events.push({ type: "passBlocked", fighter: id, timed: true });
        } else if (f[oppId].guard === "pass") {
          events.push({ type: "passBlocked", fighter: id, timed: false });
          dropGuard(oppId, "used");
        } else passOk[id] = true;
      }
    }
    const anyUp = upOk[0] || upOk[1];
    const passers = ([0, 1] as FighterId[]).filter((id) => passOk[id]);
    if ((anyUp && passers.length) || passers.length === 2) {
      events.push({ type: "stalemate", what: "position" });
    } else if (anyUp) {
      changePhase("standing", state.phase === "clinch" ? "break" : "getup");
    } else if (passers.length === 1) {
      const passer = passers[0];
      if (state.phase === "clinch") {
        // Turned: dominance swaps, and so do the hexes — the newly pinned fighter is the one on the cage.
        state.top = passer;
        [f[0].hex, f[1].hex] = [f[1].hex, f[0].hex];
        events.push({ type: "positionChange", top: passer, reason: "pass" });
        events.push({ type: "pinned", fighter: opponentOf(passer), hexes: [f[0].hex, f[1].hex] });
      } else if (state.top === passer) {
        state.mount = true;
        events.push({ type: "positionChange", top: passer, reason: "mount" });
      } else if (state.crucifix) {
        // Out of the crucifix, but only as far as mount.
        delete state.crucifix;
        events.push({ type: "positionChange", top: state.top!, reason: "crucifixEscape" });
      } else if (state.mount) {
        state.mount = false;
        events.push({ type: "positionChange", top: state.top!, reason: "escape" });
      } else {
        state.top = passer;
        events.push({ type: "positionChange", top: passer, reason: "pass" });
      }
    }
  }

  if (!state.mount) delete state.crucifix;

  // A Spinning Elbow spins you out of the tie-up: whatever it did, the clinch is over.
  if (startPhase === "clinch" && state.phase === "clinch" && attacks.some((a) => a.card.breaksClinch)) changePhase("standing", "break");

  // ---- 8. Cleanup ----
  for (const me of f) me.health = Math.max(0, me.health);
  state.turn += 1;

  // Boxing: down at the start of the turn and still down at the end of it, and that's the count. Counted out: a KO.
  const countedOut = ([0, 1] as FighterId[]).map((id) => state.config.ruleset === "boxing" && input.fighters[id].downed && f[id].downed);
  const dead = [f[0].health <= 0 || countedOut[0], f[1].health <= 0 || countedOut[1]];
  // Wrestling: the referee counts every turn that ends with someone holding mount. Lose it and the count starts over.
  if (state.config.ruleset === "wrestling" && state.phase === "ground" && state.mount && state.top !== null) {
    const count = state.pin?.by === state.top ? state.pin.count + 1 : 1;
    state.pin = { by: state.top, count };
    events.push({ type: "pinCount", fighter: state.top, count });
  } else delete state.pin;
  const pinned = state.pin && state.pin.count >= PIN_COUNT ? state.pin.by : null;
  let reason = "";
  let decision: Decision | undefined;
  if (dead[0] && dead[1]) (state.winner = "draw"), (reason = "KO");
  else if (dead[0]) (state.winner = 1), (reason = "KO");
  else if (dead[1]) (state.winner = 0), (reason = "KO");
  else if (submittedBy.length === 1) (state.winner = submittedBy[0]), (reason = "submission");
  else if (pinned !== null) (state.winner = pinned), (reason = "pin");
  else if (state.turn >= totalTurns(state.config)) {
    // To the judges, who score every round from the whole log (this turn's events included).
    const judged = judgeFight({ ...state, log: [...state.log, ...events] }, state.rngState);
    decision = judged.decision;
    state.rngState = judged.rngState;
    state.winner = decision.winner;
    reason = "decision";
  }
  // Boxing: knocked down (and the round not over), the fighter still standing goes off to a corner while the
  // referee counts: their own, unless the knockdown landed by it, and then the corner furthest from the downed fighter.
  if (state.winner === null && state.config.ruleset === "boxing" && state.turn % state.config.turnsPerRound !== 0) {
    for (const e of events) {
      if (e.type !== "areaBroken" || !e.knockdown || !f[e.fighter].downed) continue;
      const down = f[e.fighter];
      const me = f[opponentOf(e.fighter)];
      const own = startHexes(state.config)[me.id];
      const corners = [0, 1, 2, 3, 4, 5].map((dir) => {
        let h: Hex = { q: 0, r: 0 };
        for (let i = 0; i < radius; i++) h = neighbour(h, dir);
        return h;
      });
      const to = hexDistance(own, down.hex) >= 2
        ? own
        : corners.sort((a, b) => hexDistance(b, down.hex) - hexDistance(a, down.hex) || hexDistance(a, own) - hexDistance(b, own))[0];
      if (!hexEquals(to, me.hex)) {
        events.push({ type: "neutralCorner", fighter: me.id, from: me.hex, to });
        me.hex = to;
      }
      break;
    }
  }
  if (state.winner !== null) {
    // The fight's over: no end-of-turn regen, so the final numbers are the ones the finish left (a tap shows 0 stamina).
    const countOut = reason === "KO" && countedOut.some((c, id) => c && f[id].health > 0);
    events.push({ type: "gameOver", winner: state.winner, reason, ...(decision && { decision }), ...(countOut && { countedOut: true }) });
  } else {
    for (const me of f) {
      // Winded (body broken this round), or ridden (on your back on the ground): no free regen — Rest is the only way to get stamina back.
      const ridden = state.phase === "ground" && state.top !== null && state.top !== me.id;
      const regen = me.broken.body || ridden ? 0 : state.config.staminaRegen + (me.perks?.includes("marathon") ? MARATHON_REGEN : 0) - (me.perks?.includes("steroids") ? STEROIDS_REGEN : 0);
      me.stamina = Math.max(0, Math.min(me.maxStamina, me.stamina + regen));
    }
  }
  if (state.winner === null && state.turn % state.config.turnsPerRound === 0) {
    // Where the round ended, so the UI can hold that picture through the between-rounds stats.
    const bell: RoundEndView = {
      phase: state.phase, top: state.top, mount: state.mount,
      fighters: [0, 1].map((i) => ({ hex: f[i].hex, downed: f[i].downed, guard: f[i].guard, areas: { ...f[i].areas }, broken: { ...f[i].broken } })) as RoundEndView["fighters"],
    };
    // Between rounds: back to their corners standing, body areas recover some, debuffs clear. Overall health doesn't.
    changePhase("standing", "round");
    delete state.pin;
    const starts = startHexes(state.config);
    // A career fighter's corner crew gives more back on top: the coach stamina and body areas, the cutman health.
    const gains = f.map((me): CornerGain | null => {
      me.hex = starts[me.id];
      me.downed = false;
      me.counterReady = false;
      dropGuard(me.id, "round over");
      const crew = me.corner;
      const wind = !!me.perks?.includes("second_wind");
      const usual = Math.min(me.maxStamina, me.stamina + state.config.roundStamina + (wind ? SECOND_WIND_STAMINA : 0));
      const stamina = Math.min(me.maxStamina, usual + (crew?.stamina ?? 0));
      const gain: CornerGain = { health: 0, stamina: stamina - usual, areas: 0, ...(crew?.coach && { coach: crew.coach }), ...(crew?.cutman && { cutman: crew.cutman }) };
      me.stamina = stamina;
      for (const a of AREAS) {
        const plain = Math.min(me.maxAreas[a], me.areas[a] + state.config.areaRoundRegen + (wind ? SECOND_WIND_AREAS : 0));
        me.areas[a] = Math.min(me.maxAreas[a], plain + (crew?.areas ?? 0));
        gain.areas += me.areas[a] - plain;
        me.broken[a] = false;
      }
      if (crew?.health) {
        const health = Math.min(me.maxHealth, me.health + crew.health);
        gain.health = health - me.health;
        me.health = health;
      }
      return crew ? gain : null;
    }) as [CornerGain | null, CornerGain | null];
    // Trash Talker: a word across the cage between rounds, and they come out fuming.
    for (const me of f) if (me.perks?.includes("trash_talker")) { const opp = f[opponentOf(me.id)]; opp.stamina = Math.max(0, opp.stamina - TRASH_TALK_STAMINA); }
    events.push({ type: "roundStart", round: roundOf(state.config, state.turn), bell, ...(gains.some(Boolean) && { corner: gains }) });
  }

  for (const me of f) {
    for (const kind of ["attack", "defense", "movement"] as const) {
      const d = drawUpTo(me.hand[kind], me.piles[state.phase][kind], state.config.handSize[kind], state.rngState, { distinct: kind !== "attack" });
      me.hand[kind] = d.hand;
      me.piles[state.phase][kind] = d.pile;
      state.rngState = d.rngState;
    }
  }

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
