// CPU difficulty presets: the bot's starting health.

import { DEFAULT_CONFIG } from "../engine";

export interface Difficulty {
  key: string;
  label: string;
  botHealth: number;
  /** How often the bot gives away its next move. */
  tellChance: number;
  blurb: string;
}

const hp = DEFAULT_CONFIG.maxHealth;

export const DIFFICULTIES: Difficulty[] = [
  { key: "glass", label: "Glass Joe", botHealth: hp - 10, tellChance: 0.5, blurb: `Bot has ${hp - 10} HP` },
  { key: "standard", label: "Standard", botHealth: hp, tellChance: 0.3, blurb: `Even fight, ${hp} HP each` },
  { key: "underdog", label: "Underdog", botHealth: hp + 10, tellChance: 0.15, blurb: `Bot has ${hp + 10} HP` },
];
