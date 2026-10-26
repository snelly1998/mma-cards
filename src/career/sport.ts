// Single-sport careers: start out boxing, wrestling or BJJ instead of in the MMA amateurs. You climb a ladder of opponents,
// each one tougher than the last, under that sport's rules, until you lose: then it's MMA for you, in the amateurs if
// it was one of your first fights, the regional promotion if not. Win a few in a row and the regionals offer to take
// you early. And there's one fight nobody talks about: win enough boxing matches and Money Maywezzer calls; win enough
// wrestling matches and you wrestle Joniel Cormes for Olympic gold; win enough BJJ matches and Rolles Royce wants a
// superfight. (BJJ starters also get the ABCD every four years: see `abcd.ts`.)

import { AREAS, DEFAULT_CONFIG, RULESETS, SPORT_DECKS, legalIn, perkedId, leveledId, rulesetDeck } from "../engine";
import type { Area, CardKind, DeckList, Phase } from "../engine";
import { bjjBot } from "../ai";
import type { Bot } from "../ai";
import { nextRandom } from "../engine/rng";
import { randomLook } from "../sprites/face";
import type { FaceLook } from "../sprites/face";
import { MOVE_PLAN, STYLES, kitDeck, planMoves } from "./circuit";
import type { Style } from "./circuit";
import { KINDS, MAX_COPIES, WINS_PER_PERK_SLOT, fightDeck, levelOf, pileOf, pileSize } from "./moves";
import type { Moves } from "./moves";

export type Sport = "boxing" | "wrestling" | "bjj";
/** How a career starts: in the MMA amateurs (the classic), or boxing, wrestling or BJJ. */
export type CareerPath = "mma" | Sport;

export const PATHS: { id: CareerPath; label: string; blurb: string }[] = [
  { id: "mma", label: "MMA (Classic)", blurb: "Start in the amateurs and work your way up." },
  { id: "boxing", label: "Boxing", blurb: "Punches only, no ground game. Clinching and dirty boxing allowed." },
  { id: "wrestling", label: "Wrestling", blurb: "Only takedowns on the feet, and no strikes on the ground." },
  { id: "bjj", label: "BJJ", blurb: "Submission grappling, no strikes. Every four years, an invite to the ABCD." },
];

/** How each sport's opponents fight, and the build they come in (inches, pounds). */
export const SPORT_STYLES: Record<Sport, { bot: Bot; blurb: string; height: [number, number]; weight: [number, number] }> = {
  boxing: STYLES.boxer,
  wrestling: STYLES.wrestler,
  bjj: { bot: bjjBot, blurb: "Pulls you into their guard and hunts the tap.", height: [67, 74], weight: [150, 200] },
};

/** What beating each sport's legend wins you, as an emoji. */
export const BOSS_PRIZE: Record<Sport, string> = { boxing: "🏆", wrestling: "🥇", bjj: "🥋" };

/** Lose one of your first this-many fights and it's the MMA amateurs; lose after that and it's the regionals. */
export const EARLY_FIGHTS = 3;
/** Win this many in a row and the regional promotion offers to sign you (you can say no and keep going). */
export const SWITCH_STREAK = 3;
/** Win this many matches and the sport's legend wants a fight. Tell nobody. */
export const BOSS_AFTER = 10;
/** What beating them pays, all told. */
export const BOSS_PURSE = 1_000_000;

/** Each sport's hidden last fight: who, what's on the line, and what everyone says about it. */
export interface Boss {
  id: string;
  name: string;
  /** The fight's tag on the contract, e.g. "Money fight". */
  tag: string;
  /** What winning gets you besides the money: "belt" or "gold medal". */
  prize: string;
  height: number;
  weight: number;
  /** Who makes the call, and what they say (`name` is yours, `wins` your wins). */
  caller: string;
  call: (name: string, wins: number) => string;
  /** What they say when you've beaten them. */
  beaten: (name: string) => string;
}

