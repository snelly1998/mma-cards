// Perks: a career fighter's specialities. Every perk gives something and takes something, so none is a free upgrade.
// Card effects ride on the card ids in the fighter's deck (`jab~heavy_hands`, see `getCard`); the rest are read off
// the fighter's `perks` during the fight.

import type { Card } from "./types";

export type PerkId =
  | "heavy_hands" | "iron_chin" | "gas_tank" | "counter_puncher" | "wrestlers_base"
  | "submission_ace" | "fast_kicks" | "marathon" | "never_tap" | "cage_grabber" | "eye_pokes"
  | "nut_shot" | "steroids" | "trash_talker" | "showboat" | "hammer_fists" | "body_snatcher" | "killer_instinct" | "second_wind" | "slippery" | "shooter"
  | "volume_puncher" | "iron_liver" | "clinch_monster";

export interface Perk {
  id: PerkId;
  name: string;
  /** An emoji to know it by at a glance. */
  icon: string;
  /** The upside, then the cost. */
  gives: string;
  costs: string;
}

export const PERKS: Perk[] = [
  { id: "heavy_hands", icon: "🥊", name: "Heavy Hands", gives: "Punches +1 damage", costs: "Punches −1 speed" },
  { id: "fast_kicks", icon: "🦶", name: "Fast Kicks", gives: "Kicks +2 speed", costs: "Kicks −1 damage" },
  { id: "iron_chin", icon: "🗿", name: "Iron Chin", gives: "Head takes 4 more damage before you go down", costs: "−1 max stamina" },
  { id: "gas_tank", icon: "⛽", name: "Gas Tank", gives: "Rest gives +1 stamina", costs: "−3 max health" },
  { id: "marathon", icon: "🏃", name: "Marathon", gives: "+1 stamina back every turn", costs: "−3 max health" },
  { id: "second_wind", icon: "💨", name: "Second Wind", gives: "+6 stamina and +2 on every body area between rounds", costs: "−2 max stamina" },
  { id: "volume_puncher", icon: "🔂", name: "Volume Puncher", gives: "Punches on the feet cost 1 less stamina", costs: "Missed punches cost +1 stamina" },
  { id: "counter_puncher", icon: "🔁", name: "Counter Puncher", gives: "Timed guards hit back for +2", costs: "Whiffs cost +1 stamina" },
  { id: "steroids", icon: "💉", name: "Steroids", gives: "Every strike +1 damage, and +3 max health", costs: "1 less stamina back every turn" },
  { id: "killer_instinct", icon: "🩸", name: "Killer Instinct", gives: "Critical hits do double damage, not 1.5×", costs: "−3 max health" },
  { id: "iron_liver", icon: "🛡️", name: "Iron Liver", gives: "Body shots don't wear down your max stamina, and liver shots don't fold you", costs: "−2 max health" },
  { id: "body_snatcher", icon: "🫁", name: "Body Snatcher", gives: "Body shots drain +3 stamina", costs: "−2 max health" },
  { id: "eye_pokes", icon: "👁️", name: "Eye Pokes", gives: "Jabs have a 25% chance to stun", costs: "Jabs −1 speed" },
  { id: "nut_shot", icon: "🥜", name: "Nut Shot", gives: "Kicks have a 25% chance to land low: they double over, winded for the round, lose 6 stamina and any slower attack", costs: "Kicks cost +1 stamina" },
  { id: "shooter", icon: "🤼", name: "Shooter", gives: "Takedowns cost 2 less stamina and do +1 damage", costs: "Kicks −1 damage" },
  { id: "wrestlers_base", icon: "🧱", name: "Wrestler's Base", gives: "Sprawl and Defend Trip cost nothing, and timed ones hit back +2", costs: "Kicks −1 damage" },
  { id: "clinch_monster", icon: "🦍", name: "Clinch Monster", gives: "Clinch strikes +1 damage", costs: "Break Away costs +2 stamina" },
  { id: "cage_grabber", icon: "🤚", name: "Cage Grabber", gives: "40% chance to stuff a takedown with your back on the cage", costs: "Your takedowns cost +1 stamina" },
  { id: "slippery", icon: "🐟", name: "Slippery", gives: "Getups, passes and Break Away cost no stamina", costs: "−2 max health" },
  { id: "hammer_fists", icon: "🔨", name: "Hammer Fists", gives: "Ground and pound +2 damage and +1 speed", costs: "Submissions drain 1 less" },
  { id: "submission_ace", icon: "🐍", name: "Submission Ace", gives: "Submissions drain +1", costs: "Ground and pound −1 damage" },
  { id: "trash_talker", icon: "😤", name: "Trash Talker", gives: "They lose 4 stamina at the start of every round, still fuming", costs: "Lose, and it costs you 4× the usual popularity" },
  { id: "showboat", icon: "🕺", name: "Showboat", gives: "The judges love it: +2 damage and +1 strike on their cards every round", costs: "−2 max stamina, and a loss costs you 4× the usual popularity" },
  { id: "never_tap", icon: "🙅", name: "Never Tap", gives: "Submissions on you drain 2 less", costs: "Your submissions drain 1 less" },
];

