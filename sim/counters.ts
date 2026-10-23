// The heavy counters (Parry, Catch and Return, Check Hook, Snap Down, Whizzer, Counter Lock): what two copies of one
// are worth to each style, against two more copies of the plain guard it replaces, both against every style. Then how
// they play out: how often each one is played, and how often it counters.
// With --kitted: every style kitted out like a UHC fighter with `xp` to spend (they learn their style's counters on the
// way), round robin, once with the heavy counters and once without, so the styles stay balanced either way.
// Run: npm run sim:counters [games] [seed] [xp] [--kitted [--only=<style>]]

import { MOVE_PLAN, STYLES, kitDeck, planMoves } from "../src/career/circuit";
import type { Style } from "../src/career/circuit";
import { baseId, getCard } from "../src/engine";
import type { DeckList, GameEvent } from "../src/engine";
import type { Bot } from "../src/ai/types";
import { playBots } from "../src/match/autoFight";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const games = Number(args[0] ?? 100);
const seed = Number(args[1] ?? 1);
const xp = Number(args[2] ?? 30);

/** Each heavy counter and the plain guard it's the dear version of. */
const COUNTERS: Record<string, string> = {
  parry: "high_guard", catch_and_return: "body_guard", check_hook: "sprawl", snap_down: "sprawl", whizzer: "defend_trip", counter_lock: "sub_block",
};

function plus(bot: Bot, id: string, n: number): Bot {
  const deck = structuredClone(bot.deck!) as DeckList;
  const c = getCard(id);
  deck[c.phase][c.kind][id] = (deck[c.phase][c.kind][id] ?? 0) + n;
  return { ...bot, deck };
}

const styles = Object.keys(STYLES) as Style[];
const usage: Record<string, { played: number; countered: number }> = {};
for (const id of Object.keys(COUNTERS)) usage[id] = { played: 0, countered: 0 };

function winRate(me: Bot, tag: string): number {
  let w = 0, n = 0;
  for (const o of styles) {
    for (let g = 0; g < games; g++) {
      const flip = g % 2 === 1;
      const them = STYLES[o].bot;
      const s = playBots(flip ? [{ bot: them }, { bot: me }] : [{ bot: me }, { bot: them }], seed + g * 31, 3);
      const mine = flip ? 1 : 0;
      n++;
      if (s.winner === "draw") w += 0.5;
      else if (s.winner === mine) w++;
      if (!tag) continue;
      for (const e of s.log as GameEvent[]) {
        if (e.type === "guardSet" && e.fighter === mine && e.card && baseId(e.card) === tag) usage[tag].played++;
        if (e.type === "attackParried" && e.fighter !== mine && !e.mounted && e.defense && baseId(e.defense) === tag) usage[tag].countered++;
      }
    }
  }
  return (w / n) * 100;
}

if (process.argv.includes("--kitted")) {
  for (const withCounters of [false, true]) {
    const kitted = Object.fromEntries(styles.map((st) => {
      const base = STYLES[st].bot;
      // --only=<style>: just that style learns them, to see what they're worth to it and what they do to the rest.
      const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
      const learns = withCounters && (!only || only === st);
      const { learned, levels } = planMoves(base.deck!, MOVE_PLAN[st], xp, 3, (id) => learns || !(id in COUNTERS));
      return [st, { ...base, deck: kitDeck(base.deck!, learned, levels, []) }];
    })) as Record<Style, Bot>;
    console.log(`\n${withCounters ? "With" : "Without"} the heavy counters (${xp} XP each):`);
    for (const st of styles) {
      let w = 0, n = 0;
      const vs: string[] = [];
      for (const o of styles) {
        if (o === st) continue;
        let ow = 0;
        for (let g = 0; g < games; g++) {
          const flip = g % 2 === 1;
          const s = playBots(flip ? [{ bot: kitted[o] }, { bot: kitted[st] }] : [{ bot: kitted[st] }, { bot: kitted[o] }], seed + g * 31, 3);
          n++;
          const r = s.winner === "draw" ? 0.5 : s.winner === (flip ? 1 : 0) ? 1 : 0;
          w += r;
          ow += r;
        }
        vs.push(`${STYLES[o].label} ${((ow / games) * 100).toFixed(0)}%`);
      }
      console.log(`  ${STYLES[st].label.padEnd(10)} ${((w / n) * 100).toFixed(1)}%   vs ${vs.join(", ")}`);
    }
  }
  process.exit(0);
}

console.log(`${games} games a pairing, both corners. Win % vs every style: as is / +2 plain guard / +2 heavy counter\n`);
for (const s of styles) {
  const base = STYLES[s].bot;
  const asIs = winRate(base, "");
  for (const [id, plain] of Object.entries(COUNTERS)) {
    const c = getCard(id);
    // Only the counters that phase of the fight sees for this style: no Counter Lock for a striker who never shoots.
    if (!Object.keys(base.deck![c.phase].defense).length) continue;
    const p = winRate(plus(base, plain, 2), "");
    const a = winRate(plus(base, id, 2), id);
    console.log(`${STYLES[s].label.padEnd(10)} ${id.padEnd(17)} ${asIs.toFixed(1).padStart(5)}  ${p.toFixed(1).padStart(5)}  ${a.toFixed(1).padStart(5)}`);
  }
}
console.log("\nHow the heavy counters went: times played, and counters off them:");
for (const [id, u] of Object.entries(usage)) console.log(`  ${id.padEnd(17)} set ${String(u.played).padStart(6)}  countered ${String(u.countered).padStart(5)}`);
