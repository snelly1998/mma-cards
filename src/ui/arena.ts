// Painting the arena around the cage (or the boxing ring, whose stands are square like it): a lit floor, tiered stands in rings all the way round (fans behind the cage face
// the camera, fans in front are seen from behind, watching the fight), with the commentary team sat in the front row at
// the front right and the red-faced guy at his monitor at the back left, blending in with everyone else. Pure canvas
// drawing; Crowd.tsx owns the layers and the behaviour. Wrestling's different: a school gym, a wooden floor and a few
// rows of bleachers up against a painted block wall.

import { composeFace, faceLayers, lookPalette, mix, paint, randomLook } from "../sprites/face";
import type { FaceLook, Grid } from "../sprites/face";
import { nextRandom } from "../engine/rng";
import { TUNNEL } from "./fightNight";

/** Fans are spread over this many bobbing layers (behind the cage, and again in front), so they move as individuals. */
export const LAYERS = 4;

/** Where the cage's mat sits on screen, in arena px: its centre, corner radius, and how squashed the floor is. */
export interface CageGeometry {
  cx: number;
  cy: number;
  /** Corner radius of the hexagonal mat (half its width). */
  r: number;
  /** Vertical squash of the floor (screen y per floor unit). */
  tilt: number;
  /** 6 for the cage's hexagon (corners left and right), 4 for a square ring or mat (corners on the diagonals). */
  sides: number;
}

/** A packed arena, or a school gym's few rows of bleachers. */
export type Hall = "arena" | "gym";
/** Rows of bleachers in the gym. */
const GYM_ROWS = 3;

/** One fan: which layer (front = drawn over the cage) and the top-centre of their head. */
export interface Fan {
  layer: number;
  front: boolean;
  x: number;
  top: number;
  size: number;
}

/** A commentator's seat: where their bubble goes, and which layer they bob with. */
export interface Seat {
  x: number;
  top: number;
  layer: number;
  front: boolean;
}

export interface ArenaPaint {
  fans: Fan[];
  /** The three commentators, left to right: the bald white guy, the big bald guy, the blonde. */
  desk: Seat[];
}

// Full #rrggbb: `mix` (used to shade them for depth) only reads six-digit colours.
const SHIRTS = ["#aa3333", "#333355", "#22aa55", "#aaaa33", "#666666", "#dddddd", "#224488", "#882244", "#222222", "#cc6633", "#555555", "#337733", "#bb5566", "#44aaaa"];
const SHADES = 8;

type Sprite = HTMLCanvasElement;

function gridCanvas(grid: (string | null)[][]): Sprite {
  const c = document.createElement("canvas");
  c.width = grid[0].length;
  c.height = grid.length;
  const ctx = c.getContext("2d")!;
  grid.forEach((row, y) => row.forEach((col, x) => {
    if (!col) return;
    ctx.fillStyle = col;
    ctx.fillRect(x, y, 1, 1);
  }));
  return c;
}

/** A copy of `src` darkened by `amount` (0–1), keeping its transparency. */
function shaded(src: Sprite, amount: number): Sprite {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = `rgba(6, 7, 10, ${amount})`;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

/** The back of a head: the head's outline filled with hair (or skin, for the bald), the neck in skin. */
function backOfHead(look: FaceLook): (string | null)[][] {
  const head = faceLayers(look)[0];
  const skin = lookPalette(look);
  const hair = look.hair === "bald" ? skin : { ...skin, S: skin.H, s: skin.d, h: skin.H };
  const top = paint([head], hair, 32, 32);
  const neck = paint([head], skin, 32, 32);
  return top.map((row, y) => (y >= 25 ? neck[y] : row));
}

let sprites: { faces: Sprite[][]; backs: Sprite[][] } | null = null;
/** A few dozen fans, each pre-drawn at every depth shade: facing the camera, and from behind. */
function fanSprites() {
  if (sprites) return sprites;
  let seed = 7331;
  const faces: Sprite[][] = [];
  const backs: Sprite[][] = [];
  for (let i = 0; i < 32; i++) {
    const r = randomLook(seed);
    seed = r.state;
    const face = gridCanvas(composeFace(r.look));
    const back = gridCanvas(backOfHead(r.look));
    faces.push(Array.from({ length: SHADES }, (_, k) => shaded(face, 0.3 + k * 0.07)));
    backs.push(Array.from({ length: SHADES }, (_, k) => shaded(back, 0.4 + k * 0.06)));
  }
  return (sprites = { faces, backs });
}

/** Floor point → screen, lifted `rise` px (tiers climb away from the cage). */
function project(g: CageGeometry, x: number, y: number, rise = 0) {
  return { x: g.cx + x, y: g.cy + y * g.tilt - rise };
}

/** The angle of corner `i` of the mat's outline: from +x for the hexagon, from the diagonal for a square. */
const cornerAngle = (g: CageGeometry, i: number) => (2 * Math.PI * i) / g.sides + (g.sides === 4 ? Math.PI / 4 : 0);

/** Points spaced about `step` apart around the mat's outline grown to corner radius `rho`. */
function hexRing(g: CageGeometry, rho: number, step: number, rand: () => number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < g.sides; i++) {
    const a = cornerAngle(g, i);
    const b = cornerAngle(g, i + 1);
    const [ax, ay, bx, by] = [rho * Math.cos(a), rho * Math.sin(a), rho * Math.cos(b), rho * Math.sin(b)];
    const n = Math.max(1, Math.round((2 * rho * Math.sin(Math.PI / g.sides)) / step));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.3 + rand() * 0.4) / n;
      out.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t });
    }
  }
  return out;
}

