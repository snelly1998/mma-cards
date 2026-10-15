// The tutorial courses: one lesson per turn. Each lesson sets the fight up, scripts Coach's play, and walks the player
// through theirs one click at a time with spotlight tips (see Tutorial.tsx for the overlay).

import { AREAS, DEFAULT_CONFIG, attackArc, getCard, hexDistance, hexEquals, isCardMove, isRest, isStandUp, naturalSweeps } from "../engine";
import type { AttackCard, CardKind, Commit, DefenseCard, FighterState, GameState, Hex, MovePlay } from "../engine";
import { aimingAttack, buildCommit, clickableHexes, strikeOrigin } from "./commitBuilder";
import type { BuilderState } from "./commitBuilder";

/**
 * One spotlight step. `spots` are `data-tut` keys of the elements to light up ("attack-0", "rest", "hex-0,-1", "hp-1",
 * "commit"…); the first few anchor the bubble. No spots: a centred bubble over a dimmed screen.
 * `text` takes **bold**.
 */
export interface Tip {
  spots: string[];
  text: string;
}

export interface Lesson {
  title: string;
  /** Deals the hands (and for the drills, sets positions and conditions) before the lesson starts. */
  setup(s: GameState): void;
  /** Coach's scripted play this turn. */
  coach(s: GameState): Commit;
  /** Read-and-Next tips before the player acts. Kept rare: context goes in the first act tip instead. */
  intro?(s: GameState): Tip[];
  /** What to click next, given how far the commit is built. Commit itself is handled by `actTip`. */
  act(s: GameState, b: BuilderState): Tip;
  /** Whether a finished commit is the one this lesson teaches. */
  check(s: GameState, c: Commit): boolean;
  /** Read-and-Next tips once the turn has played out: one page, so each lesson costs a single Next. */
  outro(s: GameState): Tip[];
  commitText?: string;
  /** Teaches a combo: an aimed opener on its own isn't finished yet, so keep walking the player to the follow-up. */
  combo?: boolean;
}

// Numbers quoted in the lessons come straight from the cards and config, so they never drift from the rules.
const cfg = DEFAULT_CONFIG;
const atk = (id: string) => getCard(id) as AttackCard;
const def = (id: string) => getCard(id) as DefenseCard;
const P = 0;
const C = 1;

// ---------- Spot keys ----------

const hexSpot = (h: Hex) => `hex-${h.q},${h.r}`;
function cardSpot(s: GameState, kind: CardKind, id: string): string {
  return `${kind}-${s.fighters[P].hand[kind].indexOf(id)}`;
}

// ---------- Act helpers ----------

const tip = (spots: string[], text: string): Tip => ({ spots, text });
const play = (s: GameState, kind: CardKind, id: string, text: string) => tip([cardSpot(s, kind, id)], text);

/** Light these hexes; never leave the player with nothing lit (fall back to every clickable hex). */
function pickHex(s: GameState, b: BuilderState, want: (h: Hex) => boolean, text: string): Tip {
  const live = clickableHexes(s, P, b).hexes;
  const narrowed = live.filter(want);
  return tip((narrowed.length ? narrowed : live).map(hexSpot), text);
}

/** Aim the chosen attack (a combo's follow-up once it's picked): light the anchors whose arc covers Coach. */
function aim(s: GameState, b: BuilderState, text: string): Tip {
  const card = getCard(s.fighters[P].hand.attack[aimingAttack(b)!.cardIndex]) as AttackCard;
  const origin = strikeOrigin(s, P, b);
  const coach = s.fighters[C].hex;
  return pickHex(s, b, (anchor) => {
    const sweep = card.width > 1 ? naturalSweeps(origin, coach, anchor)[0] : "cw";
    return attackArc(origin, anchor, card.width, sweep, card.range).some((h) => hexEquals(h, coach));
  }, text);
}

/** A lone attack: the card, then aim it. */
function strike(id: string, cardText: string, aimText: string) {
  return (s: GameState, b: BuilderState): Tip => (!b.attack ? play(s, "attack", id, cardText) : aim(s, b, aimText));
}

