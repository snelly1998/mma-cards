import { useState } from "react";
import { attackArc, naturalSweeps, opponentOf, generateBoard, hexEquals, hexKey, hexRing, hexToPixel, onBoard } from "../engine";
import type { Hex, GameState, FighterId, GuardKind } from "../engine";

const SIZE = 34;

interface Props {
  state: GameState;
  playerId: FighterId;
  clickable: Hex[];
  clickableRole: "anchor" | "dest" | null;
  /** Committed attack preview; `origin` is where the strike is thrown from (after any planned movement). */
  attackPreview: { width: 1 | 2 | 3; range?: number; sweep: "cw" | "ccw"; anchor: Hex | null; origin: Hex } | null;
  plannedMoves: Hex[];
  onHexClick: (h: Hex) => void;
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
      // Bias toward the rim so drops show around the fighter token rather than under it
      const ang = noise(k, i * 3) * Math.PI * 2;
      const dist = (0.45 + 0.45 * noise(k, i * 3 + 1)) * SIZE;
      out.push({ x: c.x + Math.cos(ang) * dist, y: c.y + Math.sin(ang) * dist, r: 2 + noise(k, i * 3 + 2) * 3.5, key: `${k}-${i}` });
    }
  }
  return out;
}

/** Short guard names that fit under a token even when fighters are adjacent. */
const GUARD_SHORT: Record<GuardKind, string> = {
  high: "HIGH", body: "BODY", check: "LEGS", sprawl: "SPRAWL", gnp: "BLOCK", sub: "SUB BLK", getup: "HOLD", pass: "PIN",
};

export function Board({ state, playerId, clickable, clickableRole, attackPreview, plannedMoves, onHexClick }: Props) {
  const [hover, setHover] = useState<Hex | null>(null);
  const radius = state.config.boardRadius;
  const board = generateBoard(radius);
  const extent = SIZE * Math.sqrt(3) * (radius + 0.6);
  const viewBox = `${-extent} ${-extent} ${extent * 2} ${extent * 2}`;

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

  return (
    <svg viewBox={viewBox} className="board">
      {board.map((h) => {
        const { x, y } = hexToPixel(h, SIZE);
        const isCage = hexRing(h) === radius;
        const isClickable = clickable.some((c) => hexEquals(c, h));
        const inArc = arc.some((a) => hexEquals(a, h));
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
          <g key={hexKey(h)} onClick={() => isClickable && onHexClick(h)} onMouseEnter={() => setHover(h)} onMouseLeave={() => setHover(null)}>
            <polygon className={cls} points={hexPoints(x, y)} />
            {planIndex >= 0 && (
              <text x={x} y={y + 5} className="plan-label">
                {planIndex + 1}
              </text>
            )}
          </g>
        );
      })}
      {bloodSplatters(state).map((b) => (
        <circle key={b.key} className="blood" cx={b.x} cy={b.y} r={b.r} />
      ))}
      {/* Redraw the arc outline on top so neighbouring hex borders don't cut it */}
      {arc.map((h) => {
        const { x, y } = hexToPixel(h, SIZE);
        return <polygon key={`arc-${hexKey(h)}`} className="arc-outline" points={hexPoints(x, y)} pointerEvents="none" />;
      })}
      {/* Direction of the strike: straights point outward from the attacker, sweeps travel along the arc */}
      {arc.length > 0 && attackPreview && (
        <>
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head" />
            </marker>
          </defs>
          <polyline className="arrow" markerEnd="url(#arrow)" pointerEvents="none" points={strikeArrow(attackPreview.origin, arc, attackPreview.width, attackPreview.range ?? 1, radius)} />
        </>
      )}
      {state.fighters.map((f) => {
        const { x, y } = hexToPixel(f.hex, SIZE);
        return (
          <g key={f.id} className={`fighter f${f.id}`} pointerEvents="none">
            <circle cx={x} cy={y} r={SIZE * 0.55} />
            <text x={x} y={y + 5}>
              {f.id === playerId ? "P" : f.name.charAt(0).toUpperCase()}
            </text>
            {state.phase === "ground" && (
              <text x={x} y={y - SIZE * 0.72} className="guard-label">
                {state.top === f.id ? "TOP" : "BOTTOM"}
              </text>
            )}
            {f.guard && (
              <text x={x} y={y + SIZE * 0.95} className="guard-label">
                {GUARD_SHORT[f.guard]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
