import { getCard } from "../engine";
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
    case "guardSet":
      return `${name(state, e.fighter)} sets a ${e.guard} guard.`;
    case "guardDropped":
      return `${name(state, e.fighter)}'s guard drops (${e.reason}).`;
    case "attackWhiff":
      return `${name(state, e.fighter)} throws a ${card(e.card)} — whiffs.`;
    case "attackParried":
      return `${name(state, e.fighter)}'s ${card(e.card)} is PARRIED! Counter for ${e.counter}.`;
    case "attackBlocked":
      return `${name(state, e.fighter)}'s ${card(e.card)} is blocked — ${e.damage} gets through.`;
    case "attackLanded":
      return `${name(state, e.fighter)} LANDS a ${card(e.card)} for ${e.damage}.`;
    case "attackCancelled":
      return `${name(state, e.fighter)}'s ${card(e.card)} is cancelled (${e.reason}).`;
    case "rest":
      return `${name(state, e.fighter)} rests.`;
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
