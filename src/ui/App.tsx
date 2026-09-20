import { useMemo, useState } from "react";
import { cardUsable, createGame, getCard, resolveTurn, validateCommit } from "../engine";
import { isRest } from "../engine";
import type { CardKind, GameEvent, GameState } from "../engine";
import { heuristicBot, randomBot } from "../ai";
import type { Bot } from "../ai";
import { Board } from "./Board";
import { Hand } from "./Hand";
import { EventLog } from "./EventLog";
import {
  EMPTY_BUILDER, affordableDefenses, autoCompleteMove, buildCommit, clickCard, clickHex, clickRest, clickableHexes,
  describeBuilder, selectedAttackCard, toggleSweep,
} from "./commitBuilder";
import type { BuilderState } from "./commitBuilder";

const PLAYER = 0 as const;
const CPU = 1 as const;
const CONTACT_EMAIL = "dev@bigreddev.info";

const OPPONENTS: { bot: Bot; label: string; blurb: string }[] = [
  { bot: heuristicBot, label: "Heuristic Bot", blurb: "Reads your position and picks its spots. The real fight." },
  { bot: randomBot, label: "Rando-Tron", blurb: "Throws whatever it feels like. Good for learning the cards." },
];

export function App() {
  const [opponent, setOpponent] = useState<(typeof OPPONENTS)[number] | null>(null);
  if (!opponent) {
    return (
      <div className="app">
        <header>
          <h1>MMA Cards</h1>
        </header>
        <div className="welcome">
          <h2>Who do you want to fight?</h2>
          <div className="opponents">
            {OPPONENTS.map((o) => (
              <button key={o.label} className="opponent" onClick={() => setOpponent(o)}>
                <strong>{o.label}</strong>
                <span className="muted">{o.blurb}</span>
              </button>
            ))}
          </div>
        </div>
        <Footer />
      </div>
    );
  }
  return <Fight key={opponent.label} opponent={opponent} onQuit={() => setOpponent(null)} />;
}

function Footer() {
  return (
    <footer className="muted">
      Questions or feedback? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    </footer>
  );
}

