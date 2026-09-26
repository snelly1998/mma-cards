// Where a career fighter comes from: the country they represent and the region they fight out of. Each region runs its
// own amateur league, and that's the circuit you start on.

import type { Level } from "./circuit";

export interface Country {
  name: string;
  /** The regions with an amateur league, roughly each country's MMA scenes. */
  regions: string[];
}

export const COUNTRIES: Country[] = [
  { name: "Australia", regions: ["New South Wales", "Victoria", "Queensland", "Western Australia", "South Australia"] },
  { name: "Brazil", regions: ["Rio de Janeiro", "São Paulo", "Paraná", "Bahia", "Amazonas"] },
  { name: "Canada", regions: ["Ontario", "Quebec", "British Columbia", "Alberta", "Atlantic Canada"] },
  { name: "China", regions: ["Beijing", "Shanghai", "Guangdong", "Sichuan"] },
  { name: "England", regions: ["London", "North West", "Midlands", "Yorkshire", "South West"] },
  { name: "France", regions: ["Île-de-France", "Auvergne-Rhône-Alpes", "Provence", "Occitanie"] },
  { name: "Georgia", regions: ["Tbilisi", "Imereti", "Adjara"] },
  { name: "Ireland", regions: ["Leinster", "Munster", "Connacht", "Ulster"] },
  { name: "Japan", regions: ["Kanto", "Kansai", "Chubu", "Kyushu", "Hokkaido"] },
  { name: "Mexico", regions: ["Mexico City", "Jalisco", "Nuevo León", "Baja California", "Sonora"] },
  { name: "Netherlands", regions: ["North Holland", "South Holland", "Utrecht", "North Brabant"] },
  { name: "New Zealand", regions: ["Auckland", "Wellington", "Canterbury", "Waikato"] },
  { name: "Nigeria", regions: ["Lagos", "Abuja", "Rivers", "Oyo"] },
  { name: "Philippines", regions: ["Metro Manila", "Cordillera", "Central Visayas", "Davao"] },
  { name: "Poland", regions: ["Masovia", "Silesia", "Lesser Poland", "Pomerania"] },
  { name: "Russia", regions: ["Moscow", "St. Petersburg", "Dagestan", "Chechnya", "Siberia"] },
  { name: "Scotland", regions: ["Glasgow", "Edinburgh", "Highlands", "Aberdeen"] },
  { name: "South Korea", regions: ["Seoul", "Busan", "Gyeonggi", "Jeju"] },
  { name: "Sweden", regions: ["Stockholm", "Gothenburg", "Skåne", "Norrland"] },
  { name: "Thailand", regions: ["Bangkok", "Chiang Mai", "Phuket", "Isan"] },
  { name: "United States", regions: ["Northeast", "Southeast", "Midwest", "Texas", "Southwest", "California", "Pacific Northwest", "Florida"] },
  { name: "Wales", regions: ["Cardiff", "Swansea", "North Wales"] },
];

/** The country you represent and the region whose amateur league you fight in. */
export interface Home {
  country: string;
  region: string;
}

/** The region's amateur league or regional promotion (careers from before regions were picked are on nameless ones). */
export function leagueName(home?: Home, level: Level = "amateur"): string {
  const name = level === "regional" ? "Fighting Championship" : "Amateur League";
  return home ? `${home.region} ${name}` : name;
}

/** A card's name: the region's show and its number, e.g. "Ontario MMA 7". Both levels fight on it. */
export function cardName(home: Home | undefined, card: number): string {
  return home ? `${home.region} MMA ${card}` : `MMA ${card}`;
}

/** "Ontario, Canada". */
export function fromText(home: Home): string {
  return `${home.region}, ${home.country}`;
}

/**
 * The country an opponent on your league represents: always the same for the same name. Most are locals; about one in
 * three has come over from somewhere else to fight on your region's cards.
 */
export function countryFor(name: string, home?: Home): string | undefined {
  if (!home) return undefined;
  let h = 2166136261;
  for (let k = 0; k < name.length; k++) h = Math.imul(h ^ name.charCodeAt(k), 16777619);
  h >>>= 0;
  if (h % 3) return home.country;
  const abroad = COUNTRIES.filter((c) => c.name !== home.country);
  return abroad[(h >>> 2) % abroad.length].name;
}
