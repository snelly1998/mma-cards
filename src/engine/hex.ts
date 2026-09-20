// Axial hex coordinates. Pure math, no game knowledge.

export interface Hex {
  q: number;
  r: number;
}

/** Six neighbour directions in clockwise order, index 0 = "up". */
export const DIRECTIONS: readonly Hex[] = [
  { q: 0, r: -1 },
  { q: 1, r: -1 },
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
];

export function hexKey(h: Hex): string {
  return `${h.q},${h.r}`;
}

export function hexEquals(a: Hex, b: Hex): boolean {
  return a.q === b.q && a.r === b.r;
}

export function hexAdd(a: Hex, b: Hex): Hex {
  return { q: a.q + b.q, r: a.r + b.r };
}

export function hexSub(a: Hex, b: Hex): Hex {
  return { q: a.q - b.q, r: a.r - b.r };
}

export function hexScale(a: Hex, k: number): Hex {
  return { q: a.q * k, r: a.r * k };
}

export function hexDistance(a: Hex, b: Hex): number {
  const d = hexSub(a, b);
  const s = -d.q - d.r;
  return (Math.abs(d.q) + Math.abs(d.r) + Math.abs(s)) / 2;
}

/** Distance from the centre hex (ring index). */
export function hexRing(h: Hex): number {
  return hexDistance(h, { q: 0, r: 0 });
}

export function neighbour(h: Hex, dir: number): Hex {
  return hexAdd(h, DIRECTIONS[((dir % 6) + 6) % 6]);
}

export function neighbours(h: Hex): Hex[] {
  return DIRECTIONS.map((d) => hexAdd(h, d));
}

/** Direction index (0-5) from `from` to an adjacent hex `to`, or -1 if not adjacent. */
export function directionTo(from: Hex, to: Hex): number {
  const d = hexSub(to, from);
  return DIRECTIONS.findIndex((dir) => hexEquals(dir, d));
}

/** All hexes within `radius` of the centre, i.e. the board. */
export function generateBoard(radius: number): Hex[] {
  const out: Hex[] = [];
  for (let q = -radius; q <= radius; q++) {
    for (let r = -radius; r <= radius; r++) {
      if (Math.abs(-q - r) <= radius) out.push({ q, r });
    }
  }
  return out;
}

export function onBoard(h: Hex, radius: number): boolean {
  return hexRing(h) <= radius;
}

/** Pixel centre of a hex for a pointy-top layout. Used by renderers only. */
export function hexToPixel(h: Hex, size: number): { x: number; y: number } {
  const x = size * Math.sqrt(3) * (h.q + h.r / 2);
  const y = size * 1.5 * h.r;
  return { x, y };
}
