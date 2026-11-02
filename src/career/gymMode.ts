// Gym mode: you run a gym instead of fighting. Hire up to three fighters off the circuit, fight their bouts yourself,
// watch them, or let them play out, and take a cut of every purse. Spend it on a better gym: harder moves to teach,
// more XP for every fight, and more training points.
// The circuit is a career's (see `circuit.ts`), with you on none of its cards (`away`): your fighters are CPU fighters
// on it, matched on the cards like everyone else, with their bouts left for you.

import { PHASES } from "../engine";
import type { CornerBonus, DeckList, GameState, Phase } from "../engine";
import type { Bot } from "../ai";
import { autoFight } from "../match/autoFight";
import { aInjury } from "./injuries";
import { CPU_GYM_TIER, LEVELS, STYLES, champion, completeManagedCard, cpuBuild, cpuFighter, cpuMoves, fighter, injuryOf, levelOf, newCircuit, opponentIn, rankOf, recordOf, signBout } from "./circuit";
import type { BoutResult, Circuit, CircuitFighter, Level, Method, Outcome, Style } from "./circuit";
import { PURSE_BASE, money, purse } from "./gyms";
import type { Attribute } from "./gyms";
import { KINDS, MAX_COPIES, MOVE_TIERS, STARTER_MOVES, cantLearn, fightDeck, learn, levelUp, normalizeMoves, pileSize, setCopies } from "./moves";
import type { Moves } from "./moves";
import { leagueName, theLeague } from "./places";
import { defaultBrand, type GymBrand } from "../sprites/brand";
import type { FaceLook } from "../sprites/face";
import type { Home } from "./places";

/** How many fighters a gym can have at once. */
export const ROSTER_MAX = 3;
/**
 * Your cut of every purse your fighters earn (show money and win bonus): 10% to start, and each step up the ladder,
 * bought on its own like a gym upgrade, takes more of it, up to 20%.
 */
export const CUTS: { cut: number; cost: number; name: string }[] = [
  { cut: 0.1, cost: 0, name: "Standard deal" },
  { cut: 0.15, cost: 750, name: "Better contracts" },
  { cut: 0.2, cost: 3_000, name: "Top manager" },
];
/** What you open with. */
export const START_CASH = 1_500;

export interface GymLevel {
  name: string;
  /** What it costs to upgrade to this level from the one below. */
  cost: number;
  /** The hardest moves it can teach (see `MOVE_TIERS`). */
  tier: 1 | 2 | 3;
  /** XP each fighter earns for a win, and for a loss or draw. */
  xpWin: number;
  xpOther: number;
  /** Training points each fighter gets after every fight. */
  points: number;
  blurb: string;
}

/** Every step up buys one or two things at a time: a tier of moves, more XP, or more training. */
export const GYM_LEVELS: GymLevel[] = [
  { name: "Garage gym", cost: 0, tier: 1, xpWin: 1, xpOther: 0, points: 1, blurb: "Two bags, one mat, and a space heater." },
  { name: "Warehouse gym", cost: 1_000, tier: 2, xpWin: 1, xpOther: 0, points: 1, blurb: "Room for a cage. Coaches who can teach the harder stuff." },
  { name: "Training centre", cost: 5_000, tier: 2, xpWin: 2, xpOther: 1, points: 2, blurb: "Film study, sparring partners, a strength coach: twice the XP and training." },
  { name: "Performance institute", cost: 20_000, tier: 3, xpWin: 2, xpOther: 1, points: 2, blurb: "Ice baths and black belts. Every move in the game is taught here." },
  { name: "Fight factory", cost: 75_000, tier: 3, xpWin: 3, xpOther: 1, points: 3, blurb: "Where champions are made. The most XP and training money can buy." },
];

/** One of your fighters: who they are on the circuit, the moves you've taught them, and what they've done for you. */
export interface GymFighter {
  id: string;
  moves: Moves;
  /** Training points not spent yet. */
  points: number;
  /** Points put into each attribute since you hired them. */
  trained: Record<Attribute, number>;
  /** The card they were hired after. */
  hired: number;
  wins: number;
  losses: number;
  draws: number;
  /** Your cut of their purses, all told. */
  earned: number;
}

/** How you're handling a bout: playing it, watching it, or not watching. */
export type BoutMode = "fight" | "watch" | "sim";

