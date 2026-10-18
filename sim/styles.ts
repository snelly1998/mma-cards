// Style round robin: every fighting style against every other, both corners, and how their fights end.
// npm run sim:styles [games] [seed]

import type { GameEvent } from "../src/engine";
import { STYLE_BOTS, heuristicBot } from "../src/ai";
import { playBots } from "../src/match/autoFight";

const games = Number(process.argv[2] ?? 200);
const seed = Number(process.argv[3] ?? 1);
const bots = [...STYLE_BOTS, heuristicBot];
const total: Record<string, { w: number; n: number }> = {};
for (const a of bots) total[a.name] = { w: 0, n: 0 };

for (let i = 0; i < bots.length; i++) {
  for (let j = i + 1; j < bots.length; j++) {
    const [a, b] = [bots[i], bots[j]];
    let aw = 0, bw = 0, draws = 0;
    const ends: Record<string, number> = {};
    for (let g = 0; g < games; g++) {
      // Half the fights each way round, so neither corner gets the edge.
      const flip = g % 2 === 1;
      const s = playBots(flip ? [{ bot: b }, { bot: a }] : [{ bot: a }, { bot: b }], seed + g, 3);
      const over = s.log.find((e: GameEvent) => e.type === "gameOver");
      if (over?.type === "gameOver") ends[over.reason] = (ends[over.reason] ?? 0) + 1;
      if (s.winner === "draw" || s.winner === null) draws++;
      else if ((s.winner === 0) !== flip) aw++;
      else bw++;
    }
    total[a.name].w += aw + draws / 2; total[a.name].n += games;
    total[b.name].w += bw + draws / 2; total[b.name].n += games;
    const pct = (k: string) => `${(((ends[k] ?? 0) / games) * 100).toFixed(0)}%`;
    console.log(`${a.name.padEnd(9)} ${String(aw).padStart(4)} - ${String(bw).padEnd(4)} ${b.name.padEnd(9)} draws ${draws}  KO ${pct("KO")} sub ${pct("submission")} dec ${pct("decision")}`);
  }
}
console.log("\nOverall:");
for (const [name, t] of Object.entries(total)) console.log(`  ${name.padEnd(10)} ${((t.w / t.n) * 100).toFixed(1)}%`);