function hexPath(ctx: CanvasRenderingContext2D, g: CageGeometry, rho: number) {
  ctx.beginPath();
  for (let i = 0; i < g.sides; i++) {
    const a = cornerAngle(g, i);
    const p = project(g, rho * Math.cos(a), rho * Math.sin(a));
    if (i) ctx.lineTo(p.x, p.y);
    else ctx.moveTo(p.x, p.y);
  }
  ctx.closePath();
}

// ---------- The commentary desk and the monitor guy ----------

/** Long hair for the blonde commentator: a fringe, down past the shoulders. */
const LONG_HAIR: Grid = (() => {
  const lines: [number, string][] = [
    [3, "...........oooooooooo"],
    [4, ".........ooHHHHHHHHHHoo"],
    [5, "........oHHHHHHHHHHHHHHo"],
    [6, ".......oHHHHHHHHHHHHHHHHo"],
    [7, "......oHHHHHHHHdHHHHHHHHHo"],
    [8, ".....oHHHHHHHHHHHHHHHHHHHHo"],
    [9, ".....oHHHdddddddddddddddHHo"],
  ];
  for (let y = 10; y <= 24; y++) lines.push([y, "....oHHo" + ".".repeat(16) + "oHHo"]);
  for (let y = 25; y <= 27; y++) lines.push([y, "...oHHHo" + ".".repeat(16) + "oHHHo"]);
  lines.push([28, "...ooo" + ".".repeat(18) + "ooo"]);
  const out = Array<string>(32).fill(".".repeat(32));
  for (const [y, l] of lines) out[y] = l.padEnd(32, ".");
  return out;
})();

/** The commentary team, from behind (they face the cage like everyone in the front stands). */
const COMMENTATORS: { look: FaceLook; long?: boolean; wide?: boolean }[] = [
  { look: { skin: "pale", hair: "bald", hairColor: "brown", tattoo: "none" } },
  { look: { skin: "dark", hair: "bald", hairColor: "black", tattoo: "none" }, wide: true },
  { look: { skin: "light", hair: "buzz", hairColor: "blonde", tattoo: "none" }, long: true },
];

const special = new Map<string, Sprite[]>();
/** A one-off crowd member's sprite, pre-shaded like the fans around them. */
function specialSprite(key: string, make: () => (string | null)[][], darken: (k: number) => number): Sprite[] {
  let list = special.get(key);
  if (!list) {
    const base = gridCanvas(make());
    list = Array.from({ length: SHADES }, (_, k) => shaded(base, darken(k)));
    special.set(key, list);
  }
  return list;
}
const faceShade = (k: number) => 0.3 + k * 0.07;
const backShade = (k: number) => 0.4 + k * 0.06;

type ShirtStyle = "plain" | "stripe" | "logo" | "suit";
/** Torso sprites start this far down the 32-row face grid (covering its bare shoulders) and run this many rows. */
const TORSO_AT = 29;
const TORSO_ROWS = 12;

/**
 * A torso in pixel art, 32 wide like the heads: sloped shoulders, an outline, a lit left side and shaded right, sleeve
 * seams, and a crew neck (from the front) or a collar line (from behind). Styles add a stripe, a chest logo, or a
 * suit (jacket, white shirt, tie).
 */
function torsoGrid(front: boolean, style: ShirtStyle): string[] {
  const rows: string[] = [];
  for (let r = 0; r < TORSO_ROWS; r++) {
    const hw = r === 0 ? 11 : r === 1 ? 12 : 13;
    const row = Array<string>(32).fill(".");
    for (let c = 16 - hw; c < 16 + hw; c++) row[c] = "C";
    row[16 - hw] = "o";
    row[15 + hw] = "o";
    if (r >= 1) row[17 - hw] = "H";
    for (let c = 12 + hw; c < 15 + hw; c++) if (r >= 1) row[c] = "D";
    if (r >= 2) {
      row[19 - hw] = "D";
      row[12 + hw] = "D";
    }
    if (front) {
      if (r === 0) for (let c = 13; c < 19; c++) row[c] = ".";
      if (r === 1) for (let c = 13; c < 19; c++) row[c] = "N";
    } else if (r === 0) for (let c = 12; c < 20; c++) row[c] = "N";
    if (style === "stripe" && (r === 6 || r === 7)) for (let c = 17 - hw; c < 15 + hw; c++) row[c] = "A";
    if (style === "logo" && front && r >= 4 && r <= 6) for (let c = 18; c < 21; c++) row[c] = "A";
    if (style === "suit" && front) {
      // White shirt in a V, a red tie down it, lapels either side.
      const v = Math.max(0, 3 - Math.floor(r / 2));
      for (let c = 15 - v; c <= 16 + v; c++) if (r <= 7) row[c] = "W";
      if (r >= 1 && r <= 9) {
        row[15] = "T";
        row[16] = "T";
      }
      if (r <= 7) {
        row[14 - v] = "N";
        row[17 + v] = "N";
      }
    }
    rows.push(row.join(""));
  }
  return rows;
}

