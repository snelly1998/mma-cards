import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_CONFIG, GUARD_LABELS, cardUsable, getCard, validateCommit } from "../engine";
import { isCardMove, isRest, isStandUp, roundOf, totalTurns } from "../engine";
import type { CardKind, GameEvent, GameState, RoundEndView } from "../engine";
import { LADDER } from "../career/ladder";
import { deleteCareer, loadCareer, newCareer, recordFight, saveCareer, startFight as careerStartFight } from "../career/store";
import type { Career, FightResult, Method } from "../career/store";
import { botMatch } from "../match/botMatch";
import { tutorialMatch } from "../match/tutorialMatch";
import type { Match } from "../match/types";
import { hostGame, joinGame } from "../net/peerMatch";
import { ATTACK_GAP_MS, Board, MOVE_MS } from "./Board";
import { StatsModal } from "./StatsModal";
import { ROUND_SECONDS, computeStats, formatClock, secondsPerTurn } from "./stats";
import { isMuted, playBell, playClapper, playTurn, setMuted } from "./sound";
import { Hand } from "./Hand";
import { EventLog } from "./EventLog";
import { Rules } from "./Rules";
import { CareerHub, CareerStart } from "./CareerHub";
import { DIFFICULTIES } from "./difficulties";
import {
  EMPTY_BUILDER, affordableDefenses, autoCompleteMove, buildCommit, clickCard, clickHex, clickRest, clickableHexes,
  clickStandUp, describeBuilder, selectedAttackCard, strikeOrigin, sweepChoices, toggleSweep,
} from "./commitBuilder";
import type { BuilderState } from "./commitBuilder";
import { PixelFace, fighterFace } from "./PixelFace";
import { Coach, TUTORIALS, TUTORIAL_KINDS, TUTORIAL_START, commitAllowed, lessonFor } from "./Tutorial";
import type { TutorialKind, TutorialState } from "./Tutorial";

/** `?tutorial=ground|clinch` opens that tutorial; any other value (e.g. `?tutorial=1`) the striking one. */
function tutorialParam(p: URLSearchParams): TutorialKind | null {
  const t = p.get("tutorial");
  if (t === null) return null;
  return (TUTORIAL_KINDS as string[]).includes(t) ? (t as TutorialKind) : "striking";
}

const CONTACT_EMAIL = "dev@bigreddev.info";

/** What breaking a body area (taking it to 0) does for the rest of the round. */
const AREA_DEBUFF = {
  head: "Rocked — the chin's gone for this round: punches land flush (crits) until the cutman gets to work",
  body: "Winded — gassed until the bell: the only way to get stamina back is to take a breather (Rest)",
  legs: "Hobbled — the leg's dead until the bell: a step slower on every strike, and no lunging",
} as const;