export const BOSSES: Record<Sport, Boss> = {
  boxing: {
    id: "maywezzer",
    name: "Money Maywezzer",
    tag: "Money fight",
    prize: "belt",
    height: 68,
    weight: 147,
    caller: "A private number",
    call: (name, wins) => `${name}. Money Maywezzer here. ${wins} wins and nobody's touched you? I don't believe it. One fight, twelve rounds, my belt on the line, and $1,000,000 if you can take it from me. You can't.`,
    beaten: (name) => `You beat me, ${name}. Nobody beats me. Take the belt and the million, and take your business to the cage: boxing's not big enough for both of us.`,
  },
  wrestling: {
    id: "cormes",
    name: "Joniel Cormes",
    tag: "Gold medal match",
    prize: "gold medal",
    height: 75,
    weight: 230,
    caller: "The Olympic committee",
    call: (name, wins) => `${wins} wins, ${name}, and not one of them close. You've earned a place on the team. The gold medal match is yours to wrestle: fifteen minutes against Joniel Cormes, unbeaten in thirteen years, and $1,000,000 in sponsorships if you bring the gold home.`,
    beaten: (name) => `Gold, ${name}. Cormes shook your hand and said nothing, which from him is a speech. The million's in, the medal's yours, and the cage has been calling: there's nothing left to win on the mat.`,
  },
  bjj: {
    id: "royce",
    name: "Rolles Royce",
    tag: "Superfight",
    prize: "superfight belt",
    height: 72,
    weight: 215,
    caller: "Rolles Royce",
    call: (name, wins) => `Hello ${name}, it's Rolles. ${wins} wins, and so many taps! I have to roll with you. A superfight, five rounds, my belt and $1,000,000 from the sponsors. Bring your best guard. I will pass it, with a smile.`,
    beaten: (name) => `You tapped me, ${name}! In twenty years, almost nobody. It was beautiful. The belt and the million are yours, and now go show the cage what jiu-jitsu can do.`,
  },
};

export interface SportOpponent {
  id: string;
  name: string;
  look: FaceLook;
  health: number;
  /** How often they give away their next move. */
  tell: number;
  rounds: number;
  /** The sport's legend (see `BOSSES`): the long fight (twelve rounds with Maywezzer) for the belt or the gold, and the big purse. */
  boss?: boolean;
}

export interface SportCareer {
  sport: Sport;
  /** Seeds the opponents: the same career always meets the same ones. */
  seed: number;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  /** Who you fight next. */
  next: SportOpponent;
  /** You beat the sport's legend: Money Maywezzer's belt, or Olympic gold. */
  belt?: boolean;
  /** How it ended: a loss sent you to MMA, you took the regional offer, or you won the belt. Null while it's on. */
  over: "lost" | "switched" | "belt" | null;
}

/** Fights so far. */
export function sportFights(s: SportCareer): number {
  return s.wins + s.losses + s.draws;
}

const FIRST = ["Rocky", "Sugar", "Iron", "Kid", "Buster", "Smokin'", "Big", "Lefty", "Hammer", "Slick", "Tank", "Bull", "Ace", "Duke", "Red", "Bones"];
const LAST = ["Malone", "Jenkins", "Ruiz", "Barrera", "Okoye", "Holt", "Kowal", "Price", "Dunn", "Moreau", "Tate", "Haskins", "Volkov", "Brady", "Navarro", "Cole"];

/**
 * The opponent for fight `n` (0 for your first): each one tougher than the last, from 16 health and giving their moves
 * away half the time, to 43 health and rarely after ten fights.
 */
