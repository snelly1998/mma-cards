import { DEFAULT_DECK, expandDeck } from "./cards";
import { drawUpTo } from "./deck";
import { shuffle } from "./rng";
import type { CardKind, FighterId, FighterState, GameConfig, GameState, Pile } from "./types";

export const DEFAULT_CONFIG: GameConfig = {
  boardRadius: 2,
  maxHealth: 30,
  maxStamina: 10,
  staminaRegen: 2,
  restStamina: 1,
  blockMultiplier: 0.5,
  maxTurns: 40,
  handSize: { attack: 3, defense: 2, movement: 2 },
};

export interface NewGameOptions {
  seed?: number;
  config?: Partial<GameConfig>;
  names?: [string, string];
  decks?: [typeof DEFAULT_DECK, typeof DEFAULT_DECK];
}

export function createGame(opts: NewGameOptions = {}): GameState {
  const config = { ...DEFAULT_CONFIG, ...opts.config };
  let rng = opts.seed ?? Date.now() >>> 0;
  const names = opts.names ?? ["Player", "Computer"];
  const decks = opts.decks ?? [DEFAULT_DECK, DEFAULT_DECK];
  const r = config.boardRadius;
  const startHexes = [
    { q: 0, r: -Math.min(2, r) },
    { q: 0, r: Math.min(2, r) },
  ];

  const fighters = ([0, 1] as FighterId[]).map((id): FighterState => {
    const piles = {} as Record<CardKind, Pile>;
    const hand = {} as Record<CardKind, string[]>;
    for (const kind of ["attack", "defense", "movement"] as const) {
      const s = shuffle(expandDeck(decks[id][kind]), rng);
      rng = s.state;
      piles[kind] = { deck: s.result, discard: [] };
      hand[kind] = [];
    }
    return {
      id,
      name: names[id],
      hex: startHexes[id],
      health: config.maxHealth,
      stamina: config.maxStamina,
      guard: null,
      hand,
      piles,
    };
  }) as [FighterState, FighterState];

  const state: GameState = { config, turn: 0, phase: "standing", fighters, rngState: rng, winner: null, log: [] };
  for (const fs of state.fighters) {
    for (const kind of ["attack", "defense", "movement"] as const) {
      const d = drawUpTo(fs.hand[kind], fs.piles[kind], config.handSize[kind], state.rngState);
      fs.hand[kind] = d.hand;
      fs.piles[kind] = d.pile;
      state.rngState = d.rngState;
    }
  }
  return state;
}
