/**
 * Pixel-art fighter faces, drawn as character grids and composed from layers:
 * head (skin) → tattoo → features → hair. Each character is a palette key; "." is transparent.
 *
 *   o outline   S skin   s skin shadow   h skin highlight
 *   w white     k black  m mouth         r tongue
 *   H hair      d hair shadow            t tattoo ink
 *   b bruise    B deep bruise    y swelling    x blood   (bruises and swelling are tinted from the skin tone)
 *   Y gold bead      z scar tissue (tinted from the skin tone)
 *
 * Pure data + compose (no DOM), so it works in React and in node scripts alike.
 */

import { nextRandom } from "../engine/rng";
import type { GymBrand } from "./brand";

export const FACE_SIZE = 32;

export type Grid = readonly string[];

export const SKIN_TONES = {
  pale: { S: "#f6d7c3", s: "#e0b39b", h: "#fff0e6" },
  light: { S: "#eec39a", s: "#d29d74", h: "#f9dcc0" },
  olive: { S: "#c9a07a", s: "#a67f5a", h: "#dcb895" },
  tan: { S: "#d9a066", s: "#b57b48", h: "#ebbb88" },
  brown: { S: "#9c6644", s: "#7a4c30", h: "#b58060" },
  dark: { S: "#5e3b26", s: "#452a1a", h: "#77503a" },
  deep: { S: "#3f2618", s: "#2c1a10", h: "#5a3a28" },
} as const;

export const HAIR_COLORS = {
  black: { H: "#2a2a2e", d: "#161618" },
  brown: { H: "#6b4423", d: "#4a2e17" },
  blonde: { H: "#e6c65c", d: "#b8963a" },
  ginger: { H: "#c4562c", d: "#8f3a1c" },
  bleached: { H: "#eeeeee", d: "#bcbcbc" },
  blue: { H: "#3f74e0", d: "#2a4fa3" },
  grey: { H: "#9a9ca3", d: "#6e7077" },
  pink: { H: "#f06ba8", d: "#b8467c" },
  green: { H: "#4cc265", d: "#2f8a44" },
} as const;

const FIXED = { o: "#2b1a12", w: "#ffffff", k: "#111111", m: "#5a1a1a", r: "#d9534f", t: "#2f4f7f", x: "#c62828", Y: "#e0b43a" };

/** `a` moved `amount` of the way toward `b` (both #rrggbb). */
export function mix(a: string, b: string, amount: number): string {
  const ch = (c: string, i: number) => parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16);
  return "#" + [0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * amount).toString(16).padStart(2, "0")).join("");
}

export type SkinTone = keyof typeof SKIN_TONES;
export type HairColor = keyof typeof HAIR_COLORS;
export type HairStyle = keyof typeof HAIR;
export type Tattoo = keyof typeof TATTOOS;
export type FacialHair = keyof typeof FACIAL_HAIR;
export type Scar = keyof typeof SCARS;
export type FaceLook = {
  skin: SkinTone;
  hair: HairStyle;
  hairColor: HairColor;
  tattoo: Tattoo;
  /** In the hair colour; clean-shaven when unset. */
  facialHair?: FacialHair;
  /** None when unset. */
  scar?: Scar;
  /** Scars a career gave them, on top of the one they picked: they don't come off. */
  earned?: Scar[];
  /** How grey their hair has gone with age, 0 to 1 (unset: none). */
  grey?: number;
  /** What they wear to walk out, and how they stand for it (see body.ts); unset, picked from the rest of the look. */
  gear?: WalkoutGear;
  walkPose?: WalkPose;
  /** Height in inches and weight in pounds; anyone without them is average (see build.ts). */
  height?: number;
  weight?: number;
  /** Ink on the body and arms, the cut of the shorts and the trim colour on the kit (see body.ts); unset, picked from the rest of the look. */
  bodyTattoo?: BodyTattoo;
  shorts?: ShortsStyle;
  trim?: TrimColor;
  /** A gym's colours and logo, over the fighter's own kit (see brand.ts). */
  brand?: GymBrand;
};

export const WALKOUT_GEAR = ["none", "tee", "hoodie", "robe"] as const;
export type WalkoutGear = (typeof WALKOUT_GEAR)[number];
export const WALK_POSES = ["guard", "relaxed", "armsUp", "point", "flex"] as const;
export type WalkPose = (typeof WALK_POSES)[number];

