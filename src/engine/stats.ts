// Fight statistics, derived entirely from the event log (so they're identical on both sides of a network game).

import { getCard } from "./cards";
import { roundOf } from "./game";
import type { AttackCard, FighterId, GameConfig, GameState, Phase } from "./types";

/** Real-time length of a round; each turn is an equal slice of it. */
export const ROUND_SECONDS = 300;

/** How long a round is on the clock in this fight (a fight saved before rounds had lengths is MMA's 5:00). */
export function roundSeconds(config: GameConfig): number {
  return config.roundSeconds ?? ROUND_SECONDS;
}

export function secondsPerTurn(state: GameState): number {
  return roundSeconds(state.config) / state.config.turnsPerRound;
}

/**
 * When a finished fight ended: the round, and the time on that round's clock (a decision goes the full 5:00 of the
 * last round). `turn` is the number of turns fought; a fight stopped part-way (a towel) ends where it was.
 */
export function endTime(state: GameState): { round: number; seconds: number } {
  const tpr = state.config.turnsPerRound;
  const last = Math.max(0, state.turn - 1);
  return { round: Math.floor(last / tpr) + 1, seconds: ((last % tpr) + 1) * secondsPerTurn(state) };
}

/** "4:30" */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export interface FighterStats {
  strikesThrown: number;
  strikesLanded: number;
  /** Clean hits by area (ground and pound counts as head). */
  head: number;
  body: number;
  legs: number;
  damage: number;
  crits: number;
  knockdowns: number;
  takedownsTried: number;
  takedownsLanded: number;
  clinchesTried: number;
  clinchesLanded: number;
  subAttempts: number;
  /** Position changes you made: passes, reversals, mounts, escapes. */
  passes: number;
  parries: number;
  blocks: number;
  slips: number;
  /** Seconds spent on top on the ground or dominant in the clinch. */
  control: number;
}

export const emptyStats = (): FighterStats => ({
  strikesThrown: 0, strikesLanded: 0, head: 0, body: 0, legs: 0, damage: 0, crits: 0, knockdowns: 0,
  takedownsTried: 0, takedownsLanded: 0, clinchesTried: 0, clinchesLanded: 0, subAttempts: 0, passes: 0,
  parries: 0, blocks: 0, slips: 0, control: 0,
});

/** Field-by-field sum, for career totals. */
export function addStats(a: FighterStats, b: FighterStats): FighterStats {
  const out = { ...a };
  for (const k of Object.keys(b) as (keyof FighterStats)[]) out[k] = (a[k] ?? 0) + b[k];
  return out;
}

/** `rounds[0]` is the whole fight; `rounds[n]` is round n. Each entry is indexed by fighter id. */
export type FightStats = [FighterStats, FighterStats][];

export function computeStats(state: GameState): FightStats {
  const out: FightStats = [[emptyStats(), emptyStats()]];
  const perTurn = secondsPerTurn(state);
  let round = 1;
  let phase: Phase = "standing";
  let top: FighterId | null = null;
  const both = (id: FighterId, fn: (s: FighterStats) => void) => {
    fn(out[0][id]);
    fn(out[round][id]);
  };
  const other = (id: FighterId): FighterId => (id === 0 ? 1 : 0);

  for (const e of state.log) {
    switch (e.type) {
      case "turnStart":
        round = roundOf(state.config, e.turn);
        while (out.length <= round) out.push([emptyStats(), emptyStats()]);
        // Whoever holds the position as the turn starts is credited with that turn's clock.
        if (top !== null && phase !== "standing") both(top, (s) => (s.control += perTurn));
        break;
      case "phaseChange":
        phase = e.phase;
        top = null;
        break;
      case "positionChange":
        top = e.top;
        if (e.reason === "pass" || e.reason === "mount") both(e.top, (s) => s.passes++);
        if (e.reason === "escape") both(other(e.top), (s) => s.passes++);
        break;
      case "areaBroken":
        if (e.knockdown) both(other(e.fighter), (s) => s.knockdowns++);
        break;
      case "attackLanded":
      case "attackBlocked":
      case "attackParried":
      case "attackWhiff":
      case "attackCancelled": {
        const card = getCard(e.card) as AttackCard;
        const id = e.fighter;
        const grapple = card.target === "takedown" || card.target === "trip" ? "td" : card.target === "clinch" ? "clinch" : card.target === "sub" ? "sub" : null;
        if (e.type === "attackCancelled") break; // never left the hand: not counted as thrown
        if (grapple === "td") both(id, (s) => s.takedownsTried++);
        else if (grapple === "clinch") both(id, (s) => s.clinchesTried++);
        else if (grapple === "sub") both(id, (s) => s.subAttempts++);
        else both(id, (s) => s.strikesThrown++);
        if (e.type === "attackLanded") {
          both(id, (s) => {
            s.damage += e.damage;
            if (e.crit) s.crits++;
            if (grapple === "td") s.takedownsLanded++;
            else if (grapple === "clinch") s.clinchesLanded++;
            else if (!grapple) {
              s.strikesLanded++;
              const area = card.target === "gnp" ? "head" : card.target;
              if (area === "head" || area === "body" || area === "legs") s[area]++;
            }
          });
        }
        if (e.type === "attackBlocked") {
          both(id, (s) => (s.damage += e.damage));
          both(other(id), (s) => s.blocks++);
        }
        if (e.type === "attackParried" && e.mounted) both(other(id), (s) => s.blocks++);
        else if (e.type === "attackParried") {
          both(other(id), (s) => (s.parries++, (s.damage += e.counter)));
        }
        if (e.type === "attackWhiff" && e.slipped) both(other(id), (s) => s.slips++);
        break;
      }
    }
  }
  return out;
}
