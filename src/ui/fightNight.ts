// Fight-night presentation: the walkouts, the corners between rounds, and the winner up on the cage.

import type { FighterId } from "../engine";
import { randomLook } from "../sprites/face";
import { GUARD, type Pose } from "./poses";

/** A staged moment on the board, on top of the fight itself. `key` restarts its animations. */
export type Scene =
  /** The referee opens the cage door and both fighters walk in through it to their corners, blue first. */
  | { kind: "walkout"; key: number }
  /** Between rounds: back to the corners, the referee opens the door, the corner teams come in and the fighters sit. */
  | { kind: "corner"; key: number; seated: boolean }
  /** The next round: the fighters stand, the corner teams file out, and the referee shuts the door. Then the bell. */
  | { kind: "roundStart"; key: number }
  /** A finish: the winner climbs the cage, arms up. */
  | { kind: "celebrate"; key: number; winner: FighterId };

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
/** The whole walkout, bell included. */
export const WALKOUT_MS = RED_WALK_AT_MS + WALK_MS + 500;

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
export const CORNER_SCENE_MS = CORNER_SIT_MS + 1400;
/** The next round: the teams file out, the door swings shut behind them, then the bell. */
export const TEAM_OUT_GAP_MS = 150;
export const ROUND_START_MS = (2 * TEAM_SIZE - 1) * TEAM_OUT_GAP_MS + TEAM_WALK_MS + 400;

/** Walking to the cage, then the climb, then the celebrating. */
export const TO_CAGE_MS = 1100;
export const CLIMB_MS = 600;
export const CELEBRATE_MS = TO_CAGE_MS + CLIMB_MS + 1600;

/** Sat on the stool: legs out in front, hands on the knees. */
export const SEATED: Pose = { rearUpper: -20, rearFore: -50, leadUpper: -35, leadFore: -40, rearLeg: -80, leadLeg: -88, lunge: 0 };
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
