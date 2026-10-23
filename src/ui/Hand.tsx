import { CALF_KICK_MOVE_COST, DEFAULT_CONFIG, GUARD_LABELS, getCard, guardFor } from "../engine";
import { useEffect, useRef, useState } from "react";
import { cardIcon, Icon } from "./icons";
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

/** The one-line summary a card has room for; every detail is in `CardDetails` (hover, long-press or "i"). */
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
      return c.guard === "slip" ? "slips head" : `vs ${GUARD_SHORT[c.guard]}${c.counter ? ` · ${c.counter}` : ""}${c.heavy ? " · heavy" : ""}`;
    case "movement":
      return { step: "1 hex", circle: "around", retreat: "away", lunge: "2 hexes", getup: "stand up", pass: c.phase === "clinch" ? "turn them" : "mount / sweep", break: "break off" }[c.move];
  }
}

const LONG_PRESS_MS = 450;

function canHover(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;
}

const PHASE_NAME = { standing: "Standing", clinch: "Clinch", ground: "Ground" } as const;
const TARGET_NAME = { head: "Head", body: "Body", legs: "Legs", takedown: "Takedown", clinch: "Clinch", trip: "Trip", gnp: "Ground & pound", sub: "Submission" } as const;

/**
 * Every detail of a card, for the hover / tap popover and the Moves screen: the numbers as a small grid, then only the
 * rules worth reading (what it hits, what it stops, anything special), one short line each.
 */
export function cardFacts(c: Card): { kind: string; stats: [string, string][]; notes: string[] } {
  const notes: string[] = [];
  const stats: [string, string][] = [];
  if (c.kind === "attack" && c.mountOnly) notes.push("Only from the top of mount");
  else if (c.requires) notes.push(`Only from ${c.phase === "clinch" ? (c.requires === "top" ? "the dominant" : "the pinned") : c.requires} position`);
  switch (c.kind) {
    case "attack": {
      if (c.damage) stats.push(["Damage", String(c.damage)]);
      if (c.staminaDamage) stats.push(["Drain", `${c.staminaDamage}⚡`]);
      stats.push(["Speed", String(c.speed)], ["Cost", `${c.stamina}⚡`]);
      if (c.whiffStamina) stats.push(["Miss", `-${c.whiffStamina}⚡`]);
      const guard = guardFor(c);
      notes.push(`${TARGET_NAME[c.target]}${guard ? ` · stopped by a ${GUARD_LABELS[guard]} guard` : ""}`);
      notes.push(c.width === 1 ? "Straight: hits the hex you aim at" : c.width === 2 ? "Hook: the aimed hex + 1 across your front" : "Sweep: the aimed hex + 2 across your front");
      if (c.range && c.range > 1) notes.push(`Reach ${c.range}: ${c.range - 1} hex further out too`);
      if (c.phase !== "standing") notes.push("Always reaches: you're locked together");
      else notes.push(c.width === 1 ? "Throw it after any move" : "Throw it after a Circle");
      if (c.stun && !c.damage && !c.staminaDamage && c.strike) notes.push("Interrupts: a clean hit cancels their slower attack");
      if (c.knockback) notes.push(`Shoves them back ${c.knockback} hex if you're touching`);
      if (c.strike === "punch") notes.push("Punch: crits when they're rocked, follows them down");
      if (c.strike === "kick") notes.push("Kick: illegal on a downed fighter");
      if (c.combo) notes.push("Combo: a punch can follow it");
      if (c.comboFollow) notes.push("Can follow a Jab, 209 Slap or Feint");
      if (c.phase === "clinch") notes.push("Crits from the dominant side");
      if (c.phase === "ground" && c.target === "trip") notes.push("Lands → you come up on top. Not from under mount");
      else if (c.target === "takedown" || c.target === "trip") notes.push(c.toMount ? "Lands → ground, you in mount" : "Lands → ground, you on top");
      if (c.submits) notes.push("Taps them if it drains them to 0");
      if (c.target === "takedown" && c.range && c.range > 1) notes.push("A strike at the hex in between can catch it");
      if (c.area) notes.push(`Also wears down their ${c.area}`);
      if (c.breaksClinch) notes.push("Ends the clinch, landed or not");
      if (c.leaps) notes.push("Carries you a hex forward");
      if (c.hobbles) notes.push("Their moves cost 1 more next turn");
      if (c.target === "clinch") notes.push("Lands → clinch, you dominant");
      if (c.crucifix) notes.push("From mount. Lands → the crucifix: their Block stops none of your ground and pound. Block Pass stops it");
      else if (c.target === "gnp") notes.push(c.requires === "bottom" ? "Not from under mount" : "Crits from mount; Block can't stop it in the crucifix");
      if (c.feint) notes.push("A fake: if they have a guard up, they bite and drop it, so the strike behind it finds them open");
      if (c.target === "sub") notes.push("Taps them if it drains them to 0. Not from under mount");
      return { kind: `${PHASE_NAME[c.phase]} attack`, stats, notes };
    }
    case "defense":
      stats.push(["Guards", GUARD_SHORT_LABEL[c.guard]]);
      if (c.counter) stats.push(["Counter", String(c.counter)]);
      if (c.counterStamina) stats.push(["Drain", `${c.counterStamina}⚡`]);
      stats.push(["Cost", `${c.stamina}⚡`]);
      if (c.guard === "slip") {
        notes.push("Head strikes miss you, and the guard stays up");
        notes.push("Slip one and your hits crit next turn");
        notes.push("Anything else lands as a crit");
        return { kind: `${PHASE_NAME[c.phase]} defense`, stats, notes };
      }
      notes.push("Played the turn they attack: no damage, you counter, the guard stays");
      notes.push("Already up when hit: half damage, then it drops");
      if (c.guard === "gnp") notes.push("Under mount: blocks it all, no counter");
      if (c.guard === "high" && c.phase === "clinch") notes.push("Also stops the Guillotine");
      if (c.heavy) notes.push("Heavy counter: dearer than the plain guard, and hits back much harder");
      if (c.guard === "sub") notes.push("Doesn't stop leg locks: Block does");
      notes.push("Drops when you attack or the fight changes phase");
      return { kind: `${PHASE_NAME[c.phase]} defense`, stats, notes };
    case "movement":
      stats.push(["Cost", `${c.stamina}⚡`]);
      notes.push({
        step: "Move to any hex next to you",
        circle: "Move round them, keeping the same distance",
        retreat: "Move a hex further from them",
        lunge: "Move 2 hexes in a straight line",
        getup: "Back to your feet, unless they Block Getup. Not from under mount",
        pass: c.phase === "clinch"
          ? "Pinned only: turn them onto the cage, unless they Defend Pass"
          : "Top: pass to mount. Bottom: sweep to the top, or escape mount. Block Pass stops it",
        break: "Break the clinch, back to standing",
      }[c.move]);
      return { kind: `${PHASE_NAME[c.phase]} move`, stats, notes };
  }
}

