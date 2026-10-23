import { CALF_KICK_MOVE_COST, DEFAULT_CONFIG, GUARD_LABELS, getCard, guardFor } from "../engine";
import { useEffect, useRef, useState } from "react";
import type { Card, CardKind, FighterState, GuardKind } from "../engine";

interface Props {
  fighter: FighterState;
  selected: Record<CardKind, number[]>;
  disabled: Record<CardKind, number[]>;
  restCount: number;
  restDisabled: boolean;
  /** Present only while knocked down: the cardless Stand Up slot. */
  standUp?: { selected: boolean; cost: number; disabled: boolean; onClick: () => void };
  onClick: (kind: CardKind, index: number) => void;
  onRest: () => void;
}

/** Target names short enough for a phone card. */
const TARGET_SHORT = { head: "head", body: "body", legs: "legs", takedown: "TD", clinch: "clinch", trip: "trip", gnp: "G&P", sub: "sub" } as const;

const GUARD_SHORT: Record<Exclude<GuardKind, "slip">, string> = {
  high: "head", body: "body", check: "legs", sprawl: "TD/clinch", trip: "trip", gnp: "G&P", sub: "sub", getup: "getup", pass: "pass",
};

/** The one-line summary a card has room for; every detail is in `cardDetails` (hover, long-press or "i"). */
export function brief(c: Card): string {
  switch (c.kind) {
    case "attack": {
      const bits = [c.damage ? `${TARGET_SHORT[c.target]} ${c.damage}` : c.staminaDamage ? `${TARGET_SHORT[c.target]} -${c.staminaDamage}⚡` : TARGET_SHORT[c.target]];
      if (c.width === 2) bits.push("hook");
      if (c.width === 3) bits.push("sweep");
      // A push is the headline for a Push Kick; its reach is in the details and shows when aiming.
      if (c.knockback) bits.push("push");
      else if (c.range && c.range > 1) bits.push(`reach ${c.range}`);
      return bits.join(" · ");
    }
    case "defense":
      return c.guard === "slip" ? "slips head" : `vs ${GUARD_SHORT[c.guard]}${c.counter ? ` · ${c.counter}` : ""}`;
    case "movement":
      return { step: "1 hex", circle: "around", retreat: "away", lunge: "2 hexes", getup: "stand up", pass: c.phase === "clinch" ? "turn them" : "mount / sweep", break: "break off" }[c.move];
  }
}

const LONG_PRESS_MS = 450;

function canHover(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;
}

