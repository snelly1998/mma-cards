// Gym mode played out with every bout left to play out: hiring amateurs, purses, cuts and upgrades, card by card.
import { activeAt, bookCard, cantHire, CUTS, GYM_LEVELS, hire, hireFee, newGym, raiseCut, simAll, upgrade } from "../src/career/gymMode";
import { fighter } from "../src/career/circuit";

const turns = Number(process.argv[2] ?? 30);
let g = newGym("Test Gym", { country: "Ireland", region: "Leinster" });
for (const f of activeAt(g.circuit, "amateur").reverse()) if (!cantHire(g, f.id)) g = hire(g, f.id);
console.log("hired", g.roster.map((f) => fighter(g.circuit, f.id)!.name), "cash", g.cash, "fees", activeAt(g.circuit, "amateur").map((f) => hireFee(g.circuit, f.id)).join(","));
for (let i = 0; i < turns; i++) {
  g = bookCard(g);
  const bouts = g.bouts?.length ?? 0;
  g = simAll(g);
  const cut = CUTS[(g.cutLevel ?? 0) + 1];
  if (cut && g.cash >= cut.cost) g = raiseCut(g);
  else if (GYM_LEVELS[g.level + 1] && g.cash >= GYM_LEVELS[g.level + 1].cost) g = upgrade(g);
  while (g.roster.length < 3) {
    const pick = activeAt(g.circuit, "amateur").find((f) => !cantHire(g, f.id));
    if (!pick) break;
    g = hire(g, pick.id);
  }
  console.log(i, "bouts", bouts, "cash", g.cash, "lvl", g.level, "cut", g.cutLevel ?? 0, g.roster.map((f) => `${fighter(g.circuit, f.id)!.level}:${f.wins}-${f.losses} xp${f.moves.xp}`).join(" | "));
}
console.log("notices", g.notices.length, g.notices.slice(-3).map((n) => n.text));
