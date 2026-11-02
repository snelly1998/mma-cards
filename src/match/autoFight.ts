// Bot-vs-bot fights played out with nobody watching: the balance sim, and the career circuit's undercard.

import { DEFAULT_CONFIG, DEFAULT_DECK, createGame, resolveTurn } from "../engine";
import type { Area, CornerBonus, FighterId, GameState } from "../engine";
import { endTime } from "../engine/stats";
import type { Bot } from "../ai";

export interface AutoFighter {
  bot: Bot;
  name?: string;
  /** Starting health; the default when unset. */
  health?: number;
  /** Max stamina; the default when unset. */
  stamina?: number;
  /** Head / body / legs health; the defaults when unset. */
  areas?: Record<Area, number>;
  /** Perks (see `PERKS`); their card effects are already in the bot's deck. */
  perks?: string[];
  /** Their corner crew: what they get back between rounds (see `CornerBonus`). */
  corner?: CornerBonus;
  /** Added to the damage of every attack they land (an injured hand takes some off). */
  power?: number;
}

/** Play a whole fight between two bots and return the final state. */
export function playBots(fighters: [AutoFighter, AutoFighter], seed: number, rounds: number): GameState {
  const [a, b] = fighters;
  let state = createGame({
    seed,
    names: [a.name ?? a.bot.name, b.name ?? b.bot.name],
    config: { rounds },
    decks: [a.bot.deck ?? DEFAULT_DECK, b.bot.deck ?? DEFAULT_DECK],
    health: [a.health ?? DEFAULT_CONFIG.maxHealth, b.health ?? DEFAULT_CONFIG.maxHealth],
    stamina: [a.stamina ?? DEFAULT_CONFIG.maxStamina, b.stamina ?? DEFAULT_CONFIG.maxStamina],
    areas: [a.areas, b.areas],
    perks: [a.perks, b.perks],
    corners: [a.corner, b.corner],
    power: [a.power ?? 0, b.power ?? 0],
  });
  while (state.winner === null) state = resolveTurn(state, [a.bot.choose(state, 0), b.bot.choose(state, 1)]);
  return state;
}

export type AutoMethod = "KO" | "submission" | "pin" | "decision";

/** Who won a bot-vs-bot fight, how, and when (the round, and the seconds gone on its clock). */
export function autoFight(fighters: [AutoFighter, AutoFighter], seed: number, rounds: number): { winner: FighterId | "draw"; method: AutoMethod; round: number; seconds: number } {
  const state = playBots(fighters, seed, rounds);
  const over = state.log.find((e) => e.type === "gameOver");
  const method: AutoMethod = over?.type === "gameOver" && (over.reason === "KO" || over.reason === "submission" || over.reason === "pin") ? over.reason : "decision";
  return { winner: state.winner!, method, ...endTime(state) };
}
