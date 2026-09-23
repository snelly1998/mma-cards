import { DEFAULT_DECK, createGame, resolveTurn } from "../engine";
import type { Bot } from "../ai";
import type { Match } from "./types";

/** `playerName` shows up in the log and on the fighter cards; the default "You" reads in the second person. */
export function botMatch(bot: Bot, label: string, botHealth: number, playerHealth: number, rounds = 3, playerName = "You"): Match {
  const newGame = () => createGame({ names: [playerName, label], health: [playerHealth, botHealth], config: { rounds }, decks: [DEFAULT_DECK, bot.deck ?? DEFAULT_DECK] });
  return {
    label,
    playerId: 0,
    initial: newGame(),
    async submit(state, commit) {
      return resolveTurn(state, [commit, bot.choose(state, 1)]);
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
