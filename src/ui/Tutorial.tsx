// The tutorial fight: a scripted lesson per turn, with coaching pages before and after the player commits.

import { attackArc, attackOrigin, getCard, hexDistance, hexEquals, isRest, naturalSweeps } from "../engine";
import type { AttackCard, CardKind, Commit, GameState, Hex, MovementCard } from "../engine";
import { clickableHexes, strikeOrigin } from "./commitBuilder";
import type { BuilderState } from "./commitBuilder";

/** What the lesson wants the player to click next: cards to tap, or hexes to pick. */
export interface Highlight {
  cards: { kind: CardKind | "rest"; index: number }[];
  hexes: Hex[];
}

const NOTHING: Highlight = { cards: [], hexes: [] };
const REST: Highlight = { cards: [{ kind: "rest", index: -1 }], hexes: [] };

/** Highlight a named card in the player's hand (nothing if this draw doesn't have it). */
function handCard(state: GameState, kind: CardKind, id: string): Highlight {
  const index = state.fighters[0].hand[kind].indexOf(id);
  return index < 0 ? NOTHING : { cards: [{ kind, index }], hexes: [] };
}

/** Never leave the player with nothing lit: if the narrowed set is empty, fall back to every legal hex. */
function hexes(all: Hex[], narrowed: Hex[]): Highlight {
  return { cards: [], hexes: narrowed.length ? narrowed : all };
}

/** Of the clickable anchors, the ones whose arc would actually cover Coach. */
function anchorsOnCoach(state: GameState, b: BuilderState, all: Hex[]): Hex[] {
  if (!b.attack) return [];
  const card = getCard(state.fighters[0].hand.attack[b.attack.cardIndex]) as AttackCard;
  const origin = strikeOrigin(state, 0, b);
  const coach = state.fighters[1].hex;
  return all.filter((anchor) => {
    const sweep = card.width > 1 ? naturalSweeps(origin, coach, anchor)[0] : "cw";
    return attackArc(origin, anchor, card.width, sweep, card.range).some((h) => hexEquals(h, coach));
  });
}

export interface Lesson {
  /** Turn number this lesson runs on. */
  turn: number;
  title: string;
  /** Pages shown before the player acts; they click Next through them. */
  brief: string[];
  /** One-line reminder of what to do, shown while the board is live. */
  task: string;
  /** Whether the commit the player has built is the one this lesson is teaching. */
  check: (state: GameState, commit: Commit) => boolean;
  /** Shown when Commit is blocked because the commit isn't what the lesson asked for. */
  hint: string;
  /** Pages shown after the turn resolves. */
  debrief: string[];
  /** What to make glow right now, given how far the player has got building their commit. */
  highlight: (state: GameState, b: BuilderState) => Highlight;
}

function moveCard(state: GameState, commit: Extract<Commit, { type: "attack" }>): MovementCard | null {
  if (!commit.move || isRest(commit.move)) return null;
  return getCard(state.fighters[0].hand.movement[commit.move.cardIndex]) as MovementCard;
}

/**
 * Does this attack's arc cover the hex Coach is standing on? Both striking lessons require it — otherwise the
 * player can satisfy the letter of the lesson (right cards) while punching empty canvas, and the debrief lies.
 * Coach is either standing still or stepping into the arc on these turns, so his current hex is the right target.
 */
function reachesCoach(state: GameState, commit: Extract<Commit, { type: "attack" }>): boolean {
  const card = getCard(state.fighters[0].hand.attack[commit.cardIndex]);
  if (card.kind !== "attack") return false;
  const origin = attackOrigin(state, 0, commit.move);
  const arc = attackArc(origin, commit.anchor, card.width, commit.sweep, card.range);
  return arc.some((h) => hexEquals(h, state.fighters[1].hex));
}

