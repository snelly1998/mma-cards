// Play the circuit out with nobody at the controls: you're the heuristic bot, taking the first fight offered and the
// regional contract as soon as it comes. Prints each card (both levels), your contract, and who retired.
// Run: npm run sim:circuit [fights] [seed] [age]  (--quiet prints only your fights, title fights and retirements; --gsp fights as GSP)

import { heuristicBot } from "../src/ai";
import { DEFAULT_CONFIG } from "../src/engine";
import {
  LEVELS, PLAYER, STYLES, ageOf, champion, cpuBuild, completeCard, divisionOf, fighter, monthLabel, monthOf, newCircuit, opponentIn,
  levelRank, playerBout, promote, rankLabel, rankOf, recordOf, retiredAfter, signBout, titleEligible,
} from "../src/career/circuit";
import type { Circuit, FightCard, Level } from "../src/career/circuit";
import { CONTRACTS } from "../src/career/contracts";
import { popularityGain } from "../src/career/popularity";
import { GSP } from "../src/career/store";
import { autoFight } from "../src/match/autoFight";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const quiet = process.argv.includes("--quiet");
/** Fight as GSP: 1000 health and stamina. */
const gsp = process.argv.includes("--gsp");
const fights = Number(args[0] ?? 20);
const seed = Number(args[1] ?? 1);
const age = Number(args[2] ?? 21);

const name = (c: Circuit, id: string) => (id === PLAYER ? "YOU" : fighter(c, id)!.name);
function table(c: Circuit, level: Level) {
  const d = c.divisions[level];
  console.log(`  ${level.toUpperCase()}${d.vacant ? " (belt vacant)" : ""}`);
  for (const [i, id] of d.rankings.entries()) {
    const f = fighter(c, id);
    const r = recordOf(c, id, level);
    const hp = f?.health ?? DEFAULT_CONFIG.maxHealth;
    console.log(
      `  ${(i === 0 && !d.vacant ? "Champ" : rankLabel(i)).padEnd(9)} ${name(c, id).padEnd(22)} ${(f ? STYLES[f.style].label : "—").padEnd(10)} ${String(hp).padEnd(3)} age ${String(ageOf(c, id)).padEnd(3)} ${r.wins}-${r.losses}-${r.draws}  streak ${r.streak}${level === c.level && titleEligible(c, id) ? "  ★ title eligible" : ""}`,
    );
  }
}
function printCard(c: Circuit, card: FightCard, label: string) {
  console.log(`\nCard ${card.number} · ${monthLabel(monthOf(c, card.number))}${label}:`);
  for (const b of card.bouts) {
    if (quiet && !b.title && b.red !== PLAYER && b.blue !== PLAYER) continue;
    const w = b.result!.winner;
    console.log(`  ${b.level.slice(0, 3)} ${b.title ? "🏆 " : "   "}${name(c, b.red)} vs ${name(c, b.blue)} → ${w === "draw" ? "draw" : name(c, w)} (${b.result!.method})`);
  }
  for (const f of retiredAfter(c, card.number)) console.log(`  ✋ ${f.name} (${f.level}) retires at ${ageOf(c, f.id, card.number)}; ${fighter(c, f.replacedBy!)!.name} debuts with ${f.health} HP`);
}

let c = newCircuit(seed, { age });
if (!quiet) {
  console.log("Starting rankings:");
  for (const level of LEVELS) table(c, level);
}
let sim = 0;
let pop = 0;
let streak = 0;
let bouts = 0;
for (let n = 0; n < fights && !c.over; n++) {
  // Take the best offer going as soon as it comes.
  const bid = c.bids.filter((l) => levelRank(l) > levelRank(c.level)).pop();
  if (bid) {
    c = promote(c, bid);
    console.log(`\n>>> Signed with ${bid} after card ${c.held} (popularity ${pop}): ${CONTRACTS[c.contract!.kind].label}`);
  }
  let t = performance.now();
  c = signBout(c, c.offers[0]);
  sim += performance.now() - t;
  if (c.interim) printCard(c, c.interim, " (in between)");
  const mine = playerBout(c)!;
  const them = fighter(c, opponentIn(mine, PLAYER))!;
  const res = autoFight([{ bot: heuristicBot, name: "YOU", ...(gsp && GSP) }, { bot: STYLES[them.style].bot, name: them.name, ...cpuBuild(them) }], seed * 1000 + n, mine.rounds);
  t = performance.now();
  const outcome = res.winner === "draw" ? "draw" : res.winner === 0 ? "win" : "loss";
  streak = outcome === "win" ? streak + 1 : 0;
  pop = Math.max(0, pop + popularityGain(c.level, outcome, res.method, mine.title, streak));
  c = completeCard(c, { outcome, method: res.method }, pop);
  sim += performance.now() - t;
  bouts += c.interim!.bouts.length + c.last!.bouts.length - 1;
  printCard(c, c.last!, "");
  const k = c.contract;
  const champ = champion(c);
  const me = recordOf(c, PLAYER);
  console.log(
    `  you: ${c.level} ${rankLabel(rankOf(c, PLAYER))}, ${me.wins}-${me.losses}-${me.draws}, age ${ageOf(c)}`
    + ` · champ ${champ ? `${name(c, champ)} (${divisionOf(c).defenses} defenses)` : "vacant"}${divisionOf(c).rematch ? " · rematch owed" : ""}`
    + `${k ? ` · ${CONTRACTS[k.kind].label} ${k.wins}W in ${k.fought} of ${CONTRACTS[k.kind].fights}` : ""}${c.bids.length ? ` · offers: ${c.bids.join(", ")}` : ""} · pop ${pop}`,
  );
}
if (c.over) console.log(`\n### Career over: ${c.over === "cut" ? "cut by the regional promotion" : "retired at 45"}`);
console.log("\nFinal rankings:");
for (const level of LEVELS) table(c, level);
const nights = Math.max(1, c.held / 2);
console.log(`\n${c.fighters.filter((f) => f.retired !== undefined).length} retired. Simulating your two cards (${(bouts / nights).toFixed(1)} bouts) took ${(sim / nights).toFixed(0)} ms on average.`);
