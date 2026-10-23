// Moves: the cards your fighter knows, how far each is trained, and the loadout you take into a fight. Every win is
// 1 XP, spent on learning a move (your gym has to be good enough to teach it) or on training one you know up a level.
// Advanced moves cost more: a move costs its tier in XP to learn and to train, and the starter moves cost 1.

import { CARD_INDEX, DEFAULT_DECK, PERK_INDEX, PHASES, RENAMED, getCard, levelCard, leveledId, maxLevel, perkedId } from "../engine";
import type { CardKind, DeckList, Phase } from "../engine";
import type { GymId } from "./gyms";

export const XP_PER_WIN = 1;
/** The most copies of one card a pile can hold. */
export const MAX_COPIES = 3;
export const KINDS: readonly CardKind[] = ["attack", "defense", "movement"];

/**
 * Moves a new fighter doesn't know, and the gym tier that can teach each one: 1 anywhere, 2 at Parachute Box or better,
 * 3 only at Kinda Top Team or the Baltic Avenue Laboratory Co-operative. Every other card in the default deck is known from the start.
 */
export const MOVE_TIERS: Record<string, 1 | 2 | 3> = {
  // Standing
  uppercut: 1, body_hook: 1, feint: 1, push_kick: 1, oblique_kick: 1, single_leg: 1, calf_kick: 1,
  overhand: 2, body_kick: 2, side_kick: 2, superman_punch: 2, slap: 2, lunging_takedown: 2, double_leg: 2, spinning_back_fist: 2, head_movement: 2,
  head_kick: 3, spinning_back_kick: 3, flying_knee: 3, imanari_roll: 3,
  parry: 2, catch_and_return: 2, snap_down: 2, check_hook: 3,
  // Clinch
  trip: 1, whizzer: 1, thai_plum: 2, body_lock: 2, spinning_elbow: 2, guillotine: 3, suplex: 3,
  // Ground
  ground_elbows: 1, kimura: 1, counter_lock: 2, sweep: 2, crucifix: 2, upkick: 2, triangle_choke: 2, heel_hook: 3, rear_naked_choke: 3,
};

/** XP to learn a move, or to train it up a level: its tier, so the basics stay cheap and the showpieces cost 3. */
export function moveCost(id: string): number {
  return MOVE_TIERS[id] ?? 1;
}

/** The levels past this cost double: getting a move to 4 and 5 is a long-term project. */
export const ELITE_FROM = 4;

/** XP to train a move up to `level`: its tier, doubled for levels 4 and 5. */
export function levelCost(id: string, level: number): number {
  return moveCost(id) * (level >= ELITE_FROM ? 2 : 1);
}

/** Teachable moves since taken out of the game (the Standing Guillotine: the guillotine is a clinch move now). */
const REMOVED = ["standing_guillotine"];

function deckIds(list: DeckList): string[] {
  return PHASES.flatMap((p) => KINDS.flatMap((k) => Object.keys(list[p][k])));
}

/** What a new fighter knows: the basics of every phase, so there's always a way up, out and back. */
export const STARTER_MOVES: string[] = deckIds(DEFAULT_DECK).filter((id) => !(id in MOVE_TIERS));

/** How many cards each loadout pile holds: about half the default deck's, so every slot is a real choice. */
export const PILE_SIZES: Record<Phase, Record<CardKind, number>> = {
  standing: { attack: 12, defense: 8, movement: 6 },
  clinch: { attack: 8, defense: 6, movement: 4 },
  ground: { attack: 6, defense: 6, movement: 4 },
};

export function pileSize(phase: Phase, kind: CardKind): number {
  return PILE_SIZES[phase][kind];
}

export interface Moves {
  /** Unspent XP. */
  xp: number;
  /** Card ids you know, starter moves included. */
  known: string[];
  /** Cards trained past level 1. */
  levels: Record<string, number>;
  /** Your loadout: copies of each known card, by the pile it goes in (plain ids; `fightDeck` adds the levels). */
  deck: DeckList;
  /** The perks you've picked (see `PERKS`), at most one per slot you have open (see `perkSlots`). */
  perks: string[];
}

/** Every this many career wins opens another perk slot, with no limit. */
export const WINS_PER_PERK_SLOT = 5;
/** The slots past those, open for as long as you train at the best gyms: the Institute a third, Dagestan a fourth. */
export const GYM_PERK_SLOTS: Partial<Record<GymId, number>> = { summit: 1, dagestan: 2 };

/** How many perks you can have on: a slot for every `WINS_PER_PERK_SLOT` wins, and your gym's. */
export function perkSlots(wins: number, gym: GymId): number {
  return Math.floor(wins / WINS_PER_PERK_SLOT) + (GYM_PERK_SLOTS[gym] ?? 0);
}

