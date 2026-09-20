import { useMemo, useState } from "react";
import { DEFAULT_CONFIG, GUARD_LABELS, cardUsable, createGame, getCard, resolveTurn, validateCommit } from "../engine";
import { isRest } from "../engine";
import type { CardKind, GameEvent, GameState } from "../engine";
import { heuristicBot, randomBot } from "../ai";
import type { Bot } from "../ai";
import { Board } from "./Board";
import { Hand } from "./Hand";
import { EventLog } from "./EventLog";
import { Rules } from "./Rules";
import {
  EMPTY_BUILDER, affordableDefenses, autoCompleteMove, buildCommit, clickCard, clickHex, clickRest, clickableHexes,
  describeBuilder, selectedAttackCard, strikeOrigin, sweepChoices, toggleSweep,
} from "./commitBuilder";
import type { BuilderState } from "./commitBuilder";

const PLAYER = 0 as const;
const CPU = 1 as const;
const CONTACT_EMAIL = "dev@bigreddev.info";

const DIFFICULTIES: { key: string; label: string; botHealth: number; blurb: string }[] = [
  { key: "glass", label: "Glass Joe", botHealth: 20, blurb: "Bot has 20 HP" },
  { key: "standard", label: "Standard", botHealth: 30, blurb: "Even fight, 30 HP each" },
  { key: "underdog", label: "Underdog", botHealth: 40, blurb: "Bot has 40 HP" },
];

const OPPONENTS: { bot: Bot; label: string; blurb: string }[] = [
  { bot: heuristicBot, label: "Heuristic Bot", blurb: "Does it actually work? Who knows." },
  { bot: randomBot, label: "Rando-Tron", blurb: "Throws whatever it feels like." },
];