export function opponentFor(sport: Sport, seed: number, n: number): SportOpponent {
  let s = (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0;
  const next = () => {
    const r = nextRandom(s);
    s = r.state;
    return r.value;
  };
  // A different first and last name for each of the first 16 fights: offsets from the seed, stepped by the fight.
  const name = `${FIRST[(seed + n) % FIRST.length]} ${LAST[((seed >>> 8) + n * 7) % LAST.length]}`;
  const style = SPORT_STYLES[sport];
  const between = ([lo, hi]: [number, number]) => lo + Math.floor(next() * (hi - lo + 1));
  const look = { ...randomLook(s).look, height: between(style.height), weight: between(style.weight) };
  const step = Math.min(n, BOSS_AFTER - 1);
  return {
    id: `${sport}-${n}`,
    name,
    look,
    health: 16 + 3 * step,
    tell: Math.max(0.15, 0.5 - 0.04 * step),
    rounds: sportRounds(sport, {}),
  };
}

/**
 * How many rounds a fight in this sport goes: boxing is five 3:00 rounds, twelve against Maywezzer; a wrestling match
 * is a single 15:00 period; BJJ keeps three (five with the legend). Read through this rather than `rounds` alone, so an
 * opponent saved before the formats changed still gets the new one.
 */
export function sportRounds(sport: Sport, opponent: Pick<SportOpponent, "boss">): number {
  if (sport === "boxing") return opponent.boss ? 12 : 5;
  if (sport === "wrestling") return 1;
  return opponent.boss ? 5 : 3;
}

export function bossFor(sport: Sport, seed: number): SportOpponent {
  const b = BOSSES[sport];
  return {
    id: b.id,
    name: b.name,
    look: { ...randomLook(seed ^ 0x6d6f6e79).look, height: b.height, weight: b.weight },
    health: 60,
    tell: 0.05,
    rounds: sportRounds(sport, { boss: true }),
    boss: true,
  };
}

export function newSport(sport: Sport, seed: number): SportCareer {
  return { sport, seed, wins: 0, losses: 0, draws: 0, streak: 0, next: opponentFor(sport, seed, 0), over: null };
}

/** The opponents' bot: the boxer, the wrestler or the jiu-jitsu player, with their sport's deck. */
export function sportBot(sport: Sport): Bot {
  return { ...SPORT_STYLES[sport].bot, deck: SPORT_DECKS[sport] };
}

/** The circuit style each sport's opponents train like (see `MOVE_PLAN`). */
const SPORT_STYLE: Record<Sport, Style> = { boxing: "boxer", wrestling: "wrestler", bjj: "bjj" };

/** The perks each sport's opponents pick, in order, one for each slot they've earned (see `sportKit`). */
export const SPORT_PERK_PLAN: Record<Sport, string[]> = {
  boxing: ["heavy_hands", "steroids", "volume_puncher", "counter_puncher", "iron_chin", "eye_pokes", "marathon", "body_snatcher", "second_wind"],
  wrestling: ["shooter", "marathon", "slippery", "wrestlers_base", "gas_tank", "second_wind", "iron_chin", "never_tap"],
  bjj: ["submission_ace", "marathon", "gas_tank", "never_tap", "slippery", "shooter", "iron_chin", "second_wind"],
};

/**
 * How many wins an opponent has behind them, read off their health (the ladder's 16 is a beginner; a world champion's
 * 90-odd is a long career). It's what their perks, trained moves and stat points come from, like a circuit fighter's.
 */
export function sportWins(o: Pick<SportOpponent, "health">): number {
  return Math.max(0, Math.round((o.health - 16) / 2.5));
}

/**
 * An opponent as they fight: the sport's bot with their trained and learned moves and their perks (a slot every five
 * wins, like yours), and a training point for every two wins in stamina and the body areas.
 */
export function sportKit(sport: Sport, o: Pick<SportOpponent, "health">): { bot: Bot; perks: string[]; build: { health: number; stamina: number; areas: Record<Area, number> }; learned: string[]; levels: Record<string, number> } {
  const wins = sportWins(o);
  const base = sportBot(sport);
  const tier = wins < 6 ? 1 : wins < 12 ? 2 : 3;
  const { learned, levels } = planMoves(base.deck!, MOVE_PLAN[SPORT_STYLE[sport]], wins, tier, (id) => legalIn(sport, id));
  const perks = SPORT_PERK_PLAN[sport].slice(0, Math.floor(wins / WINS_PER_PERK_SLOT));
  // Training points round the four, stamina first.
  const points = Math.floor(wins / 2);
  const share = (i: number) => Math.floor(points / 4) + (i < points % 4 ? 1 : 0);
  const areas = Object.fromEntries(AREAS.map((a, i) => [a, DEFAULT_CONFIG.areaHealth + share(i + 1)])) as Record<Area, number>;
  return { bot: { ...base, deck: kitDeck(base.deck!, learned, levels, perks) }, perks, build: { health: o.health, stamina: DEFAULT_CONFIG.maxStamina + share(0), areas }, learned, levels };
}

/**
 * Your loadout as the sport allows it: the cards it bans left in the bag, and each pile topped back up from the legal
 * cards you know (up to the usual copies of each), so a boxer with a kick-heavy loadout still has a full hand of punches.
 */
export function sportDeck(m: Moves, sport: Sport): DeckList {
  const deck = rulesetDeck(fightDeck(m), sport);
  const out = {} as DeckList;
  for (const phase of Object.keys(deck) as Phase[]) {
    out[phase] = {} as DeckList[Phase];
    for (const kind of KINDS) {
      const pile = { ...deck[phase][kind] };
      const known = m.known
        .filter((id) => legalIn(sport, id) && pileOf(id).phase === phase && pileOf(id).kind === kind)
        .map((id) => perkedId(leveledId(id, levelOf(m, id)), m.perks ?? []));
      let total = Object.values(pile).reduce((a, b) => a + b, 0);
      const size = pileSize(phase, kind as CardKind);
      while (total < size) {
        const open = known.filter((id) => (pile[id] ?? 0) < MAX_COPIES).sort((a, b) => (pile[a] ?? 0) - (pile[b] ?? 0));
        if (!open.length) break;
        pile[open[0]] = (pile[open[0]] ?? 0) + 1;
        total++;
      }
      out[phase][kind] = pile;
    }
  }
  return out;
}

export function sportLabel(sport: Sport): string {
  return RULESETS[sport].label;
}

// ---------- The World Wrestling Championships ----------
// Start out wrestling and the world championships invite you every four years, wherever your career's got to: a
// sixteen-wrestler bracket under wrestling rules, from regional hopefuls in the first round up to the unicorns, the
// best on the planet, in the final.

/** Held every this-many years (in the years divisible by it: 2028, 2032...). */
export const WORLDS_EVERY = 4;

export function isWorldsYear(year: number): boolean {
  return year % WORLDS_EVERY === 0;
}

/** Each round of the bracket: what it's called, who's in it, and what winning it pays. */
export const WORLDS_ROUNDS: { label: string; tier: string; health: [number, number]; tell: number; prize: number }[] = [
  { label: "Round of 16", tier: "Regional", health: [34, 44], tell: 0.35, prize: 10_000 },
  { label: "Quarterfinal", tier: "National", health: [48, 58], tell: 0.24, prize: 25_000 },
  { label: "Semifinal", tier: "Elite", health: [64, 74], tell: 0.12, prize: 60_000 },
  { label: "Final", tier: "Unicorn", health: [88, 98], tell: 0.03, prize: 250_000 },
];

/** Who goes home with what, by the round you went out in (or all four won). */
export const WORLDS_FINISH = ["out in the round of 16", "out in the quarterfinals", "bronze", "silver", "gold"];

/** The unicorns: once a generation, and somehow four of them at once. One's waiting in every final. */
const UNICORNS = ["Abdulrashid Sadulazer", "Kyle Snydor", "Hassan Yazdanpaw", "Taha Akgulo", "Jordan Burrowz", "Buvaisar Saitievski"];

export interface WorldsOpponent extends SportOpponent {
  /** How good they are: Regional, National, Elite or Unicorn. */
  tier: string;
}

/** A world championships you've been invited to, are wrestling in, or have been to. */
export interface Worlds {
  year: number;
  /** The round you're on (an index into `WORLDS_ROUNDS`), or the one you went out in. */
  round: number;
  next: WorldsOpponent;
  /** You said yes to the invitation (the championships take the place of a fight on the circuit). */
  entered: boolean;
  /** Null while the invitation stands or you're still in it: then declined, out, or gold. */
  over: "declined" | "out" | "gold" | null;
}

/** Your opponent in round `round` of the `year` championships. */
export function worldsOpponent(seed: number, year: number, round: number): WorldsOpponent {
  let s = (seed ^ Math.imul(year + 1, 0x85ebca6b) ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0;
  const next = () => {
    const r = nextRandom(s);
    s = r.state;
    return r.value;
  };
  const spec = WORLDS_ROUNDS[round];
  const final = round === WORLDS_ROUNDS.length - 1;
  const pick = <T,>(xs: T[]) => xs[Math.floor(next() * xs.length)];
  const name = final ? pick(UNICORNS) : `${pick(FIRST)} ${pick(LAST)}`;
  const style = STYLES.wrestler;
  const between = ([lo, hi]: [number, number]) => lo + Math.floor(next() * (hi - lo + 1));
  const look = { ...randomLook(s).look, height: between(style.height), weight: between(style.weight) };
  return { id: `worlds-${year}-${round}`, name, look, health: between(spec.health), tell: spec.tell, rounds: sportRounds("wrestling", {}), tier: spec.tier, ...(final && { boss: true }) };
}

export function newWorlds(seed: number, year: number): Worlds {
  return { year, round: 0, next: worldsOpponent(seed, year, 0), entered: false, over: null };
}
