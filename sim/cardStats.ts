// Card-system diagnostics: what fighters hold, what they can afford, what they play, and how it goes.
import { getCard, cardUsable, resolveTurn, createGame, DEFAULT_DECK, DEFAULT_CONFIG } from "../src/engine";
import type { AttackCard, DefenseCard, FighterId, GameState, Commit } from "../src/engine";
import { drawUpTo } from "../src/engine/deck";
import { DEFENSES, ATTACKS } from "../src/engine/cards";
import { STYLE_BOTS, heuristicBot } from "../src/ai";
import type { Bot } from "../src/ai";

const games = Number(process.argv[2] ?? 300);
const cfgOverride = process.argv[3] ? JSON.parse(process.argv[3]) : {};

const c = { decisions: 0, attack: 0, combo: 0, moveDefend: 0, doubleMove: 0, rests: 0, noAffordAtk: 0, noUsableAtk: 0, noAffordDef: 0, atkHeldDead: 0, lowStam: 0, stamSum: 0 };
const byPhase: Record<string, typeof c> = {};
const card: Record<string, { held: number; heldUnaffordable: number; played: number; landed: number; blocked: number; whiff: number; parried: number; cancelled: number; dmg: number }> = {};
const C = (id: string) => (card[id] ??= { held: 0, heldUnaffordable: 0, played: 0, landed: 0, blocked: 0, whiff: 0, parried: 0, cancelled: 0, dmg: 0 });
let guardsSet = 0, guardsThatStopped = 0, timedCounters = 0, turns = 0, ko = 0, dec = 0, sub = 0;

function record(s: GameState, id: FighterId, commit: Commit) {
  const me = s.fighters[id];
  const p = (byPhase[s.phase] ??= { ...c, decisions: 0, attack: 0, combo: 0, moveDefend: 0, doubleMove: 0, rests: 0, noAffordAtk: 0, noUsableAtk: 0, noAffordDef: 0, atkHeldDead: 0, lowStam: 0, stamSum: 0 });
  for (const t of [c, p]) {
    t.decisions++; t.stamSum += me.stamina;
    if (me.stamina <= 4) t.lowStam++;
    const atks = me.hand.attack.map(getCard) as AttackCard[];
    const usable = atks.filter((a) => cardUsable(s, id, a));
    const afford = usable.filter((a) => a.stamina <= me.stamina);
    if (!usable.length) t.noUsableAtk++;
    if (!afford.length) t.noAffordAtk++;
    const defs = (me.hand.defense.map(getCard) as DefenseCard[]).filter((d) => cardUsable(s, id, d) && d.stamina <= me.stamina);
    if (!defs.length) t.noAffordDef++;
    t[commit.type]++;
    if (commit.type === "attack" && commit.followUp) t.combo++;
    const mvs = commit.type === "attack" ? (commit.move ? [commit.move] : []) : commit.type === "moveDefend" ? [commit.move] : commit.moves;
    t.rests += mvs.filter((m) => "rest" in m).length;
  }
  if (!me.downed) for (const a of me.hand.attack) { C(a).held++; if (getCard(a).stamina > me.stamina) C(a).heldUnaffordable++; }
  if (commit.type === "attack") { C(me.hand.attack[commit.cardIndex]).played++; if (commit.followUp) C(me.hand.attack[commit.followUp.cardIndex]).played++; }
  if (commit.type === "moveDefend") C(me.hand.defense[commit.defenseIndex]).played++;
}

