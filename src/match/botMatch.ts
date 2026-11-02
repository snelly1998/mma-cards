import { DEFAULT_CONFIG, DEFAULT_DECK, createGame, resolveTurn } from "../engine";
import type { Area, CornerBonus, DeckList, GameState, Ruleset } from "../engine";
import { describeTell, tellShows } from "../ai";
import type { Bot } from "../ai";
import type { FaceLook } from "../sprites/face";
import type { Match } from "./types";

/** A fighter's health, max stamina and head / body / legs. */
type Build = { health: number; stamina: number; areas: Record<Area, number> };

/**
 * `opponent` and `player` are each a fighter's health, or a whole build (a career fighter's, as trained). `playerName` shows up in the log and on the fighter cards; the default "You" reads in the second person.
 * `playerLook` dresses the player's fighter (a career fighter); otherwise they get a random look. `botLook` overrides
 * any part of the bot's (otherwise random) look, e.g. just a height and weight. `resume` picks up a saved fight instead
 * of starting a new one. `playerDeck` is a career fighter's loadout (default: the standard deck). `tellChance` is how often
 * the bot gives away its next move (0 to 1). `playerPerks` are a career fighter's perks (their card effects are already in `playerDeck`). `ruleset`
 * is MMA unless it's a boxing or wrestling match. `botPerks` are a CPU fighter's (their card effects are already in the bot's deck). `playerPower` is added to the damage of every attack the player lands. `playerCorner` and `botCorner` are each one's corner crew, and `botPower` is added to the damage of every attack the CPU lands.
 */
export function botMatch(
  bot: Bot,
  label: string,
  opponent: number | Build,
  player: number | Build,
  rounds = 3,
  playerName = "You",
  playerLook?: FaceLook,
  botLook?: Partial<FaceLook>,
  resume?: GameState,
  playerDeck: DeckList = DEFAULT_DECK,
  tellChance = 0,
  playerPerks: string[] = [],
  ruleset: Ruleset = "mma",
  botPerks: string[] = [],
  playerPower = 0,
  playerCorner?: CornerBonus,
  botCorner?: CornerBonus,
  botPower = 0,
): Match {
  const [me, them] = [player, opponent].map((b) => (typeof b === "number" ? { health: b, stamina: DEFAULT_CONFIG.maxStamina, areas: undefined } : b));
  const newGame = () => {
    const game = createGame({
      names: [playerName, label],
      health: [me.health, them.health],
      stamina: [me.stamina, them.stamina],
      areas: [me.areas, them.areas],
      config: { rounds, ruleset },
      decks: [playerDeck, bot.deck ?? DEFAULT_DECK],
      looks: [playerLook, undefined],
      perks: [playerPerks, botPerks],
      power: [playerPower, botPower],
      corners: [playerCorner, botCorner],
    });
    if (botLook) game.fighters[1] = { ...game.fighters[1], look: { ...game.fighters[1].look, ...botLook } };
    return game;
  };
  return {
    label,
    playerId: 0,
    initial: resume ?? newGame(),
    async submit(state, commit) {
      return resolveTurn(state, [commit, bot.choose(state, 1)]);
    },
    // The bot's choice depends only on the state, so this is the commit `submit` will play.
    tell(state) {
      if (state.winner !== null || !tellShows(state, tellChance)) return null;
      return describeTell(state, 1, bot.choose(state, 1));
    },
    async restart() {
      return newGame();
    },
    subscribe() {
      return () => {};
    },
    close() {},
  };
}

/** One corner of a fight between two bots: who's in it, as built, and how they look. */
export interface WatchCorner {
  bot: Bot;
  name: string;
  build: Build;
  look?: FaceLook;
  /** Their perks (their card effects are already in the bot's deck). */
  perks?: string[];
  /** Their corner crew. */
  corner?: CornerBonus;
}

/**
 * A fight to watch: both corners are bots, and the fight screen plays the local one's commits (`auto`) turn after turn.
 * `resume` picks a saved fight back up.
 */
export function watchMatch(a: WatchCorner, b: WatchCorner, rounds = 3, resume?: GameState): Match {
  const newGame = () => createGame({
    names: [a.name, b.name],
    health: [a.build.health, b.build.health],
    stamina: [a.build.stamina, b.build.stamina],
    areas: [a.build.areas, b.build.areas],
    config: { rounds },
    decks: [a.bot.deck ?? DEFAULT_DECK, b.bot.deck ?? DEFAULT_DECK],
    looks: [a.look, b.look],
    perks: [a.perks ?? [], b.perks ?? []],
    corners: [a.corner, b.corner],
  });
  return {
    label: b.name,
    playerId: 0,
    initial: resume ?? newGame(),
    async submit(state, commit) {
      return resolveTurn(state, [commit, b.bot.choose(state, 1)]);
    },
    auto: (state) => a.bot.choose(state, 0),
    async restart() {
      return newGame();
    },
    subscribe() {
      return () => {};
    },
    close() {},
  };
}