/** Walkout gear and pose for a look, filling in any left unset from a hash of the rest of it (like `lookKit`). */
export function lookWalkout(look: FaceLook): { gear: WalkoutGear; walkPose: WalkPose } {
  let h = 2166136261;
  const seed = `walkout/${look.skin}/${look.hair}/${look.hairColor}/${look.tattoo}/${look.height ?? 0}/${look.weight ?? 0}`;
  for (let k = 0; k < seed.length; k++) h = Math.imul(h ^ seed.charCodeAt(k), 16777619);
  // Most walk out in a team tee or a hoodie, in guard.
  const gear = (["tee", "tee", "hoodie", "hoodie", "robe", "none"] as const)[(h >>> 0) % 6];
  const walkPose = ((h >>> 8) & 0xff) < 150 ? "guard" : WALK_POSES[1 + ((h >>> 16) % (WALK_POSES.length - 1))];
  return { gear: look.gear ?? gear, walkPose: look.walkPose ?? walkPose };
}

export const BODY_TATTOOS = ["none", "chest", "sleeve", "tribal", "ribs"] as const;
export type BodyTattoo = (typeof BODY_TATTOOS)[number];
export const SHORTS_STYLES = ["plain", "stripe", "band", "flames"] as const;
export type ShortsStyle = (typeof SHORTS_STYLES)[number];
export const TRIM_COLORS = { white: "#f2f2f2", black: "#1c1c20", gold: "#e8b923", lime: "#7ddc3a", pink: "#f472b6", silver: "#aab3c0" } as const;
export type TrimColor = keyof typeof TRIM_COLORS;

/**
 * The kit and body ink for a look, filling in any left unset from a hash of the rest of it: fighters saved before
 * these existed still come out different from each other, and the same every time.
 */
export function lookKit(look: FaceLook): { bodyTattoo: BodyTattoo; shorts: ShortsStyle; trim: TrimColor } {
  let h = 2166136261;
  const seed = `${look.skin}/${look.hair}/${look.hairColor}/${look.tattoo}/${look.facialHair ?? ""}/${look.height ?? 0}/${look.weight ?? 0}`;
  for (let k = 0; k < seed.length; k++) h = Math.imul(h ^ seed.charCodeAt(k), 16777619);
  const pick = <T,>(options: readonly T[], shift: number) => options[((h >>> shift) & 0xff) % options.length];
  // Most fighters keep their body clean, and plain shorts are the most common.
  const ink = ((h >>> 24) & 0xff) < 150 ? "none" : pick(BODY_TATTOOS.slice(1), 16);
  const shorts = ((h >>> 4) & 0xf) < 6 ? "plain" : pick(SHORTS_STYLES.slice(1), 8);
  return { bodyTattoo: look.bodyTattoo ?? ink, shorts: look.shorts ?? shorts, trim: look.trim ?? pick(Object.keys(TRIM_COLORS) as TrimColor[], 0) };
}
/** 0 fresh · 1 marked up · 2 black eye and a cut · 3 eye swollen shut, bloody nose. */
export type FaceDamage = 0 | 1 | 2 | 3;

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
  dreads: rows(3,
    "...........oooooooooo",
    ".........ooHdHHdHHdHoo",
    "........oHHdHHdHHdHHdHo",
    ".......oHdHHdHHdHHdHHdHo",
    "......oHHdHHdHHdHHdHHdHHo",
    ".....oHdHddddddddddddddHdHo",
    "....oHdHo..............oHdHo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "..oYdoHdo..............oHdoYdo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "..oHdoHdo..............oHdoHdo",
    "...oo.oo................oo.oo",
  ),
  // A tall flat block on top, the sides faded down to the skin.
  flatTop: rows(0,
    "........oooooooooooooooo",
    ".......oHHHHHHHHHHHHHHHHo",
    ".......oHHdHHHHHHHHHHdHHo",
    ".......oHHHHHHdHHHHHHHHHo",
    ".......oHHHHHHHHHHHHdHHHo",
    ".......odHHHHHHHHHHHHHHdo",
    ".......oddddddddddddddddo",
    "......od.d.d.d.d.d.d.d.ddo",
    "......o.d..............d.o",
    "......od................do",
  ),
  // Tight braids running front to back.
  cornrows: rows(4,
    "...........oooooooooo",
    ".........ooHdHdHdHdHdoo",
    "........oHdHdHdHdHdHdHdo",
    ".......oHdHdHdHdHdHdHdHdo",
    "......oHdHdHdHdHdHdHdHdHdo",
    "......oddddddddddddddddddo",
  ),
  // Gelled up into points.
  spiky: rows(0,
    "........o....o....o....o",
    "........oo..oHo..oHo..oo",
    ".......oHo.oHHo.oHHo.oHo",
    "......oHHHoHHdHoHHdHoHHHo",
    ".....oHHdHHHHHHHHHHHHHdHHo",
    "......oHHHHHdHHHHHdHHHHHo",
    "......oHHHHHHHHHHHHHHHHHo",
    "......oHdddddddddddddddHo",
    "......od................do",
  ),
  // Straight to the jaw, parted in the middle.
  long: rows(3,
    "...........oooooooooo",
    ".........ooHHHHdHHHHHoo",
    "........oHHHHHHdHHHHHHHo",
    ".......oHHHHHHdo.dHHHHHHo",
    "......oHHHHHdo....odHHHHHo",
    ".....oHHHdddo......odddHHHo",
    ".....oHHd..............dHHo",
    "....oHHHo..............oHHHo",
    "....oHHdo..............odHHo",
    "....oHHdo..............odHHo",
    "....oHHdo..............odHHo",
    "....oHHdo..............odHHo",
    "....oHHdo..............odHHo",
    "....oHHdo..............odHHo",
    "....oHHdo..............odHHo",
    "....oHHdo..............odHHo",
    "....oHHdo..............odHHo",
    "....oHHHdo............odHHHo",
    "....oHHHHo............oHHHHo",
    ".....oooo..............oooo",
  ),
} satisfies Record<string, Grid>;

