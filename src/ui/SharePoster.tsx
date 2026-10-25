// The share card: a pixel fight poster of your fighter, arms up with the belt on, their record and every belt they've
// won, to save or send after a big win (or any time, from your Profile). It's drawn as an SVG, the same sprites as the
// cage, then painted onto a canvas at 1080 × 1440 for a PNG that phones and group chats take.

import { useEffect, useRef, useState } from "react";
import bebasUrl from "@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2?url";
import silkscreenUrl from "@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff2?url";
import { winStreak } from "../career/achievements";
import { LEVELS, PLAYER, champion, monthLabel, monthOf, rankLabel, rankOf } from "../career/circuit";
import type { Level } from "../career/circuit";
import { nicknameOf } from "../career/nicknames";
import { leagueName, leagueShort } from "../career/places";
import { BOSSES, sportLabel } from "../career/sport";
import { activeSport, heldBelts, playerRecords, recordLine, weightOf } from "../career/store";
import type { Career, FightRecord, Method } from "../career/store";
import { FEET, kitLimbs } from "../sprites/body";
import type { Kit } from "../sprites/body";
import { WEIGHT_CLASSES, buildScale } from "../sprites/build";
import { emblemGrid } from "../sprites/logos";
import { formatClock } from "../engine/stats";
import { capeUrl } from "./Flag";
import { leagueLogo, sportLogo } from "./floorLogo";
import { ARMS_UP } from "./fightNight";
import { CORNER_COLORS, Figure, SPRITE_PX } from "./FighterFigure";
import { gridDataUrl, lookSprites } from "./PixelFace";

/** The poster's size in its own units, and how many output pixels each is in the PNG. */
const W = 360;
const H = 480;
const OUT = 3;

const GOLD = "#e8b83a";
const RED = "#c8302a";
const INK = "#0b0c10";

/** A belt (or a gold medal) on the poster's shelf; `held` ones are still yours. */
export interface PosterBelt {
  label: string;
  held: boolean;
  medal?: boolean;
}

/** Everything the poster says: worked out from the career, then drawn by `PosterArt`. */
export interface Poster {
  name: string;
  nickname: string | null;
  career: Career;
  kit: Kit;
  /** The league (or sport) up top, and its logo. */
  league: string;
  logo?: { url: string; w: number; h: number };
  /** The big claim on the red banner, and the line under it (who you beat, how and when). */
  banner: string;
  sub: string | null;
  record: string;
  recordLabel: string;
  extra: string;
  belts: PosterBelt[];
  /** Wearing a belt round the waist. */
  champ: boolean;
  date: string;
}

const SHORT_CLASS = ["Fly", "Bantam", "Feather", "Light", "Welter", "Middle", "Lt heavy", "Heavy"];
const FINISH: Record<Method, string> = { KO: "KO/TKO", submission: "Submission", pin: "Pin", decision: "Decision", towel: "Towel" };
const WINS_BY: Partial<Record<Method, string>> = { KO: "Wins by knockout", submission: "Wins by submission", pin: "Wins by pin", decision: "Wins by decision" };

/** A win worth a poster: a title, a finish, a legend beaten, or a tournament final. */
export function bigWin(h: FightRecord | undefined): boolean {
  if (!h || h.outcome !== "win") return false;
  return h.title || h.method === "KO" || h.method === "submission" || h.method === "pin" || (h.worlds ?? h.event ?? "").includes("Final");
}

function className(c: Career, h?: FightRecord): number {
  return h?.weightClass ?? weightOf(c).current;
}

/** "UHC Lightweight champion". */
function champLine(level: Level, weightClass: number): string {
  return `${leagueShort(level)} ${WEIGHT_CLASSES[weightClass].label} champion`;
}

