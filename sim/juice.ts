// Steroid cycling: how often you get caught, and how often the CPU fighters do.
//   npm run sim:juice -- [careers] [seed]
// Plays careers by sitting out and signing fights (results rolled at random), cycling three ways: never, timed well
// (the good Doc, clean by fight night), and reckless (heavy cycles back to back, fighting through them).

import { buyCycle, newCareer, recordFight, signFight, sitOutFight, suspended, playerBuild } from "../src/career/store";
import type { Career } from "../src/career/store";
import { detectable, clearsIn } from "../src/career/juice";
import { lookFromName } from "../src/sprites/face";
import { LEVELS } from "../src/career/circuit";

const careers = Number(process.argv[2] ?? 20);
const seed0 = Number(process.argv[3] ?? 1);

type Plan = "clean" | "timed" | "reckless";

function play(plan: Plan, seed: number) {
  let c: Career = newCareer(`Sim ${seed}`, lookFromName(`Sim ${seed}`));
  c = { ...c, circuit: { ...c.circuit, rng: (c.circuit.rng ^ Math.imul(seed, 0x9e3779b1)) >>> 0 } };
  let fights = 0;
  // Timed: one cycle between fights, then wait it out and fight clean.
  let due = true;
  let rng = seed * 7919;
  const rand = () => ((rng = (Math.imul(rng, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let turn = 0; turn < 30 && !c.circuit.over; turn++) {
    c = { ...c, training: { ...c.training, cash: c.training.cash + 50_000 }, notices: [], mic: null };
    if (plan === "reckless" && !c.juice?.cycle) c = buyCycle(c, "heavy", "cheap");
    if (plan === "timed" && due && !c.juice?.cycle) {
      c = buyCycle(c, "heavy", "good");
      due = false;
    }
    const hot = detectable(c.juice);
    const sitTimed = plan === "timed" && hot;
    if (suspended(c) || sitTimed || !c.circuit.offers.length) {
      c = sitOutFight(c);
      continue;
    }
    const opp = c.circuit.offers[0];
    c = signFight(c, opp);
    if (!c.inFight) { c = sitOutFight(c); continue; }
    const health = playerBuild(c).health;
    c = recordFight(c, { opponent: c.inFight.opponent, title: c.inFight.title, outcome: rand() < 0.5 + health / 400 ? "win" : "loss", method: "decision" });
    fights++;
    due = true;
  }
  return { busts: c.juice?.busts ?? 0, banned: !!c.juice?.banned, fights, clears: clearsIn(c.juice) };
}

for (const plan of ["clean", "timed", "reckless"] as Plan[]) {
  const runs = Array.from({ length: careers }, (_, i) => play(plan, seed0 + i));
  const caught = runs.filter((r) => r.busts > 0).length;
  const avg = (k: "busts" | "fights") => (runs.reduce((n, r) => n + r[k], 0) / runs.length).toFixed(1);
  console.log(`${plan.padEnd(9)} caught in ${caught}/${careers} careers · ${avg("busts")} failed tests, ${avg("fights")} fights each · ${runs.filter((r) => r.banned).length} banned for life`);
}

// The CPU side: one long circuit, and who got caught.
{
  let c: Career = newCareer("Sim CPU", lookFromName("Sim CPU"));
  for (let turn = 0; turn < 30; turn++) c = sitOutFight({ ...c, notices: [] });
  const busted = c.circuit.fighters.filter((f) => f.busts?.length);
  const on = c.circuit.fighters.filter((f) => f.cycle && f.cycle.on > 0).length;
  const byLevel = Object.fromEntries(LEVELS.map((l) => [l, busted.filter((f) => f.level === l).length]));
  console.log(`CPU over 10 years: ${busted.length} caught (${JSON.stringify(byLevel)}), ${busted.filter((f) => f.banned).length} banned for life, ${Object.keys(c.circuit.suspended ?? {}).length} serving a ban now, ${on} on a cycle now`);
}