export const FACIAL_HAIR = {
  none: rows(0),
  // A moustache over the lip, running down round the mouth to a patch on the chin.
  goatee: rows(20,
    "...........dHHHHHHHHd",
    "..........H..........H",
    "..........H..........H",
    "..........HH........HH",
    "...........H........H",
    "...........dHHHHHHHHd",
    "............dHHHHHHd",
  ),
  // Thick over the lip, then straight down either side of the mouth to the jaw.
  handlebar: rows(19,
    "..........dHHHdddHHHd",
    ".........HHHHHHHHHHHHHH",
    ".........HHH........HHH",
    ".........HH..........HH",
    ".........HH..........HH",
    ".........HH..........HH",
    ".........dd..........dd",
  ),
  // A few days' growth: speckled over the jaw and lip.
  stubble: rows(19,
    "",
    "..........d.d.d.d.d.d",
    ".......d.d............d.d",
    "........d..............d",
    ".......d.d............d.d",
    "........d.d..........d.d",
    "..........d.d.......d.d",
  ),
  // Just the lip.
  moustache: rows(19,
    "..........dHHHHdHHHHd",
    ".........dHHHHHHHHHHHd",
  ),
  // Full and thick, from the sideburns round the jaw.
  beard: rows(15,
    "......dd................dd",
    "......HH................HH",
    "......HHd..............dHH",
    "......HHH..............HHH",
    "......HHHH.dHHHdHHHHd.HHHH",
    "......HHHHHHHHHHHHHHHHHHHH",
    "......HHHHH..........HHHHH",
    ".......HHHH..........HHHH",
    ".......HHHHH........HHHHH",
    "........HHHHHHHHHHHHHHHH",
    ".........dHHHHHHHHHHHHd",
    "...........dHHHHHHHHd",
    "............dddddddd",
  ),
} satisfies Record<string, Grid>;

/** Old fight damage that stayed: drawn over the features, under the hair. `z` is scar tissue, tinted from the skin. */
export const SCARS = {
  none: rows(0),
  // A cut through the eyebrow over the wide eye.
  brow: rows(8, "............z", "...........z", "..........z", ".........z"),
  // Down the right cheek.
  cheek: rows(16, "......................z", ".....................z", ".....................z", "....................z", "...................z"),
  // Lumpy, swollen ears from years of grappling.
  ears: rows(11,
    "....oo....................oo",
    "...ozSo..................oSzo",
    "..oSzSso................osSzSo",
    "..oSsSzo................ozSsSo",
    "..ozSSso................osSSzo",
    "...oSzo..................ozSo",
    "....oo....................oo",
  ),
} satisfies Record<string, Grid>;

export const TATTOOS = {
  none: rows(0),
  teardrop: rows(16, "....................t", "...................tt", "...................tt"),
  tribal: rows(18, "........tt.tt", ".........tt.tt", "..........t..t"),
  neck: rows(27, ".............t..t", "..............tt", ".............t..t"),
} satisfies Record<string, Grid>;

/**
 * Head damage stages, drawn over the features and each including the one before. Coordinates line up with FEATURES:
 * the wide eye sits at cols 8-13, the small eye at cols 17-21, the nose at cols 12-17.
 */
const DAMAGE: Record<Exclude<FaceDamage, 0>, Grid> = {
  1: rows(16,
    "..................bBb",
    "...................b.x",
  ),
  2: rows(10,
    "....................xx",
    "........bbbbbb.......x",
    ".......B.............x",
    ".......B...............x",
    ".......B........",
    ".......B..............x",
    "........B....B....bbb",
    ".........bbbb......b",
  ),
  3: rows(10,
    "....................xx",
    "........bbbbbb.......x",
    ".......B........yyyyy",
    ".......B.......yyyyyyy",
    ".......B.......yoooooy",
    ".......B.......yyyyyyy",
    "........B....B..bbbbb",
    ".........bbbb",
    "",
    "",
    "..............x.x",
    "..............x",
    "..................k",
  ),
};

