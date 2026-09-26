// Your deal with the regional promotion: how many fights it's for, and how many of them you have to win to be offered
// another. Fall short and you're cut, and that's the end of the career. The champion's deal is guaranteed.

export type ContractKind = "prospect" | "ranked" | "champion";

export const CONTRACTS: Record<ContractKind, { label: string; fights: number; /** Wins needed to be offered another. */ keep: number }> = {
  prospect: { label: "Prospect's deal", fights: 3, keep: 1 },
  ranked: { label: "Ranked deal", fights: 5, keep: 2 },
  champion: { label: "Champion's deal", fights: 5, keep: 0 },
};

/** Break into the top 10 (#10 or better, the champion included) and you're offered a ranked deal straight away. */
export const TOP_TEN = 10;
/** The champion's purse goes up by half for every successful defense. */
export const DEFENSE_BONUS = 0.5;

export interface Contract {
  kind: ContractKind;
  /** Fights fought on it so far, and how many of those were won. */
  fought: number;
  wins: number;
}

export function newContract(kind: ContractKind): Contract {
  return { kind, fought: 0, wins: 0 };
}

/** The deal your standing earns: the champion's, a ranked one in the top 10, or a prospect's. `rank` is 0 for the top spot. */
export function contractFor(rank: number, champion: boolean): ContractKind {
  return champion ? "champion" : rank < TOP_TEN ? "ranked" : "prospect";
}

/** Fights left on a deal. */
export function fightsLeft(k: Contract): number {
  return CONTRACTS[k.kind].fights - k.fought;
}

/**
 * Your deal after a fight on it. Winning the belt, or breaking into the top 10 on a prospect's deal, gets you the better
 * deal straight away. Otherwise the fight counts towards this one, and when it runs out you're offered the deal your
 * standing earns if you won enough on it, or cut if you didn't.
 */
export function afterFight(k: Contract, o: { won: boolean; rank: number; champion: boolean }): { contract: Contract; cut: boolean } {
  const done = { ...k, fought: k.fought + 1, wins: k.wins + (o.won ? 1 : 0) };
  const expired = done.fought >= CONTRACTS[k.kind].fights;
  if (o.champion && (k.kind !== "champion" || expired)) return { contract: newContract("champion"), cut: false };
  if (k.kind === "prospect" && o.rank < TOP_TEN) return { contract: newContract("ranked"), cut: false };
  if (!expired) return { contract: done, cut: false };
  if (done.wins < CONTRACTS[k.kind].keep) return { contract: done, cut: true };
  return { contract: newContract(contractFor(o.rank, o.champion)), cut: false };
}
