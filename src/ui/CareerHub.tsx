import { Fragment, useState } from "react";
import { CONTENDERS, PLAYER, REGIONALS_AT, REMATCH_DEFENSES, STYLES, TITLE_STREAK, boutsOf, champion, fighter, opponentIn, nextPlayerCard, rankLabel, rankOf, titleEligible } from "../career/circuit";
import type { Circuit, FightCard } from "../career/circuit";
import { roundOf } from "../engine";
import { ATTRIBUTES, GYMS, buildOf, money } from "../career/gyms";
import type { Attribute, FighterBuild, GymId } from "../career/gyms";
import type { Career, FightRecord, Method } from "../career/store";
import { COUNTRIES, countryFor, leagueName } from "../career/places";
import type { Home } from "../career/places";
import { AVERAGE, division, formatHeight, formatWeight } from "../sprites/build";
import type { FaceLook } from "../sprites/face";
import { FighterPreview, LookPicker, rollLook } from "./LookPicker";
import { ROWS } from "./StatsModal";
import { Flag } from "./Flag";

/** No career yet: pick a fight name, the country you represent and your region's league, and build your fighter. */
export function CareerStart({ onStart }: { onStart: (name: string, look: FaceLook, home: Home) => void }) {
  const [name, setName] = useState("");
  const [look, setLook] = useState(rollLook);
  const [country, setCountry] = useState("");
  const [region, setRegion] = useState("");
  const regions = COUNTRIES.find((c) => c.name === country)?.regions ?? [];
  const trimmed = name.trim();
  const ready = trimmed && country && region;
  return (
    <>
      <h2>Start your career</h2>
      <form
        className="career-create"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) onStart(trimmed, look, { country, region });
        }}
      >
        <div className="career-create-fighter">
          <FighterPreview look={look} />
          <span className="muted">What's your fight name?</span>
          <input className="name-input" autoFocus maxLength={24} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" spellCheck={false} />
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
          {country && region && <span className="muted career-league">You'll start in the {leagueName({ country, region })}.</span>}
          <button className="primary" type="submit" disabled={!ready}>Sign with a promotion</button>
        </div>
        <LookPicker look={look} onChange={setLook} />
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
        <FighterPreview look={career.look} height={110} />
        <div className="career-build">
          <span className="muted">{formatHeight(career.look.height ?? AVERAGE.height)}</span>
          <span className="muted">{formatWeight(career.look.weight ?? AVERAGE.weight)} · {division(career.look.weight ?? AVERAGE.weight)}</span>
          <button className="small" onClick={() => { setLook(career.look); setOpen(true); }}>Change look</button>
        </div>
      </div>
    );
  return (
    <div className="career-create">
      <div className="career-create-fighter">
        <FighterPreview look={look} />
        <div className="row">
          <button className="primary" onClick={() => { onSave(look); setOpen(false); }}>Save look</button>
          <button onClick={() => setOpen(false)}>Cancel</button>
        </div>
      </div>
      <LookPicker look={look} onChange={setLook} />
    </div>
  );
}

const METHOD: Record<Method, string> = { KO: "KO", submission: "Submission", decision: "Decision", towel: "Towel" };
const RESULT = { win: "W", loss: "L", draw: "D" } as const;

/** Wins (or losses) by each method, e.g. "2 KO · 1 Sub". */
function byMethod(history: FightRecord[], outcome: "win" | "loss"): string {
  const counts = new Map<Method, number>();
  for (const h of history) if (h.outcome === outcome) counts.set(h.method, (counts.get(h.method) ?? 0) + 1);
  return [...counts].map(([m, n]) => `${n} ${METHOD[m]}`).join(" · ") || "—";
}

/** Everyone on the circuit by name, you included. */
function nameOf(career: Career, id: string): string {
  return id === PLAYER ? career.name : fighter(career.circuit, id)?.name ?? "?";
}

/** The country someone on the circuit represents (none for careers from before countries were picked). */
function countryOf(career: Career, id: string): string | undefined {
  return id === PLAYER ? career.home?.country : countryFor(nameOf(career, id), career.home);
}

