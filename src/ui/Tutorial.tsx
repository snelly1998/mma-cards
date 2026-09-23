// The tutorial fight: a scripted lesson per turn, with coaching pages before and after the player commits.

import { DEFAULT_CONFIG, attackArc, attackOrigin, getCard, hexDistance, hexEquals, isCardMove, isRest, naturalSweeps } from "../engine";
import type { AttackCard, CardKind, Commit, DefenseCard, GameState, Hex, MovementCard } from "../engine";
import { clickableHexes, strikeOrigin } from "./commitBuilder";
import type { BuilderState } from "./commitBuilder";

/** What the lesson wants the player to click next: cards to tap, or hexes to pick. */
export interface Highlight {
  cards: { kind: CardKind | "rest" | "standUp"; index: number }[];
  hexes: Hex[];
}

// Numbers quoted in the lessons come straight from the cards and config, so they never drift from the rules.
const cfg = DEFAULT_CONFIG;
const atk = (id: string) => getCard(id) as AttackCard;
const def = (id: string) => getCard(id) as DefenseCard;
const crit = (damage: number) => Math.round(damage * cfg.critMultiplier);
const blockPct = Math.round(cfg.blockMultiplier * 100);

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
  if (!commit.move || !isCardMove(commit.move)) return null;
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

const STRIKING_LESSONS: Lesson[] = [
  {
    turn: 0,
    title: "1 · Close the distance, then punch",
    brief: [
      "Welcome to the cage. You're in the blue corner; Coach wears red. Three hexes of empty canvas sit between you, and punches only reach the six hexes next to you — so right now neither of you can touch the other.",
      "Every turn you commit to ONE of three things, in secret, and both fighters' choices then resolve together:\n\n• an attack (plus, for a straight punch, one movement)\n• a movement + a guard\n• two movements",
      `Movement resolves before punches. That's what makes \"step in and throw\" work: you close the gap, then the punch leaves from where you land.\n\nThe Jab is the fastest punch in the deck and has reach ${atk("jab").range} — it hits the hex you aim at AND the hex behind it. Cheap, quick, and long: the perfect card to enter on.`,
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
      `You may have seen CRIT on that hit. A clean strike on someone who moved INTO it does ${cfg.critMultiplier}× damage — Coach closed the distance onto your jab, so he paid extra for it. Remember that when you're the one walking forward.\n\nNotice he threw nothing back: his guard is down and he's right in front of you.`,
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
    title: "3 · Counter",
    brief: [
      "Coach has read you and is throwing the Cross at your head again. This time you're going to meet it.",
      "A guard is a state, not a one-off. Play a defense card and it stays up until something reaches it, you attack, or the fight changes phase. Each guard covers one area: High Guard the head, Body Guard the body, Check the legs, Sprawl the takedown.",
      `Timing decides what a guard is worth:\n\n• Guard already up when the punch arrives → BLOCK: ${blockPct}% damage, and the guard drops.\n• Guard played on the very turn they attack → COUNTER: no damage at all, you hit back for ${def("high_guard").counter}, and your guard stays up.`,
      `The catch is that a guard only helps if the punch actually reaches you — so this time you want to stand still and take the read. Pair High Guard with Rest: you hold your ground and gain ${cfg.restStamina} stamina.`,
      "Do it now:\n\n1. Tap Rest (in the movement row).\n2. Tap High Guard.\n3. Commit.",
    ],
    task: "Play Rest + High Guard to counter his Cross.",
    check: (state, commit) =>
      commit.type === "moveDefend" &&
      isRest(commit.move) &&
      getCard(state.fighters[0].hand.defense[commit.defenseIndex]).id === "high_guard",
    hint: "This lesson wants Rest + High Guard: tap Rest in the movement row, then tap High Guard.",
    debrief: [
      `Countered. No damage, he eats ${def("high_guard").counter} coming back, and your High Guard is still up — the next head shot that comes in will at least be blocked for half.`,
      "That's the whole core loop: move to control distance and angle, strike when you're in range, and read their attack to guard it at the right moment.\n\nEverything else — kicks that sweep three hexes at once, takedowns, the ground game — builds on those three ideas. Rules are always in the Rules button.",
    ],
    highlight: (state, b) => {
      if (!b.moves.length) return REST;
      if (b.defenseIndex === null) return handCard(state, "defense", "high_guard");
      return NOTHING;
    },
  },
];

/** Lesson ids of a movement card / defense card in a commit, for the ground and clinch checks. */
function moveDefendIds(state: GameState, commit: Commit): { move: string; defense: string } | null {
  if (commit.type !== "moveDefend") return null;
  const move = isRest(commit.move) ? "rest" : isCardMove(commit.move) ? getCard(state.fighters[0].hand.movement[commit.move.cardIndex]).id : "standUp";
  return { move, defense: getCard(state.fighters[0].hand.defense[commit.defenseIndex]).id };
}

function attackId(state: GameState, commit: Commit): string | null {
  return commit.type === "attack" ? getCard(state.fighters[0].hand.attack[commit.cardIndex]).id : null;
}

/** Highlight for a movement card + guard lesson (movement may be "rest"). */
function moveDefendHighlight(state: GameState, b: BuilderState, move: string, defense: string): Highlight {
  if (!b.moves.length) return move === "rest" ? REST : handCard(state, "movement", move);
  if (b.defenseIndex === null) return handCard(state, "defense", defense);
  return NOTHING;
}

/** Highlight for a solo locked-together attack (clinch / ground / point-blank): the card, then Coach's hex. */
function soloAttackHighlight(state: GameState, b: BuilderState, id: string): Highlight {
  if (!b.attack) return handCard(state, "attack", id);
  if (!b.attack.anchor) {
    const { hexes: live } = clickableHexes(state, 0, b);
    return hexes(live, anchorsOnCoach(state, b, live));
  }
  return NOTHING;
}

const GROUND_LESSONS: Lesson[] = [
  {
    turn: 0,
    title: "1 · Pass to mount",
    brief: [
      "You took Coach down and you're on TOP — but he's got you in his guard. On the ground nobody moves hexes: you're locked together, so every ground attack reaches.",
      `From top, Pass climbs past his legs into MOUNT. In mount your Ground and Pound crits, and he can't attempt a submission from underneath you. Pass costs ${getCard("pass").stamina} stamina.`,
      "Coach is fishing for a submission this turn. A movement and a guard go together, so you can Pass while holding Sub Block — and if he goes for the sub, you counter it.",
      "Do it now:\n\n1. Tap Pass (in the movement row).\n2. Tap Sub Block.\n3. Commit.",
    ],
    task: "Play Pass + Sub Block.",
    check: (state, commit) => {
      const ids = moveDefendIds(state, commit);
      return ids?.move === "pass" && ids.defense === "sub_block";
    },
    hint: "This lesson wants Pass + Sub Block: tap Pass in the movement row, then Sub Block.",
    debrief: [
      `Countered! His Submission ran into the Sub Block you played that same turn: no drain on you, and he eats ${def("sub_block").counter} coming back.`,
      "And your Pass went through — you're in MOUNT (see the badge: GROUND · mount). From here your Ground and Pound crits, and the Submission cards in his hand are dead.",
    ],
    highlight: (state, b) => moveDefendHighlight(state, b, "pass", "sub_block"),
  },
  {
    turn: 1,
    title: "2 · Ground and pound from mount",
    brief: [
      `Mount is where fights end. Ground and Pound normally does ${atk("gnp").damage}; from mount every clean one is a CRIT for ${crit(atk("gnp").damage)}.`,
      "Ground and Pound also lands on his HEAD area (the small bars under his health). Take an area to 0 and it breaks for the rest of the round — a broken head means he's rocked, and every punch on him crits.",
      "Ground attacks are thrown on their own — no movement with them. Do it now:\n\n1. Tap Ground and Pound.\n2. Tap Coach's hex (your only target — you're locked together).\n3. Commit.",
    ],
    task: "Throw Ground and Pound at Coach.",
    check: (state, commit) => attackId(state, commit) === "gnp",
    hint: "This lesson wants Ground and Pound: tap it, then tap Coach's hex.",
    debrief: [
      "CRIT from mount — watch his health and his head bar drop.",
      "He spent the turn on a Pass. From under mount a Pass doesn't reverse you — it ESCAPES back to guard. You're still on top, just not mounted any more.\n\n(If you're ever the one mounted: Pass once to get back to guard, then Pass again from guard to reverse and take top.)",
    ],
    highlight: (state, b) => soloAttackHighlight(state, b, "gnp"),
  },
  {
    turn: 2,
    title: "3 · Hold him down",
    brief: [
      `Either fighter can play Getup to go back to standing (${getCard("getup").stamina} stamina). Coach has had enough of the bottom and is about to stand up.`,
      `Block Getup is the answer. Played the turn he tries it, it stops the getup AND drains him ${def("block_getup").counterStamina} stamina. Already up from an earlier turn, it just stops it once and drops.`,
      "Do it now:\n\n1. Tap Rest.\n2. Tap Block Getup.\n3. Commit.",
    ],
    task: "Play Rest + Block Getup.",
    check: (state, commit) => {
      const ids = moveDefendIds(state, commit);
      return ids?.move === "rest" && ids.defense === "block_getup";
    },
    hint: "This lesson wants Rest + Block Getup: tap Rest in the movement row, then Block Getup.",
    debrief: [
      "Held down, and drained. Stamina is everything on the ground: a clean Submission that leaves someone at 0 stamina makes them tap.",
      "That's the ground game: pass to mount, pound, and deny the getup. Stuck underneath yourself? Pass reverses from guard, escapes from mount, and Getup takes you back to your feet. Rules are always in the Rules button.",
    ],
    highlight: (state, b) => moveDefendHighlight(state, b, "rest", "block_getup"),
  },
];

const CLINCH_LESSONS: Lesson[] = [
  {
    turn: 0,
    title: "1 · Tie him up",
    brief: [
      "Coach is right in front of you, loading up a Cross. Instead of trading, you're going to grab him with the Clinch card.",
      `Clinch is a speed-${atk("clinch").speed} straight: faster than his Cross (${atk("cross").speed}), so it lands first and stuns it. Land it clean and you're into the CLINCH as the dominant fighter, driving him straight back until he's pinned against the cage. Only Sprawl stops it.`,
      "Do it now:\n\n1. Tap Clinch.\n2. Tap Coach's hex.\n3. Commit.",
    ],
    task: "Throw the Clinch at Coach.",
    check: (state, commit) => commit.type === "attack" && attackId(state, commit) === "clinch" && reachesCoach(state, commit),
    hint: "This lesson wants the Clinch, aimed at the hex Coach is on.",
    debrief: [
      "His Cross never landed — your Clinch was faster and stunned it.",
      "You drove him back onto the cage. In the clinch nobody moves hexes (you're locked together), both of you get fresh clinch hands, and the DOMINANT fighter's strikes crit because the other one is pinned against the cage.",
    ],
    highlight: (state, b) => soloAttackHighlight(state, b, "clinch"),
  },
  {
    turn: 1,
    title: "2 · Strike on the cage",
    brief: [
      "Every clinch strike you throw as the dominant fighter crits while he's against the cage. Coach knows it, and he's covering his head with Defend Head.",
      "So go to the body. The Knee targets the body, where his guard isn't.\n\nThe clinch strikes: Dirty Boxing and Elbow (head), Knee (body), Foot Stomp (legs — tiny, but free and fast), and Trip (takes it to the ground).",
      "Do it now:\n\n1. Tap Knee.\n2. Tap Coach's hex.\n3. Commit.",
    ],
    task: "Throw a Knee at Coach.",
    check: (state, commit) => attackId(state, commit) === "knee",
    hint: "This lesson wants the Knee: tap it, then tap Coach's hex.",
    debrief: [
      `Knee lands — CRIT, pinned against the cage. ${crit(atk("knee").damage)} damage to his health and his body area.`,
      "Clinch guards work like standing ones — Defend Head, Defend Body, Defend Trip — timed is a counter, already up is a block. It's the same read-the-guard game, except every strike always reaches.",
    ],
    highlight: (state, b) => soloAttackHighlight(state, b, "knee"),
  },
  {
    turn: 2,
    title: "3 · Stop the pass",
    brief: [
      "The fighter on the cage wants out. Clinch Pass lets him turn you: dominance swaps, and so do your hexes, so YOU end up with your back on the cage.",
      `Defend Pass is the dominant fighter's answer. Played the turn he tries it, it stops the pass and drains him ${def("defend_pass").counterStamina} stamina.`,
      "Do it now:\n\n1. Tap Rest.\n2. Tap Defend Pass.\n3. Commit.",
    ],
    task: "Play Rest + Defend Pass.",
    check: (state, commit) => {
      const ids = moveDefendIds(state, commit);
      return ids?.move === "rest" && ids.defense === "defend_pass";
    },
    hint: "This lesson wants Rest + Defend Pass: tap Rest in the movement row, then Defend Pass.",
    debrief: [
      "Pass stopped, he's drained, and you're still dominant.",
      "If you're ever the one pinned: Clinch Pass turns them, and Break Away takes you both back to standing. Nothing blocks a break — but a break and a pass in the same turn cancel each other out.",
    ],
    highlight: (state, b) => moveDefendHighlight(state, b, "rest", "defend_pass"),
  },
  {
    turn: 3,
    title: "4 · Trip",
    brief: [
      "Time to decide where this goes. The Trip takes the fight to the ground with you on top; only Defend Trip stops it.",
      "Coach is guarding his body — not the trip. Do it now:\n\n1. Tap Trip.\n2. Tap Coach's hex.\n3. Commit.",
    ],
    task: "Trip Coach.",
    check: (state, commit) => attackId(state, commit) === "trip",
    hint: "This lesson wants the Trip: tap it, then tap Coach's hex.",
    debrief: [
      "Tripped — the fight goes to the ground with you on top, and new ground hands are dealt. (The Ground tutorial picks up from exactly here.)",
      "That's the clinch: tie up, strike on the cage, deny the pass, and choose where the fight goes next. Rules are always in the Rules button.",
    ],
    highlight: (state, b) => soloAttackHighlight(state, b, "trip"),
  },
];

export type TutorialKind = "striking" | "ground" | "clinch";

export const TUTORIALS: Record<TutorialKind, { title: string; blurb: string; lessons: Lesson[] }> = {
  striking: { title: "Striking", blurb: "Step in and jab, circle and strike, counter a punch.", lessons: STRIKING_LESSONS },
  clinch: { title: "Clinch", blurb: "Tie up, strike on the cage, stop the pass, trip.", lessons: CLINCH_LESSONS },
  ground: { title: "Ground", blurb: "Pass to mount, ground and pound, hold them down.", lessons: GROUND_LESSONS },
};

export const TUTORIAL_KINDS = Object.keys(TUTORIALS) as TutorialKind[];

export interface TutorialState {
  /** Which lesson we're on (its turn number). */
  turn: number;
  mode: "brief" | "act" | "debrief";
  page: number;
}

export const TUTORIAL_START: TutorialState = { turn: 0, mode: "brief", page: 0 };

export function lessonFor(kind: TutorialKind, t: TutorialState): Lesson | undefined {
  return TUTORIALS[kind].lessons.find((l) => l.turn === t.turn);
}

/** True when the player may commit: outside a lesson anything goes, inside it must match. */
export function commitAllowed(state: GameState, kind: TutorialKind, t: TutorialState, commit: Commit | null): boolean {
  const lesson = lessonFor(kind, t);
  if (!lesson || !commit) return true;
  return lesson.check(state, commit);
}

interface Props {
  kind: TutorialKind;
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

export function Coach({ kind, lesson, tut, offTask, onBack, onNext, onReread, onSkip }: Props) {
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
  const lessons = TUTORIALS[kind].lessons;
  const lastLesson = lesson.turn === lessons[lessons.length - 1].turn;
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
