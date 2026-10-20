// What a point of each stat is worth to each style: every style against every other at the same health, once as is and
// once with `bump` more of one stat, both corners. The win rates set the CPU fighters' `TRAIN_WEIGHT`.
// Run: npm run sim:value [games] [bump] [health] [style]

import { STYLES } from "../src/career/circuit";
import type { Style } from "../src/career/circuit";
import { DEFAULT_CONFIG } from "../src/engine";
import { playBots } from "../src/match/autoFight";
import type { AutoFighter } from "../src/match/autoFight";

const args = process.argv.slice(2);
const games = Number(args[0] ?? 200);
const bump = Number(args[1] ?? 8);
const health = Number(args[2] ?? 40);
const only = args[3];

const area = DEFAULT_CONFIG.areaHealth;
const builds: Record<string, Partial<AutoFighter>> = {
  none: {},
  hp: { health: health + bump },
  stamina: { stamina: DEFAULT_CONFIG.maxStamina + bump },
  head: { areas: { head: area + bump, body: area, legs: area } },
  body: { areas: { head: area, body: area + bump, legs: area } },
  legs: { areas: { head: area, body: area, legs: area + bump } },
};

const styles = Object.keys(STYLES) as Style[];
for (const s of styles.filter((x) => !only || x === only)) {
  const row: string[] = [];
  for (const [k, extra] of Object.entries(builds)) {
    let w = 0, n = 0;
    for (const o of styles) {
      for (let g = 0; g < games; g++) {
        const me: AutoFighter = { bot: STYLES[s].bot, health, ...extra };
        const them: AutoFighter = { bot: STYLES[o].bot, health };
        // Half the fights each way round, so neither corner gets the edge.
        const flip = g % 2 === 1;
        const st = playBots(flip ? [them, me] : [me, them], 7 + g * 31, 3);
        n++;
        if (st.winner === "draw") w += 0.5;
        else if ((st.winner === 0) !== flip) w++;
      }
    }
    row.push(`${k} ${((w / n) * 100).toFixed(1)}%`);
  }
  console.log(s.padEnd(9), row.join("  "));
}
