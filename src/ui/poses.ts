import { baseId, getCard, type GuardKind } from "../engine";
import { ELBOW, FEET, JOINTS } from "../sprites/body";
import type { WalkPose } from "../sprites/face";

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
  /** Stretch the striking arm or leg this much at full extension, cartoon style: the rear hand's long way round and a high kick get there. */
  reach?: number;
  /** Legs drawn this much shorter at rest, foreshortened: thighs down to a knee on the mat rather than straight legs. */
  fold?: number;
  /** Turn their back and whip round into it: a spinning strike. */
  spin?: boolean;
  /** Leave the floor this many sprite pixels at full extension: a flying knee or a superman punch. */
  hop?: number;
}
export type Joint = Exclude<keyof Pose, "lunge" | "tilt" | "reach" | "fold" | "spin" | "hop">;

/** Elbows out, gloves up beside the head: a cartoon "put 'em up". */
export const GUARD: Pose = { rearUpper: 65, rearFore: 115, leadUpper: -65, leadFore: -115, rearLeg: 6, leadLeg: -6, lunge: 0 };

/** How a fighter carries themselves on the walk to the cage (see `lookWalkout`). */
export const WALK_POSE_POSES: Record<WalkPose, Pose> = {
  guard: GUARD,
  // Arms loose at their sides.
  relaxed: { ...GUARD, rearUpper: 10, rearFore: 8, leadUpper: -10, leadFore: -8 },
  armsUp: { ...GUARD, rearUpper: 160, rearFore: 15, leadUpper: -160, leadFore: -15 },
  // One glove pointed at the sky.
  point: { ...GUARD, leadUpper: -168, leadFore: -4 },
  // A double biceps.
  flex: { ...GUARD, rearUpper: 95, rearFore: 85, leadUpper: -95, leadFore: -85 },
};

