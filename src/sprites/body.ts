/**
 * Full-body fighters: the face's head on a torso in their sport's kit, with arms (upper arm + forearm) and legs as
 * separate sprites so they can swing from their joints. Extra palette keys on top of face.ts:
 *
 *   u muscle crease   C kit   c kit shadow   F kit highlight   T trim   E waistband
 *   G glove   g glove shadow   L glove shine   Q boots   @ gym logo
 *   V walkout gear   v its shadow   A its trim
 * and for the referee's uniform:
 *   K shirt    k shirt seam      W badge   P trousers       p trouser crease   Q shoes   N latex glove   n its shadow
 *
 * All coordinates are sprite pixels; the fighter stands with its feet at FEET and faces +x (the lead side).
 */

import { GYM_COLORS, LOGO_AT, SHIRT_LOGO_AT, withLogo, type GymBrand } from "./brand";
import { faceLayers, lookKit, lookPalette, mix, paint, SKIN_TONES, TRIM_COLORS, type BodyTattoo, type FaceDamage, type FaceLook, type Grid, type ShortsStyle, type WalkoutGear } from "./face";

export const BODY_W = 32;
export const BODY_H = 44;
/** Where the fighter stands: centre of the feet. */
export const FEET = { x: 16, y: 54 };
/** Joints the limbs hang from. "Rear" is the far side from the opponent (-x), "lead" the near side (+x). */
export const JOINTS = {
  rearShoulder: { x: 7.5, y: 31.5 },
  leadShoulder: { x: 24.5, y: 31.5 },
  rearHip: { x: 11, y: 41 },
  leadHip: { x: 21, y: 41 },
};
/** Upper arm length: where the forearm hangs from, below the shoulder. */
export const ELBOW = 9;

/** The face grid's rows kept for the head and neck; the torso replaces its shoulders. */
export const HEAD_ROWS = 29;

/** What a fighter wears: MMA shorts and open-fingered gloves, boxing trunks, gloves and boots, a wrestling singlet, a BJJ rash guard. */
export type Kit = "mma" | "boxing" | "wrestling" | "bjj";

const BLANK_HEAD = Array<string>(29).fill("");

/** Shorts with a waistband, under a chest and abs lit from the front left. */
const SHORTS: Grid = [
  "........oEEEEEEEEEEEEEEo",
  ".......oTCCCCCCCCCCCCCcTo",
  ".......oTCCCCCCCCCCCCCcTo",
  ".......oTCCCCCCccCCCCCcTo",
  ".......oTCCCCCCooCCCCCcTo",
  ".......oooooooo..oooooooo",
];

const BARE_CHEST: Grid = [
  "........oohSSSSSSSSSSsoo",
  ".......ohhSSSSSSSSSSSSsso",
  "......ohSShhhhhSShhhhhSsso",
  "......ohSSSSSSSuuSSSSSSSso",
  "......osSuuuuuuSSuuuuuusso",
  ".......osSSShhSuuhhSSSsso",
  ".......osuSSSSSuuSSSSSuso",
  ".......osSSSuuuuuuuuSSsso",
  "........osSShhSuuhhSSsso",
];

const TORSOS: Record<Kit, Grid> = {
  mma: [...BLANK_HEAD, ...BARE_CHEST, ...SHORTS],
  // Longer trunks: the legs carry them down past the thigh.
  boxing: [...BLANK_HEAD, ...BARE_CHEST, ...SHORTS],
  // Straps over the shoulders, scooped at the chest, trim panels down the sides, and all the way down the thighs.
  wrestling: [
    ...BLANK_HEAD,
    "........oohCCSSSSSSCCsoo",
    ".......ohhCCSSSSSSSSCCsso",
    "......ohSSCCSSSSSSSSCCSsso",
    "......ohSSCCCCSSSSCCCCSsso",
    "......osTCFFCCCCCCCCFFCTso",
    ".......oTCCCCCCCCCCCCCcTo",
    ".......oTCCCCCCCCCCCCCcTo",
    ".......oTCCCCCCCCCCCCCcTo",
    "........oTCCCCCCCCCCCcTo",
    "........oTCCCCCCCCCCCcTo",
    ".......oTCCCCCCCCCCCCCcTo",
    ".......oTCCCCCCCCCCCCCcTo",
    ".......oTCCCCCCccCCCCCcTo",
    ".......oTCCCCCCooCCCCCcTo",
    ".......oooooooo..oooooooo",
  ],
  // A rash guard to the waist, a V at the collar and trim down the sides, over shorts.
  bjj: [
    ...BLANK_HEAD,
    "........ooCCCSSSSSSCCCoo",
    ".......oFFCCCCSSSSCCCCcco",
    "......oFFCCCCCCTTCCCCCCcco",
    "......oFCCFFFCCCCCCFFFCcco",
    "......oFCCCCCCCCCCCCCCCcco",
    ".......oTCCCCCCCCCCCCCcTo",
    ".......oTCCCCCCCCCCCCCcTo",
    ".......oTCCCCCCCCCCCCCcTo",
    "........oTTTTTTTTTTTTTTo",
    ...SHORTS,
  ],
};

