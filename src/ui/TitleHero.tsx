import { kitLimbs } from "../sprites/body";
import { buildScale } from "../sprites/build";
import { randomLook } from "../sprites/face";
import type { FaceLook } from "../sprites/face";
import { CORNER_COLORS, Figure } from "./FighterFigure";
import { lookSprites } from "./PixelFace";
import { GUARD } from "./poses";

/** The fighters on the poster when there's no career fighter of yours to put in the blue corner. */
const BLUE: FaceLook = randomLook(20330611).look;
const RED: FaceLook = randomLook(777).look;

/** Heads in the dark stands behind the cage: a fixed scatter, so the poster looks the same every visit. */
const FANS = Array.from({ length: 70 }, (_, i) => {
  const row = i % 3;
  const x = -175 + ((i * 53) % 350);
  return { x, y: -62 + row * 9 + ((i * 7) % 4), r: 3.2 + row * 0.5, shade: ["#1d2028", "#23272f", "#2a2e37"][row] };
});

/** An octagon flattened onto the floor, `w` across. */
function octagon(w: number, tilt: number, dy = 0): string {
  return Array.from({ length: 8 }, (_, i) => {
    const a = (Math.PI / 8) * (2 * i + 1);
    return `${((Math.cos(a) * w) / 2).toFixed(1)},${((Math.sin(a) * w * tilt) / 2 + dy).toFixed(1)}`;
  }).join(" ");
}

/**
 * The title screen's poster: two fighters squaring off under the lights in an empty cage, the stands dark behind them.
 * Your own career fighter takes the blue corner once you have one.
 */
export function TitleHero({ look, version }: { look?: FaceLook | null; version: string }) {
  const blue = look ?? BLUE;
  const fighter = (l: FaceLook, corner: 0 | 1) => (
    <g transform={`translate(${corner === 0 ? -36 : 36} 4)`} className={`hero-fighter f${corner}`}>
      <ellipse className="hero-shadow" cx={0} cy={0} rx={20 * buildScale(l).x} ry={4.5} />
      <Figure sprites={lookSprites(l, CORNER_COLORS[corner], 0, false, "mma")} limbs={kitLimbs("mma")} rest={GUARD} facing={corner === 0 ? 1 : -1} lean={0} swings={[]} animKey={0} build={buildScale(l)} />
    </g>
  );
  return (
    <div className="title-hero">
      <svg className="hero-art" viewBox="-170 -96 340 122" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <defs>
          <radialGradient id="hero-light" cx="50%" cy="0%" r="85%">
            <stop offset="0" stopColor="#fff6dc" stopOpacity="0.32" />
            <stop offset="0.55" stopColor="#fff6dc" stopOpacity="0.06" />
            <stop offset="1" stopColor="#fff6dc" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hero-floor" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#4a505d" />
            <stop offset="1" stopColor="#262a32" />
          </radialGradient>
          <pattern id="hero-chain" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M 0 0 H 5 M 0 0 V 5" fill="none" stroke="#9aa3b2" strokeWidth="0.5" />
          </pattern>
        </defs>
        {FANS.map((f, i) => (
          <g key={i} className="hero-fan" style={{ animationDelay: `${-(i % 7) * 0.17}s` }}>
            <circle cx={f.x} cy={f.y} r={f.r} fill={f.shade} />
            <rect x={f.x - f.r * 1.4} y={f.y + f.r * 0.8} width={f.r * 2.8} height={f.r * 2} rx={f.r * 0.8} fill={f.shade} />
          </g>
        ))}
        {/* The back of the cage: chain-link between the posts, and the padded rail along the top */}
        <polygon points="-150,-8 -110,-44 110,-44 150,-8 150,8 -150,8" fill="url(#hero-chain)" opacity="0.55" />
        <polyline points="-150,-8 -110,-44 110,-44 150,-8" fill="none" stroke="#0e0f12" strokeWidth="3" />
        {[-150, -110, -36, 36, 110, 150].map((x) => (
          <rect key={x} x={x - 2} y={x === -150 || x === 150 ? -10 : -46} width={4} height={x === -150 || x === 150 ? 22 : 40} fill="#2c2f36" />
        ))}
        {/* The canvas */}
        <polygon points={octagon(330, 0.17, 6)} fill="#121418" />
        <polygon points={octagon(320, 0.16, 4)} fill="url(#hero-floor)" />
        <polygon points={octagon(120, 0.16, 4)} fill="none" stroke="#fff" strokeOpacity="0.08" strokeWidth="1.5" />
        <rect x={-170} y={-96} width={340} height={122} fill="url(#hero-light)" pointerEvents="none" />
        {fighter(blue, 0)}
        {fighter(RED, 1)}
      </svg>
      <div className="hero-logo">
        <span className="hero-kicker">King of the</span>
        <span className="hero-name">Hexagon</span>
        <span className="version-tag">{version}</span>
      </div>
    </div>
  );
}