export const LESSONS: Lesson[] = [
  {
    turn: 0,
    title: "1 · Close the distance, then punch",
    brief: [
      "Welcome to the cage. You're the blue token; Coach is red. Three hexes of empty canvas sit between you, and punches only reach the six hexes next to you — so right now neither of you can touch the other.",
      "Every turn you commit to ONE of three things, in secret, and both fighters' choices then resolve together:\n\n• an attack (plus, for a straight punch, one movement)\n• a movement + a guard\n• two movements",
      "Movement resolves before punches. That's what makes \"step in and throw\" work: you close the gap, then the punch leaves from where you land.\n\nThe Jab is the fastest punch in the deck and has reach 2 — it hits the hex you aim at AND the hex behind it. Cheap, quick, and long: the perfect card to enter on.",
      "Do it now:\n\n1. Tap the Step card, then tap the green hex directly toward Coach.\n2. Tap the Jab.\n3. Tap the orange hex you want to aim at — the one Coach is walking into.\n4. Hit Commit.",
    ],
    task: "Play Step toward Coach, then Jab at him.",
    check: (state, commit) =>
      commit.type === "attack" &&
      getCard(state.fighters[0].hand.attack[commit.cardIndex]).id === "jab" &&
      moveCard(state, commit)?.move === "step" &&
      reachesCoach(state, commit),
    hint: "This lesson wants a Step straight toward Coach and then a Jab that reaches him — step onto the hex between you, and aim at the hex he's walking into.",
    debrief: [
      "That's the fundamental exchange in the game: movement first, strike second. Coach walked forward into your reach and ate it.",
      "You may have seen CRIT on that hit. A clean strike on someone who moved INTO it does 1.5× damage — Coach closed the distance onto your jab, so he paid extra for it. Remember that when you're the one walking forward.\n\nNotice he threw nothing back: his guard is down and he's right in front of you.",
    ],
    highlight: (state, b) => {
      const { hexes: live } = clickableHexes(state, 0, b);
      const coach = state.fighters[1].hex;
      if (b.pendingMoveCard !== null) {
        const here = hexDistance(state.fighters[0].hex, coach);
        return hexes(live, live.filter((h) => hexDistance(h, coach) < here));
      }
      if (!b.moves.length) return handCard(state, "movement", "step");
      if (!b.attack) return handCard(state, "attack", "jab");
      if (!b.attack.anchor) return hexes(live, anchorsOnCoach(state, b, live));
      return NOTHING;
    },
  },
  {
    turn: 1,
    title: "2 · Circle off the line",
    brief: [
      "You're now toe to toe, which means Coach can hit you too. He's loading up a Cross — a straight punch, twice the damage of your Jab — and it's aimed at the hex you're standing on.",
      "A straight punch hits one line of hexes and nothing else. Step sideways and it sails past you. That's what Circle is for: it moves you one hex around Coach while keeping the same distance, so you stay in punching range while leaving the line of fire.",
      "Circle is also the movement that lets you throw ANY attack, not just straights — you swing as you come around. So you can slip the line and hit him on the way.",
      "Do it now:\n\n1. Tap Circle, then tap one of the green hexes beside Coach.\n2. Pick any attack card.\n3. Tap the orange hex to aim at Coach from where you'll land.\n4. Commit.",
    ],
    task: "Play Circle, then attack Coach from your new hex.",
    check: (state, commit) => commit.type === "attack" && moveCard(state, commit)?.move === "circle" && reachesCoach(state, commit),
    hint: "This lesson wants a Circle plus an attack that reaches Coach: tap Circle and pick a green hex, then pick an attack and aim it at the hex Coach is on.",
    debrief: [
      "His Cross hit the hex you left. A whiff costs the attacker stamina on top of the card's own cost — missing is expensive, which is why nobody can just throw everything every turn.",
      "Note what you did NOT do: back away. Circling keeps you in range while taking you off the line, so you get to punish the miss instead of resetting the distance.",
    ],
    highlight: (state, b) => {
      const { hexes: live } = clickableHexes(state, 0, b);
      if (b.pendingMoveCard !== null) return hexes(live, live);
      if (!b.moves.length) return handCard(state, "movement", "circle");
      // Any attack works off a Circle, so light them all.
      if (!b.attack) return { cards: state.fighters[0].hand.attack.map((_, index) => ({ kind: "attack" as CardKind, index })), hexes: [] };
      if (!b.attack.anchor) return hexes(live, anchorsOnCoach(state, b, live));
      return NOTHING;
    },
  },
  {
    turn: 2,
    title: "3 · Parry",
    brief: [
      "Coach has read you and is throwing the Cross at your head again. This time you're going to meet it.",
      "A guard is a state, not a one-off. Play a defense card and it stays up until something reaches it, you attack, or the fight changes phase. Each guard covers one area: High Guard the head, Body Guard the body, Check the legs, Sprawl the takedown.",
      "Timing decides what a guard is worth:\n\n• Guard already up when the punch arrives → BLOCK: half damage, and the guard drops.\n• Guard played on the very turn they attack → PARRY: no damage at all, you counter for 3, and your guard stays up.",
      "The catch is that a guard only helps if the punch actually reaches you — so this time you want to stand still and take the read. Pair High Guard with Rest: you hold your ground and gain a point of stamina.",
      "Do it now:\n\n1. Tap Rest (in the movement row).\n2. Tap High Guard.\n3. Commit.",
    ],
    task: "Play Rest + High Guard to parry his Cross.",
    check: (state, commit) =>
      commit.type === "moveDefend" &&
      isRest(commit.move) &&
      getCard(state.fighters[0].hand.defense[commit.defenseIndex]).id === "high_guard",
    hint: "This lesson wants Rest + High Guard: tap Rest in the movement row, then tap High Guard.",
    debrief: [
      "Parried. No damage, he takes 3 on the counter, and your High Guard is still up — the next head shot that comes in will at least be blocked for half.",
      "That's the whole core loop: move to control distance and angle, strike when you're in range, and read their attack to guard it at the right moment.\n\nEverything else — kicks that sweep three hexes at once, takedowns, the ground game — builds on those three ideas. Rules are always in the Rules button.",
    ],
    highlight: (state, b) => {
      if (!b.moves.length) return REST;
      if (b.defenseIndex === null) return handCard(state, "defense", "high_guard");
      return NOTHING;
    },
  },
];

