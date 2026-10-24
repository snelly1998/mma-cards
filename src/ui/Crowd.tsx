// The crowd around the cage (painted by arena.ts): fans always shifting a little, bouncing harder the more excited
// they are — a knockdown or a finish sends them wild, a decision only gets them mildly worked up (unless they were already
// wild), every hit that lands winds them up a little, and they cool off a little every turn.
// Every few turns a fan shouts in a bubble over their head, and the commentary desk at the front right chips in.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { getCard } from "../engine";
import type { AttackCard, GameEvent, Phase } from "../engine";
import { ATTACK_GAP_MS, MOVE_MS } from "./Board";
import { LAYERS, paintArena, type Fan, type Seat } from "./arena";
import type { Venue } from "./venue";
import { setCrowdExcitement } from "./sound";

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

/** The desk, left to right: play-by-play, the big fella, and the blonde analyst. Anything goes, whatever's happening. */
const CALLS: Record<"hurt" | "big" | "any", [number, string][]> = {
  hurt: [
    [0, "HE'S HURT!"], [0, "HE'S HURT! HE'S HURT!"], [1, "Oh he felt THAT one"], [2, "That's a fight-changer!"],
    [0, "He's in trouble!"], [1, "You can't teach that power"], [2, "His legs are gone!"],
  ],
  big: [[0, "IT'S ALL OVER!"], [1, "OH MY GOD!"], [2, "What a moment!"], [0, "WOW WOW WOW!"], [1, "Somebody check on him!"]],
  any: [
    [1, "He's got that submission locked in!"], [1, "He's got that submission locked in"], [0, "HE'S HURT!"],
    [2, "Great technique there"], [0, "What a war!"], [1, "You can't teach that"], [2, "His corner's loving this"],
    [0, "That's the fight right there"], [1, "He's making it look easy"], [2, "He needs to pick up the pace"],
    [1, "That's a 10-8 round"], [0, "Fighters are fighting!"], [2, "Beautiful footwork"], [1, "He's got a chin made of granite"],
    [0, "Unbelievable!"], [1, "Look at the pressure"],
  ],
};

/** How worked up the stands are: 0 settled … MAX_HYPE on their feet. They cool off by HYPE_DRAIN every turn, and every hit
 * that lands winds them up by HIT_HYPE. */
const MAX_HYPE = 10;
/** Where a decision leaves them: mildly wild, unless they were already wilder. */
const DECISION_HYPE = 5;
const HYPE_DRAIN = 1;
/** How much each landed strike (either fighter's) winds them up. */
const HIT_HYPE = 2;
/** What that looks and sounds like: 0 settled … 3 wild (the .crowd[data-hype] styles and the crowd noise). */
const hypeLevel = (h: number) => (h >= 7 ? 3 : h >= 4 ? 2 : h > 0 ? 1 : 0);
/** Widest a shout bubble gets before it wraps (keep in step with .crowd-shout's max-width). */
const SHOUT_MAX_W = 130;

interface Shout {
  id: number;
  text: string;
  fan: Fan;
}

interface Call {
  id: number;
  text: string;
  seat: Seat;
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
          kind: e.reason === "KO" ? "ko" : e.reason === "submission" || e.reason === "pin" ? "sub" : "decision",
          count: 3,
        });
        break;
    }
  }
  return out;
}

interface Props {
  phase: Phase;
  /** The fight's turn: back at 0 means a new fight, so the crowd settles. */
  turn: number;
  /**
   * People are walking in or out (fighters, corner teams): the front stands drop behind the board so the walkers are
   * drawn over the crowd rather than under it.
   */
  walkers?: boolean;
  /** The turn being replayed on the board (same as the board's `effects`). */
  replay: { key: number; events: GameEvent[] } | null;
  /** The broadcast booth is calling this turn (see Booth.tsx), so the desk doesn't chip in as well. */
  booth?: boolean;
  /** No shouts while the fight is paused (tutorial reading, stats, rules) or over. */
  quiet?: boolean;
  /** The cage or the ring, in an arena; or the wrestling mat, in a school gym. */
  venue?: Venue;
}

/** Big moments: always get a shout and a call, and the stands go wild. */
const BIG: (keyof typeof REACT)[] = ["knockdown", "ko", "sub", "decision"];

/** Each layer's own bob: a slightly different speed, started a quarter-cycle apart so the layers never move together. */
function bobTiming(k: number) {
  const dur = 1.1 + k * 0.23;
  return { "--d": `${dur}s`, animationDelay: `${-((k * 0.25 + 0.1) % 1) * 2 * dur}s` } as CSSProperties;
}