const MODE = process.env.MODE ?? "";
if (MODE.includes("def1")) for (const d of DEFENSES) d.stamina = Math.max(1, d.stamina - 1);
if (MODE.includes("slow")) for (const a of ATTACKS) if (["head_kick", "body_kick", "uppercut"].includes(a.id)) a.speed += 1;
// Probe: drop one attack card you can't use or afford back into the discard and draw a replacement.
function cycle(s: GameState) {
  for (const me of s.fighters) {
    const i = me.hand.attack.findIndex((a) => !cardUsable(s, me.id, getCard(a)) || getCard(a).stamina > me.stamina);
    if (i < 0) continue;
    const [cardId] = me.hand.attack.splice(i, 1);
    const pile = me.piles[s.phase].attack;
    const d = drawUpTo(me.hand.attack, pile, s.config.handSize.attack, s.rngState);
    pile.discard.push(cardId);
    me.hand.attack = d.hand; me.piles[s.phase].attack = d.pile; s.rngState = d.rngState;
  }
}
const pairs: [Bot, Bot][] = [];
for (const a of [...STYLE_BOTS, heuristicBot]) for (const b of [...STYLE_BOTS, heuristicBot]) pairs.push([a, b]);
for (let g = 0; g < games; g++) {
  const [a, b] = pairs[g % pairs.length];
  let s = createGame({ seed: 1000 + g, config: { rounds: 3, ...cfgOverride }, decks: [a.deck ?? DEFAULT_DECK, b.deck ?? DEFAULT_DECK] });
  while (s.winner === null) {
    const commits: [Commit, Commit] = [a.choose(s, 0), b.choose(s, 1)];
    record(s, 0, commits[0]); record(s, 1, commits[1]);
    s = resolveTurn(s, commits); turns++;
    if (MODE.includes("cycle") && s.winner === null) cycle(s);
  }
  for (const e of s.log) {
    if (e.type === "attackLanded") { C(e.card).landed++; C(e.card).dmg += e.damage; }
    if (e.type === "attackBlocked") { C(e.card).blocked++; guardsThatStopped++; }
    if (e.type === "attackWhiff") C(e.card).whiff++;
    if (e.type === "attackParried") { C(e.card).parried++; timedCounters++; }
    if (e.type === "attackCancelled") C(e.card).cancelled++;
    if (e.type === "guardSet") guardsSet++;
    if (e.type === "gameOver") { if (e.reason === "KO") ko++; else if (e.reason === "decision") dec++; else sub++; }
  }
}
const pct = (n: number, d: number) => `${((100 * n) / Math.max(1, d)).toFixed(0)}%`;
const show = (name: string, t: typeof c) => console.log(`${name.padEnd(9)} dec ${String(t.decisions).padStart(6)}  atk ${pct(t.attack, t.decisions)} (combo ${pct(t.combo, t.decisions)})  move+def ${pct(t.moveDefend, t.decisions)}  2move ${pct(t.doubleMove, t.decisions)}  rests/dec ${(t.rests / t.decisions).toFixed(2)}  avgStam ${(t.stamSum / t.decisions).toFixed(1)}  stam<=4 ${pct(t.lowStam, t.decisions)}  noAffordAtk ${pct(t.noAffordAtk, t.decisions)}  noUsableAtk ${pct(t.noUsableAtk, t.decisions)}  noAffordDef ${pct(t.noAffordDef, t.decisions)}`);
console.log(`games ${games}  turns/game ${(turns / games).toFixed(1)}  KO ${pct(ko, games)} sub ${pct(sub, games)} dec ${pct(dec, games)}  guards set/game ${(guardsSet / games).toFixed(1)}  passive blocks/game ${(guardsThatStopped / games).toFixed(1)}  timed counters/game ${(timedCounters / games).toFixed(1)}`);
show("all", c);
for (const [ph, t] of Object.entries(byPhase)) show(ph, t);
console.log("\ncard            held  play/held  unaffordable-held  land  block  whiff  parried  cancel  dmg/play");
for (const [id, k] of Object.entries(card).sort((x, y) => y[1].held - x[1].held)) {
  const r = k.played; if (!k.held && !r) continue;
  const isAtk = getCard(id).kind === "attack";
  console.log(`${id.padEnd(16)}${String(k.held).padStart(6)}  ${pct(r, k.held).padStart(6)}   ${isAtk ? pct(k.heldUnaffordable, k.held).padStart(6) : "      "}   ${isAtk ? [k.landed, k.blocked, k.whiff, k.parried, k.cancelled].map((x) => pct(x, r).padStart(5)).join("  ") : ""}  ${isAtk ? (k.dmg / Math.max(1, r)).toFixed(1) : ""}`);
}