const torsos = new Map<string, Sprite[]>();
/** A torso in `color`, pre-shaded at every depth like the heads. */
function torsoSprite(front: boolean, style: ShirtStyle, color: string, darken: (k: number) => number): Sprite[] {
  const key = `${front}/${style}/${color}`;
  let list = torsos.get(key);
  if (!list) {
    const palette: Record<string, string> = {
      C: color, D: mix(color, "#000000", 0.3), H: mix(color, "#ffffff", 0.18), o: mix(color, "#000000", 0.65),
      N: mix(color, "#000000", 0.45), A: mix(color, "#ffffff", 0.6), W: "#e8e8e8", T: "#8a1c1c",
    };
    const grid = torsoGrid(front, style).map((row) => [...row].map((c) => (c === "." ? null : palette[c])));
    const base = gridCanvas(grid);
    list = Array.from({ length: SHADES }, (_, k) => shaded(base, darken(k)));
    torsos.set(key, list);
  }
  return list;
}

/** A crowd member: head, then torso over the head sprite's bare shoulders. `wide` stretches them sideways. */
function drawPerson(lc: CanvasRenderingContext2D, cx: number, top: number, size: number, head: Sprite, torso: Sprite, wide = 1) {
  const w = Math.round(size * wide);
  const x = Math.round(cx - w / 2);
  lc.drawImage(head, x, top, w, size);
  lc.drawImage(torso, x, Math.round(top + (size * TORSO_AT) / 32), w, Math.round((size * TORSO_ROWS) / 32));
}

function commentatorSprite(i: number): Sprite[] {
  const { look, long } = COMMENTATORS[i];
  return specialSprite(`commentator${i}`, () => {
    const head = backOfHead(look);
    if (!long) return head;
    // Long hair falling past the shoulders, seen from behind.
    const hair = paint([LONG_HAIR], { ...lookPalette(look), S: lookPalette(look).H }, 32, 32);
    return head.map((row, y) => row.map((c, x) => hair[y][x] ?? c));
  }, backShade);
}

/** The red-faced guy: pale, bald and flushed right up to the top of his head. */
function redFaceSprite(): Sprite[] {
  return specialSprite("redface", () => {
    const look: FaceLook = { skin: "pale", hair: "bald", hairColor: "brown", tattoo: "none" };
    return paint(faceLayers(look), lookPalette(look), 32, 32).map((row) =>
      row.map((c) => (c && c !== "#111111" && c !== "#ffffff" && c !== "#2b1a12" ? mix(c, "#d23a2a", 0.85) : c)),
    );
  }, faceShade);
}

// ---------- Tables (static: they don't bob with the crowd) ----------

type Pt = { x: number; y: number };

function quad(ctx: CanvasRenderingContext2D, pts: Pt[], fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
  ctx.closePath();
  ctx.fill();
}

/** Unit vectors for a row: `u` along it (left to right), `v` across it, pointing down the screen (toward the camera). */
function rowFrame(a: Pt, b: Pt) {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const v = u.x >= 0 ? { x: -u.y, y: u.x } : { x: u.y, y: -u.x };
  return { u, v };
}

/**
 * The commentary table, on the cage side of the three of them: a tabletop along their row with a gold edge toward the
 * cage, its front face (mostly hidden behind them), and the silver backs of their laptops with a glowing logo.
 */
function paintCommentaryTable(ctx: CanvasRenderingContext2D, seats: Slot[]) {
  const s = seats[1].size;
  const [a, c] = [seats[0], seats[seats.length - 1]];
  const { u, v } = rowFrame(a, c);
  const lift = s * 0.72;
  // Floor point (along the row from the first seat, across it) → the tabletop's height above it.
  const at = (along: number, across: number, up = lift): Pt => ({ x: a.x + u.x * along + v.x * across, y: a.y + u.y * along + v.y * across - up });
  const span = Math.hypot(c.x - a.x, c.y - a.y);
  const [l, r] = [-s * 0.95, span + s * 0.95];
  const [far, near] = [-s * 0.62, s * 0.02];
  // Front face first (behind the top from this angle), then the top, its cage-side gold edge and a lighter lip.
  quad(ctx, [at(l, near), at(r, near), at(r, near, lift - s * 0.28), at(l, near, lift - s * 0.28)], "#101216");
  quad(ctx, [at(l, far), at(r, far), at(r, near), at(l, near)], "#2b303a");
  quad(ctx, [at(l, far), at(r, far), at(r, far + s * 0.07), at(l, far + s * 0.07)], "#c9a13a");
  quad(ctx, [at(l, near - s * 0.05), at(r, near - s * 0.05), at(r, near), at(l, near)], "#3c4250");
  // Laptops, lids up facing each commentator: we see their backs, silver, with a lit logo.
  for (const seat of seats) {
    const along = (seat.x - a.x) * u.x + (seat.y - a.y) * u.y;
    const base = at(along, -s * 0.32);
    const w = s * 0.52;
    const h = s * 0.34;
    quad(ctx, [at(along - w / 2, -s * 0.2), at(along + w / 2, -s * 0.2), at(along + w / 2, -s * 0.42), at(along - w / 2, -s * 0.42)], "#1d2027");
    ctx.fillStyle = "#9aa0ab";
    ctx.fillRect(Math.round(base.x - w / 2), Math.round(base.y - h), Math.round(w), Math.round(h));
    ctx.fillStyle = "#6c717b";
    ctx.fillRect(Math.round(base.x - w / 2), Math.round(base.y - 1), Math.round(w), 1);
    ctx.fillStyle = "#f4f7ff";
    ctx.fillRect(Math.round(base.x - 1), Math.round(base.y - h * 0.62), 2, 2);
  }
}

