import { useState } from "react";
import { GUARD_LABELS, attackArc, generateBoard, hexEquals, hexKey, hexRing, hexToPixel, onBoard } from "../engine";
import type { Hex, GameState, FighterId } from "../engine";

const SIZE = 34;

interface Props {
  state: GameState;
  playerId: FighterId;
  clickable: Hex[];
  clickableRole: "anchor" | "dest" | null;
  /** Committed attack preview */
  attackPreview: { width: 1 | 2 | 3; range?: number; sweep: "cw" | "ccw"; anchor: Hex | null } | null;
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

export function Board({ state, playerId, clickable, clickableRole, attackPreview, plannedMoves, onHexClick }: Props) {
  const [hover, setHover] = useState<Hex | null>(null);
  const radius = state.config.boardRadius;
  const board = generateBoard(radius);
  const me = state.fighters[playerId];
  const extent = SIZE * Math.sqrt(3) * (radius + 0.6);
  const viewBox = `${-extent} ${-extent} ${extent * 2} ${extent * 2}`;

  // Arc preview: the anchor actually chosen, otherwise the hovered clickable anchor.
  let arc: Hex[] = [];
  if (attackPreview) {
    const anchor = attackPreview.anchor ?? (hover && clickableRole === "anchor" && clickable.some((h) => hexEquals(h, hover)) ? hover : null);
    if (anchor) arc = attackArc(me.hex, anchor, attackPreview.width, attackPreview.sweep, attackPreview.range).filter((h) => onBoard(h, radius));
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
          <polyline className="arrow" markerEnd="url(#arrow)" pointerEvents="none" points={strikeArrow(me.hex, arc, attackPreview.width, attackPreview.range ?? 1, radius)} />
        </>
      )}
      {state.fighters.map((f) => {
        const { x, y } = hexToPixel(f.hex, SIZE);
        return (
          <g key={f.id} className={`fighter f${f.id}`} pointerEvents="none">
            <circle cx={x} cy={y} r={SIZE * 0.55} />
            <text x={x} y={y + 5}>
              {f.id === playerId ? "P" : "C"}
            </text>
            {(f.guard || state.phase === "ground") && (
              <text x={x} y={y + SIZE * 0.95} className="guard-label">
                {[state.phase === "ground" ? (state.top === f.id ? "TOP" : "BOTTOM") : null, f.guard ? GUARD_LABELS[f.guard].toUpperCase() : null].filter(Boolean).join(" · ")}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
