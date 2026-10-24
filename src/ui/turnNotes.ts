// Coach's note: after each turn, one line on *why* the thing that mattered most to you happened, and what to do about
// it. The fight log says what happened; this says why. Read from the turn's events, from the player's side.

import { DEFENSES, getCard, guardFor } from "../engine";
import type { AttackCard, DefenseCard, FighterId, GameEvent, GameState } from "../engine";
import { EDGE, venueOf } from "./venue";

const TIPS_KEY = "mma-cards:coach-tips";

export function tipsOn(): boolean {
  try {
    return localStorage.getItem(TIPS_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setTipsOn(on: boolean) {
  try {
    localStorage.setItem(TIPS_KEY, on ? "1" : "0");
  } catch {
    // private mode etc. — the toggle still works for this visit
  }
}

const BOOTH_KEY = "mma-cards:commentary";

/** Whether the commentators call the fights (on unless turned off). */
export function boothOn(): boolean {
  try {
    return localStorage.getItem(BOOTH_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setBoothOn(on: boolean) {
  try {
    localStorage.setItem(BOOTH_KEY, on ? "1" : "0");
  } catch {
    // private mode etc. — the toggle still works for this visit
  }
}

/** The defense card that stops an attack, in the attack's phase ("High Guard", "Sprawl", "Defend Trip"…). */
function stopper(card: AttackCard): string {
  const guard = guardFor(card);
  return DEFENSES.find((d) => d.phase === card.phase && d.guard === guard)?.name ?? "the right guard";
}

const AREA_DEBUFF = {
  head: "you're rocked: every punch that lands on you crits until the bell. Guard up or keep away.",
  body: "you're winded: no stamina back at the end of turns this round, only from Rest.",
  legs: "you're hobbled: your attacks are 1 slower and you can't Lunge until the bell.",
};

export function turnNote(state: GameState, events: GameEvent[], me: FighterId): string | null {
  const opp: FighterId = me === 0 ? 1 : 0;
  const card = (id: string) => getCard(id) as AttackCard;
  const they = state.fighters[opp].name;
  const find = <T extends GameEvent["type"]>(type: T, test: (e: Extract<GameEvent, { type: T }>) => boolean = () => true) =>
    events.find((e): e is Extract<GameEvent, { type: T }> => e.type === type && test(e as Extract<GameEvent, { type: T }>));
  // Lost the fight: say what finished it, and what led to it.
  const over = find("gameOver");
  if (over) {
    if (over.winner !== opp) return null;
    const slow = find("attackCancelled", (e) => e.fighter === me && e.reason === "stunned" && !!e.by);
    const why = slow?.by
      ? ` Your ${card(slow.card).name} (speed ${slow.speed}) never went off: their ${card(slow.by.card).name} (speed ${slow.by.speed}) was faster, landed first and stunned it.`
      : "";
    if (over.reason === "submission") {
      const sub = find("attackLanded", (e) => e.fighter === opp && (card(e.card).target === "sub" || !!card(e.card).submits));
      const name = sub ? card(sub.card).name : "submission";
      return `Their ${name} drained your stamina to 0, and a submission taps you at 0.${why} Keep your stamina up near the end of a round, or play ${sub ? stopper(card(sub.card)) : "Sub Block"} when they're hunting a sub.`;
    }
    if (over.reason === "KO" && !over.countedOut) return `Your health hit 0.${why}`;
    return null;
  }

  // Knocked down: what to do about it comes first.
  if (state.fighters[me].downed && state.config.ruleset === "boxing")
    return `You're down. Stand Up costs ${state.config.standUpStamina} stamina: stay down this turn and the referee counts you out.`;
  if (state.fighters[me].downed)
    return "You're down. Stand Up costs 2 stamina. Stay down and their next punch takes you to the mat in mount, unless your guard's up.";

  // Taken somewhere you didn't want to go.
  const moved = find("positionChange", (e) => e.top === opp && ["takedown", "trip", "clinch"].includes(e.reason));
  if (moved) {
    const how = { takedown: ["took you down", "Sprawl"], trip: ["tripped you", "Defend Trip"], clinch: ["tied you up", "Sprawl"] }[moved.reason as "takedown" | "trip" | "clinch"];
    return `${they} ${how[0]}. ${how[1]} stops that, and played the same turn it counters them too. Moving away also makes it miss.`;
  }

  // Folded by a body crit.
  const liver = find("liverShot", (e) => e.fighter === opp);
  if (liver) return `Their ${card(liver.card).name} crit to the body and found the liver: your body went to 0 and you folded. Body Guard covers it.`;

  // Hit hard for a reason you could have avoided.
  const crit = find("attackLanded", (e) => e.fighter === opp && e.crit);
  if (crit) {
    const name = card(crit.card).name;
    switch (crit.critWhy) {
      case "they walked into it":
        return crit.caughtPassing
          ? `You crossed their ${name} moving against its sweep, so it caught you as a crit. Move the way the arrow sweeps to get out of a wide strike.`
          : `You moved into their ${name}, so it landed as a crit (×1.5). Moving into range while they attack is costly: defend instead, or step away.`;
      case "they're rocked":
        return `Your head's gone this round, so their ${name} crit. Every punch does until the bell: High Guard or keep your distance.`;
      case "from mount":
        return "Ground and pound from mount crits. Pass escapes back to guard; Block covers the strikes.";
      case "pinned against the cage":
        return `You're pinned ${EDGE[venueOf(state.config.ruleset)].on}, so their ${name} crit. Clinch Pass turns them around; Break Away gets you out.`;
      case "a counter off the slip":
        return `They slipped your strike last turn, so their ${name} crit. A slip sets up a crit on the next turn.`;
      case "head movement leaves the body open":
        return `Head Movement only beats head strikes: their ${name} went elsewhere and crit. Use it against punchers.`;
    }
  }

  // Your attack came to nothing.
  const stunned = find("attackCancelled", (e) => e.fighter === me && e.reason === "stunned");
  if (stunned) {
    const beat = events.slice(0, events.indexOf(stunned)).reverse().find((e) => e.type === "attackLanded" && e.fighter === opp);
    const theirs = beat?.type === "attackLanded" ? card(beat.card) : null;
    const mine = card(stunned.card);
    if (find("perkProc", (e) => e.fighter === opp && e.perk === "nut_shot")) return `Their Nut Shot kick landed low: you doubled over, winded for the round (no free stamina back), lost 6 stamina and your slower ${mine.name}. It's a 25% chance on every clean kick.`;
    if (find("perkProc", (e) => e.fighter === opp && e.perk === "eye_pokes")) return `Their Eye Pokes Jab caught you in the eye and cancelled your slower ${mine.name}. It's a 25% chance on every clean Jab.`;
    const by = stunned.by ? card(stunned.by.card) : theirs;
    return by
      ? `Their ${by.name} (speed ${stunned.by?.speed ?? by.speed}) landed before your ${mine.name} (speed ${stunned.speed ?? mine.speed}) and cancelled it. When both attack, the faster clean hit wins.`
      : `Your ${mine.name} was beaten to the punch: the faster clean hit cancels slower attacks.`;
  }
  const countered = find("attackParried", (e) => e.fighter === me && !e.mounted);
  if (countered) {
    const c = card(countered.card);
    const hurt = countered.counter ? `you took ${countered.counter}` : "it drained you";
    const next = ["head", "body", "legs"].includes(c.target) ? "Hit an area they aren't guarding." : "Save it for when their guard is on something else.";
    return `${they} played ${countered.defense ? getCard(countered.defense).name : stopper(c)} this very turn, so your ${c.name} was countered: no damage, and ${hurt}. ${next}`;
  }
  const whiff = find("attackWhiff", (e) => e.fighter === me);
  if (whiff) {
    const c = card(whiff.card);
    if (whiff.slipped) return `They slipped your ${c.name} with Head Movement. It beats head strikes only: go to the body or legs, which crit them.`;
    const cost = c.whiffStamina ? ` Missing cost ${c.whiffStamina} extra stamina.` : "";
    return find("move", (e) => e.fighter === opp)
      ? `Your ${c.name} missed: they moved out of its path.${cost}${c.width === 1 ? " Straight shots cover one hex; wide ones (hooks, kicks) are harder to escape." : ""}`
      : `Your ${c.name} missed: they weren't in its path.${cost} Check the arc on the board before you commit.`;
  }
  if (find("perkProc", (e) => e.fighter === opp && e.perk === "cage_grabber"))
    return `They grabbed the fence and stuffed your takedown (Cage Grabber: 40% with their back on the cage). Shoot in open space instead.`;
  const blocked = find("attackBlocked", (e) => e.fighter === me);
  if (blocked) {
    const c = card(blocked.card);
    return `Their ${stopper(c)} was already up, so your ${c.name} was blocked for half damage. A guard covers one area: aim somewhere else.`;
  }

  // A body part gone.
  const broken = find("areaBroken", (e) => e.fighter === me);
  if (broken) return `Your ${broken.area} hit 0: ${AREA_DEBUFF[broken.area]}`;

  // Body shots wearing you down.
  const worn = find("attackLanded", (e) => e.fighter === opp && !!e.wear);
  if (worn) return `Their ${card(worn.card).name} to the body took ${worn.wear} off your max stamina for the rest of the fight (${state.fighters[me].bodyWear ?? worn.wear} gone so far). Body Guard stops body shots.`;

  // You defended, but could have done better.
  if (find("perkProc", (e) => e.fighter === me && e.perk === "cage_grabber")) return `Cage Grabber: a hand on the fence stuffed their takedown.`;
  const iBlocked = find("attackBlocked", (e) => e.fighter === opp);
  if (iBlocked)
    return `Your guard was already up, so it only blocked (half damage). Played the same turn as their strike, it counters instead: no damage, and they get hurt.`;

  // Things that went right, so you know to do them again.
  const iCountered = find("attackParried", (e) => e.fighter === opp && !e.mounted);
  const heavy = iCountered?.defense ? (getCard(iCountered.defense) as DefenseCard) : null;
  if (iCountered && heavy?.heavy)
    return `Big read: your ${heavy.name} met their ${card(iCountered.card).name} for ${iCountered.counter}. Heavy counters cost more, so save them for when you know what's coming.`;
  if (iCountered) return `Good read: a guard played the same turn as their ${card(iCountered.card).name} counters it.`;
  if (find("liverShot", (e) => e.fighter === me)) return `Liver shot! A crit to the body on the feet folds them, and takes 2 off their max stamina for the fight.`;
  const myCrit = find("attackLanded", (e) => e.fighter === me && e.crit && e.critWhy === "they walked into it");
  if (myCrit) return `They walked into your ${card(myCrit.card).name}: moving into a strike makes it a crit. Attack where they're heading.`;

  const stamina = state.fighters[me].stamina;
  if (stamina <= 4)
    return `You're low on stamina (${stamina}). Rest takes a movement slot for +1, on top of the +2 everyone gets each turn.`;
  return null;
}
