import { composeFace, FACE_SIZE, type FaceLook } from "../sprites/face";

const cache = new Map<string, string>();

/** A look rendered once to a PNG data URL, for <img> and SVG <image> alike. */
export function faceDataUrl(look: FaceLook): string {
  const key = `${look.skin}/${look.hair}/${look.hairColor}/${look.tattoo}`;
  let url = cache.get(key);
  if (!url) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = FACE_SIZE;
    const ctx = canvas.getContext("2d")!;
    composeFace(look).forEach((row, y) =>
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
export function PixelFace({ look, scale = 4, className }: { look: FaceLook; scale?: number; className?: string }) {
  const px = FACE_SIZE * scale;
  return <img className={className} src={faceDataUrl(look)} width={px} height={px} alt="" style={{ imageRendering: "pixelated" }} />;
}
