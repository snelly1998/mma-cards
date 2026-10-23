import { PERK_INDEX, perkCard } from "./perks";
import type { AttackCard, Card, DefenseCard, GuardKind, MovementCard, Phase } from "./types";

// Starter card set. Data only — tweak freely for balance.

export const ATTACKS: AttackCard[] = [
  // Standing
  /** Range 2: hits the aimed hex and the one behind it. */
  { kind: "attack", phase: "standing", id: "jab", name: "Jab", width: 1, range: 2, target: "head", damage: 2, stamina: 2, speed: 9, whiffStamina: 0, strike: "punch", combo: true },
  { kind: "attack", phase: "standing", id: "cross", name: "Cross", width: 1, target: "head", damage: 4, stamina: 4, speed: 7, whiffStamina: 2, stun: true, strike: "punch" },
  { kind: "attack", phase: "standing", id: "uppercut", name: "Uppercut", width: 1, target: "head", damage: 6, stamina: 6, speed: 5, whiffStamina: 4, stun: true, strike: "punch" },
  { kind: "attack", phase: "standing", id: "body_straight", name: "Straight to Body", width: 1, target: "body", damage: 3, stamina: 2, speed: 8, whiffStamina: 2, stun: true, strike: "punch" },
  /** Teep: long, and shoves them out of the pocket — but only if you're already touching (see `resolveTurn`). */
  { kind: "attack", phase: "standing", id: "push_kick", name: "Push Kick", width: 1, range: 2, target: "body", damage: 3, stamina: 4, speed: 7, whiffStamina: 2, stun: true, knockback: 1, strike: "kick" },
  { kind: "attack", phase: "standing", id: "hook", name: "Hook", width: 2, target: "head", damage: 4, stamina: 4, speed: 6, whiffStamina: 4, stun: true, strike: "punch" },
  { kind: "attack", phase: "standing", id: "body_hook", name: "Body Hook", width: 2, target: "body", damage: 4, stamina: 4, speed: 6, whiffStamina: 4, stun: true, strike: "punch" },
  { kind: "attack", phase: "standing", id: "overhand", name: "Overhand", width: 2, target: "head", damage: 6, stamina: 6, speed: 4, whiffStamina: 6, stun: true, strike: "punch" },
  { kind: "attack", phase: "standing", id: "leg_kick", name: "Leg Kick", width: 3, target: "legs", damage: 3, stamina: 4, speed: 5, whiffStamina: 4, stun: true, strike: "kick" },
  { kind: "attack", phase: "standing", id: "body_kick", name: "Body Kick", width: 3, target: "body", damage: 5, stamina: 6, speed: 4, whiffStamina: 6, stun: true, strike: "kick" },
  { kind: "attack", phase: "standing", id: "head_kick", name: "Head Kick", width: 3, target: "head", damage: 8, stamina: 8, speed: 3, whiffStamina: 8, stun: true, strike: "kick" },
  /** Fastest attack in the game: a landed takedown cancels the opponent's strike and takes the fight to the ground. Sprawl stops it. */
  { kind: "attack", phase: "standing", id: "takedown", name: "Takedown", width: 1, target: "takedown", damage: 2, stamina: 6, speed: 10, whiffStamina: 6, stun: true },
  /** Tie up: a clean hit takes the fight to the clinch with you dominant and them pinned against the cage. Sprawl stops it. */
  { kind: "attack", phase: "standing", id: "clinch", name: "Clinch", width: 1, target: "clinch", damage: 0, stamina: 4, speed: 8, whiffStamina: 4, stun: true },
  // Standing — learned in career mode (not in DEFAULT_DECK).
  /** Straight and quick where the Leg Kick is wide and slow. */
  { kind: "attack", phase: "standing", id: "oblique_kick", name: "Oblique Kick", width: 1, target: "legs", damage: 4, stamina: 3, speed: 7, whiffStamina: 2, stun: true, strike: "kick" },
  /** A heavier Push Kick: slower, harder, same shove. */
  { kind: "attack", phase: "standing", id: "side_kick", name: "Side Kick", width: 1, range: 2, target: "body", damage: 5, stamina: 5, speed: 6, whiffStamina: 4, stun: true, knockback: 1, strike: "kick" },
  /** The only punch with reach 2: closes like a Jab, lands like a Cross. */
  { kind: "attack", phase: "standing", id: "superman_punch", name: "Superman Punch", width: 1, range: 2, target: "head", damage: 5, stamina: 5, speed: 6, whiffStamina: 5, stun: true, strike: "punch", leaps: true },
  /** A punch that sweeps like a kick: catches them circling away. Costly to miss. */
  { kind: "attack", phase: "standing", id: "spinning_back_fist", name: "Spinning Back Fist", width: 3, target: "head", damage: 5, stamina: 5, speed: 6, whiffStamina: 6, stun: true, strike: "punch" },
  { kind: "attack", phase: "standing", id: "spinning_back_kick", name: "Spinning Back Kick", width: 1, range: 2, target: "body", damage: 7, stamina: 7, speed: 4, whiffStamina: 7, stun: true, knockback: 1, strike: "kick" },
  /** Head Kick damage from reach 2, and a knee can still hit a downed fighter. */
  { kind: "attack", phase: "standing", id: "flying_knee", name: "Flying Knee", width: 1, range: 2, target: "head", damage: 8, stamina: 8, speed: 5, whiffStamina: 8, stun: true, strike: "knee", leaps: true },
  /** A cheaper, slightly slower Takedown. */
  { kind: "attack", phase: "standing", id: "single_leg", name: "Single Leg", width: 1, target: "takedown", damage: 1, stamina: 4, speed: 9, whiffStamina: 4, stun: true },
  /**
   * Shoots from reach 2 and closes the gap when it lands. One slower than a Cross, and a strike thrown at the hex in
   * between meets it on the way in (see `resolveTurn`). Sprawl stops it.
   */
  { kind: "attack", phase: "standing", id: "lunging_takedown", name: "Lunging Takedown", width: 1, range: 2, target: "takedown", damage: 2, stamina: 7, speed: 6, whiffStamina: 7, stun: true },
  /** Slower and harder than a Takedown, and it lands you straight in mount. Sprawl stops it. */
  { kind: "attack", phase: "standing", id: "double_leg", name: "Double Leg", width: 1, target: "takedown", damage: 4, stamina: 8, speed: 7, whiffStamina: 8, stun: true, toMount: true },
  /**
   * Roll under them, take them down by a leg and come up already on a heel hook: a clean one drains like a submission
   * and taps them if it leaves them at 0, then the fight's on the ground with you on top. Costs half a tank. Sprawl stops it.
   */
  { kind: "attack", phase: "standing", id: "imanari_roll", name: "Imanari Roll", width: 1, target: "takedown", damage: 0, staminaDamage: 7, stamina: 10, speed: 5, whiffStamina: 10, stun: true, submits: true },
  /**
   * An open-handed hook, all speed and no damage: a clean one still stuns (their slower strike is cancelled) and, like
   * the Jab, it opens a combo, so the real shot can come right behind it.
   */
  { kind: "attack", phase: "standing", id: "slap", name: "209 Slap", width: 2, target: "head", damage: 0, stamina: 3, speed: 8, whiffStamina: 2, stun: true, strike: "punch", combo: true },
  /**
   * A fake, faster than anything: it does nothing on its own, but if they've got a guard up when it reaches them they
   * bite and drop it, so the strike that follows it (it opens a combo) finds them open.
   */
  { kind: "attack", phase: "standing", id: "feint", name: "Feint", width: 1, range: 2, target: "head", damage: 0, stamina: 1, speed: 11, whiffStamina: 0, combo: true, feint: true },
  /** Quick and straight at the shin: a clean one makes every movement card cost them 1 more stamina next turn. */
  { kind: "attack", phase: "standing", id: "calf_kick", name: "Calf Kick", width: 1, target: "legs", damage: 2, stamina: 3, speed: 8, whiffStamina: 2, stun: true, strike: "kick", hobbles: true },
  // Clinch — you're locked together, so these always reach. The dominant fighter's strikes crit against the cage.
  { kind: "attack", phase: "clinch", id: "clinch_punch", name: "Dirty Boxing", width: 1, target: "head", damage: 3, stamina: 2, speed: 7, whiffStamina: 0, stun: true, strike: "punch" },
  { kind: "attack", phase: "clinch", id: "elbow", name: "Elbow", width: 1, target: "head", damage: 4, stamina: 4, speed: 5, whiffStamina: 0, stun: true, strike: "elbow" },
  { kind: "attack", phase: "clinch", id: "knee", name: "Knee", width: 1, target: "body", damage: 4, stamina: 4, speed: 6, whiffStamina: 0, stun: true, strike: "knee" },
  /** Low damage, low risk: free and first to land. */
  { kind: "attack", phase: "clinch", id: "foot_stomp", name: "Foot Stomp", width: 1, target: "legs", damage: 1, stamina: 0, speed: 9, whiffStamina: 0 },
  /** A clean trip takes the fight to the ground with you on top. Defend Trip stops it. */
  { kind: "attack", phase: "clinch", id: "trip", name: "Trip", width: 1, target: "trip", damage: 2, stamina: 6, speed: 8, whiffStamina: 2, stun: true },
  // Clinch — learned in career mode.
  { kind: "attack", phase: "clinch", id: "thai_plum", name: "Thai Plum Knee", requires: "top", width: 1, target: "head", damage: 5, stamina: 5, speed: 5, whiffStamina: 0, stun: true, strike: "knee" },
  /** Slower and dearer than the Trip, but it hurts on the way down. */
  { kind: "attack", phase: "clinch", id: "body_lock", name: "Body Lock Takedown", width: 1, target: "trip", damage: 4, stamina: 8, speed: 6, whiffStamina: 2, stun: true },
  /**
   * Lift them off the mat and arch back over your own head: the hardest throw in the clinch, but slow and dear, and only
   * from the dominant side. Defend Trip stops it.
   */
  { kind: "attack", phase: "clinch", id: "suplex", name: "Suplex", requires: "top", width: 1, target: "trip", damage: 7, stamina: 9, speed: 4, whiffStamina: 3, stun: true },
  /** Big and spinning: hits like a Head Kick, and you spin out of the clinch afterwards, landed or not. */
  { kind: "attack", phase: "clinch", id: "spinning_elbow", name: "Spinning Elbow", width: 1, target: "head", damage: 6, stamina: 6, speed: 4, whiffStamina: 0, stun: true, strike: "elbow", breaksClinch: true },
  /** Wrapped around the neck: Defend Head stops it. */
  { kind: "attack", phase: "clinch", id: "guillotine", name: "Guillotine", width: 1, target: "sub", guardedBy: "high", damage: 0, staminaDamage: 5, stamina: 6, speed: 5, whiffStamina: 0, stun: true },
  // Ground
  { kind: "attack", phase: "ground", id: "gnp", name: "Ground and Pound", requires: "top", width: 1, target: "gnp", damage: 4, stamina: 4, speed: 6, whiffStamina: 0, stun: true, strike: "punch" },
  /** The basic submission (engine id `sub`): drains stamina, and a clean one that leaves the defender at 0 is a tap. Not from the bottom of mount. */
  { kind: "attack", phase: "ground", id: "sub", name: "Armbar", width: 1, target: "sub", damage: 0, staminaDamage: 5, stamina: 6, speed: 4, whiffStamina: 0, stun: true },
  // Ground — learned in career mode.
  { kind: "attack", phase: "ground", id: "ground_elbows", name: "Ground Elbows", requires: "top", width: 1, target: "gnp", damage: 5, stamina: 5, speed: 5, whiffStamina: 0, stun: true, strike: "elbow" },
  /** Offense from the bottom: Block stops it. Not from under mount. */
  { kind: "attack", phase: "ground", id: "upkick", name: "Upkick", requires: "bottom", width: 1, target: "gnp", damage: 4, stamina: 4, speed: 7, whiffStamina: 0, stun: true, strike: "kick" },
  /** The strongest finish there is, but only once you've passed to mount. */
  { kind: "attack", phase: "ground", id: "rear_naked_choke", name: "Rear Naked Choke", requires: "top", mountOnly: true, width: 1, target: "sub", damage: 0, staminaDamage: 8, stamina: 6, speed: 4, whiffStamina: 0, stun: true },
  /** Slow and deadly, from guard. */
  /** A shoulder lock from top or bottom: a smaller drain than the Armbar, but it hurts the body too. */
  { kind: "attack", phase: "ground", id: "kimura", name: "Kimura", width: 1, target: "sub", damage: 2, staminaDamage: 4, stamina: 6, speed: 5, whiffStamina: 0, stun: true, area: "body" },
  /** The biggest drain on the ground, but it's a leg lock: Block stops it, not Sub Block. */
  { kind: "attack", phase: "ground", id: "heel_hook", name: "Heel Hook", width: 1, target: "sub", guardedBy: "gnp", damage: 0, staminaDamage: 9, stamina: 8, speed: 3, whiffStamina: 0, stun: true },
  /** From the bottom of guard (not under mount): roll them and come up on top. Block Pass stops it. */
  { kind: "attack", phase: "ground", id: "sweep", name: "Sweep", requires: "bottom", width: 1, target: "trip", guardedBy: "pass", damage: 2, stamina: 5, speed: 6, whiffStamina: 0, stun: true },
  /** From mount, trap an arm with your legs: their Block stops nothing until they get out, and getting out only gets them back to mount. Block Pass stops it. */
  { kind: "attack", phase: "ground", id: "crucifix", name: "Crucifix", requires: "top", mountOnly: true, width: 1, target: "gnp", guardedBy: "pass", damage: 0, stamina: 4, speed: 6, whiffStamina: 0, stun: true, crucifix: true },
  { kind: "attack", phase: "ground", id: "triangle_choke", name: "Triangle Choke", requires: "bottom", width: 1, target: "sub", damage: 0, staminaDamage: 7, stamina: 7, speed: 3, whiffStamina: 0, stun: true },
];

