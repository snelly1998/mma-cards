import { GUARD_LABELS, getCard } from "../engine";
import type { GameEvent, GameState } from "../engine";

function name(state: GameState, id: 0 | 1) {
  return state.fighters[id].name;
}

export function describeEvent(state: GameState, e: GameEvent): string | null {
  const card = (id: string) => getCard(id).name;
  switch (e.type) {
    case "turnStart":
      return null;
    case "roundStart":
      return `— ROUND ${e.round} — back to your corners. Body areas recover +${state.config.areaRoundRegen}, debuffs clear; health doesn't.`;
    case "standUp":
      return `${name(state, e.fighter)} gets back to their feet.`;
    case "areaBroken": {
      const debuff = { head: "ROCKED — punches crit on them", body: "WINDED — no regen but Rest", legs: "HOBBLED — slower, no lunge" }[e.area];
      return `${name(state, e.fighter)}'s ${e.area} is broken${e.knockdown ? " — KNOCKDOWN!" : ""} ${debuff} for the round.`;
    }
    case "pinned":
      return `${name(state, e.fighter)} is pinned against the cage.`;
    case "move":
      return `${name(state, e.fighter)} ${card(e.card).toLowerCase()}s.`;
    case "moveBlocked":
      return `${name(state, e.fighter)}'s ${card(e.card).toLowerCase()} is blocked (${e.reason}).`;
    case "rest":
      return `${name(state, e.fighter)} rests (+${e.stamina} stamina).`;
    case "guardSet":
      return `${name(state, e.fighter)} guards ${GUARD_LABELS[e.guard]}.`;
    case "guardDropped":
      return `${name(state, e.fighter)}'s guard drops (${e.reason}).`;
    case "attackWhiff":
      return e.slipped
        ? `${name(state, e.fighter)}'s ${card(e.card)} is SLIPPED — head movement.`
        : `${name(state, e.fighter)} throws a ${card(e.card)} — whiffs.`;
    case "attackParried":
      return `${name(state, e.fighter)}'s ${card(e.card)} is PARRIED!${e.counter ? ` Counter for ${e.counter}.` : ""}`;
    case "attackBlocked":
      return `${name(state, e.fighter)}'s ${card(e.card)} is blocked — ${e.damage} gets through.`;
    case "attackLanded":
      return `${name(state, e.fighter)} LANDS a ${card(e.card)}${e.damage ? ` for ${e.damage}` : ""}${e.crit ? ` — CRIT, ${e.critWhy ?? "they walked into it"}` : ""}${e.caughtPassing ? " (caught moving through the arc)" : ""}${e.staminaDamage ? ` and drains ${e.staminaDamage} stamina` : ""}.`;
    case "knockback":
      return e.to
        ? `${name(state, e.fighter)} is shoved back a hex.`
        : `${name(state, e.fighter)} is shoved into the cage — nowhere to go.`;
    case "attackCancelled":
      return `${name(state, e.fighter)}'s ${card(e.card)} is cancelled (${e.reason}).`;
    case "getupBlocked":
      return `${name(state, e.fighter)} tries to get up but is held down${e.timed ? " — and drained" : ""}.`;
    case "passBlocked":
      return `${name(state, e.fighter)} tries to pass but is held${e.timed ? " — and drained" : ""}.`;
    case "positionChange": {
      const who = name(state, e.top);
      switch (e.reason) {
        case "pass":
          return state.phase === "clinch" ? `${who} turns them and takes the dominant position!` : `${who} passes and takes TOP position!`;
        case "mount":
          return `${who} passes to MOUNT — ground and pound crits from here.`;
        case "escape":
          return `The bottom fighter escapes mount — back to guard, ${who} still on top.`;
        case "clinch":
          return `${who} ties up in the CLINCH and drives them to the cage.`;
        case "knockdown":
          return `${who} follows the downed fighter to the canvas — straight into MOUNT.`;
        default:
          return `${who} ${who === "You" ? "are" : "is"} on top.`;
      }
    }
    case "stalemate":
      return { takedown: "Both shoot at once — stalemate, nobody goes down.", submission: "Both lock in submissions — stalemate, neither finishes.", position: "Conflicting position changes (getup or break vs a pass, or both passing) — stalemate, nothing changes." }[e.what];
    case "phaseChange":
      return `${e.phase === "ground" ? "The fight goes to the GROUND" : e.phase === "clinch" ? "Into the CLINCH" : "Back to STANDING"} (${e.reason}). New hands dealt.`;
    case "gameOver":
      return e.winner === "draw" ? `Draw by ${e.reason}.` : `${name(state, e.winner)} wins by ${e.reason}!`;
  }
}

export function EventLog({ state, events }: { state: GameState; events: GameEvent[] }) {
  const lines = events.map((e) => describeEvent(state, e)).filter((s): s is string => !!s);
  return (
    <div className="log">
      <h3>Last turn</h3>
      {lines.length === 0 ? <p className="muted">Nothing yet — make your first commit.</p> : lines.map((l, i) => <p key={i}>{l}</p>)}
    </div>
  );
}