/** A movement slot (a card id, or "rest" / "standUp") plus a guard. */
function guardUp(move: string, moveText: string, guard: string, guardText: string) {
  return (s: GameState, b: BuilderState): Tip => {
    if (!b.moves.length) {
      if (move === "rest") return tip(["rest"], moveText);
      if (move === "standUp") return tip(["standup"], moveText);
      return play(s, "movement", move, moveText);
    }
    return play(s, "defense", guard, guardText);
  };
}

/** What the bubble says while the player acts: the lesson's step, or Commit once the play is complete. */
export function actTip(lesson: Lesson, s: GameState, b: BuilderState): Tip {
  const commit = buildCommit(b);
  if (commit) {
    if (lesson.check(s, commit)) return tip(["commit"], lesson.commitText ?? "**Commit.**");
    // An aimed Jab is already a legal play on its own; a combo lesson still wants the second strike.
    if (!(lesson.combo && commit.type === "attack" && !commit.followUp)) return tip(["clear"], "Not quite what this lesson wants. **Clear** and try again.");
  }
  return lesson.act(s, b);
}

// ---------- Check helpers ----------

const attackId = (s: GameState, c: Commit) => (c.type === "attack" ? getCard(s.fighters[P].hand.attack[c.cardIndex]).id : null);
function moveId(s: GameState, m: MovePlay): string {
  if (isRest(m)) return "rest";
  if (isStandUp(m)) return "standUp";
  return isCardMove(m) ? getCard(s.fighters[P].hand.movement[m.cardIndex]).id : "";
}
function isGuardPlay(s: GameState, c: Commit, move: string, guard: string): boolean {
  return c.type === "moveDefend" && moveId(s, c.move) === move && getCard(s.fighters[P].hand.defense[c.defenseIndex]).id === guard;
}
/** The attack's arc covers Coach's hex (so the right card can't be thrown at empty canvas). */
function hitsCoach(s: GameState, c: Commit): boolean {
  if (c.type !== "attack") return false;
  const card = getCard(s.fighters[P].hand.attack[c.cardIndex]) as AttackCard;
  const origin = c.move && isCardMove(c.move) ? c.move.dest : s.fighters[P].hex;
  return attackArc(origin, c.anchor, card.width, c.sweep, card.range).some((h) => hexEquals(h, s.fighters[C].hex));
}
const isStrike = (id: string, withMove?: string) => (s: GameState, c: Commit) =>
  attackId(s, c) === id && hitsCoach(s, c) && (withMove === undefined || (c.type === "attack" && !!c.move && moveId(s, c.move) === withMove));
/** A combo: the opener, then the follow-up, both aimed so they cover Coach. */
const isCombo = (opener: string, followUp: string) => (s: GameState, c: Commit) =>
  c.type === "attack" && !!c.followUp && isStrike(opener)(s, c) &&
  getCard(s.fighters[P].hand.attack[c.followUp.cardIndex]).id === followUp && hitsCoach(s, { ...c, ...c.followUp });

// ---------- Setup helpers ----------

type Hand = Record<CardKind, string[]>;
const KINDS: CardKind[] = ["attack", "defense", "movement"];

/** Swap a fighter's hand for a fixed one: the old cards go back into their decks, the new ones come out of them. */
function deal(f: FighterState, hand: Hand) {
  for (const kind of KINDS) {
    for (const id of f.hand[kind]) f.piles[getCard(id).phase][kind].deck.push(id);
    for (const id of hand[kind]) {
      const pile = f.piles[getCard(id).phase][kind];
      for (const list of [pile.deck, pile.discard]) {
        const i = list.indexOf(id);
        if (i >= 0) {
          list.splice(i, 1);
          break;
        }
      }
    }
    f.hand[kind] = [...hand[kind]];
  }
}

function hands(s: GameState, you: Hand, coach: Hand) {
  deal(s.fighters[P], you);
  deal(s.fighters[C], coach);
}

