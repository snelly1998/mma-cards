import { useState } from "react";
import { LADDER } from "../career/ladder";
import { roundOf } from "../engine";
import type { Career, FightRecord, Method } from "../career/store";
import { AVERAGE, division, formatHeight, formatWeight } from "../sprites/build";
import type { FaceLook } from "../sprites/face";
import { FighterPreview, LookPicker, rollLook } from "./LookPicker";
import { ROWS } from "./StatsModal";

/** No career yet: pick a fight name and build your fighter. */
export function CareerStart({ onStart }: { onStart: (name: string, look: FaceLook) => void }) {
  const [name, setName] = useState("");
  const [look, setLook] = useState(rollLook);
  const trimmed = name.trim();
  return (
    <>
      <h2>Start your career</h2>
      <form
        className="career-create"
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmed) onStart(trimmed, look);
        }}
      >
        <div className="career-create-fighter">
          <FighterPreview look={look} />
          <span className="muted">What's your fight name?</span>
          <input className="name-input" autoFocus maxLength={24} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" spellCheck={false} />
          <button className="primary" type="submit" disabled={!trimmed}>Sign with a promotion</button>
        </div>
        <LookPicker look={look} onChange={setLook} />
      </form>
    </>
  );
}

/** Restyle an existing fighter from the hub. */
function ChangeLook({ career, onSave }: { career: Career; onSave: (look: FaceLook) => void }) {
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState(career.look);
  if (!open)
    return (
      <div className="career-look">
        <FighterPreview look={career.look} height={110} />
        <div className="career-build">
          <span className="muted">{formatHeight(career.look.height ?? AVERAGE.height)}</span>
          <span className="muted">{formatWeight(career.look.weight ?? AVERAGE.weight)} · {division(career.look.weight ?? AVERAGE.weight)}</span>
          <button className="small" onClick={() => { setLook(career.look); setOpen(true); }}>Change look</button>
        </div>
      </div>
    );
  return (
    <div className="career-create">
      <div className="career-create-fighter">
        <FighterPreview look={look} />
        <div className="row">
          <button className="primary" onClick={() => { onSave(look); setOpen(false); }}>Save look</button>
          <button onClick={() => setOpen(false)}>Cancel</button>
        </div>
      </div>
      <LookPicker look={look} onChange={setLook} />
    </div>
  );
}

const METHOD: Record<Method, string> = { KO: "KO", submission: "Submission", decision: "Decision", towel: "Towel" };
const RESULT = { win: "W", loss: "L", draw: "D" } as const;

/** Wins (or losses) by each method, e.g. "2 KO · 1 Sub". */
function byMethod(history: FightRecord[], outcome: "win" | "loss"): string {
  const counts = new Map<Method, number>();
  for (const h of history) if (h.outcome === outcome) counts.set(h.method, (counts.get(h.method) ?? 0) + 1);
  return [...counts].map(([m, n]) => `${n} ${METHOD[m]}`).join(" · ") || "—";
}

/** Consecutive wins, counting back from the latest fight. */
function streak(history: FightRecord[]): number {
  const i = history.findIndex((h) => h.outcome !== "win");
  return i === -1 ? history.length : i;
}

