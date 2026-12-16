import { seededShuffle } from "@purrhaps/play/shuffle";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export interface Item {
  series: string;
  name: string;
  unit: string;
  cents: number;
}

// BLS Average Price Data, U.S. city average, December 2024. Prices rounded
// to cents. Series: https://fred.stlouisfed.org/series/APU0000{series}
const items: Item[] = [
  { series: "708111", name: "Large eggs", unit: "1 dozen · Grade A", cents: 415 },
  { series: "709112", name: "Whole milk", unit: "1 US gallon · Fresh, fortified", cents: 410 },
  { series: "702111", name: "White bread", unit: "1 lb · Pan bread", cents: 191 },
  { series: "717311", name: "Ground coffee", unit: "1 lb · 100% roasted coffee", cents: 678 },
  { series: "711211", name: "Bananas", unit: "1 lb · Fresh", cents: 62 },
  { series: "703112", name: "Ground beef", unit: "1 lb · 100% beef", cents: 561 },
  { series: "704111", name: "Bacon", unit: "1 lb · Sliced", cents: 692 },
  { series: "706111", name: "Whole chicken", unit: "1 lb · Fresh", cents: 206 },
  { series: "712112", name: "White potatoes", unit: "1 lb · Fresh", cents: 95 },
  { series: "701111", name: "White flour", unit: "1 lb · All-purpose", cents: 55 },
  { series: "701312", name: "White rice", unit: "1 lb · Uncooked, long grain", cents: 103 },
  { series: "718311", name: "Potato chips", unit: "16 oz", cents: 632 },
];

export const rounds = 5;
/** Average accuracy needed to beat Mewtex. */
export const PASS_ACCURACY = 60;
/** An item this accurate or better counts as spot on. */
export const SPOT_ACCURACY = 90;

export function basket(seed: number) {
  return seededShuffle(items, seed).slice(0, rounds);
}

export function parsePrice(text: string) {
  const value = text.trim().replace(",", ".");
  if (!/^(?:\d{1,4}(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null;
  const cents = Math.round(Number(value) * 100);
  return cents > 0 ? cents : null;
}

const tenths = (n: number) => Math.round(n * 10) / 10;

/** 100% minus the absolute percentage error, floored at zero, to one decimal. */
export function accuracy(guess: number, actual: number) {
  return tenths(100 * Math.max(0, 1 - Math.abs(guess - actual) / actual));
}

export type Band = "spot" | "close" | "off";
export function band(itemAccuracy: number): Band {
  return itemAccuracy >= SPOT_ACCURACY ? "spot" : itemAccuracy >= PASS_ACCURACY ? "close" : "off";
}
const BAND_MARK: Record<Band, string> = { spot: SHARE_EMOJI.hit, close: SHARE_EMOJI.near, off: SHARE_EMOJI.miss };

/** Mean of the raw item accuracies, to one decimal: the number the player sees. */
export function meanAccuracy(guesses: number[], prices: number[]) {
  const sum = guesses.reduce((acc, g, i) => acc + 100 * Math.max(0, 1 - Math.abs(g - prices[i]!) / prices[i]!), 0);
  return tenths(sum / guesses.length);
}

/** The finished run as the host's result: label, 0..100 score, pass and a spoiler-free share card. */
export function summarize(guesses: number[], prices: number[]) {
  const mean = meanAccuracy(guesses, prices);
  const score = Math.round(mean);
  return {
    mean,
    outcome: mean >= PASS_ACCURACY ? "won" as const : "lost" as const,
    tries: guesses.length,
    score,
    // A mean of 99.5% or more is effectively exact (a cent or two off in total).
    perfect: score === 100,
    scoreLabel: `${mean.toFixed(1)}% accuracy`,
    shareBody: `${PAW} ${guesses.map((g, i) => BAND_MARK[band(accuracy(g, prices[i]!))]).join("")}`,
  };
}
