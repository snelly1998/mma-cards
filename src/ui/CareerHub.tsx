import { useState } from "react";
import {
  CALL_OUT_RANGE, CONTENDERS, careerWins, cpuBuild, cpuMoves, DIVISIONS, DOMINANT_STREAK, DOMINANT_TOP, LEVELS, canCallOut, isInternational, SNELLATOR_POPULARITY, UHC_POPULARITY, FAST_TRACK_FINISHES, FAST_TRACK_POPULARITY, PLAYER, tellChance, levelRank, PLAYER_AGE, REMATCH_DEFENSES, STYLES, TITLE_STREAK, ageOf, boutsOf, champion, divisionOf, fighter,
  banOf, levelOf as levelAt, monthLabel, monthOf, opponentIn, nextPlayerCard, rankLabel, rankOf, recordOf, shownRecordOf, titleEligible, vacantPair, STRIP_AFTER, stripsNext,
  isRival, oldFoes,
} from "../career/circuit";
import type { Bout, Circuit, CircuitFighter, FightCard, Level } from "../career/circuit";
import { CONTRACTS, DEFENSE_BONUS, fightsLeft } from "../career/contracts";
import { AREAS, DEFAULT_CONFIG, GUARD_LABELS, PERKS, PERK_INDEX, PHASES, getCard, maxLevel, perkedId, roundOf } from "../engine";
import { HIREABLE, cantHire, cornerCrew, cpuCrew, crewFee, crewLine, gymCrew } from "../career/crew";
import type { CrewMember, CrewRole } from "../career/crew";
import type { CardKind, Phase } from "../engine";
import { ATTRIBUTES, GYMS, PURSE_CEILING, buildOf, money, purse } from "../career/gyms";
import type { Attribute, FighterBuild, GymId } from "../career/gyms";
import { NICKNAMES, earnedNicknames, nicknameOf, nicknameText, withNickname } from "../career/nicknames";
import { BULK_POWER, CROWD_POP, CUT_HEALTH, MAX_BELTS, RIVAL_POP, activeShortNotice, activeSport, activeWorlds, worldsInvite, cantChangeWeight, cantRetire, heldBelts, currentPurse, playerBuild, playerRecords, recordLine, recordSummary, startingPurse, weightOf, weightPenalty } from "../career/store";
import type { MicChoice } from "../career/store";
import { banEnds, suspended } from "../career/store";
import { CYCLES, CYCLE_TURNS, DOCS, cantStartCycle, clearsIn, cycleHealth, detectable, juiceOf, yearsLost } from "../career/juice";
import type { CycleKind, DocId } from "../career/juice";
import { BROKEN_FINE, MAX_DEALS, SPONSOR_INDEX, dealProgress, sponsorOffer } from "../career/sponsors";
import type { Career, FightRecord, Method } from "../career/store";
import { GYM_PERK_SLOTS, KINDS, MAX_COPIES, MOVE_TIERS, WINS_PER_PERK_SLOT, cantLearn, perkSlots, cantLevel, levelOf, levelCost, levelPerk, moveCost, pileOf, pileSize, pileTotal, shortPiles } from "../career/moves";
import { brief, CardDetails } from "./Hand";
import { Icon } from "./icons";
import type { IconName } from "./icons";
import { ACHIEVEMENTS } from "../career/achievements";
import { BOSSES, EARLY_FIGHTS, BOSS_PRIZE, PATHS, SPORT_STYLES, SWITCH_STREAK, WORLDS_FINISH, WORLDS_ROUNDS, sportBot, sportFights, sportKit, sportLabel, sportRounds } from "../career/sport";
import type { CareerPath, Sport } from "../career/sport";
import { superfightRounds, superfightTag } from "../career/superfights";
import { MEDALS, PRIZES, ROUNDS, TIERS, abcdNext } from "../career/abcd";
import { RULESETS, boutLength } from "../engine";
import { LEAGUE_PROFILE, popularityLabel } from "../career/popularity";
import { COUNTRIES, TheLeague, cardName, countryFor, leagueName, leagueShort, theLeague } from "../career/places";
import type { Home } from "../career/places";
import { AVERAGE, WEIGHT_CLASSES, division, formatHeight, formatWeight } from "../sprites/build";
import type { FaceLook } from "../sprites/face";
import { FighterPreview, LookStudio, rollLook } from "./LookPicker";
import { PixelFace, faceDataUrl } from "./PixelFace";
import { formatClock } from "./stats";
import { ROWS } from "./StatsModal";
import { Flag } from "./Flag";
import { ShareCard, posterOf } from "./SharePoster";
import { scout } from "../ai";
import { veteranLook } from "../career/wear";
import { recordBook, titleHistory } from "../career/records";
import { HALL_OF_FAME, hallOfFame } from "../career/hallOfFame";
import type { Belt, Inductee } from "../career/hallOfFame";

/**
 * No career yet: pick a fight name, the country you represent and your region's league, a career path, and build your
 * fighter. With `world` (the career of a fighter who's retiring), the new one starts in the same leagues: the region's
 * set, and the name can't be anyone's already on the circuit.
 */
export function CareerStart({ world, onStart, onCancel }: {
  world?: Career;
  onStart: (name: string, look: FaceLook, home: Home, age: number, path: CareerPath) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState("");
  const [path, setPath] = useState<CareerPath>("mma");
  const [age, setAge] = useState(PLAYER_AGE);
  const [look, setLook] = useState(rollLook);
  // The look first, with the whole screen for it, then the name, home and path.
  const [step, setStep] = useState<"look" | "details">("look");
  const [country, setCountry] = useState(world?.home?.country ?? "");
  const [region, setRegion] = useState(world?.home?.region ?? "");
  const regions = COUNTRIES.find((c) => c.name === country)?.regions ?? [];
  const trimmed = name.trim();
  const taken = !!world && (trimmed.toLowerCase() === world.name.toLowerCase() || world.circuit.fighters.some((f) => f.name.toLowerCase() === trimmed.toLowerCase()));
  // A save from before countries were picked has no region to keep: the new fighter picks one.
  const fixed = !!world?.home;
  const ready = trimmed && country && region && !taken;
  if (step === "look")
    return (
      <>
        <h2>{world ? "Your next fighter" : "Start your career"}</h2>
        <p className="muted screen-note">First, what do you look like? You can change it later from your profile.</p>
        <LookStudio look={look} onChange={setLook}>
          <button type="button" className="primary" onClick={() => { setStep("details"); window.scrollTo(0, 0); }}>Next →</button>
          {onCancel && <button type="button" className="small" onClick={onCancel}>Cancel: keep {world?.name ?? "fighting"}</button>}
        </LookStudio>
      </>
    );
  return (
    <>
      <h2>{world ? "Your next fighter" : "Start your career"}</h2>
      {world && (
        <p className="muted screen-note">
          {world.name} hangs up the gloves. Your new fighter starts out in the same world: the same leagues and fighters, and the same record books, with {world.name} in them.
        </p>
      )}
      <form
        className="career-create"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) onStart(trimmed, look, { country, region }, age, path);
        }}
      >
        <div className="career-create-fighter">
          <FighterPreview look={look} kit={path} />
          <button type="button" className="small" onClick={() => setStep("look")}>← Change look</button>
          <span className="muted">What's your fight name?</span>
          <input className="name-input" autoFocus maxLength={24} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" spellCheck={false} />
          {taken && <span className="error">Someone on the circuit already goes by that name.</span>}
          {fixed ? (
            <span className="muted"><Flag country={country} /> Representing {country}, fighting out of {region}, like {world!.name}.</span>
          ) : (
          <>
          <span className="muted">Which country do you represent?</span>
          {country && <Flag country={country} scale={4} className="flag-big" />}
          <select
            className="name-input"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              // Every region has a league, so start them on the first one rather than a blank.
              setRegion(COUNTRIES.find((c) => c.name === e.target.value)?.regions[0] ?? "");
            }}
          >
            <option value="" disabled>Country</option>
            {COUNTRIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
          <span className="muted">Where do you fight out of?</span>
          <select className="name-input" value={region} onChange={(e) => setRegion(e.target.value)} disabled={!country}>
            {!country && <option value="">Region</option>}
            {regions.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          </>
          )}
          <span className="muted">How old are you?</span>
          <select className="name-input" value={age} onChange={(e) => setAge(Number(e.target.value))}>
            {Array.from({ length: 13 }, (_, i) => 18 + i).map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <span className="muted">Pick a career path</span>
          <div className="career-paths">
            {PATHS.map((p) => (
              <button key={p.id} type="button" className={`difficulty ${path === p.id ? "selected" : ""}`} onClick={() => setPath(p.id)}>
                <strong>{p.label}</strong>
                <span className="muted">{p.blurb}</span>
              </button>
            ))}
          </div>
          {country && region && (
            <span className="muted career-league">
              {path === "mma"
                ? `You'll start in the ${leagueName({ country, region })}.`
                : `You'll start out ${path === "bjj" ? "in BJJ" : path}, against tougher and tougher opponents. Lose and it's MMA: the amateurs if it's one of your first ${EARLY_FIGHTS} fights, the ${leagueName({ country, region }, "regional")} after that. Win ${SWITCH_STREAK} in a row and the regionals may offer to take you early.`}
            </span>
          )}
          <button className="primary" type="submit" disabled={!ready}>Sign with a promotion</button>
          {onCancel && <button type="button" className="small" onClick={onCancel}>Cancel: keep {world?.name ?? "fighting"}</button>}
        </div>
      </form>
    </>
  );
}

/** Restyle an existing fighter from the hub. */
function ChangeLook({ career, onSave }: { career: Career; onSave: (look: FaceLook) => void }) {
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState(career.look);
  if (!open)
    return (
      <div className="career-look">
        <FighterPreview look={career.look} height={110} kit={activeSport(career)?.sport} />
        <div className="career-build">
          <span className="muted">{formatHeight(career.look.height ?? AVERAGE.height)}</span>
          <span className="muted">{formatWeight(career.look.weight ?? AVERAGE.weight)} · {division(career.look.weight ?? AVERAGE.weight)}</span>
          <button className="small" onClick={() => { setLook(career.look); setOpen(true); }}>Change look</button>
        </div>
      </div>
    );
  return (
    <LookStudio look={look} onChange={setLook} kit={activeSport(career)?.sport}>
      <div className="row">
        <button className="primary" onClick={() => { onSave(look); setOpen(false); }}>Save look</button>
        <button onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </LookStudio>
  );
}

const METHOD: Record<Method, string> = { KO: "KO", submission: "Submission", pin: "Pin", decision: "Decision", towel: "Towel" };
const RESULT = { win: "W", loss: "L", draw: "D" } as const;
/** A result as the record shows it: a no contest (a failed drug test) instead of a draw. */
function resultMark(outcome: "win" | "loss" | "draw", nc?: boolean): string {
  return nc ? "NC" : RESULT[outcome];
}

/** Wins (or losses) by each method, e.g. "2 KO · 1 Sub". */
function byMethod(history: FightRecord[], outcome: "win" | "loss"): string {
  const counts = new Map<Method, number>();
  for (const h of history) if (h.outcome === outcome) counts.set(h.method, (counts.get(h.method) ?? 0) + 1);
  return [...counts].map(([m, n]) => `${n} ${METHOD[m]}`).join(" · ") || "—";
}

/** What a CPU fighter has built up past the defaults besides health, e.g. "24 stamina". */
function grownStats(f: CircuitFighter): string[] {
  const build = cpuBuild(f);
  return [
    ...(f.trained?.stamina ? [`${build.stamina} stamina`] : []),
    ...AREAS.filter((a) => f.trained?.[a]).map((a) => `${build.areas[a]} ${a}`),
  ];
}

/** Someone's perks, each a chip with its icon: tap one for what it gives and what it costs. */
function PerkChips({ perks }: { perks: string[] }) {
  return (
    <span className="perk-chips">
      {perks.map((id) => {
        const p = PERK_INDEX[id];
        return (
          <details key={id} className="perk-chip">
            <summary title={`${p.name}: + ${p.gives}. − ${p.costs}.`}>{p.icon} {p.name}</summary>
            <span className="perk-gives">+ {p.gives}</span>
            <span className="perk-costs">− {p.costs}</span>
          </details>
        );
      })}
    </span>
  );
}

/** What a fighter who isn't yours has trained, learned and picked: their moves' levels, new moves, and perks. */
function Kit({ learned, levels, perks, empty }: { learned: string[]; levels: Record<string, number>; perks: string[]; empty?: string }) {
  const at = (n: number) => Object.values(levels).filter((l) => l === n).length;
  const trained = [5, 4, 3, 2].map((n) => at(n) && `${at(n)} at level ${n}`).filter(Boolean);
  if (!trained.length && !learned.length && !perks.length) return empty ? <p className="muted screen-note">{empty}</p> : null;
  return (
    <>
      {(trained.length > 0 || learned.length > 0) && (
        <p>
          {trained.length > 0 && <><span className="muted">Trained moves:</span> {trained.join(", ")}. </>}
          {learned.length > 0 && <><span className="muted">Learned:</span> {learned.map((id) => getCard(id).name).join(", ")}.</>}
        </p>
      )}
      {perks.length > 0 && <div className="perk-line"><span className="muted">Perks:</span> <PerkChips perks={perks} /></div>}
    </>
  );
}

/** What a CPU fighter has trained, learned and picked with their XP and perk slots (see `cpuMoves`). */
function TrainedMoves({ circuit, f, empty }: { circuit: Circuit; f: CircuitFighter; empty?: string }) {
  return <Kit {...cpuMoves(circuit, f)} empty={empty} />;
}

/** What a boxing, wrestling or BJJ opponent brings: trained moves, stat points and perks (see `sportKit`). */
function SportKit({ sport, them }: { sport: Sport; them: { health: number } }) {
  const kit = sportKit(sport, them);
  const extra = [kit.build.stamina - DEFAULT_CONFIG.maxStamina && `+${kit.build.stamina - DEFAULT_CONFIG.maxStamina} stamina`, ...AREAS.map((a) => kit.build.areas[a] - DEFAULT_CONFIG.areaHealth && `+${kit.build.areas[a] - DEFAULT_CONFIG.areaHealth} ${a}`)].filter(Boolean);
  return (
    <span className="muted sport-kit">
      {extra.length > 0 && <span>Trained: {extra.join(", ")}</span>}
      <Kit learned={kit.learned} levels={kit.levels} perks={kit.perks} />
    </span>
  );
}

/** Who works a CPU fighter's corner (see `cpuCrew`). */
function CornerOf({ circuit, f }: { circuit: Circuit; f: CircuitFighter }) {
  const { coach, cutman } = cpuCrew(f.level, careerWins(circuit, f.id));
  return (
    <p>
      <span className="muted">Corner:</span> {coach.name} ({crewLine(coach)}){cutman ? <>, cutman {cutman.name} ({crewLine(cutman)})</> : ", no cutman"}.
    </p>
  );
}

/** Before a fight: the opponent's style, how they win, what they like to throw and what stops it, and their habits. */
function ScoutingReport({ career, id }: { career: Career; id: string }) {
  const { circuit } = career;
  const f = fighter(circuit, id);
  const report = f && scout(STYLES[f.style].bot);
  if (!f || !report) return null;
  const wins = new Map<Method, number>();
  for (const b of boutsOf(circuit, id)) if (b.winner === id) wins.set(b.method, (wins.get(b.method) ?? 0) + 1);
  const mine = playerBuild(career).health;
  return (
    <details className="scouting" open>
      <summary>Scouting report: {f.name}</summary>
      <p>
        <strong>{STYLES[f.style].label}</strong> · {f.health} health{f.health !== mine ? ` (you have ${mine})` : ""}
        {grownStats(f).map((s) => ` · ${s}`).join("")}
        {wins.size > 0 && <> · wins by {[...wins].map(([m, n]) => `${n} ${METHOD[m]}`).join(", ")}</>}
      </p>
      <TrainedMoves circuit={circuit} f={f} />
      <CornerOf circuit={circuit} f={f} />
      <p><span className="muted">Tells:</span> gives away their next move on about {Math.round(tellChance(f) * 100)}% of turns{tellChance(f) >= 0.4 ? " (sloppy)" : tellChance(f) <= 0.25 ? " (hard to read)" : ""}.</p>
      <p className="muted">Favourite shots, and the card that stops each one:</p>
      <ul>
        {report.favourites.map((x) => (
          <li key={x.attack}>{x.attack}{x.guard && <span className="muted"> → {x.guard}</span>}</li>
        ))}
      </ul>
      {report.never.length > 0 && <p><span className="muted">Never throws:</span> {report.never.join(", ")}.</p>}
      {report.habits.length > 0 && <ul>{report.habits.map((h) => <li key={h}>{h}</li>)}</ul>}
    </details>
  );
}

