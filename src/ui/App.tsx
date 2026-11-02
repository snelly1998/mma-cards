import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_CONFIG, GUARD_LABELS, PERK_INDEX, attackArc, cardUsable, getCard, validateCommit } from "../engine";
import { isCardMove, isRest, isStandUp, roundOf, totalTurns } from "../engine";
import type { AttackCard, CardKind, Commit, Decision, FighterId, GameEvent, GameState, RoundEndView } from "../engine";
import { STYLE_BOTS, heuristicBot, randomBot } from "../ai";
import { PLAYER, champion, fighter, isInternational, monthLabel, monthOf, playerBout, tellChance, cpuBuild, cpuFighter } from "../career/circuit";
import { veteranLook } from "../career/wear";
import { activeSport, declineAbcd, enterAbcd, signAbcdRound, activeWorlds, declineWorlds, enterWorlds, signWorldsMatch, changeGym, changeWeightClass, deleteCareer, signSportFight, signSuperfight, declineSuperfight, signShortNotice, declineShortNotice, sitOutFight, dismissNotice, fightProgress, learnMove, levelMove, loadCareer, newCareer, fightBuild, fightPower, setHardCamp, retireInto, recordFight, recordSummary, saveCareer, setMoveCopies, signFight, toggleCareerPerk, signWith, spendPoint, takeMic, signSponsor, declineSponsor, playerCorner, hireCrew, releaseCrew } from "../career/store";
import { cornerBonus, sportCrew } from "../career/crew";
import { fightDeck } from "../career/moves";
import { WORLDS_ROUNDS, sportDeck, sportKit, sportLabel, sportRounds } from "../career/sport";
import { superfightBot, superfightPerks, superfightRounds, superfightTag } from "../career/superfights";
import { ROUNDS, abcdNext } from "../career/abcd";
import type { Career, FightResult, Method, MicChoice } from "../career/store";
import { cardName, countryFor, fromText, leagueName } from "../career/places";
import { gameLogo, leagueLogo, sportLogo } from "./floorLogo";
import type { FloorLogo } from "./floorLogo";
import type { Home } from "../career/places";
import type { Sport } from "../career/sport";
import { botMatch, watchMatch } from "../match/botMatch";
import { boutProgress, corner, deleteGym, gymLook, loadGym, newGym, recordBout, rosterFighter, saveGym } from "../career/gymMode";
import type { GymBout, GymSave } from "../career/gymMode";
import type { CircuitFighter, Level } from "../career/circuit";
import { GymHub, GymStart } from "./GymHub";
import { tutorialMatch } from "../match/tutorialMatch";
import type { Match } from "../match/types";
import { hostGame, joinGame } from "../net/peerMatch";
import { ATTACK_GAP_MS, Board, MOVE_MS } from "./Board";
import { StatsModal } from "./StatsModal";
import { Scorecards, totalsText, verdictText } from "./Scorecards";
import type { AnnouncerLine } from "./Scorecards";
import { nicknameOf, setNickname } from "../career/nicknames";
import { ANNOUNCER_LEAVE_AT_MS, CELEBRATE_MS, CORNER_SCENE_MS, CORNER_SIT_MS, RED_WALK_AT_MS, ROUND_START_MS, WALKOUT_MS, submissionOut } from "./fightNight";
import type { Scene } from "./fightNight";
import { computeStats, endTime, formatClock, roundSeconds, secondsPerTurn } from "./stats";
import { isMuted, playBell, playClapper, playTurn, setMuted, startCrowd, stopCrowd } from "./sound";
import { Hand } from "./Hand";
import { Crowd } from "./Crowd";
import { EventLog, FightTally } from "./EventLog";
import { TitleHero } from "./TitleHero";
import { boothOn, setBoothOn, setTipsOn, tipsOn, turnNote } from "./turnNotes";
import { Booth } from "./Booth";
import { commentary } from "./commentary";
import { Rules } from "./Rules";
import { CardResults, CareerHub, CareerStart, MicCard } from "./CareerHub";
import { ShareCard, bigWin, posterOf } from "./SharePoster";
import { DIFFICULTIES } from "./difficulties";
import {
  EMPTY_BUILDER, affordableDefenses, autoCompleteMove, buildCommit, clickCard, clickHex, clickRest, clickableHexes,
  aimingAttack, clickStandUp, describeBuilder, selectedAttackCard, strikeOrigin, sweepChoices, toggleSweep,
} from "./commitBuilder";
import type { BuilderState } from "./commitBuilder";
import { PixelFace, fighterFace } from "./PixelFace";
import { Spotlight } from "./Tutorial";
import { LoadingScreen, Spinner, useScreenReady } from "./Loading";
import { TUTORIALS, TUTORIAL_KINDS, TUTORIAL_START, actTip, lessonStart, prepareLesson } from "./lessons";
import type { Tip, TutorialKind, TutorialState } from "./lessons";
import { EDGE, venueOf } from "./venue";

/** `?tutorial=advanced` opens that course; any other value (e.g. `?tutorial=1`) the basics. */
function tutorialParam(p: URLSearchParams): TutorialKind | null {
  const t = p.get("tutorial");
  if (t === null) return null;
  return (TUTORIAL_KINDS as string[]).includes(t) ? (t as TutorialKind) : "basic";
}

/**
 * `&logo=<league>` paints that league's logo on the floor of a `?vs=` fight (handy for checking them): amateur, regional,
 * snellator, two, uhc, or a sport's (boxing, money, wrestling, gold, worlds, bjj, superfight, abcd); `&home=Canada/Ontario`
 * says where the amateur and regional leagues are.
 */
function logoParam(p: URLSearchParams): FloorLogo | null {
  const which = p.get("logo");
  if (!which) return null;
  const [country = "Canada", region = "Ontario"] = (p.get("home") ?? "").split("/").filter(Boolean);
  const home = { country, region };
  if (which === "amateur" || which === "regional" || which === "snellator" || which === "two" || which === "uhc") return leagueLogo(home, which);
  const sports: Record<string, Parameters<typeof sportLogo>> = {
    boxing: ["boxing", { home }],
    money: ["boxing", { home, boss: true }],
    wrestling: ["wrestling", { home }],
    gold: ["wrestling", { home, boss: true }],
    worlds: ["wrestling", { home, worlds: true }],
    bjj: ["bjj", { home }],
    superfight: ["bjj", { home, boss: true }],
    abcd: ["bjj", { home, event: true }],
  };
  return sports[which] ? sportLogo(...sports[which]) : gameLogo();
}

const CONTACT_EMAIL = "dev@bigreddev.info";

/** What breaking a body area (taking it to 0) does for the rest of the round. */
const AREA_DEBUFF = {
  head: "Rocked — the chin's gone for this round: punches land flush (crits) until the cutman gets to work",
  body: "Winded — gassed until the bell: the only way to get stamina back is to take a breather (Rest)",
  legs: "Hobbled — the leg's dead until the bell: a step slower on every strike, and no lunging",
} as const;


/** `?vs=<index>` opponents: the random bot, the circuit styles, then the heuristic bot. */
const TEST_BOTS = [randomBot, ...STYLE_BOTS, heuristicBot];

