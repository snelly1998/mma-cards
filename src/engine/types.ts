import type { FaceLook } from "../sprites/face";
import type { Hex } from "./hex";
import type { Decision } from "./judges";
import type { Ruleset } from "./rulesets";

// ---------- Phases ----------

/** Standing: the hex game. Clinch: locked together against the cage. Ground: top / bottom. */
export type Phase = "standing" | "clinch" | "ground";
export const PHASES: readonly Phase[] = ["standing", "clinch", "ground"];

// ---------- Cards ----------

/** What an attack is aimed at; decides which guard can stop it. */
export type Target = "head" | "body" | "legs" | "takedown" | "clinch" | "trip" | "gnp" | "sub";
/** `slip` is Head Movement: head strikes miss, everything else crits. */
export type GuardKind = "high" | "body" | "check" | "sprawl" | "slip" | "trip" | "gnp" | "sub" | "getup" | "pass";
export type MoveKind = "step" | "circle" | "retreat" | "lunge" | "getup" | "pass" | "break";
/**
 * Position a card needs; unset = either. On the ground top / bottom; in the clinch "top" is the dominant fighter
 * (the one pinning) and "bottom" the one with their back to the cage.
 */
export type Position = "top" | "bottom";
/** The three body areas that take damage separately from overall health. */
export type Area = "head" | "body" | "legs";
export const AREAS: readonly Area[] = ["head", "body", "legs"];
export type Sweep = "cw" | "ccw";

interface CardBase {
  id: string;
  name: string;
  phase: Phase;
  stamina: number;
  requires?: Position;
  /** A career fighter's trained-up copy of the card (2 to 5); unset is the plain card. See `levelCard`. */
  level?: number;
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
  /** What the strike is thrown with: punches crit on a rocked fighter and finish a knockdown; kicks can't hit a downed fighter. */
  strike?: "punch" | "kick" | "knee" | "elbow";
  /** Opens a combo: one more strike can follow it in the same commit (the Jab, the 209 Slap). */
  combo?: boolean;
  /** The guard that stops it, when it isn't the usual one for its target (the Guillotine: Defend Head). */
  guardedBy?: GuardKind;
  /** Only from the top of mount (the Rear Naked Choke). */
  mountOnly?: boolean;
  /** Can follow a combo opener even though it isn't a punch (a kick, knee or elbow trained to level 3). */
  comboFollow?: boolean;
  /** A takedown that lands straight in mount (the Double Leg). */
  toMount?: boolean;
  /** The body area its damage wears down, when it isn't the usual one for its target (the Kimura: body). */
  area?: Area;
  /** Throwing it ends the clinch: back to standing at the end of the turn, landed or not (the Spinning Elbow). */
  breaksClinch?: boolean;
  /** A clean hit makes the victim's movement cards cost 1 more stamina next turn (the Calf Kick). */
  hobbles?: boolean;
  /** A takedown that goes straight into a submission: its drain counts as one, so a clean hit can tap them (the Imanari Roll). */
  submits?: boolean;
  /** Thrown, it carries you a hex forward along its aim, landed or not, unless they're in that hex (the Flying Knee). */
  leaps?: boolean;
  /** From mount: a clean one traps an arm and takes the crucifix, where they can't Block ground and pound (see `GameState.crucifix`). */
  crucifix?: boolean;
  /** A fake: no damage, but if they have a guard up when it reaches them, they bite and drop it (the Feint). */
  feint?: boolean;
}

export interface DefenseCard extends CardBase {
  kind: "defense";
  guard: GuardKind;
  /** Damage dealt back on a timed parry. */
  counter: number;
  /** Stamina drained from the opponent on a timed parry (used by Block Getup / Block Pass / Defend Pass). */
  counterStamina?: number;
  /** A heavy counter (the Parry and the others learned in career mode): dearer than the plain guard, and counters harder. */
  heavy?: boolean;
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
  /** Pixel-art face, rolled from the match seed so both peers draw the same fighters. */
  look: FaceLook;
  hex: Hex;
  health: number;
  /** This fighter's starting health (may differ per fighter, e.g. difficulty handicaps). */
  maxHealth: number;
  stamina: number;
  /** This fighter's max stamina (a career fighter's training can take it past the config's). */
  maxStamina: number;
  guard: GuardKind | null;
  /**
   * Per-area health (separate from `health`). An area that reaches 0 knocks the fighter down (standing / clinch) and
   * refills to `areaKnockdownReset`; each round end adds `areaRoundRegen` to every area.
   */
  areas: Record<Area, number>;
  /** Max (and starting) health of each body area for this fighter. */
  maxAreas: Record<Area, number>;
  /**
   * Debuffs from an area hitting 0, cleared at the end of the round: head → rocked (punches crit),
   * body → winded (no free regen, only Rest), legs → hobbled (-1 attack speed, no Lunge).
   */
  broken: Record<Area, boolean>;
  /** Knocked down while standing: they must Stand Up (or eat a punch that takes the fight to the ground, in mount unless they guarded it). */
  downed: boolean;
  /** Slipped a strike with Head Movement last turn: this turn, their clean hits crit. */
  counterReady: boolean;
  /** A career fighter's perks (see `PERKS`); their card effects are already in the card ids. */
  perks?: string[];
  /** Added to the damage of every attack they land (a career fighter up a weight class hits softer: below 0). */
  power?: number;
  /** A career fighter's corner crew: what they give back between rounds, on top of the config's (see `CornerBonus`). */
  corner?: CornerBonus;
  /** Ate a clean Calf Kick last turn: this turn, every movement card costs 1 more stamina. */
  calfKicked?: boolean;
  /** Max stamina lost to body shots so far this fight (see `BODY_WEAR`): it doesn't come back between rounds. */
  bodyWear?: number;
  hand: Record<CardKind, string[]>;
  /** One set of piles per phase; the hand is redrawn from the new phase's piles on a phase change. */
  piles: Record<Phase, Record<CardKind, Pile>>;
}

