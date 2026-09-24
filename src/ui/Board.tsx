import { useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { REF_LIMBS } from "../sprites/body";
import { Figure, FighterFigure, FIGURE_HEIGHT, type Swing } from "./FighterFigure";
import { coachSprites, refereeSprites } from "./PixelFace";
import { CORNER_COLORS } from "./FighterFigure";
import {
  ARMS_UP, CLIMB_MS, COACH_LOOKS, COACH_TALK, COACH_WALK_MS, RED_WALK_DELAY_MS, SEATED, TO_CAGE_MS, TO_CORNER_MS, WALK_MS,
} from "./fightNight";
import type { Scene } from "./fightNight";
import { MOUNT_POSE, strikePose } from "./poses";
import { REFEREE_LOOK, REFEREE_POINT, REFEREE_REST, refereeFacing, refereeShout, refereeSpot } from "./referee";
import { attackArc, getCard, naturalSweeps, opponentOf, generateBoard, hexEquals, hexKey, hexRing, hexToPixel, onBoard, startHexes } from "../engine";
import type { AttackCard, Hex, GameState, GameEvent, FighterId, FighterState, GuardKind } from "../engine";

const SIZE = 34;
/** The floor is squashed vertically by this much to tip it back into a 3/4 view; fighters stand upright on it. */
const TILT = 0.6;
/** Height of the cage fence and thickness of the mat under it, in board units. */
const FENCE_H = 46;
const SLAB = 10;

interface Props {
  state: GameState;
  playerId: FighterId;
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
  /** A walkout, the corners between rounds, or the winner on the cage. */
  scene?: Scene | null;
}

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
  /** Grapples animate as grapples, not strikes: a shot (takedown / trip), a tie-up (clinch), a sub. */
  grapple: "shot" | "trip" | "tie" | "sub" | null;
  /** A clean takedown or trip: the victim is lifted (or swept) and dumped on the mat. */
  slam: boolean;
}

const GRAPPLE_KIND = { takedown: "shot", trip: "trip", clinch: "tie", sub: "sub" } as const;

function attackEffects(state: GameState, events: GameEvent[]): AttackFx[] {
  const out: AttackFx[] = [];
  for (const e of events) {
    if (e.type !== "attackLanded" && e.type !== "attackBlocked" && e.type !== "attackParried" && e.type !== "attackWhiff" && e.type !== "attackCancelled") continue;
    const delayMs = MOVE_MS + out.length * ATTACK_GAP_MS;
    const attackerHex = state.fighters[e.fighter].hex;
    const opp: FighterId = e.fighter === 0 ? 1 : 0;
    const card = e.card;
    const target = (getCard(card) as AttackCard).target;
    const grapple = (GRAPPLE_KIND as Record<string, AttackFx["grapple"]>)[target] ?? null;
    // Grapples don't rock anyone's head back: no hit-shake, and a word instead of a bare number.
    const struck = grapple ? null : opp;
    const base = { fighter: e.fighter, card, arc: e.arc, delayMs, grapple, slam: false };
    switch (e.type) {
      case "attackLanded": {
        const dmg = e.damage ? ` -${e.damage}` : "";
        const label = grapple === "shot" ? `SLAM${dmg}` : grapple === "trip" ? `TRIPPED${dmg}` : grapple === "tie" ? "CLINCH" : grapple === "sub" ? `SUB -${e.staminaDamage}⚡` : `${e.crit ? "CRIT " : ""}-${e.damage}`;
        out.push({ ...base, at: e.at, label, cls: e.crit ? "crit" : "hit", hitFighter: struck, slam: grapple === "shot" || grapple === "trip" });
        break;
      }
      case "attackBlocked":
        out.push({ ...base, at: e.at, label: `BLOCK -${e.damage}`, cls: "block", hitFighter: struck });
        break;
      case "attackParried":
        if (e.mounted) {
          out.push({ ...base, at: e.at, label: "BLOCK", cls: "block", hitFighter: null });
          break;
        }
        out.push({ ...base, at: e.at, label: grapple === "shot" ? "SPRAWL" : "COUNTER", cls: "parry", hitFighter: e.counter ? e.fighter : null, counterLabel: e.counter ? `-${e.counter}` : undefined });
        break;
      case "attackWhiff":
        out.push({ ...base, at: e.slipped ? e.arc[0] : attackerHex, label: e.slipped ? "SLIP" : "whiff", cls: e.slipped ? "parry" : "whiff", hitFighter: null });
        break;
      case "attackCancelled":
        // A cancelled attack is never thrown, so there's no arc to flash — just the label.
        out.push({ ...base, arc: [], at: attackerHex, label: e.reason === "stunned" ? "STUNNED" : e.reason === "knocked down" ? "DOWN" : e.reason === "they're down" ? "HELD" : "cancelled", cls: "cancel", hitFighter: null, grapple: null });
        break;
    }
  }
  return out;
}

