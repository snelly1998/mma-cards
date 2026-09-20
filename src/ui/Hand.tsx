import { getCard } from "../engine";
import type { Card, CardKind, FighterState } from "../engine";

interface Props {
  fighter: FighterState;
  selected: Record<CardKind, number[]>;
  disabled: Record<CardKind, number[]>;
  onClick: (kind: CardKind, index: number) => void;
}

function describe(c: Card): string {
  switch (c.kind) {
    case "attack": {
      const shape = c.width === 1 ? "straight" : c.width === 2 ? "hook (2 hex)" : "sweep (3 hex)";
      return `${c.target} · ${shape} · ${c.damage} dmg · spd ${c.speed}${c.stun ? " · stun" : ""} · whiff -${c.whiffStamina}`;
    }
    case "defense":
      return `guard ${c.guard} · counter ${c.counter}`;
    case "movement": {
      const m = { step: "1 hex any direction", circle: "keep distance", retreat: "increase distance", lunge: "2 hexes straight" }[c.move];
      return m;
    }
  }
}

export function Hand({ fighter, selected, disabled, onClick }: Props) {
  const groups: { kind: CardKind; title: string }[] = [
    { kind: "attack", title: "Attack" },
    { kind: "defense", title: "Defense" },
    { kind: "movement", title: "Movement" },
  ];
  return (
    <div className="hand">
      {groups.map(({ kind, title }) => (
        <div key={kind} className={`hand-group ${kind}`}>
          <h3>{title}</h3>
          <div className="cards">
            {fighter.hand[kind].map((id, i) => {
              const c = getCard(id);
              const isSel = selected[kind].includes(i);
              const isDis = disabled[kind].includes(i);
              return (
                <button key={`${id}-${i}`} className={`card ${kind} ${isSel ? "selected" : ""}`} disabled={isDis} onClick={() => onClick(kind, i)}>
                  <div className="card-head">
                    <span className="card-name">{c.name}</span>
                    <span className="card-cost">{c.stamina}⚡</span>
                  </div>
                  <div className="card-desc">{describe(c)}</div>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
