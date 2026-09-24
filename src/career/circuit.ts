// The amateur circuit: the fighters you share the scene with, the rankings, and the fight cards everyone fights on.
// Pure and seeded: the same circuit and the same results always play out the same way.

import { boxerBot, karateBot, muayThaiBot, wrestlerBot } from "../ai";
import type { Bot } from "../ai";
import { nextRandom } from "../engine/rng";
import { autoFight } from "../match/autoFight";
import { randomLook } from "../sprites/face";
import type { FaceLook } from "../sprites/face";

export type Outcome = "win" | "loss" | "draw";
/** How it ended: the engine's reasons, or "towel" for a forfeit. */
export type Method = "KO" | "submission" | "decision" | "towel";

export type Style = "karate" | "boxer" | "muayThai" | "wrestler";

/** Each fighting style: the bot that fights it, and the build it tends to come in (inches, pounds). */
export const STYLES: Record<Style, { bot: Bot; label: string; blurb: string; height: [number, number]; weight: [number, number] }> = {
  karate: { bot: karateBot, label: "Karate", blurb: "Fast strikes from range, then gone.", height: [72, 77], weight: [155, 180] },
  boxer: { bot: boxerBot, label: "Boxer", blurb: "Lives in the pocket. Dirty boxes in the clinch.", height: [68, 73], weight: [150, 185] },
  muayThai: { bot: muayThaiBot, label: "Muay Thai", blurb: "Kicks, then drags you into knees and elbows.", height: [69, 74], weight: [145, 175] },
  wrestler: { bot: wrestlerBot, label: "Wrestler", blurb: "Gets it to the ground at all costs.", height: [65, 70], weight: [170, 210] },
};

/** Your id in the rankings and on the cards. */
export const PLAYER = "player";
/** How many amateurs you share the circuit with. */
export const AMATEURS = 15;
/** The best of them at the start (the top 5) are tougher, for good: 30 health instead of 20. */
export const TOUGH_AT_START = 5;
export const AMATEUR_HEALTH = 20;
export const TOUGH_HEALTH = 30;
/** Numbered ranks; anyone below is unranked. The top one holds the belt. */
export const RANKED = 15;
/** A title shot takes a place in the top 5 (behind the champion) and this many wins in a row. */
export const CONTENDERS = 5;
export const TITLE_STREAK = 3;
/** A champion who loses after this many successful defenses gets the rematch straight away. */
export const REMATCH_DEFENSES = 3;
/**
 * Fighters on your card, you included: half the circuit. The other half fight on a card held in between your fights
 * (everyone but you and the opponent you've just signed, who sit it out).
 */
export const CARD_FIGHTERS = Math.ceil((AMATEURS + 1) / 2);
/** How many opponents you get to choose from for each card. */
export const OFFERS = 3;
/** Going this many wins without a loss gets you noticed by the regional promotions. */
export const REGIONALS_AT = 3;

export interface CircuitFighter {
  id: string;
  name: string;
  look: FaceLook;
  style: Style;
  health: number;
}

export interface FighterRecord {
  wins: number;
  losses: number;
  draws: number;
  /** Wins in a row, up to now. */
  streak: number;
  /** The number of the last card they fought on (0 for none yet), and who against. */
  lastCard: number;
  lastOpponent?: string;
}

export interface Bout {
  red: string;
  blue: string;
  title: boolean;
  rounds: 3 | 5;
  result?: { winner: string | "draw"; method: Method };
}

export interface FightCard {
  number: number;
  /** Undercard first, main event last. */
  bouts: Bout[];
  /** The rankings going into the card, to show who moved. */
  before: string[];
}

/** A finished bout on the circuit's books, for everyone's fight record. */
export interface LoggedBout {
  /** The card it was on. */
  card: number;
  red: string;
  blue: string;
  title: boolean;
  winner: string | "draw";
  method: Method;
}

export interface Circuit {
  /** RNG state: matchmaking, and the seeds of the fights you don't fight in. */
  rng: number;
  fighters: CircuitFighter[];
  /** Everyone's record on the circuit, you included (under PLAYER). */
  records: Record<string, FighterRecord>;
  /** Everyone, best first, you included: the first holds the belt. */
  rankings: string[];
  /** The champion's successful title defenses in a row. */
  defenses: number;
  /** An immediate rematch owed to a long-reigning champion who lost the belt. */
  rematch: { champion: string; challenger: string } | null;
  /** Who you can sign to fight on the next card. */
  offers: string[];
  /** The card you've signed onto, while your fight on it is on. */
  card: FightCard | null;
  /** Your last card, with everyone's results. */
  last: FightCard | null;
  /**
   * The latest card held in between your fights, with its results: fought (simulated) as soon as you sign your next
   * fight, so it comes before your card. Null on saves from before there were two cards.
   */
  interim: FightCard | null;
  /** Every bout fought on the circuit, oldest first. */
  log: LoggedBout[];
  /** How many cards have been held. */
  held: number;
  /** You've gone 3-0: the regional promotions will be calling. */
  regionals: boolean;
}

