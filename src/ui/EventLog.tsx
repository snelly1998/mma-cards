import { PIN_COUNT, baseId, getCard, roundOf, scoreRound } from "../engine";
import type { AttackCard, FighterId, GameEvent, GameState, GuardKind } from "../engine";
import { cardIcon, Icon } from "./icons";
import type { IconName } from "./icons";
import { computeStats, formatClock } from "./stats";
import type { FighterStats } from "./stats";
import { EDGE, venueOf } from "./venue";

// The fight log reads like commentary: what happened in the cage, with the numbers kept light. The Rules page is where
// the mechanics are spelled out.

/** Name / pronoun helpers that read right for "You" as well as a named fighter. */
function speaker(state: GameState) {
  const you = (id: FighterId) => state.fighters[id].name === "You";
  const name = (id: FighterId) => state.fighters[id].name;
  return {
    /** Sentence subject: "You" / "Coach Davis". */
    who: name,
    /** Object, mid-sentence: "you" / "Coach Davis". */
    whom: (id: FighterId) => (you(id) ? "you" : name(id)),
    /** Possessive at sentence start: "Your" / "Coach Davis's". */
    Whose: (id: FighterId) => (you(id) ? "Your" : `${name(id)}'s`),
    /** Possessive mid-sentence. */
    whose: (id: FighterId) => (you(id) ? "your" : `${name(id)}'s`),
    /** Verb agreement: v(id, "lands", "land"). */
    v: (id: FighterId, third: string, second: string) => (you(id) ? second : third),
    /** "they" / "you" for the rest of a sentence about this fighter. */
    they: (id: FighterId) => (you(id) ? "you" : "they"),
    them: (id: FighterId) => (you(id) ? "you" : "them"),
  };
}

/** "a Hook", "an Overhand", "some Dirty Boxing". */
function a(cardName: string): string {
  if (cardName === "Dirty Boxing") return "some Dirty Boxing";
  return /^[AEIOU]/.test(cardName) ? `an ${cardName}` : `a ${cardName}`;
}

const GUARD_LINES: Record<GuardKind, [string, string]> = {
  high: ["tucks the chin behind a high guard", "tuck the chin behind a high guard"],
  body: ["brings the elbows in to cover the body", "bring the elbows in to cover the body"],
  check: ["gets the lead leg ready to check", "get the lead leg ready to check"],
  sprawl: ["sits back, ready to sprawl", "sit back, ready to sprawl"],
  slip: ["starts bobbing and weaving", "start bobbing and weaving"],
  trip: ["widens the stance against the trip", "widen your stance against the trip"],
  gnp: ["covers up", "cover up"],
  sub: ["keeps the neck and arms tight", "keep your neck and arms tight"],
  getup: ["gets heavy on the hips", "get heavy on the hips"],
  pass: ["locks the position down", "lock the position down"],
};

/** Why a crit was a crit, as the commentator would put it. */
const CRIT_LINES: Record<string, string> = {
  "they walked into it": "caught walking right into it",
  "they're rocked": "still wobbly from earlier",
  "from mount": "raining down from mount",
  "pinned against the cage": "nowhere to go against the cage",
  "a counter off the slip": "making them pay for the miss",
  "head movement leaves the body open": "so busy slipping that the body was wide open",
};

