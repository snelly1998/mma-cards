// Career save, kept in IndexedDB so it survives reloads. One save slot for now.

import { DEFAULT_CONFIG, freshAreas } from "../engine";
import type { GameState } from "../engine";
import { PLAYER, REGIONALS_AT, REGIONALS_WINS, RETIRE_AGE, champion, completeCard, fighter, migrateCircuit, newCircuit, playerBout, promote, recordOf, retiredAfter, signBout } from "./circuit";
import type { Circuit, FighterRecord, Level, Method, Outcome } from "./circuit";
import { awardAchievements, winStreak } from "./achievements";
import { addPopularity, newPopularity, popularityGain } from "./popularity";
import type { Popularity } from "./popularity";
import { CONTRACTS, DEFENSE_BONUS, TOP_TEN } from "./contracts";
import { GYMS, buildOf, joinGym, money, newTraining, payday, train } from "./gyms";
import type { Attribute, FighterBuild, GymId, Payday, Training } from "./gyms";
import { XP_PER_WIN, learn, levelUp, newMoves, normalizeMoves, setCopies } from "./moves";
import type { Moves } from "./moves";
import { leagueName } from "./places";
import type { Home } from "./places";
import { lookFromName } from "../sprites/face";
import type { FaceLook } from "../sprites/face";
import { addStats, emptyStats } from "../ui/stats";
import type { FighterStats } from "../ui/stats";

export interface Career {
  name: string;
  /** How your fighter looks in the cage. */
  look: FaceLook;
  /** The country you represent and the region whose leagues you fight in (unset on careers from before). */
  home?: Home;
  /** The circuit: the amateurs and the regional promotion, their fighters and rankings, and the cards. */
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
  /** Your XP, the moves you know and how far they're trained, and your loadout. */
  moves: Moves;
  /** Achievements reached, by id, with when (ms since the epoch). */
  achievements: Record<string, number>;
  /** How much the fans care about you (it doesn't do anything yet). */
  popularity: Popularity;
  /** What your last fight paid (null before your first). */
  payday: Payday | null;
  /** Messages waiting on the hub until you dismiss them, oldest first. */
  notices: Notice[];
}

export interface Notice {
  from: string;
  text: string;
  /** A notice you can act on, not just dismiss: the regional promotion's contract offer. */
  action?: "signRegional";
}

export type { Method, Outcome };

