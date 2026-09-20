import type { Commit, FighterId, GameState } from "../engine";

/** A bot picks a commit for `id` from the current state. Must be deterministic for a given state. */
export interface Bot {
  name: string;
  choose(state: GameState, id: FighterId): Commit;
}
