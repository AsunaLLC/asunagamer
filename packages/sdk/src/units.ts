/**
 * Units of measure, shared by the host and every game. DOM-free.
 *
 * Puzzle content stores measurements in canonical metric units (a number and
 * a unit code such as "km"). The host works out the player's preference
 * (`detectUnitPrefs`, overridable in their profile) and sends it to games in
 * `init.units`; games show quantities with `formatQuantity` and turn numbers
 * a player types back into canonical units with `toCanonical`, so scoring is
 * the same everywhere.
 */

export type UnitSystem = "metric" | "imperial";
export const DIMENSIONS = ["length", "distance", "mass", "temperature", "volume", "speed", "area"] as const;
export type Dimension = (typeof DIMENSIONS)[number];
/** Which system each kind of measurement is shown in. */
export type UnitPrefs = Record<Dimension, UnitSystem>;

const all = (system: UnitSystem): UnitPrefs =>
  Object.fromEntries(DIMENSIONS.map((d) => [d, system])) as UnitPrefs;

export const METRIC: UnitPrefs = all("metric");
export const IMPERIAL: UnitPrefs = all("imperial");
/** The UK: miles and mph on the road, metric for everything else. */
export const UK: UnitPrefs = { ...METRIC, distance: "imperial", speed: "imperial" };

/** Regions that use US customary units day to day. */
const IMPERIAL_REGIONS = new Set(["US", "LR", "MM"]);

/** The preferences for one whole system. */
export function prefsFor(system: UnitSystem): UnitPrefs {
  return system === "imperial" ? IMPERIAL : METRIC;
}

/** The region of a BCP 47 tag ("en-US" → "US"; "en" → its likely region), or null. */
export function regionOf(tag: string): string | null {
  try {
    const locale = new Intl.Locale(tag);
    return locale.region ?? locale.maximize().region ?? null;
  } catch {
    return null;
  }
}

/**
 * A sensible default from the browser's languages (`navigator.languages`):
 * imperial in the US, Liberia and Myanmar, the UK mix in Great Britain,
 * metric everywhere else. The first tag with a known region decides.
 */
export function detectUnitPrefs(locales: readonly string[]): UnitPrefs {
  for (const tag of locales) {
    const region = regionOf(tag);
    if (!region) continue;
    if (IMPERIAL_REGIONS.has(region)) return IMPERIAL;
    if (region === "GB") return UK;
    return METRIC;
  }
  return METRIC;
}

/** Validate untrusted preferences (from a message or storage). */
export function parseUnitPrefs(value: unknown): UnitPrefs | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const out = {} as UnitPrefs;
  for (const d of DIMENSIONS) {
    if (v[d] !== "metric" && v[d] !== "imperial") return null;
    out[d] = v[d];
  }
  return out;
}

/** The whole system the preferences match, or null for a mix (like the UK's). */
export function systemOf(prefs: UnitPrefs): UnitSystem | null {
  const systems = new Set(DIMENSIONS.map((d) => prefs[d]));
  return systems.size === 1 ? [...systems][0]! : null;
}

interface Target {
  unit: string;
  name: string;
  /** Canonical value → this unit. */
  from(value: number): number;
  /** This unit → canonical value. */
  to(value: number): number;
}

interface Metric {
  dimension: Dimension;
  /** Plural names, the first as shown; others are accepted spellings in old content. */
  names: string[];
  /** The imperial unit to show instead; may depend on the canonical value. */
  imperial(value: number): Target;
}

const linear = (unit: string, name: string, factor: number): Target => ({
  unit,
  name,
  from: (v) => v / factor,
  to: (v) => v * factor,
});

