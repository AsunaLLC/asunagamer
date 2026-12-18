/**
 * Fat Cat in the player's units. DOM-free.
 *
 * Questions keep their canonical metric answer, and every saved range is in
 * that unit, so scoring is the same everywhere. A question converts when its
 * unit is a ratio-scale metric code ("m", "km", "kg", not "°C": a range's
 * points come from the ratio of its ends) and its text names the unit, as
 * "{unit}" or, in older days, "in metres". Anything else shows as written.
 */
import { convertQuantity, isRatioUnit, METRIC, nameUnitIn, toCanonical, type UnitPrefs } from "@purrhaps/sdk/units";
import type { Question, Range } from "./logic";

export interface Measure {
  /** The question as the player reads it, naming their unit. */
  text: string;
  /** The unit shown after numbers, e.g. "ft"; may be empty. */
  unit: string;
  /** The answer as shown: rounded when converted, as written otherwise. */
  answer: number;
  /** True when numbers are converted out of the question's unit. */
  converted: boolean;
  /** A canonical number in the player's units (unrounded, except the answer, which shows as `answer`). */
  show(n: number): number;
  /** A range the player typed, in canonical units. */
  canonical(range: Range): Range;
}

export function measureOf(q: Question, units: UnitPrefs): Measure {
  const named = isRatioUnit(q.unit) ? nameUnitIn(q.question, q.unit, units) : null;
  const prefs = named === null ? METRIC : units;
  const text = named ?? nameUnitIn(q.question, q.unit, METRIC) ?? q.question;
  const shown = convertQuantity(q.answer, q.unit, prefs);
  if (!shown.converted) {
    return { text, unit: q.unit, answer: q.answer, converted: false, show: (n) => n, canonical: (r) => r };
  }
  // Ratio-scale units convert by a single factor: canonical units per unit shown.
  const factor = toCanonical(1, q.unit, prefs, q.answer);
  const exact = q.answer / factor;
  // A typed end within the rounding of the answer as shown is the answer itself, so typing the
  // number on screen (or the well-known figure it rounds) always catches it.
  const bound = (n: number) => (Math.abs(n - exact) <= shown.step / 2 ? q.answer : n * factor);
  return {
    text,
    unit: shown.unit,
    answer: shown.value,
    converted: true,
    show: (n) => (n === q.answer ? shown.value : n / factor),
    canonical: ([low, high]) => [bound(low), bound(high)],
  };
}
