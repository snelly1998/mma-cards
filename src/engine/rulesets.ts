// Rulesets: MMA (everything goes), and the single-sport careers' Boxing, Wrestling and BJJ, each with the cards that are
// legal under it and the deck its fighters bring. A card that isn't legal can't be played (see `cardUsable`).

import { baseId } from "./cards";
import type { DeckList } from "./cards";

export type Ruleset = "mma" | "boxing" | "wrestling" | "bjj";

export interface RulesetSpec {
  label: string;
  blurb: string;
  /** The plain card ids allowed; null for all of them. */
  legal: ReadonlySet<string> | null;
}

const BOXING_CARDS = [
  // Standing: punches only, and tying up to dirty box. No kicks, no takedowns.
  "jab", "cross", "uppercut", "body_straight", "hook", "body_hook", "overhand", "superman_punch", "feint", "clinch",
  "high_guard", "body_guard", "head_movement", "parry", "catch_and_return",
  "step", "circle", "lunge",
  // Clinch: dirty boxing, and fighting for (or out of) position. No knees, elbows or trips.
  "clinch_punch",
  "defend_head", "defend_body", "defend_pass",
  "clinch_pass", "break",
];

const WRESTLING_CARDS = [
  // Standing: takedowns and tie-ups only.
  "takedown", "single_leg", "lunging_takedown", "double_leg", "imanari_roll", "clinch",
  "sprawl", "snap_down",
  "step", "circle", "lunge",
  // Clinch: trips, throws (the suplex too) and the guillotine, no strikes.
  "trip", "body_lock", "suplex", "guillotine",
  "defend_head", "defend_trip", "defend_pass", "whizzer",
  "clinch_pass", "break",
  // Ground: no strikes (no ground and pound, elbows or upkicks); position and submissions are fair game.
  "sub", "kimura", "heel_hook", "rear_naked_choke", "triangle_choke", "sweep",
  "block", "sub_block", "block_getup", "block_pass", "counter_lock",
  "getup", "pass",
];

/** Wrestling: hold mount at the end of this many turns in a row (the turn you get there counts) and it's a pin. */
export const PIN_COUNT = 3;
const BJJ_CARDS = [
  // Standing: takedowns, tie-ups, and rolling for the legs.
  "takedown", "single_leg", "lunging_takedown", "double_leg", "imanari_roll", "clinch",
  "sprawl", "snap_down",
  "step", "circle", "lunge",
  // Clinch: trips, throws and the guillotine, no strikes, and no slams (no Suplex).
  "trip", "body_lock", "guillotine",
  "defend_head", "defend_trip", "defend_pass", "whizzer",
  "clinch_pass", "break",
  // Ground: every submission and sweep, and no strikes at all.
  "sub", "kimura", "heel_hook", "rear_naked_choke", "triangle_choke", "sweep",
  "block", "sub_block", "block_getup", "block_pass", "counter_lock",
  "getup", "pass",
];

export const RULESETS: Record<Ruleset, RulesetSpec> = {
  mma: { label: "MMA", blurb: "Everything goes: strikes, takedowns, the clinch and the ground.", legal: null },
  boxing: {
    label: "Boxing",
    blurb: "Punches only, no ground game. Clinching and dirty boxing allowed. No hitting a downed fighter, and stay down a turn and you're counted out.",
    legal: new Set(BOXING_CARDS),
  },
  wrestling: {
    label: "Wrestling",
    blurb: `Only takedowns on the feet, trips and the guillotine in the clinch, and no strikes on the ground. Hold mount for ${PIN_COUNT} turns and it's a pin.`,
    legal: new Set(WRESTLING_CARDS),
  },
  bjj: {
    label: "BJJ",
    blurb: "Submission grappling: takedowns, sweeps and submissions, and no strikes anywhere. Tap or be tapped.",
    legal: new Set(BJJ_CARDS),
  },
};

/**
 * How a sport's fights are timed, where it differs from MMA's 5:00 rounds of 10 turns (30 seconds a turn throughout).
 * Boxing: 3:00 rounds of 6 turns. Wrestling: one 15:00 match of 30 turns, with no rounds to break it up.
 */