export function describeEvent(state: GameState, e: GameEvent): string | null {
  const s = speaker(state);
  const card = (id: string) => getCard(id).name;
  const other = (id: FighterId): FighterId => (id === 0 ? 1 : 0);
  const cfg = state.config;
  const edge = EDGE[venueOf(cfg.ruleset)];
  switch (e.type) {
    case "turnStart":
      return null;
    case "roundStart": {
      const usual = `🔔 Round ${e.round}! Back to the corners: +${cfg.areaRoundRegen} head, body and legs, +${cfg.roundStamina} stamina, and the wobbles and heavy breathing are shaken off.`;
      // What each corner crew got back on top of that.
      const crews = (e.corner ?? []).map((g, id) => {
        if (!g) return null;
        const got = [g.health && `+${g.health} HP`, g.stamina && `+${g.stamina} stamina`, g.areas && `+${g.areas} head/body/legs`].filter(Boolean);
        const who = [g.coach, g.cutman].filter(Boolean).join(" and ");
        return got.length ? `${who} ${g.coach && g.cutman ? "get" : "gets"} ${s.whom(id as FighterId)} ${got.join(", ")} more.` : null;
      }).filter(Boolean);
      return crews.length ? `${usual} ${crews.join(" ")}` : `${usual} The rest of the damage isn't going anywhere.`;
    }
    case "standUp":
      return `${s.who(e.fighter)} ${s.v(e.fighter, "beats", "beat")} the count and ${s.v(e.fighter, "gets", "get")} back up.`;
    case "areaBroken": {
      const f = e.fighter;
      const lead = e.knockdown
        ? {
            head: `${s.who(f) === "You" ? "YOU'RE DOWN" : `DOWN GOES ${s.who(f).toUpperCase()}`}! That one rattled the brain`,
            body: `${s.who(f)} ${s.v(f, "folds", "fold")} over the body shot and ${s.v(f, "goes", "go")} DOWN`,
            legs: `${s.Whose(f)} leg gives out and ${s.they(f)} ${s.v(f, "goes", "go")} DOWN`,
          }[e.area]
        : {
            head: `That shot rattles ${s.whom(f)}`,
            body: `That one knocks the wind out of ${s.whom(f)}`,
            legs: `${s.Whose(f)} leg is dead`,
          }[e.area];
      const after = {
        head: `every punch lands flush on ${s.them(f)} until the bell`,
        body: `${s.they(f)} can only get the gas back by taking a breather this round`,
        legs: `${s.they(f)}'re a step slower, and lunging is out, until the bell`,
      }[e.area];
      return `${lead} — ${after}.`;
    }
    case "pinned":
      return `${s.Whose(e.fighter)} back is ${edge.on}.`;
    case "move": {
      const verbs: Record<string, [string, string]> = { step: ["steps", "step"], circle: ["circles", "circle"], lunge: ["lunges in", "lunge in"] };
      const [third, second] = verbs[e.card] ?? [`plays ${card(e.card)}`, `play ${card(e.card)}`];
      return `${s.who(e.fighter)} ${s.v(e.fighter, third, second)}.`;
    }
    case "moveBlocked":
      return e.reason === "collision"
        ? `${s.who(e.fighter)} and ${s.whom(other(e.fighter))} go for the same spot and bump off each other.`
        : `${s.Whose(e.fighter)} footwork goes nowhere.`;
    case "rest":
      return `${s.who(e.fighter)} ${s.v(e.fighter, "takes", "take")} a breather (+${e.stamina} stamina).`;
    case "guardSet": {
      const [third, second] = GUARD_LINES[e.guard];
      return `${s.who(e.fighter)} ${s.v(e.fighter, third, second)}.`;
    }
    case "guardDropped":
      // Only worth a line when a hit knocks the hands out of position; the rest is obvious from what happened.
      return e.reason === "hit" ? `The shot knocks ${s.whose(e.fighter)} guard out of position.` : null;
    case "attackWhiff":
      if (e.bit) return `${s.who(other(e.fighter))} ${s.v(other(e.fighter), "bites", "bite")} on ${s.whose(e.fighter)} Feint and ${s.v(other(e.fighter), "drops", "drop")} the guard!`;
      if ((getCard(e.card) as AttackCard).feint) return `${s.who(other(e.fighter))} ${s.v(other(e.fighter), "doesn't", "don't")} bite on the Feint — no guard up to drop.`;
      return e.slipped
        ? `${s.who(other(e.fighter))} ${s.v(other(e.fighter), "slips", "slip")} ${s.whose(e.fighter)} ${card(e.card)} — Head Movement beats head strikes, nothing but air.`
        : `${s.Whose(e.fighter)} ${card(e.card)} misses — ${s.who(other(e.fighter)) === "You" ? "you weren't" : `${s.who(other(e.fighter))} wasn't`} in its path.`;
    case "attackParried": {
      const def = other(e.fighter);
      if (e.mounted) return `${s.who(def)} ${s.v(def, "covers", "cover")} up and ${s.v(def, "blocks", "block")} ${s.whose(e.fighter)} ${card(e.card)} — nothing gets through.`;
      const heavy = e.defense ? getCard(e.defense) : null;
      if (heavy?.kind === "defense" && heavy.heavy) return `${s.who(def)} ${s.v(def, "reads", "read")} ${s.whose(e.fighter)} ${card(e.card)} and ${s.v(def, "answers", "answer")} with a ${heavy.name.toUpperCase()}${e.counter ? ` for ${e.counter}` : ""}!`;
      return `${s.who(def)} ${s.v(def, "sees", "see")} ${s.whose(e.fighter)} ${card(e.card)} coming and ${s.v(def, "COUNTERS", "COUNTER")}${e.counter ? ` for ${e.counter}` : ""}! A guard played the same turn stops it cold.`;
    }
    case "attackBlocked":
      return `${s.who(other(e.fighter))} ${s.v(other(e.fighter), "blocks", "block")} ${s.whose(e.fighter)} ${card(e.card)} with a guard already up${e.damage ? `, but ${e.damage} still gets through` : " — nothing gets through"}.`;
    case "attackLanded": {
      const c = getCard(e.card) as AttackCard;
      const f = e.fighter;
      const passing = e.caughtPassing ? " as they cross the strike" : "";
      const tapsAt = `${s.they(other(f))} tap at 0 stamina`;
      const wear = e.wear ? `, −${e.wear} max stamina for the fight` : "";
      if (c.target === "sub") return `${s.who(f)} ${s.v(f, "locks", "lock")} in the ${c.name} — ${s.who(other(f))} ${s.v(other(f), "is", "are")} fading (${e.damage ? `−${e.damage} health, ` : ""}drained ${e.staminaDamage}; ${tapsAt}).`;
      if (c.submits) return `${s.who(f)} ${s.v(f, "rolls", "roll")} under with the ${c.name} and ${s.v(f, "comes", "come")} up on a heel hook — ${s.who(other(f))} ${s.v(other(f), "is", "are")} fading (drained ${e.staminaDamage}; ${tapsAt}).`;
      if (!e.damage) return `${s.who(f)} ${s.v(f, "lands", "land")} the ${c.name}.`;
      if (baseId(e.card) === "suplex") return `${s.who(f)} ${s.v(f, "hoists", "hoist")} ${s.whom(other(f))} up and ${s.v(f, "arches", "arch")} back — SUPLEX! (${e.damage})`;
      if (e.crit) {
        const why = e.critWhy === "pinned against the cage" ? `nowhere to go ${edge.on}` : CRIT_LINES[e.critWhy ?? "they walked into it"] ?? e.critWhy;
        return `${s.who(f)} ${s.v(f, "CRACKS", "CRACK")} ${s.whom(other(f))} with ${a(c.name)}${passing} — ${why}! (${e.damage})${wear}`;
      }
      return `${s.who(f)} ${s.v(f, "lands", "land")} ${a(c.name)}${passing} (${e.damage})${wear}.`;
    }
    case "liverShot":
      return `Right on the LIVER! ${s.Whose(e.fighter)} ${card(e.card)} folds ${s.whom(other(e.fighter))} in half.`;
    case "leap":
      return `${s.who(e.fighter)} ${s.v(e.fighter, "flies", "fly")} in behind the ${card(e.card)}.`;
    case "knockback":
      return e.to ? `${s.who(e.fighter)} ${s.v(e.fighter, "is", "are")} pushed back.` : `${s.who(e.fighter)} ${s.v(e.fighter, "is", "are")} driven ${edge.into}.`;
    case "attackCancelled":
      return e.reason === "stunned"
        ? e.by
          ? `${s.Whose(e.fighter)} ${card(e.card)}${e.speed !== undefined ? ` (speed ${e.speed})` : ""} never gets off — ${s.whose(other(e.fighter))} ${card(e.by.card)} (speed ${e.by.speed}) is faster, lands first and stuns it.`
          : `${s.Whose(e.fighter)} ${card(e.card)} never gets off — beaten to the punch by a faster clean hit.`
        : e.reason === "knocked down"
          ? null
          : e.reason === "they're down"
            ? `${s.who(e.fighter)} ${s.v(e.fighter, "holds", "hold")} back the ${card(e.card)} — ${s.who(other(e.fighter))} ${s.v(other(e.fighter), "is", "are")} already down.`
          : `${s.Whose(e.fighter)} ${card(e.card)} never gets off.`;
    case "perkProc":
      return e.perk === "cage_grabber"
        ? `${s.who(e.fighter)} ${s.v(e.fighter, "grabs", "grab")} a handful of ${edge.label === "CAGED" ? "fence" : edge.label === "ROPES" ? "rope" : "singlet"} and ${s.v(e.fighter, "stuffs", "stuff")} the takedown! The referee didn't see a thing.`
        : e.perk === "nut_shot"
          ? `That kick landed LOW! ${s.who(other(e.fighter))} ${s.v(other(e.fighter), "doubles", "double")} over — a stun, and it takes the wind out of ${s.them(other(e.fighter))}.`
          : `${s.who(e.fighter)} ${s.v(e.fighter, "fingers", "finger")} ${s.whom(other(e.fighter))} in the eye with the Jab — that's a stun!`;
    case "getupBlocked":
      return `${s.who(e.fighter)} ${s.v(e.fighter, "tries", "try")} to scramble up but ${s.v(e.fighter, "gets", "get")} pinned back down by ${s.whose(other(e.fighter))} guard${e.timed ? ` — played the same turn, so it costs ${s.them(e.fighter)} stamina too` : ""}.`;
    case "passBlocked":
      return `${s.who(e.fighter)} ${s.v(e.fighter, "works", "work")} for a pass, but ${s.whom(other(e.fighter))} ${s.v(other(e.fighter), "shuts", "shut")} it down with a guard${e.timed ? ` played the same turn, and it costs ${s.them(e.fighter)} stamina too` : ""}.`;
    case "positionChange": {
      const t = e.top;
      const b = other(t);
      switch (e.reason) {
        case "pass":
          return state.phase === "clinch"
            ? `${s.who(t)} ${s.v(t, "spins", "spin")} it around — now ${s.whose(b)} back is ${edge.on}!`
            : `${s.who(t)} ${s.v(t, "sweeps", "sweep")} and ${s.v(t, "comes", "come")} up on top!`;
        case "mount":
          return `${s.who(t)} ${s.v(t, "slides", "slide")} into full MOUNT. Look out below.`;
        case "crucifix":
          return `${s.who(t)} ${s.v(t, "traps", "trap")} an arm — the CRUCIFIX! ${s.who(b)} can't block a thing.`;
        case "crucifixEscape":
          return `${s.who(b)} ${s.v(b, "frees", "free")} the arm, but ${s.v(b, "is", "are")} still mounted.`;
        case "escape":
          return `${s.who(b)} ${s.v(b, "shrimps", "shrimp")} out from under the mount — back to guard.`;
        case "clinch":
          return `${s.who(t)} ${s.v(t, "ties", "tie")} ${s.whom(b)} up and ${s.v(t, "marches", "march")} ${s.them(b)} back ${edge.to}.`;
        case "knockdown":
          return `${s.who(t)} ${s.v(t, "pounces", "pounce")} before ${s.whom(b)} can get up — full MOUNT!`;
        case "knockdownGuarded":
          return `${s.who(t)} ${s.v(t, "follows", "follow")} ${s.whom(b)} to the canvas, but ${s.who(b) === "You" ? "your" : "the"} guard keeps ${s.them(t)} out of mount.`;
        case "takedown":
          return `${s.who(t)} ${s.v(t, "shoots", "shoot")} and ${s.v(t, "takes", "take")} ${s.whom(b)} down!`;
        case "trip":
          return `${s.who(t)} ${s.v(t, "trips", "trip")} ${s.whom(b)} to the canvas and ${s.v(t, "lands", "land")} on top!`;
        default:
          return `${s.who(t)} ${s.v(t, "is", "are")} on top.`;
      }
    }
    case "stalemate":
      return {
        takedown: "Both land a takedown at the same time and bang heads — two at once cancel out, nobody goes down.",
        submission: `Both lock one in at once — a grinding struggle: the drains cancel out, both lose ${e.stamina ?? 0} stamina, and nobody taps.`,
        position: "A mad scramble in opposite directions — nothing changes.",
      }[e.what];
    case "phaseChange":
      // Going down, into the clinch, or into a new round has its own line; only coming back up needs one.
      if (e.phase !== "standing") return null;
      return e.reason === "getup" ? "Back on the feet!" : e.reason === "break" ? "They break apart — back to striking range." : null;
    case "pinCount":
      return e.count >= PIN_COUNT
        ? null
        : `The referee drops to the mat: ${Array.from({ length: e.count }, (_, i) => `${i + 1}…`).join(" ")} ${s.who(other(e.fighter))} ${s.v(other(e.fighter), "has", "have")} ${PIN_COUNT - e.count} turn${PIN_COUNT - e.count > 1 ? "s" : ""} to get out from under ${s.whom(e.fighter)}.`;
    case "neutralCorner":
      return `The referee waves ${s.whom(e.fighter)} off to a neutral corner and starts the count over ${s.whom(other(e.fighter))}: one… two… three…`;
    case "gameOver": {
      if (e.winner === "draw") return `The scorecards are in… it's a ${(e.decision?.verdict ?? "draw").toUpperCase()}${e.decision?.verdict.endsWith("draw") ? "" : " DRAW"}.`;
      const w = e.winner;
      if (e.countedOut) return `…eight… nine… TEN! ${s.who(other(w))} can't beat the count. ${s.who(w)} ${s.v(w, "wins", "win")} by KNOCKOUT!`;
      if (e.reason === "KO") return `IT'S ALL OVER! ${s.Whose(other(w))} health hits 0. ${s.who(w)} ${s.v(w, "wins", "win")} by KNOCKOUT!`;
      if (e.reason === "pin") return `${Array.from({ length: PIN_COUNT }, (_, i) => `${i + 1}…`).join(" ")} THE REFEREE SLAPS THE MAT! ${s.who(w)} ${s.v(w, "wins", "win")} by PIN!`;
      if (e.reason === "submission") {
        const sub = finishingSub(state.log, w);
        return `THE TAP! The ${sub ? card(sub) : "submission"} drains ${s.whom(other(w))} to 0 stamina. ${s.who(w)} ${s.v(w, "wins", "win")} by SUBMISSION!`;
      }
      return `The judges' scorecards are in: ${s.who(w)} ${s.v(w, "takes", "take")} the ${e.decision ? `${e.decision.verdict.toUpperCase()} ` : ""}DECISION.`;
    }
  }
}

