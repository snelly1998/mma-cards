import type { CSSProperties } from "react";
import { kitLimbs, type Kit } from "../sprites/body";
import { AVERAGE, buildScale, division, formatHeight, formatWeight, HEIGHT_RANGE, randomBuild, WEIGHT_RANGE } from "../sprites/build";
import { BODY_TATTOOS, HAIR, HAIR_COLORS, lookKit, randomLook, SHORTS_STYLES, SKIN_TONES, TATTOOS, TRIM_COLORS } from "../sprites/face";
import type { BodyTattoo, FaceLook, HairColor, HairStyle, ShortsStyle, SkinTone, Tattoo, TrimColor } from "../sprites/face";
import { CORNER_COLORS, Figure } from "./FighterFigure";
import { faceDataUrl, lookSprites, PixelFace } from "./PixelFace";
import { GUARD } from "./poses";

const SKIN_LABELS: Record<SkinTone, string> = { pale: "Pale", light: "Light", tan: "Tan", brown: "Brown", dark: "Dark" };
const HAIR_LABELS: Record<HairStyle, string> = { bald: "Bald", buzz: "Buzz cut", mohawk: "Mohawk", manBun: "Man bun", afro: "Afro", dreads: "Dreads" };
const HAIR_COLOR_LABELS: Record<HairColor, string> = { black: "Black", brown: "Brown", blonde: "Blonde", ginger: "Red", bleached: "Bleached", blue: "Blue" };
const TATTOO_LABELS: Record<Tattoo, string> = { none: "None", teardrop: "Teardrop", tribal: "Cheek tribal", neck: "Neck" };
const BODY_TATTOO_LABELS: Record<BodyTattoo, string> = { none: "None", chest: "Chest piece", sleeve: "Sleeves", tribal: "Shoulder tribal", ribs: "Rib script" };
const SHORTS_LABELS: Record<ShortsStyle, string> = { plain: "Plain", stripe: "Side stripe", band: "Banded", flames: "Flames" };
const TRIM_LABELS: Record<TrimColor, string> = { white: "White", black: "Black", gold: "Gold", lime: "Lime", pink: "Pink", silver: "Silver" };

const keys = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as T[];

/** A fresh random look and build, for the dice button. */
export function rollLook(): FaceLook {
  return { ...randomLook((Math.random() * 2 ** 32) >>> 0).look, ...randomBuild() };
}

/** The fighter standing in guard in the blue corner's kit, as they'll walk out. */
export function FighterPreview({ look, height = 150, kit = "mma" }: { look: FaceLook; height?: number; kit?: Kit }) {
  return (
    // Room for the tallest and widest builds, so the frame stays put and a bigger fighter fills more of it.
    <svg className="fighter-preview" viewBox="-40 -84 80 88" height={height} role="img" aria-label="Your fighter">
      <ellipse className="preview-shadow" cx={0} cy={0} rx={20 * buildScale(look).x} ry={5} />
      <Figure sprites={lookSprites(look, CORNER_COLORS[0], 0, false, kit)} limbs={kitLimbs(kit)} rest={GUARD} facing={1} lean={0} swings={[]} animKey={0} build={buildScale(look)} />
    </svg>
  );
}

/** Just the body, from the shoulders to the knees: for picking the shorts and body ink. */
function TorsoPreview({ look }: { look: FaceLook }) {
  return (
    <svg className="fighter-preview torso-preview" viewBox="-20 -37 40 30" height={44} aria-hidden="true">
      <Figure sprites={lookSprites(look, CORNER_COLORS[0])} limbs={kitLimbs()} rest={GUARD} facing={1} lean={0} swings={[]} animKey={0} />
    </svg>
  );
}

