// Fighting-style bots: the heuristic bot with its weights nudged, a per-card style layered on top, and a deck with
// the cards that don't fit the style taken out.

import { DEFAULT_DECK, withoutCards } from "../engine";
import { DEFAULT_WEIGHTS, makeHeuristicBot } from "./heuristicBot";
import type { BotStyle, BotWeights } from "./heuristicBot";
import type { Bot } from "./types";

const KICKS = ["push_kick", "leg_kick", "body_kick", "head_kick"];
/** Strikers don't finish on the ground: no ground and pound, no submissions. */
const GROUND_ATTACKS = ["gnp", "sub"];

function styled(name: string, removed: string[], weights: Partial<BotWeights>, style: BotStyle): Bot {
  return { ...makeHeuristicBot({ ...DEFAULT_WEIGHTS, ...weights }, name, style), deck: withoutCards(DEFAULT_DECK, removed), style };
}

/** Fast standing strikes from range: jabs, straights and teeps, and back out of the pocket. Wants no part of grappling. */
export const karateBot = styled(
  "Karate",
  ["hook", "body_hook", "uppercut", "overhand", ...GROUND_ATTACKS],
  { aggression: 1.6, leavePocket: 2.4, takedown: 0, clinch: 0, trip: 0, getupBottom: 4, getupMounted: 5, breakPinned: 4 },
  {
    cards: {
      jab: 2, cross: 1.2, body_straight: 1.2, push_kick: 2, leg_kick: 0.8, body_kick: 0.5,
      takedown: -4, clinch: -4, trip: -1, clinch_pass: -1,
      break: 3, getup: 3, sprawl: 1, head_movement: 0.5,
    },
    range: { adjacent: -0.2, two: 1, far: -0.5 },
  },
);

/** Lives in the pocket throwing punches; ties up now and then to dirty box, but never kicks or shoots. */
export const boxerBot = styled(
  "Boxer",
  [...KICKS, ...GROUND_ATTACKS],
  { leavePocket: 0.6, takedown: 0, clinch: 1, trip: 0.5, getupBottom: 4, getupMounted: 5 },
  {
    cards: {
      jab: 1.2, cross: 1.5, body_straight: 1.2, hook: 1.5, body_hook: 1.5, uppercut: 1.5, overhand: 1.2,
      takedown: -4, clinch: -1,
      clinch_punch: 2.5, elbow: -0.5, knee: -0.5, trip: -2, break: 0.8, getup: 3,
      head_movement: 1, high_guard: 0.5, sprawl: 0.8,
    },
    range: { adjacent: 1.2, two: -0.2, far: -1 },
  },
);

/** Kicks on the feet, then forces the clinch to go to work with knees and elbows. Gets back up off the mat. */
export const muayThaiBot = styled(
  "Muay Thai",
  GROUND_ATTACKS,
  { clinch: 8, passClinch: 5, breakPinned: 0.5, takedown: 0, getupBottom: 4, getupMounted: 5 },
  {
    cards: {
      leg_kick: 1.8, body_kick: 2, head_kick: 1.8, push_kick: 1, clinch: 3, takedown: -3,
      knee: 2.5, elbow: 2.5, clinch_pass: 1, break: -3, getup: 3, check: 1, defend_pass: 0.5,
    },
    range: { adjacent: 1, two: 0.5, far: -1 },
  },
);

/** Gets it to the ground at all costs: shoots, clinches to trip, and holds them down once there. */
export const wrestlerBot = styled(
  "Wrestler",
  KICKS,
  { takedown: 9, trip: 8, clinch: 5, passToMount: 5, reversal: 4, escapeMount: 5, getupBottom: -2, getupMounted: 0 },
  {
    cards: {
      takedown: 4, clinch: 2.5, trip: 3.5, jab: 0.3, lunge: 1, gnp: 1, sub: 0.5, pass: 1, clinch_pass: 1,
      getup: -5, break: -4, block_getup: 2,
    },
    range: { adjacent: 1.5, two: 0.3, far: -1.5 },
  },
);

export const STYLE_BOTS: Bot[] = [karateBot, boxerBot, muayThaiBot, wrestlerBot];