/**
 * After a finish, the mic's yours, on the post-fight screen: play to the crowd, call someone out (within
 * `CALL_OUT_RANGE` places of you), or shout out a sponsor. One of them, or say nothing; leave without picking and
 * that's saying nothing.
 */
export function MicCard({ career, onMic }: { career: Career; onMic: (choice: MicChoice) => void }) {
  const { circuit, mic } = career;
  const [mode, setMode] = useState<"menu" | "callout" | "sponsor">("menu");
  if (!mic) return null;
  const crowd = CROWD_POP * LEAGUE_PROFILE[mic.level];
  const targets = divisionOf(circuit).rankings.filter((id) => canCallOut(circuit, id));
  const deals = career.sponsorships.deals;
  return (
    <div className="lobby-card fight-night mic">
      <strong>🎤 The mic's yours</strong>
      <span className="muted">You finished {mic.opponent}. The cage is listening: pick one.</span>
      {mode === "menu" && (
        <div className="mic-options">
          <button className="menu-card" onClick={() => onMic({ kind: "crowd" })}>
            <strong>📣 Play to the crowd</strong>
            <span className="muted">+{crowd} popularity, right now.</span>
          </button>
          <button className="menu-card" disabled={targets.length === 0} onClick={() => setMode("callout")}>
            <strong>👉 Call someone out</strong>
            <span className="muted">
              Anyone within {CALL_OUT_RANGE} places of you. They'll be on offer until you fight them, and that fight counts {RIVAL_POP}× for popularity, win or lose.
              {circuit.rival && ` (Replaces your rivalry with ${fighter(circuit, circuit.rival)?.name}.)`}
            </span>
          </button>
          <button className="menu-card" disabled={deals.length === 0} onClick={() => setMode("sponsor")}>
            <strong>💰 Shout out a sponsor</strong>
            <span className="muted">{deals.length === 0 ? "No sponsors yet: they come to you as you get popular." : "Get paid on top of their retainer, and keep your promise to them."}</span>
          </button>
          <button className="small" onClick={() => onMic({ kind: "nothing" })}>Say nothing</button>
        </div>
      )}
      {mode === "callout" && (
        <div className="mic-options">
          {targets.map((id) => {
            const f = fighter(circuit, id)!;
            const r = shownRecordOf(circuit, id);
            return (
              <button key={id} className="menu-card" onClick={() => onMic({ kind: "callout", id })}>
                <strong>{id === champion(circuit) ? "🏆 " : `${rankLabel(rankOf(circuit, id))} · `}{f.name}</strong>
                <span className="muted">{STYLES[f.style].label} · {r.wins}-{r.losses}-{r.draws} · {f.health} health</span>
              </button>
            );
          })}
          <button className="small" onClick={() => setMode("menu")}>← Back</button>
        </div>
      )}
      {mode === "sponsor" && (
        <div className="mic-options">
          {deals.map((d) => {
            const sp = SPONSOR_INDEX[d.sponsor];
            const { owed, left } = dealProgress(d);
            return (
              <button key={d.sponsor} className="menu-card" onClick={() => onMic({ kind: "sponsor", id: d.sponsor })}>
                <strong>{sp.name} · {money(sp.pay)}{sp.bounce ? " (if it clears)" : ""}</strong>
                <span className="muted">{owed} shout-out{owed === 1 ? "" : "s"} owed, {left} fight{left === 1 ? "" : "s"} left on the deal (this one included){owed >= left ? ": now or never" : ""}</span>
              </button>
            );
          })}
          <button className="small" onClick={() => setMode("menu")}>← Back</button>
        </div>
      )}
    </div>
  );
}

