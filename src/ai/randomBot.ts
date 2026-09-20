import { enumerateCommits } from "../engine";
import type { Bot } from "./types";
import { nextRandom } from "../engine/rng";

export const randomBot: Bot = {
  name: "Random",
  choose(state, id) {
    const options = enumerateCommits(state, id);
    const r = nextRandom(state.rngState ^ (state.turn * 7919) ^ id);
    return options[Math.floor(r.value * options.length)];
  },
};