/** One of your fighters' bouts on the card you've booked. */
export interface GymBout {
  /** Your fighter (the red corner when it's two of yours). */
  fighter: string;
  opponent: string;
  /** The opponent is one of yours too: it can be watched or left to play out, not fought. */
  teammate?: boolean;
  level: Level;
  title: boolean;
  rounds: 3 | 5;
  /** How it went, once it's done (the winner by circuit id), and how you saw it. */
  result?: BoutResult & { mode: BoutMode };
  /** A fight or a watch left part way, to pick back up. */
  state?: GameState;
  mode?: BoutMode;
}

export interface GymRecord {
  card: number;
  fighter: string;
  opponent: string;
  level: Level;
  title: boolean;
  outcome: Outcome;
  method: Method;
  /** Your cut of the purse. */
  cut: number;
}

export interface GymNotice {
  from: string;
  text: string;
}

export interface GymSave {
  /** The gym's name. */
  name: string;
  home: Home;
  circuit: Circuit;
  cash: number;
  /** Index into `GYM_LEVELS`. */
  level: number;
  /** Index into `CUTS` (unset on gyms from before cuts were upgraded: the first). */
  cutLevel?: number;
  /** The colours and logo your fighters wear (unset on gyms from before branding: picked from the name, see `gymBrand`). */
  brand?: GymBrand;
  roster: GymFighter[];
  /** Your fighters' bouts on the card you've booked, or null between cards. */
  bouts: GymBout[] | null;
  /** Every bout your fighters have had for you, most recent first. */
  history: GymRecord[];
  notices: GymNotice[];
}

// ---------- Saving ----------

const DB = "king-of-the-hexagon";
const STORE = "career";
/** Its own slot next to the career's: you can run a gym and have a fighter's career on the go. */
const SLOT = "gym";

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

export async function loadGym(): Promise<GymSave | null> {
  try {
    const g = await run<GymSave | undefined>("readonly", (s) => s.get(SLOT));
    if (!g) return null;
    return { ...g, roster: g.roster.map((f) => ({ ...f, moves: normalizeMoves(f.moves) })) };
  } catch {
    return null;
  }
}

export async function saveGym(g: GymSave): Promise<void> {
  try {
    await run("readwrite", (s) => s.put(g, SLOT));
  } catch {
    // Storage blocked: the gym still works for this session.
  }
}

export async function deleteGym(): Promise<void> {
  try {
    await run("readwrite", (s) => s.delete(SLOT));
  } catch {
    // Nothing to delete.
  }
}

// ---------- Starting out ----------

function thisMonth(): number {
  const now = new Date();
  return now.getFullYear() * 12 + now.getMonth();
}

/** A new gym on a freshly generated circuit, with nobody on the books yet. */
export function newGym(name: string, home: Home): GymSave {
  // You're on none of the cards (`away`), and young enough on its books never to retire.
  const circuit = newCircuit(Date.now() >>> 0, { start: thisMonth(), age: 0, away: true });
  return {
    name, home, circuit, cash: START_CASH, level: 0, roster: [], bouts: null, history: [],
    notices: [{
      from: "Coach Davis",
      text: `So you're running ${name} now. Here's how it works: hire up to ${ROSTER_MAX} fighters from any league (the amateurs come cheap), and every card they're on, you can work their corner and fight it yourself, watch, or let it play out. You take ${CUTS[0].cut * 100}% of every purse to start, up to ${CUTS[CUTS.length - 1].cut * 100}% as you build up your contracts. Put it into the gym and your fighters learn harder moves, earn more XP and train harder.`,
    }],
  };
}

// ---------- Looking things up ----------

export function gymLevel(g: GymSave): GymLevel {
  return GYM_LEVELS[g.level];
}

/** Your gym's colours and logo. */
export function gymBrand(g: GymSave): GymBrand {
  return g.brand ?? defaultBrand(g.name);
}

export function setBrand(g: GymSave, brand: GymBrand): GymSave {
  return { ...g, brand };
}

/** A look in your gym's colours, if it's one of your fighters'. */
export function gymLook(g: GymSave, id: string, look: FaceLook): FaceLook {
  return rosterFighter(g, id) ? { ...look, brand: gymBrand(g) } : look;
}

export function rosterFighter(g: GymSave, id: string): GymFighter | undefined {
  return g.roster.find((f) => f.id === id);
}

/** Everyone still fighting on the circuit, at a level, best first. */
export function activeAt(c: Circuit, level: Level): CircuitFighter[] {
  return c.divisions[level].rankings.map((id) => fighter(c, id)!).filter(Boolean);
}

