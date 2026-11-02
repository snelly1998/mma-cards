// The fight scene: the amateur league, the regional promotion, and the three national leagues above it (Snellator, TWO FC
// and the UHC), the fighters in each, their rankings, and the fight cards they all fight on. A card every two months, so a fight every four for you (three a year); everyone gets older, and retires at 45.
// Pure and seeded: the same circuit and the same results always play out the same way.

import { bjjMmaBot, boxerBot, karateBot, muayThaiBot, wrestlerBot } from "../ai";
import type { Bot } from "../ai";
import { AREAS, DEFAULT_CONFIG, getCard, leveledId, maxLevel, perkedId } from "../engine";
import type { Area, CornerBonus, DeckList } from "../engine";
import { nextRandom } from "../engine/rng";
import { autoFight } from "../match/autoFight";
import type { AutoFighter } from "../match/autoFight";
import { randomLook } from "../sprites/face";
import type { FaceLook } from "../sprites/face";
import { afterFight, newContract } from "./contracts";
import { GYM_PERK_SLOTS, MOVE_TIERS, WINS_PER_PERK_SLOT, XP_PER_WIN, levelCost } from "./moves";
import type { Contract } from "./contracts";
import { cornerBonus, cpuCrew } from "./crew";
import { CARDS_PER_TURN, CPU_HEAVY, CPU_START, CYCLES, banTurns, cpuCaughtOdds, cpuCycle, cpuCycleHealth, tickCpuCycle } from "./juice";
import type { CpuCycle, CycleKind } from "./juice";

export type Outcome = "win" | "loss" | "draw";
/** How it ended: the engine's reasons, or "towel" for a forfeit. */
/** How a fight ended. A pin only happens under wrestling rules. */
export type Method = "KO" | "submission" | "pin" | "decision" | "towel";

export type Style = "karate" | "boxer" | "muayThai" | "wrestler" | "bjj";

/** Each fighting style: the bot that fights it, and the build it tends to come in (inches, pounds). */
export const STYLES: Record<Style, { bot: Bot; label: string; blurb: string; height: [number, number]; weight: [number, number] }> = {
  karate: { bot: karateBot, label: "Karate", blurb: "Fast strikes from range, then gone.", height: [72, 77], weight: [155, 180] },
  boxer: { bot: boxerBot, label: "Boxer", blurb: "Lives in the pocket. Dirty boxes in the clinch.", height: [68, 73], weight: [150, 185] },
  muayThai: { bot: muayThaiBot, label: "Muay Thai", blurb: "Kicks, then drags you into knees and elbows.", height: [69, 74], weight: [145, 175] },
  wrestler: { bot: wrestlerBot, label: "Wrestler", blurb: "Gets it to the ground at all costs.", height: [65, 70], weight: [170, 210] },
  bjj: { bot: bjjMmaBot, label: "BJJ", blurb: "Drags you down and hunts the tap, not the knockout.", height: [68, 74], weight: [155, 195] },
};

/** Your id in the rankings and on the cards. */
export const PLAYER = "player";

/** The levels you can fight at: you start in the amateurs, get called up to the regionals, then the national leagues. */
export type Level = "amateur" | "regional" | "snellator" | "two" | "uhc";
/** Lowest first: the order their bouts go on a card. */
export const LEVELS: Level[] = ["amateur", "regional", "snellator", "two", "uhc"];
/** The national leagues, lowest first: each makes its own offers (see `earnsOffer`). */
export const NATIONAL: Level[] = ["snellator", "two", "uhc"];

/**
 * Whether a fighter started out in a national league (their id has its prefix) rather than coming up through your
 * region's: those sign from all over the world. The ones who moved up from your region stay local.
 */
export function isInternational(id: string): boolean {
  return NATIONAL.some((l) => {
    const { prefix } = DIVISIONS[l];
    return id.startsWith(prefix) && /^\d+$/.test(id.slice(prefix.length));
  });
}

/** How high a level is: 0 for the amateurs. */
export function levelRank(level: Level): number {
  return LEVELS.indexOf(level);
}

/** Numbered ranks in every division; anyone below is unranked. The top one holds the belt (unless it's vacant). */
export const RANKED = 15;

export interface DivisionSpec {
  label: string;
  /** How many fighters it has (not counting you). */
  size: number;
  /** Health by starting place (0 for the top): theirs for good, and whoever replaces them when they retire gets it too. */
  health: (place: number) => number;
  /** How old they are at the start, and when a newcomer debuts. */
  age: [number, number];
  debut: [number, number];
  /** A few start out as veterans this old: they're the first to retire. */
  veterans: { chance: number; age: [number, number] };
  /** Wins on top of the ones their starting place gives them. */
  experience: number;
  /** Their ids: this and a number. */
  prefix: string;
}

export const DIVISIONS: Record<Level, DivisionSpec> = {
  // The best 5 at the start are tougher, for good: 30 health instead of 20.
  amateur: { label: "Amateur", size: 15, health: (i) => (i < 5 ? 30 : 20), age: [18, 32], debut: [18, 22], veterans: { chance: 0, age: [0, 0] }, experience: 0, prefix: "a" },
  // The top 5 have 50 health, the rest of the ranked 40, and the unranked 30.
  regional: { label: "Regional", size: 20, health: (i) => (i < 5 ? 50 : i < RANKED ? 40 : 30), age: [21, 38], debut: [21, 25], veterans: { chance: 0.15, age: [40, 44] }, experience: 2, prefix: "r" },
  // The national leagues: 10 more health at every step up.
  snellator: { label: "Snellator", size: 20, health: (i) => (i < 5 ? 60 : i < RANKED ? 50 : 40), age: [22, 39], debut: [22, 27], veterans: { chance: 0.15, age: [40, 44] }, experience: 4, prefix: "s" },
  two: { label: "TWO FC", size: 20, health: (i) => (i < 5 ? 70 : i < RANKED ? 60 : 50), age: [23, 40], debut: [23, 28], veterans: { chance: 0.2, age: [40, 44] }, experience: 6, prefix: "t" },
  uhc: { label: "UHC", size: 20, health: (i) => (i < 5 ? 80 : i < RANKED ? 70 : 60), age: [24, 40], debut: [24, 29], veterans: { chance: 0.2, age: [40, 44] }, experience: 8, prefix: "u" },
};

/** What gets you an offer from each national league. Snellator goes by popularity, TWO FC by results, the UHC by both. */
export const SNELLATOR_POPULARITY = 100;
export const UHC_POPULARITY = 500;
/**
 * The regional fast track: an unbeaten regional champion with this many finishes there gets the UHC's call at
 * `FAST_TRACK_POPULARITY`, skipping Snellator and TWO FC. Never from the amateurs.
 */
export const FAST_TRACK_FINISHES = 3;
export const FAST_TRACK_POPULARITY = 300;
/** TWO FC wants a champion, or a Snellator contender (top 5) on a win streak; the UHC a champion or a TWO FC contender. */
export const OFFER_TOP = 5;
export const OFFER_STREAK = 3;
/** A CPU champion who's defended the belt this many times moves up a level in the January window (see `offseason`). */
export const CHAMPION_MOVES_UP = 1;
/** The most fighters a league sends up each January; it sends as many of its own down to the league below in return. */
export const MOVES_PER_YEAR = 2;
/** A contender (top 5) moves up on a win streak this long: two of their three fights that year, and the last one. */
export const MOVE_STREAK = 2;
/** Who gets sent down first: anyone this far from the bottom who's lost this many in a row. */
export const SLIDE_PLACES = 3;
export const SLIDE = 3;

/**
 * How CPU fighters change: they get better after every fight until `until` (by more for a win), up to their potential;
 * they hold steady after that, and from `declineAge` they lose some health every January. Never below `floor`.
 */
export const GROWTH = { until: 31, win: 3, other: 1, declineAge: 35, decline: [0, 2] as [number, number], floor: 10 };

/** What a CPU fighter can grow besides health: points on top of the defaults, like your training. */
export type Trainable = "stamina" | Area;
export const TRAINABLE: Trainable[] = ["stamina", ...AREAS];

/**
 * Where each point a CPU fighter grows by goes: a pick weighted by what a point of each wins them against health's 1
 * (from `npm run sim:value`). A head that takes longer to break is worth as much as health to everyone; stamina carries
 * wrestlers and karateka but does little for boxers and Muay Thai; body is worth something to wrestlers; and legs barely
 * matter to anyone. Those low-value stats keep a token 0.2 so they still come up now and then. A weight shrinks as they
 * put more in, to nothing at `TRAIN_CAP`, so nobody pours their growth into one thing.
 */
export const TRAIN_WEIGHT: Record<Style, Record<Trainable, number>> = {
  karate: { stamina: 1, head: 1, body: 0.2, legs: 0.2 },
  boxer: { stamina: 0.2, head: 1, body: 0.2, legs: 0.2 },
  muayThai: { stamina: 0.2, head: 1, body: 0.4, legs: 0.2 },
  wrestler: { stamina: 1.5, head: 1, body: 0.75, legs: 0.2 },
  bjj: { stamina: 1.5, head: 1, body: 0.5, legs: 0.2 },
};
export const TRAIN_CAP: Record<Trainable, number> = { stamina: 10, head: 6, body: 6, legs: 4 };

/**
 * How often a fighter gives away their next move, from the least talented at the level (the lowest health there) to the
 * most. Higher leagues give less away.
 */
export const TELL_CHANCE: Record<Level, { worst: number; best: number }> = {
  amateur: { worst: 0.5, best: 0.35 },
  regional: { worst: 0.35, best: 0.2 },
  snellator: { worst: 0.3, best: 0.15 },
  two: { worst: 0.25, best: 0.1 },
  uhc: { worst: 0.15, best: 0.05 },
};

/** The lowest and highest health a level's fighters start with. */
export function healthRange(level: Level): [number, number] {
  const spec = DIVISIONS[level];
  const all = Array.from({ length: spec.size }, (_, i) => spec.health(i));
  return [Math.min(...all), Math.max(...all)];
}

/** A CPU fighter as they fight: their health, and the default stamina and head, body and legs plus what they've grown. */
export function cpuBuild(f: CircuitFighter): { health: number; stamina: number; areas: Record<Area, number> } {
  const t = (k: Trainable) => f.trained?.[k] ?? 0;
  return {
    health: f.health + cpuCycleHealth(f.cycle),
    stamina: DEFAULT_CONFIG.maxStamina + t("stamina"),
    areas: Object.fromEntries(AREAS.map((a) => [a, DEFAULT_CONFIG.areaHealth + t(a)])) as Record<Area, number>,
  };
}

/** Everything a fighter has grown to: health and every trained point (what `potential` caps). */
function grown(f: CircuitFighter): number {
  return f.health + TRAINABLE.reduce((n, k) => n + (f.trained?.[k] ?? 0), 0);
}

export function tellChance(f: CircuitFighter): number {
  const { worst, best } = TELL_CHANCE[f.level];
  return worst + (best - worst) * talent(f);
}

/** The hardest moves the gyms at each level teach CPU fighters (see `MOVE_TIERS`): the amateurs train at tier 1 gyms, the pros at tier 3. */
export const CPU_GYM_TIER: Record<Level, 1 | 2 | 3> = { amateur: 1, regional: 2, snellator: 3, two: 3, uhc: 3 };

/**
 * The moves each style likes best, first to be trained among the cards they carry as many of, and the ones from outside
 * their deck they learn (with `LEARNED_COPIES`) once everything they carry is at level 2. See `cpuMoves`.
 */
export const MOVE_PLAN: Record<Style, string[]> = {
  karate: ["jab", "push_kick", "side_kick", "cross", "high_guard", "check", "spinning_back_kick", "superman_punch", "parry", "feint", "check_hook"],
  boxer: ["jab", "cross", "hook", "uppercut", "body_hook", "high_guard", "clinch_punch", "parry", "spinning_back_fist", "catch_and_return", "slap"],
  muayThai: ["leg_kick", "knee", "elbow", "body_kick", "thai_plum", "check", "catch_and_return", "spinning_elbow", "whizzer", "flying_knee"],
  wrestler: ["takedown", "gnp", "double_leg", "single_leg", "sub", "sprawl", "ground_elbows", "snap_down", "body_lock", "whizzer", "suplex", "rear_naked_choke", "crucifix"],
  bjj: ["sub", "kimura", "triangle_choke", "single_leg", "guillotine", "counter_lock", "sweep", "rear_naked_choke", "heel_hook", "imanari_roll", "snap_down"],
};
export const LEARNED_COPIES = 2;

