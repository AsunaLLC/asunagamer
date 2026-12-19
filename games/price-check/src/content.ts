/**
 * Price Check's daily payload: five priced items from one cited source.
 * DOM-free: `pnpm assemble` and the mewtex-daily skill import it too.
 */
import type { ContentKeys } from "@purrhaps/core";
import { formatQuantity, METRIC, type UnitPrefs } from "@purrhaps/sdk/units";

/** A pack size in canonical metric units: grams, litres or millilitres (small drinks, shown in fl oz). */
export interface Size {
  value: number;
  unit: "g" | "L" | "mL";
}

const SIZE_UNITS: ReadonlySet<string> = new Set(["g", "L", "mL"]);

export interface Item {
  name: string;
  /**
   * Grade, and the size when it isn't a weight or volume, e.g. "1 dozen · Grade A" or "Fresh".
   * May be empty when `size` says it all.
   */
  unit: string;
  /** Weight or volume of what is priced, shown in the player's units, e.g. { value: 454, unit: "g" }. */
  size?: Size;
  /** Price in US cents. */
  cents: number;
}

const G_PER_LB = 453.59237;
const G_PER_OZ = 28.349523125;
const L_PER_GAL = 3.785411784;

/** Days written before sizes were canonical put US sizes in `unit`, e.g. "1 lb · Fresh". */
const LEGACY_SIZE = /^(\d+(?:\.\d+)?|1\/2)\s+(lb|oz|US gallon|gallon)(?:\s*·\s*(.*))?$/;

function legacySize(unit: string): { size: Size; rest: string } | null {
  const match = LEGACY_SIZE.exec(unit.trim());
  if (!match) return null;
  const [, amount, measure, rest = ""] = match;
  const n = amount === "1/2" ? 0.5 : Number(amount);
  const size: Size =
    measure === "lb" ? { value: Math.round(n * G_PER_LB), unit: "g" }
    : measure === "oz" ? { value: Math.round(n * G_PER_OZ), unit: "g" }
    : { value: Math.round(n * L_PER_GAL * 1000) / 1000, unit: "L" };
  return { size, rest: rest.trim() };
}

function parseSize(v: unknown, what: string): Size {
  if (!isRecord(v) || typeof v.unit !== "string" || !SIZE_UNITS.has(v.unit) || typeof v.value !== "number" || !Number.isFinite(v.value) || v.value <= 0) {
    throw new Error(`${what}: size must be { value, unit: "g" | "L" | "mL" }`);
  }
  return { value: v.value, unit: v.unit as Size["unit"] };
}

/** What the item card says under the name: the size in the player's units, then the grade. */
export function itemLabel(item: Item, units: UnitPrefs = METRIC): string {
  return [item.size ? formatQuantity(item.size.value, item.size.unit, units) : "", item.unit].filter(Boolean).join(" · ");
}

export interface Puzzle {
  /** Where and when the prices apply, shown above the items, e.g. "US city average · Dec 2024". */
  market: string;
  /** The citation shown under the receipt. */
  source: string;
  items: Item[];
}

export const ITEMS = 5;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function text(v: unknown, max: number, what: string): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new Error(`${what} must be 1–${max} characters`);
  return v;
}

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isRecord(raw)) throw new Error("expected { market, source, items }");
  const market = text(raw.market, 48, "market");
  const source = text(raw.source, 160, "source");
  if (!Array.isArray(raw.items) || raw.items.length !== ITEMS) throw new Error(`expected exactly ${ITEMS} items`);
  const items = raw.items.map((item, i): Item => {
    const where = `item ${i + 1}`;
    if (!isRecord(item)) throw new Error(`${where} must be an object`);
    const { cents } = item;
    if (!Number.isInteger(cents) || (cents as number) < 1 || (cents as number) >= 1_000_000) {
      throw new Error(`${where}: cents must be a whole number of cents`);
    }
    const name = text(item.name, 32, `${where}: name`);
    if (item.size !== undefined) {
      const size = parseSize(item.size, where);
      const unit = item.unit === undefined || item.unit === "" ? "" : text(item.unit, 48, `${where}: unit`);
      return { name, unit, size, cents: cents as number };
    }
    const unit = text(item.unit, 48, `${where}: unit`);
    const legacy = legacySize(unit);
    return legacy ? { name, unit: legacy.rest, size: legacy.size, cents: cents as number } : { name, unit, cents: cents as number };
  });
  if (new Set(items.map((i) => i.name.toLowerCase())).size !== ITEMS) throw new Error("item names must be distinct");
  return { market, source, items };
}

export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: `${p.market}: ${p.items.map((i) => `${i.name} ${itemLabel(i)} ${i.cents}`).join(", ")}`,
    options: p.items.map((i) => `${i.name} (${itemLabel(i)}) · ${p.market}`),
  };
}