/** Turn a perk on or off; null if it's already on or there's no open slot for it. */
export function togglePerk(m: Moves, id: string, slots: number): Moves | null {
  if (!PERK_INDEX[id]) return null;
  if (m.perks.includes(id)) return { ...m, perks: m.perks.filter((p) => p !== id) };
  if (m.perks.length >= slots) return null;
  return { ...m, perks: [...m.perks, id] };
}

export function newMoves(xp = 0): Moves {
  return { xp, known: STARTER_MOVES.slice(), levels: {}, deck: defaultDeck(STARTER_MOVES), perks: [] };
}

export function levelOf(m: Moves, id: string): number {
  return m.levels[id] ?? 1;
}

/** Which pile a card goes in. */
export function pileOf(id: string): { phase: Phase; kind: CardKind } {
  const c = getCard(id);
  return { phase: c.phase, kind: c.kind };
}

export function pileTotal(deck: DeckList, phase: Phase, kind: CardKind): number {
  return Object.values(deck[phase][kind]).reduce((a, b) => a + b, 0);
}

/** The default deck's mix of the cards you know, scaled down to the pile size and topped up evenly to fill it. */
export function defaultDeck(known: string[]): DeckList {
  const deck = {} as DeckList;
  for (const phase of PHASES) {
    deck[phase] = {} as DeckList[Phase];
    for (const kind of KINDS) deck[phase][kind] = defaultPile(known, phase, kind);
  }
  return deck;
}

function defaultPile(known: string[], phase: Phase, kind: CardKind): Record<string, number> {
  const ids = known.filter((id) => { const p = pileOf(id); return p.phase === phase && p.kind === kind; });
  const size = pileSize(phase, kind);
  const full = Object.values(DEFAULT_DECK[phase][kind]).reduce((a, b) => a + b, 0);
  const pile: Record<string, number> = Object.fromEntries(
    ids.map((id) => [id, Math.min(MAX_COPIES, Math.floor(((DEFAULT_DECK[phase][kind][id] ?? 0) * size) / full))]),
  );
  let total = Object.values(pile).reduce((a, b) => a + b, 0);
  while (total < size) {
    // Round up the ones the default deck leans on most first, then spread the rest evenly.
    const open = ids.filter((id) => pile[id] < MAX_COPIES)
      .sort((a, b) => pile[a] - pile[b] || (DEFAULT_DECK[phase][kind][b] ?? 0) - (DEFAULT_DECK[phase][kind][a] ?? 0));
    if (!open.length) break;
    pile[open[0]]++;
    total++;
  }
  return pile;
}

/**
 * A saved loadout brought up to date: merged cards under their new ids, and any pile that no longer fits (the pile
 * sizes or copy limit changed) dealt fresh from what you know.
 */
export function normalizeMoves(m: Moves): Moves {
  // A move that's been taken out of the game gives back the XP spent learning and training it.
  for (const id of REMOVED) {
    if (!m.known.includes(id)) continue;
    m = { ...m, xp: m.xp + (m.levels[id] ?? 1), known: m.known.filter((k) => k !== id), levels: Object.fromEntries(Object.entries(m.levels).filter(([k]) => k !== id)) };
  }
  const fix = (id: string) => RENAMED[id] ?? id;
  const known = [...new Set(m.known.map(fix))].filter((id) => CARD_INDEX[id]);
  for (const id of STARTER_MOVES) if (!known.includes(id)) known.push(id);
  const levels: Record<string, number> = {};
  for (const [id, n] of Object.entries(m.levels)) if (CARD_INDEX[fix(id)]) levels[fix(id)] = Math.max(levels[fix(id)] ?? 1, n);
  const deck = {} as DeckList;
  for (const phase of PHASES) {
    deck[phase] = {} as DeckList[Phase];
    for (const kind of KINDS) {
      const pile: Record<string, number> = {};
      for (const [id, n] of Object.entries(m.deck[phase]?.[kind] ?? {})) if (known.includes(fix(id))) pile[fix(id)] = (pile[fix(id)] ?? 0) + n;
      const counts = Object.values(pile);
      const fits = counts.every((n) => n <= MAX_COPIES) && counts.reduce((a, b) => a + b, 0) <= pileSize(phase, kind);
      deck[phase][kind] = fits ? pile : defaultPile(known, phase, kind);
    }
  }
  return { ...m, known, levels, deck, perks: (m.perks ?? []).filter((p) => PERK_INDEX[p]) };
}