/** Every belt and gold medal you've won, the biggest league first; the ones you still hold marked. */
export function posterBelts(c: Career): PosterBelt[] {
  const held = new Set(activeSport(c) ? [] : heldBelts(c).map((k) => `${c.circuit.level}/${k}`));
  const won = new Map<string, { level: Level; k: number }>();
  for (const h of c.history) {
    if (h.outcome !== "win" || !h.title || h.sport || h.worlds || h.event) continue;
    const level = h.level ?? "amateur";
    won.set(`${level}/${className(c, h)}`, { level, k: className(c, h) });
  }
  // A belt held without a title win on the record (a vacant one handed over) still counts.
  for (const key of held) if (!won.has(key)) won.set(key, { level: c.circuit.level, k: Number(key.split("/")[1]) });
  const belts: PosterBelt[] = [...won.entries()]
    .sort(([, a], [, b]) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level) || b.k - a.k)
    .map(([key, { level, k }]) => ({ label: `${leagueShort(level)} ${SHORT_CLASS[k]}`, held: held.has(key) }));
  if (c.sport?.belt) belts.unshift({ label: `${sportLabel(c.sport.sport)} ${BOSSES[c.sport.sport].prize.replace("superfight ", "")}`, held: true, medal: c.sport.sport === "wrestling" });
  for (const r of c.worldsResults ?? []) if (r.finish === 4) belts.push({ label: `Worlds ${r.year}`, held: true, medal: true });
  for (const r of c.abcd?.results ?? []) if (r.won === 4) belts.push({ label: `ABCD ${r.year}`, held: true, medal: true });
  return belts;
}

function defeated(h: FightRecord, when?: { round?: number; seconds?: number }): string {
  const time = when?.round ? ` · R${when.round} ${formatClock(when.seconds ?? 0)}` : "";
  return `Def. ${h.opponent} · ${FINISH[h.method]}${time}`;
}

/**
 * The poster for a career: after a fight (`fresh`), the fight just won headlines it; from the Profile, the belt you
 * hold or where you're ranked, with your last win under it.
 */
export function posterOf(c: Career, fresh = false, when?: { round?: number; seconds?: number }): Poster {
  const sport = activeSport(c);
  const h = fresh ? c.history[0] : undefined;
  const level = h?.level ?? c.circuit.level;
  const { amateur, pro } = playerRecords(c);
  const finishes = c.history.filter((f) => f.outcome === "win" && f.method !== "decision").length;
  const streak = sport?.streak ?? winStreak(c);
  const record = sport ? recordLine({ ...sport, lastCard: 0 }) : recordLine(pro ?? amateur);
  const champNow = !sport && heldBelts(c).includes(weightOf(c).current) && champion(c.circuit) === PLAYER;
  let banner: string;
  let sub: string | null = null;
  if (h && h.outcome === "win") {
    const final = (h.worlds ?? h.event ?? "").includes("Final");
    banner = h.worlds ? (final ? "World champion" : `Worlds · ${h.worlds}`)
      : h.event ? (final ? h.event.replace(/ · Final$/, " champion") : h.event)
      : h.sport && h.title ? `Wins the ${BOSSES[h.sport].prize}`
      : h.title ? champLine(level, className(c, h))
      : WINS_BY[h.method] ?? "Wins";
    sub = defeated(h, when);
  } else {
    banner = sport ? `${sportLabel(sport.sport)} · ${streak} win streak`
      : champNow ? champLine(c.circuit.level, weightOf(c).current)
      : `${rankLabel(rankOf(c.circuit, PLAYER))} · ${leagueShort(c.circuit.level)} ${WEIGHT_CLASSES[weightOf(c).current].label}`;
    const last = c.history.find((f) => f.outcome === "win");
    sub = last ? `Last win: ${defeated(last).replace(/^Def\./, "def.")}` : null;
  }
  const logo = sport ? sportLogo(sport.sport, { home: c.home }) : leagueLogo(c.home, level);
  return {
    name: c.name,
    nickname: nicknameOf(c),
    career: c,
    kit: sport?.sport ?? "mma",
    league: sport ? sportLabel(sport.sport) : leagueName(c.home, level),
    logo: logo.art,
    banner,
    sub,
    record,
    recordLabel: sport ? `${sportLabel(sport.sport)} record` : pro ? "Pro record" : "Amateur record",
    extra: [pro && !sport ? `Amateur ${recordLine(amateur)}` : "", `${finishes} finish${finishes === 1 ? "" : "es"}`, streak > 1 ? `${streak} straight` : ""].filter(Boolean).join(" · "),
    belts: posterBelts(c),
    champ: champNow || (!!h && h.outcome === "win" && h.title) || !!sport?.belt,
    date: monthLabel(h?.month ?? monthOf(c.circuit, c.circuit.held)),
  };
}

