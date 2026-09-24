// Pixel-art flags, painted pixel by pixel so they look the same everywhere (flag emoji show up as bare letters on
// Windows). Each is FLAG_W × FLAG_H: simplified to what reads at that size, like everything else in the game.
// `capeGrid` turns one into a cape for draping over a fighter's shoulders.

import { mix } from "./face";

export const FLAG_W = 18;
export const FLAG_H = 12;

type Px = string | null;
type Painter = (p: Canvas) => void;

/** A little drawing surface over a colour grid. */
class Canvas {
  readonly g: Px[][] = Array.from({ length: FLAG_H }, () => Array<Px>(FLAG_W).fill(null));
  set(x: number, y: number, c: string) {
    if (x >= 0 && x < FLAG_W && y >= 0 && y < FLAG_H) this.g[y][x] = c;
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }
  /** Equal stripes top to bottom, sized by `weights` (all 1 when unset). */
  hStripes(colors: string[], weights = colors.map(() => 1)) {
    const total = weights.reduce((a, b) => a + b, 0);
    let y = 0;
    colors.forEach((c, i) => {
      const h = Math.round(((weights.slice(0, i + 1).reduce((a, b) => a + b, 0)) / total) * FLAG_H) - y;
      this.rect(0, y, FLAG_W, h, c);
      y += h;
    });
  }
  vStripes(colors: string[], weights = colors.map(() => 1)) {
    const total = weights.reduce((a, b) => a + b, 0);
    let x = 0;
    colors.forEach((c, i) => {
      const w = Math.round(((weights.slice(0, i + 1).reduce((a, b) => a + b, 0)) / total) * FLAG_W) - x;
      this.rect(x, 0, w, FLAG_H, c);
      x += w;
    });
  }
  /** A small picture: '#' pixels in `c`, anything else left alone. */
  shape(x: number, y: number, rows: string[], c: string) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => ch === "#" && this.set(x + i, y + j, c)));
  }
  disc(cx: number, cy: number, r: number, c: string, keep: (x: number, y: number) => boolean = () => true) {
    for (let y = 0; y < FLAG_H; y++)
      for (let x = 0; x < FLAG_W; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r && keep(x, y)) this.set(x, y, c);
  }
}

const RED = "#d52b1e";
const WHITE = "#f4f4f4";
const NAVY = "#012169";

/** The Union Jack, squeezed into a w × h canton (Australia, New Zealand). */
function unionJack(p: Canvas, w: number, h: number) {
  p.rect(0, 0, w, h, NAVY);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = (x + 0.5) / w - (y + 0.5) / h;
      const e = (x + 0.5) / w + (y + 0.5) / h - 1;
      if (Math.abs(d) < 0.13 || Math.abs(e) < 0.13) p.set(x, y, WHITE);
    }
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  p.rect(cx - 1, 0, 3, h, WHITE);
  p.rect(0, cy - 1, w, 2, WHITE);
  p.rect(cx, 0, 1, h, RED);
  p.rect(0, cy - 1, w, 1, RED);
}

/** A five-pointed star, three pixels across. */
const STAR = [".#.", "###", ".#."];