/** Why you can't learn a move right now (null if you can). `gymTier` is your gym's. */
export function cantLearn(m: Moves, id: string, gymTier: number): string | null {
  if (m.known.includes(id)) return "Known";
  const tier = MOVE_TIERS[id];
  if (!tier) return "Not teachable";
  if (tier > gymTier) return `Needs a tier ${tier} gym`;
  if (m.xp < moveCost(id)) return `Needs ${moveCost(id)} XP`;
  return null;
}

/** Learn a move for its cost in XP. It goes into your loadout with one copy, taken from the card you carry most of in that pile. */
export function learn(m: Moves, id: string, gymTier: number): Moves | null {
  if (cantLearn(m, id, gymTier)) return null;
  const { phase, kind } = pileOf(id);
  const pile = { ...m.deck[phase][kind] };
  if (pileTotal(m.deck, phase, kind) >= pileSize(phase, kind)) {
    const most = Object.keys(pile).sort((a, b) => pile[b] - pile[a])[0];
    if (most) pile[most]--;
  }
  pile[id] = 1;
  return { ...m, xp: m.xp - moveCost(id), known: [...m.known, id], deck: withPile(m.deck, phase, kind, pile) };
}

/** Why you can't train a move up a level (null if you can). */
export function cantLevel(m: Moves, id: string): string | null {
  if (!m.known.includes(id)) return "Not known";
  if (levelOf(m, id) >= maxLevel(getCard(id))) return "Maxed";
  const cost = levelCost(id, levelOf(m, id) + 1);
  if (m.xp < cost) return `Needs ${cost} XP`;
  return null;
}

/** Train a known move up a level for its cost in XP. */
export function levelUp(m: Moves, id: string): Moves | null {
  if (cantLevel(m, id)) return null;
  const next = levelOf(m, id) + 1;
  return { ...m, xp: m.xp - levelCost(id, next), levels: { ...m.levels, [id]: next } };
}

/** What training a card from `level - 1` to `level` gets you, e.g. "+1 damage" or "can follow a Jab". */
export function levelPerk(id: string, level: number): string {
  const base = getCard(id);
  const was = levelCard(base, level - 1) as unknown as Record<string, unknown>;
  const now = levelCard(base, level) as unknown as Record<string, unknown>;
  const num = (c: Record<string, unknown>, k: string) => (typeof c[k] === "number" ? (c[k] as number) : 0);
  const out: string[] = [];
  for (const [key, label] of [["damage", "damage"], ["staminaDamage", "drain"], ["counter", "counter"], ["counterStamina", "drain"], ["speed", "speed"]] as const) {
    const d = num(now, key) - num(was, key);
    if (d) out.push(`+${d} ${label}`);
  }
  const cost = num(was, "stamina") - num(now, "stamina");
  if (cost) out.push(`−${cost} stamina`);
  const whiff = num(was, "whiffStamina") - num(now, "whiffStamina");
  if (whiff) out.push(num(now, "whiffStamina") ? `−${whiff} on a whiff` : "no whiff penalty");
  if (now.comboFollow && !was.comboFollow) out.push("can follow a Jab");
  return out.join(", ");
}

/** Carry `n` copies of a known card, or null if that's over the card's limit or overfills its pile. */
export function setCopies(m: Moves, id: string, n: number): Moves | null {
  if (!m.known.includes(id) || n < 0 || n > MAX_COPIES) return null;
  const { phase, kind } = pileOf(id);
  const pile = { ...m.deck[phase][kind], [id]: n };
  if (Object.values(pile).reduce((a, b) => a + b, 0) > pileSize(phase, kind)) return null;
  return { ...m, deck: withPile(m.deck, phase, kind, pile) };
}

/** The piles that aren't full yet: you can't fight until they are. */
export function shortPiles(m: Moves): { phase: Phase; kind: CardKind; have: number; size: number }[] {
  return PHASES.flatMap((phase) =>
    KINDS.map((kind) => ({ phase, kind, have: pileTotal(m.deck, phase, kind), size: pileSize(phase, kind) })).filter((p) => p.have < p.size),
  );
}

/** Your loadout as the engine takes it: every trained card under its leveled id, with your perks on it. */
export function fightDeck(m: Moves): DeckList {
  const deck = {} as DeckList;
  for (const phase of PHASES) {
    deck[phase] = {} as DeckList[Phase];
    for (const kind of KINDS) {
      deck[phase][kind] = Object.fromEntries(
        Object.entries(m.deck[phase][kind]).filter(([, n]) => n > 0).map(([id, n]) => [perkedId(leveledId(id, levelOf(m, id)), m.perks ?? []), n]),
      );
    }
  }
  return deck;
}

function withPile(deck: DeckList, phase: Phase, kind: CardKind, pile: Record<string, number>): DeckList {
  return { ...deck, [phase]: { ...deck[phase], [kind]: pile } };
}
