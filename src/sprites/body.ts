/**
 * Full-body fighters: the face's head on a torso in shorts, with arms (upper arm + gloved forearm) and legs as
 * separate sprites so they can swing from their joints. Extra palette keys on top of face.ts:
 *
 *   C shorts   c shorts shadow   G glove   g glove shadow   L glove shine
 * and for the referee's uniform:
 *   K shirt    k shirt seam      W badge   P trousers       p trouser crease   Q shoes   N latex glove   n its shadow
 *
 * All coordinates are sprite pixels; the fighter stands with its feet at FEET and faces +x (the lead side).
 */

import { faceLayers, lookPalette, mix, paint, type FaceDamage, type FaceLook, type Grid } from "./face";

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

const TORSO: Grid = [
  ...Array<string>(29).fill(""),
  "........ooSSSSSSSSSSSSoo",
  ".......oSSSSSSSSSSSSSSSSo",
  "......oSSSSSSSSSSSSSSSSSSo",
  "......oSSSSSSSSSSSSSSSSSSo",
  "......oSSssssssSSssssssSSo",
  ".......oSSSSSSSsSSSSSSSSo",
  ".......oSSSSSSSsSSSSSSSSo",
  ".......oSSSSSsssssSSSSSSo",
  "........oSSSSSSsSSSSSSSo",
  "........occccccccccccccco",
  ".......oCCCCCCCCCCCCCCCCo",
  ".......oCCCCCCCCCCCCCCCCo",
  ".......oCCCCCCCccCCCCCCCo",
  ".......oCCCCCCCooCCCCCCCo",
  ".......oooooooo..oooooooo",
];

/** Limb sprites hang straight down from their pivot, which sits at (width / 2, 0). */
export const LIMBS = {
  upperArm: [
    ".oSSo.",
    "oSSSso",
    "oSSSso",
    "oSSSso",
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
    "oGGGgo",
    "oGLGgo",
    "oGGGgo",
    "oGGGgo",
    ".oooo.",
  ],
  /** Drawn in front of the body, so the top is a shorts leg that covers the join when it kicks. */
  leg: [
    "oCCCCco",
    "oCCCCco",
    "ooooooo",
    ".oSSso.",
    ".oSSso.",
    ".oSSso.",
    ".oSSso.",
    ".oSSso.",
    ".oSSso.",
    ".oSSso.",
    ".oSSsoo",
    ".oSSSSo",
    ".oooooo",
  ],
} satisfies Record<string, Grid>;
export type LimbKind = keyof typeof LIMBS;

/** A corner colour (blue / red) dresses the shorts and gloves. */
function kitPalette(look: FaceLook, corner: string): Record<string, string> {
  return {
    ...lookPalette(look),
    C: mix(corner, "#000000", 0.15),
    c: mix(corner, "#000000", 0.45),
    G: corner,
    g: mix(corner, "#000000", 0.35),
    L: mix(corner, "#ffffff", 0.45),
  };
}

function autoShadeSkin(g: Grid): Grid {
  return g.map((row) => [...row].map((c, x) => (c === "S" && (row[x + 1] === "o" || row[x + 1] === ".") ? "s" : c)).join(""));
}

const SHADED_TORSO = autoShadeSkin(TORSO);

/** Head, torso and shorts (no limbs), BODY_W × BODY_H. */
export function composeBody(look: FaceLook, damage: FaceDamage, corner: string, asleep = false): (string | null)[][] {
  const head = faceLayers(look, damage, asleep).map((g) => g.slice(0, HEAD_ROWS));
  return paint([...head, SHADED_TORSO], kitPalette(look, corner), BODY_W, BODY_H);
}

export function composeLimb(kind: LimbKind, look: FaceLook, corner: string): (string | null)[][] {
  const g = LIMBS[kind];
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

function coachPalette(look: FaceLook, corner: string): Record<string, string> {
  return {
    ...uniformPalette(look),
    K: mix(corner, "#000000", 0.25),
    k: mix(corner, "#000000", 0.5),
    W: "#ffffff",
    N: "#f2f2f2",
    n: "#c9c9c9",
  };
}

export function composeCoachBody(look: FaceLook, corner: string): (string | null)[][] {
  const head = faceLayers(look).map((g) => g.slice(0, HEAD_ROWS));
  return paint([...head, REF_TORSO], coachPalette(look, corner), BODY_W, BODY_H);
}

export function composeCoachLimb(kind: LimbKind, look: FaceLook, corner: string): (string | null)[][] {
  const g = REF_LIMBS[kind];
  return paint([g], coachPalette(look, corner), g[0].length, g.length);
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
