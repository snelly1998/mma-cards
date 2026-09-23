// The tutorial overlay: dims the screen except for the elements a tip points at (tagged `data-tut="…"`), floats a
// short tip beside them, and swallows clicks anywhere else so the player can only touch what the lesson wants.

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { Tip } from "./lessons";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A lit element: its box, plus its outline when it's a board hex (so the hole is hex-shaped). */
interface Spot extends Rect {
  poly?: string;
}

type Side = "below" | "above" | "right" | "left";

interface Props {
  tip: Tip;
  /** "Basics 3/9 · Guard and counter" */
  heading: string;
  /** Reading tips have Next (and Back); acting tips advance when the player clicks a lit element. */
  reading: boolean;
  page?: { index: number; count: number };
  nextLabel?: string;
  onNext?: () => void;
  onBack?: () => void;
  onSkip: () => void;
}

const PAD = 6;
const GAP = 12;
const MARGIN = 8;

const selectorFor = (spots: string[]) => spots.map((k) => `[data-tut="${k}"]`).join(",");

/** `**bold**` → <strong>. */
function rich(text: string): ReactNode {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>));
}

function box(el: Element): Rect {
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
}

/** A board hex's polygon in screen coordinates. */
function hexOutline(el: Element): string | undefined {
  const poly = el.querySelector("polygon");
  const m = poly?.getScreenCTM();
  if (!poly || !m) return undefined;
  return Array.from(poly.points)
    .map((p) => `${Math.round(m.a * p.x + m.c * p.y + m.e)},${Math.round(m.b * p.x + m.d * p.y + m.f)}`)
    .join(" ");
}

/**
 * Where the lit elements are on screen, plus the fighter tokens the bubble should keep clear of. Tracked every frame:
 * tokens slide, the log opens, the hand scrolls.
 */
