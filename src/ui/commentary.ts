// The broadcast booth: two commentators calling the big moments of each turn. The play-by-play man says what just
// happened; his colour man tells you what it means. Quiet turns get nothing: they only speak up when it matters.

import { baseId, getCard, scoreRound } from "../engine";
import type { AttackCard, FighterId, GameEvent, GameState } from "../engine";
import type { FaceLook } from "../sprites/face";
import { computeStats } from "./stats";
import { venueOf } from "./venue";

export interface Commentator {
  name: string;
  look: FaceLook;
}

/**
 * Who's on the call. In the arena it's the two at the front of the desk by the cage (see arena.ts): the play-by-play
 * man and the big fella on colour. The school gym's mat gets a pair of old wrestlers in the bleachers.
 */
export const BOOTHS: Record<"arena" | "gym", [Commentator, Commentator]> = {
  arena: [
    { name: "Jon Anvil", look: { skin: "pale", hair: "bald", hairColor: "brown", tattoo: "none" } },
    { name: "Big Dan Cormack", look: { skin: "dark", hair: "bald", hairColor: "black", tattoo: "none" } },
  ],
  gym: [
    { name: "Dan Gabel", look: { skin: "light", hair: "buzz", hairColor: "grey", tattoo: "none", facialHair: "moustache" } },
    { name: "Kurt Angler", look: { skin: "olive", hair: "bald", hairColor: "black", tattoo: "none", facialHair: "stubble" } },
  ],
};

export const boothFor = (state: GameState) => BOOTHS[venueOf(state.config.ruleset) === "mat" ? "gym" : "arena"];

/** One line from the booth: `who` is 0 for play-by-play, 1 for colour. */
export interface Call {
  who: 0 | 1;
  text: string;
}