/** The drills reset the scene: where everyone stands, the phase, full stamina and body areas, and no guards, knockdowns or debuffs left over. */
function scene(s: GameState, you: Hex, coach: Hex, phase: GameState["phase"] = "standing", top: 0 | 1 | null = null, mount = false) {
  s.phase = phase;
  s.top = top;
  s.mount = mount;
  s.fighters[P].hex = you;
  s.fighters[C].hex = coach;
  for (const f of s.fighters) {
    f.guard = null;
    f.downed = false;
    f.counterReady = false;
    f.stamina = f.maxStamina;
    for (const area of AREAS) {
      f.areas[area] = f.maxAreas[area];
      f.broken[area] = false;
    }
  }
}

/** Index of a card in Coach's hand. */
const ci = (s: GameState, kind: CardKind, id: string) => s.fighters[C].hand[kind].indexOf(id);
const coachStrike = (id: string) => (s: GameState): Commit => ({ type: "attack", cardIndex: ci(s, "attack", id), anchor: s.fighters[P].hex, sweep: "cw" });
const coachGuard = (guard: string) => (s: GameState): Commit => ({ type: "moveDefend", move: { rest: true }, defenseIndex: ci(s, "defense", guard) });
/** A non-spatial movement card (Pass, Getup, Break…) followed by a Rest. */
const coachMove = (id: string) => (s: GameState): Commit => ({ type: "doubleMove", moves: [{ cardIndex: ci(s, "movement", id), dest: s.fighters[C].hex }, { rest: true }] });

const STAND_YOU: Hand = { attack: ["jab", "hook", "cross"], defense: ["high_guard", "body_guard", "sprawl"], movement: ["step", "circle"] };
const STAND_COACH: Hand = { attack: ["cross", "hook", "jab"], defense: ["high_guard", "body_guard", "sprawl"], movement: ["step", "circle"] };
const CLINCH_YOU: Hand = { attack: ["knee", "clinch_punch", "trip"], defense: ["defend_pass", "defend_head", "defend_trip"], movement: ["break", "clinch_pass"] };
const CLINCH_COACH: Hand = { attack: ["clinch_punch", "knee", "foot_stomp"], defense: ["defend_head", "defend_body", "defend_trip"], movement: ["clinch_pass", "break"] };
const GROUND_YOU: Hand = { attack: ["gnp", "sub", "gnp"], defense: ["sub_block", "block_getup", "block"], movement: ["pass", "getup"] };
const GROUND_COACH: Hand = { attack: ["sub", "gnp", "sub"], defense: ["block", "sub_block", "block_pass"], movement: ["pass", "getup"] };

// ---------- Basics: one continuous fight, standing → clinch → ground ----------