/** How far up (+) or down (-) someone moved over the last card. */
function movement(circuit: Circuit, id: string): number {
  const before = circuit.last?.before.indexOf(id) ?? -1;
  return before === -1 ? 0 : before - rankOf(circuit, id);
}

/** Every bout on a finished card, undercard first. */
function CardResults({ career, card }: { career: Career; card: FightCard }) {
  return (
    <table className="stats-table fight-card">
      <tbody>
        {card.bouts.map((b) => {
          const { winner, method } = b.result!;
          const mine = b.red === PLAYER || b.blue === PLAYER;
          const loser = winner === "draw" ? b.blue : opponentIn(b, winner);
          return (
            <tr key={`${b.red}-${b.blue}`} className={mine ? "me" : ""}>
              <td>{b.title && "🏆 "}{winner === "draw" ? <>{nameOf(career, b.red)} <span className="muted">drew with</span> {nameOf(career, b.blue)}</> : <><strong>{nameOf(career, winner)}</strong> <span className="muted">def.</span> {nameOf(career, loser)}</>}</td>
              <td>{METHOD[method]}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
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
  const look = f?.look ?? career.look;
  const rank = rankOf(circuit, id);
  const r = circuit.records[id];
  const bouts = boutsOf(circuit, id);
  // Records carry fights from before the circuit kept its books (the amateurs' starting records): count those apart.
  const tally = (won: (w: string) => boolean) => bouts.filter((b) => won(b.winner)).length;
  const prior = { wins: r.wins - tally((w) => w === id), losses: r.losses - tally((w) => w !== id && w !== "draw"), draws: r.draws - tally((w) => w === "draw") };
  const hasPrior = prior.wins + prior.losses + prior.draws > 0;
  return (
    <>
      <div className="screen-head">
        <button className="small" onClick={onBack}>← Back</button>
        <h2>{rank === 0 && "🏆 "}<Flag country={countryOf(career, id)} scale={2} /> {nameOf(career, id)}</h2>
      </div>
      <div className="profile-top">
        <FighterPreview look={look} height={120} />
        <div className="career-tiles">
          <div className="tile"><span className="muted">Rank</span><strong>{rank === 0 ? "Champion" : rankLabel(rank)}</strong></div>
          <div className="tile"><span className="muted">Record</span><strong>{r.wins}-{r.losses}-{r.draws}{r.streak >= 2 ? ` · W${r.streak}` : ""}</strong></div>
          <div className="tile"><span className="muted">Style</span><strong>{f ? STYLES[f.style].label : "Your own"}</strong></div>
          <div className="tile"><span className="muted">HP</span><strong>{f?.health ?? buildOf(career.training).health}</strong></div>
        </div>
      </div>
      {f && <p className="muted screen-note">{STYLES[f.style].blurb}</p>}
      <p className="muted screen-note">{formatHeight(look.height ?? AVERAGE.height)} · {formatWeight(look.weight ?? AVERAGE.weight)} · {division(look.weight ?? AVERAGE.weight)}</p>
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
                  <td className={`result-${outcome}`}>{RESULT[outcome]}</td>
                  <td>{b.title && "🏆 "}<button className="link" onClick={() => onOpen(opp)}>{nameOf(career, opp)}</button></td>
                  <td>{METHOD[b.method]}</td>
                  <td className="muted">Night {b.card}</td>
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

/** Your trained number for an attribute. */
function attrValue(build: FighterBuild, attr: Attribute): number {
  return attr === "hp" ? build.health : attr === "stamina" ? build.stamina : build.areas[attr];
}

/** The Gym screen: your money, your gym, what the last fight paid, points to put into your fighter, and the gyms you could move to. */
function GymScreen({ career, midFight, onJoinGym, onTrain }: {
  career: Career;
  /** A fight's on: points spent now wouldn't count in it, so they wait. */
  midFight: boolean;
  onJoinGym: (id: GymId) => void;
  onTrain: (attr: Attribute) => void;
}) {
  const { training: t, payday } = career;
  const build = buildOf(t);
  const gym = GYMS[t.gym];
  return (
    <>
      <div className="screen-head"><h2>Gym</h2></div>
      <div className="career-tiles training-tiles">
        <div className="tile"><span className="muted">Cash</span><strong>{money(t.cash)}</strong></div>
        <div className="tile"><span className="muted">Gym</span><strong>{gym.name}</strong></div>
      </div>
      {payday && (
        <p className="muted payday">
          Last fight: {money(payday.show)} to show{payday.win > 0 && <> + {money(payday.win)} to win</>}
          {payday.fee > 0 && <> · −{money(payday.fee)} {GYMS[payday.gym].name} fee</>}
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
          return (
            <div key={g.id} className={`gym ${mine ? "mine" : ""}`}>
              <div className="gym-text">
                <strong>{g.name}</strong>
                <span className="muted">
                  {g.signUp ? `${money(g.signUp)} to join · ${money(g.fee)} a fight` : "Free"} · +{g.points} point{g.points > 1 ? "s" : ""} a fight
                </span>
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
    </>
  );
}

/** The Contracts screen: who you can sign to fight on your next card, or who you've signed to fight. */
function ContractsScreen({ career, onSign, onHome }: { career: Career; onSign: (opponentId: string) => void; onHome: () => void }) {
  const { circuit } = career;
  const champ = rankOf(circuit, PLAYER) === 0;
  if (career.inFight)
    return (
      <>
        <div className="screen-head"><h2>Contracts</h2></div>
        <div className="lobby-card screen-empty">
          <strong>You're signed to fight {career.inFight.opponent}</strong>
          <span className="muted">No new contracts until that fight's done.</span>
          <button className="primary" onClick={onHome}>Go to fight night</button>
        </div>
      </>
    );
  return (
    <>
      <div className="screen-head"><h2>Contracts · Amateur Night {nextPlayerCard(circuit)}</h2></div>
      <p className="muted screen-note">{titlePicture(circuit)}</p>
      <div className="menu offers">
        {circuit.offers.map((id) => {
          const f = fighter(circuit, id)!;
          const r = circuit.records[id];
          const title = id === champion(circuit) || champ;
          const rematch = circuit.rematch && [circuit.rematch.champion, circuit.rematch.challenger].includes(id);
          return (
            <button key={id} className={`menu-card contract ${title ? "title" : ""}`} onClick={() => onSign(id)}>
              <span className="contract-head">
                <span className="muted">{rankLabel(rankOf(circuit, id))} · {STYLES[f.style].label} · {title ? 5 : 3} rounds</span>
                <span className="contract-tag">{rematch ? "Rematch" : title ? (champ ? "Defend" : "Title shot") : "Sign"}</span>
              </span>
              <strong><Flag country={countryOf(career, id)} /> {id === champion(circuit) ? `🏆 ${f.name}` : f.name}</strong>
              <span className="muted">
                {r.wins}-{r.losses}-{r.draws} · {f.health} health{r.streak >= 2 ? ` · won ${r.streak} straight` : ""} · {STYLES[f.style].blurb}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** The Rankings screen: everyone, best first. Tap someone for their profile (yourself: your own Profile screen). */
function RankingsScreen({ career, onOpen }: { career: Career; onOpen: (id: string) => void }) {
  const { circuit } = career;
  return (
    <>
      <div className="screen-head"><h2>Rankings</h2></div>
      <table className="stats-table rankings">
        <tbody>
          {circuit.rankings.map((id, i) => {
            const f = fighter(circuit, id);
            const r = circuit.records[id];
            const moved = movement(circuit, id);
            return (
              <tr key={id} className={`clickable ${id === PLAYER ? "me" : ""}`} onClick={() => onOpen(id)}>
                <td>{i === 0 ? "🏆" : rankLabel(i)}</td>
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
    </>
  );
}

/** The Profile screen: your look, your trained numbers, your career in numbers, every fight, and retiring. */
function ProfileScreen({ career, onChangeLook, onRetire }: { career: Career; onChangeLook: (look: FaceLook) => void; onRetire: () => void }) {
  const { circuit, history, totals, against } = career;
  const me = circuit.records[PLAYER];
  const build = buildOf(career.training);
  return (
    <>
      <div className="screen-head"><h2><Flag country={career.home?.country} scale={2} /> {career.name}</h2></div>
      {career.home && <div className="muted screen-note">Representing {career.home.country} · fighting out of {career.home.region} · {GYMS[career.training.gym].name}</div>}
      <ChangeLook career={career} onSave={onChangeLook} />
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
        <div className="tile"><span className="muted">Record</span><strong>{career.wins}-{career.losses}-{career.draws}</strong></div>
        <div className="tile"><span className="muted">Win streak</span><strong>{me.streak}</strong></div>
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
      <h3>Fight history</h3>
      {history.length === 0 ? (
        <p className="muted screen-note">No fights yet. Head to Contracts to pick your first opponent.</p>
      ) : (
        <table className="stats-table fight-history">
          <tbody>
            {history.map((h, i) => (
              <tr key={history.length - i}>
                <td className={`result-${h.outcome}`}>{RESULT[h.outcome]}</td>
                <td>{h.title && "🏆 "}{h.opponent}</td>
                <td>{METHOD[h.method]}</td>
                <td className="muted">{new Date(h.at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <button
        className="small danger retire"
        onClick={() => {
          if (window.confirm(`Retire ${career.name}? This wipes the career (record, stats, belt) so you can start over.`)) onRetire();
        }}
      >
        Retire (reset career)
      </button>
    </>
  );
}

/** What it takes to fight for the belt, and how close you are. */
function titlePicture(circuit: Circuit): string {
  const rank = rankOf(circuit, PLAYER);
  const { streak } = circuit.records[PLAYER];
  if (circuit.rematch?.champion === PLAYER) return `You owe ${fighter(circuit, circuit.rematch.challenger)!.name} a rematch: they held the belt a long time.`;
  if (circuit.rematch?.challenger === PLAYER) return `After ${REMATCH_DEFENSES}+ defenses, you've earned an immediate rematch for your belt.`;
  if (rank === 0) return "Every fight you take is a title defense.";
  if (titleEligible(circuit, PLAYER)) return "You've earned a title shot: the champion's on offer.";
  return `Title shot: be ranked #2–#${CONTENDERS} on a ${TITLE_STREAK}-fight win streak. You're ${rankLabel(rank).toLowerCase()} with ${streak} in a row.`;
}

type Tab = "home" | "gym" | "contracts" | "rankings" | "profile";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "home", label: "Home", icon: "🏠" },
  { id: "gym", label: "Gym", icon: "🥊" },
  { id: "contracts", label: "Contracts", icon: "📝" },
  { id: "rankings", label: "Rankings", icon: "🏆" },
  { id: "profile", label: "Profile", icon: "👤" },
];

/** Your career: a status bar, a tab bar, and the screen for the tab picked (fight night, gym, contracts, rankings, your profile). */
export function CareerHub({ career, onSign, onFight, onTowel, onRetire, onChangeLook, onJoinGym, onTrain, onDismiss, onExit }: {
  career: Career;
  /** Sign to fight an opponent on offer. */
  onSign: (opponentId: string) => void;
  /** Advance to the signed fight, or resume the unfinished one. */
  onFight: () => void;
  /** Give up the unfinished fight. */
  onTowel: () => void;
  onRetire: () => void;
  onChangeLook: (look: FaceLook) => void;
  onJoinGym: (id: GymId) => void;
  onTrain: (attr: Attribute) => void;
  /** Dismiss the notice at this index. */
  onDismiss: (index: number) => void;
  /** Back to the main menu. */
  onExit: () => void;
}) {
  const { circuit } = career;
  const rank = rankOf(circuit, PLAYER);
  const champ = rank === 0;
  const unfinished = career.inFight?.state ? career.inFight : null;
  const signed = career.inFight?.signed ? career.inFight : null;
  const bout = signed && circuit.card?.bouts.find((b) => b.red === PLAYER || b.blue === PLAYER);
  const me = circuit.records[PLAYER];
  const [tab, setTab] = useState<Tab>("home");
  // The profiles opened from Rankings, in order: the last is on screen, Back pops it.
  const [profiles, setProfiles] = useState<string[]>([]);
  const notice = career.notices[0];
  const points = career.training.points;
  const go = (t: Tab) => {
    setTab(t);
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
    ...(!career.inFight && circuit.offers.length > 0 && { contracts: String(circuit.offers.length) }),
  };
  return (
    <div className="career">
      {/* Messages from the coach and the gym pop up over everything, one at a time. */}
      {notice && (
        <div className="modal-backdrop">
          <div className="modal notice-modal">
            <div className="modal-head"><h2>{notice.from}</h2></div>
            <div className="modal-body">
              <p>{notice.text}</p>
              <button className="primary" onClick={() => onDismiss(0)}>Got it</button>
            </div>
          </div>
        </div>
      )}

      <div className="career-status">
        <FighterPreview look={career.look} height={56} />
        <div className="career-status-text">
          <strong><Flag country={career.home?.country} /> {career.name}{champ && " 🏆"}</strong>
          <span className="muted">
            {me.wins}-{me.losses}-{me.draws} · {champ ? `Champion${circuit.defenses ? ` · ${circuit.defenses} defense${circuit.defenses > 1 ? "s" : ""}` : ""}` : rankLabel(rank)}
          </span>
        </div>
        <div className="career-cash">{money(career.training.cash)}</div>
        <button className="small" onClick={onExit} title="Back to the main menu">☰ Menu</button>
      </div>

      <nav className="career-tabs">
        {TABS.map((t) => (
          <button key={t.id} className={`career-tab ${tab === t.id ? "active" : ""}`} onClick={() => go(t.id)}>
            <span className="tab-icon">{t.icon}</span>
            <span className="tab-label">{t.label}</span>
            {badge[t.id] && <span className="tab-badge">{badge[t.id]}</span>}
          </button>
        ))}
      </nav>

      <div className="career-screen">
        {tab === "home" && (
          <>
            <div className="screen-head"><h2>{leagueName(career.home)}</h2></div>
            {circuit.regionals && <div className="career-badge">Started {REGIONALS_AT}-0: the regional promotions have taken notice</div>}

            {unfinished && (
              <div className="lobby-card fight-night">
                <strong>Your fight with {unfinished.opponent} isn't over</strong>
                <span className="muted">
                  Round {roundOf(unfinished.state!.config, unfinished.state!.turn)} of {unfinished.state!.config.rounds} · pick it up where you left off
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
                <strong>Amateur Night {circuit.card!.number}: you vs {signed.opponent}{signed.title && " 🏆"}</strong>
                <span className="muted">{bout?.rounds ?? 3} rounds{signed.title ? " for the belt" : ""} · the card before yours is in the books below</span>
                <button className="primary" onClick={onFight}>Advance to fight</button>
              </div>
            )}

            {!career.inFight && (
              <div className="lobby-card fight-night">
                <strong>No fight signed</strong>
                <span className="muted">{circuit.offers.length} contracts on offer for Amateur Night {nextPlayerCard(circuit)}.</span>
                <button className="primary" onClick={() => go("contracts")}>See contracts</button>
              </div>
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
                <Fragment key={card.number}>
                  <h3>
                    Results · Amateur Night {card.number}
                    {card !== circuit.last && <span className="muted"> · in between your fights</span>}
                  </h3>
                  <CardResults career={career} card={card} />
                </Fragment>
              ))}
          </>
        )}
        {tab === "gym" && <GymScreen career={career} midFight={!!unfinished} onJoinGym={onJoinGym} onTrain={onTrain} />}
        {tab === "contracts" && <ContractsScreen career={career} onSign={(id) => { onSign(id); go("home"); }} onHome={() => go("home")} />}
        {tab === "rankings" &&
          (profiles.length > 0 ? (
            <FighterDetail career={career} id={profiles[profiles.length - 1]} onOpen={open} onBack={() => setProfiles((p) => p.slice(0, -1))} />
          ) : (
            <RankingsScreen career={career} onOpen={open} />
          ))}
        {tab === "profile" && <ProfileScreen career={career} onChangeLook={onChangeLook} onRetire={onRetire} />}
      </div>
    </div>
  );
}