/** Corners of the hexagonal cage around a board of `radius`, on the (untilted) floor, clockwise from +x. */
function cageCorners(radius: number): { x: number; y: number }[] {
  // Clear the ring's outermost hex points (1.5 * radius + 1 sizes out, across a flat side) with a little room.
  const apothem = (1.5 * radius + 1) * SIZE + 10;
  const r = apothem / Math.cos(Math.PI / 6);
  return Array.from({ length: 6 }, (_, i) => ({ x: r * Math.cos((Math.PI / 3) * i), y: r * Math.sin((Math.PI / 3) * i) }));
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

export function Board({ state, playerId, clickable, clickableRole, attackPreview, lockedArc, plannedMoves, onHexClick, effects, scene }: Props) {
  const [hover, setHover] = useState<Hex | null>(null);
  const radius = state.config.boardRadius;
  const board = generateBoard(radius);
  const fx = effects ? attackEffects(state, effects.events) : [];
  const corners = cageCorners(radius);
  const cageR = corners[0].x;
  const backY = corners[4].y * TILT;
  const top = Math.min(backY - FENCE_H - 10, -1.5 * radius * SIZE * TILT - FIGURE_HEIGHT - 16);
  const bottom = -backY + SLAB + 4;
  const viewBox = `${-cageR - 8} ${top} ${2 * cageR + 16} ${bottom - top}`;
  // Fence sides whose middle is behind the centre are drawn before the fighters; the rest in front of them.
  const sides = corners.map((a, i) => ({ a, b: corners[(i + 1) % 6], back: a.y + corners[(i + 1) % 6].y < 0 }));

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
  // The winner goes up on the side of the cage nearest them.
  const climbAt = scene?.kind === "celebrate" ? { x: Math.sign(screen(state.fighters[scene.winner].hex).x || 1) * cageR * 0.94, y: 0 } : null;
  /** Where a cornerman stands: beside his fighter's corner, on the outside. */
  const coachSide = (id: FighterId) => (id === 0 ? -1 : 1);
  /** Which way a fighter faces, from where the two of them stand. */
  const facingOf = (f: FighterState): 1 | -1 => {
    const dx = hexToPixel(state.fighters[opponentOf(f.id)].hex, SIZE).x - hexToPixel(f.hex, SIZE).x;
    return Math.abs(dx) > 1 ? (dx > 0 ? 1 : -1) : f.id === 0 ? 1 : -1;
  };
  // On the ground the top fighter is drawn on the bottom one, who lies flat with their head the way they face: in
  // guard kneeling between the legs, in mount sat up on the chest.
  const groundTop = state.phase === "ground" && state.top !== null && !scene ? state.fighters[state.top] : null;
  const groundSpot = (() => {
    if (!groundTop) return null;
    const bottom = state.fighters[opponentOf(groundTop.id)];
    const at = screen(bottom.hex);
    const facing = facingOf(bottom);
    return { x: at.x + facing * (state.mount ? 24 : 9), y: at.y + 0.5, facing };
  })();
  // A takedown or trip that landed this turn: the top fighter settles onto them after the slam, not before.
  const slamFx = fx.find((a) => a.slam);
  const fighterNode = (f: FighterState) => {
    const winner = scene?.kind === "celebrate" && scene.winner === f.id;
    const onTop = groundTop?.id === f.id;
    const { x, y } = winner ? climbAt! : onTop ? groundSpot! : screen(f.hex);
    const facing: 1 | -1 = winner ? (x > 0 ? -1 : 1) : onTop ? groundSpot!.facing : facingOf(f);
    const finished = scene?.kind === "celebrate" && !winner;
    const lying = f.downed || finished || (state.phase === "ground" && state.top !== f.id);
    // Knocked down: flat on their back, away from the punch. Bottom on the ground: flat, head the way they face.
    // Top in guard: kneeling, leaning over them. Mount: sat up straight.
    const lean = f.downed || (finished && state.phase === "standing") ? -84 : lying ? 84 : onTop ? (state.mount ? 0 : 36) : state.phase === "clinch" ? 12 : 0;
    const seated = scene?.kind === "corner" && scene.seated;
    const pose = seated ? SEATED : winner ? ARMS_UP : onTop && state.mount ? MOUNT_POSE : undefined;
    const moveMs = scene?.kind === "corner" ? TO_CORNER_MS : winner ? TO_CAGE_MS : MOVE_MS;
    const moveDelay = onTop && slamFx ? slamFx.delayMs + 280 : 0;
    // Kneeling or sat astride sits lower than standing.
    const lower = onTop ? (state.mount ? 13 : 7) : 0;
    // This turn's grapples: the attacker shoots or ties up; a slam victim goes up and comes down. Both animate from
    // standing, so they start by undoing the lean (and lowering) the fight has left them in.
    const mine = fx.filter((a) => a.fighter === f.id && a.grapple && a.cls !== "cancel");
    const slammed = fx.find((a) => a.slam && a.fighter !== f.id);
    const unlean = `${-facing * lean}deg`;
    const grappleAnim =
      slammed
        ? { className: `grapple ${slammed.grapple === "trip" ? "tripped" : "slammed"}`, delay: slammed.delayMs + 60 }
        : mine.some((a) => a.grapple === "shot" || a.grapple === "trip")
          ? { className: "grapple shooting", delay: mine.find((a) => a.grapple === "shot" || a.grapple === "trip")!.delayMs - 40 }
          : null;
    // Walkouts come in from outside the cage on their own side: blue from the left, red from the right.
    const walkFrom = (f.id === 0 ? -1 : 1) * (cageR + 40) - x;
    const stage =
      scene?.kind === "walkout"
        ? { className: "walkin", style: { "--wx": `${walkFrom}px`, "--dur": `${WALK_MS}ms`, "--delay": `${f.id === 0 ? 0 : RED_WALK_DELAY_MS}ms` } }
        : winner
          ? { className: "climb", style: { "--delay": `${TO_CAGE_MS}ms`, "--climb-ms": `${CLIMB_MS}ms` } }
          : { className: seated ? "sitting" : "", style: lower ? { transform: `translate(0px, ${lower}px)` } : {} };
    const swings: Swing[] = fx.filter((a) => a.fighter === f.id && a.cls !== "cancel").map((a) => ({ pose: strikePose(a.card), delayMs: a.delayMs - 40 }));
    const grappleStyle = grappleAnim && {
      "--unlean": unlean,
      "--shoot": `${-facing * lean + facing * 38}deg`,
      "--tip": `${(-facing * lean) / 2}deg`,
      "--lunge-x": `${facing * 10}px`,
      "--rise": `${-lower}px`,
      animationDelay: `${grappleAnim.delay}ms`,
    };
    const shakes = fx.filter((a) => a.hitFighter === f.id);
    // Lying, the position label goes under them (the top fighter covers their middle); kneeling or mounted, it sits
    // just over the head.
    const headY = lying ? (f.guard ? 26 : 14) : onTop ? -FIGURE_HEIGHT + lower + (state.mount ? 2 : 16) : -FIGURE_HEIGHT - 6;
    return (
      <g key={f.id} className={`fighter f${f.id}`} data-tut={`token-${f.id}`} pointerEvents="none" style={{ ...moveStyle(x, y, moveMs), transitionDelay: `${moveDelay}ms` }}>
        <g key={`stage-${scene?.key ?? "none"}`} className={`stage ${stage.className}`} style={stage.style as CSSProperties}>
          <g key={`grapple-${effects?.key ?? 0}`} className={grappleAnim?.className} style={grappleStyle as CSSProperties | undefined}>
            <g key={`shake-${effects?.key ?? 0}-${shakes.length}`} className={shakes.length ? "shake" : ""} style={shakes.length ? { animationDelay: `${shakes[0].delayMs + 100}ms` } : undefined}>
              <FighterFigure fighter={f} config={state.config} facing={facing} lean={lean} swings={swings} animKey={effects?.key ?? 0} pose={pose} />
            </g>
          </g>
        </g>
        {(state.phase !== "standing" || f.downed) && (
          <text x={0} y={headY} className="guard-label">
            {f.downed
              ? "DOWN"
              : state.phase === "clinch"
                ? state.top === f.id ? "DOMINANT" : "CAGED"
                : state.top === f.id ? (state.mount ? "MOUNT" : "TOP") : "BOTTOM"}
          </text>
        )}
        {f.guard && (
          <text x={0} y={14} className="guard-label">
            {GUARD_SHORT[f.guard]}
          </text>
        )}
      </g>
    );
  };

  // The referee walks over once the fighters have moved, and shouts at them after the replay.
  const refPrev = useRef<Hex | null>(null);
  const fighterSpots = state.fighters.map((f) => hexKey(f.hex)).join("|");
  const refHex = useMemo(() => (refPrev.current = refereeSpot(board, state, SIZE, refPrev.current)), [fighterSpots, radius]);
  const refShout = useMemo(() => refereeShout(state, effects?.events ?? null), [effects?.key, state.turn, state.winner]);
  // Quiet while the fighters walk out and while they're in their corners.
  const shout = scene?.kind === "walkout" || scene?.kind === "corner" ? null : refShout;
  const shoutDelay = effects ? Math.max(MOVE_MS + fx.length * ATTACK_GAP_MS + 150, REF_WALK_MS + MOVE_MS) : 400;
  const refAt = screen(refHex);
  const refMove = { transform: `translate(${refAt.x}px, ${refAt.y}px)`, transition: `transform ${REF_WALK_MS}ms ease-in-out ${MOVE_MS - 100}ms` };
  // See-through while he's standing on a hex you might want to click.
  const refFaded = [...clickable, ...shownArc, ...plannedMoves].some((h) => hexEquals(h, refHex));
  const refNode = (
    <g key="ref" className={`referee ${refFaded ? "faded" : ""}`} pointerEvents="none" style={refMove}>
      <Figure
        sprites={refereeSprites(REFEREE_LOOK)}
        limbs={REF_LIMBS}
        rest={REFEREE_REST}
        facing={refereeFacing(state, refHex, SIZE)}
        lean={0}
        swings={shout ? [{ pose: REFEREE_POINT, delayMs: shoutDelay }] : []}
        animKey={effects?.key ?? -1}
      />
    </g>
  );
  // Between rounds: a cornerman walks in beside each corner with a stool, and talks while his fighter sits.
  const cornerNodes =
    scene?.kind === "corner"
      ? startHexes(state.config).flatMap((h, id) => {
          const c = screen(h);
          const side = coachSide(id as FighterId);
          // A step out to the side and just behind, so he doesn't cover his fighter.
          const at = { x: c.x + side * 36, y: c.y - 4 };
          const coach = (
            <g key={`coach-${id}`} pointerEvents="none" style={{ transform: `translate(${at.x}px, ${at.y}px)` }}>
              <g className="stage walkin" style={{ "--wx": `${side * (cageR + 40) - at.x}px`, "--dur": `${COACH_WALK_MS}ms`, "--delay": `${TO_CORNER_MS}ms` } as CSSProperties}>
                <Figure
                  sprites={coachSprites(COACH_LOOKS[id], CORNER_COLORS[id])}
                  limbs={REF_LIMBS}
                  rest={REFEREE_REST}
                  facing={side > 0 ? -1 : 1}
                  lean={0}
                  swings={scene.seated ? [{ pose: COACH_TALK, delayMs: 200 }, { pose: COACH_TALK, delayMs: 900 }] : []}
                  animKey={scene.seated ? 1 : 0}
                />
              </g>
            </g>
          );
          const stool = scene.seated && (
            <g key={`stool-${id}`} className="stool" pointerEvents="none" style={{ transform: `translate(${c.x}px, ${c.y}px)` }}>
              <g className="stool-drop">
                <rect className="stool-leg back" x={-1.5} y={-11} width={3} height={9} />
                <rect className="stool-leg" x={-13} y={-9} width={3} height={11} transform="rotate(12 -11.5 -9)" />
                <rect className="stool-leg" x={10} y={-9} width={3} height={11} transform="rotate(-12 11.5 -9)" />
                <rect className="stool-seat" x={-15} y={-13} width={30} height={5} rx={2} />
              </g>
            </g>
          );
          return [
            { y: hexToPixel(h, SIZE).y - 0.5, node: stool },
            { y: hexToPixel(h, SIZE).y - 4 / TILT, node: coach },
          ];
        })
      : [];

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
    <svg viewBox={viewBox} className="board">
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
      {sides.filter((s) => s.back).map((s, i) => <FencePanel key={`back-${i}`} a={s.a} b={s.b} />)}
      {corners.filter((c) => c.y < -1).map((c, i) => <FencePost key={`bpost-${i}`} at={c} />)}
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
          y: groundTop && groundSpot ? hexToPixel(state.fighters[opponentOf(groundTop.id)].hex, SIZE).y + (f.id === groundTop.id ? 0.5 : 0) : hexToPixel(f.hex, SIZE).y,
          node: fighterNode(f),
        })),
        { y: hexToPixel(refHex, SIZE).y, node: refNode },
        ...cornerNodes,
      ]
        .sort((a, b) => a.y - b.y)
        .map((a) => a.node)}
      {/* The near side of the cage, see-through, in front of everything on the mat */}
      <g className="fence-front" pointerEvents="none">
        {sides.filter((s) => !s.back).map((s, i) => <FencePanel key={`front-${i}`} a={s.a} b={s.b} />)}
        {corners.filter((c) => c.y >= -1).map((c, i) => <FencePost key={`fpost-${i}`} at={c} />)}
      </g>
      {/* Replay labels float over the fighters' heads */}
      {fx.length > 0 && (
        <g key={`fxt-${effects!.key}`} className="fx" pointerEvents="none">
          {fx.map((a, i) => {
            const { x, y } = screen(a.at);
            const atk = screen(state.fighters[a.fighter].hex);
            return (
              <g key={`t${i}`}>
                <text x={x} y={y - FIGURE_HEIGHT - 4} className={`fx-text ${a.cls}`} style={{ animationDelay: `${a.delayMs + 120}ms` }}>
                  {a.label}
                </text>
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
