// The scouting report: what a style bot likes to throw, what stops it, and its habits, read straight from its deck
// and its per-card leanings (so retuning a style updates its report).

import { DEFAULT_DECK, DEFENSES, PHASES, getCard, guardFor } from "../engine";
import type { AttackCard, Phase } from "../engine";
import type { Bot } from "./types";

export interface ScoutingReport {
  /** Their favourite attacks, best-loved first, each with the defense card that stops it. */
  favourites: { attack: string; guard: string | null }[];
  /** What they never (or all but never) throw. */
  never: string[];
  /** Their habits, one short sentence each. */
  habits: string[];
}

const NEVER_NAMES: Record<string, string> = { takedown: "takedowns", clinch: "the clinch" };

/** A leaning this strong or weaker and they as good as never play it. */
const AVOIDS = -3;
/** A leaning this strong and it's a habit worth mentioning. */
const HABIT = 2;

function attacksIn(deck: Bot["deck"]): Set<string> {
  const d = deck ?? DEFAULT_DECK;
  return new Set(PHASES.flatMap((p: Phase) => Object.entries(d[p].attack).filter(([, n]) => n > 0).map(([id]) => id)));
}

/** The basic defense card (in the default deck) that stops an attack. */
function stopper(card: AttackCard): string | null {
  const guard = guardFor(card);
  if (!guard) return null;
  const inDeck = (id: string) => (DEFAULT_DECK[card.phase].defense[id] ?? 0) > 0;
  const d = DEFENSES.find((x) => x.phase === card.phase && x.guard === guard && inDeck(x.id)) ?? DEFENSES.find((x) => x.phase === card.phase && x.guard === guard);
  return d?.name ?? null;
}

export function scout(bot: Bot): ScoutingReport | null {
  const style = bot.style;
  if (!style) return null;
  const lean = (id: string) => style.cards[id] ?? 0;
  const has = attacksIn(bot.deck);

  const favourites = Object.entries(style.cards)
    .filter(([id, w]) => w > 0 && has.has(id) && getCard(id).kind === "attack")
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([id]) => {
      const c = getCard(id) as AttackCard;
      return { attack: c.name, guard: stopper(c) };
    });

  // Taken out of their deck, or leaned against so hard they never pick it. Whole families read better as one word.
  const missing = [...attacksIn(DEFAULT_DECK)].filter((id) => !has.has(id) || lean(id) <= AVOIDS);
  const families: [string, (c: AttackCard) => boolean][] = [
    ["kicks", (c) => c.phase === "standing" && c.strike === "kick"],
    ["power punches (hooks, uppercuts, overhands)", (c) => ["hook", "body_hook", "uppercut", "overhand"].includes(c.id)],
    ["ground and pound or submissions", (c) => c.phase === "ground"],
  ];
  const never: string[] = [];
  let left = missing;
  for (const [label, inFamily] of families) {
    const all = [...attacksIn(DEFAULT_DECK)].filter((id) => inFamily(getCard(id) as AttackCard));
    if (all.length > 0 && all.every((id) => missing.includes(id))) {
      never.push(label);
      left = left.filter((id) => !all.includes(id));
    }
  }
  never.push(...left.map((id) => NEVER_NAMES[id] ?? getCard(id).name));

  const habits: string[] = [];
  const { adjacent, two } = style.range;
  if (adjacent >= 1 && adjacent > two) habits.push("Fights in the pocket, right on top of you.");
  if (two >= 1 && two > adjacent) habits.push("Likes it at range, two hexes out: close the distance or they'll pick you apart.");
  if (lean("head_movement") >= 1) habits.push("Slips head strikes: go to the body and legs.");
  if (lean("check") >= 1) habits.push("Checks leg kicks.");
  if (lean("break") >= HABIT) habits.push("Breaks out of the clinch as soon as they can.");
  if (lean("break") <= -HABIT) habits.push("Won't let go once they've tied you up.");
  if (lean("getup") >= HABIT) habits.push("Scrambles straight back up if you take them down.");
  if (lean("getup") <= -HABIT) habits.push("Happy on the ground: they won't try to stand up.");
  if (lean("block_getup") >= HABIT) habits.push("Pins you down when they're on top: time your Getup.");
  return { favourites, never, habits };
}
