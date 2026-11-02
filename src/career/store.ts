// Career save, kept in IndexedDB so it survives reloads. One save slot for now.

import { DEFAULT_CONFIG, LOUD_LOSS_POP, PERK_INDEX, boutLength, freshAreas } from "../engine";
import type { GameState } from "../engine";
import {
  LEVELS, OFFER_STREAK, OFFER_TOP, PLAYER, RANKED, REGIONALS_AT, REGIONALS_WINS, RETIRE_AGE, SNELLATOR_POPULARITY, UHC_POPULARITY, champion, completeCard,
  arriveAt, callOut, monthLabel, catchUp, keptBeltLapsesNext, enterMma, fighter, giveUpBelt, leaveWeight, levelRank, migrateCircuit, monthOf, movedAfter, newCircuit, opensYear, ageOf, playerBout, promote, rankLabel, rankOf, recordOf, refreshBids, retiredAfter, signBout,
  STRIP_AFTER, STRIPPED_TO, bustFighter, bustedAfter, stripBelt, fastTracked, finishesAt, shortNoticeCall, signShortNotice as shortNoticeBout, withBid, sitOut, stripsNext, LEGEND_PREFIX, newPlayer, retirePlayer, completeCardWithout, divisionOf, isRival, oldFoes, opponentIn,
} from "./circuit";
import type { Circuit, FighterRecord, Level, Method, Outcome, ShortNotice } from "./circuit";
import { awardAchievements, winStreak } from "./achievements";
import { BONUS_NAMES, BONUS_POP, fightBonuses } from "./bonuses";
import { LEAGUE_PROFILE, LOSS_POP, addPopularity, newPopularity, popularityGain } from "./popularity";
import { SPONSOR_INDEX, declineDeal, sponsorOffer, newOffers, newSponsorships, settleDeals, signDeal } from "./sponsors";
import type { Sponsorships } from "./sponsors";
import type { Popularity } from "./popularity";
import { CONTRACTS, DEFENSE_BONUS, TOP_TEN } from "./contracts";
import { DECLINE_AGE, GYMS, PURSE_BASE, age, buildOf, camp, joinGym, money, newTraining, payday, purse, starPurse, train } from "./gyms";
import type { Attribute, FighterBuild, GymId, Payday, Training } from "./gyms";
import { XP_PER_WIN, learn, levelUp, newMoves, normalizeMoves, perkSlots, setCopies, togglePerk } from "./moves";
import type { Moves } from "./moves";
import { CREW_INDEX, cornerBonus, cornerCrew, hire, release } from "./crew";
import type { CrewRole } from "./crew";
import { TheLeague, leagueName, theLeague } from "./places";
import type { Home } from "./places";
import { BOSSES, BOSS_AFTER, BOSS_PURSE, EARLY_FIGHTS, SWITCH_STREAK, WORLDS_FINISH, WORLDS_ROUNDS, bossFor, isWorldsYear, newSport, newWorlds, opponentFor, sportFights, sportLabel, worldsOpponent } from "./sport";
import type { CareerPath, Sport, SportCareer, Worlds } from "./sport";
import { CELEBRITY_LOSSES, MAYWEZZER_DEFENSES, celebritySuperfight, maywezzerSuperfight, superfightAfter, superfightCall, superfightsOf } from "./superfights";
import type { SuperfightKind, Superfights } from "./superfights";
import { MEDALS, PRIZES, ROUNDS, TIERS, abcdField, abcdNext, finishLabel, isAbcdYear, nextAbcdYear } from "./abcd";
import type { Abcd } from "./abcd";
import { AVERAGE, WEIGHT_CLASSES, weightClassOf, weightRange } from "../sprites/build";
import { HALL_OF_FAME, hallOfFame } from "./hallOfFame";
import type { Legend } from "./hallOfFame";
import { lookFromName } from "../sprites/face";
import { wearFight } from "./wear";
import { CYCLES, DOCS, EVENT_TEST_ODDS, TEST_ODDS, banLabel, banTurns, cantStartCycle, cpuCaughtOdds, cycleHealth, detectable, fightTestOdds, juiceOf, randomTestOdds, roll, startCycle, stopCycle, tickJuice, yearsLost } from "./juice";
import type { CycleKind, DocId, Juice } from "./juice";
import type { FaceLook } from "../sprites/face";
import { addStats, emptyStats } from "../ui/stats";
import type { FighterStats } from "../ui/stats";

export interface Career {
  name: string;
  /** How your fighter looks in the cage. */
  look: FaceLook;
  /** The country you represent and the region whose leagues you fight in (unset on careers from before). */
  home?: Home;
  /** The circuit: the amateurs, the regional promotion and the national leagues, their fighters and rankings, and the cards. */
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
  inFight: { opponentId: string; opponent: string; title: boolean; signed?: boolean; state?: GameState; /** A boxing, wrestling or BJJ match, against `sport.next`. */ sport?: Sport; /** A world championships match, against `worlds.next`. */ worlds?: boolean; /** A superfight, against `superfights.offer`. */ superfight?: SuperfightKind; /** A round of the ABCD, against `abcdNext(abcd)`. */ abcd?: boolean; /** A late-replacement fight in the league above, against `shortNotice`. */ shortNotice?: boolean } | null;
  /** Your gym, your money and your training points. */
  training: Training;
  /** Your XP, the moves you know and how far they're trained, and your loadout. */
  moves: Moves;
  /** Achievements reached, by id, with the in-game month they were reached in (months counted from year 0). */
  achievements: Record<string, number>;
  /** How much the fans care about you (it doesn't do anything yet). */
  popularity: Popularity;
  /** What your last fight paid (null before your first). */
  payday: Payday | null;
  /** Your sponsor deals, and the sponsors waiting on an answer. */
  sponsorships: Sponsorships;
  /** After a finish (a KO or submission win), until you've had your say (or your next fight's over): the mic's yours. */
  mic: Mic | null;
  /** Messages waiting on the hub until you dismiss them, oldest first. */
  notices: Notice[];
  /** How the career started (unset on careers from before paths: MMA). */
  path?: CareerPath;
  /** A boxing or wrestling career, while it's on and once it's over (null for MMA from the start). */
  sport?: SportCareer | null;
  /** Your weight class and the ones you've left (unset on careers from before weight classes: see `weightOf`). */
  weight?: Weight;
  /** Your fighters before this one, who retired in this world, oldest first (unset: none). */
  legends?: Legend[];
  /** Fights you were stopped in or dropped twice or more: they leave scars (see wear.ts). Unset: none. */
  badNights?: number;
  /** Wrestling starters: the World Wrestling Championships you're invited to, wrestling in, or went to last (unset: never invited). */
  worlds?: Worlds | null;
  /** Every world championships you wrestled, oldest first: `finish` is an index into `WORLDS_FINISH`. */
  worldsResults?: { year: number; finish: number }[];
  /** Boxing superfights away from the cage: the one on offer, and the ones you've had (unset: none yet). */
  superfights?: Superfights;
  /** The league above calling you in as a late replacement (see `shortNoticeCall`): good for the next card only. */
  shortNotice?: ShortNotice | null;
  /** BJJ starters' ABCDs: the invitations, the one you're in, and how they went (unset: never invited). */
  abcd?: Abcd;
  /** The nicknames you've earned (see `NICKNAMES`), and the one you go by. */
  nicknames?: string[];
  nickname?: string;
  /** Steroid cycling: the cycle you're on, the ones you've taken, failed tests and bans (unset: never touched it). */
  juice?: Juice;
}

/**
 * Weight classes, as indexes into `WEIGHT_CLASSES`: the one you made when you started (your natural class), the one you
 * fight in now (`circuit` is its circuit), and the circuits of the ones you've left, going on without you.
 */
export interface Weight {
  natural: number;
  current: number;
  away: Record<number, Circuit>;
}

/** Your weight classes: a career from before them is in the class its fighter's weight makes, and has never moved. */
export function weightOf(c: Career): Weight {
  if (c.weight) return c.weight;
  const natural = weightClassOf(c.look.weight ?? AVERAGE.weight);
  return { natural, current: natural, away: {} };
}

/** Moving down a weight class costs this much health for every class below your natural one... */
export const CUT_HEALTH = 10;
/** ...and moving up this much power (damage on every attack) for every class above it. */
export const BULK_POWER = 1;
/** The least health a cut can leave you with: no moving down past it. */
export const MIN_CUT_HEALTH = 10;

/** What fighting out of your natural class costs you: health below it, power above it. Back home, nothing. */
export function weightPenalty(c: Career): { health: number; power: number } {
  const { natural, current } = weightOf(c);
  const steps = current - natural;
  return { health: steps < 0 ? -steps * CUT_HEALTH : 0, power: steps > 0 ? steps * BULK_POWER : 0 };
}

/** The boxing or wrestling career you're in now, if you are. */
export function activeSport(c: Career): SportCareer | null {
  return c.sport && !c.sport.over ? c.sport : null;
}

/** The year it is on the circuit's calendar, as of the last card held. */
function yearNow(c: Career): number {
  return Math.floor(monthOf(c.circuit, c.circuit.held) / 12);
}

/** The world championships you're wrestling in now, if you are. */
export function activeWorlds(c: Career): Worlds | null {
  return c.worlds && c.worlds.entered && !c.worlds.over ? c.worlds : null;
}

/** The world championships invitation waiting on an answer: it stands for the year it's for. */
export function worldsInvite(c: Career): Worlds | null {
  const w = c.worlds;
  return w && !w.entered && !w.over && w.year === yearNow(c) && !c.circuit.over ? w : null;
}

/** Started out wrestling, and it's a world championships year: the invitation comes, once a year. */
function withWorldsInvite(c: Career): Career {
  if (c.path !== "wrestling" || c.circuit.over) return c;
  const year = yearNow(c);
  if (!isWorldsYear(year) || c.worlds?.year === year || activeWorlds(c)) return c;
  const worlds = newWorlds(c.sport?.seed ?? 0, year);
  const champ = !c.circuit.away && champion(c.circuit) === PLAYER;
  const text = `${c.name}, you're invited to the ${year} World Wrestling Championships: sixteen of the best wrestlers on the planet, one bracket, wrestling rules. The first rounds are regional and national champions; by the final it's the unicorns, the best there are. ${money(WORLDS_ROUNDS[0].prize)} for every round you win, and ${money(WORLDS_ROUNDS[WORLDS_ROUNDS.length - 1].prize)} with the gold. It takes the place of your next fight${champ ? ", and it counts as a turn without defending your belt" : ""}. The invitation stands until the end of the year.`;
  return { ...c, worlds, notices: [...c.notices, { from: "World Wrestling", text, action: "worlds" }] };
}

/** Say yes to the world championships: they take your next fight's place (the cards go on without you), and then it's the bracket. */
export function enterWorlds(c: Career): Career {
  const w = worldsInvite(c);
  if (!w || c.inFight || suspended(c)) return c;
  const passed = sitOutFight(c, true);
  return { ...passed, worlds: { ...w, entered: true }, notices: passed.notices.filter((n) => n.action !== "worlds") };
}

/** Turn the world championships down: maybe in four years. */
export function declineWorlds(c: Career): Career {
  const w = worldsInvite(c);
  if (!w) return c;
  return { ...c, worlds: { ...w, over: "declined" }, notices: c.notices.filter((n) => n.action !== "worlds") };
}

/** Step on the mat for your next world championships match. */
export function signWorldsMatch(c: Career): Career {
  const w = activeWorlds(c);
  if (!w || c.inFight) return c;
  return { ...c, inFight: { opponentId: w.next.id, opponent: w.next.name, title: w.round === WORLDS_ROUNDS.length - 1, signed: true, worlds: true } };
}

/** The fight the mic's for. */
export interface Mic {
  level: Level;
  outcome: Outcome;
  opponent: string;
}