/** A font size that fits `text` in `width`, given roughly how wide a character is (in ems) in that font. */
function fit(text: string, max: number, width: number, em: number): number {
  return Math.min(max, width / Math.max(1, text.length * em));
}

const beltUrl = () => gridDataUrl("emblem/belt", () => emblemGrid("belt"));
const medalUrl = () => gridDataUrl("emblem/medal", () => emblemGrid("medal"));

/** The poster itself, as an SVG `W` × `H`. */
export function PosterArt({ poster, svgRef }: { poster: Poster; svgRef?: React.Ref<SVGSVGElement> }) {
  const { career: c } = poster;
  const look = c.look;
  const build = buildScale(look);
  const cape = c.home ? capeUrl(c.home.country) : null;
  const sprites = lookSprites(look, CORNER_COLORS[0], 0, false, poster.kit);
  const nameSize = fit(poster.name.toUpperCase(), 58, 320, 0.42);
  const bannerSize = fit(poster.banner.toUpperCase(), 22, 300, 0.42);
  const subSize = fit(poster.sub?.toUpperCase() ?? "", 8, 320, 0.78);
  const extraSize = fit(poster.extra.toUpperCase(), 7, 320, 0.78);
  // Four fit across: past that, the last chip counts the rest.
  const shown: (PosterBelt & { more?: boolean })[] = poster.belts.length <= 4 ? poster.belts : [...poster.belts.slice(0, 3), { label: `+${poster.belts.length - 3} more`, held: true, more: true }];
  const chipW = 78;
  const chipsX = W / 2 - (shown.length * chipW + (shown.length - 1) * 6) / 2;
  const logoH = poster.logo ? Math.min(26, (60 / poster.logo.w) * poster.logo.h) : 0;
  const logoW = poster.logo ? (logoH / poster.logo.h) * poster.logo.w : 0;
  // The fighter stands on the floor here, this big.
  const floorY = 248;
  const scale = 2.3;
  // The belt round the waist: rows 33 to 47 of the body sprite, stretched with the build like the torso.
  const beltY = (33 - FEET.y) * build.y;
  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="poster-art">
      <defs>
        <radialGradient id="poster-light" cx="50%" cy="8%" r="75%">
          <stop offset="0" stopColor="#fff2c8" stopOpacity="0.38" />
          <stop offset="0.5" stopColor="#fff2c8" stopOpacity="0.08" />
          <stop offset="1" stopColor="#fff2c8" stopOpacity="0" />
        </radialGradient>
        <pattern id="poster-chain" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M 0 0 H 8 M 0 0 V 8" fill="none" stroke="#9aa3b2" strokeWidth="0.6" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="#121419" />
      {/* The cage behind them, the canvas under them, and the light coming down */}
      <rect x={0} y={70} width={W} height={floorY - 70} fill="url(#poster-chain)" opacity="0.18" />
      <rect x={0} y={68} width={W} height={4} fill="#2c2f36" />
      <ellipse cx={W / 2} cy={floorY + 6} rx={170} ry={26} fill="#2b2f38" />
      <ellipse cx={W / 2} cy={floorY + 6} rx={120} ry={17} fill="#353a45" />
      <rect width={W} height={H} fill="url(#poster-light)" />
      {/* The frame: gold, pixel-cornered */}
      <rect x={6} y={6} width={W - 12} height={H - 12} fill="none" stroke={GOLD} strokeWidth={4} />
      <rect x={11} y={11} width={W - 22} height={H - 22} fill="none" stroke="#5a4510" strokeWidth={1} />
      {[[4, 4], [W - 12, 4], [4, H - 12], [W - 12, H - 12]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={8} height={8} fill={GOLD} stroke={INK} strokeWidth={1} />
      ))}
      {/* The league up top */}
      {poster.logo && <image href={poster.logo.url} x={W / 2 - logoW / 2} y={20} width={logoW} height={logoH} />}
      <text x={W / 2} y={20 + logoH + 13} className="pp-pixel" fontSize={fit(poster.league.toUpperCase(), 9, 300, 0.78)} fill="#d6d9df" textAnchor="middle">{poster.league.toUpperCase()}</text>
      {/* The fighter: arms up, flag on their back, and the belt on if they've got one */}
      <ellipse cx={W / 2} cy={floorY + 2} rx={22 * build.x * scale} ry={5 * scale} fill="#000" opacity="0.35" />
      <g transform={`translate(${W / 2} ${floorY}) scale(${scale})`}>
        <Figure sprites={sprites} limbs={kitLimbs(poster.kit)} rest={ARMS_UP} facing={1} lean={0} swings={[]} animKey={0} build={build} cape={cape} />
        {poster.champ && (
          <g transform={`scale(${SPRITE_PX})`}>
            <image href={beltUrl()} x={-18 * build.x} y={beltY} width={36 * build.x} height={14} />
          </g>
        )}
      </g>
      {/* Who they are */}
      {poster.nickname && <text x={W / 2} y={278} className="pp-pixel" fontSize={fit(`“${poster.nickname}”`, 11, 300, 0.78)} fill={GOLD} textAnchor="middle">“{poster.nickname.toUpperCase()}”</text>}
      <text x={W / 2} y={278 + (poster.nickname ? 6 : -6) + nameSize * 0.82} className="pp-display" fontSize={nameSize} fill="#fff" textAnchor="middle" stroke={INK} strokeWidth={4} paintOrder="stroke">{poster.name.toUpperCase()}</text>
      {/* The banner */}
      <g transform={`translate(0 ${338})`}>
        <path d={`M 22 0 H ${W - 22} L ${W - 14} 13 L ${W - 22} 26 H 22 L 14 13 Z`} fill={RED} stroke={INK} strokeWidth={2} />
        <text x={W / 2} y={13 + bannerSize * 0.36} className="pp-display" fontSize={bannerSize} fill="#fff" textAnchor="middle">{poster.banner.toUpperCase()}</text>
      </g>
      {poster.sub && <text x={W / 2} y={378} className="pp-pixel" fontSize={subSize} fill="#c9ccd3" textAnchor="middle">{poster.sub.toUpperCase()}</text>}
      {/* The record */}
      <text x={W / 2} y={393} className="pp-pixel" fontSize={6} fill="#8b8f98" textAnchor="middle">{poster.recordLabel.toUpperCase()}</text>
      <text x={W / 2} y={421} className="pp-display" fontSize={32} fill={GOLD} textAnchor="middle" stroke={INK} strokeWidth={3} paintOrder="stroke">{poster.record}</text>
      <text x={W / 2} y={431} className="pp-pixel" fontSize={extraSize} fill="#c9ccd3" textAnchor="middle">{poster.extra.toUpperCase()}</text>
      {/* Every belt they've won */}
      {shown.map((b, i) => (
        <g key={b.label} transform={`translate(${chipsX + i * (chipW + 6)} 438)`} opacity={b.held ? 1 : 0.6}>
          <rect width={chipW} height={14} fill="#1c1f26" stroke={b.held ? GOLD : "#4a4f5a"} strokeWidth={1} />
          {!b.more && <image href={b.medal ? medalUrl() : beltUrl()} x={3} y={b.medal ? 1.5 : 3} width={b.medal ? 11 : 20} height={b.medal ? 11 : 8} />}
          <text x={b.more ? 8 : b.medal ? 17 : 26} y={9.5} className="pp-pixel" fontSize={fit(b.label.toUpperCase(), 6, chipW - 30, 0.78)} fill="#e8e8ea">{b.label.toUpperCase()}</text>
        </g>
      ))}
      {/* The sign-off */}
      <text x={20} y={H - 14} className="pp-pixel" fontSize={5} fill="#6b7079">KING OF THE HEXAGON · GAME.BIGREDDEV.CA</text>
      <text x={W - 20} y={H - 14} className="pp-pixel" fontSize={5} fill="#6b7079" textAnchor="end">{poster.date.toUpperCase()}</text>
    </svg>
  );
}