/** Every detail of a card, one line each, for the hover / tap popover. */
export function cardDetails(c: Card): string[] {
  const lines: string[] = [`${{ standing: "Standing", clinch: "Clinch", ground: "Ground" }[c.phase]} ${c.kind}`, `Costs ${c.stamina} stamina`];
  if (c.kind === "attack" && c.mountOnly) lines.push("Only from the top of mount");
  else if (c.requires) lines.push(`Only from ${c.phase === "clinch" ? (c.requires === "top" ? "the dominant" : "the pinned") : c.requires} position`);
  switch (c.kind) {
    case "attack": {
      const shape = c.width === 1 ? "Straight: hits the aimed hex" : c.width === 2 ? "Hook: sweeps the aimed hex + 1 more across your front" : "Sweep: sweeps the aimed hex + 2 more across your front";
      lines.push(shape);
      if (c.phase !== "standing") lines.push("Thrown on its own — no movement; always reaches (you're locked together)");
      else lines.push(c.width === 1 ? "Can be thrown with any movement (move first, then strike)" : "Can be thrown while circling (Circle first, then strike)");
      if (c.range && c.range > 1) lines.push(`Reach ${c.range}: also hits ${c.range - 1} hex further out`);
      lines.push(`Target: ${c.target === "gnp" ? "ground & pound" : c.target === "sub" ? "submission" : c.target}${guardFor(c) ? ` (stopped by ${GUARD_LABELS[guardFor(c)!]} guard)` : ""}`);
      lines.push(c.damage ? `Damage ${c.damage}${c.staminaDamage ? ` + drains ${c.staminaDamage} stamina` : ""}` : c.staminaDamage ? `No damage; drains ${c.staminaDamage} stamina` : "No damage");
      lines.push(`Speed ${c.speed} (higher resolves first)`);
      lines.push(c.stun ? "Stun: a clean hit cancels their slower attack" : "No stun");
      lines.push(c.whiffStamina ? `Whiff: lose ${c.whiffStamina} extra stamina on a miss` : "No whiff penalty");
      if (c.knockback) lines.push(`Clean hit shoves them back ${c.knockback} hex — only if you're already touching, and the cage stops it`);
      if (c.strike === "punch") lines.push("Punch: crits a rocked opponent; follows a downed one to the ground (→ you on top, in mount if it lands clean)");
      if (c.strike === "kick") lines.push("Kick: illegal against a downed opponent");
      if (c.combo) lines.push("Combo: once it's aimed, pick a punch to throw right behind it");
      if (c.comboFollow) lines.push("Trained: can follow a Jab, 209 Slap or Feint like a punch");
      if (c.phase === "clinch") lines.push("Dominant fighter's clinch strikes crit — the pinned fighter is against the cage");
      if (c.phase === "ground" && c.target === "trip") lines.push("Lands → you roll them and come up on top, in guard. Not from under mount");
      else if (c.target === "takedown" || c.target === "trip") lines.push(c.toMount ? "Lands → fight goes to the ground, you in mount" : "Lands → fight goes to the ground, you on top");
      if (c.submits) lines.push("Rolls straight into a heel hook: taps them if the drain leaves them at 0 stamina");
      if (c.target === "takedown" && c.range && c.range > 1) lines.push("Shot from 2 hexes away, it carries you in. A strike at the hex in between catches it: the faster card wins");
      if (c.area) lines.push(`Also wears down their ${c.area}`);
      if (c.breaksClinch) lines.push("Spins you out: the clinch ends after you throw it, landed or not");
      if (c.leaps) lines.push("Leaping: carries you a hex forward along its aim, landed or not (not into their hex)");
      if (c.hobbles) lines.push("Clean hit: their movement cards cost 1 more stamina next turn");
      if (c.target === "clinch") lines.push("Lands → clinch: you're dominant and drive them back to the cage");
      if (c.crucifix) lines.push("Only from mount. Lands → the crucifix: their Block stops none of your ground and pound, and a Pass only gets them back to mount. Block Pass stops it");
      else if (c.target === "gnp") lines.push(c.requires === "bottom" ? "Not from under mount" : "Crits from mount; in the crucifix, Block can't stop it");
      if (c.feint) lines.push("A fake: no damage, never costs anything on a miss. If they have any guard up when it reaches them, they bite and drop it, so the strike behind it finds them open");
      if (c.target === "sub") lines.push(`Taps them if the drain leaves them at 0 stamina. Not from the bottom of mount.`);
      break;
    }
    case "defense":
      lines.push(`Guards ${GUARD_LABELS[c.guard]}`);
      if (c.guard === "slip") {
        lines.push("Every head strike that reaches you misses — the guard stays up");
        lines.push("Slip one and your clean hits crit next turn");
        lines.push("Anything else (body, legs, takedown, clinch) lands as a CRIT, and the guard drops");
        break;
      }
      lines.push("Already up when hit: half damage, no stun, guard drops");
      if (c.guard === "gnp") lines.push("Under mount, played the turn they strike: blocks it completely, but no counter");
      if (c.guard === "high" && c.phase === "clinch") lines.push("Also stops the Guillotine");
      lines.push(`Played the turn they attack: counter — no damage${c.counter ? `, you hit back for ${c.counter}` : ""}${c.counterStamina ? `, drains them ${c.counterStamina}` : ""}, guard stays`);
      lines.push("Drops when you attack or the phase changes");
      break;
    case "movement":
      lines.push({
        step: "Move to any adjacent hex",
        circle: "Move to an adjacent hex at the same distance from the opponent",
        retreat: "Move to an adjacent hex further from the opponent",
        lunge: "Move 2 hexes in a straight line",
        getup: "Return to standing unless they hold Block Getup",
        pass: c.phase === "clinch"
          ? "Pinned fighter only: turn them — you become dominant and they go to the cage — unless they hold Defend Pass"
          : "Top: pass to mount (ground and pound crits, no subs from under you). Bottom: reverse to top — or, under mount, escape back to guard. Stopped by Block Pass",
        break: "Break the clinch: back to standing (a pass the same turn makes it a stalemate)",
      }[c.move]);
      break;
  }
  return lines;
}