type Rect = { left: number; top: number; right: number; bottom: number };
const overlaps = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export function Crowd({ phase, turn, walkers, replay, booth, quiet, venue = "cage" }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const fixturesRef = useRef<HTMLCanvasElement>(null);
  const backLayers = useRef<(HTMLCanvasElement | null)[]>([]);
  const frontLayers = useRef<(HTMLCanvasElement | null)[]>([]);
  const backBobs = useRef<(HTMLDivElement | null)[]>([]);
  const frontBobs = useRef<(HTMLDivElement | null)[]>([]);
  const shoutBob = useRef<HTMLDivElement>(null);
  const callBob = useRef<HTMLDivElement>(null);
  const fans = useRef<Fan[]>([]);
  const desk = useRef<Seat[]>([]);
  const [shout, setShout] = useState<Shout | null>(null);
  const [call, setCall] = useState<Call | null>(null);
  const [hype, setHype] = useState(0);
  const nextId = useRef(0);
  const timers = useRef<number[]>([]);
  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  /** Turns until the next ordinary shout, and the next ordinary call from the desk. */
  const shoutIn = useRef(2 + Math.floor(Math.random() * 3));
  const callIn = useRef(1 + Math.floor(Math.random() * 3));

  // The crowd's noise follows its mood.
  const level = hypeLevel(hype);
  useEffect(() => setCrowdExcitement(level), [level]);
  // A new fight: everyone sits back down.
  useEffect(() => {
    if (turn === 0) setHype(0);
  }, [turn]);

  // Build the arena to fit the board area, and again whenever it's resized.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    let pending = 0;
    const build = () => {
      const mat = el.parentElement?.querySelector("svg.board .mat")?.getBoundingClientRect();
      const back = backRef.current;
      const bl = backLayers.current.filter((c): c is HTMLCanvasElement => !!c);
      const fl = frontLayers.current.filter((c): c is HTMLCanvasElement => !!c);
      const fixtures = fixturesRef.current;
      if (!mat || !back || !fixtures || bl.length !== LAYERS || fl.length !== LAYERS) return;
      const wrap = el.getBoundingClientRect();
      const w = Math.round(wrap.width);
      const h = Math.round(wrap.height);
      if (!w || !h || !mat.width) return;
      const half = mat.width / 2;
      const cx = mat.left + half - wrap.left;
      const cy = mat.top + mat.height / 2 - wrap.top;
      // The cage's mat is a hexagon with corners left and right: its height is 2·r·sin 60° after the floor's squash.
      // The ring and the wrestling mat are squares, side on: corners on the diagonals, as deep as they are wide.
      const geometry = venue === "cage"
        ? { cx, cy, r: half, tilt: mat.height / (2 * half * Math.sin(Math.PI / 3)), sides: 6 }
        : { cx, cy, r: half * Math.SQRT2, tilt: mat.height / mat.width, sides: 4 };
      const painted = paintArena(back, bl, fixtures, fl, w, h, geometry, venue === "mat" ? "gym" : "arena");
      fans.current = painted.fans;
      desk.current = painted.desk;
    };
    build();
    const ro = new ResizeObserver(() => {
      clearTimeout(pending);
      pending = window.setTimeout(build, 120);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      clearTimeout(pending);
    };
  }, [venue]);

  /**
   * What a bubble mustn't cover, in arena coordinates: the mat, the fighters, the referee and his shout, the desk's
   * bubble, and any button over the board. (The fence mesh is fine — a shout reads well against the chain-link.)
   */
  const keepClear = (): Rect[] => {
    const el = root.current;
    const svg = el?.parentElement?.querySelector("svg.board");
    if (!el || !svg) return [];
    const wrap = el.getBoundingClientRect();
    const over = Array.from(document.querySelectorAll("button")).filter((b) => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && overlaps(r, wrap);
    });
    return [...Array.from(svg.querySelectorAll(".mat, .fighter, .referee, .ref-shout")), ...Array.from(el.querySelectorAll(".desk-call")), ...over].map((p) => {
      const r = p.getBoundingClientRect();
      return { left: r.left - wrap.left - 6, top: r.top - wrap.top - 6, right: r.right - wrap.left + 6, bottom: r.bottom - wrap.top + 6 };
    });
  };

  /** A fan whose bubble fits in view without covering anything that matters. */
  const pickFan = (text: string): Fan | null => {
    const el = root.current;
    if (!el) return null;
    const avoid = keepClear();
    const wrap = el.getBoundingClientRect();
    // Long shouts wrap (see .crowd-shout's max-width), trading width for a second line.
    const oneLine = text.length * 6.6 + 18;
    const lines = Math.ceil(oneLine / SHOUT_MAX_W);
    const bw = Math.min(oneLine, SHOUT_MAX_W);
    const bh = 10 + lines * 14;
    const ok = fans.current.filter((f) => {
      const box = { left: f.x - bw / 2, right: f.x + bw / 2, top: f.top - bh - 4, bottom: f.top + 4 };
      if (box.left < 4 || box.right > wrap.width - 4 || box.top < 4) return false;
      return !avoid.some((a) => overlaps(box, a));
    });
    if (!ok.length) return null;
    // Bigger (nearer) fans are easier to see: favour them.
    const weights = ok.map((f) => f.size * f.size);
    let x = Math.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ok.length; i++) if ((x -= weights[i]) <= 0) return ok[i];
    return ok[ok.length - 1];
  };

  const say = (text: string) => {
    const fan = pickFan(text);
    if (!fan) return;
    const id = nextId.current++;
    setShout({ id, text, fan });
    later(3200, () => setShout((q) => (q?.id === id ? null : q)));
  };

  const comment = (pool: [number, string][]) => {
    const [who, text] = pick(pool);
    const seat = desk.current[who];
    if (!seat) return;
    const id = nextId.current++;
    setCall({ id, text, seat });
    later(3000, () => setCall((q) => (q?.id === id ? null : q)));
  };

  // A bubble appears after its speaker's layer started bobbing: put it on the same clock so they move as one.
  const syncBob = (bubble: HTMLDivElement | null, who: { front: boolean; layer: number } | undefined) => {
    const layer = who && (who.front ? frontBobs : backBobs).current[who.layer]?.getAnimations()[0];
    const mine = bubble?.getAnimations()[0];
    if (layer && mine) mine.currentTime = layer.currentTime;
  };
  useLayoutEffect(() => syncBob(shoutBob.current, shout?.fan), [shout?.id, level]);
  useLayoutEffect(() => syncBob(callBob.current, call?.seat), [call?.id, level]);

  const quietRef = useRef(quiet);
  quietRef.current = quiet;

  // After each turn: the stands cool off a little, every landed strike winds them back up, and big moments set them
  // off; a big moment always gets a shout and a call, otherwise a fan shouts every few turns and the desk chimes in
  // every couple.
  useEffect(() => {
    if (!replay) return;
    const rs = reactions(replay.events);
    const big = rs.find((r) => BIG.includes(r.kind));
    const hurt = rs.find((r) => r.kind === "crit");
    const hits = replay.events.filter((e) => e.type === "attackLanded").length;
    setHype((h) => Math.min(MAX_HYPE, Math.max(0, h - HYPE_DRAIN + hits * HIT_HYPE)));
    if (big) later(big.at, () => setHype((h) => (big.kind === "decision" ? Math.max(h, DECISION_HYPE) : MAX_HYPE)));

    if (big || --shoutIn.current <= 0) {
      shoutIn.current = 2 + Math.floor(Math.random() * 3);
      const r = big ?? rs[Math.floor(Math.random() * rs.length)];
      later(r?.at ?? MOVE_MS + 400, () => {
        if (quietRef.current && !big) return;
        // No cage to get off in a ring or on a mat.
        const idle = IDLE[phase].map((l) => (venue === "cage" ? l : l === "Get off the cage!" ? (venue === "ring" ? "Get off the ropes!" : "Back to the middle!") : l));
        say(pick(r ? REACT[r.kind] : idle));
      });
    }
    // When the broadcast booth has the call, the desk's in it: no bubble over their heads as well.
    if (!booth && (big || hurt || --callIn.current <= 0)) {
      callIn.current = 1 + Math.floor(Math.random() * 3);
      const at = (big ?? hurt ?? rs[0])?.at ?? MOVE_MS + 400;
      later(at + 700, () => {
        if (quietRef.current && !big) return;
        comment(CALLS[big ? "big" : hurt ? "hurt" : "any"]);
      });
    }
  }, [replay?.key]);

  const bobLayers = (list: typeof backLayers, bobs: typeof backBobs, cls: string) =>
    Array.from({ length: LAYERS }, (_, k) => (
      <div key={`${cls}${k}`} ref={(d) => { bobs.current[k] = d; }} className={`crowd-fans ${cls}`} style={bobTiming(k)}>
        <canvas ref={(c) => { list.current[k] = c; }} className="crowd-layer" />
      </div>
    ));

  return (
    <div ref={root} className={`crowd ${walkers ? "walkers" : ""}`} data-hype={level} aria-hidden="true">
      <canvas ref={backRef} className="crowd-layer" />
      {bobLayers(backLayers, backBobs, "behind")}
      {/* The tables: fixed in place while the crowd bobs around them. */}
      <canvas ref={fixturesRef} className="crowd-layer" />
      {bobLayers(frontLayers, frontBobs, "in-front")}
      {/* Above every row, but bobbing in step with the fan who's shouting. */}
      {shout && (
        <div ref={shoutBob} className={`crowd-fans crowd-talk`} style={bobTiming(shout.fan.layer)}>
          <div key={shout.id} className="crowd-shout" style={{ left: shout.fan.x, top: shout.fan.top - 4 }}>
            {shout.text}
          </div>
        </div>
      )}
      {call && (
        <div ref={callBob} className="crowd-fans crowd-talk" style={bobTiming(call.seat.layer)}>
          <div key={call.id} className="crowd-shout desk-call" style={{ left: call.seat.x, top: call.seat.top - 4 }}>
            {call.text}
          </div>
        </div>
      )}
    </div>
  );
}
