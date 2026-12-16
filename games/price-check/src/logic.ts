import { seededShuffle } from "@purrhaps/play/shuffle";

// BLS Average Price Data, U.S. city average, December 2024. Prices rounded
// to cents. Series: https://fred.stlouisfed.org/series/APU0000{series}
const items = [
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
export function basket(seed: number) {
  return seededShuffle(items, seed).slice(0, rounds);
}

export function parsePrice(text: string) {
  const value = text.trim().replace(",", ".");
  if (!/^(?:\d{1,4}(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null;
  const cents = Math.round(Number(value) * 100);
  return cents > 0 ? cents : null;
}

export function accuracy(guess: number, actual: number) {
  return 100 * Math.max(0, 1 - Math.abs(guess - actual) / actual);
}

export function score(guesses: number[], prices: number[]) {
  const sum = guesses.reduce((acc, g, i) => acc + accuracy(g, prices[i]!), 0);
  return (sum / guesses.length).toFixed(1);
}