/** Limb sprites hang straight down from their pivot, which sits at (width / 2, 0). */
const UPPER_ARM: Grid = [".ohSo.", "ohhSso", "ohSSso", "osSSso", "oShSso", "oShSso", "oSSSso", "oSSsso", ".oSso.", ".oSso."];
const SLEEVE_ARM: Grid = [".oFCo.", "oFCCco", "oFCCco", "oTTTTo", "oShSso", "oShSso", "oSSSso", "oSSsso", ".oSso.", ".oSso."];
const BARE_HAND: Grid = [".oSso.", ".oSso.", ".oSso.", ".oSso.", ".oSso.", "oSSSso", "ohSSso", "oSSsso", ".oooo."];

const LIMB_SETS: Record<Kit, { upperArm: Grid; forearm: Grid; leg: Grid }> = {
  mma: {
    upperArm: UPPER_ARM,
    // Open-fingered: a strap at the wrist, padding over the knuckles, fingers underneath.
    forearm: [".oSso.", ".oSso.", ".oSso.", ".oSso.", "oTTTTo", "oGGGgo", "oGLGgo", "oGGGgo", "oSoSso", ".oooo."],
    /** Drawn in front of the body, so the top is a shorts leg that covers the join when it kicks. */
    leg: ["oTCCCco", "oTCCCco", "ooooooo", ".ohSso.", ".ohSso.", ".oSSso.", ".ohSso.", ".oSSso.", "oSSSso.", "oSSsso.", ".oSSsoo", ".oSSSSo", ".oooooo"],
  },
  boxing: {
    upperArm: UPPER_ARM,
    // Big, round gloves with a cuff.
    forearm: ["..oSso..", "..oSso..", "..oSso..", ".oTTTTo.", "oGGGGGgo", "oGLLGGgo", "oGLGGGgo", "oGGGGGgo", "oGGGGggo", ".oggggo.", "..oooo.."],
    leg: ["oTCCCco", "oTCCCco", "oTCCCco", "ooooooo", ".ohSso.", ".oSSso.", ".ohSso.", "oTTTTo.", "oQQQQo.", ".oQQQo.", ".oQQQoo", ".oQQQQo", ".oooooo"],
  },
  wrestling: {
    upperArm: UPPER_ARM,
    forearm: BARE_HAND,
    leg: ["oTCCCco", "oTCCCco", "oTCCCco", "ooooooo", ".ohSso.", ".oSSso.", ".ohSso.", ".oGGgo.", ".oGLgo.", ".oGLgo.", ".oGGgoo", ".oEEEEo", ".oooooo"],
  },
  bjj: {
    upperArm: SLEEVE_ARM,
    forearm: BARE_HAND,
    leg: ["oTCCCco", "oTCCCco", "oTCCCco", "ooooooo", ".ohSso.", ".oSSso.", ".ohSso.", ".oSSso.", "oSSSso.", "oSSsso.", ".oSSsoo", ".oSSSSo", ".oooooo"],
  },
};

/** The MMA kit's limbs: the size every other figure's limbs are drawn to. */
export const LIMBS = LIMB_SETS.mma;
export type LimbKind = keyof typeof LIMBS;

/** The limb grids for a kit, for the figure to size them by. */
export function kitLimbs(kit: Kit = "mma"): Record<LimbKind, Grid> {
  return LIMB_SETS[kit];
}

