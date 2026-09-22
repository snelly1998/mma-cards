import type { AttackCard, Card, DefenseCard, GuardKind, MovementCard, Phase } from "./types";

// Starter card set. Data only — tweak freely for balance.

export const ATTACKS: AttackCard[] = [
  // Standing
  /** Range 2: hits the aimed hex and the one behind it. */
  { kind: "attack", phase: "standing", id: "jab", name: "Jab", width: 1, range: 2, target: "head", damage: 2, stamina: 1, speed: 9, whiffStamina: 0 },
  { kind: "attack", phase: "standing", id: "cross", name: "Cross", width: 1, target: "head", damage: 4, stamina: 2, speed: 7, whiffStamina: 1, stun: true },
  { kind: "attack", phase: "standing", id: "uppercut", name: "Uppercut", width: 1, target: "head", damage: 6, stamina: 3, speed: 5, whiffStamina: 2, stun: true },
  { kind: "attack", phase: "standing", id: "body_straight", name: "Straight to Body", width: 1, target: "body", damage: 3, stamina: 1, speed: 8, whiffStamina: 1, stun: true },
  /** Teep: long, and shoves them out of the pocket — but only if you're already touching (see `resolveTurn`). */
  { kind: "attack", phase: "standing", id: "push_kick", name: "Push Kick", width: 1, range: 2, target: "body", damage: 3, stamina: 2, speed: 7, whiffStamina: 1, stun: true, knockback: 1 },
  { kind: "attack", phase: "standing", id: "hook", name: "Hook", width: 2, target: "head", damage: 4, stamina: 2, speed: 6, whiffStamina: 2, stun: true },
  { kind: "attack", phase: "standing", id: "body_hook", name: "Body Hook", width: 2, target: "body", damage: 4, stamina: 2, speed: 6, whiffStamina: 2, stun: true },
  { kind: "attack", phase: "standing", id: "overhand", name: "Overhand", width: 2, target: "head", damage: 6, stamina: 3, speed: 4, whiffStamina: 3, stun: true },
  { kind: "attack", phase: "standing", id: "leg_kick", name: "Leg Kick", width: 3, target: "legs", damage: 3, stamina: 2, speed: 5, whiffStamina: 2, stun: true },
  { kind: "attack", phase: "standing", id: "body_kick", name: "Body Kick", width: 3, target: "body", damage: 5, stamina: 3, speed: 4, whiffStamina: 3, stun: true },
  { kind: "attack", phase: "standing", id: "head_kick", name: "Head Kick", width: 3, target: "head", damage: 8, stamina: 4, speed: 3, whiffStamina: 4, stun: true },
  /** Fastest attack in the game: a landed takedown cancels the opponent's strike and takes the fight to the ground. Sprawl stops it. */
  { kind: "attack", phase: "standing", id: "takedown", name: "Takedown", width: 1, target: "takedown", damage: 2, stamina: 3, speed: 10, whiffStamina: 3, stun: true },
  // Ground
  { kind: "attack", phase: "ground", id: "gnp", name: "Ground and Pound", requires: "top", width: 1, target: "gnp", damage: 4, stamina: 2, speed: 6, whiffStamina: 0, stun: true },
  /** Drains stamina; a clean Sub that leaves the defender at 0 stamina is a submission win. */
  { kind: "attack", phase: "ground", id: "sub", name: "Submission", width: 1, target: "sub", damage: 2, staminaDamage: 3, stamina: 3, speed: 4, whiffStamina: 0, stun: true },
];

/** Player-facing names for what each guard stops. The `guard` keys themselves are engine identifiers — don't rename those. */
export const GUARD_LABELS: Record<GuardKind, string> = {
  high: "head", body: "body", check: "leg kicks", sprawl: "takedowns",
  gnp: "ground & pound", sub: "submissions", getup: "getups", pass: "passes",
};

export const DEFENSES: DefenseCard[] = [
  // Standing
  { kind: "defense", phase: "standing", id: "high_guard", name: "High Guard", guard: "high", counter: 3, stamina: 1 },
  { kind: "defense", phase: "standing", id: "body_guard", name: "Body Guard", guard: "body", counter: 3, stamina: 1 },
  { kind: "defense", phase: "standing", id: "check", name: "Check", guard: "check", counter: 4, stamina: 1 },
  { kind: "defense", phase: "standing", id: "sprawl", name: "Sprawl", guard: "sprawl", counter: 3, stamina: 1 },
  // Ground
  { kind: "defense", phase: "ground", id: "block", name: "Block", guard: "gnp", counter: 2, stamina: 1 },
  { kind: "defense", phase: "ground", id: "sub_block", name: "Sub Block", guard: "sub", counter: 2, stamina: 1 },
  { kind: "defense", phase: "ground", id: "block_getup", name: "Block Getup", guard: "getup", counter: 0, counterStamina: 2, stamina: 1 },
  { kind: "defense", phase: "ground", id: "block_pass", name: "Block Pass", guard: "pass", counter: 0, counterStamina: 2, stamina: 1 },
];

export const MOVEMENTS: MovementCard[] = [
  // Standing
  { kind: "movement", phase: "standing", id: "step", name: "Step", move: "step", stamina: 0 },
  { kind: "movement", phase: "standing", id: "circle", name: "Circle", move: "circle", stamina: 0 },
  { kind: "movement", phase: "standing", id: "lunge", name: "Lunge", move: "lunge", stamina: 1 },
  // Ground
  { kind: "movement", phase: "ground", id: "getup", name: "Getup", move: "getup", stamina: 1 },
  /** Bottom fighter reverses position and comes out on top. */
  { kind: "movement", phase: "ground", id: "pass", name: "Pass", requires: "bottom", move: "pass", stamina: 1 },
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
      overhand: 1, leg_kick: 2, body_kick: 1, head_kick: 1, takedown: 2,
    },
    defense: { high_guard: 4, body_guard: 3, check: 3, sprawl: 3 },
    movement: { step: 5, circle: 4, lunge: 1 },
  },
  ground: {
    attack: { gnp: 4, sub: 3 },
    defense: { block: 3, sub_block: 3, block_getup: 2, block_pass: 2 },
    movement: { getup: 4, pass: 4 },
  },
};

export function expandDeck(list: Record<string, number>): string[] {
  for (const id of Object.keys(list)) getCard(id); // fail fast on typos
  return Object.entries(list).flatMap(([id, n]) => Array<string>(n).fill(id));
}
