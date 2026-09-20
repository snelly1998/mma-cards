import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_CONFIG, GUARD_LABELS, cardUsable, getCard, validateCommit } from "../engine";
import { isRest } from "../engine";
import type { CardKind, GameEvent, GameState } from "../engine";
import { heuristicBot, randomBot } from "../ai";
import type { Bot } from "../ai";
import { botMatch } from "../match/botMatch";
import type { Match } from "../match/types";
import { hostGame, joinGame } from "../net/peerMatch";
import { Board } from "./Board";
import { Hand } from "./Hand";
import { EventLog } from "./EventLog";
import { Rules } from "./Rules";
import {
  EMPTY_BUILDER, affordableDefenses, autoCompleteMove, buildCommit, clickCard, clickHex, clickRest, clickableHexes,
  describeBuilder, selectedAttackCard, strikeOrigin, sweepChoices, toggleSweep,
} from "./commitBuilder";
import type { BuilderState } from "./commitBuilder";

const CONTACT_EMAIL = "dev@bigreddev.info";

const DIFFICULTIES: { key: string; label: string; botHealth: number; blurb: string }[] = [
  { key: "glass", label: "Glass Joe", botHealth: 20, blurb: "Bot has 20 HP" },
  { key: "standard", label: "Standard", botHealth: 30, blurb: "Even fight, 30 HP each" },
  { key: "underdog", label: "Underdog", botHealth: 40, blurb: "Bot has 40 HP" },
];

const OPPONENTS: { bot: Bot; label: string; blurb: string }[] = [
  { bot: heuristicBot, label: "Heuristic Bot", blurb: "Play an AI who is trying to win" },
  { bot: randomBot, label: "Rando-Tron", blurb: "Throws whatever it feels like." },
];