/** Body ink, as `t` over skin only, so a singlet or rash guard covers what it would. */
const BODY_INK: Record<Exclude<BodyTattoo, "none">, { torso?: Grid; upperArm?: Grid; forearm?: Grid }> = {
  // A piece across the top of the chest, collarbone to collarbone.
  chest: {
    torso: [...BLANK_HEAD, "", "..........tt........tt", "..........ttt.tttt.ttt", "...........tttttttttt", "..............tttt"],
  },
  // Inked from shoulder to wrist.
  sleeve: {
    upperArm: ["", "..tt", ".t..t", "..tt.", ".t.t", "..t.t", ".tt", "..t.t", "..tt", "..t"],
    forearm: [".t.", "..t", ".tt", "..t"],
  },
  // Points over the shoulder cap and down onto the chest.
  tribal: {
    upperArm: ["..t", ".ttt", ".t.t", "..t", "...t"],
    torso: [...BLANK_HEAD, ".........t..........t", "........tt..........tt", ".........t..........t"],
  },
  // Script down the lead side of the ribs.
  ribs: {
    torso: [...BLANK_HEAD, "", "", "", "", ".....................t", "....................tt", ".....................t", "....................t.", "...................tt"],
  },
};

const SKIN_KEYS = new Set(["S", "s", "h", "u"]);

/** `g` with `ink`'s `t` pixels laid over its skin. */
function inked(g: Grid, ink: Grid | undefined): Grid {
  if (!ink) return g;
  return g.map((row, y) => [...row].map((c, x) => (ink[y]?.[x] === "t" && SKIN_KEYS.has(c) ? "t" : c)).join(""));
}

/** Flames licking up from the hem: trim over the bottom rows of the shorts. */
const FLAMES: Grid = [...BLANK_HEAD, ...Array<string>(10).fill(""), "..........T...T....T...T", ".........TT.TTT..TTT.TT"];
/** And the legs of the shorts, which cover the bottom of the torso's. */
const FLAME_LEG: Grid = ["oTCTTCo", "oTTTTTo"];

/** Shorts styles that re-dress a grid's trim: flames lay theirs over the kit. */
function styled(g: Grid, shorts: ShortsStyle, kit: Kit, kind: "torso" | LimbKind): Grid {
  if (shorts !== "flames" || kit === "wrestling" || kind === "upperArm" || kind === "forearm") return g;
  if (kind === "leg") return [...FLAME_LEG, ...g.slice(2)];
  return g.map((row, y) => [...row].map((c, x) => (FLAMES[y]?.[x] === "T" && c === "C" ? "T" : c)).join(""));
}

/** The look's kit, with a gym's cut of shorts and trim over the fighter's own when they're in its colours. */
function kitOf(look: FaceLook): ReturnType<typeof lookKit> {
  const kit = lookKit(look);
  return look.brand ? { ...kit, shorts: look.brand.shorts, trim: look.brand.trim } : kit;
}

/**
 * A corner colour (blue / red) dresses the kit and gloves; the trim and how much of it shows come from the look. A
 * gym's brand dresses the kit in its colour instead, and leaves the gloves to tell the corners apart.
 */
function kitPalette(look: FaceLook, glove: string): Record<string, string> {
  const { shorts, trim } = kitOf(look);
  const t = TRIM_COLORS[trim];
  const skin = SKIN_TONES[look.skin];
  const corner = look.brand ? GYM_COLORS[look.brand.color] : glove;
  return {
    ...lookPalette(look),
    u: mix(skin.s, "#2b1a12", 0.3),
    C: mix(corner, "#000000", 0.15),
    c: mix(corner, "#000000", 0.45),
    F: mix(corner, "#ffffff", 0.2),
    // Plain shorts keep the trim to the waistband, in a darker shade of the kit.
    T: shorts === "plain" ? mix(corner, "#000000", 0.15) : t,
    E: shorts === "plain" ? mix(corner, "#000000", 0.4) : shorts === "band" ? t : mix(corner, "#000000", 0.4),
    G: glove,
    g: mix(glove, "#000000", 0.35),
    L: mix(glove, "#ffffff", 0.45),
    Q: "#1c1c22",
    V: mix(corner, "#101014", 0.55),
    v: mix(corner, "#000000", 0.78),
    A: t,
    "@": t,
  };
}

