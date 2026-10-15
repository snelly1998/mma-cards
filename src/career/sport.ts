// Single-sport careers: start out boxing or wrestling instead of in the MMA amateurs. You climb a ladder of opponents,
// each one tougher than the last, under that sport's rules, until you lose: then it's MMA for you, in the amateurs if
// it was one of your first fights, the regional promotion if not. Win a few in a row and the regionals offer to take
// you early. And there's one fight nobody talks about: win enough boxing matches and Money Maywezzer calls; win enough
// wrestling matches and you wrestle Sasha Karelinov for Olympic gold.

import { RULESETS, SPORT_DECKS, legalIn, perkedId, leveledId, rulesetDeck } from "../engine";
import type { CardKind, DeckList, Phase } from "../engine";
import type { Bot } from "../ai";
import { nextRandom } from "../engine/rng";
import { randomLook } from "../sprites/face";
import type { FaceLook } from "../sprites/face";
import { STYLES } from "./circuit";
import { KINDS, MAX_COPIES, fightDeck, levelOf, pileOf, pileSize } from "./moves";
import type { Moves } from "./moves";

export type Sport = "boxing" | "wrestling";
/** How a career starts: in the MMA amateurs (the classic), or boxing or wrestling. */
export type CareerPath = "mma" | Sport;

export const PATHS: { id: CareerPath; label: string; blurb: string }[] = [
  { id: "mma", label: "MMA (Classic)", blurb: "Start in the amateurs and work your way up." },
  { id: "boxing", label: "Boxing", blurb: "Punches only, no ground game. Clinching and dirty boxing allowed." },
  { id: "wrestling", label: "Wrestling", blurb: "Only takedowns on the feet, and no strikes on the ground." },
];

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
    call: (name, wins) => `${name}. Money Maywezzer here. ${wins} wins and nobody's touched you? I don't believe it. One fight, five rounds, my belt on the line, and $1,000,000 if you can take it from me. You can't.`,
    beaten: (name) => `You beat me, ${name}. Nobody beats me. Take the belt and the million, and take your business to the cage: boxing's not big enough for both of us.`,
  },
  wrestling: {
    id: "karelinov",
    name: "Sasha Karelinov",
    tag: "Gold medal match",
    prize: "gold medal",
    height: 75,
    weight: 230,
    caller: "The Olympic committee",
    call: (name, wins) => `${wins} wins, ${name}, and not one of them close. You've earned a place on the team. The gold medal match is yours to wrestle: five rounds against Sasha Karelinov, unbeaten in thirteen years, and $1,000,000 in sponsorships if you bring the gold home.`,
    beaten: (name) => `Gold, ${name}. Karelinov shook your hand and said nothing, which from him is a speech. The million's in, the medal's yours, and the cage has been calling: there's nothing left to win on the mat.`,
  },
};

export interface SportOpponent {
  id: string;
  name: string;
  look: FaceLook;
  health: number;
  /** How often they give away their next move. */
  tell: number;
  rounds: 3 | 5;
  /** The sport's legend (see `BOSSES`): a five-round fight for the belt or the gold, and the big purse. */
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
  const style = STYLES[sport === "boxing" ? "boxer" : "wrestler"];
  const between = ([lo, hi]: [number, number]) => lo + Math.floor(next() * (hi - lo + 1));
  const look = { ...randomLook(s).look, height: between(style.height), weight: between(style.weight) };
  const step = Math.min(n, BOSS_AFTER - 1);
  return {
    id: `${sport}-${n}`,
    name,
    look,
    health: 16 + 3 * step,
    tell: Math.max(0.15, 0.5 - 0.04 * step),
    rounds: 3,
  };
}

export function bossFor(sport: Sport, seed: number): SportOpponent {
  const b = BOSSES[sport];
  return {
    id: b.id,
    name: b.name,
    look: { ...randomLook(seed ^ 0x6d6f6e79).look, height: b.height, weight: b.weight },
    health: 60,
    tell: 0.05,
    rounds: 5,
    boss: true,
  };
}

export function newSport(sport: Sport, seed: number): SportCareer {
  return { sport, seed, wins: 0, losses: 0, draws: 0, streak: 0, next: opponentFor(sport, seed, 0), over: null };
}

/** The opponents' bot: the boxer or the wrestler, with their sport's deck. */
export function sportBot(sport: Sport): Bot {
  const bot = STYLES[sport === "boxing" ? "boxer" : "wrestler"].bot;
  return { ...bot, deck: SPORT_DECKS[sport] };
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