/** What you do with the mic after a fight. */
export type MicChoice = { kind: "crowd" } | { kind: "callout"; id: string } | { kind: "sponsor"; id: string } | { kind: "nothing" };

/** Playing to the crowd: this much popularity, times the league's profile. */
export const CROWD_POP = 3;

/** The mic only comes out for a finish: a KO or a submission you won. */
export function earnsMic(r: { outcome: Outcome; method: Method }): boolean {
  return r.outcome === "win" && (r.method === "KO" || r.method === "submission" || r.method === "pin");
}
/** A fight against the one you called out counts this many times over for popularity, win or lose. */
export const RIVAL_POP = 2;

export interface Notice {
  from: string;
  text: string;
  /** A notice you can act on, not just dismiss: a league's contract offer (`level`), a sponsor's (`sponsor`), a superfight, the world championships, or the ABCD. */
  action?: "sign" | "sponsor" | "superfight" | "worlds" | "abcd" | "shortNotice";
  level?: Level;
  sponsor?: string;
}

export type { Method, Outcome };

export interface FightRecord {
  opponent: string;
  outcome: Outcome;
  method: Method;
  title: boolean;
  at: number;
  /** The card it was on, for its in-game date (unset on fights the circuit has no record of). */
  card?: number;
  /** The league it was in (unset on fights from before the regional promotion: amateur). */
  level?: Level;
  /** A boxing or wrestling match, not MMA (its `level` is the amateurs', for its purse and popularity). */
  sport?: Sport;
  /** A world championships match: the round it was in. */
  worlds?: string;
  /** A tournament's round, e.g. "ABCD 2027 · Final". */
  event?: string;
  /** A short-notice fight in the league above (`level`): you weren't signed there. */
  shortNotice?: boolean;
  /** When it was (months counted from year 0), and the weight class (unset on fights from before weight classes). */
  month?: number;
  weightClass?: number;
  /** Overturned to a no contest: you (or they) failed the drug test after it. */
  nc?: boolean;
  /** You failed the drug test after it. */
  busted?: boolean;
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
    // Saves from before the national leagues get them, and any offers their popularity and results already earn.
    career.circuit = migrateCircuit(career.circuit, thisMonth());
    career.notices = career.notices.map((n) => ((n.action as string) === "signRegional" ? { ...n, action: "sign", level: "regional" } : n));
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
    career.circuit = refreshBids(career.circuit, career.popularity.score);
    career.history = withCards(career.history, career.circuit);
    career.achievements = inGameAchievements(career);
    career.sponsorships = c.sponsorships ?? newSponsorships();
    career.mic = c.mic ?? null;
    career.weight = weightOf(career);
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
    // Perks picked when wins alone opened four slots: cut back to what your gym gives you now.
    return fitPerks(career);
  } catch {
    return null;
  }
}

/** Fights saved without their card get it from the circuit's log of your bouts (both newest-last there, newest-first here). */
export function withCards(history: FightRecord[], c: Circuit): FightRecord[] {
  const mine = c.log.filter((b) => b.red === PLAYER || b.blue === PLAYER);
  return history.map((h, i) => (h.card !== undefined ? h : { ...h, card: mine[mine.length - 1 - i]?.card }));
}

/**
 * Achievements saved with a real-world time (ms since the epoch) get the in-game month of the fight they came with: the
 * last one on your record by then, or the last card held if there's none.
 */
