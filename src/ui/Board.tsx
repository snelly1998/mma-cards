import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode, SVGProps } from "react";
import { ANNOUNCER_LIMBS, ANNOUNCER_WATCH_ARM, REF_LIMBS, RING_LIMBS } from "../sprites/body";
import { Figure, FighterFigure, FIGURE_HEIGHT, SPRITE_PX, STRIKE_WINDUP, type Swing } from "./FighterFigure";
import { announcerSprites, coachSprites, refereeSprites, ringGirlSprites } from "./PixelFace";
import { capeUrl, flagUrl } from "./Flag";
import { CORNER_COLORS } from "./FighterFigure";
import {
  ANNOUNCER_CALL, ANNOUNCER_EXIT_MS, ANNOUNCER_LEAVE_AT_MS, ANNOUNCER_LOOK, ANNOUNCER_REST, ANNOUNCER_TALK, ARMS_UP, AT_EASE, FLAG_HOLD, REF_KNEEL, REF_KNEEL_DROP, WAVE_MS, WAVE_OFF, BLUE_WALK_AT_MS, DECISION_GAP, CLIMB_MS, COACH_TALK, CORNER_DOOR_OPEN_AT_MS, CUTMAN_SHIRT, CUTMAN_WORK, DOOR_OPEN_AT_MS, DOOR_REACH,
  DOOR_SWING_MS, RED_WALK_AT_MS, ROUND_START_MS, SEATED, TEAM_GAP_MS, TEAM_IN_AT_MS, TEAM_LOOKS, TEAM_OUT_GAP_MS, TEAM_SIZE,
  TEAM_WALK_MS, TO_CAGE_MS, TO_CORNER_MS, TUNNEL, WALK_MS, WALKOUT_MS, RING_CARD_POSE, RING_GIRL_LOOK, RING_IN_AT_MS, RING_WALK_MS,
} from "./fightNight";
import { submissionOut, type Scene } from "./fightNight";
import { BOTTOM_GUARD_POSE, COLLAR_TIE_POSE, COUNTER_MOVES, DAZED, GUARD, KNOCKED_DOWN, GUARD_POSES, HOIST, LIFTED, MOUNT_POSE, MOUNTED_POSE, OUT_COLD, REEL, SORE, STRUGGLE, SWEPT, TAP, TOP_GUARD_POSE, UNDERHOOK_POSE, strikePose, strikeReach, type Pose } from "./poses";
import { REFEREE_POINT, REFEREE_REST, randomReferee, refereeFacing, refereeShout, refereeSpot, type Referee } from "./referee";
import { PIN_COUNT, attackArc, baseId, guardFor, getCard, naturalSweeps, opponentOf, generateBoard, hexEquals, hexKey, hexRing, hexToPixel, onBoard, startHexes } from "../engine";
import type { AttackCard, Hex, GameState, GameEvent, FighterId, FighterState, GuardKind } from "../engine";
import { EDGE, venueOf } from "./venue";
import type { Venue } from "./venue";
import type { FloorLogo } from "./floorLogo";

const SIZE = 34;
/** The floor is squashed vertically by this much to tip it back into a 3/4 view; fighters stand upright on it. */
const TILT = 0.6;
/** Height of the cage fence and thickness of the mat under it, in board units. */
const FENCE_H = 46;
const SLAB = 10;
/** Heights of a boxing ring's ropes and corner posts, in board units. */
const ROPES = [12, 22, 32];
const RING_POST_H = 36;

interface Props {
  state: GameState;
  playerId: FighterId;
  /** The league's logo, painted on the middle of the canvas (in the wrestling mat's centre circle). */
  logo?: FloorLogo;
  clickable: Hex[];
  clickableRole: "anchor" | "dest" | null;
  /** Committed attack preview; `origin` is where the strike is thrown from (after any planned movement). */
  attackPreview: { width: 1 | 2 | 3; range?: number; sweep: "cw" | "ccw"; anchor: Hex | null; origin: Hex } | null;
  /** An already-aimed strike to keep showing (a combo's opener while its follow-up is aimed). */
  lockedArc?: Hex[];
  plannedMoves: Hex[];
  onHexClick: (h: Hex) => void;
  /** Events of the turn that just resolved, replayed as animations. `key` changes per turn to restart them. */
  effects?: { key: number; events: GameEvent[] } | null;
  /** A walkout, the corners between rounds, the winner on the cage, or waiting on the judges. */
  scene?: Scene | null;
  /** The country each fighter represents, by id: their flag's draped over them for a decision or a finish. */
  flags?: (string | undefined)[];
  /** Walkouts: the corner the announcer's calling, and where that fighter's from (when known). */
  announcing?: { corner: FighterId; from?: string; nickname?: string } | null;
  /**
   * The decision: the line the announcer's reading out (`key` changes per line), and when he names the winner, their
   * name (on a line of its own) and the corner he throws his arm out to.
   */
  announcerLine?: { key: number; text: string; winner?: { corner: FighterId; name: string } } | null;
}

/** How wide a line of logo text is painted: at its own width, squeezed to fit `max`. */
function logoLength(text: string, size: number, max: number): number {
  return Math.min(text.length * size * 0.42, max);
}

/**
 * The league's logo on the floor, drawn flat (the tilt's applied around it): the pixel emblem scaled up crisply to fit
 * the middle hexes, the words across it or underneath. On the mat it shrinks into the centre circle, the words below.
 */
function FloorLogoArt({ logo, mat }: { logo: FloorLogo; mat: boolean }) {
  const { art, text, inside, ink } = logo;
  const [maxW, maxH] = mat ? [SIZE * 1.45, SIZE * 1.3] : [SIZE * 2.9, SIZE * 1.9];
  const px = art ? Math.min(maxW / art.w, maxH / art.h) : 0;
  const w = art ? art.w * px : 0;
  const h = art ? art.h * px : 0;
  const size = inside ? h * 0.62 : SIZE * (mat ? 0.5 : art ? 0.62 : 1.05);
  const words = text?.toUpperCase();
  const below = words && !inside;
  // Under the emblem on the canvas, the pair centred together; on the mat, the words go outside the circle.
  const top = mat ? -h / 2 : -(h + (below ? size * 1.05 : 0)) / 2;
  const textY = inside ? top + h / 2 + size * 0.36 : mat ? SIZE * 0.9 + size * 1.05 : top + h + size * 0.92;
  const textMax = inside ? w * 0.72 : SIZE * 5.2;
  return (
    <g className={`mat-logo ${art ? "art" : ""}`} pointerEvents="none">
      {art && <image href={art.url} x={-w / 2} y={top} width={w} height={h} preserveAspectRatio="none" style={{ imageRendering: "pixelated" }} />}
      {words && (
        <text className={inside ? "inside" : ""} x={0} y={textY} fontSize={size} textLength={logoLength(words, size, textMax)} lengthAdjust="spacingAndGlyphs" style={ink ? { fill: ink } : undefined}>
          {words}
        </text>
      )}
      {!art && words && <path d={`M ${-logoLength(words, size, textMax) / 2} ${SIZE * 0.62} H ${logoLength(words, size, textMax) / 2} M ${-logoLength(words, size, textMax) / 2} ${-SIZE * 0.62} H ${logoLength(words, size, textMax) / 2}`} />}
    </g>
  );
}

let measurer: CanvasRenderingContext2D | null = null;
/** How wide a line of board text comes out (board units are px in the SVG's own font). */
function textWidth(text: string, weight: number, size: number): number {
  measurer ??= document.createElement("canvas").getContext("2d");
  if (!measurer) return text.length * size * 0.6;
  measurer.font = `${weight} ${size}px system-ui, sans-serif`;
  return measurer.measureText(text).width;
}

/**
 * A group that glides to (x, y) when they change. It's animated from where it was with the Web Animations API rather
 * than a CSS transition: the fighters and referee are depth-sorted, so a move that changes who's in front shifts the
 * element in the DOM, and a moved element drops its CSS transition and jumps straight there (a Lunge nearly always did).
 */
function Glide({ x, y, ms, delayMs = 0, animate = true, steps = false, children, ...rest }: {
  x: number;
  y: number;
  ms: number;
  delayMs?: number;
  animate?: boolean;
  /** Bob up and down a step at a time on the way, rather than sliding there. */
  steps?: boolean;
  children: ReactNode;
} & Omit<SVGProps<SVGGElement>, "x" | "y" | "ref">) {
  const el = useRef<SVGGElement>(null);
  const was = useRef<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const from = was.current;
    was.current = { x, y };
    if (!el.current || !from || !animate || ms <= 0 || (from.x === x && from.y === y)) return;
    // A step about every STEP_PX, each a little hop at its midpoint.
    const n = steps ? Math.max(1, Math.round(Math.hypot(x - from.x, y - from.y) / STEP_PX)) : 0;
    const frames = Array.from({ length: 2 * n + 1 }, (_, k) => {
      const t = k / (2 * n || 1);
      return { transform: `translate(${from.x + (x - from.x) * t}px, ${from.y + (y - from.y) * t - (k % 2 ? STEP_HOP : 0)}px)` };
    });
    el.current.animate(
      steps ? frames : [{ transform: `translate(${from.x}px, ${from.y}px)` }, { transform: `translate(${x}px, ${y}px)` }],
      // Held where it was through the delay, then eased across.
      { duration: ms, delay: delayMs, easing: "ease-in-out", fill: "backwards" },
    );
  }, [x, y]);
  return (
    <g ref={el} {...rest} style={{ transform: `translate(${x}px, ${y}px)` }}>
      {children}
    </g>
  );
}

/** Board units from the bottom fighter's feet to where the top fighter kneels in guard, or sits in mount. */
const GUARD_OFFSET = 12;
const MOUNT_OFFSET = 30;
/** How far past the middle of their two hexes the bottom fighter's feet go, toward the top fighter's hex: about half their height, so the pile sits centred. */
const PILE_SHIFT = 24;
/** Board units between two fighters tied up in the clinch, middle to middle. */
const CLINCH_GAP = 36;

/** Sprite px out from a fighter's middle to the face and gloves a strike lands on, and the closest a strike steps them in to. */
const TARGET_DEPTH = 9;
const MIN_GAP = 22;
/** How far a shot that whiffs from out of range drives in. */
const SHOT_WHIFF_PX = 30;

/** Footwork: how far a step carries a fighter, and how high it lifts them. */
const STEP_PX = 22;
const STEP_HOP = 2.2;

