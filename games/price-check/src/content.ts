/**
 * Price Check's daily payload: five priced items from one cited source.
 * DOM-free: `pnpm assemble` and the mewtex-daily skill import it too.
 */
import type { ContentKeys } from "@purrhaps/core";

export interface Item {
  name: string;
  /** Size and grade, e.g. "1 dozen · Grade A". */
  unit: string;
  /** Price in US cents. */
  cents: number;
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
    return { name: text(item.name, 32, `${where}: name`), unit: text(item.unit, 48, `${where}: unit`), cents: cents as number };
  });
  if (new Set(items.map((i) => i.name.toLowerCase())).size !== ITEMS) throw new Error("item names must be distinct");
  return { market, source, items };
}

export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: `${p.market}: ${p.items.map((i) => `${i.name} ${i.unit} ${i.cents}`).join(", ")}`,
    options: p.items.map((i) => `${i.name} (${i.unit}) · ${p.market}`),
  };
}
