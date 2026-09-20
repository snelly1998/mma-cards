import { getCard } from "../engine";
import type { Card, CardKind, FighterState, Phase } from "../engine";

interface Props {
  fighter: FighterState;
  phase: Phase;
  selected: Record<CardKind, number[]>;
  disabled: Record<CardKind, number[]>;
  restCount: number;
  restDisabled: boolean;
  onClick: (kind: CardKind, index: number) => void;
  onRest: () => void;
}

function describe(c: Card): string {
  switch (c.kind) {
    case "attack": {
      const shape = c.width === 1 ? "straight" : c.width === 2 ? "hook (2 hex)" : "sweep (3 hex)";
      const bits = [c.target, shape, `${c.damage} dmg`];
      if (c.staminaDamage) bits.push(`-${c.staminaDamage} sta`);
      bits.push(`spd ${c.speed}`);
      if (c.stun) bits.push("stun");
      if (c.whiffStamina) bits.push(`whiff -${c.whiffStamina}`);
      return bits.join(" · ");
    }
    case "defense": {
      const bits = [`guard ${c.guard}`];
      if (c.counter) bits.push(`counter ${c.counter}`);
      if (c.counterStamina) bits.push(`drains ${c.counterStamina} sta`);
      return bits.join(" · ");
    }
    case "movement":
      return { step: "1 hex any direction", circle: "keep distance", retreat: "increase distance", lunge: "2 hexes straight", getup: "back to standing" }[c.move];
  }
}

export function Hand({ fighter, phase, selected, disabled, restCount, restDisabled, onClick, onRest }: Props) {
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
              const wrongPhase = c.phase !== phase;
              return (
                <button key={`${id}-${i}`} className={`card ${kind} ${isSel ? "selected" : ""} ${wrongPhase ? "wrong-phase" : ""}`} disabled={isDis} onClick={() => onClick(kind, i)}>
                  <div className="card-head">
                    <span className="card-name">{c.name}</span>
                    <span className="card-cost">{c.stamina}⚡</span>
                  </div>
                  <div className="card-desc">{describe(c)}</div>
                  <div className={`card-phase ${c.phase}`}>{c.phase}</div>
                </button>
              );
            })}
            {kind === "movement" && (
              <button className={`card rest ${restCount ? "selected" : ""}`} disabled={restDisabled} onClick={onRest}>
                <div className="card-head">
                  <span className="card-name">Rest{restCount > 1 ? ` ×${restCount}` : ""}</span>
                  <span className="card-cost">+1⚡</span>
                </div>
                <div className="card-desc">always available · takes a movement slot</div>
                <div className="card-phase any">any</div>
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
