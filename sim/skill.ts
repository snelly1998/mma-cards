// EXPERIMENT: what makes a CPU fighter better in the cage? Part A plays the circuit and logs every CPU bout with each
// side's full kit; part B isolates one edge at a time in mirror matches.
// npx tsx sim/skill.ts [years] [seeds] [gamesB]

import { writeFileSync } from "node:fs";
import { DEFAULT_CONFIG, getCard, maxLevel } from "../src/engine";
import { LEVELS, PLAYER, STYLES, careerWins, cpuFighter, cpuMoves, fighter, newCircuit, sitOut } from "../src/career/circuit";
import type { Circuit, Style } from "../src/career/circuit";
import { kitDeck, PERK_PLAN } from "../src/career/circuit";
import { levelCost } from "../src/career/moves";
import { playBots } from "../src/match/autoFight";
import type { AutoFighter } from "../src/match/autoFight";

const [years, seeds, gamesB] = [Number(process.argv[2] ?? 10), Number(process.argv[3] ?? 3), Number(process.argv[4] ?? 40)];
const out = process.argv[5] ?? "skill.csv";

// ---- A: the circuit ----
function kit(c: Circuit, id: string) {
  const f = fighter(c, id)!;
  const a = cpuFighter(c, f);
  const m = cpuMoves(c, f);
  let xp = 0;
  for (const id of m.learned) xp += levelCost(id, 1);
  for (const [id, lv] of Object.entries(m.levels)) for (let l = 2; l <= lv; l++) xp += levelCost(id, l);
  const areas = Object.values(a.areas!).reduce((x, y) => x + y, 0);
  const corner = a.corner.stamina + 3 * a.corner.areas + 2 * a.corner.health;
  return { hp: a.health!, st: a.stamina!, areas, perks: m.perks.length, xp, corner, style: f.style, rank: c.divisions[f.level].rankings.indexOf(id) };
}
const rows: string[] = ["level,red_style,blue_style,d_hp,d_st,d_areas,d_perks,d_xp,d_corner,red_rank,blue_rank,red_won,method"];
if (years > 0) for (let s = 1; s <= seeds; s++) {
  let c: Circuit = newCircuit(s * 101, { away: true });
  for (let i = 0; i < years * 6 && !c.over; i++) {
    const before = c;
    c = sitOut(c);
    for (const b of c.last!.bouts) {
      if (b.red === PLAYER || b.blue === PLAYER || !b.result || b.result.winner === "draw") continue;
      const [r, u] = [kit(before, b.red), kit(before, b.blue)];
      rows.push([b.level, r.style, u.style, r.hp - u.hp, r.st - u.st, r.areas - u.areas, r.perks - u.perks, r.xp - u.xp, r.corner - u.corner, r.rank, u.rank, b.result.winner === b.red ? 1 : 0, b.result.method].join(","));
    }
  }
}
if (years > 0) writeFileSync(out, rows.join("\n"));
console.log(`A: ${rows.length - 1} bouts -> ${out}`);

// ---- B: one edge at a time, mirror styles, everyone else level ----
const styles = Object.keys(STYLES) as Style[];
const HP = 50;
const areas = (n: number) => ({ head: DEFAULT_CONFIG.areaHealth + n, body: DEFAULT_CONFIG.areaHealth + n, legs: DEFAULT_CONFIG.areaHealth + n });
function build(s: Style, o: { hp?: number; st?: number; ar?: number; perks?: number; level?: number; corner?: boolean } = {}): AutoFighter {
  const base = STYLES[s].bot;
  const levels: Record<string, number> = {};
  if (o.level) for (const phase of Object.values(base.deck!)) for (const pile of Object.values(phase)) for (const id of Object.keys(pile)) { const m = Math.min(o.level, maxLevel(getCard(id))); if (m > 1) levels[id] = m; }
  const perks = PERK_PLAN[s].slice(0, o.perks ?? 0);
  return {
    bot: { ...base, deck: kitDeck(base.deck!, [], levels, perks) }, perks,
    health: HP + (o.hp ?? 0), stamina: DEFAULT_CONFIG.maxStamina + (o.st ?? 0), areas: areas(o.ar ?? 0),
    ...(o.corner && { corner: { stamina: 3, areas: 2, health: 3 } }),
  };
}
function rate(strong: (s: Style) => AutoFighter): string {
  let w = 0, n = 0;
  for (const s of styles) for (const o of styles) for (let g = 0; g < gamesB; g++) {
    const flip = g % 2 === 1;
    const st = playBots(flip ? [build(o), strong(s)] : [strong(s), build(o)], 11 + g * 37, 3);
    n++;
    if (st.winner === "draw") w += 0.5; else if ((st.winner === 0) !== flip) w++;
  }
  return `${((w / n) * 100).toFixed(0)}%`;
}
if (gamesB > 0) {
  console.log(`B: each edge alone, vs the same fighter without it (${HP} HP, every style pair)`);
  const tests: [string, (s: Style) => AutoFighter][] = [
    ["nothing (control)", (s) => build(s)],
    ["+10 HP", (s) => build(s, { hp: 10 })],
    ["+20 HP", (s) => build(s, { hp: 20 })],
    ["+3 max stamina", (s) => build(s, { st: 3 })],
    ["+6 max stamina", (s) => build(s, { st: 6 })],
    ["+2 head/body/legs", (s) => build(s, { ar: 2 })],
    ["+4 head/body/legs", (s) => build(s, { ar: 4 })],
    ["1 perk", (s) => build(s, { perks: 1 })],
    ["3 perks", (s) => build(s, { perks: 3 })],
    ["every move level 2", (s) => build(s, { level: 2 })],
    ["every move level 3", (s) => build(s, { level: 3 })],
    ["every move level 5", (s) => build(s, { level: 5 })],
    ["a corner crew", (s) => build(s, { corner: true })],
  ];
  for (const [name, f] of tests) console.log(`  ${name.padEnd(22)} ${rate(f)}`);
}
