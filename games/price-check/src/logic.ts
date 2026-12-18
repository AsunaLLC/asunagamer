import { percentLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export type { Item } from "./content";

export const rounds = 5;
/** Average accuracy needed to beat Mewtex. */
export const PASS_ACCURACY = 65;
/** An item this accurate or better (5% off) counts as spot on. */
export const SPOT_ACCURACY = 90;
/** Each 1% off costs this much accuracy: 10% off scores 80, 50% off scores 0. */
export const PENALTY = 2;

export function parsePrice(text: string) {
  const value = text.trim().replace(",", ".");
  if (!/^(?:\d{1,4}(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null;
  const cents = Math.round(Number(value) * 100);
  return cents > 0 ? cents : null;
}

const tenths = (n: number) => Math.round(n * 10) / 10;

/** 100% minus twice the absolute percentage error, floored at zero, to one decimal. */
export function accuracy(guess: number, actual: number) {
  return tenths(raw(guess, actual));
}

const raw = (guess: number, actual: number) => 100 * Math.max(0, 1 - (PENALTY * Math.abs(guess - actual)) / actual);

export type Band = "spot" | "close" | "off";
export function band(itemAccuracy: number): Band {
  return itemAccuracy >= SPOT_ACCURACY ? "spot" : itemAccuracy >= PASS_ACCURACY ? "close" : "off";
}
const BAND_MARK: Record<Band, string> = { spot: SHARE_EMOJI.hit, close: SHARE_EMOJI.near, off: SHARE_EMOJI.miss };

/** Mean of the raw item accuracies, to one decimal: the number the player sees. */
export function meanAccuracy(guesses: number[], prices: number[]) {
  const sum = guesses.reduce((acc, g, i) => acc + raw(g, prices[i]!), 0);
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
    scoreLabel: percentLabel(mean, "accuracy", 1),
    shareBody: `${PAW} ${guesses.map((g, i) => BAND_MARK[band(accuracy(g, prices[i]!))]).join("")}`,
  };
}