/**
 * The XP a CPU fighter has had to spend: `XP_PER_WIN` for every win, like yours, plus what their league's gyms drill
 * into everyone there (`base`), plus up to `talent` more the more talented they are for their level (their health, from
 * the lowest it starts anyone on there to the highest). So the better fighters at a level come in better drilled than the
 * rest, and keep improving as they grow and win. Trained moves are what tells fighters apart in the cage: a deck trained
 * to level 2 beats the same fighter untrained about 75% of the time, where 20 more health alone is worth about 54%
 * (`npm run sim:talent`). Kept low in the amateurs and regionals, where you start out with nothing trained.
 */
export const CPU_XP: Record<Level, { base: number; talent: number }> = {
  amateur: { base: 0, talent: 5 },
  regional: { base: 0, talent: 8 },
  snellator: { base: 2, talent: 12 },
  two: { base: 4, talent: 16 },
  uhc: { base: 6, talent: 20 },
};

/** How talented a fighter is for their level: 0 at the lowest health anyone starts on there, 1 at the highest. */
function talent(f: CircuitFighter): number {
  const [lo, hi] = healthRange(f.level);
  return hi > lo ? Math.min(1, Math.max(0, (f.health - lo) / (hi - lo))) : 0.5;
}

export function cpuXp(f: CircuitFighter, wins: number): number {
  const { base, talent: most } = CPU_XP[f.level];
  return wins * XP_PER_WIN + base + Math.round(most * talent(f));
}

/**
 * The perks each style picks, in order, one for each slot they have open (see `cpuPerkSlots`): a slot every
 * `WINS_PER_PERK_SLOT` wins like yours, and the UHC's own gyms' extra slots at the top.
 */
export const PERK_PLAN: Record<Style, string[]> = {
  karate: ["killer_instinct", "iron_chin", "fast_kicks", "iron_liver", "marathon", "nut_shot", "gas_tank", "second_wind", "eye_pokes"],
  boxer: ["heavy_hands", "steroids", "volume_puncher", "counter_puncher", "iron_chin", "eye_pokes", "marathon", "body_snatcher", "second_wind"],
  muayThai: ["fast_kicks", "nut_shot", "steroids", "clinch_monster", "marathon", "killer_instinct", "body_snatcher", "iron_chin", "second_wind"],
  wrestler: ["shooter", "marathon", "slippery", "iron_liver", "hammer_fists", "heavy_hands", "gas_tank", "second_wind", "iron_chin"],
  bjj: ["submission_ace", "marathon", "gas_tank", "wrestlers_base", "never_tap", "slippery", "iron_chin", "second_wind"],
};

/**
 * A CPU fighter's perk slots: one every `WINS_PER_PERK_SLOT` career wins, as you get them, and the UHC trains its own the
 * way the best gyms train you (`GYM_PERK_SLOTS`): its fighters at the Institute (one more), its champion in Dagestan (two).
 */
export function cpuPerkSlots(c: Circuit, f: CircuitFighter): number {
  const uhc = f.level === "uhc" && f.retired === undefined;
  const gym = !uhc ? 0 : champion(c, "uhc") === f.id ? GYM_PERK_SLOTS.dagestan! : GYM_PERK_SLOTS.summit!;
  return Math.floor(careerWins(c, f.id) / WINS_PER_PERK_SLOT) + gym;
}

/** Every win someone has, in every league. */
export function careerWins(c: Circuit, id: string): number {
  return LEVELS.reduce((n, l) => n + (c.divisions[l].records[id]?.wins ?? 0), 0);
}

/**
 * What XP buys a fighter who isn't yours: the moves they learn and how far they train each. Everything in `deck` goes to
 * level 2 first, the cards they carry most of first (`plan` breaking ties), then they learn the plan's new moves, then
 * round again to level 3, 4 and 5. Each costs what it costs you (`levelCost`); they save up for the next one rather than
 * skip it, and pass over one their gym can't teach (above `tier`, see `MOVE_TIERS`), that `allowed` rules out, or that's maxed.
 */
export function planMoves(deck: DeckList, plan: string[], xp: number, tier: number, allowed: (id: string) => boolean = () => true): { learned: string[]; levels: Record<string, number> } {
  const copies = new Map<string, number>();
  for (const phase of Object.values(deck)) for (const pile of Object.values(phase)) for (const [id, n] of Object.entries(pile)) copies.set(id, n);
  const fresh = plan.filter((id) => !copies.has(id) && allowed(id));
  const priority = (id: string) => (plan.includes(id) ? plan.indexOf(id) : plan.length);
  const carried = [...copies.keys()].sort((a, b) => copies.get(b)! - copies.get(a)! || priority(a) - priority(b));
  const steps: [string, number][] = [
    ...carried.map((id): [string, number] => [id, 2]),
    ...fresh.map((id): [string, number] => [id, 1]),
    ...[3, 4, 5].flatMap((level) => [...carried, ...fresh].map((id): [string, number] => [id, level])),
  ];
  const learned: string[] = [];
  const levels: Record<string, number> = {};
  for (const [id, target] of steps) {
    const known = copies.has(id) || learned.includes(id);
    if ((MOVE_TIERS[id] ?? 1) > tier || target > maxLevel(getCard(id)) || (target > 1 && !known)) continue;
    const cost = levelCost(id, target);
    if (xp < cost) break;
    xp -= cost;
    if (target === 1) learned.push(id);
    else levels[id] = target;
  }
  return { learned, levels };
}

/** A bot's deck with learned moves added (`LEARNED_COPIES` each), every card at its trained level, and perks on. */
export function kitDeck(deck: DeckList, learned: string[], levels: Record<string, number>, perks: string[]): DeckList {
  const out = structuredClone(deck) as DeckList;
  for (const id of learned) {
    const card = getCard(id);
    out[card.phase][card.kind][id] = LEARNED_COPIES;
  }
  for (const phase of Object.values(out))
    for (const [kind, pile] of Object.entries(phase))
      (phase as Record<string, Record<string, number>>)[kind] = Object.fromEntries(
        Object.entries(pile).map(([id, n]) => [perkedId(leveledId(id, levels[id] ?? 1), perks), n]),
      );
  return out;
}

/**
 * What a CPU fighter has made of their XP (see `cpuXp`, `planMoves`) and their perk slots (`cpuPerkSlots`, filled from
 * their style's `PERK_PLAN`). Worked out every time rather than saved, so an old save's fighters have them too.
 */
export function cpuMoves(c: Circuit, f: CircuitFighter): { learned: string[]; levels: Record<string, number>; perks: string[] } {
  const { learned, levels } = planMoves(STYLES[f.style].bot.deck!, MOVE_PLAN[f.style], cpuXp(f, careerWins(c, f.id)), CPU_GYM_TIER[f.level]);
  return { learned, levels, perks: PERK_PLAN[f.style].slice(0, cpuPerkSlots(c, f)) };
}

/** A CPU fighter ready to fight: their style's bot with their moves and perks, their build, and their corner crew. */
export function cpuFighter(c: Circuit, f: CircuitFighter): AutoFighter & { perks: string[]; corner: CornerBonus } {
  const { learned, levels, perks } = cpuMoves(c, f);
  const base = STYLES[f.style].bot;
  return { bot: { ...base, deck: kitDeck(base.deck!, learned, levels, perks) }, name: f.name, perks, corner: cornerBonus(cpuCrew(f.level, careerWins(c, f.id))), ...cpuBuild(f) };
}

/** A title shot takes a place in the top 5 (behind the champion) and this many wins in a row. */
export const CONTENDERS = 5;
export const TITLE_STREAK = 3;
/** Or a dominant run: a place in the top 10 and this many wins in a row. */
export const DOMINANT_TOP = 10;
export const DOMINANT_STREAK = 5;
/**
 * Your wins carry you up the rankings: past whoever you beat if they were above you, and at least `base` places plus one
 * for every fight of your win streak, up to `max`. Never past the champion.
 */
export const CLIMB = { base: 1, max: 5 };
/** Where you come in when you sign with a league above: its #5 as the champion of the league you left, its #10 as one of the top 5 there; at the bottom otherwise. */
export const ARRIVAL = { champion: 4, contender: 9 };
/** The most of your win streak that comes with you to a new league: one more win there and you're on a title streak. */
export const CARRIED_STREAK = TITLE_STREAK - 1;
/** A champion who loses after this many successful defenses gets the rematch straight away. */
export const REMATCH_DEFENSES = 3;
/**
 * A champion has to fight at least once in every this many turns (each one a fight or a sit-out): sit out this many in
 * a row and you're stripped of the belt.
 */
export const STRIP_AFTER = 5;
/** Where a stripped champion lands in the rankings: #5, behind the contenders who'll fight for the belt. */
export const STRIPPED_TO = CONTENDERS - 1;
/** How many opponents you get to choose from for each card. */
export const OFFERS = 3;
/** Go this many wins without a loss or draw in the amateurs and the regional promotion calls. */
export const REGIONALS_AT = 3;
/** Or get this many wins with more wins than losses and draws put together (or hold the amateur belt). */
export const REGIONALS_WINS = 5;
/** Everyone, you included, retires at this age. */
export const RETIRE_AGE = 45;
/** How old you are when you start, unless you say otherwise. */
export const PLAYER_AGE = 21;
/** Months between cards. You fight on every other card, so three fights a year. */
export const CARD_GAP = 2;
/** When a new circuit's first card is held if nobody says: January 2027 (months counted from year 0). */
export const DEFAULT_START = 2027 * 12;

export interface CircuitFighter {
  id: string;
  name: string;
  look: FaceLook;
  style: Style;
  health: number;
  /**
   * The most they'll ever grow to: health plus every point in `trained` (see `GROWTH`). Unset on fighters from before
   * they grew: they stay as they are.
   */
  potential?: number;
  /** Points they've grown into stamina, head, body and legs, on top of the defaults (see `TRAIN_WEIGHT`). */
  trained?: Partial<Record<Trainable, number>>;
  /** The level they fight at. */
  level: Level;
  /** The month they were born (months counted from year 0, like the calendar). */
  born: number;
  /** The card they retired after, if they have, and the newcomer who took their place. */
  retired?: number;
  replacedBy?: string;
  /** They retired early, sent down from the regional promotion with nowhere lower to go. */
  released?: boolean;
  /** One of your own fighters, retired (see `retirePlayer`), and the country they represented. */
  yours?: boolean;
  country?: string;
  /** On a cycle, or still coming off one (see juice.ts). */
  cycle?: CpuCycle | null;
  /** Cycles they've taken, of each kind (unset: none). */
  cycles?: Partial<Record<CycleKind, number>>;
  /** The cards they failed a drug test on, oldest first (unset: never). */
  busts?: number[];
  /** A third failed test: banned for life, and gone from the circuit. */
  banned?: boolean;
}

export interface FighterRecord {
  wins: number;
  losses: number;
  draws: number;
  /** Wins in a row, up to now. */
  streak: number;
  /** The number of the last card they fought on (0 for none yet), and who against. */
  lastCard: number;
  lastOpponent?: string;
}

export interface Bout {
  level: Level;
  red: string;
  blue: string;
  title: boolean;
  rounds: 3 | 5;
  result?: BoutResult;
}

/** How a bout went: who won, how, and when (unset on bouts from before times were kept). */
export interface BoutResult {
  winner: string | "draw";
  method: Method;
  /** The round it ended in, and the seconds gone on that round's clock. */
  round?: number;
  seconds?: number;
  /** Overturned to a no contest: the winner failed a drug test (`winner` is "draw"). */
  nc?: boolean;
}

export interface FightCard {
  number: number;
  /** Amateur bouts first, then the regional ones; in each, undercard first and the main event last. */
  bouts: Bout[];
  /** Each division's rankings going into the card, to show who moved (cards from before a league existed lack it). */
  before: Partial<Record<Level, string[]>>;
}

