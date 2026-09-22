import { PHASES } from "../engine";
import type { Commit, GameState } from "../engine";

/** Messages exchanged between the two browsers. The host is fighter 0, the guest fighter 1. */
export type NetMessage =
  /** Host → guest: start (or restart) a game from this seed. */
  | { t: "hello"; seed: number; rounds?: number }
  /** Either side: my commit for this turn, with a digest of the state I'm committing from. */
  | { t: "commit"; turn: number; commit: Commit; digest: string }
  /** Guest → host: please start a new game. */
  | { t: "rematch" }
  /** Host → guest: our states diverged; take mine. */
  | { t: "sync"; state: GameState }
  /** Either side: a chat line. */
  | { t: "chat"; text: string };

/** Digest of everything that must match between peers (names and log are local-only). */
export function stateDigest(s: GameState): string {
  const parts: unknown[] = [s.turn, s.phase, s.top, s.mount, s.rngState, s.winner];
  for (const f of s.fighters) {
    parts.push(f.hex.q, f.hex.r, f.health, f.stamina, f.guard, f.areas, f.broken, f.downed, f.hand.attack, f.hand.defense, f.hand.movement);
    for (const phase of PHASES) {
      for (const kind of ["attack", "defense", "movement"] as const) {
        parts.push(f.piles[phase][kind].deck.length, f.piles[phase][kind].discard.length);
      }
    }
  }
  const str = JSON.stringify(parts);
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = (Math.imul(h, 33) ^ str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

export function generateCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** PeerJS ids are global on the public signalling server, so namespace ours. */
export function peerIdForCode(code: string): string {
  return `koth-${code}`;
}
