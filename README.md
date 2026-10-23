# King of the Hexagon

Simultaneous-commit hex-grid MMA strategy game. Play against a bot in the browser, or run bot-vs-bot simulations for balance.

```sh
npm install
npm run dev        # browser game at http://localhost:5173 (add ?vs=0 to skip the opponent picker)
npm run sim 500 1  # bot-vs-bot: [games] [seed]
npm run sim:styles 300 1  # the four fighting styles round robin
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
  rulesets.ts   MMA / Boxing / Wrestling: the legal cards in each, the sport decks, boxing's count (GameConfig.ruleset)
  index.ts      public surface

src/ai/       Bots. Depend only on src/engine.
  randomBot.ts    uniform over legal commits
  heuristicBot.ts scores commits vs. a guess of the opponent's final hex
  styleBots.ts    Karate / Boxer / Muay Thai / Wrestler: heuristic bot + per-card style + trimmed deck + signature moves

src/ui/       React renderer. Knows nothing about rules beyond calling the engine.
  commitBuilder.ts  turns clicks into a Commit (pure, testable)
  lessons.ts        the tutorial courses: per-lesson setup, Coach's scripted play, spotlight tips, and the commit check
  Tutorial.tsx      the spotlight overlay: dims everything but the element a tip points at, and swallows other clicks
  Board.tsx / Hand.tsx / App.tsx
  EventLog.tsx      the fight log, written as commentary ("the cutman patches everyone up: +5 head, body and legs"); Rules.tsx keeps the precise version

src/match/    The Match interface the fight screen plays against: a bot (botMatch), a friend, or the tutorial coach.
src/net/      Play-a-friend over WebRTC (PeerJS). protocol.ts is the wire format; peerMatch.ts hosts/joins.

sim/simulate.ts   bot-vs-bot statistics (win rate, KO rate, landed/whiffed/countered per game)
sim/styles.ts     the four styles round robin, both corners: win rates and how fights end
sim/ground.ts     the ground game: time on the mat, how long trips last, mount, getups and how trips end
sim/sports.ts     boxing and wrestling bot-vs-bot: every fight ends, no illegal cards, how they end
```

## Career paths

A new career picks a path (`src/career/sport.ts`). **MMA (Classic)** starts in the amateurs. **Boxing** (punches only, the clinch
and dirty boxing allowed, no ground; no hitting a downed fighter, and staying down a turn is a count-out KO) and **Wrestling**
(only takedowns standing, trips in the clinch, no strikes on the ground; hold mount at the end of 3 turns in a row and it's a
pin, `PIN_COUNT`) start on a ladder of opponents outside the circuit, each
tougher than the last, while the cards go on without you (`Circuit.away`). Purses, XP, gyms and time work as in MMA; your loadout
fights with only its legal cards, topped up from the legal moves you know. A loss sends you to MMA: the amateurs if it was one of
your first 3 fights, the regionals (prospect's deal) after that. 3 wins in a row earns a standing regional offer. 10 boxing wins
and the next opponent is Money Maywezzer; 10 wrestling wins and it's a gold medal match with Joniel Cormes (both 5 rounds,
60 health). Beat either for $1,000,000, the belt or the gold, a secret achievement, and a move to the regionals.

Start out wrestling and every 4 years (2028, 2032...) the **World Wrestling Championships** invite you, wherever your career
has got to (`Career.worlds`). Entering takes your next fight's place; then it's a 4-round bracket under wrestling rules, back to
back, from a regional-level opponent in the round of 16 up to a "unicorn" (88-98 health, almost no tells, 5 rounds) in the
final. Each round won pays its prize ($10k, $25k, $60k, $250k for gold); a loss or a draw puts you out, with bronze for the
semis and silver for the final.

```
```

## Gym mode

Run a gym instead of fighting (`src/career/gymMode.ts`, `src/ui/GymHub.tsx`, its own save slot next to the career's). The
circuit is a career's with you on none of its cards (`Circuit.away`). Hire up to 3 CPU fighters from any league (four times
their league's base purse, more for winners, contenders and champions) and book a card: `signBout`'s `managed` set puts all
of them on it, each matched with the nearest-ranked fighter who isn't a gym-mate, and leaves their bouts to you. Fight each one
yourself (your fighter's build and loadout against the opponent's style bot), watch it (`watchMatch`: both corners are bots,
and the fight screen plays the turns itself, with a skip to the end), or let it play out. Once they're all done the rest of
the card is fought (`completeManagedCard`) and you take a cut of every purse: 10% to start, raised to 15% and then 20% (`CUTS`). Upgrade the gym (`GYM_LEVELS`) to teach harder
moves, earn more XP a fight, and get more training points (+1 health, stamina or an area, with potential raised to match).
`npm run sim:gym 40` plays a gym out with every bout left to play out.

## Tutorial

Two courses (`TutorialKind`), chosen from the home menu's Tutorials picker or `?tutorial=advanced` (any other value
opens the basics). **Basics** is one continuous fight — step and jab, circle, counter, clinch, knee on the cage, trip,
pass to mount, ground and pound, block the getup — after which the player can finish the fight or start **Advanced**:
standalone drills for the quirks (head movement, speed and stun, the jab combo, sweeps and walking into them, lunge + takedown,
knockdowns and debuffs, punching a downed fighter, standing up, a submission finish).

