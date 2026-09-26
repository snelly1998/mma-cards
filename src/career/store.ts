// Career save, kept in IndexedDB so it survives reloads. One save slot for now.

import { DEFAULT_CONFIG, freshAreas } from "../engine";
import type { GameState } from "../engine";
import { completeCard, logCard, newCircuit, playerBout, signBout, fighter } from "./circuit";
import type { Circuit, Method, Outcome } from "./circuit";
import { GYMS, joinGym, money, newTraining, payday, train } from "./gyms";
import type { Attribute, GymId, Payday, Training } from "./gyms";
import type { Home } from "./places";
import { lookFromName } from "../sprites/face";
import type { FaceLook } from "../sprites/face";
import { addStats, emptyStats } from "../ui/stats";
import type { FighterStats } from "../ui/stats";

export interface Career {
  name: string;
  /** How your fighter looks in the cage. */
  look: FaceLook;
  /** The country you represent and the region whose amateur league you fight in (unset on careers from before). */
  home?: Home;
  /** The amateur circuit: the other fighters, the rankings and the cards. */
  circuit: Circuit;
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
   * back up from there. Right after signing there's no `state` yet, just `signed`: the card in between has been fought
   * and the fight waits on the hub for you to advance to it. (Older saves with neither can't be resumed and go down as
   * thrown in.)
   */
  inFight: { opponentId: string; opponent: string; title: boolean; signed?: boolean; state?: GameState } | null;
  /** Your gym, your money and your training points. */
  training: Training;
  /** What your last fight paid (null before your first). */
  payday: Payday | null;
  /** Messages waiting on the hub until you dismiss them, oldest first. */
  notices: Notice[];
}

export interface Notice {
  from: string;
  text: string;
}

export type { Method, Outcome };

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
    if (!c) return null;
    const career: Career = { ...newCareer(c.name, c.look ?? lookFromName(c.name)), ...c, history: (c.history ?? []).map((h) => ({ ...h, method: h.method ?? "decision", title: h.title ?? false })) };
    // A fight from the old contract ladder (no opponent on the circuit) can't be picked back up: the ladder's gone.
    if (career.inFight && !career.inFight.opponentId) career.inFight = null;
    // Saves from before the circuit kept its books only have the last card's results to start them from.
    if (!career.circuit.log) career.circuit = { ...career.circuit, log: career.circuit.last ? logCard(career.circuit.last) : [] };
    // Saves from before the card in between was held have none yet.
    if (career.circuit.interim === undefined) career.circuit = { ...career.circuit, interim: null };
    // Saves from before training: paid for every fight so far as if at Coach Davis', with a point for each.
    if (!c.training) {
      let t = newTraining();
      let wins = 0;
      for (const h of career.history.slice().reverse()) {
        t = payday(t, wins, h.outcome).training;
        if (h.outcome === "win") wins++;
      }
      career.training = t;
    }
    // A fight saved from before fighters had their own stamina and body-area maxes.
    const state = career.inFight?.state;
    if (state && state.fighters.some((f) => f.maxStamina === undefined)) {
      career.inFight = {
        ...career.inFight!,
        state: { ...state, fighters: state.fighters.map((f) => ({ ...f, maxStamina: f.maxStamina ?? DEFAULT_CONFIG.maxStamina, maxAreas: f.maxAreas ?? freshAreas(state.config) })) as GameState["fighters"] },
      };
    }
    return career;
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

/** A new fighter on a freshly generated circuit, signed with Coach Davis. (Old saves without a circuit get one this way too.) */
export function newCareer(name: string, look: FaceLook, home?: Home): Career {
  return {
    name, look, home, circuit: newCircuit(Date.now() >>> 0), wins: 0, losses: 0, draws: 0, history: [], totals: emptyStats(), against: emptyStats(), inFight: null,
    training: newTraining(),
    payday: null,
    notices: [{
      from: "Coach Davis",
      text: `Welcome to the studio, ${name}! Training here's free. After every fight we'll work on one thing: your health, your gas tank, or toughening up your head, body or legs. Win some purses and you can move on to a real gym. Now go pick a fight.`,
    }],
  };
}

/** Sign up with another gym, if you can afford it. */
export function changeGym(c: Career, id: GymId): Career {
  const training = joinGym(c.training, id);
  return training ? { ...c, training } : c;
}

/** Put a training point into an attribute. */
export function spendPoint(c: Career, attr: Attribute): Career {
  const training = train(c.training, attr);
  return training ? { ...c, training } : c;
}

export function dismissNotice(c: Career, index: number): Career {
  return { ...c, notices: c.notices.filter((_, i) => i !== index) };
}

/** Sign to fight `opponentId` on the next card: the card in between is fought now, yours when you advance to it. */
export function signFight(c: Career, opponentId: string): Career {
  const circuit = signBout(c.circuit, opponentId);
  return { ...c, circuit, inFight: { opponentId, opponent: fighter(circuit, opponentId)!.name, title: playerBout(circuit)!.title, signed: true } };
}

/** The career with the signed fight saved as of `state`: when it starts, and after every turn. */
export function fightProgress(c: Career, state: GameState): Career {
  if (!c.inFight) return c;
  const { signed: _, ...fight } = c.inFight;
  return { ...c, inFight: { ...fight, state } };
}

export interface FightResult {
  opponent: string;
  title: boolean;
  outcome: Outcome;
  method: Method;
  /** Your stats and the opponent's for this fight (none for a fight abandoned from an old save). */
  mine?: FighterStats;
  theirs?: FighterStats;
}

/** The career after your fight: on your record, and the rest of the card played out around it. */
export function recordFight(c: Career, r: FightResult): Career {
  const paid = payday(c.training, c.wins, r.outcome);
  const dropped = paid.payday.droppedFrom;
  return {
    ...c,
    training: paid.training,
    payday: paid.payday,
    notices: dropped
      ? [...c.notices, { from: "Coach Davis", text: `${GYMS[dropped].name} let you go: you couldn't cover their ${money(GYMS[dropped].fee)} fee. My door's always open. Back to the mats with me, free of charge.` }]
      : c.notices,
    circuit: completeCard(c.circuit, r),
    wins: c.wins + (r.outcome === "win" ? 1 : 0),
    losses: c.losses + (r.outcome === "loss" ? 1 : 0),
    draws: c.draws + (r.outcome === "draw" ? 1 : 0),
    history: [{ opponent: r.opponent, outcome: r.outcome, method: r.method, title: r.title, at: Date.now() }, ...c.history],
    totals: r.mine ? addStats(c.totals, r.mine) : c.totals,
    against: r.theirs ? addStats(c.against, r.theirs) : c.against,
    inFight: null,
  };
}
