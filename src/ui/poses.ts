import { getCard } from "../engine";

/**
 * Fighter poses as joint angles in degrees. 0 hangs straight down; positive swings toward the rear (-x), negative
 * toward the opponent (+x). Forearms are relative to their upper arm.
 */
export interface Pose {
  rearUpper: number;
  rearFore: number;
  leadUpper: number;
  leadFore: number;
  rearLeg: number;
  leadLeg: number;
  /** How far the whole fighter steps in, in sprite pixels. */
  lunge: number;
}
export type Joint = Exclude<keyof Pose, "lunge">;

/** Elbows out, gloves up beside the head: a cartoon "put 'em up". */
export const GUARD: Pose = { rearUpper: 65, rearFore: 115, leadUpper: -65, leadFore: -115, rearLeg: 6, leadLeg: -6, lunge: 0 };

/** The extreme of each strike; limbs it doesn't mention stay in guard. */
const STRIKES: Record<string, Partial<Pose>> = {
  jab: { leadUpper: -95, leadFore: 0, lunge: 3 },
  cross: { rearUpper: -92, rearFore: 0, lunge: 6 },
  body_straight: { rearUpper: -72, rearFore: -5, lunge: 6 },
  hook: { rearUpper: -98, rearFore: -38, lunge: 7 },
  body_hook: { rearUpper: -60, rearFore: -60, lunge: 4 },
  uppercut: { rearUpper: -20, rearFore: -150, lunge: 4 },
  overhand: { rearUpper: -150, rearFore: -30, lunge: 6 },
  push_kick: { leadLeg: -88, lunge: 2 },
  leg_kick: { leadLeg: -55, lunge: 2 },
  body_kick: { leadLeg: -88, lunge: 2 },
  head_kick: { leadLeg: -122, lunge: 2 },
  takedown: { leadUpper: -70, leadFore: -15, rearUpper: -75, rearFore: -10, lunge: 12 },
  clinch: { leadUpper: -110, leadFore: -40, rearUpper: -115, rearFore: -30, lunge: 8 },
  clinch_punch: { rearUpper: -45, rearFore: -130, lunge: 2 },
  elbow: { leadUpper: -120, leadFore: -150, lunge: 3 },
  knee: { leadLeg: -75, leadUpper: -110, leadFore: -40, lunge: 3 },
  foot_stomp: { leadLeg: -25, lunge: 3 },
  trip: { leadLeg: -45, leadUpper: -100, leadFore: -40, lunge: 5 },
  gnp: { leadUpper: -45, leadFore: -10, lunge: 4 },
  sub: { leadUpper: -80, leadFore: -90, rearUpper: -80, rearFore: -60, lunge: 6 },
};

const BY_STRIKE: Record<string, Partial<Pose>> = {
  punch: STRIKES.cross,
  kick: STRIKES.body_kick,
  knee: STRIKES.knee,
  elbow: STRIKES.elbow,
};

/** The pose a card's strike swings through, falling back on how it's thrown for cards without their own. */
export function strikePose(cardId: string): Partial<Pose> {
  if (STRIKES[cardId]) return STRIKES[cardId];
  const card = getCard(cardId);
  return (card.kind === "attack" && card.strike && BY_STRIKE[card.strike]) || { lunge: 6 };
}
