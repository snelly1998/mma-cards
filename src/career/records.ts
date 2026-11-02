// The record books: each league's title history and its record holders, read off the circuit's books (`Circuit.log`).
// Pure: nothing here is saved, so careers from before the record books read right too.

import { DIVISIONS, LEVELS, fighter, levelOf, levelRank } from "./circuit";
import type { Circuit, Level, LoggedBout, Method } from "./circuit";
import { ROUND_SECONDS } from "../engine/stats";

/** How a reign ended: still going, beaten in a title fight, or the belt left behind (moved up, retired, or just gone). */
export type ReignEnd =
  | { kind: "current" }
  | { kind: "lost"; card: number; to: string; method: Method }
  | { kind: "vacated"; reason: "retired" | "moved up" | "moved down" | "left"; card?: number };

/** One champion's time with a league's belt. */
export interface Reign {
  champion: string;
  /** The card they won it on, and how (unset for the league's first champion, who held it when the books began). */
  card?: number;
  won?: { from: string | null; method: Method };
  /** Successful title defenses in this reign. */
  defenses: number;
  end: ReignEnd;
}

/** Whether someone fought in a bout. */
function inBout(b: LoggedBout, id: string): boolean {
  return b.red === id || b.blue === id;
}

/**
 * A league's champions, first first. The books start with the top-ranked fighter holding the belt (their id is the
 * division's prefix and 1). After that, a title fight the champion's in is a defense or a new champion, and one they're
 * not in means they'd left the belt vacant.
 */
export function titleHistory(c: Circuit, level: Level): Reign[] {
  const first = `${DIVISIONS[level].prefix}1`;
  const reigns: Reign[] = [];
  let reign: Reign | null = fighter(c, first) ? { champion: first, defenses: 0, end: { kind: "current" } } : null;
  const vacate = (r: Reign, before: number) => {
    const f = fighter(c, r.champion);
    const retired = f?.retired !== undefined && f.retired < before;
    // Where they went: wherever they are now, or (if they've since come back) wherever else they've fought.
    const now = levelRank(levelOf(c, r.champion)) - levelRank(level);
    const foughtAbove = LEVELS.some((l) => levelRank(l) > levelRank(level) && c.divisions[l].records[r.champion]);
    const reason = retired ? "retired" : now > 0 || (now === 0 && foughtAbove) ? "moved up" : now < 0 ? "moved down" : "left";
    r.end = { kind: "vacated", reason, card: retired ? f!.retired : undefined };
  };
  for (const b of c.log) {
    if (b.level !== level || !b.title) continue;
    if (reign && inBout(b, reign.champion)) {
      if (b.winner === reign.champion) reign.defenses++;
      else if (b.winner !== "draw") {
        reign.end = { kind: "lost", card: b.card, to: b.winner, method: b.method };
        reigns.push(reign);
        reign = { champion: b.winner, card: b.card, won: { from: reign.champion, method: b.method }, defenses: 0, end: { kind: "current" } };
      }
      continue;
    }
    // For the vacant belt: whoever held it had gone.
    if (reign) {
      vacate(reign, b.card + 1);
      reigns.push(reign);
      reign = null;
    }
    if (b.winner !== "draw") reign = { champion: b.winner, card: b.card, won: { from: null, method: b.method }, defenses: 0, end: { kind: "current" } };
  }
  if (reign) {
    if (c.divisions[level].vacant) vacate(reign, Infinity);
    reigns.push(reign);
  }
  return reigns;
}

/** A record and who holds it: `value` to show, and a line on how they set it. */
export interface RecordHolder {
  label: string;
  holder: string | null;
  value: string;
  detail?: string;
}

/** Seconds into the fight a bout ended (null for bouts from before times were kept). */
function elapsed(b: LoggedBout): number | null {
  return b.round ? (b.round - 1) * ROUND_SECONDS + (b.seconds ?? 0) : null;
}