- `src/ui/lessons.ts`: one `Lesson` per turn. `setup` deals fixed hands (drills also reset hexes, phase and
  conditions via `scene`), `coach` is Coach's scripted play, `intro` / `outro` are short read-and-Next tips, and `act`
  returns the next thing to click given the half-built commit (`actTip` adds the Commit step). `check` gates Commit,
  so a lesson can only go the way its tips describe. Tips point at elements by their `data-tut` key (`attack-0`,
  `rest`, `hex-0,-1`, `token-1`, `hp-1`, `areas-1`, `commit`…).
- `src/ui/Tutorial.tsx`: the `Spotlight` overlay. It tracks the lit elements every frame, cuts hex-shaped holes for
  board hexes, places the bubble on whichever side covers least of the target and the fighters, and blocks clicks on
  everything else.
- `src/match/tutorialMatch.ts`: plays `lesson.coach` for `state.turn`, falling back to the heuristic bot once the
  lessons run out, the player skips (`Match.endScript`), or a scripted play is illegal.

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
- **Phases**: `standing`, `clinch` and `ground`, each with its own decks. On a phase change both hands are discarded and redrawn from the new phase's piles, so you never hold a wrong-phase card. `state.top` is the top fighter on the ground and the dominant fighter in the clinch.
  A landed **Takedown** (fastest attack; cancels the opponent's strike; stopped by the **Sprawl** guard or by moving) takes the fight to the ground with the attacker on **top**.
  A **Getup** (ground movement, either fighter, 2 stamina) brings it back to standing unless the opponent holds a **Block Getup** guard.
- **Rounds** (`rounds` 3 or 5 × `turnsPerRound` 10): between rounds both fighters go back to their corners (their opening hexes, on opposite sides of the cage), standing, guards drop, each body area gets +`areaRoundRegen` (5, capped at 10), each fighter gets +`roundStamina` (10, capped at `maxStamina`) and debuffs clear. Overall health never regenerates. `?rounds=5` pre-selects 5 rounds; in a friend match the host's choice is sent in the `hello` message.
- **Clock, stats, sound** (UI only): each round shows as a 5:00 clock (`ROUND_SECONDS` in `src/ui/stats.ts`, 30 s per turn). Fight stats are derived from the event log (`computeStats`), shown by the Stats button and automatically at each round break. Sounds are synthesized with Web Audio in `src/ui/sound.ts` (bell, ten-second clapper, impacts timed to the board replay); the 🔊 button mutes and is remembered per browser.
- **Body areas**: head / body / legs, `areaHealth` 10 each, separate from overall health. Head/body/leg strikes (GnP → head) damage the matching area too, blocked damage included; grapples and subs hit no area. An area at 0 resets to `areaKnockdownReset` (5) and sets `broken[area]` for the round: **rocked** (head — landed punches crit), **winded** (body — no end-of-turn regen, only Rest), **hobbled** (legs — -1 attack speed, no Lunge). Standing or in the clinch it's also a **knockdown** (a clinch knockdown returns to standing); on the ground only the debuff applies.
- **Knockdown**: the downed fighter plays no attacks or movement cards — only the cardless **Stand Up** slot (`standUpStamina` 2, resolves with movement), Rest, and guards. The opponent may only use `strike: "punch"` attacks (kicks on a downed fighter are illegal; no takedown/clinch). A punch that reaches a fighter who stayed down takes the fight to the ground with the puncher on top: **in mount** if it landed clean, just on top if it was countered or blocked (guards work on the canvas; Head Movement doesn't).
- **Top / bottom** (ground): **Ground and Pound** is top-only. **Pass** (2 stamina): top in guard → **mount** (GnP crits; the bottom fighter can't Sub, and a timed guard against the mounted fighter's strike is a plain full **block** — no counter damage, no whiff cost; no further pass); bottom in guard → reversal; bottom under mount → escape back to guard. **Block Pass** stops any pass. Getup works from any position.
- **Clinch**: the standing **Clinch** attack (stopped by Sprawl) makes the clincher dominant and drives the victim straight back until they're on the cage. Clinch attacks always reach and are solo: Dirty Boxing (punch, head), Elbow (head), Knee (body), Foot Stomp (legs; free, speed 9, no whiff, no stun), Trip (→ ground, tripper on top; stopped by Defend Trip). The dominant fighter's strikes crit on a fighter pinned against the cage. Guards: Defend Head / Defend Body / Defend Trip / Defend Pass (dominant only). Movement: **Clinch Pass** (pinned fighter only — dominance and hexes swap, so the newly pinned fighter is on the cage; stopped by Defend Pass) and **Break Away** (either, back to standing, unblockable).
- **Head Movement** (standing guard `slip`): head strikes that reach you are slipped (the attacker whiffs and pays the whiff stamina), guard stays; anything else lands as a crit and drops it. Slipping a strike sets `counterReady`: the next turn, the slipper's clean hits crit (cleared after that turn, and at the bell).
- **Stalemates**: simultaneous *conflicting* state changes cancel out — both takedowns / clinches / trips landing, both fighters passing, or a getup / break against a pass. Damage still trades; nothing else happens. Both Subs landing clean is a struggle: instead of the drain, both lose `subStruggleStamina` (3), and nobody taps. (Movement into the same hex works the same way: both stop.)
- **Range**: attacks only hit the 6 adjacent hexes. An attack is played on an *anchor* hex; its `width` (1 / 2 / 3) says how many hexes the arc covers, **starting at the anchor and sweeping across the attacker's front**: aimed right of the facing line (toward the opponent) it travels ccw, aimed left it travels cw, aimed straight ahead the player chooses. The board draws the strike's arrow.
  - **Caught passing**: a mover who crosses any arc hex while travelling *against* the sweep is hit even if they end outside the arc. Moving *with* the sweep and out of it escapes.
  - **Crit** (`critMultiplier`, 1.5×) on a clean hit when: the victim moved *into* the strike (closed distance, or moved against the sweep); the attacker slipped a strike last turn; the victim shows Head Movement and it isn't a head strike; the victim is rocked and it's a punch; it's GnP from mount; or it's the dominant fighter's clinch strike on a fighter pinned to the cage. Blocks/counters never crit.
  - **Reach**: a card's `range` (default 1) extends the arc outward — the Jab has range 2, so it hits the aimed hex and the one behind it. In the clinch and on the ground the fighters are locked together, so those attacks always reach.
  - **Knockback** (`knockback`, hexes): a clean hit shoves the victim straight back, but **only from touching range** — the Push Kick reaches 2, and thrown at reach it just hits rather than opening up distance that's already there. The cage stops the shove; a fighter shoved before their own not-yet-resolved strike re-aims it from where they land.
- **Hand**: 3 attack, 3 defense, 2 movement — separate piles, refill after each turn. You are never dealt two of the same defense or movement card.
- **Rest**: always available, takes one movement slot, +1 stamina (of 20). Everyone also regains 2 stamina at the end of each turn.
- **Commit** (both players, secretly, each turn): one of
  - **Attack** — 1 attack card; your guard drops. Standing only: straights (`width: 1`) may add one movement slot of any kind; hooks and sweeps only a Circle. The move resolves first and the anchor is relative to the destination. Clinch and ground attacks are always solo. A `combo` card (the Jab) may add a `followUp` strike (any other card with a `strike`, from the same origin, obeying the same movement rule): both are paid for, each resolves at its own speed, and if an earlier strike knocks the opponent down the rest of the combo is cancelled ("they're down") rather than pouncing that same turn.
  - **Move + Defend** — 1 movement slot (card or Rest) + 1 defense card.
  - **Double move** — 2 movement slots (two different cards, card + Rest, or Rest + Rest), resolved in order.
- **Resolution order**: movement step 1 (simultaneous, same-hex collisions stop both) → movement step 2 → attacks fastest-first: arc check (miss = whiff, extra stamina loss) → defense check → damage → phase transitions. Every attack except the Jab and Foot Stomp has `stun`: a clean hit cancels the opponent's slower attack in the same turn.
- **Guard is a state**: a defense card sets your (public) guard, which persists until an attack reaches you, you attack, or the phase changes.
  - Existing matching guard → **block**: half damage, guard drops.
  - Matching guard played *this turn* → **counter** (the engine's `attackParried` event): no damage, attacker takes the card's counter damage plus its whiff penalty, guard stays.
  - Standing guards: High / Body / Check / Sprawl / Head Movement. Clinch guards: Defend Head / Body / Trip / Pass. Ground guards: Block (vs GnP), Sub Block, Block Getup, Block Pass (timed → the mover is also drained).
- **Submission** (costs 6 stamina): a clean Sub drains 5 stamina; if that leaves the defender at 0 (checked before end-of-turn regen), they tap. Subs are a grind — drain them down, then finish.
- **Win**: KO (health 0), submission, or the judges' decision after the last round. Three judges score every round on
  the 10-point must system (10-9 to the round's winner, 10-8 for a beating, 10-10 if dead even). A round goes to the
  first of these that separates the fighters: knockdowns (unless the other fighter did far more damage), damage,
  strikes landed, control time, striking accuracy. Rex Knuckles leans on damage, Greta Grappleton moves takedowns,
  passes, sub attempts and control up to right after knockdowns, and M'al Mamato goes by the book, except that half
  the time he hands one or more rounds to the wrong fighter.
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
Deeper ground positions (side control, back mount), clinch positions beyond dominant / pinned, deck building / fighter selection, fighter stats (reach, speed, chin), stance, multiplayer.