/** Player-facing names for what each guard stops. The `guard` keys themselves are engine identifiers — don't rename those. */
export const GUARD_LABELS: Record<GuardKind, string> = {
  high: "head", body: "body", check: "leg kicks", sprawl: "takedowns & clinch", slip: "head (slipping)", trip: "trips",
  gnp: "ground & pound", sub: "submissions", getup: "getups", pass: "passes",
};

export const DEFENSES: DefenseCard[] = [
  // Standing
  { kind: "defense", phase: "standing", id: "high_guard", name: "High Guard", guard: "high", counter: 3, stamina: 2 },
  { kind: "defense", phase: "standing", id: "body_guard", name: "Body Guard", guard: "body", counter: 3, stamina: 2 },
  { kind: "defense", phase: "standing", id: "check", name: "Check", guard: "check", counter: 4, stamina: 2 },
  { kind: "defense", phase: "standing", id: "sprawl", name: "Sprawl", guard: "sprawl", counter: 3, stamina: 2 },
  /** Head strikes miss you; anything else lands as a crit. */
  { kind: "defense", phase: "standing", id: "head_movement", name: "Head Movement", guard: "slip", counter: 0, stamina: 2 },
  // Standing — learned in career mode. Heavy counters: twice the cost of the plain guard, and about twice the counter.
  /** Palm the punch or kick away and fire straight back down the middle. */
  { kind: "defense", phase: "standing", id: "parry", name: "Parry", guard: "high", counter: 6, stamina: 4, heavy: true },
  /** Take the body shot on the elbow and return fire before they can reset. */
  { kind: "defense", phase: "standing", id: "catch_and_return", name: "Catch and Return", guard: "body", counter: 6, stamina: 4, heavy: true },
  /** Pivot off their entry and hook them on the way in: takedowns and tie-ups. */
  { kind: "defense", phase: "standing", id: "check_hook", name: "Check Hook", guard: "sprawl", counter: 6, stamina: 4, heavy: true },
  /** Hands on the head as they shoot and drive it into the mat: less damage than the Check Hook, but it takes their gas too. */
  { kind: "defense", phase: "standing", id: "snap_down", name: "Snap Down", guard: "sprawl", counter: 3, counterStamina: 3, stamina: 4, heavy: true },
  // Clinch
  { kind: "defense", phase: "clinch", id: "defend_head", name: "Defend Head", guard: "high", counter: 2, stamina: 2 },
  { kind: "defense", phase: "clinch", id: "defend_body", name: "Defend Body", guard: "body", counter: 2, stamina: 2 },
  { kind: "defense", phase: "clinch", id: "defend_trip", name: "Defend Trip", guard: "trip", counter: 2, stamina: 2 },
  /** Dominant only: stops the pinned fighter reversing position. */
  { kind: "defense", phase: "clinch", id: "defend_pass", name: "Defend Pass", requires: "top", guard: "pass", counter: 0, counterStamina: 4, stamina: 2 },
  // Clinch — learned in career mode.
  /** Overhook the arm as they go for the trip, kill it, and knee them as they come back up. */
  { kind: "defense", phase: "clinch", id: "whizzer", name: "Whizzer", guard: "trip", counter: 4, stamina: 4, heavy: true },
  // Ground
  { kind: "defense", phase: "ground", id: "block", name: "Block", guard: "gnp", counter: 2, stamina: 2 },
  { kind: "defense", phase: "ground", id: "sub_block", name: "Sub Block", guard: "sub", counter: 2, stamina: 2 },
  { kind: "defense", phase: "ground", id: "block_getup", name: "Block Getup", guard: "getup", counter: 0, counterStamina: 4, stamina: 2 },
  { kind: "defense", phase: "ground", id: "block_pass", name: "Block Pass", guard: "pass", counter: 0, counterStamina: 4, stamina: 2 },
  // Ground — learned in career mode.
  /** Slip the arm out of the submission and crank one of theirs on the way: it stops submissions, not leg locks. */
  { kind: "defense", phase: "ground", id: "counter_lock", name: "Counter Lock", guard: "sub", counter: 4, stamina: 4, heavy: true },
];

