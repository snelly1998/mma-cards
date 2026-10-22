// Boxing, wrestling and BJJ bot-vs-bot: every fight finishes, nobody plays an illegal card, and how they end.
// npm run sim:sports [games] [seed]

import { SPORT_DECKS, createGame, legalIn, resolveTurn } from "../src/engine";
import type { Ruleset } from "../src/engine";
import { sportBot, sportRounds } from "../src/career/sport";

const games = Number(process.argv[2] ?? 100);
const seed0 = Number(process.argv[3] ?? 1);

for (const sport of ["boxing", "wrestling", "bjj"] as const) {
  const bot = sportBot(sport);
  const ends: Record<string, number> = {};
  const phases = { standing: 0, clinch: 0, ground: 0 };
  let illegal = 0;
  for (let g = 0; g < games; g++) {
    let state = createGame({ seed: seed0 + g, config: { ruleset: sport as Ruleset, rounds: sportRounds(sport, {}) }, decks: [SPORT_DECKS[sport], SPORT_DECKS[sport]] });
    while (state.winner === null) {
      const commits = [bot.choose(state, 0), bot.choose(state, 1)] as const;
      for (const [id, c] of commits.entries()) {
        const f = state.fighters[id];
        const ids = c.type === "attack" ? [f.hand.attack[c.cardIndex]] : c.type === "moveDefend" ? [f.hand.defense[c.defenseIndex]] : [];
        if (ids.some((x) => !legalIn(sport, x))) illegal++;
      }
      phases[state.phase]++;
      state = resolveTurn(state, [commits[0], commits[1]]);
    }
    const over = state.log.find((e) => e.type === "gameOver");
    const reason = over?.type === "gameOver" ? (over.countedOut ? "count" : over.reason) : "?";
    ends[reason] = (ends[reason] ?? 0) + 1;
  }
  console.log(sport, { ends, phases, illegal });
}
