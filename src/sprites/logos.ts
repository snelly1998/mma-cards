// The league logos painted on the middle of the canvas, the ring or the mat: pixel emblems, drawn here as colour grids
// like the flags. The words go on top in the display font (see `floorLogo.ts`), so each emblem leaves room for them.
// All parodies: nothing here is anybody's real trademark.

import { mix } from "./face";

type Px = string | null;

/** The emblems: one per national league, plus the other sports' and the special nights'. */
export type Emblem = "snellator" | "two" | "uhc" | "gloves" | "belt" | "globe" | "medal" | "bjj" | "abcd" | "crown";

/** A drawing surface over a w × h colour grid. */
class Grid {
  readonly g: Px[][];
  constructor(readonly w: number, readonly h: number) {
    this.g = Array.from({ length: h }, () => Array<Px>(w).fill(null));
  }
  set(x: number, y: number, c: Px) {
    if (x >= 0 && x < this.w && y >= 0 && y < this.h) this.g[y][x] = c;
  }
  get(x: number, y: number): Px {
    return x >= 0 && x < this.w && y >= 0 && y < this.h ? this.g[y][x] : null;
  }
  rect(x: number, y: number, w: number, h: number, c: Px) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }
  disc(cx: number, cy: number, r: number, c: Px) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) this.set(x, y, c);
  }
  /** A picture from rows of characters, each looked up in `palette` ('.' and unknown characters left alone). */
  draw(x: number, y: number, rows: string[], palette: Record<string, string>) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => palette[ch] && this.set(x + i, y + j, palette[ch])));
  }
  /** Mirror the left half onto the right. */
  mirror() {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w / 2; x++) this.g[y][this.w - 1 - x] = this.g[y][x];
  }
  /** A dark pixel outline around everything painted, so the emblem holds together on any floor. */
  outline(c: string) {
    const painted = this.g.map((row) => row.map((p) => p !== null));
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (!painted[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => painted[y + dy]?.[x + dx])) this.g[y][x] = c;
  }
}

const INK = "#14161c";
const GOLD = "#e8b83a";
const GOLD_DARK = "#a87a1c";
const WHITE = "#f4f4f4";

/** A hexagon, points left and right, filling the grid; `inset` pixels in from the edge. */
function hexagon(p: Grid, inset: number, c: string) {
  const mid = (p.h - 1) / 2;
  for (let y = inset; y < p.h - inset; y++) {
    const side = inset + Math.round((Math.abs(y - mid) / (p.h / 2)) * p.h * 0.5);
    p.rect(side, y, p.w - 2 * side, 1, c);
  }
}