const FT = linear("ft", "feet", 0.3048);
const IN_CM = linear("in", "inches", 2.54);
const IN_MM = linear("in", "inches", 25.4);
const MI_KM = linear("mi", "miles", 1.609344);
const OZ = linear("oz", "ounces", 28.349523125);
const LB_G = linear("lb", "pounds", 453.59237);
const LB_KG = linear("lb", "pounds", 0.45359237);
const TONS = linear("tons", "tons", 0.90718474);
const FAHRENHEIT: Target = { unit: "°F", name: "degrees Fahrenheit", from: (c) => (c * 9) / 5 + 32, to: (f) => ((f - 32) * 5) / 9 };
const FL_OZ = linear("fl oz", "fluid ounces", 29.5735295625);
const GAL = linear("gal", "gallons", 3.785411784);
const FT_S = linear("ft/s", "feet per second", 0.3048);
const MPH = linear("mph", "miles per hour", 1.609344);
const MI_S = linear("mi/s", "miles per second", 1.609344);
const SQ_FT = linear("sq ft", "square feet", 0.09290304);
const SQ_MI = linear("sq mi", "square miles", 2.589988110336);
const ACRES = linear("acres", "acres", 0.40468564224);

/** Canonical metric units content may use, by code. */
const METRIC_UNITS: Record<string, Metric> = {
  mm: { dimension: "length", names: ["millimetres", "millimeters"], imperial: () => IN_MM },
  cm: { dimension: "length", names: ["centimetres", "centimeters"], imperial: () => IN_CM },
  m: { dimension: "length", names: ["metres", "meters"], imperial: () => FT },
  km: { dimension: "distance", names: ["kilometres", "kilometers"], imperial: () => MI_KM },
  g: { dimension: "mass", names: ["grams"], imperial: (g) => (g >= 450 ? LB_G : OZ) },
  kg: { dimension: "mass", names: ["kilograms", "kilos"], imperial: () => LB_KG },
  t: { dimension: "mass", names: ["tonnes", "metric tons"], imperial: () => TONS },
  "°C": { dimension: "temperature", names: ["degrees Celsius"], imperial: () => FAHRENHEIT },
  mL: { dimension: "volume", names: ["millilitres", "milliliters"], imperial: () => FL_OZ },
  L: { dimension: "volume", names: ["litres", "liters"], imperial: () => GAL },
  "m/s": { dimension: "speed", names: ["metres per second", "meters per second"], imperial: () => FT_S },
  "km/h": { dimension: "speed", names: ["kilometres per hour", "kilometers per hour"], imperial: () => MPH },
  "km/s": { dimension: "speed", names: ["kilometres per second", "kilometers per second"], imperial: () => MI_S },
  "m²": { dimension: "area", names: ["square metres", "square meters"], imperial: () => SQ_FT },
  "km²": { dimension: "area", names: ["square kilometres", "square kilometers"], imperial: () => SQ_MI },
  ha: { dimension: "area", names: ["hectares"], imperial: () => ACRES },
};

/** The canonical metric unit codes content may use. */
export const METRIC_UNIT_CODES: readonly string[] = Object.keys(METRIC_UNITS);

/** True for a canonical metric unit code that converts (e.g. "km"); false for counts like "bones". */
export function isMetricUnit(unit: string): boolean {
  return Object.hasOwn(METRIC_UNITS, unit);
}

/** The kind of measurement a unit code is, or null for a count or an unknown unit. */
export function dimensionOf(unit: string): Dimension | null {
  return isMetricUnit(unit) ? METRIC_UNITS[unit]!.dimension : null;
}

/** True when the unit converts on a ratio scale (zero means none): every unit but temperatures. */
export function isRatioUnit(unit: string): boolean {
  const d = dimensionOf(unit);
  return d !== null && d !== "temperature";
}

function targetFor(value: number, unit: string, prefs: UnitPrefs): Target | null {
  const metric = isMetricUnit(unit) ? METRIC_UNITS[unit]! : null;
  if (!metric || prefs[metric.dimension] !== "imperial") return null;
  return metric.imperial(value);
}

/** How far a converted value may drift when it is rounded for display. */
const ROUNDING_TOLERANCE = 1e-3;
const MAX_SIGNIFICANT = 6;

/** Round to `digits` significant figures. */
function significant(n: number, digits: number): number {
  if (n === 0 || !Number.isFinite(n)) return n;
  return Number(n.toPrecision(digits));
}

