// EXPERIMENT: rescale HP, damage, head/body/legs and flat bonuses together, then measure balance, finishes, fight
// length, comebacks, upsets and perks. One variant per process (card variants are cached).
// npx tsx sim/rescale.ts <variant> [games]

import { ATTACKS, DEFENSES, DEFAULT_CONFIG, PERKS, perkedId } from "../src/engine";
import type { DeckList, GameState } from "../src/engine";
import { TUNE } from "../src/engine/tune";
import { computeStats } from "../src/engine/stats";
import { STYLE_BOTS, heuristicBot } from "../src/ai";
import { STYLES } from "../src/career/circuit";
import type { Style } from "../src/career/circuit";
import { playBots } from "../src/match/autoFight";
import type { AutoFighter } from "../src/match/autoFight";

interface Variant {
  hp: number; // multiplier on max health
  area: number; // multiplier on head/body/legs
  dmg: (d: number, id: string) => number;
  counter: (c: number) => number;
  bonus: number; // flat perk/training damage & health bonuses
  card?: (c: (typeof ATTACKS)[number], orig: number) => void; // cost tweaks
}
const pow = (p: number, k: number) => (d: number) => (d <= 0 ? 0 : Math.max(1, Math.round(k * d ** p)));
const V: Record<string, Variant> = {
  today: { hp: 1, area: 1, dmg: (d) => d, counter: (c) => c, bonus: 1 },
  linear: { hp: 10 / 3, area: 10 / 3, dmg: pow(1, 10 / 3), counter: pow(1, 10 / 3), bonus: 10 / 3 },
  hpOnly: { hp: 1.5, area: 1.5, dmg: (d) => d, counter: (c) => c, bonus: 1 },
  wide15: { hp: 10 / 3, area: 10 / 3, dmg: pow(1.5, 20 / 6 ** 1.5), counter: pow(1.5, 20 / 6 ** 1.5), bonus: 10 / 3 },
  wide2: { hp: 10 / 3, area: 10 / 3, dmg: pow(2, 20 / 36), counter: pow(2, 20 / 36), bonus: 10 / 3 },
  // wide15, but the big shots pay for it: +1 stamina and +2 whiff for every 2 points of original damage over 4.
  wide15cost: {
    hp: 10 / 3, area: 10 / 3, dmg: pow(1.5, 20 / 6 ** 1.5), counter: pow(1.5, 20 / 6 ** 1.5), bonus: 10 / 3,
    card: (c, d) => { const x = Math.max(0, Math.floor((d - 4) / 2) + (d > 4 ? 1 : 0)); c.stamina += x; if (c.whiffStamina) c.whiffStamina += 2 * x; },
  },
  // wide15cost with bigger body bars, so one big shot doesn't drop you.
  wide15costBars: {
    hp: 10 / 3, area: 4.5, dmg: pow(1.5, 20 / 6 ** 1.5), counter: pow(1.5, 20 / 6 ** 1.5), bonus: 10 / 3,
    card: (c, d) => { const x = Math.max(0, Math.floor((d - 4) / 2) + (d > 4 ? 1 : 0)); c.stamina += x; if (c.whiffStamina) c.whiffStamina += 2 * x; },
  },
};

const name = process.argv[2] ?? "today";
const games = Number(process.argv[3] ?? 100);
const v = V[name];
if (!v) throw new Error(`variant? ${Object.keys(V).join(" ")}`);

// ---- apply ----
const table: Record<string, number> = {};
for (const c of ATTACKS) {
  const d = c.damage;
  if (d > 0) c.damage = v.dmg(d, c.id);
  v.card?.(c, d);
  table[c.id] = c.damage;
}
for (const c of DEFENSES) if (c.counter > 0) c.counter = v.counter(c.counter);
const cfg = DEFAULT_CONFIG;
const r = (n: number) => Math.round(n);
cfg.maxHealth = r(cfg.maxHealth * v.hp);
cfg.areaHealth = r(cfg.areaHealth * v.area);
cfg.areaKnockdownReset = r(cfg.areaKnockdownReset * v.area);
cfg.areaRoundRegen = r(cfg.areaRoundRegen * v.area);
TUNE.bonus = v.bonus;
TUNE.area = v.area;
const H = (h: number) => r(h * v.hp);

