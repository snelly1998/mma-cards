import { ATTACKS, BODY_WEAR, BODY_WEAR_MAX, DEFAULT_CONFIG, DEFENSES, HOBBLED_SPEED_PENALTY, LIVER_WEAR, MOVEMENTS, ROUND_FORMATS } from "../engine";
import type { DefenseCard } from "../engine";
import { DIFFICULTIES } from "./difficulties";
import { ROUND_SECONDS, formatClock } from "./stats";

const sub = ATTACKS.find((a) => a.id === "sub")!;
const imanari = ATTACKS.find((a) => a.id === "imanari_roll")!;
const cfg = DEFAULT_CONFIG;
const list = (names: string[]) => names.join(", ");
const standing = ATTACKS.filter((a) => a.phase === "standing");
const straights = list(standing.filter((a) => a.width === 1).map((a) => a.name));
const reachy = list(standing.filter((a) => (a.range ?? 1) > 1).map((a) => `${a.name} reaches ${a.range}`));
const pushers = standing.filter((a) => a.knockback);
const leapers = standing.filter((a) => a.leaps);
const punches = list(standing.filter((a) => a.strike === "punch").map((a) => a.name));
const kicks = list(standing.filter((a) => a.strike === "kick").map((a) => a.name));
const clinchCard = ATTACKS.find((a) => a.id === "clinch")!;
const clinchAttacks = ATTACKS.filter((a) => a.phase === "clinch");
const card = (id: string) => [...ATTACKS, ...DEFENSES, ...MOVEMENTS].find((c) => c.id === id)!;
const names = (phase: string, kind: "defense" | "movement") =>
  list((kind === "defense" ? DEFENSES : MOVEMENTS).filter((c) => c.phase === phase).map((c) => c.name));
const critPct = Math.round((cfg.critMultiplier - 1) * 100);
const blockPct = Math.round(cfg.blockMultiplier * 100);
const speed = (id: string) => ATTACKS.find((a) => a.id === id)!.speed;
const drain = (id: string) => (card(id) as DefenseCard).counterStamina;
const turnSeconds = ROUND_SECONDS / cfg.turnsPerRound;

const SECTIONS: [string, string][] = [
  ["turn", "The turn"], ["range", "Range & arcs"], ["order", "Resolution"], ["guards", "Guards"], ["crits", "Crits"],
  ["rounds", "Rounds"], ["areas", "Body & knockdowns"], ["clinch", "Clinch"], ["ground", "Ground"], ["stalemates", "Stalemates"], ["winning", "Winning"],
];

