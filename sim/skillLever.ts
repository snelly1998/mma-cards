// Do the better CPU fighters win? Plays the circuit out with you sitting out every turn, and for every CPU-vs-CPU bout
// checks whether the favourite won: the fighter with more health, and the one ranked higher. Also how often a champion
// keeps the belt.
// Run: npm run sim:favourites [years] [seeds]
// EXPERIMENT copy: npx tsx sim/skillLever.ts <xpScale> <baseScale> [years] [seeds]
import { CPU_XP } from "../src/career/circuit";
const [xpScale, baseScale] = [Number(process.argv[2]), Number(process.argv[3])];
for (const k of Object.keys(CPU_XP) as (keyof typeof CPU_XP)[]) CPU_XP[k] = { base: Math.round(CPU_XP[k].base * baseScale), talent: Math.round(CPU_XP[k].talent * xpScale) };

import { LEVELS, PLAYER, fighter, newCircuit, sitOut } from "../src/career/circuit";
import type { Circuit } from "../src/career/circuit";

const args = process.argv.slice(4);
const years = Number(args[0] ?? 10);
const seeds = Number(args[1] ?? 3);

const gaps = [[1, 9], [10, 19], [20, 99]] as const;
const byGap = gaps.map(() => ({ won: 0, n: 0 }));
const ranked = { won: 0, n: 0 };
const topVsRest = { won: 0, n: 0 };
const titles = { won: 0, n: 0 };
let finishes = 0, bouts = 0;

for (let s = 1; s <= seeds; s++) {
  let c: Circuit = newCircuit(s * 101, { away: true });
  const cards = years * 6;
  for (let i = 0; i < cards && !c.over; i++) {
    const before = c;
    const rank = (id: string, lvl: (typeof LEVELS)[number]) => before.divisions[lvl].rankings.indexOf(id);
    c = sitOut(c);
    for (const b of c.last!.bouts) {
      if (b.red === PLAYER || b.blue === PLAYER || !b.result) continue;
      const [r, u] = [fighter(before, b.red)!, fighter(before, b.blue)!];
      const w = b.result.winner;
      bouts++;
      if (b.result.method !== "decision") finishes++;
      const score = (fav: string) => (w === "draw" ? 0.5 : w === fav ? 1 : 0);
      const gap = Math.abs(r.health - u.health);
      const g = gaps.findIndex(([lo, hi]) => gap >= lo && gap <= hi);
      if (g >= 0) {
        byGap[g].n++;
        byGap[g].won += score(r.health > u.health ? r.id : u.id);
      }
      const [rr, ur] = [rank(r.id, b.level), rank(u.id, b.level)];
      if (rr >= 0 && ur >= 0 && rr !== ur) {
        ranked.n++;
        ranked.won += score(rr < ur ? r.id : u.id);
        if (Math.min(rr, ur) < 5 && Math.max(rr, ur) >= 10) {
          topVsRest.n++;
          topVsRest.won += score(rr < ur ? r.id : u.id);
        }
      }
      if (b.title && !before.divisions[b.level].vacant) {
        const champ = before.divisions[b.level].rankings[0];
        titles.n++;
        titles.won += score(champ);
      }
    }
  }
}

const pct = (x: { won: number; n: number }) => `${((x.won / Math.max(1, x.n)) * 100).toFixed(1)}% of ${x.n}`;
console.log(`talent XP x${xpScale}, base XP x${baseScale}`, JSON.stringify(CPU_XP));
console.log(`${bouts} CPU bouts over ${years} years × ${seeds} circuits, ${((finishes / bouts) * 100).toFixed(0)}% finishes`);
gaps.forEach(([lo, hi], i) => console.log(`  more health by ${lo}-${hi > 90 ? "+" : hi}: wins ${pct(byGap[i])}`));
console.log(`  higher ranked wins ${pct(ranked)}`);
console.log(`  top 5 vs #11 or lower: top 5 wins ${pct(topVsRest)}`);
console.log(`  champion keeps the belt ${pct(titles)}`);
