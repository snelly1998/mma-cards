import type { Hex } from "./hex";

// ---------- Phases ----------

export type Phase = "standing" | "ground";

// ---------- Cards ----------

/** What an attack is aimed at; decides which guard can stop it. */
export type Target = "head" | "body" | "legs" | "takedown" | "gnp" | "sub";
export type GuardKind = "high" | "body" | "check" | "sprawl" | "gnp" | "sub" | "getup" | "pass";
export type MoveKind = "step" | "circle" | "retreat" | "lunge" | "getup" | "pass";
/** Ground position a card needs; unset = either. */
export type Position = "top" | "bottom";
export type Sweep = "cw" | "ccw";

interface CardBase {
  id: string;
  name: string;
  phase: Phase;
  stamina: number;
  requires?: Position;
}

export interface AttackCard extends CardBase {
  kind: "attack";
  /** Number of adjacent hexes the arc covers (1 = straight, 2 = hook, 3 = round kick). */
  width: 1 | 2 | 3;
  /** How far the arc extends outward along each direction (default 1). Range 2 also hits the hex behind each arc cell. */
  range?: number;
  target: Target;
  damage: number;
  /** Stamina removed from the defender on a clean hit. */
  staminaDamage?: number;
  /** Higher resolves first in an attack-vs-attack trade. */
  speed: number;
  /** Extra stamina lost when the arc hits nothing. */
  whiffStamina: number;
  /** A clean hit cancels the opponent's slower attack this turn (everything but the Jab). */
  stun?: boolean;
  /** Hexes the victim is shoved straight back on a clean hit — only from touching range (see `resolveTurn`). */
  knockback?: number;
}

export interface DefenseCard extends CardBase {
  kind: "defense";
  guard: GuardKind;
  /** Damage dealt back on a timed parry. */
  counter: number;
  /** Stamina drained from the opponent on a timed parry (used by Block Getup / Block Pass). */
  counterStamina?: number;
}

export interface MovementCard extends CardBase {
  kind: "movement";
  move: MoveKind;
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
  /** This fighter's starting health (may differ per fighter, e.g. difficulty handicaps). */
  maxHealth: number;
  stamina: number;
  guard: GuardKind | null;
  hand: Record<CardKind, string[]>;
  /** One set of piles per phase; the hand is redrawn from the new phase's piles on a phase change. */
  piles: Record<Phase, Record<CardKind, Pile>>;
}

// ---------- Commits (what a player secretly chooses each turn) ----------

/** One movement slot: a movement card played on a hex, or a rest (always available, +stamina). */
export type MovePlay = { rest: true } | { cardIndex: number; dest: Hex };

export function isRest(m: MovePlay): m is { rest: true } {
  return "rest" in m;
}

export type Commit =
  /** One attack. Straights (width 1) may add one movement slot, resolved first; the anchor is then relative to the destination. */
  | { type: "attack"; cardIndex: number; anchor: Hex; sweep: Sweep; move?: MovePlay }
  | { type: "moveDefend"; move: MovePlay; defenseIndex: number }
  | { type: "doubleMove"; moves: [MovePlay, MovePlay] };

// ---------- Game ----------

export interface GameConfig {
  boardRadius: number;
  maxHealth: number;
  maxStamina: number;
  staminaRegen: number;
  /** Stamina gained per Rest played. */
  restStamina: number;
  /** Damage multiplier for a passive (pre-existing guard) block. */
  blockMultiplier: number;
  /** Damage multiplier for a clean hit on a fighter who moved into the strike. */
  critMultiplier: number;
  maxTurns: number;
  handSize: Record<CardKind, number>;
}

export interface GameState {
  config: GameConfig;
  turn: number;
  phase: Phase;
  /** Who is on top while on the ground; null when standing. */
  top: FighterId | null;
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
  | { type: "rest"; fighter: FighterId; stamina: number }
  | { type: "guardSet"; fighter: FighterId; guard: GuardKind }
  | { type: "guardDropped"; fighter: FighterId; reason: string }
  /** All attack events carry the arc (for replay/animation); hits also carry the victim's hex `at`. */
  | { type: "attackWhiff"; fighter: FighterId; card: string; arc: Hex[] }
  | { type: "attackParried"; fighter: FighterId; card: string; counter: number; arc: Hex[]; at: Hex }
  | { type: "attackBlocked"; fighter: FighterId; card: string; damage: number; arc: Hex[]; at: Hex }
  | { type: "attackLanded"; fighter: FighterId; card: string; damage: number; staminaDamage: number; crit: boolean; caughtPassing: boolean; arc: Hex[]; at: Hex }
  | { type: "attackCancelled"; fighter: FighterId; card: string; reason: string; arc: Hex[] }
  /** Shoved back by a push kick. `to` is null when the cage stopped them and they didn't move. */
  | { type: "knockback"; fighter: FighterId; from: Hex; to: Hex | null }
  | { type: "getupBlocked"; fighter: FighterId; timed: boolean }
  | { type: "passBlocked"; fighter: FighterId; timed: boolean }
  | { type: "positionChange"; top: FighterId; reason: string }
  /** Both fighters attempted conflicting state changes in the same turn; neither happens. */
  | { type: "stalemate"; what: "takedown" | "submission" | "position" }
  | { type: "phaseChange"; phase: Phase; reason: string }
  | { type: "gameOver"; winner: FighterId | "draw"; reason: string };