/** A finished bout on the circuit's books, for everyone's fight record. */
export interface LoggedBout {
  /** The card it was on. */
  card: number;
  level: Level;
  red: string;
  blue: string;
  title: boolean;
  winner: string | "draw";
  method: Method;
  /** When it ended, as on `BoutResult` (unset on bouts logged before times were kept). */
  round?: number;
  seconds?: number;
  /** Overturned to a no contest after a failed drug test. */
  nc?: boolean;
}

/** One level's league: its rankings, everyone's record in it, and its belt. */
export interface Division {
  /** Everyone at this level, best first: the first holds the belt unless it's vacant. You're in here while you fight here. */
  rankings: string[];
  /** Everyone's record at this level, including anyone who's since left it. */
  records: Record<string, FighterRecord>;
  /** The champion's successful title defenses in a row. */
  defenses: number;
  /** An immediate rematch owed to a long-reigning champion who lost the belt. */
  rematch: { champion: string; challenger: string } | null;
  /** The champion left (moved up or retired): the next title fight is for the empty belt. */
  vacant: boolean;
}

export interface Circuit {
  /** RNG state: matchmaking, newcomers, and the seeds of the fights you don't fight in. */
  rng: number;
  /** Everyone who's ever fought on the circuit, retired fighters included. You're not in here. */
  fighters: CircuitFighter[];
  divisions: Record<Level, Division>;
  /** The level you fight at. */
  level: Level;
  /** The month of card 0 (months counted from year 0). */
  start: number;
  /** Cards up to this one were held a month apart (saves from before the slower calendar), and `CARD_GAP` apart after it. */
  slowFrom?: number;
  /** The month you were born. */
  born: number;
  /** Who you can sign to fight on the next card (at your level). */
  offers: string[];
  /** The card you've signed onto, while your fight on it is on. */
  card: FightCard | null;
  /** Your last card, with everyone's results. */
  last: FightCard | null;
  /** The latest card held in between your fights, with its results: fought as soon as you sign your next fight. */
  interim: FightCard | null;
  /** Every bout fought on the circuit, oldest first. */
  log: LoggedBout[];
  /** How many cards have been held. */
  held: number;
  /** The leagues above yours that want to sign you: each offer stays open until you sign with someone. */
  bids: Level[];
  /** Turns you've sat out in a row since your last fight (unset on saves from before: none). */
  idle?: number;
  /** Your contract with the league you're in, once you've turned pro. */
  contract: Contract | null;
  /** The fighter you called out: always on offer until you fight them (or they leave your league). */
  rival?: string | null;
  /** The purse your league started you on, when it matched what you were already earning (unset: the league's usual). */
  purseBase?: number;
  /** Your career's over: you turned 45, or the regional promotion cut you. */
  over: "retired" | "cut" | null;
  /**
   * You're boxing or wrestling instead (see `SportCareer`), or fighting in another weight class: in no division, with no
   * fights on offer and no league bidding for you (bar the regional offer a boxing or wrestling streak earns), while the
   * cards go on without you.
   */
  away?: boolean;
  /** The weights its fighters come in (pounds), newcomers included: unset, each style's usual build (see `STYLES`). */
  weights?: [number, number];
  /** You came in as a champion from another weight class: your next fight is with this one's champion, for the belt. */
  titleShot?: boolean;
  /** CPU fighters serving a ban, out of the rankings: the card they're back for, by id (unset: nobody). */
  suspended?: Record<string, number>;
}

// ---------- Randomness ----------