const PAINTERS: Record<Emblem, () => Grid> = {
  // The UHC: a red hexagon, gold-trimmed, for the Ultimate Hexagonal Championship. The letters go in the middle.
  uhc: () => {
    const p = new Grid(34, 17);
    hexagon(p, 0, INK);
    hexagon(p, 1, GOLD);
    hexagon(p, 2, "#c8102e");
    // A darker band across the bottom, like the shadow under raised letters.
    for (let y = 11; y < 15; y++) for (let x = 0; x < p.w; x++) if (p.get(x, y) === "#c8102e") p.set(x, y, "#9e0c24");
    return p;
  },
  // TWO FC: a black pill with a gold rim and a gold star at each end. "TWO FC" goes inside.
  two: () => {
    const p = new Grid(38, 14);
    p.disc(7, 7, 7, GOLD);
    p.disc(31, 7, 7, GOLD);
    p.rect(7, 0, 24, 14, GOLD);
    p.disc(7, 7, 6, INK);
    p.disc(31, 7, 6, INK);
    p.rect(7, 1, 24, 12, INK);
    p.draw(3, 5, ["..#..", "#####", ".###.", ".#.#."], { "#": GOLD });
    p.draw(30, 5, ["..#..", "#####", ".###.", ".#.#."], { "#": GOLD });
    return p;
  },
  // Snellator: a gator's head side on, jaws wide open, teeth showing. The name goes underneath.
  snellator: () => {
    const p = new Grid(32, 22);
    const D = "#2b6528";
    const G = "#3f8f3a";
    const L = "#7cc35a";
    const MOUTH = "#b3373a";
    // The upper jaw rises from the hinge to the snout; the lower one drops away from it.
    const upper = (x: number) => 10 - (x - 6) * 0.22;
    const lower = (x: number) => 12 + (x - 6) * 0.3;
    for (let x = 3; x < 31; x++) {
      const u = Math.round(upper(x));
      const thick = x < 12 ? 7 : x < 28 ? 4 : 3;
      p.rect(x, u - thick, 1, thick, G);
      p.set(x, u - thick, L);
      const l = Math.round(lower(Math.min(x, 26)));
      if (x <= 27) p.rect(x, l, 1, 3, D);
      // The mouth between, red at the back where it's deep.
      if (x < 27) p.rect(x, u, 1, l - u, x < 9 ? MOUTH : null);
      // Teeth down from the top jaw and up from the bottom one, every other column.
      if (x > 8 && x < 29 && x % 2 === 0) p.set(x, u, "#f4f4f4");
      if (x > 8 && x < 27 && x % 2 === 1) p.set(x, l - 1, "#f4f4f4");
    }
    // The head behind the hinge, the bump of the eye on top, and the nostril at the tip.
    p.rect(1, 4, 6, 12, G);
    p.rect(0, 6, 1, 8, D);
    p.draw(3, 0, ["..LLL..", ".LGGGL.", "LGYKGGL", "LGYYGGL"], { L, G, Y: "#f2d23c", K: "#14161c" });
    p.set(29, Math.round(upper(29)) - 3, D);
    // Scutes along the back of the head.
    for (let x = 9; x < 26; x += 3) p.set(x, Math.round(upper(x)) - (x < 12 ? 7 : 4), D);
    p.outline(INK);
    return p;
  },
  // Boxing: a pair of red gloves, laces up, white cuffs.
  gloves: () => {
    const p = new Grid(26, 15);
    const R = "#c8231e";
    const H = "#ec5a4a";
    const S = "#8e1612";
    p.draw(0, 0, [
      ".....RRRRR..",
      "...RRHHHRRR.",
      "..RHHRRRRRRR",
      "..RHRRRRRRRR",
      ".RRRRRRRRRRR",
      "RRSRRRRRRRRR",
      "RHSRRRRRRRRR",
      "RRSRRRRRRRRS",
      ".RRSRRRRRRSS",
      "..RSSRRRRSS.",
      "...SSSSSSS..",
      "...WWWWWWW..",
      "...WWKWKWW..",
      "...WWWWWWW..",
    ], { R, H, S, W: WHITE, K: "#9a9a9a" });
    p.mirror();
    p.outline(INK);
    return p;
  },
  // A title belt: black leather, gold plate, a jewel in the middle. For the money fights and the superfights.
  belt: () => {
    const p = new Grid(36, 14);
    p.rect(0, 4, 36, 6, INK);
    p.rect(0, 5, 36, 4, "#2a2c33");
    for (let x = 2; x < 36; x += 4) p.set(x, 6, GOLD_DARK);
    p.disc(18, 7, 7, GOLD_DARK);
    p.disc(18, 7, 6, GOLD);
    p.disc(18, 7, 3, GOLD_DARK);
    p.disc(18, 7, 2, "#d0302a");
    p.set(17, 6, "#ff8a7a");
    p.rect(10, 6, 2, 3, GOLD);
    p.rect(24, 6, 2, 3, GOLD);
    return p;
  },
  // The world championships: a globe, sea and land, with lines of longitude.
  globe: () => {
    const p = new Grid(18, 18);
    const B = "#2f6fc4";
    const G = "#4fa04a";
    p.disc(9, 9, 9, INK);
    p.disc(9, 9, 8, B);
    p.draw(2, 3, [
      "...GGG..........",
      "..GGGGG....GG...",
      ".GGGGGG...GGGG..",
      "..GGGG....GGGGG.",
      "...GG.....GGGG..",
      "....GG.....GG...",
      "....GGG.........",
      ".....GG.....GG..",
      ".....G.....GGG..",
      "...........GG...",
    ], { G });
    for (let y = 1; y < 17; y++) for (const x of [9]) if (p.get(x, y) !== INK) p.set(x, y, mix(p.get(x, y)!, WHITE, 0.4));
    for (let x = 1; x < 17; x++) if (p.get(x, 9) !== INK) p.set(x, 9, mix(p.get(x, 9)!, WHITE, 0.4));
    return p;
  },
  // The gold medal match: a gold medal on a ribbon.
  medal: () => {
    const p = new Grid(16, 20);
    p.draw(0, 0, [
      "RRRR........BBBB",
      ".RRRR......BBBB.",
      "..RRRR....BBBB..",
      "...RRRR..BBBB...",
      "....RRRRBBBB....",
      ".....RRBBBB.....",
      "......RBBB......",
    ], { R: "#c8231e", B: "#2f5fb8" });
    p.disc(8, 13, 6.5, GOLD_DARK);
    p.disc(8, 13, 5.5, GOLD);
    p.draw(5, 10, ["...#...", "..###..", "#######", ".#####.", ".##.##.", "##...##"].map((r) => r.slice(0, 7)), { "#": GOLD_DARK });
    p.outline(INK);
    return p;
  },
  // BJJ: a black belt tied in a knot, the red bar on the end.
  bjj: () => {
    const p = new Grid(30, 14);
    const K = "#1a1b20";
    const E = "#3a3c44";
    p.rect(0, 3, 30, 4, K);
    p.rect(0, 4, 30, 1, E);
    p.draw(10, 1, [
      "..KKKKKKKK..",
      ".KKEEEEEEKK.",
      ".KEKKKKKKEK.",
      ".KKKKKKKKKK.",
      ".KKKKKKKKKK.",
      ".KKKKKKKKK..",
      "..KKK..KKK..",
      "..KKK...KKK.",
      ".KKK....KKK.",
      ".KRR.....RRK",
      "KKRR.....RRK",
      "KKK.......KK",
    ], { K, E, R: "#c8231e" });
    p.outline("#f4f4f4");
    return p;
  },
  // The ABCD: a laurel wreath, the letters in the middle.
  abcd: () => {
    const p = new Grid(30, 18);
    const G = "#3f8f3a";
    const L = "#7cc35a";
    for (let a = 0; a < 7; a++) {
      const t = (a / 7) * Math.PI * 0.85 + Math.PI * 0.6;
      const x = Math.round(15 + Math.cos(t) * 13);
      const y = Math.round(9 - Math.sin(t) * 8);
      p.rect(x - 1, y, 2, 2, G);
      p.set(x - 1, y, L);
      p.set(30 - x, y, G);
      p.set(29 - x, y, G);
      p.set(30 - x, y + 1, G);
      p.set(29 - x, y + 1, L);
    }
    p.rect(13, 16, 4, 2, GOLD);
    p.outline(INK);
    return p;
  },
  // The game's own: a crown over a hexagon, for King of the Hexagon.
  crown: () => {
    const p = new Grid(22, 10);
    p.draw(3, 0, [
      "#.......#.......#",
      "##.....###.....##",
      "###...#####...###",
      "####.#######.####",
      "#################",
      "#R##B###R###B##R#",
      "#################",
      "#################",
    ], { "#": GOLD, R: "#d0302a", B: "#2f6fc4" });
    p.outline(INK);
    return p;
  },
};

/** An emblem as a colour grid. */
export function emblemGrid(e: Emblem): Px[][] {
  return PAINTERS[e]().g;
}
