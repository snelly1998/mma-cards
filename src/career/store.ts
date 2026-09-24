// Career save, kept in IndexedDB so it survives reloads. One save slot for now.

import type { GameState } from "../engine";
import { lookFromName } from "../sprites/face";
import type { FaceLook } from "../sprites/face";
import { addStats, emptyStats } from "../ui/stats";
import type { FighterStats } from "../ui/stats";

export interface Career {
  name: string;
  /** How your fighter looks in the cage. */
  look: FaceLook;
  /** How many rungs of the ladder have been beaten (index of the next contract). */
  beaten: number;
  wins: number;
  losses: number;
  draws: number;
  /** Every fight, most recent first. */
  history: FightRecord[];
  /** Your numbers summed over every fight, and your opponents' against you. */
  totals: FighterStats;
  against: FighterStats;
  /**
   * Set while a career fight is on, with the fight as of the last turn, so closing the tab mid-fight lets you pick it
   * back up from there. (Older saves have no `state`: those fights can't be resumed and go down as thrown in.)
   */
  inFight: { rung: number; opponent: string; state?: GameState } | null;
}

export type Outcome = "win" | "loss" | "draw";
/** How it ended: the engine's reasons, or "towel" for a forfeit. */
export type Method = "KO" | "submission" | "decision" | "towel";

export interface FightRecord {
  opponent: string;
  outcome: Outcome;
  method: Method;
  title: boolean;
  at: number;
}

const DB = "king-of-the-hexagon";
const STORE = "career";
const SLOT = "current";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/** The saved career, or null if there isn't one (or storage is unavailable, e.g. some private windows). */
export async function loadCareer(): Promise<Career | null> {
  try {
    const c = await run<Career | undefined>("readonly", (s) => s.get(SLOT));
    // Fill in anything an older save is missing.
    // (Saves from before looks were chosen get one that stays the same for their name.)
    return c ? { ...newCareer(c.name, c.look ?? lookFromName(c.name)), ...c, history: (c.history ?? []).map((h) => ({ ...h, method: h.method ?? "decision", title: h.title ?? false })) } : null;
  } catch {
    return null;
  }
}

export async function saveCareer(c: Career): Promise<void> {
  try {
    await run("readwrite", (s) => s.put(c, SLOT));
  } catch {
    // Storage blocked: the career still works for this session, it just won't be there next time.
  }
}

export async function deleteCareer(): Promise<void> {
  try {
    await run("readwrite", (s) => s.delete(SLOT));
  } catch {
    // Nothing to delete.
  }
}

export function newCareer(name: string, look: FaceLook): Career {
  return { name, look, beaten: 0, wins: 0, losses: 0, draws: 0, history: [], totals: emptyStats(), against: emptyStats(), inFight: null };
}

/** The career once a ladder fight has started. */
export function startFight(c: Career, rung: number, opponent: string, state: GameState): Career {
  return { ...c, inFight: { rung, opponent, state } };
}

/** The career with the fight in progress saved as of `state`. */
export function fightProgress(c: Career, state: GameState): Career {
  return c.inFight ? { ...c, inFight: { ...c.inFight, state } } : c;
}

export interface FightResult {
  rung: number;
  opponent: string;
  title: boolean;
  outcome: Outcome;
  method: Method;
  /** Your stats and the opponent's for this fight (none for a fight abandoned from an old save). */
  mine?: FighterStats;
  theirs?: FighterStats;
}

/** The career after one fight on the ladder. Beating the next contract moves you up a rung. */
export function recordFight(c: Career, r: FightResult): Career {
  return {
    ...c,
    beaten: r.outcome === "win" && r.rung === c.beaten ? c.beaten + 1 : c.beaten,
    wins: c.wins + (r.outcome === "win" ? 1 : 0),
    losses: c.losses + (r.outcome === "loss" ? 1 : 0),
    draws: c.draws + (r.outcome === "draw" ? 1 : 0),
    history: [{ opponent: r.opponent, outcome: r.outcome, method: r.method, title: r.title, at: Date.now() }, ...c.history],
    totals: r.mine ? addStats(c.totals, r.mine) : c.totals,
    against: r.theirs ? addStats(c.against, r.theirs) : c.against,
    inFight: null,
  };
}
