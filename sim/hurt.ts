// How each style fights once it's hurt (35% health or less): how often it attacks, how often that attack is a
// grapple (clinch / takedown / trip), and how often a standing turn ends with it out of range. Attacks when fresh
// (over 60%) for comparison.
// npm run sim:hurt [games] [seed]

import { getCard, hexDistance, isCardMove, opponentOf } from "../src/engine";
import type { AttackCard, Commit, FighterId, GameState } from "../src/engine";
import { STYLE_BOTS } from "../src/ai";
import type { Bot } from "../src/ai";
import { playBots } from "../src/match/autoFight";

const games = Number(process.argv[2] ?? 100);
const seed = Number(process.argv[3] ?? 1);
const tally: Record<string, { turns: number; attacks: number; grapples: number; standing: number; away: number; fresh: number; freshAttacks: number; w: number; n: number }> = {};

/** The bot, with every hurt turn it takes counted. */
function watched(bot: Bot): Bot {
  const t = (tally[bot.name] ??= { turns: 0, attacks: 0, grapples: 0, standing: 0, away: 0, fresh: 0, freshAttacks: 0, w: 0, n: 0 });
  return {
    ...bot,
    choose(state: GameState, id: FighterId): Commit {
      const c = bot.choose(state, id);
      const me = state.fighters[id];
      if (me.downed) return c;
      if (me.health / me.maxHealth > 0.6) {
        t.fresh++;
        if (c.type === "attack") t.freshAttacks++;
      }
      if (me.health / me.maxHealth > 0.35) return c;
      t.turns++;
      if (c.type === "attack") {
        t.attacks++;
        const target = (getCard(me.hand.attack[c.cardIndex]) as AttackCard).target;
        if (target === "clinch" || target === "takedown" || target === "trip") t.grapples++;
      }
      if (state.phase === "standing") {
        t.standing++;
        let h = me.hex;
        const moves = c.type === "doubleMove" ? c.moves : c.move ? [c.move] : [];
        for (const p of moves) if (isCardMove(p)) h = p.dest;
        if (hexDistance(h, state.fighters[opponentOf(id)].hex) >= 2) t.away++;
      }
      return c;
    },
  };
}

const bots = STYLE_BOTS.map(watched);
for (let i = 0; i < bots.length; i++) {
  for (let j = i + 1; j < bots.length; j++) {
    const [a, b] = [bots[i], bots[j]];
    for (let g = 0; g < games; g++) {
      const flip = g % 2 === 1;
      const s = playBots(flip ? [{ bot: b }, { bot: a }] : [{ bot: a }, { bot: b }], seed + g, 3);
      const aWon = s.winner === "draw" || s.winner === null ? 0.5 : (s.winner === 0) !== flip ? 1 : 0;
      tally[a.name].w += aWon; tally[a.name].n++;
      tally[b.name].w += 1 - aWon; tally[b.name].n++;
    }
  }
}
const pct = (x: number, n: number) => `${n ? ((x / n) * 100).toFixed(0) : "-"}%`.padStart(5);
console.log("Style       win%   attack when fresh   hurt turns  attack  grapple  backs off (standing)");
for (const [name, t] of Object.entries(tally)) {
  console.log(`${name.padEnd(10)} ${pct(t.w, t.n)}   ${pct(t.freshAttacks, t.fresh).padStart(17)}   ${String(t.turns).padStart(10)}  ${pct(t.attacks, t.turns)}  ${pct(t.grapples, t.turns)}    ${pct(t.away, t.standing)}`);
}
