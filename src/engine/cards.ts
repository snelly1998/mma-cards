import type { AttackCard, Card, DefenseCard, MovementCard } from "./types";

// Starter card set. Data only — tweak freely for balance.

export const ATTACKS: AttackCard[] = [
  { kind: "attack", id: "jab", name: "Jab", width: 1, target: "head", damage: 2, stamina: 1, speed: 9, whiffStamina: 0 },
  { kind: "attack", id: "cross", name: "Cross", width: 1, target: "head", damage: 4, stamina: 2, speed: 7, whiffStamina: 1 },
  { kind: "attack", id: "uppercut", name: "Uppercut", width: 1, target: "head", damage: 6, stamina: 3, speed: 5, whiffStamina: 2, stun: true },
  { kind: "attack", id: "body_straight", name: "Straight to Body", width: 1, target: "body", damage: 3, stamina: 1, speed: 8, whiffStamina: 1 },
  { kind: "attack", id: "hook", name: "Hook", width: 2, target: "head", damage: 4, stamina: 2, speed: 6, whiffStamina: 2 },
  { kind: "attack", id: "body_hook", name: "Body Hook", width: 2, target: "body", damage: 4, stamina: 2, speed: 6, whiffStamina: 2 },
  { kind: "attack", id: "overhand", name: "Overhand", width: 2, target: "head", damage: 6, stamina: 3, speed: 4, whiffStamina: 3, stun: true },
  { kind: "attack", id: "leg_kick", name: "Leg Kick", width: 3, target: "legs", damage: 3, stamina: 2, speed: 5, whiffStamina: 2 },
  { kind: "attack", id: "body_kick", name: "Body Kick", width: 3, target: "body", damage: 5, stamina: 3, speed: 4, whiffStamina: 3 },
  { kind: "attack", id: "head_kick", name: "Head Kick", width: 3, target: "head", damage: 8, stamina: 4, speed: 3, whiffStamina: 4, stun: true },
];

export const DEFENSES: DefenseCard[] = [
  { kind: "defense", id: "high_guard", name: "High Guard", guard: "high", counter: 3, stamina: 1 },
  { kind: "defense", id: "body_guard", name: "Body Guard", guard: "body", counter: 3, stamina: 1 },
  { kind: "defense", id: "check", name: "Check", guard: "check", counter: 4, stamina: 1 },
];

export const MOVEMENTS: MovementCard[] = [
  { kind: "movement", id: "step", name: "Step", move: "step", stamina: 0 },
  { kind: "movement", id: "circle", name: "Circle", move: "circle", stamina: 0 },
  { kind: "movement", id: "retreat", name: "Retreat", move: "retreat", stamina: 0 },
  { kind: "movement", id: "lunge", name: "Lunge", move: "lunge", stamina: 1 },
];

export const CARD_INDEX: Record<string, Card> = Object.fromEntries(
  [...ATTACKS, ...DEFENSES, ...MOVEMENTS].map((c) => [c.id, c]),
);

export function getCard(id: string): Card {
  const c = CARD_INDEX[id];
  if (!c) throw new Error(`Unknown card: ${id}`);
  return c;
}

/** Default deck lists as card id → copies. Both fighters use this until decks exist. */
export const DEFAULT_DECK = {
  attack: {
    jab: 3, cross: 2, uppercut: 1, body_straight: 2, hook: 2, body_hook: 1,
    overhand: 1, leg_kick: 2, body_kick: 1, head_kick: 1,
  },
  defense: { high_guard: 4, body_guard: 3, check: 3 },
  movement: { step: 4, circle: 3, retreat: 2, lunge: 1 },
} satisfies Record<Card["kind"], Record<string, number>>;

export function expandDeck(list: Record<string, number>): string[] {
  return Object.entries(list).flatMap(([id, n]) => Array<string>(n).fill(id));
}
