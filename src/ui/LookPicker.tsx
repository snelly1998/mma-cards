import type { CSSProperties } from "react";
import { LIMBS } from "../sprites/body";
import { AVERAGE, buildScale, division, formatHeight, formatWeight, HEIGHT_RANGE, randomBuild, WEIGHT_RANGE } from "../sprites/build";
import { HAIR, HAIR_COLORS, randomLook, SKIN_TONES, TATTOOS } from "../sprites/face";
import type { FaceLook, HairColor, HairStyle, SkinTone, Tattoo } from "../sprites/face";
import { CORNER_COLORS, Figure } from "./FighterFigure";
import { faceDataUrl, lookSprites, PixelFace } from "./PixelFace";
import { GUARD } from "./poses";

const SKIN_LABELS: Record<SkinTone, string> = { pale: "Pale", light: "Light", tan: "Tan", brown: "Brown", dark: "Dark" };
const HAIR_LABELS: Record<HairStyle, string> = { bald: "Bald", buzz: "Buzz cut", mohawk: "Mohawk", manBun: "Man bun", afro: "Afro", dreads: "Dreads" };
const HAIR_COLOR_LABELS: Record<HairColor, string> = { black: "Black", brown: "Brown", blonde: "Blonde", ginger: "Red", bleached: "Bleached", blue: "Blue" };
const TATTOO_LABELS: Record<Tattoo, string> = { none: "None", teardrop: "Teardrop", tribal: "Cheek tribal", neck: "Neck" };

const keys = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as T[];

/** A fresh random look and build, for the dice button. */
export function rollLook(): FaceLook {
  return { ...randomLook((Math.random() * 2 ** 32) >>> 0).look, ...randomBuild() };
}

/** The fighter standing in guard in the blue corner's kit, as they'll walk out. */
export function FighterPreview({ look, height = 150 }: { look: FaceLook; height?: number }) {
  return (
    // Room for the tallest and widest builds, so the frame stays put and a bigger fighter fills more of it.
    <svg className="fighter-preview" viewBox="-40 -84 80 88" height={height} role="img" aria-label="Your fighter">
      <ellipse className="preview-shadow" cx={0} cy={0} rx={20 * buildScale(look).x} ry={5} />
      <Figure sprites={lookSprites(look, CORNER_COLORS[0])} limbs={LIMBS} rest={GUARD} facing={1} lean={0} swings={[]} animKey={0} build={buildScale(look)} />
    </svg>
  );
}

/** Pick height, weight, skin, hair, hair colour and a tattoo; hair and tattoo options show on your own face. */
export function LookPicker({ look, onChange }: { look: FaceLook; onChange: (look: FaceLook) => void }) {
  const set = (patch: Partial<FaceLook>) => onChange({ ...look, ...patch });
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
      <button type="button" className="small" onClick={() => onChange(rollLook())}>🎲 Randomize</button>
    </div>
  );
}
