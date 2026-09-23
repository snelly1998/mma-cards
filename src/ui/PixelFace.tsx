import { composeFace, faceDamage, FACE_SIZE, type FaceDamage, type FaceLook } from "../sprites/face";
import type { FighterState, GameConfig } from "../engine";

const cache = new Map<string, string>();

/** A fighter's face as the fight has left it: their look, marked up by the damage to their head. */
export function fighterFace(f: FighterState, config: GameConfig): string {
  return faceDataUrl(f.look, faceDamage(f.areas.head, config.areaHealth, f.broken.head));
}

/** A look rendered once to a PNG data URL, for <img> and SVG <image> alike. */
export function faceDataUrl(look: FaceLook, damage: FaceDamage = 0): string {
  const key = `${look.skin}/${look.hair}/${look.hairColor}/${look.tattoo}/${damage}`;
  let url = cache.get(key);
  if (!url) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = FACE_SIZE;
    const ctx = canvas.getContext("2d")!;
    composeFace(look, damage).forEach((row, y) =>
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

/** A fighter's pixel-art face, drawn at FACE_SIZE and scaled up crisply. */
export function PixelFace({ src, scale = 4, className }: { src: string; scale?: number; className?: string }) {
  const px = FACE_SIZE * scale;
  return <img className={className} src={src} width={px} height={px} alt="" style={{ imageRendering: "pixelated" }} />;
}
