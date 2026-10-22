// Perks: a career fighter's specialities. Every perk gives something and takes something, so none is a free upgrade.
// Card effects ride on the card ids in the fighter's deck (`jab~heavy_hands`, see `getCard`); the rest are read off
// the fighter's `perks` during the fight.

import type { Card } from "./types";

export type PerkId =
  | "heavy_hands" | "iron_chin" | "gas_tank" | "counter_puncher" | "wrestlers_base"
  | "submission_ace" | "fast_kicks" | "marathon" | "never_tap" | "cage_grabber" | "eye_pokes";

export interface Perk {
  id: PerkId;
  name: string;
  /** The upside, then the cost. */
  gives: string;
  costs: string;
}

export const PERKS: Perk[] = [
  { id: "heavy_hands", name: "Heavy Hands", gives: "Punches +1 damage", costs: "Punches −1 speed" },
  { id: "fast_kicks", name: "Fast Kicks", gives: "Kicks +1 speed", costs: "Kicks −1 damage" },
  { id: "iron_chin", name: "Iron Chin", gives: "Head takes 2 more damage before you go down", costs: "−1 max stamina" },
  { id: "gas_tank", name: "Gas Tank", gives: "Rest gives +1 stamina", costs: "−3 max health" },
  { id: "marathon", name: "Marathon", gives: "+1 stamina back every turn", costs: "Every attack −1 damage" },
  { id: "counter_puncher", name: "Counter Puncher", gives: "Timed guards hit back for +1", costs: "Whiffs cost +1 stamina" },
  { id: "wrestlers_base", name: "Wrestler's Base", gives: "Sprawl and Defend Trip cost 1 less", costs: "Kicks −1 damage" },
  { id: "submission_ace", name: "Submission Ace", gives: "Submissions drain +1", costs: "Ground and pound −1 damage" },
  { id: "never_tap", name: "Never Tap", gives: "Submissions on you drain 1 less", costs: "Your stamina-draining attacks drain 1 less" },
  { id: "cage_grabber", name: "Cage Grabber", gives: "25% chance to stuff a takedown with your back on the cage", costs: "Your takedowns cost +1 stamina" },
  { id: "eye_pokes", name: "Eye Pokes", gives: "Jabs have a 25% chance to stun", costs: "Jabs −1 damage" },
];

export const PERK_INDEX: Record<string, Perk> = Object.fromEntries(PERKS.map((p) => [p.id, p]));

/** Iron Chin: extra head health. */
export const IRON_CHIN_HEAD = 2;
/** Iron Chin's cost: max stamina lost. */
export const IRON_CHIN_STAMINA = 1;
/** Gas Tank: extra stamina from a Rest. */
export const GAS_TANK_REST = 1;
/** Gas Tank's cost: max health lost. */
export const GAS_TANK_HEALTH = 3;
/** Marathon: extra stamina regen each turn. */
export const MARATHON_REGEN = 1;
/** Never Tap: how much less a submission drains you. */
export const NEVER_TAP_RESIST = 1;

/** Cage Grabber: the chance a takedown that lands on you with your back on the cage gets stuffed instead. */
export const CAGE_GRABBER_CHANCE = 0.25;
/** Eye Pokes: the chance a jab that lands clean stuns. */
export const EYE_POKES_CHANCE = 0.25;

/** A card with a fighter's perks applied. Damage and drain never go below 1 when they started above 0. */
export function perkCard(card: Card, perks: readonly string[]): Card {
  if (!perks.length) return card;
  const has = (p: PerkId) => perks.includes(p);
  const less = (n: number) => (n > 0 ? Math.max(1, n - 1) : n);
  switch (card.kind) {
    case "attack": {
      const c = { ...card };
      if (has("heavy_hands") && c.strike === "punch") { c.damage += 1; c.speed -= 1; }
      if (has("fast_kicks") && c.strike === "kick") { c.speed += 1; c.damage = less(c.damage); }
      if (has("wrestlers_base") && c.strike === "kick") c.damage = less(c.damage);
      if (has("marathon")) c.damage = less(c.damage);
      if (has("counter_puncher")) c.whiffStamina += 1;
      if (has("submission_ace") && c.target === "sub" && c.staminaDamage) c.staminaDamage += 1;
      if (has("submission_ace") && c.target === "gnp") c.damage = less(c.damage);
      if (has("never_tap") && c.staminaDamage) c.staminaDamage = less(c.staminaDamage);
      if (has("cage_grabber") && c.target === "takedown") c.stamina += 1;
      if (has("eye_pokes") && c.id === "jab") c.damage = less(c.damage);
      return c;
    }
    case "defense": {
      const c = { ...card };
      if (has("counter_puncher") && c.counter > 0) c.counter += 1;
      if (has("wrestlers_base") && (c.guard === "sprawl" || c.guard === "trip")) c.stamina = Math.max(0, c.stamina - 1);
      return c;
    }
    case "movement":
      return card;
  }
}