export function Hand({ fighter, selected, disabled, restCount, restDisabled, standUp, onClick, onRest }: Props) {
  const [info, setInfo] = useState<string | null>(null);
  // Touch: a long press shows a card's details; a tap just selects it.
  const pressTimer = useRef<number | null>(null);
  const longPressed = useRef(false);
  const startPress = (key: string) => {
    if (canHover()) return;
    longPressed.current = false;
    pressTimer.current = window.setTimeout(() => {
      longPressed.current = true;
      setInfo(key);
    }, LONG_PRESS_MS);
  };
  const endPress = () => {
    if (pressTimer.current !== null) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };

  // Tapping / clicking anywhere outside an open popover (or pressing Escape) closes it.
  useEffect(() => {
    if (info === null) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof PointerEvent && (e.target as Element | null)?.closest?.(".card-info, .card-info-btn")) return;
      setInfo(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [info]);
  const groups: { kind: CardKind; title: string }[] = [
    { kind: "attack", title: "Attack" },
    { kind: "defense", title: "Defense" },
    { kind: "movement", title: "Movement" },
  ];
  return (
    <div className="hand" data-tut="hand">
      {groups.map(({ kind, title }) => (
        <div key={kind} className={`hand-group ${kind}`}>
          <h3>{title}</h3>
          <div className="cards">
            {fighter.hand[kind].map((id, i) => {
              const c = getCard(id);
              const isSel = selected[kind].includes(i);
              const isDis = disabled[kind].includes(i);
              const key = `${kind}-${i}`;
              return (
                <div key={key} className={`card-wrap ${info === key ? "info-open" : ""}`} data-tut={key}>
                  <button
                    className={`card ${kind} ${isSel ? "selected" : ""}`}
                    disabled={isDis}
                    onClick={() => {
                      // A long press only shows details; it must not also select the card.
                      if (longPressed.current) {
                        longPressed.current = false;
                        return;
                      }
                      onClick(kind, i);
                    }}
                    onPointerDown={() => startPress(key)}
                    onPointerUp={endPress}
                    onPointerLeave={endPress}
                    onPointerCancel={endPress}
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    <div className="card-head">
                      <span className="card-name">{c.name}{c.level && <span className="card-level"> Lv{c.level}</span>}</span>
                      <span className="card-cost">{c.kind === "movement" && fighter.calfKicked ? `${c.stamina + CALF_KICK_MOVE_COST}` : c.stamina}⚡</span>
                    </div>
                    <div className="card-brief">{brief(c)}</div>
                  </button>
                  <button className="card-info-btn" aria-label="Card details" onClick={() => setInfo(info === key ? null : key)}>i</button>
                  <div className="card-info" onClick={() => setInfo(null)}>
                    <strong>{c.name}</strong>
                    {cardDetails(c).map((l, j) => <div key={j}>{l}</div>)}
                  </div>
                </div>
              );
            })}
            {kind === "movement" && standUp && (
              <button className={`card rest standup ${standUp.selected ? "selected" : ""}`} data-tut="standup" disabled={standUp.disabled} onClick={standUp.onClick}>
                <div className="card-head">
                  <span className="card-name">Stand Up</span>
                  <span className="card-cost">{standUp.cost}⚡</span>
                </div>
                <div className="card-brief">you're down</div>
              </button>
            )}
            {kind === "movement" && (
              <button className={`card rest ${restCount ? "selected" : ""}`} data-tut="rest" disabled={restDisabled} onClick={onRest}>
                <div className="card-head">
                  <span className="card-name">Rest{restCount > 1 ? ` ×${restCount}` : ""}</span>
                  <span className="card-cost">+{DEFAULT_CONFIG.restStamina}⚡</span>
                </div>
                <div className="card-brief">any time</div>
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