/** The submission that finished the fight: the winner's last clean sub in the log. */
function finishingSub(log: GameEvent[], winner: FighterId): string | null {
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (e.type !== "attackLanded" || e.fighter !== winner) continue;
    const c = getCard(e.card) as AttackCard;
    if (c.target === "sub" || c.submits) return e.card;
  }
  return null;
}

/** Who an event is about, for its colour in the log (the corner that did it). */
function actor(e: GameEvent): FighterId | null {
  if (e.type === "positionChange") return e.reason === "escape" ? (e.top === 0 ? 1 : 0) : e.top;
  if (e.type === "areaBroken") return e.fighter === 0 ? 1 : 0;
  if (e.type === "attackParried") return e.fighter === 0 ? 1 : 0;
  if (e.type === "gameOver") return e.winner === "draw" ? null : e.winner;
  return "fighter" in e && (e.fighter === 0 || e.fighter === 1) ? e.fighter : null;
}

/** A marker for the lines worth spotting at a glance: big hits, knockdowns, position changes. */
function mark(e: GameEvent): { icon: IconName; cls: string } | null {
  switch (e.type) {
    case "attackLanded": {
      const c = getCard(e.card) as AttackCard;
      return { icon: cardIcon(c), cls: e.crit ? "crit" : "hit" };
    }
    case "attackParried":
    case "attackBlocked":
      return { icon: "shield", cls: "guard" };
    case "areaBroken":
      return e.knockdown ? { icon: "takedown", cls: "down" } : null;
    case "positionChange":
      return { icon: e.reason === "clinch" ? "clinch" : "takedown", cls: "position" };
    case "gameOver":
      return { icon: "belt", cls: "over" };
    default:
      return null;
  }
}

