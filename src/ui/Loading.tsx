// Loading screens: a spinning hexagon over the whole screen while something gets ready underneath it.

import { useEffect, useState } from "react";

/** Shortest time a loading screen stays up, so it reads as a beat rather than a flicker. */
const MIN_SHOW_MS = 600;
/** How long it takes to fade away once whatever it covers is ready. */
const FADE_MS = 300;

/** Covers the screen while `done` is false, then fades out and unmounts. */
export function LoadingScreen({ done, label, detail }: { done: boolean; label: string; detail?: string }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!done) return setGone(false);
    const t = window.setTimeout(() => setGone(true), FADE_MS);
    return () => clearTimeout(t);
  }, [done]);
  if (gone) return null;
  return (
    <div className={`loading-screen ${done ? "done" : ""}`} role="status" aria-live="polite" aria-busy={!done}>
      <Spinner />
      <strong>{label}</strong>
      {detail && <span className="muted">{detail}</span>}
    </div>
  );
}

/** The spinning hexagon on its own, for inline waits. */
export function Spinner({ small }: { small?: boolean }) {
  return (
    <svg className={`spinner ${small ? "small" : ""}`} viewBox="-12 -12 24 24" aria-hidden="true">
      <polygon points="10,0 5,8.66 -5,8.66 -10,0 -5,-8.66 5,-8.66" />
    </svg>
  );
}

/**
 * True once the screen it's called from has had time to come up: fonts loaded, its first frames painted (the arena's
 * canvases are painted as it mounts), and at least MIN_SHOW_MS gone by.
 */
export function useScreenReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    const fonts = document.fonts?.ready ?? Promise.resolve();
    const minimum = new Promise((r) => setTimeout(r, MIN_SHOW_MS));
    // Two frames: the first paints what mounted, the second shows the browser has caught its breath after it.
    const painted = new Promise((r) => (raf = requestAnimationFrame(() => (raf = requestAnimationFrame(r)))));
    Promise.all([fonts, minimum, painted]).then(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, []);
  return ready;
}
