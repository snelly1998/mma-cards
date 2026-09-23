import type { Commit, DeckList, FighterId, GameState } from "../engine";

/** A bot picks a commit for `id` from the current state. Must be deterministic for a given state. */
export interface Bot {
  name: string;
  /** The cards this fighter fights with; the default deck when unset. */
  deck?: DeckList;
  choose(state: GameState, id: FighterId): Commit;
}
