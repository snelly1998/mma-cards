import type { CSSProperties } from "react";
import type { FighterState, GameConfig } from "../engine";
import { BODY_H, BODY_W, ELBOW, FEET, HEAD_ROWS, JOINTS, kitLimbs, type LimbKind } from "../sprites/body";
import { buildScale } from "../sprites/build";
import { CAPE_H, CAPE_W } from "../sprites/flags";
import type { Grid } from "../sprites/face";
import { fighterSprites, type Sprites } from "./PixelFace";
import { GUARD, WALK_POSE_POSES, type Joint, type Pose } from "./poses";
import { lookWalkout } from "../sprites/face";

/** Corner colours for the sprites' kit; match --p0 / --p1 in styles.css. */
export const CORNER_COLORS = ["#3b82f6", "#ef4444"] as const;
/** Board units per sprite pixel. */
export const SPRITE_PX = 1.25;
/** How tall a standing fighter is on the board, for placing labels over their head. */
export const FIGURE_HEIGHT = FEET.y * SPRITE_PX;

/** A strike to swing through during the turn replay. */
export interface Swing {
  pose: Partial<Pose>;
  delayMs: number;
  /** How long the whole swing takes, there and back; strikes default to SWING_MS. */
  ms?: number;
  /** Draw back this fraction of the swing the other way first, then snap through and past it: a strike's wind-up. */
  windup?: number;
  /** Thrown the other way from the one they face (a whiff at empty air behind them): they turn round for it. */
  about?: boolean;
}

/** How far a strike draws back before it's thrown (see Swing.windup). */
export const STRIKE_WINDUP = 0.22;

const SWING_MS = 420;
/** Up to this many swings per fighter per turn get their own animation slot (see limb-N keyframes). */
const MAX_SWINGS = 6;

/** The swings that get a slot, in the order they play: when two overlap, the later one wins the limb. */
const slotted = (swings: Swing[]) => [...swings].sort((a, b) => a.delayMs - b.delayMs).slice(0, MAX_SWINGS);

/**
 * CSS for one joint: sits at its resting angle, and for each swing that moves it runs a limb-N animation whose target
 * angle is in --toN.
 */
function jointStyle(joint: Joint, swings: Swing[], rest: Pose, settle?: Settle, hold?: Hold): CSSProperties {
  const style: Record<string, string> = { "--rest": `${rest[joint]}deg` };
  const leg = joint === "leadLeg" || joint === "rearLeg";
  if (leg && rest.fold) style["--fold"] = String(rest.fold);
  const anims: string[] = [];
  // Held in the old stance until `ms`, then eased into the new one; listed first, so any swing overrides it.
  if (settle) {
    style["--from"] = `${settle.from[joint]}deg`;
    if (leg) style["--fold-from"] = String(settle.from.fold ?? 1);
    anims.push(`limb-settle ${settle.dur ?? 260}ms ease-in-out ${settle.ms}ms backwards`);
  }
  // Then the hold, which any swing (a tap on the mat) still overrides.
  const held = hold?.pose[joint];
  if (hold && held !== undefined) {
    style["--hold"] = `${held}deg`;
    anims.push(`${hold.stay ? "limb-hold-stay" : "limb-hold"} ${hold.ms}ms ease-in-out ${hold.at}ms ${hold.stay ? "forwards" : "none"}`);
  }
  slotted(swings).forEach((s, i) => {
    const to = s.pose[joint];
    if (to === undefined) return;
    style[`--to${i}`] = `${to}deg`;
    if (s.windup) style[`--wind${i}`] = String(s.windup);
    // The stretch goes on the limb's root joint, so the whole arm or leg stretches along its length.
    if ((joint === "leadLeg" || joint === "leadUpper" || joint === "rearUpper") && s.pose.reach) style[`--reach${i}`] = String(s.pose.reach);
    anims.push(`limb-${i} ${s.ms ?? SWING_MS}ms ease-out ${s.delayMs}ms`);
  });
  if (anims.length) style.animation = anims.join(", ");
  return style as CSSProperties;
}

function lungeStyle(swings: Swing[]): CSSProperties {
  const style: Record<string, string> = {};
  const anims: string[] = [];
  slotted(swings).forEach((s, i) => {
    if (!s.pose.lunge && !s.pose.tilt && !s.pose.hop) return;
    style[`--lunge${i}`] = `${s.pose.lunge ?? 0}px`;
    style[`--tilt${i}`] = `${s.pose.tilt ?? 0}deg`;
    if (s.pose.hop) style[`--hop${i}`] = `${s.pose.hop}px`;
    if (s.windup) style[`--wind${i}`] = String(s.windup);
    anims.push(`lunge-${i} ${s.ms ?? SWING_MS}ms ease-out ${s.delayMs}ms`);
  });
  if (anims.length) style.animation = anims.join(", ");
  return style as CSSProperties;
}

