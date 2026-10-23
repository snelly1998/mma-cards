// Fight-night presentation: the walkouts, the corners between rounds, and the winner up on the cage.

import { baseId } from "../engine";
import type { FighterId, GameEvent } from "../engine";
import { randomLook } from "../sprites/face";
import type { FaceLook } from "../sprites/face";
import { GUARD, type Pose } from "./poses";

/** A staged moment on the board, on top of the fight itself. `key` restarts its animations. */
export type Scene =
  /** The referee opens the cage door and both fighters walk in through it to their corners, blue first. */
  | { kind: "walkout"; key: number }
  /**
   * Between rounds: back to the corners, the referee opens the door, the corner teams come in and the fighters sit.
   * Then the ring card girl walks the cage with the next `round` held up.
   */
  | { kind: "corner"; key: number; seated: boolean; round: number }
  /** The next round: the fighters stand, the corner teams file out, and the referee shuts the door. Then the bell. */
  | { kind: "roundStart"; key: number }
  /**
   * A finish: the winner climbs the cage, arms up, while the referee kneels by the loser waving it off. A submission
   * ends one of two ways (see `submissionOut`): `asleep` (choked out cold, Zs over their head) or `tapped`.
   */
  | { kind: "celebrate"; key: number; winner: FighterId; out?: SubOut }
  /**
   * Going to the judges: both fighters meet the referee in the middle, draped in their flags, while the cards are read;
   * then (`winner` set) the winner's arms go up.
   */
  | { kind: "decision"; key: number; winner: FighterId | "draw" | null };

/**
 * The walkway to the cage: a tunnel through the stands, straight out from the cage door (in the front-left side) along
 * its outward normal. `mouth` is how far out it starts, and `halfWidth` how wide it is, both in cage corner radii.
 * Fighters and cutmen come and go this way; the board walks them along it and the arena clears it of fans.
 */
export const TUNNEL = { angle: (5 * Math.PI) / 6, mouth: 2.6, halfWidth: 0.12 };

/** Walkout timing: the door swinging open (and later shut), each fighter's walk, and when each corner sets off. */
export const DOOR_OPEN_AT_MS = 300;
export const DOOR_SWING_MS = 600;
export const WALK_MS = 2200;
export const BLUE_WALK_AT_MS = 500;
export const RED_WALK_AT_MS = BLUE_WALK_AT_MS + 1500;
/** Once he's read the cards, the announcer walks out of the cage (through the door, up the tunnel) in this long. */
export const ANNOUNCER_EXIT_MS = 2600;
/** Both fighters in: the announcer's done, and he walks out through the door the referee's holding. */
export const ANNOUNCER_LEAVE_AT_MS = RED_WALK_AT_MS + WALK_MS + 200;
/** The whole walkout, bell included. */
export const WALKOUT_MS = ANNOUNCER_LEAVE_AT_MS + ANNOUNCER_EXIT_MS + 300;

/**
 * Corners: the walk back while the referee goes to the door, the corner teams filing in one after another (blue and
 * red in turn), and how long the corner plays before the stats sheet. The door stays open through the break.
 */
export const TO_CORNER_MS = 1100;
export const CORNER_DOOR_OPEN_AT_MS = 900;
export const TEAM_IN_AT_MS = 1100;
export const TEAM_GAP_MS = 200;
export const TEAM_WALK_MS = 1400;
/** Each corner has two coaches and a cutman. */
export const TEAM_SIZE = 3;
export const CORNER_SIT_MS = TEAM_IN_AT_MS + (2 * TEAM_SIZE - 1) * TEAM_GAP_MS + TEAM_WALK_MS;
/** Once they're sat, the ring card girl comes in the door, walks across the front of the cage and back out. */
export const RING_IN_AT_MS = CORNER_SIT_MS + 200;
export const RING_WALK_MS = 8000;
export const CORNER_SCENE_MS = RING_IN_AT_MS + RING_WALK_MS + 300;
/** The next round: the teams file out, the door swings shut behind them, then the bell. */
export const TEAM_OUT_GAP_MS = 150;
export const ROUND_START_MS = (2 * TEAM_SIZE - 1) * TEAM_OUT_GAP_MS + TEAM_WALK_MS + 400;

/** How far either side of the referee the fighters stand for the decision (board units). */
export const DECISION_GAP = 56;

/** Walking to the cage, then the climb, then the celebrating. */
export const TO_CAGE_MS = 1100;
export const CLIMB_MS = 600;
export const CELEBRATE_MS = TO_CAGE_MS + CLIMB_MS + 1600;

