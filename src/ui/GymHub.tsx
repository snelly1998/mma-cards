import { Fragment, useState } from "react";
import type { CSSProperties } from "react";
import { GUARD_LABELS, PHASES, getCard, maxLevel } from "../engine";
import type { CardKind, Phase } from "../engine";
import { LEVELS, STYLES, ageOf, champion, fighter, isInternational, rankLabel, rankOf, shownRecordOf, tellChance } from "../career/circuit";
import type { Level } from "../career/circuit";
import { ATTRIBUTES, money } from "../career/gyms";
import type { Attribute } from "../career/gyms";
import { KINDS, MAX_COPIES, MOVE_TIERS, cantLevel, levelOf as moveLevel, levelCost, levelPerk, moveCost, pileOf, pileSize, pileTotal } from "../career/moves";
import {
  CUTS, GYM_LEVELS, cutOf, gymBrand, gymLook, raiseCut, setBrand, ROSTER_MAX, activeAt, bookCard, cantHire, cantTeach, dismissGymNotice, fighterBuild, gymLevel, hire, hireFee, purseOf, release,
  rosterFighter, setGymCopies, sharpen, simAll, simBout, standing, teach, trainFighter, upgrade,
} from "../career/gymMode";
import type { BoutMode, GymBout, GymFighter, GymSave } from "../career/gymMode";
import { COUNTRIES, cardName, countryFor, leagueName, leagueShort } from "../career/places";
import type { Home } from "../career/places";
import { scout } from "../ai";
import { FighterPreview, TorsoPreview } from "./LookPicker";
import { PixelBadge } from "./PixelFace";
import { GYM_COLORS, GYM_LOGOS, type GymBrand } from "../sprites/brand";
import { SHORTS_STYLES, TRIM_COLORS, type FaceLook } from "../sprites/face";
import { Flag } from "./Flag";
import { brief } from "./Hand";
import { Icon } from "./icons";
import type { IconName } from "./icons";
import { formatClock } from "./stats";

/** No gym yet: name it, and pick the region whose leagues it's in. */
export function GymStart({ onStart }: { onStart: (name: string, home: Home) => void }) {
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [region, setRegion] = useState("");
  const regions = COUNTRIES.find((c) => c.name === country)?.regions ?? [];
  const ready = name.trim() && country && region;
  return (
    <>
      <h2>Open a gym <span className="muted">(Beta)</span></h2>
      <form className="career-create" onSubmit={(e) => { e.preventDefault(); if (ready) onStart(name.trim(), { country, region }); }}>
        <div className="career-create-fighter">
          <span className="muted">What's your gym called?</span>
          <input className="name-input" autoFocus maxLength={28} value={name} onChange={(e) => setName(e.target.value)} placeholder="Gym name" spellCheck={false} />
          <span className="muted">Which country is it in?</span>
          {country && <Flag country={country} scale={4} className="flag-big" />}
          <select className="name-input" value={country} onChange={(e) => { setCountry(e.target.value); setRegion(COUNTRIES.find((c) => c.name === e.target.value)?.regions[0] ?? ""); }}>
            <option value="" disabled>Country</option>
            {COUNTRIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
          <span className="muted">Which region?</span>
          <select className="name-input" value={region} onChange={(e) => setRegion(e.target.value)} disabled={!country}>
            {!country && <option value="">Region</option>}
            {regions.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          {country && region && (
            <span className="muted career-league">
              Your fighters come from the {leagueName({ country, region })} and every league above it. Hire up to {ROSTER_MAX}, and take {CUTS[0].cut * 100}% of every purse to start, up to {CUTS[CUTS.length - 1].cut * 100}%.
            </span>
          )}
          <button className="primary" type="submit" disabled={!ready}>Open the doors</button>
        </div>
      </form>
    </>
  );
}

type Tab = "home" | "fighters" | "scout" | "gym" | "history";

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "home", label: "Fight night", icon: "home" },
  { id: "fighters", label: "Fighters", icon: "person" },
  { id: "scout", label: "Hire", icon: "scroll" },
  { id: "gym", label: "Gym", icon: "punch" },
  { id: "history", label: "History", icon: "trophy" },
];