function hexPoints(cx: number, cy: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${cx + SIZE * Math.cos(a)},${cy + SIZE * Math.sin(a)}`);
  }
  return pts.join(" ");
}

/** Polyline for the strike arrow: straights point out from the attacker; sweeps run along the near ring in travel order. */
function strikeArrow(attacker: Hex, arc: Hex[], width: number, range: number, radius: number): string {
  let pts: Hex[];
  if (width === 1) {
    pts = [attacker, arc[arc.length - 1]];
  } else {
    // arc is ordered by direction then range; the near-ring cells are every `range`-th entry
    pts = arc.filter((_, i) => i % range === 0).filter((h) => onBoard(h, radius));
    if (pts.length < 2) pts = [attacker, ...pts];
  }
  return pts.map((h) => hexToPixel(h, SIZE)).map((q) => `${q.x},${q.y}`).join(" ");
}

/** Small deterministic hash → [0,1) so splatters stay put between renders. */
function noise(seed: string, i: number): number {
  let h = 2166136261 ^ i;
  for (let k = 0; k < seed.length; k++) h = Math.imul(h ^ seed.charCodeAt(k), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

/** One splatter per point of damage taken on a hex, accumulated over the whole fight. */
function bloodSplatters(state: GameState): { x: number; y: number; r: number; key: string }[] {
  const perHex = new Map<string, { hex: Hex; hits: number }>();
  for (const e of state.log) {
    if (e.type !== "attackLanded" && e.type !== "attackBlocked") continue;
    const k = hexKey(e.at);
    const entry = perHex.get(k) ?? { hex: e.at, hits: 0 };
    entry.hits += e.damage;
    perHex.set(k, entry);
  }
  const out: { x: number; y: number; r: number; key: string }[] = [];
  for (const [k, { hex, hits }] of perHex) {
    const c = hexToPixel(hex, SIZE);
    for (let i = 0; i < hits; i++) {
      // Bias toward the rim so drops show around the fighter rather than under their feet
      const ang = noise(k, i * 3) * Math.PI * 2;
      const dist = (0.45 + 0.45 * noise(k, i * 3 + 1)) * SIZE;
      out.push({ x: c.x + Math.cos(ang) * dist, y: c.y + Math.sin(ang) * dist, r: 2 + noise(k, i * 3 + 2) * 3.5, key: `${k}-${i}` });
    }
  }
  return out;
}

/** Short guard names that fit under a fighter even when they are adjacent. */
const GUARD_SHORT: Record<GuardKind, string> = {
  high: "HIGH", body: "BODY", check: "LEGS", sprawl: "SPRAWL", slip: "SLIP", trip: "TRIP", gnp: "BLOCK", sub: "SUB BLK", getup: "HOLD", pass: "PIN",
};

/** Timing of the turn replay: fighters slide first, then attacks play one after another. */
export const MOVE_MS = 380;
/** How long getting back to your feet takes. */
const STAND_UP_MS = 450;
export const ATTACK_GAP_MS = 600;
/** How long the referee takes to walk to his new spot, starting as the fighters finish moving. */
const REF_WALK_MS = 800;

interface AttackFx {
  fighter: FighterId;
  card: string;
  arc: Hex[];
  /** Where the floating label sits: the victim's hex, or the attacker's for whiffs/cancels. */
  at: Hex;
  label: string;
  cls: string;
  /** Victim shakes on a hit. */
  hitFighter: FighterId | null;
  counterLabel?: string;
  delayMs: number;
  /**
   * Grapples animate as grapples, not strikes: a shot (takedown), a trip, a roll under them (the Imanari Roll), a
   * tie-up (clinch), a sweep from the bottom, a sub, a suplex (lifted overhead, flipped and dumped on their back).
   */
  grapple: "shot" | "trip" | "roll" | "tie" | "sweep" | "sub" | "suplex" | null;
  /** A clean takedown or trip: the victim is lifted (or swept) and dumped on the mat. */
  slam: boolean;
  /** How the victim stopped it, for their reaction: covered up, countered through a timed guard, or swayed off it. */
  defense: "block" | "counter" | "slip" | null;
  /** Both went for a takedown, a trip or a tie-up at once and ran into each other: neither gets it (a stalemate). */
  clash?: boolean;
  /** What the clash cost the one it landed on. */
  clashDamage?: number;
  /** Their slower attack never came out: a quicker clean shot stunned them first. */
  stunned?: boolean;
  /** The defense card that countered it, for the heavy counters' own animations. */
  counterCard?: string;
}

const GRAPPLE_KIND = { takedown: "shot", trip: "trip", clinch: "tie", sub: "sub" } as const;

function grappleKind(card: string): AttackFx["grapple"] {
  const c = getCard(card) as AttackCard;
  const kind = (GRAPPLE_KIND as Record<string, AttackFx["grapple"]>)[c.target] ?? null;
  // A trip off your back is a sweep: you roll them over, nobody gets dumped.
  if (kind === "trip" && c.phase === "ground") return "sweep";
  if (baseId(card) === "imanari_roll") return "roll";
  if (baseId(card) === "suplex") return "suplex";
  return kind;
}

/** How long after a slam starts the victim hits the mat. */
const LAND_MS = { shot: 640, trip: 500, roll: 600, suplex: 980 } as Record<string, number>;
const landsAt = (a: AttackFx) => a.delayMs + (LAND_MS[a.grapple ?? "shot"] ?? 640);

function attackEffects(state: GameState, events: GameEvent[]): AttackFx[] {
  const out: AttackFx[] = [];
  for (const e of events) {
    if (e.type !== "attackLanded" && e.type !== "attackBlocked" && e.type !== "attackParried" && e.type !== "attackWhiff" && e.type !== "attackCancelled") continue;
    const delayMs = MOVE_MS + out.length * ATTACK_GAP_MS;
    const attackerHex = state.fighters[e.fighter].hex;
    const opp: FighterId = e.fighter === 0 ? 1 : 0;
    const card = e.card;
    const grapple = grappleKind(card);
    // Grapples don't rock anyone's head back: no hit-shake, and a word instead of a bare number.
    const struck = grapple ? null : opp;
    const base = { fighter: e.fighter, card, arc: e.arc, delayMs, grapple, slam: false, defense: null };
    switch (e.type) {
      case "attackLanded": {
        const dmg = e.damage ? ` -${e.damage}` : "";
        const label = grapple === "shot" || grapple === "roll" ? `SLAM${dmg}${e.staminaDamage ? ` -${e.staminaDamage}⚡` : ""}` : grapple === "trip" ? `TRIPPED${dmg}` : grapple === "sweep" ? `SWEPT${dmg}` : grapple === "suplex" ? `SUPLEX${dmg}` : grapple === "tie" ? "CLINCH" : grapple === "sub" ? `SUB -${e.staminaDamage}⚡` : `${e.crit ? "CRIT " : ""}-${e.damage}`;
        out.push({ ...base, at: e.at, label, cls: e.crit ? "crit" : "hit", hitFighter: struck, slam: grapple === "shot" || grapple === "trip" || grapple === "roll" || grapple === "suplex" });
        break;
      }
      case "attackBlocked":
        out.push({ ...base, at: e.at, label: `BLOCK -${e.damage}`, cls: "block", hitFighter: struck, defense: "block" });
        break;
      case "attackParried":
        if (e.mounted) {
          out.push({ ...base, at: e.at, label: "BLOCK", cls: "block", hitFighter: null, defense: "block" });
          break;
        }
        // The heavy counters shout their own word.
        const heavy = e.defense ? COUNTER_MOVES[baseId(e.defense)]?.label ?? null : null;
        out.push({ ...base, at: e.at, label: heavy ?? (grapple === "shot" || grapple === "roll" ? "SPRAWL" : "COUNTER"), cls: heavy ? "parry heavy" : "parry", hitFighter: e.counter ? e.fighter : null, counterLabel: e.counter ? `-${e.counter}` : undefined, defense: "counter", counterCard: e.defense });
        break;
      case "attackWhiff":
        out.push({ ...base, at: e.slipped ? e.arc[0] : attackerHex, label: e.slipped ? "SLIP" : "whiff", cls: e.slipped ? "parry" : "whiff", hitFighter: null, defense: e.slipped ? "slip" : null });
        break;
      case "attackCancelled":
        // A cancelled attack is never thrown, so there's no arc to flash — just the label.
        out.push({ ...base, arc: [], at: attackerHex, label: e.reason === "stunned" ? (e.by ? "TOO SLOW" : "STUNNED") : e.reason === "knocked down" ? "DOWN" : e.reason === "they're down" ? "HELD" : "cancelled", cls: "cancel", hitFighter: null, grapple: null, stunned: e.reason === "stunned" });
        break;
    }
  }
  // Stunned: it shows as the shot that did it lands, not in a slot of its own after.
  for (const a of out.filter((a) => a.stunned)) {
    const by = out.filter((b) => b.fighter !== a.fighter && (b.cls === "hit" || b.cls === "crit") && b.delayMs < a.delayMs).pop();
    // Beaten to it by a takedown or a tie-up: they're being dumped or tied up, not seeing stars.
    if (by?.grapple) a.stunned = false;
    else if (by) a.delayMs = by.delayMs + 140;
  }
  // Both shot (or tied up, or tripped) at once: they meet in the middle together, and nobody's taken down.
  const stalemate = events.find((e) => e.type === "stalemate");
  if (stalemate?.type === "stalemate" && stalemate.what !== "position") {
    const sub = stalemate.what === "submission";
    const both = out.filter((a) => (a.cls === "hit" || a.cls === "crit") && (sub ? a.grapple === "sub" : a.grapple && a.grapple !== "sub"));
    if (both.length === 2) {
      for (const a of both) {
        a.delayMs = both[0].delayMs;
        a.slam = false;
        // The same for both of them: one call, over the first.
        if (sub) a.label = a === both[0] ? `STRUGGLE -${stalemate.stamina ?? 0}⚡ EACH` : "";
        else {
          a.clash = true;
          const dmg = (events.find((e) => e.type === "attackLanded" && e.fighter === a.fighter && e.card === a.card) as { damage?: number } | undefined)?.damage;
          // One call for the pair of them, between them (see the clash sparks).
          a.label = "";
          a.cls = "hit";
          a.clashDamage = dmg ?? 0;
        }
      }
    }
  }
  return out;
}

/**
 * How one side of a submission sets up, from where the position had them: moved `x` px along the line from the bottom
 * fighter's feet to their head (or, in the clinch, toward the one being choked) and `y` down the screen, turned `rot`
 * degrees (positive tips the head along that line), mirrored with `flip`, limbs in `pose`; then cranked (`crank`:
 * degrees and px down, twice).
 */
interface SubRole {
  x: number;
  y: number;
  rot: number;
  flip?: boolean;
  pose: Partial<Pose>;
  crank?: { rot: number; y: number };
  /** Drawn behind the other one for the hold (taking the back). */
  behind?: boolean;
}
/** Each submission's hold, by card and by where the one putting it on is: on top, underneath, or in the clinch. */
const SUB_HOLDS: Record<string, { attacker: SubRole; victim: SubRole }> = {
  // Armbar from on top: step over the head and fall back across the chest, their arm straightened up between the legs
  // and pulled back over the hips.
  "sub:top": {
    attacker: { x: 50, y: 5, rot: -96, pose: { leadLeg: -30, rearLeg: -12, leadUpper: -55, leadFore: -30, rearUpper: -65, rearFore: -20 }, crank: { rot: -5, y: -2 } },
    victim: { x: 0, y: 0, rot: 0, pose: { leadUpper: -95, leadFore: 0, rearUpper: 40, rearFore: -60, leadLeg: -20 } },
  },
  // Armbar from guard: hips up, legs over the shoulder and across the face, their arm pinned straight to the chest.
  "sub:bottom": {
    attacker: { x: 0, y: 0, rot: 0, pose: { leadLeg: -150, rearLeg: -120, leadUpper: -100, leadFore: -40, rearUpper: -90, rearFore: -50 }, crank: { rot: 0, y: -3 } },
    victim: { x: -4, y: 2, rot: 24, behind: true, pose: { leadUpper: -40, leadFore: 0, rearUpper: 30, rearFore: -60 } },
  },
  // Kimura: their wrist in both hands, the arm bent behind them and cranked up toward their head.
  "kimura:top": {
    attacker: { x: -6, y: 4, rot: -20, pose: { leadUpper: -60, leadFore: -100, rearUpper: -40, rearFore: -120 }, crank: { rot: -8, y: 0 } },
    victim: { x: 0, y: 0, rot: 0, pose: { leadUpper: -70, leadFore: -100, rearUpper: 30, rearFore: -40 } },
  },
  "kimura:bottom": {
    attacker: { x: 8, y: 4, rot: -40, pose: { leadUpper: -100, leadFore: -80, rearUpper: -90, rearFore: -100, leadLeg: -60, rearLeg: -40 }, crank: { rot: -8, y: 0 } },
    victim: { x: -6, y: 2, rot: 30, pose: { leadUpper: 60, leadFore: -110, rearUpper: -40, rearFore: -30 } },
  },
  // Heel hook: down at their feet, a leg trapped between the legs and the heel cranked, sitting right back on it.
  "heel_hook:top": {
    attacker: { x: -8, y: 9, rot: -50, pose: { leadLeg: -100, rearLeg: -80, leadUpper: -60, leadFore: -110, rearUpper: -45, rearFore: -130 }, crank: { rot: -8, y: 0 } },
    victim: { x: 0, y: 0, rot: 0, pose: { leadLeg: -55, rearLeg: 10, leadUpper: -60, leadFore: -50 } },
  },
  "heel_hook:bottom": {
    attacker: { x: -10, y: 0, rot: 0, pose: { leadLeg: -60, rearLeg: -20, leadUpper: -50, leadFore: -120, rearUpper: -35, rearFore: -140 }, crank: { rot: -6, y: 0 } },
    victim: { x: -18, y: -2, rot: -40, behind: true, pose: { leadLeg: -10, rearLeg: 60, leadUpper: -80, leadFore: -40 } },
  },
  // Rear naked choke: they're sat up off their back, and from behind an arm snakes round the neck and squeezes.
  "rear_naked_choke:top": {
    attacker: { x: 10, y: -4, rot: -22, flip: true, behind: true, pose: { leadUpper: -120, leadFore: -120, rearUpper: -80, rearFore: -150, leadLeg: -40, rearLeg: 30 }, crank: { rot: -4, y: 1 } },
    victim: { x: 16, y: 14, rot: -76, pose: { leadLeg: -85, rearLeg: -75, leadUpper: -150, leadFore: -40, rearUpper: -130, rearFore: -60 } },
  },
  // Triangle: legs locked round their head and one arm, pulling the head down onto the hips.
  "triangle_choke:bottom": {
    attacker: { x: 0, y: 0, rot: 0, pose: { leadLeg: -160, rearLeg: -135, leadUpper: -110, leadFore: -40, rearUpper: -95, rearFore: -50 }, crank: { rot: 0, y: -2 } },
    victim: { x: -2, y: 4, rot: 40, behind: true, pose: { leadUpper: -20, leadFore: -40, rearUpper: 40, rearFore: -30 } },
  },
  // Guillotine: their head tucked under the arm, bent over, and pulled up as they arch back.
  "guillotine:clinch": {
    attacker: { x: -2, y: 0, rot: -14, pose: { leadUpper: -105, leadFore: -125, rearUpper: -75, rearFore: -135 }, crank: { rot: -5, y: -2 } },
    victim: { x: 0, y: 0, rot: -42, pose: { leadUpper: -40, leadFore: -40, rearUpper: 20, rearFore: -40, rearLeg: 20 } },
  },
};

/** When `id`'s struggle in the submission that caught them this turn is over. */
function subHoldEnd(fx: AttackFx[], id: FighterId): number {
  const held = fx.filter((a) => a.grapple === "sub" && a.fighter !== id && (a.cls === "hit" || a.cls === "crit")).pop();
  return held ? held.delayMs + 820 : 0;
}

/** When two clashing fighters meet in the middle, after the clash starts. */
const CLASH_HIT_MS = 200;

/**
 * Going down and getting up in the turn replay, for a fighter whose `downed` changed during it: `rose` if they beat
 * the count (Stand Up happens with the moves, before any strike), and `fellAt` (ms into the replay) if a strike put
 * them down. The board draws them as the turn left them, so these play from how they started.
 */
function downMoments(events: GameEvent[], id: FighterId): { rose: boolean; fellAt: number | null } {
  let attacks = 0;
  let rose = false;
  let fellAt: number | null = null;
  for (const e of events) {
    if (e.type === "attackLanded" || e.type === "attackBlocked" || e.type === "attackParried" || e.type === "attackWhiff" || e.type === "attackCancelled") attacks++;
    else if (e.type === "standUp" && e.fighter === id) rose = true;
    // Knocked down by the strike just before it: they drop as it lands.
    else if (e.type === "areaBroken" && e.knockdown && e.fighter === id && attacks > 0) fellAt = MOVE_MS + (attacks - 1) * ATTACK_GAP_MS + 120;
  }
  return { rose, fellAt };
}

const RISE_MS = 420;
const FALL_MS = 340;

/**
 * Tips a fighter from their lean at the start of the replay to the one the turn left them in: back up off the canvas
 * as they stand, and over again when they're knocked down. `lying` / `upright` are the screen rotations, relative to
 * how they're drawn, that show them flat on their back or on their feet.
 */
function DownReplay({ rose, fellAt, lying, upright, runKey, children }: { rose: boolean; fellAt: number | null; lying: number; upright: number; runKey: number; children: ReactNode }) {
  const ref = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    if (!ref.current || reducedMotion() || (!rose && fellAt === null)) return;
    const rot = (deg: number) => `rotate(${deg}deg)`;
    const total = (fellAt ?? RISE_MS) + (fellAt === null ? 0 : FALL_MS);
    const at = (ms: number) => Math.min(1, ms / total);
    // Up: from flat to where they're drawn (on their feet), or to `upright` when they end the turn down again.
    const up = fellAt === null ? 0 : upright;
    const frames: Keyframe[] = rose
      ? [{ transform: rot(fellAt === null ? lying : 0), offset: 0, easing: "ease-out" }, { transform: rot(up), offset: at(RISE_MS) }]
      : [{ transform: rot(upright), offset: 0 }];
    if (fellAt !== null) frames.push({ transform: rot(up), offset: at(fellAt), easing: "ease-in" }, { transform: rot(0), offset: 1 });
    const anim = ref.current.animate(frames, { duration: total, fill: "backwards" });
    return () => anim.cancel();
  }, [runKey]);
  return <g ref={ref} className="down-replay">{children}</g>;
}

/**
 * The victim's side of a defended attack. A block: the guard snaps up just before impact and they're jolted back
 * into it. A counter: the timed guard meets it, then they fire back. A slip: they sway out of the way. Lying down
 * there's no stepping back, so no lunge.
 */
function defenseSwings(defended: AttackFx[], lying: boolean, phase: GameState["phase"]): Swing[] {
  return defended.flatMap((a): Swing[] => {
    if (a.defense === "slip") return [{ pose: { ...GUARD_POSES.slip, lunge: -9 }, delayMs: a.delayMs - 60, ms: 480 }];
    const own = a.defense === "counter" && a.counterCard ? COUNTER_MOVES[baseId(a.counterCard)] : undefined;
    if (own) {
      // A heavy counter: its own way of meeting it, a beat held, then the shot back, harder and further in.
      const out: Swing[] = [{ pose: { ...own.meet, lunge: lying ? 0 : -3 }, delayMs: a.delayMs - 90, ms: 460 }];
      if (a.counterLabel) out.push({ pose: { ...strikePose(own.counter), lunge: lying ? 0 : (strikePose(own.counter).lunge ?? 0) + 3 }, delayMs: a.delayMs + 180 });
      return out;
    }
    const kind = guardFor(getCard(a.card) as AttackCard);
    if (!kind) return [];
    const guard = GUARD_POSES[kind];
    if (a.defense === "block") return [{ pose: { ...guard, lunge: lying ? 0 : -5 }, delayMs: a.delayMs - 80, ms: 600 }];
    // A sprawl drives the hips down onto the shooter rather than giving ground.
    const out: Swing[] = [{ pose: { ...guard, lunge: lying ? 0 : kind === "sprawl" ? 4 : -2 }, delayMs: a.delayMs - 80, ms: 440 }];
    if (a.counterLabel) out.push({ pose: strikePose(phase === "ground" ? "gnp" : phase === "clinch" ? "clinch_punch" : "cross"), delayMs: a.delayMs + 160 });
    return out;
  });
}

/** Taking a clean shot: the guard's knocked open and they're rocked back on their heels, harder for a crit. */
function reelSwings(hits: AttackFx[], lying: boolean): Swing[] {
  return hits.map((a) => {
    const crit = a.cls === "crit";
    return { pose: { ...REEL, lunge: lying ? 0 : crit ? -8 : -4, tilt: lying ? 0 : crit ? -16 : -9 }, delayMs: a.delayMs + 90, ms: crit ? 560 : 420 };
  });
}

/** Who's where in a tie-up or on the mat. */
type Position = { phase: GameState["phase"]; top: FighterId | null; mount: boolean };

/**
 * A change of position this turn that isn't a takedown (those animate as slams): a sweep, a pass, taking or losing
 * mount, getting up, tying up, breaking off. `from` is where they were, with `downed` for a fighter who was flat on the
 * canvas (punched on down there), and the change plays `at` ms into the replay over `ms`: with the attack that made it,
 * or with the moves for a movement card.
 */
function positionShift(state: GameState, events: GameEvent[], fx: AttackFx[]): { from: Position; downed: FighterId | null; at: number; ms: number } | null {
  if (fx.some((a) => a.slam)) return null;
  const phased = events.find((e) => e.type === "phaseChange");
  const moved = events.find((e) => e.type === "positionChange");
  const now: Position = { phase: state.phase, top: state.top, mount: state.mount };
  let from: Position;
  let downed: FighterId | null = null;
  if (phased?.type === "phaseChange") {
    if (!phased.was || phased.reason === "round") return null;
    from = phased.was;
    // Followed down onto the canvas: they were already flat on their back.
    if (phased.reason === "knockdown" && state.top !== null) downed = opponentOf(state.top);
  } else if (moved?.type === "positionChange") {
    from = moved.reason === "mount" ? { ...now, mount: false } : moved.reason === "escape" ? { ...now, mount: true } : moved.reason === "pass" ? { ...now, top: opponentOf(moved.top), mount: false } : now;
  } else return null;
  const landed = fx.filter((a) => a.cls === "hit" || a.cls === "crit");
  const cause =
    phased?.type === "phaseChange" && phased.reason === "knockdown"
      ? landed[landed.length - 1]
      : landed.find((a) => a.grapple === "tie" || a.grapple === "sweep") ?? fx.find((a) => a.cls !== "cancel" && (getCard(a.card) as AttackCard).breaksClinch);
  if (cause) return { from, downed, at: cause.delayMs + (cause.grapple === "sweep" ? 120 : 220), ms: cause.grapple === "sweep" ? 520 : 420 };
  return { from, downed, at: 40, ms: state.phase === "standing" ? STAND_UP_MS : 440 };
}

/** How far forward the top fighter leans over them in mount, and how far down onto them each top position sits. */
const MOUNT_LEAN = 8;
const MOUNT_LOWER = 15;
const GUARD_LOWER = 7;

/**
 * How a fighter holds themselves in a position: flat on their back underneath (or knocked down), kneeling over them in
 * guard, sat on their chest in mount, tied up in the clinch, or squared up.
 */
function stanceAt(id: FighterId, at: Position, downed: boolean): { lean: number; pose: Pose; lower: number } {
  const onTop = at.phase === "ground" && at.top === id;
  if (downed || (at.phase === "ground" && !onTop)) return { lean: -84, pose: at.phase === "ground" && !downed ? (at.mount ? MOUNTED_POSE : BOTTOM_GUARD_POSE) : KNOCKED_DOWN, lower: 0 };
  if (onTop) return at.mount ? { lean: MOUNT_LEAN, pose: MOUNT_POSE, lower: MOUNT_LOWER } : { lean: 22, pose: TOP_GUARD_POSE, lower: GUARD_LOWER };
  if (at.phase === "clinch") return at.top === id ? { lean: 10, pose: COLLAR_TIE_POSE, lower: 0 } : { lean: 6, pose: UNDERHOOK_POSE, lower: 0 };
  return { lean: 0, pose: GUARD, lower: 0 };
}

/** Corners of the hexagonal cage around a board of `radius`, on the (untilted) floor, clockwise from +x. */
function cageCorners(radius: number): { x: number; y: number }[] {
  // Clear the ring's outermost hex points (1.5 * radius + 1 sizes out, across a flat side) with a little room.
  const apothem = (1.5 * radius + 1) * SIZE + 10;
  const r = apothem / Math.cos(Math.PI / 6);
  return Array.from({ length: 6 }, (_, i) => ({ x: r * Math.cos((Math.PI / 3) * i), y: r * Math.sin((Math.PI / 3) * i) }));
}

/**
 * Corners of a square ring or wrestling mat around a board of `radius`, clockwise from the front right: wide enough
 * for the board's outermost hexes left and right (their points) and front and back (their flat sides).
 */
function squareCorners(radius: number): { x: number; y: number }[] {
  const across = (Math.sqrt(3) * radius + Math.sqrt(3) / 2) * SIZE;
  const deep = (1.5 * radius + 1) * SIZE;
  const hw = Math.max(across, deep) + 10;
  return [{ x: hw, y: hw }, { x: -hw, y: hw }, { x: -hw, y: -hw }, { x: hw, y: -hw }];
}

const pts = (ps: { x: number; y: number }[]) => ps.map((q) => `${q.x},${q.y}`).join(" ");

/** One side of the fence, from corner i to i + 1, standing on the tilted floor. */
function FencePanel({ a, b }: { a: { x: number; y: number }; b: { x: number; y: number } }) {
  const [ax, ay, bx, by] = [a.x, a.y * TILT, b.x, b.y * TILT];
  const panel = [{ x: ax, y: ay }, { x: bx, y: by }, { x: bx, y: by - FENCE_H }, { x: ax, y: ay - FENCE_H }];
  return (
    <g>
      <polygon className="fence-mesh" points={pts(panel)} />
      <line className="fence-rail" x1={ax} y1={ay - FENCE_H} x2={bx} y2={by - FENCE_H} />
      <line className="fence-rail low" x1={ax} y1={ay - 2} x2={bx} y2={by - 2} />
    </g>
  );
}

function FencePost({ at }: { at: { x: number; y: number } }) {
  const y = at.y * TILT;
  return (
    <g>
      <rect className="fence-post" x={at.x - 3} y={y - FENCE_H - 4} width={6} height={FENCE_H + 6} rx={1.5} />
      <rect className="fence-pad" x={at.x - 4.5} y={y - FENCE_H - 6} width={9} height={12} rx={2} />
    </g>
  );
}

/** One side of the ring: three ropes between the posts. */
function RopeSide({ a, b }: { a: { x: number; y: number }; b: { x: number; y: number } }) {
  const [ax, ay, bx, by] = [a.x, a.y * TILT, b.x, b.y * TILT];
  return (
    <g>
      {ROPES.map((h) => (
        <line key={h} className="ring-rope" x1={ax} y1={ay - h} x2={bx} y2={by - h} />
      ))}
    </g>
  );
}

/** A ring post, with its turnbuckle pads in the corner's colour: blue, red, or white for the neutral corners. */
function RingPost({ at, corner }: { at: { x: number; y: number }; corner: "blue" | "red" | "neutral" }) {
  const y = at.y * TILT;
  return (
    <g>
      <rect className="ring-post" x={at.x - 2.5} y={y - RING_POST_H} width={5} height={RING_POST_H} rx={1} />
      <rect className={`ring-pad ${corner}`} x={at.x - 4} y={y - RING_POST_H + 2} width={8} height={RING_POST_H - 6} rx={2} />
    </g>
  );
}
/** Blue's corner is the back left (where they start), red's the front right. */
const ringCorner = (i: number) => (i === 2 ? "blue" : i === 0 ? "red" : "neutral");

type Pt = { x: number; y: number };

/** How far the door swings open, past square to the fence. */
const DOOR_OPEN_DEG = 100;

/**
 * The cage door, in the front-left side of the fence (corners 2 to 3). It's hinged at its front end and swings
 * outward. Also the walkers' waypoints through it and where the referee stands to open it. All on the floor, untilted.
 */
function cageDoor(corners: Pt[], side: number) {
  const [a, b] = [corners[side], corners[side + 1]];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const along = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const m = Math.hypot(a.x + b.x, a.y + b.y);
  const out = { x: (a.x + b.x) / m, y: (a.y + b.y) / m };
  const width = len * 0.4;
  const hinge = { x: a.x + along.x * len * 0.3, y: a.y + along.y * len * 0.3 };
  /** `d` along the fence from the hinge toward the far jamb, `o` out of the cage. */
  const at = (d: number, o: number) => ({ x: hinge.x + along.x * d + out.x * o, y: hinge.y + along.y * d + out.y * o });
  return {
    hinge,
    jamb: at(width, 0),
    width,
    angle: Math.atan2(along.y, along.x),
    outside: at(width / 2, 28),
    doorway: at(width / 2, 0),
    inside: at(width / 2, -26),
    referee: at(-6, -16),
  };
}

/** How far along `path` each waypoint is, from 0 to 1, walking it at an even pace. */
function pathOffsets(path: Pt[]): number[] {
  const lens = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y));
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  const offs = [0];
  lens.forEach((l) => offs.push(offs[offs.length - 1] + l / total));
  offs[offs.length - 1] = 1;
  return offs;
}

const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Walks its children along `path` (floor points) at an even pace, ending at its last point, which is where the parent
 * has put them. They face the way they're walking, then turn to `facing` on arrival. `through` splits the walk at a
 * waypoint and shows only the part before or after it, so a walker can be drawn in front of the fence while outside
 * the cage and behind it once in. They're hidden until they set off, unless `waitShown` (standing at the start in
 * view). `onPhase` hears when they set off and when they get there. `spans` (waypoint index pairs) is `through` for a
 * route that goes in and back out: shown only along those stretches. `overlay` rides along without turning (a sign
 * they're holding, which mustn't read backwards).
 */
function Walk({ path, delayMs, durMs = WALK_MS, facing, through, spans, overlay, waitShown, runKey, onPhase, children }: {
  path: Pt[];
  delayMs: number;
  durMs?: number;
  facing: 1 | -1;
  through?: { at: number; show: "before" | "after" };
  spans?: [number, number][];
  overlay?: ReactNode;
  waitShown?: boolean;
  runKey: number;
  onPhase?: (phase: "walking" | "done") => void;
  children: ReactNode;
}) {
  const move = useRef<SVGGElement>(null);
  const turn = useRef<SVGGElement>(null);
  const [phase, setPhase] = useState<"waiting" | "walking" | "done">("waiting");
  useLayoutEffect(() => {
    setPhase("waiting");
    const offs = pathOffsets(path);
    const end = path[path.length - 1];
    const timing = { duration: durMs, delay: delayMs, fill: "both" as const };
    const last = path.length - 2;
    const steps = path.map((p, i) => ({
      transform: `translate(${p.x - end.x}px, ${(p.y - end.y) * TILT}px)`,
      offset: offs[i],
      easing: i === 0 ? "ease-in" : i === last ? "ease-out" : "linear",
    }));
    const anims = [move.current!.animate(steps, timing)];
    const turns: Keyframe[] = [];
    let s = 1;
    path.slice(1).forEach((p, i) => {
      const dx = p.x - path[i].x;
      if (Math.abs(dx) > 2) s = Math.sign(dx) === facing ? 1 : -1;
      turns.push({ transform: `scaleX(${s})`, offset: offs[i] }, { transform: `scaleX(${s})`, offset: offs[i + 1] });
    });
    turns.push({ transform: "scaleX(1)", offset: 1 });
    anims.push(turn.current!.animate(turns, timing));
    // Out of sight until they set off (the base style hides them), then shown for their part of the walk.
    if (spans) {
      const frames: Keyframe[] = [{ opacity: 0, offset: 0 }];
      for (const [from, to] of spans) {
        frames.push({ opacity: 0, offset: offs[from] }, { opacity: 1, offset: offs[from] }, { opacity: 1, offset: offs[to] });
        if (to < path.length - 1) frames.push({ opacity: 0, offset: offs[to] });
      }
      frames.push({ opacity: frames[frames.length - 1].opacity, offset: 1 });
      anims.push(move.current!.animate(frames, { ...timing, fill: "forwards" }));
    } else {
      const [a, b] = through ? (through.show === "before" ? [1, 0] : [0, 1]) : [1, 1];
      const o = through ? offs[through.at] : 0;
      anims.push(move.current!.animate([{ opacity: a }, { opacity: a, offset: o }, { opacity: b, offset: o }, { opacity: b }], { ...timing, fill: "forwards" }));
    }
    const to = (p: "walking" | "done") => () => {
      setPhase(p);
      onPhase?.(p);
    };
    const timers = [window.setTimeout(to("walking"), delayMs), window.setTimeout(to("done"), delayMs + durMs)];
    return () => {
      anims.forEach((a) => a.cancel());
      timers.forEach(clearTimeout);
    };
  }, [runKey]);
  // Once there, the base style matches where the animations left them.
  const endsShown = spans ? spans.some(([, to]) => to === path.length - 1) : through?.show !== "before";
  const shown = phase === "done" ? endsShown : phase === "waiting" && !!waitShown;
  return (
    <g ref={move} className={`stage ${phase === "walking" ? "walking" : ""}`} style={{ opacity: shown ? 1 : 0 }}>
      <g ref={turn} className="turn">{children}</g>
      {overlay}
    </g>
  );
}

/** How the door moves through a scene: whether it starts open, and when (ms in) it swings open and swings shut. */
type DoorMoves = { startOpen?: boolean; openAt?: number; closeAt?: number };

/** The door's swinging half, moving through the scene `runKey` as `moves` says; shut with no scene. */
function CageDoor({ door, moves, runKey }: { door: ReturnType<typeof cageDoor>; moves: DoorMoves; runKey: number | null }) {
  const base = runKey !== null && moves.startOpen ? 1 : 0;
  const [open, setOpen] = useState(base);
  useEffect(() => {
    setOpen(base);
    if (runKey === null) return;
    const start = performance.now();
    const swing = (from: number | undefined, now: number) => {
      if (from === undefined) return 0;
      const t = Math.min(1, Math.max(0, (now - start - from) / DOOR_SWING_MS));
      return t * t * (3 - 2 * t);
    };
    const until = Math.max(moves.openAt ?? 0, moves.closeAt ?? 0) + DOOR_SWING_MS;
    let raf = 0;
    const tick = (now: number) => {
      setOpen(base + swing(moves.openAt, now) - swing(moves.closeAt, now));
      if (now - start < until) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [runKey]);
  const angle = door.angle - (open * DOOR_OPEN_DEG * Math.PI) / 180;
  const end = { x: door.hinge.x + door.width * Math.cos(angle), y: door.hinge.y + door.width * Math.sin(angle) };
  return (
    <g className="fence-front" pointerEvents="none">
      <FencePanel a={door.hinge} b={end} />
      <FencePost at={door.hinge} />
    </g>
  );
}

export function Board({ state, playerId, logo, clickable, clickableRole, attackPreview, lockedArc, plannedMoves, onHexClick, effects, scene, flags, announcing, announcerLine }: Props) {
  const [hover, setHover] = useState<Hex | null>(null);
  const radius = state.config.boardRadius;
  const board = generateBoard(radius);
  const fx = effects ? attackEffects(state, effects.events) : [];
  /** A submission finished it this turn: how the one caught in it goes out. */
  const subOut = effects ? submissionOut(effects.events) : undefined;
  const venue: Venue = venueOf(state.config.ruleset);
  // The cage is a hexagon; the ring and the wrestling mat are square.
  const corners = venue === "cage" ? cageCorners(radius) : squareCorners(radius);
  const n = corners.length;
  const cageR = corners[0].x;
  const backY = Math.min(...corners.map((c) => c.y)) * TILT;
  const top = Math.min(backY - FENCE_H - 10, -1.5 * radius * SIZE * TILT - FIGURE_HEIGHT - 16);
  const bottom = Math.max(...corners.map((c) => c.y)) * TILT + SLAB + 4;
  const viewBox = `${-cageR - 8} ${top} ${2 * cageR + 16} ${bottom - top}`;
  // Fence sides whose middle is behind the centre are drawn before the fighters; the rest in front of them.
  const sides = corners.map((a, i) => ({ a, b: corners[(i + 1) % n], back: a.y + corners[(i + 1) % n].y < 0 }));
  // The way in: the cage door in its front-left side, or through the ropes (or onto the mat) on the left.
  const doorSide = venue === "cage" ? 2 : 1;
  const door = cageDoor(corners, doorSide);
  const motion = !reducedMotion();
  // Walkouts: the referee opens the door, and each fighter comes out of the tunnel, through it, to their corner.
  const walkout = scene?.kind === "walkout" && motion ? scene : null;
  /**
   * A way into the cage: `from` (the approach), up to the door, through it and on to `to`, with the index of the
   * doorway in it. Leaving is the same the other way.
   */
  type Route = { path: Pt[]; doorway: number };
  const route = (from: Pt[], to: Pt): Route => ({ path: [...from, door.outside, door.doorway, door.inside, to], doorway: from.length + 1 });
  /** The tunnel's far end, off in the stands. */
  const tunnel: Pt[] = [{ x: cageR * TUNNEL.mouth * Math.cos(TUNNEL.angle), y: cageR * TUNNEL.mouth * Math.sin(TUNNEL.angle) }];
  /** From just outside the cage at a corner, round the outside of the fence the shorter way, to the door. */
  const aroundFrom = (toward: Pt): Pt[] => {
    const out = cageR * 1.13;
    const start = Math.atan2(toward.y, toward.x);
    let delta = TUNNEL.angle - start;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta <= -Math.PI) delta += 2 * Math.PI;
    // Round the outside of each corner on the way (a square's corners stick out further than a hexagon's).
    const via = corners
      .map((c) => ({ a: Math.atan2(c.y, c.x), r: Math.max(out, Math.hypot(c.x, c.y) * 1.1) }))
      .map(({ a, r }) => ({ a, r, d: ((((a - start) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI }))
      .filter(({ d }) => (delta > 0 ? d > 0.05 && d < delta - 0.05 : d < -0.05 && d > delta + 0.05))
      .sort((p, q) => Math.abs(p.d) - Math.abs(q.d))
      .map(({ a, r }) => ({ x: r * Math.cos(a), y: r * Math.sin(a) }));
    return [{ x: out * Math.cos(start), y: out * Math.sin(start) }, ...via];
  };
  const walkRoute = (f: FighterState): Route => route(tunnel, hexToPixel(f.hex, SIZE));
  const walkDelay = (f: FighterState) => (f.id === 0 ? BLUE_WALK_AT_MS : RED_WALK_AT_MS);
  // He shuts it behind the red corner.
  const redRoute = walkRoute(state.fighters[1]);
  const redThrough = RED_WALK_AT_MS + WALK_MS * pathOffsets(redRoute.path)[redRoute.doorway];
  // The announcer's way out, when he's done: from his spot at the back, through the door and up the tunnel.
  const ANNOUNCER_Y = -SIZE * 1.6;
  const exitRoute = (() => {
    const r = route(tunnel, { x: 0, y: ANNOUNCER_Y });
    return { path: [...r.path].reverse(), doorway: r.path.length - 1 - r.doorway };
  })();
  const exitOffs = pathOffsets(exitRoute.path);
  /** Where the announcer's walk out has him just through the door. */
  const exitThrough = ANNOUNCER_EXIT_MS * exitOffs[exitRoute.doorway + 1];
  // The referee holds it for the announcer once both fighters are in, then shuts it behind him.
  const doorCloseAt = Math.min(Math.max(redThrough + 400, ANNOUNCER_LEAVE_AT_MS + exitThrough + 150), WALKOUT_MS - DOOR_SWING_MS - 100);

  // Between rounds each corner's team (two coaches and a cutman) comes in through the door, blue and red taking turns,
  // and files back out when the next round starts; the door stays open in between.
  const teamIn = scene?.kind === "corner" ? scene : null;
  // The decision: both fighters at the front of the cage (clear of the scorecards over the back), the referee between.
  const decision = scene?.kind === "decision" ? scene : null;
  const DECISION_Y = SIZE * 2.8;
  const decisionAt = (id: FighterId) => ({ x: (id === 0 ? -1 : 1) * DECISION_GAP, y: DECISION_Y * TILT });
  const teamOut = scene?.kind === "roundStart" && motion ? scene : null;
  const team = ([0, 1] as FighterId[]).flatMap((id) => {
    const f = hexToPixel(startHexes(state.config)[id], SIZE);
    const d = Math.hypot(f.x, f.y) || 1;
    const u = { x: -f.x / d, y: -f.y / d };
    const p = { x: -u.y, y: u.x };
    // The coaches either side of their fighter; the cutman just past them on the far side from us, so he doesn't
    // cover them.
    const back = u.y < 0 ? u : { x: -u.x, y: -u.y };
    const spots = [
      { x: f.x + p.x * 46, y: f.y + p.y * 46 },
      { x: f.x - p.x * 46, y: f.y - p.y * 46 },
      { x: f.x + back.x * 20, y: f.y + back.y * 20 },
    ];
    return spots.map((spot, i) => {
      const order = i * 2 + id;
      return {
        id,
        i,
        key: `team-${id}-${i}`,
        spot,
        // The coaches come round from their own corner; the cutman, like the fighters, from the tunnel.
        route: route(i === TEAM_SIZE - 1 ? tunnel : aroundFrom(f), spot),
        order,
        facing: (f.x - spot.x >= 0 ? 1 : -1) as 1 | -1,
        // A gym's coaches wear its colours and logo; the cutman keeps his own shirt.
        sprites: i === TEAM_SIZE - 1 ? coachSprites(TEAM_LOOKS[id][i], CUTMAN_SHIRT) : coachSprites(TEAM_LOOKS[id][i], CORNER_COLORS[id], state.fighters[id].look.brand),
        inDelay: TEAM_IN_AT_MS + order * TEAM_GAP_MS,
        outDelay: order * TEAM_OUT_GAP_MS,
      };
    });
  });
  const lastOut = Math.max(...team.map((t) => t.outDelay + TEAM_WALK_MS * (1 - pathOffsets(t.route.path)[t.route.doorway])));
  const teamCloseAt = Math.min(lastOut + 250, ROUND_START_MS - DOOR_SWING_MS);
  /** Who's on the move right now, so they're drawn at the door's depth rather than their spot's. */
  const [walkPhase, setWalkPhase] = useState<Record<string, "walking" | "done">>({});
  const sceneDoor: DoorMoves | null = walkout
    ? { openAt: DOOR_OPEN_AT_MS, closeAt: doorCloseAt }
    : teamIn && motion
      ? { openAt: CORNER_DOOR_OPEN_AT_MS }
      : teamOut
        ? { startOpen: true, closeAt: teamCloseAt }
        : null;
  /** The referee minds the door for the walkouts and the corners. */
  const refAtDoor = sceneDoor !== null;

  // Done with the walkouts (both fighters in) or the decision (the cards read), the announcer walks out. After the
  // decision the door swings open as he gets to it and shuts behind him; at the walkouts the referee's holding it.
  const reading = scene?.kind === "decision" && announcerLine ? announcerLine : null;
  const [exit, setExit] = useState<{ key: number; done: boolean } | null>(null);
  const speaking = !!reading || (scene?.kind === "walkout" && !!announcing);
  const wasSpeaking = useRef(false);
  useEffect(() => {
    const staged = scene?.kind === "decision" || scene?.kind === "walkout";
    if (speaking) wasSpeaking.current = true;
    else if (wasSpeaking.current && staged && motion) {
      wasSpeaking.current = false;
      setExit({ key: scene!.key, done: false });
    }
    if (!staged) {
      wasSpeaking.current = false;
      setExit(null);
    }
  }, [speaking, scene?.kind, scene?.key]);
  const exiting = exit && !exit.done ? exit : null;
  const doorMoves: DoorMoves | null =
    sceneDoor ??
    (exiting
      ? {
          openAt: Math.max(0, ANNOUNCER_EXIT_MS * exitOffs[exitRoute.doorway - 1] - DOOR_SWING_MS),
          closeAt: ANNOUNCER_EXIT_MS * exitOffs[exitRoute.doorway + 1] + 150,
        }
      : null);
  const doorRunKey = sceneDoor ? scene!.key : exiting ? 1000 + exiting.key : null;

  // Arc preview: the anchor actually chosen, otherwise the hovered clickable anchor.
  let arc: Hex[] = [];
  if (attackPreview) {
    const anchor = attackPreview.anchor ?? (hover && clickableRole === "anchor" && clickable.some((h) => hexEquals(h, hover)) ? hover : null);
    if (anchor) {
      // A committed anchor carries its sweep; a hovered one previews the natural direction for that side.
      const o = attackPreview.origin;
      const sweep = attackPreview.anchor ? attackPreview.sweep : naturalSweeps(o, state.fighters[opponentOf(playerId)].hex, anchor)[0];
      arc = attackArc(o, anchor, attackPreview.width, sweep, attackPreview.range).filter((h) => onBoard(h, radius));
    }
  }

  // Highlighted hexes: the arc being aimed plus any locked-in one. The strike arrow follows the aimed arc only.
  const shownArc = lockedArc ? [...arc, ...lockedArc.filter((h) => onBoard(h, radius) && !arc.some((a) => hexEquals(a, h)))] : arc;
  const screen = (h: Hex) => {
    const { x, y } = hexToPixel(h, SIZE);
    return { x, y: y * TILT };
  };
  const moveStyle = (x: number, y: number, ms = MOVE_MS) => ({ transform: `translate(${x}px, ${y}px)`, transition: `transform ${ms}ms ease-in-out` });
  // The winner goes up on the side of the cage (or the ropes) nearest them; on a mat there's nothing to climb.
  const climbAt = scene?.kind === "celebrate"
    ? venue === "mat" ? screen(state.fighters[scene.winner].hex) : { x: Math.sign(screen(state.fighters[scene.winner].hex).x || 1) * cageR * 0.94, y: 0 }
    : null;
  /** Which way a fighter faces, from where the two of them stand. */
  /**
   * On the feet, a strike steps in as far as it takes for the fist or foot to land on them (their face and guard stand
   * about TARGET_DEPTH out from their middle), never past them. A whiff from out of range doesn't chase them across the
   * cage: it's thrown at the empty air it was aimed at, with just the strike's own step, turning round for it if that's
   * behind them.
   */
  const stepIn = (f: FighterState, a: AttackFx): Swing => {
    const pose = strikePose(a.card);
    const swing = { pose, delayMs: a.delayMs - 90, ms: 520, windup: STRIKE_WINDUP };
    if (state.phase !== "standing" || f.downed) return swing;
    // Kicked back this turn: they were still in range when it landed.
    const pushed = effects?.events.find((e) => e.type === "knockback" && e.fighter === opponentOf(f.id) && e.to);
    const them = pushed?.type === "knockback" ? pushed.from : state.fighters[opponentOf(f.id)].hex;
    const dx = (screen(them).x - screen(f.hex).x) / SPRITE_PX;
    const gap = Math.abs(dx);
    const room = Math.max(0, gap - MIN_GAP);
    if (a.cls === "whiff" && a.arc.length) {
      const aimX = a.arc.reduce((sum, h) => sum + screen(h).x, 0) / a.arc.length;
      const aim = (aimX - screen(f.hex).x) / SPRITE_PX;
      const behind = Math.abs(aim) > SIZE / 2 && Math.sign(aim) !== facingOf(f);
      return { ...swing, pose: { ...pose, lunge: behind ? pose.lunge ?? 0 : Math.min(pose.lunge ?? 0, room) }, about: behind || undefined };
    }
    return { ...swing, pose: { ...pose, lunge: Math.min(Math.max(pose.lunge ?? 0, gap - TARGET_DEPTH - strikeReach(pose).x), room) } };
  };
  const facingOf = (f: FighterState): 1 | -1 => {
    const dx = hexToPixel(state.fighters[opponentOf(f.id)].hex, SIZE).x - hexToPixel(f.hex, SIZE).x;
    return Math.abs(dx) > 1 ? (dx > 0 ? 1 : -1) : f.id === 0 ? 1 : -1;
  };
  // On the ground the top fighter is drawn on the bottom one, who's been driven over onto their back, head away from
  // where the top fighter came from: in guard the top kneels between their legs, in mount sits up on their chest.
  const groundTop = state.phase === "ground" && state.top !== null && !scene ? state.fighters[state.top] : null;
  // The pile is centred between their two hexes, so a sweep or a reversal turns it over where it lies.
  const groundSpot = (() => {
    if (!groundTop) return null;
    const bottom = state.fighters[opponentOf(groundTop.id)];
    const [a, b] = [screen(bottom.hex), screen(groundTop.hex)];
    const facing = facingOf(bottom);
    const feet = { x: (a.x + b.x) / 2 + facing * PILE_SHIFT, y: (a.y + b.y) / 2 };
    return { bottom: feet, x: feet.x - facing * (state.mount ? MOUNT_OFFSET : GUARD_OFFSET), y: feet.y + 0.5, facing: -facing as 1 | -1 };
  })();
  // In the clinch they're tied up chest to chest: each drawn in from their hex toward the other, the one in control
  // drawn in front with their arms round the other's head.
  const clinchPull = (f: FighterState) => {
    if (state.phase !== "clinch" || scene) return 0;
    const gap = Math.abs(screen(state.fighters[opponentOf(f.id)].hex).x - screen(f.hex).x);
    return facingOf(f) * Math.max(0, (gap - CLINCH_GAP) / 2);
  };
  // A takedown or trip that landed this turn: the top fighter settles onto them after the slam, not before.
  // A scene (the finish, the decision) restages the fighters: the turn's swings, slams and falls are over by then
  // and mustn't play again on the restaged figures (a knocked-out fighter throwing their punch from the canvas).
  const replayFx = scene ? [] : fx;
  const slamFx = replayFx.find((a) => a.slam);
  // A finish: the loser's left lying where they fell, and the referee goes down on a knee in front of them.
  const celebrate = scene?.kind === "celebrate" ? scene : null;
  /** Where a finished fighter's head is, relative to their feet, lying the way the finish left them. */
  const finishedHead = (f: FighterState) => {
    const lean = -84;
    const r = FIGURE_HEIGHT * 0.8;
    return { x: facingOf(f) * r * Math.sin((lean * Math.PI) / 180), y: -r * Math.cos((lean * Math.PI) / 180) };
  };
  const kneel = celebrate && (() => {
    const loser = state.fighters[opponentOf(celebrate.winner)];
    const at = screen(loser.hex);
    const head = finishedHead(loser);
    // Down beside them at their feet end, just behind (so their face stays in view), facing up the body.
    const x = at.x - head.x * 0.45;
    return { x, y: at.y - 8, depth: hexToPixel(loser.hex, SIZE).y - 8 / TILT, facing: (head.x >= 0 ? 1 : -1) as 1 | -1 };
  })();

  // A sweep, pass, getup or the like this turn: both ease from where they were into where they are.
  const shift = effects && !scene && !decision ? positionShift(state, effects.events, fx) : null;

  /** This turn's one clean submission (both at once is a struggle, not a hold), and how `id` takes part in it. */
  const subFx = (() => {
    const subs = replayFx.filter((a) => a.grapple === "sub" && (a.cls === "hit" || a.cls === "crit"));
    return subs.length === 1 ? subs[0] : null;
  })();
  const holdFor = (id: FighterId) => {
    if (!subFx) return null;
    const by = subFx.fighter;
    const spec = SUB_HOLDS[`${baseId(subFx.card)}:${state.phase === "clinch" ? "clinch" : state.top === by ? "top" : "bottom"}`];
    if (!spec) return null;
    const role = id === by ? spec.attacker : spec.victim;
    // Along the bottom fighter, feet to head (the way the top one faces); in the clinch, toward the one caught.
    const u = state.phase === "ground" && groundSpot ? groundSpot.facing : facingOf(state.fighters[by]);
    // Held through the struggle and the tap; a finish keeps it until the scene.
    const at = subFx.delayMs - 120;
    const ms = 1500;
    const stay = state.winner === by;
    return { fx: subFx, role, u, at, ms, stay, attacking: id === by };
  };

  const fighterNode = (f: FighterState) => {
    const fx = replayFx;
    const winner = scene?.kind === "celebrate" && scene.winner === f.id;
    const onTop = groundTop?.id === f.id;
    const spot = winner ? climbAt! : decision ? decisionAt(f.id) : onTop ? groundSpot! : groundSpot ? groundSpot.bottom : screen(f.hex);
    const { x, y } = { x: spot.x + (winner || decision || onTop ? 0 : clinchPull(f)), y: spot.y };
    // Waiting on the judges, the two face each other across the referee.
    const facing: 1 | -1 = winner ? (x > 0 ? -1 : 1) : decision ? (f.id === 0 ? 1 : -1) : onTop ? groundSpot!.facing : facingOf(f);
    // Knocked out this turn: they go down with the shot that finished it, and stay down for the celebrations.
    const koed = state.winner !== null && f.health <= 0;
    const finished = (scene?.kind === "celebrate" && !winner) || (koed && !scene);
    // The winner gets up to celebrate, even off their back after a submission from the bottom.
    const lying = !decision && !winner && (f.downed || finished || (state.phase === "ground" && state.top !== f.id));
    // Knocked down: flat on their back, away from the punch. Bottom on the ground: flat, head the way they face.
    // Top in guard: kneeling, leaning over them. Mount: sat up on their chest.
    const stance = !scene && !decision && !winner ? stanceAt(f.id, { phase: state.phase, top: state.top, mount: state.mount }, f.downed) : null;
    const lean = decision || winner ? 0 : lying ? -84 : stance?.lean ?? 0;
    const seated = scene?.kind === "corner" && scene.seated;
    // A held guard shows as a stance over whatever they're otherwise doing (kneeling, mounted, flat on their back).
    // Their flag held out behind them: both of them while the cards are read, and the winner of a finish on the cage.
    const country = (decision || winner) && flags?.[f.id];
    const cape = country ? capeUrl(country) : null;
    const clinched = !scene && !decision && !winner && state.phase === "clinch";
    // Tapped and let go, they lie there nursing it; knocked or choked out, they lie there limp. Choked out in the
    // replay, they go limp in the hold once the struggling stops.
    const subbedNow = !scene && state.winner === opponentOf(f.id) ? subOut : undefined;
    const outPose = finished && celebrate ? (celebrate.out === "tapped" ? SORE : OUT_COLD) : (subbedNow === "asleep" && !holdFor(f.id)) || (koed && !scene) ? OUT_COLD : null;
    const basePose = outPose
      ? outPose
      : seated
      ? SEATED
      : winner || decision?.winner === f.id
        ? ARMS_UP
        : decision
          ? (cape ? FLAG_HOLD : AT_EASE)
          : stance?.pose;
    const pose = f.guard && !scene ? { ...(basePose ?? GUARD), ...GUARD_POSES[f.guard] } : basePose;
    const toNeutral = !!effects?.events.some((e) => e.type === "neutralCorner" && e.fighter === f.id);
    const moveMs = scene?.kind === "corner" || toNeutral ? TO_CORNER_MS : winner || decision ? TO_CAGE_MS : MOVE_MS;
    // Carried over and dumped: both go to the pile as they come down.
    // Kicked back: they're driven off the spot as the kick lands, not before.
    const shoved = effects?.events.some((e) => e.type === "knockback" && e.fighter === f.id && e.to);
    const shover = shoved ? fx.find((a) => a.fighter !== f.id && (a.cls === "hit" || a.cls === "crit") && (getCard(a.card) as AttackCard).knockback) : undefined;
    const moveDelay = slamFx ? slamFx.delayMs + (slamFx.grapple === "suplex" ? 860 : 280) : shift ? shift.at : shover ? shover.delayMs + 40 : 0;
    // Taken down this turn: both keep the stance they were in until they've hit the mat.
    const landedMs = slamFx ? landsAt(slamFx) : 0;
    // Kneeling or sat astride sits lower than standing.
    const lower = stance?.lower ?? 0;
    // Where they were before this turn's sweep, pass or getup, to ease from.
    const was = stance && shift ? stanceAt(f.id, shift.from, shift.downed === f.id) : null;
    // This turn's grapples: the attacker shoots or ties up; a slam victim goes up and comes down. Both animate from
    // standing, so they start by undoing the lean (and lowering) the fight has left them in.
    const mine = fx.filter((a) => a.fighter === f.id && a.grapple && a.cls !== "cancel");
    const slammed = fx.find((a) => a.slam && a.fighter !== f.id);
    const unlean = `${-facing * lean}deg`;
    const shot = mine.find((a) => a.grapple === "shot" || a.grapple === "trip" || a.grapple === "roll" || a.grapple === "suplex");
    const clash = mine.find((a) => a.clash);
    const grappleAnim =
      slammed
        ? { className: `grapple ${slammed.grapple === "shot" ? "slammed" : slammed.grapple === "suplex" ? "suplexed" : "tripped"}`, delay: slammed.delayMs + (slammed.grapple === "roll" ? 160 : 60) }
        : clash
          ? { className: `grapple clashing ${clash.grapple === "shot" || clash.grapple === "roll" ? "low" : ""}`, delay: clash.delayMs - 40 }
          : shot
            ? { className: `grapple ${shot.grapple === "roll" ? "rolling" : shot.grapple === "suplex" ? "suplexing" : "shooting"}`, delay: shot.delayMs - 40 }
            : null;
    const stage =
      winner
          ? { className: `climb ${venue === "mat" ? "flat" : ""}`, style: { "--delay": `${TO_CAGE_MS}ms`, "--climb-ms": `${CLIMB_MS}ms` } }
          : {
              className: seated ? "sitting" : "",
              style: {
                transform: `translate(0px, ${lower}px)`,
                transition: slamFx ? `transform 0.25s ease-out ${landedMs}ms` : shift && was && was.lower !== lower ? `transform ${shift.ms}ms ease-in-out ${shift.at}ms` : undefined,
              },
            };
    // A submission that's on: both move into its hold (see SUB_HOLDS), the one putting it on instead of just swinging.
    const subHold = holdFor(f.id);
    // Grapples get no wind-up: they shoot or reach straight in.
    const swings: Swing[] = fx.filter((a) => a.fighter === f.id && a.cls !== "cancel" && !(subHold && a === subHold.fx)).map((a) => (a.grapple ? { pose: strikePose(a.card), delayMs: a.delayMs - 90, ms: 520, windup: 0 } : stepIn(f, a)));
    swings.push(...defenseSwings(fx.filter((a) => a.fighter !== f.id && a.defense), lying, state.phase));
    swings.push(...reelSwings(fx.filter((a) => a.hitFighter === f.id && !a.defense), lying));
    // Lifted or swept: legs up and arms flung out on the way down.
    if (slammed) swings.push({ pose: slammed.grapple === "shot" || slammed.grapple === "suplex" ? LIFTED : SWEPT, delayMs: slammed.delayMs + (slammed.grapple === "trip" ? 140 : slammed.grapple === "roll" ? 260 : 200), ms: slammed.grapple === "trip" ? 520 : 640 });
    // Suplexing: arms up overhead with them at the top of the lift.
    for (const a of mine.filter((a) => a.grapple === "suplex" && (a.cls === "hit" || a.cls === "crit"))) swings.push({ pose: HOIST, delayMs: a.delayMs + 280, ms: 620 });
    // Caught in a submission: they thrash to get out of it. If it finishes them, they tap or go to sleep in it.
    const held = fx.filter((a) => a.grapple === "sub" && a.fighter !== f.id && (a.cls === "hit" || a.cls === "crit"));
    if (!subHold) for (const a of held) swings.push({ pose: STRUGGLE, delayMs: a.delayMs + 60, ms: 760 });
    const subbed = held.length > 0 ? subbedNow : undefined;
    const holdEnd = subHoldEnd(fx, f.id);
    if (subbed === "tapped") for (let i = 0; i < 4; i++) swings.push({ pose: TAP, delayMs: holdEnd + i * 230, ms: 220 });
    // Stunned: hands drop and they sway on their heels as the shot lands.
    const dazed = fx.find((a) => a.fighter === f.id && a.stunned);
    if (dazed && !lying) swings.push({ pose: DAZED, delayMs: dazed.delayMs, ms: 1100 });
    // Run into each other: knocked back off the collision.
    if (clash) swings.push({ pose: { ...REEL, lunge: 0 }, delayMs: clash.delayMs + CLASH_HIT_MS - 40, ms: 420 });

    // A shot drives all the way in to them from where they stood, and stops chest to chest.
    // A trip comes out of the clinch, where they're already chest to chest.
    // Running into each other, they each get halfway. A shot that whiffs from out of range shoots a step into the
    // empty air, not all the way across the cage to them.
    const gap = Math.abs(screen(state.fighters[opponentOf(f.id)].hex).x - screen(f.hex).x);
    const drive = clash ? Math.max(2, gap / 2 - (clash.grapple === "tie" ? 26 : 24)) : mine.some((a) => a.grapple === "trip" || a.grapple === "suplex") ? 6 : Math.min(Math.max(10, gap - 16), shot?.cls === "whiff" ? SHOT_WHIFF_PX : Infinity);
    const grappleStyle = grappleAnim && {
      "--unlean": unlean,
      "--shoot": `${-facing * lean + facing * 38}deg`,
      "--tip": `${(-facing * lean) / 2}deg`,
      "--lift": `${-facing * lean * 0.2}deg`,
      "--lunge-x": `${facing * drive}px`,
      "--carry-x": `${facing * 10}px`,
      "--roll": `${facing * 360}deg`,
      "--rise": `${-lower}px`,
      "--f": facing,
      animationDelay: `${grappleAnim.delay}ms`,
    };
    const shakes = fx.filter((a) => a.hitFighter === f.id);
    // Beat the count and got up, or knocked down, this turn (standing): up off the canvas, and over again.
    const down = effects && state.phase === "standing" && !scene ? downMoments(effects.events, f.id) : null;
    // Out on their feet: the last shot to reach them drops them.
    const finisher = koed && !f.downed ? fx.filter((a) => a.hitFighter === f.id || (a.slam && a.fighter !== f.id)).pop() : undefined;
    // Traded at the same speed, their own shot still lands: they drop once it has, not before (and then throw it from the canvas).
    const ownLast = fx.filter((a) => a.fighter === f.id && a.cls !== "cancel").pop();
    if (down && finisher) down.fellAt = Math.max(finisher.delayMs + 120, ownLast ? ownLast.delayMs + 260 : 0);
    const fell = f.downed || !!finisher;
    const downFx = down && ((down.rose && !fell) || (down.fellAt !== null && fell)) ? { rose: down.rose, fellAt: fell ? down.fellAt : null } : null;
    // Knocked down, taken down, swept or tied up this turn: the label waits until they're there.
    const labelAt = scene ? null : downFx?.fellAt != null ? downFx.fellAt + FALL_MS : slamFx ? landsAt(slamFx) : shift ? shift.at + shift.ms : null;
    // Lying, the position label goes under them (the top fighter covers their middle); kneeling or mounted, it sits
    // just over the head.
    const headY = lying ? (f.guard ? 26 : 14) : onTop ? -FIGURE_HEIGHT + lower + (state.mount ? 2 : 16) : -FIGURE_HEIGHT - 6;
    return (
      <Glide key={f.id} x={x} y={y} ms={shift && !slamFx ? shift.ms : shover ? 280 : moveMs} delayMs={moveDelay} animate={motion} steps={!lying && !onTop && !shover} className={`fighter f${f.id} ${lying ? "lying" : ""} ${finished ? "out" : ""}`} data-tut={`token-${f.id}`} pointerEvents="none">
        {walkout ? (
          // Inside the cage: shown from the doorway on (outsideNode draws the way up to it).
          <Walk key={`walk-${walkout.key}`} path={walkRoute(f).path} delayMs={walkDelay(f)} facing={facing} through={{ at: walkRoute(f).doorway, show: "after" }} runKey={walkout.key}>
            <FighterFigure fighter={f} config={state.config} facing={facing} lean={0} swings={[]} animKey={0} walkout />
          </Walk>
        ) : (
          <g key={`stage-${scene?.key ?? "none"}`} className={`stage ${stage.className}`} style={stage.style as CSSProperties}>
            <g key={`hold-${effects?.key ?? 0}`} className={subHold ? `sub-hold ${subHold.stay ? "stay" : ""}` : undefined} style={subHold ? ({
              "--sx": `${subHold.role.x * subHold.u}px`, "--sy": `${subHold.role.y}px`, "--sr": `${subHold.role.rot * subHold.u}deg`, "--sf": subHold.role.flip ? -1 : 1, "--ms": `${subHold.ms}ms`, "--at": `${subHold.at}ms`,
            } as CSSProperties) : undefined}>
            <g className={subHold?.role.crank ? "sub-crank" : undefined} style={subHold?.role.crank ? ({ "--cr": `${subHold.role.crank.rot * subHold.u}deg`, "--cy": `${subHold.role.crank.y}px`, "--ms": `${subHold.ms}ms`, "--at": `${subHold.at}ms` } as CSSProperties) : undefined}>
            <DownReplay key={`down-${effects?.key ?? 0}`} rose={!!downFx?.rose} fellAt={downFx?.fellAt ?? null} lying={facing * -84} upright={-facing * lean} runKey={effects?.key ?? 0}>
              <g key={`grapple-${effects?.key ?? 0}`} className={grappleAnim?.className} style={grappleStyle as CSSProperties | undefined}>
                <g key={`daze-${effects?.key ?? 0}`} className={dazed && !lying ? "dazed" : undefined} style={dazed && !lying ? ({ animationDelay: `${dazed.delayMs}ms`, "--f": facing } as CSSProperties) : undefined}>
                <g key={`shake-${effects?.key ?? 0}-${shakes.length}`} className={shakes.length ? "shake" : ""} style={shakes.length ? { animationDelay: `${shakes[0].delayMs + 100}ms` } : undefined}>
                  <FighterFigure fighter={f} config={state.config} facing={facing} lean={lean} swings={swings} animKey={effects?.key ?? 0} pose={pose} cape={cape} asleep={finished && celebrate?.out === "asleep"} leanMs={winner ? STAND_UP_MS : undefined}
                    settle={!scene && downFx?.fellAt != null && f.downed ? { from: GUARD, ms: downFx.fellAt, dur: FALL_MS } : !scene && downFx?.rose && downFx.fellAt == null ? { from: KNOCKED_DOWN, ms: 0, dur: RISE_MS } : koed && !scene && finisher ? { from: stance?.pose ?? GUARD, ms: downFx?.fellAt ?? finisher.delayMs + 120, dur: FALL_MS } : subbedNow === "asleep" && stance && !subHold ? { from: stance.pose, ms: subHoldEnd(fx, f.id), dur: 600 } : slamFx ? { from: slamFx.grapple === "trip" || slamFx.grapple === "suplex" ? (slamFx.fighter === f.id ? COLLAR_TIE_POSE : UNDERHOOK_POSE) : GUARD, ms: landedMs } : was && was.pose !== stance?.pose ? { from: was.pose, ms: shift!.at, dur: shift!.ms } : undefined}
                    leanFrom={was && was.lean !== lean && !downFx ? { deg: was.lean, ms: shift!.at, dur: shift!.ms } : undefined}
                    hold={subHold ? { pose: subHold.role.pose, at: subHold.at, ms: subHold.ms, stay: subHold.stay } : undefined}
                  />
                </g>
                </g>
              </g>
            </DownReplay>
            </g>
            </g>
          </g>
        )}
        {subbed === "tapped" && (
          // Tapping out: a slap on the mat with each one.
          [0, 1, 2, 3].map((i) => (
            <text key={`tap-${effects?.key ?? 0}-${i}`} x={finishedHead(f).x * 0.6 + (i - 1.5) * 7} y={16 + (i % 2) * 5} className="fx-text tap" style={{ animationDelay: `${holdEnd + i * 230 + 100}ms` }}>TAP</text>
          ))
        )}
        {dazed && (
          // Seeing stars: three of them circling over their head.
          <g key={`stars-${effects?.key ?? 0}`} className="daze-stars" transform={`translate(${lying ? finishedHead(f).x : 0} ${lying ? finishedHead(f).y - 4 : onTop ? -FIGURE_HEIGHT + lower + 2 : -FIGURE_HEIGHT + 1})`} style={{ animationDelay: `${dazed.delayMs}ms` }}>
            {[0, 1, 2].map((i) => (
              <g key={i} className="daze-star" style={{ animationDelay: `${-i * 0.3}s` }}>
                <path d="M-1 -3h2v2h2v2h-2v2h-2v-2h-2v-2h2z" />
              </g>
            ))}
          </g>
        )}
        {finished && celebrate?.out === "asleep" && (
          // Out cold: Zs drifting up off their head.
          <g className="sleep-zs" transform={`translate(${finishedHead(f).x} ${finishedHead(f).y - 4})`}>
            {["z", "z", "Z"].map((z, i) => (
              <text key={i} x={i * 5} y={-i * 7} style={{ animationDelay: `${TO_CAGE_MS + i * 450}ms`, fontSize: 8 + i * 3 }}>{z}</text>
            ))}
          </g>
        )}
        {!decision && !celebrate && (state.phase !== "standing" || f.downed) && (
          // Knocked or taken down this turn: the label waits until they're there.
          <text key={`label-${effects?.key ?? 0}`} x={clinched && !f.downed ? -facing * 18 : 0} y={headY} className={`guard-label ${labelAt !== null ? "after-fall" : ""}`} style={labelAt !== null ? { animationDelay: `${labelAt}ms` } : undefined}>
            {f.downed
              ? "DOWN"
              : state.phase === "clinch"
                ? state.top === f.id ? "DOMINANT" : EDGE[venue].label
                : state.top === f.id ? (state.mount ? (state.pin?.by === f.id ? `PIN ${state.pin.count}/${PIN_COUNT}` : state.crucifix ? "CRUCIFIX" : "MOUNT") : "TOP") : "BOTTOM"}
          </text>
        )}
        {f.guard && !decision && (
          <text x={0} y={14} className="guard-label">
            {GUARD_SHORT[f.guard]}
          </text>
        )}
      </Glide>
    );
  };

  /** A walking-out fighter on their way up to the door, drawn in front of the fence; `Walk` hides them once through. */
  const outsideNode = (f: FighterState) => {
    const { x, y } = screen(f.hex);
    return (
      <g key={`outside-${f.id}`} className={`fighter f${f.id}`} pointerEvents="none" style={{ transform: `translate(${x}px, ${y}px)` }}>
        <Walk path={walkRoute(f).path} delayMs={walkDelay(f)} facing={facingOf(f)} through={{ at: walkRoute(f).doorway, show: "before" }} runKey={walkout!.key}>
          <FighterFigure fighter={f} config={state.config} facing={facingOf(f)} lean={0} swings={[]} animKey={0} walkout />
        </Walk>
      </g>
    );
  };

  // The referee walks over once the fighters have moved, and shouts at them after the replay.
  const refPrev = useRef<Hex | null>(null);
  const fighterSpots = state.fighters.map((f) => hexKey(f.hex)).join("|");
  const refHex = useMemo(() => (refPrev.current = refereeSpot(board, state, SIZE, refPrev.current)), [fighterSpots, radius]);
  // A new referee for each fight: rolled on the first board, and again whenever the turn count goes back (a new game).
  const refPick = useRef<{ referee: Referee; turn: number } | null>(null);
  if (!refPick.current || state.turn < refPick.current.turn) refPick.current = { referee: randomReferee(), turn: state.turn };
  else refPick.current.turn = state.turn;
  const referee = refPick.current.referee;
  const refShout = useMemo(() => refereeShout(state, effects?.events ?? null, referee), [effects?.key, state.turn, state.winner, referee]);
  // Quiet while the fighters walk out and while they're in their corners.
  const shout = scene?.kind === "walkout" || scene?.kind === "corner" || scene?.kind === "roundStart" || decision ? null : refShout;
  const shoutDelay = effects ? Math.max(MOVE_MS + fx.length * ATTACK_GAP_MS + 150, REF_WALK_MS + MOVE_MS) : 400;
  // At the door for walkouts (from the start) and corners (walking over as the round ends), and off to his spot once
  // it's shut.
  // For the decision he stands between the fighters, just behind them.
  const refAt = refAtDoor ? { x: door.referee.x, y: door.referee.y * TILT } : decision ? { x: 0, y: (DECISION_Y - 6) * TILT } : kneel ?? screen(refHex);
  const refWalk = teamIn ? `transform ${CORNER_DOOR_OPEN_AT_MS - 100}ms ease-in-out` : refAtDoor ? "none" : `transform ${REF_WALK_MS}ms ease-in-out ${MOVE_MS - 100}ms`;
  const refMove = { transform: `translate(${refAt.x}px, ${refAt.y}px)`, transition: refWalk };
  const doorSwings: Swing[] = walkout
    ? [{ pose: DOOR_REACH, delayMs: DOOR_OPEN_AT_MS - 150 }, { pose: DOOR_REACH, delayMs: doorCloseAt - 150 }]
    : teamIn
      ? [{ pose: DOOR_REACH, delayMs: CORNER_DOOR_OPEN_AT_MS - 150 }]
      : teamOut
        ? [{ pose: DOOR_REACH, delayMs: teamCloseAt - 150 }]
        : [];
  // See-through while he's standing on a hex you might want to click.
  const refFaded = [...clickable, ...shownArc, ...plannedMoves].some((h) => hexEquals(h, refHex));
  const refNode = (
    <Glide
      key="ref"
      x={refAt.x}
      y={refAt.y}
      ms={refAtDoor ? 0 : teamIn ? CORNER_DOOR_OPEN_AT_MS - 100 : REF_WALK_MS}
      delayMs={refAtDoor || teamIn ? 0 : MOVE_MS - 100}
      animate={motion}
      className={`referee ${refFaded ? "faded" : ""}`}
      pointerEvents="none"
    >
      {/* Down on one knee by a finished fighter, waving it off over and over. */}
      <g transform={kneel ? `translate(0 ${REF_KNEEL_DROP})` : undefined}>
        <Figure
          sprites={refereeSprites(referee.look)}
          limbs={REF_LIMBS}
          rest={kneel ? REF_KNEEL : REFEREE_REST}
          facing={refAtDoor ? -1 : decision ? (decision.winner === 0 ? -1 : 1) : kneel ? kneel.facing : refereeFacing(state, refHex, SIZE)}
          lean={0}
          swings={
            refAtDoor
              ? doorSwings
              : kneel
                ? Array.from({ length: 6 }, (_, i) => ({ pose: WAVE_OFF, delayMs: REF_WALK_MS + 200 + i * (WAVE_MS + 60), ms: WAVE_MS }))
                : shout ? [{ pose: REFEREE_POINT, delayMs: shoutDelay }] : []
          }
          animKey={refAtDoor ? -2 - scene!.key : kneel ? -100 - scene!.key : effects?.key ?? -1}
        />
      </g>
    </Glide>
  );
  // Between rounds: the teams walk in, the stools go down and the fighters sit, the coaches talk and the cutman works.
  // Each walker is drawn twice: inside the cage (depth-sorted with everyone else) and outside it (in front of the fence).
  const teamScene = teamIn ?? teamOut;
  const teamFigure = (t: (typeof team)[number]) => {
    const talk = teamIn?.seated
      ? t.i === 0
        ? [{ pose: COACH_TALK, delayMs: 200 }, { pose: COACH_TALK, delayMs: 900 }]
        : t.i === TEAM_SIZE - 1
          ? [{ pose: CUTMAN_WORK, delayMs: 300 }, { pose: CUTMAN_WORK, delayMs: 1200 }]
          : [{ pose: COACH_TALK, delayMs: 650 }]
      : [];
    return <Figure sprites={t.sprites} limbs={REF_LIMBS} rest={REFEREE_REST} facing={t.facing} lean={0} swings={talk} animKey={teamIn?.seated ? 1 : 0} />;
  };
  const teamWalker = (t: (typeof team)[number], side: "inside" | "outside") => {
    const path = teamIn ? t.route.path : [...t.route.path].reverse();
    const doorway = teamIn ? t.route.doorway : path.length - 1 - t.route.doorway;
    const end = path[path.length - 1];
    const walkKey = `${teamScene!.key}-${t.key}`;
    // Coming in, the outside part comes first; going out, the inside part does.
    const show = (side === "outside") === !!teamIn ? "before" : "after";
    return (
      <g key={`${t.key}-${side}`} pointerEvents="none" style={{ transform: `translate(${end.x}px, ${end.y * TILT}px)` }}>
        <Walk
          key={walkKey}
          path={path}
          delayMs={teamIn ? t.inDelay : t.outDelay}
          durMs={TEAM_WALK_MS}
          facing={t.facing}
          through={{ at: doorway, show }}
          waitShown={!teamIn && side === "inside"}
          runKey={teamScene!.key}
          onPhase={side === "inside" ? (ph) => setWalkPhase((w) => ({ ...w, [walkKey]: ph })) : undefined}
        >
          {teamFigure(t)}
        </Walk>
      </g>
    );
  };
  const teamNodes = teamScene
    ? team.map((t) => {
        if (!motion) {
          const node = (
            <g key={`${t.key}-inside`} pointerEvents="none" style={{ transform: `translate(${t.spot.x}px, ${t.spot.y * TILT}px)` }}>
              {teamFigure(t)}
            </g>
          );
          return { y: t.spot.y, node };
        }
        const walking = walkPhase[`${teamScene.key}-${t.key}`] === "walking";
        return { y: walking ? door.inside.y : t.spot.y, node: teamWalker(t, "inside") };
      })
    : [];
  const stoolNodes =
    teamIn?.seated
      ? startHexes(state.config).map((h, id) => {
          const c = screen(h);
          const node = (
            <g key={`stool-${id}`} className="stool" pointerEvents="none" style={{ transform: `translate(${c.x}px, ${c.y}px)` }}>
              <g className="stool-drop">
                <rect className="stool-leg back" x={-1.5} y={-11} width={3} height={9} />
                <rect className="stool-leg" x={-13} y={-9} width={3} height={11} transform="rotate(12 -11.5 -9)" />
                <rect className="stool-leg" x={10} y={-9} width={3} height={11} transform="rotate(-12 11.5 -9)" />
                <rect className="stool-seat" x={-15} y={-13} width={30} height={5} rx={2} />
              </g>
            </g>
          );
          return { y: hexToPixel(h, SIZE).y - 0.5, node };
        })
      : [];

  // Between rounds, once the fighters are sat: the ring card girl in through the door, across the front of the cage
  // with the next round held up, and back out. Drawn inside the cage (behind the fence) between the doorways, and in
  // front of it outside.
  const ringScene = scene?.kind === "corner" && motion ? scene : null;
  // She waits just outside the door (not up the tunnel), so the walk is nearly all in the cage.
  const ringside: Pt[] = [{ x: cageR * 1.3 * Math.cos(TUNNEL.angle), y: cageR * 1.3 * Math.sin(TUNNEL.angle) }];
  const ringPath: Pt[] = [
    ...ringside,
    door.outside,
    door.doorway,
    door.inside,
    // Through the middle, clear of both corners (blue at the back, red at the front).
    { x: cageR * 0.3, y: -SIZE * 0.4 },
    { x: -cageR * 0.15, y: SIZE * 0.6 },
    door.inside,
    door.doorway,
    door.outside,
    // Off up the tunnel, out of sight.
    ...tunnel,
  ];
  const ringIn = ringside.length + 1;
  const ringOut = ringPath.length - tunnel.length - 2;
  const ringWalker = (side: "inside" | "outside") => {
    const end = ringPath[ringPath.length - 1];
    const card = (
      <g className="round-card" style={{ transform: `translate(0px, ${-(FIGURE_HEIGHT + 7)}px)` }}>
        <rect x={-19} y={-12} width={38} height={24} rx={2} />
        <text className="round-card-label" x={0} y={-3}>ROUND</text>
        <text className="round-card-num" x={0} y={10}>{ringScene!.round}</text>
      </g>
    );
    return (
      <g key={`ring-${side}`} pointerEvents="none" style={{ transform: `translate(${end.x}px, ${end.y * TILT}px)` }}>
        <Walk
          key={`ring-${ringScene!.key}-${side}`}
          path={ringPath}
          delayMs={RING_IN_AT_MS}
          durMs={RING_WALK_MS}
          facing={1}
          spans={side === "inside" ? [[ringIn, ringOut]] : [[0, ringIn], [ringOut, ringPath.length - 1]]}
          overlay={card}
          runKey={ringScene!.key}
        >
          <Figure sprites={ringGirlSprites(RING_GIRL_LOOK)} limbs={RING_LIMBS} rest={RING_CARD_POSE} facing={1} lean={0} swings={[]} animKey={0} />
        </Walk>
      </g>
    );
  };
  // Drawn between the corners in depth: in front of blue's (at the back), behind red's (at the front).
  const ringNodes = ringScene ? [{ y: SIZE * 0.3, node: ringWalker("inside") }] : [];

  // The ring announcer: at the back of the cage for the walkouts, mic up, calling each fighter as they come out; and
  // back again for a decision, reading the judges' cards.
  const announcer = scene?.kind === "walkout" && announcing ? announcing : null;
  const announcerNode = (announcer || reading) && (() => {
    // Toward the corner he's calling, or the winner he's naming (blue stands on the left for the decision).
    const toward = announcer?.corner ?? reading?.winner?.corner;
    const facing: 1 | -1 = announcer ? (screen(state.fighters[announcer.corner].hex).x < 0 ? -1 : 1) : toward === 0 ? -1 : 1;
    // Calling a name: the arm (and the watch) thrown out. Reading a card: talking into the mic, the free hand going.
    const swings: Swing[] = toward !== undefined
      ? [{ pose: ANNOUNCER_CALL, delayMs: 150, ms: 900 }]
      : [0, 1, 2, 3].map((i) => ({ pose: ANNOUNCER_TALK[i % ANNOUNCER_TALK.length], delayMs: 100 + i * 420, ms: 400 }));
    return (
      <g key="announcer" pointerEvents="none" style={{ transform: `translate(0px, ${ANNOUNCER_Y * TILT}px)` }}>
        <Figure
          sprites={announcerSprites(ANNOUNCER_LOOK)}
          limbs={{ ...ANNOUNCER_LIMBS, rearForearm: ANNOUNCER_WATCH_ARM }}
          rest={ANNOUNCER_REST}
          facing={facing}
          lean={0}
          swings={swings}
          animKey={announcer ? announcer.corner + 1 : 100 + reading!.key}
        />
      </g>
    );
  })();
  /** What he's saying over his head, wrapped to fit the cage. */
  const readingBubble = reading && (() => {
    const size = 9;
    const maxW = Math.min(2 * cageR - 24, 230);
    const lines: string[] = [];
    for (const word of reading.text.split(" ")) {
      const last = lines[lines.length - 1];
      if (last !== undefined && textWidth(`${last} ${word}`, 700, size) <= maxW) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    const nameSize = 13;
    const name = reading.winner;
    const w = Math.max(...lines.map((l) => textWidth(l, 700, size)), name ? textWidth(name.name, 800, nameSize) : 0) + 18;
    const h = lines.length * (size + 3) + 10 + (name ? nameSize + 4 : 0);
    const y = Math.max(top + 2, ANNOUNCER_Y * TILT - FIGURE_HEIGHT - 12 - h);
    return (
      <g key={`reading-${reading.key}`} className="announce-call announce-read" pointerEvents="none">
        <path d={`M -4 ${y + h - 1} L 1 ${y + h + 7} L 4 ${y + h - 1} Z`} />
        <rect x={-w / 2} y={y} width={w} height={h} rx={7} />
        {lines.map((l, i) => (
          <text key={i} x={0} y={y + 5 + (i + 1) * (size + 3) - 3}>{l}</text>
        ))}
        {name && <text x={0} y={y + h - 7} className={`name f${name.corner}`}>{name.name}</text>}
      </g>
    );
  })();
  /** His call over his head: the corner, the name, and where they fight out of. */
  const announcerBubble = announcer && (() => {
    const call = announcer.corner === 0 ? "In the blue corner…" : "And in the red corner…";
    const name = state.fighters[announcer.corner].name;
    const from = announcer.from;
    const nick = announcer.nickname ? `“${announcer.nickname}”` : null;
    const country = flags?.[announcer.corner];
    const flag = country ? flagUrl(country) : null;
    // Each line's width at its size (see .announce-call), to fit the bubble round them.
    const callW = textWidth(call.toUpperCase(), 800, 8) + call.length * 8 * 0.06;
    const fromW = from ? textWidth(from, 400, 8) : 0;
    const lineW = fromW + (flag ? 15 : 0);
    const w = Math.min(2 * cageR, Math.max(callW, textWidth(name, 800, 13), nick ? textWidth(nick, 700, 9) : 0, lineW) + 20);
    // A nickname goes on its own line between the call and the name.
    const nickH = nick ? 11 : 0;
    const h = (from ? 44 : 32) + nickH;
    const y = Math.max(top + 2, ANNOUNCER_Y * TILT - FIGURE_HEIGHT - 12 - h);
    return (
      <g key={`announce-${announcer.corner}`} className="announce-call" pointerEvents="none">
        <path d={`M -4 ${y + h - 1} L 1 ${y + h + 7} L 4 ${y + h - 1} Z`} />
        <rect x={-w / 2} y={y} width={w} height={h} rx={7} />
        <text x={0} y={y + 11} className={`corner f${announcer.corner}`}>{call}</text>
        {nick && <text x={0} y={y + 22} className="nick">{nick}</text>}
        <text x={0} y={y + 25 + nickH} className="name">{name}</text>
        {from && (
          // The flag, then the line, centred together.
          <g transform={`translate(${-lineW / 2} ${y + 37 + nickH})`}>
            {flag && <image href={flag} x={0} y={-7} width={12} height={8} style={{ imageRendering: "pixelated" }} />}
            <text x={lineW - fromW / 2} y={0} className="from">{from}</text>
          </g>
        )}
      </g>
    );
  })();

  /** The announcer on his way out: the inside part of the walk is depth-sorted, the outside part drawn over the fence. */
  const exitWalker = (side: "inside" | "outside") => {
    if (!exiting) return null;
    const end = exitRoute.path[exitRoute.path.length - 1];
    const walkKey = `announcer-exit-${exiting.key}`;
    return (
      <g key={`${walkKey}-${side}`} pointerEvents="none" style={{ transform: `translate(${end.x}px, ${end.y * TILT}px)` }}>
        <Walk
          path={exitRoute.path}
          delayMs={0}
          durMs={ANNOUNCER_EXIT_MS}
          facing={1}
          through={{ at: exitRoute.doorway, show: side === "inside" ? "before" : "after" }}
          waitShown={side === "inside"}
          runKey={exiting.key}
          onPhase={(ph) => {
            if (side === "inside") setWalkPhase((w) => ({ ...w, [walkKey]: ph }));
            // Up the tunnel and gone.
            else if (ph === "done") setExit((e) => e && e.key === exiting.key ? { ...e, done: true } : e);
          }}
        >
          <Figure
            sprites={announcerSprites(ANNOUNCER_LOOK)}
            limbs={{ ...ANNOUNCER_LIMBS, rearForearm: ANNOUNCER_WATCH_ARM }}
            rest={ANNOUNCER_REST}
            facing={1}
            lean={0}
            swings={[]}
            animKey={0}
          />
        </Walk>
      </g>
    );
  };
  const exitNode = exiting && { y: walkPhase[`announcer-exit-${exiting.key}`] === "walking" ? door.inside.y : ANNOUNCER_Y, node: exitWalker("inside") };

  const bubble = (() => {
    if (!shout) return null;
    const w = shout.length * 5.4 + 16;
    const h = 18;
    // Keep the bubble inside the board, however close to the edge he's standing.
    const minX = -cageR - 6 - refAt.x + w / 2;
    const maxX = cageR + 6 - refAt.x - w / 2;
    const ox = Math.max(minX, Math.min(maxX, 0));
    const by = Math.max(-FIGURE_HEIGHT - 12 - h, top + 2 - refAt.y);
    const tail = Math.max(ox - w / 2 + 8, Math.min(ox + w / 2 - 8, 0));
    return { w, h, ox, by, tail };
  })();


  return (
    <svg viewBox={viewBox} className={`board ${venue}`} data-sides={n}>
      <defs>
        {/* Direction of the strike: straights point outward from the attacker, sweeps travel along the arc */}
        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head" />
        </marker>
        <pattern id="chainlink" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M 0 0 H 6 M 0 0 V 6" className="chainlink" />
        </pattern>
      </defs>
      {/* The mat's front edge, so the floor reads as a raised platform */}
      {sides
        .filter((s) => !s.back)
        .map(({ a, b }, i) => (
          <polygon key={`slab-${i}`} className="mat-edge" points={pts([{ x: a.x, y: a.y * TILT }, { x: b.x, y: b.y * TILT }, { x: b.x, y: b.y * TILT + SLAB }, { x: a.x, y: a.y * TILT + SLAB }])} />
        ))}
      {/* Everything lying on the floor is drawn flat and squashed into the tilt together */}
      <g transform={`scale(1 ${TILT})`}>
        <polygon className="mat" points={pts(corners)} />
        {board.map((h) => {
          const { x, y } = hexToPixel(h, SIZE);
          const isCage = hexRing(h) === radius;
          const isClickable = clickable.some((c) => hexEquals(c, h));
          const inArc = shownArc.some((a) => hexEquals(a, h));
          const planIndex = plannedMoves.findIndex((p) => hexEquals(p, h));
          const cls = [
            "hex",
            isCage && "cage",
            isClickable && `clickable ${clickableRole}`,
            inArc && "arc",
            planIndex >= 0 && "planned",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <g key={hexKey(h)} data-tut={`hex-${hexKey(h)}`} onClick={() => isClickable && onHexClick(h)} onMouseEnter={() => setHover(h)} onMouseLeave={() => setHover(null)}>
              <polygon className={cls} points={hexPoints(x, y)} />
            </g>
          );
        })}
        {venue === "mat" && (
          // The wrestling circle painted on the mat, and the little one in the middle where they start.
          <g pointerEvents="none">
            <circle className="mat-circle" cx={0} cy={0} r={(1.5 * radius + 0.6) * SIZE} />
            <circle className="mat-circle centre" cx={0} cy={0} r={SIZE * 0.9} />
          </g>
        )}
        {/* The league's logo painted on the middle of the floor, flattened into the tilt with everything else down here. */}
        {logo && <FloorLogoArt logo={logo} mat={venue === "mat"} />}
        {bloodSplatters(state).map((b) => (
          <circle key={b.key} className="blood" cx={b.x} cy={b.y} r={b.r} />
        ))}
        {/* Each fighter's corner colour on the floor under their feet */}
        {state.fighters.map((f) => {
          const { x, y } = hexToPixel(f.hex, SIZE);
          return (
            <g key={`ring-${f.id}`} style={moveStyle(x, y)} pointerEvents="none">
              <circle className={`floor-ring f${f.id}`} cx={0} cy={0} r={SIZE * 0.62} />
            </g>
          );
        })}
        {/* Redraw the arc outline on top so neighbouring hex borders don't cut it */}
        {shownArc.map((h) => {
          const { x, y } = hexToPixel(h, SIZE);
          return <polygon key={`arc-${hexKey(h)}`} className="arc-outline" points={hexPoints(x, y)} pointerEvents="none" />;
        })}
        {arc.length > 0 && attackPreview && (
          <polyline className="arrow" markerEnd="url(#arrow)" pointerEvents="none" points={strikeArrow(attackPreview.origin, arc, attackPreview.width, attackPreview.range ?? 1, radius)} />
        )}
        {/* Turn replay: the arc flashes with the strike arrow. Remounts per turn via `key`. */}
        {fx.length > 0 && (
          <g key={`fx-${effects!.key}`} className="fx" pointerEvents="none">
            {/* A slam or a trip: dust kicked up where they land, as they land. */}
            {fx.filter((a) => a.slam).map((a, i) => {
              const victim = state.fighters[opponentOf(a.fighter)];
              const { y } = hexToPixel(victim.hex, SIZE);
              const back = -facingOf(victim);
              const x = groundSpot ? groundSpot.bottom.x : hexToPixel(victim.hex, SIZE).x;
              return (
                <g key={`dust-${i}`} className="fx-dust" transform={`translate(${x + back * 22} ${y})`} style={{ animationDelay: `${landsAt(a)}ms` }}>
                  {[-1, 1].flatMap((side) => [0, 1, 2].map((k) => (
                    <circle key={`${side}${k}`} cx={side * (8 + k * 9)} cy={k % 2 ? 3 : -3} r={5 - k} style={{ "--dx": `${side * (10 + k * 6)}px`, animationDelay: `${landsAt(a)}ms` } as CSSProperties} />
                  )))}
                </g>
              );
            })}
            {fx.map((a, i) => a.arc.length > 0 && (
              <g key={i} className={`fx-attack f${a.fighter} ${a.cls}`} style={{ animationDelay: `${a.delayMs}ms` }}>
                {a.arc.filter((h) => onBoard(h, radius)).map((h) => {
                  const { x, y } = hexToPixel(h, SIZE);
                  return <polygon key={hexKey(h)} className="fx-arc" points={hexPoints(x, y)} style={{ animationDelay: `${a.delayMs}ms` }} />;
                })}
                <polyline
                  className="fx-arrow"
                  markerEnd="url(#arrow)"
                  style={{ animationDelay: `${a.delayMs}ms` }}
                  points={[state.fighters[a.fighter].hex, ...a.arc.filter((h) => onBoard(h, radius))].map((h) => hexToPixel(h, SIZE)).map((q) => `${q.x},${q.y}`).join(" ")}
                />
              </g>
            ))}
          </g>
        )}
      </g>
      {venue === "cage" && sides.filter((s) => s.back).map((s, i) => <FencePanel key={`back-${i}`} a={s.a} b={s.b} />)}
      {venue === "cage" && corners.filter((c) => c.y < -1).map((c, i) => <FencePost key={`bpost-${i}`} at={c} />)}
      {venue === "ring" && sides.filter((s) => s.back).map((s, i) => <RopeSide key={`back-${i}`} a={s.a} b={s.b} />)}
      {venue === "ring" && corners.map((c, i) => c.y < -1 && <RingPost key={`bpost-${i}`} at={c} corner={ringCorner(i)} />)}
      {plannedMoves.map((h, i) => {
        const { x, y } = screen(h);
        return (
          <text key={`plan-${i}`} x={x} y={y + 5} className="plan-label">
            {i + 1}
          </text>
        );
      })}
      {/* Fighters and the referee back to front, so whoever's nearer overlaps */}
      {[
        ...state.fighters.map((f) => ({
          // On the ground the top fighter is drawn over the one underneath.
          // Walking out, both come in the same door, blue ahead of red, and pass behind the referee there.
          y: walkout ? door.inside.y - 1 + f.id : decision ? DECISION_Y : groundTop && groundSpot ? hexToPixel(state.fighters[opponentOf(groundTop.id)].hex, SIZE).y + (f.id === groundTop.id ? 0.5 : 0) : hexToPixel(f.hex, SIZE).y + (state.phase === "clinch" && state.top === f.id && !scene ? 0.5 : 0),
          node: fighterNode(f),
        })).map((n, id) => (holdFor(id as FighterId)?.role.behind ? { ...n, y: n.y - 1 } : n)),
        ...(announcerNode ? [{ y: ANNOUNCER_Y, node: announcerNode }] : []),
        ...(exitNode ? [exitNode] : []),
        { y: refAtDoor ? door.referee.y : decision ? DECISION_Y - 6 : kneel ? kneel.depth : hexToPixel(refHex, SIZE).y, node: refNode },
        ...teamNodes,
        ...stoolNodes,
        ...ringNodes,
      ]
        .sort((a, b) => a.y - b.y)
        .map((a) => a.node)}
      {/* The near side of the cage, see-through, in front of everything on the mat */}
      {venue === "ring" && (
        // The ring's near ropes and posts, in front of everyone in it.
        <g className="ropes-front" pointerEvents="none">
          {sides.map((s, i) => !s.back && <RopeSide key={`front-${i}`} a={s.a} b={s.b} />)}
          {corners.map((c, i) => c.y >= -1 && <RingPost key={`fpost-${i}`} at={c} corner={ringCorner(i)} />)}
        </g>
      )}
      {venue === "cage" && <g className="fence-front" pointerEvents="none">
        {sides.map((s, i) =>
          s.back ? null : i === doorSide ? (
            // The door's side: fence either side of the doorway; the door itself goes on top, after anyone outside.
            <g key="front-door">
              <FencePanel a={s.a} b={door.hinge} />
              <FencePanel a={door.jamb} b={s.b} />
              <FencePost at={door.jamb} />
            </g>
          ) : (
            <FencePanel key={`front-${i}`} a={s.a} b={s.b} />
          ),
        )}
        {corners.filter((c) => c.y >= -1).map((c, i) => <FencePost key={`fpost-${i}`} at={c} />)}
      </g>}
      {walkout && state.fighters.map(outsideNode)}
      {teamScene && motion && team.map((t) => teamWalker(t, "outside"))}
      {ringScene && ringWalker("outside")}
      {exitWalker("outside")}
      {venue === "cage" && <CageDoor door={door} moves={doorMoves ?? {}} runKey={doorRunKey} />}
      {/* Replay labels float over the fighters' heads */}
      {fx.length > 0 && (
        <g key={`fxt-${effects!.key}`} className="fx" pointerEvents="none">
          {(() => {
            // A clash: sparks where they meet in the middle, at head height for a tie-up, lower for two shots.
            const c = fx.find((a) => a.clash);
            if (!c) return null;
            const [p, q] = state.fighters.map((f) => screen(f.hex));
            const low = c.grapple === "shot" || c.grapple === "roll";
            const at = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 - FIGURE_HEIGHT * (low ? 0.55 : 0.8) };
            return (
              <g className="fx-clash" transform={`translate(${at.x} ${at.y})`} style={{ animationDelay: `${c.delayMs + CLASH_HIT_MS}ms` }}>
                {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                  <g key={deg} transform={`rotate(${deg})`}>
                    <rect className="spark" x={5} y={-2} width={deg % 90 ? 6 : 10} height={4} style={{ animationDelay: `${c.delayMs + CLASH_HIT_MS}ms` }} />
                  </g>
                ))}
                <text y={-FIGURE_HEIGHT * (low ? 0.2 : 0.05) - 10} className="fx-text crit" style={{ animationDelay: `${c.delayMs + CLASH_HIT_MS}ms` }}>{c.clashDamage ? `CLASH -${c.clashDamage}` : "CLASH!"}</text>
              </g>
            );
          })()}
          {fx.map((a, i) => {
            const { x, y } = screen(a.at);
            // Tied up or on the mat, the position labels sit over their heads: these float above them.
            const labelLift = state.phase === "standing" ? 0 : 12;
            const atk = screen(state.fighters[a.fighter].hex);
            return (
              <g key={`t${i}`}>
                {a.label && <text x={x} y={y - FIGURE_HEIGHT - 4 - labelLift} className={`fx-text ${a.cls}`} style={{ animationDelay: `${a.delayMs + (a.clash ? CLASH_HIT_MS + 200 : a.stunned ? 420 : 120)}ms` }}>
                  {a.label}
                </text>}
                {a.counterLabel && (
                  <text x={atk.x} y={atk.y - FIGURE_HEIGHT - 4} className="fx-text hit" style={{ animationDelay: `${a.delayMs + 320}ms` }}>
                    {a.counterLabel}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      )}
      {announcerBubble}
      {readingBubble}
      {shout && bubble && (
        <g key={`shout-${effects?.key ?? -1}`} pointerEvents="none" style={refMove}>
          <g className="ref-shout" style={{ animationDelay: `${shoutDelay}ms` }}>
            <path d={`M ${bubble.tail - 4} ${bubble.by + bubble.h - 1} L ${bubble.tail + 1} ${bubble.by + bubble.h + 7} L ${bubble.tail + 4} ${bubble.by + bubble.h - 1} Z`} />
            <rect x={bubble.ox - bubble.w / 2} y={bubble.by} width={bubble.w} height={bubble.h} rx={7} />
            <text x={bubble.ox} y={bubble.by + bubble.h / 2 + 3.5}>{shout}</text>
          </g>
        </g>
      )}
    </svg>
  );
}