/** The ring announcer: an old boy with a grey handlebar, and a mic up to his mouth. */
export const ANNOUNCER_LOOK: FaceLook = { skin: "light", hair: "buzz", hairColor: "black", tattoo: "none", facialHair: "handlebar" };
export const ANNOUNCER_REST: Pose = { rearUpper: 18, rearFore: 20, leadUpper: -35, leadFore: -150, rearLeg: 4, leadLeg: -4, lunge: 0 };
/** Throwing an arm out toward the corner he's calling (the gold watch flashing). */
export const ANNOUNCER_CALL: Partial<Pose> = { rearUpper: -120, rearFore: -10 };
/** Talking with his free hand while he reads: it comes up and out, then across, and the mic bobs with it. */
export const ANNOUNCER_TALK: Partial<Pose>[] = [
  { rearUpper: -60, rearFore: -50, leadUpper: -42 },
  { rearUpper: -30, rearFore: -80, leadUpper: -30 },
];

/** The ring card girl: long blonde hair. */
export const RING_GIRL_LOOK: FaceLook = { skin: "tan", hair: "bald", hairColor: "blonde", tattoo: "none", facialHair: "none" };
/** Holding the round card up over her head with both hands. */
export const RING_CARD_POSE: Pose = { rearUpper: 160, rearFore: 35, leadUpper: -160, leadFore: -35, rearLeg: 4, leadLeg: -4, lunge: 0 };

/** Sat on the stool: legs out in front, hands on the knees. */
export const SEATED: Pose = { rearUpper: -20, rearFore: -50, leadUpper: -35, leadFore: -40, rearLeg: -80, leadLeg: -88, lunge: 0 };
/** The referee down on one knee by the finished fighter: front leg out, back knee on the mat. */
export const REF_KNEEL: Pose = { rearUpper: 14, rearFore: -26, leadUpper: -14, leadFore: 26, rearLeg: 30, leadLeg: -78, lunge: 0 };
/** How far kneeling drops him (board units). */
export const REF_KNEEL_DROP = 6;
/** Waving it off: both arms swept up and crossed over his head, then back out. */
export const WAVE_OFF: Partial<Pose> = { rearUpper: 150, rearFore: -40, leadUpper: -150, leadFore: 40 };
export const WAVE_MS = 520;

/** Stood waiting on the judges: arms hanging loose. */
export const AT_EASE: Pose = { rearUpper: 14, rearFore: 10, leadUpper: -14, leadFore: -10, rearLeg: 5, leadLeg: -5, lunge: 0 };
/** Holding their flag spread out behind them: arms out and down, a corner in each hand. */
export const FLAG_HOLD: Pose = { rearUpper: 58, rearFore: -18, leadUpper: -58, leadFore: 18, rearLeg: 6, leadLeg: -6, lunge: 0 };
/** Up on the cage: both arms in the air. */
export const ARMS_UP: Pose = { ...GUARD, rearUpper: 160, rearFore: 15, leadUpper: -160, leadFore: -15 };
/** The referee reaching out for the cage door. */
export const DOOR_REACH: Partial<Pose> = { leadUpper: -85, leadFore: -15, lunge: 3 };
/** A cornerman talking with his hands, towel waving. */
export const COACH_TALK: Partial<Pose> = { leadUpper: -115, leadFore: -50 };
/** The cutman working on his fighter's face. */
export const CUTMAN_WORK: Partial<Pose> = { leadUpper: -95, leadFore: -60, rearUpper: -70, rearFore: -70 };
/** The cutman's shirt, the same in both corners. */
export const CUTMAN_SHIRT = "#d1d5db";

/** Each corner's team always looks the same: head coach, second coach, cutman. */
export const TEAM_LOOKS = [0, 1].map((corner) => [0, 1, 2].map((i) => randomLook(0xc0ac40 + corner + i * 16).look));

/** How a submission finish ends: choked out cold, or tapping before something gives. */
export type SubOut = "asleep" | "tapped";

/** The chokes: hold one on long enough and they go to sleep. Everything else (arms, legs) they tap to. */
const CHOKES = new Set(["rear_naked_choke", "guillotine", "triangle_choke"]);

/** A turn that ended in a submission: how the one caught in it went out, from the hold that finished it. */
export function submissionOut(events: GameEvent[]): SubOut | undefined {
  const over = events.find((e) => e.type === "gameOver");
  if (over?.type !== "gameOver" || over.reason !== "submission" || over.winner === "draw") return undefined;
  const hold = events.filter((e) => e.type === "attackLanded" && e.fighter === over.winner).pop();
  return hold?.type === "attackLanded" && CHOKES.has(baseId(hold.card)) ? "asleep" : "tapped";
}