const BASIC: Lesson[] = [
  {
    title: "Step in and jab",
    setup(s) {
      scene(s, { q: 0, r: -2 }, { q: 0, r: 1 });
      hands(s, STAND_YOU, STAND_COACH);
    },
    // Steps next to where you'll land, into your jab.
    coach: (s) => ({ type: "doubleMove", moves: [{ cardIndex: ci(s, "movement", "step"), dest: { q: 0, r: 0 } }, { rest: true }] }),
    intro: () => [
      tip(["token-0", "token-1"], "You're **blue**, Coach is **red**. Each turn you both pick a play in secret, then both happen at once. A play is ONE of:\n• an **attack** (plus a move)\n• a **move + a guard**\n• **two moves**"),
    ],
    act(s, b) {
      if (b.pendingMoveCard !== null) {
        const here = hexDistance(s.fighters[P].hex, s.fighters[C].hex);
        return pickHex(s, b, (h) => hexDistance(h, s.fighters[C].hex) < here, "Step toward Coach.");
      }
      if (!b.moves.length) return play(s, "movement", "step", "Moves happen **before** strikes, so you can step in and hit. Tap **Step**.");
      if (!b.attack) return play(s, "attack", "jab", `Now the **Jab**: fastest punch, reach ${atk("jab").range} (the aimed hex + the one behind).`);
      return aim(s, b, "Aim at Coach. The orange hexes show where it lands.");
    },
    check: isStrike("jab", "step"),
    commitText: "**Commit.** Coach has already locked his play in.",
    outro: () => [
      tip(["token-1"], `**CRIT!** Coach stepped into your jab: walking into a strike takes ${cfg.critMultiplier}× damage. Missed something? The **Last turn** log spells out every turn.`),
    ],
  },
  {
    title: "Circle off the line",
    setup: (s) => hands(s, { ...STAND_YOU, movement: ["circle", "step"] }, STAND_COACH),
    coach: coachStrike("cross"),
    act(s, b) {
      if (b.pendingMoveCard !== null) return pickHex(s, b, () => true, "Pick a side. Same distance, new angle.");
      if (!b.moves.length) return play(s, "movement", "circle", "Coach is throwing a **Cross** at your hex, and straight punches travel one line. **Circle** gets you off it without backing off.");
      if (!b.attack) return play(s, "attack", "hook", "Circling also unlocks **hooks and kicks**: they sweep 2–3 hexes. Tap **Hook**.");
      return aim(s, b, "Aim so the sweep covers Coach.");
    },
    check: isStrike("hook", "circle"),
    outro: () => [
      tip(["sta-1"], `His Cross hit air. A **whiff** costs extra stamina (${atk("cross").whiffStamina}⚡ for a Cross). **Stamina** pays for every card and comes back +${cfg.staminaRegen} a turn; **health** at 0 and you're out.`),
    ],
  },
  {
    title: "Guard and counter",
    setup: (s) => hands(s, STAND_YOU, STAND_COACH),
    coach: coachStrike("cross"),
    act: guardUp("rest", `Another **Cross** coming. This time, read it: **Rest** to stay put (+${cfg.restStamina}⚡, fills a movement slot).`, "high_guard", "**High Guard** covers the head."),
    check: (s, c) => isGuardPlay(s, c, "rest", "high_guard"),
    outro: () => [
      tip(["token-1"], `**COUNTER!** A guard played the same turn they strike: no damage, you hit back for ${def("high_guard").counter}, and it stays up. A guard that's **already** up only blocks: ${cfg.blockMultiplier * 100}% damage, then it drops.`),
    ],
  },
  {
    title: "Tie him up",
    setup: (s) => hands(s, { ...STAND_YOU, attack: ["clinch", "jab", "cross"] }, STAND_COACH),
    coach: coachStrike("cross"),
    act: strike("clinch", `Faster strikes land first, and a clean hit **stuns** anything slower. **Clinch** (speed ${atk("clinch").speed}) beats his Cross (${atk("cross").speed}), and only a Sprawl stops it.`, "Grab him."),
    check: isStrike("clinch"),
    outro: () => [
      tip(["token-1"], "His Cross got **stunned**, and you drove him onto the cage: the **clinch**. New position, new hand: clinch cards only, and every strike reaches."),
    ],
  },
  {
    title: "Strike on the cage",
    setup: (s) => hands(s, CLINCH_YOU, CLINCH_COACH),
    coach: coachGuard("defend_head"),
    act: strike("knee", "You're **dominant** and he's pinned: your clinch strikes **crit**. He's covering his head, so go to the body: **Knee**.", "Throw it."),
    check: isStrike("knee"),
    outro: () => [
      tip(["areas-1"], `Crit to the body. **Head, body and legs** each have their own bar (${cfg.areaHealth} each). Empty one and they're knocked down.`),
    ],
  },
  {
    title: "Take him down",
    setup: (s) => hands(s, CLINCH_YOU, CLINCH_COACH),
    coach: coachGuard("defend_body"),
    act: strike("trip", "**Trip** takes it to the ground, you on top. Only Defend Trip stops it — he's guarding his body.", "Trip him."),
    check: isStrike("trip"),
    outro: () => [
      tip(["phase"], "Ground. On top you want **mount**; underneath you want out. (Pinned on the cage yourself? **Clinch Pass** turns him around; **Break Away** gets you back to standing.)"),
    ],
  },
  {
    title: "Pass to mount",
    setup: (s) => hands(s, GROUND_YOU, GROUND_COACH),
    coach: coachStrike("sub"),
    act: guardUp("pass", "Coach is going for an **Armbar**. **Pass** climbs past his legs into **mount**.", "sub_block", "And hold **Sub Block** at the same time."),
    check: (s, c) => isGuardPlay(s, c, "pass", "sub_block"),
    outro: () => [
      tip(["token-1", "phase"], "Countered, and you're in **MOUNT**. Ground and pound crits here, and he can't submit you from underneath."),
    ],
  },
  {
    title: "Ground and pound",
    setup: (s) => hands(s, GROUND_YOU, GROUND_COACH),
    coach: coachMove("pass"),
    act: strike("gnp", `**Ground and Pound**: ${atk("gnp").damage} damage, crits from mount.`, "Hit him."),
    check: isStrike("gnp"),
    outro: (s) => [
      tip(["token-1"], `${s.fighters[C].broken.head ? "His head bar broke: **ROCKED**, every punch crits him until the round ends. " : ""}He **passed** from underneath: under mount that escapes back to guard. (From guard, it flips you over.)`),
    ],
  },
  {
    title: "Hold him down",
    setup: (s) => hands(s, GROUND_YOU, GROUND_COACH),
    coach: coachMove("getup"),
    act: guardUp("rest", "Coach wants to stand up with **Getup**. **Rest** first.", "block_getup", `**Block Getup** stops it and drains him ${def("block_getup").counterStamina}⚡.`),
    check: (s, c) => isGuardPlay(s, c, "rest", "block_getup"),
    outro: () => [
      tip(["sta-1"], `Stuck, and drained. Down here a submission like the **Armbar** (-${atk("sub").staminaDamage}⚡) that leaves someone at 0 makes them tap. ${cfg.rounds} rounds of ${cfg.turnsPerRound} turns; no finish, and it goes to the judges' scorecards. Every detail is under **Rules**, and the **Advanced** tutorial covers the tricks.`),
    ],
  },
];

