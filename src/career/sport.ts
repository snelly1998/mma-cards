// Single-sport careers: start out boxing or wrestling instead of in the MMA amateurs. You climb a ladder of opponents,
// each one tougher than the last, under that sport's rules, until you lose: then it's MMA for you, in the amateurs if
// it was one of your first fights, the regional promotion if not. Win a few in a row and the regionals offer to take
// you early. And there's one fight nobody talks about: win enough boxing matches and Money Maywezzer calls.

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
/** Win this many boxing matches and Money Maywezzer wants a fight. Tell nobody. */
export const MAYWEZZER_AFTER = 10;
/** What beating him pays, all told. */
export const MAYWEZZER_PURSE = 1_000_000;
export const MAYWEZZER_ID = "maywezzer";
export const MAYWEZZER_NAME = "Money Maywezzer";

export interface SportOpponent {
  id: string;
  name: string;
  look: FaceLook;
  health: number;
  /** How often they give away their next move. */
  tell: number;
  rounds: 3 | 5;
  /** Money Maywezzer: a five-round fight for the belt and the big purse. */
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
  /** You beat Money Maywezzer: the belt's yours. */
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
  const step = Math.min(n, MAYWEZZER_AFTER - 1);
  return {
    id: `${sport}-${n}`,
    name,
    look,
    health: 16 + 3 * step,
    tell: Math.max(0.15, 0.5 - 0.04 * step),
    rounds: 3,
  };
}

export function maywezzer(seed: number): SportOpponent {
  return {
    id: MAYWEZZER_ID,
    name: MAYWEZZER_NAME,
    look: { ...randomLook(seed ^ 0x6d6f6e79).look, height: 68, weight: 147 },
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
