import { createGame, resolveTurn, validateCommit } from "../engine";
import type { CardKind, Commit, FighterState, GameState, Phase } from "../engine";
import { heuristicBot } from "../ai";
import type { TutorialKind } from "../ui/Tutorial";
import type { Match } from "./types";

const KINDS = ["attack", "defense", "movement"] as const;

type Hands = Record<"player" | "coach", Record<CardKind, string[]>>;

/**
 * Deal a fixed hand from `phase`'s piles. The standing hand createGame dealt goes back into the standing deck first,
 * so a tutorial can start in any phase. The piles underneath stay the normal shuffled decks.
 */
function dealFixed(f: FighterState, phase: Phase, hand: Record<CardKind, string[]>) {
  for (const kind of KINDS) {
    f.piles.standing[kind].deck.push(...f.hand[kind]);
    f.hand[kind] = [];
    const pool = f.piles[phase][kind].deck;
    for (const id of hand[kind]) {
      const i = pool.indexOf(id);
      if (i < 0) throw new Error(`Tutorial hand needs a ${id} the ${phase} deck doesn't have`);
      pool.splice(i, 1);
    }
    f.hand[kind] = [...hand[kind]];
  }
}

/** Put these cards on top of a phase's decks (in order), so the hand dealt when the fight gets there is known. */
function stackDeck(f: FighterState, phase: Phase, top: Record<CardKind, string[]>) {
  for (const kind of KINDS) {
    const deck = f.piles[phase][kind].deck;
    for (const id of top[kind]) {
      const i = deck.indexOf(id);
      if (i < 0) throw new Error(`Tutorial needs a ${id} in the ${phase} deck`);
      deck.splice(i, 1);
    }
    f.piles[phase][kind].deck = [...top[kind], ...deck];
  }
}

interface Script {
  setup(state: GameState): void;
  /** Coach's scripted play for this turn, or null to let the bot fight. */
  coach(state: GameState): Commit | null;
}

/** Index of a card in Coach's hand. */
const idx = (state: GameState, kind: CardKind, id: string) => state.fighters[1].hand[kind].indexOf(id);

const SCRIPTS: Record<TutorialKind, Script> = {
  /**
   * Three hexes apart: one Step brings the Jab (reach 2) into range. Coach steps in, throws a straight at where you
   * were, then a straight at your head.
   */
  striking: {
    setup(state) {
      const hands: Hands = {
        player: { attack: ["jab", "hook", "cross"], defense: ["high_guard", "body_guard", "check"], movement: ["step", "circle"] },
        coach: { attack: ["cross", "cross", "jab"], defense: ["high_guard", "body_guard", "sprawl"], movement: ["step", "circle"] },
      };
      state.fighters[0].hex = { q: 0, r: -2 };
      state.fighters[1].hex = { q: 0, r: 1 };
      dealFixed(state.fighters[0], "standing", hands.player);
      dealFixed(state.fighters[1], "standing", hands.coach);
    },
    coach(state) {
      switch (state.turn) {
        case 0:
          // Adjacent to the player's landing hex.
          return { type: "doubleMove", moves: [{ cardIndex: idx(state, "movement", "step"), dest: { q: 0, r: 0 } }, { rest: true }] };
        case 1:
        case 2:
          // Aimed at the hex you're on now: turn 1 you circle out of it, turn 2 you counter it.
          return { type: "attack", cardIndex: idx(state, "attack", "cross"), anchor: state.fighters[0].hex, sweep: "cw" };
      }
      return null;
    },
  },
  /** Already on the ground, you on top in guard. Coach goes for a sub, escapes mount, then tries to stand. */
  ground: {
    setup(state) {
      const hands: Hands = {
        player: { attack: ["gnp", "gnp", "sub"], defense: ["block", "sub_block", "block_getup"], movement: ["pass", "getup"] },
        coach: { attack: ["sub", "sub", "gnp"], defense: ["block", "sub_block", "block_pass"], movement: ["pass", "getup"] },
      };
      state.phase = "ground";
      state.top = 0;
      state.mount = false;
      state.fighters[0].hex = { q: 0, r: 0 };
      state.fighters[1].hex = { q: 0, r: 1 };
      dealFixed(state.fighters[0], "ground", hands.player);
      dealFixed(state.fighters[1], "ground", hands.coach);
    },
    coach(state) {
      const opp = state.fighters[0].hex;
      switch (state.turn) {
        case 0:
          return { type: "attack", cardIndex: idx(state, "attack", "sub"), anchor: opp, sweep: "cw" };
        case 1:
          return { type: "doubleMove", moves: [{ cardIndex: idx(state, "movement", "pass"), dest: state.fighters[1].hex }, { rest: true }] };
        case 2:
          return { type: "doubleMove", moves: [{ cardIndex: idx(state, "movement", "getup"), dest: state.fighters[1].hex }, { rest: true }] };
      }
      return null;
    },
  },
  /**
   * Standing, touching. You clinch him (his Cross is slower and gets stunned), knee him on the cage, stop his pass,
   * then trip him. The clinch decks are stacked so both fighters draw the cards the lessons talk about.
   */
  clinch: {
    setup(state) {
      const hands: Hands = {
        player: { attack: ["clinch", "jab", "cross"], defense: ["high_guard", "sprawl", "head_movement"], movement: ["step", "circle"] },
        coach: { attack: ["cross", "jab", "hook"], defense: ["high_guard", "body_guard", "check"], movement: ["step", "circle"] },
      };
      state.fighters[0].hex = { q: 0, r: 0 };
      state.fighters[1].hex = { q: 0, r: 1 };
      dealFixed(state.fighters[0], "standing", hands.player);
      dealFixed(state.fighters[1], "standing", hands.coach);
      stackDeck(state.fighters[0], "clinch", { attack: ["knee", "elbow", "trip"], defense: ["defend_pass", "defend_head", "defend_body"], movement: ["break", "clinch_pass"] });
      stackDeck(state.fighters[1], "clinch", { attack: ["clinch_punch", "knee", "foot_stomp"], defense: ["defend_head", "defend_body", "defend_trip"], movement: ["clinch_pass", "break"] });
    },
    coach(state) {
      const you = state.fighters[0].hex;
      switch (state.turn) {
        case 0:
          return { type: "attack", cardIndex: idx(state, "attack", "cross"), anchor: you, sweep: "cw" };
        case 1:
          return { type: "moveDefend", move: { rest: true }, defenseIndex: idx(state, "defense", "defend_head") };
        case 2:
          return { type: "doubleMove", moves: [{ cardIndex: idx(state, "movement", "clinch_pass"), dest: state.fighters[1].hex }, { rest: true }] };
        case 3:
          return { type: "moveDefend", move: { rest: true }, defenseIndex: idx(state, "defense", "defend_body") };
      }
      return null;
    },
  },
};

/** Coach follows the lesson script, then fights for real. Falls back to the bot if a scripted play is ever illegal. */
function coachCommit(kind: TutorialKind, state: GameState): Commit {
  const c = SCRIPTS[kind].coach(state);
  if (c && validateCommit(state, 1, c) === null) return c;
  return heuristicBot.choose(state, 1);
}

export function tutorialMatch(kind: TutorialKind = "striking"): Match {
  const label = "Coach Davis";
  const newGame = () => {
    const state = createGame({ names: ["You", label], health: [30, 20] });
    SCRIPTS[kind].setup(state);
    return state;
  };
  return {
    label,
    playerId: 0,
    initial: newGame(),
    async submit(state, commit) {
      return resolveTurn(state, [commit, coachCommit(kind, state)]);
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
