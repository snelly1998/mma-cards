import type { Commit, DeckList, FighterId, GameState } from "../engine";
import type { BotStyle } from "./heuristicBot";

/** A bot picks a commit for `id` from the current state. Must be deterministic for a given state. */
export interface Bot {
  name: string;
  /** The cards this fighter fights with; the default deck when unset. */
  deck?: DeckList;
  /** The per-card leanings it plays with, for the scouting report (style bots only). */
  style?: BotStyle;
  choose(state: GameState, id: FighterId): Commit;
}
