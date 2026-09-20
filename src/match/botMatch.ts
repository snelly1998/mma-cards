import { createGame, resolveTurn } from "../engine";
import type { Bot } from "../ai";
import type { Match } from "./types";

export function botMatch(bot: Bot, label: string, botHealth: number, playerHealth: number): Match {
  const newGame = () => createGame({ names: ["You", label], health: [playerHealth, botHealth] });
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
