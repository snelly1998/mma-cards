// Sponsors: brands that pay you a retainer for every fight you're on their books, and more to shout them out on the
// mic after a finish (the mic's only yours after a KO or a submission win). Each offers a deal once you're popular
// enough for them: so much a shout-out, and you promise them a shout-out in X of your next Y fights. Keep the promise
// and they'll come back with another deal later; break it and you pay a fine and the fans hear about it.

export interface Sponsor {
  id: string;
  name: string;
  /** Their tagline, for the offer. */
  pitch: string;
  /** The popularity they want before they'll offer a deal. */
  popularity: number;
  /** Paid for every shout-out. */
  pay: number;
  /** Paid for every fight while the deal's on, shout-out or not. */
  retainer: number;
  /** A shout-out in `shoutOuts` of your next `fights` fights. */
  shoutOuts: number;
  fights: number;
  /** The chance a payment bounces (Crypto.con). */
  bounce?: number;
}

export const SPONSORS: Sponsor[] = [
  { id: "douche_depot", name: "Douche Depot", pitch: "Everything you need to build, fix, or be a total tool.", popularity: 10, pay: 300, retainer: 100, shoutOuts: 1, fights: 3 },
  { id: "monstar", name: "Monstar Energy", pitch: "Unleash the heart palpitations.", popularity: 30, pay: 600, retainer: 200, shoutOuts: 1, fights: 4 },
  { id: "bud_wiper", name: "Bud Wiper", pitch: "The King of Beers You Regret.", popularity: 60, pay: 1_000, retainer: 300, shoutOuts: 1, fights: 3 },
  { id: "burger_thing", name: "Burger Thing", pitch: "Have it some way.", popularity: 100, pay: 1_500, retainer: 500, shoutOuts: 2, fights: 6 },
  { id: "mountain_dont", name: "Mountain Don't", pitch: "Do the Don't.", popularity: 175, pay: 2_500, retainer: 800, shoutOuts: 1, fights: 3 },
  { id: "daftkings", name: "DaftKings", pitch: "Bet the house. Lose the house. Bet it again.", popularity: 300, pay: 5_000, retainer: 1_500, shoutOuts: 2, fights: 5 },
  { id: "crypto_con", name: "Crypto.con", pitch: "Fortune favours the gullible.", popularity: 450, pay: 12_000, retainer: 3_000, shoutOuts: 2, fights: 5, bounce: 0.3 },
  { id: "amazin", name: "Amazin' Prime", pitch: "Delivered by tomorrow. Probably.", popularity: 700, pay: 15_000, retainer: 5_000, shoutOuts: 1, fights: 4 },
  { id: "just_dont", name: "Just Don't It", pitch: "Just don't.", popularity: 1_000, pay: 25_000, retainer: 8_000, shoutOuts: 2, fights: 6 },
];

export const SPONSOR_INDEX: Record<string, Sponsor> = Object.fromEntries(SPONSORS.map((s) => [s.id, s]));

/** The most deals you can have on at once. */
export const MAX_DEALS = 2;
/** Breaking a deal: a fine of this many shout-outs' pay (about what its retainers paid you), and this much popularity. */
export const BROKEN_FINE = 1;
export const BROKEN_POP = 10;
/** Fights before a sponsor will make another offer: after you turn them down, or after a deal's done (kept or broken). */
export const COOLDOWN = { declined: 5, kept: 2, broken: 10 };

export interface Deal {
  sponsor: string;
  /** Fights since signing, and the shout-outs given in them. */
  fought: number;
  shouted: number;
}

export interface Sponsorships {
  deals: Deal[];
  /** Sponsors waiting on an answer. */
  offers: string[];
  /** Per sponsor: the number of fights you need on your record before they'll offer again. */
  cooldown: Record<string, number>;
}

export function newSponsorships(): Sponsorships {
  return { deals: [], offers: [], cooldown: {} };
}

/** Shout-outs still owed on a deal, and fights left to give them in. */
export function dealProgress(d: Deal): { owed: number; left: number } {
  const s = SPONSOR_INDEX[d.sponsor];
  return { owed: Math.max(0, s.shoutOuts - d.shouted), left: s.fights - d.fought };
}

