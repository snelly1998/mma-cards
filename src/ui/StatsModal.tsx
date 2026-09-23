import { useState } from "react";
import type { FighterId, GameState } from "../engine";
import { computeStats, formatClock } from "./stats";
import type { FighterStats } from "./stats";

const pct = (a: number, b: number) => (b ? ` (${Math.round((100 * a) / b)}%)` : "");
const ofTried = (a: number, b: number) => `${a} / ${b}${pct(a, b)}`;

export const ROWS: { label: string; value: (s: FighterStats) => string; num: (s: FighterStats) => number }[] = [
  { label: "Strikes landed", value: (s) => ofTried(s.strikesLanded, s.strikesThrown), num: (s) => s.strikesLanded },
  { label: "  Head", value: (s) => String(s.head), num: (s) => s.head },
  { label: "  Body", value: (s) => String(s.body), num: (s) => s.body },
  { label: "  Legs", value: (s) => String(s.legs), num: (s) => s.legs },
  { label: "Damage dealt", value: (s) => String(s.damage), num: (s) => s.damage },
  { label: "Crits", value: (s) => String(s.crits), num: (s) => s.crits },
  { label: "Knockdowns", value: (s) => String(s.knockdowns), num: (s) => s.knockdowns },
  { label: "Takedowns", value: (s) => ofTried(s.takedownsLanded, s.takedownsTried), num: (s) => s.takedownsLanded },
  { label: "Clinch entries", value: (s) => ofTried(s.clinchesLanded, s.clinchesTried), num: (s) => s.clinchesLanded },
  { label: "Sub attempts", value: (s) => String(s.subAttempts), num: (s) => s.subAttempts },
  { label: "Passes / escapes", value: (s) => String(s.passes), num: (s) => s.passes },
  { label: "Control time", value: (s) => formatClock(s.control), num: (s) => s.control },
  { label: "Counters", value: (s) => String(s.parries), num: (s) => s.parries },
  { label: "Blocks", value: (s) => String(s.blocks), num: (s) => s.blocks },
  { label: "Head movement slips", value: (s) => String(s.slips), num: (s) => s.slips },
];

interface Props {
  state: GameState;
  playerId: FighterId;
  /** Open on this tab: 0 = the whole fight, n = round n. */
  initialRound?: number;
  /** Heading override, e.g. "End of round 2". */
  title?: string;
  onClose: () => void;
}

export function StatsModal({ state, playerId, initialRound = 0, title, onClose }: Props) {
  const stats = computeStats(state);
  const [tab, setTab] = useState(Math.min(initialRound, stats.length - 1));
  const other: FighterId = playerId === 0 ? 1 : 0;
  const cols: FighterId[] = [playerId, other];
  const sheet = stats[tab];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal stats-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title ?? "Fight stats"}</h2>
          <button className="small" onClick={onClose}>{title ? "Continue" : "Close"}</button>
        </div>
        <div className="modal-body">
          <div className="stats-tabs">
            {stats.map((_, i) => (
              <button key={i} className={`small ${tab === i ? "selected" : ""}`} onClick={() => setTab(i)}>
                {i === 0 ? "Fight" : `R${i}`}
              </button>
            ))}
          </div>
          <table className="stats-table">
            <thead>
              <tr>
                <th />
                {cols.map((id) => (
                  <th key={id} className={`f${id}`}>{state.fighters[id].name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => {
                const [a, b] = cols.map((id) => r.num(sheet[id]));
                return (
                  <tr key={r.label} className={r.label.startsWith("  ") ? "sub" : ""}>
                    <td>{r.label.trim()}</td>
                    {cols.map((id, i) => (
                      <td key={id} className={(i === 0 ? a > b : b > a) ? "lead" : ""}>{r.value(sheet[id])}</td>
                    ))}
                  </tr>
                );
              })}
              <tr className="health-row">
                <td>Health now</td>
                {cols.map((id) => (
                  <td key={id}>{state.fighters[id].health} / {state.fighters[id].maxHealth}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