/**
 * How beaten up a face looks from the fighter's head health. Rocked (the head was knocked to 0 this round) keeps
 * the worst stage until the bell, even after the knockdown resets the head's health.
 */
export function faceDamage(head: number, max: number, rocked: boolean): FaceDamage {
  if (rocked) return 3;
  const left = head / max;
  return left > 0.75 ? 0 : left > 0.5 ? 1 : left > 0.25 ? 2 : 3;
}

/** Skin pixels on the right edge of the head (next to outline or empty) get shaded. */
function autoShade(g: Grid): Grid {
  return g.map((row, y) =>
    [...row].map((c, x) => (c === "S" && (row[x + 1] === "o" || row[x + 1] === ".") && y < 26 ? "s" : c)).join(""),
  );
}

const SHADED_HEAD = autoShade(HEAD);

/** Palette keys → colours for a look: skin, bruising tinted from it, hair and the fixed colours. */
export function lookPalette(look: FaceLook): Record<string, string> {
  const skin = SKIN_TONES[look.skin];
  const wounds = { b: mix(skin.S, "#7b2f86", 0.6), B: mix(skin.S, "#3a1640", 0.75), y: mix(skin.S, "#b0507a", 0.4), z: mix(skin.S, "#f4c4c4", 0.5) };
  const hair = HAIR_COLORS[look.hairColor];
  // Going grey: the hair (and beard) fade toward silver.
  const grey = Math.min(1, Math.max(0, look.grey ?? 0));
  const greyed = grey ? { H: mix(hair.H, "#b9bbc0", grey), d: mix(hair.d, "#85878d", grey) } : hair;
  return { ...FIXED, ...skin, ...wounds, ...greyed };
}

/** Stacks grids (later ones on top) into a colour grid; null = transparent. */
export function paint(layers: Grid[], palette: Record<string, string>, width: number, height: number): (string | null)[][] {
  const out: (string | null)[][] = Array.from({ length: height }, () => Array(width).fill(null));
  for (const layer of layers)
    layer.forEach((row, y) => y < height && [...row].forEach((c, x) => c !== "." && x < width && (out[y][x] = palette[c])));
  return out;
}

/** The face's layers, bottom to top, for a look at a damage stage. */
/** Out cold: both eyes shut, the lids drawn over them as little curves. */
const SLEEP_EYES: Grid = rows(10,
  ".........SSSS",
  "........SSSSSS...SSSS",
  "........SSSSSS...SSSSS",
  "........oSSSSo...oSSSo",
  "........SooooS...SoooS",
  "........SSSSSS...SSSSS",
  ".........SSSS",
);

/** `asleep`: choked unconscious, eyes shut. */
export function faceLayers(look: FaceLook, damage: FaceDamage = 0, asleep = false): Grid[] {
  const scars = [look.scar ?? "none", ...(look.earned ?? [])].filter((k, i, all) => k !== "none" && all.indexOf(k) === i).map((k) => SCARS[k]);
  const layers = [SHADED_HEAD, TATTOOS[look.tattoo], FEATURES, ...scars, FACIAL_HAIR[look.facialHair ?? "none"]];
  if (damage >= 1) layers.push(DAMAGE[1]);
  if (damage >= 2) layers.push(DAMAGE[damage === 3 ? 3 : 2]);
  if (asleep) layers.push(SLEEP_EYES);
  layers.push(HAIR[look.hair]);
  return layers;
}

/** A FACE_SIZE × FACE_SIZE grid of CSS colours (null = transparent). */
export function composeFace(look: FaceLook, damage: FaceDamage = 0, asleep = false): (string | null)[][] {
  return paint(faceLayers(look, damage, asleep), lookPalette(look), FACE_SIZE, FACE_SIZE);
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
  // Most come out clean-shaven and unscarred.
  const some = <T extends string>(options: Record<T, unknown>, odds: number, none: T): T => {
    const r = nextRandom(state);
    state = r.state;
    return r.value < odds ? pick(options) : none;
  };
  const look = {
    skin: pick(SKIN_TONES), hair: pick(HAIR), hairColor: pick(HAIR_COLORS), tattoo: pick(TATTOOS),
    facialHair: some(FACIAL_HAIR, 0.4, "none"), scar: some(SCARS, 0.25, "none"),
  };
  return { look, state };
}

/** A look that always comes out the same for the same name: for fighters saved before looks could be chosen. */
export function lookFromName(name: string): FaceLook {
  let h = 2166136261;
  for (let k = 0; k < name.length; k++) h = Math.imul(h ^ name.charCodeAt(k), 16777619);
  return randomLook(h >>> 0).look;
}