/** The rules the poster needs from the stylesheet (the fonts, crisp pixels, the limbs' joints), carried inside it. */
async function posterStyle(): Promise<string> {
  const inline = async (url: string) => {
    const blob = await (await fetch(url)).blob();
    return new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsDataURL(blob);
    });
  };
  const [bebas, silk] = await Promise.all([inline(bebasUrl), inline(silkscreenUrl)]);
  return `
    @font-face { font-family: "PP Bebas"; src: url(${bebas}) format("woff2"); }
    @font-face { font-family: "PP Silk"; src: url(${silk}) format("woff2"); }
    .pp-display { font-family: "PP Bebas", "Bebas Neue", Impact, sans-serif; letter-spacing: 0.04em; }
    .pp-pixel { font-family: "PP Silk", "Silkscreen", monospace; }
    image { image-rendering: pixelated; }
    .limb { transform: rotate(var(--rest)) scaleY(var(--fold, 1)); transform-box: view-box; transform-origin: 0 0; }
    .lean, .lunge, .turn, .about { transform-box: view-box; transform-origin: 0 0; }
  `;
}

/** The poster as a PNG, `W * OUT` × `H * OUT`. */
export async function posterPng(svg: SVGSVGElement): Promise<Blob> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("width", String(W * OUT));
  clone.setAttribute("height", String(H * OUT));
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = await posterStyle();
  clone.insertBefore(style, clone.firstChild);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
  await img.decode();
  // Some browsers lay the fonts out a frame late: give them one before painting.
  await new Promise((r) => requestAnimationFrame(() => r(null)));
  const canvas = document.createElement("canvas");
  canvas.width = W * OUT;
  canvas.height = H * OUT;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No PNG"))), "image/png"));
}

