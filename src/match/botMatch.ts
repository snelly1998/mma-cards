import { DEFAULT_CONFIG, DEFAULT_DECK, createGame, resolveTurn } from "../engine";
import type { Area, DeckList, GameState, Ruleset } from "../engine";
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
 * is MMA unless it's a boxing or wrestling match. `botPerks` are a CPU fighter's (their card effects are already in the bot's deck). `playerPower` is added to the damage of every attack the player lands.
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
      power: [playerPower, 0],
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