export const MOVEMENTS: MovementCard[] = [
  // Standing
  { kind: "movement", phase: "standing", id: "step", name: "Step", move: "step", stamina: 0 },
  { kind: "movement", phase: "standing", id: "circle", name: "Circle", move: "circle", stamina: 0 },
  { kind: "movement", phase: "standing", id: "lunge", name: "Lunge", move: "lunge", stamina: 2 },
  // Ground
  { kind: "movement", phase: "ground", id: "getup", name: "Getup", move: "getup", stamina: 4 },
  /** Top: pass to mount. Bottom: reverse to top — or, from under mount, escape back to guard. */
  { kind: "movement", phase: "ground", id: "pass", name: "Pass", move: "pass", stamina: 2 },
  // Clinch
  /** The pinned fighter turns them: dominance swaps and so do the hexes, so the new pinned fighter is on the cage. */
  { kind: "movement", phase: "clinch", id: "clinch_pass", name: "Clinch Pass", requires: "bottom", move: "pass", stamina: 2 },
  /** Either fighter: break the clinch and go back to standing. */
  { kind: "movement", phase: "clinch", id: "break", name: "Break Away", move: "break", stamina: 2 },
];

export const CARD_INDEX: Record<string, Card> = Object.fromEntries(
  [...ATTACKS, ...DEFENSES, ...MOVEMENTS].map((c) => [c.id, c]),
);

