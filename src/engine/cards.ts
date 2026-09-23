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
  // Clinch — you're locked together, so these always reach. The dominant fighter's strikes crit against the cage.
  { kind: "attack", phase: "clinch", id: "clinch_punch", name: "Dirty Boxing", width: 1, target: "head", damage: 3, stamina: 2, speed: 7, whiffStamina: 0, stun: true, strike: "punch" },
  { kind: "attack", phase: "clinch", id: "elbow", name: "Elbow", width: 1, target: "head", damage: 4, stamina: 4, speed: 5, whiffStamina: 0, stun: true, strike: "elbow" },
  { kind: "attack", phase: "clinch", id: "knee", name: "Knee", width: 1, target: "body", damage: 4, stamina: 4, speed: 6, whiffStamina: 0, stun: true, strike: "knee" },
  /** Low damage, low risk: free and first to land. */
  { kind: "attack", phase: "clinch", id: "foot_stomp", name: "Foot Stomp", width: 1, target: "legs", damage: 1, stamina: 0, speed: 9, whiffStamina: 0 },
  /** A clean trip takes the fight to the ground with you on top. Defend Trip stops it. */
  { kind: "attack", phase: "clinch", id: "trip", name: "Trip", width: 1, target: "trip", damage: 2, stamina: 6, speed: 8, whiffStamina: 2, stun: true },
  // Ground
  { kind: "attack", phase: "ground", id: "gnp", name: "Ground and Pound", requires: "top", width: 1, target: "gnp", damage: 4, stamina: 4, speed: 6, whiffStamina: 0, stun: true, strike: "punch" },
  /** Drains stamina; a clean Sub that leaves the defender at 0 stamina is a submission win. */
  /** Not from the bottom of mount. */
  { kind: "attack", phase: "ground", id: "sub", name: "Submission", width: 1, target: "sub", damage: 0, staminaDamage: 5, stamina: 6, speed: 4, whiffStamina: 0, stun: true },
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
  // Clinch
  { kind: "defense", phase: "clinch", id: "defend_head", name: "Defend Head", guard: "high", counter: 2, stamina: 2 },
  { kind: "defense", phase: "clinch", id: "defend_body", name: "Defend Body", guard: "body", counter: 2, stamina: 2 },
  { kind: "defense", phase: "clinch", id: "defend_trip", name: "Defend Trip", guard: "trip", counter: 2, stamina: 2 },
  /** Dominant only: stops the pinned fighter reversing position. */
  { kind: "defense", phase: "clinch", id: "defend_pass", name: "Defend Pass", requires: "top", guard: "pass", counter: 0, counterStamina: 4, stamina: 2 },
  // Ground
  { kind: "defense", phase: "ground", id: "block", name: "Block", guard: "gnp", counter: 2, stamina: 2 },
  { kind: "defense", phase: "ground", id: "sub_block", name: "Sub Block", guard: "sub", counter: 2, stamina: 2 },
  { kind: "defense", phase: "ground", id: "block_getup", name: "Block Getup", guard: "getup", counter: 0, counterStamina: 4, stamina: 2 },
  { kind: "defense", phase: "ground", id: "block_pass", name: "Block Pass", guard: "pass", counter: 0, counterStamina: 4, stamina: 2 },
];

export const MOVEMENTS: MovementCard[] = [
  // Standing
  { kind: "movement", phase: "standing", id: "step", name: "Step", move: "step", stamina: 0 },
  { kind: "movement", phase: "standing", id: "circle", name: "Circle", move: "circle", stamina: 0 },
  { kind: "movement", phase: "standing", id: "lunge", name: "Lunge", move: "lunge", stamina: 2 },
  // Ground
  { kind: "movement", phase: "ground", id: "getup", name: "Getup", move: "getup", stamina: 2 },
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

export function getCard(id: string): Card {
  const c = CARD_INDEX[id];
  if (!c) throw new Error(`Unknown card: ${id}`);
  return c;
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