/** Bands and flames take the stripe off the side of the shorts; a band trims the hem of the legs instead. */
function trimmed(g: Grid, look: FaceLook, kind: "torso" | LimbKind, kit: Kit): Grid {
  const { shorts } = kitOf(look);
  if (shorts === "stripe" || shorts === "plain" || kit === "wrestling" || kit === "bjj" || kind === "upperArm" || kind === "forearm") return g;
  return g.map((row, y) => (kind === "leg" && shorts === "band" && y === 1 ? "oTTTTTo" : row.includes("C") ? row.replaceAll("T", "C") : row));
}

function autoShadeSkin(g: Grid): Grid {
  return g.map((row) => [...row].map((c, x) => (c === "S" && (row[x + 1] === "o" || row[x + 1] === ".") ? "s" : c)).join(""));
}

const KIT_KEYS = new Set(["C", "c", "F"]);

function torsoGrid(look: FaceLook, kit: Kit): Grid {
  const { bodyTattoo, shorts } = kitOf(look);
  const ink = bodyTattoo === "none" ? undefined : BODY_INK[bodyTattoo].torso;
  const g = inked(styled(trimmed(autoShadeSkin(TORSOS[kit]), look, "torso", kit), shorts, kit, "torso"), ink);
  return look.brand ? withLogo(g, look.brand.logo, LOGO_AT, (c) => KIT_KEYS.has(c)) : g;
}

function limbGrid(kind: LimbKind, look: FaceLook, kit: Kit): Grid {
  const { bodyTattoo, shorts } = kitOf(look);
  const ink = kind === "leg" || bodyTattoo === "none" ? undefined : BODY_INK[bodyTattoo][kind];
  return inked(styled(trimmed(autoShadeSkin(LIMB_SETS[kit][kind]), look, kind, kit), shorts, kit, kind), ink);
}

// ---------- Walkout gear: worn over the kit on the way to the cage ----------

const CLOTH: Record<string, string> = { S: "V", h: "V", u: "V", s: "v", t: "V", C: "V", F: "V", T: "V", E: "V", c: "v" };

/** `g` with its skin and kit inside rows `from`..`to` (and `keep` aside) covered in cloth: the outline stays. */
function covered(g: Grid, from = 0, to = g.length - 1, keep?: (x: number, y: number) => boolean): Grid {
  return g.map((row, y) => (y < from || y > to ? row : [...row].map((c, x) => (CLOTH[c] && !keep?.(x, y) ? CLOTH[c] : c)).join("")));
}

/** `pattern`'s non-blank pixels laid over `g`. */
function over(g: Grid, pattern: Grid): Grid {
  return g.map((row, y) => [...row].map((c, x) => (pattern[y]?.[x] && pattern[y][x] !== "." ? pattern[y][x] : c)).join(""));
}

const CHEST = HEAD_ROWS;
const WAIST = HEAD_ROWS + BARE_CHEST.length;

/** A hood up over the head, the face peeking out of it. */
const HOOD: Grid = [
  "", "",
  ".........oooooooooooooo",
  ".......ooVVVVVVVVVVVVVVoo",
  ".....ooVVVVVVVVVVVVVVVVVVoo",
  "....oVVVVVVVVVVVVVVVVVVVVVVo",
  "...oVVVVVVVVVVVVVVVVVVVVVVVVo",
  "...oVVvoooooooooooooooooovVVo",
  ...Array<string>(15).fill("...oVVo..................oVVo"),
  "...oVVVo................oVVVo",
  "....oVVVo..............oVVVo",
  ".....oVVVo............oVVVo",
  "......oVVVoo........ooVVVo",
  "......oVVVVVoooooooooVVVVo",
];

const GEAR_TORSO: Record<Exclude<WalkoutGear, "none">, (g: Grid) => Grid> = {
  // A team tee with a print on the chest.
  tee: (g) => over(covered(g, CHEST, WAIST - 1), [...BLANK_HEAD, "", "", "...........AAAAAAAA", "............AAAAAA", "", "", "", "", "........AAAAAAAAAAAAAAAA"]),
  // A hoodie to the hips, drawstrings and a pocket.
  hoodie: (g) => over(covered(g, CHEST, WAIST - 1), [...BLANK_HEAD, "", "............A....A", "............A....A", ".............A..A", "", "..........vvvvvvvvvv", "..........v........v", "", "........AAAAAAAAAAAAAAAA"]),
  // A robe open at the chest, belted, down past the shorts.
  robe: (g) => over(covered(g, CHEST, g.length - 2, (x, y) => y < CHEST + 5 && Math.abs(x - 15.5) < 4 - (y - CHEST) * 0.75), [
    ...BLANK_HEAD,
    "...........A......A",
    "............A....A",
    ".............A..A",
    "..............AA",
    "", "",
    ".......oAAAAAAAAAAAAAAAAo",
  ]),
};

