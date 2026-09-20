import { DEFAULT_DECK, expandDeck } from "./cards";
import type { DeckList } from "./cards";
import { drawUpTo } from "./deck";
import { shuffle } from "./rng";
import type { CardKind, FighterId, FighterState, GameConfig, GameState, Phase, Pile } from "./types";

export const DEFAULT_CONFIG: GameConfig = {
  boardRadius: 2,
  maxHealth: 30,
  maxStamina: 10,
  staminaRegen: 1,
  restStamina: 1,
  blockMultiplier: 0.5,
  critMultiplier: 1.5,
  maxTurns: 40,
  handSize: { attack: 3, defense: 3, movement: 2 },
};

export interface NewGameOptions {
  seed?: number;
  config?: Partial<GameConfig>;
  names?: [string, string];
  decks?: [DeckList, DeckList];
  /** Per-fighter starting health; defaults to config.maxHealth for both. */
  health?: [number, number];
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
    const piles = {} as Record<Phase, Record<CardKind, Pile>>;
    const hand = {} as Record<CardKind, string[]>;
    for (const phase of ["standing", "ground"] as const) {
      piles[phase] = {} as Record<CardKind, Pile>;
      for (const kind of ["attack", "defense", "movement"] as const) {
        const s = shuffle(expandDeck(decks[id][phase][kind]), rng);
        rng = s.state;
        piles[phase][kind] = { deck: s.result, discard: [] };
        hand[kind] = [];
      }
    }
    return {
      id,
      name: names[id],
      hex: startHexes[id],
      health: opts.health?.[id] ?? config.maxHealth,
      maxHealth: opts.health?.[id] ?? config.maxHealth,
      stamina: config.maxStamina,
      guard: null,
      hand,
      piles,
    };
  }) as [FighterState, FighterState];

  const state: GameState = { config, turn: 0, phase: "standing", top: null, fighters, rngState: rng, winner: null, log: [] };
  for (const fs of state.fighters) {
    for (const kind of ["attack", "defense", "movement"] as const) {
      const d = drawUpTo(fs.hand[kind], fs.piles.standing[kind], config.handSize[kind], state.rngState, { distinct: kind !== "attack" });
      fs.hand[kind] = d.hand;
      fs.piles.standing[kind] = d.pile;
      state.rngState = d.rngState;
    }
  }
  return state;
}