/** Cards that were taken out or merged into others, so fights and loadouts saved with the old ids still load. */
export const RENAMED: Record<string, string> = { hold: "block_getup", clinch_hold: "defend_pass", defend_neck: "defend_head", armbar: "triangle_choke", standing_guillotine: "sprawl" };

/**
 * A card by id. A career fighter's trained cards sit in their deck as `<id>@<level>` (e.g. `head_kick@3`), and a fighter
 * with perks carries them on every card as `~<perk>+<perk>` (e.g. `head_kick@3~fast_kicks`): those come back with the
 * level's bonuses (see `levelCard`) and the perks' changes (see `perkCard`) applied, and keep the full id, so they
 * round-trip through hands and events.
 */
export function getCard(id: string): Card {
  const c = CARD_INDEX[id] ?? CARD_INDEX[RENAMED[id]] ?? variantCard(id);
  if (!c) throw new Error(`Unknown card: ${id}`);
  return c;
}

/** The plain card's id: `head_kick@3~fast_kicks` → `head_kick`. */
export function baseId(id: string): string {
  const at = id.search(/[@~]/);
  return at < 0 ? id : id.slice(0, at);
}

/** The deck id for a card at a level: the plain id at level 1. */
export function leveledId(id: string, level: number): string {
  return level > 1 ? `${id}@${level}` : id;
}