/**
 * What it costs to sign someone: four times their league's base purse, 10% more for every win they have there, and half
 * as much again for a contender (top 5) or twice as much for a champion.
 */
export function hireFee(c: Circuit, id: string): number {
  const level = levelOf(c, id);
  const { wins } = recordOf(c, id, level);
  const rank = rankOf(c, id);
  const star = champion(c, level) === id ? 2 : rank >= 0 && rank < 5 ? 1.5 : 1;
  return Math.round((PURSE_BASE[level] * 4 * 1.1 ** Math.min(wins, 20) * star) / 50) * 50;
}

/** Why you can't hire someone right now, or null if you can. */
export function cantHire(g: GymSave, id: string): string | null {
  if (rosterFighter(g, id)) return "On your books";
  if (g.bouts) return "Finish the card first";
  if (g.roster.length >= ROSTER_MAX) return `Your gym holds ${ROSTER_MAX}`;
  const fee = hireFee(g.circuit, id);
  if (g.cash < fee) return `Needs ${money(fee - g.cash)} more`;
  return null;
}

/**
 * A fighter's moves when you hire them: the basics, plus any moves they've `learned`, in their style's mix. The advanced
 * moves their style is known for (a karateka's spinning kicks) wait until they learn them.
 */
export function styleMoves(style: Style, learned: string[] = []): Moves {
  const known = [...new Set([...STARTER_MOVES, ...learned])];
  // Their style's mix of what they know: the advanced moves it fights with wait until they're learned.
  const deck = {} as DeckList;
  for (const phase of PHASES) {
    deck[phase] = {} as DeckList[Phase];
    for (const kind of KINDS) {
      const pile = STYLES[style].bot.deck![phase][kind];
      deck[phase][kind] = scaledPile(Object.fromEntries(Object.entries(pile).filter(([id]) => known.includes(id))), pileSize(phase, kind));
    }
  }
  return { xp: 0, known, levels: {}, deck, perks: [] };
}

/** A pile in the same mix as `source`, scaled down to `size` cards (at most `MAX_COPIES` of any one). */
function scaledPile(source: Record<string, number>, size: number): Record<string, number> {
  const ids = Object.keys(source);
  const full = Object.values(source).reduce((a, b) => a + b, 0);
  const pile: Record<string, number> = Object.fromEntries(ids.map((id) => [id, Math.min(MAX_COPIES, Math.floor((source[id] * size) / full))]));
  let total = Object.values(pile).reduce((a, b) => a + b, 0);
  while (total < size) {
    const open = ids.filter((id) => pile[id] < MAX_COPIES).sort((a, b) => pile[a] - pile[b] || source[b] - source[a]);
    if (!open.length) break;
    pile[open[0]]++;
    total++;
  }
  return pile;
}

/** The bot that fights for one of your fighters when you're not: their style, with the moves you've taught them. */
export function gymBot(c: Circuit, f: GymFighter): Bot {
  return { ...STYLES[fighter(c, f.id)!.style].bot, deck: fightDeck(f.moves) };
}

/**
 * Whoever's in a corner, as they fight when nobody's playing them: one of yours with their loadout and perks, anyone
 * else as the circuit fights them (see `cpuFighter`).
 */
export function corner(g: GymSave, id: string): { bot: Bot; perks: string[]; corner: CornerBonus } {
  const mine = rosterFighter(g, id);
  const cpu = cpuFighter(g.circuit, fighter(g.circuit, id)!);
  if (mine) return { bot: gymBot(g.circuit, mine), perks: mine.moves.perks, corner: cpu.corner };
  return { bot: cpu.bot, perks: cpu.perks, corner: cpu.corner };
}

/**
 * What a fighter knows when you hire them: the basics in their style's mix, plus whatever they've learned and trained
 * on the circuit and the perks they've picked (see `cpuMoves`). Their style's advanced moves come only as far as their
 * league's gyms teach: an amateur gets the basics and a tier 1 move or two, a regional fighter the tier 2 moves too, and
 * the national leagues everything.
 */
