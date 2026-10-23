// What's painted on the middle of the floor: the league's logo. The amateur and regional leagues fly the national flag,
// the national promotions have their own badges, and the other sports and the special nights get theirs.

import type { Home } from "../career/places";
import type { Level } from "../career/circuit";
import type { Sport } from "../career/sport";
import { emblemGrid, type Emblem } from "../sprites/logos";
import { flagGrid } from "../sprites/flags";
import { gridDataUrl } from "./PixelFace";

export interface FloorLogo {
  /** The pixel picture, as an image URL and its size in pixels. */
  art?: { url: string; w: number; h: number };
  /** The words, painted under the picture, or across it when `inside`. */
  text?: string;
  inside?: boolean;
  /** The words' colour (the floor's own when unset). */
  ink?: string;
}

function emblem(e: Emblem): FloorLogo["art"] {
  const grid = emblemGrid(e);
  return { url: gridDataUrl(`emblem/${e}`, () => grid), w: grid[0].length, h: grid.length };
}

/** A country's flag, with a dark pixel border so it reads on any floor. */
function flag(country: string): FloorLogo["art"] {
  const grid = flagGrid(country);
  if (!grid) return undefined;
  const edge = Array<string>(grid[0].length + 2).fill("#14161c");
  const framed = [edge, ...grid.map((row) => ["#14161c", ...row, "#14161c"]), edge];
  return { url: gridDataUrl(`floorflag/${country}`, () => framed), w: framed[0].length, h: framed.length };
}

/** The game's own, outside a career: tutorials, quick fights, fights with friends. */
export function gameLogo(): FloorLogo {
  return { art: emblem("crown"), text: "King of the Hexagon" };
}

/** A league's logo: the flag and the league's name in the amateurs and regionals, the promotion's badge above that. */
export function leagueLogo(home: Home | undefined, level: Level): FloorLogo {
  if (level === "snellator") return { art: emblem("snellator"), text: "Snellator" };
  if (level === "two") return { art: emblem("two"), text: "TWO FC", inside: true, ink: "#e8b83a" };
  if (level === "uhc") return { art: emblem("uhc"), text: "UHC", inside: true, ink: "#ffffff" };
  const where = home?.region;
  return { art: home && flag(home.country), text: level === "regional" ? `${where ? `${where} ` : ""}FC` : `${where ? `${where} ` : ""}MMA` };
}

/** A boxing, wrestling or BJJ match's: the sport's own, or the big night's (a money fight, the worlds, the ABCD). */
export function sportLogo(sport: Sport, o: { home?: Home; boss?: boolean; tag?: string; worlds?: boolean; event?: boolean }): FloorLogo {
  if (o.event) return { art: emblem("abcd"), text: "ABCD", inside: true, ink: "#e8b83a" };
  if (o.worlds) return { art: emblem("globe"), text: "World Championships" };
  if (sport === "boxing") return o.boss || o.tag ? { art: emblem("belt"), text: o.tag ?? "Money fight" } : { art: emblem("gloves"), text: "Pro Boxing" };
  if (sport === "wrestling") return o.boss ? { art: emblem("medal"), text: "Gold medal match" } : { art: o.home && flag(o.home.country), text: `${o.home ? `${o.home.country} ` : ""}Wrestling` };
  return o.boss ? { art: emblem("bjj"), text: "Superfight" } : { art: emblem("bjj"), text: `${o.home ? `${o.home.region} ` : ""}BJJ Open` };
}
