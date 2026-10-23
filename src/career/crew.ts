// The corner crew: the coach and the cutman in your corner between rounds. A coach gets your wind back and shakes out
// your head, body and legs; a cutman closes the cuts, the only way health ever comes back mid-fight. Every gym has its
// own crew, free while you train there; better ones are hired, for a fee every fight, once you're popular enough that
// they'll take your calls. Hired crew go where you go. CPU fighters get the crew their league and wins would earn them.

import type { CornerBonus } from "../engine";
import type { GymId, Training } from "./gyms";
import type { Level } from "./circuit";

export type CrewRole = "coach" | "cutman";

export interface CrewMember {
  id: string;
  name: string;
  role: CrewRole;
  /** Given back between rounds, on top of what everyone gets: stamina, each of head / body / legs, and health. */
  stamina: number;
  areas: number;
  health: number;
  /** Hired crew: paid after every fight, like a gym's fee. A gym's own come free with it. */
  fee: number;
  /** Hired crew: the popularity you need before they'll work your corner. */
  popularity: number;
  /** A gym's own: only there, and free. */
  gym?: GymId;
  blurb: string;
}

const member = (m: Omit<CrewMember, "stamina" | "areas" | "health" | "fee" | "popularity"> & Partial<CrewMember>): CrewMember => ({
  stamina: 0, areas: 0, health: 0, fee: 0, popularity: 0, ...m,
});

/** Every gym's own crew: a head coach, and at the two dearest a cutman too. */
const GYM_CREW: CrewMember[] = [
  member({ id: "davis", name: "Coach Davis", role: "coach", gym: "davis", stamina: 1, blurb: "Deep breaths. In through the nose. You've got this." }),
  member({ id: "ripcord", name: "Ripcord Reyes", role: "coach", gym: "iron", stamina: 2, blurb: "Yells louder than the skydivers downstairs." }),
  member({ id: "okafor", name: "Sensei Okafor", role: "coach", gym: "aka", stamina: 1, areas: 1, blurb: "Slaps the feeling back into your legs. It works." }),
  member({ id: "mark_round", name: "Mark Round", role: "coach", gym: "apex", stamina: 2, areas: 1, blurb: "Has a plan for every round. Mostly the same plan." }),
  member({ id: "blb", name: "BLB", role: "coach", gym: "jww", stamina: 3, areas: 1, blurb: "Speaks for the whole co-operative. Nobody remembers voting for that." }),
  member({ id: "lund", name: "Director Lund", role: "coach", gym: "summit", stamina: 3, areas: 2, blurb: "Reads your heart rate off a tablet and tells you to breathe slower." }),
  member({ id: "hydration", name: "The Hydration Man", role: "cutman", gym: "summit", health: 2, blurb: "His only job. He is very, very good at it." }),
  member({ id: "kebab", name: "Kebab", role: "coach", gym: "dagestan", stamina: 4, areas: 2, blurb: "Says nothing. Looks at you. You find more gas somewhere." }),
  member({ id: "rasul", name: "Old Rasul", role: "cutman", gym: "dagestan", health: 3, areas: 1, blurb: "Stitched up his first cut in 1971, with a fishing hook." }),
];

/** The crew you can hire, cheapest first: coaches as soon as anyone's heard of you, cutmen once the national leagues have. */
const HIRED_CREW: CrewMember[] = [
  member({ id: "uncle_ray", name: "Uncle Ray", role: "coach", stamina: 2, fee: 100, popularity: 10, blurb: "Drives you to your fights. Knows a guy who knows boxing." }),
  member({ id: "freddie", name: "Freddie Rope", role: "coach", stamina: 3, areas: 1, fee: 750, popularity: 50, blurb: "Forty years in corners. Talks fast, and every word counts." }),
  member({ id: "jackwagon", name: "Greg Jackwagon", role: "coach", stamina: 4, areas: 1, fee: 3_000, popularity: 150, blurb: "Draws the game plan on a whiteboard between rounds. Somehow." }),
  member({ id: "wintergreen", name: "Mike Wintergreen", role: "coach", stamina: 5, areas: 2, fee: 12_000, popularity: 400, blurb: "Coaches champions. Only champions. Calm enough to make you calm." }),
  member({ id: "vaseline", name: "Doc Vaseline", role: "cutman", health: 2, fee: 1_500, popularity: 100, blurb: "Grease, pressure, an ice bag. Most cuts never stood a chance." }),
  member({ id: "stitch", name: "Stitch Malone", role: "cutman", health: 3, areas: 1, fee: 5_000, popularity: 250, blurb: "Has closed cuts the ringside doctor wanted to stop the fight over." }),
  member({ id: "iceman", name: "Iceman Lou", role: "cutman", health: 4, areas: 1, fee: 15_000, popularity: 500, blurb: "Worked the corners of three generations of UHC champions." }),
];

export const CREW: CrewMember[] = [...GYM_CREW, ...HIRED_CREW];
export const CREW_INDEX: Record<string, CrewMember> = Object.fromEntries(CREW.map((m) => [m.id, m]));
/** The crew anyone can hire, coaches then cutmen, cheapest first. */
export const HIREABLE: CrewMember[] = HIRED_CREW;

