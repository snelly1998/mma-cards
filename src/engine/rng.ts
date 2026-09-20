// Deterministic PRNG (mulberry32) so fights are replayable from a seed.

export function nextRandom(state: number): { value: number; state: number } {
  let s = (state + 0x6d2b79f5) | 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, state: s };
}

export function shuffle<T>(arr: readonly T[], rngState: number): { result: T[]; state: number } {
  const result = arr.slice();
  let state = rngState;
  for (let i = result.length - 1; i > 0; i--) {
    const r = nextRandom(state);
    state = r.state;
    const j = Math.floor(r.value * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return { result, state };
}
