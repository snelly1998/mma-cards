// Bot-vs-bot balance simulator. Run: npm run sim [games] [seed]

import { createGame, resolveTurn } from "../src/engine";
import type { GameEvent, GameState } from "../src/engine";
import { heuristicBot, randomBot } from "../src/ai";
import type { Bot } from "../src/ai";

function playGame(seed: number, bots: [Bot, Bot]): GameState {
  let state = createGame({ seed, names: [bots[0].name, bots[1].name] });
  while (state.winner === null) {
    state = resolveTurn(state, [bots[0].choose(state, 0), bots[1].choose(state, 1)]);
  }
  return state;
}

function run(games: number, seed: number, bots: [Bot, Bot]) {
  const wins = [0, 0, 0];
  let turns = 0;
  const finishes: Record<string, number> = {};
  const eventCounts: Record<string, number> = {};
  for (let i = 0; i < games; i++) {
    const s = playGame(seed + i, bots);
    if (s.winner === "draw") wins[2]++;
    else if (s.winner !== null) wins[s.winner]++;
    turns += s.turn;
    const over = s.log.find((e: GameEvent) => e.type === "gameOver");
    if (over?.type === "gameOver") finishes[over.reason] = (finishes[over.reason] ?? 0) + 1;
    for (const e of s.log) eventCounts[e.type] = (eventCounts[e.type] ?? 0) + 1;
  }
  console.log(`\n${bots[0].name} vs ${bots[1].name} — ${games} games (seed ${seed})`);
  console.log(`  ${bots[0].name}: ${wins[0]}  ${bots[1].name}: ${wins[1]}  draws: ${wins[2]}`);
  const pct = (k: string) => `${(((finishes[k] ?? 0) / games) * 100).toFixed(0)}%`;
  console.log(`  avg turns: ${(turns / games).toFixed(1)}   KO: ${pct("KO")}  sub: ${pct("submission")}  decision: ${pct("decision")}`);
  const per = (k: string) => ((eventCounts[k] ?? 0) / games).toFixed(1);
  console.log(`  per game — phase changes: ${per("phaseChange")}  passes: ${per("positionChange")}  getups blocked: ${per("getupBlocked")}  passes blocked: ${per("passBlocked")}  stalemates: ${per("stalemate")}  rests: ${per("rest")}`);
  console.log(`  per game — landed: ${per("attackLanded")}  blocked: ${per("attackBlocked")}  parried: ${per("attackParried")}  whiffed: ${per("attackWhiff")}  cancelled: ${per("attackCancelled")}`);
}

const games = Number(process.argv[2] ?? 500);
const seed = Number(process.argv[3] ?? 1);
run(games, seed, [randomBot, randomBot]);
run(games, seed, [heuristicBot, randomBot]);
run(games, seed, [heuristicBot, heuristicBot]);