/** Pick height, weight, skin, hair, hair colour and a tattoo; hair and tattoo options show on your own face. */
export function LookPicker({ look, onChange }: { look: FaceLook; onChange: (look: FaceLook) => void }) {
  const set = (patch: Partial<FaceLook>) => onChange({ ...look, ...patch });
  // Picking any one of these pins the other two as they look now, so changing the build doesn't reshuffle them.
  const kit = lookKit(look);
  const height = look.height ?? AVERAGE.height;
  const weight = look.weight ?? AVERAGE.weight;
  return (
    <div className="look-picker">
      <fieldset>
        <legend>Build</legend>
        <label className="build-slider">
          <span>Height</span>
          <input type="range" min={HEIGHT_RANGE.min} max={HEIGHT_RANGE.max} step={1} value={height} onChange={(e) => set({ height: Number(e.target.value) })} />
          <output>{formatHeight(height)}</output>
        </label>
        <label className="build-slider">
          <span>Weight</span>
          <input type="range" min={WEIGHT_RANGE.min} max={WEIGHT_RANGE.max} step={1} value={weight} onChange={(e) => set({ weight: Number(e.target.value) })} />
          <output>{formatWeight(weight)}</output>
        </label>
        <span className="muted division">{division(weight)}</span>
      </fieldset>
      <fieldset>
        <legend>Skin</legend>
        <div className="swatches">
          {keys(SKIN_TONES).map((k) => (
            <button key={k} type="button" className={`swatch ${look.skin === k ? "selected" : ""}`} style={{ "--swatch": SKIN_TONES[k].S } as CSSProperties} aria-label={SKIN_LABELS[k]} aria-pressed={look.skin === k} title={SKIN_LABELS[k]} onClick={() => set({ skin: k })} />
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Hair</legend>
        <div className="face-options">
          {keys(HAIR).map((k) => (
            <button key={k} type="button" className={`face-option ${look.hair === k ? "selected" : ""}`} aria-pressed={look.hair === k} onClick={() => set({ hair: k })}>
              <PixelFace src={faceDataUrl({ ...look, hair: k })} scale={1.5} />
              <span>{HAIR_LABELS[k]}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {look.hair !== "bald" && (
        <fieldset>
          <legend>Hair colour</legend>
          <div className="swatches">
            {keys(HAIR_COLORS).map((k) => (
              <button key={k} type="button" className={`swatch ${look.hairColor === k ? "selected" : ""}`} style={{ "--swatch": HAIR_COLORS[k].H } as CSSProperties} aria-label={HAIR_COLOR_LABELS[k]} aria-pressed={look.hairColor === k} title={HAIR_COLOR_LABELS[k]} onClick={() => set({ hairColor: k })} />
            ))}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend>Tattoo</legend>
        <div className="face-options">
          {keys(TATTOOS).map((k) => (
            <button key={k} type="button" className={`face-option ${look.tattoo === k ? "selected" : ""}`} aria-pressed={look.tattoo === k} onClick={() => set({ tattoo: k })}>
              <PixelFace src={faceDataUrl({ ...look, tattoo: k })} scale={1.5} />
              <span>{TATTOO_LABELS[k]}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Body tattoo</legend>
        <div className="face-options">
          {BODY_TATTOOS.map((k) => (
            <button key={k} type="button" className={`face-option ${kit.bodyTattoo === k ? "selected" : ""}`} aria-pressed={kit.bodyTattoo === k} onClick={() => set({ ...kit, bodyTattoo: k })}>
              <TorsoPreview look={{ ...look, ...kit, bodyTattoo: k }} />
              <span>{BODY_TATTOO_LABELS[k]}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Shorts</legend>
        <div className="face-options">
          {SHORTS_STYLES.map((k) => (
            <button key={k} type="button" className={`face-option ${kit.shorts === k ? "selected" : ""}`} aria-pressed={kit.shorts === k} onClick={() => set({ ...kit, shorts: k })}>
              <TorsoPreview look={{ ...look, ...kit, shorts: k }} />
              <span>{SHORTS_LABELS[k]}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Trim colour</legend>
        <div className="swatches">
          {keys(TRIM_COLORS).map((k) => (
            <button key={k} type="button" className={`swatch ${kit.trim === k ? "selected" : ""}`} style={{ "--swatch": TRIM_COLORS[k] } as CSSProperties} aria-label={TRIM_LABELS[k]} aria-pressed={kit.trim === k} title={TRIM_LABELS[k]} onClick={() => set({ ...kit, trim: k })} />
          ))}
        </div>
      </fieldset>
      <button type="button" className="small" onClick={() => onChange(rollLook())}>🎲 Randomize</button>
    </div>
  );
}