function Fight({ opponent, onQuit }: { opponent: (typeof OPPONENTS)[number]; onQuit: () => void }) {
  const bot = opponent.bot;
  const newGame = () => createGame({ names: ["You", opponent.label] });
  const [state, setState] = useState<GameState>(newGame);
  const [builder, setBuilder] = useState<BuilderState>(EMPTY_BUILDER);
  const [lastEvents, setLastEvents] = useState<GameEvent[]>([]);

  const me = state.fighters[PLAYER];
  const cpu = state.fighters[CPU];
  const gameOver = state.winner !== null;

  const { hexes: clickable, role } = useMemo(() => clickableHexes(state, PLAYER, builder), [state, builder]);
  const attackCard = selectedAttackCard(state, PLAYER, builder);
  const commit = buildCommit(builder);
  const commitError = commit ? validateCommit(state, PLAYER, commit) : null;

  const selected: Record<CardKind, number[]> = {
    attack: builder.attack ? [builder.attack.cardIndex] : [],
    defense: builder.defenseIndex !== null ? [builder.defenseIndex] : [],
    movement: [
      ...builder.moves.flatMap((m) => (isRest(m) ? [] : [m.cardIndex])),
      ...(builder.pendingMoveCard !== null ? [builder.pendingMoveCard] : []),
    ],
  };
  const affordable = affordableDefenses(state, PLAYER, builder);
  const disabled: Record<CardKind, number[]> = {
    attack: me.hand.attack.map((_, i) => i).filter((i) => {
      const c = getCard(me.hand.attack[i]);
      return gameOver || !cardUsable(state, PLAYER, c) || me.stamina < c.stamina;
    }),
    defense: me.hand.defense.map((_, i) => i).filter((i) => gameOver || !affordable.includes(i)),
    movement: me.hand.movement.map((_, i) => i).filter((i) => gameOver || !cardUsable(state, PLAYER, getCard(me.hand.movement[i]))),
  };

  function onCommit() {
    if (!commit || commitError || gameOver) return;
    const cpuCommit = bot.choose(state, CPU);
    const before = state.log.length;
    const next = resolveTurn(state, [commit, cpuCommit]);
    setLastEvents(next.log.slice(before));
    setState(next);
    setBuilder(EMPTY_BUILDER);
  }

  function onNewGame() {
    setState(newGame());
    setBuilder(EMPTY_BUILDER);
    setLastEvents([]);
  }

  return (
    <div className="app">
      <header>
        <h1>MMA Cards</h1>
        <span className="muted">Turn {state.turn + 1} / {state.config.maxTurns}</span>
        <span className={`phase-badge ${state.phase}`}>
          {state.phase === "ground" ? `GROUND — ${state.top === PLAYER ? "you're on top" : "you're on bottom"}` : "STANDING"}
        </span>
        <button onClick={onNewGame}>New fight</button>
        <button onClick={onQuit}>Change opponent</button>
      </header>

      <div className="status">
        {[me, cpu].map((f) => (
          <div key={f.id} className={`fighter-card f${f.id}`}>
            <strong>{f.name}</strong>
            <Bar label="HP" value={f.health} max={state.config.maxHealth} cls="hp" />
            <Bar label="STA" value={f.stamina} max={state.config.maxStamina} cls="sta" />
            <div className="muted">
              Guard: {f.guard ?? "none"}
              {state.phase === "ground" && <> · {state.top === f.id ? "TOP" : "BOTTOM"}</>}
            </div>
          </div>
        ))}
      </div>

      <div className="main">
        <div className="board-wrap">
          <Board
            state={state}
            playerId={PLAYER}
            clickable={clickable}
            clickableRole={role}
            attackPreview={attackCard && builder.attack ? { width: attackCard.width, sweep: builder.attack.sweep, anchor: builder.attack.anchor } : null}
            plannedMoves={builder.moves.flatMap((m) => (isRest(m) ? [] : [m.dest]))}
            onHexClick={(h) => setBuilder((b) => clickHex(state, PLAYER, b, h))}
          />
        </div>
        <div className="side">
          <EventLog state={state} events={lastEvents} />
          {gameOver && (
            <div className="result">
              {state.winner === "draw" ? "Draw." : state.winner === PLAYER ? "You win!" : `${opponent.label} wins.`}
            </div>
          )}
        </div>
      </div>

      <div className="commit-bar">
        <span className="builder-text">{describeBuilder(state, PLAYER, builder)}</span>
        {attackCard?.width === 2 && (
          <button onClick={() => setBuilder(toggleSweep)}>Sweep: {builder.attack?.sweep === "cw" ? "clockwise" : "counter-clockwise"}</button>
        )}
        <button onClick={() => setBuilder(EMPTY_BUILDER)} disabled={builder === EMPTY_BUILDER}>Clear</button>
        <button className="primary" onClick={onCommit} disabled={!commit || !!commitError || gameOver}>
          Commit
        </button>
        {commitError && <span className="error">{commitError}</span>}
      </div>

      <Hand
        fighter={me}
        selected={selected}
        disabled={disabled}
        restCount={builder.moves.filter(isRest).length}
        restDisabled={gameOver}
        onClick={(kind, i) => setBuilder((b) => autoCompleteMove(state, PLAYER, clickCard(b, kind, i)))}
        onRest={() => setBuilder(clickRest)}
      />
      <Footer />
    </div>
  );
}

function Bar({ label, value, max, cls }: { label: string; value: number; max: number; cls: string }) {
  return (
    <div className="bar">
      <span className="bar-label">{label}</span>
      <div className="bar-track">
        <div className={`bar-fill ${cls}`} style={{ width: `${(100 * value) / max}%` }} />
      </div>
      <span className="bar-num">{value}/{max}</span>
    </div>
  );
}
