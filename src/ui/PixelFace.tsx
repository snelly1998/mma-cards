import { composeFace, faceDamage, FACE_SIZE, type FaceDamage, type FaceLook } from "../sprites/face";
import { composeBody, composeCoachBody, composeCoachLimb, composeLimb, composeRefBody, composeRefLimb } from "../sprites/body";
import type { FighterState, GameConfig } from "../engine";

const cache = new Map<string, string>();

/** A colour grid rendered once (per key) to a PNG data URL, for <img> and SVG <image> alike. */
function gridDataUrl(key: string, make: () => (string | null)[][]): string {
  let url = cache.get(key);
  if (!url) {
    const grid = make();
    const canvas = document.createElement("canvas");
    canvas.width = grid[0].length;
    canvas.height = grid.length;
    const ctx = canvas.getContext("2d")!;
    grid.forEach((row, y) =>
      row.forEach((c, x) => {
        if (!c) return;
        ctx.fillStyle = c;
        ctx.fillRect(x, y, 1, 1);
      }),
    );
    url = canvas.toDataURL();
    cache.set(key, url);
  }
  return url;
}

const lookKey = (look: FaceLook) => `${look.skin}/${look.hair}/${look.hairColor}/${look.tattoo}/${look.facialHair ?? "none"}`;

function headDamage(f: FighterState, config: GameConfig): FaceDamage {
  return faceDamage(f.areas.head, config.areaHealth, f.broken.head);
}

/** A fighter's face as the fight has left it: their look, marked up by the damage to their head. */
export function fighterFace(f: FighterState, config: GameConfig): string {
  return faceDataUrl(f.look, headDamage(f, config));
}

export function faceDataUrl(look: FaceLook, damage: FaceDamage = 0): string {
  return gridDataUrl(`face/${lookKey(look)}/${damage}`, () => composeFace(look, damage));
}

/** The pieces of a fighter's full-body sprite, in their corner's colours. */
export function fighterSprites(f: FighterState, config: GameConfig, corner: string) {
  return lookSprites(f.look, corner, headDamage(f, config));
}

/** Full-body sprite pieces for a look, outside a fight (e.g. previewing a career fighter). */
export function lookSprites(look: FaceLook, corner: string, damage: FaceDamage = 0) {
  const key = `${lookKey(look)}/${corner}`;
  return {
    body: gridDataUrl(`body/${key}/${damage}`, () => composeBody(look, damage, corner)),
    upperArm: gridDataUrl(`upperArm/${key}`, () => composeLimb("upperArm", look, corner)),
    forearm: gridDataUrl(`forearm/${key}`, () => composeLimb("forearm", look, corner)),
    leg: gridDataUrl(`leg/${key}`, () => composeLimb("leg", look, corner)),
  };
}

export type Sprites = ReturnType<typeof fighterSprites>;

/** The referee's sprite pieces, in uniform. */
export function refereeSprites(look: FaceLook): Sprites {
  const key = lookKey(look);
  return {
    body: gridDataUrl(`refBody/${key}`, () => composeRefBody(look)),
    upperArm: gridDataUrl(`refUpperArm/${key}`, () => composeRefLimb("upperArm", look)),
    forearm: gridDataUrl(`refForearm/${key}`, () => composeRefLimb("forearm", look)),
    leg: gridDataUrl(`refLeg/${key}`, () => composeRefLimb("leg", look)),
  };
}

/** A cornerman's sprite pieces, in their fighter's corner colours. */
export function coachSprites(look: FaceLook, corner: string): Sprites {
  const key = `${lookKey(look)}/${corner}`;
  return {
    body: gridDataUrl(`coachBody/${key}`, () => composeCoachBody(look, corner)),
    upperArm: gridDataUrl(`coachUpperArm/${key}`, () => composeCoachLimb("upperArm", look, corner)),
    forearm: gridDataUrl(`coachForearm/${key}`, () => composeCoachLimb("forearm", look, corner)),
    leg: gridDataUrl(`coachLeg/${key}`, () => composeCoachLimb("leg", look, corner)),
  };
}

/** A fighter's pixel-art face, drawn at FACE_SIZE and scaled up crisply. */
export function PixelFace({ src, scale = 4, className }: { src: string; scale?: number; className?: string }) {
  const px = FACE_SIZE * scale;
  return <img className={className} src={src} width={px} height={px} alt="" style={{ imageRendering: "pixelated" }} />;
}
