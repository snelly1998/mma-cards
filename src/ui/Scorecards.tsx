import { useEffect, useState } from "react";
import { JUDGES } from "../engine";
import type { Decision, Scorecard } from "../engine";
import { playBoo } from "./sound";
import { ANNOUNCER_EXIT_MS } from "./fightNight";

/** Time each line of the announcement stays up before the next. */
const STEP_MS = 1900;

/** "29-28 Iron Mike", higher score first; "28-28" for an even card. */
function readCard(card: Scorecard, names: [string, string]): string {
  const [a, b] = card.total;
  if (a === b) return `${a}-${b}`;
  return a > b ? `${a}-${b} ${names[0]}` : `${b}-${a} ${names[1]}`;
}

/** One judge's card round by round: a row per fighter, the round's winner in bold, a botched round flagged. */
function RoundScores({ card, names }: { card: Scorecard; names: [string, string] }) {
  return (
    <table className="round-scores">
      <thead>
        <tr>
          <th />
          {card.rounds.map((_, r) => (
            <th key={r} className={card.botched.includes(r) ? "botched" : ""} title={card.botched.includes(r) ? "Scored for the wrong fighter" : undefined}>R{r + 1}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {([0, 1] as const).map((f) => (
          <tr key={f}>
            <td className={`f${f}`}>{names[f]}</td>
            {card.rounds.map((round, r) => (
              <td key={r} className={`${round[f] > round[1 - f] ? "won" : ""} ${card.botched.includes(r) ? "botched" : ""}`}>{round[f]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** How the decision is announced, e.g. "by split decision" / "a majority draw". */
export function verdictText(d: Decision): string {
  return d.winner === "draw" ? `a ${d.verdict}` : `by ${d.verdict} decision`;
}

/** The totals, e.g. "29-28, 28-29, 30-27", in fighter order. */
export function totalsText(d: Decision): string {
  return d.cards.map((c) => c.total.join("-")).join(", ");
}

const CORNER = ["blue", "red"] as const;
const COUNT = ["", "One judge", "Two judges", "All three judges"];

/** A card's score, the higher first: "29-28". */
function scoreOf(card: Scorecard): string {
  return [...card.total].sort((a, b) => b - a).join("-");
}

/** Which corner a card goes to, or null for an even card. */
function cardWinner(card: Scorecard): 0 | 1 | null {
  const [a, b] = card.total;
  return a === b ? null : a > b ? 0 : 1;
}

/** One line of the announcement, with the judges' cards it reads out. */
interface Line {
  text: string;
  cards: Scorecard[];
}

/**
 * How the announcer reads the cards. A split: "We have a split decision", then a card for the blue corner, one for the
 * red, and the one that decides it. Otherwise the cards are grouped by score, leaving the winner for the verdict:
 * "All three judges score the contest 29-28", "Two judges score it 29-28, one judge scores it 30-27".
 */
function announce(d: Decision): Line[] {
  const cards = d.cards;
  if (d.verdict === "split" || d.verdict === "split draw") {
    const blue = cards.find((c) => cardWinner(c) === 0)!;
    const red = cards.find((c) => cardWinner(c) === 1)!;
    const last = cards.find((c) => c !== blue && c !== red)!;
    const read = (c: Scorecard, lead: string): Line => {
      const w = cardWinner(c);
      return { text: `${lead} ${c.judge} scores it ${scoreOf(c)}${w === null ? "" : ` for the ${CORNER[w]} corner`}.`, cards: [c] };
    };
    return [
      { text: d.verdict === "split" ? "We have a split decision…" : "We have a split draw…", cards: [] },
      read(blue, "Judge"),
      read(red, "Judge"),
      read(last, "And judge"),
    ];
  }
  // Group the cards by score (and corner, so two 29-28s the other way never share a line).
  const groups: Scorecard[][] = [];
  for (const c of cards) {
    const g = groups.find((g) => scoreOf(g[0]) === scoreOf(c) && cardWinner(g[0]) === cardWinner(c));
    if (g) g.push(c);
    else groups.push([c]);
  }
  groups.sort((a, b) => b.length - a.length);
  if (groups.length === 1) return [{ text: `${COUNT[cards.length]} score the contest ${scoreOf(cards[0])}.`, cards }];
  if (groups.length === 2) {
    const [many, one] = groups;
    return [{ text: `${COUNT[many.length]} score it ${scoreOf(many[0])}, ${COUNT[one.length].toLowerCase()} scores it ${scoreOf(one[0])}.`, cards: [...many, ...one] }];
  }
  return cards.map((c, i) => ({ text: `${i === cards.length - 1 ? "And judge" : "Judge"} ${c.judge} scores it ${scoreOf(c)}.`, cards: [c] }));
}

/** A judge's card: the total for whoever it goes to, round by round, and the crowd's verdict on a botched one. */
function JudgeCard({ card, names }: { card: Scorecard; names: [string, string] }) {
  const judge = JUDGES.find((j) => j.name === card.judge);
  return (
    <div className="card">
      <div className="card-head">
        <strong>{card.judge}</strong>
        <span className="score">{readCard(card, names)}</span>
      </div>
      <RoundScores card={card} names={names} />
      {judge && <span className="muted">{judge.blurb}</span>}
      {card.botched.length > 0 && <span className="boo">BOOOOO! The crowd isn't having it.</span>}
    </div>
  );
}

/** A line the announcer says on the board; see Board's `announcerLine`. */
export interface AnnouncerLine {
  key: number;
  text: string;
  winner?: { corner: 0 | 1; name: string };
}

/** Long enough to read the line, plus a beat. */
const sayMs = (text: string) => Math.max(STEP_MS, 900 + text.length * 45);

/**
 * The announcer, stood in the cage, reads the cards out a line at a time (see `announce`) and names the winner, then
 * walks out of the cage; then the three cards go up, round by round. Skip jumps straight to the cards.
 */
export function Scorecards({ decision, names, onLine, onDone }: {
  decision: Decision;
  names: [string, string];
  /** What the announcer's saying on the board, or null once he's done. */
  onLine: (line: AnnouncerLine | null) => void;
  onDone: () => void;
}) {
  const winner = decision.winner;
  const speech: (Line & { winner?: AnnouncerLine["winner"] })[] = [
    { text: `Ladies and gentlemen, after ${decision.cards[0].rounds.length === 1 ? "the full fifteen minutes" : `${decision.cards[0].rounds.length} rounds`}, we go to the judges' scorecards…`, cards: [] },
    ...announce(decision),
    winner === "draw"
      ? { text: `This bout is declared ${verdictText(decision)}!`, cards: [] }
      : { text: `…and your winner, ${verdictText(decision)}, from the ${CORNER[winner]} corner…`, cards: [], winner: { corner: winner, name: `${names[winner].toUpperCase()}!` } },
  ];
  // 0..speech.length-1: the announcer's lines; speech.length: he walks out; after that, the cards.
  const [step, setStep] = useState(0);
  const leaving = step === speech.length;
  const done = step > speech.length;
  useEffect(() => {
    if (step >= speech.length) {
      onLine(null);
      if (!leaving) return;
      const t = window.setTimeout(() => setStep((s) => s + 1), ANNOUNCER_EXIT_MS);
      return () => clearTimeout(t);
    }
    const line = speech[step];
    onLine({ key: step, text: line.text, winner: line.winner });
    // The crowd lets a botched card have it as it's read out.
    if (line.cards.some((c) => c.botched.length > 0)) playBoo(250);
    const t = window.setTimeout(() => setStep((s) => s + 1), sayMs(line.text) + (line.winner ? 1200 : 0));
    return () => clearTimeout(t);
  }, [step]);
  // He's off the board if this goes away mid-announcement.
  useEffect(() => () => onLine(null), []);

  if (!done) {
    return (
      <div className="walkout-banner">
        <button className="small" onClick={() => setStep(speech.length + 1)}>Skip</button>
      </div>
    );
  }
  return (
    <div className="scorecards">
      <div className="announcer">The judges' scorecards</div>
      {decision.cards.map((c) => <JudgeCard key={c.judge} card={c} names={names} />)}
      <div className="verdict">
        {winner !== "draw" ? (
          <>
            <span className="how">Winner, {verdictText(decision)}</span>
            <span className={`f${winner}`}>{names[winner]}</span>
          </>
        ) : (
          verdictText(decision).replace(/^a /, "A ").replace(/^./, (c) => c.toUpperCase())
        )}
      </div>
      <div className="actions">
        <button className="primary" onClick={onDone}>Continue</button>
      </div>
    </div>
  );
}