/** New offers from sponsors who want you now: popular enough, not on a deal or cooling off, with room for another deal. */
export function newOffers(s: Sponsorships, popularity: number, fights: number): Sponsorships {
  if (s.deals.length + s.offers.length >= MAX_DEALS) return s;
  const busy = new Set([...s.deals.map((d) => d.sponsor), ...s.offers]);
  // The biggest brand that wants you comes calling first.
  const next = SPONSORS.filter((x) => x.popularity <= popularity && !busy.has(x.id) && (s.cooldown[x.id] ?? 0) <= fights).pop();
  return next ? { ...s, offers: [...s.offers, next.id] } : s;
}

export function signDeal(s: Sponsorships, id: string): Sponsorships {
  if (!s.offers.includes(id) || s.deals.length >= MAX_DEALS) return s;
  return { ...s, offers: s.offers.filter((x) => x !== id), deals: [...s.deals, { sponsor: id, fought: 0, shouted: 0 }] };
}

export function declineDeal(s: Sponsorships, id: string, fights: number): Sponsorships {
  return { ...s, offers: s.offers.filter((x) => x !== id), cooldown: { ...s.cooldown, [id]: fights + COOLDOWN.declined } };
}

export interface DealsSettled {
  sponsorships: Sponsorships;
  /** Cash in (retainers and shout-out pay) and out (fines). */
  paid: number;
  fined: number;
  popularity: number;
  /** What happened, for the notices: bounced payments, kept and broken deals. */
  news: { from: string; text: string }[];
}

/**
 * A fight's done, and the mic's been used (or there was no mic: it only comes with a finish): every deal counts the fight, the sponsor you shouted out (if any)
 * pays, and deals that are kept or can't be kept any more end. `roll` is a random number for Crypto.con's cheque.
 */
export function settleDeals(s: Sponsorships, shoutedFor: string | null, fights: number, roll: number): DealsSettled {
  let paid = 0;
  let fined = 0;
  let popularity = 0;
  const news: DealsSettled["news"] = [];
  const cooldown = { ...s.cooldown };
  const deals: Deal[] = [];
  for (const d of s.deals) {
    const sp = SPONSOR_INDEX[d.sponsor];
    const shouted = d.sponsor === shoutedFor;
    // The retainer comes in every fight, whatever happens on the mic.
    paid += sp.retainer;
    const next = { ...d, fought: d.fought + 1, shouted: d.shouted + (shouted ? 1 : 0) };
    if (shouted) {
      if (sp.bounce && roll < sp.bounce) news.push({ from: sp.name, text: `Your ${money(sp.pay)} from ${sp.name} bounced. "Liquidity event," apparently. It still counts toward the deal.` });
      else paid += sp.pay;
    }
    const { owed, left } = dealProgress(next);
    if (owed === 0) {
      cooldown[d.sponsor] = fights + COOLDOWN.kept;
      news.push({ from: sp.name, text: `Deal done: ${plural(sp.shoutOuts, "shout-out")}, as promised. ${sp.name} will be in touch about another.` });
    } else if (owed > left) {
      fined += sp.pay * BROKEN_FINE;
      popularity -= BROKEN_POP;
      cooldown[d.sponsor] = fights + COOLDOWN.broken;
      news.push({ from: sp.name, text: `You promised ${sp.name} ${plural(sp.shoutOuts, "shout-out")} in ${sp.fights} fights, and you can't make it now. They're pulling the deal and fining you ${money(sp.pay * BROKEN_FINE)}. The fans heard about it (−${BROKEN_POP} popularity).` });
    } else deals.push(next);
  }
  return { sponsorships: { ...s, deals, cooldown }, paid, fined, popularity, news };
}

/** A sponsor's offer, as they put it: the flat fee, the shout-out pay, and what you promise them. */
export function sponsorOffer(sp: Sponsor): string {
  return `"${sp.pitch}" ${sp.name} wants you on their books. They'll pay you a flat fee of ${money(sp.retainer)} every fight while the deal's on, win or lose, shout-out or not. On top of that, ${money(sp.pay)}${sp.bounce ? " (if it clears)" : ""} for every shout-out on the mic after a finish. In return you promise them ${plural(sp.shoutOuts, "shout-out")} in your next ${sp.fights} fights; miss that and it's a ${money(sp.pay * BROKEN_FINE)} fine.`;
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function money(n: number): string {
  return `$${n.toLocaleString("en-US")}`;
}