/** Small deterministic hash → [0,1), so a turn always gets the same lines. */
function roll(seed: string): number {
  let h = 2166136261;
  for (let k = 0; k < seed.length; k++) h = Math.imul(h ^ seed.charCodeAt(k), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

const pick = <T,>(lines: T[], seed: string): T => lines[Math.floor(roll(seed) * lines.length)];

/** A pair of lines: the call, then the colour on it. */
type Exchange = [string, string];

/**
 * What the booth says about this turn, if anything: the biggest moment in it, as a call and a reaction. `null` for a
 * turn with nothing worth shouting about.
 */
export function commentary(state: GameState, events: GameEvent[]): Call[] | null {
  if (!events.length) return null;
  const seed = `${state.turn}/${state.log.length}`;
  const other = (id: FighterId): FighterId => (id === 0 ? 1 : 0);
  // On the call it's surnames, the way a broadcast does it. A quick fight's "You" is a corner to them.
  const name = (id: FighterId) => {
    const full = state.fighters[id].name;
    if (full === "You") return id === 0 ? "Blue corner" : "Red corner";
    return full.trim().split(/\s+/).pop()!;
  };
  const NAME = (id: FighterId) => name(id).toUpperCase();
  const venue = venueOf(state.config.ruleset);
  const boxing = state.config.ruleset === "boxing";
  const say = (x: Exchange | null): Call[] | null => (x ? [{ who: 0, text: x[0] }, { who: 1, text: x[1] }] : null);
  const find = <K extends GameEvent["type"]>(type: K, ok: (e: Extract<GameEvent, { type: K }>) => boolean = () => true) =>
    events.find((e): e is Extract<GameEvent, { type: K }> => e.type === type && ok(e as Extract<GameEvent, { type: K }>));

  // The finish.
  const over = find("gameOver");
  if (over) {
    if (over.winner === "draw") return null;
    const w = over.winner;
    const l = other(w);
    if (over.countedOut) return say([`…NINE… TEN! IT'S OVER!`, pick([`${name(l)} couldn't beat the count! What a shot from ${name(w)}!`, `${name(l)} is still down there! ${name(w)} has done it!`], seed)]);
    if (over.reason === "KO") {
      const last = [...events].reverse().find((e): e is Extract<GameEvent, { type: "attackLanded" }> => e.type === "attackLanded" && e.fighter === w);
      const shot = last ? getCard(last.card).name : null;
      return say([
        pick([`IT'S ALL OVER! ${NAME(w)} PUTS HIM AWAY!`, `GOOD NIGHT! ${NAME(w)} WINS IT!`, `AND THAT'S IT! ${NAME(w)} BY KNOCKOUT!`], seed),
        pick([shot ? `That ${shot} turned the lights out!` : "The lights are out!", `${name(l)} didn't even see it coming!`, "Oh my god! Are you kidding me?!"], seed + "c"),
      ]);
    }
    if (over.reason === "submission") {
      const sub = finishingSub(state.log, w);
      const subName = sub ? getCard(sub).name : "submission";
      return say([
        pick([`HE TAPS! ${NAME(w)} GETS THE ${subName.toUpperCase()}!`, `THE TAP! IT'S OVER! ${NAME(w)} WINS!`], seed),
        pick([`That ${subName} was DEEP! Nowhere to go!`, `Once that ${subName} was locked in, it was over.`, `${name(l)} had no choice. Smart tap.`], seed + "c"),
      ]);
    }
    if (over.reason === "pin") return say([`THE REFEREE SLAPS THE MAT! ${NAME(w)} GETS THE FALL!`, `${name(l)} was flat on his back! Total domination!`]);
    // A decision is the announcer's to read out: the booth doesn't spoil it.
    return null;
  }

  // A knockdown.
  const down = find("areaBroken", (e) => e.knockdown);
  if (down) {
    const f = down.fighter;
    return say([
      boxing ? pick([`DOWN GOES ${NAME(f)}! DOWN GOES ${NAME(f)}!`, `${NAME(f)} IS DOWN!`], seed) : pick([`DOWN GOES ${NAME(f)}!`, `${NAME(f)} IS DOWN!`, `${NAME(other(f))} DROPS HIM!`], seed),
      down.area === "head"
        ? pick([`He's HURT! ${name(f)} is in big trouble!`, `${name(f)} is hurt! Can he survive this?`, "That rattled his brain! This could be it!"], seed + "c")
        : down.area === "body"
          ? pick(["To the BODY! He folded right in half!", "That body shot took everything out of him!"], seed + "c")
          : pick(["His leg just gave out on him!", "He can't stand on that leg!"], seed + "c"),
    ]);
  }

  // A submission locked in.
  const sub = find("attackLanded", (e) => {
    const c = getCard(e.card) as AttackCard;
    return c.target === "sub" || !!c.submits;
  });
  if (sub) {
    const c = getCard(sub.card) as AttackCard;
    const victim = state.fighters[other(sub.fighter)];
    const fading = victim.stamina <= victim.maxStamina * 0.35;
    return say([
      pick([`${name(sub.fighter)} locks in the ${c.name}!`, `${name(sub.fighter)} goes for the ${c.name}!`, `${c.name.toUpperCase()}! ${name(sub.fighter)} has it!`], seed),
      fading
        ? pick([`DEEP ${c.name}! ${name(victim.id)} is fading!`, `That's DEEP! He's gotta tap!`, `${name(victim.id)} is running out of time!`], seed + "c")
        : pick([`${name(victim.id)} has to fight the hands here!`, `It's tight! He needs to get out of there!`, "Look at the squeeze on that!"], seed + "c"),
    ]);
  }

  // Rocked, winded or hobbled without going down.
  const broke = find("areaBroken");
  if (broke) {
    const f = broke.fighter;
    return say(
      {
        head: [pick([`${name(other(f))} ROCKS HIM!`, `${name(f)} is WOBBLED!`], seed), pick([`He's hurt! ${name(f)} is hurt!`, "His legs are gone! He's on Bambi legs!", "He's out on his feet!"], seed + "c")],
        body: [pick([`Right to the body! ${name(f)} is winded!`, `${name(other(f))} digs to the body!`], seed), pick(["He's gassed! You can see it in his face!", "That's a liver shot, folks.", "That one took his breath away."], seed + "c")],
        legs: [pick([`${name(f)}'s leg is DEAD!`, `${name(other(f))} chops the leg out!`], seed), pick(["He's limping! He can't plant on it!", "Those leg kicks add up!"], seed + "c")],
      }[broke.area] as Exchange,
    );
  }

  // A heavy counter, read and answered.
  const read = find("attackParried", (e) => {
    const d = e.defense ? getCard(e.defense) : null;
    return !e.mounted && d?.kind === "defense" && !!d.heavy;
  });
  if (read) {
    const def = other(read.fighter);
    return say([`${name(def)} reads it! ${getCard(read.defense!).name.toUpperCase()}!`, pick(["Ooh, the timing on that!", "He saw that coming a mile away!", "That's fight IQ right there."], seed)]);
  }

  // A suplex.
  const suplex = find("attackLanded", (e) => baseId(e.card) === "suplex" && e.damage > 0);
  if (suplex) return say([`SUPLEX! ${name(suplex.fighter)} launches him!`, pick(["Welcome to Suplex City!", "He went for a ride on that one!"], seed)]);

  // The dirty stuff.
  const perk = find("perkProc");
  if (perk) {
    const f = perk.fighter;
    return say(
      {
        cage_grabber: [`${name(f)} stuffs the takedown…`, venue === "cage" ? "He grabbed the fence! The ref missed it!" : venue === "ring" ? "He was holding the ropes! Come on, ref!" : "He grabbed the singlet! Come on, ref!"],
        eye_pokes: [`${name(other(f))} is holding his eye!`, "That was a finger in the eye! Again!"],
        nut_shot: ["Ooh, that one strayed LOW!", "Every man watching just felt that."],
      }[perk.perk] as Exchange,
    );
  }

  // A change of position.
  const pos = find("positionChange");
  if (pos) {
    const t = pos.top;
    const b = other(t);
    const x: Exchange | null =
      pos.reason === "mount"
        ? [`${name(t)} takes the MOUNT!`, pick(["Worst place in the world to be.", `${name(b)} has to get out of there NOW.`], seed)]
        : pos.reason === "crucifix"
          ? [`CRUCIFIX! ${name(t)} has an arm trapped!`, "He can't defend himself! The ref is taking a close look!"]
          : pos.reason === "knockdown"
            ? [`${name(t)} pounces! Full mount!`, "He's not letting him back up!"]
            : pos.reason === "takedown"
              ? [pick([`${name(t)} shoots… and gets it!`, `${name(t)} takes him DOWN!`], seed), pick(["Beautiful double leg!", "Great timing on the shot.", `${name(b)} is gonna have to work from his back now.`], seed + "c")]
              : pos.reason === "trip"
                ? [`${name(t)} trips him up!`, "Slick footwork. He never saw it."]
                : pos.reason === "pass" && state.phase === "ground"
                  ? [`${name(t)} SWEEPS! He's on top now!`, "What a reversal!"]
                  : pos.reason === "escape"
                    ? [`${name(b)} escapes the mount!`, "Great hip escape! That's fundamentals."]
                    : pos.reason === "clinch" && roll(seed + "cl") < 0.4
                      ? [`${name(t)} ties him up ${venue === "cage" ? "against the fence" : venue === "ring" ? "on the ropes" : ""}.`.replace(" .", "."), "Smart. Slow it down, make him carry your weight."]
                      : null;
    if (x) return say(x);
  }

  // Two takedowns at once.
  const clash = find("stalemate", (e) => e.what === "takedown");
  if (clash) return say(["They BOTH shoot! Heads collide!", "Ouch. That's gonna leave a mark on both of them."]);

  // A big crit: a strike that really landed (a crit Jab for 3 isn't a moment).
  const crit = find("attackLanded", (e) => {
    const c = getCard(e.card) as AttackCard;
    return e.crit && e.damage >= 6 && (c.target === "head" || c.target === "body" || c.target === "legs");
  });
  if (crit) {
    const c = getCard(crit.card) as AttackCard;
    const f = crit.fighter;
    if (state.phase === "ground") return say([`${name(f)} rains it down from the top!`, pick(["Big shots! He has to cover up!", "This is getting ugly."], seed)]);
    const where = { head: "Right on the button!", body: "Right in the gut!", legs: "Chopped him right down!" }[c.target as "head" | "body" | "legs"];
    return say([
      pick([`${name(f)} CRACKS him with the ${c.name}!`, `Huge ${c.name} from ${name(f)}!`, `${c.name.toUpperCase()}! ${where}`], seed),
      pick(["Clean! He walked right into it!", "Oh! He felt that one!", "That's the shot he's been looking for!"], seed + "c"),
    ]);
  }

  // The bell: who took the round.
  const bell = find("roundStart");
  if (bell && bell.round > 1) {
    const rounds = computeStats(state).slice(1);
    const r = rounds[bell.round - 2];
    if (r) {
      const [a, b] = scoreRound(r, "mamato");
      const lead: FighterId | null = a > b ? 0 : b > a ? 1 : null;
      return say([
        `That's the end of round ${bell.round - 1}.`,
        lead === null ? "Hard round to score. Could go either way." : pick([`I gave that one to ${name(lead)}.`, `${name(lead)} took that round for me.`, `${name(other(lead))} needs a big round ${bell.round}.`], seed),
      ]);
    }
  }

  // Someone fading late: only now and then, so it doesn't nag.
  const hit = find("attackLanded", (e) => e.damage > 0);
  if (hit) {
    const v = state.fighters[other(hit.fighter)];
    if (v.health > 0 && v.health <= v.maxHealth * 0.25 && roll(seed + "h") < 0.5) {
      return say([`Another one from ${name(hit.fighter)}!`, pick([`${name(v.id)} is in serious trouble here.`, "The ref has to be watching this closely.", "He's running on fumes."], seed)]);
    }
  }
  return null;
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
