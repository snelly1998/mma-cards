import type { Hex } from "./hex";

// ---------- Cards ----------

export type Target = "head" | "body" | "legs";
export type GuardKind = "high" | "body" | "check";
export type MoveKind = "step" | "circle" | "retreat" | "lunge";
export type Sweep = "cw" | "ccw";

export interface AttackCard {
  kind: "attack";
  id: string;
  name: string;
  /** Number of adjacent hexes the arc covers (1 = straight, 2 = hook, 3 = round kick). */
  width: 1 | 2 | 3;
  target: Target;
  damage: number;
  stamina: number;
  /** Higher resolves first in an attack-vs-attack trade. */
  speed: number;
  /** Extra stamina lost when the arc hits nothing. */
  whiffStamina: number;
  /** If it lands first in a trade, the slower attack is cancelled. */
  stun?: boolean;
}

export interface DefenseCard {
  kind: "defense";
  id: string;
  name: string;
  guard: GuardKind;
  /** Damage dealt back on a timed parry. */
  counter: number;
  stamina: number;
}

export interface MovementCard {
  kind: "movement";
  id: string;
  name: string;
  move: MoveKind;
  stamina: number;
}

export type Card = AttackCard | DefenseCard | MovementCard;
export type CardKind = Card["kind"];

// ---------- Fighter ----------

export type FighterId = 0 | 1;

export interface Pile {
  deck: string[];
  discard: string[];
}

export interface FighterState {
  id: FighterId;
  name: string;
  hex: Hex;
  health: number;
  stamina: number;
  guard: GuardKind | null;
  hand: Record<CardKind, string[]>;
  piles: Record<CardKind, Pile>;
}

// ---------- Commits (what a player secretly chooses each turn) ----------

export interface MovePlay {
  /** Index into hand.movement */
  cardIndex: number;
  dest: Hex;
}

export type Commit =
  | { type: "attack"; cardIndex: number; anchor: Hex; sweep: Sweep }
  | { type: "moveDefend"; move: MovePlay; defenseIndex: number }
  | { type: "doubleMove"; moves: [MovePlay, MovePlay] }
  /** Only legal when no other commit is; recovers stamina. */
  | { type: "rest" };

// ---------- Game ----------

export interface GameConfig {
  boardRadius: number;
  maxHealth: number;
  maxStamina: number;
  staminaRegen: number;
  restStamina: number;
  /** Damage multiplier for a passive (pre-existing guard) block. */
  blockMultiplier: number;
  maxTurns: number;
  handSize: Record<CardKind, number>;
}

export interface GameState {
  config: GameConfig;
  turn: number;
  fighters: [FighterState, FighterState];
  rngState: number;
  winner: FighterId | "draw" | null;
  log: GameEvent[];
}

// ---------- Events (for UI / logs) ----------

export type GameEvent =
  | { type: "turnStart"; turn: number }
  | { type: "move"; fighter: FighterId; card: string; from: Hex; to: Hex }
  | { type: "moveBlocked"; fighter: FighterId; card: string; dest: Hex; reason: string }
  | { type: "guardSet"; fighter: FighterId; guard: GuardKind }
  | { type: "guardDropped"; fighter: FighterId; reason: string }
  | { type: "attackWhiff"; fighter: FighterId; card: string; arc: Hex[] }
  | { type: "attackParried"; fighter: FighterId; card: string; counter: number }
  | { type: "attackBlocked"; fighter: FighterId; card: string; damage: number }
  | { type: "attackLanded"; fighter: FighterId; card: string; damage: number }
  | { type: "attackCancelled"; fighter: FighterId; card: string; reason: string }
  | { type: "rest"; fighter: FighterId }
  | { type: "gameOver"; winner: FighterId | "draw"; reason: string };
