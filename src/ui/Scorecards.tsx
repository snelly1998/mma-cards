import { useEffect, useState } from "react";
import { JUDGES } from "../engine";
import type { Decision, Scorecard } from "../engine";

/** Time each line of the announcement stays up before the next. */
const STEP_MS = 1900;

/** "29-28 Iron Mike", higher score first; "28-28" for an even card. */
function readCard(card: Scorecard, names: [string, string]): string {
  const [a, b] = card.total;
  if (a === b) return `${a}-${b}`;
  return a > b ? `${a}-${b} ${names[0]}` : `${b}-${a} ${names[1]}`;
}

/** How the decision is announced, e.g. "by split decision" / "a majority draw". */
export function verdictText(d: Decision): string {
  return d.winner === "draw" ? `a ${d.verdict}` : `by ${d.verdict} decision`;
}

/** The totals, e.g. "29-28, 28-29, 30-27", in fighter order. */
export function totalsText(d: Decision): string {
  return d.cards.map((c) => c.total.join("-")).join(", ");
}

/**
 * The announcer reads the three cards one at a time, then the winner. Plays itself; Skip jumps to the verdict.
 */
export function Scorecards({ decision, names, onDone }: { decision: Decision; names: [string, string]; onDone: () => void }) {
  // 0: "we go to the scorecards", 1-3: each judge, 4: the verdict.
  const [step, setStep] = useState(0);
  const last = decision.cards.length + 1;
  useEffect(() => {
    if (step >= last) return;
    const t = window.setTimeout(() => setStep((s) => s + 1), step === 0 ? 1500 : STEP_MS);
    return () => clearTimeout(t);
  }, [step, last]);

  const winnerName = decision.winner === "draw" ? null : names[decision.winner];
  return (
    <div className="scorecards">
      <div className="announcer">Ladies and gentlemen, after {decision.cards[0].rounds.length} rounds, we go to the judges' scorecards…</div>
      {decision.cards.slice(0, Math.max(0, step)).map((c, i) => {
        const judge = JUDGES.find((j) => j.name === c.judge);
        const flagged = new Set(c.botched);
        return (
          <div key={c.judge} className="card">
            <div className="card-head">
              <strong>{i === decision.cards.length - 1 ? "And " : ""}{c.judge}</strong>
              <span className="score">{readCard(c, names)}</span>
            </div>
            {judge && <span className="muted">{judge.blurb}</span>}
            <div className="rounds">
              {c.rounds.map((r, k) => (
                <span key={k} className={flagged.has(k) ? "botched" : ""} title={flagged.has(k) ? "He saw a different round" : undefined}>
                  R{k + 1} {r.join("-")}{flagged.has(k) ? " ?!" : ""}
                </span>
              ))}
            </div>
            {c.botched.length > 0 && <span className="boo">The crowd boos. Nobody else saw it that way.</span>}
          </div>
        );
      })}
      {step >= last && (
        <div className="verdict">
          {winnerName ? (
            <>
              <span className="how">…for the winner, {verdictText(decision)}…</span>
              {winnerName}!
            </>
          ) : (
            <>
              <span className="how">This bout is declared…</span>
              {verdictText(decision).replace(/^a /, "A ").toUpperCase()}!
            </>
          )}
        </div>
      )}
      <div className="actions">
        {step < last ? (
          <button className="small" onClick={() => setStep(last)}>Skip</button>
        ) : (
          <button className="primary" onClick={onDone}>Continue</button>
        )}
      </div>
    </div>
  );
}