/** Your record, the ladder of contracts (easiest first, the last one for the belt), and your whole career in numbers. */
export function CareerHub({ career, onFight, onTowel, onRetire, onChangeLook }: {
  career: Career;
  /** Start a contract's fight, or resume the unfinished one. */
  onFight: (rung: number) => void;
  /** Give up the unfinished fight. */
  onTowel: () => void;
  onRetire: () => void;
  onChangeLook: (look: FaceLook) => void;
}) {
  const champ = career.beaten >= LADDER.length;
  const unfinished = career.inFight?.state ? career.inFight : null;
  const titleWins = career.history.filter((h) => h.title && h.outcome === "win").length;
  const { history, totals, against } = career;
  return (
    <div className="career">
      <h2>{career.name}{champ && " 🏆"}</h2>
      <div className="muted career-record">
        {career.wins}-{career.losses}-{career.draws} · {champ ? `Champion${titleWins > 1 ? ` · ${titleWins - 1} defense${titleWins > 2 ? "s" : ""}` : ""}` : `Next: ${LADDER[career.beaten].billing}`}
      </div>
      <ChangeLook career={career} onSave={onChangeLook} />

      {unfinished && (
        <div className="lobby-card career-unfinished">
          <strong>Your fight with {unfinished.opponent} isn't over</strong>
          <span className="muted">
            Round {roundOf(unfinished.state!.config, unfinished.state!.turn)} of {unfinished.state!.config.rounds} · pick it up where you left off
          </span>
          <div className="row">
            <button className="primary" onClick={() => onFight(unfinished.rung)}>Resume fight</button>
            <button
              className="small danger"
              onClick={() => {
                if (window.confirm(`Throw in the towel? This goes on ${career.name}'s record as a loss to ${unfinished.opponent}.`)) onTowel();
              }}
            >
              Throw in the towel
            </button>
          </div>
        </div>
      )}

      <h3>Contracts</h3>
      <div className="menu ladder">
        {LADDER.map((c, i) => {
          const done = i < career.beaten;
          const next = i === career.beaten;
          // No signing another fight until the one that's on is finished.
          const locked = i > career.beaten || (unfinished !== null && i !== unfinished.rung);
          return (
            <button key={c.label} className={`menu-card contract ${next ? "next" : ""} ${done ? "done" : ""} ${c.title ? "title" : ""}`} disabled={locked} onClick={() => onFight(i)}>
              <span className="contract-head">
                <span className="muted">{c.billing} · {c.rounds} rounds</span>
                <span className="contract-tag">{unfinished?.rung === i ? "Resume" : done ? (c.title ? "Defend" : "✓ Beaten") : next ? "Sign contract" : "🔒"}</span>
              </span>
              <strong>{c.title ? `🏆 ${c.label}` : c.label}</strong>
              <span className="muted">{unfinished && i !== unfinished.rung ? "Finish your fight first." : locked ? "Win your way up to get this fight." : c.blurb}</span>
            </button>
          );
        })}
      </div>

      <h3>Career</h3>
      <div className="career-tiles">
        <div className="tile"><span className="muted">Record</span><strong>{career.wins}-{career.losses}-{career.draws}</strong></div>
        <div className="tile"><span className="muted">Win streak</span><strong>{streak(history)}</strong></div>
        <div className="tile"><span className="muted">Wins by</span><strong>{byMethod(history, "win")}</strong></div>
        <div className="tile"><span className="muted">Losses by</span><strong>{byMethod(history, "loss")}</strong></div>
      </div>
      {history.length > 0 && (
        <table className="stats-table career-stats">
          <thead>
            <tr>
              <th />
              <th className="f0">{career.name}</th>
              <th className="f1">Opponents</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => {
              const a = r.num(totals);
              const b = r.num(against);
              return (
                <tr key={r.label} className={r.label.startsWith("  ") ? "sub" : ""}>
                  <td>{r.label.trim()}</td>
                  <td className={a > b ? "lead" : ""}>{r.value(totals)}</td>
                  <td className={b > a ? "lead" : ""}>{r.value(against)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <h3>Fight history</h3>
      {history.length === 0 ? (
        <p className="muted">No fights yet. Sign your first contract.</p>
      ) : (
        <table className="stats-table fight-history">
          <tbody>
            {history.map((h, i) => (
              <tr key={history.length - i}>
                <td className={`result-${h.outcome}`}>{RESULT[h.outcome]}</td>
                <td>{h.title && "🏆 "}{h.opponent}</td>
                <td>{METHOD[h.method]}</td>
                <td className="muted">{new Date(h.at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <button
        className="small danger"
        onClick={() => {
          if (window.confirm(`Retire ${career.name}? This wipes the career (record, stats, belt) so you can start over.`)) onRetire();
        }}
      >
        Retire (reset career)
      </button>
    </div>
  );
}
