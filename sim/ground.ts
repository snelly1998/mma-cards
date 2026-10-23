// The ground game: how often fights hit the mat, how long they stay there, and how they get back up.
// npm run sim:ground [games] [seed]

import { DEFAULT_DECK, createGame, getCard, isCardMove, resolveTurn } from "../src/engine";
import type { GameEvent, MovePlay } from "../src/engine";
import { STYLE_BOTS } from "../src/ai";

const games = Number(process.argv[2] ?? 60);
const seed = Number(process.argv[3] ?? 1);
const bots = STYLE_BOTS;
let fights = 0, turns = 0, groundTurns = 0, spells = 0, spellTurns = 0, mountSpells = 0, groundDamage = 0, damage = 0;
let bottomTurns = 0, getups = 0, getupsUp = 0, blockGetupUp = 0;
const ends: Record<string, number> = {};
const topSpells: Record<string, { spells: number; mount: number; turns: number }> = {};

for (let i = 0; i < bots.length; i++) {
  for (let j = 0; j < bots.length; j++) {
    if (i === j) continue;
    const pair = [bots[i], bots[j]];
    for (let g = 0; g < games; g++) {
      let s = createGame({ seed: seed + 1000 * i + 100 * j + g, names: [pair[0].name, pair[1].name], config: { rounds: 3 }, decks: [pair[0].deck ?? DEFAULT_DECK, pair[1].deck ?? DEFAULT_DECK] });
      let spell: { top: number; turns: number; mount: boolean } | null = null;
      fights++;
      while (s.winner === null) {
        const commits = [pair[0].choose(s, 0), pair[1].choose(s, 1)] as const;
        const was = { phase: s.phase, top: s.top, logAt: s.log.length };
        let triedUp = false;
        if (was.phase === "ground" && was.top !== null) {
          const bottom = 1 - was.top;
          bottomTurns++;
          if (s.fighters[was.top].guard === "getup") blockGetupUp++;
          const c = commits[bottom];
          const moves: MovePlay[] = c.type === "doubleMove" ? c.moves : c.type === "moveDefend" ? [c.move] : c.move ? [c.move] : [];
          triedUp = moves.some((m) => isCardMove(m) && getCard(s.fighters[bottom].hand.movement[m.cardIndex]).id === "getup");
          if (triedUp) getups++;
        }
        s = resolveTurn(s, [commits[0], commits[1]]);
        const ev: GameEvent[] = s.log.slice(was.logAt);
        turns++;
        if (was.phase === "ground") groundTurns++;
        if (triedUp && s.phase === "standing") getupsUp++;
        for (const e of ev) if (e.type === "attackLanded" || e.type === "attackBlocked") { damage += e.damage; if (was.phase === "ground") groundDamage += e.damage; }
        if (s.phase === "ground" && !spell) {
          spell = { top: s.top!, turns: 0, mount: false };
          spells++;
          (topSpells[pair[s.top!].name] ??= { spells: 0, mount: 0, turns: 0 }).spells++;
        }
        if (spell && s.phase === "ground" && s.winner === null) { spell.turns++; if (s.mount) spell.mount = true; }
        if (spell && (s.phase !== "ground" || s.winner !== null)) {
          const over = ev.find((e) => e.type === "gameOver");
          const change = ev.find((e) => e.type === "phaseChange");
          const why = over?.type === "gameOver" ? over.reason : change?.type === "phaseChange" ? change.reason : "?";
          ends[why] = (ends[why] ?? 0) + 1;
          spellTurns += spell.turns;
          const t = topSpells[pair[spell.top].name];
          t.turns += spell.turns;
          if (spell.mount) { mountSpells++; t.mount++; }
          spell = null;
        }
      }
    }
  }
}

const pct = (a: number, b: number) => `${((a / b) * 100).toFixed(0)}%`;
console.log(`${fights} fights`);
console.log(`  turns on the ground   ${pct(groundTurns, turns)}`);
console.log(`  trips to the ground   ${(spells / fights).toFixed(2)} a fight, ${(spellTurns / spells).toFixed(1)} turns each`);
console.log(`  reach mount           ${pct(mountSpells, spells)} of trips`);
console.log(`  damage on the ground  ${pct(groundDamage, damage)}`);
console.log(`  getups                tried ${pct(getups, bottomTurns)} of turns on the bottom, ${pct(getupsUp, getups)} work; Block Getup up ${pct(blockGetupUp, bottomTurns)}`);
console.log(`  how trips end         ${Object.entries(ends).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${pct(n, spells)}`).join(", ")}`);
console.log("  on top, by style:");
for (const [name, t] of Object.entries(topSpells)) console.log(`    ${name.padEnd(10)} ${String(t.spells).padStart(4)} trips, ${(t.turns / t.spells).toFixed(1)} turns, mount ${pct(t.mount, t.spells)}`);
