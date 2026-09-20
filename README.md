# MMA Cards

Simultaneous-commit hex-grid MMA card game. Play against a bot in the browser, or run bot-vs-bot simulations for balance.

```sh
npm install
npm run dev        # browser game at http://localhost:5173
npm run sim 500 1  # bot-vs-bot: [games] [seed]
npm run typecheck
```

## Layout — designed to be pulled apart

```
src/engine/   Fight engine. Pure TypeScript, zero DOM/React. Copy this folder anywhere.
  hex.ts        axial hex math, board generation
  types.ts      Card / FighterState / Commit / GameState / GameEvent
  cards.ts      card data + default deck lists (tune balance here)
  rng.ts        seeded PRNG (mulberry32) — fights are replayable
  deck.ts       draw / reshuffle
  rules.ts      legality: arcs, move destinations, commit validation, enumerateCommits
  resolve.ts    resolveTurn(state, [commitA, commitB]) → next state  (the whole turn)
  game.ts       createGame(), DEFAULT_CONFIG
  index.ts      public surface

src/ai/       Bots. Depend only on src/engine.
  randomBot.ts    uniform over legal commits
  heuristicBot.ts scores commits vs. a guess of the opponent's final hex

src/ui/       React renderer. Knows nothing about rules beyond calling the engine.
  commitBuilder.ts  turns clicks into a Commit (pure, testable)
  Board.tsx / Hand.tsx / EventLog.tsx / App.tsx

sim/simulate.ts   bot-vs-bot statistics (win rate, KO rate, landed/whiffed/parried per game)
```

Engine contract: `createGame(opts)` → `GameState`; each turn `resolveTurn(state, [c0, c1])` returns a new state (input is never mutated) with events appended to `state.log`. Everything the UI or a server needs is derivable from `GameState` plus the `rules.ts` helpers.

## Rules (v1, standing only)

- **Board**: hex grid, radius 3 (37 hexes). Outer ring is the cage.
- **Range**: attacks only hit the 6 adjacent hexes. An attack is played on an *anchor* hex; its `width` (1 / 2 / 3) says how many adjacent hexes the arc covers. Width-2 arcs pick a sweep direction (cw / ccw).
- **Hand**: 3 attack, 2 defense, 2 movement — separate piles, refill after each turn.
- **Commit** (both players, secretly, each turn): one of
  - **Attack** — 1 attack card. You don't move and your guard drops.
  - **Move + Defend** — 1 movement + 1 defense card.
  - **Double move** — 2 different movement cards, resolved in order.
- **Resolution order**: movement step 1 (simultaneous, same-hex collisions stop both) → movement step 2 → attacks fastest-first: arc check (miss = whiff, extra stamina loss) → defense check → damage. A clean `stun` hit cancels a slower attack in the same turn.
- **Guard is a state**: a defense card sets your (public) guard, which persists until an attack reaches you or you attack.
  - Existing matching guard → **block**: half damage, guard drops.
  - Matching guard played *this turn* → **parry**: no damage, attacker takes the card's counter damage plus its whiff penalty, guard stays.
- **Win**: health to 0 (KO) or higher health after 40 turns (decision). Fighters are identical for now.

## Deploying to Hostinger

`dist/` is committed on purpose: Hostinger's hPanel Git integration checks the repo out into
`public_html` and does not run a build. The root `.htaccess` rewrites every request into `dist/`.

```sh
npm run deploy   # build, commit everything, push → Hostinger webhook pulls it
```

One-time setup in hPanel: Advanced → Git → add this repo (branch `main`, path `public_html`),
then add the webhook URL it gives you to the GitHub repo (Settings → Webhooks, push events).

## Not built yet
Clinch and ground phases, deck building / fighter selection, fighter stats (reach, speed, chin), stance, multiplayer.