/**
 * The monitor guy's table, in front of him (between him and the camera), with his monitor on it turned toward him:
 * the back of it, a sliver of glowing screen at its edge, and its light on the tabletop and his face.
 */
function paintMonitorTable(ctx: CanvasRenderingContext2D, guy: Slot, row: Slot[]) {
  const s = guy.size;
  const i = row.indexOf(guy);
  const { u, v } = rowFrame(row[Math.max(0, i - 1)], row[Math.min(row.length - 1, i + 1)]);
  // Lap height: the top covers his lower torso, never his face.
  const lift = s * 0.28;
  const at = (along: number, across: number, up = lift): Pt => ({ x: guy.x + u.x * along + v.x * across, y: guy.y + u.y * along + v.y * across - up });
  const [l, r] = [-s * 0.8, s * 1.6];
  const [far, near] = [s * 0.08, s * 0.5];
  quad(ctx, [at(l, far), at(r, far), at(r, near), at(l, near)], "#2b303a");
  quad(ctx, [at(l, near), at(r, near), at(r, near, lift - s * 0.3), at(l, near, lift - s * 0.3)], "#16181d");
  quad(ctx, [at(l, near - s * 0.05), at(r, near - s * 0.05), at(r, near), at(l, near)], "#3c4250");
  // A pool of screen light on the table.
  const pool = at(s * 1.0, s * 0.22);
  const glow = ctx.createRadialGradient(pool.x, pool.y, 1, pool.x, pool.y, s * 0.9);
  glow.addColorStop(0, "rgba(110, 170, 240, 0.35)");
  glow.addColorStop(1, "rgba(110, 170, 240, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(Math.round(pool.x - s), Math.round(pool.y - s), Math.round(s * 2), Math.round(s * 2));
  // The monitor, beside him (clear of his face): stand, the back of the screen, and its glowing edge toward him.
  const m = at(s * 1.05, s * 0.2);
  const mw = s * 0.62;
  const mh = s * 0.46;
  ctx.fillStyle = "#2a2e36";
  ctx.fillRect(Math.round(m.x - s * 0.05), Math.round(m.y - s * 0.16), Math.round(s * 0.1), Math.round(s * 0.16));
  ctx.fillRect(Math.round(m.x - mw / 2), Math.round(m.y - s * 0.16 - mh), Math.round(mw), Math.round(mh));
  ctx.fillStyle = "#6fb3ff";
  ctx.fillRect(Math.round(m.x - mw / 2), Math.round(m.y - s * 0.16 - mh), 2, Math.round(mh));
  ctx.fillRect(Math.round(m.x - mw / 2), Math.round(m.y - s * 0.16 - mh), Math.round(mw), 1);
  // And its glow on his face.
  const face = { x: guy.x, y: guy.y - s * 1.3 + s * 0.45 };
  const cast = ctx.createRadialGradient(face.x + s * 0.2, face.y, 1, face.x, face.y, s * 0.7);
  cast.addColorStop(0, "rgba(120, 180, 255, 0.18)");
  cast.addColorStop(1, "rgba(120, 180, 255, 0)");
  ctx.fillStyle = cast;
  ctx.fillRect(Math.round(face.x - s), Math.round(face.y - s), Math.round(s * 2), Math.round(s * 2));
}

/**
 * The walkway out to the tunnel: a lit runner with LED strips down its edges on the floor (`floor`), low barriers
 * either side of it (`rails`), and, if its far end is in view, the tunnel mouth glowing in the stands.
 */
function paintTunnel(floor: CanvasRenderingContext2D, rails: CanvasRenderingContext2D, g: CageGeometry, from: number, dir: Pt, half: number, w: number, h: number) {
  const across = { x: -dir.y, y: dir.x };
  const at = (along: number, side: number, up = 0): Pt => ({
    x: g.cx + dir.x * along + across.x * side,
    y: g.cy + (dir.y * along + across.y * side) * g.tilt - up,
  });
  const end = g.r * TUNNEL.mouth;
  quad(floor, [at(from * 0.97, -half), at(end, -half), at(end, half), at(from * 0.97, half)], "#3a3f4a");
  quad(floor, [at(from * 0.97, -half * 0.55), at(end, -half * 0.55), at(end, half * 0.55), at(from * 0.97, half * 0.55)], "#5a2226");
  for (const side of [-half * 0.9, half * 0.9]) {
    floor.strokeStyle = "#9fd0ff";
    floor.lineWidth = Math.max(1, g.r * 0.006);
    floor.beginPath();
    const [a, b] = [at(from, side), at(end, side)];
    floor.moveTo(a.x, a.y);
    floor.lineTo(b.x, b.y);
    floor.stroke();
  }
  // Barriers along both sides: a rail on short posts.
  const post = g.r * 0.05;
  rails.strokeStyle = "#8a909b";
  rails.lineWidth = Math.max(1, g.r * 0.008);
  for (const side of [-half * 1.05, half * 1.05]) {
    const [a, b] = [at(from * 1.02, side, post), at(end, side, post)];
    rails.beginPath();
    rails.moveTo(a.x, a.y);
    rails.lineTo(b.x, b.y);
    rails.stroke();
    for (let d = from * 1.02; d < end; d += g.r * 0.18) {
      const [p, q] = [at(d, side), at(d, side, post)];
      rails.beginPath();
      rails.moveTo(p.x, p.y);
      rails.lineTo(q.x, q.y);
      rails.stroke();
    }
  }
  // The tunnel mouth, when the screen reaches that far: a dark arch with a lit frame.
  const m = at(end, 0);
  if (m.x > -g.r * 0.2 && m.x < w + g.r * 0.2 && m.y > -g.r * 0.2 && m.y < h + g.r * 0.2) {
    const mw = half * 2.6;
    const mh = g.r * 0.34;
    rails.fillStyle = "#050608";
    rails.fillRect(Math.round(m.x - mw / 2), Math.round(m.y - mh), Math.round(mw), Math.round(mh));
    rails.strokeStyle = "#c9a13a";
    rails.lineWidth = Math.max(2, g.r * 0.012);
    rails.strokeRect(Math.round(m.x - mw / 2), Math.round(m.y - mh), Math.round(mw), Math.round(mh));
  }
}

// ---------- The school gym ----------

/** Gym floor: varnished maple boards, a painted court line, all lit evenly. */
function paintGymFloor(ctx: CanvasRenderingContext2D, g: CageGeometry, w: number, h: number, base: number) {
  ctx.fillStyle = "#c79a5f";
  ctx.fillRect(0, 0, w, h);
  // Boards run left to right; their ends are staggered.
  const board = Math.max(4, Math.round(base * 0.32));
  for (let y = 0, row = 0; y < h; y += board, row++) {
    ctx.fillStyle = row % 3 === 0 ? "rgba(120, 72, 30, 0.12)" : row % 3 === 1 ? "rgba(255, 230, 190, 0.08)" : "rgba(0, 0, 0, 0)";
    ctx.fillRect(0, y, w, board);
    ctx.fillStyle = "rgba(90, 52, 20, 0.28)";
    ctx.fillRect(0, y, w, 1);
    for (let x = ((row * 37) % 5) * base * 0.9; x < w; x += base * 4.5) ctx.fillRect(Math.round(x), y, 1, board);
  }
  // A basketball court's line, round the mat at a distance.
  ctx.strokeStyle = "rgba(250, 250, 250, 0.55)";
  ctx.lineWidth = Math.max(2, base * 0.12);
  const lx = g.r * 1.7;
  const ly = g.r * 1.15 * g.tilt;
  ctx.strokeRect(Math.round(g.cx - lx), Math.round(g.cy - ly), Math.round(lx * 2), Math.round(ly * 2));
  // Soft light from the high windows.
  const glow = ctx.createRadialGradient(g.cx, g.cy, g.r * 0.3, g.cx, g.cy, Math.max(w, h));
  glow.addColorStop(0, "rgba(255, 245, 225, 0.12)");
  glow.addColorStop(1, "rgba(40, 25, 10, 0.25)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}

/**
 * The back of the gym: a painted block wall with a stripe and championship banners, down to the top row of the
 * bleachers, and the bleachers' benches under each row of fans in the back half (the rest sit on folding chairs).
 */
function paintGymStands(ctx: CanvasRenderingContext2D, g: CageGeometry, all: Slot[], floorR: number, base: number, w: number) {
  const backRow = all.filter((f) => !f.front);
  const wallFoot = Math.round(Math.min(g.cy - g.r * g.tilt * 1.3, ...backRow.map((f) => f.y - f.size * 1.5)));
  if (wallFoot > 0) {
    ctx.fillStyle = "#ddd5c4";
    ctx.fillRect(0, 0, w, wallFoot);
    const bh = Math.max(5, Math.round(base * 0.55));
    const bw = bh * 2;
    ctx.fillStyle = "rgba(60, 50, 35, 0.13)";
    for (let y = wallFoot, row = 0; y > 0; y -= bh, row++) {
      ctx.fillRect(0, y, w, 1);
      for (let x = (row % 2) * (bw / 2); x < w; x += bw) ctx.fillRect(Math.round(x), y - bh, 1, bh);
    }
    // The school's stripe, and a dark baseboard where the wall meets the floor.
    const stripe = Math.round(wallFoot * 0.55);
    ctx.fillStyle = "#7a1f2b";
    ctx.fillRect(0, stripe, w, Math.max(4, Math.round(base * 0.45)));
    ctx.fillStyle = "#c9a13a";
    ctx.fillRect(0, stripe + Math.max(4, Math.round(base * 0.45)), w, Math.max(1, Math.round(base * 0.1)));
    ctx.fillStyle = "#4a3f33";
    ctx.fillRect(0, wallFoot - Math.max(2, Math.round(base * 0.2)), w, Math.max(2, Math.round(base * 0.2)));
    // Banners hung up high: last few years' state titles.
    const bannerW = base * 2.2;
    const bannerH = Math.min(stripe - 4, base * 3);
    if (bannerH > base) {
      const years = ["2019", "2021", "2022", "2024"];
      const n = Math.max(1, Math.min(years.length, Math.floor(w / (bannerW * 3))));
      ctx.textAlign = "center";
      for (let i = 0; i < n; i++) {
        const x = Math.round(((i + 0.5) * w) / n - bannerW / 2);
        const y = 2;
        ctx.fillStyle = i % 2 ? "#c9a13a" : "#7a1f2b";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + bannerW, y);
        ctx.lineTo(x + bannerW, y + bannerH);
        ctx.lineTo(x + bannerW / 2, y + bannerH * 0.82);
        ctx.lineTo(x, y + bannerH);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = i % 2 ? "#7a1f2b" : "#f3e6c4";
        ctx.font = `800 ${Math.max(6, Math.round(base * 0.42))}px system-ui, sans-serif`;
        ctx.fillText("STATE", x + bannerW / 2, y + bannerH * 0.3);
        ctx.fillText("CHAMPS", x + bannerW / 2, y + bannerH * 0.48);
        ctx.fillText(years[i], x + bannerW / 2, y + bannerH * 0.68);
      }
    }
  }
  // Benches: aluminium planks under each row behind the mat, following the row's rise.
  for (let ring = 0; ring < GYM_ROWS; ring++) {
    const rho = floorR * 1.06 + ring * base * 1.05;
    const pts: Pt[] = [];
    for (const p of hexRing(g, rho, base * 0.5, () => 0.5)) {
      const depth = p.y / rho;
      if (depth > 0.1) {
        if (pts.length) drawBench(ctx, pts.splice(0), base);
        continue;
      }
      const rise = ring * base * 0.55 * Math.max(0, 0.6 - depth);
      const size = base * (0.9 + depth * 0.3);
      pts.push({ x: g.cx + p.x, y: g.cy + p.y * g.tilt - rise - size * 0.05 });
    }
    if (pts.length) drawBench(ctx, pts, base);
  }
}

function drawBench(ctx: CanvasRenderingContext2D, pts: Pt[], base: number) {
  if (pts.length < 2) return;
  for (const [color, dy, width] of [["#5d636c", base * 0.32, base * 0.3], ["#b5bbc4", 0, base * 0.22]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y + dy) : ctx.moveTo(q.x, q.y + dy)));
    ctx.stroke();
  }
}