/** The extreme of each strike; limbs it doesn't mention stay in guard. */
const STRIKES: Record<string, Partial<Pose>> = {
  jab: { leadUpper: -95, leadFore: 0, lunge: 3, tilt: 3 },
  cross: { rearUpper: -92, rearFore: 0, lunge: 6, tilt: 7, reach: 1.3 },
  body_straight: { rearUpper: -72, rearFore: -5, lunge: 6, tilt: 10, reach: 1.3 },
  hook: { rearUpper: -98, rearFore: -38, lunge: 7, tilt: 8, reach: 1.3 },
  // A dip of the shoulder and half a jab, pulled back before it's out.
  feint: { leadUpper: -70, leadFore: -40, lunge: 2, tilt: 6 },
  // Open hand, round and flat from the rear side: quicker and wider than the hook.
  slap: { rearUpper: -100, rearFore: -15, lunge: 5, tilt: 7, reach: 1.35 },
  body_hook: { rearUpper: -60, rearFore: -60, lunge: 4, tilt: 9, reach: 1.3 },
  uppercut: { rearUpper: -45, rearFore: -125, lunge: 4, tilt: 4, reach: 1.3 },
  overhand: { rearUpper: -135, rearFore: -30, lunge: 6, tilt: 12, reach: 1.3 },
  push_kick: { leadLeg: -88, lunge: 2, tilt: -8 },
  leg_kick: { leadLeg: -55, lunge: 2, tilt: -5 },
  body_kick: { leadLeg: -95, lunge: 2, tilt: -9, reach: 1.35 },
  head_kick: { leadLeg: -145, lunge: 2, tilt: -10, reach: 2.2 },
  // Grapples: the level change and the lunge come from the board's shot animation; the arms wrap the legs.
  oblique_kick: { leadLeg: -45, lunge: 3, tilt: -6, reach: 1.15 },
  side_kick: { leadLeg: -92, rearLeg: 10, lunge: 4, tilt: -20, reach: 1.35 },
  calf_kick: { leadLeg: -35, lunge: 2, tilt: -4 },
  // Off the back foot and through the air, rear leg trailing, landing the cross at the top.
  superman_punch: { rearUpper: -95, rearFore: 0, rearLeg: 45, leadUpper: -40, leadFore: -60, lunge: 10, tilt: 10, reach: 1.3, hop: 9 },
  // Jump off the rear leg, drive the lead knee up, arms flung high.
  flying_knee: { leadLeg: -100, rearLeg: 30, leadUpper: -140, leadFore: -20, rearUpper: 130, rearFore: 30, lunge: 6, tilt: 6, hop: 14 },
  // Back turned, then the lead arm whips round flat.
  spinning_back_fist: { leadUpper: -92, leadFore: -8, lunge: 4, tilt: 4, reach: 1.25, spin: true },
  spinning_back_kick: { leadLeg: -92, rearLeg: 8, lunge: 3, tilt: -16, reach: 1.4, spin: true },
  // Grapples: the level change and the lunge come from the board's shot animation; the arms wrap the legs.
  takedown: { leadUpper: -80, leadFore: -35, rearUpper: -72, rearFore: -40, lunge: 0 },
  // One leg: both hands low on it, head tight to their hip.
  single_leg: { leadUpper: -55, leadFore: -55, rearUpper: -45, rearFore: -70, lunge: 0 },
  // Both legs: arms wide and low, wrapping round the back of the knees.
  double_leg: { leadUpper: -95, leadFore: -55, rearUpper: -85, rearFore: -60, lunge: 0 },
  lunging_takedown: { leadUpper: -88, leadFore: -30, rearUpper: -80, rearFore: -35, lunge: 0 },
  // Curled up for the roll, arms in, legs tucked: the board's roll turns them over.
  imanari_roll: { leadLeg: -110, rearLeg: -70, leadUpper: -150, leadFore: -60, rearUpper: -140, rearFore: -70, lunge: 0 },
  // A collar tie: step in and reach up, hands to the back of their head.
  clinch: { leadUpper: -118, leadFore: -30, rearUpper: -108, rearFore: -42, lunge: 14 },
  clinch_punch: { rearUpper: -45, rearFore: -130, lunge: 2 },
  elbow: { leadUpper: -120, leadFore: -150, lunge: 3, tilt: 6 },
  knee: { leadLeg: -75, leadUpper: -110, leadFore: -40, lunge: 3, tilt: 5 },
  foot_stomp: { leadLeg: -25, lunge: 3 },
  trip: { leadLeg: -55, leadUpper: -95, leadFore: -60, rearUpper: -80, rearFore: -70, lunge: 3 },
  gnp: { leadUpper: -45, leadFore: -10, lunge: 4, tilt: 8 },
  sub: { leadUpper: -80, leadFore: -90, rearUpper: -80, rearFore: -60, lunge: 6 },
  // Clinch: both hands clasped behind their head, pulling it down onto the rising knee.
  thai_plum: { leadUpper: -140, leadFore: -35, rearUpper: -130, rearFore: -45, leadLeg: -90, lunge: 2, tilt: 6 },
  // Arms locked round the waist, hips in, and turned over.
  body_lock: { leadUpper: -62, leadFore: -75, rearUpper: -55, rearFore: -80, leadLeg: -40, lunge: 6, tilt: 10 },
  // Hips sunk under theirs, arms locked tight round the waist, ready to lift.
  suplex: { leadUpper: -70, leadFore: -80, rearUpper: -60, rearFore: -85, leadLeg: -30, rearLeg: 22, lunge: 4 },
  spinning_elbow: { leadUpper: -115, leadFore: -150, lunge: 3, tilt: 6, spin: true },
  // Arm round the neck, the other hand clasping it, and sit back to squeeze.
  guillotine: { leadUpper: -105, leadFore: -125, rearUpper: -75, rearFore: -135, lunge: 2, tilt: -12 },
  // Ground: an elbow driven down from up high.
  ground_elbows: { leadUpper: -150, leadFore: -150, rearUpper: -40, rearFore: -20, lunge: 3, tilt: 14 },
  // From their back, a leg fired straight up into the face.
  upkick: { leadLeg: -105, rearLeg: -30, leadUpper: -40, leadFore: -20, lunge: 0, reach: 1.3 },
  // Arms snaked round the neck, chest pressed down on them.
  // Leaning across, one arm hooked under theirs and pinned with the legs.
  crucifix: { leadUpper: -120, leadFore: -100, rearUpper: -30, rearFore: -90, lunge: 2, tilt: 18 },
  rear_naked_choke: { leadUpper: -100, leadFore: -115, rearUpper: -70, rearFore: -150, lunge: 3, tilt: 12 },
  // Their wrist in both hands, cranked back round behind them.
  kimura: { leadUpper: -70, leadFore: -100, rearUpper: -35, rearFore: -150, lunge: 2, tilt: -10 },
  // A leg trapped between theirs and the heel cranked: lean right back on it.
  heel_hook: { leadLeg: -75, rearLeg: -45, leadUpper: -35, leadFore: -125, rearUpper: -20, rearFore: -140, lunge: 0, tilt: -14 },
  // Legs up round the head and one arm, hands pulling the head down.
  triangle_choke: { leadLeg: -130, rearLeg: -105, leadUpper: -110, leadFore: -40, rearUpper: -95, rearFore: -50, lunge: 0, reach: 1.1 },
  // From the bottom: both legs kick up and over, arms hauling them across.
  sweep: { leadLeg: -140, rearLeg: -115, leadUpper: -110, leadFore: -60, rearUpper: -95, rearFore: -70, lunge: 0 },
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

/**
 * The heavy counters each have their own: how they meet the attack (`meet`, over whatever they're doing, like a held
 * guard), the strike they fire back with (`counter`, a card id for `strikePose`), and the word that pops up (`label`).
 */
export const COUNTER_MOVES: Record<string, { meet: Partial<Pose>; counter: string; label: string }> = {
  // The lead hand swats across the face, palm out, the rear one stays home; then the cross straight down the middle.
  parry: { meet: { leadUpper: -118, leadFore: -8, rearUpper: -95, rearFore: -95, tilt: -4 }, counter: "cross", label: "PARRY" },
  // The elbow drops onto the ribs to take it, the other glove up; then the hook back over the top.
  catch_and_return: { meet: { leadUpper: -10, leadFore: -155, rearUpper: -95, rearFore: -90, rearLeg: 12, leadLeg: -12 }, counter: "hook", label: "CATCH" },
  // Off the back foot and turned side on as they come in; then the hook as they go past.
  check_hook: { meet: { rearLeg: 26, leadLeg: 6, leadUpper: -95, leadFore: -70, rearUpper: -90, rearFore: -95, tilt: -10 }, counter: "hook", label: "CHECK" },
  // Both hands on the back of their head, driving it down; then a knee up into it.
  snap_down: { meet: { leadUpper: -95, leadFore: 45, rearUpper: -85, rearFore: 40, rearLeg: 20, tilt: 14 }, counter: "knee", label: "SNAP" },
  // The arm wrapped over theirs, hips back and wide; then a knee as they come up.
  whizzer: { meet: { leadUpper: -135, leadFore: -125, rearUpper: -60, rearFore: -80, rearLeg: 30, leadLeg: -20, tilt: -6 }, counter: "knee", label: "WHIZZER" },
  // Arms in tight to free the arm; then cranking theirs round.
  counter_lock: { meet: { leadUpper: -12, leadFore: -165, rearUpper: -4, rearFore: -170 }, counter: "kimura", label: "LOCK" },
};

/** Rocked by a clean shot: the guard knocked open and the head snapped back. */
export const REEL: Partial<Pose> = { leadUpper: -40, leadFore: -70, rearUpper: 85, rearFore: 70 };

/** Mounted: sat astride their chest, knees down on the mat either side, one hand posted by their head and one cocked. */
export const MOUNT_POSE: Pose = { ...GUARD, rearLeg: 38, leadLeg: -28, fold: 0.62, leadUpper: -38, leadFore: -22, rearUpper: 45, rearFore: -145 };
/** Picked up for a slam: legs kicking off the mat, arms flung out. */
export const LIFTED: Partial<Pose> = { leadLeg: -45, rearLeg: -20, leadUpper: -150, leadFore: -20, rearUpper: 140, rearFore: 30 };
/** The Suplex at the top: arms straight up, holding them overhead, legs braced. */
export const HOIST: Partial<Pose> = { leadUpper: -165, leadFore: -10, rearUpper: -155, rearFore: -20, leadLeg: -18, rearLeg: 18 };
/** Legs swept out from under them: both feet up, arms out to break the fall. */
export const SWEPT: Partial<Pose> = { leadLeg: -75, rearLeg: -55, leadUpper: 120, leadFore: 20, rearUpper: 130, rearFore: 10 };

/** Kneeling in their guard: one knee down under the hips, the other shin flat behind, hands posted on the chest. */
export const TOP_GUARD_POSE: Pose = { ...GUARD, rearLeg: 78, leadLeg: 8, fold: 0.7, leadUpper: -55, leadFore: -15, rearUpper: -40, rearFore: -30 };
/** On their back with the top fighter in their guard: knees up round the waist, hands reaching for the head and wrists. */
export const BOTTOM_GUARD_POSE: Pose = { ...GUARD, leadLeg: -60, rearLeg: -25, leadUpper: -95, leadFore: -40, rearUpper: -80, rearFore: -55 };
/** Mounted: legs flat, forearms framed up against the punches. */
export const MOUNTED_POSE: Pose = { ...GUARD, leadLeg: -8, rearLeg: 8, leadUpper: -120, leadFore: -70, rearUpper: -105, rearFore: -90 };
/** Dominant in the clinch: both hands clasped behind their head. */
export const COLLAR_TIE_POSE: Pose = { ...GUARD, leadUpper: -135, leadFore: -25, rearUpper: -120, rearFore: -45, rearLeg: 14, leadLeg: -10 };
/** Tied up underneath: arms under theirs and round the body, head down on the chest. */
export const UNDERHOOK_POSE: Pose = { ...GUARD, leadUpper: -75, leadFore: -55, rearUpper: -65, rearFore: -60, rearLeg: 16, leadLeg: -8 };

/** Grapples without their own pose fall back on the one for what they go for. */
const BY_TARGET: Record<string, Partial<Pose>> = {
  takedown: STRIKES.takedown,
  clinch: STRIKES.clinch,
  trip: STRIKES.trip,
  sub: STRIKES.sub,
  gnp: STRIKES.gnp,
};

/** The pose a card's strike swings through, falling back on how it's thrown (or what it goes for) for cards without their own. */
export function strikePose(cardId: string): Partial<Pose> {
  // Levelled-up and variant cards (`head_kick@3`) throw the same way as the plain one.
  const own = STRIKES[baseId(cardId)];
  if (own) return own;
  const card = getCard(cardId);
  if (card.kind !== "attack") return { lunge: 6 };
  return (card.strike && BY_STRIKE[card.strike]) || BY_TARGET[card.target] || { lunge: 6 };
}

/** Caught in a submission: arms and legs thrashing to get free. */
export const STRUGGLE: Partial<Pose> = { leadUpper: -150, leadFore: -40, rearUpper: -20, rearFore: -110, leadLeg: -35, rearLeg: 25 };

/** Limb lengths from joint to fist or foot, in sprite pixels. */
const FOREARM = 8;
const LEG = 12;

/**
 * Where a strike's fists and lead foot end up at full extension, in sprite pixels from the feet (+x toward the
 * opponent, -y up), before any lunge: so the board can step a fighter in far enough for it to land.
 */
export function strikeReach(strike: Partial<Pose>): { x: number; y: number } {
  const p = { ...GUARD, ...strike };
  const rad = (d: number) => (d * Math.PI) / 180;
  // A limb hung from (x, y) at `angle` (0 straight down, negative swung toward +x), `len` long.
  const along = (x: number, y: number, angle: number, len: number) => ({ x: x - len * Math.sin(rad(angle)), y: y + len * Math.cos(rad(angle)) });
  const fist = (side: "lead" | "rear") => {
    const s = JOINTS[`${side}Shoulder`];
    const upper = p[`${side}Upper`];
    const elbow = along(s.x - FEET.x, s.y - FEET.y, upper, ELBOW * (p.reach ?? 1));
    return along(elbow.x, elbow.y, upper + p[`${side}Fore`], FOREARM * (p.reach ?? 1));
  };
  const hip = JOINTS.leadHip;
  const ends = [fist("lead"), fist("rear"), along(hip.x - FEET.x, hip.y - FEET.y, p.leadLeg, LEG * (p.reach ?? 1))];
  // Only the limbs the strike swings count.
  const swung = [strike.leadUpper !== undefined || strike.leadFore !== undefined, strike.rearUpper !== undefined || strike.rearFore !== undefined, strike.leadLeg !== undefined];
  const t = rad(p.tilt ?? 0);
  // Tipped from the feet with the whole body.
  const tipped = ends.filter((_, i) => swung[i]).map((e) => ({ x: e.x * Math.cos(t) - e.y * Math.sin(t), y: e.x * Math.sin(t) + e.y * Math.cos(t) }));
  return tipped.reduce((a, b) => (b.x > a.x ? b : a), { x: 0, y: 0 });
}

/** Stunned on their feet: hands dropped, knees gone soft, swaying. */
export const DAZED: Partial<Pose> = { leadUpper: -22, leadFore: -35, rearUpper: 18, rearFore: -20, leadLeg: -14, rearLeg: 12, lunge: -3, tilt: -7 };
/** Knocked down but still in there: propped on an elbow, the other hand out, a knee up to get back to their feet. */
export const KNOCKED_DOWN: Pose = { ...GUARD, leadUpper: -60, leadFore: -70, rearUpper: 75, rearFore: 35, leadLeg: -45, rearLeg: 6 };
/** Out cold on the canvas: arms flopped out either side, legs loose. */
export const OUT_COLD: Pose = { ...GUARD, leadUpper: -100, leadFore: -15, rearUpper: 110, rearFore: 20, leadLeg: -22, rearLeg: 20 };
/** Tapped and let go: the hurt arm hugged to the chest, a knee up. */
export const SORE: Pose = { ...GUARD, leadUpper: -30, leadFore: -140, rearUpper: -20, rearFore: -150, leadLeg: -55, rearLeg: 8 };
/** The free hand slapping the mat: tap, tap, tap. */
export const TAP: Partial<Pose> = { rearUpper: 95, rearFore: 15 };