const GUARD_SHORT_LABEL: Record<GuardKind, string> = {
  high: "Head", body: "Body", check: "Legs", sprawl: "TD / clinch", slip: "Head", trip: "Trips", gnp: "G&P", sub: "Subs", getup: "Getups", pass: "Passes",
};

/** A card's details laid out to read at a glance: icon and name, a row of numbers, then the rules that matter. */
export function CardDetails({ card, title = true }: { card: Card; title?: boolean }) {
  const { kind, stats, notes } = cardFacts(card);
  return (
    <div className={`card-details ${card.kind}`}>
      {title && (
        <div className="cd-head">
          <Icon name={cardIcon(card)} size={16} />
          <strong>{card.name}{card.level && <span className="card-level"> Lv{card.level}</span>}</strong>
          <span className="muted">{kind}</span>
        </div>
      )}
      <div className="cd-stats">
        {stats.map(([k, v]) => (
          <div key={k}><span>{k}</span><strong>{v}</strong></div>
        ))}
      </div>
      <ul className="cd-notes">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
    </div>
  );
}

/** The face of a card: what it hits and how hard, in a line of chips. */
function CardStats({ c }: { c: Card }) {
  switch (c.kind) {
    case "attack": {
      const extra = c.feint ? "fake" : c.stun && !c.damage && !c.staminaDamage && c.strike ? "interrupt" : c.knockback ? "push" : c.width === 2 ? "hook" : c.width === 3 ? "sweep" : c.range && c.range > 1 ? `reach ${c.range}` : null;
      return (
        <div className="card-stats">
          <span className={`tgt t-${c.target}`}>{TARGET_SHORT[c.target]}</span>
          {c.damage > 0 && <span className="dmg">{c.damage}</span>}
          {c.staminaDamage ? <span className="dmg drain">-{c.staminaDamage}⚡</span> : null}
          {extra && <span className="tag">{extra}</span>}
        </div>
      );
    }
    case "defense":
      return (
        <div className="card-stats">
          <span className="vs">vs</span>
          <span className={`tgt g-${c.guard}`}>{GUARD_SHORT_LABEL[c.guard]}</span>
          {c.counter > 0 && <span className="tag" title="Counter damage">↩{c.counter}</span>}
          {c.heavy && <span className="tag heavy" title="Heavy counter: dearer, and hits back harder">heavy</span>}
        </div>
      );
    case "movement":
      return <div className="card-stats"><span className="tag">{brief(c)}</span></div>;
  }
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
                      <Icon name={cardIcon(c)} className="card-icon" />
                      <span className="card-name">{c.name}{c.level && <span className="card-level"> Lv{c.level}</span>}</span>
                      <span className="card-cost">{c.kind === "movement" && fighter.calfKicked ? `${c.stamina + CALF_KICK_MOVE_COST}` : c.stamina}⚡</span>
                    </div>
                    <CardStats c={c} />
                  </button>
                  <button className="card-info-btn" aria-label="Card details" onClick={() => setInfo(info === key ? null : key)}>i</button>
                  <div className="card-info" onClick={() => setInfo(null)}>
                    <CardDetails card={c} />
                  </div>
                </div>
              );
            })}
            {kind === "movement" && standUp && (
              <button className={`card rest standup ${standUp.selected ? "selected" : ""}`} data-tut="standup" disabled={standUp.disabled} onClick={standUp.onClick}>
                <div className="card-head">
                  <Icon name="getup" className="card-icon" />
                  <span className="card-name">Stand Up</span>
                  <span className="card-cost">{standUp.cost}⚡</span>
                </div>
                <div className="card-stats"><span className="tag">you're down</span></div>
              </button>
            )}
            {kind === "movement" && (
              <button className={`card rest ${restCount ? "selected" : ""}`} data-tut="rest" disabled={restDisabled} onClick={onRest}>
                <div className="card-head">
                  <Icon name="rest" className="card-icon" />
                  <span className="card-name">Rest{restCount > 1 ? ` ×${restCount}` : ""}</span>
                  <span className="card-cost">+{DEFAULT_CONFIG.restStamina}⚡</span>
                </div>
                <div className="card-stats"><span className="tag">any time</span></div>
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