export interface FightRecord {
  opponent: string;
  outcome: Outcome;
  method: Method;
  title: boolean;
  at: number;
  /** The league it was in (unset on fights from before the regional promotion: amateur). */
  level?: Level;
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
    // Saves from before the regional promotion: their league becomes the amateurs, with the calendar up to this month.
    career.circuit = migrateCircuit(career.circuit, thisMonth());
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
    // Saves from before moves: the starter moves, and the XP they'd have earned for their wins so far.
    career.moves = c.moves ? normalizeMoves(c.moves) : newMoves(career.wins * XP_PER_WIN);
    // Saves from before popularity: every fight so far counted as it would have been.
    if (!c.popularity) {
      let p = newPopularity();
      let streak = 0;
      for (const h of career.history.slice().reverse()) {
        streak = h.outcome === "win" ? streak + 1 : 0;
        p = addPopularity(p, popularityGain(h.level ?? "amateur", h.outcome, h.method, h.title, streak));
      }
      career.popularity = p;
    }
    // Saves from before achievements get the ones they've already earned (and their XP).
    if (!c.achievements) return awardAchievements({ ...career, achievements: {} });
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

/**
 * Name your fighter GSP and they're built like a tank, for testing the career: the regionals, contracts, title fights.
 * (Throw in the towel to lose one.)
 */
export const GSP = { health: 1000, stamina: 1000 };

export function isGsp(name: string): boolean {
  return name.trim().toUpperCase() === "GSP";
}

/** Your fighter as they fight: as trained, unless they're GSP. */
export function playerBuild(c: Career): FighterBuild {
  const build = buildOf(c.training);
  return isGsp(c.name) ? { ...build, ...GSP } : build;
}

/** This month, counted from year 0: the calendar the circuit keeps. */
function thisMonth(): number {
  const now = new Date();
  return now.getFullYear() * 12 + now.getMonth();
}

/** A new fighter, `age` years old, on a freshly generated circuit starting this month, signed with Coach Davis. */
export function newCareer(name: string, look: FaceLook, home?: Home, age?: number): Career {
  return {
    name, look, home, circuit: newCircuit(Date.now() >>> 0, { start: thisMonth(), age }), wins: 0, losses: 0, draws: 0, history: [], totals: emptyStats(), against: emptyStats(), inFight: null,
    training: newTraining(),
    moves: newMoves(),
    achievements: {},
    popularity: newPopularity(),
    payday: null,
    notices: [{
      from: "Coach Davis",
      text: `Welcome to the studio, ${name}! Training here's free. After every fight we'll work on one thing: your health, your gas tank, or toughening up your head, body or legs. Every win earns you XP to learn a new move or sharpen one you know. Win some purses and you can move on to a real gym. Now go pick a fight.`,
    }],
  };
}

/** Your amateur record, and your pro (regional) record once you've signed: kept apart, never added together. */
export function playerRecords(c: Career): { amateur: FighterRecord; pro: FighterRecord | null } {
  return {
    amateur: recordOf(c.circuit, PLAYER, "amateur"),
    pro: PLAYER in c.circuit.divisions.regional.records ? recordOf(c.circuit, PLAYER, "regional") : null,
  };
}

/** "5-1" or "5-1-1". */
export function recordLine(r: FighterRecord): string {
  return `${r.wins}-${r.losses}${r.draws ? `-${r.draws}` : ""}`;
}

/** How your career reads in one line: pro record first once you have one. */
export function recordSummary(c: Career): string {
  const { amateur, pro } = playerRecords(c);
  return pro ? `Pro ${recordLine(pro)} · amateur ${recordLine(amateur)}` : `Amateur ${recordLine(amateur)}`;
}

/** Sign up with another gym, if you can afford it. */
export function changeGym(c: Career, id: GymId): Career {
  const training = joinGym(c.training, id);
  return training ? awardAchievements({ ...c, training }) : c;
}

/** Put a training point into an attribute. */
export function spendPoint(c: Career, attr: Attribute): Career {
  const training = train(c.training, attr);
  return training ? { ...c, training } : c;
}

/** Learn a move for 1 XP, if your gym can teach it. */
export function learnMove(c: Career, id: string): Career {
  const moves = learn(c.moves, id, GYMS[c.training.gym].tier);
  return moves ? awardAchievements({ ...c, moves }) : c;
}

/** Train a known move up a level for 1 XP. */
export function levelMove(c: Career, id: string): Career {
  const moves = levelUp(c.moves, id);
  return moves ? awardAchievements({ ...c, moves }) : c;
}

/** Carry `n` copies of a known move in your loadout. */
export function setMoveCopies(c: Career, id: string, n: number): Career {
  const moves = setCopies(c.moves, id, n);
  return moves ? { ...c, moves } : c;
}

export function dismissNotice(c: Career, index: number): Career {
  return { ...c, notices: c.notices.filter((_, i) => i !== index) };
}

/** Sign to fight `opponentId` on the next card: the card in between is fought now, yours when you advance to it. */
export function signFight(c: Career, opponentId: string): Career {
  const circuit = signBout(c.circuit, opponentId);
  return {
    ...c,
    circuit,
    notices: [...c.notices, ...retirementNews(c, circuit)],
    inFight: { opponentId, opponent: fighter(circuit, opponentId)!.name, title: playerBout(circuit)!.title, signed: true },
  };
}

/** Take the regional promotion's contract: you're off the amateur circuit for good. */
export function signRegional(c: Career): Career {
  const circuit = promote(c.circuit);
  if (circuit === c.circuit) return c;
  const promotion = leagueName(c.home, "regional");
  const deal = CONTRACTS.prospect;
  return awardAchievements({
    ...c,
    circuit,
    notices: [
      ...c.notices.filter((n) => n.action !== "signRegional"),
      { from: promotion, text: `Welcome to the ${promotion}, ${c.name}. You start unranked on a prospect's deal: ${deal.fights} fights, and win at least ${deal.keep} to be offered another. Break into the top ${TOP_TEN} and we'll talk about a bigger one.` },
    ],
  });
}

/** Word of anyone at your level who retired on the cards held since `before`. */
function retirementNews(c: Career, after: Circuit): Notice[] {
  const cards = Array.from({ length: after.held - c.circuit.held }, (_, i) => c.circuit.held + 1 + i);
  const gone = cards.flatMap((n) => retiredAfter(after, n)).filter((f) => f.level === after.level);
  return gone.map((f) => {
    const wasChamp = champion(c.circuit, f.level) === f.id;
    return {
      from: leagueName(c.home, after.level),
      text: `${wasChamp ? "Champion " : ""}${f.name} has retired at ${RETIRE_AGE}${wasChamp ? ", leaving the belt vacant: the two best ranked who won their last fight will fight for it" : ""}. ${fighter(after, f.replacedBy!)!.name} joins the rankings in their place.`,
    };
  });
}

/** What's changed for you on the circuit after a fight: a call-up, a new deal, being cut, or retiring. */
function careerNews(c: Career, after: Circuit): Notice[] {
  const before = c.circuit;
  const promotion = leagueName(c.home, "regional");
  const news: Notice[] = [];
  if (after.callUp && !before.callUp) {
    const me = recordOf(after, PLAYER, "amateur");
    const why = champion(after, "amateur") === PLAYER ? "You hold the amateur belt"
      : me.losses + me.draws === 0 && me.wins >= REGIONALS_AT ? `You're ${me.wins}-0`
      : `${me.wins}-${me.losses}${me.draws ? `-${me.draws}` : ""} with ${REGIONALS_WINS}+ wins`;
    const deal = CONTRACTS.prospect;
    news.push({
      from: promotion,
      text: `${why}, ${c.name}, and we've noticed. We'd like to sign you: a prospect's deal, ${deal.fights} fights, win at least ${deal.keep} to be offered another. No rush: the offer stands if you want to keep fighting as an amateur.`,
      action: "signRegional",
    });
  }
  const k = after.contract;
  if (after.over === "cut") {
    const old = before.contract!;
    const terms = CONTRACTS[old.kind];
    news.push({ from: promotion, text: `You won ${k!.wins} of your ${terms.fights} fights on your ${terms.label.toLowerCase()}, and needed ${terms.keep}. We're letting you go. That's the end of the road, ${c.name}.` });
  } else if (k && before.contract && k.fought === 0) {
    const terms = CONTRACTS[k.kind];
    const text = k.kind === "champion"
      ? `A champion's deal: ${terms.fights} fights, guaranteed, and a ${DEFENSE_BONUS * 100}% bonus on the purse every time you keep the belt.`
      : k.kind === "ranked"
        ? `You're in the top ${TOP_TEN}. A ranked deal: ${terms.fights} fights, and win ${terms.keep} of them to be offered another.`
        : `Another prospect's deal: ${terms.fights} fights, and win at least ${terms.keep} to be offered another.`;
    news.push({ from: promotion, text: `New contract, ${c.name}. ${text}` });
  }
  if (after.over === "retired" && !before.over) {
    news.push({ from: "Coach Davis", text: `You're ${RETIRE_AGE}, ${c.name}. Time to hang up the gloves. What a career.` });
  }
  return news;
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

/**
 * The career after your fight: paid (half as much again for a regional champion who keeps the belt), on your record,
 * and the rest of the card played out around it.
 */
export function recordFight(c: Career, r: FightResult): Career {
  const { level } = c.circuit;
  const defended = level === "regional" && r.title && r.outcome === "win" && champion(c.circuit) === PLAYER;
  const paid = payday(c.training, recordOf(c.circuit, PLAYER).wins, r.outcome, { level, defended });
  const dropped = paid.payday.droppedFrom;
  const circuit = completeCard(c.circuit, r);
  const history: FightRecord[] = [{ opponent: r.opponent, outcome: r.outcome, method: r.method, title: r.title, at: Date.now(), level }, ...c.history];
  const streak = winStreak({ ...c, history });
  return awardAchievements({
    ...c,
    popularity: addPopularity(c.popularity, popularityGain(level, r.outcome, r.method, r.title, streak)),
    training: paid.training,
    moves: r.outcome === "win" ? { ...c.moves, xp: c.moves.xp + XP_PER_WIN } : c.moves,
    payday: paid.payday,
    notices: [
      ...c.notices,
      ...(dropped ? [{ from: "Coach Davis", text: `${GYMS[dropped].name} let you go: you couldn't cover their ${money(GYMS[dropped].fee)} fee. My door's always open. Back to the mats with me, free of charge.` }] : []),
      ...careerNews(c, circuit),
      ...retirementNews(c, circuit),
    ],
    circuit,
    wins: c.wins + (r.outcome === "win" ? 1 : 0),
    losses: c.losses + (r.outcome === "loss" ? 1 : 0),
    draws: c.draws + (r.outcome === "draw" ? 1 : 0),
    history,
    totals: r.mine ? addStats(c.totals, r.mine) : c.totals,
    against: r.theirs ? addStats(c.against, r.theirs) : c.against,
    inFight: null,
  }, r);
}