/** The deck id for a card carried by a fighter with these perks. */
export function perkedId(id: string, perks: readonly string[]): string {
  return perks.length ? `${id}~${[...perks].sort().join("+")}` : id;
}

const VARIANTS: Record<string, Card> = {};

function variantCard(id: string): Card | undefined {
  if (VARIANTS[id]) return VARIANTS[id];
  const tilde = id.indexOf("~");
  const head = tilde < 0 ? id : id.slice(0, tilde);
  const perks = tilde < 0 ? [] : id.slice(tilde + 1).split("+");
  if (perks.some((p) => !PERK_INDEX[p])) return undefined;
  const base = CARD_INDEX[baseId(head)] ?? CARD_INDEX[RENAMED[baseId(head)]];
  if (!base) return undefined;
  let level = 1;
  if (head.includes("@")) {
    level = Number(head.slice(head.indexOf("@") + 1));
    if (!Number.isInteger(level) || level < 2 || level > maxLevel(base)) return undefined;
  }
  return (VARIANTS[id] = { ...perkCard(levelCard(base, level), perks), id });
}

/** The highest level an attack or defense can be trained to. */
export const MAX_LEVEL = 5;

/** How far a card can be trained: movement that's already free can't get cheaper, other movement (and Head Movement) stops at 2. */
export function maxLevel(card: Card): number {
  if (card.kind === "movement") return card.stamina > 0 ? 2 : 1;
  if (card.kind === "defense" && card.guard === "slip") return 2;
  return MAX_LEVEL;
}