const GEAR_LIMB: Record<Exclude<WalkoutGear, "none">, Partial<Record<LimbKind, (g: Grid) => Grid>>> = {
  tee: { upperArm: (g) => over(covered(g, 0, 3), ["", "", "", "oAAAAo"]) },
  hoodie: { upperArm: (g) => covered(g), forearm: (g) => over(covered(g, 0, 3), ["", "", "", "oAAAAo"]) },
  robe: { upperArm: (g) => covered(g), forearm: (g) => over(covered(g, 0, 3), ["", "", "", "oAAAAo"]), leg: (g) => [...covered(["oVVVVvo", "oVVVVvo", "oVVVVvo", "oVVVVvo"]), "oAAAAAo", ...g.slice(5)] },
};

/** Head, torso and kit (no limbs), BODY_W × BODY_H; `gear` dresses them for the walkout. */
export function composeBody(look: FaceLook, damage: FaceDamage, corner: string, asleep = false, kit: Kit = "mma", gear: WalkoutGear = "none"): (string | null)[][] {
  const head = [...faceLayers(look, damage, asleep), ...(gear === "hoodie" ? [HOOD] : [])].map((g) => g.slice(0, HEAD_ROWS));
  const torso = gear === "none" ? torsoGrid(look, kit) : GEAR_TORSO[gear](torsoGrid(look, kit));
  return paint([...head, torso], kitPalette(look, corner), BODY_W, BODY_H);
}

export function composeLimb(kind: LimbKind, look: FaceLook, corner: string, kit: Kit = "mma", gear: WalkoutGear = "none"): (string | null)[][] {
  const dress = gear === "none" ? undefined : GEAR_LIMB[gear][kind];
  const g = dress ? dress(limbGrid(kind, look, kit)) : limbGrid(kind, look, kit);
  return paint([g], kitPalette(look, corner), g[0].length, g.length);
}

// ---------- The referee: same body, in uniform ----------

const REF_TORSO: Grid = [
  ...Array<string>(29).fill(""),
  "........ooKKKKKSSKKKKKoo",
  ".......oKKKKKKKSSKKKKKKKo",
  "......oKKKKKKKKKKKKKKKKKKo",
  "......oKKKKKKKKKKKKKKKKKKo",
  "......oKKWWWKKKKKKKKKKKKKo",
  ".......oKKKKKKKkKKKKKKKKo",
  ".......oKKKKKKKkKKKKKKKKo",
  ".......oKKKKKKKkKKKKKKKKo",
  "........oKKKKKKkKKKKKKKo",
  "........oQQQQQQQQQQQQQQo",
  ".......oPPPPPPPPPPPPPPPPo",
  ".......oPPPPPPPPPPPPPPPPo",
  ".......oPPPPPPPppPPPPPPPo",
  ".......oPPPPPPPooPPPPPPPo",
  ".......oooooooo..oooooooo",
];

export const REF_LIMBS = {
  upperArm: [
    ".oKKo.",
    "oKKKko",
    "oKKKko",
    "oooooo",
    "oSSSso",
    "oSSSso",
    "oSSSso",
    "oSSSso",
    "oSSSso",
    ".oSSo.",
  ],
  forearm: [
    ".oSso.",
    ".oSso.",
    ".oSso.",
    ".oSso.",
    ".oSso.",
    "oNNNno",
    "oNNNno",
    "oNNNno",
    ".oooo.",
  ],
  leg: [
    "oPPPPpo",
    "oPPPPpo",
    "oPPPPpo",
    "oPPPPpo",
    "oPPPPpo",
    "oPPPPpo",
    "oPPPPpo",
    "oPPPPpo",
    "oPPPPpo",
    "oPPPPpo",
    "oPPPPpo",
    "oQQQQQo",
    "ooooooo",
  ],
} satisfies Record<LimbKind, Grid>;

function uniformPalette(look: FaceLook): Record<string, string> {
  return {
    ...lookPalette(look),
    K: "#17181c",
    k: "#34373f",
    W: "#e8e8e8",
    P: "#1f2126",
    p: "#0e0f12",
    Q: "#0a0a0c",
    N: "#8ec5ff",
    n: "#5b93d1",
  };
}