export function hiredMoves(c: Circuit, f: CircuitFighter): Moves {
  const { learned, levels, perks } = cpuMoves(c, f);
  // Of the advanced moves their style fights with, only the ones their league's gyms teach (`CPU_GYM_TIER`).
  const deck = STYLES[f.style].bot.deck!;
  const style = PHASES.flatMap((p) => KINDS.flatMap((k) => Object.keys(deck[p][k]))).filter((id) => (MOVE_TIERS[id] ?? 0) <= CPU_GYM_TIER[f.level]);
  const moves = styleMoves(f.style, [...style, ...learned]);
  return { ...moves, levels: Object.fromEntries(Object.entries(levels).filter(([id]) => moves.known.includes(id))), perks: [...perks] };
}

// ---------- Running the gym ----------

/** Sign a fighter, paying their fee. */
export function hire(g: GymSave, id: string): GymSave {
  if (cantHire(g, id)) return g;
  const f = fighter(g.circuit, id)!;
  const recruit: GymFighter = {
    id, moves: hiredMoves(g.circuit, f), points: 0, trained: { hp: 0, stamina: 0, head: 0, body: 0, legs: 0 },
    hired: g.circuit.held, wins: 0, losses: 0, draws: 0, earned: 0,
  };
  return { ...g, cash: g.cash - hireFee(g.circuit, id), roster: [...g.roster, recruit] };
}

/** Let a fighter go (nothing back on their fee). Not with a card booked. */
export function release(g: GymSave, id: string): GymSave {
  if (g.bouts) return g;
  return { ...g, roster: g.roster.filter((f) => f.id !== id) };
}

/** Upgrade to the next gym level, if you can afford it. */
/** Your cut of every purse now. */
export function cutOf(g: GymSave): number {
  return CUTS[g.cutLevel ?? 0].cut;
}

/** Take a bigger cut: the next step on `CUTS`, if you can afford it. */
export function raiseCut(g: GymSave): GymSave {
  const at = g.cutLevel ?? 0;
  const next = CUTS[at + 1];
  if (!next || g.cash < next.cost) return g;
  return { ...g, cash: g.cash - next.cost, cutLevel: at + 1 };
}

export function upgrade(g: GymSave): GymSave {
  const next = GYM_LEVELS[g.level + 1];
  if (!next || g.cash < next.cost) return g;
  return { ...g, cash: g.cash - next.cost, level: g.level + 1 };
}

function withFighter(g: GymSave, id: string, fn: (f: GymFighter) => GymFighter | null): GymSave {
  const f = rosterFighter(g, id);
  const next = f && fn(f);
  return next ? { ...g, roster: g.roster.map((x) => (x.id === id ? next : x)) } : g;
}

/** Teach one of your fighters a move for its cost in XP, if your gym can teach it. */
export function teach(g: GymSave, id: string, move: string): GymSave {
  return withFighter(g, id, (f) => {
    const moves = learn(f.moves, move, gymLevel(g).tier);
    return moves && { ...f, moves };
  });
}

/** Why one of your fighters can't learn a move (null if they can). */
export function cantTeach(g: GymSave, id: string, move: string): string | null {
  const f = rosterFighter(g, id);
  return f ? cantLearn(f.moves, move, gymLevel(g).tier) : "Not yours";
}

/** Train one of their moves up a level for its cost in XP. */
export function sharpen(g: GymSave, id: string, move: string): GymSave {
  return withFighter(g, id, (f) => {
    const moves = levelUp(f.moves, move);
    return moves && { ...f, moves };
  });
}

/** Carry `n` copies of a move in their loadout. */
export function setGymCopies(g: GymSave, id: string, move: string, n: number): GymSave {
  return withFighter(g, id, (f) => {
    const moves = setCopies(f.moves, move, n);
    return moves && { ...f, moves };
  });
}

/**
 * Put a training point into one of your fighters: +1 to their health, stamina, or head, body or legs on the circuit.
 * Their potential goes up with it, so it never eats into the growth they'd have had anyway.
 */
export function trainFighter(g: GymSave, id: string, attr: Attribute): GymSave {
  const f = rosterFighter(g, id);
  if (!f || f.points <= 0 || g.bouts) return g;
  const circuit: Circuit = {
    ...g.circuit,
    fighters: g.circuit.fighters.map((x) => {
      if (x.id !== id) return x;
      const raised = { ...x, potential: x.potential === undefined ? undefined : x.potential + 1 };
      return attr === "hp" ? { ...raised, health: x.health + 1 } : { ...raised, trained: { ...x.trained, [attr]: (x.trained?.[attr] ?? 0) + 1 } };
    }),
  };
  const next = withFighter(g, id, (m) => ({ ...m, points: m.points - 1, trained: { ...m.trained, [attr]: m.trained[attr] + 1 } }));
  return { ...next, circuit };
}