export const PERK_INDEX: Record<string, Perk> = Object.fromEntries(PERKS.map((p) => [p.id, p]));

/** Iron Chin: extra head health. */
export const IRON_CHIN_HEAD = 4;
/** Iron Chin's cost: max stamina lost. */
export const IRON_CHIN_STAMINA = 1;
/** Marathon's cost: max health lost. */
export const MARATHON_HEALTH = 3;
/** Gas Tank: extra stamina from a Rest. */
export const GAS_TANK_REST = 1;
/** Gas Tank's cost: max health lost. */
export const GAS_TANK_HEALTH = 3;
/** Marathon: extra stamina regen each turn. */
export const MARATHON_REGEN = 1;
/** Second Wind: extra stamina, and extra on every body area, between rounds. */
export const SECOND_WIND_STAMINA = 6;
export const SECOND_WIND_AREAS = 2;
/** Second Wind's cost: max stamina lost. */
export const SECOND_WIND_MAX = 2;
/** Killer Instinct: what a critical hit multiplies damage by, instead of the config's. */
export const KILLER_CRIT = 2;
/** Killer Instinct's cost: max health lost. */
export const KILLER_HEALTH = 3;
/** Steroids: max health gained, and its cost, stamina regen lost every turn. */
export const STEROIDS_HEALTH = 3;
export const STEROIDS_REGEN = 1;
/** Body Snatcher's cost: max health lost. */
export const BODY_SNATCHER_HEALTH = 2;
/** Trash Talker: the stamina they lose at every bell. */
export const TRASH_TALK_STAMINA = 4;
/** Showboat: what the judges add to your damage and strikes landed every round, and its cost, max stamina lost. */
export const SHOWBOAT_DAMAGE = 2;
export const SHOWBOAT_STRIKES = 1;
export const SHOWBOAT_STAMINA = 2;
/** Trash Talker's and Showboat's cost: a loss with either on takes this many losses' popularity more, each. */
export const LOUD_LOSS_POP = 3;
/** Iron Liver's cost: max health lost. */
export const IRON_LIVER_HEALTH = 2;
/** Clinch Monster's cost: extra stamina to Break Away. */
export const CLINCH_MONSTER_BREAK = 2;
/** Slippery's cost: max health lost. */
export const SLIPPERY_HEALTH = 2;
/** Nut Shot: the chance a kick that lands clean lands low, and the stamina it takes. */
export const NUT_SHOT_CHANCE = 0.25;
export const NUT_SHOT_STAMINA = 6;
/** Never Tap: how much less a submission drains you. */
export const NEVER_TAP_RESIST = 2;

/** Cage Grabber: the chance a takedown that lands on you with your back on the cage gets stuffed instead. */
export const CAGE_GRABBER_CHANCE = 0.4;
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
      if (has("fast_kicks") && c.strike === "kick") { c.speed += 2; c.damage = less(c.damage); }
      if (has("wrestlers_base") && c.strike === "kick") c.damage = less(c.damage);
      if (has("counter_puncher")) c.whiffStamina += 1;
      if (has("volume_puncher") && c.strike === "punch" && c.phase === "standing") { c.stamina = Math.max(1, c.stamina - 1); c.whiffStamina += 1; }
      if (has("clinch_monster") && c.strike && c.phase === "clinch") c.damage += 1;
      if (has("submission_ace") && c.target === "sub" && c.staminaDamage) c.staminaDamage += 1;
      if (has("submission_ace") && c.target === "gnp") c.damage = less(c.damage);
      if (has("never_tap") && c.target === "sub" && c.staminaDamage) c.staminaDamage = less(c.staminaDamage);
      if (has("cage_grabber") && c.target === "takedown") c.stamina += 1;
      if (has("eye_pokes") && c.id === "jab") c.speed -= 1;
      if (has("nut_shot") && c.strike === "kick") c.stamina += 1;
      if (has("steroids") && c.strike && c.damage > 0) c.damage += 1;
      if (has("hammer_fists") && c.target === "gnp") { c.damage += 2; c.speed += 1; }
      if (has("hammer_fists") && c.target === "sub" && c.staminaDamage) c.staminaDamage = less(c.staminaDamage);
      if (has("body_snatcher") && c.target === "body" && c.strike) c.staminaDamage = (c.staminaDamage ?? 0) + 3;
      if (has("shooter") && c.target === "takedown") { c.stamina = Math.max(1, c.stamina - 2); c.damage += 1; }
      if (has("shooter") && c.strike === "kick") c.damage = less(c.damage);
      return c;
    }
    case "defense": {
      const c = { ...card };
      if (has("counter_puncher") && c.counter > 0) c.counter += 2;
      if (has("wrestlers_base") && (c.guard === "sprawl" || c.guard === "trip")) { c.stamina = 0; c.counter += 2; }
      return c;
    }
    case "movement":
      if (has("slippery") && (card.move === "getup" || card.move === "pass" || card.move === "break")) card = { ...card, stamina: 0 };
      // Clinch Monster's cost still holds with Slippery on: a free Break Away costs the 2.
      if (has("clinch_monster") && card.move === "break") card = { ...card, stamina: card.stamina + CLINCH_MONSTER_BREAK };
      return card;
  }
}
