// A fighter's height and weight: the slider ranges, the division they make, and how they stretch the sprite.

import type { FaceLook } from "./face";

/** Inches: 5'2" to 6'8". */
export const HEIGHT_RANGE = { min: 62, max: 80 } as const;
/** Pounds: flyweight to the heavyweight limit. */
export const WEIGHT_RANGE = { min: 125, max: 265 } as const;
/** What anyone without a chosen build is: 5'11", 170 lb. */
export const AVERAGE = { height: 71, weight: 170 } as const;

/** Each weight class's limit, lightest first. */
export const WEIGHT_CLASSES: { limit: number; label: string }[] = [
  { limit: 125, label: "Flyweight" },
  { limit: 135, label: "Bantamweight" },
  { limit: 145, label: "Featherweight" },
  { limit: 155, label: "Lightweight" },
  { limit: 170, label: "Welterweight" },
  { limit: 185, label: "Middleweight" },
  { limit: 205, label: "Light heavyweight" },
  { limit: 265, label: "Heavyweight" },
];

/** The weight class a weight makes: its index in `WEIGHT_CLASSES`. */
export function weightClassOf(weight: number): number {
  const i = WEIGHT_CLASSES.findIndex((w) => weight <= w.limit);
  return i < 0 ? WEIGHT_CLASSES.length - 1 : i;
}

/** The weights a class's fighters come in: from just over the class below's limit up to its own (flyweights from 116). */
export function weightRange(weightClass: number): [number, number] {
  return [weightClass === 0 ? 116 : WEIGHT_CLASSES[weightClass - 1].limit + 1, WEIGHT_CLASSES[weightClass].limit];
}

export function division(weight: number): string {
  return WEIGHT_CLASSES[weightClassOf(weight)].label;
}

export function formatHeight(inches: number): string {
  return `${Math.floor(inches / 12)}′${inches % 12}″ · ${Math.round(inches * 2.54)} cm`;
}

export function formatWeight(pounds: number): string {
  return `${pounds} lb · ${Math.round(pounds * 0.4536)} kg`;
}

/**
 * How much to stretch the sprite: taller is taller, and heavier for their height (by BMI against the average) is
 * wider. An average build is 1 × 1.
 */
export function buildScale(look: FaceLook): { x: number; y: number } {
  const height = look.height ?? AVERAGE.height;
  const weight = look.weight ?? AVERAGE.weight;
  const bmi = (w: number, h: number) => w / (h * h);
  const x = bmi(weight, height) / bmi(AVERAGE.weight, AVERAGE.height);
  return { x: Math.min(1.3, Math.max(0.85, x)), y: height / AVERAGE.height };
}

/** A random build, for the dice button. */
export function randomBuild(): { height: number; weight: number } {
  const height = HEIGHT_RANGE.min + Math.floor(Math.random() * (HEIGHT_RANGE.max - HEIGHT_RANGE.min + 1));
  // Heavier the taller they are, give or take.
  const typical = 125 + ((height - HEIGHT_RANGE.min) / (HEIGHT_RANGE.max - HEIGHT_RANGE.min)) * 110;
  const weight = Math.round(Math.min(WEIGHT_RANGE.max, Math.max(WEIGHT_RANGE.min, typical + (Math.random() - 0.5) * 50)));
  return { height, weight };
}
