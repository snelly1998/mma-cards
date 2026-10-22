import { hexEquals, hexToPixel, opponentOf } from "../engine";
import type { GameEvent, GameState, Hex } from "../engine";
import type { FaceLook } from "../sprites/face";
import type { Pose } from "./poses";
import { venueOf } from "./venue";

/** The third man in the cage, and how he starts a round: `opening` for the first, `round` for the rest. */
export interface Referee {
  look: FaceLook;
  opening: string;
  round: string;
}

export const REFEREES: Referee[] = [
  { look: { skin: "dark", hair: "dreads", hairColor: "black", tattoo: "none" }, opening: "Protect yourselves at all times! Fight!", round: "Fight!" },
  {
    look: { skin: "light", hair: "buzz", hairColor: "black", tattoo: "none", facialHair: "goatee" },
    opening: "Protect yourselves at all times! Get it on!",
    round: "Get it on!",
  },
  {
    look: { skin: "tan", hair: "bald", hairColor: "brown", tattoo: "none", facialHair: "handlebar" },
    opening: "Are you ready? Fight!",
    round: "Are you ready? Fight!",
  },
];

/** A referee for a new fight, at random. */
export function randomReferee(): Referee {
  return REFEREES[Math.floor(Math.random() * REFEREES.length)];
}

/** Hands low and relaxed, ready to jump in. */
export const REFEREE_REST: Pose = { rearUpper: 14, rearFore: -26, leadUpper: -14, leadFore: 26, rearLeg: 4, leadLeg: -4, lunge: 0 };
/** Pointing at the fighters while he tells them off. */
export const REFEREE_POINT: Partial<Pose> = { leadUpper: -100, leadFore: -8, lunge: 2 };

/**
 * Where the referee stands: a free hex a couple of hexes off the action, preferably behind it (so he doesn't block
 * the view), never on the line between the fighters, and staying put unless the fighters have moved away from him.
 */
export function refereeSpot(board: Hex[], state: GameState, size: number, prev: Hex | null): Hex {
  const [a, b] = state.fighters.map((f) => hexToPixel(f.hex, size));
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const step = size * Math.sqrt(3);
  let best = board[0];
  let bestScore = Infinity;
  for (const h of board) {
    if (state.fighters.some((f) => hexEquals(f.hex, h))) continue;
    const p = hexToPixel(h, size);
    let score = Math.abs(Math.hypot(p.x - mid.x, p.y - mid.y) / step - 1.7);
    if (p.y > mid.y + 5) score += 0.6;
    if (distToSegment(p, a, b) < step * 0.55) score += 3;
    if (Math.min(Math.hypot(p.x - a.x, p.y - a.y), Math.hypot(p.x - b.x, p.y - b.y)) < step * 1.05) score += 0.8;
    if (prev && !hexEquals(prev, h)) score += 0.45;
    if (score < bestScore) {
      best = h;
      bestScore = score;
    }
  }
  return best;
}

function distToSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

const LINES = {
  standing: [
    "Watch the eye pokes!",
    "Keep it clean!",
    "Watch the low blows!",
    "Close those fists!",
    "Protect yourselves!",
    "Let's see some action!",
    "Watch the fingers!",
    "Keep it legal!",
    "Nice and clean now!",
  ],
  clinch: [
    "Don't grab the cage!",
    "Hands off the fence!",
    "Work! Work!",
    "Don't hold the shorts!",
    "Watch the knees low!",
    "Work or I break you up!",
    "Fingers off the fence!",
  ],
  ground: [
    "Work!",
    "Keep working!",
    "Stay busy or I stand you up!",
    "Watch the back of the head!",
    "Improve position!",
    "Show me something!",
    "No small joints!",
  ],
  down: ["Get up! Get up!", "Defend yourself!", "I'm watching! I'm watching!", "Intelligently defend!"],
  stalemate: ["Work! Or I stand you up!", "Somebody do something!", "Come on, work!"],
  over: ["That's it! It's over!", "Stop! Stop! It's over!"],
  // Boxing: sending the other one off while he counts, and the ten.
  neutral: ["Neutral corner! Go!", "Go to a neutral corner!", "Neutral corner! Now!", "Corner! One! Two! Three!"],
  counted: ["…eight! Nine! TEN! You're out!", "Ten! That's it, it's over!", "…nine, ten! It's over!", "Ten! Wave it off! It's done!"],
  crit: ["Ooh! Watch it!", "That one hurt!"],
};

/** Small deterministic hash → [0,1), so a turn always gets the same line. */
function roll(seed: string): number {
  let h = 2166136261;
  for (let k = 0; k < seed.length; k++) h = Math.imul(h ^ seed.charCodeAt(k), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

const pick = (lines: string[], seed: string) => lines[Math.floor(roll(seed) * lines.length)];

/**
 * What the referee shouts after this turn's replay, if anything. Big moments always get a line (the finish, a
 * knockdown, a new round or position, a stalemate); otherwise he pipes up about half the time with something for the
 * position they're in.
 */
/** What he shouts in this phase: no cage to grab in a ring (he wants hands off the ropes) or on a mat. */
function lines(state: GameState): string[] {
  const all = LINES[state.phase];
  const venue = venueOf(state.config.ruleset);
  if (venue === "cage" || state.phase !== "clinch") return all;
  const rest = all.filter((l) => !/cage|fence/i.test(l));
  return venue === "ring" ? [...rest, "Hands off the ropes!", "Don't hold on the ropes!"] : [...rest, "Stay in the circle!", "Back to the centre!"];
}

export function refereeShout(state: GameState, events: GameEvent[] | null, referee: Referee): string | null {
  const seed = `${state.turn}/${state.log.length}`;
  if (state.winner !== null) {
    const end = events?.find((e) => e.type === "gameOver");
    return pick(end?.type === "gameOver" && end.countedOut ? LINES.counted : LINES.over, seed);
  }
  // The bell, before anyone has thrown anything: his opening line for the fight, his round line after that.
  if (!events) return state.turn === 0 ? referee.opening : state.turn % state.config.turnsPerRound === 0 ? referee.round : null;
  if (events.some((e) => e.type === "neutralCorner")) return pick(LINES.neutral, seed);
  if (events.some((e) => e.type === "areaBroken" && e.knockdown) || state.fighters.some((f) => f.downed)) return pick(LINES.down, seed);
  // The round's last turn: the bell says it all.
  if (events.some((e) => e.type === "roundStart")) return null;
  if (events.some((e) => e.type === "stalemate")) return pick(LINES.stalemate, seed);
  if (events.some((e) => e.type === "positionChange")) return pick(lines(state), seed);
  if (events.some((e) => e.type === "attackLanded" && e.crit) && roll(seed + "c") < 0.35) return pick(LINES.crit, seed);
  return roll(seed + "?") < 0.5 ? pick(lines(state), seed) : null;
}

/** Which way the referee faces: toward the midpoint of the fighters. */
export function refereeFacing(state: GameState, at: Hex, size: number): 1 | -1 {
  const me = hexToPixel(at, size).x;
  const f = state.fighters[0];
  const mid = (hexToPixel(f.hex, size).x + hexToPixel(state.fighters[opponentOf(f.id)].hex, size).x) / 2;
  return mid >= me ? 1 : -1;
}
