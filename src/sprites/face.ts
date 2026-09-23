/**
 * Pixel-art fighter faces, drawn as character grids and composed from layers:
 * head (skin) → tattoo → features → hair. Each character is a palette key; "." is transparent.
 *
 *   o outline   S skin   s skin shadow   h skin highlight
 *   w white     k black  m mouth         r tongue
 *   H hair      d hair shadow            t tattoo ink
 *
 * Pure data + compose (no DOM), so it works in React and in node scripts alike.
 */

import { nextRandom } from "../engine/rng";

export const FACE_SIZE = 32;

type Grid = readonly string[];

export const SKIN_TONES = {
  pale: { S: "#f6d7c3", s: "#e0b39b", h: "#fff0e6" },
  light: { S: "#eec39a", s: "#d29d74", h: "#f9dcc0" },
  tan: { S: "#d9a066", s: "#b57b48", h: "#ebbb88" },
  brown: { S: "#9c6644", s: "#7a4c30", h: "#b58060" },
  dark: { S: "#5e3b26", s: "#452a1a", h: "#77503a" },
  green: { S: "#8fc15a", s: "#6a9a3c", h: "#b3dc84" },
} as const;

export const HAIR_COLORS = {
  black: { H: "#2a2a2e", d: "#161618" },
  brown: { H: "#6b4423", d: "#4a2e17" },
  blonde: { H: "#e6c65c", d: "#b8963a" },
  ginger: { H: "#c4562c", d: "#8f3a1c" },
  bleached: { H: "#eeeeee", d: "#bcbcbc" },
  blue: { H: "#3f74e0", d: "#2a4fa3" },
} as const;

const FIXED = { o: "#2b1a12", w: "#ffffff", k: "#111111", m: "#5a1a1a", r: "#d9534f", t: "#2f4f7f" };

export type SkinTone = keyof typeof SKIN_TONES;
export type HairColor = keyof typeof HAIR_COLORS;
export type HairStyle = keyof typeof HAIR;
export type Tattoo = keyof typeof TATTOOS;
export type FaceLook = { skin: SkinTone; hair: HairStyle; hairColor: HairColor; tattoo: Tattoo };

/** Rows not listed are blank; `at` is the row the first string sits on. */
function rows(at: number, ...lines: string[]): Grid {
  const out = Array<string>(FACE_SIZE).fill(".".repeat(FACE_SIZE));
  lines.forEach((l, i) => (out[at + i] = l.padEnd(FACE_SIZE, ".")));
  return out;
}

const HEAD: Grid = rows(4,
  "...........oooooooooo",
  ".........ooSSSSSSSSSSoo",
  "........oSSSSSSSSSSSSSSo",
  ".......oSSSSSSSSSSSSSSSSo",
  "......oSSSSSSSSSSSSSSSSSSo",
  "......oSSSSSSSSSSSSSSSSSSo",
  "......oSSSSSSSSSSSSSSSSSSo",
  "......oSSSSSSSSSSSSSSSSSSo",
  "....oooSSSSSSSSSSSSSSSSSSooo",
  "...oSsSSSSSSSSSSSSSSSSSSSsSo",
  "...oSsSSSSSSSSSSSSSSSSSSSsSo",
  "...oSsSSSSSSSSSSSSSSSSSSSsSo",
  "....ooSSSSSSSSSSSSSSSSSSSSoo",
  "......oSSSSSSSSSSSSSSSSSSo",
  "......oSSSSSSSSSSSSSSSSSSo",
  "......oSSSSSSSSSSSSSSSSSSo",
  "......oSSSSSSSSSSSSSSSSSSo",
  "......oSSSSSSSSSSSSSSSSSSo",
  "......oSSSSSSSSSSSSSSSSSSo",
  ".......oSSSSSSSSSSSSSSSSo",
  "........oSSSSSSSSSSSSSSo",
  ".........ooSSSSSSSSSSoo",
  "...........osssssssso",
  "...........osSSSSSSso",
  "..........osSSSSSSSSso",
  ".......oooSSSSSSSSSSSSooo",
  ".....ooSSSSSSSSSSSSSSSSSSoo",
  "....oSSSSSSSSSSSSSSSSSSSSSSo",
);

