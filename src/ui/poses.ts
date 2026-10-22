import { getCard, type GuardKind } from "../engine";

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
  /** Degrees the whole fighter tips from the feet as it swings: into a punch when positive, away (a kick, a reel) when negative. */
  tilt?: number;
}
export type Joint = Exclude<keyof Pose, "lunge" | "tilt">;

/** Elbows out, gloves up beside the head: a cartoon "put 'em up". */
export const GUARD: Pose = { rearUpper: 65, rearFore: 115, leadUpper: -65, leadFore: -115, rearLeg: 6, leadLeg: -6, lunge: 0 };

/** The extreme of each strike; limbs it doesn't mention stay in guard. */
const STRIKES: Record<string, Partial<Pose>> = {
  jab: { leadUpper: -95, leadFore: 0, lunge: 3, tilt: 3 },
  cross: { rearUpper: -92, rearFore: 0, lunge: 6, tilt: 7 },
  body_straight: { rearUpper: -72, rearFore: -5, lunge: 6, tilt: 10 },
  hook: { rearUpper: -98, rearFore: -38, lunge: 7, tilt: 8 },
  body_hook: { rearUpper: -60, rearFore: -60, lunge: 4, tilt: 9 },
  uppercut: { rearUpper: -20, rearFore: -150, lunge: 4, tilt: 4 },
  overhand: { rearUpper: -150, rearFore: -30, lunge: 6, tilt: 12 },
  push_kick: { leadLeg: -88, lunge: 2, tilt: -8 },
  leg_kick: { leadLeg: -55, lunge: 2, tilt: -5 },
  body_kick: { leadLeg: -88, lunge: 2, tilt: -9 },
  head_kick: { leadLeg: -122, lunge: 2, tilt: -14 },
  // Grapples: the level change and the lunge come from the board's shot animation; the arms wrap the legs.
  takedown: { leadUpper: -80, leadFore: -35, rearUpper: -72, rearFore: -40, lunge: 0 },
  // A collar tie: step in and reach up, hands to the back of their head.
  clinch: { leadUpper: -118, leadFore: -30, rearUpper: -108, rearFore: -42, lunge: 14 },
  clinch_punch: { rearUpper: -45, rearFore: -130, lunge: 2 },
  elbow: { leadUpper: -120, leadFore: -150, lunge: 3, tilt: 6 },
  knee: { leadLeg: -75, leadUpper: -110, leadFore: -40, lunge: 3, tilt: 5 },
  foot_stomp: { leadLeg: -25, lunge: 3 },
  trip: { leadLeg: -55, leadUpper: -95, leadFore: -60, rearUpper: -80, rearFore: -70, lunge: 3 },
  gnp: { leadUpper: -45, leadFore: -10, lunge: 4, tilt: 8 },
  sub: { leadUpper: -80, leadFore: -90, rearUpper: -80, rearFore: -60, lunge: 6 },
};

const BY_STRIKE: Record<string, Partial<Pose>> = {
  punch: STRIKES.cross,
  kick: STRIKES.body_kick,
  knee: STRIKES.knee,
  elbow: STRIKES.elbow,
};

/**
 * The stance a held guard shows, over whatever the fighter is otherwise doing; limbs it doesn't mention are left alone.
 * Mostly arms, so it sits on a kneeling or mounted fighter too.
 */
export const GUARD_POSES: Record<GuardKind, Partial<Pose>> = {
  // Both gloves in front of the face, forearms upright: a shell.
  high: { leadUpper: -105, leadFore: -75, rearUpper: -95, rearFore: -85 },
  // Elbows dropped onto the ribs, gloves at the chin.
  body: { leadUpper: -18, leadFore: -150, rearUpper: -8, rearFore: -162, rearLeg: 12, leadLeg: -12 },
  // Lead knee up to take the kick on the shin.
  check: { leadLeg: -50, rearLeg: 4 },
  // Hips back, legs kicked out behind, hands down to meet the shot.
  sprawl: { rearLeg: 42, leadLeg: 24, leadUpper: -55, leadFore: -20, rearUpper: -45, rearFore: -25 },
  // Hands high and tight, weight on the back foot ready to sway.
  slip: { leadUpper: -80, leadFore: -95, rearUpper: -60, rearFore: -115, rearLeg: 14, leadLeg: -2 },
  // Wide base so the leg can't be swept.
  trip: { rearLeg: 24, leadLeg: -24 },
  // Forearms crossed over the face.
  gnp: { leadUpper: -125, leadFore: -70, rearUpper: -110, rearFore: -95 },
  // Arms clamped to the chest, nothing to grab.
  sub: { leadUpper: -12, leadFore: -165, rearUpper: -4, rearFore: -170 },
  // Arms out, holding them down.
  getup: { leadUpper: -70, leadFore: -15, rearUpper: -60, rearFore: -20 },
  pass: { leadUpper: -85, leadFore: -30, rearUpper: -75, rearFore: -35 },
};

/** Rocked by a clean shot: the guard knocked open and the head snapped back. */
export const REEL: Partial<Pose> = { leadUpper: -40, leadFore: -70, rearUpper: 85, rearFore: 70 };

/** Mounted: sat up tall on their chest, knees out either side. */
export const MOUNT_POSE: Pose = { ...GUARD, rearLeg: 62, leadLeg: -62 };

/** The pose a card's strike swings through, falling back on how it's thrown for cards without their own. */
export function strikePose(cardId: string): Partial<Pose> {
  if (STRIKES[cardId]) return STRIKES[cardId];
  const card = getCard(cardId);
  return (card.kind === "attack" && card.strike && BY_STRIKE[card.strike]) || { lunge: 6 };
}
