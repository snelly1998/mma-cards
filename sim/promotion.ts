// How careers climb: many careers played by the heuristic bot, taking every short-notice call and the best offer going,
// with and without the new routes (short-notice fights and the regional fast track). Prints how often each route comes
// up, how many careers reach the UHC, and how old they are when they get there.
// Also counts bidding wars (two leagues bidding at once) and bad losses (finished by someone
// outside the top 10).
// Run: npm run sim:promotion [careers] [seed]

import { heuristicBot } from "../src/ai";
import {
  PLAYER, badLoss, completeCard, completeCardWithout, cpuFighter, fastTracked, fighter, levelRank, newCircuit, opponentIn, playerBout, promote,
  ageOf, shortNoticeCall, signBout, signShortNotice, withBid,
} from "../src/career/circuit";
import type { Circuit, Level } from "../src/career/circuit";
import { popularityGain } from "../src/career/popularity";
import { autoFight } from "../src/match/autoFight";

const careers = Number(process.argv[2] ?? 40);
const seed = Number(process.argv[3] ?? 1);
const FIGHTS = 45;

interface Run { uhcAge: number | null; calls: number; shortWins: number; fastTrack: boolean; path: Level[]; wars: number; bad: number }

function career(n: number, routes: boolean): Run {
  let c: Circuit = newCircuit(seed * 1000 + n);
  let pop = 0;
  let streak = 0;
  const run: Run = { uhcAge: null, calls: 0, shortWins: 0, fastTrack: false, path: ["amateur"], wars: 0, bad: 0 };
  for (let i = 0; i < FIGHTS && !c.over && c.level !== "uhc"; i++) {
    const open = c.bids.filter((l) => levelRank(l) > levelRank(c.level));
    if (open.length > 1) run.wars++;
    const bid = open.pop();
    if (bid) {
      if (bid === "uhc" && c.level === "regional") run.fastTrack = true;
      c = promote(c, bid);
      run.path.push(bid);
      if (bid === "uhc") break;
    }
    const call = routes ? shortNoticeCall(c) : null;
    const fightSeed = seed * 100000 + n * 100 + i;
    if (call) {
      run.calls++;
      c = signShortNotice(c, call, true);
      const res = autoFight([{ bot: heuristicBot, name: "YOU" }, cpuFighter(c, fighter(c, call.opponentId)!)], fightSeed, 3);
      const outcome = res.winner === "draw" ? "draw" : res.winner === 0 ? "win" : "loss";
      streak = outcome === "win" ? streak + 1 : 0;
      pop = Math.max(0, pop + popularityGain(call.level, outcome, res.method, false, streak));
      c = completeCardWithout(c, pop, true, outcome === "win");
      if (outcome === "win") { run.shortWins++; c = withBid(c, call.level); }
      continue;
    }
    c = signBout(c, c.offers[0], false, true);
    const mine = playerBout(c)!;
    const res = autoFight([{ bot: heuristicBot, name: "YOU" }, cpuFighter(c, fighter(c, opponentIn(mine, PLAYER))!)], fightSeed, mine.rounds);
    const outcome = res.winner === "draw" ? "draw" : res.winner === 0 ? "win" : "loss";
    streak = outcome === "win" ? streak + 1 : 0;
    const bad = badLoss(c, opponentIn(mine, PLAYER), outcome, res.method);
    if (bad) run.bad++;
    pop = Math.max(0, pop + popularityGain(c.level, outcome, res.method, mine.title, streak) * (bad ? 2 : 1));
    // Without the new routes, the UHC's fast-track bid doesn't count.
    const before = c.bids;
    c = completeCard(c, { outcome, method: res.method }, pop, true);
    if (!routes && !before.includes("uhc") && c.bids.includes("uhc") && fastTracked(c) && pop < 500) c = { ...c, bids: c.bids.filter((l) => l !== "uhc") };
  }
  if (c.level === "uhc") run.uhcAge = ageOf(c);
  return run;
}

for (const routes of [false, true]) {
  const runs = Array.from({ length: careers }, (_, n) => career(n, routes));
  const made = runs.filter((r) => r.uhcAge !== null);
  const avg = (xs: number[]) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : "—");
  console.log(`${routes ? "With" : "Without"} short notice and the fast track (${careers} careers, up to ${FIGHTS} fights each):`);
  console.log(`  reached the UHC: ${made.length} (${Math.round((100 * made.length) / careers)}%), average age ${avg(made.map((r) => r.uhcAge!))}`);
  console.log(`  short-notice calls: ${avg(runs.map((r) => r.calls))} a career, ${runs.reduce((a, r) => a + r.shortWins, 0)} won of ${runs.reduce((a, r) => a + r.calls, 0)}`);
  console.log(`  fast-tracked from the regionals: ${runs.filter((r) => r.fastTrack).length}`);
  console.log(`  bidding wars: ${runs.reduce((a, r) => a + r.wars, 0)}, bad losses: ${avg(runs.map((r) => r.bad))} a career`);
  console.log(`  ever amateur straight to the UHC: ${runs.filter((r) => r.path[1] === "uhc").length}`);
}
