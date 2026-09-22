import { createGame, resolveTurn, validateCommit } from "../engine";
import type { CardKind, Commit, FighterState, GameState, Hex } from "../engine";
import { heuristicBot } from "../ai";
import type { Match } from "./types";

/** Three hexes apart: one Step brings the Jab (reach 2) into range. */
const START_HEXES: [Hex, Hex] = [{ q: 0, r: -2 }, { q: 0, r: 1 }];
/** Where the coach steps to on the first turn: adjacent to the player's landing hex. */
const COACH_STEP_TO: Hex = { q: 0, r: 0 };

const KINDS = ["attack", "defense", "movement"] as const;

/** Fixed opening hands so every lesson's cards are there. The piles underneath are the normal shuffled decks. */
const HANDS: Record<"player" | "coach", Record<CardKind, string[]>> = {
  player: { attack: ["jab", "hook", "cross"], defense: ["high_guard", "body_guard", "check"], movement: ["step", "circle"] },
  coach: { attack: ["cross", "cross", "jab"], defense: ["high_guard", "body_guard", "sprawl"], movement: ["step", "circle"] },
};

function dealFixed(f: FighterState, hand: Record<CardKind, string[]>) {
  for (const kind of KINDS) {
    const pool = [...f.hand[kind], ...f.piles.standing[kind].deck];
    for (const id of hand[kind]) {
      const i = pool.indexOf(id);
      if (i < 0) throw new Error(`Tutorial hand needs a ${id} the deck doesn't have`);
      pool.splice(i, 1);
    }
    f.hand[kind] = [...hand[kind]];
    f.piles.standing[kind].deck = pool;
  }
}

/**
 * The coach follows the lesson for three turns — steps in, throws a straight at where you were, then a straight at your
 * head — and fights for real after that. Falls back to the bot if a scripted play is ever illegal.
 */
function coachCommit(state: GameState): Commit {
  const me = state.fighters[1];
  const you = state.fighters[0];
  const idx = (kind: CardKind, id: string) => me.hand[kind].indexOf(id);
  let c: Commit | null = null;
  switch (state.turn) {
    case 0:
      c = { type: "doubleMove", moves: [{ cardIndex: idx("movement", "step"), dest: COACH_STEP_TO }, { rest: true }] };
      break;
    case 1:
    case 2:
      // Aimed at the hex you're on now: turn 1 you circle out of it, turn 2 you parry it.
      c = { type: "attack", cardIndex: idx("attack", "cross"), anchor: you.hex, sweep: "cw" };
      break;
  }
  if (c && validateCommit(state, 1, c) === null) return c;
  return heuristicBot.choose(state, 1);
}

export function tutorialMatch(): Match {
  const label = "Coach Davis";
  const newGame = () => {
    const state = createGame({ names: ["You", label], health: [30, 20] });
    state.fighters[0].hex = START_HEXES[0];
    state.fighters[1].hex = START_HEXES[1];
    dealFixed(state.fighters[0], HANDS.player);
    dealFixed(state.fighters[1], HANDS.coach);
    return state;
  };
  return {
    label,
    playerId: 0,
    initial: newGame(),
    async submit(state, commit) {
      return resolveTurn(state, [commit, coachCommit(state)]);
    },
    async restart() {
      return newGame();
    },
    subscribe() {
      return () => {};
    },
    close() {},
  };
}
