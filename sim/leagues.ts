// Twenty years of the circuit with you out of the way (losing every amateur fight), to see the leagues change: each
// January, who moved up and down, every league's health, and what its fighters have grown besides (stamina, head, body,
// legs). At the end, how far the amateurs who debuted made it.
// Run: npm run sim:leagues [years] [seed]

import { LEVELS, TRAINABLE, completeCard, fighter, levelRank, monthLabel, monthOf, movedAfter, newCircuit, opensYear, signBout } from "../src/career/circuit";
import type { Circuit, Level } from "../src/career/circuit";

const args = process.argv.slice(2);
const years = Number(args[0] ?? 20);
const seed = Number(args[1] ?? 1);

function spread(c: Circuit, level: Level): string {
  const hp = c.divisions[level].rankings.map((id) => fighter(c, id)?.health ?? 30).sort((a, b) => a - b);
  const mean = hp.reduce((a, b) => a + b, 0) / hp.length;
  const trained = TRAINABLE.map((k) => {
    const all = c.divisions[level].rankings.map((id) => fighter(c, id)?.trained?.[k] ?? 0);
    return `${k} +${(all.reduce((a, b) => a + b, 0) / all.length).toFixed(1)}`;
  });
  return `${level.padEnd(9)} ${String(hp[0]).padStart(3)}-${String(hp[hp.length - 1]).padEnd(3)} avg ${mean.toFixed(0)}  ${trained.join(" ")}`;
}

let c = newCircuit(seed);
console.log(`Start:\n  ${LEVELS.map((l) => spread(c, l)).join("\n  ")}`);
const firstAmateurs = new Set(c.divisions.amateur.rankings);
let moves = { up: 0, down: 0, released: 0 };
while (Math.floor((monthOf(c, c.held) - c.start) / 12) < years) {
  const before = c;
  c = completeCard(signBout(c, c.offers[0]), { outcome: "loss", method: "decision" });
  for (const m of movedAfter(before, c)) levelRank(m.fighter.level) > levelRank(m.from) ? moves.up++ : moves.down++;
  moves.released += c.fighters.filter((f) => f.released && f.retired !== undefined && f.retired > before.held).length;
  for (const n of [c.held - 1, c.held]) {
    if (!opensYear(c, n)) continue;
    console.log(`\n${monthLabel(monthOf(c, n))}: ${moves.up} up, ${moves.down} down, ${moves.released} let go from the regionals`);
    console.log(`  ${LEVELS.map((l) => spread(c, l)).join("\n  ")}`);
    moves = { up: 0, down: 0, released: 0 };
  }
}
// Everyone who started out in the amateurs (at the start or since), by the highest level they reached.
const amateurs = c.fighters.filter((f) => f.id.startsWith("a") && !firstAmateurs.has(f.id));
const reached = Object.fromEntries(LEVELS.map((l) => [l, 0])) as Record<Level, number>;
for (const f of amateurs) {
  const top = LEVELS.filter((l) => c.divisions[l].records[f.id]).pop() ?? "amateur";
  reached[top]++;
}
console.log(`\nAmateurs who debuted after the start (${amateurs.length}), by the highest league they reached:`, reached);
