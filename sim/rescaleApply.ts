// EXPERIMENT: the value sets the rescale sims try, applied in memory. Import before anything plays a fight.
import { ATTACKS, DEFENSES, DEFAULT_CONFIG } from "../src/engine";
import { TUNE } from "../src/engine/tune";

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

export const name = process.argv[2] ?? "today";
export const games = Number(process.argv[3] ?? 100);
const v = V[name];
if (!v) throw new Error(`variant? ${Object.keys(V).join(" ")}`);

// ---- apply ----
export const table: Record<string, number> = {};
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
TUNE.hp = v.hp;
export const H = (h: number) => r(h * v.hp);
export const cfg2 = cfg;

