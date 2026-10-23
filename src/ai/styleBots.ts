// Fighting-style bots: the heuristic bot with its weights nudged, a per-card style layered on top, and a deck with
// the cards that don't fit the style taken out and a few signature career moves put in.
// Balanced with `npm run sim:styles`: each style wins 47-52% of its fights against the others.

import { DEFAULT_DECK, getCard, withoutCards } from "../engine";
import type { DeckList } from "../engine";
import { DEFAULT_WEIGHTS, makeHeuristicBot } from "./heuristicBot";
import type { BotStyle, BotWeights } from "./heuristicBot";
import type { Bot } from "./types";

const KICKS = ["push_kick", "leg_kick", "body_kick", "head_kick"];
/** Strikers don't finish on the ground: no ground and pound, no submissions. */
const GROUND_ATTACKS = ["gnp", "sub"];

/** A deck list with extra copies of these cards added, each to its own phase and kind. */
function withCards(list: DeckList, added: Record<string, number>): DeckList {
  const out = structuredClone(list);
  for (const [id, n] of Object.entries(added)) {
    const card = getCard(id);
    const pile = out[card.phase][card.kind];
    pile[id] = (pile[id] ?? 0) + n;
  }
  return out;
}

/**
 * A style: the default deck less the cards that don't fit it, plus its signature career moves, and the heuristic
 * bot's weights nudged towards how it likes to fight.
 */
function styled(name: string, removed: string[], added: Record<string, number>, weights: Partial<BotWeights>, style: BotStyle): Bot {
  return { ...makeHeuristicBot({ ...DEFAULT_WEIGHTS, ...weights }, name, style), deck: withCards(withoutCards(DEFAULT_DECK, removed), added), style };
}

/** Fast standing strikes from range: jabs, straights and teeps, and back out of the pocket. Wants no part of grappling. */
export const karateBot = styled(
  "Karate",
  ["hook", "body_hook", "uppercut", "overhand", "takedown", "clinch", ...GROUND_ATTACKS],
  { side_kick: 2, oblique_kick: 1, spinning_back_kick: 1 },
  { aggression: 1.6, leavePocket: 2.4, takedown: 0, clinch: 0, trip: 0, getupBottom: 4, getupMounted: 5, breakPinned: 4 },
  {
    cards: {
      jab: 2, cross: 1.2, body_straight: 1.2, push_kick: 2, leg_kick: 0.8, body_kick: 0.5,
      side_kick: 2, oblique_kick: 1.2, spinning_back_kick: 1,
      trip: -1, clinch_pass: -1,
      break: 3, getup: 3, sprawl: 1, head_movement: 0.5,
    },
    range: { adjacent: -0.2, two: 1, far: -0.5 },
    // Hurt: get out of the pocket and keep them off with kicks from range.
    hurt: { cards: { push_kick: 1, side_kick: 1, jab: 0.5 }, range: { adjacent: -1.2, two: 0.8, far: 0.4 }, attack: 1 },
  },
);

/**
 * Lives in the pocket throwing punches; ties up now and then to dirty box, but never kicks or shoots. No signature
 * move: a deck of nothing but punches is already the strongest there is, so the extra Jab and Clinch thin it out.
 */
export const boxerBot = styled(
  "Boxer",
  ["takedown", ...KICKS, ...GROUND_ATTACKS],
  { jab: 1, clinch: 1 },
  { aggression: 1.2, leavePocket: 0.6, takedown: 0, clinch: 1, trip: 0.5, getupBottom: 4, getupMounted: 5 },
  {
    cards: {
      jab: 1.2, cross: 1.5, body_straight: 1.2, hook: 1.5, body_hook: 1.5, uppercut: 1.5, overhand: 1.2, superman_punch: 1.2,
      clinch: -1,
      clinch_punch: 2.5, elbow: -0.5, knee: -0.5, trip: -2, break: 0.8, getup: 3,
      head_movement: 1, high_guard: 0.5, sprawl: 0.8,
    },
    range: { adjacent: 1.2, two: -0.2, far: -1 },
    // Hurt: tie them up and lean on them to ride it out, dirty boxing inside instead of breaking away.
    hurt: { cards: { clinch: 4, clinch_punch: 1, break: -3 }, range: { adjacent: 0.5, two: 0, far: -0.5 }, attack: 0.4 },
  },
);

