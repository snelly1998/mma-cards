// EXPERIMENT ONLY (rescale sims): how much flat bonuses (perks, training, weight power) scale with a rescaled game.
export const TUNE = { bonus: 1, area: 1, hp: 1 };
/** A flat health/damage bonus at the current scale: never rounds away to 0. */
export function sb(n: number): number {
  if (!n) return 0;
  const v = Math.round(n * TUNE.bonus);
  return v === 0 ? Math.sign(n) : v;
}
/** A flat head/body/legs bonus at the current scale. */
export function sa(n: number): number {
  if (!n) return 0;
  const v = Math.round(n * TUNE.area);
  return v === 0 ? Math.sign(n) : v;
}
