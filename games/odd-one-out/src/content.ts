/**
 * Odd One Out's daily payload: six rounds, each four choices in display
 * order with exactly one misfit. DOM-free: `pnpm assemble` and the
 * mewtex-daily skill import it too.
 */
import type { ContentKeys } from "@purrhaps/core";

export interface Round {
  /** Four distinct items, in the order they are shown. */
  choices: string[];
  /** The one choice that doesn't share the connection. */
  odd: string;
  /** What the other three share, e.g. "Wild cats". */
  connection: string;
  /** One or two sentences revealed after the pick. */
  why: string;
}

export interface Puzzle {
  rounds: Round[];
}

export const ROUNDS = 6;
export const CHOICES = 4;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function text(v: unknown, max: number, what: string): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new Error(`${what} must be 1–${max} characters`);
  return v;
}

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isRecord(raw) || !Array.isArray(raw.rounds)) throw new Error("expected { rounds: [...] }");
  if (raw.rounds.length !== ROUNDS) throw new Error(`expected exactly ${ROUNDS} rounds`);
  const rounds = raw.rounds.map((r, i): Round => {
    const where = `round ${i + 1}`;
    if (!isRecord(r) || !Array.isArray(r.choices) || r.choices.length !== CHOICES) {
      throw new Error(`${where}: expected ${CHOICES} choices`);
    }
    const choices = r.choices.map((c) => text(c, 24, `${where}: each choice`));
    if (new Set(choices.map((c) => c.toLowerCase())).size !== CHOICES) throw new Error(`${where}: choices must be distinct`);
    const odd = text(r.odd, 24, `${where}: odd`);
    if (!choices.includes(odd)) throw new Error(`${where}: odd must be one of the choices`);
    return { choices, odd, connection: text(r.connection, 40, `${where}: connection`), why: text(r.why, 160, `${where}: why`) };
  });
  return { rounds };
}

export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: p.rounds.map((r) => r.odd).join(" / "), options: p.rounds.flatMap((r) => r.choices) };
}