/** One of your fighters as they fight: their health, stamina and areas on the circuit. */
export function fighterBuild(g: GymSave, id: string) {
  return cpuBuild(fighter(g.circuit, id)!);
}

/** Anyone on your books who's retired, gone (and a word about it). */
function withoutRetired(g: GymSave): GymSave {
  const gone = g.roster.filter((f) => fighter(g.circuit, f.id)?.retired !== undefined);
  if (gone.length === 0) return g;
  return {
    ...g,
    roster: g.roster.filter((f) => !gone.includes(f)),
    notices: [...g.notices, ...gone.map((f) => ({ from: g.name, text: `${fighter(g.circuit, f.id)!.name} has retired. They went ${f.wins}-${f.losses}${f.draws ? `-${f.draws}` : ""} for you and earned you ${money(f.earned)}. That's a spot open on your books.` }))],
  };
}

/**
 * Book the next card: the card in between is fought now (none of yours are on it), and your fighters are all matched on
 * the one after, their bouts waiting for you. With nobody on your books the cards just go by.
 */
export function bookCard(g: GymSave): GymSave {
  if (g.bouts) return g;
  const ids = new Set(g.roster.map((f) => f.id));
  const circuit = signBout(g.circuit, null, false, false, ids);
  const bouts: GymBout[] = circuit.card!.bouts.flatMap((b): GymBout[] => {
    const red = ids.has(b.red) ? b.red : ids.has(b.blue) ? b.blue : null;
    if (!red) return [];
    const opponent = opponentIn(b, red);
    return [{ fighter: red, opponent, ...(ids.has(opponent) && { teammate: true }), level: b.level, title: b.title, rounds: b.rounds }];
  });
  const idle = g.roster.filter((f) => !bouts.some((b) => b.fighter === f.id || b.opponent === f.id));
  const booked = withoutRetired({
    ...g,
    circuit,
    bouts,
    notices: [...g.notices, ...idle.filter((f) => fighter(circuit, f.id)?.retired === undefined).map((f) => {
      const hurt = injuryOf(circuit, f.id);
      const name = fighter(circuit, f.id)!.name;
      return { from: g.name, text: hurt ? `${name} is out with ${aInjury(hurt.kind)} and misses this card.` : `Nobody was free to fight ${name} on this card. They'll be on the next one.` };
    })],
  });
  return bouts.length === 0 ? finishCard(booked) : booked;
}

/** A bout left part way, saved as of `state` (and how you're seeing it). */
export function boutProgress(g: GymSave, fighterId: string, mode: BoutMode, state: GameState): GymSave {
  return { ...g, bouts: g.bouts?.map((b) => (b.fighter === fighterId ? { ...b, mode, state } : b)) ?? null };
}

/**
 * One of your fighters' bouts is over, `outcome` theirs: on the books, and once every bout of yours is done, the rest of
 * the card's fought and everyone's paid.
 */
export function recordBout(g: GymSave, fighterId: string, mode: BoutMode, r: { outcome: Outcome; method: Method; round?: number; seconds?: number }): GymSave {
  const bout = g.bouts?.find((b) => b.fighter === fighterId);
  if (!bout || bout.result) return g;
  const winner = r.outcome === "draw" ? "draw" : r.outcome === "win" ? fighterId : bout.opponent;
  const result = { winner, method: r.method, round: r.round, seconds: r.seconds, mode };
  const next = { ...g, bouts: g.bouts!.map((b) => (b.fighter === fighterId ? { ...b, result, state: undefined } : b)) };
  return next.bouts!.every((b) => b.result) ? finishCard(next) : next;
}

/** Let a bout play out without watching. */
export function simBout(g: GymSave, fighterId: string): GymSave {
  const bout = g.bouts?.find((b) => b.fighter === fighterId);
  if (!bout || bout.result) return g;
  const side = (id: string) => ({ ...corner(g, id), name: fighter(g.circuit, id)!.name, ...cpuBuild(fighter(g.circuit, id)!) });
  const auto = autoFight([side(fighterId), side(bout.opponent)], (Math.random() * 0xffffffff) >>> 0, bout.rounds);
  const outcome: Outcome = auto.winner === "draw" ? "draw" : auto.winner === 0 ? "win" : "loss";
  return recordBout(g, fighterId, "sim", { outcome, method: auto.method, round: auto.round, seconds: auto.seconds });
}