const METHOD = { KO: "KO", submission: "Submission", pin: "Pin", decision: "Decision", towel: "Towel" } as const;
const MODE_LABEL: Record<BoutMode, string> = { fight: "you fought it", watch: "you watched", sim: "played out" };
const PHASE_LABEL: Record<Phase, string> = { standing: "Standing", clinch: "Clinch", ground: "Ground" };
const KIND_LABEL: Record<CardKind, string> = { attack: "Attacks", defense: "Defenses", movement: "Movement" };

function nameOf(g: GymSave, id: string): string {
  return fighter(g.circuit, id)?.name ?? "?";
}

function countryOf(g: GymSave, id: string): string | undefined {
  return countryFor(nameOf(g, id), g.home, isInternational(id));
}

function recordText(g: GymSave, id: string): string {
  const r = shownRecordOf(g.circuit, id);
  return `${r.wins}-${r.losses}-${r.draws}`;
}

/** Your gym: a status bar, tabs, and the screen for the tab picked. */
export function GymHub({ gym: g, onChange, onBout, onClose, onExit }: {
  gym: GymSave;
  onChange: (g: GymSave) => void;
  /** Fight or watch one of your fighters' bouts (or pick one back up). */
  onBout: (fighterId: string, mode: "fight" | "watch") => void;
  /** Close the gym for good. */
  onClose: () => void;
  onExit: () => void;
}) {
  const [tab, setTab] = useState<Tab>("home");
  const [open, setOpen] = useState<string | null>(null);
  const notice = g.notices[0];
  const lvl = gymLevel(g);
  const points = g.roster.reduce((n, f) => n + f.points, 0);
  const xp = g.roster.reduce((n, f) => n + f.moves.xp, 0);
  const go = (t: Tab) => {
    setTab(t);
    window.scrollTo(0, 0);
  };
  const badge: Partial<Record<Tab, string>> = {
    ...(points + xp > 0 && { fighters: String(points + xp) }),
    ...(g.roster.length < ROSTER_MAX && !g.bouts && { scout: String(ROSTER_MAX - g.roster.length) }),
    ...(((GYM_LEVELS[g.level + 1] && g.cash >= GYM_LEVELS[g.level + 1].cost) || (CUTS[(g.cutLevel ?? 0) + 1] && g.cash >= CUTS[(g.cutLevel ?? 0) + 1].cost)) && { gym: "↑" }),
  };
  return (
    <div className="career">
      {notice && (
        <div className="modal-backdrop">
          <div className="modal notice-modal">
            <div className="modal-head"><h2>{notice.from}</h2></div>
            <div className="modal-body">
              <p>{notice.text}</p>
              <button className="primary" onClick={() => onChange(dismissGymNotice(g))}>Got it</button>
            </div>
          </div>
        </div>
      )}
      <div className="career-status">
        <div className="career-status-text">
          <strong><PixelBadge brand={gymBrand(g)} scale={3} className="gym-badge" /> <Flag country={g.home.country} /> {g.name}</strong>
          <span className="muted">{lvl.name} · {g.roster.length}/{ROSTER_MAX} fighters · {g.home.region}</span>
        </div>
        <div className="career-cash"><Icon name="coin" size={14} /> {money(g.cash)}</div>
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
        {tab === "home" && <FightNight g={g} onChange={onChange} onBout={onBout} onHire={() => go("scout")} />}
        {tab === "fighters" && (open && rosterFighter(g, open)
          ? <FighterScreen g={g} f={rosterFighter(g, open)!} onChange={onChange} onBack={() => setOpen(null)} />
          : <Roster g={g} onOpen={(id) => { setOpen(id); window.scrollTo(0, 0); }} onHire={() => go("scout")} />)}
        {tab === "scout" && <Scout g={g} onChange={onChange} />}
        {tab === "gym" && <Upgrades g={g} onChange={onChange} onClose={onClose} />}
        {tab === "history" && <History g={g} />}
      </div>
    </div>
  );
}