/** The fight's turns from the log, oldest first: each one's number and what happened in it. */
function turns(log: GameEvent[]): { turn: number; events: GameEvent[] }[] {
  const out: { turn: number; events: GameEvent[] }[] = [];
  for (const e of log) {
    if (e.type === "turnStart") out.push({ turn: e.turn, events: [] });
    else out[out.length - 1]?.events.push(e);
  }
  return out;
}

function Lines({ state, events }: { state: GameState; events: GameEvent[] }) {
  return (
    <>
      {events.map((e, i) => {
        const text = describeEvent(state, e);
        if (!text) return null;
        const who = actor(e);
        const m = mark(e);
        return (
          <p key={i} className={`log-line ${who !== null ? `f${who}` : ""} ${m?.cls ?? ""}`}>
            {m && <Icon name={m.icon} size={12} className="log-icon" />}
            {text}
          </p>
        );
      })}
    </>
  );
}

/** How many turns back the log keeps, under the last one. */
const HISTORY = 8;

export function EventLog({ state, events, note }: { state: GameState; events: GameEvent[]; note?: string | null }) {
  const hasLines = events.some((e) => describeEvent(state, e));
  // The turns before the last one: the last is `events` (it can be held back while the replay plays), these are settled.
  const all = turns(state.log);
  const lastTurn = events.find((e): e is Extract<GameEvent, { type: "turnStart" }> => e.type === "turnStart")?.turn;
  const earlier = all.filter((t) => lastTurn === undefined || t.turn < lastTurn).slice(-HISTORY).reverse();
  return (
    <div className="log" data-tut="log">
      <h3>Last turn</h3>
      {note && <p className="log-note"><span className="turn-note-tag">Coach</span> {note}</p>}
      {!hasLines ? <p className="muted">Nothing yet — make your first commit.</p> : <Lines state={state} events={events} />}
      {earlier.length > 0 && (
        <div className="log-history">
          {earlier.map((t) => (
            <div key={t.turn} className="log-turn">
              <h4>Turn {t.turn + 1}</h4>
              <Lines state={state} events={t.events} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const TALLY: { label: string; value: (s: FighterStats) => number; show?: (n: number) => string }[] = [
  { label: "Strikes", value: (s) => s.strikesLanded },
  { label: "Damage", value: (s) => s.damage },
  { label: "Takedowns", value: (s) => s.takedownsLanded },
  { label: "Knockdowns", value: (s) => s.knockdowns },
  { label: "Control", value: (s) => s.control, show: formatClock },
];

/**
 * The fight so far, desktop only: the main numbers side by side as a tug-of-war bar, and each finished round as a
 * by-the-book judge would score it.
 */
export function FightTally({ state, playerId }: { state: GameState; playerId: FighterId }) {
  const stats = computeStats(state);
  const other: FighterId = playerId === 0 ? 1 : 0;
  const [whole, ...rounds] = stats;
  const current = roundOf(state.config, state.turn);
  const done = state.winner !== null ? rounds : rounds.slice(0, current - 1);
  return (
    <div className="tally" data-tut="tally">
      <h3>The fight so far</h3>
      {TALLY.map(({ label, value, show }) => {
        const a = value(whole[playerId]);
        const b = value(whole[other]);
        const share = a + b ? (100 * a) / (a + b) : 50;
        return (
          <div key={label} className="tally-row">
            <span className="tally-num">{show ? show(a) : a}</span>
            <div className="tally-mid">
              <span className="tally-label">{label}</span>
              <div className={`tally-bar ${a + b ? "" : "empty"}`}>
                <div className={`f${playerId}`} style={{ width: `${share}%` }} />
                <div className={`f${other}`} style={{ width: `${100 - share}%` }} />
              </div>
            </div>
            <span className="tally-num">{show ? show(b) : b}</span>
          </div>
        );
      })}
      {state.config.rounds > 1 && done.length > 0 && (
        <div className="tally-rounds" title="How a by-the-book judge would score each finished round. The real judges can see it differently.">
          {done.map((r, i) => {
            const [a, b] = scoreRound(r, "mamato");
            const mine = playerId === 0 ? [a, b] : [b, a];
            const won = mine[0] > mine[1] ? playerId : mine[1] > mine[0] ? other : null;
            return (
              <span key={i} className={`tally-round ${won !== null ? `f${won}` : ""}`}>
                <span className="muted">R{i + 1}</span> {mine[0]}-{mine[1]}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
