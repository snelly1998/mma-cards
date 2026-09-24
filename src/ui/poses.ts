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
  // Grapples: the level change and the lunge come from the board's shot animation; the arms wrap the legs.
  takedown: { leadUpper: -80, leadFore: -35, rearUpper: -72, rearFore: -40, lunge: 0 },
  // A collar tie: step in and reach up, hands to the back of their head.
  clinch: { leadUpper: -118, leadFore: -30, rearUpper: -108, rearFore: -42, lunge: 14 },
  clinch_punch: { rearUpper: -45, rearFore: -130, lunge: 2 },
  elbow: { leadUpper: -120, leadFore: -150, lunge: 3 },
  knee: { leadLeg: -75, leadUpper: -110, leadFore: -40, lunge: 3 },
  foot_stomp: { leadLeg: -25, lunge: 3 },
  trip: { leadLeg: -55, leadUpper: -95, leadFore: -60, rearUpper: -80, rearFore: -70, lunge: 3 },
  gnp: { leadUpper: -45, leadFore: -10, lunge: 4 },
  sub: { leadUpper: -80, leadFore: -90, rearUpper: -80, rearFore: -60, lunge: 6 },
};

const BY_STRIKE: Record<string, Partial<Pose>> = {
  punch: STRIKES.cross,
  kick: STRIKES.body_kick,
  knee: STRIKES.knee,
  elbow: STRIKES.elbow,
};

/** Mounted: sat up tall on their chest, knees out either side. */
export const MOUNT_POSE: Pose = { ...GUARD, rearLeg: 62, leadLeg: -62 };

/** The pose a card's strike swings through, falling back on how it's thrown for cards without their own. */
export function strikePose(cardId: string): Partial<Pose> {
  if (STRIKES[cardId]) return STRIKES[cardId];
  const card = getCard(cardId);
  return (card.kind === "attack" && card.strike && BY_STRIKE[card.strike]) || { lunge: 6 };
}