/** A little RNG over the circuit's state. */
function rng(state: number) {
  let s = state;
  const next = () => {
    const r = nextRandom(s);
    s = r.state;
    return r.value;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const shuffle = <T>(arr: readonly T[]): T[] => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = int(0, i);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  return { next, int, shuffle, seed: () => int(0, 0xffffffff) >>> 0, get state() { return s; } };
}
type Rng = ReturnType<typeof rng>;

// ---------- Generating the circuit ----------

const FIRST_NAMES = [
  "Dusty", "Marco", "Tre", "Bojan", "Kenji", "Rafael", "Cody", "Anton", "Duke", "Luis", "Sione", "Nate", "Viktor", "Jamal",
  "Tariq", "Emeka", "Rory", "Hector", "Oleg", "Deshawn", "Mateus", "Kai", "Jonah", "Arturo", "Brock", "Levan", "Paulo",
  "Ike", "Shamil", "Wes", "Dmitri", "Tomasz", "Chidi", "Hiro", "Gunnar", "Ezra", "Mauricio", "Lachlan", "Kofi", "Bruno",
  "Teo", "Ramon", "Aslan", "Finn", "Dante",
];
const LAST_NAMES = [
  "Grubb", "Okafor", "Vasquez", "Petrović", "Tanaka", "Silva", "Kowalski", "Brandt", "McCready", "Ortega", "Faleolo",
  "Duggan", "Ivanov", "Whitlock", "Haddad", "Nwosu", "Kerrigan", "Delgado", "Sokolov", "Pruitt", "Barbosa", "Kahale",
  "Stroud", "Mendes", "Lasko", "Gelashvili", "Ramos", "Achebe", "Magomedov", "Tully", "Novak", "Adeyemi", "Sato",
  "Lindqvist", "Carvalho", "O'Rourke", "Zubaira", "Hale", "Moreno", "Kovac", "Tupou", "Brennan", "Aliev", "Quintero",
  "Voss",
];

/** `n` names for a new circuit, all different and none in `taken`: a shuffled first name with a shuffled last name. */
function shuffledNames(r: Rng, n = FIRST_NAMES.length, taken: Set<string> = new Set()): string[] {
  const names: string[] = [];
  const used = new Set(taken);
  while (names.length < n) {
    const first = r.shuffle(FIRST_NAMES);
    const last = r.shuffle(LAST_NAMES);
    for (let i = 0; i < first.length && names.length < n; i++) {
      const name = `${first[i]} ${last[i]}`;
      if (!used.has(name)) {
        used.add(name);
        names.push(name);
      }
    }
  }
  return names;
}

/** A starting record that fits a place in a division: the better placed have more wins and fewer losses behind them. */
function startingRecord(spec: DivisionSpec, place: number, r: Rng): FighterRecord {
  const seasoned = spec.experience > 0 ? 1 : 0;
  const wins = Math.max(0, Math.round((spec.size - place) / 3)) + spec.experience + r.int(0, 1 + seasoned);
  const losses = place === 0 ? 0 : r.int(0, (place < CONTENDERS ? 1 : 3) + seasoned);
  // Nobody starts with a title shot already earned: they fight for it on the circuit like you.
  const streak = place === 0 ? wins : r.int(0, Math.min(wins, TITLE_STREAK - 1));
  return { wins, losses, draws: 0, streak, lastCard: 0 };
}

const FRESH: FighterRecord = { wins: 0, losses: 0, draws: 0, streak: 0, lastCard: 0 };

/**
 * How far a fighter of `age` can still grow: most by up to two levels' worth (20 health), some by three, and a rare
 * few all the way from the amateurs to the UHC. Nobody grows past `GROWTH.until`, so the older they are, the less of it
 * they'll get to.
 */
function rollPotential(r: Rng, health: number, age: number): number {
  if (age >= GROWTH.until) return health;
  const room = r.int(0, 20) + (r.next() < 0.3 ? r.int(10, 25) : 0) + (r.next() < 0.08 ? r.int(15, 30) : 0);
  return health + room;
}

/** A fighter of a style, with a build that fits it, `age` (and some months) as of `month`, and a potential to match. */
function makeFighter(r: Rng, o: { id: string; name: string; style: Style; health: number; level: Level; month: number; age: number; weights?: [number, number] }): CircuitFighter {
  const { height } = STYLES[o.style];
  const weight = o.weights ?? STYLES[o.style].weight;
  return {
    id: o.id,
    name: o.name,
    look: { ...randomLook(r.seed()).look, height: r.int(...height), weight: r.int(...weight) },
    style: o.style,
    health: o.health,
    potential: rollPotential(r, o.health, o.age),
    level: o.level,
    born: o.month - o.age * 12 - r.int(0, 11),
  };
}

/** A division's fighters, named from `names`: the styles shared out between them, best first, with health to match. */
function newDivision(level: Level, r: Rng, names: string[], month: number, weights?: [number, number]): { fighters: CircuitFighter[]; division: Division } {
  const spec = DIVISIONS[level];
  // Round-robin through the styles (in a random order, so a different style comes up short each time).
  const order = r.shuffle(Object.keys(STYLES) as Style[]);
  const styles = r.shuffle(Array.from({ length: spec.size }, (_, i) => order[i % order.length]));
  const fighters = styles.map((style, i) => {
    const age = r.next() < spec.veterans.chance ? r.int(...spec.veterans.age) : r.int(...spec.age);
    return makeFighter(r, { id: `${spec.prefix}${i + 1}`, name: names[i], style, health: spec.health(i), level, month, age, weights });
  });
  const records: Record<string, FighterRecord> = {};
  fighters.forEach((f, i) => (records[f.id] = startingRecord(spec, i, r)));
  return { fighters, division: { rankings: fighters.map((f) => f.id), records, defenses: 0, rematch: null, vacant: false } };
}

/** Divisions for `levels`, with names nobody in `fighters` has. */
function newDivisions(r: Rng, levels: Level[], month: number, fighters: CircuitFighter[] = [], weights?: [number, number]) {
  const names = shuffledNames(r, levels.reduce((n, l) => n + DIVISIONS[l].size, 0), new Set(fighters.map((f) => f.name)));
  let at = 0;
  return levels.map((level) => {
    const made = newDivision(level, r, names.slice(at), month, weights);
    at += DIVISIONS[level].size;
    return { level, ...made };
  });
}

/**
 * A fresh circuit: 15 amateurs, and 20 in the regional promotion and in each national league. You start unranked in the
 * amateurs, `age` years old, with the first card held `CARD_GAP` months after `start`. `weights` keeps everyone in a
 * weight class (see `Circuit.weights`).
 */
export function newCircuit(seed: number, opts: { start?: number; age?: number; away?: boolean; weights?: [number, number] } = {}): Circuit {
  const r = rng(seed);
  const start = opts.start ?? DEFAULT_START;
  const made = newDivisions(r, LEVELS, start, [], opts.weights);
  const divisions = Object.fromEntries(made.map((m) => [m.level, m.division])) as Record<Level, Division>;
  if (!opts.away) {
    divisions.amateur.rankings.push(PLAYER);
    divisions.amateur.records[PLAYER] = { ...FRESH };
  }
  const c: Circuit = {
    rng: r.state,
    fighters: made.flatMap((m) => m.fighters),
    divisions,
    level: "amateur",
    start,
    slowFrom: 0,
    born: start - (opts.age ?? PLAYER_AGE) * 12,
    offers: [],
    card: null,
    last: null,
    interim: null,
    log: [],
    held: 0,
    bids: [],
    contract: null,
    over: null,
    ...(opts.away && { away: true }),
    ...(opts.weights && { weights: opts.weights }),
  };
  return withOffers(c);
}

// ---------- Looking things up ----------

export function fighter(c: Circuit, id: string): CircuitFighter | undefined {
  return c.fighters.find((f) => f.id === id);
}

/** The level someone fights at (or last fought at, if they've retired). */
export function levelOf(c: Circuit, id: string): Level {
  return id === PLAYER ? c.level : fighter(c, id)?.level ?? c.level;
}

/** The division someone fights in: yours if nobody's named. */
export function divisionOf(c: Circuit, id: string = PLAYER): Division {
  return c.divisions[levelOf(c, id)];
}

/** Someone's record at a level: the one they fight at unless you say (so yours is at the level you're at now). */
export function recordOf(c: Circuit, id: string, level: Level = levelOf(c, id)): FighterRecord {
  return c.divisions[level].records[id] ?? FRESH;
}

/**
 * Someone's record as it's shown: amateur fights at the amateur level; at a pro level, every pro league they've fought in
 * added up, so signing with a new league doesn't wipe it. The streak is the one at that level (it's what title shots go on).
 */
export function shownRecordOf(c: Circuit, id: string, level: Level = levelOf(c, id)): FighterRecord {
  const here = recordOf(c, id, level);
  if (level === "amateur") return here;
  return LEVELS.filter((l) => l !== "amateur" && l !== level).reduce((a, l) => {
    const r = c.divisions[l].records[id];
    return r ? { ...a, wins: a.wins + r.wins, losses: a.losses + r.losses, draws: a.draws + r.draws } : a;
  }, here);
}

/** 0 for the top spot (the champion's, unless the belt's vacant); -1 for anyone who's left their division. */
export function rankOf(c: Circuit, id: string): number {
  return divisionOf(c, id).rankings.indexOf(id);
}

export function rankLabel(rank: number): string {
  return rank < 0 || rank >= RANKED ? "Unranked" : `#${rank + 1}`;
}

/** Who holds a level's belt (yours if none's named), or null while it's vacant. */
export function champion(c: Circuit, level: Level = c.level): string | null {
  const d = c.divisions[level];
  return d.vacant ? null : d.rankings[0] ?? null;
}

/** Ranked #2 to #5 and on a 3-fight winning streak, or #2 to #10 on a 5-fight one. */
export function titleEligible(c: Circuit, id: string): boolean {
  const rank = rankOf(c, id);
  const { streak } = recordOf(c, id);
  return rank >= 1 && ((rank < CONTENDERS && streak >= TITLE_STREAK) || (rank < DOMINANT_TOP && streak >= DOMINANT_STREAK));
}

/**
 * Who fights for a vacant belt: the two best ranked who won their last fight. Short of two of those, the best ranked
 * of the rest make up the numbers.
 */
export function vacantPair(c: Circuit, level: Level): [string, string] | null {
  const d = c.divisions[level];
  if (!d.vacant || d.rankings.length < 2) return null;
  const won = d.rankings.filter((id) => (d.records[id]?.streak ?? 0) > 0);
  const [a, b] = [...won, ...d.rankings.filter((id) => !won.includes(id))];
  return [a, b];
}

/** The bout you've signed for on the card that's on. */
export function playerBout(c: Circuit): Bout | undefined {
  return c.card?.bouts.find((b) => b.red === PLAYER || b.blue === PLAYER);
}

export function opponentIn(b: { red: string; blue: string }, id: string): string {
  return b.red === id ? b.blue : b.red;
}

/** Someone's bouts on the circuit, most recent first. */
export function boutsOf(c: Circuit, id: string): LoggedBout[] {
  return c.log.filter((b) => b.red === id || b.blue === id).reverse();
}

/** The circuit's books from a finished card. */
export function logCard(card: FightCard): LoggedBout[] {
  return card.bouts.filter((b) => b.result).map((b) => ({ card: card.number, level: b.level, red: b.red, blue: b.blue, title: b.title, winner: b.result!.winner, method: b.result!.method, round: b.result!.round, seconds: b.result!.seconds }));
}

// ---------- The calendar ----------

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The month a card's held in (months counted from year 0). */
export function monthOf(c: Circuit, card: number): number {
  const from = c.slowFrom ?? card;
  return c.start + card + (CARD_GAP - 1) * Math.max(0, card - from);
}

/** "March 2027". */
export function monthLabel(month: number): string {
  return `${MONTHS[((month % 12) + 12) % 12]} ${Math.floor(month / 12)}`;
}

/** How old someone is (you, unless you say) as of a card: the last one held unless you say. */
export function ageOf(c: Circuit, id: string = PLAYER, card: number = c.held): number {
  const born = id === PLAYER ? c.born : fighter(c, id)!.born;
  return Math.floor((monthOf(c, card) - born) / 12);
}

// ---------- Matchmaking ----------

/** Who you can sign to fight next. */
function offersFor(c: Circuit, r: Rng): string[] {
  if (c.over || c.away) return [];
  const d = divisionOf(c);
  const champ = champion(c);
  // A title fight that's owed you, for the vacant belt or a rematch, is the only fight on offer.
  const pair = vacantPair(c, c.level);
  if (pair?.includes(PLAYER)) return [opponentIn({ red: pair[0], blue: pair[1] }, PLAYER)];
  if (d.rematch?.champion === PLAYER) return [d.rematch.challenger];
  if (d.rematch?.challenger === PLAYER) return [d.rematch.champion];
  // A champion from another weight class goes straight to a shot at this one's belt.
  if (c.titleShot && champ && champ !== PLAYER) return [champ];
  const reserved = new Set([PLAYER, ...(champ ? [champ] : []), ...(pair ?? []), ...(d.rematch ? [d.rematch.challenger] : [])]);
  const pool = d.rankings.filter((id) => !reserved.has(id));
  // The champion only fights for the belt: defend against the best contenders, those who've earned it first.
  if (champ === PLAYER) {
    const eligible = pool.filter((id) => titleEligible(c, id));
    return [...eligible, ...pool.filter((id) => !eligible.includes(id))].slice(0, OFFERS);
  }
  // Otherwise, fighters near your rank: a few of the nearest, picked at random.
  const mine = rankOf(c, PLAYER);
  const near = pool.slice().sort((a, b) => Math.abs(rankOf(c, a) - mine) - Math.abs(rankOf(c, b) - mine) || rankOf(c, a) - rankOf(c, b));
  const picks = r.shuffle(near.slice(0, OFFERS + 2)).slice(0, OFFERS);
  // Earned a title shot (and the champion's free): the champion's on offer too, in place of one of them.
  if (champ && titleEligible(c, PLAYER) && !d.rematch) picks.splice(OFFERS - 1, 1, champ);
  // The one you called out is always on offer.
  const rival = c.rival;
  if (rival && !picks.includes(rival) && (pool.includes(rival) || rival === champ) && d.rankings.includes(rival)) picks.splice(0, 1, rival);
  return picks.sort((a, b) => rankOf(c, a) - rankOf(c, b));
}

function withOffers(c: Circuit): Circuit {
  const r = rng(c.rng);
  const offers = offersFor(c, r);
  return { ...c, offers, rng: r.state };
}

/** A bout at a level: for the belt if the champion's in it, or if it's the two fighting for the vacant one. */
function bout(c: Circuit, level: Level, red: string, blue: string): Bout {
  const champ = champion(c, level);
  const pair = vacantPair(c, level);
  const title = (champ !== null && (red === champ || blue === champ)) || (!!pair && pair.includes(red) && pair.includes(blue));
  return { level, red, blue, title, rounds: title ? 5 : 3 };
}

/**
 * Pair fighters off for a card, each with the nearest-ranked left, but not the one they just fought if there's anyone
 * else, nor a gym-mate (two of `team`).
 */
function pairUp(c: Circuit, level: Level, ids: string[], team: Set<string> = new Set()): Bout[] {
  const d = c.divisions[level];
  const at = (id: string) => d.rankings.indexOf(id);
  const waiting = ids.slice().sort((a, b) => at(a) - at(b));
  const bouts: Bout[] = [];
  // A gym's fighters are matched first, each with the nearest-ranked fighter who isn't a gym-mate.
  for (const a of waiting.filter((id) => team.has(id))) {
    const others = waiting.filter((b) => !team.has(b) && b !== a).sort((x, y) => Math.abs(at(x) - at(a)) - Math.abs(at(y) - at(a)));
    const b = others.find((x) => d.records[a].lastOpponent !== x) ?? others[0];
    if (!b || !waiting.includes(a)) continue;
    waiting.splice(waiting.indexOf(a), 1);
    waiting.splice(waiting.indexOf(b), 1);
    bouts.push(bout(c, level, a, b));
  }
  while (waiting.length >= 2) {
    const a = waiting.shift()!;
    const i = waiting.findIndex((b) => d.records[a].lastOpponent !== b);
    const [b] = waiting.splice(i === -1 ? 0 : i, 1);
    bouts.push(bout(c, level, a, b));
  }
  // Lowest ranked on first, building up to the main event.
  const best = (b: Bout) => Math.min(at(b.red), at(b.blue));
  return bouts.sort((x, y) => best(y) - best(x));
}

/** The number your next card will have: the card in between comes first. */
export function nextPlayerCard(c: Circuit): number {
  return c.held + 2;
}

/**
 * One division's share of the next two cards: half of it on your card (your fight if you're at this level, its title
 * fight if one's due, and an undercard), the rest on the card in between. The champion only fights for the belt, and
 * with an odd number left someone sits a card out. In gym mode your fighters (`managed`) all go on your card.
 */
function matchDivision(c: Circuit, level: Level, r: Rng, opponent: string | null, out = false, managed: Set<string> = new Set()): { mine: Bout[]; between: Bout[] } {
  const d = c.divisions[level];
  const champ = champion(c, level);
  const yours = opponent ? bout(c, level, PLAYER, opponent) : null;
  // Sitting out, you're on neither card: no title fight of yours, and nobody's matched with you.
  const taken = new Set(opponent ? [PLAYER, opponent] : out ? [PLAYER] : []);

  // The title fight: for the vacant belt, or the champion defending if you're not already fighting for it.
  const titleFight: Bout[] = [];
  const pair = vacantPair(c, level);
  // A belt you hold in a weight class you've left waits for you to come back and defend it.
  const [a, b] = pair ?? (champ && champ !== PLAYER ? [champ, d.rematch?.challenger ?? d.rankings.find((id) => !taken.has(id) && titleEligible(c, id))] : []);
  if (a && b && !taken.has(a) && !taken.has(b)) {
    titleFight.push(bout(c, level, a, b));
    taken.add(a).add(b);
  }

  // Everyone else, shared out at random between the two cards.
  const shuffled = r.shuffle(d.rankings.filter((id) => !taken.has(id) && id !== champ && !pair?.includes(id)));
  // Your gym's fighters first, and an even number on your card so none of them is left without a fight.
  const rest = [...shuffled.filter((id) => managed.has(id)), ...shuffled.filter((id) => !managed.has(id))];
  const yoursLeft = rest.filter((id) => managed.has(id)).length;
  const half = Math.max(0, Math.ceil(d.rankings.length / 2) - taken.size);
  const onMine = yoursLeft ? Math.min(rest.length, Math.ceil(Math.max(half, yoursLeft * 2) / 2) * 2) : half;
  const undercard = pairUp(c, level, rest.slice(0, onMine), managed);
  const between = pairUp(c, level, rest.slice(onMine), managed);
  // The title fight is the main event, whoever's in it.
  const mine = !yours ? [...undercard, ...titleFight] : yours.title ? [...undercard, ...titleFight, yours] : [...undercard, yours, ...titleFight];
  return { mine, between };
}

function rankingsNow(c: Circuit): Record<Level, string[]> {
  return Object.fromEntries(LEVELS.map((l) => [l, c.divisions[l].rankings])) as Record<Level, string[]>;
}

/**
 * Sign to fight `opponent`, and make the matches for the next two cards, every level on each, lowest first. Everyone not on your card is matched on a card in between, which is fought right away, before
 * yours, so neither you nor the one you've signed has a fight in the meantime.
 */
export function signBout(c: Circuit, opponent: string | null, out = false, quick = false, managed: Set<string> = new Set()): Circuit {
  const r = rng(c.rng);
  const matched = LEVELS.map((level) => matchDivision(c, level, r, level === c.level && !c.away ? opponent : null, level === c.level && !c.away && out, managed));
  const between: FightCard = { number: c.held + 1, bouts: matched.flatMap((m) => m.between), before: rankingsNow(c) };
  // The rankings from before the card in between, so the hub shows how everyone moved over both.
  const card: FightCard = { number: c.held + 2, bouts: matched.flatMap((m) => m.mine), before: rankingsNow(c) };
  // Anyone signed on your card fights on it before they retire (or get banned).
  const onCard = new Set(card.bouts.flatMap((b) => [b.red, b.blue]));
  const played = playOut({ ...c, rng: r.state }, between, undefined, quick, {}, onCard, managed);
  const next = retirements({ ...played.circuit, held: between.number }, onCard);
  return { ...next, interim: played.card, card, offers: [] };
}

// ---------- Results ----------

/** Put one bout's result on the records, and move the rankings: beat someone ranked above you and you take their spot. */
function applyResult(c: Circuit, b: Bout, winner: string | "draw", cardNumber: number, nc = false): Circuit {
  const d = c.divisions[b.level];
  const records = { ...d.records };
  for (const id of [b.red, b.blue]) {
    const rec = records[id];
    const won = winner === id;
    const lost = winner !== "draw" && !won;
    records[id] = {
      wins: rec.wins + (won ? 1 : 0),
      losses: rec.losses + (lost ? 1 : 0),
      // A no contest goes on nobody's record, and breaks nobody's streak.
      draws: rec.draws + (winner === "draw" && !nc ? 1 : 0),
      streak: won ? rec.streak + 1 : nc ? rec.streak : 0,
      lastCard: cardNumber,
      lastOpponent: opponentIn(b, id),
    };
  }
  let { rankings, defenses, rematch, vacant } = d;
  const champ = champion(c, b.level);
  if (winner !== "draw") {
    const loser = opponentIn(b, winner);
    const [w, l] = [rankings.indexOf(winner), rankings.indexOf(loser)];
    // Winning the vacant belt puts you on top, wherever you were.
    const to = b.title && vacant ? 0 : l;
    // Your wins carry you further, the more so on a streak (see `CLIMB`).
    const floor = vacant ? 0 : 1;
    const climb = winner === PLAYER && !b.title ? Math.max(floor, w - Math.min(CLIMB.max, CLIMB.base + records[winner].streak)) : w;
    const dest = Math.min(to, climb);
    if (w > dest) {
      rankings = rankings.filter((id) => id !== winner);
      rankings.splice(dest, 0, winner);
    }
  }
  if (b.title) {
    // The rematch owed is settled once it's fought.
    if (rematch && [b.red, b.blue].includes(rematch.champion) && [b.red, b.blue].includes(rematch.challenger)) rematch = null;
    if (vacant) {
      if (winner !== "draw") [vacant, defenses] = [false, 0];
    } else if (winner === champ) defenses++;
    else if (winner !== "draw") {
      if (defenses >= REMATCH_DEFENSES) rematch = { champion: winner, challenger: champ! };
      defenses = 0;
    }
  }
  return { ...c, divisions: { ...c.divisions, [b.level]: { ...d, records, rankings, defenses, rematch, vacant } } };
}

/**
 * A bout decided without fighting it out, for the weight classes you're not in (fighting every bout out takes too long
 * to do for them all): the healthier fighter's more likely to win, the more so the bigger the gap, and it ends about as
 * often by KO, submission or on the cards as a fought-out one does.
 */
function quickResult(r: Rng, red: CircuitFighter, blue: CircuitFighter, rounds: number): { winner: 0 | 1 | "draw"; method: Method; round: number; seconds: number } {
  const [a, b] = [red.health ** 3, blue.health ** 3];
  const roll = r.next();
  const method: Method = roll < 0.35 ? "KO" : roll < 0.55 ? "submission" : "decision";
  if (method === "decision") {
    if (r.next() < 0.03) return { winner: "draw", method, round: rounds, seconds: ROUND_SECONDS };
    return { winner: r.next() < a / (a + b) ? 0 : 1, method, round: rounds, seconds: ROUND_SECONDS };
  }
  return { winner: r.next() < a / (a + b) ? 0 : 1, method, round: r.int(1, rounds), seconds: r.int(10, ROUND_SECONDS - 1) };
}
/** A round's length on the clock, for `quickResult`'s times. */
const ROUND_SECONDS = 300;

/**
 * Fight a card bout by bout, amateurs up to the regional main event, putting every result on the records, the rankings
 * and the books. Your bout, if it's on it, goes the way `mine` says, and in gym mode your fighters' bouts the way
 * `managed` says (by either corner's id); the rest are simulated: fought out by the bots, or decided at a glance if
 * it's `quick` (see `quickResult`).
 */
function playOut(c: Circuit, card: FightCard, mine?: { outcome: Outcome; method: Method; round?: number; seconds?: number; nc?: boolean }, quick = false, managed: Record<string, BoutResult> = {}, protect: Set<string> = new Set(), team: Set<string> = new Set(Object.keys(managed))): { circuit: Circuit; card: FightCard } {
  const r = rng(c.rng);
  // Before the card: anyone back from a ban rejoins, and everyone's cycle moves on (and some start one). Gym mode's
  // fighters (`team`) stay clean: their gym doesn't go to the Doc.
  const cycled = cycleCard(backFromBans(c, card.number), r, card.number, team);
  let next: Circuit = { ...cycled };
  const busted: { id: string; kind: CycleKind }[] = [];
  const bouts = card.bouts.map((b): Bout => {
    let result: Bout["result"];
    if (mine && (b.red === PLAYER || b.blue === PLAYER)) {
      const opponent = opponentIn(b, PLAYER);
      result = { winner: mine.outcome === "draw" ? "draw" : mine.outcome === "win" ? PLAYER : opponent, method: mine.method, round: mine.round, seconds: mine.seconds, ...(mine.nc && { nc: true }) };
    } else if (managed[b.red] ?? managed[b.blue]) {
      result = managed[b.red] ?? managed[b.blue];
    } else {
      const [red, blue] = [fighter(cycled, b.red)!, fighter(cycled, b.blue)!];
      const auto = quick ? quickResult(r, red, blue, b.rounds) : autoFight([cpuFighter(cycled, red), cpuFighter(cycled, blue)], r.seed(), b.rounds);
      result = { winner: auto.winner === "draw" ? "draw" : auto.winner === 0 ? b.red : b.blue, method: auto.method, round: auto.round, seconds: auto.seconds };
      // The post-fight drug tests: a winner who fails it has the win overturned to a no contest.
      for (const id of [b.red, b.blue]) {
        const f = fighter(cycled, id)!;
        if (protect.has(id) || r.next() >= cpuCaughtOdds(f.cycle, b.level, f.busts?.length ?? 0)) continue;
        busted.push({ id, kind: f.cycle!.kind });
        if (result.winner === id) result = { ...result, winner: "draw", nc: true };
      }
    }
    next = applyResult(next, b, result.winner, card.number, !!result.nc);
    for (const id of [b.red, b.blue]) next = grow(next, r, id, result.winner === id, card.number);
    return { ...b, result };
  });
  for (const { id, kind } of busted) next = bustFighter(next, id, card.number, kind, r);
  const played = { ...card, bouts };
  return { circuit: { ...next, rng: r.state, log: [...next.log, ...logCard(played)] }, card: played };
}

// ---------- Cycling ----------

/** Who's in a ranking somewhere: the fighters who can start a cycle. */
function active(c: Circuit): Set<string> {
  return new Set(LEVELS.flatMap((l) => c.divisions[l].rankings));
}

/** A card's worth of cycling: every cycle moves on a card, and some clean fighters start one (see `CPU_START`). */
function cycleCard(c: Circuit, r: Rng, card: number, team: Set<string> = new Set()): Circuit {
  const ranked = active(c);
  let changed = false;
  const fighters = c.fighters.map((f) => {
    if (team.has(f.id)) {
      if (!f.cycle) return f;
      changed = true;
      return { ...f, cycle: null };
    }
    if (f.cycle) {
      changed = true;
      return { ...f, cycle: tickCpuCycle(f.cycle) };
    }
    if (f.id === PLAYER || f.yours || !ranked.has(f.id) || f.banned || ageOf(c, f.id, card) >= RETIRE_AGE) return f;
    if (r.next() >= CPU_START[f.level]) return f;
    changed = true;
    const kind: CycleKind = r.next() < CPU_HEAVY ? "heavy" : "light";
    return { ...f, cycle: cpuCycle(f.level, kind), cycles: { ...f.cycles, [kind]: (f.cycles?.[kind] ?? 0) + 1 } };
  });
  return changed ? { ...c, fighters } : c;
}

/** Anyone whose ban is up by `card` rejoins their league's rankings, at the bottom. */
function backFromBans(c: Circuit, card: number): Circuit {
  const due = Object.entries(c.suspended ?? {}).filter(([, until]) => until <= card);
  if (!due.length) return c;
  let next: Circuit = { ...c, suspended: Object.fromEntries(Object.entries(c.suspended!).filter(([, until]) => until > card)) };
  for (const [id] of due) {
    const f = fighter(next, id);
    if (!f || f.retired !== undefined) continue;
    next = { ...next, divisions: { ...next.divisions, [f.level]: onto(next, f.level, id) } };
  }
  return next;
}

/**
 * A CPU fighter failed a drug test on `card` (on a `kind` cycle): banned by the same rules as you (see `banTurns`), out
 * of the rankings until it's served (a belt they held goes vacant). A third is for life: they're gone, and a newcomer
 * takes their place.
 */
export function bustFighter(c: Circuit, id: string, card: number, kind: CycleKind, r: Rng = rng(c.rng)): Circuit {
  const f = fighter(c, id);
  if (!f || id === PLAYER) return c;
  const busts = [...(f.busts ?? []), card];
  const turns = banTurns(busts.length, kind);
  const level = f.level;
  const inRankings = c.divisions[level].rankings.includes(id);
  let next: Circuit = { ...c, fighters: c.fighters.map((x) => (x.id === id ? { ...x, busts, cycle: null } : x)) };
  if (inRankings) next = { ...next, divisions: { ...next.divisions, [level]: without(next, level, id) } };
  if (Number.isFinite(turns)) return { ...next, suspended: { ...next.suspended, [id]: card + turns * CARDS_PER_TURN } };
  const newcomer = debut(next, r, level, f.style);
  const d = next.divisions[level];
  return {
    ...next,
    rng: r.state,
    fighters: [...next.fighters.map((x) => (x.id === id ? { ...x, banned: true, retired: card, replacedBy: newcomer.id } : x)), newcomer],
    divisions: { ...next.divisions, [level]: { ...d, rankings: [...d.rankings, newcomer.id], records: { ...d.records, [newcomer.id]: { ...FRESH } } } },
  };
}

/** CPU fighters who failed a drug test on the cards held since `before`, and whether each held a belt then. */
export function bustedAfter(before: Circuit, after: Circuit): { fighter: CircuitFighter; card: number; wasChamp: boolean; until: number | null }[] {
  return after.fighters.flatMap((f) => {
    const card = f.busts?.at(-1);
    if (card === undefined || card <= before.held || card > after.held) return [];
    return [{ fighter: f, card, wasChamp: champion(before, f.level) === f.id, until: f.banned ? null : (after.suspended?.[f.id] ?? null) }];
  });
}

/** Whether a CPU fighter is serving a ban, and the card they're back for. */
export function banOf(c: Circuit, id: string): number | null {
  return c.suspended?.[id] ?? null;
}

// ---------- Getting older ----------

/**
 * A CPU fighter after a fight on card `card`: better, if they're young enough and have room to grow (see `GROWTH`), each
 * point going into health or whatever else their style makes worth it (see `TRAIN_WEIGHT`).
 */
function grow(c: Circuit, r: Rng, id: string, won: boolean, card: number): Circuit {
  if (id === PLAYER) return c;
  let f = fighter(c, id)!;
  const room = (f.potential ?? grown(f)) - grown(f);
  // A cycle's extra training comes on top, past their potential and their age.
  const juiced = f.cycle && f.cycle.on > 0 ? CYCLES[f.cycle.kind].points : 0;
  const natural = room <= 0 || ageOf(c, id, card) >= GROWTH.until ? 0 : Math.min(room, won ? GROWTH.win : GROWTH.other);
  if (natural + juiced <= 0) return c;
  for (let n = natural + juiced; n > 0; n--) {
    const k = trainPick(r, f);
    f = k === "hp" ? { ...f, health: f.health + 1 } : { ...f, trained: { ...f.trained, [k]: (f.trained?.[k] ?? 0) + 1 } };
  }
  return { ...c, fighters: c.fighters.map((x) => (x.id === id ? f : x)) };
}

/** Where a CPU fighter's next point goes: health (weight 1), or a stat by its `TRAIN_WEIGHT`, less the more it has. */
function trainPick(r: Rng, f: CircuitFighter): "hp" | Trainable {
  const weights = TRAINABLE.map((k) => TRAIN_WEIGHT[f.style][k] * Math.max(0, 1 - (f.trained?.[k] ?? 0) / TRAIN_CAP[k]));
  let roll = r.next() * weights.reduce((a, b) => a + b, 1);
  for (let i = 0; i < TRAINABLE.length; i++) if ((roll -= weights[i]) < 0) return TRAINABLE[i];
  return "hp";
}

/** Whether a card is the first of its year: that's when the January window opens (see `offseason`). */
export function opensYear(c: Circuit, card: number): boolean {
  return card > 0 && Math.floor(monthOf(c, card) / 12) > Math.floor(monthOf(c, card - 1) / 12);
}

/** An id nobody on the circuit has had: the level's prefix and the next number after the highest in use. */
function freshId(c: Circuit, level: Level): string {
  const { prefix } = DIVISIONS[level];
  const used = c.fighters.map((f) => f.id).filter((id) => id.startsWith(prefix) && /^\d+$/.test(id.slice(prefix.length)));
  return `${prefix}${Math.max(0, ...used.map((id) => Number(id.slice(prefix.length)))) + 1}`;
}

/** A name nobody on the circuit has had. */
function freshName(c: Circuit, r: Rng): string {
  const taken = new Set(c.fighters.map((f) => f.name));
  for (;;) {
    const name = `${FIRST_NAMES[r.int(0, FIRST_NAMES.length - 1)]} ${LAST_NAMES[r.int(0, LAST_NAMES.length - 1)]}`;
    if (!taken.has(name)) return name;
  }
}

/**
 * Everyone who's 45 as of the last card held retires, except anyone in `keep` (signed on the next card), who goes once
 * they've fought. A newcomer of the same style takes their place (see `debut`), at the bottom of the rankings: with a
 * clean record, or in a national league a record from abroad. A champion who retires leaves the belt vacant. You retire at 45 too, and that ends your career.
 */
function retirements(c: Circuit, keep: Set<string> = new Set()): Circuit {
  const r = rng(c.rng);
  let next = c;
  for (const level of LEVELS) {
    for (const id of c.divisions[level].rankings) {
      if (id === PLAYER || keep.has(id) || ageOf(c, id) < RETIRE_AGE) continue;
      const old = fighter(next, id)!;
      const d = next.divisions[level];
      const newcomer = debut(next, r, level, old.style);
      const wasChamp = champion(next, level) === id;
      next = {
        ...next,
        fighters: [...next.fighters.map((f) => (f.id === id ? { ...f, retired: c.held, replacedBy: newcomer.id } : f)), newcomer],
        divisions: {
          ...next.divisions,
          [level]: {
            ...d,
            rankings: [...d.rankings.filter((x) => x !== id), newcomer.id],
            // Signed from abroad by a national league, they come with a record from their fights there.
            records: { ...d.records, [newcomer.id]: NATIONAL.includes(level) ? startingRecord(DIVISIONS[level], DIVISIONS[level].size - 1, r) : { ...FRESH } },
            vacant: d.vacant || wasChamp,
            defenses: wasChamp ? 0 : d.defenses,
            rematch: d.rematch && [d.rematch.champion, d.rematch.challenger].includes(id) ? null : d.rematch,
          },
        },
      };
    }
  }
  next = { ...next, rng: r.state };
  if (opensYear(next, next.held)) next = offseason(next, keep);
  return !next.over && ageOf(next) >= RETIRE_AGE ? { ...next, over: "retired" } : next;
}

/**
 * A newcomer to a level, of `style`: as young as they come there, in the bottom half of its health, with room to grow.
 * The amateurs' are as raw as they come: the lowest health there.
 */
function debut(c: Circuit, r: Rng, level: Level, style: Style): CircuitFighter {
  const [lo, hi] = healthRange(level);
  const health = level === "amateur" ? lo : lo + r.int(0, Math.floor((hi - lo) / 2));
  return makeFighter(r, { id: freshId(c, level), name: freshName(c, r), style, health, level, month: monthOf(c, c.held), age: r.int(...DIVISIONS[level].debut), weights: c.weights });
}

/** Losses in a row at a level, up to now. */
function skid(c: Circuit, id: string, level: Level): number {
  let n = 0;
  for (const b of boutsOf(c, id)) {
    if (b.level !== level) continue;
    if (b.winner === id || b.winner === "draw") break;
    n++;
  }
  return n;
}

/**
 * Who a level would send up, best first: its champion once they've defended the belt `CHAMPION_MOVES_UP` times, then
 * contenders (top 5) on a `MOVE_STREAK` win streak. The amateurs send up on your call-up rules instead: unbeaten in 3,
 * 5 wins and above .500, or the belt.
 */
function movingUp(c: Circuit, level: Level, keep: Set<string>): string[] {
  const d = c.divisions[level];
  const champ = champion(c, level);
  return d.rankings.filter((id, rank) => {
    if (id === PLAYER || keep.has(id)) return false;
    const rec = d.records[id];
    if (level === "amateur") {
      return id === champ || (rec.wins >= REGIONALS_AT && rec.losses + rec.draws === 0) || (rec.wins >= REGIONALS_WINS && rec.wins > rec.losses + rec.draws);
    }
    return id === champ ? d.defenses >= CHAMPION_MOVES_UP : rank < CONTENDERS && rec.streak >= MOVE_STREAK;
  });
}

/**
 * Who a level would send down, first to go first: anyone in the bottom `SLIDE_PLACES` who's lost `SLIDE` in a row, then
 * the rest of the bottom half from the bottom up. Only those with a few fights there (`SLIDE`): newcomers get a chance.
 */
function movingDown(c: Circuit, level: Level, keep: Set<string>, exclude: Set<string>): string[] {
  const d = c.divisions[level];
  const champ = champion(c, level);
  const half = d.rankings.slice(Math.floor(d.rankings.length / 2)).reverse().filter((id) => {
    const rec = d.records[id];
    return id !== PLAYER && id !== champ && !keep.has(id) && !exclude.has(id) && rec.wins + rec.losses + rec.draws >= SLIDE;
  });
  const sliding = half.filter((id) => d.rankings.length - d.rankings.indexOf(id) <= SLIDE_PLACES && skid(c, id, level) >= SLIDE);
  return [...sliding, ...half.filter((id) => !sliding.includes(id))];
}

/** A division with someone gone from it: the belt vacant if it was theirs, and any rematch they were in called off. */
function without(c: Circuit, level: Level, id: string): Division {
  const d = c.divisions[level];
  const wasChamp = champion(c, level) === id;
  return {
    ...d,
    rankings: d.rankings.filter((x) => x !== id),
    vacant: d.vacant || wasChamp,
    defenses: wasChamp ? 0 : d.defenses,
    rematch: d.rematch && [d.rematch.champion, d.rematch.challenger].includes(id) ? null : d.rematch,
  };
}

/** A CPU fighter onto a level's rankings at `at` (the bottom if unset), with their record there if they've fought there before. */
function onto(c: Circuit, level: Level, id: string, at?: number): Division {
  const d = c.divisions[level];
  const rankings = d.rankings.slice();
  rankings.splice(at ?? rankings.length, 0, id);
  const rec = d.records[id];
  return { ...d, rankings, records: { ...d.records, [id]: rec ? { ...rec, streak: 0 } : { ...FRESH } } };
}

/**
 * The January window, after the year's first card. Everyone 35 and over loses some health. Then each league sends up
 * to `MOVES_PER_YEAR` of its best (see `movingUp`) to the one above, in at the bottom of its rankings, and the league
 * above sends as many of its worst (see `movingDown`) the other way, in at the middle of the rankings below, so every
 * league stays the same size. The amateurs fill their gaps with newcomers; anyone sent down from the regional promotion
 * retires. A champion who leaves leaves the belt vacant. You, and anyone signed on your next card (`keep`), stay put.
 */
function offseason(c: Circuit, keep: Set<string>): Circuit {
  const r = rng(c.rng);
  const active = new Set(LEVELS.flatMap((l) => c.divisions[l].rankings));
  let next: Circuit = {
    ...c,
    fighters: c.fighters.map((f) => (active.has(f.id) && ageOf(c, f.id) >= GROWTH.declineAge - cpuYearsLost(f) ? { ...f, health: Math.max(GROWTH.floor, f.health - r.int(...GROWTH.decline)) } : f)),
  };
  // Everyone's picked from the rankings as they stand, before anyone moves.
  const ups = LEVELS.slice(0, -1).map((level) => movingUp(next, level, keep).slice(0, MOVES_PER_YEAR));
  const goingUp = new Set(ups.flat());
  const swaps = LEVELS.slice(0, -1).map((level, i) => {
    const above = LEVELS[i + 1];
    const down = movingDown(next, above, keep, goingUp).slice(0, ups[i].length);
    return { level, above, up: ups[i].slice(0, down.length), down };
  });
  for (const { level, above, up, down } of swaps) {
    for (const [i, id] of up.entries()) {
      next = { ...next, divisions: { ...next.divisions, [level]: without(next, level, id) } };
      next = { ...next, divisions: { ...next.divisions, [above]: onto(next, above, id) }, fighters: next.fighters.map((f) => (f.id === id ? { ...f, level: above } : f)) };
      const gone = down[i];
      next = { ...next, divisions: { ...next.divisions, [above]: without(next, above, gone) } };
      if (level === "amateur") {
        // Nowhere lower than the regionals to go: they retire, and the amateur coming up takes their place.
        next = { ...next, fighters: next.fighters.map((f) => (f.id === gone ? { ...f, retired: c.held, replacedBy: id, released: true } : f)) };
        const newcomer = debut(next, r, level, fighter(next, id)!.style);
        const d = next.divisions[level];
        next = { ...next, fighters: [...next.fighters, newcomer], divisions: { ...next.divisions, [level]: { ...d, rankings: [...d.rankings, newcomer.id], records: { ...d.records, [newcomer.id]: { ...FRESH } } } } };
      } else {
        const mid = Math.floor(next.divisions[level].rankings.length / 2);
        next = { ...next, divisions: { ...next.divisions, [level]: onto(next, level, gone, mid) }, fighters: next.fighters.map((f) => (f.id === gone ? { ...f, level } : f)) };
      }
    }
  }
  return { ...next, rng: r.state };
}

/** Years a CPU fighter's decline starts early for the cycles they've taken (as yours, see `yearsLost`). */
function cpuYearsLost(f: CircuitFighter): number {
  return Math.floor((f.cycles?.heavy ?? 0) / CYCLES.heavy.perYear + (f.cycles?.light ?? 0) / CYCLES.light.perYear);
}

/** The CPU fighters who moved up or down a level after a card (they're at their new level now). */
export function movedAfter(before: Circuit, after: Circuit): { fighter: CircuitFighter; from: Level }[] {
  return after.fighters.flatMap((f) => {
    const was = fighter(before, f.id);
    return was && was.level !== f.level && f.retired === undefined ? [{ fighter: f, from: was.level }] : [];
  });
}

/** The fighters who retired after a card, each with `replacedBy` naming the newcomer in their place. */
export function retiredAfter(c: Circuit, card: number): CircuitFighter[] {
  return c.fighters.filter((f) => f.retired === card);
}

// ---------- Moving up ----------

/** Whether your amateur record earns a regional contract: unbeaten in 3, 5 wins and above .500, or the belt. */
export function earnsCallUp(c: Circuit): boolean {
  const me = recordOf(c, PLAYER, "amateur");
  return (me.wins >= REGIONALS_AT && me.losses === 0 && me.draws === 0)
    || (me.wins >= REGIONALS_WINS && me.wins > me.losses + me.draws)
    || champion(c, "amateur") === PLAYER;
}

/**
 * Whether a league above yours wants to sign you, with `popularity` your popularity score:
 * - the regionals: an amateur record that earns the call-up;
 * - Snellator: popularity alone (from the amateurs or the regionals);
 * - TWO FC: results alone: a regional or Snellator champion, or a Snellator contender on a win streak;
 * - the UHC: both: a big enough name who's a champion anywhere below, or a TWO FC contender; or a smaller name on the
 *   regional fast track (see `fastTracked`).
 */
export function earnsOffer(c: Circuit, level: Level, popularity: number): boolean {
  if (levelRank(level) <= levelRank(c.level) || c.over || c.away) return false;
  const champ = champion(c) === PLAYER;
  const rank = rankOf(c, PLAYER);
  const contender = rank >= 0 && rank < OFFER_TOP;
  switch (level) {
    case "amateur": return false;
    case "regional": return earnsCallUp(c);
    case "snellator": return popularity >= SNELLATOR_POPULARITY;
    case "two": return c.level !== "amateur" && (champ || (c.level === "snellator" && contender && recordOf(c, PLAYER).streak >= OFFER_STREAK));
    case "uhc": return c.level !== "amateur" && ((popularity >= UHC_POPULARITY && (champ || (c.level === "two" && contender))) || (popularity >= FAST_TRACK_POPULARITY && fastTracked(c)));
  }
}

/** Your finishes (wins by anything but a decision) at a level. */
export function finishesAt(c: Circuit, level: Level): number {
  return c.log.filter((b) => b.level === level && b.winner === PLAYER && b.method !== "decision").length;
}

/** Whether you're on the regional fast track to the UHC: its champion, unbeaten there, with `FAST_TRACK_FINISHES` finishes. */
export function fastTracked(c: Circuit): boolean {
  const me = recordOf(c, PLAYER, "regional");
  return c.level === "regional" && champion(c) === PLAYER && me.losses + me.draws === 0 && finishesAt(c, "regional") >= FAST_TRACK_FINISHES;
}

/** Every league that wants you now, on top of the offers you already had. */
function withBids(c: Circuit, popularity: number): Circuit {
  const bids = LEVELS.filter((l) => c.bids.includes(l) || earnsOffer(c, l, popularity));
  return bids.length === c.bids.length ? c : { ...c, bids };
}

/** You out of a level's division, leaving its belt vacant if it was yours. */
function leave(c: Circuit, level: Level): Division {
  const d = c.divisions[level];
  const wasChamp = champion(c, level) === PLAYER;
  return {
    ...d,
    rankings: d.rankings.filter((id) => id !== PLAYER),
    vacant: d.vacant || wasChamp,
    defenses: wasChamp ? 0 : d.defenses,
    rematch: d.rematch && [d.rematch.champion, d.rematch.challenger].includes(PLAYER) ? null : d.rematch,
  };
}

/**
 * You into a level's division, with your record there if you've fought there before: at `at` in the rankings (the bottom
 * if unset), on a win streak of `streak`.
 */
function join(c: Circuit, level: Level, at?: number, streak = 0): Division {
  const d = c.divisions[level];
  const rec = d.records[PLAYER];
  const rankings = d.rankings.slice();
  rankings.splice(at ?? rankings.length, 0, PLAYER);
  return { ...d, rankings, records: { ...d.records, [PLAYER]: { ...(rec ?? FRESH), streak } } };
}

/** Where you come in at a league you've signed with: higher for a champion or contender where you are (see `ARRIVAL`). */
function arrival(c: Circuit): number | undefined {
  if (champion(c) === PLAYER) return ARRIVAL.champion;
  const rank = rankOf(c, PLAYER);
  return rank >= 0 && rank < OFFER_TOP ? ARRIVAL.contender : undefined;
}

/**
 * Sign with a league that's made you an offer: out of your division (leaving the belt vacant if it's yours), and into the
 * new league's rankings on a prospect's deal, still on your win streak (up to `CARRIED_STREAK`): at #5 as a champion,
 * #10 as a contender, else the bottom. `purseBase` is what the new league starts your purse at (to match what you
 * already earn). Offers from leagues at or below the new one lapse. Not while a fight's signed.
 */
export function promote(c: Circuit, level: Level, purseBase?: number): Circuit {
  if (!c.bids.includes(level) || levelRank(level) <= levelRank(c.level) || c.card || c.over) return c;
  return withOffers({
    ...c,
    away: false,
    level,
    bids: c.bids.filter((l) => levelRank(l) > levelRank(level)),
    contract: newContract("prospect"),
    purseBase,
    divisions: { ...c.divisions, [c.level]: leave(c, c.level), [level]: join(c, level, arrival(c), Math.min(recordOf(c, PLAYER).streak, CARRIED_STREAK)) },
  });
}

/**
 * Back from boxing or wrestling into MMA: into the amateurs, or the regional promotion on a prospect's deal. Any offer
 * the sport earned you lapses.
 */
export function enterMma(c: Circuit, level: "amateur" | "regional"): Circuit {
  if (!c.away) return c;
  return withOffers({
    ...c,
    away: false,
    level,
    bids: [],
    contract: level === "regional" ? newContract("prospect") : null,
    purseBase: undefined,
    divisions: { ...c.divisions, [level]: join(c, level) },
  });
}

/** Cut from a national league: down to the one below it, on a prospect's deal there, at its usual purse. */
function demote(c: Circuit): Circuit {
  const below = LEVELS[levelRank(c.level) - 1];
  return { ...c, level: below, contract: newContract("prospect"), purseBase: undefined, divisions: { ...c.divisions, [c.level]: leave(c, c.level), [below]: join(c, below) } };
}

/**
 * Your fight's over: play out the rest of your card, count it on your contract, see who's retiring, and line up who you
 * can fight next. Cut from a national league, you drop a level; cut from the regionals, your career's over. `popularity`
 * is yours after the fight, for the offers it earns.
 */
export function completeCard(c: Circuit, mine: { outcome: Outcome; method: Method; round?: number; seconds?: number; nc?: boolean }, popularity = 0, quick = false): Circuit {
  if (!c.card) return c;
  const { circuit: played, card } = playOut(c, c.card, mine, quick);
  let next: Circuit = { ...played, card: null, last: card, held: card.number, idle: 0, titleShot: undefined };
  // A rivalry's settled once it's fought.
  const mineBout = card.bouts.find((b) => b.red === PLAYER || b.blue === PLAYER);
  if (next.rival && mineBout && opponentIn(mineBout, PLAYER) === next.rival) next = { ...next, rival: null };
  if (next.level !== "amateur" && next.contract) {
    const { contract, cut } = afterFight(next.contract, { won: mine.outcome === "win", rank: rankOf(next, PLAYER), champion: champion(next) === PLAYER });
    next = { ...next, contract };
    if (cut) next = next.level === "regional" ? { ...next, over: "cut" } : demote(next);
  }
  next = retirements(withBids(next, popularity));
  // A rival who's left your league (moved up, retired, or you have) is gone for good.
  if (next.rival && !divisionOf(next).rankings.includes(next.rival)) next = { ...next, rival: null };
  return withOffers(next);
}

/**
 * Gym mode: the card with your fighters on it is over, their bouts gone the way `results` says (by fighter id). The rest
 * of it is fought, and then retirements and the January window as for any card. You're not on the circuit, so nothing
 * of yours ends: you don't retire.
 */
export function completeManagedCard(c: Circuit, results: Record<string, BoutResult>): Circuit {
  if (!c.card) return c;
  const { circuit: played, card } = playOut(c, c.card, undefined, false, results);
  const next = retirements({ ...played, card: null, last: card, held: card.number });
  return { ...next, over: null, offers: [] };
}

/**
 * Sit a turn out: both cards a fight would take are held without you, and nothing goes on your record or your contract.
 * A champion who sits out `STRIP_AFTER` turns in a row is stripped: the belt's vacant and you drop to `STRIPPED_TO`.
 */
export function sitOut(c: Circuit, popularity = 0): Circuit {
  if (c.card || c.over) return c;
  const signed = signBout(c, null, true);
  const { circuit: played, card } = playOut(signed, signed.card!);
  const idle = (c.idle ?? 0) + 1;
  let next: Circuit = { ...played, card: null, last: card, held: card.number, idle };
  if (!next.away && idle >= STRIP_AFTER && champion(next) === PLAYER) next = strip(next);
  next = retirements(withBids(next, popularity));
  if (next.rival && !divisionOf(next).rankings.includes(next.rival)) next = { ...next, rival: null };
  return withOffers(next);
}

/**
 * The card you signed out of (with `signBout(c, null, true)`) held without you while you fight somewhere else: nothing
 * on your record or your contract, and it doesn't count as a turn sat out either.
 */
export function completeCardWithout(c: Circuit, popularity = 0, quick = false): Circuit {
  if (!c.card) return c;
  const { circuit: played, card } = playOut(c, c.card, undefined, quick);
  let next: Circuit = retirements(withBids({ ...played, card: null, last: card, held: card.number }, popularity));
  if (next.rival && !divisionOf(next).rankings.includes(next.rival)) next = { ...next, rival: null };
  return withOffers(next);
}

// ---------- Short notice ----------

/** About one card in this many, the league right above you is a fighter short and calls you in as a late replacement. */
export const SHORT_NOTICE_ODDS = 6;

/** A late-replacement fight in the league above: who against, on the card after `card`. */
export interface ShortNotice {
  level: Level;
  opponentId: string;
  card: number;
}

/**
 * The league right above yours calling you in on short notice, or null: about one card in `SHORT_NOTICE_ODDS`, if it
 * isn't already bidding for you. The one who's lost their opponent is from the bottom half of its rankings. From the
 * amateurs that's only ever the regionals.
 */
export function shortNoticeCall(c: Circuit): ShortNotice | null {
  const level = LEVELS.at(levelRank(c.level) + 1);
  if (!level || c.over || c.away || c.card || c.bids.includes(level)) return null;
  const seed = Math.imul((c.rng ^ Math.imul(c.held + 1, 0x9e3779b1)) >>> 0, 0x85ebca6b) >>> 0;
  if (seed % SHORT_NOTICE_ODDS !== 0) return null;
  const { rankings } = c.divisions[level];
  const champ = champion(c, level);
  const pool = rankings.slice(Math.floor(rankings.length / 2)).filter((id) => id !== champ);
  if (!pool.length) return null;
  return { level, opponentId: pool[(seed >>> 8) % pool.length], card: c.held };
}

/**
 * Take the short-notice fight: you sit your own league's next card out (see `completeCardWithout`), and the bout your
 * opponent was booked into on it is off, its other half out of a fight.
 */
export function signShortNotice(c: Circuit, s: ShortNotice, quick = false): Circuit {
  const signed = signBout(c, null, true, quick);
  const card = signed.card!;
  return { ...signed, card: { ...card, bouts: card.bouts.filter((b) => b.red !== s.opponentId && b.blue !== s.opponentId) } };
}

/** The league that called you in short-notice wants you for good after a win there: its offer, on top of the rest. */
export function withBid(c: Circuit, level: Level): Circuit {
  return c.bids.includes(level) || levelRank(level) <= levelRank(c.level) ? c : { ...c, bids: [...c.bids, level] };
}

/** Whether sitting out the next turn would cost you the belt. */
export function stripsNext(c: Circuit): boolean {
  return !c.away && champion(c) === PLAYER && (c.idle ?? 0) + 1 >= STRIP_AFTER;
}

/** You stripped of your belt: it's vacant, you're down to `STRIPPED_TO`, and any rematch owed you is off. */
export function stripBelt(c: Circuit): Circuit {
  return strip(c);
}
function strip(c: Circuit): Circuit {
  const d = c.divisions[c.level];
  const rankings = d.rankings.filter((id) => id !== PLAYER);
  rankings.splice(Math.min(STRIPPED_TO, rankings.length), 0, PLAYER);
  const rematch = d.rematch && [d.rematch.champion, d.rematch.challenger].includes(PLAYER) ? null : d.rematch;
  return { ...c, divisions: { ...c.divisions, [c.level]: { ...d, rankings, vacant: true, defenses: 0, rematch } } };
}

// ---------- Changing weight class ----------

/**
 * Two cards of a weight class you're not in, the way they'd go if you were signing your fights there: they go on
 * without you, quickly (see `quickResult`). A belt you kept there counts it as a turn without defending it, and goes
 * vacant after `STRIP_AFTER` of them in a row, as if you'd sat them out.
 */
function simulateCards(c: Circuit): Circuit {
  const next = completeCard(signBout(c, null, false, true), { outcome: "draw", method: "decision" }, 0, true);
  if (champion(c) !== PLAYER) return next;
  const idle = (c.idle ?? 0) + 1;
  return { ...(idle >= STRIP_AFTER ? giveUpBelt(next) : next), idle };
}

/** Whether a belt you kept in a weight class you've left goes vacant if you don't come back for the next turn. */
export function keptBeltLapsesNext(c: Circuit): boolean {
  return !!c.away && champion(c) === PLAYER && (c.idle ?? 0) + 1 >= STRIP_AFTER;
}

/** A weight class you're not in, its cards held up to `month` (the month of the last card held where you are). */
export function catchUp(c: Circuit, month: number): Circuit {
  let next = c;
  while (monthOf(next, next.held + 2) <= month) next = simulateCards(next);
  return next;
}

/**
 * You out of this weight class, to fight in another: out of your division, with your records here kept for if you come
 * back. A belt you hold goes vacant, unless you `keepBelt`: then it's yours until you come back to defend it. Your
 * contract, offers and rival go with you (see `arriveAt`).
 */
export function leaveWeight(c: Circuit, keepBelt = false): Circuit {
  return {
    ...c,
    away: true,
    divisions: keepBelt && champion(c) === PLAYER ? c.divisions : { ...c.divisions, [c.level]: leave(c, c.level) },
    offers: [],
    bids: [],
    contract: null,
    purseBase: undefined,
    rival: null,
    titleShot: undefined,
  };
}

/**
 * You into this weight class from `from`, at the same level, on the same contract, with the same offers from the
 * leagues above, and your win streak (up to `CARRIED_STREAK`). A champion there goes straight to a title shot: behind
 * this belt's champion, or at the top for a vacant one (so they fight for it). Anyone else starts at the bottom.
 */
export function arriveAt(c: Circuit, from: Circuit): Circuit {
  const level = from.level;
  // Back where you kept your belt: you're still its champion, at the top of the rankings, and it's yours to defend (with
  // the turns you've been gone counting toward `STRIP_AFTER`).
  if (champion(c, level) === PLAYER && c.level === level) {
    return withOffers({ ...c, away: false, born: from.born, contract: from.contract, purseBase: from.purseBase, bids: from.bids, over: from.over, titleShot: undefined });
  }
  // A belt you kept in another league than the one you're in now can't be defended: it goes vacant.
  if (c.divisions[c.level].rankings.includes(PLAYER)) c = giveUpBelt(c);
  const champ = champion(from) === PLAYER;
  const streak = Math.min(recordOf(from, PLAYER).streak, CARRIED_STREAK);
  const vacant = c.divisions[level].vacant || c.divisions[level].rankings.length === 0;
  const at = !champ ? undefined : vacant ? 0 : 1;
  return withOffers({
    ...c,
    away: false,
    level,
    born: from.born,
    contract: from.contract,
    purseBase: from.purseBase,
    bids: from.bids,
    over: from.over,
    titleShot: champ && !vacant ? true : undefined,
    idle: 0,
    divisions: { ...c.divisions, [level]: join(c, level, at, champ && vacant ? Math.max(1, streak) : streak) },
  });
}

/** You out of the division you were last in here (a weight class you've left), and its belt vacant if you kept it. */
export function giveUpBelt(c: Circuit): Circuit {
  return { ...c, divisions: { ...c.divisions, [c.level]: leave(c, c.level) } };
}

// ---------- Retiring and starting over ----------

/** Your retired fighters go on the books under this and a number, so the next one can start fresh as `PLAYER`. */
export const LEGEND_PREFIX = "legend";

/**
 * You retire, and go on the books as a retired fighter like any other (`who`, retired after the last card held): every
 * record, bout and title reign that was yours is theirs from now on. Out of your division, a belt you hold goes vacant.
 * Not while a fight's signed. The circuit then waits on your next fighter (see `newPlayer`).
 */
export function retirePlayer(c: Circuit, who: Pick<CircuitFighter, "id" | "name" | "look" | "style" | "health" | "country">): Circuit {
  if (c.card) return c;
  const as = (id: string) => (id === PLAYER ? who.id : id);
  const bouts = <B extends { red: string; blue: string }>(b: B) => ({ ...b, red: as(b.red), blue: as(b.blue) });
  const card = (k: FightCard | null): FightCard | null => k && {
    ...k,
    bouts: k.bouts.map((b) => ({ ...bouts(b), ...(b.result && { result: { ...b.result, winner: as(b.result.winner) } }) })),
    before: Object.fromEntries(Object.entries(k.before).map(([l, ids]) => [l, ids!.map(as)])),
  };
  const left: Circuit = { ...c, divisions: { ...c.divisions, [c.level]: leave(c, c.level) } };
  const divisions = Object.fromEntries(LEVELS.map((l) => {
    const d = left.divisions[l];
    const { [PLAYER]: mine, ...records } = d.records;
    return [l, { ...d, records: mine ? { ...records, [who.id]: mine } : records }];
  })) as Record<Level, Division>;
  return {
    ...c,
    divisions,
    fighters: [...c.fighters, { ...who, level: c.level, born: c.born, retired: c.held, yours: true }],
    log: c.log.map((b) => ({ ...bouts(b), winner: as(b.winner) })),
    last: card(c.last),
    interim: card(c.interim),
    offers: [],
    bids: [],
    contract: null,
    rival: null,
    purseBase: undefined,
    idle: 0,
  };
}

/**
 * Your next fighter, on a circuit whose last one has retired (see `retirePlayer`): `age` years old as of the last card
 * held, unranked in the amateurs with a clean record, or `away` boxing or wrestling.
 */
export function newPlayer(c: Circuit, opts: { age?: number; away?: boolean } = {}): Circuit {
  const amateur = c.divisions.amateur;
  return withOffers({
    ...c,
    level: "amateur",
    born: monthOf(c, c.held) - (opts.age ?? PLAYER_AGE) * 12,
    card: null,
    offers: [],
    bids: [],
    contract: null,
    rival: null,
    purseBase: undefined,
    idle: 0,
    over: null,
    away: opts.away ? true : undefined,
    titleShot: undefined,
    divisions: opts.away ? c.divisions : { ...c.divisions, amateur: { ...amateur, rankings: [...amateur.rankings, PLAYER], records: { ...amateur.records, [PLAYER]: { ...FRESH } } } },
  });
}

/** How far up or down the rankings you can call someone out. */
export const CALL_OUT_RANGE = 3;

/**
 * Who you can call out: anyone in your league within `CALL_OUT_RANGE` places of you, up or down (the champion only
 * once you've earned a title shot).
 */
export function canCallOut(c: Circuit, id: string): boolean {
  const { rankings } = divisionOf(c);
  if (id === PLAYER || c.over || !rankings.includes(id)) return false;
  if (Math.abs(rankings.indexOf(id) - rankings.indexOf(PLAYER)) > CALL_OUT_RANGE) return false;
  return id !== champion(c) || titleEligible(c, PLAYER);
}

/**
 * Your old foes: fighters in your league now whom you last fought in another league (they've moved up to yours, or you
 * to theirs). Each one's a rivalry, like a call-out, until you settle it by fighting them here.
 */
export function oldFoes(c: Circuit): string[] {
  if (c.away || c.over) return [];
  const last = new Map<string, Level>();
  for (const b of c.log) if (b.red === PLAYER || b.blue === PLAYER) last.set(opponentIn(b, PLAYER), b.level);
  return divisionOf(c).rankings.filter((id) => id !== PLAYER && last.has(id) && last.get(id) !== c.level);
}

/** Whether a fight with them is a rivalry: the one you called out, or an old foe from another league. */
export function isRival(c: Circuit, id: string): boolean {
  return id === c.rival || oldFoes(c).includes(id);
}

/** Call someone out: they're your rival, and on offer from now on until you fight them. */
export function callOut(c: Circuit, id: string): Circuit {
  if (!canCallOut(c, id)) return c;
  const next = { ...c, rival: id };
  // Between fights the offers are redrawn with them in; with a fight signed they're there for the one after.
  return c.card ? next : withOffers(next);
}

/** A circuit's offers, as of the popularity you have now (for saves from before the offer existed). */
export function refreshBids(c: Circuit, popularity: number): Circuit {
  return withBids(c, popularity);
}

// ---------- Old saves ----------

type OldCard = Omit<FightCard, "bouts" | "before"> & { bouts: Omit<Bout, "level">[]; before: string[] };

/** A circuit saved before the regional promotion: one league, which becomes the amateurs. */
export interface OldCircuit {
  rng: number;
  fighters: Omit<CircuitFighter, "level" | "born">[];
  records: Record<string, FighterRecord>;
  rankings: string[];
  defenses: number;
  rematch: Division["rematch"];
  offers: string[];
  card: OldCard | null;
  last: OldCard | null;
  interim?: OldCard | null;
  log?: Omit<LoggedBout, "level">[];
  held: number;
}

/**
 * Bring a saved circuit up to date. One from before the regional promotion keeps its league as the amateurs and gets a
 * regional promotion, a calendar where the last card held was in the month `now`, ages for everyone, and you `age`
 * years old. If your record already earns a call-up, it's waiting for you.
 */
export function migrateCircuit(saved: Circuit | OldCircuit, now: number, age = PLAYER_AGE): Circuit {
  // Saves from before the slower calendar keep the dates of the cards already held; the ones after are spaced out.
  if ("divisions" in saved) return withPotential(withLeagues({ ...saved, slowFrom: saved.slowFrom ?? saved.held }, now));
  const old = saved;
  const r = rng(old.rng);
  const fighters = old.fighters.map((f) => ({ ...f, level: "amateur" as const, born: now - r.int(...DIVISIONS.amateur.age) * 12 - r.int(0, 11) }));
  const names = shuffledNames(r).filter((n) => !fighters.some((f) => f.name === n));
  const regional = newDivision("regional", r, names, now);
  const before = (amateur: string[]) => ({ amateur, regional: regional.division.rankings });
  const upgrade = (card: OldCard | null | undefined): FightCard | null =>
    card ? { ...card, bouts: card.bouts.map((b) => ({ ...b, level: "amateur" })), before: before(card.before) } : null;
  const c: Circuit = {
    rng: r.state,
    fighters: [...fighters, ...regional.fighters],
    // The national leagues are added by `withLeagues`.
    divisions: {
      amateur: { rankings: old.rankings, records: old.records, defenses: old.defenses, rematch: old.rematch, vacant: false },
      regional: regional.division,
    } as Record<Level, Division>,
    level: "amateur",
    start: now - old.held,
    slowFrom: old.held,
    born: now - age * 12,
    offers: old.offers,
    card: upgrade(old.card),
    last: upgrade(old.last),
    interim: upgrade(old.interim),
    log: (old.log ?? (old.last ? logCard(upgrade(old.last)!) : [])).map((b) => ({ ...b, level: "amateur" as const })),
    held: old.held,
    bids: [],
    contract: null,
    over: null,
  };
  return withLeagues({ ...c, bids: earnsCallUp(c) ? ["regional"] : [] }, now);
}

/** A circuit saved before fighters grew: everyone still fighting gets a potential, from their health and age now. */
function withPotential(c: Circuit): Circuit {
  if (c.fighters.every((f) => f.potential !== undefined || f.retired !== undefined)) return c;
  const r = rng(c.rng);
  const fighters = c.fighters.map((f) => (f.potential !== undefined || f.retired !== undefined ? f : { ...f, potential: rollPotential(r, f.health, ageOf(c, f.id)) }));
  return { ...c, fighters, rng: r.state };
}

/** A circuit saved before the national leagues: they're added, and a regional call-up it held becomes an offer. */
function withLeagues(saved: Circuit & { callUp?: boolean }, now: number): Circuit {
  const missing = LEVELS.filter((l) => !saved.divisions[l]);
  if (missing.length === 0 && saved.bids) return saved;
  const { callUp, ...c } = saved;
  const r = rng(c.rng);
  const made = newDivisions(r, missing, now, c.fighters);
  return {
    ...c,
    rng: r.state,
    fighters: [...c.fighters, ...made.flatMap((m) => m.fighters)],
    divisions: { ...c.divisions, ...Object.fromEntries(made.map((m) => [m.level, m.division])) },
    bids: c.bids ?? (callUp && c.level === "amateur" ? ["regional"] : []),
  };
}