/**
 * A card trained up. Level 2: attacks +1 damage (+1 drain for submissions, +1 speed for the Clinch), defenses +1 counter
 * (+1 drain for those that drain instead; Head Movement, which never counters, costs 1 less), movement −1 stamina. Level 3: punches +1 speed, standing kicks / knees
 * can follow a Jab (clinch and ground strikes, which can never be in a hand with one, get +1 speed instead), grapples
 * cost 1 less; defenses cost 1 less. Damage only ever goes up the once: past level 3 it's about cost. Level 4: attacks
 * cost 1 less; defenses drain 1 stamina from the attacker on a counter. Level 5, a signature move: attacks lose nothing
 * extra on a whiff (those that never did cost 1 less again); defenses drain 1 more. A strike that does no damage (the 209 Slap) gets cheaper at level 2 instead
 * of more damage. No attack trains below 1 stamina: a level that would make it cheaper than that gives +1 speed instead.
 */
export function levelCard(card: Card, level: number): Card {
  const cheaper = (n: number) => Math.max(0, n - 1);
  if (level <= 1) return card;
  switch (card.kind) {
    case "attack": {
      const c: AttackCard = { ...card, level };
      // No attack ever gets free from training: cost stops at 1 (a base-free card like the Foot Stomp stays as it is).
      const floor = Math.min(1, card.stamina);
      const cheaper = () => {
        if (c.stamina > floor) c.stamina -= 1;
        // Already as cheap as it gets: the level makes it faster instead, so training still pays.
        else c.speed += 1;
      };
      if (c.damage > 0) c.damage += 1;
      else if (c.staminaDamage) c.staminaDamage += 1;
      else if (c.strike || c.feint) cheaper();
      else c.speed += 1;
      if (level >= 3) {
        if (c.strike === "punch") c.speed += 1;
        else if (c.strike && c.phase === "standing") c.comboFollow = true;
        else if (c.strike) c.speed += 1;
        else cheaper();
      }
      if (level >= 4) cheaper();
      if (level >= 5) {
        // Clinch and ground attacks never cost anything on a whiff: theirs get cheaper again instead.
        if (c.whiffStamina) c.whiffStamina = 0;
        else cheaper();
      }
      return c;
    }
    case "defense": {
      const c: DefenseCard = { ...card, level };
      if (c.guard === "slip") c.stamina = cheaper(c.stamina);
      else if (c.counterStamina) c.counterStamina += 1;
      else c.counter += 1;
      if (level >= 3) c.stamina = cheaper(c.stamina);
      if (level >= 4) c.counterStamina = (c.counterStamina ?? 0) + level - 3;
      return c;
    }
    case "movement":
      return { ...card, level, stamina: cheaper(card.stamina) };
  }
}

