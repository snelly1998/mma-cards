import type { Commit, FighterId, GameState } from "../engine";

/** Something to fight: a bot resolved locally, or a friend over the network. The fight screen only sees this. */
export interface Match {
  /** Opponent's display name. */
  label: string;
  /** Which fighter the local player controls. */
  playerId: FighterId;
  initial: GameState;
  /** Submit the local commit for `state.turn`; resolves with the next state once the opponent's commit is in. */
  submit(state: GameState, commit: Commit): Promise<GameState>;
  /** Start a fresh game; resolves with its initial state. */
  restart(): Promise<GameState>;
  subscribe(cb: (ev: MatchEvent) => void): () => void;
  close(): void;
  /** Present only when the opponent can receive messages (network games). */
  sendChat?(text: string): void;
  /** A bot only: what the opponent is giving away this turn, when they give anything away (see `tellShows`). */
  tell?(state: GameState): string | null;
  /** Watching, not fighting: the commit a bot makes for the local fighter this turn (the fight screen plays it itself). */
  auto?(state: GameState): Commit;
  /** Tutorial only: stop following the lesson script, so the opponent fights for real. */
  endScript?(): void;
}

export type MatchEvent =
  | { type: "opponentCommitted" }
  | { type: "restarted"; state: GameState }
  | { type: "disconnected"; reason: string }
  | { type: "chat"; from: "me" | "them"; text: string };
