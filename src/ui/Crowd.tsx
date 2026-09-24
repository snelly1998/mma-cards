// The fans: dimmed stands behind the cage, always shifting a little and going wild on a knockdown or a finish, and
// every few turns a shout from somewhere in the stands (a reaction to the turn if there was one, idle chatter if not).

import { useEffect, useMemo, useRef, useState } from "react";
import { composeFace, randomLook } from "../sprites/face";
import { nextRandom } from "../engine/rng";
import { getCard } from "../engine";
import type { AttackCard, GameEvent, Phase } from "../engine";
import { ATTACK_GAP_MS, MOVE_MS } from "./Board";

const IDLE: Record<Phase, string[]> = {
  standing: [
    "Grab his d*ck and twist it!", "My balls was hot!", "WANNANOW!", "Leg kicks!", "Chin down!", "Hands up!",
    "Throw the jab!", "Walk him down!", "Let's GO!", "I bet my rent on this", "Is this the prelims?", "Use your wrestling!",
    "My cousin trains with him", "He's got that dog in him", "I could take 'em both", "Touch gloves!", "It's time!",
    "Pressure is privilege!", "Stop dancing!", "Check the leg!", "Body, then head!",
  ],
  clinch: ["Knees! KNEES!", "Dirty boxing!", "Break it up!", "Get off the cage!", "Hip toss him!", "Grab his d*ck and twist it!", "WANNANOW!"],
  ground: [
    "Stand 'em up!", "Lay and pray!", "Get the back!", "Sink the choke!", "Posture up!", "Ground and pound!", "Boooring!",
    "Grab his d*ck and twist it!", "My balls was hot!", "Elbows!",
  ],
};

const REACT = {
  knockdown: ["OHHHHH!", "DOCTAH STOPPAGE!", "He's asleep!", "Timber!", "Get UP!", "WANNANOW!", "Stop the fight!", "Night night!"],
  crit: ["OOF!", "Right on the button!", "Felt that from here!", "Oh he's HURT!", "BANG!"],
  whiff: ["Swing and a miss!", "Hitting air!", "Nobody's home!", "Too slow!"],
  takedown: ["Lay and pray!", "Stand 'em up!", "Timber!", "Wrestling!", "Boooring!"],
  clinch: ["Knees! KNEES!", "Break it up, ref!", "Dirty boxing!"],
  bell: ["10-9!", "Easy round!", "Robbery!", "Wake up!", "My balls was hot!"],
  ko: ["IT'S OVER!", "DOCTAH STOPPAGE!", "WANNANOW!", "He's done!", "Somebody check on him!"],
  sub: ["He tapped!", "Tap tap tap!", "Night night!", "Squeeze!"],
  decision: ["Robbery!", "Boooo!", "Judges are blind!", "Easy decision!"],
} as const;

const STAND_COLS = 10;
const STAND_ROWS = 4;
const CELL = 22;
/** The fans are split across this many layers, each bobbing on its own rhythm, so they move as individuals. */
const LAYERS = 4;
const SHIRTS = ["#a33", "#335", "#2a5", "#aa3", "#666", "#fff", "#248", "#824", "#222", "#c63"];

/** Tiles of the stands (one per layer): staggered rows of fans (face on a shirt), repeated across the background. */
function standsTiles(): string[] {
  const canvases = Array.from({ length: LAYERS }, () => {
    const canvas = document.createElement("canvas");
    canvas.width = STAND_COLS * CELL;
    canvas.height = STAND_ROWS * CELL;
    return canvas.getContext("2d")!;
  });
  let seed = 7331;
  const rand = () => {
    const r = nextRandom(seed);
    seed = r.state;
    return r.value;
  };
  for (let row = 0; row < STAND_ROWS; row++) {
    for (let col = -1; col <= STAND_COLS; col++) {
      const ctx = canvases[Math.floor(rand() * LAYERS)];
      const x = col * CELL + (row % 2 ? CELL / 2 : 0) + Math.floor(rand() * 4) - 2;
      const y = row * CELL - 6 + Math.floor(rand() * 3);
      ctx.fillStyle = SHIRTS[Math.floor(rand() * SHIRTS.length)];
      ctx.fillRect(x + 3, y + 22, 16, 10);
      const face = composeFace(randomLook(Math.floor(rand() * 2 ** 31)).look);
      // Faces drawn at 2/3 size: sample every 1.5 source pixels.
      for (let py = 0; py < 22; py++) {
        for (let px = 0; px < 22; px++) {
          const c = face[Math.floor(py * 1.5)]?.[Math.floor(px * 1.5)];
          if (!c) continue;
          ctx.fillStyle = c;
          ctx.fillRect(x + px, y + py, 1, 1);
        }
      }
    }
  }
  return canvases.map((ctx) => ctx.canvas.toDataURL());
}

let tileUrls: string[] | null = null;

interface Bubble {
  id: number;
  text: string;
  /** Position inside the board area, in px from its top-left: the fan the bubble points down at. */
  x: number;
  y: number;
}

const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];