/**
 * The fewest significant figures that keep a converted value within 0.1% of
 * itself: 621.371 → 621, 29,032.15 → 29,030, 26.2188 → 26.2, 0.50008 → 0.5.
 * Returns the value and the step it was rounded to.
 */
export function roundSensibly(n: number): { value: number; step: number } {
  if (n === 0 || !Number.isFinite(n)) return { value: n, step: 1 };
  const magnitude = Math.floor(Math.log10(Math.abs(n)));
  for (let digits = 1; digits <= MAX_SIGNIFICANT; digits++) {
    const value = significant(n, digits);
    if (Math.abs(value - n) <= Math.abs(n) * ROUNDING_TOLERANCE || digits === MAX_SIGNIFICANT) {
      return { value, step: 10 ** (magnitude - digits + 1) };
    }
  }
  return { value: n, step: 1 };
}

export interface DisplayQuantity {
  /** The number to show, rounded when it was converted. */
  value: number;
  /** The unit to show it in, e.g. "mi". Unknown units pass through unchanged. */
  unit: string;
  /** Plural name of the unit, e.g. "miles"; the unit itself when it has none. */
  name: string;
  /** True when the value was converted out of the content's unit. */
  converted: boolean;
  /** The rounding step of `value` (0 when shown as written). */
  step: number;
}

/** A canonical quantity in the player's units. Unknown units and metric preferences pass through. */
export function convertQuantity(value: number, unit: string, prefs: UnitPrefs): DisplayQuantity {
  const target = targetFor(value, unit, prefs);
  if (!target) {
    const name = isMetricUnit(unit) ? METRIC_UNITS[unit]!.names[0]! : unit;
    return { value, unit, name, converted: false, step: 0 };
  }
  const rounded = roundSensibly(target.from(value));
  return { value: rounded.value, unit: target.unit, name: target.name, converted: true, step: rounded.step };
}

/** The unit a canonical unit is shown in for these preferences (e.g. "km" → "mi"). */
export function displayUnit(unit: string, prefs: UnitPrefs, sample = 1): { unit: string; name: string } {
  const { unit: shown, name } = convertQuantity(sample, unit, prefs);
  return { unit: shown, name };
}

/** A number as players read it: grouped thousands, up to `maxDecimals` decimals. */
export function formatNumber(n: number, maxDecimals = 3): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: maxDecimals });
}

/**
 * A canonical quantity as text in the player's units: `formatQuantity(1000,
 * "km", IMPERIAL)` is "621 mi". Values in the player's own system show as
 * written; unknown units ("bones") just follow the number.
 */
export function formatQuantity(value: number, unit: string, prefs: UnitPrefs): string {
  const shown = convertQuantity(value, unit, prefs);
  const number = formatNumber(shown.value, shown.converted ? 6 : 3);
  return shown.unit ? `${number} ${shown.unit}` : number;
}

/**
 * A number the player typed in their units, back in canonical `unit`: the
 * inverse of `convertQuantity` (without rounding). `sample`, a canonical
 * value, picks the imperial unit where it depends on size (grams show as
 * ounces or pounds): pass the quantity the player was shown.
 */
export function toCanonical(value: number, unit: string, prefs: UnitPrefs, sample = 1): number {
  const target = targetFor(sample, unit, prefs);
  return target ? target.to(value) : value;
}

/**
 * Text that names a canonical unit, reworded for the player: "{unit}" becomes
 * the plural name of the unit shown, and so does the unit's own name after
 * "in" ("…, in metres?" → "…, in feet?"). Returns null when the text names no
 * unit, so the caller can leave the quantity unconverted.
 */
export function nameUnitIn(text: string, unit: string, prefs: UnitPrefs): string | null {
  if (!isMetricUnit(unit)) return null;
  const { name } = displayUnit(unit, prefs);
  if (text.includes("{unit}")) return text.replaceAll("{unit}", name);
  for (const metricName of METRIC_UNITS[unit]!.names) {
    const pattern = new RegExp(`\\bin ${metricName.replace(/ /g, "\\s+")}\\b`, "i");
    if (pattern.test(text)) return text.replace(pattern, `in ${name}`);
  }
  return null;
}