/** Default deck lists as card id → copies, per phase. Both fighters use this until decks exist. */
export type DeckList = Record<Phase, Record<Card["kind"], Record<string, number>>>;

export const DEFAULT_DECK: DeckList = {
  standing: {
    attack: {
      jab: 3, cross: 2, uppercut: 1, body_straight: 2, push_kick: 2, hook: 2, body_hook: 1,
      overhand: 1, leg_kick: 2, body_kick: 1, head_kick: 1, takedown: 2, clinch: 2,
    },
    defense: { high_guard: 4, body_guard: 3, check: 3, sprawl: 3, head_movement: 2 },
    movement: { step: 5, circle: 4, lunge: 1 },
  },
  clinch: {
    attack: { clinch_punch: 3, elbow: 2, knee: 3, foot_stomp: 2, trip: 2 },
    defense: { defend_head: 3, defend_body: 3, defend_trip: 2, defend_pass: 2 },
    movement: { clinch_pass: 3, break: 3 },
  },
  ground: {
    attack: { gnp: 4, sub: 3 },
    defense: { block: 3, sub_block: 3, block_getup: 2, block_pass: 2 },
    movement: { getup: 4, pass: 4 },
  },
};

/** A deck list with these cards taken out entirely (every phase and kind). A pile left empty just never draws. */
export function withoutCards(list: DeckList, ids: string[]): DeckList {
  for (const id of ids) getCard(id); // fail fast on typos
  const out = {} as DeckList;
  for (const [phase, kinds] of Object.entries(list) as [Phase, DeckList[Phase]][]) {
    out[phase] = {} as DeckList[Phase];
    for (const [kind, cards] of Object.entries(kinds) as [Card["kind"], Record<string, number>][]) {
      out[phase][kind] = Object.fromEntries(Object.entries(cards).filter(([id]) => !ids.includes(id)));
    }
  }
  return out;
}

export function expandDeck(list: Record<string, number>): string[] {
  for (const id of Object.keys(list)) getCard(id); // fail fast on typos
  return Object.entries(list).flatMap(([id, n]) => Array<string>(n).fill(id));
}
