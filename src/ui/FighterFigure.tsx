import type { CSSProperties } from "react";
import type { FighterState, GameConfig } from "../engine";
import { ELBOW, FEET, JOINTS, LIMBS } from "../sprites/body";
import { fighterSprites } from "./PixelFace";
import { GUARD, type Joint, type Pose } from "./poses";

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
}

const SWING_MS = 420;
/** Up to this many swings per fighter per turn get their own animation slot (see limb-N keyframes). */
const MAX_SWINGS = 4;

/**
 * CSS for one joint: sits at its guard angle, and for each swing that moves it runs a limb-N animation whose target
 * angle is in --toN.
 */
function jointStyle(joint: Joint, swings: Swing[]): CSSProperties {
  const style: Record<string, string> = { "--rest": `${GUARD[joint]}deg` };
  const anims: string[] = [];
  swings.slice(0, MAX_SWINGS).forEach((s, i) => {
    const to = s.pose[joint];
    if (to === undefined) return;
    style[`--to${i}`] = `${to}deg`;
    anims.push(`limb-${i} ${SWING_MS}ms ease-out ${s.delayMs}ms`);
  });
  if (anims.length) style.animation = anims.join(", ");
  return style as CSSProperties;
}

function lungeStyle(swings: Swing[]): CSSProperties {
  const style: Record<string, string> = {};
  const anims: string[] = [];
  swings.slice(0, MAX_SWINGS).forEach((s, i) => {
    if (!s.pose.lunge) return;
    style[`--lunge${i}`] = `${s.pose.lunge}px`;
    anims.push(`lunge-${i} ${SWING_MS}ms ease-out ${s.delayMs}ms`);
  });
  if (anims.length) style.animation = anims.join(", ");
  return style as CSSProperties;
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
}

/** A pixel-art fighter standing at the origin (feet), limbs hung from their joints so they can swing. */
export function FighterFigure({ fighter, config, facing, lean, swings, animKey }: Props) {
  const sprites = fighterSprites(fighter, config, CORNER_COLORS[fighter.id]);
  const legW = LIMBS.leg[0].length;
  const legH = LIMBS.leg.length;
  const arm = (side: "rear" | "lead") => {
    const at = JOINTS[`${side}Shoulder`];
    return (
      <g transform={`translate(${at.x} ${at.y})`}>
        <g className="limb" style={jointStyle(`${side}Upper`, swings)}>
          <image href={sprites.upperArm} x={-3} y={-1} width={6} height={LIMBS.upperArm.length} />
          <g transform={`translate(0 ${ELBOW})`}>
            <g className="limb" style={jointStyle(`${side}Fore`, swings)}>
              <image href={sprites.forearm} x={-3} y={-1} width={6} height={LIMBS.forearm.length} />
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
        <g className="limb" style={jointStyle(`${side}Leg`, swings)}>
          {/* Feet point outward: the rear leg is the lead leg mirrored */}
          <image href={sprites.leg} x={-legW / 2} y={0} width={legW} height={legH} transform={side === "rear" ? "scale(-1 1)" : undefined} />
        </g>
      </g>
    );
  };
  return (
    <g className="figure" transform={`scale(${SPRITE_PX * facing} ${SPRITE_PX}) rotate(${lean})`}>
      <g key={animKey} className="lunge" style={lungeStyle(swings)}>
        <g className="bob">
          <g transform={`translate(${-FEET.x} ${-FEET.y})`}>
            <image href={sprites.body} x={0} y={0} width={32} height={44} />
            {leg("rear")}
            {leg("lead")}
            {arm("rear")}
            {arm("lead")}
          </g>
        </g>
      </g>
    </g>
  );
}