/** Throwing at empty air behind them: they turn round for the swing, then back to face the opponent. */
function aboutStyle(swings: Swing[]): CSSProperties | undefined {
  const anims = slotted(swings).filter((s) => s.about).map((s) => `fig-about ${(s.ms ?? SWING_MS) + 120}ms linear ${s.delayMs - 60}ms`);
  return anims.length ? { animation: anims.join(", ") } : undefined;
}

/** A spinning strike turns them round, back to the opponent, and whips them face-on again just before it lands. */
function spinStyle(swings: Swing[]): CSSProperties | undefined {
  const spin = slotted(swings).find((s) => s.pose.spin);
  return spin && { animation: `fig-spin ${spin.ms ?? SWING_MS}ms ease-in-out ${spin.delayMs}ms` };
}

/** Hold `from` until `ms` in, then ease into the rest pose over `dur`. */
export interface Settle {
  from: Pose;
  ms: number;
  dur?: number;
}

/**
 * A held position (a submission): from `at`, ease into `pose`, hold it, and ease back out by `at + ms`; or, with
 * `stay`, keep it (the hold that finished the fight).
 */
export interface Hold {
  pose: Partial<Pose>;
  at: number;
  ms: number;
  stay?: boolean;
}

/** Tip from `deg` to the figure's lean, `ms` in, over `dur`: rolling over, sitting up, getting up. */
export interface LeanFrom {
  deg: number;
  ms: number;
  dur: number;
}

interface FigureProps {
  sprites: Sprites;
  /** The limb grids the sprites were drawn from, for their sizes (`rearForearm` for a different far-side forearm). */
  limbs: Record<LimbKind, Grid> & { rearForearm?: Grid };
  /** The pose held between swings. */
  rest: Pose;
  /** 1 faces +x (toward the action), -1 faces -x. */
  facing: 1 | -1;
  /** Degrees to tip over from the feet: forward when positive; 90-ish lies them flat. */
  lean: number;
  swings: Swing[];
  /** Changes every turn so the swing animations restart. */
  animKey: number;
  /** Stretch for their build: wider and taller than average above 1 (see buildScale). */
  build?: { x: number; y: number };
  /** A flag (capeUrl) hung from the shoulders behind them. */
  cape?: string | null;
  /** Tip to a new `lean` over this long (e.g. getting up off the mat) instead of snapping there. */
  leanMs?: number;
  /** Hold `from` until `ms` in, then ease into `rest` (e.g. standing until a takedown has landed). */
  settle?: Settle;
  leanFrom?: LeanFrom;
  hold?: Hold;
}

