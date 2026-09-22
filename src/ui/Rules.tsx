import { ATTACKS, DEFAULT_CONFIG, DEFENSES, MOVEMENTS } from "../engine";

const sub = ATTACKS.find((a) => a.id === "sub")!;
const cfg = DEFAULT_CONFIG;
const list = (names: string[]) => names.join(", ");
const standing = ATTACKS.filter((a) => a.phase === "standing");
const straights = list(standing.filter((a) => a.width === 1).map((a) => a.name));
const reachy = list(standing.filter((a) => (a.range ?? 1) > 1).map((a) => `${a.name} reaches ${a.range}`));
const pushers = standing.filter((a) => a.knockback);

export function Rules({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>How to play</h2>
          <button className="small" onClick={onClose}>Close</button>
        </div>
        <div className="modal-body">
          <h3>The turn</h3>
          <p>Both fighters secretly commit, then everything resolves at once. Each turn you pick <strong>one</strong> of:</p>
          <ul>
            <li><strong>Attack</strong> — one attack card; your guard drops. Standing, you may add <strong>one movement slot</strong> to it: a <strong>straight</strong> ({straights}) goes with any movement or Rest; a <strong>hook or sweep</strong> only with a <strong>Circle</strong> — you swing as you come around. The move happens first and you throw from where you land, so pick the move, then aim from your destination. On the ground, attacks are always thrown on their own.</li>
            <li><strong>Move + Guard</strong> — one movement slot plus one defense card.</li>
            <li><strong>Double move</strong> — two movement slots (two different cards, a card and Rest, or Rest twice).</li>
          </ul>
          <p><strong>Rest</strong> is always available, fills a movement slot, and gives +{cfg.restStamina} stamina. Everyone also regains {cfg.staminaRegen} stamina at the end of every turn.</p>
          <p>Standing movement cards: <strong>Step</strong> (any adjacent hex), <strong>Circle</strong> (an adjacent hex at the same distance from the opponent), <strong>Lunge</strong> (two hexes in a straight line). You can't move onto the opponent's hex or off the board; the outer ring is the cage.</p>

          <p>Hover a card (on a phone, press and hold it, or tap its <strong>i</strong>) to see every number on it.</p>

          <h3>Range and arcs</h3>
          <p>Attacks only reach the six hexes touching you. Play an attack on the hex you're aiming at; the card's shape decides how many neighbouring hexes it also covers:</p>
          <ul>
            <li><strong>Straight</strong> — the one hex you picked.</li>
            <li><strong>Hook</strong> — starts at that hex and sweeps one more hex across your front.</li>
            <li><strong>Sweep</strong> — starts at that hex and sweeps two more hexes across your front.</li>
          </ul>
          <p>Which way a hook or sweep travels depends on where you throw it from: aimed to your <strong>right</strong> (facing the opponent) it swings counter-clockwise; from your <strong>left</strong>, clockwise. Aimed straight at them, you pick. The board draws an <strong>arrow</strong> showing where the strike travels, and that direction matters:</p>
          <ul>
            <li><strong>Caught in the sweep</strong> — if you move <em>against</em> the arrow through any hex of the arc, the strike hits you even if you end up outside it. Moving <em>with</em> the arrow and out of the arc escapes.</li>
            <li><strong>Crit (+{Math.round((cfg.critMultiplier - 1) * 100)}%)</strong> — a clean hit on someone who moved <em>into</em> the strike does extra damage: stepping toward a straight, jab or uppercut, or moving against a sweep's arrow. Blocks and parries never crit.</li>
          </ul>
          <p>Most attacks reach one hex. A few have longer <strong>reach</strong> ({reachy}): the arc extends outward, so a reach-2 straight covers the aimed hex and the one behind it.</p>
          {pushers.length > 0 && (
            <p>
              <strong>Knockback</strong> — a clean {list(pushers.map((a) => a.name))} shoves them straight back a hex, but <em>only</em> when you're
              already touching. Thrown at reach it just hits: you can't open up distance that's already there. The cage stops the shove, and a
              fighter shoved before their own slower strike resolves ends up throwing it from further away.
            </p>
          )}
          <p>If the opponent isn't in the arc after all movement resolves (and wasn't caught passing through it), you <strong>whiff</strong> and lose the card's whiff stamina.</p>

          <h3>Order of resolution</h3>
          <ol>
            <li>First movement slot, both fighters at once — including a movement paired with an attack. If both aim for the same hex, both stop.</li>
            <li>Second movement slot.</li>
            <li>Attacks, fastest first. Arc check → guard check → damage. Every attack except the Jab <em>stuns</em>: a clean hit cancels the opponent's slower attack that turn, so a landed Cross (speed 7) stops an Overhand (speed 4) but not a Jab (speed 9).</li>
            <li>Submission drains, takedowns, getups and passes take effect.</li>
            <li>Stamina regen (+{cfg.staminaRegen}), redraw to {cfg.handSize.attack} attack / {cfg.handSize.defense} defense / {cfg.handSize.movement} movement.</li>
          </ol>

          <h3>Guards</h3>
          <p>A defense card sets your <strong>guard</strong> — a visible stance that stays up across turns. It drops when an attack reaches you, when you attack, or when the fight changes phase. Only one guard at a time, and you'll never be dealt two of the same guard (the same goes for movement cards).</p>
          <ul>
            <li><strong>Block</strong> — the matching guard was already up: half damage, no stun, guard drops.</li>
            <li><strong>Parry</strong> — you played the matching guard <em>this turn</em>: no damage, the attacker takes the card's counter and a whiff penalty, and your guard stays up.</li>
          </ul>
          <p>Standing guards: {DEFENSES.filter((d) => d.phase === "standing").map((d) => d.name).join(", ")}. Ground guards: {DEFENSES.filter((d) => d.phase === "ground").map((d) => d.name).join(", ")}.</p>

          <h3>Standing → ground</h3>
          <p>A landed <strong>Takedown</strong> puts the fight on the ground with the attacker on <strong>top</strong>. Takedowns are the fastest attack in the game and cancel the opponent's strike that turn. <strong>Sprawl</strong> is the guard that stops them; otherwise dodge by not being on that hex. On a phase change both fighters discard their hands and draw new ones from their ground (or standing) decks.</p>

          <h3>On the ground</h3>
          <ul>
            <li><strong>Ground and Pound</strong> — top fighter only.</li>
            <li><strong>Submission</strong> — either fighter. A clean Sub drains {sub.staminaDamage} stamina, and if that leaves the victim at <strong>0</strong> (checked before the end-of-turn regen), they tap and the fight is over. Running empty on the ground is how you lose.</li>
            <li><strong>Pass</strong> — bottom fighter only; reverses top and bottom unless the opponent holds Block Pass.</li>
            <li><strong>Getup</strong> — either fighter; back to standing unless the opponent holds Block Getup. Timed Block Getup / Block Pass also drain the mover.</li>
          </ul>
          <p>Ground attacks always reach — you're locked together. Movement cards on the ground: {MOVEMENTS.filter((m) => m.phase === "ground").map((m) => m.name).join(", ")}, plus Rest.</p>

          <h3>Stalemates</h3>
          <p>When both fighters try conflicting state changes in the same turn, nothing changes (damage still trades): both takedowns landing, both Subs landing clean, or a getup against a pass.</p>

          <h3>Winning</h3>
          <p>Knock the opponent's health to 0, submit them, or have more health after {cfg.maxTurns} turns. You start with {cfg.maxHealth} health and {cfg.maxStamina} stamina; the bot's health depends on the difficulty you picked (Glass Joe 20, Standard 30, Underdog 40).</p>
        </div>
      </div>
    </div>
  );
}