// ---------- The whole arena ----------

interface Slot {
  x: number;
  y: number;
  size: number;
  front: boolean;
  ring: number;
  shade: number;
  sprite: number;
  shirt: string;
  style: ShirtStyle;
  layer: number;
  /** Someone in particular sitting here: one of the commentators, or the monitor guy. */
  who?: "commentator0" | "commentator1" | "commentator2" | "redface";
}

/**
 * Paint everything. `back` sits behind the cage (the floor and barrier), `backLayers` hold the fans behind the cage's
 * centre line, `fixtures` the tables (which don't bob with the crowd), and `frontLayers` the fans in front of the
 * cage (drawn over it, but never over the mat). The commentators
 * sit in the front row at the front right, the monitor guy in the front row at the back left — the same size and
 * facing the same way as the fans around them. Returns every fan's seat and the commentators'.
 */
export function paintArena(back: HTMLCanvasElement, backLayers: HTMLCanvasElement[], fixtures: HTMLCanvasElement, frontLayers: HTMLCanvasElement[], w: number, h: number, g: CageGeometry, hall: Hall = "arena"): ArenaPaint {
  for (const c of [back, ...backLayers, fixtures, ...frontLayers]) {
    c.width = w;
    c.height = h;
  }
  const ctx = back.getContext("2d")!;
  const bl = backLayers.map((c) => c.getContext("2d")!);
  const fx = fixtures.getContext("2d")!;
  const fl = frontLayers.map((c) => c.getContext("2d")!);
  for (const c of [ctx, ...bl, fx, ...fl]) c.imageSmoothingEnabled = false;
  let seed = 90210;
  const rand = () => {
    const r = nextRandom(seed);
    seed = r.state;
    return r.value;
  };

  const gym = hall === "gym";
  // Fan size follows the board's scale; nearer the camera (lower on screen) is bigger.
  const base = Math.max(12, g.r * 0.062);
  const floorR = g.r * (gym ? 1.12 : 1.24);
  if (gym) paintGymFloor(ctx, g, w, h, base);
  else {
    // The dark bowl, then the floor around the cage, lit from above, and the barrier wall at its edge.
    ctx.fillStyle = "#0b0c0f";
    ctx.fillRect(0, 0, w, h);
    const light = ctx.createRadialGradient(g.cx, g.cy, g.r * 0.4, g.cx, g.cy, floorR * 1.1);
    light.addColorStop(0, "#2c3039");
    light.addColorStop(1, "#15171c");
    ctx.fillStyle = light;
    hexPath(ctx, g, floorR);
    ctx.fill();
    ctx.strokeStyle = "#3a3e47";
    ctx.lineWidth = Math.max(2, g.r * 0.012);
    hexPath(ctx, g, floorR);
    ctx.stroke();
  }

  // Rings of fans, from the barrier outward until they're off screen. Rows climb as they go back (up the screen)
  // and flatten out toward the front, so the front stands never rise into the cage.
  const { faces, backs } = fanSprites();
  const all: Slot[] = [];
  for (let ring = 0; ring < (gym ? GYM_ROWS : 60); ring++) {
    const rho = floorR * 1.06 + ring * base * 1.05;
    let visible = false;
    // The gym's not full: a seat here and there's empty.
    for (const p of hexRing(g, rho, base * 1.0, rand).filter(() => !gym || rand() < 0.6)) {
      const depth = p.y / rho; // -1 at the back, +1 at the front
      const rise = ring * base * 0.55 * Math.max(0, 0.6 - depth);
      const s = project(g, p.x, p.y, rise);
      const size = Math.round(base * (0.9 + depth * 0.3) * Math.max(0.7, 1 - ring * 0.012));
      if (s.x < -size || s.x > w + size || s.y < -size || s.y - size * 1.4 > h) continue;
      visible = true;
      const front = depth > 0.12;
      all.push({
        x: s.x, y: s.y, size, front, ring,
        // The gym's lights are on everyone; the arena's are on the cage, and the stands fade back into the dark.
        shade: Math.min(SHADES - 1, gym ? (front ? 1 : 0) : Math.floor(ring * 0.35 + (front ? 2 : 0))),
        sprite: Math.floor(rand() * faces.length),
        shirt: SHIRTS[Math.floor(rand() * SHIRTS.length)],
        style: ((r) => (r < 0.6 ? "plain" : r < 0.8 ? "stripe" : "logo"))(rand()) as ShirtStyle,
        layer: Math.floor(rand() * LAYERS),
      });
    }
    if (!visible && ring > 3) break;
  }

  // The walkway: a tunnel out through the stands from the cage door, clear of fans, so the fighters, cutmen and
  // everyone else walk in along it rather than through the crowd.
  const tunnelDir = { x: Math.cos(TUNNEL.angle), y: Math.sin(TUNNEL.angle) };
  const tunnelHalf = g.r * TUNNEL.halfWidth;
  const inTunnel = (f: Slot, pad: number) => {
    // Back in floor units: undo the tilt and the tiers' rise (fans in a tunnel's way sit low, near the front).
    const fx = f.x - g.cx;
    const fy = (f.y - g.cy) / g.tilt;
    const along = fx * tunnelDir.x + fy * tunnelDir.y;
    const across = -fx * tunnelDir.y + fy * tunnelDir.x;
    return along > floorR * 0.9 && Math.abs(across) < tunnelHalf + pad;
  };
  for (let k = all.length - 1; k >= 0; k--) if (inTunnel(all[k], all[k].size * 0.7)) all.splice(k, 1);
  if (gym) paintGymStands(ctx, g, all, floorR, base, w);
  paintTunnel(ctx, fx, g, floorR, tunnelDir, tunnelHalf, w, h);

  // Seat the regulars. The commentators: three neighbours in the front row, cage side, toward the front right.
  const onScreen = (f: Slot) => f.x > f.size && f.x < w - f.size && f.y < h - f.size * 0.2 && f.y - f.size * 1.4 > 0;
  const nearest = (list: Slot[], at: { x: number; y: number }) =>
    list.reduce<Slot | null>((best, f) => (!best || Math.hypot(f.x - at.x, f.y - at.y) < Math.hypot(best.x - at.x, best.y - at.y) ? f : best), null);
  // Best on the flat front edge, right of centre (a level row); if that's off screen, the diagonal front-right edge.
  const rho0 = floorR * 1.06;
  const frontRow = all.filter((f) => f.ring === 0 && f.front && onScreen(f)).sort((a, b) => a.x - b.x);
  const flatAt = project(g, rho0 * 0.3, rho0 * Math.cos(Math.PI / g.sides));
  const flat = nearest(frontRow.slice(1, -1), flatAt);
  const middle = flat && Math.hypot(flat.x - flatAt.x, flat.y - flatAt.y) < flat.size * 2
    ? flat
    : nearest(frontRow.slice(1, -1), project(g, rho0 * Math.cos(Math.PI * 0.2), rho0 * Math.sin(Math.PI * 0.2)));
  const deskSlots = middle ? frontRow.slice(frontRow.indexOf(middle) - 1, frontRow.indexOf(middle) + 2) : [];
  const deskLayer = deskSlots[0]?.layer ?? 0;
  // The monitor guy: front row of the stands behind the cage, back left.
  const guyAt = project(g, floorR * 1.1 * Math.cos(Math.PI * 1.22), floorR * 1.1 * Math.sin(Math.PI * 1.22));
  const backRow = all.filter((f) => f.ring === 0 && !f.front && onScreen(f)).sort((a, b) => a.x - b.x);
  const guy = nearest(backRow.slice(1, -1), guyAt);

  /**
   * Give someone their own spot: the direction their row runs (from their neighbours), everyone else cleared out of
   * a box around them (`along` either way, `ahead` toward the camera and `behind` away from it), and the floor
   * painted in where the fans were.
   */
  const setApart = (row: Slot[], at: Slot, keep: Slot[], along: number, behind: number, ahead: number) => {
    const i = row.indexOf(at);
    const [p, n] = [row[Math.max(0, i - 1)], row[Math.min(row.length - 1, i + 1)]];
    const len = Math.hypot(n.x - p.x, n.y - p.y) || 1;
    const u = { x: (n.x - p.x) / len, y: (n.y - p.y) / len };
    // Perpendicular, pointing down the screen (toward the camera).
    const v = u.x >= 0 ? { x: -u.y, y: u.x } : { x: u.y, y: -u.x };
    const local = (f: { x: number; y: number }) => ({ a: (f.x - at.x) * u.x + (f.y - at.y) * u.y, b: (f.x - at.x) * v.x + (f.y - at.y) * v.y });
    for (let k = all.length - 1; k >= 0; k--) {
      if (keep.includes(all[k])) continue;
      const q = local(all[k]);
      if (Math.abs(q.a) < along && q.b > -behind && q.b < ahead) all.splice(k, 1);
    }
    const corner = (a: number, b: number) => ({ x: at.x + u.x * a + v.x * b, y: at.y + u.y * a + v.y * b - at.size * 0.6 });
    const patch = [corner(-along, -behind), corner(along, -behind), corner(along, ahead), corner(-along, ahead)];
    // Lit concrete, light enough that dark skin and dark suits stand out against it.
    ctx.fillStyle = "#4a515e";
    ctx.beginPath();
    patch.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
    ctx.fill();
    return u;
  };

  if (middle && deskSlots.length === 3) {
    // The commentary team at their table: spaced a little wider than the crowd, with an aisle around them.
    const u = setApart(frontRow, middle, deskSlots, middle.size * 3.8, middle.size * 1.2, middle.size * 2.4);
    // Room for the big fella in the middle (twice as wide as anyone).
    const gap = middle.size * 1.75;
    deskSlots.forEach((f, i) => {
      f.who = `commentator${i}` as Slot["who"];
      f.layer = deskLayer;
      f.x = middle.x + u.x * gap * (i - 1);
      f.y = middle.y + u.y * gap * (i - 1);
      f.size = middle.size;
      // Cage side, under the lights: as bright as anyone in the building.
      f.shade = 0;
    });
  }
  if (guy) {
    setApart(backRow, guy, [guy], guy.size * 1.9, guy.size * 0.9, guy.size * 1.3);
    guy.who = "redface";
  }

  if (deskSlots.length === 3) paintCommentaryTable(fx, deskSlots);
  if (guy) paintMonitorTable(fx, guy, backRow);

  // Painter's order: further up the screen first, so nearer fans cover the shoulders of the ones behind them.
  all.sort((a, b) => a.y - b.y);
  const fans: Fan[] = [];
  const desk: Seat[] = [];
  for (const f of all) {
    const lc = (f.front ? fl : bl)[f.layer];
    const top = Math.round(f.y - f.size * 1.3);
    if (f.who?.startsWith("commentator")) {
      const i = Number(f.who.slice(-1));
      const wide = COMMENTATORS[i].wide ? 2 : 1;
      drawPerson(lc, f.x, top, f.size, commentatorSprite(i)[f.shade], torsoSprite(false, "plain", i === 2 ? "#3a2b4f" : "#1d2230", backShade)[f.shade], wide);
      // Headset band over the crown.
      lc.fillStyle = "#0a0a0c";
      lc.fillRect(Math.round(f.x - f.size * 0.3 * wide), Math.round(top + f.size * 0.2), Math.round(f.size * 0.6 * wide), Math.max(1, Math.round(f.size * 0.06)));
      desk[i] = { x: f.x, top: top + f.size * 0.12, layer: f.layer, front: true };
      continue;
    }
    if (f.who === "redface") {
      drawPerson(lc, f.x, top, f.size, redFaceSprite()[f.shade], torsoSprite(true, "suit", "#2d3440", faceShade)[f.shade]);
      continue;
    }
    const torso = torsoSprite(!f.front, f.style, f.shirt, f.front ? backShade : faceShade)[f.shade];
    drawPerson(lc, f.x, top, f.size, (f.front ? backs : faces)[f.sprite][f.shade], torso);
    fans.push({ layer: f.layer, front: f.front, x: f.x, top: top + f.size * 0.12, size: f.size });
  }
  return { fans, desk };
}