export function App() {
  // `?vs=<index>` skips the opponent picker (handy for sharing links / testing).
  const [showRules, setShowRules] = useState(false);
  const params = new URLSearchParams(window.location.search);
  const [difficulty, setDifficulty] = useState(() => DIFFICULTIES.find((d) => d.key === params.get("difficulty")) ?? DIFFICULTIES[1]);
  const [match, setMatch] = useState<Match | null>(() => {
    const vs = params.get("vs");
    const o = vs !== null ? OPPONENTS[Number(vs)] : undefined;
    return o ? botMatch(o.bot, o.label, difficulty.botHealth, DEFAULT_CONFIG.maxHealth) : null;
  });

  // Network lobby state
  const [hostCode, setHostCode] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState<"host" | "join" | null>(null);
  const [netError, setNetError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  function cancelLobby() {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(null);
    setHostCode(null);
  }

  async function onHost() {
    setNetError(null);
    setBusy("host");
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      setMatch(await hostGame(setHostCode, ac.signal));
    } catch (e) {
      if ((e as Error).message !== "cancelled") setNetError((e as Error).message);
    } finally {
      setBusy(null);
      setHostCode(null);
    }
  }

  async function onJoin() {
    setNetError(null);
    setBusy("join");
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      setMatch(await joinGame(joinCode, ac.signal));
    } catch (e) {
      if ((e as Error).message !== "cancelled") setNetError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (!match) {
    return (
      <div className="app">
        <header>
          <h1>King of the Hexagon</h1>
          <button className="small" onClick={() => setShowRules(true)}>How to play</button>
        </header>
        {showRules && <Rules onClose={() => setShowRules(false)} />}
        <div className="welcome">
          <h2>Play a friend</h2>
          <div className="lobby">
            {busy === "host" ? (
              <div className="lobby-card">
                <span className="muted">Share this code</span>
                <div className="game-code">{hostCode ?? "…"}</div>
                <span className="muted">Waiting for your friend to join…</span>
                <button className="small" onClick={cancelLobby}>Cancel</button>
              </div>
            ) : (
              <div className="lobby-card">
                <button className="primary" onClick={onHost} disabled={busy !== null}>Create game</button>
                <span className="muted">You get a code to send them</span>
              </div>
            )}
            <div className="lobby-card">
              <form
                className="join-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  onJoin();
                }}
              >
                <input
                  className="code-input"
                  placeholder="GAME CODE"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  disabled={busy !== null}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                />
                <button className="primary" type="submit" disabled={busy !== null || joinCode.length < 6}>
                  {busy === "join" ? "Connecting…" : "Join"}
                </button>
              </form>
              {busy === "join" && <button className="small" onClick={cancelLobby}>Cancel</button>}
              <span className="muted">Enter a friend's code</span>
            </div>
          </div>
          {netError && <div className="error">{netError}</div>}

          <h2>Or fight the computer</h2>
          <div className="difficulties">
            {DIFFICULTIES.map((d) => (
              <button key={d.key} className={`difficulty ${difficulty.key === d.key ? "selected" : ""}`} onClick={() => setDifficulty(d)}>
                <strong>{d.label}</strong>
                <span className="muted">{d.blurb}</span>
              </button>
            ))}
          </div>
          <div className="opponents">
            {OPPONENTS.map((o) => (
              <button key={o.label} className="opponent" onClick={() => setMatch(botMatch(o.bot, o.label, difficulty.botHealth, DEFAULT_CONFIG.maxHealth))}>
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
  return (
    <Fight
      key={match.label + match.playerId}
      match={match}
      subtitle={match.sendChat ? "vs a friend" : difficulty.label}
      onQuit={() => {
        match.close();
        setMatch(null);
      }}
    />
  );
}

function Footer() {
  return (
    <footer className="muted">
      Questions or feedback? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    </footer>
  );
}

function Fight({ match, subtitle, onQuit }: { match: Match; subtitle: string; onQuit: () => void }) {
  const PLAYER = match.playerId;
  const OTHER = PLAYER === 0 ? 1 : 0;
  const [state, setState] = useState<GameState>(match.initial);
  const [builder, setBuilder] = useState<BuilderState>(EMPTY_BUILDER);
  const [lastEvents, setLastEvents] = useState<GameEvent[]>([]);
  const [handOpen, setHandOpen] = useState(true);
  const [showRules, setShowRules] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [opponentReady, setOpponentReady] = useState(false);
  const [disconnected, setDisconnected] = useState<string | null>(null);
  const [chat, setChat] = useState<{ from: "me" | "them"; text: string }[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    return match.subscribe((ev) => {
      switch (ev.type) {
        case "opponentCommitted":
          setOpponentReady(true);
          break;
        case "restarted":
          setState(ev.state);
          setBuilder(EMPTY_BUILDER);
          setLastEvents([]);
          setWaiting(false);
          setOpponentReady(false);
          break;
        case "disconnected":
          setDisconnected(ev.reason);
          break;
        case "chat":
          setChat((c) => [...c, { from: ev.from, text: ev.text }]);
          if (ev.from === "them") setUnread((u) => u + 1);
          break;
      }
    });
  }, [match]);

  const me = state.fighters[PLAYER];
  const cpu = state.fighters[OTHER];
  const gameOver = state.winner !== null || disconnected !== null;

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
      return gameOver || waiting || !cardUsable(state, PLAYER, c) || me.stamina < c.stamina;
    }),
    defense: me.hand.defense.map((_, i) => i).filter((i) => gameOver || waiting || !affordable.includes(i)),
    movement: me.hand.movement.map((_, i) => i).filter((i) => gameOver || waiting || !cardUsable(state, PLAYER, getCard(me.hand.movement[i]))),
  };

  async function onCommit() {
    if (!commit || commitError || gameOver || waiting) return;
    setWaiting(true);
    const before = state.log.length;
    const next = await match.submit(state, commit);
    setLastEvents(next.log.slice(before));
    setState(next);
    setBuilder(EMPTY_BUILDER);
    setWaiting(false);
    setOpponentReady(false);
    if (isMobile()) setLogOpen(true);
  }

  async function onNewGame() {
    setWaiting(true);
    const next = await match.restart();
    setState(next);
    setBuilder(EMPTY_BUILDER);
    setLastEvents([]);
    setWaiting(false);
    setOpponentReady(false);
  }

  const phaseText = state.phase === "ground" ? `GROUND · ${state.top === PLAYER ? "top" : "bottom"}` : "STANDING";

  return (
    <div className="app fight">
      <header>
        <div className="title-row">
          <h1>King of the Hexagon</h1>
          <span className="muted turn">T{state.turn + 1}/{state.config.maxTurns}</span>
          <span className={`phase-badge ${state.phase}`}>{phaseText}</span>
          <span className="muted turn subtitle">{subtitle}</span>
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
            effects={lastEvents.length ? { key: state.turn, events: lastEvents } : null}
          />
          {disconnected ? (
            <div className="result">
              {disconnected}
              <button className="primary" onClick={onQuit}>Back</button>
            </div>
          ) : gameOver ? (
            <div className="result">
              {state.winner === "draw" ? "Draw." : state.winner === PLAYER ? "You win!" : `${match.label} wins.`}
              <button className="primary" onClick={onNewGame} disabled={waiting}>{waiting ? "Waiting…" : "Rematch"}</button>
            </div>
          ) : null}
        </div>
        <div className={`side ${logOpen ? "open" : ""}`}>
          <button className="log-toggle small" onClick={() => setLogOpen((o) => !o)}>
            Last turn {logOpen ? "▾" : "▸"}
          </button>
          <EventLog state={state} events={lastEvents} />
          {match.sendChat && (
            <Chat
              lines={chat}
              open={chatOpen}
              unread={unread}
              onToggle={() => {
                setChatOpen((o) => !o);
                setUnread(0);
              }}
              onSend={(text) => match.sendChat!(text)}
            />
          )}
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
          <button className="primary" onClick={onCommit} disabled={!commit || !!commitError || gameOver || waiting}>
            {waiting ? "Waiting for opponent…" : "Commit"}
          </button>
          {commitError && <span className="error">{commitError}</span>}
          {!waiting && opponentReady && !gameOver && <span className="muted ready">Opponent has committed</span>}
        </div>
        <Hand
          fighter={me}
          selected={selected}
          disabled={disabled}
          restCount={builder.moves.filter(isRest).length}
          restDisabled={gameOver || waiting}
          onClick={(kind, i) => setBuilder((b) => autoCompleteMove(state, PLAYER, clickCard(state, PLAYER, b, kind, i)))}
          onRest={() => setBuilder((b) => clickRest(state, PLAYER, b))}
        />
      </div>
    </div>
  );
}

function Chat({ lines, open, unread, onToggle, onSend }: { lines: { from: "me" | "them"; text: string }[]; open: boolean; unread: number; onToggle: () => void; onSend: (t: string) => void }) {
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [lines, open]);
  return (
    <div className={`chat ${open ? "open" : ""}`}>
      <button className="small chat-toggle" onClick={onToggle}>
        Chat {unread > 0 && !open ? `(${unread})` : ""} {open ? "▾" : "▸"}
      </button>
      {open && (
        <>
          <div className="chat-lines">
            {lines.length === 0 && <p className="muted">Say hi.</p>}
            {lines.map((l, i) => (
              <p key={i} className={l.from}>
                <span className="who">{l.from === "me" ? "You" : "Friend"}:</span> {l.text}
              </p>
            ))}
            <div ref={endRef} />
          </div>
          <form
            className="chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              const t = draft.trim();
              if (!t) return;
              onSend(t.slice(0, 300));
              setDraft("");
            }}
          >
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Message…" maxLength={300} />
            <button className="small" type="submit" disabled={!draft.trim()}>Send</button>
          </form>
        </>
      )}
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