/** What the fans react to in a replayed turn, and when (ms from the start of the replay), lined up with the board. */
function reactions(events: GameEvent[]): { at: number; kind: keyof typeof REACT; count: number }[] {
  const out: { at: number; kind: keyof typeof REACT; count: number }[] = [];
  let i = 0;
  let last = MOVE_MS;
  for (const e of events) {
    switch (e.type) {
      case "attackLanded": {
        last = MOVE_MS + i++ * ATTACK_GAP_MS + 150;
        const card = getCard(e.card) as AttackCard;
        if (card.target === "takedown" || card.target === "trip") out.push({ at: last + 300, kind: "takedown", count: 1 });
        else if (card.target === "clinch") out.push({ at: last + 300, kind: "clinch", count: 1 });
        else if (e.crit && Math.random() < 0.6) out.push({ at: last, kind: "crit", count: 1 });
        break;
      }
      case "attackBlocked":
      case "attackParried":
        last = MOVE_MS + i++ * ATTACK_GAP_MS + 150;
        break;
      case "attackWhiff":
        last = MOVE_MS + i++ * ATTACK_GAP_MS + 100;
        if (Math.random() < 0.25) out.push({ at: last, kind: "whiff", count: 1 });
        break;
      case "attackCancelled":
        i++;
        break;
      case "areaBroken":
        if (e.knockdown) out.push({ at: last + 250, kind: "knockdown", count: 3 });
        break;
      case "roundStart":
        out.push({ at: MOVE_MS + i * ATTACK_GAP_MS + 300, kind: "bell", count: 2 });
        break;
      case "gameOver":
        out.push({
          at: MOVE_MS + i * ATTACK_GAP_MS + 300,
          kind: e.reason === "KO" ? "ko" : e.reason === "submission" ? "sub" : "decision",
          count: 3,
        });
        break;
    }
  }
  return out;
}

interface Props {
  phase: Phase;
  /** The turn being replayed on the board (same as the board's `effects`). */
  replay: { key: number; events: GameEvent[] } | null;
  /** No shouts while the fight is paused (tutorial reading, stats, rules) or over. */
  quiet?: boolean;
}

/** Each layer's own bob: a slightly different speed, started a quarter-cycle apart so the layers never move together. */
function bobTiming(k: number) {
  const dur = 1.1 + k * 0.23;
  return { animationDuration: `${dur}s`, animationDelay: `${-((k * 0.25 + 0.1) % 1) * 2 * dur}s` };
}

/** Big moments: always get a shout, and the stands go wild. */
const BIG: (keyof typeof REACT)[] = ["knockdown", "ko", "sub", "decision"];

export function Crowd({ phase, replay, quiet }: Props) {
  const layer = useRef<HTMLDivElement>(null);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [hype, setHype] = useState(false);
  const nextId = useRef(0);
  const timers = useRef<number[]>([]);
  const tiles = useMemo(() => (tileUrls ??= standsTiles()), []);
  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  /** Turns until the next ordinary shout. */
  const countdown = useRef(2 + Math.floor(Math.random() * 3));

  /** Somewhere in the stands that the cage (and any button) isn't covering. */
  const freeSpot = (): { x: number; y: number } | null => {
    const el = layer.current;
    const wrap = el?.getBoundingClientRect();
    const svg = el?.parentElement?.querySelector("svg.board");
    if (!el || !wrap || !svg) return null;
    // The cage: the mat plus the fence panels standing on it.
    const parts = Array.from(svg.querySelectorAll(".mat, .fence-mesh")).map((p) => p.getBoundingClientRect());
    if (!parts.length) return null;
    const l = Math.min(...parts.map((r) => r.left));
    const r = Math.max(...parts.map((q) => q.right));
    const t = Math.min(...parts.map((q) => q.top));
    const b = Math.max(...parts.map((q) => q.bottom));
    const cx = (l + r) / 2;
    const cy = (t + b) / 2;
    for (let tries = 0; tries < 40; tries++) {
      // Leave room for the bubble above the spot and inside the board area.
      const x = wrap.left + 70 + Math.random() * Math.max(0, wrap.width - 140);
      const y = wrap.top + 40 + Math.random() * Math.max(0, wrap.height - 50);
      if (((x - cx) / ((r - l) / 2)) ** 2 + ((y - cy) / ((b - t) / 2)) ** 2 < 1.05) continue;
      if (document.elementFromPoint(x, y)?.closest("button, .result, .spotlight-bubble")) continue;
      return { x: x - wrap.left, y: y - wrap.top };
    }
    return null;
  };

  const say = (text: string) => {
    const spot = freeSpot();
    if (!spot) return;
    const id = nextId.current++;
    setBubble({ id, text, ...spot });
    later(3200, () => setBubble((q) => (q?.id === id ? null : q)));
  };

  const quietRef = useRef(quiet);
  quietRef.current = quiet;

  // After each turn: a big moment always gets a shout and sets the stands off; otherwise one shout every few turns.
  useEffect(() => {
    if (!replay) return;
    const rs = reactions(replay.events);
    const big = rs.find((r) => BIG.includes(r.kind));
    if (big) {
      later(big.at, () => setHype(true));
      later(big.at + 3000, () => setHype(false));
    }
    if (!big && --countdown.current > 0) return;
    countdown.current = 2 + Math.floor(Math.random() * 3);
    const r = big ?? rs[Math.floor(Math.random() * rs.length)];
    const at = r?.at ?? MOVE_MS + 400;
    later(at, () => {
      if (quietRef.current && !big) return;
      say(pick(r ? REACT[r.kind] : IDLE[phase]));
    });
  }, [replay?.key]);

  return (
    <div ref={layer} className={`crowd ${hype ? "hype" : ""}`} aria-hidden="true">
      {tiles.map((url, k) => (
        <div key={k} className="crowd-stands" style={{ backgroundImage: `url(${url})`, ...bobTiming(k) }} />
      ))}
      {bubble && (
        <div key={bubble.id} className="crowd-shout" style={{ left: bubble.x, top: bubble.y }}>
          {bubble.text}
        </div>
      )}
    </div>
  );
}