export function App() {
  // `?vs=<index>` jumps straight into a fight with that rung of the career ladder, outside the career (handy for testing).
  const [showRules, setShowRules] = useState(false);
  const params = new URLSearchParams(window.location.search);
  const [rounds, setRounds] = useState(() => (params.get("rounds") === "5" ? 5 : 3));
  const [difficulty] = useState(() => DIFFICULTIES.find((d) => d.key === params.get("difficulty")) ?? DIFFICULTIES[1]);
  const [tutorial, setTutorial] = useState<TutorialKind | null>(() => tutorialParam(params));
  /** Landing page: pick a mode, then that mode's own panel. */
  const [screen, setScreen] = useState<"home" | "friend" | "career" | "tutorial">("home");
  const [match, setMatch] = useState<Match | null>(() => {
    const t = tutorialParam(params);
    if (t) return tutorialMatch(t);
    const vs = params.get("vs");
    const o = vs !== null ? LADDER[Number(vs)] : undefined;
    return o ? botMatch(o.bot, o.label, difficulty.botHealth, DEFAULT_CONFIG.maxHealth, rounds) : null;
  });
  /** The saved career (undefined while IndexedDB is still loading), and which ladder rung the current fight is. */
  const [career, setCareer] = useState<Career | null | undefined>(undefined);
  const [careerRung, setCareerRung] = useState<number | null>(null);
  useEffect(() => {
    loadCareer().then((c) => {
      // A career fight that never finished (tab closed, reloaded) goes down as thrown in.
      if (c?.inFight) {
        const { rung, opponent } = c.inFight;
        return updateCareer(recordFight(c, { rung, opponent, title: !!LADDER[rung]?.title, outcome: "loss", method: "towel" }));
      }
      setCareer(c);
    });
  }, []);

  function updateCareer(c: Career | null) {
    setCareer(c);
    if (c) saveCareer(c);
    else deleteCareer();
  }

  function startFight(m: Match, tutorialKind: TutorialKind | null = null, rung: number | null = null) {
    setTutorial(tutorialKind);
    setCareerRung(rung);
    setMatch(m);
  }

  function startCareerFight(rung: number) {
    if (!career) return;
    const c = LADDER[rung];
    updateCareer(careerStartFight(career, rung, c.label));
    startFight(botMatch(c.bot, c.label, DEFAULT_CONFIG.maxHealth, DEFAULT_CONFIG.maxHealth, c.rounds, career.name), null, rung);
  }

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
      startFight(await hostGame(setHostCode, ac.signal, rounds));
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
      startFight(await joinGame(joinCode, ac.signal));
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
          {screen === "home" && (
            <div className="menu">
              <button className="menu-card tutorial" onClick={() => setScreen("tutorial")}>
                <strong>Tutorials</strong>
                <span className="muted">Coached lessons: striking, the ground game, and the clinch.</span>
              </button>
              <button className="menu-card" onClick={() => setScreen("friend")}>
                <strong>Online</strong>
                <span className="muted">Share a game code and fight a friend over a direct connection.</span>
              </button>
              <button className="menu-card" onClick={() => setScreen("career")} disabled={career === undefined}>
                <strong>{career ? "Continue career" : "Start career"}</strong>
                <span className="muted">
                  {career
                    ? `${career.name} · ${career.wins}-${career.losses}-${career.draws}${career.beaten >= LADDER.length ? " · Champion" : ""}`
                    : "Make a name for yourself: work up the ladder from the regional scene to a title fight."}
                </span>
              </button>
            </div>
          )}

          {screen === "tutorial" && (
            <>
              <h2>Tutorials</h2>
              <div className="menu">
                {TUTORIAL_KINDS.map((k) => (
                  <button key={k} className="menu-card tutorial" onClick={() => startFight(tutorialMatch(k), k)}>
                    <strong>{TUTORIALS[k].title}</strong>
                    <span className="muted">{TUTORIALS[k].blurb}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {screen === "friend" && (
            <>
              <h2>Play a friend</h2>
              <RoundsPicker rounds={rounds} onChange={setRounds} note="The host's choice is used." />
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
            </>
          )}

          {screen === "career" &&
            (career ? (
              <CareerHub career={career} onFight={startCareerFight} onRetire={() => updateCareer(null)} />
            ) : (
              <CareerStart onStart={(name) => updateCareer(newCareer(name))} />
            ))}

          {screen !== "home" && (
            <button
              className="small back"
              onClick={() => {
                cancelLobby();
                setNetError(null);
                setScreen("home");
              }}
            >
              ← Back
            </button>
          )}
        </div>
        <Footer />
      </div>
    );
  }
  const contract = careerRung !== null ? LADDER[careerRung] : null;
  return (
    <Fight
      key={`${match.label}${match.playerId}${tutorial ?? ""}${careerRung ?? ""}`}
      match={match}
      subtitle={tutorial ? `${TUTORIALS[tutorial].title} tutorial` : match.sendChat ? "vs a friend" : contract ? contract.billing : difficulty.label}
      tutorial={tutorial}
      career={
        contract && career
          ? {
              playerName: career.name,
              title: contract.title ?? false,
              onResult: (r) => updateCareer(recordFight(career, { rung: careerRung!, opponent: contract.label, title: contract.title ?? false, ...r })),
            }
          : undefined
      }
      onNextTutorial={(k) => {
        match.close();
        startFight(tutorialMatch(k), k);
      }}
      onQuit={() => {
        match.close();
        setMatch(null);
        setTutorial(null);
        setCareerRung(null);
      }}
    />
  );
}

function RoundsPicker({ rounds, onChange, note }: { rounds: number; onChange: (n: number) => void; note?: string }) {
  const tpr = DEFAULT_CONFIG.turnsPerRound;
  return (
    <div className="difficulties rounds">
      {[3, 5].map((n) => (
        <button key={n} className={`difficulty ${rounds === n ? "selected" : ""}`} onClick={() => onChange(n)}>
          <strong>{n} rounds</strong>
          <span className="muted">{n * tpr} turns{note ? ` · ${note}` : ""}</span>
        </button>
      ))}
    </div>
  );
}

function Footer() {
  return (
    <footer className="muted">
      Questions or feedback? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    </footer>
  );
}

/** The tutorials run as a course: striking → clinch → ground, then a real fight against Coach. */
const NEXT_TUTORIAL: Record<TutorialKind, TutorialKind | null> = { striking: "clinch", clinch: "ground", ground: null };

/** A career fight: no rematches, and the result goes on your record. */
interface CareerFight {
  playerName: string;
  title: boolean;
  onResult: (r: Pick<FightResult, "outcome" | "method" | "mine" | "theirs">) => void;
}

function Fight({ match, subtitle, tutorial, career, onNextTutorial, onQuit }: {
  match: Match;
  subtitle: string;
  tutorial?: TutorialKind | null;
  career?: CareerFight;
  onNextTutorial?: (kind: TutorialKind) => void;
  onQuit: () => void;
}) {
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
  const [tut, setTut] = useState<TutorialState>(TUTORIAL_START);
  const [coachDone, setCoachDone] = useState(false);
  /** The stats sheet: opened from the header, or automatically between rounds (with a title). */
  const [statsSheet, setStatsSheet] = useState<{ round: number; title?: string } | null>(null);
  const [muted, setMutedState] = useState(isMuted);
  /** The round just ended: the clock sits at 0:00 (and the round number on the old round) until the sheet closes. */
  const [roundBreak, setRoundBreak] = useState(false);
  const clock = useFightClock(state, roundBreak);
  const timers = useRef<number[]>([]);
  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  // Opening bell. The fight screen always opens from a click, so the browser lets audio start.
  const rang = useRef(false);
  useEffect(() => {
    if (rang.current) return; // StrictMode runs effects twice in dev
    rang.current = true;
    playBell(1);
  }, []);
  const lesson = tutorial && !coachDone ? lessonFor(tutorial, tut) : undefined;
  /** All lessons played and the player hasn't dismissed the wrap-up yet. */
  const tutorialOver = tutorial && !coachDone && !lesson;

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
          setRoundBreak(false);
          playBell(1);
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
  const gameOver = state.winner !== null || disconnected !== null;
  // Put a finished career fight on the record as soon as it ends, so it counts even if the tab is closed.
  const recorded = useRef(false);
  function recordCareer(outcome: "win" | "loss" | "draw", method: Method) {
    if (!career || recorded.current) return;
    recorded.current = true;
    const [whole] = computeStats(state);
    career.onResult({ outcome, method, mine: whole[PLAYER], theirs: whole[OTHER] });
  }
  useEffect(() => {
    if (state.winner === null) return;
    const end = state.log.find((e) => e.type === "gameOver");
    const method: Method = end?.type === "gameOver" && (end.reason === "KO" || end.reason === "submission") ? end.reason : "decision";
    recordCareer(state.winner === "draw" ? "draw" : state.winner === PLAYER ? "win" : "loss", method);
  }, [state.winner]);

  function throwInTheTowel() {
    if (!window.confirm(`Throw in the towel? This goes on ${career!.playerName}'s record as a loss to ${match.label}.`)) return;
    recordCareer("loss", "towel");
    onQuit();
  }
  // Between rounds the board and fighter cards hold the picture from the bell until the stats sheet is closed; the
  // real state (next round's hands, fighters back in their corners) takes over after that.
  const view = useMemo(() => {
    const bell = roundBreak ? lastEvents.find((e) => e.type === "roundStart") : undefined;
    return bell?.type === "roundStart" ? atTheBell(state, bell.bell) : state;
  }, [state, roundBreak, lastEvents]);
  // The last turn's strike replay, until a round reset has moved everyone off the hexes it was drawn on.
  const replay = lastEvents.length > 0 && (roundBreak || !lastEvents.some((e) => e.type === "roundStart"));

  const { hexes: clickable, role } = useMemo(() => (roundBreak ? { hexes: [], role: null } : clickableHexes(state, PLAYER, builder)), [state, builder, roundBreak]);

  const attackCard = selectedAttackCard(state, PLAYER, builder);
  const commit = buildCommit(builder);
  const commitError = commit ? validateCommit(state, PLAYER, commit) : null;
  // In the tutorial the cards are only live during the "act" step, and only the lesson's own play may be committed.
  const tutorialLocked = lesson !== undefined && tut.mode !== "act";
  const offTask = lesson !== undefined && tut.mode === "act" && commit !== null && !commitAllowed(state, tutorial!, tut, commit);
  const tutorialBlocks = tutorialLocked || offTask;
  // What the current lesson wants clicked next, recomputed as the commit is built up.
  const hint = lesson && tut.mode === "act" ? lesson.highlight(state, builder) : null;

  const selected: Record<CardKind, number[]> = {
    attack: builder.attack ? [builder.attack.cardIndex] : [],
    defense: builder.defenseIndex !== null ? [builder.defenseIndex] : [],
    movement: [
      ...builder.moves.flatMap((m) => (isCardMove(m) ? [m.cardIndex] : [])),
      ...(builder.pendingMoveCard !== null ? [builder.pendingMoveCard] : []),
    ],
  };
  const affordable = affordableDefenses(state, PLAYER, builder);
  const disabled: Record<CardKind, number[]> = {
    attack: me.hand.attack.map((_, i) => i).filter((i) => {
      const c = getCard(me.hand.attack[i]);
      return gameOver || waiting || tutorialLocked || !cardUsable(state, PLAYER, c) || me.stamina < c.stamina;
    }),
    defense: me.hand.defense.map((_, i) => i).filter((i) => gameOver || waiting || tutorialLocked || !affordable.includes(i)),
    movement: me.hand.movement.map((_, i) => i).filter((i) => gameOver || waiting || tutorialLocked || !cardUsable(state, PLAYER, getCard(me.hand.movement[i]))),
  };

  async function onCommit() {
    if (!commit || commitError || gameOver || waiting || roundBreak) return;
    setWaiting(true);
    const before = state.log.length;
    const next = await match.submit(state, commit);
    const events = next.log.slice(before);
    setLastEvents(events);
    setState(next);
    afterTurnSounds(next, events);
    setBuilder(EMPTY_BUILDER);
    setWaiting(false);
    setOpponentReady(false);
    if (tutorial) setTut((t) => ({ ...t, mode: "debrief", page: 0 }));
    if (isMobile()) setLogOpen(true);
  }

  /** Next / Back through the coaching pages; the last debrief page moves on to the next lesson. */
  function coachNext() {
    if (!lesson) return;
    const pages = tut.mode === "brief" ? lesson.brief : lesson.debrief;
    if (tut.page < pages.length - 1) return setTut({ ...tut, page: tut.page + 1 });
    if (tut.mode === "brief") return setTut({ ...tut, mode: "act" });
    setTut({ turn: tut.turn + 1, mode: "brief", page: 0 });
  }

  /** Impacts in time with the replay; then the bell at a round's end (and the stats sheet), or the clapper before the last turn. */
  function afterTurnSounds(next: GameState, events: GameEvent[]) {
    const end = playTurn(events, MOVE_MS, ATTACK_GAP_MS);
    const tpr = next.config.turnsPerRound;
    const roundEnded = events.some((e) => e.type === "roundStart");
    if (next.winner !== null) {
      playBell(3, end + 250);
    } else if (roundEnded) {
      setRoundBreak(true);
      playBell(3, end + 250);
      const finished = roundOf(next.config, next.turn) - 1;
      later(end + 1600, () => setStatsSheet({ round: finished, title: `Round ${finished} in the books` }));
    } else if (next.turn % tpr === tpr - 1) {
      playClapper(end + 300); // ten seconds left: the last turn of the round is next
    }
  }

  function closeStats() {
    // Closing the between-rounds sheet starts the next round.
    if (statsSheet?.title && roundBreak) {
      setRoundBreak(false);
      playBell(1);
    }
    setStatsSheet(null);
  }

  async function onNewGame() {
    setWaiting(true);
    const next = await match.restart();
    setState(next);
    setBuilder(EMPTY_BUILDER);
    setLastEvents([]);
    setTut(TUTORIAL_START);
    setRoundBreak(false);
    setStatsSheet(null);
    playBell(1);
    setCoachDone(false);
    setWaiting(false);
    setOpponentReady(false);
  }

  const phaseText =
    view.phase === "ground"
      ? `GROUND · ${view.top === PLAYER ? (view.mount ? "mount" : "top") : view.mount ? "mounted" : "bottom"}`
      : view.phase === "clinch"
        ? `CLINCH · ${view.top === PLAYER ? "dominant" : "on the cage"}`
        : view.fighters[PLAYER].downed
          ? "STANDING · you're down"
          : "STANDING";
  const cfg = state.config;
  const turnInRound = (state.turn % cfg.turnsPerRound) + 1;

  return (
    <div className="app fight">
      <header>
        <div className="title-row">
          <h1>King of the Hexagon</h1>
          <span className={`fight-clock ${clock.seconds <= 30 && !gameOver ? "low" : ""}`} title={`Turn ${turnInRound} of ${cfg.turnsPerRound} this round · turn ${state.turn + 1} of ${totalTurns(cfg)} · each turn is ${secondsPerTurn(state)}s`}>
            <span className="muted">R{clock.round}/{cfg.rounds}</span> {formatClock(clock.seconds)}
          </span>
          <span className={`phase-badge ${view.phase}`}>{phaseText}</span>
          <span className="muted turn subtitle">{subtitle}</span>
          <span className="spacer" />
          <button className="small" onClick={() => setStatsSheet({ round: 0 })}>Stats</button>
          <button className="small" onClick={() => setShowRules(true)}>Rules</button>
          <button
            className="small"
            aria-label={muted ? "Unmute sound" : "Mute sound"}
            title={muted ? "Sound off" : "Sound on"}
            onClick={() => {
              setMuted(!muted);
              setMutedState(!muted);
            }}
          >
            {muted ? "🔇" : "🔊"}
          </button>
          {!career && <button className="small" onClick={onNewGame}>New fight</button>}
          {career && !gameOver ? (
            <button className="small danger" onClick={throwInTheTowel}>Throw in the towel</button>
          ) : (
            <button className="small" onClick={onQuit}>{career ? "Hub" : "Opponent"}</button>
          )}
        </div>
        {showRules && <Rules onClose={() => setShowRules(false)} />}
        {statsSheet && <StatsModal state={state} playerId={PLAYER} initialRound={statsSheet.round} title={statsSheet.title} onClose={closeStats} />}
        <div className="status">
          {[view.fighters[PLAYER], view.fighters[OTHER]].map((f) => (
            <div key={f.id} className={`fighter-card f${f.id}`}>
              <PixelFace src={fighterFace(f, cfg)} scale={2} className="portrait" />
              <div className="fighter-info">
                <div className="fighter-name">
                  <strong>{f.name}</strong>
                  <span className="muted">
                    {f.guard ? `guarding ${GUARD_LABELS[f.guard]}` : "no guard"}
                    {view.phase === "ground" && ` · ${view.top === f.id ? (view.mount ? "mount" : "top") : "bottom"}`}
                    {view.phase === "clinch" && ` · ${view.top === f.id ? "dominant" : "on the cage"}`}
                  </span>
                </div>
                <Bar label="HP" value={f.health} max={f.maxHealth} cls="hp" />
                <Bar label="STA" value={f.stamina} max={cfg.maxStamina} cls="sta" />
                <div className="areas">
                  {(["head", "body", "legs"] as const).map((a) => (
                    <div key={a} className={`area ${f.broken[a] ? "broken" : ""}`} title={AREA_DEBUFF[a]}>
                      <span className="area-label">{a}</span>
                      <div className="bar-track"><div className="bar-fill area-fill" style={{ width: `${(100 * f.areas[a]) / cfg.areaHealth}%` }} /></div>
                      <span className="bar-num">{f.areas[a]}</span>
                    </div>
                  ))}
                </div>
                {(f.downed || f.broken.head || f.broken.body || f.broken.legs) && (
                  <div className="conditions">
                    {f.downed && <span className="cond down" title="On the canvas: get up before they pounce — a punch while you're down puts them on top, in mount unless you guard it">DOWN</span>}
                    {f.broken.head && <span className="cond" title={AREA_DEBUFF.head}>ROCKED</span>}
                    {f.broken.body && <span className="cond" title={AREA_DEBUFF.body}>WINDED</span>}
                    {f.broken.legs && <span className="cond" title={AREA_DEBUFF.legs}>HOBBLED</span>}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </header>

      <div className="main">
        <div className="board-wrap">
          <Board
            state={view}
            playerId={PLAYER}
            clickable={clickable}
            clickableRole={role}
            attackPreview={attackCard && builder.attack ? { width: attackCard.width, range: attackCard.range, sweep: builder.attack.sweep, anchor: builder.attack.anchor, origin: strikeOrigin(state, PLAYER, builder) } : null}
            plannedMoves={builder.moves.flatMap((m) => (isCardMove(m) ? [m.dest] : []))}
            hintHexes={hint?.hexes}
            onHexClick={(h) => setBuilder((b) => clickHex(state, PLAYER, b, h))}
            effects={replay ? { key: state.turn, events: lastEvents } : null}
          />
          {disconnected ? (
            <div className="result">
              {disconnected}
              <button className="primary" onClick={onQuit}>Back</button>
            </div>
          ) : gameOver && tutorial ? (
            // The graduation fight is over: that's the end of the course.
            <div className="result">
              {state.winner === "draw" ? "Draw." : state.winner === PLAYER ? "You beat Coach!" : `${match.label} wins.`}
              <span className="muted" style={{ fontSize: 13, fontWeight: "normal" }}>Tutorial complete — you're ready for a real opponent.</span>
              <button className="primary" onClick={onQuit}>Back to main menu</button>
            </div>
          ) : gameOver && career ? (
            <div className="result">
              {state.winner === "draw"
                ? "Draw."
                : state.winner === PLAYER
                  ? career.title
                    ? `And new… ${career.playerName} is the champion! 🏆`
                    : `${career.playerName} wins!`
                  : `${match.label} wins.`}
              <span className="muted" style={{ fontSize: 13, fontWeight: "normal" }}>
                {state.winner === PLAYER ? "The promotion has a new contract waiting." : "Back to the gym. You can take this fight again."}
              </span>
              <button className="primary" onClick={onQuit}>Back to the hub</button>
            </div>
          ) : gameOver ? (
            <div className="result">
              {state.winner === "draw" ? "Draw." : state.winner === PLAYER ? "You win!" : `${match.label} wins.`}
              <button className="primary" onClick={onNewGame} disabled={waiting}>{waiting ? "Waiting…" : "Rematch"}</button>
            </div>
          ) : tutorialOver && NEXT_TUTORIAL[tutorial] ? (
            <div className="result">
              {TUTORIALS[tutorial].title} tutorial complete.
              <span className="muted" style={{ fontSize: 13, fontWeight: "normal" }}>
                Next up: the {TUTORIALS[NEXT_TUTORIAL[tutorial]!].title.toLowerCase()} — {TUTORIALS[NEXT_TUTORIAL[tutorial]!].blurb}
              </span>
              <div className="coach-foot">
                <button className="small" onClick={onQuit}>Back to menu</button>
                <button className="primary" onClick={() => onNextTutorial?.(NEXT_TUTORIAL[tutorial]!)}>
                  Start {TUTORIALS[NEXT_TUTORIAL[tutorial]!].title.toLowerCase()} tutorial
                </button>
              </div>
            </div>
          ) : tutorialOver ? (
            <div className="result">
              That's every lesson.
              <span className="muted" style={{ fontSize: 13, fontWeight: "normal" }}>Now finish the fight — Coach fights back for real from here.</span>
              <button className="primary" onClick={() => setCoachDone(true)}>Finish the fight</button>
            </div>
          ) : null}
        </div>
        <div className={`side ${logOpen ? "open" : ""}`}>
          {lesson && (
            <Coach
              kind={tutorial!}
              lesson={lesson}
              tut={tut}
              offTask={offTask}
              onBack={() => setTut({ ...tut, page: Math.max(0, tut.page - 1) })}
              onNext={coachNext}
              onReread={() => setTut({ ...tut, mode: "brief", page: 0 })}
              onSkip={() => setCoachDone(true)}
            />
          )}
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
          <button className="primary" onClick={onCommit} disabled={!commit || !!commitError || gameOver || waiting || roundBreak || tutorialBlocks}>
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
          restDisabled={gameOver || waiting || tutorialLocked}
          standUp={me.downed ? { selected: builder.moves.some(isStandUp), cost: cfg.standUpStamina, disabled: gameOver || waiting || tutorialLocked || me.stamina < cfg.standUpStamina, onClick: () => setBuilder((b) => clickStandUp(state, PLAYER, b)) } : undefined}
          hint={hint?.cards}
          onClick={(kind, i) => setBuilder((b) => autoCompleteMove(state, PLAYER, clickCard(state, PLAYER, b, kind, i)))}
          onRest={() => setBuilder((b) => clickRest(state, PLAYER, b))}
        />
      </div>
    </div>
  );
}

/** The state with the board as it stood when the bell rang (positions, guards, body areas), before the corners reset. */
function atTheBell(state: GameState, bell: RoundEndView): GameState {
  return {
    ...state,
    phase: bell.phase,
    top: bell.top,
    mount: bell.mount,
    fighters: [{ ...state.fighters[0], ...bell.fighters[0] }, { ...state.fighters[1], ...bell.fighters[1] }],
  };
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

/**
 * The round clock: each turn is an equal slice of a 5:00 round. After a turn resolves it counts down to the new time
 * over about a second; at a round break it runs down to 0:00 and holds there.
 */
function useFightClock(state: GameState, roundBreak: boolean): { round: number; seconds: number } {
  const cfg = state.config;
  const tpr = cfg.turnsPerRound;
  const per = secondsPerTurn(state);
  // Stopped on the last turn of a round (a finish on the bell) the clock reads 0:00, not the next round's 5:00.
  const endedOnBell = roundBreak || (state.winner !== null && state.turn % tpr === 0 && state.turn > 0);
  const target = endedOnBell ? 0 : ROUND_SECONDS - (state.turn % tpr) * per;
  const round = endedOnBell ? roundOf(cfg, state.turn - 1) : Math.min(roundOf(cfg, state.turn), cfg.rounds);
  const [shown, setShown] = useState(target);
  const shownRef = useRef(target);
  useEffect(() => {
    const from = shownRef.current;
    // A new round (or a new fight) jumps straight up; time running out is animated.
    if (target >= from) {
      shownRef.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const DURATION = 1000;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION);
      shownRef.current = from + (target - from) * t;
      setShown(shownRef.current);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return { round, seconds: shown };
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
