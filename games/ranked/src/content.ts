/**
 * Ranked's daily payload: eight measured things, listed in answer order,
 * with the measure, its unit and a source. DOM-free: `pnpm assemble` and the
 * mewtex-daily skill import it too.
 */
import type { ContentKeys } from "@purrhaps/core";

export interface Puzzle {
  /** The ranking the player makes, shown above the shelf, e.g. "Equatorial diameter: largest first". */
  title: string;
  /**
   * Unit of every value, shown after it in the review. A canonical metric code ("km", "m", "kg",
   * "°C", "km²": see `METRIC_UNIT_CODES` in `@purrhaps/sdk/units`) shows in the player's units;
   * anything else (e.g. "goals") is shown as written.
   */
  unit: string;
  /** The citation shown in the review. */
  source: string;
  /** In answer order. Values strictly decrease (or strictly increase) down the list. */
  entries: { label: string; value: number }[];
}

export const SIZE = 8;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function text(v: unknown, max: number, what: string): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new Error(`${what} must be 1–${max} characters`);
  return v;
}

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isRecord(raw)) throw new Error("expected { title, unit, source, entries }");
  const title = text(raw.title, 48, "title");
  const unit = text(raw.unit, 16, "unit");
  const source = text(raw.source, 160, "source");
  if (!Array.isArray(raw.entries) || raw.entries.length !== SIZE) throw new Error(`expected exactly ${SIZE} entries`);
  const entries = raw.entries.map((e, i) => {
    if (!isRecord(e) || typeof e.value !== "number" || !Number.isFinite(e.value) || e.value <= 0) {
      throw new Error(`entry ${i + 1}: value must be a positive number`);
    }
    return { label: text(e.label, 32, `entry ${i + 1}: label`), value: e.value };
  });
  const steps = entries.slice(1).map((e, i) => Math.sign(e.value - entries[i]!.value));
  if (!(steps.every((s) => s < 0) || steps.every((s) => s > 0))) {
    throw new Error("entries must be in answer order, strictly decreasing or strictly increasing, with no ties");
  }
  if (new Set(entries.map((e) => e.label.toLowerCase())).size !== SIZE) throw new Error("labels must be distinct");
  return { title, unit, source, entries };
}

export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: `${p.title}: ${p.entries.map((e) => e.label).join(" > ")}`, options: p.entries.map((e) => e.label) };
}
