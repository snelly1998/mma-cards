import { composeFace, faceDamage, FACE_SIZE, lookKit, type FaceDamage, type FaceLook, type WalkoutGear } from "../sprites/face";
import { composeAnnouncerBody, composeAnnouncerLimb, composeBody, composeCoachBody, composeCoachLimb, composeLimb, composeRefBody, composeRefLimb, composeRingBody, composeRingLimb, type Kit } from "../sprites/body";
import { badgeGrid, type GymBrand } from "../sprites/brand";
import type { FighterState } from "../engine";

const cache = new Map<string, string>();

/** A colour grid rendered once (per key) to a PNG data URL, for <img> and SVG <image> alike. */
export function gridDataUrl(key: string, make: () => (string | null)[][]): string {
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

const brandKey = (b?: GymBrand) => (b ? `${b.color}/${b.trim}/${b.shorts}/${b.logo}` : "none");

const lookKey = (look: FaceLook) => `${look.skin}/${look.hair}/${look.hairColor}/${look.tattoo}/${look.facialHair ?? "none"}/${look.scar ?? "none"}/${(look.earned ?? []).join("+")}/${look.grey ?? 0}`;

function headDamage(f: FighterState): FaceDamage {
  return faceDamage(f.areas.head, f.maxAreas.head, f.broken.head);
}

/** A fighter's face as the fight has left it: their look, marked up by the damage to their head. */
export function fighterFace(f: FighterState, asleep = false): string {
  return faceDataUrl(f.look, headDamage(f), asleep);
}

/** `asleep`: eyes shut (choked out), matching their figure on the board. */
export function faceDataUrl(look: FaceLook, damage: FaceDamage = 0, asleep = false): string {
  return gridDataUrl(`face/${lookKey(look)}/${damage}${asleep ? "/asleep" : ""}`, () => composeFace(look, damage, asleep));
}

/** The pieces of a fighter's full-body sprite, in their corner's colours and their sport's kit; `asleep` shuts their eyes (choked out). */
export function fighterSprites(f: FighterState, corner: string, asleep = false, kit: Kit = "mma", gear: WalkoutGear = "none") {
  return lookSprites(f.look, corner, headDamage(f), asleep, kit, gear);
}

/** Full-body sprite pieces for a look, outside a fight (e.g. previewing a career fighter); `gear` dresses them for the walkout. */
export function lookSprites(look: FaceLook, corner: string, damage: FaceDamage = 0, asleep = false, kit: Kit = "mma", gear: WalkoutGear = "none") {
  const { bodyTattoo, shorts, trim } = lookKit(look);
  const key = `${lookKey(look)}/${bodyTattoo}/${shorts}/${trim}/${kit}/${corner}/${gear}/${brandKey(look.brand)}`;
  return {
    body: gridDataUrl(`body/${key}/${damage}${asleep ? "/asleep" : ""}`, () => composeBody(look, damage, corner, asleep, kit, gear)),
    upperArm: gridDataUrl(`upperArm/${key}`, () => composeLimb("upperArm", look, corner, kit, gear)),
    forearm: gridDataUrl(`forearm/${key}`, () => composeLimb("forearm", look, corner, kit, gear)),
    leg: gridDataUrl(`leg/${key}`, () => composeLimb("leg", look, corner, kit, gear)),
  };
}

/** Full-body sprite pieces; `rearForearm` swaps in a different far-side forearm (the announcer's watch hand). */
export type Sprites = ReturnType<typeof fighterSprites> & { rearForearm?: string };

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

/** The ring announcer's sprite pieces: grey, in his plaid suit, the gold watch on his free (rear) hand. */
export function announcerSprites(look: FaceLook): Sprites {
  const key = lookKey(look);
  return {
    body: gridDataUrl(`announcerBody/${key}`, () => composeAnnouncerBody(look)),
    upperArm: gridDataUrl(`announcerUpperArm/${key}`, () => composeAnnouncerLimb("upperArm", look)),
    forearm: gridDataUrl(`announcerForearm/${key}`, () => composeAnnouncerLimb("forearm", look)),
    rearForearm: gridDataUrl(`announcerWatchArm/${key}`, () => composeAnnouncerLimb("watchArm", look)),
    leg: gridDataUrl(`announcerLeg/${key}`, () => composeAnnouncerLimb("leg", look)),
  };
}

/** The ring card girl's sprite pieces. */
export function ringGirlSprites(look: FaceLook): Sprites {
  const key = lookKey(look);
  return {
    body: gridDataUrl(`ringBody/${key}`, () => composeRingBody(look)),
    upperArm: gridDataUrl(`ringUpperArm/${key}`, () => composeRingLimb("upperArm", look)),
    forearm: gridDataUrl(`ringForearm/${key}`, () => composeRingLimb("forearm", look)),
    leg: gridDataUrl(`ringLeg/${key}`, () => composeRingLimb("leg", look)),
  };
}

/** A cornerman's sprite pieces, in their fighter's corner colours, or their gym's. */
export function coachSprites(look: FaceLook, corner: string, brand?: GymBrand): Sprites {
  const key = `${lookKey(look)}/${corner}/${brandKey(brand)}`;
  return {
    body: gridDataUrl(`coachBody/${key}`, () => composeCoachBody(look, corner, brand)),
    upperArm: gridDataUrl(`coachUpperArm/${key}`, () => composeCoachLimb("upperArm", look, corner, brand)),
    forearm: gridDataUrl(`coachForearm/${key}`, () => composeCoachLimb("forearm", look, corner, brand)),
    leg: gridDataUrl(`coachLeg/${key}`, () => composeCoachLimb("leg", look, corner, brand)),
  };
}

/** A gym's logo on a patch of its colour, as a data URL (see `PixelBadge`). */
export function badgeDataUrl(brand: GymBrand): string {
  return gridDataUrl(`badge/${brandKey(brand)}`, () => badgeGrid(brand));
}

/** A gym's badge, scaled up crisply. */
export function PixelBadge({ brand, scale = 4, className }: { brand: GymBrand; scale?: number; className?: string }) {
  return <img className={className} src={badgeDataUrl(brand)} width={7 * scale} height={5 * scale} alt="" style={{ imageRendering: "pixelated" }} />;
}

/** A fighter's pixel-art face, drawn at FACE_SIZE and scaled up crisply. */
export function PixelFace({ src, scale = 4, className }: { src: string; scale?: number; className?: string }) {
  const px = FACE_SIZE * scale;
  return <img className={className} src={src} width={px} height={px} alt="" style={{ imageRendering: "pixelated" }} />;
}