function fileName(poster: Poster): string {
  return `${poster.name.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "fighter"}-poster.png`;
}

/** The share card, in a modal: the poster, and buttons to save it or send it on. */
export function ShareCard({ poster, onClose }: { poster: Poster; onClose: () => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [png, setPng] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let url: string | null = null;
    let live = true;
    document.fonts.ready
      .then(() => posterPng(svgRef.current!))
      .then((blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setPng({ blob, url });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [poster]);
  const file = png && new File([png.blob], fileName(poster), { type: "image/png" });
  const canShare = !!file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  const share = () => {
    if (!file) return;
    navigator.share({ files: [file], title: `${poster.name}: ${poster.banner}`, text: `${poster.name} · ${poster.record} · ${poster.banner}. King of the Hexagon, game.bigreddev.ca` }).catch(() => {});
  };
  const save = () => {
    if (!png) return;
    const a = document.createElement("a");
    a.href = png.url;
    a.download = fileName(poster);
    a.click();
  };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal share-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Share card</h2>
          <button className="small" onClick={onClose}>Close</button>
        </div>
        <div className="modal-body share-body">
          {/* Drawn here out of sight, and shown as the PNG it makes, so what you see is what you send. */}
          <div className="poster-source" aria-hidden="true"><PosterArt poster={poster} svgRef={svgRef} /></div>
          {png ? <img className="poster-png" src={png.url} alt={`${poster.name}'s poster: ${poster.banner}, ${poster.record}`} /> : failed ? <PosterArt poster={poster} /> : <div className="poster-png poster-wait muted">Printing the poster…</div>}
          <div className="result-actions share-actions">
            {canShare && <button className="primary" onClick={share}>Share</button>}
            {png && <button className={canShare ? "small" : "primary"} onClick={save}>Save image</button>}
          </div>
          {failed && <p className="muted screen-note">This browser couldn't turn the poster into an image. A screenshot works just as well.</p>}
        </div>
      </div>
    </div>
  );
}
