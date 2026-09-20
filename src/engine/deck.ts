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

/**
 * Draw the first card whose id isn't already in `hand`. Skipped cards stay in the deck in order.
 * Falls back to a duplicate only when every remaining card (deck + discard) is one.
 */
export function drawDistinct(hand: string[], pile: Pile, rngState: number): { card: string | null; pile: Pile; rngState: number } {
  let deck = pile.deck;
  let discard = pile.discard;
  let state = rngState;
  const pick = (from: string[]) => from.findIndex((id) => !hand.includes(id));

  let i = pick(deck);
  if (i < 0 && discard.length && pick(discard) >= 0) {
    // Nothing fresh on top; shuffle the discard back in underneath and look again.
    const s = shuffle(discard, state);
    deck = [...deck, ...s.result];
    discard = [];
    state = s.state;
    i = pick(deck);
  }
  if (i < 0) return drawOne({ deck, discard }, state);
  const card = deck[i];
  return { card, pile: { deck: [...deck.slice(0, i), ...deck.slice(i + 1)], discard }, rngState: state };
}

export function drawUpTo(
  hand: string[],
  pile: Pile,
  size: number,
  rngState: number,
  opts: { distinct?: boolean } = {},
): { hand: string[]; pile: Pile; rngState: number } {
  let h = hand.slice();
  let p = pile;
  let s = rngState;
  while (h.length < size) {
    const d = opts.distinct ? drawDistinct(h, p, s) : drawOne(p, s);
    if (d.card === null) break;
    h.push(d.card);
    p = d.pile;
    s = d.rngState;
  }
  return { hand: h, pile: p, rngState: s };
}
