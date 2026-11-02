// How careers climb: many careers played by the heuristic bot, taking every short-notice call and the best offer going,
// with and without the new routes (short-notice fights, the regional fast track and the TFCS). Prints how often each route comes
// up, how many careers reach the UHC, and how old they are when they get there.
// Run: npm run sim:promotion [careers] [seed]

import { heuristicBot } from "../src/ai";
import {
  PLAYER, completeCard, completeCardWithout, cpuFighter, fastTracked, fighter, levelRank, newCircuit, opponentIn, playerBout, promote,
  ageOf, monthOf, shortNoticeCall, signBout, signShortNotice, tfcsCall, tfcsSigns, withBid,
} from "../src/career/circuit";
import type { Circuit, Level } from "../src/career/circuit";
import { popularityGain } from "../src/career/popularity";
import { autoFight } from "../src/match/autoFight";

const careers = Number(process.argv[2] ?? 40);
const seed = Number(process.argv[3] ?? 1);
const FIGHTS = 45;

interface Run { uhcAge: number | null; calls: number; shortWins: number; fastTrack: boolean; path: Level[]; tfcs: number; tfcsFinishes: number; tfcsDecisions: number; viaTfcs: boolean; cpuTfcs: number; cpuSigned: number }

function career(n: number, routes: boolean): Run {
  let c: Circuit = newCircuit(seed * 1000 + n);
  let pop = 0;
  let streak = 0;
  const run: Run = { uhcAge: null, calls: 0, shortWins: 0, fastTrack: false, path: ["amateur"], tfcs: 0, tfcsFinishes: 0, tfcsDecisions: 0, viaTfcs: false, cpuTfcs: 0, cpuSigned: 0 };
  let tfcsYear = -1;
  let tfcsBid = false;
  for (let i = 0; i < FIGHTS && !c.over && c.level !== "uhc"; i++) {
    const bid = c.bids.filter((l) => levelRank(l) > levelRank(c.level)).pop();
    if (bid) {
      if (bid === "uhc" && tfcsBid) run.viaTfcs = true;
      else if (bid === "uhc" && c.level === "regional") run.fastTrack = true;
      c = promote(c, bid);
      run.path.push(bid);
      if (bid === "uhc") break;
    }
    const year = Math.floor(monthOf(c, c.held) / 12);
    const call = routes ? shortNoticeCall(c) ?? (tfcsYear === year ? null : tfcsCall(c)) : null;
    if (call?.tfcs) tfcsYear = year;
    const fightSeed = seed * 100000 + n * 100 + i;
    if (call) {
      run.calls++;
      c = signShortNotice(c, call, true);
      const res = autoFight([{ bot: heuristicBot, name: "YOU" }, cpuFighter(c, fighter(c, call.opponentId)!)], fightSeed, 3);
      const outcome = res.winner === "draw" ? "draw" : res.winner === 0 ? "win" : "loss";
      streak = outcome === "win" ? streak + 1 : 0;
      pop = Math.max(0, pop + popularityGain(call.level, outcome, res.method, false, streak));
      c = completeCardWithout(c, pop, true);
      const finished = res.method !== "decision" && outcome !== "draw";
      if (call.tfcs) {
        run.tfcs++;
        if (outcome === "win" && finished) { run.tfcsFinishes++; tfcsBid = !c.bids.includes("uhc"); c = withBid(c, "uhc"); }
        else if (outcome === "win") run.tfcsDecisions++;
        else if (finished) c = tfcsSigns(c, call.opponentId);
        continue;
      }
      if (outcome === "win") { run.shortWins++; c = withBid(c, call.level); }
      continue;
    }
    c = signBout(c, c.offers[0], false, true);
    const mine = playerBout(c)!;
    const res = autoFight([{ bot: heuristicBot, name: "YOU" }, cpuFighter(c, fighter(c, opponentIn(mine, PLAYER))!)], fightSeed, mine.rounds);
    const outcome = res.winner === "draw" ? "draw" : res.winner === 0 ? "win" : "loss";
    streak = outcome === "win" ? streak + 1 : 0;
    pop = Math.max(0, pop + popularityGain(c.level, outcome, res.method, mine.title, streak));
    // Without the new routes, the UHC's fast-track bid doesn't count.
    const before = c.bids;
    c = completeCard(c, { outcome, method: res.method }, pop, true);
    if (!routes && !before.includes("uhc") && c.bids.includes("uhc") && fastTracked(c) && pop < 500) c = { ...c, bids: c.bids.filter((l) => l !== "uhc") };
  }
  if (c.level === "uhc") run.uhcAge = ageOf(c);
  const cpu = c.log.filter((b) => b.tfcs);
  run.cpuTfcs = cpu.length;
  run.cpuSigned = cpu.filter((b) => b.winner !== "draw" && b.method !== "decision" && fighter(c, b.winner)?.level === "uhc").length;
  return run;
}

for (const routes of [false, true]) {
  const runs = Array.from({ length: careers }, (_, n) => career(n, routes));
  const made = runs.filter((r) => r.uhcAge !== null);
  const avg = (xs: number[]) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : "—");
  console.log(`${routes ? "With" : "Without"} short notice, the fast track and the TFCS (${careers} careers, up to ${FIGHTS} fights each):`);
  console.log(`  reached the UHC: ${made.length} (${Math.round((100 * made.length) / careers)}%), average age ${avg(made.map((r) => r.uhcAge!))}`);
  console.log(`  short-notice calls: ${avg(runs.map((r) => r.calls))} a career, ${runs.reduce((a, r) => a + r.shortWins, 0)} won of ${runs.reduce((a, r) => a + r.calls, 0)}`);
  console.log(`  fast-tracked from the regionals: ${runs.filter((r) => r.fastTrack).length}`);
  console.log(`  TFCS calls: ${avg(runs.map((r) => r.tfcs))} a career, ${runs.reduce((a, r) => a + r.tfcsFinishes, 0)} finished, ${runs.reduce((a, r) => a + r.tfcsDecisions, 0)} won on the cards, of ${runs.reduce((a, r) => a + r.tfcs, 0)}; signed by the UHC through it: ${runs.filter((r) => r.viaTfcs).length}`);
  console.log(`  CPU TFCS fights: ${avg(runs.map((r) => r.cpuTfcs))} a career, ${runs.reduce((a, r) => a + r.cpuSigned, 0)} of ${runs.reduce((a, r) => a + r.cpuTfcs, 0)} winners still in the UHC at the end`);
  console.log(`  ever amateur straight to the UHC: ${runs.filter((r) => r.path[1] === "uhc").length}`);
}