/**
 * A corner crew's work between rounds, added to the config's `roundStamina` and `areaRoundRegen`: a coach's extra stamina
 * and head / body / legs, and a cutman's health (the only way health ever comes back), never past the fighter's max.
 * `coach` and `cutman` are their names, for the log.
 */
export interface CornerBonus {
  stamina: number;
  areas: number;
  health: number;
  coach?: string;
  cutman?: string;
}

// ---------- Commits (what a player secretly chooses each turn) ----------

/**
 * One movement slot: a movement card played on a hex, a rest (always available, +stamina), or — only while knocked
 * down — standing back up (no card needed).
 */
export type MovePlay = { rest: true } | { standUp: true } | { cardIndex: number; dest: Hex };
export type CardMovePlay = Extract<MovePlay, { cardIndex: number }>;

export function isRest(m: MovePlay): m is { rest: true } {
  return "rest" in m;
}

export function isStandUp(m: MovePlay): m is { standUp: true } {
  return "standUp" in m;
}

/** A slot that plays a movement card (not Rest, not Stand Up). */
export function isCardMove(m: MovePlay): m is CardMovePlay {
  return "cardIndex" in m;
}

/** A second strike thrown behind a combo opener, aimed from the same spot. */
export interface FollowUp {
  cardIndex: number;
  anchor: Hex;
  sweep: Sweep;
}

export type Commit =
  /**
   * One attack. Straights (width 1) may add one movement slot, resolved first; the anchor is then relative to the
   * destination. A combo opener (the Jab) may add a `followUp` strike, which resolves at its own speed.
   */
  | { type: "attack"; cardIndex: number; anchor: Hex; sweep: Sweep; move?: MovePlay; followUp?: FollowUp }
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
  /** Rounds in the fight; the fight lasts rounds × turnsPerRound turns. */
  rounds: number;
  turnsPerRound: number;
  /** Length of a round on the clock (unset: an MMA round's 5:00). Boxing rounds are 3:00, a wrestling match one 15:00 period. */
  roundSeconds?: number;
  /** Max (and starting) health of each body area: head / body / legs. */
  areaHealth: number;
  /** What a body area is set back to after it hits 0 and knocks the fighter down. */
  areaKnockdownReset: number;
  /** Added to every body area (up to the max) at the end of each round. Overall health never regenerates. */
  areaRoundRegen: number;
  /** Stamina recovered (up to the max) in the corner at the end of each round. */
  roundStamina: number;
  /** Stamina cost of standing up from a knockdown. */
  standUpStamina: number;
  /** Both fighters landing a clean Sub the same turn is a struggle: each loses this much stamina (instead of the Sub's drain) and nobody taps. */
  subStruggleStamina: number;
  handSize: Record<CardKind, number>;
  /** Which cards are legal, and boxing's knockdown rules (see `RULESETS`). Unset is MMA. */
  ruleset?: Ruleset;
}

export interface GameState {
  config: GameConfig;
  turn: number;
  phase: Phase;
  /** Who is on top on the ground, or dominant in the clinch; null when standing. */
  top: FighterId | null;
  /** Ground only: the top fighter has passed to mount (ground and pound crits, the bottom fighter can't submit). */
  mount: boolean;
  /** Wrestling: who's held mount, and for how many turns' ends in a row (see `PIN_COUNT`). Unset when nobody is. */
  pin?: { by: FighterId; count: number };
  /** Mount with an arm trapped (the Crucifix card): the bottom fighter can't Block ground and pound, and a Pass only gets them back to mount. */
  crucifix?: boolean;
  fighters: [FighterState, FighterState];
  rngState: number;
  winner: FighterId | "draw" | null;
  log: GameEvent[];
}

// ---------- Events (for UI / logs) ----------

/** The board as the bell rang, before the between-rounds reset sends everyone to their corners. */
export interface RoundEndView {
  phase: Phase;
  top: FighterId | null;
  mount: boolean;
  fighters: [RoundEndFighter, RoundEndFighter];
}
/** What a corner crew got back between rounds, past what everyone gets: health, stamina, and head / body / legs added up. */
export interface CornerGain {
  health: number;
  stamina: number;
  areas: number;
  coach?: string;
  cutman?: string;
}
export type RoundEndFighter = Pick<FighterState, "hex" | "downed" | "guard" | "areas" | "broken">;