// ---- 1. styles round robin ----
const bots = [...STYLE_BOTS, heuristicBot];
const tot: Record<string, { w: number; n: number }> = {};
for (const b of bots) tot[b.name] = { w: 0, n: 0 };
let n = 0, ko = 0, sub = 0, dec = 0, draw = 0, turns = 0, comeback = 0, cbN = 0, r1finish = 0, bigShare = 0, bigN = 0;
const pairWins: number[] = [];
function damageAfterRound1(s: GameState): [number, number] | null {
  const st = computeStats(s);
  if (st.length < 2) return null;
  return [st[0][0].damage, st[0][1].damage];
}
for (let i = 0; i < bots.length; i++)
  for (let j = i + 1; j < bots.length; j++) {
    let aw = 0;
    for (let g = 0; g < games; g++) {
      const flip = g % 2 === 1;
      const [a, b] = [{ bot: bots[i], health: H(30) }, { bot: bots[j], health: H(30) }];
      const s = playBots(flip ? [b, a] : [a, b], 1 + g, 3);
      const over = s.log.find((e) => e.type === "gameOver");
      n++; turns += s.turn;
      if (over?.type === "gameOver") { if (over.reason === "KO") ko++; else if (over.reason === "submission") sub++; else if (over.reason === "decision") dec++; }
      if (s.winner === "draw") draw++;
      if (s.turn <= s.config.turnsPerRound && s.winner !== "draw") r1finish++;
      const ai = flip ? 1 : 0;
      if (s.winner === "draw") { aw += 0.5; tot[bots[i].name].w += 0.5; tot[bots[j].name].w += 0.5; }
      else if (s.winner === ai) { aw++; tot[bots[i].name].w++; } else tot[bots[j].name].w++;
      tot[bots[i].name].n++; tot[bots[j].name].n++;
      const d1 = damageAfterRound1(s);
      if (d1 && d1[0] !== d1[1] && s.winner !== "draw") { cbN++; if ((d1[0] < d1[1]) === (s.winner === 0)) comeback++; }
      // Share of all damage that came from the single biggest landed hit, per fight.
      let big = 0, all = 0;
      for (const e of s.log) if (e.type === "attackLanded") { big = Math.max(big, e.damage); all += e.damage; }
      if (all) { bigShare += big / all; bigN++; }
    }
    pairWins.push(aw / games);
  }
const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const styleRates = Object.entries(tot).map(([k, t]) => [k, t.w / t.n] as const);
const spread = Math.max(...styleRates.map((x) => x[1])) - Math.min(...styleRates.map((x) => x[1]));
const worstPair = Math.max(...pairWins.map((w) => Math.abs(w - 0.5)));

// ---- 2. favourites: same style, one with a third more health (like rank 1-5 vs the rest) ----
let fav = 0, favN = 0;
for (const b of STYLE_BOTS)
  for (let g = 0; g < games; g++) {
    const flip = g % 2 === 1;
    const big = { bot: b, health: H(40) }, small = { bot: b, health: H(30) };
    const s = playBots(flip ? [small, big] : [big, small], 500 + g, 3);
    favN++;
    if (s.winner === "draw") fav += 0.5; else if (s.winner === (flip ? 1 : 0)) fav++;
  }

// ---- 3. perks: each perk on one side, every style pair ----
const styles = Object.keys(STYLES) as Style[];
function perked(style: Style, perks: string[]): AutoFighter {
  const base = STYLES[style].bot;
  const deck = structuredClone(base.deck!) as DeckList;
  for (const phase of Object.values(deck))
    for (const [kind, pile] of Object.entries(phase))
      (phase as Record<string, Record<string, number>>)[kind] = Object.fromEntries(Object.entries(pile).map(([id, k]) => [perkedId(id, perks), k]));
  return { bot: { ...base, deck }, health: H(40), perks };
}
const perkGames = Math.max(4, Math.round(games / 10));
const perkRates: [string, number][] = [];
for (const p of PERKS) {
  let w = 0, k = 0;
  for (const s of styles) for (const o of styles) for (let g = 0; g < perkGames; g++) {
    const flip = g % 2 === 1;
    const me = perked(s, [p.id]), them = perked(o, []);
    const st = playBots(flip ? [them, me] : [me, them], 7 + g * 31, 3);
    k++;
    if (st.winner === "draw") w += 0.5; else if ((st.winner === 0) !== flip) w++;
  }
  perkRates.push([p.name, w / k]);
}
perkRates.sort((a, b) => b[1] - a[1]);
const perkSpread = perkRates[0][1] - perkRates[perkRates.length - 1][1];

const out = {
  variant: name,
  hp: cfg.maxHealth, area: cfg.areaHealth,
  dmg: ["jab", "cross", "hook", "uppercut", "overhand", "leg_kick", "body_kick", "head_kick", "gnp", "takedown"].map((id) => `${id} ${table[id]}`).join(", "),
  fights: n, avgTurns: +(turns / n).toFixed(1),
  KO: pct(ko / n), sub: pct(sub / n), decision: pct(dec / n), draws: pct(draw / n), round1Finish: pct(r1finish / n),
  comebacks: pct(comeback / cbN), biggestHitShare: pct(bigShare / bigN),
  styles: styleRates.map(([k, x]) => `${k} ${pct(x)}`).join(", "), styleSpread: pct(spread), worstMatchup: pct(0.5 + worstPair),
  favouriteWins: pct(fav / favN),
  perkTop: perkRates.slice(0, 3).map(([k, x]) => `${k} ${pct(x)}`).join(", "),
  perkBottom: perkRates.slice(-3).map(([k, x]) => `${k} ${pct(x)}`).join(", "),
  perkSpread: pct(perkSpread),
};
console.log(JSON.stringify(out));