/** Goofy on purpose: mismatched eyes, one brow up, big nose, gap-toothed grin. */
const FEATURES: Grid = rows(10,
  ".........oooo",
  ".................oooo",
  "........owwwwo",
  "........owwkwo...owwwo",
  "........owwkko...owkwo",
  "........owwwwo.s..ooo",
  ".........oooo.s",
  "............ohSSso",
  ".............okSko",
  "..............ooo",
  "",
  ".........o............o",
  "..........owwwwkwwwwwo",
  "...........ommmrrmmmo",
  "............oooooooo",
);

export const HAIR = {
  bald: rows(6, "..........hh", ".........hh"),
  buzz: rows(5,
    ".........oodHdHdHdHdHoo",
    "........odHdHdHdHdHdHdHo",
    ".......odHdHdHdHdHdHdHdHo",
    "......odH..............Hdo",
    "......od................do",
  ),
  mohawk: rows(0,
    "..............oooo",
    ".............oHHHdo",
    ".............oHHdHo",
    ".............oHdHHo",
    "............ooHHdHoo",
    ".............oHdHHo",
    ".............oHHdHo",
    "..............oHHo",
    "...............dd",
  ),
  manBun: rows(0,
    "..............oooo",
    ".............oHHdHo",
    ".............oHdHHo",
    "..............oooo",
    "...........oHHHHHHHHo",
    ".........oHHHdHHHHdHHHo",
    "........oHHdHHHHHHHHdHHo",
    ".......oHdHHHHHHHHHHHHdHo",
    "......oHHddddddddddddddHHo",
    "......oHd..............dHo",
    "......od................do",
  ),
  afro: rows(0,
    "..........oooooooooooo",
    "........ooHHHHHHHHHHHHoo",
    "......ooHHHdHHHHHHdHHHHHoo",
    ".....oHHdHHHHHHdHHHHHHdHHHo",
    "....oHHHHHHdHHHHHHHdHHHHHHHo",
    "...oHHdHHHHHHHHHHHHHHHHHdHHHo",
    "...oHHHHHdHHHHHHHHHHHHdHHHHHo",
    "..oHHdHHHHHHHHHHHHHHHHHHHdHHHo",
    "..oHHHHHHHHHHHHHHHHHHHHHHHHHHo",
    "..oHHHHHdddddddddddddddHHHHHo",
    "..oHHHHHd..............dHHHHHo",
    "...oHHHd................dHHHo",
    "....oHdo................odHo",
  ),
} satisfies Record<string, Grid>;

export const TATTOOS = {
  none: rows(0),
  teardrop: rows(16, "....................t", "...................tt", "...................tt"),
  tribal: rows(18, "........tt.tt", ".........tt.tt", "..........t..t"),
  neck: rows(27, ".............t..t", "..............tt", ".............t..t"),
} satisfies Record<string, Grid>;

/** Skin pixels on the right edge of the head (next to outline or empty) get shaded. */
function autoShade(g: Grid): Grid {
  return g.map((row, y) =>
    [...row].map((c, x) => (c === "S" && (row[x + 1] === "o" || row[x + 1] === ".") && y < 26 ? "s" : c)).join(""),
  );
}

const SHADED_HEAD = autoShade(HEAD);

/** A FACE_SIZE × FACE_SIZE grid of CSS colours (null = transparent). */
export function composeFace(look: FaceLook): (string | null)[][] {
  const palette: Record<string, string> = { ...FIXED, ...SKIN_TONES[look.skin], ...HAIR_COLORS[look.hairColor] };
  const layers = [SHADED_HEAD, TATTOOS[look.tattoo], FEATURES, HAIR[look.hair]];
  const out: (string | null)[][] = Array.from({ length: FACE_SIZE }, () => Array(FACE_SIZE).fill(null));
  for (const layer of layers)
    layer.forEach((row, y) => [...row].forEach((c, x) => c !== "." && (out[y][x] = palette[c])));
  return out;
}

/** A random look from `rngState`; returns the advanced state so a second fighter can be drawn from the same stream. */
export function randomLook(rngState: number): { look: FaceLook; state: number } {
  let state = rngState;
  const pick = <T extends string>(options: Record<T, unknown>): T => {
    const keys = Object.keys(options) as T[];
    const r = nextRandom(state);
    state = r.state;
    return keys[Math.floor(r.value * keys.length)];
  };
  const look = { skin: pick(SKIN_TONES), hair: pick(HAIR), hairColor: pick(HAIR_COLORS), tattoo: pick(TATTOOS) };
  return { look, state };
}
