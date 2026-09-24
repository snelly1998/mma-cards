import { Fragment, useState } from "react";
import { CONTENDERS, PLAYER, REGIONALS_AT, REMATCH_DEFENSES, STYLES, TITLE_STREAK, boutsOf, champion, fighter, opponentIn, nextPlayerCard, rankLabel, rankOf, titleEligible } from "../career/circuit";
import type { Circuit, FightCard } from "../career/circuit";
import { DEFAULT_CONFIG, roundOf } from "../engine";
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

/** Anyone on the circuit, you included: build, style, health, record, and every bout, each opponent a link to theirs. */
function FighterProfile({ career, id, onOpen, onBack, onClose }: {
  career: Career;
  id: string;
  onOpen: (id: string) => void;
  /** Back to the profile this one was opened from, if any. */
  onBack?: () => void;
  onClose: () => void;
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
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal profile-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{rank === 0 && "🏆 "}<Flag country={countryOf(career, id)} scale={2} /> {nameOf(career, id)}</h2>
          <div className="row">
            {onBack && <button className="small" onClick={onBack}>Back</button>}
            <button className="small" onClick={onClose}>Close</button>
          </div>
        </div>
        <div className="modal-body">
          <div className="profile-top">
            <FighterPreview look={look} height={120} />
            <div className="career-tiles">
              <div className="tile"><span className="muted">Rank</span><strong>{rank === 0 ? "Champion" : rankLabel(rank)}</strong></div>
              <div className="tile"><span className="muted">Record</span><strong>{r.wins}-{r.losses}-{r.draws}{r.streak >= 2 ? ` · W${r.streak}` : ""}</strong></div>
              <div className="tile"><span className="muted">Style</span><strong>{f ? STYLES[f.style].label : "Your own"}</strong></div>
              <div className="tile"><span className="muted">HP</span><strong>{f?.health ?? DEFAULT_CONFIG.maxHealth}</strong></div>
            </div>
          </div>
          {f && <p className="muted">{STYLES[f.style].blurb}</p>}
          <p className="muted">{formatHeight(look.height ?? AVERAGE.height)} · {formatWeight(look.weight ?? AVERAGE.weight)} · {division(look.weight ?? AVERAGE.weight)}</p>
          <h3>Fight record</h3>
          {bouts.length === 0 ? (
            <p className="muted">No fights on the circuit yet.</p>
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
          {hasPrior && <p className="muted">Plus {prior.wins}-{prior.losses}-{prior.draws} before joining the circuit.</p>}
        </div>
      </div>
    </div>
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

/** Your record and rank, the last card's results, who you can fight next, the rankings, and your career in numbers. */
export function CareerHub({ career, onSign, onFight, onTowel, onRetire, onChangeLook }: {
  career: Career;
  /** Sign to fight an opponent on offer. */
  onSign: (opponentId: string) => void;
  /** Advance to the signed fight, or resume the unfinished one. */
  onFight: () => void;
  /** Give up the unfinished fight. */
  onTowel: () => void;
  onRetire: () => void;
  onChangeLook: (look: FaceLook) => void;
}) {
  const { circuit, history, totals, against } = career;
  const rank = rankOf(circuit, PLAYER);
  const champ = rank === 0;
  const unfinished = career.inFight?.state ? career.inFight : null;
  const signed = career.inFight?.signed ? career.inFight : null;
  const bout = signed && circuit.card?.bouts.find((b) => b.red === PLAYER || b.blue === PLAYER);
  const me = circuit.records[PLAYER];
  // The profiles opened, in order: the last is on screen, Back pops it.
  const [profiles, setProfiles] = useState<string[]>([]);
  return (
    <div className="career">
      {profiles.length > 0 && (
        <FighterProfile
          career={career}
          id={profiles[profiles.length - 1]}
          onOpen={(id) => setProfiles((p) => (p[p.length - 1] === id ? p : [...p, id]))}
          onBack={profiles.length > 1 ? () => setProfiles((p) => p.slice(0, -1)) : undefined}
          onClose={() => setProfiles([])}
        />
      )}
      <h2><Flag country={career.home?.country} scale={2} /> {career.name}{champ && " 🏆"}</h2>
      {career.home && <div className="muted career-home">Representing {career.home.country} · fighting out of {career.home.region}</div>}
      <div className="muted career-record">
        {me.wins}-{me.losses}-{me.draws} in the {leagueName(career.home)} · {champ ? `Champion${circuit.defenses ? ` · ${circuit.defenses} defense${circuit.defenses > 1 ? "s" : ""}` : ""}` : rankLabel(rank)}
      </div>
      {circuit.regionals && <div className="career-badge">Started {REGIONALS_AT}-0: the regional promotions have taken notice</div>}
      <ChangeLook career={career} onSave={onChangeLook} />

      {unfinished && (
        <div className="lobby-card career-unfinished">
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
        <div className="lobby-card career-unfinished">
          <strong>Amateur Night {circuit.card!.number}: you vs {signed.opponent}{signed.title && " 🏆"}</strong>
          <span className="muted">{bout?.rounds ?? 3} rounds{signed.title ? " for the belt" : ""} · the card before yours is in the books below</span>
          <div className="row">
            <button className="primary" onClick={onFight}>Advance to fight</button>
          </div>
        </div>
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

      {!career.inFight && (
        <>
          <h3>Amateur Night {nextPlayerCard(circuit)} · pick your opponent</h3>
          <p className="muted title-picture">{titlePicture(circuit)}</p>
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
      )}

      <h3>Rankings</h3>
      <table className="stats-table rankings">
        <tbody>
          {circuit.rankings.map((id, i) => {
            const f = fighter(circuit, id);
            const r = circuit.records[id];
            const moved = movement(circuit, id);
            return (
              <tr key={id} className={`clickable ${id === PLAYER ? "me" : ""}`} onClick={() => setProfiles([id])}>
                <td>{i === 0 ? "🏆" : rankLabel(i)}</td>
                <td><button className="link" onClick={(e) => { e.stopPropagation(); setProfiles([id]); }}><Flag country={countryOf(career, id)} /> {nameOf(career, id)}</button></td>
                <td className="muted">{f ? STYLES[f.style].label : "You"}</td>
                <td>{r.wins}-{r.losses}-{r.draws}</td>
                <td title="Win streak">{r.streak > 0 ? `W${r.streak}` : ""}</td>
                <td className={moved > 0 ? "move-up" : moved < 0 ? "move-down" : ""}>{moved > 0 ? `▲${moved}` : moved < 0 ? `▼${-moved}` : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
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
        <p className="muted">No fights yet. Pick your first opponent.</p>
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
        className="small danger"
        onClick={() => {
          if (window.confirm(`Retire ${career.name}? This wipes the career (record, stats, belt) so you can start over.`)) onRetire();
        }}
      >
        Retire (reset career)
      </button>
    </div>
  );
}