/** Every bout of yours left on the card, played out without watching. */
export function simAll(g: GymSave): GymSave {
  return (g.bouts ?? []).filter((b) => !b.result).reduce((acc, b) => simBout(acc, b.fighter), g);
}

/**
 * The card's done: the rest of it is fought, and each of your fighters gets their purse (show money, and the same again
 * for a win), of which you take your cut (see `CUTS`); XP and training points by your gym's level; and their record with you.
 */
function finishCard(g: GymSave): GymSave {
  const bouts = g.bouts ?? [];
  const results = Object.fromEntries(bouts.map((b) => [b.fighter, b.result!]));
  const lvl = gymLevel(g);
  const card = g.circuit.card!.number;
  let cash = g.cash;
  const history: GymRecord[] = [];
  const lines: string[] = [];
  const roster = g.roster.map((f) => {
    const b = bouts.find((x) => x.fighter === f.id || x.opponent === f.id);
    if (!b?.result) return f;
    const me = fighter(g.circuit, f.id)!;
    const opp = opponentIn({ red: b.fighter, blue: b.opponent }, f.id);
    const outcome: Outcome = b.result.winner === "draw" ? "draw" : b.result.winner === f.id ? "win" : "loss";
    const p = purse(recordOf(g.circuit, f.id, b.level).wins, b.level);
    const cut = Math.round((p.show + (outcome === "win" ? p.win : 0)) * cutOf(g));
    cash += cut;
    history.push({ card, fighter: me.name, opponent: fighter(g.circuit, opp)!.name, level: b.level, title: b.title, outcome, method: b.result.method, cut });
    const how = b.result.method === "KO" ? "by KO" : b.result.method === "submission" ? "by submission" : b.result.method === "pin" ? "by pin" : b.result.method === "towel" ? "(towel)" : "on the cards";
    lines.push(`${me.name} ${outcome === "win" ? `beat ${fighter(g.circuit, opp)!.name} ${how}` : outcome === "loss" ? `lost to ${fighter(g.circuit, opp)!.name} ${how}` : `drew with ${fighter(g.circuit, opp)!.name}`}${b.title && outcome === "win" ? " 🏆" : ""}: your cut ${money(cut)}.`);
    const xp = outcome === "win" ? lvl.xpWin : lvl.xpOther;
    return {
      ...f,
      moves: { ...f.moves, xp: f.moves.xp + xp },
      points: f.points + lvl.points,
      wins: f.wins + (outcome === "win" ? 1 : 0),
      losses: f.losses + (outcome === "loss" ? 1 : 0),
      draws: f.draws + (outcome === "draw" ? 1 : 0),
      earned: f.earned + cut,
    };
  });
  const circuit = completeManagedCard(g.circuit, results);
  const moved = roster.flatMap((f) => {
    const was = fighter(g.circuit, f.id)!.level;
    const now = fighter(circuit, f.id)!;
    return now.retired === undefined && was !== now.level
      ? [`${now.name} ${LEVELS.indexOf(now.level) > LEVELS.indexOf(was) ? "has moved up to" : "has been sent down to"} ${theLeague(g.home, now.level)}.`]
      : [];
  });
  const notices = lines.length ? [{ from: g.name, text: [...lines, ...moved].join(" ") }] : moved.length ? [{ from: g.name, text: moved.join(" ") }] : [];
  return withoutRetired({ ...g, cash, roster, circuit, bouts: null, history: [...history.reverse(), ...g.history], notices: [...g.notices, ...notices] });
}

export function dismissGymNotice(g: GymSave): GymSave {
  return { ...g, notices: g.notices.slice(1) };
}

// ---------- Showing it ----------

/** "Regional #4", "UHC champion", "Amateur, unranked". */
export function standing(g: GymSave, id: string): string {
  const level = levelOf(g.circuit, id);
  const league = leagueName(g.home, level);
  if (champion(g.circuit, level) === id) return `${league} champion`;
  const rank = rankOf(g.circuit, id);
  return rank >= 0 && rank < 15 ? `${league} #${rank + 1}` : `${league}, unranked`;
}

/** Their purse as it stands (to show and to win), and your cut of a win. */
export function purseOf(g: GymSave, id: string): { show: number; cut: number } {
  const level = levelOf(g.circuit, id);
  const p = purse(recordOf(g.circuit, id, level).wins, level);
  return { show: p.show, cut: Math.round((p.show + p.win) * cutOf(g)) };
}
