import { useState } from "react";
import { fighterFace } from "./PixelFace";
import { attackArc, naturalSweeps, opponentOf, generateBoard, hexEquals, hexKey, hexRing, hexToPixel, onBoard } from "../engine";
import type { Hex, GameState, GameEvent, FighterId, GuardKind } from "../engine";

const SIZE = 34;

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
  high: "HIGH", body: "BODY", check: "LEGS", sprawl: "SPRAWL", slip: "SLIP", trip: "TRIP", gnp: "BLOCK", sub: "SUB BLK", getup: "HOLD", pass: "PIN",
};

/** Timing of the turn replay: tokens slide first, then attacks play one after another. */
export const MOVE_MS = 380;
export const ATTACK_GAP_MS = 600;

interface AttackFx {
  fighter: FighterId;
  arc: Hex[];
  /** Where the floating label sits: the victim's hex, or the attacker's for whiffs/cancels. */
  at: Hex;
  label: string;
  cls: string;
  /** Victim shakes on a hit. */
  hitFighter: FighterId | null;
  counterLabel?: string;
  delayMs: number;
}

function attackEffects(state: GameState, events: GameEvent[]): AttackFx[] {
  const out: AttackFx[] = [];
  for (const e of events) {
    if (e.type !== "attackLanded" && e.type !== "attackBlocked" && e.type !== "attackParried" && e.type !== "attackWhiff" && e.type !== "attackCancelled") continue;
    const delayMs = MOVE_MS + out.length * ATTACK_GAP_MS;
    const attackerHex = state.fighters[e.fighter].hex;
    const opp: FighterId = e.fighter === 0 ? 1 : 0;
    switch (e.type) {
      case "attackLanded":
        out.push({ fighter: e.fighter, arc: e.arc, at: e.at, label: `${e.crit ? "CRIT " : ""}-${e.damage}`, cls: e.crit ? "crit" : "hit", hitFighter: opp, delayMs });
        break;
      case "attackBlocked":
        out.push({ fighter: e.fighter, arc: e.arc, at: e.at, label: `BLOCK -${e.damage}`, cls: "block", hitFighter: opp, delayMs });
        break;
      case "attackParried":
        if (e.mounted) {
          out.push({ fighter: e.fighter, arc: e.arc, at: e.at, label: "BLOCK", cls: "block", hitFighter: null, delayMs });
          break;
        }
        out.push({ fighter: e.fighter, arc: e.arc, at: e.at, label: "COUNTER", cls: "parry", hitFighter: e.counter ? e.fighter : null, counterLabel: e.counter ? `-${e.counter}` : undefined, delayMs });
        break;
      case "attackWhiff":
        out.push({ fighter: e.fighter, arc: e.arc, at: e.slipped ? e.arc[0] : attackerHex, label: e.slipped ? "SLIP" : "whiff", cls: e.slipped ? "parry" : "whiff", hitFighter: null, delayMs });
        break;
      case "attackCancelled":
        // A cancelled attack is never thrown, so there's no arc to flash — just the label.
        out.push({ fighter: e.fighter, arc: [], at: attackerHex, label: e.reason === "stunned" ? "STUNNED" : e.reason === "knocked down" ? "DOWN" : e.reason === "they're down" ? "HELD" : "cancelled", cls: "cancel", hitFighter: null, delayMs });
        break;
    }
  }
  return out;
}

export function Board({ state, playerId, clickable, clickableRole, attackPreview, lockedArc, plannedMoves, onHexClick, effects }: Props) {
  const [hover, setHover] = useState<Hex | null>(null);
  const radius = state.config.boardRadius;
  const board = generateBoard(radius);
  const fx = effects ? attackEffects(state, effects.events) : [];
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
  // Highlighted hexes: the arc being aimed plus any locked-in one. The strike arrow follows the aimed arc only.
  const shownArc = lockedArc ? [...arc, ...lockedArc.filter((h) => onBoard(h, radius) && !arc.some((a) => hexEquals(a, h)))] : arc;

  return (
    <svg viewBox={viewBox} className="board">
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
      {shownArc.map((h) => {
        const { x, y } = hexToPixel(h, SIZE);
        return <polygon key={`arc-${hexKey(h)}`} className="arc-outline" points={hexPoints(x, y)} pointerEvents="none" />;
      })}
      {/* Direction of the strike: straights point outward from the attacker, sweeps travel along the arc */}
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head" />
        </marker>
        {/* Fighter faces sit inside their token ring; each token is its own translated group, so one clip fits both */}
        <clipPath id="token-clip">
          <circle cx={0} cy={0} r={SIZE * 0.55 - 1} />
        </clipPath>
      </defs>
      {arc.length > 0 && attackPreview && (
        <>
          <polyline className="arrow" markerEnd="url(#arrow)" pointerEvents="none" points={strikeArrow(attackPreview.origin, arc, attackPreview.width, attackPreview.range ?? 1, radius)} />
        </>
      )}
      {/* Turn replay: arc flashes with the strike arrow, then floating labels. Remounts per turn via `key`. */}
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
          {fx.map((a, i) => {
            const { x, y } = hexToPixel(a.at, SIZE);
            const atk = hexToPixel(state.fighters[a.fighter].hex, SIZE);
            return (
              <g key={`t${i}`}>
                <text x={x} y={y - SIZE * 0.2} className={`fx-text ${a.cls}`} style={{ animationDelay: `${a.delayMs + 120}ms` }}>
                  {a.label}
                </text>
                {a.counterLabel && (
                  <text x={atk.x} y={atk.y - SIZE * 0.2} className="fx-text hit" style={{ animationDelay: `${a.delayMs + 320}ms` }}>
                    {a.counterLabel}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      )}
      {state.fighters.map((f) => {
        const { x, y } = hexToPixel(f.hex, SIZE);
        const shakes = fx.filter((a) => a.hitFighter === f.id);
        return (
          <g key={f.id} className={`fighter f${f.id}`} data-tut={`token-${f.id}`} pointerEvents="none" style={{ transform: `translate(${x}px, ${y}px)`, transition: `transform ${MOVE_MS}ms ease-in-out` }}>
            <g key={`shake-${effects?.key ?? 0}-${shakes.length}`} className={shakes.length ? "shake" : ""} style={shakes.length ? { animationDelay: `${shakes[0].delayMs + 100}ms` } : undefined}>
              <circle cx={0} cy={0} r={SIZE * 0.55} />
              <image href={fighterFace(f, state.config)} x={-SIZE * 0.62} y={-SIZE * 0.62} width={SIZE * 1.24} height={SIZE * 1.24} clipPath="url(#token-clip)" className="token-face" />
              <circle cx={0} cy={0} r={SIZE * 0.55} className="token-ring" />
            </g>
            {(state.phase !== "standing" || f.downed) && (
              <text x={0} y={-SIZE * 0.72} className="guard-label">
                {f.downed
                  ? "DOWN"
                  : state.phase === "clinch"
                    ? state.top === f.id ? "DOMINANT" : "CAGED"
                    : state.top === f.id ? (state.mount ? "MOUNT" : "TOP") : "BOTTOM"}
              </text>
            )}
            {f.guard && (
              <text x={0} y={SIZE * 0.95} className="guard-label">
                {GUARD_SHORT[f.guard]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
