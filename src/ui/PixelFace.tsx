import { useEffect, useRef } from "react";
import { composeFace, FACE_SIZE, type FaceLook } from "../sprites/face";

/** A fighter's pixel-art face, drawn at FACE_SIZE and scaled up crisply. */
export function PixelFace({ look, scale = 4 }: { look: FaceLook; scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, FACE_SIZE, FACE_SIZE);
    composeFace(look).forEach((row, y) =>
      row.forEach((c, x) => {
        if (!c) return;
        ctx.fillStyle = c;
        ctx.fillRect(x, y, 1, 1);
      }),
    );
  }, [look.skin, look.hair, look.hairColor, look.tattoo]);
  const px = FACE_SIZE * scale;
  return <canvas ref={ref} width={FACE_SIZE} height={FACE_SIZE} style={{ width: px, height: px, imageRendering: "pixelated" }} />;
}
