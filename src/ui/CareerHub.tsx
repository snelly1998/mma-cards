import { useState } from "react";
import { LADDER } from "../career/ladder";
import type { Career } from "../career/store";

/** No career yet: pick a fight name. */
export function CareerStart({ onStart }: { onStart: (name: string) => void }) {
  const [name, setName] = useState("");
  const trimmed = name.trim();
  return (
    <>
      <h2>Start your career</h2>
      <form
        className="lobby-card career-name"
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmed) onStart(trimmed);
        }}
      >
        <span className="muted">What's your fight name?</span>
        <input className="name-input" autoFocus maxLength={24} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" spellCheck={false} />
        <button className="primary" type="submit" disabled={!trimmed}>Sign with a promotion</button>
      </form>
    </>
  );
}

/** Your record and the ladder of contracts, easiest first; the last one is for the belt. */
export function CareerHub({ career, onFight, onRetire }: { career: Career; onFight: (rung: number) => void; onRetire: () => void }) {
  const champ = career.beaten >= LADDER.length;
  return (
    <>
      <h2>{career.name}{champ && " 🏆"}</h2>
      <div className="muted career-record">
        {career.wins}-{career.losses}-{career.draws} · {champ ? "Champion" : `Next: ${LADDER[career.beaten].billing}`}
      </div>
      <div className="menu ladder">
        {LADDER.map((c, i) => {
          const done = i < career.beaten;
          const next = i === career.beaten;
          const locked = i > career.beaten;
          return (
            <button key={c.label} className={`menu-card contract ${next ? "next" : ""} ${done ? "done" : ""} ${c.title ? "title" : ""}`} disabled={locked} onClick={() => onFight(i)}>
              <span className="contract-head">
                <span className="muted">{c.billing} · {c.rounds} rounds</span>
                <span className="contract-tag">{done ? (c.title ? "Defend" : "✓ Beaten") : next ? "Sign contract" : "🔒"}</span>
              </span>
              <strong>{c.title ? `🏆 ${c.label}` : c.label}</strong>
              <span className="muted">{locked ? "Win your way up to get this fight." : c.blurb}</span>
            </button>
          );
        })}
      </div>
      {career.history.length > 0 && (
        <div className="career-history muted">
          Last fights: {career.history.slice(0, 5).map((h) => `${h.outcome === "win" ? "W" : h.outcome === "loss" ? "L" : "D"} ${h.opponent}`).join(" · ")}
        </div>
      )}
      <button
        className="small"
        onClick={() => {
          if (window.confirm(`Retire ${career.name}? This deletes the career.`)) onRetire();
        }}
      >
        Retire (new career)
      </button>
    </>
  );
}
