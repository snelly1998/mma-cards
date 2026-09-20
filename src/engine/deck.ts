import { shuffle } from "./rng";
import type { Pile } from "./types";

/** Draw one card; reshuffles the discard into the deck when empty. Returns null if both are empty. */
export function drawOne(pile: Pile, rngState: number): { card: string | null; pile: Pile; rngState: number } {
  let deck = pile.deck;
  let discard = pile.discard;
  let state = rngState;
  if (deck.length === 0) {
    if (discard.length === 0) return { card: null, pile, rngState };
    const s = shuffle(discard, state);
    deck = s.result;
    discard = [];
    state = s.state;
  }
  const [card, ...rest] = deck;
  return { card, pile: { deck: rest, discard }, rngState: state };
}

export function drawUpTo(
  hand: string[],
  pile: Pile,
  size: number,
  rngState: number,
): { hand: string[]; pile: Pile; rngState: number } {
  let h = hand.slice();
  let p = pile;
  let s = rngState;
  while (h.length < size) {
    const d = drawOne(p, s);
    if (d.card === null) break;
    h.push(d.card);
    p = d.pile;
    s = d.rngState;
  }
  return { hand: h, pile: p, rngState: s };
}