/**
 * Who leads a count kept bout by bout: the first to reach the top number holds the record (a tie doesn't take it).
 * `add` says how much a bout adds to whom.
 */
function leader(bouts: LoggedBout[], add: (b: LoggedBout) => string[]): { id: string; count: number } | null {
  const counts: Record<string, number> = {};
  let best: { id: string; count: number } | null = null;
  for (const b of bouts) {
    for (const id of add(b)) {
      counts[id] = (counts[id] ?? 0) + 1;
      if (!best || counts[id] > best.count) best = { id, count: counts[id] };
    }
  }
  return best;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A league's record book: the most wins, finishes, title wins and defenses, the longest streak, and the fastest finish. */
export function recordBook(c: Circuit, level: Level): RecordHolder[] {
  const bouts = c.log.filter((b) => b.level === level && !b.tfcs);
  const won = (b: LoggedBout) => (b.winner === "draw" ? [] : [b.winner]);
  const finish = (b: LoggedBout) => b.method === "KO" || b.method === "submission" || b.method === "pin";
  const count = (label: string, one: string, add: (b: LoggedBout) => string[], many?: string): RecordHolder => {
    const l = leader(bouts, add);
    return { label, holder: l?.id ?? null, value: l ? plural(l.count, one, many) : "—" };
  };

  // Most wins: everyone's record in the league, the wins they came in with included, as the rankings show them.
  const records = Object.entries(c.divisions[level].records);
  const [mostWins] = records.sort(([, a], [, b]) => b.wins - a.wins || a.losses - b.losses);
  const wins: RecordHolder = mostWins && mostWins[1].wins > 0
    ? { label: "Most wins", holder: mostWins[0], value: plural(mostWins[1].wins, "win"), detail: `${mostWins[1].wins}-${mostWins[1].losses}-${mostWins[1].draws}` }
    : { label: "Most wins", holder: null, value: "—" };

  // The longest run of wins on the books, broken by a loss or a draw.
  const run: Record<string, number> = {};
  let streak: { id: string; count: number } | null = null;
  for (const b of bouts) {
    for (const id of [b.red, b.blue]) {
      run[id] = b.winner === id ? (run[id] ?? 0) + 1 : 0;
      if (run[id] > (streak?.count ?? 0)) streak = { id, count: run[id] };
    }
  }

  const reigns = titleHistory(c, level);
  const defended = reigns.reduce<Reign | null>((best, r) => (r.defenses > (best?.defenses ?? 0) ? r : best), null);

  let fastest: { b: LoggedBout; t: number } | null = null;
  for (const b of bouts) {
    const t = elapsed(b);
    if (finish(b) && b.winner !== "draw" && t !== null && (!fastest || t < fastest.t)) fastest = { b, t };
  }

  return [
    wins,
    count("Most finishes", "finish", (b) => (finish(b) ? won(b) : []), "finishes"),
    count("Most KOs", "KO", (b) => (b.method === "KO" ? won(b) : [])),
    count("Most submissions", "submission", (b) => (b.method === "submission" ? won(b) : [])),
    count("Most title fight wins", "win", (b) => (b.title ? won(b) : [])),
    defended
      ? { label: "Most title defenses", holder: defended.champion, value: plural(defended.defenses, "defense"), detail: "in one reign" }
      : { label: "Most title defenses", holder: null, value: "—" },
    streak ? { label: "Longest win streak", holder: streak.id, value: plural(streak.count, "win") } : { label: "Longest win streak", holder: null, value: "—" },
    fastest
      ? { label: "Fastest finish", holder: fastest.b.winner, value: `R${fastest.b.round} ${clock(fastest.b.seconds ?? 0)}`, detail: fastest.b.method === "KO" ? "KO/TKO" : "Submission" }
      : { label: "Fastest finish", holder: null, value: "—" },
  ];
}

/** Seconds on a round's clock as "1:23". */
function clock(t: number): string {
  return `${Math.floor(t / 60)}:${String(Math.round(t) % 60).padStart(2, "0")}`;
}