export function App() {
  // `?vs=<index>` jumps straight into a fight with one of the bots, outside the career (handy for testing).
  const [showRules, setShowRules] = useState(false);
  const params = new URLSearchParams(window.location.search);
  const [rounds, setRounds] = useState(() => (params.get("rounds") === "5" ? 5 : 3));
  const [difficulty] = useState(() => DIFFICULTIES.find((d) => d.key === params.get("difficulty")) ?? DIFFICULTIES[1]);
  const [tutorial, setTutorial] = useState<TutorialKind | null>(() => tutorialParam(params));
  /** Landing page: pick a mode, then that mode's own panel. */
  const [screen, setScreen] = useState<"home" | "friend" | "career" | "tutorial" | "gym">("home");
  const [match, setMatch] = useState<Match | null>(() => {
    const t = tutorialParam(params);
    if (t) return tutorialMatch(t);
    const vs = params.get("vs");
    const bot = vs !== null ? TEST_BOTS[Number(vs)] : undefined;
    // `&rules=boxing`, `&rules=wrestling` or `&rules=bjj` fights it under that sport's rules (in the ring, or on the mat).
    const rules = params.get("rules");
    const ruleset = rules === "boxing" || rules === "wrestling" || rules === "bjj" ? rules : "mma";
    return bot ? botMatch(bot, bot.name, difficulty.botHealth, DEFAULT_CONFIG.maxHealth, rounds, undefined, undefined, undefined, undefined, undefined, difficulty.tellChance, undefined, ruleset) : null;
  });
  /** The saved career (undefined while IndexedDB is still loading), and the career bout being fought, if any. */
  const [career, setCareer] = useState<Career | null | undefined>(undefined);
  const [careerBout, setCareerBout] = useState<CareerBout | null>(null);
  /** Making the next fighter, to start in the same world once the current one retires. */
  const [retiring, setRetiring] = useState(false);
  useEffect(() => {
    loadCareer().then((c) => {
      // A career fight left unfinished (tab closed, reloaded) waits on the hub to be resumed, and one signed but not
      // started waits to be advanced to, unless it's from an old save that didn't keep the fight: that goes down as
      // thrown in.
      if (c?.inFight && !c.inFight.state && !c.inFight.signed) {
        const { opponent, title } = c.inFight;
        return updateCareer(recordFight(c, { opponent, title, outcome: "loss", method: "towel" }));
      }
      setCareer(c);
    });
  }, []);

  /** The saved gym (undefined while it's loading), and the bout of one of its fighters on screen, if any. */
  const [gym, setGym] = useState<GymSave | null | undefined>(undefined);
  // As it was when it started: the last bout of a card finishes the card, and the bouts are gone from the gym.
  const [gymBout, setGymBout] = useState<{ fighterId: string; mode: "fight" | "watch"; bout: GymBout; card: number; me: CircuitFighter; them: CircuitFighter; defending: boolean } | null>(null);
  useEffect(() => {
    loadGym().then(setGym);
  }, []);

  function updateGym(g: GymSave | null) {
    setGym(g);
    if (g) saveGym(g);
    else deleteGym();
  }

  /** Work a fighter's corner and fight their bout, or watch it, picking it back up if it was left part way. */
  function startGymBout(fighterId: string, mode: "fight" | "watch") {
    const b = gym?.bouts?.find((x) => x.fighter === fighterId);
    const mine = gym && rosterFighter(gym, fighterId);
    if (!gym || !b || !mine || b.result) return;
    const [me, them] = [fighter(gym.circuit, b.fighter)!, fighter(gym.circuit, b.opponent)!];
    const resume = b.mode === mode ? b.state : undefined;
    const [red, blue] = [corner(gym, b.fighter), corner(gym, b.opponent)];
    const m = mode === "fight"
      ? botMatch(blue.bot, them.name, cpuBuild(them), cpuBuild(me), b.rounds, me.name, gymLook(gym, me.id, me.look), gymLook(gym, them.id, them.look), resume, fightDeck(mine.moves), tellChance(them), mine.moves.perks, "mma", blue.perks, 0, red.corner, blue.corner)
      : watchMatch(
          { ...red, name: me.name, build: cpuBuild(me), look: gymLook(gym, me.id, me.look) },
          { ...blue, name: them.name, build: cpuBuild(them), look: gymLook(gym, them.id, them.look) },
          b.rounds,
          resume,
        );
    updateGym(boutProgress(gym, fighterId, mode, m.initial));
    setGymBout({ fighterId, mode, bout: b, card: gym.circuit.card!.number, me, them, defending: champion(gym.circuit, b.level) === me.id });
    startFight(m);
  }

  function updateCareer(c: Career | null) {
    setCareer(c);
    if (c) saveCareer(c);
    else deleteCareer();
  }

  function startFight(m: Match, tutorialKind: TutorialKind | null = null, bout: CareerBout | null = null) {
    setTutorial(tutorialKind);
    setCareerBout(bout);
    setMatch(m);
  }

  /** Sign to fight one of the opponents on offer: the card in between is fought, and the hub shows how it went. */
  function signCareerFight(opponentId: string) {
    if (!career || career.inFight) return;
    updateCareer(signFight(career, opponentId));
  }

  /** Advance to the fight you've signed, or pick the one already on back up where it was left. */
  function startCareerFight() {
    if (!career?.inFight) return;
    const { opponentId, opponent, title, state: resume } = career.inFight;
    const abcd = career.inFight.abcd && abcdNext(career.abcd);
    if (abcd) {
      const kit = sportKit("bjj", abcd);
      const m = botMatch(kit.bot, abcd.name, kit.build, fightBuild(career), abcd.rounds, career.name, career.look, abcd.look, resume, sportDeck(career.moves, "bjj"), abcd.tell, career.moves.perks, "bjj", kit.perks, fightPower(career, false), playerCorner(career), cornerBonus(sportCrew(career.abcd!.run!.won)));
      updateCareer(fightProgress(career, m.initial));
      startFight(m, null, { opponent, opponentId, title, card: career.circuit.held, defending: false, sport: "bjj", event: `ABCD ${career.abcd!.run!.year} · ${ROUNDS[career.abcd!.run!.won]}` });
      return;
    }
    const worlds = career.inFight.worlds && activeWorlds(career);
    if (worlds) {
      const them = worlds.next;
      const kit = sportKit("wrestling", them);
      const m = botMatch(kit.bot, them.name, kit.build, fightBuild(career), them.rounds, career.name, career.look, them.look, resume, sportDeck(career.moves, "wrestling"), them.tell, career.moves.perks, "wrestling", kit.perks, fightPower(career, false), playerCorner(career), cornerBonus(sportCrew(worlds.round)));
      updateCareer(fightProgress(career, m.initial));
      startFight(m, null, { opponent, opponentId, title, card: career.circuit.held, defending: false, sport: "wrestling", boss: true, worlds: `${worlds.year} World Championships · ${WORLDS_ROUNDS[worlds.round].label}` });
      return;
    }
    const superfight = career.inFight.superfight && career.superfights?.offer;
    if (superfight) {
      const them = superfight.opponent;
      const m = botMatch(superfightBot(superfight), them.name, them.health, fightBuild(career), superfightRounds(superfight), career.name, career.look, them.look, resume, sportDeck(career.moves, "boxing"), them.tell, career.moves.perks, "boxing", superfightPerks(superfight), fightPower(career, false), playerCorner(career), cornerBonus(sportCrew(0, !!them.boss)));
      updateCareer(fightProgress(career, m.initial));
      startFight(m, null, { opponent, opponentId, title, card: career.circuit.card!.number, defending: false, sport: "boxing", boss: !!them.boss, tag: superfightTag(superfight) });
      return;
    }
    const sport = career.inFight.sport && activeSport(career);
    if (sport) {
      const them = sport.next;
      const kit = sportKit(sport.sport, them);
      const m = botMatch(kit.bot, them.name, kit.build, fightBuild(career), sportRounds(sport.sport, them), career.name, career.look, them.look, resume, sportDeck(career.moves, sport.sport), them.tell, career.moves.perks, sport.sport, kit.perks, fightPower(career, false), playerCorner(career), cornerBonus(sportCrew(sport.wins, !!them.boss)));
      updateCareer(fightProgress(career, m.initial));
      startFight(m, null, { opponent, opponentId, title, card: career.circuit.card!.number, defending: false, sport: sport.sport, boss: !!them.boss });
      return;
    }
    const them = fighter(career.circuit, opponentId)!;
    // A short-notice fight isn't on your league's card: three rounds, in the league above.
    const short = !!career.inFight.shortNotice;
    const rounds = short ? 3 : playerBout(career.circuit)!.rounds;
    const cpu = cpuFighter(career.circuit, them);
    const m = botMatch(cpu.bot, them.name, cpuBuild(them), fightBuild(career), rounds, career.name, career.look, veteranLook(career.circuit, them.id) ?? them.look, resume, fightDeck(career.moves), tellChance(them), career.moves.perks, "mma", cpu.perks, fightPower(career), playerCorner(career), cpu.corner, cpu.power ?? 0);
    updateCareer(fightProgress(career, m.initial));
    startFight(m, null, { opponent, opponentId, title, card: career.circuit.card!.number, defending: !short && champion(career.circuit) === PLAYER, ...(short && { level: them.level, tag: "Short notice" }) });
  }

  /** Give up the unfinished fight from the hub: a loss by towel, with the numbers from as far as it got. */
  function towelUnfinished() {
    if (!career?.inFight) return;
    const { opponent, title, state } = career.inFight;
    const [whole] = state ? computeStats(state) : [];
    updateCareer(recordFight(career, { opponent, title, outcome: "loss", method: "towel", mine: whole?.[0], theirs: whole?.[1], ...(state && endTime(state)) }));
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
          {/* On the title screen the poster carries the name. */}
          <h1 className={screen === "home" ? "home-title" : undefined}>King of the Hexagon</h1>
          <button className="small" onClick={() => setShowRules(true)}>How to play</button>
        </header>
        {showRules && <Rules onClose={() => setShowRules(false)} />}
        {/* The career hub is its own game screen: pinned to the top, with its own way back to the menu. */}
        <div className={`welcome ${(screen === "career" && career && !retiring) || (screen === "gym" && gym) ? "welcome-career" : ""}`}>
          {screen === "home" && <TitleHero look={career?.look} version={VERSION} />}
          {screen === "home" && (
            // Game-menu buttons: the career first and biggest, the rest stacked under it. Only a save in progress gets a
            // line of its own under its button.
            <div className="home-menu">
              <button className="arcade-btn primary" onClick={() => setScreen("career")} disabled={career === undefined}>
                {career === undefined ? <Spinner small /> : career ? "Continue career" : "Start career"}
                {career && (
                  <span className="arcade-sub">
                    {career.inFight
                      ? `${career.name} · fight with ${career.inFight.opponent} ${career.inFight.state ? "still on" : "signed"}`
                      : `${career.name} · ${recordSummary(career)}${champion(career.circuit) === PLAYER ? " · Champion" : ""}`}
                  </span>
                )}
              </button>
              <button className="arcade-btn" onClick={() => setScreen("tutorial")}>Tutorials</button>
              <button className="arcade-btn" onClick={() => setScreen("friend")}>Online</button>
              <button className="arcade-btn" onClick={() => setScreen("gym")} disabled={gym === undefined}>
                {gym === undefined ? <Spinner small /> : <>{gym ? "Your gym" : "Gym mode"} <span className="arcade-beta">Beta</span></>}
                {gym && <span className="arcade-sub">{gym.name} · {gym.roster.length} fighter{gym.roster.length === 1 ? "" : "s"}{gym.bouts ? " · fight night" : ""}</span>}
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
                    <div className="game-code">{hostCode ?? <Spinner />}</div>
                    <span className="muted">{hostCode ? <><Spinner small /> Waiting for your friend to join…</> : "Getting you a code…"}</span>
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
                  {busy === "join" && <span className="muted"><Spinner small /> Connecting to your friend…</span>}
                  {busy === "join" && <button className="small" onClick={cancelLobby}>Cancel</button>}
                  <span className="muted">Enter a friend's code</span>
                </div>
              </div>
              {netError && <div className="error">{netError}</div>}
            </>
          )}

          {screen === "career" &&
            (career && retiring ? (
              <CareerStart
                world={career}
                onStart={(name, look, _home, age, path) => { updateCareer(retireInto(career, name, look, age, path)); setRetiring(false); }}
                onCancel={() => setRetiring(false)}
              />
            ) : career ? (
              <CareerHub career={career} onSign={signCareerFight} onSignSport={() => !career.inFight && updateCareer(signSportFight(career))} onSuperfight={(take) => !career.inFight && updateCareer(take ? signSuperfight(career) : declineSuperfight(career))} onShortNotice={(take) => !career.inFight && updateCareer(take ? signShortNotice(career) : declineShortNotice(career))} onAbcd={(a) => updateCareer(a === "enter" ? enterAbcd(career) : a === "decline" ? declineAbcd(career) : signAbcdRound(career))} onWorlds={(what) => updateCareer(what === "enter" ? enterWorlds(career) : what === "decline" ? declineWorlds(career) : signWorldsMatch(career))} onSitOut={() => !career.inFight && updateCareer(sitOutFight(career))} onFight={startCareerFight} onTowel={towelUnfinished} onRetire={() => { setRetiring(true); window.scrollTo(0, 0); }} onWipe={() => updateCareer(null)} onChangeLook={(look) => updateCareer({ ...career, look })} onNickname={(id) => updateCareer(setNickname(career, id))}
                onChangeWeight={(to) => updateCareer(changeWeightClass(career, to))}
                onJoinGym={(id) => updateCareer(changeGym(career, id))}
                onTrain={(attr) => updateCareer(spendPoint(career, attr))}
                onHardCamp={(on) => updateCareer(setHardCamp(career, on))}
                onCrew={(change) => updateCareer("hire" in change ? hireCrew(career, change.hire) : releaseCrew(career, change.release))}
                onLearn={(id) => updateCareer(learnMove(career, id))}
                onLevel={(id) => updateCareer(levelMove(career, id))}
                onCopies={(id, n) => updateCareer(setMoveCopies(career, id, n))}
                onPerk={(id) => updateCareer(toggleCareerPerk(career, id))}
                onDismiss={(i) => updateCareer(dismissNotice(career, i))}
                onSignWith={(level) => updateCareer(signWith(career, level))}
                onSponsor={(id, take) => updateCareer(take ? signSponsor(career, id) : declineSponsor(career, id))}
                onExit={() => setScreen("home")}
              />
            ) : (
              <CareerStart onStart={(name, look, home, age, path) => updateCareer(newCareer(name, look, home, age, path))} />
            ))}

          {screen === "gym" &&
            (gym ? (
              <GymHub gym={gym} onChange={updateGym} onBout={startGymBout} onClose={() => updateGym(null)} onExit={() => setScreen("home")} />
            ) : (
              <GymStart onStart={(name, home) => updateGym(newGym(name, home))} />
            ))}

          {screen !== "home" && !(screen === "career" && career) && !(screen === "gym" && gym) && (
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
  const bout = careerBout;
  if (gymBout && gym) {
    const { mode, fighterId, bout: gb, me, them, card, defending } = gymBout;
    return (
      <Fight
        key={`gym-${fighterId}-${mode}`}
        match={match}
        logo={leagueLogo(gym.home, gb.level)}
        subtitle={`${cardName(gym.home, card, gb.level)} · ${leagueName(gym.home, gb.level)}${gb.title ? " · Title fight" : ""} · ${mode === "watch" ? "watching" : `in ${me.name.split(" ")[0]}'s corner`}`}
        career={{
          playerName: me.name,
          home: gym.home,
          opponentCountry: countryFor(them.name, gym.home, isInternational(them.id)),
          local: !isInternational(them.id),
          sport: true,
          title: gb.title,
          defending,
          onProgress: (state) => updateGym(boutProgress(gym, fighterId, mode, state)),
          onResult: (r) => updateGym(recordBout(gym, fighterId, mode, r)),
          onMic: () => {},
        }}
        onQuit={() => {
          match.close();
          setMatch(null);
          setGymBout(null);
        }}
      />
    );
  }
  return (
    <Fight
      key={`${match.label}${match.playerId}${tutorial ?? ""}${bout?.card ?? ""}`}
      match={match}
      logo={logoParam(params) ?? (bout && career ? (bout.sport ? sportLogo(bout.sport, { home: career.home, boss: bout.boss, tag: bout.tag, worlds: !!bout.worlds, event: !!bout.event }) : leagueLogo(career.home, bout.level ?? career.circuit.level)) : gameLogo())}
      subtitle={tutorial ? `${TUTORIALS[tutorial].title} tutorial` : match.sendChat ? "vs a friend" : bout?.worlds ? bout.worlds : bout?.event && career ? `${bout.event} · ${monthLabel(monthOf(career.circuit, bout.card))}` : bout?.sport && career ? `${sportLabel(bout.sport)} · ${monthLabel(monthOf(career.circuit, bout.card))}${bout.tag ? ` · ${bout.tag}` : ""}${bout.title ? (bout.sport === "wrestling" ? " · Gold medal match" : bout.sport === "bjj" ? " · Superfight" : " · For the belt") : ""}` : bout && career ? `${cardName(career.home, bout.card, bout.level ?? career.circuit.level)} · ${leagueName(career.home, bout.level ?? career.circuit.level)} · ${monthLabel(monthOf(career.circuit, bout.card))}${bout.tag ? ` · ${bout.tag}` : ""}${bout.title ? " · Title fight" : ""}` : difficulty.label}
      tutorial={tutorial}
      career={
        bout && career
          ? {
              playerName: career.name,
              playerNickname: nicknameOf(career) ?? undefined,
              home: career.home,
              opponentCountry: countryFor(bout.opponent, career.home, bout.boss || !!bout.event || isInternational(bout.opponentId)),
              local: !bout.boss && !bout.event && !isInternational(bout.opponentId),
              sport: !!bout.sport,
              title: bout.title,
              defending: bout.defending,
              onProgress: (state) => updateCareer(fightProgress(career, state)),
              onResult: (r) => updateCareer(recordFight(career, { opponent: bout.opponent, title: bout.title, ...r })),
              onMic: (choice) => updateCareer(takeMic(career, choice)),
              // Once the fight's on the record, the rest of the card's been fought too.
              after: career.circuit.last?.number === bout.card ? career : undefined,
              recorded: !career.inFight ? career : undefined,
            }
          : undefined
      }
      onNextTutorial={(k) => {
        match.close();
        startFight(tutorialMatch(k), k);
      }}
      careerAfterTutorial={
        tutorial && career !== undefined
          ? {
              label: career ? "Go to your career" : "Start your career",
              go: () => {
                match.close();
                setMatch(null);
                setTutorial(null);
                setScreen("career");
              },
            }
          : undefined
      }
      onQuit={() => {
        match.close();
        setMatch(null);
        setTutorial(null);
        setCareerBout(null);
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

/** Shown on the title screen. Every update bumps it. */
const VERSION = "V0.992";

/** The basics lead into the advanced drills. */
const NEXT_TUTORIAL: Record<TutorialKind, TutorialKind | null> = { basic: "advanced", advanced: null };

/** The career bout on: who against, on which card, and whether the belt's on the line (and yours to defend). */
interface CareerBout {
  opponent: string;
  /** Their id on the circuit, and whether they signed from abroad to a national league (see `isInternational`). */
  opponentId: string;
  title: boolean;
  card: number;
  defending: boolean;
  /** A boxing or wrestling match (the card is just when it's held: the fight isn't on it). */
  sport?: Sport;
  /** The sport's legend: Money Maywezzer, Joniel Cormes or Rolles Royce. (And anyone at the world championships, for their flag.) */
  boss?: boolean;
  /** A world championships match: which one, and the round. */
  worlds?: string;
  /** What kind of special fight it is, for the subtitle, e.g. "Superfight". */
  tag?: string;
  /** The league it's in, when that isn't yours: a short-notice fight in the league above. */
  level?: Level;
  /** A tournament's round, e.g. "ABCD 2027 · Final": the field comes from all over the world. */
  event?: string;
}

/** A career fight: no rematches, and the result goes on your record. */
interface CareerFight {
  playerName: string;
  /** The nickname the announcer calls you by, if you go by one. */
  playerNickname?: string;
  /** Where you're from: the amateur and regional leagues fight out of your region. */
  home?: Home;
  /** The country the opponent represents, and whether they fight out of your region (not one signed from abroad). */
  opponentCountry?: string;
  local: boolean;
  title: boolean;
  /** You go in holding the belt. */
  defending: boolean;
  onResult: (r: Pick<FightResult, "outcome" | "method" | "mine" | "theirs" | "round" | "seconds">) => void;
  /** The career once this fight's on the record, with the whole card's results. */
  after?: Career;
  /** The career once this fight's on the record, whatever it was (for the share card after a big win). */
  recorded?: Career;
  /** Save the fight after every turn, so it can be picked back up if the tab is closed. */
  onProgress: (state: GameState) => void;
  /** Use the mic after a finish. */
  onMic: (choice: MicChoice) => void;
  /** A boxing or wrestling match: no card results after it (it wasn't on the card). */
  sport?: boolean;
}

function Fight({ match, subtitle, logo = gameLogo(), tutorial, career, onNextTutorial, careerAfterTutorial, onQuit }: {
  match: Match;
  subtitle: string;
  /** Painted on the middle of the floor: the league's logo, or the game's. */
  logo?: FloorLogo;
  tutorial?: TutorialKind | null;
  career?: CareerFight;
  onNextTutorial?: (kind: TutorialKind) => void;
  /** Offered at the end of a tutorial: go start a career (or back to the one you have). */
  careerAfterTutorial?: { label: string; go: () => void };
  onQuit: () => void;
}) {
  const PLAYER = match.playerId;
  /** What the announcer says about where a career fighter's from; your opponents all fight out of your region too. */
  const fromLine = (id: FighterId): string | undefined => {
    const home = career?.home;
    if (!home) return undefined;
    if (id === PLAYER) return `Fighting out of ${fromText(home)}`;
    const country = flags?.[id];
    if (!career.local) return country ? `Representing ${country}` : undefined;
    return country && country !== home.country ? `Representing ${country}, fighting out of ${home.region}` : `Fighting out of ${home.region}`;
  };
  // In a career fight, the countries the two represent (by fighter id), for their flags.
  const flags = career?.home
    ? [0, 1].map((id) => (id === PLAYER ? career.home!.country : career.opponentCountry))
    : undefined;
  const OTHER = PLAYER === 0 ? 1 : 0;
  const [state, setState] = useState<GameState>(match.initial);
  const [builder, setBuilder] = useState<BuilderState>(EMPTY_BUILDER);
  const [lastEvents, setLastEvents] = useState<GameEvent[]>([]);
  const [handOpen, setHandOpen] = useState(true);
  const [showRules, setShowRules] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [opponentReady, setOpponentReady] = useState(false);
  const [disconnected, setDisconnected] = useState<string | null>(null);
  const [chat, setChat] = useState<{ from: "me" | "them"; text: string }[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [tut, setTut] = useState<TutorialState>(() => (tutorial ? lessonStart(tutorial, match.initial, 0) : TUTORIAL_START));
  const [coachDone, setCoachDone] = useState(false);
  /** The stats sheet, opened from the header. */
  const [statsSheet, setStatsSheet] = useState<{ round: number; title?: string } | null>(null);
  const [muted, setMutedState] = useState(isMuted);
  /** The round just ended: the clock sits at 0:00 (and the round number on the old round) until the next round starts. */
  const [roundBreak, setRoundBreak] = useState(false);
  /** Holding the position from before a getup while the turn's strikes replay (see `view`). */
  const [holdPhase, setHoldPhase] = useState(false);
  /** Boxing: holding the fighter still standing over the knockdown until it's played, then off to the corner. */
  const [holdCorner, setHoldCorner] = useState(false);
  const clock = useFightClock(state, roundBreak);
  const timers = useRef<number[]>([]);
  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  /** The staged moment on the board (walkout, corners, cage climb); `sceneKey` retires timers from an earlier one. */
  const [scene, setScene] = useState<Scene | null>(null);
  const sceneKey = useRef(0);
  /** Whose name the walkout banner is showing. */
  const [announce, setAnnounce] = useState<FighterId | null>(null);
  /** The fight's over and its ending (scorecards, cage climb) has played, so the result can go up. */
  const [finaleDone, setFinaleDone] = useState(false);
  const [scorecards, setScorecards] = useState<Decision | null>(null);
  /** What the announcer's saying in the cage while he reads the cards. */
  const [announcerLine, setAnnouncerLine] = useState<AnnouncerLine | null>(null);
  const walkingOut = scene?.kind === "walkout";

  /** Both fighters walk out, then the opening bell. */
  function walkout() {
    const key = ++sceneKey.current;
    setScene({ kind: "walkout", key });
    setAnnounce(0);
    later(RED_WALK_AT_MS, () => sceneKey.current === key && setAnnounce(1));
    // Both in: the announcer's done, and walks out of the cage before the bell.
    later(ANNOUNCER_LEAVE_AT_MS, () => sceneKey.current === key && setAnnounce(null));
    later(WALKOUT_MS, () => endWalkout(key));
  }
  function endWalkout(key: number) {
    if (sceneKey.current !== key) return;
    sceneKey.current++;
    setScene(null);
    setAnnounce(null);
    playBell(1);
  }
  function clearScene() {
    sceneKey.current++;
    setScene(null);
    setAnnounce(null);
  }

  // The loading screen stays over the arena until it's painted, so the walkouts don't start behind it.
  const ready = useScreenReady();
  // Walkouts, then the opening bell (straight to the bell in a tutorial, or when picking a saved fight back up). The
  // fight screen always opens from a click, so the browser lets audio start.
  const rang = useRef(false);
  useEffect(() => {
    if (!ready) return;
    // StrictMode runs effects twice in dev, and its pretend unmount clears the timers: a second walkout replaces the
    // first, but the bell only rings once.
    if (!tutorial && match.initial.turn === 0) walkout();
    else if (!rang.current) {
      rang.current = true;
      playBell(1);
    }
  }, [ready]);
  // The arena hums for as long as the fight screen is up (once it's loaded).
  useEffect(() => {
    if (!ready) return;
    startCrowd();
    return stopCrowd;
  }, [ready]);
  const lessons = tutorial ? TUTORIALS[tutorial].lessons : [];
  const lesson = tutorial && !coachDone ? lessons[tut.lesson] : undefined;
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
          setFinaleDone(false);
          setScorecards(null);
          walkout();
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
  // What the opponent is giving away this turn, if anything.
  const tell = useMemo(() => match.tell?.(state) ?? null, [match, state]);
  // Coach's note on the last turn: not during a scripted lesson, which has its own tips.
  const [tips, setTips] = useState(tipsOn);
  const note = useMemo(() => (tips && !lesson ? turnNote(state, lastEvents, PLAYER) : null), [tips, lesson, state, lastEvents, PLAYER]);
  // Put a finished career fight on the record as soon as it ends, so it counts even if the tab is closed.
  const recorded = useRef(false);
  function recordCareer(outcome: "win" | "loss" | "draw", method: Method) {
    if (!career || recorded.current) return;
    recorded.current = true;
    const [whole] = computeStats(state);
    career.onResult({ outcome, method, mine: whole[PLAYER], theirs: whole[OTHER], ...endTime(state) });
  }
  useEffect(() => {
    if (state.winner === null) return;
    const end = state.log.find((e) => e.type === "gameOver");
    const method: Method = end?.type === "gameOver" && (end.reason === "KO" || end.reason === "submission" || end.reason === "pin") ? end.reason : "decision";
    recordCareer(state.winner === "draw" ? "draw" : state.winner === PLAYER ? "win" : "loss", method);
  }, [state.winner]);

  function throwInTheTowel() {
    if (!window.confirm(`Throw in the towel? This goes on ${career!.playerName}'s record as a loss to ${match.label}.`)) return;
    recordCareer("loss", "towel");
    onQuit();
  }
  // Between rounds the board and fighter cards hold the picture from the bell until the next round starts; the
  // real state (next round's hands, fighters back in their corners) takes over after that.
  // A getup (or a clinch break) comes last in a turn, after the strikes: while those replay, the board holds the
  // position they were thrown from (a sub or ground and pound on the mat), and then they get up.
  const view = useMemo(() => {
    const bell = roundBreak ? lastEvents.find((e) => e.type === "roundStart") : undefined;
    if (bell?.type === "roundStart") return atTheBell(state, bell.bell);
    const up = holdPhase ? lastEvents.find((e) => e.type === "phaseChange" && e.phase === "standing") : undefined;
    if (up?.type === "phaseChange" && up.was) return { ...state, phase: up.was.phase, top: up.was.top, mount: up.was.mount };
    const sent = holdCorner ? lastEvents.find((e) => e.type === "neutralCorner") : undefined;
    if (sent?.type === "neutralCorner") {
      const fighters = state.fighters.map((f) => (f.id === sent.fighter ? { ...f, hex: sent.from } : f)) as GameState["fighters"];
      return { ...state, fighters };
    }
    return state;
  }, [state, roundBreak, lastEvents, holdPhase, holdCorner]);
  // The last turn's strike replay, until a round reset has moved everyone off the hexes it was drawn on.
  const replay = lastEvents.length > 0 && (roundBreak || !lastEvents.some((e) => e.type === "roundStart"));
  // The commentators' call on the turn just played: not in a scripted lesson, or while the fighters walk out.
  const [booth, setBooth] = useState(boothOn);
  const calls = useMemo(() => (booth && replay && lesson === undefined && !walkingOut ? commentary(state, lastEvents) : null), [booth, replay, lesson, walkingOut, state, lastEvents]);

  const { hexes: clickable, role } = useMemo(() => (roundBreak || walkingOut ? { hexes: [], role: null } : clickableHexes(state, PLAYER, builder)), [state, builder, roundBreak, walkingOut]);

  const attackCard = selectedAttackCard(state, PLAYER, builder);
  const aimed = aimingAttack(builder);
  // Aiming a combo's second strike: keep the opener's arc on the board.
  const openerArc = useMemo(() => {
    if (!builder.followUp || !builder.attack?.anchor) return undefined;
    const opener = getCard(state.fighters[PLAYER].hand.attack[builder.attack.cardIndex]) as AttackCard;
    return attackArc(strikeOrigin(state, PLAYER, builder), builder.attack.anchor, opener.width, builder.attack.sweep, opener.range);
  }, [state, builder]);
  const commit = buildCommit(builder);
  const commitError = commit ? validateCommit(state, PLAYER, commit) : null;
  // In the tutorial the cards are only live during the "act" step, and only the lesson's own play may be committed.
  const tutorialLocked = lesson !== undefined && tut.mode !== "act";
  const offTask = lesson !== undefined && tut.mode === "act" && commit !== null && !lesson.check(state, commit);
  const tutorialBlocks = tutorialLocked || offTask;
  const introTips = useMemo(() => lesson?.intro?.(state) ?? [], [lesson, tut.lesson]);
  const outroTips = useMemo(() => (lesson && tut.mode === "outro" ? lesson.outro(state) : []), [lesson, tut.mode]);
  // The spotlight: a reading tip, or — while acting — what the lesson wants clicked next as the commit is built up.
  const tip: Tip | null = !lesson || showRules || statsSheet
    ? null
    : tut.mode === "intro" ? introTips[tut.page] ?? null
    : tut.mode === "outro" ? outroTips[tut.page] ?? null
    : tut.mode === "act" ? actTip(lesson, state, builder)
    : null;

  const selected: Record<CardKind, number[]> = {
    attack: [...(builder.attack ? [builder.attack.cardIndex] : []), ...(builder.followUp ? [builder.followUp.cardIndex] : [])],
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
    if (!ready || !commit || commitError || gameOver || waiting || roundBreak || walkingOut) return;
    await play(commit);
  }

  /** Play a turn: the commit goes in, and the turn replays on the board. */
  async function play(commit: Commit) {
    setWaiting(true);
    const before = state.log.length;
    const next = await match.submit(state, commit);
    const events = next.log.slice(before);
    // (A finished fight goes straight on the record instead.)
    if (next.winner === null) career?.onProgress(next);
    setLastEvents(events);
    setState(next);
    const replayEnd = afterTurnSounds(next, events);
    replayEndRef.current = replayEnd;
    // Strikes and then a getup: hold them where they were until the strikes have played out.
    const gotUp = events.some((e) => e.type === "phaseChange" && e.phase === "standing" && e.was);
    const struck = events.some((e) => e.type.startsWith("attack"));
    setHoldPhase(gotUp && struck);
    if (gotUp && struck) later(replayEnd + 200, () => setHoldPhase(false));
    const sent = events.some((e) => e.type === "neutralCorner");
    setHoldCorner(sent);
    if (sent) later(replayEnd + 300, () => setHoldCorner(false));
    setBuilder(EMPTY_BUILDER);
    setWaiting(false);
    setOpponentReady(false);
    if (lesson) {
      // Let the turn replay play out undimmed, then explain it.
      setTut((t) => ({ ...t, mode: "wait" }));
      later(replayEnd + 500, () => setTut((t) => ({ ...t, mode: "outro", page: 0 })));
    }
  }

  // Watching: each turn plays itself once the last one's replayed.
  const watching = !!match.auto;
  const replayEndRef = useRef(0);
  const [skipping, setSkipping] = useState(false);
  useEffect(() => {
    if (!watching || !ready || waiting || roundBreak || walkingOut || gameOver || skipping) return;
    const t = window.setTimeout(() => play(match.auto!(state)), replayEndRef.current + 700);
    replayEndRef.current = 0;
    return () => clearTimeout(t);
  }, [watching, ready, waiting, roundBreak, walkingOut, gameOver, skipping, state]);

  /** Watching: play the rest of the fight out at once, and replay just its last turn. */
  async function skipToEnd() {
    if (!match.auto || gameOver) return;
    setSkipping(true);
    clearScene();
    setRoundBreak(false);
    let prev = state;
    let next = state;
    while (next.winner === null) {
      prev = next;
      next = await match.submit(prev, match.auto(prev));
    }
    const events = next.log.slice(prev.log.length);
    setLastEvents(events);
    setState(next);
    afterTurnSounds(next, events);
    setSkipping(false);
  }

  /** Next through the reading tips; the end of the intro hands over the cards, the end of the outro starts the next lesson. */
  function coachNext() {
    if (!lesson) return;
    const pages = tut.mode === "intro" ? introTips : outroTips;
    if (tut.page < pages.length - 1) return setTut({ ...tut, page: tut.page + 1 });
    if (tut.mode === "intro") return setTut({ ...tut, mode: "act", page: 0 });
    toLesson(tut.lesson + 1);
  }

  function toLesson(index: number) {
    const next = lessons[index] && state.winner === null ? prepareLesson(state, tutorial!, index) : null;
    if (next) setState(next);
    setBuilder(EMPTY_BUILDER);
    // A lesson with nothing to read first goes straight to the cards.
    setTut(next ? lessonStart(tutorial!, next, index) : { lesson: index, mode: "intro", page: 0 });
  }

  /** Stop coaching: Coach fights for real from here. */
  function endTutorial() {
    setCoachDone(true);
    match.endScript?.();
  }

  /** Impacts in time with the replay; then the bell at a round's end (and the corners), or the clapper before the last turn. Returns when the replay ends (ms). */
  function afterTurnSounds(next: GameState, events: GameEvent[]): number {
    const end = playTurn(events, MOVE_MS, ATTACK_GAP_MS);
    const tpr = next.config.turnsPerRound;
    const roundEnded = events.some((e) => e.type === "roundStart");
    if (next.winner !== null) {
      playBell(3, end + 250);
      // Went the distance: the judges' cards are read. A finish: the winner goes up on the cage.
      const over = events.find((e) => e.type === "gameOver");
      const winner = next.winner;
      if (over?.type === "gameOver" && over.decision) {
        const decision = over.decision;
        // Both meet the referee in the middle (draped in their flags) to hear the cards.
        later(end + 500, () => setScene({ kind: "decision", key: ++sceneKey.current, winner: null }));
        later(end + 1400, () => setScorecards(decision));
      } else if (winner !== "draw") {
        // A submission: choked out cold, or they tap.
        const out = submissionOut(events);
        later(end + 500, () => {
          const key = ++sceneKey.current;
          setScene({ kind: "celebrate", key, winner, out });
          later(CELEBRATE_MS, () => sceneKey.current === key && setFinaleDone(true));
        });
      } else {
        later(end + 500, () => setFinaleDone(true));
      }
    } else if (roundEnded) {
      setRoundBreak(true);
      playBell(3, end + 250);
      const finished = roundOf(next.config, next.turn) - 1;
      // Back to the corners, the cornermen bring the stools in, and then straight into the next round.
      later(end + 900, () => {
        const key = ++sceneKey.current;
        setScene({ kind: "corner", key, seated: false, round: finished + 1 });
        later(CORNER_SIT_MS, () => sceneKey.current === key && setScene({ kind: "corner", key, seated: true, round: finished + 1 }));
        later(CORNER_SCENE_MS, () => sceneKey.current === key && startNextRound());
      });
    } else if (next.turn % tpr === tpr - 1) {
      playClapper(end + 300); // ten seconds left: the last turn of the round is next
    }
    return end;
  }

  /** The corner teams file out, the door shuts, then the bell for the next round. */
  function startNextRound() {
    const key = ++sceneKey.current;
    setScene({ kind: "roundStart", key });
    later(ROUND_START_MS, () => {
      if (sceneKey.current !== key) return;
      setRoundBreak(false);
      clearScene();
      playBell(1);
    });
  }

  async function onNewGame() {
    setWaiting(true);
    const next = await match.restart();
    setState(next);
    setBuilder(EMPTY_BUILDER);
    setLastEvents([]);
    setTut(tutorial ? lessonStart(tutorial, next, 0) : TUTORIAL_START);
    setRoundBreak(false);
    setStatsSheet(null);
    setFinaleDone(false);
    setScorecards(null);
    if (tutorial) {
      clearScene();
      playBell(1);
    } else {
      walkout();
    }
    setCoachDone(false);
    setWaiting(false);
    setOpponentReady(false);
  }

  const venue = venueOf(view.config.ruleset);
  const phaseText =
    view.phase === "ground"
      ? `GROUND · ${view.top === PLAYER ? (view.crucifix ? "crucifix" : view.mount ? "mount" : "top") : view.crucifix ? "crucified" : view.mount ? "mounted" : "bottom"}`
      : view.phase === "clinch"
        ? `CLINCH · ${view.top === PLAYER ? "dominant" : EDGE[venue].on}`
        : view.fighters[PLAYER].downed
          ? "STANDING · you're down"
          : "STANDING";
  const cfg = state.config;
  const turnInRound = (state.turn % cfg.turnsPerRound) + 1;

  return (
    <div className="app fight">
      <LoadingScreen
        done={ready}
        label={tutorial ? "Setting up the lesson…" : match.initial.turn > 0 ? "Picking the fight back up…" : "Heading to the arena…"}
        detail={tutorial ? undefined : `${career?.playerName ?? "You"} vs ${match.label}`}
      />
      <header>
        <div className="title-row">
          <h1>King of the Hexagon</h1>
          <span data-tut="clock" className={`fight-clock ${clock.seconds <= 30 && !gameOver ? "low" : ""}`} title={`Turn ${turnInRound} of ${cfg.turnsPerRound} this round · turn ${state.turn + 1} of ${totalTurns(cfg)} · each turn is ${secondsPerTurn(state)}s`}>
            {cfg.rounds > 1 && <span className="muted">R{clock.round}/{cfg.rounds}</span>} {formatClock(clock.seconds)}
          </span>
          <span data-tut="phase" className={`phase-badge ${view.phase}`}>{phaseText}</span>
          <span className="muted turn subtitle">{subtitle}</span>
          <span className="spacer" />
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
          {/* On a phone these fold into the ⋯ menu so the title bar stays one row. */}
          <button className="small menu-toggle" aria-label="More options" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>⋯</button>
          <div className={`header-actions ${menuOpen ? "open" : ""}`} onClick={() => setMenuOpen(false)}>
            <button className="small" onClick={() => setStatsSheet({ round: 0 })}>Stats</button>
            <button className="small" data-tut="rules" onClick={() => setShowRules(true)}>Rules</button>
            <button className="small" onClick={() => { setBoothOn(!booth); setBooth(!booth); }}>
              Commentary: {booth ? "on" : "off"}
            </button>
            {!lesson && (
              <button className="small" onClick={() => { setTipsOn(!tips); setTips(!tips); }}>
                Coach tips: {tips ? "on" : "off"}
              </button>
            )}
            {!career && <button className="small" onClick={onNewGame}>{tutorial ? "Restart Tutorial" : "New fight"}</button>}
            {career && !gameOver && !watching ? (
              <button className="small danger" onClick={throwInTheTowel}>Throw in the towel</button>
            ) : (
              <button className="small" onClick={onQuit}>{career ? "Hub" : "Menu"}</button>
            )}
          </div>
        </div>
        {showRules && <Rules onClose={() => setShowRules(false)} />}
        {statsSheet && <StatsModal state={state} playerId={PLAYER} initialRound={statsSheet.round} title={statsSheet.title} onClose={() => setStatsSheet(null)} />}
        <div className="status">
          {[view.fighters[PLAYER], view.fighters[OTHER]].map((f) => (
            <div key={f.id} className={`fighter-card f${f.id}`} data-tut={`fighter-${f.id}`}>
              {/* The same face as on the board: marked up by the damage, and eyes shut if they've been choked out. */}
              <PixelFace src={fighterFace(f, scene?.kind === "celebrate" && scene.out === "asleep" && scene.winner !== f.id)} scale={2} className="portrait" />
              <div className="fighter-info">
                <div className="fighter-name">
                  <strong>
                    {f.name}
                    {!!f.perks?.length && (
                      <span className="fighter-perks" title={f.perks.map((p) => `${PERK_INDEX[p]?.name}: + ${PERK_INDEX[p]?.gives}. − ${PERK_INDEX[p]?.costs}.`).join("\n")}>
                        {" "}{f.perks.map((p) => PERK_INDEX[p]?.icon).join("")}
                      </span>
                    )}
                  </strong>
                  <span className="muted" data-tut={`guard-${f.id}`}>
                    {f.guard ? `guarding ${GUARD_LABELS[f.guard]}` : "no guard"}
                    {view.phase === "ground" && ` · ${view.top === f.id ? (view.crucifix ? "crucifix" : view.mount ? "mount" : "top") : "bottom"}`}
                    {view.phase === "clinch" && ` · ${view.top === f.id ? "dominant" : EDGE[venue].on}`}
                  </span>
                </div>
                <Bar label="HP" value={f.health} max={f.maxHealth} cls="hp" tut={`hp-${f.id}`} />
                <Bar label="STA" value={f.stamina} max={f.maxStamina} lost={f.bodyWear} cls="sta" tut={`sta-${f.id}`} />
                <div className="areas" data-tut={`areas-${f.id}`}>
                  {(["head", "body", "legs"] as const).map((a) => (
                    <div key={a} className={`area ${f.broken[a] ? "broken" : ""}`} title={AREA_DEBUFF[a]}>
                      <span className="area-label" data-short={a[0].toUpperCase()}>{a}</span>
                      <div className="bar-track"><div className="bar-fill area-fill" style={{ width: `${(100 * f.areas[a]) / f.maxAreas[a]}%` }} /></div>
                      <span className="bar-num">{f.areas[a]}</span>
                    </div>
                  ))}
                </div>
                {(f.downed || f.counterReady || f.broken.head || f.broken.body || f.broken.legs) && (
                  <div className="conditions" data-tut={`cond-${f.id}`}>
                    {f.downed && <span className="cond down" title={view.config.ruleset === "boxing" ? "On the canvas: stand up this turn or be counted out" : "On the canvas: get up before they pounce — a punch while you're down puts them on top, in mount unless you guard it"}>DOWN</span>}
                    {f.counterReady && <span className="cond counter" title="Just slipped a strike: this turn, every clean hit they land is a crit">COUNTER</span>}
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
        <div className="board-wrap" data-tut="board">
          <Crowd venue={venue} phase={view.phase} turn={state.turn} walkers={scene?.kind === "walkout" || scene?.kind === "corner" || scene?.kind === "roundStart"} replay={replay ? { key: state.turn, events: lastEvents } : null} booth={!!calls} quiet={gameOver || showRules || !!statsSheet || (lesson !== undefined && tut.mode !== "act")} />
          <Board
            state={scene?.kind === "corner" || scene?.kind === "roundStart" ? state : view}
            scene={scene}
            flags={flags}
            announcing={walkingOut && announce !== null ? { corner: announce, from: fromLine(announce), nickname: announce === PLAYER ? career?.playerNickname : undefined } : null}
            announcerLine={announcerLine}
            playerId={PLAYER}
            logo={logo}
            clickable={clickable}
            clickableRole={role}
            attackPreview={attackCard && aimed ? { width: attackCard.width, range: attackCard.range, sweep: aimed.sweep, anchor: aimed.anchor, origin: strikeOrigin(state, PLAYER, builder) } : null}
            lockedArc={openerArc}
            plannedMoves={builder.moves.flatMap((m) => (isCardMove(m) ? [m.dest] : []))}
            onHexClick={(h) => setBuilder((b) => clickHex(state, PLAYER, b, h))}
            effects={replay && scene?.kind !== "corner" && scene?.kind !== "roundStart" ? { key: state.turn, events: lastEvents } : null}
          />
          {calls && <Booth state={state} events={lastEvents} calls={calls} runKey={state.turn} />}
          {walkingOut && (
            // The announcer's calling them out on the board; this is just the way past it.
            <div className="walkout-banner">
              <button className="small" onClick={() => endWalkout(scene!.key)}>Skip</button>
            </div>
          )}
          {disconnected ? (
            <div className="result">
              {disconnected}
              <button className="primary" onClick={onQuit}>Back</button>
            </div>
          ) : gameOver && !finaleDone ? (
            scorecards && (
              <Scorecards
                decision={scorecards}
                names={[state.fighters[0].name, state.fighters[1].name]}
                onLine={setAnnouncerLine}
                onDone={() => {
                  setScorecards(null);
                  // The verdict: the winner's arms go up, and a moment later the result.
                  const key = sceneKey.current;
                  setScene((s) => (s?.kind === "decision" ? { ...s, winner: state.winner } : s));
                  later(1200, () => sceneKey.current === key && setFinaleDone(true));
                }}
              />
            )
          ) : gameOver && tutorial ? (
            // The graduation fight is over: that's the end of the course.
            <div className="result">
              {state.winner === "draw" ? "Draw." : state.winner === PLAYER ? "You beat Coach!" : `${match.label} wins.`}
              <HowItEnded state={state} />
              <span className="muted" style={{ fontSize: 13, fontWeight: "normal" }}>Tutorial complete — you're ready for a real opponent.</span>
              <div className="result-actions">
                <button className={careerAfterTutorial ? "small" : "primary"} onClick={onQuit}>Back to main menu</button>
                {careerAfterTutorial && <button className="primary" onClick={careerAfterTutorial.go}>{careerAfterTutorial.label}</button>}
              </div>
            </div>
          ) : gameOver && career ? (
            <div className="result">
              {state.winner === "draw"
                ? "Draw."
                : state.winner === PLAYER
                  ? career.title
                    ? career.defending
                      ? `And still… ${career.playerName} is the champion! 🏆`
                      : `And new… ${career.playerName} is the champion! 🏆`
                    : `${career.playerName} wins!`
                  : `${match.label} wins.`}
              <HowItEnded state={state} />
              {career.recorded && state.winner === PLAYER && bigWin(career.recorded.history[0]) && (
                <button className="share-btn" onClick={() => setSharing(true)}>📸 Share card</button>
              )}
              {sharing && career.recorded && <ShareCard poster={posterOf(career.recorded, true, endTime(state))} onClose={() => setSharing(false)} />}
              {career.after?.mic && <MicCard career={career.after} onMic={career.onMic} />}
              {career.after && !career.after.mic && !career.sport && (
                <div className="result-card">
                  <CardResults career={career.after} card={career.after.circuit.last!} />
                </div>
              )}
              <button className="primary" onClick={onQuit}>Back to the hub</button>
            </div>
          ) : gameOver ? (
            <div className="result">
              {state.winner === "draw" ? "Draw." : state.winner === PLAYER ? "You win!" : `${match.label} wins.`}
              <HowItEnded state={state} />
              <button className="primary" onClick={onNewGame} disabled={waiting}>{waiting ? "Waiting…" : "Rematch"}</button>
            </div>
          ) : tutorialOver ? (
            <div className="result">
              {TUTORIALS[tutorial].title} complete.
              <span className="muted" style={{ fontSize: 13, fontWeight: "normal" }}>
                {NEXT_TUTORIAL[tutorial] ? `Next: ${TUTORIALS[NEXT_TUTORIAL[tutorial]!].title} — ${TUTORIALS[NEXT_TUTORIAL[tutorial]!].blurb}` : "Finish the fight: Coach fights back for real from here."}
              </span>
              <div className="result-actions">
                <button className="small" onClick={endTutorial}>Finish the fight</button>
                {/* The career is the main way on once there's no tutorial left; before that it's a way to skip ahead. */}
                {careerAfterTutorial && (
                  <button className={NEXT_TUTORIAL[tutorial] ? "small" : "primary"} onClick={careerAfterTutorial.go}>
                    {careerAfterTutorial.label}
                  </button>
                )}
                {NEXT_TUTORIAL[tutorial] && (
                  <button className="primary" onClick={() => onNextTutorial?.(NEXT_TUTORIAL[tutorial]!)}>
                    Start {TUTORIALS[NEXT_TUTORIAL[tutorial]!].title}
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
        <div className={`side ${logOpen ? "open" : ""}`}>
          <button className="log-toggle small" data-tut="log-toggle" onClick={() => setLogOpen((o) => !o)}>
            Last turn {logOpen ? "▾" : "▸"}
          </button>
          {!tutorial && <FightTally state={state} playerId={PLAYER} />}
          <EventLog state={state} events={lastEvents} note={note} />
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

      {watching ? (
        <div className="hand-dock open">
          <div className="commit-bar">
            <span className="builder-text">{gameOver ? "That's the fight." : `Watching ${me.name} fight ${match.label}…`}</span>
            <button className="small" onClick={skipToEnd} disabled={gameOver || skipping}>Skip to the end</button>
          </div>
        </div>
      ) : (
      <div className={`hand-dock ${handOpen || lesson ? "open" : "collapsed"}`}>
        {tell && !gameOver && !waiting && !roundBreak && !walkingOut && !lesson && (
          <div className="tell-line"><span className="tell-tag">Tell</span> {tell}</div>
        )}
        {note && builder === EMPTY_BUILDER && !waiting && <div className="turn-note"><span className="turn-note-tag">Coach</span> {note}</div>}
        <div className="commit-bar">
          <button className="small hand-toggle" onClick={() => setHandOpen((o) => !o)}>
            {handOpen ? "Cards ▾" : "Cards ▴"}
          </button>
          <span className="builder-text">{describeBuilder(state, PLAYER, builder)}</span>
          {attackCard && attackCard.width > 1 && sweepChoices(state, PLAYER, builder).length > 1 && (
            <button className="small" onClick={() => setBuilder(toggleSweep)}>
              {aimed?.sweep === "cw" ? "↻ cw" : "↺ ccw"}
            </button>
          )}
          <button className="small" data-tut="clear" onClick={() => setBuilder(EMPTY_BUILDER)} disabled={builder === EMPTY_BUILDER}>Clear</button>
          <button className="primary" data-tut="commit" onClick={onCommit} disabled={!commit || !!commitError || gameOver || waiting || roundBreak || walkingOut || tutorialBlocks}>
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
          onClick={(kind, i) => setBuilder((b) => autoCompleteMove(state, PLAYER, clickCard(state, PLAYER, b, kind, i)))}
          onRest={() => setBuilder((b) => clickRest(state, PLAYER, b))}
        />
      </div>
      )}
      {tip && lesson && (
        <Spotlight
          key={`${tut.lesson}-${tut.mode}-${tut.page}`}
          tip={tip}
          heading={`${TUTORIALS[tutorial!].title} ${tut.lesson + 1}/${lessons.length} · ${lesson.title}`}
          reading={tut.mode !== "act"}
          page={tut.mode === "act" ? undefined : { index: tut.page, count: (tut.mode === "intro" ? introTips : outroTips).length }}
          nextLabel={
            tut.mode === "intro" && tut.page === introTips.length - 1 ? "Let's go"
            : tut.mode === "outro" && tut.page === outroTips.length - 1 ? (tut.lesson === lessons.length - 1 ? "Finish" : "Next lesson")
            : "Next"
          }
          onNext={coachNext}
          onBack={tut.page > 0 ? () => setTut({ ...tut, page: tut.page - 1 }) : undefined}
          onSkip={endTutorial}
        />
      )}
    </div>
  );
}

/** "by split decision · 29-28, 28-29, 29-28" / "by knockout" / "by submission", under the result. */
function HowItEnded({ state }: { state: GameState }) {
  const over = state.log.find((e) => e.type === "gameOver");
  if (over?.type !== "gameOver") return null;
  const text = over.decision ? `${verdictText(over.decision)} · ${totalsText(over.decision)}` : over.reason === "KO" ? "by knockout" : over.reason === "submission" ? "by submission" : over.reason === "pin" ? "by pin" : "";
  return text ? <span className="muted how-ended">{text}</span> : null;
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
 * The round clock: each turn is an equal slice of the round (5:00 in MMA, 3:00 boxing, a wrestling match's 15:00). After a turn resolves it counts down to the new time
 * over about a second; at a round break it runs down to 0:00 and holds there.
 */
function useFightClock(state: GameState, roundBreak: boolean): { round: number; seconds: number } {
  const cfg = state.config;
  const tpr = cfg.turnsPerRound;
  const per = secondsPerTurn(state);
  // Stopped on the last turn of a round (a finish on the bell) the clock reads 0:00, not the next round's 5:00.
  const endedOnBell = roundBreak || (state.winner !== null && state.turn % tpr === 0 && state.turn > 0);
  const target = endedOnBell ? 0 : roundSeconds(cfg) - (state.turn % tpr) * per;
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

/**
 * A health or stamina bar. On the health bar, a drop shows as a pale chunk where the bar was, which hangs on a moment and then drains away
 * after the fill, and the track flashes: the bigger the hit, the bigger the chunk.
 */
/** `lost`: max taken away during the fight (body shots off the stamina), shown hatched at the end of the track. */
function Bar({ label, value, max, lost = 0, cls, tut }: { label: string; value: number; max: number; lost?: number; cls: string; tut?: string }) {
  const prev = useRef(value);
  const [hits, setHits] = useState(0);
  useEffect(() => {
    if (value < prev.current) setHits((n) => n + 1);
    prev.current = value;
  }, [value]);
  const width = `${(100 * value) / (max + lost)}%`;
  return (
    <div className="bar" data-tut={tut}>
      <span className="bar-label">{label}</span>
      <div className="bar-track">
        {cls === "hp" && <div className="bar-chip" style={{ width }} />}
        <div className={`bar-fill ${cls}`} style={{ width }} />
        {cls === "hp" && hits > 0 && <div key={hits} className="bar-flash" />}
        {lost > 0 && <div className="bar-lost" style={{ width: `${(100 * lost) / (max + lost)}%` }} title={`${lost} max stamina lost to body shots`} />}
      </div>
      <span className="bar-num">{value}/{max}</span>
    </div>
  );
}