// ---------- Advanced: drills, each set up fresh ----------

const ADVANCED: Lesson[] = [
  {
    title: "Head movement",
    setup(s) {
      scene(s, { q: 0, r: -1 }, { q: 0, r: 0 });
      hands(s, { attack: ["body_straight", "jab", "hook"], defense: ["head_movement", "high_guard", "body_guard"], movement: ["step", "circle"] }, STAND_COACH);
    },
    coach: coachStrike("cross"),
    act: guardUp("rest", "A **Cross** is coming at your head. Stay put: **Rest**.", "head_movement", "**Head Movement**: every head strike misses you."),
    check: (s, c) => isGuardPlay(s, c, "rest", "head_movement"),
    outro: () => [
      tip(["cond-0"], "**SLIP**, and the guard stays up. That sets up a **COUNTER**: next turn, anything you land clean is a **crit**. The catch: body shots, leg kicks and takedowns crit a slipping fighter."),
    ],
  },
  {
    title: "Make him pay",
    setup: (s) => hands(s, { attack: ["jab", "hook", "body_straight"], defense: ["head_movement", "high_guard", "body_guard"], movement: ["step", "circle"] }, STAND_COACH),
    coach: coachGuard("body_guard"),
    act: strike("hook", `Coach just missed, and he's covering the body. **Hook**: ${atk("hook").damage} damage, and your counter makes it a crit.`, "Make him pay."),
    check: isStrike("hook"),
    outro: () => [
      tip(["token-1"], `**CRIT!** ${Math.round(atk("hook").damage * cfg.critMultiplier)} instead of ${atk("hook").damage}; wait a turn and the counter's gone. Swinging also dropped your Head Movement: guards last until you attack, get hit, or the position changes.`),
    ],
  },
  {
    title: "Speed and stun",
    setup: (s) => hands(s, { attack: ["body_straight", "jab", "leg_kick"], defense: ["high_guard", "body_guard", "check"], movement: ["step", "circle"] }, STAND_COACH),
    coach: coachStrike("hook"),
    act: strike("body_straight", `Every card shows its **spd**. **Straight to Body** (${atk("body_straight").speed}) lands before his Hook (${atk("hook").speed}), and its stun cancels it. (The Jab is faster, but has **no stun**.)`, "Aim at him."),
    check: isStrike("body_straight"),
    outro: () => [
      tip(["token-1"], `His Hook was **STUNNED**. The fastest thing in the game is the **Takedown** (speed ${atk("takedown").speed}).`),
    ],
  },
  {
    title: "Jab, then cross",
    setup(s) {
      scene(s, { q: 0, r: -1 }, { q: 0, r: 0 });
      hands(s, { attack: ["jab", "cross", "hook"], defense: ["high_guard", "body_guard", "check"], movement: ["step", "circle"] }, STAND_COACH);
    },
    coach: coachStrike("hook"),
    act(s, b) {
      if (!b.attack) return play(s, "attack", "jab", "The Jab has no stun, but it's the only card that opens a **combo**: one more punch or kick, same turn. Start with the **Jab**.");
      if (!b.attack.anchor) return aim(s, b, "Aim it at Coach.");
      if (!b.followUp) return play(s, "attack", "cross", `Now stack a second strike behind it. **Cross** (speed ${atk("cross").speed}) still beats his Hook (${atk("hook").speed}), and it stuns.`);
      return aim(s, b, "Aim the Cross.");
    },
    combo: true,
    check: isCombo("jab", "cross"),
    outro: () => [
      tip(["token-1"], `Jab, Cross, and his Hook **STUNNED**. Each strike lands at its own speed and costs its own stamina (${atk("jab").stamina + atk("cross").stamina}⚡ here). If the Jab had knocked him down, the Cross would've been held back.`),
    ],
  },
  {
    title: "Sweeps",
    setup(s) {
      scene(s, { q: 0, r: 0 }, { q: 0, r: 1 });
      hands(s, { attack: ["hook", "jab", "cross"], defense: ["high_guard", "body_guard", "check"], movement: ["step", "circle"] }, STAND_COACH);
    },
    // Circles one hex around you — into the Hook's sweep.
    coach: (s) => ({ type: "doubleMove", moves: [{ cardIndex: ci(s, "movement", "circle"), dest: { q: 1, r: 0 } }, { rest: true }] }),
    act: (s, b) =>
      !b.attack
        ? play(s, "attack", "hook", "Coach keeps circling, so a straight would hit empty canvas. A **Hook** sweeps 2 hexes across your front. Tap it.")
        : pickHex(s, b, (h) => hexEquals(h, { q: 1, r: 0 }), "Aim **beside** him: the sweep swings back over his hex, so circling that way runs into it."),
    check: (s, c) => attackId(s, c) === "hook" && c.type === "attack" && hexEquals(c.anchor, { q: 1, r: 0 }),
    outro: () => [
      tip(["token-1"], "**CRIT!** He circled **into** the sweep: moving against a sweep's arrow is walking into it. Kicks sweep 3 hexes."),
    ],
  },
  {
    title: "Lunge and shoot",
    setup(s) {
      scene(s, { q: 0, r: -2 }, { q: 0, r: 1 });
      hands(s, { attack: ["takedown", "jab", "hook"], defense: ["high_guard", "sprawl", "check"], movement: ["lunge", "step"] }, STAND_COACH);
    },
    coach: coachGuard("high_guard"),
    act(s, b) {
      if (b.pendingMoveCard !== null) return pickHex(s, b, (h) => hexEquals(h, { q: 0, r: 0 }), "Straight at him.");
      if (!b.moves.length) return play(s, "movement", "lunge", `Three hexes apart, and Coach is expecting punches. **Lunge** jumps 2 hexes in a line (${getCard("lunge").stamina}⚡).`);
      if (!b.attack) return play(s, "attack", "takedown", "Straight attacks can follow any move. **Takedown**: only a Sprawl stops it.");
      return aim(s, b, "Shoot.");
    },
    check: isStrike("takedown", "lunge"),
    outro: () => [
      tip(["phase"], "His High Guard did nothing: you're on top. If you'd **both** shot at once, it's a stalemate. Same if you both step onto one hex: you **collide** and neither moves."),
    ],
  },
  {
    title: "Knockdowns",
    setup(s) {
      scene(s, { q: 0, r: -1 }, { q: 0, r: 0 });
      s.fighters[C].areas.head = 2;
      hands(s, { attack: ["cross", "jab", "leg_kick"], defense: ["high_guard", "body_guard", "check"], movement: ["step", "circle"] }, STAND_COACH);
    },
    coach: coachGuard("body_guard"),
    act: strike("cross", "Coach's **head** bar is nearly empty, and emptying an area puts them **down**. **Cross** to the head.", "Finish the job."),
    check: isStrike("cross"),
    outro: () => [
      tip(["cond-1", "areas-1"], "**Knocked down**, and the head stays broken all round: **ROCKED**, every punch crits. A broken **body** is WINDED (no free stamina); broken **legs** are HOBBLED (slower strikes, no Lunge)."),
    ],
  },
  {
    title: "Pounce",
    setup: (s) => hands(s, { attack: ["jab", "leg_kick", "cross"], defense: ["high_guard", "body_guard", "check"], movement: ["step", "circle"] }, STAND_COACH),
    coach: () => ({ type: "doubleMove", moves: [{ rest: true }, { rest: true }] }),
    act: strike("jab", "Kicking a downed fighter is **illegal**, but punches are fair game. **Jab** him while he's down.", "There."),
    check: isStrike("jab"),
    outro: () => [
      tip(["phase", "token-0"], "He's rocked, so the jab crit, and he stayed down: you follow him straight into **mount**. If he'd guarded it, you'd just be on top."),
    ],
  },
  {
    title: "Get up",
    setup(s) {
      scene(s, { q: 0, r: -1 }, { q: 0, r: 0 });
      s.fighters[P].downed = true;
      hands(s, STAND_YOU, STAND_COACH);
    },
    coach: coachStrike("jab"),
    act: guardUp("standUp", `Now **you're** down: no attacks or movement cards, only Stand Up, Rest and guards. **Stand Up** (${cfg.standUpStamina}⚡). Like any move, it happens before his punch.`, "high_guard", "And cover up: **High Guard**."),
    check: (s, c) => isGuardPlay(s, c, "standUp", "high_guard"),
    outro: () => [tip(["token-1"], "Up, and countered. Stay down instead and his next clean punch lands him in mount on top of you.")],
  },
  {
    title: "Submission",
    setup(s) {
      scene(s, { q: 0, r: 0 }, { q: 0, r: 1 }, "ground", P);
      s.fighters[C].stamina = 4;
      hands(s, { attack: ["sub", "gnp", "gnp"], defense: ["block", "sub_block", "block_getup"], movement: ["pass", "getup"] }, GROUND_COACH);
    },
    coach: coachGuard("block"),
    act: strike("sub", `You're on top and Coach is gassed. The **Armbar** drains ${atk("sub").staminaDamage}⚡. Leave him at 0 and he taps.`, "Lock it in."),
    check: isStrike("sub"),
    outro: () => [
      tip(["token-1"], `**TAP!** If you both lock a sub the same turn, it's a scramble: both drain, nobody taps. Between rounds, body areas heal, you get +${cfg.roundStamina}⚡ and debuffs clear; health doesn't.`),
    ],
  },
];

