import { useState, type CSSProperties, type ReactNode } from "react";
import { kitLimbs, type Kit } from "../sprites/body";
import { AVERAGE, buildScale, division, formatHeight, formatWeight, HEIGHT_RANGE, randomBuild, WEIGHT_RANGE } from "../sprites/build";
import { BODY_TATTOOS, FACIAL_HAIR, HAIR, HAIR_COLORS, lookKit, lookWalkout, randomLook, SCARS, SHORTS_STYLES, SKIN_TONES, TATTOOS, TRIM_COLORS, WALK_POSES, WALKOUT_GEAR } from "../sprites/face";
import type { BodyTattoo, FaceLook, FacialHair, HairColor, HairStyle, Scar, ShortsStyle, SkinTone, Tattoo, TrimColor, WalkoutGear, WalkPose } from "../sprites/face";
import { CORNER_COLORS, Figure } from "./FighterFigure";
import { faceDataUrl, lookSprites, PixelFace } from "./PixelFace";
import { GUARD, WALK_POSE_POSES } from "./poses";

const SKIN_LABELS: Record<SkinTone, string> = { pale: "Pale", light: "Light", olive: "Olive", tan: "Tan", brown: "Brown", dark: "Dark", deep: "Deep" };
const HAIR_LABELS: Record<HairStyle, string> = { bald: "Bald", buzz: "Buzz cut", mohawk: "Mohawk", manBun: "Man bun", afro: "Afro", dreads: "Dreads", flatTop: "Flat top", cornrows: "Cornrows", spiky: "Spiky", long: "Long" };
const HAIR_COLOR_LABELS: Record<HairColor, string> = { black: "Black", brown: "Brown", blonde: "Blonde", ginger: "Red", bleached: "Bleached", blue: "Blue", grey: "Grey", pink: "Pink", green: "Green" };
const FACIAL_HAIR_LABELS: Record<FacialHair, string> = { none: "Clean-shaven", stubble: "Stubble", moustache: "Moustache", goatee: "Goatee", handlebar: "Handlebar", beard: "Full beard" };
const SCAR_LABELS: Record<Scar, string> = { none: "None", brow: "Split brow", cheek: "Cheek scar", ears: "Cauliflower ears" };
const TATTOO_LABELS: Record<Tattoo, string> = { none: "None", teardrop: "Teardrop", tribal: "Cheek tribal", neck: "Neck" };
const BODY_TATTOO_LABELS: Record<BodyTattoo, string> = { none: "None", chest: "Chest piece", sleeve: "Sleeves", tribal: "Shoulder tribal", ribs: "Rib script" };
const SHORTS_LABELS: Record<ShortsStyle, string> = { plain: "Plain", stripe: "Side stripe", band: "Banded", flames: "Flames" };
const GEAR_LABELS: Record<WalkoutGear, string> = { none: "Just the kit", tee: "Team tee", hoodie: "Hoodie", robe: "Robe" };
const WALK_POSE_LABELS: Record<WalkPose, string> = { guard: "Hands up", relaxed: "Relaxed", armsUp: "Arms up", point: "Point up", flex: "Flex" };
const KIT_LABELS: Record<Kit, string> = { mma: "MMA", boxing: "Boxing", wrestling: "Wrestling", bjj: "BJJ" };
const TRIM_LABELS: Record<TrimColor, string> = { white: "White", black: "Black", gold: "Gold", lime: "Lime", pink: "Pink", silver: "Silver" };

const keys = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as T[];

/** A fresh random look and build, for the dice button. */
export function rollLook(): FaceLook {
  return { ...randomLook((Math.random() * 2 ** 32) >>> 0).look, ...randomBuild() };
}

/** The fighter in the blue corner's kit: in guard, or (`walkout`) in their walkout gear and pose. */
export function FighterPreview({ look, height = 150, kit = "mma", walkout = false }: { look: FaceLook; height?: number; kit?: Kit; walkout?: boolean }) {
  const walk = walkout ? lookWalkout(look) : null;
  return (
    // Room for the tallest and widest builds (and arms up), so the frame stays put and a bigger fighter fills more of it.
    <svg className="fighter-preview" viewBox="-40 -84 80 88" height={height} role="img" aria-label="Your fighter">
      <ellipse className="preview-shadow" cx={0} cy={0} rx={20 * buildScale(look).x} ry={5} />
      <Figure sprites={lookSprites(look, CORNER_COLORS[0], 0, false, kit, walk?.gear)} limbs={kitLimbs(kit)} rest={walk ? WALK_POSE_POSES[walk.walkPose] : GUARD} facing={1} lean={0} swings={[]} animKey={0} build={buildScale(look)} />
    </svg>
  );
}

/** A small full-length figure, for picking walkout gear and poses. */
function MiniFigure({ look }: { look: FaceLook }) {
  return (
    <svg className="fighter-preview mini-preview" viewBox="-26 -90 52 94" height={84} aria-hidden="true">
      <Figure sprites={lookSprites(look, CORNER_COLORS[0], 0, false, "mma", lookWalkout(look).gear)} limbs={kitLimbs()} rest={WALK_POSE_POSES[lookWalkout(look).walkPose]} facing={1} lean={0} swings={[]} animKey={0} />
    </svg>
  );
}

