// Superfights: one-off boxing matches away from the cage, offered when your MMA career earns one. Hold the UHC belt
// through three defenses and Money Maywezzer calls again, stronger than ever, for the biggest purse in either sport.
// Start out boxing, make it past the regionals, then lose two in a row, and a celebrity wants an easy payday with your
// name on the poster. Either way it's your call: the fight's under boxing rules, off your MMA record and your contract,
// and the cards go on without you while you're gone.

import { SPORT_DECKS, leveledId, maxLevel, getCard, perkedId } from "../engine";
import type { DeckList } from "../engine";
import { boxerBot, randomBot } from "../ai";
import type { Bot } from "../ai";
import { randomLook } from "../sprites/face";
import { BOSSES } from "./sport";
import { money } from "./gyms";
import type { SportOpponent } from "./sport";
import type { Outcome } from "./circuit";

export type SuperfightKind = "maywezzer" | "celebrity";

export interface Superfight {
  kind: SuperfightKind;
  opponent: SportOpponent;
  /** What it pays to show, and the same again to win. */
  purse: number;
  /** Popularity for taking the fight, and as much again on top for winning it. */
  pop: number;
}

export interface Superfights {
  /** The fight on offer now, waiting on your answer. */
  offer: Superfight | null;
  /** Maywezzer's call after your third UHC defense: unset until it comes, then what came of it. He only calls once. */
  maywezzer?: "offered" | "declined" | Outcome;
  /** Celebrity fights fought: each one's a different celebrity. */
  celebrities: number;
}

export function superfightsOf(s: Superfights | undefined): Superfights {
  return s ?? { offer: null, celebrities: 0 };
}

/** Defend the UHC belt this many times in a row and Maywezzer calls. */
export const MAYWEZZER_DEFENSES = 3;
/** Lose this many MMA fights in a row past the regionals, as a boxer at heart, and a celebrity calls. */
export const CELEBRITY_LOSSES = 2;

/** Money Maywezzer, ten years on and better for it: more health, no tells, every punch maxed out, and heavy hands. */
export const MAYWEZZER_PERKS = ["heavy_hands", "iron_chin"];
/** How far Maywezzer has trained every punch: the old maximum, so moves going to level 5 didn't make him harder. */
const MAYWEZZER_LEVEL = 3;
const MAYWEZZER_PURSE = 5_000_000;
const MAYWEZZER_POP = 400;

export function maywezzerSuperfight(seed: number): Superfight {
  const b = BOSSES.boxing;
  return {
    kind: "maywezzer",
    opponent: {
      id: "maywezzer-superfight",
      name: b.name,
      look: { ...randomLook(seed ^ 0x6d6f6e79).look, height: b.height, weight: b.weight },
      health: 90,
      tell: 0,
      rounds: 12,
      boss: true,
    },
    purse: MAYWEZZER_PURSE,
    pop: MAYWEZZER_POP,
  };
}

const CELEBRITIES = ["Jake Pawl", "Logan Pawl", "KSY", "Tommy Furry", "Austin McBloom", "Bryce Hallpass", "Deji Vu", "Slim Albaherb"];
const CELEBRITY_PURSE = 250_000;
const CELEBRITY_POP = 120;

/** Your `n`th celebrity (0 for the first): a big name with a big following, who's never been hit. */
export function celebritySuperfight(seed: number, n: number): Superfight {
  return {
    kind: "celebrity",
    opponent: {
      id: `celebrity-${n}`,
      name: CELEBRITIES[n % CELEBRITIES.length],
      look: { ...randomLook((seed ^ Math.imul(n + 1, 0x85ebca6b)) >>> 0).look },
      health: 14,
      tell: 0.7,
      rounds: 3,
    },
    purse: CELEBRITY_PURSE,
    pop: CELEBRITY_POP,
  };
}

/** Rounds for the fight: Maywezzer's are twelve (an offer saved when they were five gets twelve too). */
export function superfightRounds(f: Superfight): number {
  return f.kind === "maywezzer" ? 12 : f.opponent.rounds;
}

/** The tag on the contract. */
export function superfightTag(f: Superfight): string {
  return f.kind === "maywezzer" ? "Superfight" : "Celebrity fight";
}

/** Who makes the offer, and what they say (`name` is yours). */
export function superfightCall(f: Superfight, name: string): { from: string; text: string } {
  return f.kind === "maywezzer"
    ? { from: "A private number", text: `${name}. Money Maywezzer. Three defenses of that UHC belt and they're calling you the best fighter alive. In a cage, maybe. Step in the ring with me, boxing rules, twelve rounds, and we'll find out: ${money(f.purse)} to show and the same again if you can beat me. You can't. Take it or don't. I won't ask twice.` }
    : { from: `${f.opponent.name}'s management`, text: `Rough patch, ${name}? ${f.opponent.name} wants to box a real fighter, and the internet wants to watch. Three rounds, boxing rules, ${money(f.purse)} to show and the same again to win, and more eyeballs than any card you've ever fought on. It won't count on your MMA record.` };
}

/** What's said once it's done. */
export function superfightAfter(f: Superfight, name: string, outcome: Outcome): { from: string; text: string } {
  const who = f.opponent.name;
  if (f.kind === "maywezzer") {
    return outcome === "win"
      ? { from: who, text: `Nobody's ever done that to me twice, ${name}. Go back to your cage, champ. I'm done.` }
      : outcome === "loss"
      ? { from: who, text: `Told you, ${name}. The cage is yours. The ring's still mine.` }
      : { from: who, text: `A draw. I'll take it, ${name}, but I won't forget it.` };
  }
  return outcome === "win"
    ? { from: "Coach Davis", text: `Easiest money you'll ever make, ${name}, and half the world just watched you do it. Now back to work.` }
    : { from: "Coach Davis", text: `You lost to ${who}, ${name}. ${who}. We don't talk about this one. Back to work.` };
}

/** Their corner: Maywezzer's the boxer at his best, every punch trained to level 3 and perked; a celebrity swings at random. */
export function superfightBot(f: Superfight): Bot {
  if (f.kind === "celebrity") return { ...randomBot, deck: SPORT_DECKS.boxing };
  const deck = structuredClone(SPORT_DECKS.boxing) as DeckList;
  for (const phase of Object.values(deck))
    for (const [kind, pile] of Object.entries(phase))
      (phase as Record<string, Record<string, number>>)[kind] = Object.fromEntries(
        Object.entries(pile).map(([id, n]) => [perkedId(leveledId(id, Math.min(MAYWEZZER_LEVEL, maxLevel(getCard(id)))), MAYWEZZER_PERKS), n]),
      );
  return { ...boxerBot, deck };
}

export function superfightPerks(f: Superfight): string[] {
  return f.kind === "maywezzer" ? MAYWEZZER_PERKS : [];
}
