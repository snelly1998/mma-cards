// What a career leaves on a fighter: scars from the bad nights, cauliflower ears from the grappling, grey with age.
// Yours land after each fight, with a word from the coach; a CPU fighter's are read off their age and record.

import type { FighterStats } from "../engine/stats";
import type { FaceLook, Scar } from "../sprites/face";
import { ageOf, fighter, shownRecordOf } from "./circuit";
import type { Circuit } from "./circuit";
import type { Career, FightResult } from "./store";

/** Hair starts going grey at this age, and a bit more every year after (up to `GREY_MAX`). */
export const GREY_FROM = 34;
const GREY_PER_YEAR = 0.12;
const GREY_MAX = 0.85;
/** Takedowns, clinches, passes and submission attempts (both of you, the whole career) before the ears go. */
export const EARS_AFTER = 40;
/** Bad nights (stopped, or dropped twice or more) before each scar: the first leaves the brow split, the third the cheek. */
const SCAR_NIGHTS: [number, Scar][] = [[1, "brow"], [3, "cheek"]];

export function greyFor(age: number): number {
  return age < GREY_FROM ? 0 : Math.min(GREY_MAX, Math.round((age - GREY_FROM + 1) * GREY_PER_YEAR * 100) / 100);
}

const grappling = (s: FighterStats) => s.takedownsLanded + s.clinchesLanded + s.passes + s.subAttempts;

/** Has `look` got this scar, picked or earned? */
const scarred = (look: FaceLook, scar: Scar) => look.scar === scar || !!look.earned?.includes(scar);

/** The career once a fight's marks are on your face (`after` is the career with the fight recorded). */
export function wearFight(after: Career, r: FightResult): Career {
  const badNight = (r.outcome === "loss" && r.method === "KO") || (r.theirs?.knockdowns ?? 0) >= 2;
  const badNights = (after.badNights ?? 0) + (badNight ? 1 : 0);
  const earned: Scar[] = [];
  for (const [nights, scar] of SCAR_NIGHTS) if (badNight && badNights === nights && !scarred(after.look, scar)) earned.push(scar);
  if (grappling(after.totals) + grappling(after.against) >= EARS_AFTER && !scarred(after.look, "ears")) earned.push("ears");
  const grey = Math.max(after.look.grey ?? 0, greyFor(ageOf(after.circuit)));
  const turnedGrey = grey > 0 && !(after.look.grey ?? 0);
  if (!earned.length && grey === (after.look.grey ?? 0) && badNights === (after.badNights ?? 0)) return after;
  const said: Record<Scar, string> = {
    none: "",
    brow: "That cut over your eye's closed up, but it's left a scar through the eyebrow. It'll be there for good.",
    cheek: "Another war, another souvenir: that one's left a scar down your cheek.",
    ears: "All those hours tied up have done your ears in. Cauliflower ears: the mark of a grappler.",
  };
  const words = [...earned.map((s) => said[s]), ...(turnedGrey ? ["Is that a grey hair? It comes to us all."] : [])];
  return {
    ...after,
    badNights,
    look: { ...after.look, ...(earned.length && { earned: [...(after.look.earned ?? []), ...earned] }), ...(grey && { grey }) },
    notices: [...after.notices, ...words.map((text) => ({ from: "Coach Davis", text }))],
  };
}

/** A CPU fighter as they look now: greying from their age, and the old fights' scars on their face (theirs to keep). */
export function veteranLook(c: Circuit, id: string): FaceLook | undefined {
  const f = fighter(c, id);
  if (!f) return undefined;
  const r = shownRecordOf(c, id);
  const fights = r.wins + r.losses + r.draws;
  // The same marks every time for the same fighter.
  let h = 2166136261;
  for (let k = 0; k < id.length; k++) h = Math.imul(h ^ id.charCodeAt(k), 16777619);
  const earned: Scar[] = [];
  if (r.losses >= 3 && (h & 3) !== 0) earned.push("brow");
  if (r.losses >= 7 && ((h >>> 2) & 1)) earned.push("cheek");
  if ((f.style === "wrestler" || f.style === "bjj") && fights >= 10) earned.push("ears");
  const fresh = earned.filter((s) => !scarred(f.look, s));
  const grey = greyFor(ageOf(c, id));
  if (!fresh.length && !grey) return f.look;
  return { ...f.look, ...(fresh.length && { earned: [...(f.look.earned ?? []), ...fresh] }), ...(grey && { grey }) };
}