/** Your sponsor deals: what each pays, and how many shout-outs you still owe it. */
function SponsorList({ career }: { career: Career }) {
  const { deals } = career.sponsorships;
  if (deals.length === 0)
    return <p className="muted screen-note">No sponsors yet. They make offers as your popularity grows (up to {MAX_DEALS} deals at once): a retainer every fight, and more for every shout-out on the mic after a finish.</p>;
  return (
    <table className="stats-table">
      <tbody>
        {deals.map((d) => {
          const sp = SPONSOR_INDEX[d.sponsor];
          const { owed, left } = dealProgress(d);
          return (
            <tr key={d.sponsor}>
              <td>{sp.name}</td>
              <td>{money(sp.retainer)} a fight + {money(sp.pay)} a shout-out</td>
              <td className="muted">{owed} owed in {left} fight{left === 1 ? "" : "s"}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * The tale of the tape before a fight: you and your opponent side by side, line by line, with whoever has the edge on
 * each number picked out. "Walk out" starts the fight.
 */
function TaleOfTheTape({ career, opponentId, rounds, title, onWalkOut, onClose }: {
  career: Career;
  opponentId: string;
  rounds: number;
  title: boolean;
  onWalkOut: () => void;
  onClose: () => void;
}) {
  const { circuit } = career;
  const them = fighter(circuit, opponentId)!;
  const build = playerBuild(career);
  const side = (id: string) => {
    const r = shownRecordOf(circuit, id);
    const look = id === PLAYER ? career.look : veteranLook(circuit, id) ?? them.look;
    const wins = boutsOf(circuit, id).filter((b) => b.winner === id);
    return {
      look,
      record: `${r.wins}-${r.losses}-${r.draws}`,
      rank: id === champion(circuit) ? "Champion" : rankLabel(rankOf(circuit, id)),
      streak: r.streak,
      finishes: wins.filter((b) => b.method === "KO" || b.method === "submission" || b.method === "pin").length,
      age: ageOf(circuit, id),
      height: look.height ?? AVERAGE.height,
      // You weigh in at your class's limit when you've cut down to it.
      weight: id === PLAYER ? Math.min(look.weight ?? AVERAGE.weight, WEIGHT_CLASSES[weightOf(career).current].limit) : look.weight ?? AVERAGE.weight,
      style: id === PLAYER ? "Your own" : STYLES[them.style].label,
      health: id === PLAYER ? build.health : them.health,
      stamina: id === PLAYER ? build.stamina : cpuBuild(them).stamina,
      areas: id === PLAYER ? build.areas : cpuBuild(them).areas,
    };
  };
  const [me, op] = [side(PLAYER), side(opponentId)];
  // Rows: the label, each side's value as shown, and (for numbers where more is better) who has the edge.
  const rows: { label: string; a: string; b: string; edge?: [number, number] }[] = [
    { label: "Record", a: me.record, b: op.record },
    { label: "Rank", a: me.rank, b: op.rank },
    { label: "Win streak", a: String(me.streak), b: String(op.streak), edge: [me.streak, op.streak] },
    { label: "Finishes", a: String(me.finishes), b: String(op.finishes), edge: [me.finishes, op.finishes] },
    { label: "Age", a: String(me.age), b: String(op.age) },
    { label: "Height", a: formatHeight(me.height), b: formatHeight(op.height), edge: [me.height, op.height] },
    { label: "Weight", a: formatWeight(me.weight), b: formatWeight(op.weight) },
    { label: "Style", a: me.style, b: op.style },
    { label: "Health", a: String(me.health), b: String(op.health), edge: [me.health, op.health] },
    { label: "Stamina", a: String(me.stamina), b: String(op.stamina), edge: [me.stamina, op.stamina] },
    { label: "Head", a: String(me.areas.head), b: String(op.areas.head), edge: [me.areas.head, op.areas.head] },
    { label: "Body", a: String(me.areas.body), b: String(op.areas.body), edge: [me.areas.body, op.areas.body] },
    { label: "Legs", a: String(me.areas.legs), b: String(op.areas.legs), edge: [me.areas.legs, op.areas.legs] },
  ];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal tape-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><h2>Tale of the tape</h2></div>
        <div className="modal-body">
          <p className="muted tape-sub">{title ? "🏆 For the belt · " : ""}{rounds} rounds · {leagueName(career.home, circuit.level)}</p>
          <div className="tape-fighters">
            <div className="tape-fighter">
              <FighterPreview look={me.look} height={110} />
              <strong><Flag country={countryOf(career, PLAYER)} /> {career.name}</strong>
              {nicknameOf(career) && <span className="nickname">“{nicknameOf(career)}”</span>}
            </div>
            <span className="tape-vs">VS</span>
            <div className="tape-fighter">
              <FighterPreview look={op.look} height={110} />
              <strong><Flag country={countryOf(career, opponentId)} /> {them.name}</strong>
            </div>
          </div>
          <table className="tape-table">
            <tbody>
              {rows.map((r) => {
                const [x, y] = r.edge ?? [0, 0];
                return (
                  <tr key={r.label}>
                    <td className={x > y ? "edge" : ""}>{r.a}</td>
                    <th>{r.label}</th>
                    <td className={y > x ? "edge" : ""}>{r.b}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="row tape-actions">
            <button onClick={onClose}>Not yet</button>
            <button className="primary" onClick={onWalkOut}>Walk out</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Everyone on the circuit by name, you included. */
function nameOf(career: Career, id: string): string {
  return id === PLAYER ? career.name : fighter(career.circuit, id)?.name ?? "?";
}

/** The country someone on the circuit represents (none for careers from before countries were picked). */
function countryOf(career: Career, id: string): string | undefined {
  if (id === PLAYER) return career.home?.country;
  const f = fighter(career.circuit, id);
  return f?.yours ? f.country : countryFor(nameOf(career, id), career.home, isInternational(id));
}

/** How far up (+) or down (-) someone moved over the last card. */
function movement(circuit: Circuit, id: string): number {
  const before = circuit.last?.before[levelAt(circuit, id)]?.indexOf(id) ?? -1;
  return before === -1 ? 0 : before - rankOf(circuit, id);
}

const METHOD_LONG: Record<Method, string> = { KO: "KO/TKO", submission: "Submission", pin: "Pin", decision: "Decision", towel: "Towel" };

/** "KO/TKO · R1 3:14" (the time's left off bouts from before times were kept). */
function resultLine(r: NonNullable<Bout["result"]>): string {
  const when = r.round ? ` · R${r.round} ${formatClock(r.seconds ?? 0)}` : "";
  return `${r.nc ? "No contest (failed drug test) · " : r.winner === "draw" ? "Draw · " : ""}${METHOD_LONG[r.method]}${when}`;
}

/** One side of a bout: their face (ringed and ticked if they won), name and record. */
function BoutCorner({ career, id, level, won, side }: { career: Career; id: string; level: Level; won: boolean; side: "red" | "blue" }) {
  const look = id === PLAYER ? career.look : veteranLook(career.circuit, id);
  const r = shownRecordOf(career.circuit, id, level);
  return (
    <div className={`bout-corner ${side} ${won ? "won" : ""}`}>
      <span className="bout-face">
        {look && <PixelFace src={faceDataUrl(look)} scale={1.4} />}
        {won && <span className="bout-tick">✓</span>}
      </span>
      <span className="bout-name">
        <strong><Flag country={countryOf(career, id)} /> {nameOf(career, id)}</strong>
        <span className="muted">{r.wins} - {r.losses} - {r.draws}</span>
      </span>
    </div>
  );
}

/** Your next fight as a poster: both faces under the lights, names, records and flags, and the event across the top. */
function FightPoster({ career, opponent, event, when, rounds, title }: { career: Career; opponent: string; event: string; when: string; rounds: number; title: boolean }) {
  const level = career.circuit.level;
  const side = (id: string, corner: "red" | "blue") => {
    const look = id === PLAYER ? career.look : veteranLook(career.circuit, id);
    const r = shownRecordOf(career.circuit, id, level);
    return (
      <div className={`poster-side ${corner}`}>
        <span className="poster-face">{look && <PixelFace src={faceDataUrl(look)} scale={4} />}</span>
        <strong><Flag country={countryOf(career, id)} /> {nameOf(career, id)}</strong>
        <span className="poster-record">{r.wins}-{r.losses}-{r.draws}</span>
      </div>
    );
  };
  return (
    <div className={`fight-poster ${title ? "title" : ""}`}>
      <div className="poster-event">{event}{title && <span className="poster-belt"> · Title fight 🏆</span>}</div>
      <div className="poster-main">
        {side(PLAYER, "blue")}
        <span className="poster-vs">VS</span>
        {side(opponent, "red")}
      </div>
      <div className="poster-foot">{when} · {rounds} rounds{title ? " for the belt" : ""}</div>
    </div>
  );
}

/**
 * A finished card, bout by bout like a results page: both fighters, a tick on the winner, and how and when it ended.
 * Every league fights on every card: tabs switch between them, starting on yours. Main event first.
 */
export function CardResults({ career, card }: { career: Career; card: FightCard }) {
  const mine = card.bouts.find((b) => b.red === PLAYER || b.blue === PLAYER)?.level ?? career.circuit.level;
  const levels = LEVELS.filter((l) => card.bouts.some((b) => b.level === l && b.result)).reverse();
  const [shown, setShown] = useState<Level>(mine);
  const level = levels.includes(shown) ? shown : levels[0];
  const bouts = card.bouts.filter((b) => b.level === level && b.result).reverse();
  return (
    <div className="fight-card-results">
      {levels.length > 1 && (
        <div className="card-tabs">
          {levels.map((l) => (
            <button key={l} className={`card-tab ${l === level ? "active" : ""} ${l === mine ? "mine" : ""}`} title={l === mine ? "Your league" : undefined} onClick={() => setShown(l)}>
              {leagueShort(l)}
            </button>
          ))}
        </div>
      )}
      {bouts.map((b, i) => {
        const r = b.result!;
        const tag = [b.title && "🏆 Title fight", i === 0 ? "Main event" : i === 1 ? "Co-main" : null].filter(Boolean).join(" · ");
        return (
          <div key={`${b.red}-${b.blue}`} className={`bout-row ${b.red === PLAYER || b.blue === PLAYER ? "me" : ""}`}>
            <div className="bout-meta">
              <span>{leagueShort(b.level)}{tag && <span className="muted"> · {tag}</span>}</span>
              <span className="muted">Final</span>
            </div>
            <div className="bout-sides">
              <BoutCorner career={career} id={b.red} level={b.level} won={r.winner === b.red} side="red" />
              <BoutCorner career={career} id={b.blue} level={b.level} won={r.winner === b.blue} side="blue" />
            </div>
            <div className="bout-result">{resultLine(r)}</div>
          </div>
        );
      })}
    </div>
  );
}

/** Someone on the circuit, on the Rankings screen: build, style, health, record, and every bout, each opponent a link to theirs. */
function FighterDetail({ career, id, onOpen, onBack }: {
  career: Career;
  id: string;
  onOpen: (id: string) => void;
  /** Back to the profile this one was opened from, or to the rankings. */
  onBack: () => void;
}) {
  const { circuit } = career;
  const f = fighter(circuit, id);
  const look = (f && veteranLook(circuit, id)) ?? career.look;
  const rank = rankOf(circuit, id);
  const retired = f?.retired !== undefined;
  const holdsBelt = champion(circuit, levelAt(circuit, id)) === id;
  const legend = f?.yours ? career.legends?.find((l) => l.id === id) : undefined;
  const r = shownRecordOf(circuit, id);
  const bouts = boutsOf(circuit, id);
  // Records carry fights from before the circuit kept its books (the amateurs' starting records): count those apart.
  // The record shown is amateur or pro, so only count the bouts on the same side of that line.
  const pro = levelAt(circuit, id) !== "amateur";
  const tally = (won: (w: string) => boolean) => bouts.filter((b) => (b.level !== "amateur") === pro && won(b.winner)).length;
  const prior = { wins: r.wins - tally((w) => w === id), losses: r.losses - tally((w) => w !== id && w !== "draw"), draws: r.draws - tally((w) => w === "draw") };
  const hasPrior = prior.wins + prior.losses + prior.draws > 0;
  return (
    <>
      <div className="screen-head">
        <button className="small" onClick={onBack}>← Back</button>
        <h2>{holdsBelt && "🏆 "}<Flag country={countryOf(career, id)} scale={2} /> {nameOf(career, id)}</h2>
      </div>
      <div className="profile-top">
        <FighterPreview look={look} height={120} />
        <div className="career-tiles">
          <div className="tile"><span className="muted">Rank</span><strong>{retired ? "Retired" : holdsBelt ? "Champion" : rankLabel(rank)}</strong></div>
          <div className="tile"><span className="muted">Record</span><strong>{r.wins}-{r.losses}-{r.draws}{r.streak >= 2 && !retired ? ` · W${r.streak}` : ""}</strong></div>
          <div className="tile"><span className="muted">Style</span><strong>{f && !f.yours ? STYLES[f.style].label : "Your own"}</strong></div>
          <div className="tile"><span className="muted">HP</span><strong>{f?.health ?? playerBuild(career).health}</strong></div>
          <div className="tile"><span className="muted">{retired ? "Retired at" : "Age"}</span><strong>{ageOf(circuit, id, retired ? f!.retired : undefined)}</strong></div>
        </div>
      </div>
      {f && !f.yours && <p className="muted screen-note">{STYLES[f.style].blurb}</p>}
      {f && !f.yours && <CpuJuice circuit={circuit} f={f} />}
      {f && !f.yours && !retired && <div className="muted screen-note"><CornerOf circuit={circuit} f={f} /></div>}
      {retired && <p className="muted screen-note">Retired {monthLabel(monthOf(circuit, f!.retired!))}{legend ? ` · one of yours · ${legendLine(legend)}` : ""}</p>}
      <p className="muted screen-note">{formatHeight(look.height ?? AVERAGE.height)} · {formatWeight(look.weight ?? AVERAGE.weight)} · {division(look.weight ?? AVERAGE.weight)}</p>
      {f && !f.yours && (
        <>
          <h3>Moves and perks</h3>
          <div className="screen-note fighter-kit">
            {grownStats(f).length > 0 && <p><span className="muted">Trained:</span> {grownStats(f).join(", ")}.</p>}
            <TrainedMoves circuit={circuit} f={f} empty={`Nothing trained yet, and no perks: the first slot opens at ${WINS_PER_PERK_SLOT} wins.`} />
          </div>
        </>
      )}
      <h3>Fight record</h3>
      {bouts.length === 0 ? (
        <p className="muted screen-note">No fights on the circuit yet.</p>
      ) : (
        <table className="stats-table fight-history">
          <tbody>
            {bouts.map((b, i) => {
              const opp = opponentIn(b, id);
              const outcome = b.winner === "draw" ? "draw" : b.winner === id ? "win" : "loss";
              return (
                <tr key={bouts.length - i}>
                  <td className={`result-${outcome}`}>{resultMark(outcome, b.nc)}</td>
                  <td>{b.title && "🏆 "}<button className="link" onClick={() => onOpen(opp)}>{nameOf(career, opp)}</button></td>
                  <td>{METHOD[b.method]}</td>
                  <td className="muted">{cardName(career.home, b.card, b.level)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {hasPrior && <p className="muted screen-note">Plus {prior.wins}-{prior.losses}-{prior.draws} before joining the circuit.</p>}
    </>
  );
}

/** A CPU fighter's run-ins with the testers, and the gossip about them. */
function CpuJuice({ circuit, f }: { circuit: Circuit; f: CircuitFighter }) {
  const busts = f.busts ?? [];
  const ban = banOf(circuit, f.id);
  const juiced = !!f.cycle && f.cycle.on > 0;
  if (!busts.length && !juiced && !f.banned) return null;
  return (
    <p className="muted screen-note juice-note">
      {f.banned ? "🧪 Banned for life after a third failed drug test." : ban !== null ? `🧪 Suspended for a failed drug test, until ${monthLabel(monthOf(circuit, ban))}.` : ""}
      {!f.banned && busts.length > 0 && ` ${busts.length} failed drug test${busts.length > 1 ? "s" : ""} on their record (last ${monthLabel(monthOf(circuit, busts[busts.length - 1]))}).`}
      {juiced && ` 💪 Looks a lot bigger lately (+${CYCLES[f.cycle!.kind].health} health). People are talking.`}
    </p>
  );
}

/** Your trained number for an attribute. */
function attrValue(build: FighterBuild, attr: Attribute): number {
  return attr === "hp" ? build.health : attr === "stamina" ? build.stamina : build.areas[attr];
}

/** The Gym screen, in three parts: your gym (money, what the last fight paid, points to put into your fighter, and the gyms you
 * could move to), then your coach and the coaches you could hire, then the same for cutmen. */
function GymScreen({ career, midFight, onJoinGym, onTrain, onCrew, onJuice }: {
  career: Career;
  /** A fight's on: points spent now wouldn't count in it, so they wait. */
  midFight: boolean;
  onJoinGym: (id: GymId) => void;
  onTrain: (attr: Attribute) => void;
  onCrew: (change: CrewChange) => void;
  onJuice: (action: JuiceAction) => void;
}) {
  const { training: t, payday } = career;
  const build = buildOf(t);
  const gym = GYMS[t.gym];
  const [view, setView] = useState<"gym" | "coach" | "cutman" | "doc">("gym");
  return (
    <>
      <div className="screen-head"><h2>Gym</h2></div>
      <div className="card-tabs moves-tabs">
        <button className={`card-tab ${view === "gym" ? "active" : ""}`} onClick={() => setView("gym")}>Gym{t.points > 0 && <span className="muted"> {t.points}</span>}</button>
        <button className={`card-tab ${view === "coach" ? "active" : ""}`} onClick={() => setView("coach")}>Coaches</button>
        <button className={`card-tab ${view === "cutman" ? "active" : ""}`} onClick={() => setView("cutman")}>Cutmen</button>
        <button className={`card-tab ${view === "doc" ? "active" : ""}`} onClick={() => setView("doc")}>The Doc{detectable(career.juice) && <span className="muted"> 💉</span>}</button>
      </div>
      {view === "doc" ? <DocScreen career={career} onJuice={onJuice} /> : view !== "gym" ? <CornerCrew career={career} role={view} midFight={midFight} onCrew={onCrew} /> : <>
      <div className="career-tiles training-tiles">
        <div className="tile"><span className="muted">Cash</span><strong>{money(t.cash)}</strong></div>
        <div className="tile"><span className="muted">Purse</span><strong>{money(currentPurse(career))} + {money(currentPurse(career))} to win</strong></div>
        <div className="tile"><span className="muted">Gym</span><strong>{gym.name}</strong></div>
      </div>
      {payday && (
        <p className="muted payday">
          Last fight: {money(payday.show)} to show{payday.win > 0 && <> + {money(payday.win)} to win</>}{!!payday.bonus && <> + {money(payday.bonus)} for keeping the belt</>}{!!payday.fightBonus && <> + {money(payday.fightBonus)} Fight Night bonus</>}
          {payday.fee > 0 && <> · −{money(payday.fee)} {GYMS[payday.gym].name} fee</>}
          {!!payday.crewFee && <> · −{money(payday.crewFee)} corner crew</>}
          {" "}· +{payday.points} training point{payday.points > 1 ? "s" : ""}
        </p>
      )}
      <p className="muted train-hint">
        {t.points > 0
          ? midFight
            ? `${t.points} point${t.points > 1 ? "s" : ""} to spend once this fight's done.`
            : `${t.points} point${t.points > 1 ? "s" : ""} to spend: each one is +1.`
          : `No points to spend. ${gym.name} gives you ${gym.points} after every fight.`}
      </p>
      <div className="train-attrs">
        {ATTRIBUTES.map((a) => (
          <button key={a.id} className="train-attr" disabled={t.points <= 0 || midFight} onClick={() => onTrain(a.id)}>
            <span className="muted">{a.label}</span>
            <strong>{attrValue(build, a.id)}</strong>
            {t.trained[a.id] > 0 && <span className="muted trained">+{t.trained[a.id]} trained</span>}
          </button>
        ))}
      </div>
      <h3>Gyms</h3>
      <div className="gyms">
        {Object.values(GYMS).map((g) => {
          const mine = g.id === t.gym;
          const short = t.cash < g.signUp;
          const own = gymCrew(g.id);
          return (
            <div key={g.id} className={`gym ${mine ? "mine" : ""}`}>
              <div className="gym-text">
                <strong>{g.name}</strong>
                <span className="muted">
                  {g.signUp ? `${money(g.signUp)} to join · ${money(g.fee)} a fight` : "Free"} · +{g.points} point{g.points > 1 ? "s" : ""} a fight
                  {GYM_PERK_SLOTS[g.id] && <> · <span className="perk-slot-tag">+{GYM_PERK_SLOTS[g.id]} perk slot{GYM_PERK_SLOTS[g.id]! > 1 ? "s" : ""}</span></>}
                </span>
                <span className="muted">Corner: {own.coach.name} ({crewLine(own.coach)}){own.cutman && <>, cutman {own.cutman.name} ({crewLine(own.cutman)})</>}</span>
                <span className="muted">{g.blurb}</span>
              </div>
              {mine ? (
                <span className="gym-tag">Your gym</span>
              ) : (
                <button
                  className="small"
                  disabled={short}
                  title={short ? `You need ${money(g.signUp - t.cash)} more` : undefined}
                  onClick={() => {
                    const cost = g.signUp ? ` for ${money(g.signUp)}` : "";
                    const fee = g.fee ? ` Its ${money(g.fee)} fee comes out of every purse, and if you can't cover it you're back with Coach Davis.` : "";
                    if (window.confirm(`Sign up with ${g.name}${cost}?${fee}`)) onJoinGym(g.id);
                  }}
                >
                  Join
                </button>
              )}
            </div>
          );
        })}
      </div>
      </>}
    </>
  );
}

export type CrewChange = { hire: string } | { release: CrewRole };
export type JuiceAction = { buy: CycleKind; doc: DocId } | "stop";

/** "1 turn", "3 turns". */
function turns(n: number): string {
  return `${n} turn${n === 1 ? "" : "s"}`;
}

/** Where you stand with the testers: on a cycle, coming off one, clean, or banned. */
function JuiceStatus({ career }: { career: Career }) {
  const j = juiceOf(career.juice);
  const c = j.cycle;
  const health = cycleHealth(j);
  if (j.banned) return <div className="lobby-card juice-status banned"><strong>🧪 Banned for life</strong><span className="muted">Three failed tests. No league will touch you.</span></div>;
  if (!c && j.suspended <= 0) return null;
  return (
    <div className={`lobby-card juice-status ${detectable(j) ? "hot" : ""}`}>
      {j.suspended > 0 && <strong>🧪 Suspended until {banEnds(career)}</strong>}
      {j.suspended > 0 && <span className="muted">{turns(j.suspended)} left on your ban. You still train, but no fights and no purse.</span>}
      {c && c.on > 0 && <strong>💉 On a {CYCLES[c.kind].label.toLowerCase()}: {turns(c.on)} left</strong>}
      {c && c.on > 0 && <span className="muted">+{CYCLES[c.kind].points} training point{CYCLES[c.kind].points > 1 ? "s" : ""} every camp, +{CYCLES[c.kind].health} health in the cage.</span>}
      {c && c.on === 0 && c.crash > 0 && <strong>📉 Crashing: {health} health for {turns(c.crash)}</strong>}
      {c && detectable(j) && <span className="juice-clock">Clears in {turns(clearsIn(j))}</span>}
      {c && !detectable(j) && <span className="muted">You'd test clean now.</span>}
    </div>
  );
}

/** The Doc: buy a cycle, come off one, and what you've put in your body so far. */
function DocScreen({ career, onJuice }: { career: Career; onJuice: (action: JuiceAction) => void }) {
  const j = juiceOf(career.juice);
  const cash = career.training.cash;
  const lost = yearsLost(j);
  return (
    <>
      <p className="muted train-hint">
        A cycle lasts {CYCLE_TURNS} turns (a fight or a sit-out each). Then you crash for a while, and it stays in your system a few turns more. Every fight
        can be tested, the bigger leagues most of all, and there are random tests too. Be clean by fight night. Fail one and it's a ban: a year or two the first time,
        four years the second, life the third.
      </p>
      <JuiceStatus career={career} />
      {j.cycle && j.cycle.on > 0 && (
        <button className="small" onClick={() => window.confirm("Come off the cycle now? The boost's gone straight away, and the clock to clean starts.") && onJuice("stop")}>
          Come off it now
        </button>
      )}
      {(Object.keys(DOCS) as DocId[]).map((id) => {
        const d = DOCS[id];
        return (
          <div key={id}>
            <h3>{d.name}</h3>
            <p className="muted train-hint">{d.blurb}</p>
            <div className="gyms">
              {(Object.keys(CYCLES) as CycleKind[]).map((kind) => {
                const spec = CYCLES[kind];
                const why = cantStartCycle(j, cash, kind, id);
                return (
                  <div key={kind} className="gym">
                    <div className="gym-text">
                      <strong>{spec.label} · {money(d.price[kind])}</strong>
                      <span className="muted">+{spec.points} training point{spec.points > 1 ? "s" : ""} a camp and +{spec.health} health for {turns(CYCLE_TURNS)}, then −{spec.crash} health for {turns(spec.crashTurns)}. Detectable for {turns(d.window[kind])} after.</span>
                      <span className="muted">{spec.blurb}</span>
                    </div>
                    <button
                      className="small"
                      disabled={!!why}
                      title={why ?? undefined}
                      onClick={() => window.confirm(`Buy a ${spec.label.toLowerCase()} from ${d.name} for ${money(d.price[kind])}? It starts now.`) && onJuice({ buy: kind, doc: id })}
                    >
                      Buy
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      <p className="muted train-hint">
        Cycles so far: {j.taken.light} light, {j.taken.heavy} heavy. Failed tests: {j.busts}.
        {lost > 0 ? ` Your body's paying for it: you'll start declining ${lost} year${lost > 1 ? "s" : ""} early.` : " Every heavy cycle (or two light ones) brings your over-35 decline a year sooner."}
      </p>
    </>
  );
}

/** One seat in your corner between rounds (the coach's or the cutman's): who's in it, what they give back, and who else you could hire. */
function CornerCrew({ career, role, midFight, onCrew }: { career: Career; role: CrewRole; midFight: boolean; onCrew: (change: CrewChange) => void }) {
  const t = career.training;
  const popularity = career.popularity.score;
  const now = cornerCrew(t);
  const fee = crewFee(t);
  const row = (role: CrewRole, m: CrewMember | null) => (
    <div className={`gym ${m ? "mine" : ""}`}>
      <div className="gym-text">
        <strong>{m ? m.name : "Nobody"}</strong>
        <span className="muted">
          {m ? `${crewLine(m)} between rounds` : "Nobody to close the cuts: health never comes back mid-fight."}
          {m && (m.gym ? ` · comes with ${GYMS[m.gym].name}` : ` · ${money(m.fee)} a fight`)}
        </span>
        {m?.blurb && <span className="muted">{m.blurb}</span>}
      </div>
      {m && !m.gym && (
        <button className="small" disabled={midFight} onClick={() => onCrew({ release: role })}>
          Let go
        </button>
      )}
    </div>
  );
  return (
    <>
      <p className="muted train-hint">
        Between rounds everyone gets +{DEFAULT_CONFIG.roundStamina} stamina and +{DEFAULT_CONFIG.areaRoundRegen} head, body and legs.{" "}
        {role === "coach" ? "Your coach gets you more of both." : "A cutman gets health back, which nothing else does."}
        {fee > 0 && ` Your hired crew cost ${money(fee)} a fight; if you can't pay, they walk.`}
        {midFight && " Changes wait until this fight's done."}
      </p>
      <h3>{role === "coach" ? "Your coach" : "Your cutman"}</h3>
      <div className="gyms">{row(role, role === "coach" ? now.coach : now.cutman)}</div>
      <h3>{role === "coach" ? "Coaches for hire" : "Cutmen for hire"}</h3>
      <p className="muted train-hint">They'll take your call once you're popular enough ({popularity} popularity now). Hired crew go with you if you change gyms.</p>
      <div className="gyms">
        {HIREABLE.filter((m) => m.role === role).map((m) => {
          const hired = t.crew?.[m.role] === m.id;
          const why = cantHire(t, popularity, m.id);
          const replaces = m.role === "coach" ? now.coach : now.cutman;
          return (
            <div key={m.id} className={`gym ${hired ? "mine" : ""} ${popularity < m.popularity ? "locked" : ""}`}>
              <div className="gym-text">
                <strong>{m.name}</strong>
                <span className="muted">{crewLine(m)} between rounds · {money(m.fee)} a fight{popularity < m.popularity && ` · 🔒 ${m.popularity} popularity`}</span>
                <span className="muted">{m.blurb}</span>
              </div>
              {hired ? (
                <span className="gym-tag">In your corner</span>
              ) : (
                <button
                  className="small"
                  disabled={!!why || midFight}
                  title={why ?? undefined}
                  onClick={() => {
                    const out = replaces && (replaces.gym ? ` ${replaces.name} steps back (still there if you let ${m.name} go).` : ` ${replaces.name} goes.`);
                    if (window.confirm(`Hire ${m.name} for ${money(m.fee)} a fight?${out ?? ""}`)) onCrew({ hire: m.id });
                  }}
                >
                  Hire
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

const PHASE_LABEL: Record<Phase, string> = { standing: "Standing", clinch: "Clinch", ground: "Ground" };
const KIND_LABEL: Record<CardKind, string> = { attack: "Attacks", defense: "Defenses", movement: "Movement" };
/** The cheapest gym that teaches each tier. */
const TIER_GYM: Record<number, string> = Object.fromEntries(Object.values(GYMS).reverse().map((g) => [g.tier, g.name]));

/** Level pips: filled up to the card's level, out of how far it can go. */
function Pips({ level, max }: { level: number; max: number }) {
  return <span className="pips" aria-label={`Level ${level} of ${max}`}>{"●".repeat(level)}{"○".repeat(max - level)}</span>;
}

/** Everything about a move: the full card rules at its current level, what each level adds, and who teaches it. */
function MoveDetails({ id, level }: { id: string; level: number }) {
  const card = getCard(level > 1 ? `${id}@${level}` : id);
  const max = maxLevel(getCard(id));
  const tier = MOVE_TIERS[id];
  return (
    <div className="move-details">
      <CardDetails card={card} title={false} />
      {max > 1 && (
        <ul className="move-levels">
          {Array.from({ length: max - 1 }, (_, i) => i + 2).map((lv) => (
            <li key={lv} className={lv <= level ? "reached" : ""}>{lv <= level ? "✓" : "○"} Level {lv}: {levelPerk(id, lv)}</li>
          ))}
        </ul>
      )}
      <span className="muted">{tier ? `Taught at ${tier === 1 ? "any gym" : `${TIER_GYM[tier]} or better`}` : "A starter move: every fighter knows it"}</span>
    </div>
  );
}

/** A move's name and summary line; tap it to open or close its details. */
function MoveSummary({ open, onToggle, children }: { open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className="move-text" role="button" tabIndex={0} aria-expanded={open} onClick={onToggle} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onToggle())}>
      {children}
    </div>
  );
}

/** The three parts of the Moves screen. */
type MovesView = "loadout" | "learn" | "perks";

/**
 * The Moves screen: XP to spend, then one of three views: your loadout phase by phase (copies of each card, and training
 * one up a level), the moves you could learn (those your gym can't teach yet tucked away below), and your perks.
 */
function MovesScreen({ career, midFight, onLearn, onLevel, onCopies, onPerk }: {
  career: Career;
  /** A fight's on: its deck was dealt when it started, so changes wait for the next one. */
  midFight: boolean;
  onLearn: (id: string) => void;
  onLevel: (id: string) => void;
  onCopies: (id: string, n: number) => void;
  onPerk: (id: string) => void;
}) {
  const m = career.moves;
  const slots = perkSlots(career.wins, career.training.gym);
  const nextSlot = (Math.floor(career.wins / WINS_PER_PERK_SLOT) + 1) * WINS_PER_PERK_SLOT;
  const gymSlots = GYM_PERK_SLOTS[career.training.gym] ?? 0;
  // Where the next slot comes from: the next five wins, and a better gym.
  const moreSlots = ` Another slot opens at ${nextSlot} wins.${gymSlots === 0
      ? ` ${GYMS.summit.name} adds one more, ${GYMS.dagestan.name} two.`
      : gymSlots === 1
        ? ` ${GYMS.dagestan.name} adds two, not one.`
        : ""}`;
  const tier = GYMS[career.training.gym].tier;
  const short = shortPiles(m);
  const learnable = Object.keys(MOVE_TIERS)
    .filter((id) => !m.known.includes(id))
    .sort((a, b) => MOVE_TIERS[a] - MOVE_TIERS[b] || PHASES.indexOf(pileOf(a).phase) - PHASES.indexOf(pileOf(b).phase));
  const teachable = learnable.filter((id) => MOVE_TIERS[id] <= tier);
  const locked = learnable.filter((id) => MOVE_TIERS[id] > tier);
  const [view, setView] = useState<MovesView>("loadout");
  const [phase, setPhase] = useState<Phase>(short[0]?.phase ?? "standing");
  const [showLocked, setShowLocked] = useState(false);
  // The move whose details are open (one at a time).
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));

  const learnRow = (id: string) => {
    const card = getCard(id);
    const isLocked = MOVE_TIERS[id] > tier;
    const why = cantLearn(m, id, tier);
    return (
      <div key={id} className={`move-row learn ${isLocked ? "locked" : ""}`}>
        <MoveSummary open={open === id} onToggle={() => toggle(id)}>
          <span><strong>{card.name}</strong> <span className="muted details-caret">{open === id ? "▴" : "▾"}</span></span>
          <span className="muted">
            {PHASE_LABEL[card.phase]} {card.kind} · {card.stamina}⚡ · {card.kind === "defense" ? `guards ${GUARD_LABELS[card.guard]}` : brief(card)}
          </span>
        </MoveSummary>
        <div className="move-actions">
          {isLocked ? (
            <span className="muted gym-tag">🔒 {TIER_GYM[MOVE_TIERS[id]]}</span>
          ) : (
            <button className={`small ${!why && !midFight ? "spend" : ""}`} disabled={!!why || midFight} title={why ?? undefined} onClick={() => onLearn(id)}>Learn · {moveCost(id)} XP</button>
          )}
        </div>
        {open === id && <MoveDetails id={id} level={1} />}
      </div>
    );
  };

  return (
    <>
      <div className="screen-head"><h2>Moves</h2></div>
      <div className="moves-summary">
        <div className={`moves-xp ${m.xp > 0 ? "has" : ""}`}><strong>{m.xp}</strong><span>XP to spend</span></div>
        <div className="muted moves-summary-text">
          {midFight
            ? "Your fight's already under way: changes here count from your next one."
            : m.xp > 0
              ? "Learn a new move, or train one you know up a level (as far as 5). Basic moves cost 1 XP; advanced ones 2 or 3, and levels 4 and 5 cost double."
              : "Every win is 1 XP, and achievements (on your Profile) pay more."}
          <span>{m.known.length} moves known · {m.perks.length}/{slots} perks</span>
        </div>
      </div>
      {activeSport(career) && (
        <p className="muted screen-note">
          {sportLabel(activeSport(career)!.sport)} rules: only the legal cards in your loadout come with you ({RULESETS[activeSport(career)!.sport].blurb.split(".")[0].toLowerCase()}), and each pile is topped back up from the legal moves you know. Everything you learn still counts once you switch to MMA.
        </p>
      )}
      {short.length > 0 && (
        <p className="error screen-note">
          Fill your loadout before you fight: {short.map((p) => `${PHASE_LABEL[p.phase]} ${KIND_LABEL[p.kind].toLowerCase()} ${p.have}/${p.size}`).join(", ")}.
        </p>
      )}

      <div className="card-tabs moves-tabs">
        <button className={`card-tab ${view === "loadout" ? "active" : ""}`} onClick={() => setView("loadout")}>Loadout{short.length > 0 && " ⚠️"}</button>
        <button className={`card-tab ${view === "learn" ? "active" : ""}`} onClick={() => setView("learn")}>Learn <span className="muted">{teachable.length}</span></button>
        <button className={`card-tab ${view === "perks" ? "active" : ""}`} onClick={() => setView("perks")}>Perks <span className="muted">{m.perks.length}/{slots}</span></button>
      </div>

      {view === "loadout" && (
        <>
          <div className="phase-chips">
            {PHASES.map((p) => (
              <button key={p} className={`phase-chip ${phase === p ? "on" : ""}`} onClick={() => setPhase(p)}>
                {PHASE_LABEL[p]}{short.some((s) => s.phase === p) && " ⚠️"}
              </button>
            ))}
          </div>
          {KINDS.map((kind) => {
            const ids = m.known.filter((id) => { const p = pileOf(id); return p.phase === phase && p.kind === kind; });
            const total = pileTotal(m.deck, phase, kind);
            const size = pileSize(phase, kind);
            return (
              <div key={kind} className="move-pile">
                <div className="move-pile-head">
                  <strong>{KIND_LABEL[kind]}</strong>
                  <span className={total < size ? "error" : "muted"}>{total}/{size} cards</span>
                </div>
                {ids.map((id) => {
                  const level = levelOf(m, id);
                  const max = maxLevel(getCard(id));
                  const card = getCard(perkedId(level > 1 ? `${id}@${level}` : id, m.perks));
                  const n = m.deck[phase][kind][id] ?? 0;
                  const why = cantLevel(m, id);
                  return (
                    <div key={id} className={`move-row ${n === 0 ? "benched" : ""}`}>
                      <MoveSummary open={open === id} onToggle={() => toggle(id)}>
                        <span><strong>{card.name}</strong> {max > 1 && <Pips level={level} max={max} />} <span className="muted details-caret">{open === id ? "▴" : "▾"}</span></span>
                        <span className="muted">
                          {card.stamina}⚡ · {card.kind === "defense" ? `guards ${GUARD_LABELS[card.guard]}` : brief(card)}
                          {level < max && <> · <span className="next-level">next: {levelPerk(id, level + 1)}</span></>}
                        </span>
                      </MoveSummary>
                      <div className="move-actions">
                        {level < max ? (
                          <button className={`small ${!why && !midFight ? "spend" : ""}`} disabled={!!why || midFight} title={why ?? `Level ${level + 1}: ${levelPerk(id, level + 1)}`} onClick={() => onLevel(id)}>
                            Train ↑ · {levelCost(id, level + 1)} XP
                          </button>
                        ) : max > 1 ? <span className="maxed">Maxed</span> : null}
                        <div className="copies" title="Copies in your loadout">
                          <button className="small" disabled={n <= 0 || midFight} onClick={() => onCopies(id, n - 1)} aria-label={`One fewer ${card.name}`}>−</button>
                          <span>×{n}</span>
                          <button className="small" disabled={n >= MAX_COPIES || total >= size || midFight} onClick={() => onCopies(id, n + 1)} aria-label={`One more ${card.name}`}>+</button>
                        </div>
                      </div>
                      {open === id && <MoveDetails id={id} level={level} />}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </>
      )}

      {view === "learn" && (
        <>
          {teachable.length > 0
            ? <div className="move-pile">{teachable.map(learnRow)}</div>
            : <p className="muted train-hint">You've learned everything {GYMS[career.training.gym].name} can teach.{locked.length > 0 && " A better gym (on the Gym tab) teaches more."}</p>}
          {locked.length > 0 && (
            <>
              <button className="link locked-toggle" onClick={() => setShowLocked((s) => !s)}>
                {showLocked ? "▴" : "▾"} {locked.length} move{locked.length > 1 ? "s" : ""} need a better gym
              </button>
              {showLocked && <div className="move-pile">{locked.map(learnRow)}</div>}
            </>
          )}
        </>
      )}

      {view === "perks" && (
        <>
          <p className="muted train-hint">
            {slots === 0
              ? `Your first perk slot opens at ${WINS_PER_PERK_SLOT} wins, and another every ${WINS_PER_PERK_SLOT} wins after. Every perk gives something and costs something.`
              : `Pick ${slots === 1 ? "one perk" : `up to ${slots} perks`}: every one gives something and costs something. Swap them any time between fights.${moreSlots}${gymSlots ? ` ${gymSlots === 1 ? "One slot comes" : "Two slots come"} from ${GYMS[career.training.gym].name}: leave and ${gymSlots === 1 ? "it goes" : "they go"}.` : ""}`}
          </p>
          <div className="perk-grid">
            {PERKS.map((p) => {
              const on = m.perks.includes(p.id);
              const full = !on && m.perks.length >= slots;
              return (
                <div key={p.id} className={`perk ${on ? "on" : ""} ${!on && slots === 0 ? "locked" : ""}`}>
                  <div className="perk-head">
                    <strong><span className="perk-icon" aria-hidden>{p.icon}</span> {p.name}</strong>
                    <button className="small" disabled={midFight || full} title={full ? (slots === 0 ? `Opens at ${WINS_PER_PERK_SLOT} wins` : "Your perk slots are full: take one off first") : undefined} onClick={() => onPerk(p.id)}>
                      {on ? "Remove" : "Pick"}
                    </button>
                  </div>
                  <span className="perk-gives">+ {p.gives}</span>
                  <span className="perk-costs">− {p.costs}</span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

/** A contract up for signing, on the confirm screen. */
interface Signing {
  title: string;
  terms: string;
  warning: string;
  sign: () => void;
}

/** Your next boxing or wrestling opponent, and the button to sign for them. */
function SportContract({ career, onSign }: { career: Career; onSign: () => void }) {
  const sport = activeSport(career)!;
  const { next } = sport;
  const bot = sportBot(sport.sport);
  return (
    <div className="menu offers">
      <div className={`menu-card contract ${next.boss ? "title" : ""}`}>
        <span className="contract-head">
          <span className="muted">{sportLabel(sport.sport)} · fight {sportFights(sport) + 1} · {boutLength(sport.sport, sportRounds(sport.sport, next))}</span>
          <span className="contract-tag">{next.boss ? BOSSES[sport.sport].tag : ""}</span>
        </span>
        <strong><Flag country={countryFor(next.name, career.home, !!next.boss)} /> {next.boss ? `${BOSS_PRIZE[sport.sport]} ${next.name}` : next.name}</strong>
        <span className="muted">{next.health} health · {SPORT_STYLES[sport.sport].blurb}</span>
        <span className="muted">Likes: {scout(bot)?.favourites.map((x) => x.attack).join(", ")}</span>
        <SportKit sport={sport.sport} them={next} />
        <span className="muted">{RULESETS[sport.sport].blurb}</span>
        <button className="primary contract-sign" onClick={onSign}>Sign to fight {next.name.split(" ")[0]}</button>
      </div>
    </div>
  );
}

/** The world championships: the invitation (enter, or not this time), or the bracket you're in and your next match. */
function WorldsCard({ career, onWorlds }: { career: Career; onWorlds: (what: "enter" | "decline" | "sign") => void }) {
  const invite = worldsInvite(career);
  const w = activeWorlds(career) ?? invite;
  if (!w) return null;
  const { next } = w;
  const spec = WORLDS_ROUNDS[w.round];
  return (
    <div className="menu offers">
      <div className={`menu-card contract ${w.round === WORLDS_ROUNDS.length - 1 ? "title" : ""}`}>
        <span className="contract-head">
          <span className="muted">🌍 {w.year} World Wrestling Championships</span>
          <span className="contract-tag">{invite ? "Invitation" : spec.label}</span>
        </span>
        {/* The bracket: rounds won, the one you're on, and the ones to come. */}
        <span className="muted">
          {WORLDS_ROUNDS.map((r, i) => (i < w.round ? `✓ ${r.label}` : i === w.round && !invite ? `▶ ${r.label}` : r.label)).join(" · ")}
        </span>
        {invite ? (
          <>
            <span className="muted">Sixteen wrestlers, from regional champions in the first round to the unicorns in the final. {money(WORLDS_ROUNDS[0].prize)} a round, {money(WORLDS_ROUNDS[WORLDS_ROUNDS.length - 1].prize)} for the gold. It takes your next fight's place.</span>
            <div className="row">
              <button className="primary" disabled={!!career.inFight} onClick={() => onWorlds("enter")}>Enter</button>
              <button onClick={() => onWorlds("decline")}>Not this time</button>
            </div>
            {career.inFight && <span className="muted">Enter once your signed fight's done.</span>}
          </>
        ) : (
          <>
            <strong><Flag country={countryFor(next.name, career.home, true)} /> {spec.tier === "Unicorn" ? `🦄 ${next.name}` : next.name}</strong>
            <span className="muted">{spec.tier} level · {next.health} health · {boutLength("wrestling", 1)} · {money(spec.prize)} to win{spec.tier === "Unicorn" ? " the gold" : ""}</span>
            <SportKit sport="wrestling" them={next} />
            <span className="muted">{RULESETS.wrestling.blurb}</span>
            <button className="primary contract-sign" onClick={() => onWorlds("sign")}>Wrestle {next.name.split(" ")[0]}</button>
          </>
        )}
      </div>
    </div>
  );
}

/** The superfight on offer: a one-off boxing match away from the cage, yours to take or turn down. */
function SuperfightContract({ career, onTake }: { career: Career; onTake: (take: boolean) => void }) {
  const f = career.superfights!.offer!;
  const them = f.opponent;
  return (
    <div className="menu offers">
      <div className={`menu-card contract ${them.boss ? "title" : ""}`}>
        <span className="contract-head">
          <span className="muted">Boxing · {superfightRounds(f)} rounds · off your MMA record</span>
          <span className="contract-tag">{superfightTag(f)}</span>
        </span>
        <strong><Flag country={countryFor(them.name, career.home, true)} /> {them.boss ? `🏆 ${them.name}` : `🎤 ${them.name}`}</strong>
        <span className="muted">{them.health} health · {f.kind === "maywezzer" ? "Better than ever: no tells, every punch maxed out, heavy hands and an iron chin." : "A huge following and no idea how to fight."}</span>
        <span className="muted">{money(f.purse)} to show and the same again to win · ⭐ +{f.pop} popularity, double for a win</span>
        <span className="muted">{RULESETS.boxing.blurb} The cards go on without you, and it doesn't count as sitting out.</span>
        <div className="row">
          <button className="primary contract-sign" onClick={() => onTake(true)}>Take the fight</button>
          <button className="small" onClick={() => { if (f.kind !== "maywezzer" || window.confirm("Maywezzer won't ask twice. Turn him down for good?")) onTake(false); }}>Turn it down</button>
        </div>
      </div>
    </div>
  );
}

/** The short-notice call from the league above: a late replacement, for this card only. */
function ShortNoticeContract({ career, onTake }: { career: Career; onTake: (take: boolean) => void }) {
  const s = activeShortNotice(career)!;
  const them = fighter(career.circuit, s.opponentId)!;
  return (
    <div className="menu offers">
      <div className="menu-card contract">
        <span className="contract-head">
          <span className="muted">{leagueName(career.home, s.level)} · 3 rounds · off your record</span>
          <span className="contract-tag">Short notice</span>
        </span>
        <strong><Flag country={countryFor(them.name, career.home, isInternational(them.id))} /> {them.name}</strong>
        <span className="muted">{rankLabel(rankOf(career.circuit, them.id))} in {leagueName(career.home, s.level)} · their opponent pulled out</span>
        <span className="muted">Win and {leagueName(career.home, s.level)} offers you a contract. Lose and nothing changes: your own league's next card goes on without you.</span>
        <ScoutingReport career={career} id={them.id} />
        <div className="row">
          <button className="primary contract-sign" onClick={() => onTake(true)}>Take the fight</button>
          <button className="small" onClick={() => onTake(false)}>Turn it down</button>
        </div>
      </div>
    </div>
  );
}

/** The ABCD you're in: the bracket so far, who's next, and the button to step on the mat. */
function AbcdRound({ career, onSign }: { career: Career; onSign: () => void }) {
  const run = career.abcd!.run!;
  const next = abcdNext(career.abcd)!;
  const bot = sportBot("bjj");
  return (
    <div className="menu offers">
      <div className={`menu-card contract ${next.rounds === 5 ? "title" : ""}`}>
        <span className="contract-head">
          <span className="muted">ABCD {run.year} · {ROUNDS[run.won]} · {next.rounds} rounds</span>
          <span className="contract-tag">{TIERS[next.tier].label}</span>
        </span>
        <strong><Flag country={countryFor(next.name, career.home, true)} /> {next.tier === "unicorn" ? `🦄 ${next.name}` : next.name}</strong>
        <span className="muted">{next.health} health · {SPORT_STYLES.bjj.blurb}</span>
        <span className="muted">Likes: {scout(bot)?.favourites.map((x) => x.attack).join(", ")}</span>
        <SportKit sport="bjj" them={next} />
        <span className="muted">
          {ROUNDS.map((r, i) => `${r}: ${i < run.won ? `beat ${run.field[i].name}` : i === run.won ? "next" : "?"}`).join(" · ")}
        </span>
        <span className="muted">Win it all for {money(PRIZES[ROUNDS.length])}. {RULESETS.bjj.blurb}</span>
        <button className="primary contract-sign" onClick={onSign}>Step on the mat with {next.name.split(" ")[0]}</button>
      </div>
    </div>
  );
}

/** The ABCD's invitation, waiting on your answer. */
function AbcdInvite({ career, onAbcd }: { career: Career; onAbcd: (action: "enter" | "decline") => void }) {
  return (
    <div className="lobby-card fight-night">
      <strong>🥋 You're invited to the ABCD {career.abcd!.invite}</strong>
      <span className="muted">
        Four rounds of BJJ in one weekend, from regional standouts to world champions. Gold pays {money(PRIZES[ROUNDS.length])}, and it takes the place of your next fight.
        {career.inFight ? " Enter once your signed fight's done." : ""}
      </span>
      <div className="row">
        <button className="primary" disabled={!!career.inFight} onClick={() => onAbcd("enter")}>Enter</button>
        <button onClick={() => onAbcd("decline")}>No thanks</button>
      </div>
    </div>
  );
}

/** Sit the next fight out: the cards go on without you, and you still get your fight camp. A champion can't do it for long. */
function SitOut({ career, onSitOut }: { career: Career; onSitOut: () => void }) {
  const { circuit, training: t } = career;
  const gym = GYMS[t.gym];
  const champ = !circuit.away && champion(circuit) === PLAYER;
  const strips = stripsNext(circuit);
  const left = STRIP_AFTER - 1 - (circuit.idle ?? 0);
  return (
    <div className="lobby-card sit-out">
      <strong>{suspended(career) ? "Serve a turn of your ban" : "Sit this one out"}</strong>
      <span className="muted">
        Skip a fight and still get your camp at {gym.name}: +{gym.points} training point{gym.points > 1 ? "s" : ""}{gym.fee > 0 ? ` for ${money(gym.fee)}` : ""}{crewFee(career.training) > 0 ? `, and ${money(crewFee(career.training))} for your corner crew` : ""}. No purse.
      </span>
      {champ && (
        <span className="muted">
          {strips
            ? "You've sat out too long: sit out again and you're stripped of the belt."
            : `A champion has to fight once every ${STRIP_AFTER} turns: you can sit out ${left} more time${left > 1 ? "s" : ""} before you're stripped.`}
        </span>
      )}
      <button
        className={`small ${strips ? "danger" : ""}`}
        onClick={() => {
          if (!strips || window.confirm("Sit out again and you'll be stripped of your belt. Sit out anyway?")) onSitOut();
        }}
      >
        Sit out
      </button>
    </div>
  );
}

/** The Contracts screen: who you can sign to fight on your next card, or who you've signed to fight. */
/** What fighting out of your natural weight class costs you, in a few words ("" at your natural weight). */
function penaltyLine(career: Career): string {
  const { health, power } = weightPenalty(career);
  return health ? `−${health} health from the cut` : power ? `−${power} power on every strike` : "";
}

/** Moving up or down a weight class: one each way, with what it'd cost (or give back), and a title shot for a champion. */
function WeightClasses({ career, onChange }: { career: Career; onChange: (to: number) => void }) {
  const w = weightOf(career);
  const champ = champion(career.circuit) === PLAYER;
  const belts = heldBelts(career);
  // What happens to the belt you hold here if you go: kept, unless you'd end up with more than `MAX_BELTS`.
  const keeps = (to: number) => belts.filter((k) => k !== w.current && k !== to).length + 2 <= MAX_BELTS;
  const mine = (to: number) => belts.includes(to);
  const option = (to: number) => {
    if (to < 0 || to >= WEIGHT_CLASSES.length) return null;
    const why = cantChangeWeight(career, to);
    const label = WEIGHT_CLASSES[to].label;
    // Toward your natural weight gives a step back; away from it costs one more.
    const toward = Math.abs(to - w.natural) < Math.abs(w.current - w.natural);
    const effect = toward ? (to < w.current ? `get ${BULK_POWER} power back` : `get ${CUT_HEALTH} health back`) : to < w.current ? `−${CUT_HEALTH} health` : `−${BULK_POWER} power`;
    const fought = !!w.away[to];
    return (
      <button
        key={to}
        className="small"
        disabled={!!why}
        title={why ?? undefined}
        onClick={() => {
          const belt = champ ? `${keeps(to) ? "You keep your belt here" : `You can only hold ${MAX_BELTS} belts, so your belt here goes vacant`}${mine(to) ? "." : ", and you get a title shot there."} ` : "";
          const there = mine(to) ? "You're still its champion." : fought ? "You'll be back in its rankings at the bottom." : "You'll face a whole new set of opponents.";
          if (window.confirm(`Move ${to < w.current ? "down" : "up"} to ${label.toLowerCase()}? ${belt}${there} ${effect[0].toUpperCase()}${effect.slice(1)}.`)) onChange(to);
        }}
      >
        {to < w.current ? "▼" : "▲"} {mine(to) && "🏆 "}{label} · {effect}
      </button>
    );
  };
  // The one thing that can stop you here: a cut too far.
  const reason = w.current > 0 ? cantChangeWeight(career, w.current - 1) : null;
  const penalty = penaltyLine(career);
  return (
    <div className="contract-sponsors">
      <h3>Weight class · {WEIGHT_CLASSES[w.current].label}</h3>
      <p className="muted screen-note">
        {w.current === w.natural ? "Your natural weight: no penalties." : `Natural weight ${WEIGHT_CLASSES[w.natural].label.toLowerCase()} · ${penalty}.`}{" "}
        Each class down costs {CUT_HEALTH} health, each class up {BULK_POWER} power; moving back gives it back.
        {" "}Champions keep their belt when they move (up to {MAX_BELTS} at once) and get a title shot straight away; a belt left behind goes vacant after {STRIP_AFTER} turns without a defense.
      </p>
      <div className="row">{[option(w.current - 1), option(w.current + 1)]}</div>
      {reason && <p className="muted screen-note">{reason}</p>}
    </div>
  );
}

function ContractsScreen({ career, onSign, onSignSport, onSitOut, onOpen, onHome, onChangeWeight }: { career: Career; onSign: (opponentId: string) => void; onSignSport: () => void; onSitOut: () => void; onOpen: (id: string) => void; onHome: () => void; onChangeWeight: (to: number) => void }) {
  const { circuit } = career;
  const champ = champion(circuit) === PLAYER;
  const pair = vacantPair(circuit, circuit.level);
  if (career.abcd?.run)
    return (
      <>
        <div className="screen-head"><h2>Contracts · ABCD {career.abcd.run.year}</h2></div>
        <p className="muted screen-note">You're at the ABCD this weekend. Finish the tournament and the contracts will be waiting.</p>
      </>
    );
  // Your sponsor deals, on every version of the screen.
  const sponsors = (
    <div className="contract-sponsors">
      <h3>Sponsors</h3>
      <SponsorList career={career} />
    </div>
  );
  if (circuit.over)
    return (
      <>
        <div className="screen-head"><h2>Contracts</h2></div>
        <div className="lobby-card screen-empty">
          <strong>No more fights</strong>
          <span className="muted">{career.juice?.banned ? "You're banned for life." : circuit.over === "cut" ? "The promotion let you go." : "You've retired."}</span>
        </div>
        {sponsors}
      </>
    );
  if (suspended(career) && !career.inFight)
    return (
      <>
        <div className="screen-head"><h2>Contracts</h2></div>
        <JuiceStatus career={career} />
        {sponsors}
        <SitOut career={career} onSitOut={onSitOut} />
      </>
    );
  if (career.inFight)
    return (
      <>
        <div className="screen-head"><h2>Contracts</h2></div>
        <div className="lobby-card screen-empty">
          <strong>You're signed to fight {career.inFight.opponent}</strong>
          <span className="muted">No new contracts until that fight's done.</span>
          <button className="primary" onClick={onHome}>Go to fight night</button>
        </div>
        <DealSummary career={career} />
        {sponsors}
      </>
    );
  if (activeWorlds(career))
    return (
      <>
        <div className="screen-head"><h2>Contracts</h2></div>
        <div className="lobby-card screen-empty">
          <strong>You're at the World Championships</strong>
          <span className="muted">No new contracts until you're done on the mat.</span>
          <button className="primary" onClick={onHome}>Back to the bracket</button>
        </div>
        {sponsors}
      </>
    );
  if (activeSport(career))
    return (
      <>
        <div className="screen-head"><h2>Contracts · {sportLabel(activeSport(career)!.sport)}</h2></div>
        <p className="muted screen-note">{monthLabel(monthOf(circuit, nextPlayerCard(circuit)))} · each opponent tougher than the last</p>
        <DealSummary career={career} />
        {sponsors}
        <SportContract career={career} onSign={onSignSport} />
        <SitOut career={career} onSitOut={onSitOut} />
      </>
    );
  return (
    <>
      <div className="screen-head"><h2>Contracts · {cardName(career.home, nextPlayerCard(circuit), circuit.level)}</h2></div>
      <p className="muted screen-note">{monthLabel(monthOf(circuit, nextPlayerCard(circuit)))} · {titlePicture(circuit)}</p>
      <DealSummary career={career} />
      {sponsors}
      <div className="menu offers">
        {circuit.offers.map((id) => {
          const f = fighter(circuit, id)!;
          const r = shownRecordOf(circuit, id);
          const forVacant = !!pair && pair.includes(id) && pair.includes(PLAYER);
          const title = id === champion(circuit) || champ || forVacant;
          const { rematch: owed } = divisionOf(circuit);
          const rematch = owed && [owed.champion, owed.challenger].includes(id);
          return (
            <div key={id} className={`menu-card contract ${title ? "title" : ""}`}>
              <span className="contract-head">
                <span className="muted">{rankLabel(rankOf(circuit, id))} · {STYLES[f.style].label} · {title ? 5 : 3} rounds</span>
                <span className="contract-tag">{isRival(circuit, id) ? "Rival" : rematch ? "Rematch" : forVacant ? "Vacant title" : title ? (champ ? "Defend" : "Title shot") : ""}</span>
              </span>
              <strong>
                <button className="link" title="See their profile" onClick={() => onOpen(id)}>
                  <Flag country={countryOf(career, id)} /> {id === champion(circuit) ? `🏆 ${f.name}` : f.name}
                </button>
              </strong>
              <span className="muted">
                {r.wins}-{r.losses}-{r.draws} · {f.health} health · {STYLES[f.style].blurb}
              </span>
              <span className={`contract-streak ${r.streak >= TITLE_STREAK ? "hot" : ""}`}>
                Win streak: {r.streak}{r.streak >= TITLE_STREAK ? " 🔥" : ""}
              </span>
              <span className="muted">Likes: {scout(STYLES[f.style].bot)?.favourites.map((x) => x.attack).join(", ")}</span>
              <button className="primary contract-sign" onClick={() => onSign(id)}>Sign to fight {f.name.split(" ")[0]}</button>
            </div>
          );
        })}
      </div>
      <SitOut career={career} onSitOut={onSitOut} />
      <WeightClasses career={career} onChange={onChangeWeight} />
    </>
  );
}

/** "KO/TKO over Name", or just how, for a vacant belt. */
function howWon(career: Career, method: Method, from: string | null): string {
  return from ? `${METHOD_LONG[method]} over ${nameOf(career, from)}` : `${METHOD_LONG[method]} · vacant belt`;
}

/** A league's record book: who holds each record, then every champion, the latest first. */
function RecordsView({ career, level, onOpen }: { career: Career; level: Level; onOpen: (id: string) => void }) {
  const { circuit } = career;
  const book = recordBook(circuit, level);
  const reigns = titleHistory(circuit, level);
  const when = (card: number) => monthLabel(monthOf(circuit, card));
  const who = (id: string) => (
    <button className="link" onClick={() => onOpen(id)}><Flag country={countryOf(career, id)} /> {nameOf(career, id)}</button>
  );
  return (
    <>
      <h3>Record holders</h3>
      <table className="stats-table records">
        <tbody>
          {book.map((r) => (
            <tr key={r.label} className={r.holder === PLAYER ? "me" : ""}>
              <td>{r.label}</td>
              <td>{r.holder ? who(r.holder) : <span className="muted">Nobody yet</span>}</td>
              <td>{r.value}{r.detail && <div className="muted record-detail">{r.detail}</div>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Title history</h3>
      {reigns.length === 0 && <p className="muted screen-note">No champion yet.</p>}
      <table className="stats-table records title-history">
        <tbody>
          {reigns.map((r, i) => ({ r, n: i + 1 })).reverse().map(({ r, n }) => (
            <tr key={`${r.champion}-${r.card ?? 0}`} className={r.champion === PLAYER ? "me" : ""}>
              <td>{n}</td>
              <td>
                {who(r.champion)}
                <div className="muted record-detail">{r.card === undefined || !r.won ? "Champion when the books began" : `${when(r.card)} · ${howWon(career, r.won.method, r.won.from)}`}</div>
              </td>
              <td>
                {plural(r.defenses, "defense")}
                <div className="muted record-detail">
                  {r.end.kind === "current" ? "🏆 Champion"
                    : r.end.kind === "lost" ? `Lost to ${nameOf(career, r.end.to)}, ${when(r.end.card)}`
                    : `Vacated · ${r.end.reason}${r.end.card !== undefined ? `, ${when(r.end.card)}` : ""}`}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

type RankingsView = "rankings" | "records" | "hall";

/** "UHC champion ×2 · 5 defenses". */
function beltLine(b: Belt): string {
  return `${leagueShort(b.level)} champion${b.reigns > 1 ? ` ×${b.reigns}` : ""}${b.defenses ? ` · ${plural(b.defenses, "defense")}` : ""}`;
}

/** One of your retired fighters' careers beyond the circuit's books: "Boxing 9-0 🏆 · 31-4 in all · ⭐ 640". */
function legendLine(l: NonNullable<Career["legends"]>[number]): string {
  const sport = l.sport ? `${sportLabel(l.sport.sport)} ${l.sport.wins}-${l.sport.losses}${l.sport.draws ? `-${l.sport.draws}` : ""}${l.sport.belt ? ` ${BOSS_PRIZE[l.sport.sport]}` : ""} · ` : "";
  const ended = l.ended === "cut" ? "cut by the regionals" : l.ended === "retired" ? "fought to the end" : "walked away";
  return `${sport}${l.wins}-${l.losses}${l.draws ? `-${l.draws}` : ""} in all · ⭐ ${l.popularity} · ${plural(l.achievements, "achievement")} · ${ended}`;
}

/** A retired fighter in the Hall: face, name, belts, record, and when they retired. */
function HallRow({ career, i, onOpen }: { career: Career; i: Inductee; onOpen: (id: string) => void }) {
  const pro = i.peak !== "amateur";
  // One of yours who only fought in another weight class has no profile in this one.
  return (
    <button className={`hall-row ${i.inducted ? "inducted" : ""}`} disabled={!i.here} onClick={() => onOpen(i.id)}>
      <span className="bout-face"><PixelFace src={faceDataUrl(i.look)} scale={1.4} /></span>
      <span className="gym-text">
        <strong><Flag country={i.legend ? i.legend.home?.country : countryOf(career, i.id)} /> {i.name}{i.legend && <span className="league-tag">YOURS</span>}</strong>
        <span className="muted">{i.belts.length > 0 ? i.belts.map(beltLine).join(" · ") : `Peaked in ${theLeague(career.home, i.peak)}`}</span>
        <span className="muted">{pro ? "Pro" : "Amateur"} {i.record.wins}-{i.record.losses}-{i.record.draws} · retired at {i.age}, {monthLabel(i.month)}</span>
        {i.legend && <span className="muted">{legendLine(i.legend)}</span>}
      </span>
      {i.inducted && <span className="hall-icon">🏛️</span>}
    </button>
  );
}

/** The Hall of Fame: every retired great of the circuit, the latest first, then every fighter of yours who's retired. */
function HallOfFameView({ career, world, onOpen }: { career: Career; world: Circuit[]; onOpen: (id: string) => void }) {
  const { inducted, yours } = hallOfFame(career.circuit, career.legends, world);
  return (
    <>
      <p className="muted screen-note">
        Retired fighters who held a belt in Snellator, TWO FC or the UHC, or defended the regional belt {HALL_OF_FAME.regionalDefenses} times. Yours get in for beating a boxing, wrestling or BJJ legend too.
      </p>
      {inducted.length === 0
        ? <p className="muted screen-note">Nobody yet. The greats are still fighting.</p>
        : <div className="hall">{inducted.map((i) => <HallRow key={i.id} career={career} i={i} onOpen={onOpen} />)}</div>}
      <h3>Your fighters</h3>
      {yours.length === 0
        ? <p className="muted screen-note">Retire {career.name} from your Profile and they'll be here, and your next fighter starts out in this same world.</p>
        : <div className="hall">{yours.map((i) => <HallRow key={i.id} career={career} i={i} onOpen={onOpen} />)}</div>}
    </>
  );
}

/**
 * The Rankings screen: everyone, best first (tap someone for their profile; yourself: your own Profile screen), or the
 * league's record book and title history.
 */
function RankingsScreen({ career, level, onLevel, onOpen, view, onView, weight, onWeight, world }: {
  career: Career;
  level: Level;
  onLevel: (l: Level) => void;
  onOpen: (id: string) => void;
  view: RankingsView;
  onView: (v: RankingsView) => void;
  /** The weight class shown (its circuit is `career.circuit`), and switching to another you've fought in. */
  weight: number;
  onWeight: (w: number) => void;
  /** Every weight class's circuit, for what your retired fighters did in all of them. */
  world: Circuit[];
}) {
  const { circuit } = career;
  const d = circuit.divisions[level];
  const at = levelRank(level);
  const w = weightOf(career);
  const classes = [w.current, ...Object.keys(w.away).map(Number)].sort((a, b) => a - b);
  const weights = classes.length > 1 && (
    <div className="card-tabs">
      {classes.map((k) => (
        <button key={k} className={`card-tab ${k === weight ? "active" : ""}`} onClick={() => onWeight(k)}>{WEIGHT_CLASSES[k].label}{k === w.current ? " (you)" : ""}</button>
      ))}
    </div>
  );
  const tabs = (
    <div className="card-tabs">
      <button className={`card-tab ${view === "rankings" ? "active" : ""}`} onClick={() => onView("rankings")}>Rankings</button>
      <button className={`card-tab ${view === "records" ? "active" : ""}`} onClick={() => onView("records")}>Records</button>
      <button className={`card-tab ${view === "hall" ? "active" : ""}`} onClick={() => onView("hall")}>Hall of Fame</button>
    </div>
  );
  if (view === "hall")
    return (
      <>
        {weights}
        <div className="screen-head"><h2>Hall of Fame</h2></div>
        {classes.length > 1 && <p className="muted screen-note">{WEIGHT_CLASSES[weight].label}</p>}
        {tabs}
        <HallOfFameView career={career} world={world} onOpen={onOpen} />
      </>
    );
  return (
    <>
      {weights}
      <div className="screen-head league-switch">
        <button className="small" aria-label="League below" disabled={at === 0} onClick={() => onLevel(LEVELS[at - 1])}>◀</button>
        <h2>{leagueName(career.home, level)}</h2>
        <button className="small" aria-label="League above" disabled={at === LEVELS.length - 1} onClick={() => onLevel(LEVELS[at + 1])}>▶</button>
      </div>
      <p className="muted screen-note">
        {WEIGHT_CLASSES[weight].label} · {circuit.away && weight !== w.current ? "a weight class you've left" : level === circuit.level ? "Your league" : levelRank(level) > levelRank(circuit.level) ? "Above you" : "Below you"} · {at + 1} of {LEVELS.length}
        {d.vacant && " · the belt's vacant"}
      </p>
      {tabs}
      {view === "records" ? <RecordsView career={career} level={level} onOpen={onOpen} /> : (
      <table className="stats-table rankings">
        <tbody>
          {d.rankings.map((id, i) => {
            const f = fighter(circuit, id);
            const r = shownRecordOf(circuit, id, level);
            const moved = movement(circuit, id);
            return (
              <tr key={id} className={`clickable ${id === PLAYER ? "me" : ""}`} onClick={() => onOpen(id)}>
                <td>{id === champion(circuit, level) ? "🏆" : rankLabel(i)}</td>
                <td><button className="link" onClick={(e) => { e.stopPropagation(); onOpen(id); }}><Flag country={countryOf(career, id)} /> {nameOf(career, id)}</button></td>
                <td className="muted">{f ? STYLES[f.style].label : "You"}</td>
                <td>{r.wins}-{r.losses}-{r.draws}</td>
                <td title="Win streak">{r.streak > 0 ? `W${r.streak}` : ""}</td>
                <td className={moved > 0 ? "move-up" : moved < 0 ? "move-down" : ""}>{moved > 0 ? `▲${moved}` : moved < 0 ? `▼${-moved}` : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      )}
    </>
  );
}

/** The Profile screen: your look, your trained numbers, your career in numbers, every fight, and retiring. */
/** The nicknames you've earned, to go by one (or none), and the ones still out there. */
function NicknamePicker({ career, onNickname }: { career: Career; onNickname: (id: string | null) => void }) {
  const earned = earnedNicknames(career);
  const locked = NICKNAMES.filter((n) => !earned.includes(n.id));
  const [showLocked, setShowLocked] = useState(false);
  return (
    <>
      <h3>Nickname</h3>
      <p className="muted train-hint">The announcer calls you by it on the way to the cage. The fans hand out more as your career goes.</p>
      <div className="nicknames">
        <button className={`nickname-chip ${!career.nickname ? "on" : ""}`} onClick={() => onNickname(null)}>None</button>
        {earned.map((id) => (
          <button key={id} className={`nickname-chip ${career.nickname === id ? "on" : ""}`} onClick={() => onNickname(id)}>“{nicknameText(career, id)}”</button>
        ))}
      </div>
      {locked.length > 0 && (
        <button className="link locked-toggle" onClick={() => setShowLocked((v) => !v)}>
          {showLocked ? "▴" : "▾"} {locked.length} more to earn
        </button>
      )}
      {showLocked && (
        <div className="nicknames locked">
          {locked.map((n) => <span key={n.id} className="nickname-chip">🔒 {n.how}</span>)}
        </div>
      )}
    </>
  );
}

function ProfileScreen({ career, onChangeLook, onNickname, onRetire, onWipe }: { career: Career; onChangeLook: (look: FaceLook) => void; onNickname: (id: string | null) => void; onRetire: () => void; onWipe: () => void }) {
  const { circuit, history, totals, against } = career;
  const records = playerRecords(career);
  const me = recordOf(circuit, PLAYER);
  const build = playerBuild(career);
  const shown = ACHIEVEMENTS.filter((a) => !a.secret || a.id in career.achievements);
  const { sport } = career;
  const [sharing, setSharing] = useState(false);
  return (
    <>
      <div className="screen-head">
        <h2><Flag country={career.home?.country} scale={2} /> {withNickname(career.name, nicknameOf(career))}</h2>
        {history.length > 0 && <button className="small share-open" onClick={() => setSharing(true)}>📸 Share card</button>}
      </div>
      {sharing && <ShareCard poster={posterOf(career)} onClose={() => setSharing(false)} />}
      {career.home && <div className="muted screen-note">Representing {career.home.country} · fighting out of {career.home.region} · {GYMS[career.training.gym].name}</div>}
      <ChangeLook career={career} onSave={onChangeLook} />
      <NicknamePicker career={career} onNickname={onNickname} />
      <h3>Build</h3>
      <div className="train-attrs">
        {ATTRIBUTES.map((a) => (
          <div key={a.id} className="train-attr">
            <span className="muted">{a.label}</span>
            <strong>{attrValue(build, a.id)}</strong>
          </div>
        ))}
      </div>
      <h3>Career</h3>
      <div className="career-tiles">
        {sport && <div className="tile"><span className="muted">{sportLabel(sport.sport)} record</span><strong>{recordLine({ ...sport, lastCard: 0 })}{sport.belt && ` ${BOSS_PRIZE[sport.sport]}`}</strong></div>}
        {(!sport || sport.over) && <div className="tile"><span className="muted">Amateur record</span><strong>{recordLine(records.amateur)}</strong></div>}
        {records.pro && <div className="tile"><span className="muted">Pro record</span><strong>{recordLine(records.pro)}</strong></div>}
        <div className="tile"><span className="muted">Win streak</span><strong>{activeSport(career)?.streak ?? me.streak}</strong></div>
        <div className="tile"><span className="muted">Age</span><strong>{ageOf(circuit)}</strong></div>
        {(career.worldsResults ?? []).length > 0 && <div className="tile"><span className="muted">World Championships</span><strong>{career.worldsResults!.map((r) => `${r.finish === 4 ? "🥇" : r.finish === 3 ? "🥈" : r.finish === 2 ? "🥉" : ""}${r.year}${r.finish < 2 ? ` (${WORLDS_FINISH[r.finish].replace("out in the ", "")})` : ""}`).join(" · ")}</strong></div>}
        {!!career.abcd?.results.length && <div className="tile"><span className="muted">ABCD</span><strong>{career.abcd.results.map((r) => `${r.year}${MEDALS[r.won] ? ` ${MEDALS[r.won]}` : ` (${ROUNDS[r.won]})`}`).join(" · ")}</strong></div>}
        {heldBelts(career).length > 0 && <div className="tile"><span className="muted">Belts</span><strong>{heldBelts(career).map((k) => `🏆 ${WEIGHT_CLASSES[k].label}`).join(" · ")}</strong></div>}
        <div className="tile" title={penaltyLine(career) || undefined}><span className="muted">Weight class</span><strong>{WEIGHT_CLASSES[weightOf(career).current].label}{penaltyLine(career) && " ⚠"}</strong></div>
        <div className="tile"><span className="muted">Wins by</span><strong>{byMethod(history, "win")}</strong></div>
        <div className="tile"><span className="muted">Losses by</span><strong>{byMethod(history, "loss")}</strong></div>
      </div>
      {history.length > 0 && (
        <table className="stats-table career-stats">
          <thead>
            <tr>
              <th />
              <th className="f0">{career.name}</th>
              <th className="f1">Opponents</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => {
              const a = r.num(totals);
              const b = r.num(against);
              return (
                <tr key={r.label} className={r.label.startsWith("  ") ? "sub" : ""}>
                  <td>{r.label.trim()}</td>
                  <td className={a > b ? "lead" : ""}>{r.value(totals)}</td>
                  <td className={b > a ? "lead" : ""}>{r.value(against)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <h3>Popularity</h3>
      <div className="career-tiles">
        <div className="tile"><span className="muted">Popularity</span><strong>⭐ {career.popularity.score}</strong></div>
        <div className="tile"><span className="muted">The fans see you as</span><strong>{popularityLabel(career.popularity.score)}</strong></div>
        {career.popularity.last !== null && (
          <div className="tile"><span className="muted">Last fight</span><strong>{career.popularity.last >= 0 ? "+" : ""}{career.popularity.last}</strong></div>
        )}
      </div>
      <p className="muted screen-note">
        Win streaks, finishes and title fights grow it, and a loss costs a little. The bigger the league, the more a fight counts:{" "}
        {LEVELS.map((l) => `${leagueShort(l)} ${LEAGUE_PROFILE[l]}×`).join(", ")}. Snellator signs anyone with {SNELLATOR_POPULARITY}+, and the UHC wants {UHC_POPULARITY}+ from its champions ({FAST_TRACK_POPULARITY}+ from an unbeaten regional champ with {FAST_TRACK_FINISHES} finishes).
      </p>
      <h3>Sponsors</h3>
      <SponsorList career={career} />
      {(() => {
        const { circuit } = career;
        const rivals = [...(circuit.rival ? [circuit.rival] : []), ...oldFoes(circuit).filter((id) => id !== circuit.rival)];
        if (!rivals.length) return null;
        const names = rivals.map((id) => fighter(circuit, id)?.name).filter(Boolean).join(", ");
        return <p className="muted screen-note">{rivals.length > 1 ? "Rivals" : "Rival"}: {names}. Your next fight with {rivals.length > 1 ? "any of them" : "them"} counts {RIVAL_POP}× for popularity. Anyone you fought in another league who ends up in yours is a rival too.</p>;
      })()}
      <h3>Achievements · {Object.keys(career.achievements).length}/{shown.length}</h3>
      <div className="achievements">
        {shown.map((a) => {
          const got = career.achievements[a.id];
          return (
            <div key={a.id} className={`achievement ${got ? "got" : ""}`}>
              <span className="achievement-icon">{got ? "🏅" : "🔒"}</span>
              <div className="gym-text">
                <strong>{a.name}</strong>
                <span className="muted">{a.description}{got ? ` · ${monthLabel(got)}` : ""}</span>
              </div>
              <span className="achievement-xp">+{a.xp} XP</span>
            </div>
          );
        })}
      </div>
      <h3>Fight history</h3>
      {history.length === 0 ? (
        <p className="muted screen-note">No fights yet. Head to Contracts to pick your first opponent.</p>
      ) : (
        <table className="stats-table fight-history">
          <tbody>
            {history.map((h, i) => (
              <tr key={history.length - i}>
                <td className={`result-${h.outcome}`} title={h.busted ? "You failed the drug test after this one" : undefined}>{resultMark(h.outcome, h.nc)}{h.busted && " 🧪"}</td>
                <td>
                  {h.title && (h.worlds ? "🥇 " : "🏆 ")}{h.opponent}{h.event ? <span className="league-tag">{h.event.toUpperCase()}</span> : h.worlds ? <span className="league-tag">WORLDS</span> : h.sport ? <span className="league-tag">{sportLabel(h.sport).toUpperCase()}</span> : h.level && h.level !== "amateur" && <span className="league-tag">{leagueShort(h.level).toUpperCase()}</span>}
                  {h.weightClass !== undefined && h.weightClass !== weightOf(career).natural && <span className="league-tag">{WEIGHT_CLASSES[h.weightClass].label.toUpperCase()}</span>}
                </td>
                <td>{METHOD[h.method]}</td>
                <td className="muted">{h.month !== undefined ? monthLabel(h.month) : h.card !== undefined ? monthLabel(monthOf(career.circuit, h.card)) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h3>Retire</h3>
      <p className="muted screen-note">
        {cantRetire(career) ?? `Hang up the gloves and start a new fighter in this same world: ${career.name} goes into the record books, and the Hall of Fame if they've earned it.`}
      </p>
      <div className="row retire">
        <button
          className="small danger"
          disabled={!!cantRetire(career)}
          onClick={() => {
            if (career.circuit.over || window.confirm(`Retire ${career.name}? Their career ends for good once you've made your next fighter.`)) onRetire();
          }}
        >
          Retire {career.name}
        </button>
        <button
          className="small"
          onClick={() => {
            if (window.confirm(`Start over in a brand new world? This wipes ${career.name}'s career, every fighter you've had, the record books and the Hall of Fame.`)) onWipe();
          }}
        >
          Start over (new world)
        </button>
      </div>
    </>
  );
}

/** What it takes to fight for the belt, and how close you are. */
function titlePicture(circuit: Circuit): string {
  const rank = rankOf(circuit, PLAYER);
  const { streak } = recordOf(circuit, PLAYER);
  const { rematch, vacant } = divisionOf(circuit);
  if (rematch?.champion === PLAYER) return `You owe ${fighter(circuit, rematch.challenger)!.name} a rematch: they held the belt a long time.`;
  if (rematch?.challenger === PLAYER) return `After ${REMATCH_DEFENSES}+ defenses, you've earned an immediate rematch for your belt.`;
  if (vacantPair(circuit, circuit.level)?.includes(PLAYER)) return "The belt's vacant, and you're one of the two fighting for it.";
  if (vacant) return "The belt's vacant: the two best ranked who won their last fight will fight for it.";
  if (champion(circuit) === PLAYER) return "Every fight you take is a title defense.";
  if (titleEligible(circuit, PLAYER)) return "You've earned a title shot: the champion's on offer.";
  return `Title shot: be ranked #2–#${CONTENDERS} on a ${TITLE_STREAK}-fight win streak, or #2–#${DOMINANT_TOP} on a ${DOMINANT_STREAK}-fight one. You're ${rankLabel(rank).toLowerCase()} with ${streak} in a row.`;
}

/** Your deal with your league: which fight of it you're on, and what you need to be offered another. */
function DealSummary({ career }: { career: Career }) {
  const { circuit } = career;
  const k = circuit.contract;
  const pay = money(currentPurse(career));
  if (circuit.over) return null;
  const sport = activeSport(career);
  if (sport)
    return (
      <div className="lobby-card deal">
        <strong>{sportLabel(sport.sport)} purse</strong>
        <span className="muted">{money(purse(sport.wins).show)} to show and the same again to win, up 10% for every win</span>
      </div>
    );
  if (!k || circuit.level === "amateur")
    return (
      <div className="lobby-card deal">
        <strong>Amateur purse</strong>
        <span className="muted">{pay} to show and {pay} more to win, up 10% for every win</span>
      </div>
    );
  const terms = CONTRACTS[k.kind];
  const need = terms.keep - k.wins;
  return (
    <div className="lobby-card deal">
      <strong>{terms.label} · fight {k.fought + 1} of {terms.fights}</strong>
      <span className="muted">
        {k.wins} win{k.wins === 1 ? "" : "s"} on it so far ·{" "}
        {pay} to show and {pay} more to win (up 10% for every win, or more as your popularity grows{circuit.level === "uhc" ? "" : `, to ${money(PURSE_CEILING[circuit.level])} in this league`}){champion(circuit) === PLAYER ? `, plus ${DEFENSE_BONUS * 100}% for keeping the belt` : ""} ·{" "}
        {k.kind === "champion" ? "guaranteed" : need > 0 ? `win ${need} of the last ${fightsLeft(k)} to be offered another, or you're ${circuit.level === "regional" ? "cut" : "dropped a league"}` : "you've earned another"}
      </span>
    </div>
  );
}

type Tab = "home" | "gym" | "moves" | "contracts" | "rankings" | "profile";

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "home", label: "Home", icon: "home" },
  { id: "gym", label: "Gym", icon: "punch" },
  { id: "moves", label: "Moves", icon: "belt" },
  { id: "contracts", label: "Contracts", icon: "scroll" },
  { id: "rankings", label: "Rankings", icon: "trophy" },
  { id: "profile", label: "Profile", icon: "person" },
];

/** Your career: a status bar, a tab bar, and the screen for the tab picked (fight night, gym, contracts, rankings, your profile). */
export function CareerHub({ career, onSign, onSignSport, onSuperfight, onShortNotice, onAbcd, onSitOut, onWorlds, onFight, onTowel, onRetire, onWipe, onChangeLook, onNickname, onChangeWeight, onJoinGym, onTrain, onCrew, onJuice, onLearn, onLevel, onCopies, onPerk, onDismiss, onSignWith, onSponsor, onExit }: {
  career: Career;
  /** Sign to fight an opponent on offer. */
  onSign: (opponentId: string) => void;
  /** Sign for your next boxing, wrestling or BJJ match. */
  onSignSport: () => void;
  /** Take (true) or turn down (false) the superfight on offer. */
  onSuperfight: (take: boolean) => void;
  /** Take (true) or turn down (false) the short-notice fight in the league above. */
  onShortNotice: (take: boolean) => void;
  /** The ABCD: take its invitation, turn it down, or step on the mat for your next round. */
  onAbcd: (action: "enter" | "decline" | "sign") => void;
  /** Sit the next fight out. */
  onSitOut: () => void;
  /** The world championships: enter, turn them down, or step on the mat for the next match. */
  onWorlds: (what: "enter" | "decline" | "sign") => void;
  /** Advance to the signed fight, or resume the unfinished one. */
  onFight: () => void;
  /** Give up the unfinished fight. */
  onTowel: () => void;
  /** Retire your fighter and make a new one in the same world. */
  onRetire: () => void;
  /** Throw the whole world away and start again. */
  onWipe: () => void;
  onChangeLook: (look: FaceLook) => void;
  onNickname: (id: string | null) => void;
  /** Move to another weight class (an index into `WEIGHT_CLASSES`). */
  onChangeWeight: (to: number) => void;
  onJoinGym: (id: GymId) => void;
  onTrain: (attr: Attribute) => void;
  onCrew: (change: CrewChange) => void;
  /** Buy a cycle from the Doc, or come off yours. */
  onJuice: (action: JuiceAction) => void;
  onLearn: (id: string) => void;
  onLevel: (id: string) => void;
  onCopies: (id: string, n: number) => void;
  /** Turn a perk on or off. */
  onPerk: (id: string) => void;
  /** Dismiss the notice at this index. */
  onDismiss: (index: number) => void;
  /** Take a league's contract offer. */
  onSignWith: (level: Level) => void;
  /** Take (true) or turn down (false) a sponsor's offer. */
  onSponsor: (id: string, take: boolean) => void;
  /** Back to the main menu. */
  onExit: () => void;
}) {
  const { circuit } = career;
  const rank = rankOf(circuit, PLAYER);
  const champ = champion(circuit) === PLAYER;
  const { defenses } = divisionOf(circuit);
  const sport = activeSport(career);
  const worlds = activeWorlds(career);
  const league = sport ? `${career.home ? `${career.home.region} ` : ""}${sportLabel(sport.sport)}` : leagueName(career.home, circuit.level);
  // Leagues that want to sign you: take an offer now, or any time between fights.
  const bids = circuit.over ? [] : circuit.bids.filter((l) => levelRank(l) > levelRank(circuit.level));
  const [rankingsLevel, setRankingsLevel] = useState<Level>(circuit.level);
  // The weight class on the Rankings screen: yours, or one you've left (its cards go on without you).
  const weight = weightOf(career);
  const [rankingsWeight, setRankingsWeight] = useState(weight.current);
  const away = rankingsWeight !== weight.current ? weight.away[rankingsWeight] : undefined;
  const ranked = away ? { ...career, circuit: away } : career;
  const [rankingsView, setRankingsView] = useState<RankingsView>("rankings");
  // The tale of the tape, up between "Advance to fight" and the walkout.
  const [tape, setTape] = useState(false);
  const unfinished = career.inFight?.state ? career.inFight : null;
  const signed = career.inFight?.signed ? career.inFight : null;
  const bout = signed && circuit.card?.bouts.find((b) => b.red === PLAYER || b.blue === PLAYER);
  const me = shownRecordOf(circuit, PLAYER);
  const [tab, setTab] = useState<Tab>("home");
  // The profiles opened from Rankings, in order: the last is on screen, Back pops it.
  const [profiles, setProfiles] = useState<string[]>([]);
  const notice = career.notices[0];
  const superfight = career.superfights?.offer ?? null;
  const shortNotice = activeShortNotice(career);
  const points = career.training.points;
  const xp = career.moves.xp;
  const loadoutShort = shortPiles(career.moves).length > 0;
  // A contract waiting on a yes: every signing gets a second look before it counts.
  const [signing, setSigning] = useState<Signing | null>(null);
  const champLeaving = champ || Object.values(weight.away).some((k) => champion(k) === PLAYER);
  const askLeague = (level: Level, then?: () => void) =>
    setSigning({
      title: `Sign with ${theLeague(career.home, level)}?`,
      terms: `${CONTRACTS.prospect.label} at ${money(startingPurse(career, level))} a fight: ${CONTRACTS.prospect.fights} fights, win ${CONTRACTS.prospect.keep} to be offered another.`,
      warning: `You'd leave ${sport ? sportLabel(sport.sport).toLowerCase() : theLeague(career.home, circuit.level)} for good.${!sport && champLeaving ? " Your belt stays behind and goes vacant." : ""}`,
      sign: () => { onSignWith(level); then?.(); },
    });
  const askSponsor = (id: string) => {
    const sp = SPONSOR_INDEX[id];
    if (!sp) return onSponsor(id, true);
    setSigning({
      title: `Sign with ${sp.name}?`,
      terms: `${money(sp.retainer)} every fight, and ${money(sp.pay)}${sp.bounce ? " (if it clears)" : ""} for every shout-out on the mic after a finish.`,
      warning: `You're promising them ${plural(sp.shoutOuts, "shout-out")} in your next ${sp.fights} fights. Miss that and it's a ${money(sp.pay * BROKEN_FINE)} fine.`,
      sign: () => onSponsor(id, true),
    });
  };
  const fightPay = sport ? purse(sport.wins).show : currentPurse(career);
  const askFight = (name: string, sign: () => void) =>
    setSigning({
      title: `Sign to fight ${name}?`,
      terms: `${money(fightPay)} to show and the same again to win.`,
      warning: "Once you sign, there are no other contracts until that fight's done.",
      sign,
    });
  const go = (t: Tab) => {
    setTab(t);
    if (t === "rankings") {
      setRankingsLevel(circuit.level);
      setRankingsWeight(weight.current);
    }
    setProfiles([]);
    window.scrollTo(0, 0);
  };
  const open = (id: string) => {
    if (id === PLAYER) return go("profile");
    setProfiles((p) => (p[p.length - 1] === id ? p : [...p, id]));
    window.scrollTo(0, 0);
  };
  const badge: Partial<Record<Tab, string>> = {
    ...(points > 0 && { gym: String(points) }),
    ...((xp > 0 || loadoutShort) && { moves: loadoutShort ? "!" : String(xp) }),
    ...(!career.inFight && circuit.offers.length > 0 && { contracts: String(circuit.offers.length) }),
    ...(!career.inFight && sport && !circuit.over && { contracts: "1" }),
  };
  return (
    <div className="career">
      {/* Messages from the coach and the gym pop up over everything, one at a time. */}
      {notice && (
        <div className="modal-backdrop">
          <div className="modal notice-modal">
            <div className="modal-head"><h2>{notice.from}</h2></div>
            <div className="modal-body">
              {/* A sponsor's offer reads from its terms as they are now, so offers saved before a change read right too. */}
              <p>{notice.action === "sponsor" && notice.sponsor && SPONSOR_INDEX[notice.sponsor] ? sponsorOffer(SPONSOR_INDEX[notice.sponsor]) : notice.text}</p>
              {notice.action === "sponsor" && notice.sponsor && career.sponsorships.offers.includes(notice.sponsor) ? (
                <div className="row">
                  <button className="primary" onClick={() => askSponsor(notice.sponsor!)}>Sign</button>
                  <button onClick={() => onSponsor(notice.sponsor!, false)}>No thanks</button>
                </div>
              ) : notice.action === "worlds" && worldsInvite(career) ? (
                <div className="row">
                  <button className="primary" disabled={!!career.inFight} onClick={() => onWorlds("enter")}>Enter</button>
                  <button onClick={() => onDismiss(0)}>Decide later</button>
                </div>
              ) : notice.action === "superfight" && superfight ? (
                <div className="row">
                  <button className="primary" disabled={!!career.inFight} onClick={() => onSuperfight(true)}>Take the fight</button>
                  <button onClick={() => onDismiss(0)}>Think about it</button>
                </div>
              ) : notice.action === "shortNotice" && shortNotice ? (
                <div className="row">
                  <button className="primary" disabled={!!career.inFight} onClick={() => onShortNotice(true)}>Take the fight</button>
                  <button onClick={() => onShortNotice(false)}>No thanks</button>
                  <button onClick={() => onDismiss(0)}>Think about it</button>
                </div>
              ) : notice.action === "abcd" && career.abcd?.invite != null ? (
                <div className="row">
                  <button className="primary" disabled={!!career.inFight} onClick={() => onAbcd("enter")}>Enter</button>
                  <button onClick={() => onAbcd("decline")}>No thanks</button>
                  <button onClick={() => onDismiss(0)}>Not yet</button>
                </div>
              ) : notice.action === "sign" && notice.level && bids.includes(notice.level) ? (
                <div className="row">
                  <button className="primary" disabled={!!career.inFight} onClick={() => askLeague(notice.level!, () => onDismiss(0))}>Sign</button>
                  <button onClick={() => onDismiss(0)}>Not yet</button>
                </div>
              ) : (
                <button className="primary" onClick={() => onDismiss(0)}>Got it</button>
              )}
            </div>
          </div>
        </div>
      )}

      {signing && (
        <div className="modal-backdrop" onClick={() => setSigning(null)}>
          <div className="modal notice-modal confirm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><h2>{signing.title}</h2></div>
            <div className="modal-body">
              <p>{signing.terms}</p>
              <p className="muted">{signing.warning}</p>
              <div className="row">
                <button className="primary" onClick={() => { const { sign } = signing; setSigning(null); sign(); }}>Sign the contract</button>
                <button onClick={() => setSigning(null)}>Not yet</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tape && signed && bout && (
        <TaleOfTheTape
          career={career}
          opponentId={signed.opponentId}
          rounds={bout.rounds}
          title={signed.title}
          onWalkOut={() => { setTape(false); onFight(); }}
          onClose={() => setTape(false)}
        />
      )}

      <div className="career-status">
        <FighterPreview look={career.look} height={56} kit={activeSport(career)?.sport} />
        <div className="career-status-text">
          <strong><Flag country={career.home?.country} /> {career.name}{heldBelts(career).length > 0 && ` ${"🏆".repeat(heldBelts(career).length)}`}</strong>
          {nicknameOf(career) && <span className="nickname">“{nicknameOf(career)}”</span>}
          <span className="muted">
            {sport ? `${sport.wins}-${sport.losses}-${sport.draws} ${sportLabel(sport.sport).toLowerCase()}${sport.streak >= 2 ? ` · won ${sport.streak} straight` : ""} · age ${ageOf(circuit)}` : <>{me.wins}-{me.losses}-{me.draws} {levelRank(circuit.level) <= 1 ? DIVISIONS[circuit.level].label.toLowerCase() : leagueShort(circuit.level)} · {champ ? `Champion${defenses ? ` · ${defenses} defense${defenses > 1 ? "s" : ""}` : ""}` : rankLabel(rank)} · age {ageOf(circuit)}</>}
          </span>
        </div>
        <div className="career-pop" title={`Popularity: ${popularityLabel(career.popularity.score)}`}><Icon name="star" size={14} /> {career.popularity.score}</div>
        <div className="career-cash"><Icon name="coin" size={14} /> {money(career.training.cash)}</div>
        <button className="small menu-btn" onClick={onExit} title="Back to the main menu"><Icon name="menu" size={12} /> Menu</button>
      </div>

      <nav className="career-tabs">
        {TABS.map((t) => (
          <button key={t.id} className={`career-tab ${tab === t.id ? "active" : ""}`} onClick={() => go(t.id)}>
            <span className="tab-icon"><Icon name={t.icon} size={22} /></span>
            <span className="tab-label">{t.label}</span>
            {badge[t.id] && <span className="tab-badge">{badge[t.id]}</span>}
          </button>
        ))}
      </nav>

      <div className="career-screen">
        {tab === "home" && (
          <>
            <div className="screen-head"><h2>{league}</h2></div>
            <p className="muted screen-note">{monthLabel(monthOf(circuit, circuit.held))}{!sport && ` · ${WEIGHT_CLASSES[weight.current].label}`}{!sport && penaltyLine(career) && ` · ${penaltyLine(career)}`}</p>
            <JuiceStatus career={career} />

            {circuit.over && (
              <div className="lobby-card fight-night">
                <strong>{career.juice?.banned ? "Banned for life" : circuit.over === "cut" ? `Cut by ${theLeague(career.home, circuit.level)}` : `Retired at ${ageOf(circuit)}`}</strong>
                <span className="muted">Your career's over: {recordSummary(career)}. Make your next fighter: they start out in this same world.</span>
                <button className="primary" onClick={onRetire}>Make your next fighter</button>
              </div>
            )}

            {bids.slice().reverse().map((level) => (
              <div key={level} className="lobby-card fight-night">
                <strong>{TheLeague(career.home, level)} wants to sign you</strong>
                <span className="muted">
                  {CONTRACTS.prospect.label} at {money(startingPurse(career, level))} a fight: {CONTRACTS.prospect.fights} fights, win {CONTRACTS.prospect.keep} to be offered another.{" "}
                  {career.inFight ? "Sign once your signed fight's done." : `You'd leave ${sport ? sportLabel(sport.sport).toLowerCase() : theLeague(career.home, circuit.level)} for good.`}
                </span>
                <button className="primary" disabled={!!career.inFight} onClick={() => askLeague(level)}>Sign</button>
              </div>
            ))}

            {!career.inFight && <DealSummary career={career} />}

            {unfinished && (
              <div className="lobby-card fight-night">
                <strong>Your fight with {unfinished.opponent} isn't over</strong>
                <span className="muted">
                  {unfinished.state!.config.rounds > 1 ? `Round ${roundOf(unfinished.state!.config, unfinished.state!.turn)} of ${unfinished.state!.config.rounds}` : "Part-way through"} · pick it up where you left off
                </span>
                <div className="row">
                  <button className="primary" onClick={onFight}>Resume fight</button>
                  <button
                    className="small danger"
                    onClick={() => {
                      if (window.confirm(`Throw in the towel? This goes on ${career.name}'s record as a loss to ${unfinished.opponent}.`)) onTowel();
                    }}
                  >
                    Throw in the towel
                  </button>
                </div>
              </div>
            )}

            {signed && (
              <div className="lobby-card fight-night">
                {signed.worlds && worlds ? (
                  <>
                    <strong>🌍 {worlds.year} World Championships · {WORLDS_ROUNDS[worlds.round].label}: you vs {signed.opponent}{signed.title && " 🥇"}</strong>
                    <span className="muted">{boutLength("wrestling", 1)} · {WORLDS_ROUNDS[worlds.round].tier} level · {worlds.next.health} health · {RULESETS.wrestling.blurb}</span>
                  </>
                ) : signed.superfight && superfight ? (
                  <>
                    <strong>{superfightTag(superfight)} · {monthLabel(monthOf(circuit, circuit.card!.number))}: you vs {superfight.opponent.name}</strong>
                    <span className="muted">{superfightRounds(superfight)} rounds · {superfight.opponent.health} health · {RULESETS.boxing.blurb}</span>
                  </>
                ) : signed.abcd && career.abcd?.run ? (
                  <>
                    <strong>ABCD {career.abcd.run.year} · {ROUNDS[career.abcd.run.won]}: you vs {signed.opponent}{signed.title && " 🥇"}</strong>
                    <span className="muted">{abcdNext(career.abcd)!.rounds} rounds · {TIERS[abcdNext(career.abcd)!.tier].label} · {abcdNext(career.abcd)!.health} health · {RULESETS.bjj.blurb}</span>
                  </>
                ) : signed.sport && sport ? (
                  <>
                    <strong>{sportLabel(signed.sport)} · {monthLabel(monthOf(circuit, circuit.card!.number))}: you vs {signed.opponent}{signed.title && " 🏆"}</strong>
                    <span className="muted">{boutLength(signed.sport, sportRounds(signed.sport, sport.next))}{signed.title ? (signed.sport === "wrestling" ? " for the gold medal" : ` for ${signed.opponent}'s belt`) : ""} · {sport.next.health} health · {RULESETS[signed.sport].blurb}</span>
                  </>
                ) : signed.shortNotice ? (
                  <>
                    <strong>Short notice · {leagueName(career.home, fighter(circuit, signed.opponentId)!.level)} · {monthLabel(monthOf(circuit, circuit.card!.number))}: you vs {signed.opponent}</strong>
                    <span className="muted">3 rounds · win and they'll offer you a contract · off your record and your contract</span>
                    <ScoutingReport career={career} id={signed.opponentId} />
                  </>
                ) : bout ? (
                  <FightPoster
                    career={career}
                    opponent={opponentIn(bout, PLAYER)}
                    event={cardName(career.home, circuit.card!.number, circuit.level)}
                    when={monthLabel(monthOf(circuit, circuit.card!.number))}
                    rounds={bout.rounds ?? 3}
                    title={!!signed.title}
                  />
                ) : (
                  <>
                    <strong>{cardName(career.home, circuit.card!.number, circuit.level)} · {monthLabel(monthOf(circuit, circuit.card!.number))}: you vs {signed.opponent}{signed.title && " 🏆"}</strong>
                    <span className="muted">3 rounds{signed.title ? " for the belt" : ""} · the card before yours is in the books below</span>
                  </>
                )}
                {bout && <ScoutingReport career={career} id={opponentIn(bout, PLAYER)} />}
                {loadoutShort ? (
                  <button className="primary" onClick={() => go("moves")}>Fill your loadout first</button>
                ) : (
                  <button className="primary" onClick={() => (signed.sport || signed.worlds || signed.abcd || signed.shortNotice ? onFight() : setTape(true))}>Advance to fight</button>
                )}
              </div>
            )}

            {(worlds || worldsInvite(career)) && !(worlds && career.inFight) && (
              <>
                <h3>{worlds ? "Next up" : "An invitation"}</h3>
                <WorldsCard career={career} onWorlds={onWorlds} />
              </>
            )}

            
            {career.abcd?.invite != null && !career.abcd.run && !(notice?.action === "abcd") && <AbcdInvite career={career} onAbcd={onAbcd} />}

            {!career.inFight && !circuit.over && career.abcd?.run && (
              <>
                <h3>Next up</h3>
                <AbcdRound career={career} onSign={() => onAbcd("sign")} />
              </>
            )}

            {!career.inFight && !circuit.over && !career.abcd?.run && !worlds && sport && (
              <>
                <h3>Next up</h3>
                <SportContract career={career} onSign={() => askFight(sport!.next.name, onSignSport)} />
                <SitOut career={career} onSitOut={onSitOut} />
              </>
            )}

            {!career.inFight && !circuit.over && !worlds && !career.abcd?.run && !sport && superfight && <SuperfightContract career={career} onTake={onSuperfight} />}

            {!career.inFight && !circuit.over && !worlds && !career.abcd?.run && !sport && shortNotice && <ShortNoticeContract career={career} onTake={onShortNotice} />}

            {!career.inFight && !circuit.over && !worlds && !career.abcd?.run && !sport && !suspended(career) && (
              <div className="lobby-card fight-night">
                <strong>No fight signed</strong>
                <span className="muted">{circuit.offers.length} contracts on offer for {cardName(career.home, nextPlayerCard(circuit), circuit.level)}.</span>
                <button className="primary" onClick={() => go("contracts")}>See contracts</button>
              </div>
            )}

            {!career.inFight && !circuit.over && !worlds && !career.abcd?.run && !sport && <SitOut career={career} onSitOut={onSitOut} />}

            {xp > 0 && !unfinished && (
              <button className="menu-card home-nudge" onClick={() => go("moves")}>
                <strong>{xp} XP to spend</strong>
                <span className="muted">Learn a new move or sharpen one you know.</span>
              </button>
            )}

            {points > 0 && (
              <button className="menu-card home-nudge" onClick={() => go("gym")}>
                <strong>{points} training point{points > 1 ? "s" : ""} to spend</strong>
                <span className="muted">Head to the gym and put them to work.</span>
              </button>
            )}

            {/* Your last card and the one held in between, newest first. Once you've signed, just the card in between. */}
            {(signed ? [circuit.interim] : [circuit.last, circuit.interim])
              .filter((card): card is FightCard => !!card && card.bouts.length > 0)
              .sort((a, b) => b.number - a.number)
              .map((card) => (
                // Folded away: the results are there to look up, not to scroll past to get to your next fight.
                <details key={card.number} className="results-fold">
                  <summary>
                    <span>Results · {cardName(career.home, card.number, circuit.level)}</span>
                    <span className="muted">{card !== circuit.last ? "in between your fights" : `${card.bouts.filter((b) => b.result).length} bouts`}</span>
                  </summary>
                  <CardResults career={career} card={card} />
                </details>
              ))}
          </>
        )}
        {tab === "gym" && <GymScreen career={career} midFight={!!unfinished} onJoinGym={onJoinGym} onTrain={onTrain} onCrew={onCrew} onJuice={onJuice} />}
        {tab === "moves" && <MovesScreen career={career} midFight={!!unfinished} onLearn={onLearn} onLevel={onLevel} onCopies={onCopies} onPerk={onPerk} />}
        {tab === "contracts" &&
          (profiles.length > 0 ? (
            <FighterDetail career={career} id={profiles[profiles.length - 1]} onOpen={open} onBack={() => setProfiles((p) => p.slice(0, -1))} />
          ) : (
            <ContractsScreen career={career} onSign={(id) => askFight(fighter(circuit, id)?.name ?? "them", () => { onSign(id); go("home"); })} onSignSport={() => askFight(sport!.next.name, () => { onSignSport(); go("home"); })} onSitOut={() => { onSitOut(); go("home"); }} onOpen={open} onHome={() => go("home")} onChangeWeight={(to) => { onChangeWeight(to); go("home"); }} />
          ))}
        {tab === "rankings" &&
          (profiles.length > 0 ? (
            <FighterDetail career={ranked} id={profiles[profiles.length - 1]} onOpen={open} onBack={() => setProfiles((p) => p.slice(0, -1))} />
          ) : (
            <RankingsScreen career={ranked} level={rankingsLevel} onLevel={setRankingsLevel} onOpen={open} view={rankingsView} onView={setRankingsView} weight={rankingsWeight} onWeight={setRankingsWeight} world={[career.circuit, ...Object.values(weight.away)]} />
          ))}
        {tab === "profile" && <ProfileScreen career={career} onChangeLook={onChangeLook} onNickname={onNickname} onRetire={onRetire} onWipe={onWipe} />}
      </div>
    </div>
  );
}
