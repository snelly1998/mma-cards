import type { GameEvent, GameState } from "../engine";
import { ATTACK_GAP_MS, MOVE_MS } from "./Board";
import { boothFor } from "./commentary";
import type { Call } from "./commentary";
import { PixelFace, faceDataUrl } from "./PixelFace";

/** How long after the first line the second one comes in, and how long the last one stays up. */
const REPLY_MS = 1500;
const HOLD_MS = 3800;

/**
 * The broadcast's lower third: the two commentators calling the turn's big moment once the replay has shown it, one line
 * each, then gone. Remounts per turn via `runKey`, which restarts the animations.
 */
export function Booth({ state, events, calls, runKey }: { state: GameState; events: GameEvent[]; calls: Call[]; runKey: number }) {
  const booth = boothFor(state);
  // After the replay's strikes have played out, like the referee's shout.
  const attacks = events.filter((e) => e.type === "attackLanded" || e.type === "attackBlocked" || e.type === "attackParried" || e.type === "attackWhiff" || e.type === "attackCancelled").length;
  const at = MOVE_MS + attacks * ATTACK_GAP_MS + 250;
  return (
    // The lines come in one after the other, and go together once the last has been up a while.
    <div key={runKey} className="booth" aria-live="polite" style={{ animationDelay: `${at}ms`, animationDuration: `${(calls.length - 1) * REPLY_MS + HOLD_MS}ms` }}>
      {calls.map((c, i) => (
        <div key={i} className={`booth-line who${c.who}`} style={{ animationDelay: `${at + i * REPLY_MS}ms` }}>
          <PixelFace src={faceDataUrl(booth[c.who].look)} scale={1} className="booth-face" />
          <div className="booth-text">
            <span className="booth-name">{booth[c.who].name}</span>
            <span>{c.text}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