/** Kicks on the feet, then forces the clinch to go to work with knees and elbows. Gets back up off the mat. */
export const muayThaiBot = styled(
  "Muay Thai",
  ["takedown", ...GROUND_ATTACKS],
  { thai_plum: 2, calf_kick: 1, sprawl: 1 },
  { aggression: 1.7, clinch: 8, passClinch: 5, breakPinned: 0.5, takedown: 0, getupBottom: 4, getupMounted: 5 },
  {
    cards: {
      leg_kick: 1.8, body_kick: 2, head_kick: 1.8, push_kick: 1, clinch: 3,
      calf_kick: 1.2, knee: 2.5, elbow: 2.5, thai_plum: 2.5, clinch_pass: 1, break: -3, getup: 3, check: 1, defend_pass: 0.5,
    },
    range: { adjacent: 0.5, two: 1, far: -1 },
    // Hurt: grab the plum and work knees rather than trade kicks.
    hurt: { cards: { clinch: 2, thai_plum: 1, knee: 1 }, range: { adjacent: 0.5, two: 0, far: -0.5 }, attack: 0.5 },
  },
);

/** Gets it to the ground at all costs: shoots, clinches to trip, and holds them down once there. */
export const wrestlerBot = styled(
  "Wrestler",
  KICKS,
  { single_leg: 1, double_leg: 1, kimura: 1, suplex: 1 },
  { takedown: 9, trip: 8, clinch: 5, passToMount: 5, reversal: 4, escapeMount: 5, getupBottom: -2, getupMounted: 0 },
  {
    cards: {
      takedown: 4, single_leg: 2, double_leg: 1.5, kimura: 0.5, clinch: 2.5, trip: 3.5, suplex: 1.5, jab: 0.3, lunge: 1, gnp: 1, sub: 0.5, pass: 1, clinch_pass: 1,
      getup: -5, break: -4, block_getup: 2,
    },
    range: { adjacent: 1.5, two: 0.3, far: -1.5 },
    // Hurt: shoot or tie up, anything to stop the striking.
    hurt: { cards: { takedown: 3, single_leg: 3, double_leg: 3, clinch: 2.5, trip: 2 }, range: { adjacent: 1.2, two: 0, far: -1.2 }, attack: 1 },
  },
);

/**
 * Jiu-jitsu: happy anywhere on the ground, on top or underneath, sweeping and hunting the tap. Only fights under BJJ
 * rules (the BJJ ladder and the ABCD), with the BJJ deck, so it's not one of the circuit's styles.
 */
export const bjjBot = styled(
  "BJJ",
  KICKS,
  { imanari_roll: 1, triangle_choke: 1, heel_hook: 1 },
  { takedown: 6, trip: 6, clinch: 5, subFlat: 6, subPerDrain: 0.6, passToMount: 4, reversal: 5, escapeMount: 5, getupBottom: -3, getupMounted: 1 },
  {
    cards: {
      single_leg: 1.5, imanari_roll: 1.5, clinch: 2, trip: 2.5, guillotine: 2, sub: 2, kimura: 1.5, triangle_choke: 2, heel_hook: 1.5, rear_naked_choke: 2.5, sweep: 2,
      pass: 1.5, clinch_pass: 1, getup: -5, break: -4, sub_block: 1,
    },
    range: { adjacent: 1.5, two: 0.3, far: -1.5 },
    // Hurt: pull it to the mat any way it can, where the striking stops.
    hurt: { cards: { single_leg: 2, imanari_roll: 2, clinch: 2, trip: 1.5, guillotine: 1 }, range: { adjacent: 1, two: 0, far: -1 }, attack: 0.8 },
  },
);

/**
 * Jiu-jitsu in the cage: drags it to the mat and hunts the tap. Brings no ground and pound at all, so on top it passes to
 * mount for the choke instead; on its back it's happy to sweep or submit from guard.
 */
export const bjjMmaBot = styled(
  "Jiu-Jitsu",
  [...KICKS, "gnp"],
  { kimura: 2, triangle_choke: 1, sweep: 1, guillotine: 1 },
  { takedown: 6, trip: 6, clinch: 5, subFlat: 6, subPerDrain: 0.6, passToMount: 4, reversal: 5, escapeMount: 5, getupBottom: -1, getupMounted: 2 },
  {
    cards: {
      single_leg: 1.5, takedown: 1.5, clinch: 2, trip: 2.5, guillotine: 2, sub: 2.5, kimura: 2, triangle_choke: 2.5, heel_hook: 1.5, rear_naked_choke: 3, sweep: 2,
      gnp: -3, ground_elbows: -3, pass: 1.5, clinch_pass: 1, getup: -3, break: -4, sub_block: 1,
    },
    range: { adjacent: 1.2, two: 0.3, far: -1.2 },
    hurt: { cards: { takedown: 2, single_leg: 2, clinch: 2, trip: 1.5, guillotine: 1 }, range: { adjacent: 1, two: 0, far: -1 }, attack: 0.8 },
  },
);

export const STYLE_BOTS: Bot[] = [karateBot, boxerBot, muayThaiBot, wrestlerBot, bjjMmaBot];