export type TutorialKind = "basic" | "advanced";

export const TUTORIALS: Record<TutorialKind, { title: string; blurb: string; lessons: Lesson[] }> = {
  basic: { title: "Basics", blurb: "Striking, the clinch and the ground, one step at a time.", lessons: BASIC },
  advanced: { title: "Advanced", blurb: "Head movement and counters, stuns, combos, sweeps, knockdowns, submissions.", lessons: ADVANCED },
};

export const TUTORIAL_KINDS = Object.keys(TUTORIALS) as TutorialKind[];

export interface TutorialState {
  lesson: number;
  /** intro / outro: reading tips; act: building the play; wait: the turn is replaying. */
  mode: "intro" | "act" | "wait" | "outro";
  page: number;
}

export const TUTORIAL_START: TutorialState = { lesson: 0, mode: "intro", page: 0 };

/** Where a lesson opens: its intro if it has one, otherwise straight to the cards. */
export function lessonStart(kind: TutorialKind, s: GameState, index: number): TutorialState {
  return { lesson: index, mode: TUTORIALS[kind].lessons[index]?.intro?.(s).length ? "intro" : "act", page: 0 };
}

/** A copy of the state with the lesson's setup applied. */
export function prepareLesson(state: GameState, kind: TutorialKind, index: number): GameState {
  const s = structuredClone(state);
  TUTORIALS[kind].lessons[index]?.setup(s);
  return s;
}
