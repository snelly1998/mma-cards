# King of the Hexagon

Simultaneous-commit hex-grid MMA card game. Play against a bot in the browser, or run bot-vs-bot simulations for balance.

```sh
npm install
npm run dev        # browser game at http://localhost:5173 (add ?vs=0 to skip the opponent picker)
npm run sim 500 1  # bot-vs-bot: [games] [seed]
npm run typecheck
node scripts/screenshot.mjs 390 800 out.png   # layout check (needs `vite preview --port 5198` running)
```

The full rules are in the game under **How to play** (`src/ui/Rules.tsx`), which reads its numbers from the engine config and card data.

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
  Tutorial.tsx      the lesson script (text + the check each lesson's commit must pass) and the coaching card
  Board.tsx / Hand.tsx / EventLog.tsx / App.tsx

src/match/    The Match interface the fight screen plays against: a bot (botMatch), a friend, or the tutorial coach.
src/net/      Play-a-friend over WebRTC (PeerJS). protocol.ts is the wire format; peerMatch.ts hosts/joins.

sim/simulate.ts   bot-vs-bot statistics (win rate, KO rate, landed/whiffed/parried per game)
```

## Tutorial

The lessons also highlight what to click next — the card, then the hexes — recomputed from the half-built commit
(`Lesson.highlight` in `src/ui/Tutorial.tsx`, rendered as `.card.hint` / `.hint-outline`).

`src/match/tutorialMatch.ts` deals both fighters fixed opening hands, starts them three hexes apart, and scripts
Coach for three turns (step in · straight at the hex you're on · straight at your head), falling back to the
heuristic bot if a scripted play is ever illegal. `src/ui/Tutorial.tsx` holds the matching lessons: coaching pages
before the turn, a one-line task while the board is live, and a debrief after it resolves. Each lesson's `check`
gates the Commit button, so the fight can only go the way the text describes — including requiring the strike to
actually reach Coach, or the debrief would be describing a punch that missed. `?tutorial=1` opens it directly.

## Playing a friend

Both browsers run the full engine; only each turn's commit (and chat) crosses the wire, over a direct WebRTC
connection brokered by PeerJS's public signalling server — no backend of our own. One player clicks **Create game**
and shares the 6-character code; the other enters it and clicks **Join**. The host is fighter 0 and picks the seed,
so both sides deal identical decks. Each side sends a digest of its state with every commit; on a mismatch the host's
state wins and is re-sent. There's no anti-cheat: the opponent's hand is in your browser's memory, just not shown.

WebRTC can fail on strict NATs; if that turns out to matter, the next step is a self-hosted `peerjs-server` (needs a
VPS) or a small WebSocket relay behind the same `Match` interface.

Engine contract: `createGame(opts)` → `GameState`; each turn `resolveTurn(state, [c0, c1])` returns a new state (input is never mutated) with events appended to `state.log`. Everything the UI or a server needs is derivable from `GameState` plus the `rules.ts` helpers.

## Rules (v1)

- **Board**: hex grid (radius set in `DEFAULT_CONFIG`). Outer ring is the cage.
- **Phases**: `standing` and `ground`, each with its own decks. On a phase change both hands are discarded and redrawn from the new phase's piles, so you never hold a wrong-phase card.
  A landed **Takedown** (fastest attack; cancels the opponent's strike; stopped by the **Sprawl** guard or by moving) takes the fight to the ground with the attacker on **top**.
  A **Getup** (ground movement, either fighter) brings it back to standing unless the opponent holds a **Block Getup** guard.
- **Top / bottom** (ground only): **Ground and Pound** is top-only. **Pass** (ground movement) is bottom-only and reverses position unless the opponent holds **Block Pass**. Submission and Getup work from either position.
- **Stalemates**: simultaneous *conflicting* state changes cancel out — both takedowns landing, both Subs landing clean, or a getup against a pass. Damage still trades; nothing else happens. (Movement into the same hex works the same way: both stop.)
- **Range**: attacks only hit the 6 adjacent hexes. An attack is played on an *anchor* hex; its `width` (1 / 2 / 3) says how many hexes the arc covers, **starting at the anchor and sweeping across the attacker's front**: aimed right of the facing line (toward the opponent) it travels ccw, aimed left it travels cw, aimed straight ahead the player chooses. The board draws the strike's arrow.
  - **Caught passing**: a mover who crosses any arc hex while travelling *against* the sweep is hit even if they end outside the arc. Moving *with* the sweep and out of it escapes.
  - **Crit** (`critMultiplier`, 1.5×): a clean hit on a fighter who moved *into* the strike — closed distance on the attacker, or moved against the sweep. Blocks/parries never crit.
  - **Reach**: a card's `range` (default 1) extends the arc outward — the Jab has range 2, so it hits the aimed hex and the one behind it. On the ground the fighters are locked together, so ground attacks always reach.
  - **Knockback** (`knockback`, hexes): a clean hit shoves the victim straight back, but **only from touching range** — the Push Kick reaches 2, and thrown at reach it just hits rather than opening up distance that's already there. The cage stops the shove; a fighter shoved before their own not-yet-resolved strike re-aims it from where they land.
- **Hand**: 3 attack, 3 defense, 2 movement — separate piles, refill after each turn. You are never dealt two of the same defense or movement card.
- **Rest**: always available, takes one movement slot, +1 stamina. Everyone also regains 1 stamina at the end of each turn.
- **Commit** (both players, secretly, each turn): one of
  - **Attack** — 1 attack card; your guard drops. Standing only: straights (`width: 1`) may add one movement slot of any kind; hooks and sweeps only a Circle. The move resolves first and the anchor is relative to the destination. Ground attacks are always solo.
  - **Move + Defend** — 1 movement slot (card or Rest) + 1 defense card.
  - **Double move** — 2 movement slots (two different cards, card + Rest, or Rest + Rest), resolved in order.
- **Resolution order**: movement step 1 (simultaneous, same-hex collisions stop both) → movement step 2 → attacks fastest-first: arc check (miss = whiff, extra stamina loss) → defense check → damage → phase transitions. Every attack except the Jab has `stun`: a clean hit cancels the opponent's slower attack in the same turn.
- **Guard is a state**: a defense card sets your (public) guard, which persists until an attack reaches you, you attack, or the phase changes.
  - Existing matching guard → **block**: half damage, guard drops.
  - Matching guard played *this turn* → **parry**: no damage, attacker takes the card's counter damage plus its whiff penalty, guard stays.
  - Standing guards: High / Body / Check / Sprawl. Ground guards: Block (vs GnP), Sub Block, Block Getup, Block Pass (timed → the mover is also drained).
- **Submission**: a clean Sub drains 3 stamina; if that leaves the defender at 0 (checked before end-of-turn regen), they tap. Subs are a grind — drain them down, then finish.
- **Win**: KO (health 0), submission, or higher health after `maxTurns` (decision).
- **Difficulty** (bot health): Glass Joe 20 · Standard 30 · Underdog 40. `?difficulty=glass|standard|underdog` pre-selects it.

## Deploying to Hostinger

`dist/` is committed on purpose: Hostinger's hPanel Git integration checks the repo out into
`public_html` and does not run a build. The root `.htaccess` rewrites every request into `dist/`.

```sh
npm run deploy   # build, commit everything, push → Hostinger webhook pulls it
```

One-time setup in hPanel: Advanced → Git → add this repo (branch `main`, path `public_html`),
then add the webhook URL it gives you to the GitHub repo (Settings → Webhooks, push events).

## Not built yet
Clinch phase, ground positional hierarchy (guard → mount etc.), deck building / fighter selection, fighter stats (reach, speed, chin), stance, multiplayer.
