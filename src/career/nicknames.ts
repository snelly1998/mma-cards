// Nicknames: what the fans start calling you, earned by how you fight. Once earned, a nickname's yours to keep and to
// wear (or not) from your Profile; the announcer calls you by it on the way to the cage.

import type { Career, FightResult, Notice } from "./store";

export interface Nickname {
  id: string;
  /** What you're called, or a function of the career for one built from it ("The Pride of Ontario"). */
  name: string | ((c: Career) => string);
  /** How you earn it, for the list of the ones you haven't yet. */
  how: string;
  /** Earned, given the career after whatever just happened (and the fight, if it was a fight). */
  earned: (c: Career, fight?: FightResult) => boolean;
}

const wins = (c: Career) => c.history.filter((h) => h.outcome === "win");
const winsBy = (c: Career, ...methods: string[]) => wins(c).filter((h) => methods.includes(h.method)).length;

export const NICKNAMES: Nickname[] = [
  { id: "pride", name: (c) => `The Pride of ${c.home?.region ?? "the Gym"}`, how: "Every fighter starts with it.", earned: () => false },
  { id: "natural", name: "The Natural", how: "Start your career 5–0.", earned: (c) => c.losses === 0 && c.wins >= 5 },
  { id: "hammer", name: "The Hammer", how: "Win 3 fights by KO.", earned: (c) => winsBy(c, "KO") >= 3 },
  { id: "python", name: "The Python", how: "Win 3 fights by submission.", earned: (c) => winsBy(c, "submission") >= 3 },
  { id: "anchor", name: "The Anchor", how: "Win 3 matches by pin.", earned: (c) => winsBy(c, "pin") >= 3 },
  { id: "professor", name: "The Professor", how: "Win 5 fights on the judges' cards.", earned: (c) => winsBy(c, "decision") >= 5 },
  { id: "lightning", name: "Lightning", how: "Finish someone in the first round.", earned: (_, f) => f?.outcome === "win" && f.round === 1 && f.method !== "decision" },
  { id: "cockroach", name: "The Cockroach", how: "Win right after losing 3 in a row.", earned: (c) => c.history.length >= 4 && c.history[0].outcome === "win" && c.history.slice(1, 4).every((h) => h.outcome === "loss") },
  { id: "iron", name: "Iron", how: "Fight 10 times without being stopped.", earned: (c) => c.history.length >= 10 && !c.history.some((h) => h.outcome === "loss" && h.method !== "decision") },
  { id: "assassin", name: "The Assassin", how: "Finish 10 opponents.", earned: (c) => winsBy(c, "KO", "submission", "pin") >= 10 },
  { id: "showtime", name: "Showtime", how: "Reach 100 popularity.", earned: (c) => c.popularity.score >= 100 },
  { id: "champ", name: "The Champ", how: "Win a belt.", earned: (c) => c.history.some((h) => h.title && h.outcome === "win") },
  { id: "unbeaten", name: "The Unbeaten", how: "Start your career 15–0.", earned: (c) => c.losses === 0 && c.wins >= 15 },
  { id: "juice", name: "The Juice", how: "Fail a drug test.", earned: (c) => (c.juice?.busts ?? 0) >= 1 },
];

export const NICKNAME_INDEX: Record<string, Nickname> = Object.fromEntries(NICKNAMES.map((n) => [n.id, n]));

export function nicknameText(c: Career, id: string): string {
  const n = NICKNAME_INDEX[id];
  return !n ? "" : typeof n.name === "string" ? n.name : n.name(c);
}

/** The nickname you go by, or null for none. */
export function nicknameOf(c: Career): string | null {
  return c.nickname ? nicknameText(c, c.nickname) || null : null;
}

/** Your nickname worked into your name, the way the announcer says it: Jared “The Hammer” Snell. */
export function withNickname(name: string, nickname: string | null | undefined): string {
  if (!nickname) return name;
  const space = name.indexOf(" ");
  return space < 0 ? `${name} “${nickname}”` : `${name.slice(0, space)} “${nickname}”${name.slice(space)}`;
}

/** Every nickname you've earned, in the order they're listed: the starter one, and the ones on your career. */
export function earnedNicknames(c: Career): string[] {
  return NICKNAMES.filter((n) => n.id === STARTER || c.nicknames?.includes(n.id)).map((n) => n.id);
}

/** The one every fighter has from the start. */
const STARTER = "pride";

/** The career with every nickname it's newly earned added, and a notice for each. */
export function awardNicknames(c: Career, fight?: FightResult): Career {
  const have = earnedNicknames(c);
  const fresh = NICKNAMES.filter((n) => !have.includes(n.id) && n.earned(c, fight)).map((n) => n.id);
  if (!fresh.length) return c;
  const notices: Notice[] = fresh.map((id) => ({ from: "🎤 The fans", text: `They've started calling you “${nicknameText(c, id)}”. Wear it from your Profile.` }));
  return { ...c, nicknames: [...(c.nicknames ?? []), ...fresh], notices: [...c.notices, ...notices] };
}

/** Go by a nickname you've earned, or by none (null). */
export function setNickname(c: Career, id: string | null): Career {
  if (id !== null && !earnedNicknames(c).includes(id)) return c;
  const { nickname: _, ...rest } = c;
  return id === null ? rest : { ...rest, nickname: id };
}