export function composeRefBody(look: FaceLook): (string | null)[][] {
  const head = faceLayers(look).map((g) => g.slice(0, HEAD_ROWS));
  return paint([...head, REF_TORSO], uniformPalette(look), BODY_W, BODY_H);
}

export function composeRefLimb(kind: LimbKind, look: FaceLook): (string | null)[][] {
  const g = REF_LIMBS[kind];
  return paint([g], uniformPalette(look), g[0].length, g.length);
}

// ---------- Cornermen: the referee's build, in their fighter's corner colours, towels in hand ----------

/** A gym's crew wear its colours, with its logo on the chest in place of the badge. */
function coachPalette(look: FaceLook, shirt: string, brand?: GymBrand): Record<string, string> {
  const corner = brand ? GYM_COLORS[brand.color] : shirt;
  return {
    ...uniformPalette(look),
    ...(brand && { "@": TRIM_COLORS[brand.trim] }),
    K: mix(corner, "#000000", 0.25),
    k: mix(corner, "#000000", 0.5),
    W: "#ffffff",
    N: "#f2f2f2",
    n: "#c9c9c9",
  };
}

export function composeCoachBody(look: FaceLook, corner: string, brand?: GymBrand): (string | null)[][] {
  const head = faceLayers(look).map((g) => g.slice(0, HEAD_ROWS));
  const shirt = brand ? withLogo(REF_TORSO.map((r) => r.replaceAll("W", "K")), brand.logo, SHIRT_LOGO_AT, (c) => c === "K") : REF_TORSO;
  return paint([...head, shirt], coachPalette(look, corner, brand), BODY_W, BODY_H);
}

export function composeCoachLimb(kind: LimbKind, look: FaceLook, corner: string, brand?: GymBrand): (string | null)[][] {
  const g = REF_LIMBS[kind];
  return paint([g], coachPalette(look, corner, brand), g[0].length, g.length);
}

// ---------- The ring announcer: grey hair, and a loud plaid suit with a bow tie ----------

const ANNOUNCER_TORSO: Grid = [
  ...Array<string>(29).fill(""),
  "........ooKKKKWSSWKKKKoo",
  ".......oKKKKKKRRRRKKKKKKo",
  "......oKKKKKKKWWWWKKKKKKKo",
  "......oKKKKKKKKWWKKKKKKKKo",
  "......oKKKKKKKKWWKKKKKKKKo",
  ".......oKKKKKKKoKKKKKKKKo",
  ".......oKKKKKKKKKKKKKKKKo",
  ".......oKKKKKKKoKKKKKKKKo",
  "........oKKKKKKKKKKKKKKo",
  "........oKKKKKKKKKKKKKKo",
  ".......oPPPPPPPPPPPPPPPPo",
  ".......oPPPPPPPPPPPPPPPPo",
  ".......oPPPPPPPppPPPPPPPo",
  ".......oPPPPPPPooPPPPPPPo",
  ".......oooooooo..oooooooo",
];

export const ANNOUNCER_LIMBS = {
  upperArm: [".oKKo.", "oKKKKo", "oKKKKo", "oKKKKo", "oKKKKo", "oKKKKo", "oKKKKo", "oKKKKo", "oKKKKo", ".oKKo."],
  // The hand round the microphone.
  forearm: [".oKKo.", "oKKKKo", "oKKKKo", "oKKKKo", "oWWWWo", "oSSSso", "oSSSso", ".oQQo.", ".oQQo.", "..oo.."],
  leg: REF_LIMBS.leg,
} satisfies Record<LimbKind, Grid>;

/** His free hand, the one he throws out at the crowd: a big gold watch at the cuff, face and all. */
export const ANNOUNCER_WATCH_ARM: Grid = [".oKKo.", "oKKKKo", "oKKKKo", "oWWWWo", "jJJJJj", "JVVVwJ", "JVoVVJ", "JVVVVJ", "jJJJJj", "oSSSso", "oSSSso", ".oSSo."];

/** Gold checks over the purple: every fourth row and column of the suit. */
function plaid(g: Grid): Grid {
  return g.map((row, y) => [...row].map((c, x) => ((c === "K" || c === "P") && (x % 4 === 1 || y % 4 === 1) ? "k" : c)).join(""));
}

