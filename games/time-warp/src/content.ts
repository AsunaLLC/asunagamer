/**
 * Time Warp's daily payload: eight milestones in true chronological order.
 * DOM-free: `pnpm assemble` and the mewtex-daily skill import it too.
 */
import type { ContentKeys } from "@purrhaps/core";

export interface Puzzle {
  /** Earliest first. Dates are ISO (YYYY-MM-DD) and strictly increasing. */
  entries: { label: string; date: string }[];
}

export const SIZE = 8;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isRecord(raw) || !Array.isArray(raw.entries)) throw new Error("expected { entries: [...] }");
  if (raw.entries.length !== SIZE) throw new Error(`expected exactly ${SIZE} entries`);
  let last = -Infinity;
  const entries = raw.entries.map((e, i) => {
    if (!isRecord(e) || typeof e.label !== "string" || !e.label.trim() || e.label.length > 60) {
      throw new Error(`entry ${i + 1}: label must be 1–60 characters`);
    }
    if (typeof e.date !== "string" || !ISO.test(e.date) || Number.isNaN(Date.parse(`${e.date}T00:00:00Z`))) {
      throw new Error(`entry ${i + 1}: date must be YYYY-MM-DD`);
    }
    const t = Date.parse(`${e.date}T00:00:00Z`);
    if (t <= last) throw new Error(`entry ${i + 1}: entries must be listed earliest first, with no ties`);
    last = t;
    return { label: e.label, date: e.date };
  });
  if (new Set(entries.map((e) => e.label.toLowerCase())).size !== SIZE) throw new Error("labels must be distinct");
  return { entries };
}

export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: p.entries.map((e) => e.label).join(" > "), options: p.entries.map((e) => e.label) };
}
