// Where a fight happens: MMA in the cage, boxing in a roped ring, wrestling and BJJ on a mat in a school gym. The board's the
// same hexes in all three; the edge they back you onto is the cage, the ropes or the edge of the mat.

import type { Ruleset } from "../engine";

export type Venue = "cage" | "ring" | "mat";

export const venueOf = (ruleset?: Ruleset): Venue => (ruleset === "boxing" ? "ring" : ruleset === "wrestling" || ruleset === "bjj" ? "mat" : "cage");

/** The edge you get pinned on, for the fight log and tips: "on the cage", "into the ropes", "to the edge of the mat". */
export const EDGE: Record<Venue, { on: string; into: string; to: string; label: string }> = {
  cage: { on: "on the cage", into: "into the cage", to: "to the cage", label: "CAGED" },
  ring: { on: "on the ropes", into: "into the ropes", to: "to the ropes", label: "ROPES" },
  mat: { on: "on the edge of the mat", into: "to the edge of the mat", to: "to the edge of the mat", label: "EDGE" },
};
