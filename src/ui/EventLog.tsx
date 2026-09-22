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
      return `${name(state, e.fighter)} throws a ${card(e.card)} — whiffs.`;
    case "attackParried":
      return `${name(state, e.fighter)}'s ${card(e.card)} is PARRIED!${e.counter ? ` Counter for ${e.counter}.` : ""}`;
    case "attackBlocked":
      return `${name(state, e.fighter)}'s ${card(e.card)} is blocked — ${e.damage} gets through.`;
    case "attackLanded":
      return `${name(state, e.fighter)} LANDS a ${card(e.card)} for ${e.damage}${e.crit ? " — CRIT, they walked into it" : ""}${e.caughtPassing ? " (caught moving through the arc)" : ""}${e.staminaDamage ? ` and drains ${e.staminaDamage} stamina` : ""}.`;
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
    case "positionChange":
      return e.reason === "pass" ? `${name(state, e.top)} passes and takes TOP position!` : `${name(state, e.top)} is on top.`;
    case "stalemate":
      return { takedown: "Both shoot at once — stalemate, nobody goes down.", submission: "Both lock in submissions — stalemate, neither finishes.", position: "Getup and pass collide — stalemate, nothing changes." }[e.what];
    case "phaseChange":
      return e.phase === "ground" ? `The fight goes to the GROUND (${e.reason}). New hands dealt.` : `Back to STANDING (${e.reason}). New hands dealt.`;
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