/** A pixel-art person standing at the origin (feet), limbs hung from their joints so they can swing. */
export function Figure({ sprites, limbs, rest, facing, lean, swings, animKey, build, cape, leanMs, settle, leanFrom, hold }: FigureProps) {
  const legW = limbs.leg[0].length;
  const legH = limbs.leg.length;
  // A build stretches the torso and legs out from the feet. The head and arms stay their own size: the head sits on the
  // stretched neck and the arms hang from the stretched shoulders.
  const bx = build?.x ?? 1;
  const by = build?.y ?? 1;
  const stretch = build ? `translate(${FEET.x} ${FEET.y}) scale(${bx} ${by}) translate(${-FEET.x} ${-FEET.y})` : undefined;
  const headDrop = (FEET.y - HEAD_ROWS) * (1 - by);
  const arm = (side: "rear" | "lead") => {
    const joint = JOINTS[`${side}Shoulder`];
    const at = { x: FEET.x + (joint.x - FEET.x) * bx, y: FEET.y + (joint.y - FEET.y) * by };
    return (
      <g transform={`translate(${at.x} ${at.y})`}>
        <g className="limb" style={jointStyle(`${side}Upper`, swings, rest, settle, hold)}>
          <image href={sprites.upperArm} x={-3} y={-1} width={6} height={limbs.upperArm.length} />
          <g transform={`translate(0 ${ELBOW})`}>
            <g className="limb" style={jointStyle(`${side}Fore`, swings, rest, settle, hold)}>
              {side === "rear" && sprites.rearForearm && limbs.rearForearm ? (
                <image href={sprites.rearForearm} x={-3} y={-1} width={6} height={limbs.rearForearm.length} />
              ) : (
                // Boxing gloves come out wider than the arm.
                <image href={sprites.forearm} x={-limbs.forearm[0].length / 2} y={-1} width={limbs.forearm[0].length} height={limbs.forearm.length} />
              )}
            </g>
          </g>
        </g>
      </g>
    );
  };
  const leg = (side: "rear" | "lead") => {
    const at = JOINTS[`${side}Hip`];
    return (
      <g transform={`translate(${at.x} ${at.y})`}>
        <g className="limb" style={jointStyle(`${side}Leg`, swings, rest, settle, hold)}>
          {/* Feet point outward: the rear leg is the lead leg mirrored */}
          <image href={sprites.leg} x={-legW / 2} y={0} width={legW} height={legH} transform={side === "rear" ? "scale(-1 1)" : undefined} />
        </g>
      </g>
    );
  };
  /** Rows y0..y1 of the body sprite (the head, or the torso below it). */
  const bodyRows = (y0: number, y1: number) => (
    <svg x={0} y={y0} width={BODY_W} height={y1 - y0} viewBox={`0 ${y0} ${BODY_W} ${y1 - y0}`} overflow="hidden">
      <image href={sprites.body} x={0} y={0} width={BODY_W} height={BODY_H} />
    </svg>
  );
  return (
    <g className="figure" transform={`scale(${SPRITE_PX * facing} ${SPRITE_PX})`}>
      <g
        className="lean"
        style={{
          transform: `rotate(${lean}deg)`,
          transition: leanMs ? `transform ${leanMs}ms ease-out` : undefined,
          ...(leanFrom && { "--lean-from": `${leanFrom.deg}deg`, "--lean-to": `${lean}deg`, animation: `lean-shift ${leanFrom.dur}ms ease-in-out ${leanFrom.ms}ms backwards` }),
        } as CSSProperties}
      >
      <g key={animKey} className="about" style={aboutStyle(swings)}>
      <g className="lunge" style={lungeStyle(swings)}>
        <g className="turn" style={spinStyle(swings)}>
        <g className="bob">
          <g transform={`translate(${-FEET.x} ${-FEET.y})`}>
            <g transform={stretch}>
              {/* Held out behind the body and legs, across the shoulders. */}
              {/* Flipped back for a fighter facing left, so the flag never reads backwards. */}
              {cape && (
                <image
                  className="cape"
                  href={cape}
                  x={FEET.x - CAPE_W / 2}
                  y={HEAD_ROWS}
                  width={CAPE_W}
                  height={CAPE_H}
                  transform={facing === -1 ? `translate(${2 * FEET.x} 0) scale(-1 1)` : undefined}
                />
              )}
              {bodyRows(HEAD_ROWS, BODY_H)}
              {leg("rear")}
              {leg("lead")}
            </g>
            <g transform={headDrop ? `translate(0 ${headDrop})` : undefined}>{bodyRows(0, HEAD_ROWS)}</g>
            {arm("rear")}
            {arm("lead")}
          </g>
        </g>
        </g>
      </g>
      </g>
      </g>
    </g>
  );
}

interface Props {
  fighter: FighterState;
  config: GameConfig;
  /** 1 faces +x (the opponent is to the right), -1 faces -x. */
  facing: 1 | -1;
  /** Degrees to tip over from the feet: toward the opponent when positive; 90-ish lies them flat. */
  lean: number;
  swings: Swing[];
  /** Changes every turn so the swing animations restart. */
  animKey: number;
  /** Stance between strikes; guard unless they're sitting in the corner or celebrating. */
  pose?: Pose;
  cape?: string | null;
  /** Choked out: eyes shut. */
  asleep?: boolean;
  /** On the way to the cage: in their walkout gear, carrying themselves their way. */
  walkout?: boolean;
  leanMs?: number;
  settle?: Settle;
  leanFrom?: LeanFrom;
  hold?: Hold;
}

/** A fighter in their corner's colours and their sport's kit, in guard between strikes. */
export function FighterFigure({ fighter, config, pose, asleep, walkout, ...rest }: Props) {
  const kit = config.ruleset ?? "mma";
  const walk = walkout ? lookWalkout(fighter.look) : null;
  return <Figure sprites={fighterSprites(fighter, CORNER_COLORS[fighter.id], asleep, kit, walk?.gear)} limbs={kitLimbs(kit)} rest={pose ?? (walk ? WALK_POSE_POSES[walk.walkPose] : GUARD)} build={buildScale(fighter.look)} {...rest} />;
}
