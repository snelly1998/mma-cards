import { CAPE_H, CAPE_W, FLAG_H, FLAG_W, capeGrid, flagGrid } from "../sprites/flags";
import { gridDataUrl } from "./PixelFace";

/** A country's pixel flag as an image URL, or null for a country without one. */
export function flagUrl(country: string): string | null {
  const grid = flagGrid(country);
  return grid && gridDataUrl(`flag/${country}`, () => grid);
}

/** The flag as a cape (CAPE_W × CAPE_H sprite pixels), for draping over a fighter. */
export function capeUrl(country: string): string | null {
  const grid = capeGrid(country);
  return grid && gridDataUrl(`cape/${country}`, () => grid);
}
export { CAPE_H, CAPE_W };

/** A little pixel flag, scaled up crisply; `scale` sprite pixels per flag pixel. */
export function Flag({ country, scale = 1, className }: { country?: string; scale?: number; className?: string }) {
  const src = country ? flagUrl(country) : null;
  if (!src) return null;
  return (
    <img
      className={`flag ${className ?? ""}`}
      src={src}
      width={FLAG_W * scale}
      height={FLAG_H * scale}
      alt={country}
      title={country}
      style={{ imageRendering: "pixelated" }}
    />
  );
}
