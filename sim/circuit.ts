// Play the amateur circuit out with nobody at the controls: you're the heuristic bot, taking the first fight offered.
// Run: npm run sim:circuit [cards] [seed]

import { heuristicBot } from "../src/ai";
import { DEFAULT_CONFIG } from "../src/engine";
import {
  PLAYER, STYLES, champion, completeCard, fighter, newCircuit, opponentIn, playerBout, rankLabel, rankOf, signBout, titleEligible,
} from "../src/career/circuit";
import type { Circuit } from "../src/career/circuit";
import { autoFight } from "../src/match/autoFight";

const cards = Number(process.argv[2] ?? 20);
const seed = Number(process.argv[3] ?? 1);

const name = (c: Circuit, id: string) => (id === PLAYER ? "YOU" : fighter(c, id)!.name);
function table(c: Circuit) {
  for (const [i, id] of c.rankings.entries()) {
    const f = fighter(c, id);
    const r = c.records[id];
    console.log(
      `  ${rankLabel(i).padEnd(9)} ${name(c, id).padEnd(22)} ${(f ? STYLES[f.style].label : "—").padEnd(10)} ${String(f?.health ?? DEFAULT_CONFIG.maxHealth).padEnd(3)} ${r.wins}-${r.losses}-${r.draws}  streak ${r.streak}${titleEligible(c, id) ? "  ★ title eligible" : ""}`,
    );
  }
}

let c = newCircuit(seed);
console.log("Starting rankings:");
table(c);
let sim = 0;
for (let n = 0; n < cards; n++) {
  c = signBout(c, c.offers[0]);
  if (c.interim) {
    console.log(`\nCard ${c.interim.number} (in between):`);
    for (const b of c.interim.bouts) console.log(`  ${b.title ? "🏆 " : "   "}${name(c, b.red)} vs ${name(c, b.blue)} → ${b.result!.winner === "draw" ? "draw" : name(c, b.result!.winner)} (${b.result!.method})`);
  }
  const mine = playerBout(c)!;
  const them = fighter(c, opponentIn(mine, PLAYER))!;
  const res = autoFight([{ bot: heuristicBot, name: "YOU" }, { bot: STYLES[them.style].bot, name: them.name, health: them.health }], seed * 1000 + n, mine.rounds);
  const t = performance.now();
  c = completeCard(c, { outcome: res.winner === "draw" ? "draw" : res.winner === 0 ? "win" : "loss", method: res.method });
  sim += performance.now() - t;
  console.log(`\nCard ${c.last!.number}:`);
  for (const b of c.last!.bouts) {
    const w = b.result!.winner;
    console.log(`  ${b.title ? "🏆 " : "   "}${name(c, b.red)} vs ${name(c, b.blue)} → ${w === "draw" ? "draw" : name(c, w)} (${b.result!.method})`);
  }
  console.log(`  you: ${rankLabel(rankOf(c, PLAYER))}, streak ${c.records[PLAYER].streak} · champ ${name(c, champion(c))} (${c.defenses} defenses)${c.rematch ? " · rematch owed" : ""}${c.regionals ? " · regionals" : ""}`);
}
console.log("\nFinal rankings:");
table(c);
console.log(`\nSimulating the rest of each card took ${(sim / cards).toFixed(0)} ms on average.`);