export type GameEvent =
  | { type: "turnStart"; turn: number }
  /** `bell`: how the round ended (positions, guards, body areas) before the reset. */
  /** `corner`: what each fighter's crew gave back on top of the usual, when either has one (null for one who doesn't). */
  | { type: "roundStart"; round: number; bell: RoundEndView; corner?: [CornerGain | null, CornerGain | null] }
  | { type: "standUp"; fighter: FighterId }
  | { type: "move"; fighter: FighterId; card: string; from: Hex; to: Hex }
  | { type: "moveBlocked"; fighter: FighterId; card: string; dest: Hex; reason: string }
  | { type: "rest"; fighter: FighterId; stamina: number }
  /** `card`: the defense card played. */
  | { type: "guardSet"; fighter: FighterId; guard: GuardKind; card?: string }
  | { type: "guardDropped"; fighter: FighterId; reason: string }
  /** All attack events carry the arc (for replay/animation); hits also carry the victim's hex `at`. */
  /** `bit`: it was a Feint, and the defender fell for it and dropped their guard. */
  | { type: "attackWhiff"; fighter: FighterId; card: string; arc: Hex[]; slipped?: boolean; bit?: boolean }
  /** A timed guard ("counter" to players). */
  /** `mounted`: the attacker was in mount, so the timed guard only blocks it outright — no counter, no whiff cost. */
  /** `defense`: the defense card that countered it. */
  | { type: "attackParried"; fighter: FighterId; card: string; counter: number; arc: Hex[]; at: Hex; mounted?: boolean; defense?: string }
  | { type: "attackBlocked"; fighter: FighterId; card: string; damage: number; arc: Hex[]; at: Hex }
  /** `critWhy` says what made it a crit (walked into it / rocked / mount / against the cage / head movement). */
  | { type: "attackLanded"; fighter: FighterId; card: string; damage: number; staminaDamage: number; crit: boolean; critWhy?: string; caughtPassing: boolean; arc: Hex[]; at: Hex; /** Max stamina it took away for the rest of the fight (a body shot). */ wear?: number }
  /** A crit to the body on the feet: it found the liver, and they fold (the body area goes to 0). */
  | { type: "liverShot"; fighter: FighterId; card: string }
  /** speed: the cancelled attack's speed after conditions. by: the faster clean hit that stunned it, at its speed. */
  | { type: "attackCancelled"; fighter: FighterId; card: string; reason: string; arc: Hex[]; speed?: number; by?: { card: string; speed: number } }
  /** A chance perk came off: Cage Grabber stuffed a takedown on `fighter`'s side, `fighter`'s Eye Pokes jab stunned, or their Nut Shot kick landed low. */
  | { type: "perkProc"; fighter: FighterId; perk: "cage_grabber" | "eye_pokes" | "nut_shot" }
  /** Shoved back by a push kick. `to` is null when the cage stopped them and they didn't move. */
  | { type: "knockback"; fighter: FighterId; from: Hex; to: Hex | null }
  /** Carried forward by a leaping strike (Flying Knee, Superman Punch). */
  | { type: "leap"; fighter: FighterId; card: string; from: Hex; to: Hex }
  | { type: "getupBlocked"; fighter: FighterId; timed: boolean }
  | { type: "passBlocked"; fighter: FighterId; timed: boolean }
  /** reason: takedown / trip / clinch / pass (reversal) / mount / crucifix / escape (out of mount) / crucifixEscape (back to mount) / knockdown (clean punch on a downed fighter, into mount) / knockdownGuarded (guarded punch on a downed fighter, top without mount) */
  | { type: "positionChange"; top: FighterId; reason: string }
  /** A body area hit 0: the fighter is knocked down (standing / clinch) and the area stays broken for the round. */
  | { type: "areaBroken"; fighter: FighterId; area: Area; knockdown: boolean }
  /** Both fighters attempted conflicting state changes in the same turn; neither happens. */
  | { type: "stalemate"; what: "takedown" | "submission" | "position"; /** Submission struggle: stamina each fighter lost. */ stamina?: number }
  /** Clinch entry / pass: the fighter now against the cage, and where both ended up. */
  | { type: "pinned"; fighter: FighterId; hexes: [Hex, Hex] }
  /** `was`: the position just before it changed, so a replay can show what happened there first (a getup comes last). */
  | { type: "phaseChange"; phase: Phase; reason: string; was?: { phase: Phase; top: FighterId | null; mount: boolean } }
  /** Wrestling: the referee's count on a fighter holding mount (a pin at `PIN_COUNT`). */
  | { type: "pinCount"; fighter: FighterId; count: number }
  /** Boxing: a knockdown sends the fighter still standing off to a corner (`from` → `to`) while the referee counts. */
  | { type: "neutralCorner"; fighter: FighterId; from: Hex; to: Hex }
  /** `decision`: the judges' scorecards, when it went the distance. `countedOut`: a boxing KO on the ten count. */
  | { type: "gameOver"; winner: FighterId | "draw"; reason: string; decision?: Decision; countedOut?: boolean };