// ---------- Randomness ----------

/** A little RNG over the circuit's state. */
function rng(state: number) {
  let s = state;
  const next = () => {
    const r = nextRandom(s);
    s = r.state;
    return r.value;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const shuffle = <T>(arr: readonly T[]): T[] => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = int(0, i);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  return { next, int, shuffle, seed: () => int(0, 0xffffffff) >>> 0, get state() { return s; } };
}

// ---------- Generating the circuit ----------

const FIRST_NAMES = [
  "Dusty", "Marco", "Tre", "Bojan", "Kenji", "Rafael", "Cody", "Anton", "Duke", "Luis", "Sione", "Nate", "Viktor", "Jamal",
  "Tariq", "Emeka", "Rory", "Hector", "Oleg", "Deshawn", "Mateus", "Kai", "Jonah", "Arturo", "Brock", "Levan", "Paulo",
  "Ike", "Shamil", "Wes",
];
const LAST_NAMES = [
  "Grubb", "Okafor", "Vasquez", "Petrović", "Tanaka", "Silva", "Kowalski", "Brandt", "McCready", "Ortega", "Faleolo",
  "Duggan", "Ivanov", "Whitlock", "Haddad", "Nwosu", "Kerrigan", "Delgado", "Sokolov", "Pruitt", "Barbosa", "Kahale",
  "Stroud", "Mendes", "Lasko", "Gelashvili", "Ramos", "Achebe", "Magomedov", "Tully",
];

/** A starting record that fits a rank: the better placed have more wins and fewer losses behind them. */
function startingRecord(rank: number, r: ReturnType<typeof rng>): FighterRecord {
  const wins = Math.max(0, Math.round((AMATEURS - rank) / 3)) + r.int(0, 1);
  const losses = rank === 0 ? 0 : r.int(0, rank < TOUGH_AT_START ? 1 : 3);
  // Nobody starts with a title shot already earned: they fight for it on the circuit like you.
  const streak = rank === 0 ? wins : r.int(0, Math.min(wins, TITLE_STREAK - 1));
  return { wins, losses, draws: 0, streak, lastCard: 0 };
}

/** A fresh circuit: 15 amateurs, the four styles shared out between them, ranked with the top 5 tougher. You're unranked. */
export function newCircuit(seed: number): Circuit {
  const r = rng(seed);
  // Round-robin through the styles (in a random order, so a different style comes up one short each time).
  const order = r.shuffle(Object.keys(STYLES) as Style[]);
  const styles = r.shuffle(Array.from({ length: AMATEURS }, (_, i) => order[i % order.length]));
  const first = r.shuffle(FIRST_NAMES);
  const last = r.shuffle(LAST_NAMES);
  const fighters = styles.map((style, i): CircuitFighter => {
    const { height, weight } = STYLES[style];
    return {
      id: `a${i + 1}`,
      name: `${first[i]} ${last[i]}`,
      look: { ...randomLook(r.seed()).look, height: r.int(...height), weight: r.int(...weight) },
      style,
      health: i < TOUGH_AT_START ? TOUGH_HEALTH : AMATEUR_HEALTH,
    };
  });
  const records: Record<string, FighterRecord> = { [PLAYER]: { wins: 0, losses: 0, draws: 0, streak: 0, lastCard: 0 } };
  fighters.forEach((f, i) => (records[f.id] = startingRecord(i, r)));
  const c: Circuit = {
    rng: r.state,
    fighters,
    records,
    rankings: [...fighters.map((f) => f.id), PLAYER],
    defenses: 0,
    rematch: null,
    offers: [],
    card: null,
    last: null,
    interim: null,
    log: [],
    held: 0,
    regionals: false,
  };
  return withOffers(c);
}

// ---------- Looking things up ----------

export function fighter(c: Circuit, id: string): CircuitFighter | undefined {
  return c.fighters.find((f) => f.id === id);
}

/** 0 for the champion. */
export function rankOf(c: Circuit, id: string): number {
  return c.rankings.indexOf(id);
}

export function rankLabel(rank: number): string {
  return rank < 0 || rank >= RANKED ? "Unranked" : `#${rank + 1}`;
}

export function champion(c: Circuit): string {
  return c.rankings[0];
}

/** Ranked #2 to #5 and on a 3-fight winning streak. */
export function titleEligible(c: Circuit, id: string): boolean {
  const rank = rankOf(c, id);
  return rank >= 1 && rank < CONTENDERS && c.records[id].streak >= TITLE_STREAK;
}

/** The bout you've signed for on the card that's on. */
export function playerBout(c: Circuit): Bout | undefined {
  return c.card?.bouts.find((b) => b.red === PLAYER || b.blue === PLAYER);
}

export function opponentIn(b: { red: string; blue: string }, id: string): string {
  return b.red === id ? b.blue : b.red;
}

/** Someone's bouts on the circuit, most recent first. */
export function boutsOf(c: Circuit, id: string): LoggedBout[] {
  return c.log.filter((b) => b.red === id || b.blue === id).reverse();
}

/** The circuit's books from a finished card. */
export function logCard(card: FightCard): LoggedBout[] {
  return card.bouts.filter((b) => b.result).map((b) => ({ card: card.number, red: b.red, blue: b.blue, title: b.title, winner: b.result!.winner, method: b.result!.method }));
}

// ---------- Matchmaking ----------

/** Who you can sign to fight next. */
function offersFor(c: Circuit, r: ReturnType<typeof rng>): string[] {
  const champ = champion(c);
  // A rematch that's owed is the only fight on offer to either of the two in it.
  if (c.rematch?.champion === PLAYER) return [c.rematch.challenger];
  if (c.rematch?.challenger === PLAYER) return [c.rematch.champion];
  const reserved = new Set([PLAYER, champ, ...(c.rematch ? [c.rematch.challenger] : [])]);
  const pool = c.rankings.filter((id) => !reserved.has(id));
  // The champion only fights for the belt: defend against the best contenders, those who've earned it first.
  if (champ === PLAYER) {
    const eligible = pool.filter((id) => titleEligible(c, id));
    return [...eligible, ...pool.filter((id) => !eligible.includes(id))].slice(0, OFFERS);
  }
  // Otherwise, fighters near your rank: a few of the nearest, picked at random.
  const mine = rankOf(c, PLAYER);
  const near = pool.slice().sort((a, b) => Math.abs(rankOf(c, a) - mine) - Math.abs(rankOf(c, b) - mine) || rankOf(c, a) - rankOf(c, b));
  const picks = r.shuffle(near.slice(0, OFFERS + 2)).slice(0, OFFERS);
  // Earned a title shot (and the champion's free): the champion's on offer too, in place of one of them.
  if (titleEligible(c, PLAYER) && !c.rematch) picks.splice(OFFERS - 1, 1, champ);
  return picks.sort((a, b) => rankOf(c, a) - rankOf(c, b));
}

function withOffers(c: Circuit): Circuit {
  const r = rng(c.rng);
  const offers = offersFor(c, r);
  return { ...c, offers, rng: r.state };
}

function bout(c: Circuit, red: string, blue: string): Bout {
  const title = red === champion(c) || blue === champion(c);
  return { red, blue, title, rounds: title ? 5 : 3 };
}

/** Pair fighters off for a card, each with the nearest-ranked left, but not the one they just fought if there's anyone else. */
function pairUp(c: Circuit, ids: string[]): Bout[] {
  const waiting = ids.slice().sort((a, b) => rankOf(c, a) - rankOf(c, b));
  const bouts: Bout[] = [];
  while (waiting.length >= 2) {
    const a = waiting.shift()!;
    const i = waiting.findIndex((b) => c.records[a].lastOpponent !== b);
    const [b] = waiting.splice(i === -1 ? 0 : i, 1);
    bouts.push(bout(c, a, b));
  }
  // Lowest ranked on first, building up to the main event.
  return bouts.reverse();
}

/** The number your next card will have: the card in between comes first. */
export function nextPlayerCard(c: Circuit): number {
  return c.held + 2;
}

/**
 * Sign to fight `opponent`, and make the matches for the next two cards. Your card gets half the circuit: your fight,
 * a title fight if the champion owes a rematch or has an eligible challenger, and an undercard. Everyone else is matched
 * on a card in between, which is fought right away, before yours, so neither you nor the one you've signed has a fight
 * in the meantime. (The champion only fights for the belt, and with an odd number left someone sits a card out.)
 */
export function signBout(c: Circuit, opponent: string): Circuit {
  const r = rng(c.rng);
  const champ = champion(c);
  const mine = bout(c, PLAYER, opponent);
  const taken = new Set([PLAYER, opponent]);
  const titleFight: Bout[] = [];

  // The champion defends if you're not already fighting for the belt.
  if (!taken.has(champ)) {
    const challenger = c.rematch?.challenger ?? c.rankings.find((id) => !taken.has(id) && titleEligible(c, id));
    if (challenger && !taken.has(challenger)) {
      titleFight.push(bout(c, champ, challenger));
      taken.add(champ).add(challenger);
    }
  }

  // Everyone else, shared out at random between the two cards.
  const rest = r.shuffle(c.rankings.filter((id) => !taken.has(id) && id !== champ));
  const onMine = Math.max(0, CARD_FIGHTERS - taken.size);
  const undercard = pairUp(c, rest.slice(0, onMine));
  const between: FightCard = { number: c.held + 1, bouts: pairUp(c, rest.slice(onMine)), before: c.rankings };
  const played = playOut({ ...c, rng: r.state }, between);

  const card: FightCard = {
    number: c.held + 2,
    // The title fight is the main event, whoever's in it.
    bouts: mine.title ? [...undercard, ...titleFight, mine] : [...undercard, mine, ...titleFight],
    // The rankings from before the card in between, so the hub shows how everyone moved over both.
    before: c.rankings,
  };
  return { ...played.circuit, interim: played.card, held: between.number, card, offers: [] };
}

// ---------- Results ----------

/** Put one bout's result on the records, and move the rankings: beat someone ranked above you and you take their spot. */
function applyResult(c: Circuit, b: Bout, winner: string | "draw", cardNumber: number): Circuit {
  const records = { ...c.records };
  for (const id of [b.red, b.blue]) {
    const rec = records[id];
    const won = winner === id;
    const lost = winner !== "draw" && !won;
    records[id] = {
      wins: rec.wins + (won ? 1 : 0),
      losses: rec.losses + (lost ? 1 : 0),
      draws: rec.draws + (winner === "draw" ? 1 : 0),
      streak: won ? rec.streak + 1 : 0,
      lastCard: cardNumber,
      lastOpponent: opponentIn(b, id),
    };
  }
  let { rankings, defenses, rematch } = c;
  const champ = champion(c);
  if (winner !== "draw") {
    const loser = opponentIn(b, winner);
    const [w, l] = [rankOf(c, winner), rankOf(c, loser)];
    if (w > l) {
      rankings = rankings.filter((id) => id !== winner);
      rankings.splice(l, 0, winner);
    }
  }
  if (b.title) {
    // The rematch owed is settled once it's fought.
    if (rematch && [b.red, b.blue].includes(rematch.champion) && [b.red, b.blue].includes(rematch.challenger)) rematch = null;
    if (winner === champ) defenses++;
    else if (winner !== "draw") {
      if (defenses >= REMATCH_DEFENSES) rematch = { champion: winner, challenger: champ };
      defenses = 0;
    }
  }
  return { ...c, records, rankings, defenses, rematch };
}

/**
 * Fight a card bout by bout, undercard up to the main event, putting every result on the records, the rankings and the
 * books. Your bout, if it's on it, goes the way `mine` says; the rest are simulated.
 */
function playOut(c: Circuit, card: FightCard, mine?: { outcome: Outcome; method: Method }): { circuit: Circuit; card: FightCard } {
  const r = rng(c.rng);
  let next: Circuit = { ...c };
  const bouts = card.bouts.map((b): Bout => {
    let result: Bout["result"];
    if (mine && (b.red === PLAYER || b.blue === PLAYER)) {
      const opponent = opponentIn(b, PLAYER);
      result = { winner: mine.outcome === "draw" ? "draw" : mine.outcome === "win" ? PLAYER : opponent, method: mine.method };
    } else {
      const [red, blue] = [fighter(c, b.red)!, fighter(c, b.blue)!];
      const auto = autoFight([
        { bot: STYLES[red.style].bot, name: red.name, health: red.health },
        { bot: STYLES[blue.style].bot, name: blue.name, health: blue.health },
      ], r.seed(), b.rounds);
      result = { winner: auto.winner === "draw" ? "draw" : auto.winner === 0 ? b.red : b.blue, method: auto.method };
    }
    next = applyResult(next, b, result.winner, card.number);
    return { ...b, result };
  });
  const played = { ...card, bouts };
  return { circuit: { ...next, rng: r.state, log: [...next.log, ...logCard(played)] }, card: played };
}

/** Your fight's over: play out the rest of your card, and line up who you can fight next. */
export function completeCard(c: Circuit, mine: { outcome: Outcome; method: Method }): Circuit {
  if (!c.card) return c;
  const { circuit: next, card } = playOut(c, c.card, mine);
  const me = next.records[PLAYER];
  return withOffers({
    ...next,
    card: null,
    last: card,
    held: card.number,
    regionals: next.regionals || (me.wins >= REGIONALS_AT && me.losses === 0 && me.draws === 0),
  });
}