function announcerPalette(look: FaceLook): Record<string, string> {
  return {
    ...uniformPalette(look),
    // Gone grey.
    H: "#a7a7ad",
    d: "#77777e",
    K: "#6d2a86",
    P: "#6d2a86",
    p: "#4c1d5e",
    k: "#e8b923",
    W: "#f4f4f4",
    R: "#d0202e",
    Q: "#141414",
    // The watch: gold, a darker edge, and a cream face.
    J: "#ffd900",
    j: "#9a6b00",
    V: "#fffbe8",
  };
}

export function composeAnnouncerBody(look: FaceLook): (string | null)[][] {
  const head = faceLayers(look).map((g) => g.slice(0, HEAD_ROWS));
  return paint([...head, plaid(ANNOUNCER_TORSO)], announcerPalette(look), BODY_W, BODY_H);
}

export function composeAnnouncerLimb(kind: LimbKind | "watchArm", look: FaceLook): (string | null)[][] {
  const g = plaid(kind === "watchArm" ? ANNOUNCER_WATCH_ARM : ANNOUNCER_LIMBS[kind]);
  return paint([g], announcerPalette(look), g[0].length, g.length);
}

// ---------- The ring card girl: long hair, a black crop top with gold trim, shorts and red heels ----------

/** Long hair, parted and falling past the jaw either side: drawn over a bald head. */
const LONG_HAIR: Grid = [
  "",
  "",
  "",
  "..........oooooooooooo",
  "........ooHHHHHHHHHHHHoo",
  "......ooHHHdHHHHHHHHdHHHoo",
  ".....oHHdHHHHHHHHHHHHHHdHHo",
  "....oHHdHHHHHHHHHHHHHHHHdHHo",
  "....oHHH" + "d".repeat(16) + "HHHo",
  ...Array<string>(18).fill("....oHHd" + ".".repeat(16) + "dHHo"),
  "....oHHo" + ".".repeat(16) + "oHHo",
  ".....oo" + ".".repeat(18) + "oo",
];

const RING_TORSO: Grid = [
  ...Array<string>(29).fill(""),
  "........ooSSSSSSSSSSSSoo",
  ".......oSSSSSSSSSSSSSSSSo",
  "......oSSKKKKKKKKKKKKKKSSo",
  "......oSKKKKKKKKKKKKKKKKSo",
  "......oSKKKKKKKKKKKKKKKKSo",
  ".......oKKKKKKKKKKKKKKKKo",
  ".......okkkkkkkkkkkkkkkko",
  ".......oSSSSSSSsSSSSSSSSo",
  "........oSSSSSSsSSSSSSSo",
  "........oSSSSSSSSSSSSSSo",
  "........occccccccccccccco",
  ".......oCCCCCCCCCCCCCCCCo",
  ".......oCCCCCCCccCCCCCCCo",
  ".......oCCCCCCCooCCCCCCCo",
  ".......oooooooo..oooooooo",
];

export const RING_LIMBS = {
  upperArm: LIMBS.upperArm,
  forearm: [".oSso.", ".oSso.", ".oSso.", ".oSso.", ".oSso.", "oSSSso", "oSSSso", ".oSso.", "..oo.."],
  leg: ["oCCCCco", "ooooooo", ".oSSso.", ".oSSso.", ".oSSso.", ".oSSso.", ".oSSso.", ".oSSso.", ".oSSso.", ".oSSso.", ".oSSso.", ".oQQQQo", ".oooooo"],
} satisfies Record<LimbKind, Grid>;

function ringPalette(look: FaceLook): Record<string, string> {
  return {
    ...lookPalette(look),
    K: "#141418",
    k: "#e8b923",
    C: "#141418",
    c: "#000000",
    Q: "#c01f3a",
    // Red lipstick.
    m: "#c0263a",
  };
}

export function composeRingBody(look: FaceLook): (string | null)[][] {
  const head = [...faceLayers({ ...look, hair: "bald", facialHair: "none" }), autoShadeSkin(LONG_HAIR)].map((g) => g.slice(0, HEAD_ROWS));
  return paint([...head, autoShadeSkin(RING_TORSO)], ringPalette(look), BODY_W, BODY_H);
}

export function composeRingLimb(kind: LimbKind, look: FaceLook): (string | null)[][] {
  const g = autoShadeSkin(RING_LIMBS[kind]);
  return paint([g], ringPalette(look), g[0].length, g.length);
}
