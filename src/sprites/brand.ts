/**
 * Gym branding: the colours a gym puts its fighters in and the logo on the front of their shorts (and on the corner
 * crew's shirts). A brand on a look (see `FaceLook.brand`) dresses the kit in the gym's colours; the gloves stay in the
 * corner's, so you can still tell red from blue.
 */

import { SHORTS_STYLES, TRIM_COLORS, type Grid, type ShortsStyle, type TrimColor } from "./face";

export const GYM_COLORS = {
  crimson: "#c8323c",
  orange: "#e5762a",
  gold: "#d6a21e",
  green: "#2f9e4f",
  teal: "#1d9b98",
  royal: "#2f5fd0",
  navy: "#273a7a",
  purple: "#7a3fc4",
  pink: "#d64f9a",
  brown: "#7a4a2a",
  grey: "#7d838f",
  black: "#2a2a30",
  white: "#e6e6ea",
} as const;
export type GymColor = keyof typeof GYM_COLORS;

/** Logos are 5 × 3, `@` the logo in the trim colour; small enough to sit on the front of the shorts. */
export const GYM_LOGOS = {
  star: ["..@..", "@@@@@", ".@.@."],
  bolt: ["...@@", ".@@@.", "@@..."],
  crown: ["@.@.@", "@@@@@", ".@@@."],
  skull: [".@@@.", "@.@.@", ".@.@."],
  claws: ["@.@.@", ".@.@.", "@.@.@"],
  fist: ["@@@@.", "@@@@@", ".@@@."],
  heart: ["@@.@@", "@@@@@", ".@@@."],
  diamond: ["..@..", ".@@@.", "..@.."],
  chevron: ["@...@", ".@.@.", "..@.."],
  cross: [".@@@.", "@@@@@", ".@@@."],
  flame: ["..@..", ".@@.@", "@@@@@"],
  bars: ["@.@.@", "@.@.@", "@.@.@"],
} as const satisfies Record<string, Grid>;
export type GymLogo = keyof typeof GYM_LOGOS;

export interface GymBrand {
  color: GymColor;
  trim: TrimColor;
  shorts: ShortsStyle;
  logo: GymLogo;
}

/** A brand picked from a hash of the gym's name: gyms from before branding still each get their own look. */
export function defaultBrand(name: string): GymBrand {
  let h = 2166136261;
  for (let k = 0; k < name.length; k++) h = Math.imul(h ^ name.charCodeAt(k), 16777619);
  const pick = <T,>(options: readonly T[], shift: number) => options[((h >>> shift) & 0xff) % options.length];
  const color = pick(Object.keys(GYM_COLORS) as GymColor[], 0);
  // A trim that shows up on the colour: no white on white or black on black.
  const trims = (Object.keys(TRIM_COLORS) as TrimColor[]).filter((t) => !(color === "white" && (t === "white" || t === "silver")) && !(color === "black" && t === "black"));
  return { color, trim: pick(trims, 8), shorts: pick(SHORTS_STYLES.slice(1), 16), logo: pick(Object.keys(GYM_LOGOS) as GymLogo[], 24) };
}

/** Where the logo sits on the torso grid: the front of the shorts, under the waistband, between the legs' tops. */
export const LOGO_AT = { x: 13, y: 39 };
/** And on the corner crew's shirts, over the left of the chest. */
export const SHIRT_LOGO_AT = { x: 9, y: 32 };

/** `g` with `logo`'s pixels laid over the cells at (`at.x`, `at.y`) that `under` lets it cover. */
export function withLogo(g: Grid, logo: GymLogo, at: { x: number; y: number }, under: (c: string) => boolean): Grid {
  const art = GYM_LOGOS[logo];
  return g.map((row, y) => {
    const line = art[y - at.y];
    if (!line) return row;
    return [...row].map((c, x) => (line[x - at.x] === "@" && under(c) ? "@" : c)).join("");
  });
}

/** The logo on a patch of the gym's colour, for showing it off in menus. */
export function badgeGrid(brand: GymBrand): (string | null)[][] {
  const bg = GYM_COLORS[brand.color];
  const fg = TRIM_COLORS[brand.trim];
  const art = GYM_LOGOS[brand.logo];
  return Array.from({ length: 5 }, (_, y) => Array.from({ length: 7 }, (_, x) => (art[y - 1]?.[x - 1] === "@" ? fg : bg)));
}
