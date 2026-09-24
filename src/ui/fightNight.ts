// Fight-night presentation: the walkouts, the corners between rounds, and the winner up on the cage.

import type { FighterId } from "../engine";
import { randomLook } from "../sprites/face";
import { GUARD, type Pose } from "./poses";

/** A staged moment on the board, on top of the fight itself. `key` restarts its animations. */
export type Scene =
  /** Both fighters walk in from outside the cage to their corners, blue first. */
  | { kind: "walkout"; key: number }
  /** Between rounds: back to the corners, then the cornermen bring in stools and the fighters sit. */
  | { kind: "corner"; key: number; seated: boolean }
  /** A finish: the winner climbs the cage, arms up. */
  | { kind: "celebrate"; key: number; winner: FighterId };

/** Walkout timing: each fighter's walk, and when the red corner sets off. */
export const WALK_MS = 1800;
export const RED_WALK_DELAY_MS = 1500;
/** The whole walkout, bell included. */
export const WALKOUT_MS = RED_WALK_DELAY_MS + WALK_MS + 500;

/** Corners: the walk back, the cornermen coming in, and how long the corner plays before the stats sheet. */
export const TO_CORNER_MS = 1100;
export const COACH_WALK_MS = 1100;
export const CORNER_SIT_MS = TO_CORNER_MS + COACH_WALK_MS;
export const CORNER_SCENE_MS = CORNER_SIT_MS + 1400;

/** Walking to the cage, then the climb, then the celebrating. */
export const TO_CAGE_MS = 1100;
export const CLIMB_MS = 600;
export const CELEBRATE_MS = TO_CAGE_MS + CLIMB_MS + 1600;

/** Sat on the stool: legs out in front, hands on the knees. */
export const SEATED: Pose = { rearUpper: -20, rearFore: -50, leadUpper: -35, leadFore: -40, rearLeg: -80, leadLeg: -88, lunge: 0 };
/** Up on the cage: both arms in the air. */
export const ARMS_UP: Pose = { ...GUARD, rearUpper: 160, rearFore: 15, leadUpper: -160, leadFore: -15 };
/** A cornerman talking with his hands, towel waving. */
export const COACH_TALK: Partial<Pose> = { leadUpper: -115, leadFore: -50 };

/** Each corner's cornerman always looks the same. */
export const COACH_LOOKS = [randomLook(0xc0ac40).look, randomLook(0xc0ac41).look];