const FLAGS: Record<string, Painter> = {
  Australia: (p) => {
    p.rect(0, 0, FLAG_W, FLAG_H, NAVY);
    unionJack(p, 9, 6);
    p.shape(3, 8, STAR, WHITE);
    for (const [x, y] of [[13, 2], [11, 5], [15, 5], [13, 9], [14, 7]]) p.set(x, y, WHITE);
  },
  Brazil: (p) => {
    p.rect(0, 0, FLAG_W, FLAG_H, "#009c3b");
    for (let y = 1; y < FLAG_H - 1; y++) {
      const half = Math.round(7.5 * (1 - Math.abs(y + 0.5 - FLAG_H / 2) / (FLAG_H / 2 - 1)));
      p.rect(9 - half, y, 2 * half, 1, "#ffdf00");
    }
    p.disc(9, 6, 3, "#002776");
    p.rect(6, 6, 6, 1, WHITE);
  },
  Canada: (p) => {
    p.vStripes([RED, WHITE, RED], [1, 2, 1]);
    p.shape(6, 2, ["...#...", ".#.#.#.", "#######", ".#####.", "..###..", "...#..."], RED);
    p.set(9, 9, RED);
  },
  China: (p) => {
    p.rect(0, 0, FLAG_W, FLAG_H, "#de2910");
    p.shape(2, 2, STAR, "#ffde00");
    for (const [x, y] of [[6, 1], [7, 3], [7, 5], [6, 6]]) p.set(x, y, "#ffde00");
  },
  England: (p) => {
    p.rect(0, 0, FLAG_W, FLAG_H, WHITE);
    p.rect(8, 0, 2, FLAG_H, "#ce1124");
    p.rect(0, 5, FLAG_W, 2, "#ce1124");
  },
  France: (p) => p.vStripes(["#0055a4", WHITE, "#ef4135"]),
  Georgia: (p) => {
    p.rect(0, 0, FLAG_W, FLAG_H, WHITE);
    p.rect(8, 0, 2, FLAG_H, "#ff0000");
    p.rect(0, 5, FLAG_W, 2, "#ff0000");
    for (const [x, y] of [[3, 2], [13, 2], [3, 8], [13, 8]]) p.shape(x, y, STAR, "#ff0000");
  },
  Ireland: (p) => p.vStripes(["#169b62", WHITE, "#ff883e"]),
  Japan: (p) => {
    p.rect(0, 0, FLAG_W, FLAG_H, WHITE);
    p.disc(9, 6, 3.6, "#bc002d");
  },
  Mexico: (p) => {
    p.vStripes(["#006847", WHITE, "#ce1126"]);
    p.shape(7, 4, [".##.", "####", ".##."], "#8b5a2b");
    p.shape(7, 7, ["#..#", ".##."], "#006847");
  },
  Netherlands: (p) => p.hStripes(["#ae1c28", WHITE, "#21468b"]),
  "New Zealand": (p) => {
    p.rect(0, 0, FLAG_W, FLAG_H, NAVY);
    unionJack(p, 9, 6);
    for (const [x, y] of [[13, 2], [11, 5], [15, 4], [13, 9]]) {
      p.shape(x - 1, y - 1, STAR, WHITE);
      p.set(x, y, "#cc142b");
    }
  },
  Nigeria: (p) => p.vStripes(["#008751", WHITE, "#008751"]),
  Philippines: (p) => {
    p.hStripes(["#0038a8", "#ce1126"]);
    for (let x = 0; x < 9; x++) {
      const reach = Math.round((x * FLAG_H) / 2 / 9);
      p.rect(x, reach, 1, FLAG_H - 2 * reach, WHITE);
    }
    p.shape(1, 5, STAR, "#fcd116");
  },
  Poland: (p) => p.hStripes([WHITE, "#dc143c"]),
  Russia: (p) => p.hStripes([WHITE, "#0039a6", "#d52b1e"]),
  Scotland: (p) => {
    p.rect(0, 0, FLAG_W, FLAG_H, "#005eb8");
    for (let y = 0; y < FLAG_H; y++)
      for (let x = 0; x < FLAG_W; x++) {
        const d = (x + 0.5) / FLAG_W - (y + 0.5) / FLAG_H;
        const e = (x + 0.5) / FLAG_W + (y + 0.5) / FLAG_H - 1;
        if (Math.abs(d) < 0.09 || Math.abs(e) < 0.09) p.set(x, y, WHITE);
      }
  },
  "South Korea": (p) => {
    p.rect(0, 0, FLAG_W, FLAG_H, WHITE);
    p.disc(9, 6, 3.2, "#cd2e3a", (_, y) => y < 6);
    p.disc(9, 6, 3.2, "#0047a0", (_, y) => y >= 6);
    const bars = ["###", "...", "###", "...", "###"];
    for (const [x, y] of [[2, 1], [13, 1], [2, 6], [13, 6]]) p.shape(x, y, bars, "#111111");
  },
  Sweden: (p) => {
    p.rect(0, 0, FLAG_W, FLAG_H, "#006aa7");
    p.rect(5, 0, 2, FLAG_H, "#fecc00");
    p.rect(0, 5, FLAG_W, 2, "#fecc00");
  },
  Thailand: (p) => p.hStripes(["#a51931", WHITE, "#2d2a4a", WHITE, "#a51931"], [1, 1, 2, 1, 1]),
  "United States": (p) => {
    for (let y = 0; y < FLAG_H; y++) p.rect(0, y, FLAG_W, 1, y % 2 ? WHITE : "#b22234");
    p.rect(0, 0, 8, 6, "#3c3b6e");
    for (let y = 1; y < 6; y += 2) for (let x = 1; x < 8; x += 2) p.set(x + ((y >> 1) % 2), y, WHITE);
  },
  Wales: (p) => {
    p.hStripes([WHITE, "#00b140"]);
    p.shape(4, 2, [
      "........##",
      ".......###",
      "##..######",
      ".#######..",
      "..######..",
      "..#######.",
      ".##.#..##.",
      "##..#...#.",
    ], "#d30731");
  },
};

/** A country's flag as a colour grid, or null for one we don't have. */
export function flagGrid(country: string): Px[][] | null {
  const painter = FLAGS[country];
  if (!painter) return null;
  const p = new Canvas();
  painter(p);
  return p.g;
}

/**
 * The cape: the flag held spread out behind a fighter, from across the shoulders out to the hands (so it widens as it
 * falls), folded, and ragged at the hem.
 */
export const CAPE_W = 40;
export const CAPE_H = 22;
/** How far in the top edge sits either side: the width of the shoulders it's pulled across. */
const CAPE_TOP_INSET = 10;
export function capeGrid(country: string): Px[][] | null {
  const flag = flagGrid(country);
  if (!flag) return null;
  return Array.from({ length: CAPE_H }, (_, y) =>
    Array.from({ length: CAPE_W }, (_, x): Px => {
      // Pulled across the shoulders at the top, spreading out to the hands.
      const inset = Math.max(0, CAPE_TOP_INSET - y);
      if (x < inset || x >= CAPE_W - inset) return null;
      // The hem swings a pixel up and down between the folds.
      if (y === CAPE_H - 1 && Math.floor(x / 3) % 2) return null;
      const c = flag[Math.min(FLAG_H - 1, Math.floor((y * FLAG_H) / CAPE_H))][Math.min(FLAG_W - 1, Math.floor((x * FLAG_W) / CAPE_W))];
      if (!c) return null;
      // Folds: every few columns sits in shadow; the edges fall away darker still.
      const shade = (x % 5 === 4 ? 0.22 : 0) + (x === inset || x === CAPE_W - inset - 1 ? 0.18 : 0);
      return shade ? mix(c, "#000000", shade) : c;
    }),
  );
}