function useSpots(selector: string): { spots: Spot[]; avoid: Rect[] } {
  const [found, setFound] = useState<{ spots: Spot[]; avoid: Rect[] }>({ spots: [], avoid: [] });
  useLayoutEffect(() => {
    let raf = 0;
    let prev = "";
    const tick = () => {
      const spots = (selector ? Array.from(document.querySelectorAll(selector)) : [])
        .map((el): Spot => ({ ...box(el), poly: el.getAttribute("data-tut")?.startsWith("hex-") ? hexOutline(el) : undefined }))
        .filter((r) => r.w > 0 && r.h > 0);
      const avoid = Array.from(document.querySelectorAll('[data-tut^="token-"]')).map(box);
      const key = JSON.stringify([spots, avoid]) + window.innerWidth + "x" + window.innerHeight;
      if (key !== prev) {
        prev = key;
        setFound({ spots, avoid });
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [selector]);
  return found;
}

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Put the bubble beside the lit elements — below, above, right or left, whichever covers the least of them and of the
 * fighters (you need to see Coach to aim at him). The pointer is drawn only if the bubble sits clear of the target.
 */
function place(spots: Spot[], avoid: Rect[], size: { w: number; h: number }, vw: number, vh: number): { left: number; top: number; side: Side; arrow: number | null } {
  if (!spots.length) return { left: (vw - size.w) / 2, top: (vh - size.h) / 2, side: "below", arrow: null };
  const l = Math.min(...spots.map((r) => r.x)) - PAD;
  const t = Math.min(...spots.map((r) => r.y)) - PAD;
  const r = Math.max(...spots.map((q) => q.x + q.w)) + PAD;
  const b = Math.max(...spots.map((q) => q.y + q.h)) + PAD;
  const target: Rect = { x: l, y: t, w: r - l, h: b - t };
  const cx = (l + r) / 2;
  const cy = (t + b) / 2;
  const fitX = (x: number) => clamp(x, MARGIN, vw - size.w - MARGIN);
  const fitY = (y: number) => clamp(y, MARGIN, vh - size.h - MARGIN);
  const options: { side: Side; left: number; top: number; far?: number }[] = [
    { side: "below", left: fitX(cx - size.w / 2), top: fitY(b + GAP) },
    { side: "above", left: fitX(cx - size.w / 2), top: fitY(t - GAP - size.h) },
    { side: "right", left: fitX(r + GAP), top: fitY(cy - size.h / 2) },
    { side: "left", left: fitX(l - GAP - size.w), top: fitY(cy - size.h / 2) },
  ];
  // On a narrow screen every spot beside the target can land on a fighter: also try docking at the screen's edges.
  const docked = [
    { side: "below" as const, left: fitX(cx - size.w / 2), top: fitY(vh - size.h - MARGIN) },
    { side: "above" as const, left: fitX(cx - size.w / 2), top: fitY(MARGIN) },
  ];
  for (const d of docked) options.push({ ...d, far: Math.abs(d.side === "below" ? d.top - (b + GAP) : t - GAP - size.h - d.top) });
  const cost = (o: { left: number; top: number; far?: number }) => {
    const me: Rect = { x: o.left, y: o.top, w: size.w, h: size.h };
    // Covering the target is far worse than covering a token; drifting away from the target costs a little. Coverage
    // counts as a share of each element, so a fighter squeezed small on a short phone still counts in full.
    const covered = (a: Rect) => (a.w * a.h ? overlap(me, a) / (a.w * a.h) : 0);
    return covered(target) * 8000 + avoid.reduce((sum, a) => sum + covered(a) * 3000, 0) + (o.far ?? 0) * 2;
  };
  const best = options.reduce((a, o) => (cost(o) < cost(a) ? o : a));
  const me: Rect = { x: best.left, y: best.top, w: size.w, h: size.h };
  const vertical = best.side === "below" || best.side === "above";
  const arrow = overlap(me, target) ? null : vertical ? clamp(cx - best.left, 16, size.w - 16) : clamp(cy - best.top, 16, size.h - 16);
  return { ...best, arrow };
}

export function Spotlight({ tip, heading, reading, page, nextLabel = "Next", onNext, onBack, onSkip }: Props) {
  const selector = selectorFor(tip.spots);
  const { spots: rects, avoid } = useSpots(selector);
  const bubble = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 300, h: 120 });
  // No sliding until the bubble has been measured and placed: its first guess would glide across the board.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => setSettled(true))));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Only the bubble, and (when acting) the lit elements, take clicks.
  useEffect(() => {
    const block = (e: Event) => {
      const el = e.target as Element | null;
      if (el?.closest?.(".spotlight-bubble")) return;
      if (!reading && selector && el?.closest?.(selector)) return;
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener("click", block, true);
    return () => window.removeEventListener("click", block, true);
  }, [selector, reading]);

  // Bring the first lit element into view (the phone hand scrolls).
  useEffect(() => {
    if (selector) document.querySelector(selector)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selector]);

  useLayoutEffect(() => {
    const el = bubble.current;
    if (el && (el.offsetWidth !== size.w || el.offsetHeight !== size.h)) setSize({ w: el.offsetWidth, h: el.offsetHeight });
  });

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pos = place(rects, avoid, size, vw, vh);
  const vertical = pos.side === "below" || pos.side === "above";

  return (
    <div className="spotlight">
      <svg className="spotlight-mask" width={vw} height={vh}>
        <defs>
          <mask id="spotlight-holes">
            <rect width={vw} height={vh} fill="white" />
            {rects.map((r, i) => (r.poly ? <polygon key={i} points={r.poly} fill="black" /> : <rect key={i} x={r.x - PAD} y={r.y - PAD} width={r.w + PAD * 2} height={r.h + PAD * 2} rx={8} fill="black" />))}
          </mask>
        </defs>
        <rect width={vw} height={vh} className="spotlight-dim" mask="url(#spotlight-holes)" />
        {rects.map((r, i) => {
          const cls = `spotlight-ring ${reading ? "" : "live"}`;
          return r.poly ? <polygon key={i} points={r.poly} className={cls} /> : <rect key={i} x={r.x - PAD} y={r.y - PAD} width={r.w + PAD * 2} height={r.h + PAD * 2} rx={8} className={cls} />;
        })}
      </svg>
      <div ref={bubble} className={`spotlight-bubble ${pos.side} ${settled ? "settled" : ""}`} style={{ left: pos.left, top: pos.top }} role="dialog" aria-live="polite">
        {pos.arrow !== null && <span className="spotlight-arrow" style={vertical ? { left: pos.arrow } : { top: pos.arrow }} />}
        <div className="sb-head">
          <span className="sb-title">{heading}</span>
          <button className="sb-skip" onClick={onSkip}>Skip tutorial</button>
        </div>
        <p>{rich(tip.text)}</p>
        {reading && (
          <div className="sb-foot">
            {page && page.count > 1 && (
              <span className="sb-dots">
                {Array.from({ length: page.count }, (_, i) => <span key={i} className={i === page.index ? "on" : ""} />)}
              </span>
            )}
            {onBack && <button className="small" onClick={onBack}>Back</button>}
            <button className="primary" onClick={onNext} autoFocus>{nextLabel}</button>
          </div>
        )}
      </div>
    </div>
  );
}