/** Who you've hired (unset: nobody, so the gym's own work your corner). */
export interface Crew {
  coach?: string;
  cutman?: string;
}

/** A gym's own coach, and its cutman if it has one. */
export function gymCrew(gym: GymId): { coach: CrewMember; cutman: CrewMember | null } {
  return {
    coach: GYM_CREW.find((m) => m.gym === gym && m.role === "coach")!,
    cutman: GYM_CREW.find((m) => m.gym === gym && m.role === "cutman") ?? null,
  };
}

/** Who works your corner: whoever you've hired, or else the gym's own. */
export function cornerCrew(t: Training): { coach: CrewMember; cutman: CrewMember | null } {
  const own = gymCrew(t.gym);
  return {
    coach: (t.crew?.coach && CREW_INDEX[t.crew.coach]) || own.coach,
    cutman: (t.crew?.cutman && CREW_INDEX[t.crew.cutman]) || own.cutman,
  };
}

/** What a coach and cutman give back between rounds, for the fight. */
export function cornerBonus(crew: { coach: CrewMember | null; cutman: CrewMember | null }): CornerBonus {
  const { coach, cutman } = crew;
  return {
    stamina: (coach?.stamina ?? 0) + (cutman?.stamina ?? 0),
    areas: (coach?.areas ?? 0) + (cutman?.areas ?? 0),
    health: (coach?.health ?? 0) + (cutman?.health ?? 0),
    ...(coach && { coach: coach.name }),
    ...(cutman && { cutman: cutman.name }),
  };
}

/** What your hired crew costs a fight (the gym's own are free). */
export function crewFee(t: Training): number {
  return [t.crew?.coach, t.crew?.cutman].reduce((n, id) => n + (id ? CREW_INDEX[id]?.fee ?? 0 : 0), 0);
}

/** Why you can't hire someone yet (null when you can). */
export function cantHire(t: Training, popularity: number, id: string): string | null {
  const m = CREW_INDEX[id];
  if (!m || m.gym) return "Not for hire";
  if (t.crew?.[m.role] === id) return "Already in your corner";
  if (popularity < m.popularity) return `Needs ${m.popularity} popularity`;
  return null;
}

/** Hire someone into your corner, in place of whoever had their job; null if they won't come. */
export function hire(t: Training, popularity: number, id: string): Training | null {
  if (cantHire(t, popularity, id)) return null;
  const m = CREW_INDEX[id];
  return { ...t, crew: { ...t.crew, [m.role]: id } };
}

/** Let your hired coach or cutman go: the gym's own take the job back. */
export function release(t: Training, role: CrewRole): Training {
  const { [role]: _, ...rest } = t.crew ?? {};
  return { ...t, crew: rest };
}

/**
 * The popularity a CPU fighter's corner works as if they had: what their league's fighters get noticed at, and more for
 * every career win. They take the best crew that would come for that, for free (their purses aren't kept).
 */
export const CPU_REPUTATION: Record<Level, number> = { amateur: 0, regional: 25, snellator: 100, two: 200, uhc: 400 };
export const CPU_REPUTATION_PER_WIN = 5;

/** The best coach and cutman someone this popular could get, without a gym of their own: a club coach (Coach Davis' numbers) at worst. */
export function crewFor(popularity: number): { coach: CrewMember; cutman: CrewMember | null } {
  const best = (role: CrewRole) => HIRED_CREW.filter((m) => m.role === role && m.popularity <= popularity).at(-1) ?? null;
  return { coach: best("coach") ?? { ...gymCrew("davis").coach, id: "club", name: "Club coach", gym: undefined, blurb: "" }, cutman: best("cutman") };
}

/** A CPU fighter's corner: the crew their level and career wins earn them (see `CPU_REPUTATION`). */
export function cpuCrew(level: Level, wins: number): { coach: CrewMember; cutman: CrewMember | null } {
  return crewFor(CPU_REPUTATION[level] + wins * CPU_REPUTATION_PER_WIN);
}

/** "+3 stamina, +1 head/body/legs" — what someone gives back between rounds. */
export function crewLine(m: Pick<CrewMember, "stamina" | "areas" | "health">): string {
  return [m.health && `+${m.health} HP`, m.stamina && `+${m.stamina} stamina`, m.areas && `+${m.areas} head/body/legs`].filter(Boolean).join(", ");
}

/** The popularity a boxing, wrestling or BJJ opponent's corner works as if they had: more for every win you've had on the ladder. A legend's is a star's. */
export const SPORT_REPUTATION_PER_WIN = 15;
export const LEGEND_REPUTATION = 250;

/** A single-sport opponent's corner (a ladder opponent `wins` in, or a legend's). */
export function sportCrew(wins: number, legend = false): { coach: CrewMember; cutman: CrewMember | null } {
  return crewFor(legend ? LEGEND_REPUTATION : wins * SPORT_REPUTATION_PER_WIN);
}