export function Rules({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>How to play</h2>
          <button className="small" onClick={onClose}>Close</button>
        </div>
        <div className="modal-body">
          <p className="muted">
            {SECTIONS.map(([id, title], i) => (
              <span key={id}>
                {i > 0 && " · "}
                <a href={`#rules-${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`rules-${id}`)?.scrollIntoView({ behavior: "smooth" }); }}>{title}</a>
              </span>
            ))}
          </p>

          <h3 id="rules-turn">The turn</h3>
          <p>Both fighters secretly commit, then everything resolves at once. The fight moves between three phases — <strong>standing</strong>, the <strong>clinch</strong> and the <strong>ground</strong> — each with its own deck; on a phase change both fighters discard their hands and draw fresh ones for the new phase. Each turn you pick <strong>one</strong> of:</p>
          <ul>
            <li><strong>Attack</strong> — one attack card; your guard drops. Standing, you may add <strong>one movement slot</strong> to it: a <strong>straight</strong> ({straights}) goes with any movement or Rest; a <strong>hook or sweep</strong> only with a <strong>Circle</strong> — you swing as you come around. The move happens first and you throw from where you land. In the clinch and on the ground, attacks are always thrown on their own. <strong>Combo:</strong> a <strong>Jab</strong> can be followed by <strong>one more strike</strong> (a punch, or a kick, knee or elbow trained to level 3 in career mode) in the same turn: aim the Jab, then pick and aim the second card. Each strike costs its own stamina and lands at its own speed; if the Jab knocks them down, the second strike is held back. Only the Jab crits someone who walks into it: they walked into the Jab, not what came behind it.</li>
            <li><strong>Move + Guard</strong> — one movement slot plus one defense card.</li>
            <li><strong>Double move</strong> — two movement slots (two different cards, a card and Rest, or Rest twice).</li>
          </ul>
          <p><strong>Rest</strong> is always available, fills a movement slot, and gives +{cfg.restStamina} stamina. Everyone also regains {cfg.staminaRegen} stamina at the end of every turn (unless <em>winded</em>, or <em>ridden</em>: ending a turn on your back on the ground).</p>
          <p>Standing movement cards: <strong>Step</strong> (any adjacent hex), <strong>Circle</strong> (an adjacent hex at the same distance from the opponent), <strong>Lunge</strong> (two hexes in a straight line). You can't move onto the opponent's hex or off the board; the outer ring is the cage.</p>
          <p>Hover a card (on a phone, press and hold it, or tap its <strong>i</strong>) to see every number on it.</p>

          <h3 id="rules-range">Range and arcs</h3>
          <p>Standing attacks only reach the six hexes touching you. Play an attack on the hex you're aiming at; the card's shape decides how many neighbouring hexes it also covers:</p>
          <ul>
            <li><strong>Straight</strong> — the one hex you picked.</li>
            <li><strong>Hook</strong> — starts at that hex and sweeps one more hex across your front.</li>
            <li><strong>Sweep</strong> — starts at that hex and sweeps two more hexes across your front.</li>
          </ul>
          <p>Which way a hook or sweep travels depends on where you throw it from: aimed to your <strong>right</strong> (facing the opponent) it swings counter-clockwise; from your <strong>left</strong>, clockwise. Aimed straight at them, you pick. The board draws an <strong>arrow</strong> showing where the strike travels. If you move <em>against</em> the arrow through any hex of the arc, the strike catches you even if you end up outside it; moving <em>with</em> the arrow and out of the arc escapes.</p>
          <p>Most attacks reach one hex. A few have longer <strong>reach</strong> ({reachy}): the arc extends outward, so a reach-2 straight covers the aimed hex and the one behind it.</p>
          {pushers.length > 0 && (
            <p>
              <strong>Knockback</strong> — a clean {list(pushers.map((a) => a.name))} shoves them straight back a hex, but <em>only</em> when you're
              already touching. Thrown at reach it just hits. The cage stops the shove, and a fighter shoved before their own slower strike
              resolves ends up throwing it from further away.
            </p>
          )}
          {leapers.length > 0 && (
            <p>
              <strong>Leaping strikes</strong> ({list(leapers.map((a) => a.name))}) carry you a hex forward along their aim when thrown,
              landed or not, so from reach you end up touching. It never jumps into their hex, and landing closer can put you in range of
              their slower strike.
            </p>
          )}
          <p>If the opponent isn't in the arc after all movement resolves (and wasn't caught passing through it), you <strong>whiff</strong> and lose the card's whiff stamina. In the clinch and on the ground you're locked together, so attacks always reach.</p>

          <h3 id="rules-order">Order of resolution</h3>
          <ol>
            <li>First movement slot, both fighters at once — including a movement paired with an attack, and a Stand Up. If both aim for the same hex, both stop.</li>
            <li>Second movement slot.</li>
            <li>Attacks, fastest first. Arc check → guard check → damage. Every attack except the Jab and Foot Stomp <em>stuns</em>: a clean hit cancels the opponent's slower attack that turn, so a landed Cross (speed {speed("cross")}) stops an Overhand (speed {speed("overhand")}) but not a Jab (speed {speed("jab")}). A knockdown also cancels the downed fighter's slower attack.</li>
            <li>Submission drains, knockdown follow-ups, takedowns / clinches / trips, then getups, passes and breaks take effect.</li>
            <li>Stamina regen (+{cfg.staminaRegen}), redraw to {cfg.handSize.attack} attack / {cfg.handSize.defense} defense / {cfg.handSize.movement} movement. At the end of a round, the round break happens here.</li>
          </ol>

          <h3 id="rules-guards">Guards</h3>
          <p>A defense card sets your <strong>guard</strong> — a visible stance that stays up across turns. It drops when an attack reaches you, when you attack, or when the fight changes phase. Only one guard at a time, and you'll never be dealt two of the same guard (the same goes for movement cards).</p>
          <ul>
            <li><strong>Block</strong> — the matching guard was already up: {blockPct}% damage, no stun, guard drops.</li>
            <li><strong>Counter</strong> — you played the matching guard <em>this turn</em>: no damage, you hit back for the card's counter value, the attacker pays a whiff penalty, and your guard stays up.</li>
            <li><strong>Head Movement</strong> — a gamble rather than a block. Every head strike that reaches you is <strong>slipped</strong>: it misses, the attacker pays its whiff stamina, and the guard stays up. Slip a strike and you're set up to <strong>counter</strong>: next turn, every clean hit you land is a crit. Anything else — body, legs, takedown, clinch — lands as a <strong>crit</strong> and the guard drops. It's public, so expect them to go to the body.</li>
            <li><strong>Heavy counters</strong> (career moves: {list(DEFENSES.filter((d) => d.heavy).map((d) => d.name))}) — the same guards, dearer to play, and they hit back much harder on a counter. A big stamina bill for a read that doesn't come.</li>
          </ul>
          <p>Standing guards: {names("standing", "defense")}. Clinch guards: {names("clinch", "defense")}. Ground guards: {names("ground", "defense")}.</p>

          <h3 id="rules-crits">Crits</h3>
          <p>A crit does +{critPct}% damage. Blocks and counters never crit. A clean hit crits when:</p>
          <ul>
            <li>the victim moved <em>into</em> the strike — stepped toward a straight, or moved against a sweep's arrow;</li>
            <li>the attacker <strong>slipped</strong> a strike last turn — a free counter;</li>
            <li>the victim is showing <strong>Head Movement</strong> and it isn't a head strike;</li>
            <li>the victim is <strong>rocked</strong> and it's a punch ({punches}, Dirty Boxing, Ground and Pound);</li>
            <li>it's <strong>Ground and Pound</strong> from <strong>mount</strong>;</li>
            <li>it's a <strong>clinch strike by the dominant fighter</strong> on a fighter pinned against the cage.</li>
          </ul>

          <h3 id="rules-rounds">Rounds</h3>
          <p>Fights are <strong>3 or 5 rounds</strong> of {cfg.turnsPerRound} turns (you pick when you start). Each round is a <strong>{formatClock(ROUND_SECONDS)}</strong> clock, so every turn is {turnSeconds} seconds; the clapper sounds when the last turn of a round is next (the final {turnSeconds} seconds), and the bell ends the round. The fight stats (the <strong>Stats</strong> button, any time) pop up on their own between rounds. Between rounds both fighters go back to <strong>their corners</strong> (where they started the fight), standing, with no guard, and the corner goes to work: each body area recovers +{cfg.areaRoundRegen} (up to {cfg.areaHealth}), you get <strong>+{cfg.roundStamina} stamina</strong> (up to {cfg.maxStamina}), and every debuff clears. Overall health doesn't come back, unless a career fighter's <strong>cutman</strong> closes the cuts; their <strong>coach</strong> gets back more stamina and head, body and legs (hire them on the Gym screen).</p>
          <p>The single-sport careers keep their own clocks, still {turnSeconds} seconds a turn. <strong>Boxing</strong> rounds are <strong>3:00</strong> ({ROUND_FORMATS.boxing!.turnsPerRound} turns): five of them, twelve against Money Maywezzer. A knockdown sends the other fighter off to a corner while the referee counts, and staying down a turn is a ten count. <strong>Wrestling</strong> is <strong>one 15:00 match</strong> ({ROUND_FORMATS.wrestling!.turnsPerRound} turns) with no rounds and no corners: pin, submit, or win it on the cards.</p>

          <h3 id="rules-areas">Body areas and knockdowns</h3>
          <p>Alongside overall health, each fighter has <strong>head</strong>, <strong>body</strong> and <strong>legs</strong> health ({cfg.areaHealth} each). Head, body and leg strikes damage the matching area as well as health — blocked damage counts too; Ground and Pound goes to the head; takedowns, clinch entries, trips and submissions hit no area.</p>
          <p>When an area hits <strong>0</strong> it breaks: it resets to {cfg.areaKnockdownReset}, and the fighter carries a debuff for the rest of the round:</p>
          <ul>
            <li><strong>Head → Rocked</strong> — every punch that lands on them crits.</li>
            <li><strong>Body → Winded</strong> — no end-of-turn stamina regen; Rest is the only way to get stamina back.</li>
            <li><strong>Legs → Hobbled</strong> — their attacks are {HOBBLED_SPEED_PENALTY} speed slower, and Lunge is off.</li>
          </ul>
          <p><strong>Body work adds up.</strong> Every clean punch, kick, knee or elbow to the body takes {BODY_WEAR} off the victim's <strong>max stamina</strong> for the rest of the fight (it shows hatched on their stamina bar, and the corner can't fix it), up to {BODY_WEAR_MAX} in a fight. A body punch or kick that crits on the feet is a <strong>liver shot</strong>: the body breaks on the spot (a knockdown) and it takes {LIVER_WEAR} max stamina.</p>
          <p>Breaking an area standing or in the clinch is also a <strong>knockdown</strong> (a clinch knockdown breaks the clinch). On the ground there's nowhere to fall: the debuff applies, but no knockdown.</p>
          <p><strong>While down</strong> you play no attacks or movement cards: you can <strong>Stand Up</strong> (a cardless movement slot, {cfg.standUpStamina} stamina, resolves with movement — before any attack), Rest, and guard. Your opponent may only <strong>punch</strong> you ({punches}) — kicking a downed fighter is illegal ({kicks}), and takedowns and clinches are off. A punch that reaches you while you stay down takes the fight to the ground with the puncher on top. Your guard still works (no Head Movement from the canvas, though): counter it or block it and they're only on top, but let it land clean and they're <strong>in mount</strong>.</p>

          <h3 id="rules-clinch">The clinch</h3>
          <p>The standing <strong>Clinch</strong> card (speed {clinchCard.speed}, stopped by Sprawl) ties you up: you become <strong>dominant</strong> and drive them straight back until their back is on the <strong>cage</strong>. The pinned fighter always stays on the cage.</p>
          <ul>
            {clinchAttacks.map((a) => (
              <li key={a.id}>
                <strong>{a.name}</strong> — {a.target === "trip" ? "takes the fight to the ground with you on top; stopped by Defend Trip" : `${a.target}, ${a.damage} damage${a.strike === "punch" ? " (a punch)" : ""}`}
                {a.id === "foot_stomp" ? " — free, fastest, no whiff: low damage, low risk" : ""}.
              </li>
            ))}
          </ul>
          <p>Either fighter can throw any clinch attack. They always reach and are thrown on their own. The <strong>dominant fighter's strikes crit</strong> — the pinned fighter is against the cage. Guards: {names("clinch", "defense")} (Defend Pass is dominant only).</p>
          <ul>
            <li><strong>Clinch Pass</strong> — pinned fighter only. Turn them: dominance swaps and so do your hexes, so they're now the one on the cage. Stopped by Defend Pass.</li>
            <li><strong>Break Away</strong> — either fighter: back to standing. Nothing blocks it, but a break and a pass in the same turn is a stalemate.</li>
          </ul>

          <h3 id="rules-ground">The ground</h3>
          <p>A landed <strong>Takedown</strong> (the fastest attack; Sprawl stops it; the career-only Lunging Takedown shoots from reach 2 and carries you in, and the career-only Imanari Roll ({imanari.stamina} stamina) rolls into a heel hook that drains {imanari.staminaDamage} stamina on the way down and taps them if that leaves them at 0) or <strong>Trip</strong> puts the fight on the ground with the attacker on <strong>top</strong>, in guard. Ground attacks always reach.</p>
          <ul>
            <li><strong>Ground and Pound</strong> — top fighter only. Crits from mount. Under mount a timed Block can't counter: it just <strong>blocks</strong> the strike completely — no damage either way, no whiff cost.</li>
            <li><strong>Armbar</strong> ({sub.stamina} stamina), the basic submission — either fighter, except from the bottom of mount. A clean one drains {sub.staminaDamage} stamina, and if that leaves the victim at <strong>0</strong> (checked before the end-of-turn regen), they tap. Running empty on the ground is how you lose, and on your back you're <strong>ridden</strong>: no end-of-turn stamina regen until you get out from under.</li>
            <li><strong>Pass</strong> ({card("pass").stamina} stamina) — from <strong>top</strong>: pass to <strong>mount</strong> (you can't pass further from there). From the <strong>bottom</strong> in guard: reverse and come out on top. From under <strong>mount</strong>: escape back to guard (they stay on top). Block Pass stops any of these.</li>
            <li><strong>Getup</strong> ({card("getup").stamina} stamina) — either fighter, from any position except the bottom of mount (Pass out to guard first): back to standing unless the opponent holds Block Getup. Timed Block Getup / Block Pass also drain the mover ({drain("block_getup")} / {drain("block_pass")} stamina).</li>
          </ul>
          <p>Ground movement cards: {names("ground", "movement")}, plus Rest.</p>

          <h3 id="rules-stalemates">Stalemates</h3>
          <p>When both fighters try conflicting state changes in the same turn, nothing changes (damage still trades): both takedowns / clinches / trips landing, both fighters passing, or a getup / break against a pass. Both Subs landing clean is a <strong>struggle</strong>: instead of the usual drain, both lose {cfg.subStruggleStamina} stamina, and nobody taps, even at 0 stamina. That includes your <em>own</em> double move: a Getup (or Break Away) plus a Pass in the same commit cancel each other out.</p>

          <h3 id="rules-winning">Winning</h3>
          <p>Knock the opponent's health to 0, submit them, or win on the judges' scorecards when the final round ends ({cfg.rounds} rounds = {cfg.rounds * cfg.turnsPerRound} turns, 5 rounds = {5 * cfg.turnsPerRound}). You start with {cfg.maxHealth} health and {cfg.maxStamina} stamina; the bot's health depends on the difficulty you picked ({DIFFICULTIES.map((d) => `${d.label} ${d.botHealth}`).join(", ")}).</p>
          <p>
            <strong>The judges</strong> score every round on the 10-point must system: 10-9 to whoever won it, 10-8 for a beating, 10-10 only if it was dead even. A round goes to the first of these that separates you: knockdowns (unless the other fighter did far more damage), damage, strikes landed, control time, striking accuracy. Rex Knuckles leans on damage; Greta Grappleton rates takedowns, passes, sub attempts and control right after knockdowns; M'al Mamato goes by the book, except when he doesn't.
          </p>
        </div>
      </div>
    </div>
  );
}