/** The card you've booked and your fighters' bouts on it, or the button to book the next one. */
function FightNight({ g, onChange, onBout, onHire }: { g: GymSave; onChange: (g: GymSave) => void; onBout: (id: string, mode: "fight" | "watch") => void; onHire: () => void }) {
  const { circuit } = g;
  const last = g.history.length ? g.history.filter((h) => h.card === g.history[0].card) : [];
  return (
    <>
      <div className="screen-head"><h2>Fight night</h2></div>
      {!g.bouts ? (
        <>
          {g.roster.length === 0 && (
            <div className="lobby-card fight-night">
              <strong>Nobody on your books</strong>
              <span className="muted">Hire a fighter to get started. The amateurs come cheapest.</span>
              <button className="primary" onClick={onHire}>Hire a fighter</button>
            </div>
          )}
          <div className="lobby-card fight-night">
            <strong>Next: {cardName(g.home, circuit.held + 2)}</strong>
            <span className="muted">
              {g.roster.length
                ? `Book it and every fighter of yours is matched on it, with someone near their rank. The card before it is fought right away.`
                : "With nobody on your books, the cards go on without you."}
            </span>
            <button className={g.roster.length ? "primary" : "small"} onClick={() => onChange(bookCard(g))}>{g.roster.length ? "Book the next card" : "Let the next card go by"}</button>
          </div>
        </>
      ) : (
        <>
          <p className="muted screen-note">{cardName(g.home, circuit.card!.number)} · fight each bout yourself, watch it, or let it play out</p>
          <div className="menu offers">
            {g.bouts.map((b) => <BoutCard key={b.fighter} g={g} b={b} onChange={onChange} onBout={onBout} />)}
          </div>
          {g.bouts.filter((b) => !b.result).length > 1 && (
            <button className="small" onClick={() => onChange(simAll(g))}>Play out the rest</button>
          )}
        </>
      )}
      {last.length > 0 && !g.bouts && (
        <>
          <h3>Last card</h3>
          <table className="stats-table fight-history">
            <tbody>
              {last.map((h, i) => (
                <tr key={i}>
                  <td className={`result-${h.outcome}`}>{h.outcome === "win" ? "W" : h.outcome === "loss" ? "L" : "D"}</td>
                  <td>{h.title && "🏆 "}{h.fighter} vs {h.opponent}</td>
                  <td>{METHOD[h.method]}</td>
                  <td>{money(h.cut)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}

/** One of your fighters' bouts: who against, and fight, watch or play it out; or how it went. */
function BoutCard({ g, b, onChange, onBout }: { g: GymSave; b: GymBout; onChange: (g: GymSave) => void; onBout: (id: string, mode: "fight" | "watch") => void }) {
  const opp = fighter(g.circuit, b.opponent)!;
  const mine = fighter(g.circuit, b.fighter)!;
  const report = scout(STYLES[opp.style].bot);
  const r = b.result;
  return (
    <div className={`menu-card contract ${b.title ? "title" : ""}`}>
      <span className="contract-head">
        <span className="muted">{leagueName(g.home, b.level)} · {b.rounds} rounds</span>
        <span className="contract-tag">{b.title ? "🏆 Title fight" : b.teammate ? "Gym-mates" : ""}</span>
      </span>
      <strong>
        <Flag country={countryOf(g, b.fighter)} /> {mine.name} <span className="muted">({rankLabel(rankOf(g.circuit, b.fighter))})</span>
        {" vs "}
        <Flag country={countryOf(g, b.opponent)} /> {opp.name} <span className="muted">({rankLabel(rankOf(g.circuit, b.opponent))})</span>
      </strong>
      <span className="muted">
        {STYLES[mine.style].label} · {mine.health} HP · {recordText(g, b.fighter)} vs {STYLES[opp.style].label} · {opp.health} HP · {recordText(g, b.opponent)}
      </span>
      {!r && report && <span className="muted">{opp.name.split(" ")[0]} likes: {report.favourites.map((x) => x.attack).join(", ")} · tells on {Math.round(tellChance(opp) * 100)}% of turns</span>}
      {r ? (
        <span className={`contract-streak ${r.winner === b.fighter ? "hot" : ""}`}>
          {r.winner === "draw" ? "Draw" : `${nameOf(g, r.winner)} wins`} · {METHOD[r.method]}{r.round ? ` · R${r.round} ${formatClock(r.seconds ?? 0)}` : ""} · {MODE_LABEL[r.mode]}
        </span>
      ) : b.state ? (
        <div className="row">
          <button className="primary" onClick={() => onBout(b.fighter, b.mode === "watch" ? "watch" : "fight")}>{b.mode === "watch" ? "Keep watching" : "Resume fight"}</button>
        </div>
      ) : (
        <div className="row">
          {!b.teammate && <button className="primary" onClick={() => onBout(b.fighter, "fight")}>Fight it</button>}
          <button className={b.teammate ? "primary" : "small"} onClick={() => onBout(b.fighter, "watch")}>Watch</button>
          <button className="small" onClick={() => onChange(simBout(g, b.fighter))}>Play it out</button>
        </div>
      )}
    </div>
  );
}

/** Your fighters at a glance. */
function Roster({ g, onOpen, onHire }: { g: GymSave; onOpen: (id: string) => void; onHire: () => void }) {
  return (
    <>
      <div className="screen-head"><h2>Fighters</h2></div>
      {g.roster.length === 0 && (
        <div className="lobby-card screen-empty">
          <strong>Nobody on your books</strong>
          <button className="primary" onClick={onHire}>Hire a fighter</button>
        </div>
      )}
      <div className="menu offers">
        {g.roster.map((f) => {
          const c = fighter(g.circuit, f.id)!;
          const champ = champion(g.circuit, c.level) === f.id;
          return (
            <button key={f.id} className="menu-card contract" onClick={() => onOpen(f.id)}>
              <span className="contract-head">
                <span className="muted">{standing(g, f.id)}</span>
                <span className="contract-tag">{f.points + f.moves.xp > 0 ? `${f.points ? `${f.points} pts` : ""}${f.points && f.moves.xp ? " · " : ""}${f.moves.xp ? `${f.moves.xp} XP` : ""}` : ""}</span>
              </span>
              <span className="roster-row">
                <FighterPreview look={gymLook(g, f.id, c.look)} height={56} />
                <span className="roster-text">
                  <strong><Flag country={countryOf(g, f.id)} /> {champ && "🏆 "}{c.name}</strong>
                  <span className="muted">{STYLES[c.style].label} · {recordText(g, f.id)} · {c.health} HP · age {ageOf(g.circuit, f.id)}</span>
                  <span className="muted">With you: {f.wins}-{f.losses}{f.draws ? `-${f.draws}` : ""} · earned you {money(f.earned)}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** One of your fighters: training points to put in, XP to spend on moves, and their loadout. */
function FighterScreen({ g, f, onChange, onBack }: { g: GymSave; f: GymFighter; onChange: (g: GymSave) => void; onBack: () => void }) {
  const c = fighter(g.circuit, f.id)!;
  const build = fighterBuild(g, f.id);
  const lvl = gymLevel(g);
  const booked = !!g.bouts;
  const m = f.moves;
  const learnable = Object.keys(MOVE_TIERS).filter((id) => !m.known.includes(id));
  const value = (a: Attribute) => (a === "hp" ? build.health : a === "stamina" ? build.stamina : build.areas[a]);
  return (
    <>
      <div className="screen-head">
        <button className="small" onClick={onBack}>← Back</button>
        <h2><Flag country={countryOf(g, f.id)} scale={2} /> {c.name}</h2>
      </div>
      <div className="profile-top">
        <FighterPreview look={gymLook(g, f.id, c.look)} height={120} />
        <div className="career-tiles">
          <div className="tile"><span className="muted">League</span><strong>{standing(g, f.id)}</strong></div>
          <div className="tile"><span className="muted">Record</span><strong>{recordText(g, f.id)}</strong></div>
          <div className="tile"><span className="muted">Style</span><strong>{STYLES[c.style].label}</strong></div>
          <div className="tile"><span className="muted">Age</span><strong>{ageOf(g.circuit, f.id)}</strong></div>
          <div className="tile"><span className="muted">Purse</span><strong>{money(purseOf(g, f.id).show)} · your cut of a win {money(purseOf(g, f.id).cut)}</strong></div>
        </div>
      </div>
      <p className="muted screen-note">{STYLES[c.style].blurb}</p>

      <h3>Training</h3>
      <p className="muted train-hint">
        {f.points > 0
          ? booked ? `${f.points} point${f.points > 1 ? "s" : ""} to spend once this card's done.` : `${f.points} point${f.points > 1 ? "s" : ""} to spend: each one is +1.`
          : `No points to spend. Your ${lvl.name.toLowerCase()} gives ${lvl.points} after every fight.`}
      </p>
      <div className="train-attrs">
        {ATTRIBUTES.map((a) => (
          <button key={a.id} className="train-attr" disabled={f.points <= 0 || booked} onClick={() => onChange(trainFighter(g, f.id, a.id))}>
            <span className="muted">{a.label}</span>
            <strong>{value(a.id)}</strong>
            {f.trained[a.id] > 0 && <span className="muted trained">+{f.trained[a.id]} trained</span>}
          </button>
        ))}
      </div>

      <h3>Moves <span className="muted">{m.xp} XP</span></h3>
      <p className="muted train-hint">
        {booked ? "Their loadout's set for this card: changes count from the next one." : `A move costs its tier in XP (1 to 3) to teach and to train up a level, double for levels 4 and 5. A win is ${lvl.xpWin} XP here${lvl.xpOther ? `, anything else ${lvl.xpOther}` : ""}.`}
      </p>
      {PHASES.map((phase) => (
        <Fragment key={phase}>
          {KINDS.map((kind) => {
            const ids = m.known.filter((id) => { const p = pileOf(id); return p.phase === phase && p.kind === kind; });
            const total = pileTotal(m.deck, phase, kind);
            const size = pileSize(phase, kind);
            return (
              <div key={kind} className="move-pile">
                <div className="move-pile-head">
                  <strong>{PHASE_LABEL[phase]} · {KIND_LABEL[kind]}</strong>
                  <span className={total < size && total > 0 ? "error" : "muted"}>{total === 0 ? "none: their style never uses these" : `${total}/${size} cards`}</span>
                </div>
                {ids.map((id) => {
                  const level = moveLevel(m, id);
                  const max = maxLevel(getCard(id));
                  const card = getCard(level > 1 ? `${id}@${level}` : id);
                  const n = m.deck[phase][kind][id] ?? 0;
                  const why = cantLevel(m, id);
                  return (
                    <div key={id} className={`move-row ${n === 0 ? "benched" : ""}`}>
                      <div className="move-text">
                        <span><strong>{card.name}</strong> {max > 1 && <span className="pips">{"●".repeat(level)}{"○".repeat(max - level)}</span>}</span>
                        <span className="muted">{card.stamina}⚡ · {card.kind === "defense" ? `guards ${GUARD_LABELS[card.guard]}` : brief(card)}{level < max && <> · next: {levelPerk(id, level + 1)}</>}</span>
                      </div>
                      {level < max && <button className="small" disabled={!!why || booked} title={why ?? undefined} onClick={() => onChange(sharpen(g, f.id, id))}>Train ↑ {levelCost(id, level + 1)} XP</button>}
                      <div className="copies">
                        <button className="small" disabled={n <= 0 || booked} onClick={() => onChange(setGymCopies(g, f.id, id, n - 1))} aria-label={`One fewer ${card.name}`}>−</button>
                        <span>{n}</span>
                        <button className="small" disabled={n >= MAX_COPIES || total >= size || booked} onClick={() => onChange(setGymCopies(g, f.id, id, n + 1))} aria-label={`One more ${card.name}`}>+</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </Fragment>
      ))}
      {learnable.length > 0 && (
        <>
          <h3>Teach</h3>
          <div className="gyms">
            {learnable
              .sort((a, b) => MOVE_TIERS[a] - MOVE_TIERS[b] || PHASES.indexOf(pileOf(a).phase) - PHASES.indexOf(pileOf(b).phase))
              .map((id) => {
                const card = getCard(id);
                const locked = MOVE_TIERS[id] > lvl.tier;
                const why = cantTeach(g, f.id, id);
                return (
                  <div key={id} className={`gym learn-row ${locked ? "locked" : ""}`}>
                    <div className="move-text">
                      <span><strong>{card.name}</strong></span>
                      <span className="muted">{PHASE_LABEL[card.phase]} {card.kind} · {card.stamina}⚡ · {card.kind === "defense" ? `guards ${GUARD_LABELS[card.guard]}` : brief(card)}</span>
                    </div>
                    {locked ? (
                      <span className="muted gym-tag">🔒 {GYM_LEVELS.find((l) => l.tier >= MOVE_TIERS[id])!.name}</span>
                    ) : (
                      <button className="small" disabled={!!why || booked} title={why ?? undefined} onClick={() => onChange(teach(g, f.id, id))}>Teach · {moveCost(id)} XP</button>
                    )}
                  </div>
                );
              })}
          </div>
        </>
      )}
      <h3>Contract</h3>
      <button
        className="small danger"
        disabled={booked}
        title={booked ? "Finish the card first" : undefined}
        onClick={() => window.confirm(`Release ${c.name}? You won't get their fee back.`) && (onChange(release(g, f.id)), onBack())}
      >
        Release {c.name.split(" ")[0]}
      </button>
    </>
  );
}

/** Everyone you could hire, league by league, with their fee. */
function Scout({ g, onChange }: { g: GymSave; onChange: (g: GymSave) => void }) {
  const [level, setLevel] = useState<Level>("amateur");
  const at = LEVELS.indexOf(level);
  return (
    <>
      <div className="screen-head league-switch">
        <button className="small" aria-label="League below" disabled={at === 0} onClick={() => setLevel(LEVELS[at - 1])}>◀</button>
        <h2>{leagueName(g.home, level)}</h2>
        <button className="small" aria-label="League above" disabled={at === LEVELS.length - 1} onClick={() => setLevel(LEVELS[at + 1])}>▶</button>
      </div>
      <p className="muted screen-note">
        {g.roster.length}/{ROSTER_MAX} on your books · {money(g.cash)} to spend{g.bouts ? " · hire once this card's done" : ""}
      </p>
      <table className="stats-table rankings hire-table">
        <tbody>
          {activeAt(g.circuit, level).map((f, i) => {
            const why = cantHire(g, f.id);
            const mine = !!rosterFighter(g, f.id);
            return (
              <tr key={f.id} className={mine ? "me" : ""}>
                <td>{champion(g.circuit, level) === f.id ? "🏆" : rankLabel(i)}</td>
                <td>
                  <Flag country={countryOf(g, f.id)} /> {f.name}
                  <div className="muted record-detail">{STYLES[f.style].label} · {f.health} HP · age {ageOf(g.circuit, f.id)}</div>
                </td>
                <td>{recordText(g, f.id)}</td>
                <td>
                  {mine ? <span className="muted">Yours</span> : (
                    <button className="small" disabled={!!why} title={why ?? undefined} onClick={() => window.confirm(`Hire ${f.name} for ${money(hireFee(g.circuit, f.id))}?`) && onChange(hire(g, f.id))}>
                      Hire {money(hireFee(g.circuit, f.id))}
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

/** Your gym, the ones you could upgrade to, and closing it down. */
function Upgrades({ g, onChange, onClose }: { g: GymSave; onChange: (g: GymSave) => void; onClose: () => void }) {
  return (
    <>
      <div className="screen-head"><h2>Gym</h2></div>
      <BrandPicker g={g} onChange={onChange} />
      <div className="career-tiles training-tiles">
        <div className="tile"><span className="muted">Cash</span><strong>{money(g.cash)}</strong></div>
        <div className="tile"><span className="muted">Your cut</span><strong>{Math.round(cutOf(g) * 100)}% of every purse</strong></div>
        <div className="tile"><span className="muted">Earned</span><strong>{money(g.history.reduce((n, h) => n + h.cut, 0))}</strong></div>
      </div>
      <h3>Your cut</h3>
      <div className="gyms">
        {CUTS.map((c, i) => {
          const at = g.cutLevel ?? 0;
          return (
            <div key={c.name} className={`gym ${i === at ? "mine" : ""} ${i > at + 1 ? "locked" : ""}`}>
              <div className="gym-text">
                <strong>{c.name}</strong>
                <span className="muted">{Math.round(c.cut * 100)}% of every purse your fighters earn</span>
              </div>
              {i === at ? <span className="gym-tag">Your cut</span>
                : i < at ? <span className="muted gym-tag">✓</span>
                : i === at + 1 ? (
                  <button className="small" disabled={g.cash < c.cost} title={g.cash < c.cost ? `You need ${money(c.cost - g.cash)} more` : undefined} onClick={() => window.confirm(`Raise your cut to ${Math.round(c.cut * 100)}% for ${money(c.cost)}?`) && onChange(raiseCut(g))}>
                    Raise {money(c.cost)}
                  </button>
                ) : <span className="muted gym-tag">{money(c.cost)}</span>}
            </div>
          );
        })}
      </div>
      <h3>Your gym</h3>
      <div className="gyms">
        {GYM_LEVELS.map((l, i) => (
          <div key={l.name} className={`gym ${i === g.level ? "mine" : ""} ${i > g.level + 1 ? "locked" : ""}`}>
            <div className="gym-text">
              <strong>{l.name}</strong>
              <span className="muted">Teaches tier {l.tier} moves · {l.xpWin} XP a win{l.xpOther ? `, ${l.xpOther} otherwise` : ""} · {l.points} training point{l.points > 1 ? "s" : ""} a fight</span>
              <span className="muted">{l.blurb}</span>
            </div>
            {i === g.level ? <span className="gym-tag">Your gym</span>
              : i < g.level ? <span className="muted gym-tag">✓</span>
              : i === g.level + 1 ? (
                <button className="small" disabled={g.cash < l.cost} title={g.cash < l.cost ? `You need ${money(l.cost - g.cash)} more` : undefined} onClick={() => window.confirm(`Upgrade to a ${l.name.toLowerCase()} for ${money(l.cost)}?`) && onChange(upgrade(g))}>
                  Upgrade {money(l.cost)}
                </button>
              ) : <span className="muted gym-tag">{money(l.cost)}</span>}
          </div>
        ))}
      </div>
      <h3>Close the gym</h3>
      <button className="small danger" onClick={() => window.confirm(`Close ${g.name} for good? Your fighters, cash and history all go.`) && onClose()}>Close the gym (start over)</button>
    </>
  );
}

const label = (k: string) => k[0].toUpperCase() + k.slice(1);
const SHORTS_LABELS = { plain: "Plain", stripe: "Side stripe", band: "Banded", flames: "Flames" } as const;
/** Who to show the kit on before anyone's signed. */
const STOCK_LOOK: FaceLook = { skin: "tan", hair: "buzz", hairColor: "black", tattoo: "none" };

/** Your gym's colours and logo, on one of your fighters: what they and their corner wear on fight night. */
function BrandPicker({ g, onChange }: { g: GymSave; onChange: (g: GymSave) => void }) {
  const brand = gymBrand(g);
  const set = (b: Partial<GymBrand>) => onChange(setBrand(g, { ...brand, ...b }));
  const first = g.roster[0] && fighter(g.circuit, g.roster[0].id);
  const look: FaceLook = { ...(first?.look ?? STOCK_LOOK), brand };
  const keys = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as T[];
  return (
    <>
      <h3>Colours and logo</h3>
      <p className="muted screen-note">Your fighters wear these on fight night, with the logo on the front of their shorts, and your corner crew wear them too. Their gloves stay in their corner's colour.</p>
      <div className="look-studio brand-studio">
        <div className="look-stage">
          <FighterPreview look={look} height={180} />
          <PixelBadge brand={brand} scale={8} className="gym-badge" />
        </div>
        <div className="look-picker">
          <fieldset>
            <legend>Gym colour</legend>
            <div className="swatches">
              {keys(GYM_COLORS).map((k) => (
                <button key={k} type="button" className={`swatch ${brand.color === k ? "selected" : ""}`} style={{ "--swatch": GYM_COLORS[k] } as CSSProperties} aria-label={label(k)} aria-pressed={brand.color === k} title={label(k)} onClick={() => set({ color: k })} />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Trim and logo colour</legend>
            <div className="swatches">
              {keys(TRIM_COLORS).map((k) => (
                <button key={k} type="button" className={`swatch ${brand.trim === k ? "selected" : ""}`} style={{ "--swatch": TRIM_COLORS[k] } as CSSProperties} aria-label={label(k)} aria-pressed={brand.trim === k} title={label(k)} onClick={() => set({ trim: k })} />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Logo</legend>
            <div className="face-options">
              {keys(GYM_LOGOS).map((k) => (
                <button key={k} type="button" className={`face-option ${brand.logo === k ? "selected" : ""}`} aria-pressed={brand.logo === k} onClick={() => set({ logo: k })}>
                  <PixelBadge brand={{ ...brand, logo: k }} scale={6} />
                  <span>{label(k)}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Shorts</legend>
            <div className="face-options">
              {SHORTS_STYLES.map((k) => (
                <button key={k} type="button" className={`face-option ${brand.shorts === k ? "selected" : ""}`} aria-pressed={brand.shorts === k} onClick={() => set({ shorts: k })}>
                  <TorsoPreview look={{ ...look, brand: { ...brand, shorts: k } }} />
                  <span>{SHORTS_LABELS[k]}</span>
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      </div>
    </>
  );
}

/** Every bout your fighters have had for you. */
function History({ g }: { g: GymSave }) {
  const shown = g.history.slice(0, 60);
  return (
    <>
      <div className="screen-head"><h2>History</h2></div>
      {shown.length === 0 && <p className="muted screen-note">No fights yet.</p>}
      <table className="stats-table fight-history">
        <tbody>
          {shown.map((h, i) => (
            <tr key={i}>
              <td className={`result-${h.outcome}`}>{h.outcome === "win" ? "W" : h.outcome === "loss" ? "L" : "D"}</td>
              <td>{h.title && "🏆 "}{h.fighter} vs {h.opponent}<div className="muted record-detail">{leagueShort(h.level)} · {cardName(g.home, h.card, h.level)}</div></td>
              <td>{METHOD[h.method]}</td>
              <td>{money(h.cut)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
