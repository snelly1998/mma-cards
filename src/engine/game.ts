import { DEFAULT_DECK, expandDeck } from "./cards";
import type { DeckList } from "./cards";
import { drawUpTo } from "./deck";
import { GAS_TANK_HEALTH, IRON_CHIN_HEAD, IRON_CHIN_STAMINA, KILLER_HEALTH, MARATHON_HEALTH, SECOND_WIND_MAX, SLIPPERY_HEALTH, STEROIDS_HEALTH, BODY_SNATCHER_HEALTH, IRON_LIVER_HEALTH, SHOWBOAT_STAMINA, TRASH_TALK_STAMINA } from "./perks";
import { randomLook } from "../sprites/face";
import type { FaceLook } from "../sprites/face";
import { shuffle } from "./rng";
import { ROUND_FORMATS } from "./rulesets";
import { AREAS, PHASES } from "./types";
import type { Area, CardKind, CornerBonus, FighterId, FighterState, GameConfig, GameState, Phase, Pile } from "./types";
import type { Hex } from "./hex";

export const DEFAULT_CONFIG: GameConfig = {
  boardRadius: 2,
  maxHealth: 30,
  maxStamina: 20,
  staminaRegen: 2,
  restStamina: 2,
  blockMultiplier: 0.5,
  critMultiplier: 1.5,
  rounds: 3,
  turnsPerRound: 10,
  areaHealth: 10,
  areaKnockdownReset: 5,
  areaRoundRegen: 5,
  roundStamina: 10,
  standUpStamina: 2,
  subStruggleStamina: 3,
  handSize: { attack: 3, defense: 3, movement: 2 },
};

/** Total turns in the fight. */
export function totalTurns(config: GameConfig): number {
  return config.rounds * config.turnsPerRound;
}

/** 1-based round a turn index falls in. */
export function roundOf(config: GameConfig, turn: number): number {
  return Math.floor(turn / config.turnsPerRound) + 1;
}

/** Each fighter's corner: where they stand at the opening bell and at the start of every round. */
export function startHexes(config: GameConfig): [Hex, Hex] {
  const r = Math.min(2, config.boardRadius);
  return [{ q: 0, r: -r }, { q: 0, r }];
}

export function freshAreas(config: GameConfig): Record<Area, number> {
  return Object.fromEntries(AREAS.map((a) => [a, config.areaHealth])) as Record<Area, number>;
}

export interface NewGameOptions {
  seed?: number;
  config?: Partial<GameConfig>;
  names?: [string, string];
  decks?: [DeckList, DeckList];
  /** Per-fighter starting health; defaults to config.maxHealth for both. */
  health?: [number, number];
  /** Per-fighter max stamina; defaults to config.maxStamina. */
  stamina?: [number, number];
  /** Per-fighter head / body / legs health; defaults to config.areaHealth for each. */
  areas?: [Record<Area, number> | undefined, Record<Area, number> | undefined];
  /** Per-fighter perks (a career fighter's): their max health / stamina / head costs and bonuses are applied here. */
  perks?: [string[] | undefined, string[] | undefined];
  /** A chosen look per fighter (e.g. a career fighter's); anyone without one gets a random look. */
  looks?: [FaceLook | undefined, FaceLook | undefined];
  /** Per-fighter damage added to every attack (see `FighterState.power`); none when unset. */
  power?: [number, number];
  /** Per-fighter corner crew (a career fighter's coach and cutman): what they give back between rounds. */
  corners?: [CornerBonus | undefined, CornerBonus | undefined];
}

export function createGame(opts: NewGameOptions = {}): GameState {
  // A sport's own clock (boxing's 3:00 rounds, wrestling's single 15:00 match) over MMA's; a wrestling match is always one period.
  const format = ROUND_FORMATS[opts.config?.ruleset ?? "mma"];
  const config: GameConfig = { ...DEFAULT_CONFIG, ...format, ...opts.config, ...(format?.rounds && { rounds: format.rounds }) };
  let rng = opts.seed ?? Date.now() >>> 0;
  // Looks come from their own stream off the seed, so they don't shift the card shuffles.
  let lookRng = rng ^ 0x5eedface;
  const names = opts.names ?? ["Player", "Computer"];
  const decks = opts.decks ?? [DEFAULT_DECK, DEFAULT_DECK];
  const starts = startHexes(config);

  const fighters = ([0, 1] as FighterId[]).map((id): FighterState => {
    const piles = {} as Record<Phase, Record<CardKind, Pile>>;
    const hand = {} as Record<CardKind, string[]>;
    for (const phase of PHASES) {
      piles[phase] = {} as Record<CardKind, Pile>;
      for (const kind of ["attack", "defense", "movement"] as const) {
        const s = shuffle(expandDeck(decks[id][phase][kind]), rng);
        rng = s.state;
        piles[phase][kind] = { deck: s.result, discard: [] };
        hand[kind] = [];
      }
    }
    const rolled = randomLook(lookRng);
    lookRng = rolled.state;
    return {
      id,
      name: names[id],
      look: opts.looks?.[id] ?? rolled.look,
      hex: starts[id],
      health: opts.health?.[id] ?? config.maxHealth,
      maxHealth: opts.health?.[id] ?? config.maxHealth,
      stamina: opts.stamina?.[id] ?? config.maxStamina,
      maxStamina: opts.stamina?.[id] ?? config.maxStamina,
      guard: null,
      areas: { ...(opts.areas?.[id] ?? freshAreas(config)) },
      maxAreas: { ...(opts.areas?.[id] ?? freshAreas(config)) },
      broken: { head: false, body: false, legs: false },
      downed: false,
      counterReady: false,
      hand,
      piles,
    };
  }) as [FighterState, FighterState];
  for (const me of fighters) {
    if (opts.power?.[me.id]) me.power = opts.power[me.id];
    if (opts.corners?.[me.id]) me.corner = { ...opts.corners[me.id]! };
    const perks = opts.perks?.[me.id] ?? [];
    if (!perks.length) continue;
    me.perks = perks.slice();
    if (perks.includes("iron_chin")) {
      me.areas.head += IRON_CHIN_HEAD;
      me.maxAreas.head += IRON_CHIN_HEAD;
      me.stamina -= IRON_CHIN_STAMINA;
      me.maxStamina -= IRON_CHIN_STAMINA;
    }
    // The perks that cost max health or stamina.
    const health = (perks.includes("gas_tank") ? GAS_TANK_HEALTH : 0) + (perks.includes("killer_instinct") ? KILLER_HEALTH : 0) + (perks.includes("slippery") ? SLIPPERY_HEALTH : 0)
      + (perks.includes("marathon") ? MARATHON_HEALTH : 0) + (perks.includes("body_snatcher") ? BODY_SNATCHER_HEALTH : 0) + (perks.includes("iron_liver") ? IRON_LIVER_HEALTH : 0) - (perks.includes("steroids") ? STEROIDS_HEALTH : 0);
    me.health -= health;
    me.maxHealth -= health;
    const stamina = (perks.includes("second_wind") ? SECOND_WIND_MAX : 0) + (perks.includes("showboat") ? SHOWBOAT_STAMINA : 0);
    me.stamina -= stamina;
    me.maxStamina -= stamina;
  }
  // Trash Talker: they walk out for the first round already fuming.
  for (const me of fighters) {
    if (me.perks?.includes("trash_talker")) fighters[me.id === 0 ? 1 : 0].stamina -= TRASH_TALK_STAMINA;
  }

  const state: GameState = { config, turn: 0, phase: "standing", top: null, mount: false, fighters, rngState: rng, winner: null, log: [] };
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