export function inGameAchievements(c: Career): Record<string, number> {
  const monthAt = (t: number) => {
    const h = c.history.find((h) => h.at <= t && h.card !== undefined);
    return monthOf(c.circuit, h ? h.card! : c.circuit.held);
  };
  return Object.fromEntries(Object.entries(c.achievements).map(([id, t]) => [id, t > 1e9 ? monthAt(t) : t]));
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

/** Your fighter as they fight: as trained (unless they're GSP), less any health a weight cut costs (see `weightPenalty`). */
export function playerBuild(c: Career): FighterBuild {
  const build = buildOf(c.training);
  const built = isGsp(c.name) ? { ...build, ...GSP } : build;
  // A weight cut costs health; a cycle adds some (or costs some, crashing off it).
  const health = cycleHealth(c.juice) - weightPenalty(c).health;
  return health ? { ...built, health: built.health + health } : built;
}

/** The most belts you can hold at once, in different weight classes. */
export const MAX_BELTS = 2;

/**
 * The weight classes whose belt you hold: where you are, and any you've left as champion in the league you're in now
 * (a belt kept in another league can't be defended, and goes when you go back).
 */
export function heldBelts(c: Career): number[] {
  const w = weightOf(c);
  const away = Object.entries(w.away).filter(([, k]) => k.level === c.circuit.level && champion(k) === PLAYER).map(([i]) => Number(i));
  return [...(champion(c.circuit) === PLAYER && !c.circuit.away ? [w.current] : []), ...away].sort((a, b) => a - b);
}

/** Every weight class you've won a belt in, ever (fights from before weight classes were in your natural one). */
export function beltClasses(c: Career): number[] {
  const w = weightOf(c);
  const won = c.history.filter((h) => h.title && h.outcome === "win" && !h.sport).map((h) => h.weightClass ?? w.natural);
  return [...new Set([...won, ...heldBelts(c)])].sort((a, b) => a - b);
}

/** Why you can't move to a weight class now, or null if you can. One class at a time, and only between MMA fights. */
export function cantChangeWeight(c: Career, to: number): string | null {
  const { current } = weightOf(c);
  if (to < 0 || to >= WEIGHT_CLASSES.length) return "There's no weight class there.";
  if (Math.abs(to - current) !== 1) return "One weight class at a time.";
  if (c.circuit.over) return "Your career's over.";
  if (activeSport(c) || c.circuit.away) return "Only MMA has weight classes.";
  if (c.inFight) return "Not with a fight signed.";
  if (c.abcd?.run) return "Not in the middle of the ABCD.";
  if (to < current && playerBuild(c).health - CUT_HEALTH < MIN_CUT_HEALTH) return `You can't cut any more weight: it'd leave you under ${MIN_CUT_HEALTH} health.`;
  return null;
}

/**
 * The cards held in every weight class you've left, up to now where you are: they go on without you. A belt you kept in
 * one goes vacant after `STRIP_AFTER` turns away (see `catchUp`), with a warning the turn before.
 */
function caughtUp(c: Career): Career {
  const w = weightOf(c);
  const keys = Object.keys(w.away).map(Number);
  if (keys.length === 0) return c;
  const month = monthOf(c.circuit, c.circuit.held);
  const away = Object.fromEntries(keys.map((k) => [k, catchUp(w.away[k], month)]));
  const news = keys.flatMap((k): Notice[] => {
    const [was, now] = [w.away[k], away[k]];
    const label = WEIGHT_CLASSES[k].label.toLowerCase();
    if (champion(was) === PLAYER && champion(now) !== PLAYER) {
      return [{ from: leagueName(c.home, was.level), text: `${STRIP_AFTER} turns without defending your ${label} belt, ${c.name}. A champion has to fight: the belt's vacant, and the two best ranked who won their last fight will fight for it.` }];
    }
    if (keptBeltLapsesNext(now) && !keptBeltLapsesNext(was)) {
      return [{ from: leagueName(c.home, now.level), text: `You haven't defended your ${label} belt in ${now.idle} turns, ${c.name}. Come back and defend it next time or it goes vacant.` }];
    }
    return [];
  });
  return { ...c, weight: { ...w, away }, notices: [...c.notices, ...news] };
}

/**
 * Move up or down a weight class: out of your division in this one (a belt you hold goes vacant), and into the same
 * league in the next, at the bottom of its rankings (or straight to a title shot, if you were champion). A class you've
 * fought in before has gone on without you and has your record there waiting; a new one is generated with fighters
 * who make its weight. Your contract, purse and offers come with you. Each class below your natural one costs
 * `CUT_HEALTH`, each above it `BULK_POWER`, and moving back gives it back.
 */
export function changeWeightClass(c: Career, to: number): Career {
  if (cantChangeWeight(c, to)) return c;
  const w = weightOf(c);
  const month = monthOf(c.circuit, c.circuit.held);
  const waiting = w.away[to];
  const target = waiting
    ? catchUp(waiting, month)
    : { ...newCircuit((c.circuit.rng ^ (0x9e3779b9 * (to + 1))) >>> 0, { start: month, away: true, weights: weightRange(to) }), born: c.circuit.born };
  const wasChamp = champion(c.circuit) === PLAYER;
  const home = !!waiting && champion(waiting, c.circuit.level) === PLAYER && waiting.level === c.circuit.level;
  // You keep the belt you're leaving if that still leaves you with no more than `MAX_BELTS`, counting the one you're
  // heading for a shot at.
  const others = heldBelts(c).filter((k) => k !== w.current && k !== to).length;
  const keep = wasChamp && others + 2 <= MAX_BELTS;
  const circuit = arriveAt(target, c.circuit);
  const { [to]: _, ...rest } = w.away;
  const moved: Career = {
    ...c,
    circuit,
    weight: { ...w, current: to, away: { ...rest, [w.current]: leaveWeight(c.circuit, keep) } },
  };
  const label = WEIGHT_CLASSES[to].label.toLowerCase();
  const penalty = weightPenalty(moved);
  const cost = penalty.health ? `The cut costs you ${penalty.health} health` : penalty.power ? `Fighting bigger men costs you ${penalty.power} power on every strike` : "Back at your natural weight, you're at full strength again";
  const where = home
    ? "Welcome back, champ: the belt's still yours, and the contenders are lining up"
    : wasChamp
    ? champion(circuit) === null ? "As a champion, you'll fight for our vacant belt straight away" : `As a champion, you get a title shot straight away: ${fighter(circuit, champion(circuit)!)!.name}, for the belt`
    : waiting ? "Your record here's where you left it, but you start at the bottom of the rankings" : "You start at the bottom of the rankings";
  return {
    ...moved,
    notices: [
      ...c.notices,
      { from: leagueName(c.home, circuit.level), text: `Welcome to ${theLeague(c.home, circuit.level)}'s ${label} division, ${c.name}. ${where}.${!wasChamp ? "" : keep ? ` You keep your ${WEIGHT_CLASSES[w.current].label.toLowerCase()} belt: come back to defend it.` : ` You can only hold ${MAX_BELTS} belts, so your ${WEIGHT_CLASSES[w.current].label.toLowerCase()} belt goes vacant.`}` },
      { from: "Coach Davis", text: `${cost}. ${penalty.health || penalty.power ? `Move back toward your natural weight (${WEIGHT_CLASSES[w.natural].label.toLowerCase()}) and you'll get it back.` : ""}`.trim() },
    ],
  };
}

/** This month, counted from year 0: the calendar the circuit keeps. */
function thisMonth(): number {
  const now = new Date();
  return now.getFullYear() * 12 + now.getMonth();
}

/**
 * A new fighter, `age` years old, on a freshly generated circuit starting this month, signed with Coach Davis. On the
 * MMA path they start in the amateurs; boxing or wrestling, on that sport's ladder, out of the circuit until they switch.
 */
export function newCareer(name: string, look: FaceLook, home?: Home, age?: number, path: CareerPath = "mma"): Career {
  const seed = Date.now() >>> 0;
  return startCareer(name, look, home, path, newCircuit(seed, { start: thisMonth(), age, away: path !== "mma" }), seed);
}

/** A fighter's first day with Coach Davis, on `circuit`. */
function startCareer(name: string, look: FaceLook, home: Home | undefined, path: CareerPath, circuit: Circuit, seed: number): Career {
  const sport = path === "mma" ? null : newSport(path, seed ^ 0x5b0c);
  return {
    name, look, home, path, sport, circuit, wins: 0, losses: 0, draws: 0, history: [], totals: emptyStats(), against: emptyStats(), inFight: null,
    training: newTraining(),
    moves: newMoves(),
    achievements: {},
    popularity: newPopularity(),
    payday: null,
    sponsorships: newSponsorships(),
    mic: null,
    weight: { natural: weightClassOf(look.weight ?? AVERAGE.weight), current: weightClassOf(look.weight ?? AVERAGE.weight), away: {} },
    notices: [{
      from: "Coach Davis",
      text: `Welcome to the studio, ${name}! Training here's free. After every fight we'll work on one thing: your health, your gas tank, or toughening up your head, body or legs. Every win earns you XP to learn a new move or sharpen one you know. Win some purses and you can move on to a real gym. ${sport ? `${sportLabel(sport.sport)}, eh? Each one they put in front of you will be tougher than the last. Lose and it's MMA for you, so don't. Win ${SWITCH_STREAK} in a row and the regional promotion might come calling.${sport.sport === "bjj" ? ` And every four years the ABCD invites the best grapplers in the world, ladder or cage: the next one's in ${nextAbcdYear(yearOf(circuit))}.` : ""}` : "Now go pick a fight."}`,
    }],
  };
}

/** Why your fighter can't retire now, or null if they can: not with a fight signed or under way. */
export function cantRetire(c: Career): string | null {
  return c.inFight ? "Finish your signed fight first." : null;
}

/**
 * Retire your fighter and start a new one in the same world: the leagues, the fighters, the record books and the cards
 * held so far all carry on, in every weight class. The old fighter goes on the books as a retired fighter like any other
 * in every class they fought in (and into the Hall of Fame if they've earned it). The new one starts from scratch, `age`
 * years old as of now, in the same region, in their natural weight class: one the world already has, caught up to now,
 * or a new one.
 */
export function retireInto(old: Career, name: string, look: FaceLook, age: number, path: CareerPath = "mma"): Career {
  if (cantRetire(old)) return old;
  const id = `${LEGEND_PREFIX}${(old.legends?.length ?? 0) + 1}`;
  const sport = old.sport;
  const legend: Legend = {
    id,
    name: old.name,
    look: old.look,
    home: old.home,
    path: old.path,
    ...(sport && { sport: { sport: sport.sport, wins: sport.wins, losses: sport.losses, draws: sport.draws, belt: !!sport.belt } }),
    wins: old.wins,
    losses: old.losses,
    draws: old.draws,
    popularity: old.popularity.score,
    achievements: Object.keys(old.achievements).length,
    ended: old.circuit.over ?? "quit",
  };
  const who = { id, name: old.name, look: old.look, style: old.path === "boxing" ? "boxer" as const : old.path === "bjj" ? "bjj" as const : "wrestler" as const, health: buildOf(old.training).health, country: old.home?.country };
  // Every weight class: retired from the one you're in, and from every other you've fought in (giving up any belt kept there).
  const w = weightOf(old);
  const fought = (k: Circuit) => LEVELS.some((l) => PLAYER in k.divisions[l].records);
  const classes: Record<number, Circuit> = Object.fromEntries([
    [w.current, { ...retirePlayer(old.circuit, who), away: true }],
    ...Object.entries(w.away).map(([k, c]) => [Number(k), fought(c) ? retirePlayer(c, who) : c]),
  ]);
  const legends = [...(old.legends ?? []), legend];
  const natural = weightClassOf(look.weight ?? AVERAGE.weight);
  const month = monthOf(old.circuit, old.circuit.held);
  const seed = (Date.now() ^ old.circuit.rng) >>> 0;
  const start = classes[natural]
    ? catchUp(classes[natural], month)
    : newCircuit((old.circuit.rng ^ (0x9e3779b9 * (natural + 1))) >>> 0, { start: month, away: true, weights: weightRange(natural) });
  const { [natural]: _, ...away } = classes;
  const next = startCareer(name, look, old.home, path, newPlayer(start, { age, away: path !== "mma" }), seed);
  const inducted = hallOfFame(classes[w.current], legends, Object.values(classes)).yours.some((i) => i.id === id && i.inducted);
  const retiredAt = ageOf(classes[w.current], id);
  return {
    ...next,
    legends,
    weight: { natural, current: natural, away },
    notices: [
      { from: "Hall of Fame", text: inducted
        ? `${old.name} retires at ${retiredAt}, and goes straight into the Hall of Fame. You'll find them there, and in the record books, from your Rankings.`
        : `${old.name} retires at ${retiredAt}. They're in the record books for good, but the Hall of Fame takes a belt in a national league (or ${HALL_OF_FAME.regionalDefenses} defenses of the regional one). Maybe the next one.` },
      ...next.notices,
    ],
  };
}

/** Your amateur record, and your pro record (every league above the amateurs, added up) once you've signed: kept apart. */
export function playerRecords(c: Career): { amateur: FighterRecord; pro: FighterRecord | null } {
  // Every weight class you've fought in counts; the streak is the one where you are now.
  const circuits = [c.circuit, ...Object.values(weightOf(c).away)];
  const add = (a: FighterRecord, r: FighterRecord) => ({ ...a, wins: a.wins + r.wins, losses: a.losses + r.losses, draws: a.draws + r.draws });
  const pro = circuits.flatMap((k) => LEVELS.filter((l) => l !== "amateur" && PLAYER in k.divisions[l].records).map((l) => recordOf(k, PLAYER, l)));
  return {
    amateur: circuits.slice(1).filter((k) => PLAYER in k.divisions.amateur.records).reduce((a, k) => add(a, recordOf(k, PLAYER, "amateur")), recordOf(c.circuit, PLAYER, "amateur")),
    pro: pro.length === 0 ? null : pro.reduce(add),
  };
}

/** "5-1" or "5-1-1". */
export function recordLine(r: FighterRecord): string {
  return `${r.wins}-${r.losses}${r.draws ? `-${r.draws}` : ""}`;
}

/** How your career reads in one line: pro record first once you have one (your boxing or wrestling record while that's on). */
export function recordSummary(c: Career): string {
  const sport = activeSport(c);
  if (sport) return `${sportLabel(sport.sport)} ${recordLine({ ...sport, lastCard: 0 })}`;
  const { amateur, pro } = playerRecords(c);
  return pro ? `Pro ${recordLine(pro)} · amateur ${recordLine(amateur)}` : `Amateur ${recordLine(amateur)}`;
}

/** Sign up with another gym, if you can afford it. */
export function changeGym(c: Career, id: GymId): Career {
  const training = joinGym(c.training, id);
  return training ? awardAchievements({ ...c, training }) : c;
}

/** Hire a coach or cutman for your corner, if they'll come (see `cantHire`). */
export function hireCrew(c: Career, id: string): Career {
  const training = hire(c.training, c.popularity.score, id);
  return training ? { ...c, training } : c;
}

/** Let your hired coach or cutman go: the gym's own take over. */
export function releaseCrew(c: Career, role: CrewRole): Career {
  return { ...c, training: release(c.training, role) };
}

/** What your corner gives back between rounds in your next fight. */
export function playerCorner(c: Career) {
  return cornerBonus(cornerCrew(c.training));
}

/** The hired crew who walked over an unpaid fee, each saying so. */
function crewWalked(ids: string[] | undefined): Notice[] {
  return (ids ?? []).map((id) => CREW_INDEX[id]).filter(Boolean).map((m) => ({
    from: m.name,
    text: `No money, no corner. Call me when you can cover my ${money(m.fee)} a fight. ${m.role === "coach" ? "Your gym's coach can have the stool back." : "Good luck with the cuts."}`,
  }));
}

/** Put a training point into an attribute. */
export function spendPoint(c: Career, attr: Attribute): Career {
  const training = train(c.training, attr);
  return training ? { ...c, training } : c;
}

/** Learn a move for its cost in XP, if your gym can teach it. */
export function learnMove(c: Career, id: string): Career {
  const moves = learn(c.moves, id, GYMS[c.training.gym].tier);
  return moves ? awardAchievements({ ...c, moves }) : c;
}

/** Train a known move up a level for its cost in XP. */
export function levelMove(c: Career, id: string): Career {
  const moves = levelUp(c.moves, id);
  return moves ? awardAchievements({ ...c, moves }) : c;
}

/** Carry `n` copies of a known move in your loadout. */
export function setMoveCopies(c: Career, id: string, n: number): Career {
  const moves = setCopies(c.moves, id, n);
  return moves ? { ...c, moves } : c;
}

/**
 * The career with no more perks on than its slots allow: leave the Institute or Dagestan (or get dropped for not covering
 * the fee) and the perks picked last come off, with a word from Coach Davis.
 */
export function fitPerks(c: Career): Career {
  const slots = perkSlots(c.wins, c.training.gym);
  if (c.moves.perks.length <= slots) return c;
  const off = c.moves.perks.slice(slots).map((id) => PERK_INDEX[id]?.name ?? id);
  return {
    ...c,
    moves: { ...c.moves, perks: c.moves.perks.slice(0, slots) },
    notices: [...c.notices, { from: "Coach Davis", text: `Training at ${GYMS[c.training.gym].name}, you've got ${slots} perk slot${slots === 1 ? "" : "s"}: ${off.join(" and ")} ${off.length > 1 ? "are" : "is"} off.` }],
  };
}

export function toggleCareerPerk(c: Career, id: string): Career {
  const moves = togglePerk(c.moves, id, perkSlots(c.wins, c.training.gym));
  return moves ? { ...c, moves } : c;
}

export function dismissNotice(c: Career, index: number): Career {
  return { ...c, notices: c.notices.filter((_, i) => i !== index) };
}

/** Sign to fight `opponentId` on the next card: the card in between is fought now, yours when you advance to it. */
export function signFight(c: Career, opponentId: string): Career {
  if (activeWorlds(c) || c.abcd?.run || suspended(c)) return c;
  const circuit = signBout(c.circuit, opponentId);
  const aged = aging(c, c.training, circuit);
  return withAbcd({
    ...lapseShortNotice(c),
    circuit,
    training: aged.training,
    notices: [...lapseShortNotice(c).notices, ...retirementNews(c, circuit), ...oldFoeNews(c, circuit), ...aged.notices],
    inFight: { opponentId, opponent: fighter(circuit, opponentId)!.name, title: playerBout(circuit)!.title, signed: true },
  });
}

/** Sign for your next boxing or wrestling match: the cards in between are fought now, and time moves on as for MMA. */
export function signSportFight(c: Career): Career {
  const sport = activeSport(c);
  if (!sport || c.inFight || c.circuit.over || activeWorlds(c) || c.abcd?.run || suspended(c)) return c;
  const circuit = signBout(c.circuit, null);
  const aged = aging(c, c.training, circuit);
  const { next } = sport;
  return withAbcd({
    ...c,
    circuit,
    training: aged.training,
    notices: [...c.notices, ...aged.notices],
    inFight: { opponentId: next.id, opponent: next.name, title: !!next.boss, signed: true, sport: sport.sport },
  });
}

/** The year it is on the circuit's calendar, as of the last card held. */
function yearOf(c: Circuit): number {
  return Math.floor(monthOf(c, c.held) / 12);
}

/**
 * A BJJ starter in an ABCD year gets their invitation, once; an invitation not taken up by the year after lapses.
 * Everyone else, and every other year, nothing.
 */
function withAbcd(c: Career): Career {
  if (c.path !== "bjj") return c;
  const year = yearOf(c.circuit);
  const a: Abcd = c.abcd ?? { results: [] };
  if (a.invite != null && a.invite < year) {
    return withAbcd({ ...c, abcd: { ...a, invite: null }, notices: c.notices.filter((n) => n.action !== "abcd") });
  }
  if (!isAbcdYear(year) || (a.invited ?? -Infinity) >= year || a.run || c.circuit.over) return c;
  const entered = a.results.length;
  return {
    ...c,
    abcd: { ...a, invited: year, invite: year },
    notices: [...c.notices, {
      from: "The ABCD",
      text: `${c.name}, the ABCD would like to invite you to the ${year} championship: the best grapplers on the planet, four rounds in one weekend under BJJ rules, from regional standouts to world champions${entered ? "" : ", and maybe a unicorn in the final"}. Gold pays ${money(PRIZES[ROUNDS.length])}, and everyone who makes the podium gets paid. It takes the place of your next fight.`,
      action: "abcd",
    }],
  };
}

/** Take the ABCD's invitation: the bracket's drawn, and your first round's next. Not with a fight signed. */
export function enterAbcd(c: Career): Career {
  const a = c.abcd;
  if (a?.invite == null || c.inFight || c.circuit.over || suspended(c)) return c;
  const run = { year: a.invite, won: 0, field: abcdField(c.circuit.rng ^ 0xabcd, a.invite) };
  return { ...c, abcd: { ...a, invite: null, run }, notices: c.notices.filter((n) => n.action !== "abcd") };
}

/** Turn the ABCD down: no tournament this time. They'll ask again in four years. */
export function declineAbcd(c: Career): Career {
  if (c.abcd?.invite == null) return c;
  return { ...c, abcd: { ...c.abcd, invite: null }, notices: c.notices.filter((n) => n.action !== "abcd") };
}

/** Step onto the mat for your next ABCD round: no cards in between, it's all one weekend. */
export function signAbcdRound(c: Career): Career {
  const next = abcdNext(c.abcd);
  if (!next || c.inFight) return c;
  return { ...c, inFight: { opponentId: next.id, opponent: next.name, title: next.rounds === 5, signed: true, abcd: true } };
}

/**
 * Sit the next fight out: the cards a fight would take are held without you, and you still get your fight camp (the gym's
 * training points, for its fee). A champion who sits out `STRIP_AFTER` turns in a row is stripped of the belt.
 */
export function sitOutFight(c: Career, worlds = false): Career {
  if (c.inFight || c.circuit.over || activeWorlds(c) || c.abcd?.run) return c;
  const fc = camp(c.training);
  return holdTurn(c, fc.training, [
    ...crewWalked(fc.crewLeft),
    {
      from: "Coach Davis",
      text: fc.droppedFrom
        ? `${GYMS[fc.droppedFrom].name} let you go: you couldn't cover their ${money(GYMS[fc.droppedFrom].fee)} fee. We'll do your camp here instead, free of charge: +${fc.points} training point${fc.points > 1 ? "s" : ""}.`
        : suspended(c)
          ? `Another turn on the sidelines. We still trained you at ${GYMS[fc.gym].name}${fc.fee > 0 ? ` (${money(fc.fee)})` : ""}: +${fc.points} training point${fc.points > 1 ? "s" : ""}.`
        : worlds
          ? `The World Championships it is. We'll get you ready at ${GYMS[fc.gym].name}${fc.fee > 0 ? ` (${money(fc.fee)})` : ""}: +${fc.points} training point${fc.points > 1 ? "s" : ""}. Spend them before the first round.`
          : `No fight this time, but no days off either. Your camp at ${GYMS[fc.gym].name}${fc.fee > 0 ? ` (${money(fc.fee)})` : ""}: +${fc.points} training point${fc.points > 1 ? "s" : ""}.`,
    },
  ]);
}

/**
 * A turn without a fight on the circuit (sat out, or away at the ABCD): the cards a fight would take are held without
 * you, with `training` after whatever camp you had and `coach`'s word on it first. A champion who's away `STRIP_AFTER`
 * turns in a row is stripped of the belt.
 */
function holdTurn(career: Career, training: Training, coach: Notice[]): Career {
  const c = lapseShortNotice(career);
  const champ = !c.circuit.away && champion(c.circuit) === PLAYER;
  const circuit = sitOut(c.circuit, c.popularity.score);
  const aged = aging(c, training, circuit);
  const league = leagueName(c.home, c.circuit.level);
  const news: Notice[] = [...coach];
  if (champ && champion(circuit) !== PLAYER) {
    news.push({ from: league, text: `${STRIP_AFTER} turns without defending, ${c.name}. A champion has to fight: we've stripped you of the belt, and you're down to #${STRIPPED_TO + 1}. The two best ranked who won their last fight will fight for it.` });
  } else if (stripsNext(circuit)) {
    news.push({ from: league, text: `You've sat out ${circuit.idle} turns in a row, ${c.name}. Defend the belt next time or we'll strip you of it.` });
  }
  // The weight classes you've left go on too. And a turn's gone by on your cycle.
  return juiceTurn(withAbcd(withWorldsInvite(caughtUp(awardAchievements({
    ...c,
    circuit,
    training: aged.training,
    notices: [
      ...c.notices,
      ...news,
      ...careerNews(c, circuit, false, c.popularity.score),
      ...(circuit.away ? [] : retirementNews(c, circuit)),
      ...oldFoeNews(c, circuit),
      ...aged.notices,
    ],
  })))));
}

/** What you make a fight now: the purse your league pays for your wins there, or for your popularity if that's more. */
export function currentPurse(c: Career): number {
  const { circuit } = c;
  return purse(recordOf(circuit, PLAYER).wins, circuit.level, circuit.purseBase, c.popularity.score).show;
}

/** What a league would start you on: its usual purse, what your popularity earns there, or what you make now if that's more. */
export function startingPurse(c: Career, level: Level): number {
  return Math.max(PURSE_BASE[level], starPurse(level, c.popularity.score), c.circuit.level === "amateur" ? 0 : currentPurse(c));
}

/** Where you come in at a league you've just signed with, in its words. */
function arrivedAs(c: Circuit): string {
  const rank = rankOf(c, PLAYER);
  const streak = recordOf(c, PLAYER).streak;
  const where = rank < RANKED ? `You come in ranked ${rankLabel(rank)}` : "You start unranked";
  return streak > 1 ? `${where}, riding a ${streak}-fight win streak,` : where;
}

/** Take a league's offer: you leave the league you're in for good, and offers from leagues no higher than the new one lapse. */
export function signWith(c: Career, level: Level): Career {
  // The new league's base matches what your wins already earn you; your popularity's paid on top of that fight by fight,
  // so its ceiling holds.
  const { circuit: now } = c;
  const base = Math.max(PURSE_BASE[level], now.level === "amateur" ? 0 : purse(recordOf(now, PLAYER).wins, now.level, now.purseBase).show);
  const circuit = promote(c.circuit, level, base > PURSE_BASE[level] ? base : undefined);
  if (circuit === c.circuit) return c;
  const promotion = leagueName(c.home, level);
  const deal = CONTRACTS.prospect;
  const sport = activeSport(c);
  // A belt kept in a weight class you've left stays in the league you're leaving: it goes vacant.
  const w = weightOf(c);
  const kept = Object.entries(w.away).filter(([, k]) => champion(k) === PLAYER);
  const weight = kept.length ? { ...w, away: { ...w.away, ...Object.fromEntries(kept.map(([i, k]) => [i, giveUpBelt(k)])) } } : w;
  return awardAchievements({
    ...c,
    circuit,
    weight,
    ...(sport && { sport: { ...sport, over: "switched" as const } }),
    notices: [
      ...c.notices.filter((n) => !(n.action === "sign" && n.level && levelRank(n.level) <= levelRank(level))),
      { from: promotion, text: `Welcome to ${theLeague(c.home, level)}, ${c.name}. ${arrivedAs(circuit)} on a prospect's deal at ${money(base)} to show and the same again to win: ${deal.fights} fights, and win at least ${deal.keep} to be offered another.${rankOf(circuit, PLAYER) < TOP_TEN ? "" : ` Break into the top ${TOP_TEN} and we'll talk about a bigger one.`}${kept.length ? ` Your ${kept.map(([i]) => WEIGHT_CLASSES[Number(i)].label.toLowerCase()).join(" and ")} belt stays behind and goes vacant.` : ""}` },

      ...oldFoeNews(c, circuit),
    ],
  });
}

/** Why a league wants you, in its words. */
function offerReason(after: Circuit, level: Level, pop: number): string {
  switch (level) {
    case "regional": {
      const me = recordOf(after, PLAYER, "amateur");
      return champion(after, "amateur") === PLAYER ? "You hold the amateur belt"
        : me.losses + me.draws === 0 && me.wins >= REGIONALS_AT ? `You're ${me.wins}-0`
        : `${me.wins}-${me.losses}${me.draws ? `-${me.draws}` : ""} with ${REGIONALS_WINS}+ wins`;
    }
    case "snellator": return `The fans love you (popularity ${pop}, and we sign anyone over ${SNELLATOR_POPULARITY})`;
    case "two": return champion(after) === PLAYER ? "You're a champion, and we only care about results" : `Top ${OFFER_TOP} on a ${OFFER_STREAK}-fight win streak: we only care about results`;
    case "uhc": return pop < UHC_POPULARITY && fastTracked(after)
      ? `Unbeaten, the regional belt, and ${finishesAt(after, "regional")} finishes: we don't wait for the fans to catch up`
      : `A champion-level fighter with a star's following (popularity ${pop}, over ${UHC_POPULARITY})`;
    default: return "We've noticed you";
  }
}

/**
 * Your training after every January since the last cards held (in `after`) that found you `DECLINE_AGE` or older,
 * with a word from Coach Davis about it.
 */
function aging(c: Career, training: Training, after: Circuit): { training: Training; notices: Notice[] } {
  const cards = Array.from({ length: after.held - c.circuit.held }, (_, i) => c.circuit.held + 1 + i);
  // Every cycle you've taken brings it on sooner (see `yearsLost`).
  const years = cards.filter((n) => opensYear(after, n) && ageOf(after, PLAYER, n) >= DECLINE_AGE - yearsLost(c.juice));
  if (years.length === 0) return { training, notices: [] };
  const aged = years.reduce((t) => age(t), training);
  const lost = (k: "hp" | "stamina") => training.trained[k] - aged.trained[k];
  const text = `You're ${ageOf(after)} now, ${c.name}. The body's not what it was: you've lost ${lost("hp")} HP and ${lost("stamina")} stamina this year. Keep training and we'll hold off the rest.`;
  return { training: aged, notices: lost("hp") + lost("stamina") > 0 ? [{ from: "Coach Davis", text }] : [] };
}

/** Word of anyone at your level who retired on the cards held since `before`, and of fighters moving up or down into or out of it. */
function retirementNews(c: Career, after: Circuit): Notice[] {
  const moves = movedAfter(c.circuit, after).flatMap(({ fighter: f, from }): Notice[] => {
    const up = levelRank(f.level) > levelRank(from);
    const wasChamp = champion(c.circuit, from) === f.id;
    if (from === after.level) {
      const text = up
        ? `${wasChamp ? "Champion " : ""}${f.name} has moved up to ${theLeague(c.home, f.level)}${wasChamp ? ", leaving the belt vacant: the two best ranked who won their last fight will fight for it" : ""}.`
        : `${f.name} has been sent down to ${theLeague(c.home, f.level)}.`;
      return [{ from: leagueName(c.home, from), text }];
    }
    if (f.level === after.level) {
      const text = up
        ? `${f.name}${wasChamp ? `, champion of ${theLeague(c.home, from)},` : ` of ${theLeague(c.home, from)}`} has moved up to join us.`
        : `${f.name} joins us from ${theLeague(c.home, from)}, sent down after a rough year.`;
      return [{ from: leagueName(c.home, f.level), text }];
    }
    return [];
  });
  return [...moves, ...retiredNews(c, after), ...bustNews(c, after)];
}

function retiredNews(c: Career, after: Circuit): Notice[] {
  const cards = Array.from({ length: after.held - c.circuit.held }, (_, i) => c.circuit.held + 1 + i);
  const gone = cards.flatMap((n) => retiredAfter(after, n)).filter((f) => f.level === after.level && !f.banned);
  return gone.map((f) => {
    const wasChamp = champion(c.circuit, f.level) === f.id;
    return {
      from: leagueName(c.home, after.level),
      text: f.released
        ? `${f.name} has been let go after a rough year, with nowhere lower to go, and retires at ${ageOf(after, f.id, f.retired)}. ${fighter(after, f.replacedBy!)!.name} comes up from the amateurs in their place.`
        : `${wasChamp ? "Champion " : ""}${f.name} has retired at ${RETIRE_AGE}${wasChamp ? ", leaving the belt vacant: the two best ranked who won their last fight will fight for it" : ""}. ${fighter(after, f.replacedBy!)!.name} joins the rankings in their place.`,
    };
  });
}

/** Old foes newly in your league (they moved up, or you did): each one's a rivalry now. */
function oldFoeNews(c: Career, after: Circuit): Notice[] {
  const had = new Set(oldFoes(c.circuit));
  const sameLeague = !c.circuit.away && c.circuit.level === after.level;
  return oldFoes(after).filter((id) => !(sameLeague && had.has(id))).map((id) => {
    const met = after.log.filter((b) => (b.red === PLAYER || b.blue === PLAYER) && opponentIn(b, PLAYER) === id).at(-1)!;
    const moved = sameLeague ? `${fighter(after, id)!.name} has made it to ${theLeague(c.home, after.level)}` : `${fighter(after, id)!.name} is here in ${theLeague(c.home, after.level)}`;
    return { from: leagueName(c.home, after.level), text: `${moved}, ${c.name}. You fought them back in ${theLeague(c.home, met.level)}, and the fans remember: it's a rivalry now. Your next fight with them counts ${RIVAL_POP}× for popularity, win or lose.` };
  });
}

/** What's changed for you on the circuit after a fight: offers, a new deal, being cut (or dropped a league), or retiring. */
function careerNews(c: Career, after: Circuit, won: boolean, popularity: number): Notice[] {
  const before = c.circuit;
  const promotion = leagueName(c.home, before.level);
  const news: Notice[] = [];
  const deal = CONTRACTS.prospect;
  for (const level of after.bids.filter((l) => !before.bids.includes(l))) {
    news.push({
      from: leagueName(c.home, level),
      text: `${offerReason(after, level, popularity)}, ${c.name}. We'd like to sign you: a prospect's deal starting at ${money(startingPurse({ ...c, circuit: after }, level))} a fight, ${deal.fights} fights, win at least ${deal.keep} to be offered another. No rush: the offer stands until you sign with someone.`,
      action: "sign",
      level,
    });
  }
  const k = after.contract;
  const old = before.contract;
  const dropped = levelRank(after.level) < levelRank(before.level);
  if ((after.over === "cut" || dropped) && old) {
    const terms = CONTRACTS[old.kind];
    const why = `You won ${old.wins + (won ? 1 : 0)} of your ${terms.fights} fights on your ${terms.label.toLowerCase()}, and needed ${terms.keep}. We're letting you go.`;
    news.push({
      from: promotion,
      text: after.over === "cut" ? `${why} That's the end of the road, ${c.name}.` : `${why} ${TheLeague(c.home, after.level)} will take you back on a prospect's deal.`,
    });
  } else if (k && before.contract && k.fought === 0) {
    const terms = CONTRACTS[k.kind];
    const text = k.kind === "champion"
      ? `A champion's deal: ${terms.fights} fights, guaranteed, and a ${DEFENSE_BONUS * 100}% bonus on the purse every time you keep the belt.`
      : k.kind === "ranked"
        ? `You're in the top ${TOP_TEN}. A ranked deal: ${terms.fights} fights, and win ${terms.keep} of them to be offered another.`
        : `Another prospect's deal: ${terms.fights} fights, and win at least ${terms.keep} to be offered another.`;
    news.push({ from: leagueName(c.home, after.level), text: `New contract, ${c.name}. ${text}` });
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
  /** When it ended: the round, and the seconds gone on its clock. */
  round?: number;
  seconds?: number;
  /** Overturned to a no contest after a failed drug test (`outcome` is then "draw"). */
  nc?: boolean;
}

/**
 * The career after your fight: paid (half as much again for a regional champion who keeps the belt), on your record,
 * and the rest of the card played out around it.
 */
export function recordFight(before: Career, fought: FightResult): Career {
  const t = drugTests(before, fought);
  const r = t.result;
  const after = wearFight(loudLoss(before, newPerkSlot(before, recordFightResult(before, r)), r), r);
  return afterTests(before, after, t);
}

/** Trash Talker and Showboat: run your mouth and lose, and the fans let you hear it. */
function loudLoss(before: Career, after: Career, r: FightResult): Career {
  const loud = before.moves.perks.filter((p) => p === "trash_talker" || p === "showboat").length;
  if (r.outcome !== "loss" || !loud) return after;
  const cost = -LOSS_POP * LOUD_LOSS_POP * loud * LEAGUE_PROFILE[before.circuit.level];
  return { ...after, popularity: { score: Math.max(0, after.popularity.score - cost), last: (after.popularity.last ?? 0) - cost } };
}

/** A word from Coach Davis when a win opens another perk slot. */
function newPerkSlot(before: Career, after: Career): Career {
  const slots = perkSlots(after.wins, after.training.gym);
  if (after.wins <= before.wins || slots <= perkSlots(before.wins, before.training.gym)) return after;
  const text = `${after.wins} wins! That's another perk slot: you've got ${slots} now. Pick what goes in it under Moves, then Perks.`;
  return { ...after, notices: [...after.notices, { from: "Coach Davis", text }] };
}

function recordFightResult(before: Career, r: FightResult): Career {
  if (before.inFight?.abcd && abcdNext(before.abcd)) return settleFight(recordAbcdResult(before, r), null);
  const after = withAbcd(withWorldsInvite(caughtUp(
    before.inFight?.worlds && activeWorlds(before) ? recordWorldsResult(before, r)
      : before.inFight?.superfight && before.superfights?.offer ? recordSuperfight(before, r)
      : before.inFight?.shortNotice && before.shortNotice ? recordShortNotice(before, r)
      : before.inFight?.sport && activeSport(before) ? recordSportResult(before, r)
      : recordResult(before, r),
  )));
  const paid = before.inFight?.worlds || before.inFight?.superfight || r.nc ? after : fightNightBonus(after, r);
  // No finish, no mic: the fight still counts on every sponsor deal.
  return paid.mic ? paid : settleFight(paid, null);
}

/** Fight Night bonuses (see `fightBonuses`): each pays the show purse again, and the fans take notice. */
function fightNightBonus(c: Career, r: FightResult): Career {
  const kinds = fightBonuses(r);
  if (!kinds.length || !c.payday) return c;
  const level = c.history[0]?.level ?? c.circuit.level;
  const cash = c.payday.show * kinds.length;
  const gain = BONUS_POP * LEAGUE_PROFILE[level] * kinds.length;
  const names = kinds.map((k) => BONUS_NAMES[k]).join(" and ");
  const why = kinds.includes("fight") ? `You and ${r.opponent} tore the house down` : r.round === 1 ? "That finish didn't take long" : "You were behind and you found the finish";
  return {
    ...c,
    training: { ...c.training, cash: c.training.cash + cash },
    payday: { ...c.payday, fightBonus: cash },
    popularity: { score: c.popularity.score + gain, last: (c.popularity.last ?? 0) + gain },
    notices: [...c.notices, { from: "Fight Night", text: `${names}! ${why}: that's a ${money(cash)} bonus, and the fans won't forget it (+${gain} popularity).` }],
  };
}

function recordResult(before: Career, r: FightResult): Career {
  // The mic from the fight before, never used: that's said nothing.
  const c = before.mic ? takeMic(before, { kind: "nothing" }) : before;
  const { level } = c.circuit;
  const rivalry = !!c.inFight && isRival(c.circuit, c.inFight.opponentId);
  const defended = level !== "amateur" && r.title && r.outcome === "win" && champion(c.circuit) === PLAYER;
  const paid = payday(c.training, recordOf(c.circuit, PLAYER).wins, r.outcome, { level, defended, base: c.circuit.purseBase, popularity: c.popularity.score });
  const dropped = paid.payday.droppedFrom;
  const card = c.circuit.card?.number;
  const history: FightRecord[] = [{ opponent: r.opponent, outcome: r.outcome, method: r.method, title: r.title, at: Date.now(), card, level, month: card !== undefined ? monthOf(c.circuit, card) : undefined, weightClass: weightOf(c).current }, ...c.history];
  const streak = winStreak({ ...c, history });
  const popularity = addPopularity(c.popularity, popularityGain(level, r.outcome, r.method, r.title, streak) * (rivalry ? RIVAL_POP : 1));
  const circuit = completeCard(c.circuit, r, popularity.score);
  const aged = aging(c, paid.training, circuit);
  const superfights = superfightOffer(c, circuit, history);
  const shortNotice = superfights ? null : shortNoticeCall(circuit);
  return awardAchievements({
    ...c,
    shortNotice,
    popularity,
    training: aged.training,
    moves: r.outcome === "win" ? { ...c.moves, xp: c.moves.xp + XP_PER_WIN } : c.moves,
    payday: paid.payday,
    ...(superfights && { superfights }),
    notices: [
      ...c.notices,
      ...(dropped ? [{ from: "Coach Davis", text: `${GYMS[dropped].name} let you go: you couldn't cover their ${money(GYMS[dropped].fee)} fee. My door's always open. Back to the mats with me, free of charge.` }] : []),
      ...crewWalked(paid.payday.crewLeft),
      ...careerNews(c, circuit, r.outcome === "win", popularity.score),
      ...(superfights ? [{ ...superfightCall(superfights.offer!, c.name), action: "superfight" as const }] : []),
      ...(shortNotice ? [{ ...shortNoticeText(c, circuit, shortNotice), action: "shortNotice" as const }] : []),
      ...retirementNews(c, circuit), ...oldFoeNews(c, circuit),
      ...aged.notices,
    ],
    circuit,
    mic: earnsMic(r) ? { level, outcome: r.outcome, opponent: r.opponent } : null,
    wins: c.wins + (r.outcome === "win" ? 1 : 0),
    losses: c.losses + (r.outcome === "loss" ? 1 : 0),
    draws: c.draws + (r.outcome === "draw" ? 1 : 0),
    history,
    totals: r.mine ? addStats(c.totals, r.mine) : c.totals,
    against: r.theirs ? addStats(c.against, r.theirs) : c.against,
    inFight: null,
  }, r);
}

/**
 * A superfight newly earned by an MMA fight, or null: Maywezzer once you've defended the UHC belt `MAYWEZZER_DEFENSES`
 * times (he only calls once), or a celebrity if you started out boxing and have lost `CELEBRITY_LOSSES` in a row past
 * the regionals. Not while another's on offer.
 */
function superfightOffer(c: Career, after: Circuit, history: FightRecord[]): Superfights | null {
  const s = superfightsOf(c.superfights);
  if (s.offer) return null;
  const seed = (after.rng ^ after.held) >>> 0;
  if (!s.maywezzer && !after.over && after.level === "uhc" && champion(after) === PLAYER && divisionOf(after).defenses >= MAYWEZZER_DEFENSES) {
    return { ...s, offer: maywezzerSuperfight(seed), maywezzer: "offered" };
  }
  const losses = history.slice(0, CELEBRITY_LOSSES);
  if (c.path === "boxing" && !after.over && losses.length === CELEBRITY_LOSSES && losses.every((h) => h.outcome === "loss" && !h.sport && levelRank(h.level ?? "amateur") > levelRank("regional"))) {
    return { ...s, offer: celebritySuperfight(seed, s.celebrities) };
  }
  return null;
}

/** The short-notice call that's on now, if there is one: it's only good until the next card. */
export function activeShortNotice(c: Career): ShortNotice | null {
  const s = c.shortNotice;
  return s && s.card === c.circuit.held && !c.circuit.over && !c.circuit.away && fighter(c.circuit, s.opponentId)?.level === s.level ? s : null;
}

/** The career with any short-notice call gone: you've made other plans for the next card. */
function lapseShortNotice(c: Career): Career {
  return c.shortNotice || c.notices.some((n) => n.action === "shortNotice") ? { ...c, shortNotice: null, notices: c.notices.filter((n) => n.action !== "shortNotice") } : c;
}

/** The call itself, from the league above. */
function shortNoticeText(c: Career, after: Circuit, s: ShortNotice): { from: string; text: string } {
  const them = fighter(after, s.opponentId)!;
  return {
    from: leagueName(c.home, s.level),
    text: `${c.name}, we're in a bind: ${them.name}'s opponent just pulled out of our next card. Step in on short notice, three rounds, at our purse. Beat ${them.name} and we'll offer you a contract. Lose, and it's off your record and your contract: no harm done. We need an answer before the next card.`,
  };
}

/** Take the short-notice fight: your own league's next card goes on without you. */
export function signShortNotice(c: Career): Career {
  const s = activeShortNotice(c);
  if (!s || c.inFight || activeSport(c) || activeWorlds(c) || c.abcd?.run || suspended(c)) return c;
  const circuit = shortNoticeBout(c.circuit, s);
  const aged = aging(c, c.training, circuit);
  return {
    ...c,
    circuit,
    training: aged.training,
    notices: [...c.notices.filter((n) => n.action !== "shortNotice"), ...retirementNews(c, circuit), ...oldFoeNews(c, circuit), ...aged.notices],
    inFight: { opponentId: s.opponentId, opponent: fighter(circuit, s.opponentId)!.name, title: false, signed: true, shortNotice: true },
  };
}

/** Turn the short-notice fight down. */
export function declineShortNotice(c: Career): Career {
  return c.inFight?.shortNotice ? c : lapseShortNotice(c);
}

/**
 * A short-notice fight on the record: paid and counted for popularity as a fight in the league above, in your history,
 * but off your league record and your contract. Win it and that league offers you a deal.
 */
function recordShortNotice(before: Career, r: FightResult): Career {
  const c = before.mic ? takeMic(before, { kind: "nothing" }) : before;
  const s = c.shortNotice!;
  const won = r.outcome === "win";
  const paid = payday(c.training, recordOf(c.circuit, PLAYER).wins, r.outcome, { level: s.level, popularity: c.popularity.score });
  const dropped = paid.payday.droppedFrom;
  const card = c.circuit.card?.number;
  const history: FightRecord[] = [{ opponent: r.opponent, outcome: r.outcome, method: r.method, title: false, at: Date.now(), card, level: s.level, shortNotice: true, month: card !== undefined ? monthOf(c.circuit, card) : undefined, weightClass: weightOf(c).current }, ...c.history];
  // A loss on short notice costs you nothing with the fans either.
  const popularity = addPopularity(c.popularity, r.outcome === "loss" ? 0 : popularityGain(s.level, r.outcome, r.method, false, winStreak({ ...c, history })));
  const without = completeCardWithout(c.circuit, popularity.score);
  const circuit = won ? withBid(without, s.level) : without;
  const aged = aging(c, paid.training, circuit);
  const them = r.opponent;
  return awardAchievements({
    ...c,
    shortNotice: null,
    popularity,
    training: aged.training,
    moves: won ? { ...c.moves, xp: c.moves.xp + XP_PER_WIN } : c.moves,
    payday: paid.payday,
    notices: [
      ...c.notices,
      ...(dropped ? [{ from: "Coach Davis", text: `${GYMS[dropped].name} let you go: you couldn't cover their ${money(GYMS[dropped].fee)} fee. My door's always open. Back to the mats with me, free of charge.` }] : []),
      ...crewWalked(paid.payday.crewLeft),
      ...(won ? [] : [{ from: "Coach Davis", text: r.outcome === "draw" ? `A draw with ${them} on short notice, ${c.name}. Not bad at all, and it's off your record. Back to work.` : `${them} was a step up on no notice, ${c.name}. It's off your record and your contract: we learn from it and go again.` }]),
      // A win's news is the offer it earned; nothing about your contract, which didn't see this fight.
      ...careerNews({ ...c, circuit: { ...c.circuit, contract: null } }, circuit, false, popularity.score).map((n) => (won && n.level === s.level ? { ...n, text: `You stepped up on short notice and beat ${them}, ${c.name}. ${n.text.slice(n.text.indexOf("We'd like"))}` } : n)),
      ...retirementNews(c, circuit), ...oldFoeNews(c, circuit),
      ...aged.notices,
    ],
    circuit,
    mic: earnsMic(r) ? { level: s.level, outcome: r.outcome, opponent: r.opponent } : null,
    wins: c.wins + (won ? 1 : 0),
    losses: c.losses + (r.outcome === "loss" ? 1 : 0),
    draws: c.draws + (r.outcome === "draw" ? 1 : 0),
    history,
    totals: r.mine ? addStats(c.totals, r.mine) : c.totals,
    against: r.theirs ? addStats(c.against, r.theirs) : c.against,
    inFight: null,
  }, r);
}

/** Take the superfight on offer: the next card's held without you while you're in the ring. */
export function signSuperfight(c: Career): Career {
  const offer = c.superfights?.offer;
  if (!offer || c.inFight || c.circuit.over || activeSport(c) || c.abcd?.run || suspended(c)) return c;
  const circuit = signBout(c.circuit, null, true);
  const aged = aging(c, c.training, circuit);
  return {
    ...c,
    circuit,
    training: aged.training,
    notices: [...c.notices.filter((n) => n.action !== "superfight"), ...retirementNews(c, circuit), ...oldFoeNews(c, circuit), ...aged.notices],
    inFight: { opponentId: offer.opponent.id, opponent: offer.opponent.name, title: false, signed: true, sport: "boxing", superfight: offer.kind },
  };
}

/** Turn the superfight down. Maywezzer won't call again; there'll be other celebrities. */
export function declineSuperfight(c: Career): Career {
  const s = c.superfights;
  if (!s?.offer || c.inFight?.superfight) return c;
  return {
    ...c,
    superfights: { ...s, offer: null, ...(s.offer.kind === "maywezzer" && { maywezzer: "declined" as const }) },
    notices: c.notices.filter((n) => n.action !== "superfight"),
  };
}

/**
 * A superfight on the record: its purse, XP for a win, its popularity (as much again for winning), and the cards held
 * without you. It goes in your history as a boxing match, off your MMA record and your contract. No mic.
 */
function recordSuperfight(before: Career, r: FightResult): Career {
  const c = before.mic ? takeMic(before, { kind: "nothing" }) : before;
  const s = c.superfights!;
  const f = s.offer!;
  const won = r.outcome === "win";
  const paid = payday(c.training, 0, r.outcome, { base: f.purse });
  const dropped = paid.payday.droppedFrom;
  const card = c.circuit.card?.number;
  const level = c.circuit.level;
  const history: FightRecord[] = [{ opponent: r.opponent, outcome: r.outcome, method: r.method, title: false, at: Date.now(), card, level, sport: "boxing", month: card !== undefined ? monthOf(c.circuit, card) : undefined }, ...c.history];
  const gain = r.outcome === "loss" ? f.pop / 2 : won ? f.pop * 2 : f.pop;
  const popularity = addPopularity(c.popularity, Math.round(gain));
  const circuit = completeCardWithout(c.circuit, popularity.score);
  const aged = aging(c, paid.training, circuit);
  return awardAchievements({
    ...c,
    popularity,
    training: aged.training,
    moves: won ? { ...c.moves, xp: c.moves.xp + XP_PER_WIN } : c.moves,
    payday: paid.payday,
    superfights: {
      ...s,
      offer: null,
      ...(f.kind === "maywezzer" ? { maywezzer: r.outcome } : { celebrities: s.celebrities + 1 }),
    },
    notices: [
      ...c.notices,
      ...(dropped ? [{ from: "Coach Davis", text: `${GYMS[dropped].name} let you go: you couldn't cover their ${money(GYMS[dropped].fee)} fee. My door's always open. Back to the mats with me, free of charge.` }] : []),
      ...crewWalked(paid.payday.crewLeft),
      superfightAfter(f, c.name, r.outcome),
      // Nothing about your contract: it didn't see this fight.
      ...careerNews({ ...c, circuit: { ...c.circuit, contract: null } }, circuit, false, popularity.score),
      ...retirementNews(c, circuit), ...oldFoeNews(c, circuit),
      ...aged.notices,
    ],
    circuit,
    mic: null,
    wins: c.wins + (won ? 1 : 0),
    losses: c.losses + (r.outcome === "loss" ? 1 : 0),
    draws: c.draws + (r.outcome === "draw" ? 1 : 0),
    history,
    totals: r.mine ? addStats(c.totals, r.mine) : c.totals,
    against: r.theirs ? addStats(c.against, r.theirs) : c.against,
    inFight: null,
  }, r);
}

/**
 * A round of the ABCD on the record: XP and popularity for a win (as much as a fight in the league that tier's worth),
 * and on to the next round. Lose (or draw: the referee gives it to them), or win the final, and the tournament's over:
 * your finish pays its prize, and the weekend took your turn, so the cards a fight would take are held without you.
 */
function recordAbcdResult(before: Career, r: FightResult): Career {
  const c = before.mic ? takeMic(before, { kind: "nothing" }) : before;
  const a = c.abcd!;
  const run = a.run!;
  const them = run.field[run.won];
  const won = r.outcome === "win";
  const final = run.won === ROUNDS.length - 1;
  const card = c.circuit.held;
  const event = `ABCD ${run.year} · ${ROUNDS[run.won]}`;
  const history: FightRecord[] = [{ opponent: r.opponent, outcome: r.outcome, method: r.method, title: final, at: Date.now(), card, level: "amateur", sport: "bjj", event, month: monthOf(c.circuit, card) }, ...c.history];
  const popularity = won ? addPopularity(c.popularity, popularityGain(TIERS[them.tier].profile, "win", r.method, final, 0)) : c.popularity;
  const fought: Career = {
    ...c,
    popularity,
    moves: won ? { ...c.moves, xp: c.moves.xp + XP_PER_WIN } : c.moves,
    mic: null,
    wins: c.wins + (won ? 1 : 0),
    losses: c.losses + (r.outcome === "loss" ? 1 : 0),
    draws: c.draws + (r.outcome === "draw" ? 1 : 0),
    history,
    totals: r.mine ? addStats(c.totals, r.mine) : c.totals,
    against: r.theirs ? addStats(c.against, r.theirs) : c.against,
    inFight: null,
  };
  if (won && !final) {
    const next = run.field[run.won + 1];
    return awardAchievements({
      ...fought,
      abcd: { ...a, run: { ...run, won: run.won + 1 } },
      notices: [...fought.notices, { from: "The ABCD", text: `${them.name} is out, and you're into the ${ROUNDS[run.won + 1].toLowerCase()}, ${c.name}. Next: ${next.name}, ${TIERS[next.tier].label.toLowerCase()}${next.tier === "unicorn" ? ". Nobody's beaten them in years" : ""}.` }],
    }, r);
  }
  const rounds = run.won + (won ? 1 : 0);
  const prize = PRIZES[rounds];
  const paid = payday(c.training, 0, "win", { base: prize / 2 });
  const medal = MEDALS[rounds];
  const text = won
    ? `${medal} ABCD champion! You beat ${them.name} in the final, ${c.name}, and the grappling world knows your name. Gold pays ${money(prize)}.`
    : `${r.outcome === "draw" ? `The referee gave it to ${them.name}` : `${them.name} got you`} in the ${ROUNDS[run.won].toLowerCase()}, ${c.name}. ${medal ? `${medal} ${finishLabel(rounds)}, ` : `${finishLabel(rounds)}: `}${money(prize)} for your weekend. The next ABCD's in ${run.year + 4}.`;
  const done: Career = {
    ...fought,
    payday: paid.payday,
    abcd: { ...a, run: null, results: [...a.results, { year: run.year, won: rounds }] },
  };
  return awardAchievements(holdTurn(done, paid.training, [{ from: "The ABCD", text }]), r);
}

/**
 * A boxing or wrestling match on the record: paid at the amateur purse (the sport's legend pays a million), XP, popularity,
 * the cards in between fought, and then on up the ladder. A loss sends you to MMA: the amateurs if it was one of your
 * first fights, the regionals after that. A win streak earns a standing regional offer, and enough boxing wins earn
 * a fight with the sport's legend (Money Maywezzer's belt, or Olympic gold), which sends you to the regionals. No mic:
 * that's an MMA thing.
 */
function recordSportResult(before: Career, r: FightResult): Career {
  const c = before.mic ? takeMic(before, { kind: "nothing" }) : before;
  const s = c.sport!;
  const boss = !!s.next.boss;
  const label = sportLabel(s.sport);
  const won = r.outcome === "win";
  const paid = boss && won
    ? payday(c.training, 0, "win", { base: BOSS_PURSE / 2 })
    : payday(c.training, s.wins, r.outcome, { level: "amateur" });
  const dropped = paid.payday.droppedFrom;
  const card = c.circuit.card?.number;
  const history: FightRecord[] = [{ opponent: r.opponent, outcome: r.outcome, method: r.method, title: boss, at: Date.now(), card, level: "amateur", sport: s.sport, month: card !== undefined ? monthOf(c.circuit, card) : undefined }, ...c.history];
  const streak = winStreak({ ...c, history });
  const popularity = addPopularity(c.popularity, popularityGain(boss ? "regional" : "amateur", r.outcome, r.method, boss, streak));
  let circuit = completeCard(c.circuit, r, popularity.score);
  const fought = sportFights(s);
  let sport: SportCareer = {
    ...s,
    wins: s.wins + (won ? 1 : 0),
    losses: s.losses + (r.outcome === "loss" ? 1 : 0),
    draws: s.draws + (r.outcome === "draw" ? 1 : 0),
    streak: won ? s.streak + 1 : 0,
  };
  const news: Notice[] = [];
  const regional = leagueName(c.home, "regional");
  const legend = BOSSES[s.sport];
  if (boss && won) {
    sport = { ...sport, belt: true, over: "belt" };
    circuit = enterMma(circuit, "regional");
    news.push({ from: s.sport === "wrestling" ? "Coach Davis" : legend.name, text: legend.beaten(c.name) });
    news.push({ from: regional, text: `The whole region saw you beat ${legend.name}, ${c.name}. You're on a prospect's deal with ${theLeague(c.home, "regional")}: ${CONTRACTS.prospect.fights} fights, win ${CONTRACTS.prospect.keep} to be offered another.` });
  } else if (r.outcome === "loss") {
    const level = fought < EARLY_FIGHTS ? "amateur" : "regional";
    sport = { ...sport, over: "lost" };
    circuit = enterMma(circuit, level);
    news.push({
      from: "Coach Davis",
      text: level === "amateur"
        ? `That's ${label.toLowerCase()} done for you, ${c.name}. Everything you learned still counts: we'll start you in ${theLeague(c.home, "amateur")} and you'll work your way up from there.`
        : `That's ${label.toLowerCase()} done for you, ${c.name}, but you went ${sport.wins}-${sport.losses}${sport.draws ? `-${sport.draws}` : ""} and people noticed. ${TheLeague(c.home, "regional")} will take you on a prospect's deal: ${CONTRACTS.prospect.fights} fights, win ${CONTRACTS.prospect.keep} to be offered another.`,
    });
  } else {
    const next = sport.wins >= BOSS_AFTER && !s.next.boss ? bossFor(s.sport, s.seed) : opponentFor(s.sport, s.seed, fought + 1);
    sport = { ...sport, next };
    if (next.boss) {
      news.push({ from: legend.caller, text: legend.call(c.name, sport.wins) });
    }
    if (sport.streak >= SWITCH_STREAK && !circuit.bids.includes("regional")) {
      circuit = { ...circuit, bids: ["regional", ...circuit.bids] };
      news.push({
        from: regional,
        text: `${sport.streak} straight ${label.toLowerCase()} wins, ${c.name}. Fancy the cage? We'd sign you on a prospect's deal, ${CONTRACTS.prospect.fights} fights, win at least ${CONTRACTS.prospect.keep} to be offered another. No rush: the offer stands while you keep ${s.sport === "bjj" ? "rolling" : s.sport}.`,
        action: "sign",
        level: "regional",
      });
    }
  }
  const aged = aging(c, paid.training, circuit);
  const after = awardAchievements({
    ...c,
    popularity,
    training: aged.training,
    moves: won ? { ...c.moves, xp: c.moves.xp + XP_PER_WIN } : c.moves,
    payday: paid.payday,
    notices: [
      ...c.notices,
      ...(dropped ? [{ from: "Coach Davis", text: `${GYMS[dropped].name} let you go: you couldn't cover their ${money(GYMS[dropped].fee)} fee. My door's always open. Back to the mats with me, free of charge.` }] : []),
      ...crewWalked(paid.payday.crewLeft),
      ...news,
      // News from MMA only once you're in it.
      ...(circuit.away ? [] : retirementNews(c, circuit)),
      ...oldFoeNews(c, circuit),
      ...aged.notices,
    ],
    sport,
    circuit,
    mic: null,
    wins: c.wins + (won ? 1 : 0),
    losses: c.losses + (r.outcome === "loss" ? 1 : 0),
    draws: c.draws + (r.outcome === "draw" ? 1 : 0),
    history,
    totals: r.mine ? addStats(c.totals, r.mine) : c.totals,
    against: r.theirs ? addStats(c.against, r.theirs) : c.against,
    inFight: null,
  }, r);
  return after;
}

/** What each round of the world championships counts as, for popularity: regional hopefuls up to the very top. */
const WORLDS_LEVEL: Level[] = ["regional", "snellator", "two", "uhc"];

/**
 * A world championships match on the record: no time passes between rounds (the cards were held when you entered).
 * Win and it's the next round, with its prize money in the bank; lose (or draw: the bracket needs a winner, and the
 * judges give it to them) and you're out. Win the final and it's gold. No mic, and no purse or camp: just the prizes.
 */
function recordWorldsResult(before: Career, r: FightResult): Career {
  const c = before.mic ? takeMic(before, { kind: "nothing" }) : before;
  const w = c.worlds!;
  const spec = WORLDS_ROUNDS[w.round];
  const final = w.round === WORLDS_ROUNDS.length - 1;
  const won = r.outcome === "win";
  const prize = won ? spec.prize : 0;
  const history: FightRecord[] = [{ opponent: r.opponent, outcome: r.outcome, method: r.method, title: final, at: Date.now(), level: "amateur", sport: "wrestling", worlds: spec.label, month: monthOf(c.circuit, c.circuit.held) }, ...c.history];
  const streak = winStreak({ ...c, history });
  // The fans remember the wins, not the exits.
  const popularity = addPopularity(c.popularity, Math.max(0, popularityGain(WORLDS_LEVEL[w.round], r.outcome, r.method, final, streak)));
  const news: Notice[] = [];
  let worlds: Worlds;
  let results = c.worldsResults ?? [];
  if (won && !final) {
    const next = worldsOpponent(c.sport?.seed ?? 0, w.year, w.round + 1);
    worlds = { ...w, round: w.round + 1, next };
    const up = WORLDS_ROUNDS[w.round + 1];
    news.push({ from: "World Wrestling", text: `${r.opponent} is out, and ${money(prize)} is yours. ${up.label}: ${next.name}, ${up.tier.toLowerCase()} level${up.tier === "Unicorn" ? ", the best there is" : ""}, ${boutLength("wrestling", 1)}.` });
  } else {
    const finish = won ? WORLDS_FINISH.length - 1 : w.round;
    worlds = { ...w, over: won ? "gold" : "out" };
    results = [...results, { year: w.year, finish }];
    news.push({
      from: "World Wrestling",
      text: won
        ? `WORLD CHAMPION! ${c.name} beats ${r.opponent} for the ${w.year} gold medal, and ${money(prize)} with it. There's nobody left on the mat to beat. See you in ${w.year + 4}.`
        : `${r.opponent} ends your ${w.year} World Championships: ${WORLDS_FINISH[finish]}${finish >= 2 ? " medal" : ""}. ${finish >= 2 ? "You're going home with hardware." : "Back to work."} The next ones are in ${w.year + 4}.`,
    });
  }
  return awardAchievements({
    ...c,
    popularity,
    training: { ...c.training, cash: c.training.cash + prize },
    moves: won ? { ...c.moves, xp: c.moves.xp + XP_PER_WIN } : c.moves,
    payday: { show: 0, win: prize, bonus: 0, gym: c.training.gym, fee: 0, points: 0 },
    notices: [...c.notices, ...news],
    worlds,
    worldsResults: results,
    mic: null,
    wins: c.wins + (won ? 1 : 0),
    losses: c.losses + (r.outcome === "loss" ? 1 : 0),
    draws: c.draws + (r.outcome === "draw" ? 1 : 0),
    history,
    totals: r.mine ? addStats(c.totals, r.mine) : c.totals,
    against: r.theirs ? addStats(c.against, r.theirs) : c.against,
    inFight: null,
  }, r);
}

/**
 * Use the mic after a finish: play to the crowd (popularity now), call someone out (your rival: on offer until you fight
 * them, and that fight counts double for popularity), or shout out a sponsor (their pay, and a shout-out toward their
 * deal). Either way every sponsor deal counts the fight, and sponsors who want you now make their offers.
 */
export function takeMic(c: Career, choice: MicChoice): Career {
  if (!c.mic) return c;
  const { level } = c.mic;
  let popularity = c.popularity;
  let circuit = c.circuit;
  const news: Notice[] = [];
  if (choice.kind === "crowd") popularity = addPopularity(popularity, CROWD_POP * LEAGUE_PROFILE[level]);
  if (choice.kind === "callout") {
    circuit = callOut(circuit, choice.id);
    if (circuit.rival === choice.id) {
      news.push({ from: leagueName(c.home, circuit.level), text: `${fighter(circuit, choice.id)!.name} heard you. They're on offer until you settle it, and the fans will care twice as much when you do: win or lose.` });
    }
  }
  const shouted = choice.kind === "sponsor" && c.sponsorships.deals.some((d) => d.sponsor === choice.id) ? choice.id : null;
  return settleFight({ ...c, circuit, popularity, mic: null, notices: [...c.notices, ...news] }, shouted);
}

/** A fight done with: every sponsor deal counts it (with a shout-out for `shouted`), and sponsors who want you now make offers. */
function settleFight(c: Career, shouted: string | null): Career {
  const fights = c.history.length;
  let { popularity } = c;
  const settled = settleDeals(c.sponsorships, shouted, fights, Math.random());
  if (settled.popularity) popularity = addPopularity(popularity, settled.popularity);
  const cash = Math.max(0, c.training.cash + settled.paid - settled.fined);
  const sponsorships = newOffers(settled.sponsorships, popularity.score, fights);
  const offers = sponsorships.offers.filter((id) => !settled.sponsorships.offers.includes(id)).map((id): Notice => {
    const sp = SPONSOR_INDEX[id];
    return {
      from: sp.name,
      text: sponsorOffer(sp),
      action: "sponsor",
      sponsor: id,
    };
  });
  return awardAchievements({
    ...c,
    popularity,
    training: { ...c.training, cash },
    sponsorships,
    notices: [...c.notices, ...settled.news, ...offers],
  });
}

/** Take a sponsor's deal. */
export function signSponsor(c: Career, id: string): Career {
  return { ...c, sponsorships: signDeal(c.sponsorships, id), notices: c.notices.filter((n) => !(n.action === "sponsor" && n.sponsor === id)) };
}

/** Turn a sponsor down: they'll ask again in a while. */
export function declineSponsor(c: Career, id: string): Career {
  return { ...c, sponsorships: declineDeal(c.sponsorships, id, c.history.length), notices: c.notices.filter((n) => !(n.action === "sponsor" && n.sponsor === id)) };
}

// ---------- Steroid cycling (see juice.ts) ----------

/** Serving a ban (or banned for life): no fights until it's done, only sitting turns out. */
export function suspended(c: Career): boolean {
  const j = c.juice;
  return !!j && (j.suspended > 0 || !!j.banned);
}

/** The month your ban's up, as the calendar says it (null if you're not banned, or banned for life). */
export function banEnds(c: Career): string | null {
  const j = c.juice;
  if (!j || j.banned || j.suspended <= 0) return null;
  return monthLabel(monthOf(c.circuit, c.circuit.held + j.suspended * 2));
}

/** Buy a cycle from a doc and start it now. */
export function buyCycle(c: Career, kind: CycleKind, doc: DocId): Career {
  if (cantStartCycle(c.juice, c.training.cash, kind, doc)) return c;
  const d = DOCS[doc];
  const spec = CYCLES[kind];
  const text = `${money(d.price[kind])}, cash. ${spec.label}: ${3} turns of +${spec.points} training point${spec.points > 1 ? "s" : ""} a camp and +${spec.health} health in the cage. When it's done you'll crash a while, and it stays in you ${d.window[kind]} turn${d.window[kind] > 1 ? "s" : ""} after. Get tested before then and you never met me.`;
  return {
    ...c,
    training: { ...c.training, cash: c.training.cash - d.price[kind] },
    juice: startCycle(c.juice, kind, doc),
    notices: [...c.notices, { from: d.name, text }],
  };
}

/** Come off your cycle early: the boost's gone now, and so's the clock to clean starts. */
export function comeOffCycle(c: Career): Career {
  if (!c.juice?.cycle?.on) return c;
  return { ...c, juice: stopCycle(c.juice) };
}

interface DrugTests {
  /** The fight as it goes on the books: a win (or a loss to a cheat) overturned to a no contest. */
  result: FightResult;
  /** You failed it, on this cycle. */
  caught: CycleKind | null;
  /** Your opponent (a CPU fighter on the circuit) failed theirs. */
  opponent: { id: string; name: string; kind: CycleKind } | null;
}

const AGENCY = "🧪 Anti-Doping Agency";

/** The post-fight drug tests: yours (if you're still detectable), and your opponent's if they're a circuit fighter. */
function drugTests(before: Career, r: FightResult): DrugTests {
  const f = before.inFight;
  if (!f) return { result: r, caught: null, opponent: null };
  const shortLevel = f.shortNotice ? before.shortNotice?.level : undefined;
  const base = f.worlds ? EVENT_TEST_ODDS.worlds : f.abcd ? EVENT_TEST_ODDS.abcd : f.superfight ? EVENT_TEST_ODDS.superfight : f.sport ? EVENT_TEST_ODDS.sport : TEST_ODDS[shortLevel ?? before.circuit.level];
  const seed = (before.circuit.rng ^ Math.imul(before.circuit.held + 1, 0x27d4eb2d)) >>> 0;
  const j = juiceOf(before.juice);
  const caught = detectable(j) && roll(seed, 1) < fightTestOdds(base, j.busts) ? j.cycle!.kind : null;
  // Only a fight on the circuit's books gets overturned; the others stand, but the ban's the same.
  const onCircuit = !f.worlds && !f.abcd && !f.superfight && !f.sport;
  const them = onCircuit ? fighter(before.circuit, f.opponentId) : undefined;
  const opponent = them?.cycle && roll(seed, 2) < cpuCaughtOdds(them.cycle, them.level, them.busts?.length ?? 0) ? { id: them.id, name: them.name, kind: them.cycle.kind } : null;
  const books = onCircuit && !f.shortNotice;
  const overturned = books && ((caught && r.outcome === "win") || (opponent && r.outcome === "loss"));
  return { result: overturned ? { ...r, outcome: "draw", nc: true } : r, caught, opponent };
}

/** The career after a fight, once the tests are back: no contests, bans, and a turn gone by on your cycle. */
function afterTests(before: Career, after: Career, t: DrugTests): Career {
  let c = after;
  if (t.result.nc) {
    c = { ...c, draws: Math.max(0, c.draws - 1), history: [{ ...c.history[0], nc: true }, ...c.history.slice(1)] };
  }
  if (t.opponent) {
    const card = c.circuit.held;
    const circuit = bustFighter(c.circuit, t.opponent.id, card, t.opponent.kind);
    const busts = fighter(circuit, t.opponent.id)?.busts?.length ?? 1;
    const ban = banLabel(banTurns(busts, t.opponent.kind));
    const text = `${t.opponent.name} failed their post-fight drug test and is banned ${ban === "for life" ? "for life" : `for ${ban}`}.${t.result.nc && !t.caught ? " Your loss is overturned to a no contest." : ""}`;
    c = { ...c, circuit, notices: [...c.notices, { from: AGENCY, text }] };
  }
  if (t.caught) {
    const fine = (c.payday?.show ?? 0) + (c.payday?.win ?? 0);
    return punish({ ...c, history: c.history.length > before.history.length ? [{ ...c.history[0], busted: true }, ...c.history.slice(1)] : c.history }, t.caught, true, fine, !!t.result.nc);
  }
  // A world championships or ABCD round isn't a turn of its own.
  return before.inFight?.worlds || before.inFight?.abcd ? c : juiceTurn(c);
}

/** The share of the purse a failed test is fined, and of your popularity it costs; and the odds each sponsor walks. */
export const BUST_FINE = 0.25;
export const BUST_POP = 0.25;
export const BUST_SPONSOR = 0.5;

/** You failed a drug test (on a `kind` cycle): banned, stripped, fined, and the fans and sponsors know it. */
function punish(c: Career, kind: CycleKind, fight: boolean, purseBase: number, overturned: boolean): Career {
  const j = juiceOf(c.juice);
  const busts = j.busts + 1;
  const turns = banTurns(busts, kind);
  const life = !Number.isFinite(turns);
  const seed = (c.circuit.rng ^ Math.imul(busts, 0x51ed27)) >>> 0;
  let circuit = c.circuit;
  const champ = !circuit.away && champion(circuit) === PLAYER;
  if (champ) circuit = stripBelt(circuit);
  if (life) circuit = { ...circuit, over: "cut" };
  const fine = Math.min(c.training.cash, Math.round(Math.max(purseBase, currentPurse(c)) * BUST_FINE));
  const lost = Math.round(c.popularity.score * BUST_POP);
  const walked = c.sponsorships.deals.filter((_, i) => roll(seed, 10 + i) < BUST_SPONSOR);
  const sport = activeSport(c);
  const abcdRun = c.abcd?.run;
  const parts = [
    fight ? `Your post-fight drug test came back positive, ${c.name}.` : `We knocked on your door unannounced, ${c.name}, and your sample came back positive.`,
    life ? "That's your third strike: you're banned for life." : `You're suspended for ${banLabel(turns)}, until ${monthLabel(monthOf(circuit, circuit.held + turns * 2))}.`,
    overturned ? "Your win is overturned to a no contest." : "",
    champ ? "You've been stripped of your belt." : "",
    activeWorlds(c) ? "You're disqualified from the World Championships." : "",
    abcdRun ? "You're disqualified from the ABCD." : "",
    fine > 0 ? `Fined ${money(fine)}.` : "",
    lost > 0 ? `The fans turn on you (-${lost} popularity).` : "",
    walked.length ? `${walked.map((d) => SPONSOR_INDEX[d.sponsor]?.name ?? d.sponsor).join(" and ")} ${walked.length > 1 ? "have" : "has"} dropped you.` : "",
    !life && busts === 1 ? "A second one's four years. We'll be testing you a lot more from now on." : "",
  ].filter(Boolean);
  return awardAchievements({
    ...c,
    circuit,
    juice: { ...j, cycle: null, busts, suspended: life ? 0 : turns, ...(life && { banned: true }) },
    training: { ...c.training, cash: c.training.cash - fine },
    popularity: { score: c.popularity.score - lost, last: (c.popularity.last ?? 0) - lost },
    sponsorships: { ...c.sponsorships, deals: c.sponsorships.deals.filter((d) => !walked.includes(d)) },
    ...(activeWorlds(c) && { worlds: { ...c.worlds!, over: "out" as const } }),
    ...(abcdRun && { abcd: { ...c.abcd!, run: null, results: [...c.abcd!.results, { year: abcdRun.year, won: abcdRun.won }] } }),
    ...(life && sport && { sport: { ...sport, over: "lost" as const } }),
    // Nobody's calling a banned fighter in on short notice, or for a superfight.
    shortNotice: null,
    ...(c.superfights?.offer && !c.inFight && { superfights: { ...c.superfights, offer: null } }),
    notices: [...c.notices.filter((n) => n.action !== "shortNotice" && n.action !== "superfight"), { from: AGENCY, text: parts.join(" ") }],
  });
}

/**
 * A turn gone by (a fight, or one sat out): a random test if you're still detectable, then the cycle a turn on, with
 * its training points, and a turn off your ban.
 */
function juiceTurn(c: Career): Career {
  const j = c.juice;
  if (!j) return c;
  const seed = (c.circuit.rng ^ Math.imul(c.circuit.held + 7, 0x165667b1)) >>> 0;
  if (detectable(j) && !j.banned && roll(seed, 3) < randomTestOdds(c.circuit.level, j.busts)) {
    return punish(c, j.cycle!.kind, false, currentPurse(c), false);
  }
  const { juice, points } = tickJuice(j);
  const notices: Notice[] = [];
  const was = j.cycle;
  const now = juice.cycle;
  const doc = was ? DOCS[was.doc].name : "The Doc";
  if (points > 0) notices.push({ from: doc, text: `Feeling it? +${points} extra training point${points > 1 ? "s" : ""} from the cycle this camp.${now && now.on === 0 ? ` That's the cycle done. You'll crash for a bit, and you'll test clean in ${now.window} turn${now.window === 1 ? "" : "s"}.` : ""}` });
  if (was && was.on === 0 && (was.window > 0 || was.crash > 0) && !now) notices.push({ from: doc, text: "You're clean. Nobody can prove a thing." });
  if (j.suspended > 0 && juice.suspended === 0) notices.push({ from: AGENCY, text: `Your ban's served, ${c.name}. You're cleared to fight again.` });
  return { ...c, juice, training: { ...c.training, points: c.training.points + points }, notices: [...c.notices, ...notices] };
}

/** Word of fighters in your league who failed a drug test on the cards held since `c`. */
function bustNews(c: Career, after: Circuit): Notice[] {
  return bustedAfter(c.circuit, after)
    .filter((b) => b.fighter.level === after.level && !after.away)
    .map(({ fighter: f, wasChamp, until }) => ({
      from: AGENCY,
      text: `${wasChamp ? "Champion " : ""}${f.name} has failed a drug test${wasChamp ? " and been stripped of the belt" : ""}: banned ${until === null ? "for life" : `until ${monthLabel(monthOf(after, until))}`}.`,
    }));
}
