// Bot-vs-bot balance simulator. Run: npm run sim [games] [seed]

import { DEFAULT_DECK, createGame, resolveTurn } from "../src/engine";
import type { GameEvent, GameState } from "../src/engine";
import { STYLE_BOTS, heuristicBot, randomBot } from "../src/ai";
import type { Bot } from "../src/ai";

function playGame(seed: number, bots: [Bot, Bot], rounds: number): GameState {
  let state = createGame({ seed, names: [bots[0].name, bots[1].name], config: { rounds }, decks: [bots[0].deck ?? DEFAULT_DECK, bots[1].deck ?? DEFAULT_DECK] });
  while (state.winner === null) {
    state = resolveTurn(state, [bots[0].choose(state, 0), bots[1].choose(state, 1)]);
  }
  return state;
}

function run(games: number, seed: number, bots: [Bot, Bot], rounds: number) {
  const wins = [0, 0, 0];
  let turns = 0;
  const finishes: Record<string, number> = {};
  const eventCounts: Record<string, number> = {};
  const positions: Record<string, number> = {};
  let knockdowns = 0;
  for (let i = 0; i < games; i++) {
    const s = playGame(seed + i, bots, rounds);
    if (s.winner === "draw") wins[2]++;
    else if (s.winner !== null) wins[s.winner]++;
    turns += s.turn;
    const over = s.log.find((e: GameEvent) => e.type === "gameOver");
    if (over?.type === "gameOver") finishes[over.reason] = (finishes[over.reason] ?? 0) + 1;
    for (const e of s.log) {
      eventCounts[e.type] = (eventCounts[e.type] ?? 0) + 1;
      if (e.type === "positionChange") positions[e.reason] = (positions[e.reason] ?? 0) + 1;
      if (e.type === "areaBroken" && e.knockdown) knockdowns++;
    }
  }
  console.log(`\n${bots[0].name} vs ${bots[1].name} — ${games} games, ${rounds} rounds (seed ${seed})`);
  console.log(`  ${bots[0].name}: ${wins[0]}  ${bots[1].name}: ${wins[1]}  draws: ${wins[2]}`);
  const pct = (k: string) => `${(((finishes[k] ?? 0) / games) * 100).toFixed(0)}%`;
  console.log(`  avg turns: ${(turns / games).toFixed(1)}   KO: ${pct("KO")}  sub: ${pct("submission")}  decision: ${pct("decision")}`);
  const per = (k: string) => ((eventCounts[k] ?? 0) / games).toFixed(1);
  const pos = (k: string) => ((positions[k] ?? 0) / games).toFixed(1);
  console.log(`  per game — phase changes: ${per("phaseChange")}  takedowns: ${pos("takedown")}  trips: ${pos("trip")}  clinch entries: ${pos("clinch")}  stalemates: ${per("stalemate")}  rests: ${per("rest")}`);
  console.log(`  per game — reversals: ${pos("pass")}  mounts: ${pos("mount")}  mount escapes: ${pos("escape")}  getups blocked: ${per("getupBlocked")}  passes blocked: ${per("passBlocked")}`);
  console.log(`  per game — areas broken: ${per("areaBroken")}  knockdowns: ${(knockdowns / games).toFixed(1)}  stand-ups: ${per("standUp")}  punched into mount: ${pos("knockdown")}`);
  console.log(`  per game — landed: ${per("attackLanded")}  blocked: ${per("attackBlocked")}  parried: ${per("attackParried")}  whiffed: ${per("attackWhiff")}  cancelled: ${per("attackCancelled")}`);
}

const games = Number(process.argv[2] ?? 500);
const seed = Number(process.argv[3] ?? 1);
for (const rounds of [3, 5]) {
  run(games, seed, [randomBot, randomBot], rounds);
  run(games, seed, [heuristicBot, randomBot], rounds);
  run(games, seed, [heuristicBot, heuristicBot], rounds);
  for (const bot of STYLE_BOTS) run(games, seed, [bot, heuristicBot], rounds);
}
