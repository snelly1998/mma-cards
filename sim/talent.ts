// Does the better fighter win? Every style against every other, half the fights each way round: first with only more
// health, then as the circuit fights them, the best at a level (most talented, with a career's wins of moves and perks)
// against the worst (fresh). Run: npm run sim:talent [games] [level]

import { DIVISIONS, STYLES, cpuFighter, healthRange, newCircuit } from "../src/career/circuit";
import type { CircuitFighter, Level, Style } from "../src/career/circuit";
import { playBots } from "../src/match/autoFight";
import type { AutoFighter } from "../src/match/autoFight";

const args = process.argv.slice(2);
const games = Number(args[0] ?? 20);
const level = (args[1] ?? "regional") as Level;
const styles = Object.keys(STYLES) as Style[];
const [lo, hi] = healthRange(level);

/** A CPU fighter at `level` with this much health and this many wins, as the circuit would put them in the cage. */
function cpu(style: Style, health: number, wins: number): AutoFighter {
  const c = newCircuit(1);
  const f: CircuitFighter = { ...c.fighters.find((x) => x.level === level)!, id: "sim", style, health };
  const records = { ...c.divisions[level].records, sim: { wins, losses: 0, draws: 0, streak: 0, last: 0 } as never };
  return cpuFighter({ ...c, fighters: [...c.fighters, f], divisions: { ...c.divisions, [level]: { ...c.divisions[level], records } } }, f);
}

function rate(strong: (s: Style) => AutoFighter, weak: (s: Style) => AutoFighter): string {
  let w = 0, n = 0;
  for (const s of styles) for (const o of styles) for (let g = 0; g < games; g++) {
    const flip = g % 2 === 1;
    const st = playBots(flip ? [weak(o), strong(s)] : [strong(s), weak(o)], 11 + g * 37, 3);
    n++;
    if (st.winner === "draw") w += 0.5;
    else if ((st.winner === 0) !== flip) w++;
  }
  return `${((w / n) * 100).toFixed(1)}%`;
}

console.log(`${DIVISIONS[level].label}, health ${lo}-${hi}`);
console.log(`  same fighter, ${hi} health vs ${lo}: ${rate((s) => ({ bot: STYLES[s].bot, health: hi }), (s) => ({ bot: STYLES[s].bot, health: lo }))}`);
console.log(`  best talent vs worst, no wins: ${rate((s) => cpu(s, hi, 0), (s) => cpu(s, lo, 0))}`);
for (const wins of [5, 10, 20]) console.log(`  best talent with ${wins} wins vs worst with none: ${rate((s) => cpu(s, hi, wins), (s) => cpu(s, lo, 0))}`);
console.log(`  same talent, ${10} wins vs none: ${rate((s) => cpu(s, lo, 10), (s) => cpu(s, lo, 0))}`);