export const ROUND_FORMATS: Partial<Record<Ruleset, { turnsPerRound: number; roundSeconds: number; rounds?: number }>> = {
  boxing: { turnsPerRound: 6, roundSeconds: 180 },
  wrestling: { turnsPerRound: 30, roundSeconds: 900, rounds: 1 },
};

/** How long a bout is, for a contract or a tale of the tape: "5 rounds", or "one 15-minute match". */
export function boutLength(ruleset: Ruleset | undefined, rounds: number): string {
  const format = ROUND_FORMATS[ruleset ?? "mma"];
  if (format?.rounds === 1) return `one ${format.roundSeconds / 60}-minute match`;
  return `${rounds} round${rounds === 1 ? "" : "s"}`;
}

/** Whether a card (any trained or perked copy of it) can be played under a ruleset. */
export function legalIn(ruleset: Ruleset | undefined, id: string): boolean {
  const legal = RULESETS[ruleset ?? "mma"].legal;
  return !legal || legal.has(baseId(id));
}

/** A deck list with every card the ruleset bans taken out. A pile left empty just never draws. */
export function rulesetDeck(list: DeckList, ruleset: Ruleset): DeckList {
  if (ruleset === "mma") return list;
  const out = {} as DeckList;
  for (const [phase, kinds] of Object.entries(list) as [keyof DeckList, DeckList[keyof DeckList]][]) {
    out[phase] = {} as DeckList[keyof DeckList];
    for (const [kind, cards] of Object.entries(kinds) as [keyof DeckList["standing"], Record<string, number>][]) {
      out[phase][kind] = Object.fromEntries(Object.entries(cards).filter(([id]) => legalIn(ruleset, id)));
    }
  }
  return out;
}

const EMPTY = { attack: {}, defense: {}, movement: {} };

/** What a boxer, a wrestler or a jiu-jitsu player brings to a fight: the legal cards, in a mix that suits the sport. */
export const SPORT_DECKS: Record<Exclude<Ruleset, "mma">, DeckList> = {
  boxing: {
    standing: {
      attack: { jab: 3, cross: 3, uppercut: 2, body_straight: 2, hook: 2, body_hook: 2, overhand: 1, clinch: 1 },
      defense: { high_guard: 4, body_guard: 3, head_movement: 3 },
      movement: { step: 5, circle: 4, lunge: 1 },
    },
    clinch: {
      attack: { clinch_punch: 4 },
      defense: { defend_head: 3, defend_body: 3, defend_pass: 2 },
      movement: { clinch_pass: 2, break: 4 },
    },
    ground: EMPTY,
  },
  wrestling: {
    standing: {
      attack: { takedown: 3, single_leg: 3, double_leg: 2, lunging_takedown: 2, clinch: 3 },
      defense: { sprawl: 6 },
      movement: { step: 5, circle: 4, lunge: 2 },
    },
    clinch: {
      attack: { trip: 3, body_lock: 2, suplex: 1, guillotine: 1 },
      defense: { defend_trip: 3, defend_head: 1, defend_pass: 2 },
      movement: { clinch_pass: 3, break: 2 },
    },
    ground: {
      attack: { sub: 2, kimura: 2, sweep: 2, triangle_choke: 1, heel_hook: 1, rear_naked_choke: 1 },
      defense: { block: 2, sub_block: 3, block_getup: 2, block_pass: 2 },
      movement: { getup: 3, pass: 4 },
    },
  },
  bjj: {
    standing: {
      attack: { takedown: 2, single_leg: 3, double_leg: 1, imanari_roll: 2, clinch: 3 },
      defense: { sprawl: 6 },
      movement: { step: 5, circle: 4, lunge: 2 },
    },
    clinch: {
      attack: { trip: 3, body_lock: 1, guillotine: 3 },
      defense: { defend_trip: 3, defend_head: 2, defend_pass: 2 },
      movement: { clinch_pass: 3, break: 1 },
    },
    ground: {
      attack: { sub: 3, kimura: 2, sweep: 3, triangle_choke: 2, heel_hook: 2, rear_naked_choke: 2 },
      defense: { block: 1, sub_block: 4, block_getup: 2, block_pass: 2 },
      movement: { getup: 1, pass: 5 },
    },
  },
};