/** Just the body, from the shoulders to the knees: for picking the shorts and body ink. */
export function TorsoPreview({ look }: { look: FaceLook }) {
  return (
    <svg className="fighter-preview torso-preview" viewBox="-20 -37 40 30" height={44} aria-hidden="true">
      <Figure sprites={lookSprites(look, CORNER_COLORS[0])} limbs={kitLimbs()} rest={GUARD} facing={1} lean={0} swings={[]} animKey={0} />
    </svg>
  );
}

/** Pick height, weight, skin, hair, facial hair, hair colour, ink, scars and kit; the face options show on your own face. */
export function LookPicker({ look, onChange, onWalkout }: { look: FaceLook; onChange: (look: FaceLook) => void; onWalkout?: () => void }) {
  const set = (patch: Partial<FaceLook>) => onChange({ ...look, ...patch });
  const walk = lookWalkout(look);
  const earned = (look.earned ?? []).filter((k) => k !== look.scar);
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
      <fieldset>
        <legend>Facial hair</legend>
        <div className="face-options">
          {keys(FACIAL_HAIR).map((k) => (
            <button key={k} type="button" className={`face-option ${(look.facialHair ?? "none") === k ? "selected" : ""}`} aria-pressed={(look.facialHair ?? "none") === k} onClick={() => set({ facialHair: k })}>
              <PixelFace src={faceDataUrl({ ...look, facialHair: k })} scale={1.5} />
              <span>{FACIAL_HAIR_LABELS[k]}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {(look.hair !== "bald" || (look.facialHair ?? "none") !== "none") && (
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
        <legend>Scars</legend>
        <div className="face-options">
          {keys(SCARS).map((k) => (
            <button key={k} type="button" className={`face-option ${(look.scar ?? "none") === k ? "selected" : ""}`} aria-pressed={(look.scar ?? "none") === k} onClick={() => set({ scar: k })}>
              <PixelFace src={faceDataUrl({ ...look, scar: k })} scale={1.5} />
              <span>{SCAR_LABELS[k]}</span>
            </button>
          ))}
        </div>
        {(earned.length > 0 || (look.grey ?? 0) > 0) && (
          <p className="muted earned-note">
            Earned in the cage, for keeps: {[...earned.map((k) => SCAR_LABELS[k].toLowerCase()), ...((look.grey ?? 0) > 0 ? ["going grey"] : [])].join(", ")}.
          </p>
        )}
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
      <fieldset>
        <legend>Walkout gear</legend>
        <div className="face-options">
          {WALKOUT_GEAR.map((k) => (
            <button key={k} type="button" className={`face-option ${walk.gear === k ? "selected" : ""}`} aria-pressed={walk.gear === k} onClick={() => { set({ ...walk, gear: k }); onWalkout?.(); }}>
              <MiniFigure look={{ ...look, ...walk, gear: k }} />
              <span>{GEAR_LABELS[k]}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Walkout pose</legend>
        <div className="face-options">
          {WALK_POSES.map((k) => (
            <button key={k} type="button" className={`face-option ${walk.walkPose === k ? "selected" : ""}`} aria-pressed={walk.walkPose === k} onClick={() => { set({ ...walk, walkPose: k }); onWalkout?.(); }}>
              <MiniFigure look={{ ...look, ...walk, walkPose: k }} />
              <span>{WALK_POSE_LABELS[k]}</span>
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

/**
 * The picker with a big preview beside it that stays on screen while you scroll the options (pinned to the top on a
 * phone). `children` go under the preview: the buttons that move on, save or cancel.
 */
export function LookStudio({ look, onChange, kit = "mma", children }: { look: FaceLook; onChange: (look: FaceLook) => void; kit?: Kit; children?: ReactNode }) {
  // What the preview shows: the fighter in a sport's kit, in guard or walking out. Starts in their own sport.
  const [shown, setShown] = useState<Kit>(kit);
  const [walkout, setWalkout] = useState(false);
  return (
    <div className="look-studio">
      <div className="look-stage">
        <FighterPreview look={look} height={210} kit={shown} walkout={walkout} />
        <div className="look-stage-actions">
          <div className="look-toggles" role="group" aria-label="Preview">
            <button type="button" className={`look-toggle ${!walkout ? "selected" : ""}`} aria-pressed={!walkout} onClick={() => setWalkout(false)}>Fight</button>
            <button type="button" className={`look-toggle ${walkout ? "selected" : ""}`} aria-pressed={walkout} onClick={() => setWalkout(true)}>Walkout</button>
          </div>
          <div className="look-toggles" role="group" aria-label="Kit">
            {(Object.keys(KIT_LABELS) as Kit[]).map((k) => (
              <button key={k} type="button" className={`look-toggle ${shown === k ? "selected" : ""}`} aria-pressed={shown === k} onClick={() => setShown(k)}>{KIT_LABELS[k]}</button>
            ))}
          </div>
          <span className="muted look-stage-build">{formatHeight(look.height ?? AVERAGE.height).split(" · ")[0]} · {look.weight ?? AVERAGE.weight} lb · {division(look.weight ?? AVERAGE.weight)}</span>
          {/* A roll keeps the scars and grey a career has given them. */}
          <button type="button" className="small" onClick={() => onChange({ ...rollLook(), earned: look.earned, grey: look.grey })}>🎲 Randomize</button>
          {children}
        </div>
      </div>
      <LookPicker look={look} onChange={onChange} onWalkout={() => setWalkout(true)} />
    </div>
  );
}
