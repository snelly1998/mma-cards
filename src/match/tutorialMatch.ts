import { createGame, resolveTurn, validateCommit } from "../engine";
import type { Commit, GameState } from "../engine";
import { heuristicBot } from "../ai";
import { TUTORIALS, prepareLesson } from "../ui/lessons";
import type { TutorialKind } from "../ui/lessons";
import type { Match } from "./types";

/**
 * Coach follows the lesson script (one lesson per turn), then fights for real. Falls back to the bot once the script
 * is switched off, or if a scripted play is ever illegal.
 */
function coachCommit(kind: TutorialKind, state: GameState, scripted: boolean): Commit {
  const lesson = scripted ? TUTORIALS[kind].lessons[state.turn] : undefined;
  const c = lesson?.coach(state);
  if (c && validateCommit(state, 1, c) === null) return c;
  return heuristicBot.choose(state, 1);
}

export function tutorialMatch(kind: TutorialKind = "basic"): Match {
  const label = "Coach Davis";
  let scripted = true;
  const newGame = () => {
    scripted = true;
    // Coach has the health to soak up every lesson and still fight on after.
    return prepareLesson(createGame({ names: ["You", label], health: [30, 40] }), kind, 0);
  };
  return {
    label,
    playerId: 0,
    initial: newGame(),
    async submit(state, commit) {
      return resolveTurn(state, [commit, coachCommit(kind, state, scripted)]);
    },
    async restart() {
      return newGame();
    },
    subscribe() {
      return () => {};
    },
    close() {},
    endScript() {
      scripted = false;
    },
  };
}
