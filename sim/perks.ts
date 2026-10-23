// What each perk is worth: every style with the perk against every style without it, at the same health, half the
// fights each way round. 50% is a perk that does nothing for that style; its cost is in the number too.
// Run: npm run sim:perks [games] [health] [perk]

import { STYLES } from "../src/career/circuit";
import type { Style } from "../src/career/circuit";
import { PERKS, perkedId } from "../src/engine";
import type { DeckList } from "../src/engine";
import { playBots } from "../src/match/autoFight";
import type { AutoFighter } from "../src/match/autoFight";

const args = process.argv.slice(2);
const games = Number(args[0] ?? 40);
const health = Number(args[1] ?? 40);
const only = args[2];
const styles = Object.keys(STYLES) as Style[];

/** The style's fighter with these perks on every card. */
function perked(style: Style, perks: string[]): AutoFighter {
  const base = STYLES[style].bot;
  const deck = structuredClone(base.deck!) as DeckList;
  for (const phase of Object.values(deck))
    for (const [kind, pile] of Object.entries(phase))
      (phase as Record<string, Record<string, number>>)[kind] = Object.fromEntries(Object.entries(pile).map(([id, n]) => [perkedId(id, perks), n]));
  return { bot: { ...base, deck }, health, perks };
}

if (!only) console.log(`${"".padEnd(20)}${styles.map((s) => s.padEnd(10)).join("")}all`);
// "none" first: the same fights with no perk on either side, to show how far from 50% the dice alone land.
const rows = [{ id: "none", name: "(none)" }, ...PERKS].filter((x) => !only || x.id === only);
for (const p of rows) {
  const row: string[] = [];
  let tw = 0, tn = 0;
  for (const s of styles) {
    let w = 0, n = 0;
    for (const o of styles) {
      for (let g = 0; g < games; g++) {
        const me = perked(s, p.id === "none" ? [] : [p.id]);
        const them = perked(o, []);
        const flip = g % 2 === 1;
        const st = playBots(flip ? [them, me] : [me, them], 7 + g * 31, 3);
        n++;
        if (st.winner === "draw") w += 0.5;
        else if ((st.winner === 0) !== flip) w++;
      }
    }
    tw += w; tn += n;
    row.push(`${((w / n) * 100).toFixed(0)}%`.padEnd(10));
  }
  console.log(p.name.padEnd(20) + row.join("") + `${((tw / tn) * 100).toFixed(0)}%`);
}