export interface TutorialState {
  /** Which lesson we're on (its turn number). */
  turn: number;
  mode: "brief" | "act" | "debrief";
  page: number;
}

export const TUTORIAL_START: TutorialState = { turn: 0, mode: "brief", page: 0 };

export function lessonFor(t: TutorialState): Lesson | undefined {
  return LESSONS.find((l) => l.turn === t.turn);
}

/** True when the player may commit: outside a lesson anything goes, inside it must match. */
export function commitAllowed(state: GameState, t: TutorialState, commit: Commit | null): boolean {
  const lesson = lessonFor(t);
  if (!lesson || !commit) return true;
  return lesson.check(state, commit);
}

interface Props {
  lesson: Lesson;
  tut: TutorialState;
  /** Set while the player is building a commit the lesson didn't ask for. */
  offTask: boolean;
  onBack: () => void;
  onNext: () => void;
  /** Reopen the lesson's brief from the first page while the board is live. */
  onReread: () => void;
  onSkip: () => void;
}

export function Coach({ lesson, tut, offTask, onBack, onNext, onReread, onSkip }: Props) {
  if (tut.mode === "act") {
    return (
      <div className="coach act">
        <div className="coach-head">
          <span className="coach-step">{lesson.title}</span>
          <button className="small" onClick={onReread}>Re-read</button>
        </div>
        <p className={offTask ? "error" : ""}>{offTask ? lesson.hint : lesson.task}</p>
      </div>
    );
  }
  const pages = tut.mode === "brief" ? lesson.brief : lesson.debrief;
  const last = tut.page >= pages.length - 1;
  const lastLesson = lesson.turn === LESSONS[LESSONS.length - 1].turn;
  return (
    <div className="coach">
      <div className="coach-head">
        <span className="coach-step">{lesson.title}</span>
        <button className="small" onClick={onSkip}>Skip tutorial</button>
      </div>
      <p>{pages[tut.page]}</p>
      <div className="coach-foot">
        <div className="coach-dots">
          {pages.map((_, i) => (
            <span key={i} className={`dot ${i === tut.page ? "on" : ""}`} />
          ))}
        </div>
        <button className="small" onClick={onBack} disabled={tut.page === 0}>Back</button>
        <button className="primary" onClick={onNext}>
          {!last ? "Next" : tut.mode === "brief" ? "Got it" : lastLesson ? "Finish" : "Next lesson"}
        </button>
      </div>
    </div>
  );
}
