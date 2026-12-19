import { bandScore, grade } from "@purrhaps/play/grade";
import { percentLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export type { Item } from "./content";

export const rounds = 5;
/**
 * The chance line: random prices from 25 cents to $25 average 48% accuracy or less in 9 games of 10.
 * That much is Knocked off.
 */
export const CHANCE_ACCURACY = 48;
/** An average this accurate (20% off) is Good, and an item this accurate counts as close on the share card. */
export const CLOSE_ACCURACY = 80;

/**
 * The 0..100 score for a mean accuracy: 0 at the chance line or under, rising to 60 (Good) at
 * CLOSE_ACCURACY and on to 100 at 100%. Anything above chance is at least 1.
 */
export function accuracyScore(mean: number): number {
  return bandScore(Math.round(mean) === 100 ? 100 : mean, CHANCE_ACCURACY, CLOSE_ACCURACY);
}
/** An item this accurate or better (5% off) counts as spot on. */
export const SPOT_ACCURACY = 90;
/**
 * Each 1% off costs this much accuracy: 10% off scores 90, 100% off scores 0. Was 2 until 0.8.0
 * (10% off scored 80): user, 2026-12-19, "too hard due to the unforgiving scoring requiring you to get
 * very close to actual answer on first attempt for each item".
 */
export const PENALTY = 1;

export function parsePrice(text: string) {
  const value = text.trim().replace(",", ".");
  if (!/^(?:\d{1,4}(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null;
  const cents = Math.round(Number(value) * 100);
  return cents > 0 ? cents : null;
}

const tenths = (n: number) => Math.round(n * 10) / 10;

/** 100% minus the absolute percentage error, floored at zero, to one decimal. */
export function accuracy(guess: number, actual: number) {
  return tenths(raw(guess, actual));
}

const raw = (guess: number, actual: number) => 100 * Math.max(0, 1 - (PENALTY * Math.abs(guess - actual)) / actual);

export type Band = "spot" | "close" | "off";
export function band(itemAccuracy: number): Band {
  return itemAccuracy >= SPOT_ACCURACY ? "spot" : itemAccuracy >= CLOSE_ACCURACY ? "close" : "off";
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
  return {
    mean,
    // A mean of 99.5% or more is effectively exact (a cent or two off in total): 100, Purrfect.
    ...grade({ score: accuracyScore(mean) }),
    tries: guesses.length,
    scoreLabel: percentLabel(mean, "accuracy", 1),
    shareBody: `${PAW} ${guesses.map((g, i) => BAND_MARK[band(accuracy(g, prices[i]!))]).join("")}`,
  };
}
