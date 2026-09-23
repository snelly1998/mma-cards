// The career ladder: contracts from the easiest bot up to a title fight against the heuristic bot.

import { boxerBot, heuristicBot, karateBot, muayThaiBot, randomBot, wrestlerBot } from "../ai";
import type { Bot } from "../ai";

export interface Contract {
  bot: Bot;
  label: string;
  /** Promotion billing shown on the hub. */
  billing: string;
  blurb: string;
  rounds: 3 | 5;
  title?: boolean;
}

export const LADDER: Contract[] = [
  { bot: randomBot, label: "Rando-Tron", billing: "Regional debut", blurb: "Throws whatever it feels like.", rounds: 3 },
  { bot: karateBot, label: "Condor McBeggar", billing: "Regional card", blurb: "Karate. Fast strikes from range, then gone.", rounds: 3 },
  { bot: boxerBot, label: "Kelvin Fraguson", billing: "Prelims", blurb: "Boxer. Lives in the pocket. Dirty boxes in the clinch.", rounds: 3 },
  { bot: muayThaiBot, label: "Ron Tang", billing: "Main card", blurb: "Muay Thai. Kicks, then drags you into knees and elbows.", rounds: 3 },
  { bot: wrestlerBot, label: "Blobal Hummad", billing: "Title eliminator", blurb: "Wrestler. Gets it to the ground at all costs.", rounds: 3 },
  { bot: heuristicBot, label: "Heuristic Bot", billing: "Championship", blurb: "The champ. Reads the fight and plays to win.", rounds: 5, title: true },
];