export function App() {
  // `?vs=<index>` skips the opponent picker (handy for sharing links / testing).
  const [showRules, setShowRules] = useState(false);
  const params = new URLSearchParams(window.location.search);
  const [difficulty, setDifficulty] = useState(() => DIFFICULTIES.find((d) => d.key === params.get("difficulty")) ?? DIFFICULTIES[1]);
  const [opponent, setOpponent] = useState<(typeof OPPONENTS)[number] | null>(() => {
    const vs = params.get("vs");
    return vs !== null ? OPPONENTS[Number(vs)] ?? null : null;
  });
  if (!opponent) {
    return (
      <div className="app">
        <header>
          <h1>King of the Hexagon</h1>
          <button className="small" onClick={() => setShowRules(true)}>How to play</button>
        </header>
        {showRules && <Rules onClose={() => setShowRules(false)} />}
        <div className="welcome">
          <h2>Difficulty</h2>
          <div className="difficulties">
            {DIFFICULTIES.map((d) => (
              <button key={d.key} className={`difficulty ${difficulty.key === d.key ? "selected" : ""}`} onClick={() => setDifficulty(d)}>
                <strong>{d.label}</strong>
                <span className="muted">{d.blurb}</span>
              </button>
            ))}
          </div>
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
  return <Fight key={`${opponent.label}-${difficulty.key}`} opponent={opponent} difficulty={difficulty} onQuit={() => setOpponent(null)} />;
}

function Footer() {
  return (
    <footer className="muted">
      Questions or feedback? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    </footer>
  );
}

function Fight({ opponent, difficulty, onQuit }: { opponent: (typeof OPPONENTS)[number]; difficulty: (typeof DIFFICULTIES)[number]; onQuit: () => void }) {
  const bot = opponent.bot;
  const newGame = () => createGame({ names: ["You", opponent.label], health: [DEFAULT_CONFIG.maxHealth, difficulty.botHealth] });
  const [state, setState] = useState<GameState>(newGame);
  const [builder, setBuilder] = useState<BuilderState>(EMPTY_BUILDER);
  const [lastEvents, setLastEvents] = useState<GameEvent[]>([]);
  const [handOpen, setHandOpen] = useState(true);
  const [showRules, setShowRules] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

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
    if (isMobile()) setLogOpen(true);
  }

  function onNewGame() {
    setState(newGame());
    setBuilder(EMPTY_BUILDER);
    setLastEvents([]);
  }

  const phaseText = state.phase === "ground" ? `GROUND · ${state.top === PLAYER ? "top" : "bottom"}` : "STANDING";

  return (
    <div className="app fight">
      <header>
        <div className="title-row">
          <h1>King of the Hexagon</h1>
          <span className="muted turn">T{state.turn + 1}/{state.config.maxTurns}</span>
          <span className={`phase-badge ${state.phase}`}>{phaseText}</span>
          <span className="muted turn">{difficulty.label}</span>
          <span className="spacer" />
          <button className="small" onClick={() => setShowRules(true)}>Rules</button>
          <button className="small" onClick={onNewGame}>New fight</button>
          <button className="small" onClick={onQuit}>Opponent</button>
        </div>
        {showRules && <Rules onClose={() => setShowRules(false)} />}
        <div className="status">
          {[me, cpu].map((f) => (
            <div key={f.id} className={`fighter-card f${f.id}`}>
              <div className="fighter-name">
                <strong>{f.name}</strong>
                <span className="muted">
                  {f.guard ? `guarding ${GUARD_LABELS[f.guard]}` : "no guard"}
                  {state.phase === "ground" && ` · ${state.top === f.id ? "top" : "bottom"}`}
                </span>
              </div>
              <Bar label="HP" value={f.health} max={f.maxHealth} cls="hp" />
              <Bar label="STA" value={f.stamina} max={state.config.maxStamina} cls="sta" />
            </div>
          ))}
        </div>
      </header>

      <div className="main">
        <div className="board-wrap">
          <Board
            state={state}
            playerId={PLAYER}
            clickable={clickable}
            clickableRole={role}
            attackPreview={attackCard && builder.attack ? { width: attackCard.width, range: attackCard.range, sweep: builder.attack.sweep, anchor: builder.attack.anchor, origin: strikeOrigin(state, PLAYER, builder) } : null}
            plannedMoves={builder.moves.flatMap((m) => (isRest(m) ? [] : [m.dest]))}
            onHexClick={(h) => setBuilder((b) => clickHex(state, PLAYER, b, h))}
          />
          {gameOver && (
            <div className="result">
              {state.winner === "draw" ? "Draw." : state.winner === PLAYER ? "You win!" : `${opponent.label} wins.`}
              <button className="primary" onClick={onNewGame}>Rematch</button>
            </div>
          )}
        </div>
        <div className={`side ${logOpen ? "open" : ""}`}>
          <button className="log-toggle small" onClick={() => setLogOpen((o) => !o)}>
            Last turn {logOpen ? "▾" : "▸"}
          </button>
          <EventLog state={state} events={lastEvents} />
        </div>
      </div>

      <div className={`hand-dock ${handOpen ? "open" : "collapsed"}`}>
        <div className="commit-bar">
          <button className="small hand-toggle" onClick={() => setHandOpen((o) => !o)}>
            {handOpen ? "Cards ▾" : "Cards ▴"}
          </button>
          <span className="builder-text">{describeBuilder(state, PLAYER, builder)}</span>
          {attackCard && attackCard.width > 1 && sweepChoices(state, PLAYER, builder).length > 1 && (
            <button className="small" onClick={() => setBuilder(toggleSweep)}>
              {builder.attack?.sweep === "cw" ? "↻ cw" : "↺ ccw"}
            </button>
          )}
          <button className="small" onClick={() => setBuilder(EMPTY_BUILDER)} disabled={builder === EMPTY_BUILDER}>Clear</button>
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
          onClick={(kind, i) => setBuilder((b) => autoCompleteMove(state, PLAYER, clickCard(state, PLAYER, b, kind, i)))}
          onRest={() => setBuilder((b) => clickRest(state, PLAYER, b))}
        />
      </div>
    </div>
  );
}

function isMobile(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 800px)").matches;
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
